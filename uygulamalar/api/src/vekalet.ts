import { bildir } from './bildirim.js';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { kayitNo } from './erisim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { onayMakami } from './makam.js';
import { kullaniciRolleri } from './yetki.js';
import { onizlemeDegil } from './etkin_rol.js';

const EN_COK_GUN = 30; // YG-1056
const NEDEN = ['İzin', 'Hastalık', 'Görev değişikliği', 'Ayrılık', 'Ulaşım veya olağanüstü durum', 'Diğer']; // CEO 11.12.2026: Diğer seçilince gerekçe zorunlu (göç 0616)

interface Satir { kullanici: string; ad_soyad: string; rol: string; rol_adi: string; birim: string; kademe: string; ceoAtar?: boolean }

/** Vekil tablosunda özel basamaklar. */
export const AYNI_ROL = 'Aynı roldeki diğer kişi';
export const CEO_GOREVLENDIRIR = 'CEO’nun görevlendirdiği personel';
export const ONAY_MAKAMI = 'Rolün onay makamı';

/**
 * DNT-16: R01 "8. Asıl, Vekil ve İkiz Görev Tablosu" Vekil sütunu (LGM_Organizasyon_Sadelestirme_R01, CEO 19.12.2026). Aday sırası hem vekil listesinde hem atamada denetlenir.
 * Her satır öncelik sırasıyla basamaklardır ("; yoksa" ve "o da yoksa" yeni basamaktır). Bütün rollerde aynı roldeki diğer kişi ilk basamaktır (YG-1478),
 * tablo basamakları bitince rolün onay makamı vekâlet eder (YG-1058, YG-1478: tablo vekili yoksa üst makam).
 * hazirlik: tablo vekili "yalnız hazırlık" yapar; makamın kararları Genel Müdür Yardımcısına gider (vekalet.yalniz_hazirlik, YG-1058, YG-1997). Aynı rolden ya da onay makamından vekil tam vekildir.
 * Vekil kendi hazırladığı işi onaylayamaz (YG-1034, YG-1056): Direktör vekil olduğunda kendi hazırladığının onayı genel görev ayrılığıyla Genel Müdür Yardımcısına çıkar
 * (Muhasebe ve Finans Uzmanı, Bilgi İşlem Uzmanı, Tedarik Uzmanı satırları).
 * onayMakamiYok: tablo basamakları bitince onay makamına düşülmez. ceoGorevlendirir: CEO, sıradan bağımsız olarak haric dışındaki iç personelden birini görevlendirebilir;
 * birim amirinin listesinde görevde tablo vekili yoksa vekili CEO görevlendirir.
 */
export const VEKIL_TABLOSU: Readonly<Record<string, { basamak: readonly (readonly string[])[]; hazirlik?: true; onayMakamiYok?: true; ceoGorevlendirir?: { haric: readonly string[] } }>> = {
  'CEO': { basamak: [['Genel Müdür Yardımcısı'], ['Teknik ve Operasyon Direktörü']] }, // YG-1058: T&O Direktörü yalnız CEO ve GMY birlikte yokken
  'CEO Asistanı': { basamak: [[AYNI_ROL], [CEO_GOREVLENDIRIR]] },
  'Genel Müdür Yardımcısı': { basamak: [['Teknik ve Operasyon Direktörü']] },
  'Ticari İşler Direktörü': { basamak: [['Muhasebe ve Finans Uzmanı']], hazirlik: true },
  'Muhasebe ve Finans Uzmanı': { basamak: [['Ticari İşler Direktörü']] },
  'İnsan Kaynakları Uzmanı': { basamak: [['İdari İşler Uzmanı']] },
  'İdari İşler Uzmanı': { basamak: [['İnsan Kaynakları Uzmanı']] },
  'Bilgi İşlem Uzmanı': { basamak: [['Ticari İşler Direktörü']] },
  'Hukuk, Risk ve Uyum Direktörü': { basamak: [['Hukuk ve Uyum Uzmanı']], hazirlik: true },
  'Hukuk ve Uyum Uzmanı': { basamak: [['Hukuk, Risk ve Uyum Direktörü']] },
  /**
   * K9C-K4R (CEO 23.12.2026, A; K9C-K4 kalktı): Risk Uzmanının vekili Kalite Uzmanıdır (iç denetimde kalite süreçleri hariç); CEO başka kişi görevlendirebilir.
   * İç denetim bağımsızlığı (YG-1673–YG-1682): Hukuk, Risk ve Uyum Direktörü onay makamı olarak da CEO görevlendirmesiyle de vekil olmaz; Kalite Uzmanı yokken vekili CEO görevlendirir.
   * Kalite süreçleri istisnası (VKL-K1, CEO 23.12.2026, A): iç denetim kaydındaki "Kalite süreci" işaretiyle uygulanır (ic_denetim.kalite_sureci, göç 0660; makam.ts kaliteVekiliMi).
   * Risk Uzmanına vekâlet eden Kalite Uzmanı işaretli kaydı görmez ve işlem yapamaz; kaydın denetçisini CEO görevlendirir (etik_denetim.ts /ic-denetim/:id/ata).
   */
  'Risk Uzmanı': { basamak: [['Kalite Uzmanı']], onayMakamiYok: true, ceoGorevlendirir: { haric: ['Hukuk, Risk ve Uyum Direktörü'] } },
  'Kalite Uzmanı': { basamak: [['Risk Uzmanı']] },
  'Strateji ve Paydaş İlişkileri Direktörü': { basamak: [['Müşteri ve Paydaş Gelişim Uzmanı']], hazirlik: true },
  'Müşteri ve Paydaş Gelişim Uzmanı': { basamak: [['Paydaş Yönetimi Uzmanı']] },
  'Paydaş Yönetimi Uzmanı': { basamak: [['Müşteri ve Paydaş Gelişim Uzmanı']] },
  'Teknik ve Operasyon Direktörü': { basamak: [['Teknik Müdür'], ['Operasyon Müdürü']] },
  'Operasyon Müdürü': { basamak: [['Teknik ve Operasyon Direktörü']] },
  'Dosya Sorumlusu': { basamak: [[AYNI_ROL], ['Operasyon Müdürü']] },
  'Teknik Müdür': { basamak: [['Teknik ve Operasyon Direktörü']] },
  'Teknik Uzman': { basamak: [[AYNI_ROL], ['Teknik Müdür']] },
  'Saha Koordinatörü': { basamak: [[AYNI_ROL], ['Teknik Müdür']] },
  'Tedarik Uzmanı': { basamak: [['Teknik ve Operasyon Direktörü']] },
};

/** DNT-16: rolün uygulanan vekil basamakları: aynı rol, tablo basamakları, onay makamı. Tabloda olmayan rolde aynı rol ve onay makamı. */
export function vekilBasamaklari(rolAdi: string): { roller: readonly string[]; hazirlik: boolean }[] {
  const t = VEKIL_TABLOSU[rolAdi];
  const tablo = (t?.basamak ?? []).filter((x) => !(x.length === 1 && x[0] === AYNI_ROL)).map((roller) => ({ roller, hazirlik: Boolean(t?.hazirlik) }));
  return [{ roller: [AYNI_ROL], hazirlik: false }, ...tablo, ...(t?.onayMakamiYok ? [] : [{ roller: [ONAY_MAKAMI], hazirlik: false }])];
}

/** DNT-16: adayın basamağı (1 en öncelikli) ve vekâletin yalnız hazırlık olup olmadığı; uygun değilse null. */
export function vekilBasamagi(asilRolAdi: string, aday: { rolAdi: string; ayniRol: boolean; onayMakami: boolean }, ceoAtar = false): { basamak: number; hazirlik: boolean } | null {
  const c = VEKIL_TABLOSU[asilRolAdi]?.ceoGorevlendirir;
  if (ceoAtar) return c && aday.rolAdi !== 'CEO' && !c.haric.includes(aday.rolAdi) ? { basamak: 1, hazirlik: false } : null; // CEO görevlendirmesinde sıra yoktur
  const l = vekilBasamaklari(asilRolAdi);
  for (let i = 0; i < l.length; i++) {
    const b = l[i]!;
    if (b.roller.some((r) => (r === AYNI_ROL ? aday.ayniRol : r === ONAY_MAKAMI ? aday.onayMakami : r === CEO_GOREVLENDIRIR ? aday.rolAdi !== 'CEO' : r === aday.rolAdi))) return { basamak: i + 1, hazirlik: b.hazirlik };
  }
  return null;
}

/** İKZ-2 uyumu: kapanan ikiz görev / geçici vekil atamasına bağlı etkin vekâlet kapanır. */
export async function rolVekaletiKapat(db: Pick<Pool | PoolClient, 'query'>, asil: string, rol: string): Promise<void> {
  await db.query(`UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE asil_ref = $1 AND rol_ref = $2 AND durum = 'Aktif'`, [asil, rol]);
}

export function vekaletYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };

  const icKadro = async (): Promise<Satir[]> => (await b.db.query(
    `SELECT a.kullanici_ref AS kullanici, h.ad_soyad, r.kimlik AS rol, r.rol_adi, r.rol_sahibi_birim AS birim, r.kademe FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
      WHERE h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif' AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) ORDER BY h.ad_soyad`)).rows;

  /** DNT-16, YG-1744: uygun adayın vekil tablosundaki basamağı (1 en öncelikli) ve yalnız hazırlık olup olmadığı; uygun değilse null. */
  async function seviyeBilgi(asil: Satir, aday: Satir): Promise<{ basamak: number; hazirlik: boolean } | null> {
    if (aday.kullanici === asil.kullanici) return null;
    return vekilBasamagi(asil.rol_adi, { rolAdi: aday.rol_adi, ayniRol: aday.rol === asil.rol, onayMakami: (await onayMakami(b.db, asil.rol)) === aday.rol }, asil.ceoAtar);
  }
  async function seviye(asil: Satir, aday: Satir): Promise<number | null> { return (await seviyeBilgi(asil, aday))?.basamak ?? null; }
  /** YG-1744: izinli, raporlu ya da bugün aktif vekâleti olan kişi öncelik hesabında aday sayılmaz. */
  async function kisiYok(k: string): Promise<boolean> {
    return Boolean((await b.db.query(`SELECT 1 FROM kullanici_hesabi h LEFT JOIN personel_karti p ON p.kullanici_ref = h.kimlik WHERE h.kimlik = $1 AND (p.personel_durumu IN ('İzinli', 'Raporlu', 'Görevlendirmede') OR EXISTS (SELECT 1 FROM vekalet v WHERE v.asil_ref = h.kimlik AND v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date))`, [k])).rowCount);
  }
  /** YG-1744: kadrodaki en öncelikli basamak; daha alt basamaktan vekil seçilemez. */
  async function enIyiSeviye(asil: Satir, kadro: Satir[]): Promise<number | null> {
    let en: number | null = null;
    for (const k of kadro) { if (await kisiYok(k.kullanici)) continue; const s = await seviye(asil, k); if (s !== null && (en === null || s < en)) en = s; }
    return en;
  }

  /** Vekili birim amiri atar (YG-1478). */
  async function altimdakiler(kullanici: string) {
    const benim = new Set((await kullaniciRolleri(b.db, kullanici)).map((r) => r.kimlik));
    const kadro = await icKadro(); const alt: Satir[] = [];
    for (const k of kadro) if (benim.has(await onayMakami(b.db, k.rol)) && (k.kullanici !== kullanici || k.rol_adi === 'CEO')) alt.push(k);
    // K9C-K4R: tabloda "CEO başka kişi görevlendirebilir" olan rolde (Risk Uzmanı) CEO her zaman vekil görevlendirebilir.
    if ((await kullaniciRolleri(b.db, kullanici)).some((r) => r.rol_adi === 'CEO'))
      for (const k of kadro) if (VEKIL_TABLOSU[k.rol_adi]?.ceoGorevlendirir && k.kullanici !== kullanici && !alt.some((x) => x.kullanici === k.kullanici && x.rol === k.rol)) alt.push({ ...k, ceoAtar: true });
    return { alt, kadro };
  }

  // YG-1057: genel vekâlet tablosu; yürürlükteki rol vekâletleri ve izindeki personelin dosya/görev vekilleri. Neden (izin türü, hastalık) gösterilmez.
  s.get('/vekalet/tablo', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    return (await b.db.query(`SELECT 'Rol Vekâleti' tur, a.ad_soyad asil, w.ad_soyad vekil, r.rol_adi kapsam, v.baslangic_tarihi::text baslangic, v.bitis_tarihi::text bitis
        FROM vekalet v JOIN kullanici_hesabi a ON a.kimlik = v.asil_ref JOIN kullanici_hesabi w ON w.kimlik = v.vekil_ref JOIN rol r ON r.kimlik = v.rol_ref WHERE v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date
      UNION ALL
      SELECT 'Dosya ve Görev Vekâleti', a.ad_soyad, w.ad_soyad, (SELECT count(*) FILTER (WHERE d.tur = 'Dosya') || ' dosya · ' || count(*) FILTER (WHERE d.tur = 'Görev') || ' görev' FROM izin_devri d WHERE d.izin_ref = t.kimlik), t.baslangic::text, t.bitis::text
        FROM izin_talebi t JOIN kullanici_hesabi a ON a.kimlik = t.personel_ref JOIN kullanici_hesabi w ON w.kimlik = t.vekil_ref WHERE t.devir_zamani IS NOT NULL AND t.geri_zamani IS NULL
      ORDER BY 1 DESC, 2 LIMIT 200`)).rows;
  });
  s.get('/vekalet', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    const { alt, kadro } = await altimdakiler(o.kullanici);
    const secenek = [];
    for (const a of alt) {
      const vekiller: { kimlik: string; ad: string; rol: string }[] = [];
      const en = await enIyiSeviye(a, kadro); // YG-1744: yalnız en öncelikli basamaktaki adaylar
      for (const k of kadro) if (en !== null && (await seviye(a, k)) === en && !vekiller.some((v) => v.kimlik === k.kullanici) && !(await kisiYok(k.kullanici))) vekiller.push({ kimlik: k.kullanici, ad: k.ad_soyad, rol: k.rol_adi }); // YG-1478: yalnız görevde olanlar
      secenek.push({ kimlik: a.kullanici, ad: a.ad_soyad, rol: a.rol, rolAdi: a.rol_adi, vekiller });
    }
    const l = await b.db.query(
      `SELECT v.kimlik, v.baslangic_tarihi::text AS baslangic, v.bitis_tarihi::text AS bitis, v.durum, CASE WHEN v.vekalet_nedeni = 'Diğer' THEN 'Diğer: ' || v.neden_aciklamasi ELSE v.vekalet_nedeni END AS neden, a.ad_soyad AS asil, w.ad_soyad AS vekil, r.rol_adi AS rol, v.atayan_ref = $1 AS benim
         FROM vekalet v JOIN kullanici_hesabi a ON a.kimlik = v.asil_ref JOIN kullanici_hesabi w ON w.kimlik = v.vekil_ref JOIN rol r ON r.kimlik = v.rol_ref
        WHERE $1 IN (v.asil_ref, v.vekil_ref, v.atayan_ref) ORDER BY v.olusturma_zamani DESC LIMIT 50`, [o.kullanici]);
    return { secenek, kayitlar: l.rows };
  });

  s.post('/vekalet', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    const { asil, rol, vekil, neden, kapsam, baslangic, bitis, nedenAciklamasi } = (i.body ?? {}) as Record<string, string | undefined>;
    if (!asil || !rol || !vekil || !neden || !kapsam?.trim() || !baslangic || !bitis) return y.code(400).send({ hata: 'Asıl görevli, vekil, neden, kapsam ve tarihler zorunludur.' });
    if (!NEDEN.includes(neden)) return y.code(400).send({ hata: 'Geçersiz neden.' });
    if (neden === 'Diğer' && (nedenAciklamasi?.trim().length ?? 0) < 5) return y.code(400).send({ hata: 'Diğer seçildiğinde vekâlet gerekçesini yazınız.' });
    const d1 = new Date(baslangic), d2 = new Date(bitis);
    const gun = (d2.getTime() - d1.getTime()) / 86_400_000;
    if (!Number.isFinite(gun) || gun < 0) return y.code(400).send({ hata: 'Tarihler geçersizdir.' });
    if (gun > EN_COK_GUN) return y.code(400).send({ hata: 'Vekâlet en fazla 30 gün olabilir.' });
    const { alt, kadro } = await altimdakiler(o.kullanici);
    const a = alt.find((x) => x.kullanici === asil && x.rol === rol);
    if (!a) return y.code(403).send({ hata: 'Bu görevli için vekil atama yetkiniz bulunmamaktadır.' });
    const adaylar = kadro.filter((k) => k.kullanici === vekil);
    let sb: { basamak: number; hazirlik: boolean } | null = null; for (const k of adaylar) { const s = await seviyeBilgi(a, k); if (s && (!sb || s.basamak < sb.basamak)) sb = s; }
    const uygun = sb !== null; const sv = sb?.basamak ?? null;
    if (!uygun && VEKIL_TABLOSU[a.rol_adi]?.ceoGorevlendirir && !a.ceoAtar && (await enIyiSeviye(a, kadro)) === null) return y.code(400).send({ hata: 'Görevde tablo vekili bulunmadığından vekili CEO görevlendirir.' }); // K9C-K4R
    if (!uygun) return y.code(400).send({ hata: 'Bu role vekâlet için başka bir kişi seçmenizi rica ederiz.' });
    if (await kisiYok(vekil)) return y.code(400).send({ hata: 'Seçilen kişi izinli, raporlu, görevlendirmede veya kendisi vekâlete bırakılmış; görevde olan bir kişi seçmenizi rica ederiz.' }); // YG-1478
    { const en = await enIyiSeviye(a, kadro); if (en !== null && sv! > en) return y.code(400).send({ hata: 'Öncelikli vekil adayı vardır (Sıra: aynı rol, vekil tablosu, onay makamı); listeden seçiniz.' }); } // YG-1744
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const cakisan = await c.query(`SELECT 1 FROM vekalet WHERE asil_ref = $1 AND rol_ref = $2 AND durum = 'Aktif' AND baslangic_tarihi <= $4 AND bitis_tarihi >= $3`, [asil, rol, baslangic, bitis]);
      if (cakisan.rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu tarihlerde görevlinin aktif vekâleti bulunmaktadır.' }); }
      const id = await kayitNo(c, 'VKL');
      // YG-1058, DNT-16: vekil tablosunda "yalnız hazırlık" işaretli Direktör vekili hazırlık yapar; makamın onayları GMY'ye gider (aynı rolden ya da onay makamından vekil tam vekildir).
      const hazirlik = Boolean(sb?.hazirlik);
      await c.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref, yalniz_hazirlik, neden_aciklamasi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [id, asil, vekil, rol, neden, kapsam.trim(), baslangic, bitis, o.kullanici, hazirlik, neden === 'Diğer' ? nedenAciklamasi!.trim() : null]);
      await bildir(c, { olay: `vekalet:${id}`, kullanicilar: [asil, vekil], baslik: `Vekâlet · ${id}`, ozet: `${a.rol_adi} · ${baslangic.split('-').reverse().join('.')} – ${bitis.split('-').reverse().join('.')}` });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Vekâlet Atandı', nesneTuru: 'vekalet', nesneKimligi: id, yeni: { asil, vekil, rol, baslangic, bitis }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: id };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.post('/vekalet/:id/bitir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const r = await b.db.query(`UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE kimlik = $1 AND atayan_ref = $2 AND durum = 'Aktif' RETURNING vekil_ref`, [id, o.kullanici]);
    if (!r.rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Vekâlet Sonlandırıldı', nesneTuru: 'vekalet', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}

import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;

/**
 * YG-1398, YG-1399, YG-940: eğitim ortamı canlıdan ayrı bir veritabanında aynı kodla çalışır (YATONET_ORTAM=egitim).
 * Bu ortamda gerçek kişilere SMS, e-posta, WhatsApp, sigorta e-postası veya ödeme teknik olarak üretilmez; ekranlarda kalıcı EĞİTİM işareti görünür.
 */
export const egitimOrtami = (): boolean => process.env.YATONET_ORTAM === 'egitim';
const uretim = (): boolean => process.env.YATONET_ORTAM === 'uretim';

/** Eğitim ortamında başarı kaydının yazılacağı canlı veritabanı bağlantısı (yalnız egitim_basarisi tablosuna yazılır). */
let canliDb: Pool | null = null;
export const egitimCanliBagla = (p: Pool | null) => { canliDb = p; };

type Secenek = { metin: string; dogru?: boolean; durdurur?: string };
type Adim = { rol: string; durum: string; soru: string; puan: number; secenekler: Secenek[]; aciklama: string };
type Senaryo = { kod: string; ad: string; ozet: string; sure_dk: number; gecme_orani: string; dosya: Record<string, string>; adimlar: Adim[] };

const adimGoster = (s: Senaryo, n: number) => { const a = s.adimlar[n]; return a ? { no: n + 1, toplam: s.adimlar.length, rol: a.rol, durum: a.durum, soru: a.soru, puan: a.puan, secenekler: a.secenekler.map((x) => x.metin) } : null; };

/**
 * SIM-K1 (CEO 15.12.2026): zorunlu senaryo sayısı tek sayı değil, role göredir. Bir senaryonun ana rolü o senaryoda en çok adımı yanıtlayan roldür (eşitlikte hepsi).
 * Rolün zorunlu senaryoları, ana rolü olduğu etkin senaryolardır; yeni senaryo eklendikçe liste kendiliğinden güncellenir. İkiz görevli kişi tüm rollerinin birleşimini tamamlar.
 */
export async function rolZorunluSenaryolari(db: Db, roller: string[]): Promise<{ kod: string; ad: string; sure_dk: number; roller: string[] }[]> {
  if (!roller.length) return [];
  // U2-042 (K37): senaryo dosya bilgisinde zorunluRoller verilmişse ana roller bunlardır (ör. EGT-HSR-02 altı LGM adımı: Operasyon Müdürü, Dosya Sorumlusu, Teknik Müdür,
  // Teknik Uzman, Muhasebe ve Finans Uzmanı); sıra 0 olduğundan listede en öndedir.
  return (await db.query(`WITH c AS (SELECT s.kod, a->>'rol' rol, count(*) n FROM egitim_senaryosu s, jsonb_array_elements(s.adimlar) a WHERE s.aktif GROUP BY 1, 2),
      m AS (SELECT kod, max(n) mx FROM c GROUP BY kod),
      z AS (SELECT s.kod, r rol FROM egitim_senaryosu s, jsonb_array_elements_text(CASE WHEN jsonb_typeof(s.dosya->'zorunluRoller') = 'array' THEN s.dosya->'zorunluRoller' ELSE '[]'::jsonb END) r WHERE s.aktif),
      x AS (SELECT c.kod, c.rol FROM c JOIN m USING (kod) WHERE c.n = m.mx AND NOT EXISTS (SELECT 1 FROM z WHERE z.kod = c.kod) UNION SELECT kod, rol FROM z)
    SELECT s.kod, s.ad, s.sure_dk, array_agg(x.rol ORDER BY x.rol) roller FROM x JOIN egitim_senaryosu s ON s.kod = x.kod
    WHERE x.rol = ANY($1::text[]) GROUP BY s.kod, s.ad, s.sure_dk, s.sira ORDER BY s.sira`, [roller])).rows;
}
const etkinRoller = async (db: Db, kullanici: string) => (await db.query(`SELECT DISTINCT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [kullanici])).rows.map((x) => x.rol_adi as string);

/** YG-1399, V-1109, SIM-K1: yeni personel ilk gerçek dosyasından önce rollerinin zorunlu senaryolarını başarıyla tamamlamış olmalıdır. Parametre kapıyı açar (1) veya kapatır (0); kapı yalnız parametrenin geçerlilik tarihinden sonra işe girenlere uygulanır. */
export async function egitimKapisi(db: Db, kullanici: string): Promise<string | null> {
  const p = (await db.query(`SELECT deger, gecerlilik FROM sistem_parametresi WHERE kod = 'egitim_kapisi_senaryo'`)).rows[0];
  if (!p || Number(p.deger) <= 0) return null;
  const k = (await db.query(`SELECT h.e_posta eposta FROM personel_karti k JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref WHERE k.kullanici_ref = $1 AND k.ise_giris_tarihi >= $2 AND k.personel_durumu <> 'Ayrıldı'`, [kullanici, p.gecerlilik])).rows[0];
  if (!k) return null;
  if ((await db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE kullanici_ref = $1 LIMIT 1`, [kullanici])).rowCount) return null; // yalnız ilk gerçek dosya
  const zorunlu = await rolZorunluSenaryolari(db, await etkinRoller(db, kullanici));
  if (!zorunlu.length) return null;
  const gecti = new Set((await db.query(`SELECT senaryo_kod FROM egitim_basarisi WHERE lower(eposta) = lower($1)`, [k.eposta])).rows.map((x) => x.senaryo_kod as string));
  const eksik = zorunlu.filter((x) => !gecti.has(x.kod));
  return eksik.length ? `Kişi ilk gerçek dosyasından önce rolünün ${zorunlu.length} zorunlu eğitim senaryosunu başarıyla tamamlamalıdır (Tamamlanan: ${zorunlu.length - eksik.length}; sıradaki: ${eksik.slice(0, 3).map((x) => x.kod).join(', ')}).` : null;
}

/** YG-1108: kabul edilen yapay zekâ senaryosu pasif taslak olarak eklenir; etkinleştirme ayrı karardır. Kod EGT-Y-<sıra>; süre 15 dakika, geçme oranı mevcut senaryolardaki gibi 0,8 (V-1292). */
export async function senaryoTaslagiEkle(c: Pool | PoolClient, s: { ad: string; ozet: string; dosya: Record<string, string>; adimlar: unknown[] }): Promise<string> {
  const sira = Number((await c.query(`SELECT coalesce(max(sira), 0) + 1 n FROM egitim_senaryosu`)).rows[0].n);
  const kod = `EGT-Y-${String(sira).padStart(3, '0')}`;
  await c.query(`INSERT INTO egitim_senaryosu (kod, ad, ozet, sira, sure_dk, gecme_orani, dosya, adimlar, aktif) VALUES ($1,$2,$3,$4,15,0.8,$5,$6,false)`, [kod, s.ad, s.ozet, sira, JSON.stringify({ no: kod, ...s.dosya }), JSON.stringify(s.adimlar)]);
  return kod;
}

export function egitimYollari(s: FastifyInstance, b: Baglam) {
  // Oturum gerektirmez: giriş ekranı da EĞİTİM işaretini gösterir.
  s.get('/ortam', async () => ({ ortam: egitimOrtami() ? 'egitim' : uretim() ? 'uretim' : 'gelistirme' }));

  // Senaryolar canlı (üretim) ortamda oynanmaz; yalnız iç kullanıcılar içindir (YG-1398).
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const izinli = (g: string) => !uretim() && g === 'LGM İç Rolü';
  const senaryo = async (kod: string) => (await b.db.query(`SELECT kod, ad, ozet, sure_dk, gecme_orani::text, dosya, adimlar FROM egitim_senaryosu WHERE kod = $1 AND aktif`, [kod])).rows[0] as Senaryo | undefined;
  const eposta = async (k: string) => (await b.db.query(`SELECT e_posta eposta FROM kullanici_hesabi WHERE kimlik = $1`, [k])).rows[0]?.eposta as string;

  s.get('/egitim/senaryolar', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const l = (await b.db.query(`SELECT s.kod, s.ad, s.ozet, s.sure_dk, jsonb_array_length(s.adimlar) adim, ARRAY(SELECT DISTINCT x->>'rol' FROM jsonb_array_elements(s.adimlar) x ORDER BY 1) roller,
        (SELECT max(d.puan * 100 / d.azami) FROM egitim_denemesi d WHERE d.senaryo_kod = s.kod AND d.kullanici_ref = $1 AND d.durum IN ('Geçti', 'Kaldı')) en_iyi,
        EXISTS (SELECT 1 FROM egitim_denemesi d WHERE d.senaryo_kod = s.kod AND d.kullanici_ref = $1 AND d.durum = 'Geçti') basarili,
        (SELECT d.kimlik FROM egitim_denemesi d WHERE d.senaryo_kod = s.kod AND d.kullanici_ref = $1 AND d.durum = 'Sürüyor') suren
      FROM egitim_senaryosu s WHERE s.aktif ORDER BY s.sira`, [o.kullanici])).rows;
    const kapiAcik = Number((await b.db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'egitim_kapisi_senaryo'`)).rows[0]?.deger ?? 0) > 0;
    // SIM-1: "Rolüme Uygun" süzgeci için kişinin etkin rolleri; SIM-K1: rollerin zorunlu senaryoları
    const rollerim = await etkinRoller(b.db, o.kullanici);
    const zorunlu = new Set((await rolZorunluSenaryolari(b.db, rollerim)).map((x) => x.kod));
    const sn = l.map((x) => ({ ...x, zorunlu: zorunlu.has(x.kod) }));
    return { ortam: egitimOrtami() ? 'egitim' : 'gelistirme', kapiAcik, kapi: zorunlu.size, zorunluBasarili: sn.filter((x) => x.zorunlu && x.basarili).length, basarili: l.filter((x) => x.basarili).length, rollerim, senaryolar: sn };
  });

  // SIM-K1: rollere göre zorunlu senaryo sayısı ve toplam süresi (iç kullanıcılar görür; yeni personelin hazırlık süresini planlamak için).
  s.get('/egitim/rol-zorunlu', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const roller = (await b.db.query(`SELECT rol_adi FROM rol WHERE kullanici_gruplari = 'LGM İç Rolü' AND rol_durumu = 'Aktif' ORDER BY rol_adi`)).rows.map((x) => x.rol_adi as string);
    const l = await rolZorunluSenaryolari(b.db, roller);
    return roller.map((r) => { const z = l.filter((x) => x.roller.includes(r)); return { rol: r, adet: z.length, sureDk: z.reduce((t, x) => t + x.sure_dk, 0), senaryolar: z.map((x) => ({ kod: x.kod, ad: x.ad })) }; });
  });

  // Başlat: süren deneme varsa kaldığı adımdan döner; sıfırla ile baştan başlanır (YG-1399).
  s.post('/egitim/senaryo/:kod/basla', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const sn = await senaryo((i.params as { kod: string }).kod); if (!sn) return y.code(404).send({ hata: 'Bulunamadı.' });
    let d = (await b.db.query(`SELECT kimlik, adim, puan, durdurma, baslangic FROM egitim_denemesi WHERE kullanici_ref = $1 AND senaryo_kod = $2 AND durum = 'Sürüyor'`, [o.kullanici, sn.kod])).rows[0];
    if (!d) d = (await b.db.query(`INSERT INTO egitim_denemesi (kullanici_ref, senaryo_kod, azami) VALUES ($1,$2,$3) RETURNING kimlik, adim, puan, durdurma, baslangic`, [o.kullanici, sn.kod, sn.adimlar.reduce((t, a) => t + a.puan, 0)])).rows[0];
    return { deneme: d.kimlik, ad: sn.ad, dosya: sn.dosya, sureDk: sn.sure_dk, baslangic: d.baslangic, puan: d.puan, durdurma: d.durdurma, adim: adimGoster(sn, d.adim) };
  });

  // Cevap: doğru seçenek puan kazandırır; engellenmesi gereken işlemde sistem kullanıcıyı durdurur ve durdurma sayılır.
  s.post('/egitim/deneme/:id/cevap', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const { id } = i.params as { id: string }; const { secim } = (i.body ?? {}) as { secim?: number };
    if (!/^[0-9a-f-]{36}$/.test(id)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const d = (await c.query(`SELECT kimlik, senaryo_kod, adim, puan, azami, durdurma, cevaplar, baslangic FROM egitim_denemesi WHERE kimlik = $1 AND kullanici_ref = $2 AND durum = 'Sürüyor' FOR UPDATE`, [id, o.kullanici])).rows[0];
      if (!d) { await c.query('ROLLBACK'); return y.code(404).send({ hata: 'Bulunamadı.' }); }
      const sn = await senaryo(d.senaryo_kod); const a = sn?.adimlar[d.adim];
      if (!sn || !a) { await c.query('ROLLBACK'); return y.code(404).send({ hata: 'Bulunamadı.' }); }
      if (!Number.isInteger(secim) || secim! < 0 || secim! >= a.secenekler.length) { await c.query('ROLLBACK'); return y.code(400).send({ hata: 'Bir seçenek seçiniz.' }); }
      const sc = a.secenekler[secim!]!; const dogru = Boolean(sc.dogru); const durduruldu = !dogru && Boolean(sc.durdurur);
      const puan = d.puan + (dogru ? a.puan : 0); const durdurma = d.durdurma + (durduruldu ? 1 : 0); const sonraki = d.adim + 1;
      const cevaplar = [...d.cevaplar, { adim: d.adim + 1, secim, dogru, durduruldu }];
      const sureSn = Math.round((Date.now() - new Date(d.baslangic).getTime()) / 1000);
      let sonuc: null | { durum: string; puan: number; azami: number; sureSn: number; sureAsildi: boolean } = null;
      if (sonraki >= sn.adimlar.length) {
        const sureAsildi = sureSn > sn.sure_dk * 60; const basarili = !sureAsildi && puan >= Math.ceil(d.azami * Number(sn.gecme_orani));
        sonuc = { durum: basarili ? 'Geçti' : 'Kaldı', puan, azami: d.azami, sureSn, sureAsildi };
        await c.query(`UPDATE egitim_denemesi SET adim = $2, puan = $3, durdurma = $4, cevaplar = $5, durum = $6, bitis = now() WHERE kimlik = $1`, [id, sonraki, puan, durdurma, JSON.stringify(cevaplar), sonuc.durum]);
        if (basarili) { // Başarı canlı veritabanına (eğitim ortamında) ya da aynı veritabanına yazılır; en iyi puan korunur.
          const hedef = egitimOrtami() && canliDb ? canliDb : c;
          await hedef.query(`INSERT INTO egitim_basarisi (eposta, senaryo_kod, puan, azami, sure_sn) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (eposta, senaryo_kod) DO UPDATE SET puan = greatest(egitim_basarisi.puan, EXCLUDED.puan), zaman = now()`, [await eposta(o.kullanici), sn.kod, puan, d.azami, sureSn]);
        }
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eğitim Senaryosu Tamamlandı', nesneTuru: 'Eğitim Senaryosu', nesneKimligi: sn.kod, yeni: sonuc, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      } else await c.query(`UPDATE egitim_denemesi SET adim = $2, puan = $3, durdurma = $4, cevaplar = $5 WHERE kimlik = $1`, [id, sonraki, puan, durdurma, JSON.stringify(cevaplar)]);
      await c.query('COMMIT');
      return { dogru, durduruldu, sistemMesaji: durduruldu ? sc.durdurur : null, dogruCevap: a.secenekler.find((x) => x.dogru)?.metin ?? null, aciklama: a.aciklama, puan, durdurma, adim: sonuc ? null : adimGoster(sn, sonraki), sonuc };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });

  // ---- SIM-2 (CEO 11.12.2026): çoklu simülasyon. Eğitmen (Müdür ve üstü veya İK) senaryodaki her rolü bir personele atar;
  // her adımı yalnız o rolün kişisi yanıtlar, diğerleri izler. Kişi kendi adımlarında geçme oranını tutturursa başarı kaydı yazılır.
  const EGITMEN_KADEME = ['CEO', 'Genel Müdür Yardımcısı', 'Direktör', 'Müdür'];
  const egitmenMi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND (r.kademe = ANY($2::text[]) OR r.rol_adi LIKE 'İnsan Kaynakları%') LIMIT 1`, [k, EGITMEN_KADEME])).rowCount);
  const senaryoRolleri = (sn: Senaryo) => [...new Set(sn.adimlar.map((a) => a.rol))];
  const oturumGetir = async (id: string, k: string) => {
    if (!/^[0-9a-f-]{36}$/.test(id)) return null;
    const ot = (await b.db.query(`SELECT o.*, h.ad_soyad kuran FROM egitim_oturumu o JOIN kullanici_hesabi h ON h.kimlik = o.kuran_ref WHERE o.kimlik = $1`, [id])).rows[0]; if (!ot) return null;
    const kat = (await b.db.query(`SELECT k.rol, k.kullanici_ref, k.puan, k.azami, h.ad_soyad FROM egitim_oturum_katilimci k JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref WHERE k.oturum_ref = $1 ORDER BY k.rol`, [id])).rows;
    if (ot.kuran_ref !== k && !kat.some((x) => x.kullanici_ref === k)) return null; // yalnız eğitmen ve katılımcılar görür
    return { ot, kat };
  };
  s.get('/egitim/oturumlar', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const egitmen = await egitmenMi(o.kullanici);
    const oturumlar = (await b.db.query(`SELECT o.kimlik, o.senaryo_kod, s.ad, o.durum, o.adim, jsonb_array_length(s.adimlar) toplam, o.baslangic, h.ad_soyad kuran, o.kuran_ref = $1 benim,
        (SELECT string_agg(DISTINCT x.ad_soyad, ', ') FROM egitim_oturum_katilimci k JOIN kullanici_hesabi x ON x.kimlik = k.kullanici_ref WHERE k.oturum_ref = o.kimlik) katilimcilar
      FROM egitim_oturumu o JOIN egitim_senaryosu s ON s.kod = o.senaryo_kod JOIN kullanici_hesabi h ON h.kimlik = o.kuran_ref
      WHERE o.kuran_ref = $1 OR EXISTS (SELECT 1 FROM egitim_oturum_katilimci k WHERE k.oturum_ref = o.kimlik AND k.kullanici_ref = $1) ORDER BY o.durum = 'Sürüyor' DESC, o.baslangic DESC LIMIT 30`, [o.kullanici])).rows;
    const senaryolar = egitmen ? (await b.db.query(`SELECT kod, ad, adimlar FROM egitim_senaryosu WHERE aktif ORDER BY sira`)).rows.map((x) => ({ kod: x.kod, ad: x.ad, roller: senaryoRolleri(x as Senaryo) })) : [];
    const personel = egitmen ? (await b.db.query(`SELECT DISTINCT h.kimlik, h.ad_soyad FROM kullanici_hesabi h JOIN rol_atamasi a ON a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} JOIN rol r ON r.kimlik = a.rol_ref WHERE h.hesap_durumu = 'Aktif' AND r.kullanici_gruplari = 'LGM İç Rolü' ORDER BY h.ad_soyad`)).rows : [];
    return { egitmen, oturumlar, senaryolar, personel };
  });
  s.post('/egitim/oturum', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    if (!(await egitmenMi(o.kullanici))) return y.code(403).send({ hata: 'Çoklu simülasyonu Müdür ve üstü kademe veya İnsan Kaynakları kurar.' });
    const g = (i.body ?? {}) as { senaryo?: string; atamalar?: Record<string, string> };
    const sn = await senaryo(g.senaryo ?? ''); if (!sn) return y.code(404).send({ hata: 'Senaryo bulunamadı.' });
    const roller = senaryoRolleri(sn); const at = g.atamalar ?? {};
    const eksik = roller.filter((r) => !at[r]); if (eksik.length) return y.code(400).send({ hata: `Her role bir kişi atayınız: ${eksik.join(', ')}.` });
    const kisiler = [...new Set(roller.map((r) => at[r]!))];
    if ((await b.db.query(`SELECT count(*)::int n FROM kullanici_hesabi WHERE kimlik = ANY($1::text[]) AND hesap_durumu = 'Aktif'`, [kisiler])).rows[0].n !== kisiler.length) return y.code(400).send({ hata: 'Atanan kişileri listeden seçiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const id = (await c.query(`INSERT INTO egitim_oturumu (senaryo_kod, kuran_ref) VALUES ($1,$2) RETURNING kimlik`, [sn.kod, o.kullanici])).rows[0].kimlik as string;
      for (const r of roller) await c.query(`INSERT INTO egitim_oturum_katilimci (oturum_ref, rol, kullanici_ref, azami) VALUES ($1,$2,$3,$4)`, [id, r, at[r], sn.adimlar.filter((a) => a.rol === r).reduce((t, a) => t + a.puan, 0)]);
      await bildir(c, { olay: `egitim-oturumu:${id}`, kullanicilar: kisiler.filter((x) => x !== o.kullanici), baslik: `Çoklu Simülasyon: ${sn.ad}`, ozet: 'Çoklu simülasyon oturumu başladı; sıra size geldiğinde rolünüzün adımını yanıtlarsınız.' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Çoklu Simülasyon Kuruldu', nesneTuru: 'Eğitim Senaryosu', nesneKimligi: sn.kod, yeni: { oturum: id, atamalar: at }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: id };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
  s.get('/egitim/oturum/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const r = await oturumGetir((i.params as { id: string }).id, o.kullanici); if (!r) return y.code(404).send({ hata: 'Bulunamadı.' });
    const sn = (await b.db.query(`SELECT kod, ad, ozet, sure_dk, gecme_orani::text, dosya, adimlar FROM egitim_senaryosu WHERE kod = $1`, [r.ot.senaryo_kod])).rows[0] as Senaryo;
    const adim = r.ot.durum === 'Sürüyor' ? adimGoster(sn, r.ot.adim) : null;
    const sira = adim ? r.kat.find((k) => k.rol === adim.rol) : null;
    const gecmis = (r.ot.cevaplar as { adim: number; rol: string; ad_soyad: string; secim: number; dogru: boolean; durduruldu: boolean }[]).map((x) => { const a = sn.adimlar[x.adim - 1]!; return { ...x, soru: a.soru, secim: a.secenekler[x.secim]?.metin, dogruCevap: a.secenekler.find((z) => z.dogru)?.metin ?? null, aciklama: a.aciklama, sistemMesaji: x.durduruldu ? a.secenekler[x.secim]?.durdurur ?? null : null }; });
    return { kimlik: r.ot.kimlik, ad: sn.ad, dosya: sn.dosya, sureDk: sn.sure_dk, durum: r.ot.durum, baslangic: r.ot.baslangic, kuran: r.ot.kuran, benimOturumum: r.ot.kuran_ref === o.kullanici,
      katilimcilar: r.kat.map((k) => ({ rol: k.rol, ad: k.ad_soyad, ben: k.kullanici_ref === o.kullanici, puan: k.puan, azami: k.azami, gecti: r.ot.durum === 'Tamamlandı' ? k.puan >= Math.ceil(k.azami * Number(sn.gecme_orani)) : null })),
      adim, siraBende: Boolean(sira && sira.kullanici_ref === o.kullanici), siradaki: sira ? { rol: sira.rol, ad: sira.ad_soyad } : null, gecmis };
  });
  s.post('/egitim/oturum/:id/cevap', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const { id } = i.params as { id: string }; const { secim } = (i.body ?? {}) as { secim?: number };
    if (!/^[0-9a-f-]{36}$/.test(id)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const ot = (await c.query(`SELECT * FROM egitim_oturumu WHERE kimlik = $1 AND durum = 'Sürüyor' FOR UPDATE`, [id])).rows[0];
      if (!ot) { await c.query('ROLLBACK'); return y.code(404).send({ hata: 'Oturum bulunamadı veya sona erdi.' }); }
      const sn = (await c.query(`SELECT kod, ad, sure_dk, gecme_orani::text, adimlar FROM egitim_senaryosu WHERE kod = $1`, [ot.senaryo_kod])).rows[0] as Senaryo; const a = sn.adimlar[ot.adim]!;
      const k = (await c.query(`SELECT k.kullanici_ref, h.ad_soyad FROM egitim_oturum_katilimci k JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref WHERE k.oturum_ref = $1 AND k.rol = $2`, [id, a.rol])).rows[0];
      if (!k || k.kullanici_ref !== o.kullanici) { await c.query('ROLLBACK'); return y.code(409).send({ hata: `Bu adımı ${a.rol} rolündeki katılımcı yanıtlar.` }); }
      if (!Number.isInteger(secim) || secim! < 0 || secim! >= a.secenekler.length) { await c.query('ROLLBACK'); return y.code(400).send({ hata: 'Bir seçenek seçiniz.' }); }
      const sc = a.secenekler[secim!]!; const dogru = Boolean(sc.dogru); const durduruldu = !dogru && Boolean(sc.durdurur);
      if (dogru) await c.query(`UPDATE egitim_oturum_katilimci SET puan = puan + $3 WHERE oturum_ref = $1 AND rol = $2`, [id, a.rol, a.puan]);
      const cevaplar = [...ot.cevaplar, { adim: ot.adim + 1, rol: a.rol, ad_soyad: k.ad_soyad, secim, dogru, durduruldu }]; const sonraki = ot.adim + 1; const bitti = sonraki >= sn.adimlar.length;
      await c.query(`UPDATE egitim_oturumu SET adim = $2, cevaplar = $3, durum = CASE WHEN $4 THEN 'Tamamlandı' ELSE durum END, bitis = CASE WHEN $4 THEN now() END WHERE kimlik = $1`, [id, sonraki, JSON.stringify(cevaplar), bitti]);
      if (bitti) { // kişi kendi adımlarında geçme oranını tutturduysa ve süre aşılmadıysa başarı kaydı (tek kişilik senaryoyla aynı kayıt)
        const sureSn = Math.round((Date.now() - new Date(ot.baslangic).getTime()) / 1000); const sureAsildi = sureSn > sn.sure_dk * 60;
        for (const x of (await c.query(`SELECT k.kullanici_ref, sum(k.puan)::int puan, sum(k.azami)::int azami, h.e_posta FROM egitim_oturum_katilimci k JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref WHERE k.oturum_ref = $1 GROUP BY k.kullanici_ref, h.e_posta`, [id])).rows) {
          if (sureAsildi || x.azami === 0 || x.puan < Math.ceil(x.azami * Number(sn.gecme_orani))) continue;
          const hedef = egitimOrtami() && canliDb ? canliDb : c;
          await hedef.query(`INSERT INTO egitim_basarisi (eposta, senaryo_kod, puan, azami, sure_sn) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (eposta, senaryo_kod) DO UPDATE SET puan = greatest(egitim_basarisi.puan, EXCLUDED.puan), zaman = now()`, [x.e_posta, sn.kod, x.puan, x.azami, sureSn]);
        }
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Çoklu Simülasyon Tamamlandı', nesneTuru: 'Eğitim Senaryosu', nesneKimligi: sn.kod, yeni: { oturum: id }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      }
      await c.query('COMMIT');
      return { dogru, durduruldu, sistemMesaji: durduruldu ? sc.durdurur : null, aciklama: a.aciklama, bitti };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
  s.post('/egitim/oturum/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const { id } = i.params as { id: string }; if (!/^[0-9a-f-]{36}$/.test(id)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const r = await b.db.query(`UPDATE egitim_oturumu SET durum = 'İptal', bitis = now() WHERE kimlik = $1 AND kuran_ref = $2 AND durum = 'Sürüyor' RETURNING kimlik`, [id, o.kullanici]);
    if (!r.rowCount) return y.code(404).send({ hata: 'Oturum bulunamadı veya iptal yetkiniz yok.' });
    return { tamam: true };
  });

  // Sıfırla: süren deneme kapanır, senaryo baştan başlar (YG-1399).
  s.post('/egitim/senaryo/:kod/sifirla', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!izinli(o.grup)) return y.code(404).send({ hata: 'Bulunamadı.' });
    const { kod } = i.params as { kod: string };
    await b.db.query(`UPDATE egitim_denemesi SET durum = 'İptal', bitis = now() WHERE kullanici_ref = $1 AND senaryo_kod = $2 AND durum = 'Sürüyor'`, [o.kullanici, kod]);
    return { tamam: true };
  });
}

import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { asilRolIsaretle, ikizAtamaDuzelt, ikizRolAta, planDisiGeciciKapat } from './erisim_arayuz.js';
import { rolVekaletiKapat } from './vekalet.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { isGunuSonu } from './teklif.js';

type Db = Pool | PoolClient;
const GECICI = `('Geçici Vekil', 'İkiz Görev')`;
const KART = 'Rol Devri';

/**
 * ROL-2: kişiye bağlı açık işler. Rol kapanınca bu kayıtlar yeni sahibine atayan makamın göreviyle aktarılır; atama dosya ekranındaki olağan
 * kurallarla (devir notu, eğitim, kapasite, görev ayrılığı) yapılır, bu yüzden otomatik yazılmaz.
 */
const DOSYA_ROLLERI: Record<string, { ekip: string[]; atayan: string }> = {
  'Dosya Sorumlusu': { ekip: ['Dosya Sorumlusu', 'Yedek Sorumlu'], atayan: 'Operasyon Müdürü' },
  'Operasyon Müdürü': { ekip: ['Operasyon Müdürü'], atayan: 'Operasyon Müdürü' },
  'Teknik Uzman': { ekip: ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'], atayan: 'Teknik Müdür' },
  'Teknik Müdür': { ekip: ['Teknik Müdür'], atayan: 'Teknik Müdür' },
  'Saha Koordinatörü': { ekip: ['Saha Koordinatörü'], atayan: 'Teknik Müdür' },
  'Kalite Uzmanı': { ekip: ['Kalite Uzmanı', 'Yedek Kalite Uzmanı'], atayan: 'Kalite Uzmanı' },
  'Tedarik Uzmanı': { ekip: ['Tedarik Uzmanı'], atayan: 'Tedarik Uzmanı' },
};
const TICARI = 'Muhasebe ve Finans Uzmanı';

/**
 * SNR-K5 (CEO 22.12.2026): Direktör kademesindeki asıl rol Muhasebe ve Finans Uzmanı rolünü ikiz görev / geçici vekil olarak taşıyamaz
 * (görev ayrılığı: Direktör ödemeyi Ödendi olarak kaydedebilirdi). Aykırı satırın gerekçesini, uygunsa null döner.
 */
export function ikizGorevAyriligi(asilKademe: string | null | undefined, rolAdi: string): string | null {
  return asilKademe === 'Direktör' && rolAdi === TICARI ? 'görev ayrılığı (Direktör Muhasebe ve Finans Uzmanı ikiz görevini taşıyamaz)' : null;
}

type Kalem = { tur: string; kimlik: string; no: string; aciklama: string };

/** Eski sahibin o role bağlı açık kalemleri. */
async function acikKalemler(db: Db, rolAdi: string, eski: string): Promise<Kalem[]> {
  const l: Kalem[] = [];
  const d = DOSYA_ROLLERI[rolAdi];
  if (d) for (const r of (await db.query(`SELECT e.dosya_ref, e.rol, x.dosya_no FROM dosya_ekibi_atamasi e JOIN dosya x ON x.kimlik = e.dosya_ref
      WHERE e.kullanici_ref = $1 AND e.rol = ANY($2) AND e.bitis_zamani IS NULL AND x.statu NOT IN ('Kapalı', 'Teknik Kapalı') ORDER BY x.dosya_no`, [eski, d.ekip])).rows)
    l.push({ tur: 'Dosya Ekibi', kimlik: r.dosya_ref, no: r.dosya_no, aciklama: r.rol });
  if (rolAdi === TICARI) for (const r of (await db.query(`SELECT kimlik, dosya_no FROM dosya WHERE ticari_sorumlu_ref = $1 AND statu NOT IN ('Kapalı', 'Teknik Kapalı') ORDER BY dosya_no`, [eski])).rows)
    l.push({ tur: 'Muhasebe ve Finans Uzmanı', kimlik: r.kimlik, no: r.dosya_no, aciklama: 'Muhasebe ve Finans Uzmanı' });
  if (rolAdi === 'Paydaş Yönetimi Uzmanı') for (const r of (await db.query(`SELECT kimlik, sicil_no, ticari_unvan FROM kurulus WHERE atanan_sicil_ref = $1 AND kayit_asamasi IN ('Başvuru', 'İncelemede') ORDER BY sicil_no`, [eski])).rows)
    l.push({ tur: 'Firma Başvurusu', kimlik: r.kimlik, no: r.sicil_no, aciklama: r.ticari_unvan });
  return l;
}
const atayanRol = (rolAdi: string) => DOSYA_ROLLERI[rolAdi]?.atayan ?? (rolAdi === TICARI ? 'Muhasebe ve Finans Uzmanı' : rolAdi === 'Paydaş Yönetimi Uzmanı' ? 'Paydaş Yönetimi Uzmanı' : null);

/**
 * ROL-2: devir kayıtlarını işler (tetikleyici açar). Açık kalem varsa atayan makama "Rol Devri" görevi açılır; kalem kalmayınca görev ve kayıt kapanır.
 * Eski ve yeni sahip ile CEO bilgilendirilir. Erişim talebi ve kilit rol onayında aynı işlemde, ayrıca saatlik kontrolde çağrılır.
 */
export async function rolDevriIsle(db: Db): Promise<number> {
  let n = 0;
  const bekleyen = (await db.query(`SELECT v.*, r.rol_adi, e.ad_soyad eski_ad, y.ad_soyad yeni_ad FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref JOIN kullanici_hesabi e ON e.kimlik = v.eski_ref
      LEFT JOIN kullanici_hesabi y ON y.kimlik = v.yeni_ref WHERE v.durum = 'Bekliyor' ORDER BY v.olusturma_zamani FOR UPDATE OF v SKIP LOCKED`)).rows;
  for (const v of bekleyen) {
    const kalemler = await acikKalemler(db, v.rol_adi, v.eski_ref);
    const plan = v.neden === 'İkiz Planı Dışı'; // İKZ-2 uyumu: atama ikiz görev planında yer almadığı için kapandı
    const kime = v.yeni_ad ? `${v.eski_ad} → ${v.yeni_ad}` : `${v.eski_ad} (${plan ? 'ikiz görev planında yok' : 'bağlı görev sona erdi'})`;
    const atayan = atayanRol(v.rol_adi);
    if (kalemler.length && atayan) {
      await kartAc(db, { tur: KART, kategori: 'gorev', oncelik: 'Yüksek', baslik: `Rol Devri · ${v.rol_adi}: ${kime}`,
        ozet: `Açık kalemler: ${kalemler.map((k) => `${k.no} (${k.aciklama})`).join(', ')}`.slice(0, 1000) + ' · Her kalemi ilgili ekrandan devir notuyla yeni sorumluya atayınız; kalem kalmayınca görev kendiliğinden kapanır.',
        sahipRol: await rolId(db, atayan), sonZaman: await isGunuSonu(db, new Date(), 2), nesneTuru: 'Rol Devri', nesneKimligi: v.kimlik });
      await db.query(`UPDATE rol_devri SET durum = 'Devir Görevinde', kalemler = $2 WHERE kimlik = $1`, [v.kimlik, JSON.stringify(kalemler)]);
    } else await db.query(`UPDATE rol_devri SET durum = 'Tamamlandı', kalemler = $2, tamamlanma_zamani = now() WHERE kimlik = $1`, [v.kimlik, JSON.stringify(kalemler)]);
    const ceo = (await db.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif'`)).rows.map((r) => r.kullanici_ref as string);
    await bildir(db, { olay: `rol-devri:${v.kimlik}`, kullanicilar: [v.eski_ref, ...(v.yeni_ref ? [v.yeni_ref] : []), ...ceo], baslik: `Rol Devri · ${v.rol_adi}`,
      ozet: `${kime}. ${plan ? `İkiz görev planında olmayan atama kapandı${v.yeni_ad ? '; rol plandaki sahibinde.' : '.'}` : v.yeni_ad ? 'İkiz görev / geçici vekil ataması kapandı; rol yeni sahibinde.' : 'İkinci sahip ataması kapandı.'}${kalemler.length ? ` Devredilecek ${kalemler.length} açık kalem için görev açıldı.` : ' Devredilecek açık kalem yok.'}` });
    await izYaz(db, { aktor: null, eylem: 'Rol Devri', nesneTuru: 'Rol Devri', nesneKimligi: v.kimlik, yeni: { rol: v.rol_adi, eski: v.eski_ref, yeni: v.yeni_ref, kalem: kalemler.length }, sonuc: 'Başarılı' });
    n++;
  }
  // Görevdeki devirlerde kalem kalmadıysa kapanır.
  for (const v of (await db.query(`SELECT v.kimlik, v.eski_ref, r.rol_adi FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref WHERE v.durum = 'Devir Görevinde' FOR UPDATE OF v SKIP LOCKED`)).rows) {
    const kalan = await acikKalemler(db, v.rol_adi, v.eski_ref);
    if (kalan.length) { await db.query(`UPDATE rol_devri SET kalemler = $2 WHERE kimlik = $1`, [v.kimlik, JSON.stringify(kalan)]); continue; }
    await db.query(`UPDATE rol_devri SET durum = 'Tamamlandı', kalemler = '[]', tamamlanma_zamani = now() WHERE kimlik = $1`, [v.kimlik]);
    await kartKapat(db, KART, v.kimlik); n++;
  }
  return n;
}

/**
 * ROL-1: onaylı ikiz görev planını uygular. Planın asıl rolüne sahip kişi (R01: GMY ve dört Direktör) bulunur, o atama "Asıl" işaretlenir,
 * plandaki roller Geçici Vekil / İkiz Görev olarak eklenir. Gerçek sahibi olan rol atlanır (ikinci sahip hariç); çakışan rol atanmaz. Yeniden çalıştırmak güvenlidir.
 * İKZ-2 uyumu (R01, CEO 19.12.2026): önce planın asıl rol sahiplerinde ve CEO'da, kendi asıl rolünün plan satırlarında bulunmayan ikiz görev / geçici vekil
 * atamaları kapanır (silinmez); plandaki rolün atama türü farklıysa plandakine düzeltilir. Kapanan her atama için "İkiz Planı Dışı" devir kaydı açılır,
 * yeni sahip planı uyguladıktan sonra rolü tutan plan kişisidir (yoksa rolün asıl sahibi); açık işler Rol Devri göreviyle aktarılır (ROL-2, rolDevriIsle).
 */
export async function ikizPlaniUygula(c: PoolClient, yapan: string | null) {
  const sonuc = { atanan: [] as string[], atlanan: [] as string[], eksikKisi: [] as string[], kapanan: [] as string[], duzeltilen: [] as string[] };
  const tum = (await c.query(`SELECT p.atama_turu, a.kimlik asil_rol_ref, a.rol_adi asil_adi, a.kademe asil_kademe, r.kimlik rol_ref, r.rol_adi,
      coalesce((SELECT array_agg(x.kimlik) FROM rol x WHERE x.rol_adi = ANY(p.bagli_rol_adlari)), '{}') bagli_roller
      FROM ikiz_gorev_plani p JOIN rol a ON a.rol_adi = p.asil_rol_adi JOIN rol r ON r.rol_adi = p.rol_adi WHERE p.aktif AND r.rol_durumu <> 'Kapalı' ORDER BY a.rol_adi, p.sira`)).rows;
  // SNR-K5: görev ayrılığına aykırı plan satırı atanmaz; kişide varsa plan dışı olarak kapanır.
  const plan = tum.filter((p) => { const e = ikizGorevAyriligi(p.asil_kademe, p.rol_adi); if (e) sonuc.atlanan.push(`${p.asil_adi} → ${p.rol_adi}: ${e}`); return !e; });
  const sahip = async (rol: string) => (await c.query(`SELECT a.kimlik, a.kullanici_ref FROM rol_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.rol_ref = $1 AND a.atama_turu IN ('Olağan', 'Asıl')
      AND a.atama_durumu = 'Aktif' AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND h.hesap_durumu = 'Aktif' AND h.kullanici_grubu = 'LGM İç Rolü'`, [rol])).rows as { kimlik: string; kullanici_ref: string }[];
  // 1) Asıl rol sahipleri: plandaki her asıl rolün tek sahibi; CEO'nun plan satırı yoktur, ikiz görevi de olmaz.
  const kisi = new Map<string, string | null>();
  for (const p of plan) {
    if (kisi.has(p.asil_rol_ref)) continue;
    const s = await sahip(p.asil_rol_ref);
    if (s.length !== 1) { kisi.set(p.asil_rol_ref, null); sonuc.eksikKisi.push(`${p.asil_adi}${s.length ? ' (birden çok sahip)' : ' (sahibi yok)'}`); }
    else { kisi.set(p.asil_rol_ref, s[0]!.kullanici_ref); await asilRolIsaretle(c, s[0]!.kimlik); }
  }
  const izinli = new Map<string, Set<string>>();
  for (const p of plan) { const k = kisi.get(p.asil_rol_ref); if (k) { if (!izinli.has(k)) izinli.set(k, new Set()); izinli.get(k)!.add(p.rol_ref); } }
  const ceoRol = (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = 'CEO'`)).rows[0]?.kimlik as string | undefined;
  if (ceoRol) { const s = await sahip(ceoRol); if (s.length === 1) { await asilRolIsaretle(c, s[0]!.kimlik); if (!izinli.has(s[0]!.kullanici_ref)) izinli.set(s[0]!.kullanici_ref, new Set()); } }
  // 2) Plan dışı ikiz görev / geçici vekil atamaları kapanır (kayıt kalır; bitiş tarihi yazılır, bağlı vekâlet kapanır).
  const kapanan: { kimlik: string; kullanici: string; rol: string }[] = [];
  for (const [k, roller] of izinli) {
    for (const a of await planDisiGeciciKapat(c, k, [...roller])) {
      await rolVekaletiKapat(c, k, a.rol_ref);
      kapanan.push({ kimlik: a.kimlik, kullanici: k, rol: a.rol_ref });
      const ad = (await c.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [k])).rows[0]?.ad_soyad as string;
      sonuc.kapanan.push(`${ad} → ${a.rol_adi} (${a.atama_turu})`);
    }
  }
  // 3) Plan satırları atanır; var olan ikiz / vekil atamasının türü plandakinden farklıysa düzeltilir.
  for (const p of plan) {
    const k = kisi.get(p.asil_rol_ref); if (!k) continue;
    const etiket = `${p.asil_adi} → ${p.rol_adi}`;
    const v = (await c.query(`SELECT kimlik, atama_turu, bagli_roller FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2 AND atama_durumu = 'Aktif' ORDER BY (atama_turu IN ('Olağan', 'Asıl')) DESC LIMIT 1`, [k, p.rol_ref])).rows[0];
    if (v) {
      const bagli = [...(v.bagli_roller as string[])].sort().join(','); const hedef = [...(p.bagli_roller as string[])].sort().join(',');
      if (['Geçici Vekil', 'İkiz Görev'].includes(v.atama_turu) && (v.atama_turu !== p.atama_turu || bagli !== hedef)) {
        await ikizAtamaDuzelt(c, v.kimlik, p.atama_turu, p.bagli_roller);
        sonuc.duzeltilen.push(`${etiket}: ${v.atama_turu} → ${p.atama_turu}`);
      } else sonuc.atlanan.push(`${etiket}: zaten atanmış`);
      continue;
    }
    if (!p.bagli_roller.length && (await c.query(`SELECT 1 FROM rol_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.rol_ref = $1 AND a.atama_turu IN ('Olağan', 'Asıl') AND a.atama_durumu = 'Aktif' AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND h.hesap_durumu = 'Aktif'`, [p.rol_ref])).rowCount) { sonuc.atlanan.push(`${etiket}: rolün sahibi var`); continue; }
    if ((await c.query(`SELECT 1 FROM rol_atamasi a JOIN rol_cakisma z ON (z.rol_a = $2 AND z.rol_b = a.rol_ref) OR (z.rol_b = $2 AND z.rol_a = a.rol_ref) WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k, p.rol_ref])).rowCount) { sonuc.atlanan.push(`${etiket}: çakışan rol`); continue; }
    await ikizRolAta(c, { kullanici: k, rol: p.rol_ref, atayan: yapan, tur: p.atama_turu, bagli: p.bagli_roller });
    sonuc.atanan.push(etiket);
  }
  // 4) Kapanan atamalar için devir kaydı: yeni sahip rolün asıl sahibi, yoksa rolü planla tutan kişi (önizleme hesapları sayılmaz).
  const planKisileri = [...izinli.keys()];
  for (const x of kapanan) {
    const yeni = (await c.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.rol_ref = $1 AND a.atama_durumu = 'Aktif' AND a.kullanici_ref <> $2 AND h.hesap_durumu = 'Aktif'
        AND (a.atama_turu IN ('Olağan', 'Asıl') OR a.kullanici_ref = ANY($3::text[])) ORDER BY (a.atama_turu IN ('Olağan', 'Asıl')) DESC, (a.atama_turu = 'Geçici Vekil') DESC, a.olusturma_zamani LIMIT 1`, [x.rol, x.kullanici, planKisileri])).rows[0]?.kullanici_ref ?? null;
    await c.query(`INSERT INTO rol_devri (rol_ref, eski_ref, yeni_ref, kapanan_atama_ref, neden) VALUES ($1, $2, $3, $4, 'İkiz Planı Dışı')`, [x.rol, x.kullanici, yeni, x.kimlik]);
  }
  if (kapanan.length) await rolDevriIsle(c);
  return sonuc;
}

/** ROL-1 takibi: ikiz görev ve geçici vekille yürüyen roller, sahipleri ve devirler. */
export function ikizGorevYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const roller = async (k: string) => (await b.db.query(`SELECT r.rol_adi, r.kademe FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows as { rol_adi: string; kademe: string }[];
  const yonetici = (r: { rol_adi: string; kademe: string }[]) => r.some((x) => x.rol_adi === 'CEO' || x.rol_adi === 'Genel Müdür Yardımcısı' || x.kademe === 'Direktör');

  s.get('/ikiz-gorev', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const r = await roller(o.kullanici); const hepsi = yonetici(r);
    const atamalar = (await b.db.query(`SELECT a.kimlik, r.rol_adi, r.rol_sahibi_birim, a.atama_turu, h.ad_soyad, a.kullanici_ref = $1 benim, a.baslangic_tarihi::text baslangic,
        (SELECT string_agg(x.rol_adi, ', ') FROM rol x WHERE x.kimlik = ANY(a.bagli_roller)) bagli
        FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
       WHERE a.atama_turu IN ${GECICI} AND a.atama_durumu = 'Aktif' AND ($2 OR a.kullanici_ref = $1) ORDER BY h.ad_soyad, a.atama_turu, r.rol_adi`, [o.kullanici, hepsi])).rows;
    const devirler = (await b.db.query(`SELECT v.kimlik, r.rol_adi, e.ad_soyad eski, y.ad_soyad yeni, v.neden, v.durum, jsonb_array_length(v.kalemler) kalem, v.olusturma_zamani FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref
        JOIN kullanici_hesabi e ON e.kimlik = v.eski_ref LEFT JOIN kullanici_hesabi y ON y.kimlik = v.yeni_ref WHERE $2 OR v.eski_ref = $1 OR v.yeni_ref = $1 ORDER BY v.olusturma_zamani DESC LIMIT 50`, [o.kullanici, hepsi])).rows;
    return { yonetici: hepsi, uygular: r.some((x) => x.rol_adi === 'CEO'), atamalar, devirler };
  });
  s.post('/ikiz-gorev/uygula', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await roller(o.kullanici)).some((x) => x.rol_adi === 'CEO')) return yok(y);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await ikizPlaniUygula(c, o.kullanici);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İkiz Görev Planı Uygulandı', nesneTuru: 'Rol', nesneKimligi: 'ROL-1', yeni: r, gerekce: 'ROL-1 (CEO 10.12.2026)', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}

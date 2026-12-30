import type { Pool, PoolClient } from 'pg';
import { birKez } from './bildirim.js';
import { kartAc } from './is_motoru.js';

type Db = Pool | PoolClient;
const YOK_SAY = new Set(['guncelleme_zamani', 'kayit_surumu', 'birlestirilen_ana_ref', 'surum']);
export const ETKI_KARTI = 'Ana Veri Değişikliği Etkisi';

/**
 * İZL-4 (30.12.2026): yalnız açık teklif veya iş emrinin içeriğini etkileyen alanlar sayılır. Yat: teklif ve iş emrinde yazan yat bilgileri; firma: unvan,
 * vergi, adres ve iletişim (statü, aşama, puan, bölge ve kapasite gibi yönetim alanları ayrı modüllerin kartlarıyla izlenir); taraf: sistem taraması ve
 * portal hesabı bağlantısı dışındaki alanlar.
 */
const ETKILI: Record<string, (k: string) => boolean> = {
  yat: (k) => /^(yat_adi|tam_boy_m|govde_malzemesi|tur|bayrak|marka_|model_|tahrik_turu|yat_sahibi_ref|klas_|tabi_kod|imal_yili|kullanim)/.test(k),
  kurulus: (k) => /^(ticari_unvan|vergi_|il$|ilce$|adres|kurumsal_|yurt_disi_firma)/.test(k),
  taraf: (k) => !['tarama_tarihi', 'tarama_sonucu', 'kullanici_ref', 'taraf_rolleri'].includes(k),
};
export const etkiliAlanlar = (tablo: string, degisen: Record<string, unknown>) => Object.keys(degisen).filter((k) => !YOK_SAY.has(k) && (ETKILI[tablo]?.(k) ?? false));

const dosyaSorgusu = (tablo: string) => (tablo === 'yat'
  ? `SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, d.statu, d.asama FROM dosya d WHERE d.yat_ref::text = $1 AND d.statu NOT IN ('Kapalı', 'İptal')`
  : tablo === 'taraf'
    ? `SELECT DISTINCT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, d.statu, d.asama FROM dosya d LEFT JOIN yat y ON y.kimlik = d.yat_ref WHERE d.statu NOT IN ('Kapalı', 'İptal') AND (y.yat_sahibi_ref::text = $1 OR EXISTS (SELECT 1 FROM dosya_tarafi t WHERE t.dosya_ref = d.kimlik AND t.aktif AND t.taraf_ref::text = $1))`
    : `SELECT DISTINCT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, d.statu, d.asama FROM dosya d JOIN is_emri e ON e.dosya_ref = d.kimlik WHERE d.statu NOT IN ('Kapalı', 'İptal') AND e.kurulus_ref::text = $1 AND e.statu NOT IN ('İptal', 'Kapalı', 'Yerine Geçti')`);

/**
 * İZL-4: değişiklikten ÖNCE açılmış ve hâlâ açık teklif ve iş emirleri (değişiklik onları etkiler). Keşif iş emri sayılmaz (keşif paketiyle kapanır, içeriği
 * yat bilgisinden sonra oluşur); firma değişikliğinde yalnız o firmanın iş emirleri. Açılış ve keşif aşamasındaki dosyada yat ve taraf bilgisinin
 * tamamlanması olağan akıştır, etki sayılmaz.
 */
export async function etkilenenKayitlar(db: Db, d: { kimlik: string; statu: string; asama: string | null }, tablo: string, nesne: string, zaman: Date | string): Promise<{ teklif: number; is_emri: number }> {
  if (tablo !== 'kurulus' && (d.statu === 'Açılış Kontrolünde' || ['Açılış', 'Keşif'].includes(d.asama ?? ''))) return { teklif: 0, is_emri: 0 };
  const r = (await db.query(`SELECT (SELECT count(*) FROM fiyat_teklifi WHERE dosya_ref = $1 AND $3 <> 'kurulus' AND statu NOT IN ('Karar', 'Yerine Geçti', 'Reddedildi', 'Geri Çekildi', 'Süresi Doldu') AND olusturma_zamani < $2::timestamptz)::int teklif,
      (SELECT count(*) FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu <> 'KN' AND statu NOT IN ('İptal', 'Kapalı', 'Yerine Geçti') AND olusturma_zamani < $2::timestamptz AND ($3 <> 'kurulus' OR kurulus_ref::text = $4))::int is_emri`, [d.kimlik, zaman, tablo, nesne])).rows[0];
  return { teklif: r.teklif, is_emri: r.is_emri };
}

/**
 * YG-1240: yat, taraf ve firma ana kaydı değişince geçmiş değer kayıt izinde (kayit_degisikligi) korunur; değişiklik geriye dönük
 * uygulanmaz. Etkilenen her açık dosyanın Dosya Sorumlusuna, açık teklif ve iş emirlerini değerlendirmesi için bir kez görev açılır.
 * F5a-B3 (CEO 27.12.2026, A): görev yalnız dosyada etkilenen açık teklif veya iş emri varsa açılır.
 * İZL-4 (30.12.2026): yalnız kullanıcının yaptığı değişiklik (kurulum eşitlemeleri ve sistem işleri aktörsüzdür, sayılmaz), yalnız etkili alanlar ve yalnız
 * değişiklikten önce açılmış açık teklif / iş emri (etkilenenKayitlar).
 */
export async function anaVeriEtkiIsle(db: Pool, simdi = new Date()): Promise<number> {
  // CI düzeltmesi: JS saati (ms) ile veri tabanı zamanı (µs) arasındaki farkla az önceki değişiklik dışarıda kalmasın diye üst sınıra 5 sn pay; birKez tekrarı önler.
  const { rows } = await db.query(`SELECT kimlik::text, tablo, nesne, degisen, zaman, to_char(zaman AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') z FROM kayit_degisikligi
    WHERE tablo IN ('yat', 'taraf', 'kurulus') AND islem = 'UPDATE' AND aktor IS NOT NULL AND zaman > $1::timestamptz - interval '1 day' AND zaman <= $1::timestamptz + interval '5 seconds' ORDER BY kimlik`, [simdi]);
  // Aynı çalıştırmadaki değişiklikler dosya başına tek görevde toplanır.
  const toplu = new Map<string, { d: { kimlik: string; dosya_no: string; dosya_sorumlusu_ref: string }; alanlar: Set<string>; adlar: Set<string>; z: string; teklif: number; is_emri: number }>();
  for (const r of rows) {
    const alanlar = etkiliAlanlar(r.tablo, r.degisen as Record<string, unknown>);
    if (!alanlar.length || !r.nesne || !(await birKez(db, 'ana-veri-etki', r.kimlik))) continue;
    const ad = { yat: 'Yat', taraf: 'Taraf', kurulus: 'Firma' }[r.tablo as 'yat' | 'taraf' | 'kurulus'];
    for (const d of (await db.query(dosyaSorgusu(r.tablo), [r.nesne])).rows) {
      if (!d.dosya_sorumlusu_ref) continue;
      const s = await etkilenenKayitlar(db, d, r.tablo, r.nesne, r.zaman);
      if (!s.teklif && !s.is_emri) continue; // F5a-B3, İZL-4
      const x = toplu.get(d.kimlik) ?? { d, alanlar: new Set<string>(), adlar: new Set<string>(), z: r.z, teklif: 0, is_emri: 0 };
      alanlar.forEach((k) => x.alanlar.add(k.replace(/_/g, ' '))); x.adlar.add(ad); x.z = r.z; x.teklif = Math.max(x.teklif, s.teklif); x.is_emri = Math.max(x.is_emri, s.is_emri); toplu.set(d.kimlik, x);
    }
  }
  let n = 0;
  for (const { d, alanlar, adlar, z, teklif, is_emri } of toplu.values()) {
    const ad = [...adlar].join(', ');
    // KRT-1 (CEO 24.12.2026): kart açıklaması etiketli kısa satırlardır; sıfır sayılar yazılmaz.
    const acik = [teklif ? `${teklif} teklif` : '', is_emri ? `${is_emri} iş emri` : ''].filter(Boolean).join(', ');
    const ozet = [`Değişen Alanlar: ${[...alanlar].join(', ')}`, `Değişiklik Zamanı: ${z}`, acik ? `Değerlendirilecek Açık Kayıt: ${acik}` : '', 'Not: Önceki değer kayıt izinde korunur; değişiklik geçmiş işlemlere uygulanmaz'].filter(Boolean).join('. ');
    await kartAc(db, { tur: ETKI_KARTI, kategori: 'gorev', baslik: `${d.dosya_no} · ${ad} Kaydı Değişti`, ozet, sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    n++;
  }
  return n;
}

/**
 * İZL-4 kurulum eşitlemesi (tekrar çalıştırılabilir, kayıt silmez): bekleyen "Yat/Firma/Taraf Kaydı Değişti" kartı, kartın açılışından önceki bir gün içinde
 * kullanıcının yaptığı etkili bir değişiklik ve o değişiklikten önce açılmış, hâlâ açık bir teklif veya iş emri yoksa Yerine Geçti ile kapanır.
 */
export async function izl4Esitle(c: PoolClient): Promise<{ kapanan: number; kalan: number }> {
  const kartlar = (await c.query(`SELECT k.kimlik, k.olusturma_zamani, d.kimlik dosya, d.statu, d.asama, d.yat_ref FROM is_karti k JOIN dosya d ON d.kimlik::text = k.nesne_kimligi WHERE k.tur = $1 AND k.durum IN ('Bekliyor', 'İade Edildi')`, [ETKI_KARTI])).rows;
  const kapat: string[] = [];
  for (const k of kartlar) {
    const degisiklikler = (await c.query(`SELECT g.tablo, g.nesne, g.degisen, g.zaman FROM kayit_degisikligi g WHERE g.tablo IN ('yat', 'taraf', 'kurulus') AND g.islem = 'UPDATE' AND g.aktor IS NOT NULL AND g.zaman <= $2::timestamptz AND g.zaman > $2::timestamptz - interval '1 day'
        AND ((g.tablo = 'yat' AND g.nesne = $3::text) OR (g.tablo = 'kurulus' AND EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.kurulus_ref::text = g.nesne)) OR (g.tablo = 'taraf' AND (EXISTS (SELECT 1 FROM yat y WHERE y.kimlik::text = $3::text AND y.yat_sahibi_ref::text = g.nesne) OR EXISTS (SELECT 1 FROM dosya_tarafi t WHERE t.dosya_ref = $1 AND t.taraf_ref::text = g.nesne))))`, [k.dosya, k.olusturma_zamani, k.yat_ref])).rows;
    let gecerli = false;
    for (const g of degisiklikler) {
      if (!etkiliAlanlar(g.tablo, g.degisen).length) continue;
      const s = await etkilenenKayitlar(c, { kimlik: k.dosya, statu: k.statu, asama: k.asama }, g.tablo, g.nesne, g.zaman);
      if (s.teklif || s.is_emri) { gecerli = true; break; }
    }
    if (!gecerli) kapat.push(k.kimlik);
  }
  const kapanan = kapat.length ? await (await import('./is_motoru.js')).kartlariKapat(c, { kimlik: kapat }, 'Yerine Geçti') : 0;
  return { kapanan, kalan: kartlar.length - kapat.length };
}

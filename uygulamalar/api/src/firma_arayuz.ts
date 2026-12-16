import type { Pool, PoolClient, QueryResult } from 'pg';
import { ekleSorgusu, guncelleSorgusu, koru, SIMDI, type Alanlar, BUGUN, esit } from './yazim.js';
import { unvanTurkce } from './unvan.js';

/**
 * YG-1143: kuruluş (iş birliği firması, tedarikçi, kurum) kaydının sahibi firma modülüdür. Diğer modüller kuruluş kaydını açmak ve alanlarını
 * yazmak için yalnız bu işlevleri kullanır.
 */
export { koru, SIMDI };
type Db = Pool | PoolClient;

const KORUNAN = new Set(['kimlik', 'sicil_no', 'olusturan_ref', 'olusturma_zamani']);

/** Koşulu sağlayan kuruluşların alanlarını yazar (koşul çoğunlukla { kimlik }); koru(v) boş değerde mevcut alanı korur. */
export async function kurulusGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('kurulus', kosul, alanlar, { donus, korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Yeni kuruluş kaydı açar (ana veri aktarımı); kimlik döner. */
export async function kurulusOlustur(db: Db, alanlar: Alanlar): Promise<{ kimlik: string }> {
  // CEO 16.12.2026: unvan Türkçe karakterlerle kaydedilir (ana veri ve başvuru kaynakları dahil).
  const q = ekleSorgusu('kurulus', typeof alanlar.ticari_unvan === 'string' ? { ...alanlar, ticari_unvan: unvanTurkce(alanlar.ticari_unvan) } : alanlar);
  return (await db.query(q.sql, q.p)).rows[0];
}

/** Firmayla temas kaydedildi: son temas bugündür; aydınlatma zamanı ilk temasta yazılır. */
export async function kurulusTemasKaydet(db: Db, kimlik: string): Promise<void> {
  await db.query(`UPDATE kurulus SET son_temas_tarihi = current_date, aydinlatma_zamani = coalesce(aydinlatma_zamani, now()) WHERE kimlik = $1`, [kimlik]);
}

/** Onaylı ve aktif firmalarda boş kalan sonraki gözden geçirme tarihi son statü kararından (koşullu onaylıda 3, diğerinde 12 ay) kurulur. */
export async function gozdenGecirmeTarihleriniKur(db: Db): Promise<void> {
  await db.query(`UPDATE kurulus SET sonraki_gozden_gecirme_tarihi = (coalesce(son_statu_karar_zamani, kabul_karar_zamani, olusturma_zamani) + CASE WHEN kayit_asamasi = 'Koşullu Onaylı' THEN interval '3 months' ELSE interval '12 months' END)::date WHERE sonraki_gozden_gecirme_tarihi IS NULL AND kayit_asamasi IN ('Onaylı', 'Koşullu Onaylı') AND ag_statusu = 'Aktif'`);
}

/** İş emrinin (KN, AC vb.) sahibi firma modülüdür; diğer modüller durdurma, yeniden başlatma, kabul ve alan yazmayı bu işlevlerle yapar. */
const IS_EMRI_KORUNAN = new Set(['kimlik', 'is_emri_no', 'dosya_ref', 'hazirlayan_ref', 'olusturma_zamani', 'teknik_ret_sayisi']);

export async function isEmriGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('is_emri', kosul, alanlar, { donus, korunan: IS_EMRI_KORUNAN });
  return db.query(q.sql, q.p);
}

/** SÜ-1 (V-1301): onaylanan süre uzatımında dosyanın yürüyen iş emirlerinin hedef bitişi onaylanan gün kadar ileri alınır. */
export async function isEmriHedefKaydir(db: Db, dosya: string, gun: number): Promise<{ is_emri_no: string; eski: string; yeni: string }[]> {
  return (await db.query(`UPDATE is_emri e SET hedef_bitis_tarihi = e.hedef_bitis_tarihi + $2::int FROM (SELECT kimlik, hedef_bitis_tarihi::text eski FROM is_emri WHERE dosya_ref = $1 AND hedef_bitis_tarihi IS NOT NULL
    AND statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu')) x WHERE e.kimlik = x.kimlik RETURNING e.is_emri_no, x.eski, e.hedef_bitis_tarihi::text yeni`, [dosya, gun])).rows;
}

/** Acil müdahalede firma kabulüyle doğrudan aktif AC iş emri açılır; talimatı veren acil müdahale kaydından gelir, kabul anındaki acil yanıt beyanı yazılır. */
export async function acilIsEmriAc(db: Db, g: { no: string; dosya: string; firma: string; yer: string | null; kapsam: string; kabulEden: string; zaman: Date }): Promise<string> {
  const e = (await db.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, firma_yaniti, firma_kabul_eden_ref, firma_kabul_zamani, yayim_zamani, hazirlayan_ref) VALUES ($1,'AC',$2,$3,$4,$5,'Aktif','Kabul',$6,$7,$7,(SELECT talimat_veren_ref FROM acil_mudahale WHERE dosya_ref = $2)) RETURNING kimlik`,
    [g.no, g.dosya, g.firma, g.yer, g.kapsam, g.kabulEden, g.zaman])).rows[0].kimlik as string;
  await db.query(`UPDATE is_emri SET acil_beyan_dk = (SELECT acil_yanit_dk FROM kurulus WHERE kimlik = $2) WHERE kimlik = $1`, [e, g.firma]); // YG-802: kabul anındaki beyan
  return e;
}

/** Açık AC iş emirlerinin firma bedeli güncellenir (değişmediyse yazılmaz). */
export async function acilFirmaBedeliYaz(db: Db, dosya: string, eur: number | null): Promise<void> {
  await db.query(`UPDATE is_emri SET firma_bedeli_eur = $2 WHERE dosya_ref = $1 AND is_emri_turu = 'AC' AND statu NOT IN ('İptal', 'Kapalı', 'Yerine Geçti') AND firma_bedeli_eur IS DISTINCT FROM $2`, [dosya, eur]);
}

export { BUGUN };
export { esit };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** brans_yetkinligi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function bransYetkinligiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('brans_yetkinligi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** firma_tesisi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function firmaTesisiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('firma_tesisi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** kurum modülünün işlemi; SQL sabittir (YG-1143). */
export function kurulusKullaniciEkleKurumHesap(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO kurulus_kullanici VALUES ($1,$2)`, p); }
/** saha modülünün işlemi; SQL sabittir (YG-1143). */
export function bransYetkinligiGuncelleSahaDogrulamaDurumu(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE brans_yetkinligi x SET saha_dogrulama_durumu = $2, saha_dogrulama_yontemi = $3, saha_dogrulama_notu = $4, saha_dogrulayan_ref = $5, saha_dogrulama_zamani = now() FROM kurulus k
        WHERE x.kimlik = $1 AND k.kimlik = x.kurulus_ref AND x.saha_dogrulama_durumu = 'Bekliyor' RETURNING x.kurulus_ref, x.ana_brans, x.saha_dogrulama_isteyen_ref isteyen, k.sicil_no, k.ticari_unvan`, p); }

/** GEO-1 (CEO 11.12.2026): tesisin konumunu (boşsa veya otomatik doldurulmuşsa) adres, il, ilçe ve mahalleden yazar; elle girilen konuma dokunmaz. */
export async function tesisKonumu(db: Pool | PoolClient, kimlik: string): Promise<void> {
  const t = (await db.query(`SELECT il, ilce, mahalle belde, ad, adres FROM firma_tesisi WHERE kimlik = $1 AND (enlem IS NULL OR konum_dogrulugu LIKE 'Otomatik:%')`, [kimlik])).rows[0]; if (!t) return;
  const k = (await import('./ana_konum.js')).konumBul(t); if (!k) return;
  await db.query(`UPDATE firma_tesisi SET enlem = $2, boylam = $3, konum_dogrulugu = $4 WHERE kimlik = $1`, [kimlik, k.enlem, k.boylam, k.kaynak]);
}
/** GEO-1: koordinatı boş veya otomatik olan tüm tesisleri konumlar. */
export async function tesisKonumlariniDoldur(db: Pool | PoolClient): Promise<{ tesis: number; bulunamayan: number }> {
  const { konumBul } = await import('./ana_konum.js'); let tesis = 0, bulunamayan = 0;
  for (const t of (await db.query(`SELECT kimlik, il, ilce, mahalle belde, ad, adres FROM firma_tesisi WHERE enlem IS NULL OR konum_dogrulugu LIKE 'Otomatik:%'`)).rows) {
    const k = konumBul(t); if (!k) { bulunamayan++; continue; }
    await db.query(`UPDATE firma_tesisi SET enlem = $2, boylam = $3, konum_dogrulugu = $4 WHERE kimlik = $1 AND (enlem IS NULL OR konum_dogrulugu LIKE 'Otomatik:%')`, [t.kimlik, k.enlem, k.boylam, k.kaynak]); tesis++;
  }
  return { tesis, bulunamayan };
}
/** FRM-1 (CEO 11.12.2026): ana veriden gelen ve tesisi olmayan kuruluşa il, ilçe ve adresinden "Merkez" tesisi açar; konum GEO-1 ile kendiliğinden bulunur. */
export async function anaVeriTesisleriAc(db: Pool | PoolClient): Promise<number> {
  const { tesisEkle } = await import('./firma_tesis.js'); let n = 0;
  for (const k of (await db.query(`SELECT k.kimlik, k.adres, k.il, k.ilce FROM kurulus k WHERE k.ana_veri_no IS NOT NULL AND NOT EXISTS (SELECT 1 FROM firma_tesisi t WHERE t.kurulus_ref = k.kimlik) ORDER BY k.ana_veri_no`)).rows) {
    if (await tesisEkle(db, k.kimlik, { ad: 'Merkez', adres: k.adres, il: k.il, ilce: k.ilce }, null)) n++;
  }
  return n;
}

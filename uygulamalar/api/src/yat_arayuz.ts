import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, guncelleSorgusu, SIMDI, type Alanlar, esit, koru } from './yazim.js';

/**
 * YG-1143: müşteri ana kaydının (taraf) sahibi yat modülüdür. Diğer modüller ana kayıt açmak, alanlarını yazmak ve KVKK imhası için
 * yalnız bu işlevleri kullanır. Dosya tarafı eklenirken ana kayıt veri tabanı tetikleyicisiyle (0541) kendiliğinden bulunur veya açılır.
 */
export { BUGUN, SIMDI };
type Db = Pool | PoolClient;
const KORUNAN = new Set(['kimlik', 'taraf_no', 'olusturan_ref', 'olusturma_zamani']);

export async function tarafGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('taraf', kosul, alanlar, { donus, korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Yeni ana kayıt açılır (taraf numarası çağıran tarafından sayaçtan alınır); kimlik döner. */
export async function tarafOlustur(db: Db, alanlar: Alanlar): Promise<{ kimlik: string }> {
  const q = ekleSorgusu('taraf', alanlar);
  return (await db.query(q.sql, q.p)).rows[0];
}

/** KVKK: dosyanın gerçek kişi tarafları, başka imha edilmemiş dosyada kullanılmıyorsa kimlik bilgilerinden arındırılır. */
export async function dosyaTaraflariniImhaEt(db: Db, dosya: string, metin: string): Promise<void> {
  await db.query(`UPDATE taraf t SET unvan_ad_soyad = $2, telefon = NULL, eposta = NULL, adres = NULL, tckn = NULL WHERE t.kisi_turu = 'Gerçek kişi' AND t.kimlik IN (SELECT taraf_ref FROM dosya_tarafi WHERE dosya_ref = $1::uuid) AND NOT EXISTS (SELECT 1 FROM dosya_tarafi x JOIN dosya d ON d.kimlik = x.dosya_ref WHERE x.taraf_ref = t.kimlik AND d.kimlik <> $1::uuid AND d.imha_zamani IS NULL)`, [dosya, metin]);
}

export { esit };
export { koru };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** yat: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function yatKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('yat', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** dosya modülünün işlemi; SQL sabittir (YG-1143). */
export function yatGuncelleTamBoyM(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE yat SET tam_boy_m = coalesce($2, tam_boy_m), boy_kaynagi = CASE WHEN $2::numeric IS NOT NULL THEN $5 ELSE boy_kaynagi END, govde_malzemesi = coalesce($3, govde_malzemesi), govde_kaynagi = CASE WHEN $3::text IS NOT NULL THEN $5 ELSE govde_kaynagi END, tahrik_turu = coalesce($4, tahrik_turu), katalog_teyit = coalesce($6, katalog_teyit), guncelleme_zamani = now() WHERE kimlik = $1`, p); }
/** portal modülünün işlemi; SQL sabittir (YG-1143). */
export function yatGuncelleLehtarMuvafakatiRef(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE yat SET lehtar_muvafakati_ref = $2, guncelleme_zamani = now() WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, p); }
/** portal modülünün işlemi; SQL sabittir (YG-1143). */
export function yatGuncelleYatSahibiRef(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE yat SET yat_sahibi_ref = $1 WHERE kimlik = (SELECT yat_ref FROM talep WHERE kimlik = $2)`, p); }
/**
 * DNT-22a (YG-023, alan sözlüğü yat.gecici_kayit "kimlik tamamlanınca kaldırılır"): geçici yat kaydı iki koşul birlikte sağlanınca kalkar;
 * çağıran olay (mükerrerlik kararı, Yat Bilgisini Kaydet, Marka ve Modeli Kaydet, yat kaydı düzeltme) hangisi sonra gelirse onda kalkar.
 * 1. Yatın ihbarında mükerrerlik kontrolü yapılmıştır ve ihbar bu yat kaydıyla sürer (Mükerrer değil veya gerekçeli ayrı olay; mevcut dosyaya
 *    bağlanan ihbarın yat kaydı ana kayıt olmadığından geçici kalır).
 * 2. Kimlik alanları tamdır: ad, marka/model (listedeki model ya da "Diğer" / "Bilinmiyor" ile yazılmış marka ve model; YG-2229), boy, gövde malzemesi, tahrik.
 * "Diğer" ile yazılan modelin Teknik Müdür onayını beklemesi (diger_onay_durumu) marka–model listesinin konusudur; yat kaydını geçici tutmaz.
 * Değişiklik yat tablosunun kayıt izi tetikleyicisiyle (kayit_iz) kayıt izine yazılır. Kaldırıldıysa true döner.
 */
export async function yatGeciciKaydiKaldir(db: YazDb, yat: string | null | undefined): Promise<boolean> {
  if (!yat) return false;
  return Boolean((await db.query(`UPDATE yat y SET gecici_kayit = false, guncelleme_zamani = now() WHERE y.kimlik = $1 AND y.gecici_kayit
    AND nullif(trim(y.yat_adi), '') IS NOT NULL
    AND (y.marka_model_ref IS NOT NULL OR (nullif(trim(y.marka_diger), '') IS NOT NULL AND nullif(trim(y.model_diger), '') IS NOT NULL))
    AND y.tam_boy_m IS NOT NULL AND nullif(trim(y.govde_malzemesi), '') IS NOT NULL AND y.govde_malzemesi <> 'Bilinmiyor' AND nullif(trim(y.tahrik_turu), '') IS NOT NULL
    AND EXISTS (SELECT 1 FROM talep t WHERE t.yat_ref = y.kimlik AND t.mukerrerlik_sonucu IN ('Mükerrer değil', 'Ayrı olay (gerekçeli)'))`, [yat])).rowCount);
}

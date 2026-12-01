import type { Pool, PoolClient, QueryResult } from 'pg';
import { guncelleSorgusu, type Alanlar, BUGUN, ekleSorgusu, esit, koru, SIMDI, silSorgusu } from './yazim.js';

/** YG-1143: onay talebinin (dış onay, ONY) sahibi onay modülüdür; diğer modüller onay talebini yalnız bu işlevlerle değiştirir. */
type Db = Pool | PoolClient;
const KORUNAN = new Set(['kimlik', 'ony_kod', 'hazirlayan_ref', 'olusturma_zamani', 'kod_ozeti', 'belirtec_ozeti']);

/** Koşulu sağlayan onay taleplerinin alanlarını yazar (durum, alıcı, dosya bağı vb.). */
export async function onayTalebiGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('onay_talebi', kosul, alanlar, { donus, korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Bekleyen onay vekile geçer; ilk alıcının adı adına onaylanan kişi olarak korunur. */
export async function onayAlicisiniDevret(db: Db, kimlik: string, g: { kullanici: string; ad: string; telefon: string | null }): Promise<QueryResult> {
  return db.query(`UPDATE onay_talebi SET adina_onay_sahibi = coalesce(adina_onay_sahibi, alici_ad), alici_kullanici_ref = $2, alici_ad = $3, telefon = $4 WHERE kimlik = $1 AND durum = 'Bekliyor'`, [kimlik, g.kullanici, g.ad, g.telefon]);
}

export { BUGUN };
export { esit };
export { koru };
export { SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** firma_fiyat_kalemi: yeni kayıt (YG-1143). */
export function firmaFiyatKalemiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('firma_fiyat_kalemi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** firma_fiyat_kalemi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function firmaFiyatKalemiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('firma_fiyat_kalemi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

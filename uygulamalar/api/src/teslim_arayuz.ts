import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: teslim modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** sokulen_parca: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function sokulenParcaKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('sokulen_parca', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** teslim_kaydi: yeni kayıt (YG-1143). */
export function teslimKaydiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('teslim_kaydi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** teslim_kaydi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function teslimKaydiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('teslim_kaydi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** garanti modülünün işlemi; SQL sabittir (YG-1143). */
export function teslimKaydiGuncelleBakimOnerileri(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE teslim_kaydi SET bakim_onerileri = $2 WHERE kimlik = (SELECT kimlik FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor' ORDER BY olusturma_zamani DESC LIMIT 1) RETURNING kimlik`, p); }

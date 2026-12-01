import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: tedarik modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** malzeme_giris_kabulu: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function malzemeGirisKabuluKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('malzeme_giris_kabulu', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** tedarik_siparisi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function tedarikSiparisiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('tedarik_siparisi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

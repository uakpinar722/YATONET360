import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: hesabim modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** acik_riza: yeni kayıt (YG-1143). */
export function acikRizaKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('acik_riza', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** acik_riza: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function acikRizaKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('acik_riza', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

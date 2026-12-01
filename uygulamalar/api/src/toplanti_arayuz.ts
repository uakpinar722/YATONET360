import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: toplanti modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** toplanti: yeni kayıt (YG-1143). */
export function toplantiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('toplanti', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** toplanti_karar: yeni kayıt (YG-1143). */
export function toplantiKararKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('toplanti_karar', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** toplanti_karar: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function toplantiKararKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('toplanti_karar', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** toplanti_katilimci: yeni kayıt (YG-1143). */
export function toplantiKatilimciKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('toplanti_katilimci', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }

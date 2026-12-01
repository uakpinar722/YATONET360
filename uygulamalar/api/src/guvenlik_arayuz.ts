import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: guvenlik modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** olay_kaydi: yeni kayıt (YG-1143). */
export function olayKaydiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('olay_kaydi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** olay_kaydi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function olayKaydiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('olay_kaydi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** kvkk modülünün işlemi; SQL sabittir (YG-1143). */
export function goruntulemeIziSilZaman(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`DELETE FROM goruntuleme_izi WHERE zaman < $1`, p); }

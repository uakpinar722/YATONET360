import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: acil modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** firma modülünün işlemi; SQL sabittir (YG-1143). */
export function acilKonumGuncelleAktif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE acil_konum a SET aktif = false, durduran = 'Dosya Kapanışı', durma_zamani = now() FROM dosya d WHERE d.kimlik = $1 AND d.talep_ref = a.talep_ref AND a.aktif`, p); }
/** kvkk modülünün işlemi; SQL sabittir (YG-1143). */
export function konumKaydiSilZaman(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`DELETE FROM konum_kaydi WHERE zaman < $1`, p); }

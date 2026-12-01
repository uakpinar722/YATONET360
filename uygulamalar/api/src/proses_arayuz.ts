import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: proses modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** yontem modülünün işlemi; SQL sabittir (YG-1143). */
export function prosesSiniriEkleYontemRaporu(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO proses_siniri (is_emri_ref, proses_turu, sicaklik_min, sicaklik_max, nem_min, nem_max, dayanak, giren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (is_emri_ref, proses_turu) DO NOTHING`, p); }

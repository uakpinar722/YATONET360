import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: rapor modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** teklif modülünün işlemi; SQL sabittir (YG-1143). */
export function katalogGelistirmeKaydiEkleTeklif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO katalog_gelistirme_kaydi (dosya_ref, kapsam_satiri_ref, anahtar, aciklama, birim) VALUES ($1,$2,lower(btrim($3)),btrim($3),$4) ON CONFLICT (dosya_ref, anahtar) DO NOTHING`, p); }

import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: mobil modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** yetki modülünün işlemi; SQL sabittir (YG-1143). */
export function mobilCihazGuncelleDurum(db: YazDb): Promise<QueryResult> { return db.query(`UPDATE mobil_cihaz SET durum = 'İptal', iptal_nedeni = 'Yeniden Doğrulama', iptal_zamani = now() WHERE durum = 'Aktif' AND son_dogrulama < now() - interval '30 days'`); }

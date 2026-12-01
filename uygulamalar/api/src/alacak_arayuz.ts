import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: alacak modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** ticari modülünün işlemi; SQL sabittir (YG-1143). */
export function ucuncuKisiOdemeGuncelleDurum(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE ucuncu_kisi_odeme SET durum = 'Kullanıldı' WHERE kimlik = $1 AND durum = 'Onaylandı' AND tutar_eur >= $2 RETURNING kimlik`, p); }

import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: veri kalitesi kurallarının sahibi veri kalitesi modülüdür; diğer modüller kurallara yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** Rol sahipliği devrinde yürürlükteki kuralların sahibi yeni role geçer. */
export function kaliteKuraliSahipDevri(db: YazDb, eskiRol: string, yeniRol: string): Promise<QueryResult> {
  return db.query(`UPDATE kalite_kurali SET sahip_rol = $2 WHERE sahip_rol = $1 AND durum = 'Yürürlükte'`, [eskiRol, yeniRol]);
}

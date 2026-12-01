import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: rol izinlerinin sahibi yetki modülüdür; diğer modüller rol izinlerine yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** Rol devrinde eski rolün izinleri yeni role eklenir (var olan izin tekrarlanmaz). */
export function rolIzinleriniKopyala(db: YazDb, kaynakRol: string, hedefRol: string): Promise<QueryResult> {
  return db.query(`INSERT INTO rol_izni (rol_ref, izin) SELECT $2, z.izin FROM rol_izni z WHERE z.rol_ref = $1 AND NOT EXISTS (SELECT 1 FROM rol_izni x WHERE x.rol_ref = $2 AND x.izin = z.izin)`, [kaynakRol, hedefRol]);
}

import type { Pool, PoolClient } from 'pg';

/** DNT-6: birden çok tabloya yazan iş tek veritabanı işleminde yürür; ara adımda hata olursa hiçbir yazma kalıcı olmaz (yarım kayıt kalmaz). */
export async function islemde<T>(db: Pool, f: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
  finally { c.release(); }
}

import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: problem modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** sistem_bulgusu: yeni kayıt (YG-1143). */
export function sistemBulgusuKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('sistem_bulgusu', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }

/** surum modülünün işlemi; SQL sabittir (YG-1143). */
export function problemKaydiEkleSurumHizmet(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO problem_kaydi (problem_no, kaynak, baslik, aciklama, sorumlu_ref, hedef_tarih, acan_ref) VALUES ($1,'Üretim Sonrası İzleme',$2,$3,$4,current_date + 7,$4) RETURNING kimlik`, p); }

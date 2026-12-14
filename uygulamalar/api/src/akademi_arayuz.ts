import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, koru, SIMDI, type Alanlar } from './yazim.js';

/** YG-1143: akademi modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** akademi_beyan: yeni kayıt (YG-1143). */
export function akademiBeyanKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('akademi_beyan', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }

/** EGT-1: öz denetim (YG-1652) sentetik ortamında hesaplar sistem derslerini (kodlu dersler) okumuş sayılır; desen e-posta LIKE kalıbıdır. */
export function sistemDersBeyaniEkleOzDenetim(db: YazDb, desenler: string[]): Promise<QueryResult> {
  return db.query(`INSERT INTO akademi_beyan (ders_ref, surum, personel_ref) SELECT d.kimlik, d.surum, h.kimlik FROM akademi_ders d CROSS JOIN kullanici_hesabi h
    WHERE d.kod IS NOT NULL AND d.aktif AND h.kullanici_grubu = 'LGM İç Rolü' AND h.e_posta LIKE ANY ($1::text[]) ON CONFLICT DO NOTHING`, [desenler]);
}

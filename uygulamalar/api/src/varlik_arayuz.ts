import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: varlik modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** personel_zimmet: yeni kayıt (YG-1143). */
export function personelZimmetKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('personel_zimmet', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** personel_zimmet: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function personelZimmetKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('personel_zimmet', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** idari modülünün işlemi; SQL sabittir (YG-1143). */
export function varlikGuncelleDurum(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE varlik SET durum = 'Kayıp' WHERE kimlik = $1 AND durum <> 'Kayıp' RETURNING varlik_no, tur, ad`, p); }
/** idari modülünün işlemi; SQL sabittir (YG-1143). */
export function varlikGuncelleDurum2(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE varlik SET durum = CASE WHEN EXISTS (SELECT 1 FROM personel_zimmet z WHERE z.varlik_ref = varlik.kimlik AND z.iade_zamani IS NULL) THEN 'Zimmette' ELSE 'Depoda' END, ariza_zamani = NULL, yedek_ref = NULL WHERE kimlik = $1`, p); }
/** idari modülünün işlemi; SQL sabittir (YG-1143). */
export function varlikGuncelleDurum3(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE varlik SET durum = 'Arızalı', ariza_zamani = coalesce(ariza_zamani, now()), kritik_cihaz = coalesce($2, kritik_cihaz), yedek_ref = coalesce($3, yedek_ref) WHERE kimlik = $1`, p); }

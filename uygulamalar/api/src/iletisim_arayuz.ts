import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: iletisim modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** geri modülünün işlemi; SQL sabittir (YG-1143). */
export function duyuruEkleGeriYukleme(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO duyuru (baslik, govde, zorunlu, kapsam, yayimlayan_ref, bitis_zamani, durum) VALUES ($1,$2,true,'LGM',$3, now() + interval '7 days','Yayında')`, p); }
/** geri modülünün işlemi; SQL sabittir (YG-1143). */
export function duyuruEkleGeriYukleme2(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO duyuru (baslik, govde, zorunlu, kapsam, yayimlayan_ref, bitis_zamani, durum) VALUES ('YATONET 360 Hizmet Bilgilendirmesi',$1,true,'Dış',$2, now() + interval '7 days','Yayında')`, p); }
/** ozel modülünün işlemi; SQL sabittir (YG-1143). */
export function duyuruEkleOzelGun(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO duyuru (baslik, govde, zorunlu, kapsam, yayimlayan_ref, bitis_zamani, durum) VALUES ($1,$2,false,'LGM',$3, now() + interval '7 days','Yayında') RETURNING kimlik`, p); }

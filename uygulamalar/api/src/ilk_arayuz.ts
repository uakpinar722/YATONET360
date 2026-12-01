import type { Pool, PoolClient, QueryResult } from 'pg';

/** YG-1143: ilk modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** oz modülünün işlemi; SQL sabittir (YG-1143). */
export function aydinlatmaKaydiEkleOzDenetim(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT kimlik, 'Çalışan', 'KVKK-05', 'R00', 'Türkçe', 'Web' FROM kullanici_hesabi WHERE e_posta LIKE $1`, p); }
/** oz modülünün işlemi; SQL sabittir (YG-1143). */
export function kullanimKosullariKabuluEkleOzDenetim(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) SELECT kimlik, 'R00', 'Türkçe' FROM kullanici_hesabi WHERE e_posta LIKE $1`, p); }

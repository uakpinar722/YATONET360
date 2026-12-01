import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: saha modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** bulgu: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function bulguKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('bulgu', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** garanti_sikayet: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function garantiSikayetKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('garanti_sikayet', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** firma modülünün işlemi; SQL sabittir (YG-1143). */
export function sapmaKaydiGuncelleEkIsEmriRef(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE sapma_kaydi SET ek_is_emri_ref = $3 WHERE kimlik = $1 AND dosya_ref = $2 AND zarf_genisledi AND ek_is_emri_ref IS NULL RETURNING kimlik`, p); }
/** garanti modülünün işlemi; SQL sabittir (YG-1143). */
export function garantiSikayetGuncelleYanitZamani(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE garanti_sikayet SET yanit_zamani = coalesce(yanit_zamani, now()) WHERE kimlik = $1`, p); }
/** sosyal modülünün işlemi; SQL sabittir (YG-1143). */
export function garantiSikayetEkleSosyalMedya(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO garanti_sikayet (kayit_no, dosya_ref, kayit_turu, kanal, bildirim_zamani, konum, oncelik, tekrarlayan, sikayet_konusu, yanit_son, sikayet_takip_ref, sikayet_sonuc_ref, olusturan_ref) VALUES ($1,$2,ARRAY['Şikâyet'],'Sosyal Medya',$3,$4,'Normal',false,$5,$6,$7,$8,$9) RETURNING kimlik`, p); }

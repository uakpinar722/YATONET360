import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: marka modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** yat_marka_model: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function yatMarkaModelKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('yat_marka_model', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** yat modülünün işlemi; SQL sabittir (YG-1143). */
export function yatMarkaModelEkleYat(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO yat_marka_model (marka_kodu, marka, model, kaynak, fotograf, teknik_veri, durum) VALUES ($1,$2,$3,'Geçici kayıt onayı','Yok','Yok','Fotoğraf ve teknik eksik') ON CONFLICT (tr_norm(marka), tr_norm(model)) DO UPDATE SET guncelleme_zamani = now() RETURNING kimlik`, p); }

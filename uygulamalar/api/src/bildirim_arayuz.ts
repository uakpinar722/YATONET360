import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, esit, guncelleSorgusu, koru, SIMDI, type Alanlar } from './yazim.js';

/** YG-1143: bildirim modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** gonderim: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function gonderimKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('gonderim', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** saha modülünün işlemi; SQL sabittir (YG-1143). DNT-181, DNT-192: vefat iptali kaydın dosya bağıyla (dosya_ref, dizinli) çalışır; teklif, fatura, iş emri
 *  kimliğiyle kuyruğa girmiş iletiler de durur. Dosya bağı olmayan eski kayıtta olay anahtarındaki dosya kimliği yedek koşuldur (yalnız bekleyenlerde). */
export function gonderimGuncelleDurum(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE gonderim SET durum = 'Başarısız', son_hata = 'Vefat işareti', kok_neden = 'Diğer' WHERE durum = 'Bekliyor' AND (dosya_ref = $1::uuid OR (dosya_ref IS NULL AND olay_anahtari LIKE '%' || $1 || '%'))`, p); }

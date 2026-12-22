import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, esit, guncelleSorgusu, koru, SIMDI, type Alanlar } from './yazim.js';

/** YG-1143: bildirim modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** gonderim: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function gonderimKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('gonderim', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** saha modülünün işlemi; SQL sabittir (YG-1143). DNT-181, DNT-192: vefat iptali kaydın dosya bağıyla (dosya_ref, dizinli) çalışır; teklif, fatura, iş emri
 *  kimliğiyle kuyruğa girmiş iletiler de durur. Dosya bağı olmayan eski kayıtta olay anahtarındaki dosya kimliği yedek koşuldur (yalnız bekleyenlerde). */
export function gonderimGuncelleDurum(db: YazDb, p: unknown[]): Promise<QueryResult> {
  // BLD-K4 (CEO 22.12.2026, A): yalnız vefat eden yat sahibinin kendi adreslerine (taraf e-postası, telefonu, kullanıcı hesabı) bekleyen iletiler durur;
  // kaptan, kayıtlı temsilci, sigorta, firma ve diğer taraflara giden iletiler sürer.
  return db.query(`UPDATE gonderim g SET durum = 'Başarısız', son_hata = 'Vefat işareti', kok_neden = 'Diğer' WHERE g.durum = 'Bekliyor' AND (g.dosya_ref = $1::uuid OR (g.dosya_ref IS NULL AND g.olay_anahtari LIKE '%' || $1 || '%'))
    AND EXISTS (SELECT 1 FROM dosya vd JOIN dosya_tarafi vt ON vt.dosya_ref = vd.kimlik AND vt.taraf_rolu = 'Yat Sahibi' LEFT JOIN kullanici_hesabi vh ON vh.kimlik = vt.kullanici_ref
    WHERE vd.kimlik = $1::uuid AND vd.vefat_isareti AND NOT (g.kanal = 'E-posta' AND lower(g.hedef COLLATE "C") = lower(coalesce(vd.vefat_temsilci_eposta, '') COLLATE "C"))
      AND ((g.kanal = 'E-posta' AND lower(g.hedef COLLATE "C") IN (lower(vt.eposta COLLATE "C"), lower(vh.e_posta COLLATE "C")))
        OR (g.kanal <> 'E-posta' AND right(regexp_replace(g.hedef, '\\D', '', 'g'), 10) IN (right(regexp_replace(vt.telefon, '\\D', '', 'g'), 10), right(regexp_replace(vh.cep_telefonu, '\\D', '', 'g'), 10)))
        OR (g.kullanici_ref IS NOT NULL AND vt.kullanici_ref = g.kullanici_ref)))`, p);
}

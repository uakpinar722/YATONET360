import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: odeme modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** hakedis_mahsubu: yeni kayıt (YG-1143). */
export function hakedisMahsubuKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('hakedis_mahsubu', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** hakedis_mahsubu: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function hakedisMahsubuKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('hakedis_mahsubu', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** odeme_talimati: yeni kayıt (YG-1143). */
export function odemeTalimatiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('odeme_talimati', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** odeme_talimati: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function odemeTalimatiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('odeme_talimati', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** tedarikci_faturasi: yeni kayıt (YG-1143). */
export function tedarikciFaturasiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('tedarikci_faturasi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** tedarikci_faturasi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function tedarikciFaturasiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('tedarikci_faturasi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** firma modülünün işlemi; SQL sabittir (YG-1143). */
export function hakedisMahsubuGuncelleItirazSonucu(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE hakedis_mahsubu SET itiraz_sonucu = $2, itiraz_gerekcesi = $3, itiraz_karar_veren_ref = $4, itiraz_karar_zamani = now(), statu = CASE WHEN $2 = 'Kabul' THEN 'Reddedildi' ELSE statu END, kalan_eur = CASE WHEN $2 = 'Kabul' THEN 0 ELSE kalan_eur END WHERE kimlik = $1`, p); }
/** ticari modülünün işlemi; SQL sabittir (YG-1143). */
export function hakedisMahsubuGuncelleKalanEur(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE hakedis_mahsubu m SET kalan_eur = m.kalan_eur + x.tutar_eur FROM talimat_mahsubu x WHERE x.mahsup_ref = m.kimlik AND x.talimat_ref = $1`, p); }
/** ticari modülünün işlemi; SQL sabittir (YG-1143). */
export function hakedisMahsubuGuncelleKalanEur2(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE hakedis_mahsubu SET kalan_eur = kalan_eur - $2 WHERE kimlik = $1`, p); }

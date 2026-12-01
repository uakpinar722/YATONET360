import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: kalan modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** firma_ekipmani: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function firmaEkipmaniKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('firma_ekipmani', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** yat_malik: yeni kayıt (YG-1143). */
export function yatMalikKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('yat_malik', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** yat_malik: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function yatMalikKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('yat_malik', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** yat_yetkilisi_kaydi: yeni kayıt (YG-1143). */
export function yatYetkilisiKaydiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('yat_yetkilisi_kaydi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** yat_yetkilisi_kaydi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function yatYetkilisiKaydiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('yat_yetkilisi_kaydi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** teklif modülünün işlemi; SQL sabittir (YG-1143). */
export function onBilgilendirmeCaymaKaydiEkleTeklif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO on_bilgilendirme_cayma_kaydi (teklif_ref, dosya_ref, on_bilgilendirme_zamani, sozlesme_zamani, cayma_bitis, erken_ifa_onayi) VALUES ($1,$2,$6,$3,$4,$5) ON CONFLICT (teklif_ref) DO NOTHING`, p); }
/** yetki modülünün işlemi; SQL sabittir (YG-1143). */
export function yatYetkilisiKaydiGuncelleBelgeDurumu(db: YazDb): Promise<QueryResult> { return db.query(`UPDATE yat_yetkilisi_kaydi SET belge_durumu = 'Bekleniyor' WHERE belge_durumu = 'Geçerli' AND bitis_tarihi < current_date RETURNING kullanici_ref`); }
/** yetkili modülünün işlemi; SQL sabittir (YG-1143). */
export function yatMalikGuncelleYetkili(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE yat_malik SET yetkili = false WHERE yat_ref = $1 AND yetkili`, p); }

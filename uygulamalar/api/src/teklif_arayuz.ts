import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, type Alanlar } from './yazim.js';

/** YG-1143: teklif modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** fiyat_teklifi: yeni kayıt (YG-1143). */
export function fiyatTeklifiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('fiyat_teklifi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** fiyat_teklifi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function fiyatTeklifiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('fiyat_teklifi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** fiyat_teklifi_kalemi: yeni kayıt (YG-1143). */
export function fiyatTeklifiKalemiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('fiyat_teklifi_kalemi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** fiyat_teklifi_kalemi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function fiyatTeklifiKalemiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('fiyat_teklifi_kalemi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** kartela_kalemi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function kartelaKalemiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('kartela_kalemi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** sigorta_onayi: yeni kayıt (YG-1143). */
export function sigortaOnayiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('sigorta_onayi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }

/** firma modülünün işlemi; SQL sabittir (YG-1143). */
export function firmaFiyatTeklifiEkleFirma(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO firma_fiyat_teklifi (teklif_no, dosya_ref, kurulus_ref, cetvel_ref, durum, gecerlilik, giren_ref) VALUES ($1,$2,$3,$4,'Gönderildi',(now() AT TIME ZONE 'Europe/Istanbul')::date + $5::int,$6) RETURNING kimlik`, p); }
/** firma modülünün işlemi; SQL sabittir (YG-1143). */
export function firmaFiyatTeklifiGuncelleToplamEur(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE firma_fiyat_teklifi SET toplam_eur = (SELECT sum(k.birim_fiyat_eur * s.miktar) FROM firma_fiyat_kalemi k JOIN kapsam_satiri s ON s.kimlik = k.satir_ref WHERE k.teklif_ref = $1) WHERE kimlik = $1`, p); }
/** onay modülünün işlemi; SQL sabittir (YG-1143). */
export function fiyatTeklifiGuncelleStatu(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE fiyat_teklifi SET statu = 'Gönderildi', karar = NULL, karar_zamani = NULL, sigorta_karar_son = now() + interval '5 days' WHERE kimlik = $1`, p); }
/** onay modülünün işlemi; SQL sabittir (YG-1143). */
export function fiyatTeklifiKalemiGuncelleOnayDurumu(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE fiyat_teklifi_kalemi SET onay_durumu = 'Onaylandı' WHERE teklif_ref = $1 AND NOT opsiyon`, p); }
/** rapor modülünün işlemi; SQL sabittir (YG-1143). */
export function kartelaKalemiEkleRapor(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO kartela_kalemi (kod, surum, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur, maliyet_tarihi, kaynak_norm, izin_gerektirir) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(now() AT TIME ZONE 'Europe/Istanbul')::date,'Kart önerisi',coalesce($9::boolean, false))`, p); }
/** sigorta modülünün işlemi; SQL sabittir (YG-1143). */
export function sigortaOnayiGuncelleTutarKontrolSonucu(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE sigorta_onayi s SET tutar_kontrol_sonucu = $2, tutar_kontrol_gerekcesi = $3, tutar_kontrol_eden_ref = $4, tutar_kontrol_zamani = now()
      FROM dosya d WHERE s.kimlik = $1 AND d.kimlik = s.dosya_ref AND s.tutar_kontrol_sonucu IS NULL RETURNING s.kaydi_yapan_ref, s.onaylanan_tutar_eur, d.dosya_no`, p); }

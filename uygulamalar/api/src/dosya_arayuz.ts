import type { Pool, PoolClient, QueryResult } from 'pg';
import { ekleSorgusu, guncelleSorgusu, SIMDI, type Alanlar, BUGUN, esit, koru } from './yazim.js';

/**
 * YG-1143: dosya tablosunun ve alt tablolarının sahibi dosya modülüdür. Diğer modüller dosya kaydını açmak, dosya alanlarını ve alt kayıtları
 * yazmak için yalnız bu işlevleri kullanır; statü ve aşama geçişi ayrıca dosya.ts statuYaz ile iş kuralı denetiminden geçer.
 */
export { SIMDI };
type Db = Pool | PoolClient;

const DOSYA_KORUNAN = new Set(['kimlik', 'dosya_no', 'olusturan_ref', 'olusturma_zamani']);

/**
 * Dosyanın verilen alanlarını yazar. SIMDI değeri sunucu saatini (now()) yazar. kosul verilirse yalnız koşulu sağlayan dosya güncellenir
 * (null değer IS NULL anlamındadır); donus verilen alanlar güncellenmiş satırdan döner.
 */
export async function dosyaAlanYaz(db: Db, kimlik: string, alanlar: Alanlar, s: { kosul?: Alanlar; donus?: string[] } = {}): Promise<QueryResult> {
  const q = guncelleSorgusu('dosya', { kimlik, ...s.kosul }, alanlar, { donus: s.donus, korunan: DOSYA_KORUNAN });
  return db.query(q.sql, q.p);
}

/** Yeni dosya kaydı açar (acil kısa kayıt, ayrılan dosya); kimlik ve dosya numarası döner. */
export async function dosyaOlustur(db: Db, alanlar: Alanlar): Promise<{ kimlik: string; dosya_no: string }> {
  const q = ekleSorgusu('dosya', alanlar, ['kimlik', 'dosya_no']);
  return (await db.query(q.sql, q.p)).rows[0];
}

/** Teknik kapanışta teslim tarihi son teslim kaydından (yoksa bugün) alınır; kanuni sorumluluk 24 ay sonra biter. */
export async function dosyaTeslimTarihiYaz(db: Db, kimlik: string): Promise<void> {
  await db.query(`UPDATE dosya SET teslim_tarihi = x.t, kanuni_sorumluluk_bitis = x.t + interval '24 months' FROM (SELECT coalesce((SELECT max(teslim_zamani AT TIME ZONE 'Europe/Istanbul')::date FROM teslim_kaydi WHERE dosya_ref = $1 AND durum IN ('Teslim Edildi', 'Teslim Edildi - Onay Verilmedi')), current_date) t) x WHERE kimlik = $1`, [kimlik]);
}

/** YG-080: yeniden açılan dosyada yeni çevrim başlar; ilk kapanış zamanı korunur, kapanış nedeni geçmişte kalır. */
export async function dosyaYenidenAcildi(db: Db, kimlik: string, gerekce: string): Promise<void> {
  await db.query(`UPDATE dosya SET yeniden_acma_gerekcesi = $2, kapanma_nedeni = NULL, ilk_kapanis_zamani = coalesce(ilk_kapanis_zamani, kapanis_zamani), cevrim = cevrim + 1, kapanis_zamani = NULL WHERE kimlik = $1`, [kimlik, gerekce]);
}

/** Dosya modülünün alt tabloları; diğer modüller bunlara yalnız aşağıdaki adlı işlevlerle yazar. */
type AltTablo = 'dosya_tarafi' | 'dosya_ekibi_atamasi' | 'dosya_statu_gecmisi' | 'dosya_sigorta_kaydi';

async function altEkle(db: Db, tablo: AltTablo, alanlar: Alanlar): Promise<{ kimlik: string }> {
  const q = ekleSorgusu(tablo, alanlar); return (await db.query(q.sql, q.p)).rows[0];
}

async function altGuncelle(db: Db, tablo: AltTablo, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu(tablo, kosul, alanlar, { donus }); return db.query(q.sql, q.p);
}

export function dosyaTarafiEkle(db: Db, alanlar: Alanlar) { return altEkle(db, 'dosya_tarafi', alanlar); }
export function dosyaTarafiGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar) { return altGuncelle(db, 'dosya_tarafi', kosul, alanlar); }
export function ekipAtamasiEkle(db: Db, alanlar: Alanlar) { return altEkle(db, 'dosya_ekibi_atamasi', alanlar); }
export function ekipAtamasiGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]) { return altGuncelle(db, 'dosya_ekibi_atamasi', kosul, alanlar, donus); }
export function statuGecmisiEkle(db: Db, alanlar: Alanlar) { return altEkle(db, 'dosya_statu_gecmisi', alanlar); }
export function sigortaKaydiEkle(db: Db, alanlar: Alanlar) { return altEkle(db, 'dosya_sigorta_kaydi', alanlar); }
export function sigortaKaydiGuncelle(db: Db, dosya: string, alanlar: Alanlar) { return altGuncelle(db, 'dosya_sigorta_kaydi', { dosya_ref: dosya }, alanlar); }

/** Alt dosya açılışında ana dosyanın aktif tarafları yeni dosyaya kopyalanır. */
export async function dosyaTaraflariniKopyala(db: Db, kaynak: string, hedef: string, olusturan: string): Promise<void> {
  await db.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_ref, taraf_rolu, kurulus_unvani, kisi_adi_soyadi, gorevi, sifat, telefon, eposta, kullanici_ref, olusturan_ref) SELECT $2, taraf_ref, taraf_rolu, kurulus_unvani, kisi_adi_soyadi, gorevi, sifat, telefon, eposta, kullanici_ref, $3 FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif`, [kaynak, hedef, olusturan]);
}

export { BUGUN };
export { esit };
export { koru };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** acik_konu: yeni kayıt (YG-1143). */
export function acikKonuKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('acik_konu', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** beklemede_isareti: yeni kayıt (YG-1143). */
export function beklemedeIsaretiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('beklemede_isareti', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** beklemede_isareti: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function beklemedeIsaretiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('beklemede_isareti', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** DNT-162: süresi dolan koşullu kabulün işareti, gecikmiş açık iş kalmayınca kendiliğinden kaldırılır (kalite modülü kullanır). */
export function beklemedeIsaretiKosulluKaldir(db: YazDb, dosya: string): Promise<QueryResult> { return db.query(`UPDATE beklemede_isareti w SET kaldirilma_zamani = now(), guncelleme_zamani = now() WHERE w.dosya_ref = $1 AND w.neden = 'Koşullu Kabul Süresi Doldu' AND w.kaldirilma_zamani IS NULL AND NOT EXISTS (SELECT 1 FROM kabul_kaydi a JOIN acik_is_kalemi p ON p.kabul_ref = a.kimlik WHERE a.dosya_ref = $1 AND a.kabul_turu = 'Koşullu Kabul' AND a.kosul_bitis < (now() AT TIME ZONE 'Europe/Istanbul')::date AND p.kapanis_zamani IS NULL)`, [dosya]); }
/** talimat_kaydi: yeni kayıt (YG-1143). */
export function talimatKaydiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('talimat_kaydi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }

/** firma modülünün işlemi; SQL sabittir (YG-1143). */
export function beklemedeIsaretiEkleFirma(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO beklemede_isareti (dosya_ref, kayit_turu, kayit_referansi, neden, sorumlu_ref, hedef_tarih, durum_mesaji, sayac_durur, olusturan_ref) VALUES ($1,'İş Emri',$2,'Kabul Bekletmede',$3,(now() AT TIME ZONE 'Europe/Istanbul')::date + 7,$4,false,$3)`, p); }
/** saha modülünün işlemi; SQL sabittir (YG-1143). */
export function acikKonuEkleSaha(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO acik_konu (konu_no, dosya_ref, baslik, aciklama, kaynak, sahip_ref, hedef_tarih, olusturan_ref) VALUES ($1,$2,'Asbest / Eski TBT Boyası Şüphesi',$3,'Keşif',$4,current_date + 7,$4)`, p); }
/** saha modülünün işlemi; SQL sabittir (YG-1143). */
export function acikKonuEkleSahaKayit(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO acik_konu (konu_no, dosya_ref, baslik, aciklama, sahip_ref, hedef_tarih, olusturan_ref) VALUES ($1,$2,'Saha Engeli',$3,$4,(now() AT TIME ZONE 'Europe/Istanbul')::date + 2,$5)`, p); }
/** saha modülünün işlemi; SQL sabittir (YG-1143). */
export function acikKonuEkleSahaKayit2(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO acik_konu (konu_no, dosya_ref, baslik, aciklama, sahip_ref, hedef_tarih, olusturan_ref) VALUES ($1,$2,'Saha Düzeni',$3,$4,(now() AT TIME ZONE 'Europe/Istanbul')::date + 1,$5)`, p); }
/** teklif modülünün işlemi; SQL sabittir (YG-1143). */
export function acikKonuEkleTeklif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO acik_konu (konu_no, dosya_ref, baslik, aciklama, sahip_ref, hedef_tarih, olusturan_ref) VALUES ($1,$2,'Ek İş Yapılmadı',$3,$4,($5::timestamptz AT TIME ZONE 'Europe/Istanbul')::date + 7,$4)`, p); }

import type { Pool, PoolClient, QueryResult } from 'pg';
import { ekleSorgusu, guncelleSorgusu, SIMDI, type Alanlar } from './yazim.js';

/**
 * YG-1143: kullanıcı hesabı ve oturum kayıtlarının sahibi kimlik (giriş) modülüdür. Diğer modüller hesap açmak, hesap alanlarını yazmak,
 * parola değiştirmek, hesabı imha etmek, oturum açmak ve oturumları sonlandırmak için yalnız bu işlevleri kullanır.
 */
export { SIMDI };
type Db = Pick<Pool | PoolClient, 'query'>; // havuz, havuz istemcisi veya tek istemci (öz denetim, ilk kurulum)

/** Parola ve sürüm yalnız parolaYaz ile değişir; kimlik ve oluşturma zamanı değişmez. */
const KORUNAN = new Set(['kimlik', 'olusturma_zamani', 'parola_ozeti', 'surum']);

export async function hesapOlustur(db: Db, alanlar: Alanlar): Promise<string> {
  const q = ekleSorgusu('kullanici_hesabi', alanlar);
  return (await db.query(q.sql, q.p)).rows[0].kimlik as string;
}

export async function hesapGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('kullanici_hesabi', kosul, alanlar, { donus, korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Yeni parola özeti yazılır ve hesap sürümü artar (açık oturumlar sürümle geçersizleşir); ek alanlar aynı anda yazılır. */
export async function parolaYaz(db: Db, kimlik: string, ozet: string, ek: Alanlar = {}, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('kullanici_hesabi', { kimlik }, { parola_ozeti: ozet, ...ek }, { donus });
  const sonuc = await db.query(q.sql.replace(' SET ', ' SET surum = surum + 1, '), q.p);
  await hatirlananCihazlariIptal(db, kimlik, 'Parola Değişikliği'); // BH-1
  return sonuc;
}

/** Hesap kurtarma: doğrulama uygulaması bağı, başarısız giriş sayacı ve kilit sıfırlanır; sürüm artar (açık oturumlar geçersizleşir). */
export async function hesapGuvenlikSifirla(db: Db, kimlik: string): Promise<void> {
  await db.query(`UPDATE kullanici_hesabi SET totp_gizli_sifreli = NULL, totp_son_adim = 0, basarisiz_giris_sayisi = 0, kilit_bitis_zamani = NULL, guncelleme_zamani = now(), surum = surum + 1 WHERE kimlik = $1`, [kimlik]);
  await hatirlananCihazlariIptal(db, kimlik, 'Hesap Kurtarma'); // BH-1
}

/** Hesap durumu yöneticice değişir; kapalı hesap yeniden açılmaz. Kapatılırsa kapanma zamanı yazılır. */
export async function hesapDurumuYaz(db: Db, kimlik: string, durum: string): Promise<QueryResult> {
  return db.query(`UPDATE kullanici_hesabi SET hesap_durumu = $2, kapanma_zamani = CASE WHEN $2 = 'Kapalı' THEN now() ELSE kapanma_zamani END WHERE kimlik = $1 AND hesap_durumu <> 'Kapalı' RETURNING kimlik`, [kimlik, durum]);
}

/** KVKK imhası: kimlik bilgileri silinir, kullanıcı adı benzersiz imha işaretine döner. */
export async function hesapImhaEt(db: Db, kimlik: string, metin: string): Promise<void> {
  await db.query(`UPDATE kullanici_hesabi SET ad_soyad = $2, kullanici_adi = 'imha-' || kimlik, e_posta = NULL, cep_telefonu = NULL, imha_zamani = now() WHERE kimlik = $1`, [kimlik, metin]);
}

/** YG-1049: kullanılmayan dış hesap 90. günde askıya alınır, 180. günde kapatılır; etkilenen hesaplar döner. */
export async function disHesaplariPasifYap(db: Db, simdi: Date): Promise<{ kapanan: string[]; askiya: string[] }> {
  const K = `kullanici_grubu NOT IN ('LGM İç Rolü', 'Sistem/Hizmet Hesabı') AND coalesce(son_giris_zamani, olusturma_zamani) <`;
  const a = await db.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Kapalı', kapanma_zamani = $1 WHERE hesap_durumu <> 'Kapalı' AND ${K} $1::timestamptz - interval '180 days' RETURNING kimlik`, [simdi]);
  const b = await db.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Askıda' WHERE hesap_durumu = 'Aktif' AND ${K} $1::timestamptz - interval '90 days' RETURNING kimlik`, [simdi]);
  return { kapanan: a.rows.map((r) => r.kimlik as string), askiya: b.rows.map((r) => r.kimlik as string) };
}

export type OturumBitisNedeni = 'Yetki değişikliği' | 'Güvenlik sınırlaması'; // oturum_bitis_nedeni_check içindeki yönetimsel nedenler

/** Kullanıcının (veya kaynak adresin) açık oturumları sonlanır; haric verilen oturum açık kalır. Sonlanan oturum sayısı döner. */
export async function oturumlariSonlandir(db: Db, s: { kullanici?: string | string[]; adres?: string; haric?: string }, neden: OturumBitisNedeni): Promise<number> {
  const p: unknown[] = [neden]; const k = ['bitis_zamani IS NULL'];
  if (s.kullanici !== undefined) { p.push(Array.isArray(s.kullanici) ? s.kullanici : [s.kullanici]); k.push(`kullanici_ref = ANY($${p.length}::text[])`); }
  if (s.adres !== undefined) { p.push(s.adres); k.push(`kaynak_adres = $${p.length}`); }
  if (s.haric !== undefined) { p.push(s.haric); k.push(`kimlik <> $${p.length}`); }
  if (k.length === 1) throw new Error('Oturum sonlandırmada kullanıcı veya adres zorunludur.');
  return (await db.query(`UPDATE oturum SET bitis_zamani = now(), bitis_nedeni = $1 WHERE ${k.join(' AND ')}`, p)).rowCount ?? 0;
}

/** Yeni oturum: kod bekleyen aşama dakikayla, tamamlanmış oturum saatle sınırlanır. */
export async function oturumAc(db: Db, g: { kullanici: string; belirtecOzeti: string; asama: 'Kod Bekliyor' | 'Tamam'; dakika?: number; saat?: number; adres: string }): Promise<string> {
  const sure = g.asama === 'Tamam' ? `make_interval(hours => $3)` : `make_interval(mins => $3)`;
  return (await db.query(`INSERT INTO oturum (kullanici_ref, belirtec_ozeti, asama, azami_bitis_zamani, kaynak_adres) VALUES ($1,$2,$5, now() + ${sure}, $4) RETURNING kimlik`, // son işlem zamanı varsayılan now()
    [g.kullanici, g.belirtecOzeti, g.asama === 'Tamam' ? g.saat : g.dakika, g.adres, g.asama])).rows[0].kimlik as string;
}

type YazDb = Pick<Pool | PoolClient, 'query'>;

/** portal modülünün işlemi; SQL sabittir (YG-1143). */
export function smsKoduEklePortal(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO sms_kodu (oturum_ref, kod_ozeti, son_gecerlilik) VALUES ($1,$2, now() + make_interval(mins => $3))`, p); }

/**
 * BH-1 (CEO 14.12.2026): "Bu cihazı 30 gün hatırla". Belirtecin yalnız özeti saklanır; ayrıcalıklı hesapta açılmaz (çağıran denetler).
 * Parola değişince, hesap kurtarılınca veya kullanıcı unutturunca iptal edilir.
 */
export async function hatirlananCihazAc(db: Db, kullanici: string, ozetDegeri: string, gun: number, adres: string): Promise<void> {
  await db.query(`INSERT INTO guvenilir_cihaz (kullanici_ref, belirtec_ozeti, son_gecerlilik, kaynak_adres) VALUES ($1, $2, now() + make_interval(days => $3), $4)`, [kullanici, ozetDegeri, gun, adres.slice(0, 100)]);
}
/** Geçerli hatırlanan cihaz ise son kullanım yazılır ve true döner. */
export async function hatirlananCihazGecerli(db: Db, kullanici: string, ozetDegeri: string): Promise<boolean> {
  return Boolean((await db.query(`UPDATE guvenilir_cihaz SET son_kullanim_zamani = now() WHERE kullanici_ref = $1 AND belirtec_ozeti = $2 AND durum = 'Aktif' AND son_gecerlilik > now() RETURNING kimlik`, [kullanici, ozetDegeri])).rowCount);
}
export async function hatirlananCihazlariIptal(db: Db, kullanici: string, neden: string, kimlik?: string): Promise<number> {
  return (await db.query(`UPDATE guvenilir_cihaz SET durum = 'İptal', iptal_nedeni = $2, iptal_zamani = now() WHERE kullanici_ref = $1 AND durum = 'Aktif' AND ($3::uuid IS NULL OR kimlik = $3::uuid)`, [kullanici, neden, kimlik ?? null])).rowCount ?? 0;
}

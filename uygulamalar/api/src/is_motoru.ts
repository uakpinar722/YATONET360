import { ozelGunler } from './ozel_gun.js';
import { coz, totpDogrula } from './kripto.js';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { acilanKartKaydet } from './is_gonderim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { BILDIRIM_ISLEM_BEKLER, BILDIRIM_TAMAMLANDI, bildir, dosyaNoEtiketle, bildirimGizle, mesaiIcinde, tumBildirimOkundu } from './bildirim.js';
import { KAPANIS } from './kapanis.js';
import { rolSahipleri, uzmanSonMakamDuzelt, zinciriDuzelt } from './makam.js';
import { etkinRoller } from './yetki.js';
import { MESLEKI } from './onay_sure.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil, onizlemeHesabiMi } from './etkin_rol.js';
/** DNT-Ö6 (CEO 22.12.2026): kademe atlanmayan kart türleri: meslekî onaylar ve duyuru onayı (SNR-K1/K4: Uzman → Direktör → dış kitlede Genel Müdür Yardımcısı, sırayla). */
export const KADEME_ATLANMAZ = new Set([...MESLEKI, 'Duyuru Yayımı']);
import { hesapGuncelle } from './kimlik_arayuz.js';

/** Buton standardı YG-1637: ara kademede Onaya Gönder, son makamda Onayla / Reddet, her kademede Gerekçeyle İade Et. */
export type Karar = 'Onaya Gönder' | 'Onayla' | 'Reddet' | 'Gerekçeyle İade Et' | 'Yeniden Gönder' | 'Tamamlandı' | 'Geri Çek' | 'Kademe Atla' | 'İncelendi';
/** YG-1694, A46-S5, A53-S4: bilgi amaçlı raporlar "İncelendi Olarak Kaydet" ile kapanır; gönderen bilgilendirilir (hazırlayan yoksa raporu hazırlayan rol). */
export const INCELEME_TURLERI: Record<string, string | null> = { 'Aylık İSG Göstergeleri': 'Risk Uzmanı', 'Aylık Destek İstatistiği': null, 'Haftalık Uygunsuzluk Süre Raporu': null,
  // YG-1662 (V-1143): Strateji ve Paydaş İlişkileri Direktörünün İncelemenizi Bekleyen Raporları; onay sayılmaz.
  'Firma Kapsama Raporu': null, 'Örnek Geri Yükleme Testi Sonucu': 'Bilgi İşlem Uzmanı', 'Ayrıcalıklı Erişim İncelemesi Sonucu': 'Bilgi İşlem Uzmanı', 'Üç Aylık Karne Özeti Sonucu': 'Paydaş Yönetimi Uzmanı' };
/**
 * KSF-2 (CEO 24.12.2026): yalnız kendi işlemiyle kapanan görev kartları; genel Tamamlandı kararı bu kartları kapatmaz (iş yapılmadan kart kapanıp onay kaybolmasın).
 * Keşif Planı Onayı kartı yalnız plan onaylanınca (saha.ts /kesif/:id/plan-onay, kartlariKapat) kapanır. Değer, kartta ve redde gösterilen yönlendirmedir.
 */
export const ISLEMLE_KAPANIR: Record<string, string> = { 'Keşif Paketi Kontrolü': 'Bu kart, keşif paketi onaylanınca ya da firmaya iade edilince kendiliğinden kapanır. Kontrole Git ile paketi açıp Onayla ya da Firmaya İade Et deyiniz.' /* K35 (U1-024) */, 'Keşif Planı Onayı': 'Bu kart, keşif planı onaylanınca kendiliğinden kapanır. Dosyanın Keşif bölümünde Planı Onayla düğmesini kullanınız.', /* U2-002 (K37): iş kartları işin kendisi yapılınca kapanır; elle Tamamlandı ile kapanırsa iş sahipsiz kalıyordu */ 'İşe Başlama Kontrolü': 'Bu kart, iş emrinde Başlanabilir ya da gerekçeyle Koşullu Başlanabilir seçilince kendiliğinden kapanır. İşe Başlamaya Git ile iş emrini açıp kararınızı veriniz.', 'Hakediş Doğrulama': 'Bu kart, hakediş doğrulanınca ya da gerekçeyle iade edilince kendiliğinden kapanır. Hakedişe Git ile hakedişi açıp Doğrula ya da Gerekçeyle İade Et deyiniz.', 'Teknik Kabul': 'Bu kart, Teknik Kabul verilince kendiliğinden kapanır. Teknik Kabule Git ile Teknik Kabul ekranını açınız.', 'Fatura ve Tahsilat': 'Bu kart, fatura ve tahsilat kaydedilip tahsilat tamamlanınca kendiliğinden kapanır. Faturaya Git ile Ödeme ve Fatura bölümünü açınız.', 'Firma Ödemesi': 'Bu kart, ödeme Ödendi olarak kaydedilince kendiliğinden kapanır. Ödemeye Git ile ödemeyi açınız.' };
/**
 * SDL-M5 (CEO 31.12.2026, karar 105): karar ya da işlem istemeyen otomatik izleme ve bilgi kartları Bugün'e düşmez, açılışta tek tek bildirim gitmez,
 * süre aşımında görev uyarısı gitmez. İlgili sayfada satır olarak görünür (uyum görevi Uyum Görevleri listesinde, ana veri etkisi dosyanın sıradaki işlerinde,
 * periyodik iş Periyodik İşler listesinde, sigorta performans verisi Performans Raporları sayfasında) ve sahiplerine haftada tek özet bildirimi gider (izlemeOzetiGonder).
 */
export const BUGUNE_DUSMEZ = new Set(['Uyum Görevi', 'Ana Veri Değişikliği Etkisi', 'Sigorta Performans Verisi', 'Periyodik İş']);
/**
 * K32 (CEO 01.01.2027, SDL-4; U1 denetimi): hasar dosyası kart izin listesi. Hasar onarımı dosyasına bağlı (başlığı dosya numarasıyla başlayan ya da nesnesi dosya olan)
 * işlem ve görev kartlarından yalnız bu türler LGM kullanıcısının Bugün ekranına düşer. Listede olmayan kart açılır ama bugun_disi işaretlenir: Bugün'e ve bildirime
 * düşmez, "iş kime gitti" iletisine girmez, kapanışı bekletmez; dosya sayfasının Yapılacaklar listesinde bilgi satırı olarak görünür. Onay kartları (kategori onay)
 * karar kaydındaki onay kurallarına bağlıdır ve bu listeden etkilenmez. Analiz: scratchpad denetim K32_eylem_analizi.md.
 */
export const HASAR_IZINLI: Record<string, string> = {
  // Altı ana adım
  'İhbar Açılış Kontrolü': 'Ana adım 1: Dosyayı Aç', 'Keşif Paketi Kontrolü': 'Ana adım 2: Keşif Paketi LGM Kontrolü ve Onay', 'Hakediş Doğrulama': 'Ana adım 3: Hakediş Doğrula',
  'Teknik Kabul': 'Ana adım 4: Teknik Kabul Ver', 'Fatura ve Tahsilat': 'Ana adım 5: Fatura ve Tahsilatı Kaydet', 'Firma Ödemesi': 'Ana adım 6: Ödendi Olarak Kaydet',
  // Koşullu adımlar (kılavuz G1–G9)
  'Keşif Talebi Hazır': 'G1: keşif firması açılışta seçilemediyse', 'Ek Poliçe': 'G2: ek poliçe', 'Malzeme Avansı': 'G4: avans', 'Avans Talebi Hazırla': 'G4: avans',
  'Kısmi Onay Teklifi': 'G5: kısmi onay', 'Teklif Revizyonu': 'G5: kısmi onay sonrası revizyon', 'Kapanış Eksiği': 'G7: kapanış kontrolü yeşil değilse',
  // Açılışın parçası olan istisnalar (açılış formunda seçilmeyen ya da acil dosya)
  'Dosya Ekibi Ataması': 'Açılış: ekip açılış formunda seçilmediyse', 'Yat Değeri Görüşü': 'Açılış: yat değeri açılışta girilmediyse (keşif iş emri ve teklif bunu bekler)', 'Kritik Öncelik Teyidi': 'Açılış: Kritik öncelik', 'Nöbetçi Uzman Teyidi': 'Açılış: mesai dışı Kritik dosya',
  // Program kendi başına çözemediğinde (hata ve eksik) — olağan yolda açılmaz
  'Sigorta Adresi Bekleniyor': 'İstisna: sigorta adresi hiçbir kayıtta yok', 'Dış İleti Gönderilemedi': 'İstisna: gönderim hatası', 'Belge Üretim Hatası': 'İstisna: belge üretilemedi',
  'Aşama Kapısı Eksiği': 'İstisna: kendiliğinden aşama geçişi eksik bilgiye takıldı', 'Firma Ek İş Bildirdi': 'İstisna: firma ek iş bildirdi (DMO-8)', 'Ek İş İş Emri Gerekli': 'İstisna: ek iş (DMO-8)',
  'Onarım İş Emrini Kontrol Et': 'İstisna: onarım iş emri kendiliğinden gönderilemedi (ör. izin yazısı kanıtı, İZN-1)', 'İşe Başlama Kontrolü': 'İstisna: firma ön koşulları eksik',
  'Teklifi Tamamla': 'İstisna: bant dışı kalem ya da eksik teklif bilgisi', 'Eksik Tahsilatı İste': 'İstisna: tahsilat eksik geldi',
  'Kalite Uzmanı Ataması': 'İstisna: uygun Kalite Uzmanı yok (SDL-K3)', 'Muhasebe ve Finans Uzmanı Ataması': 'İstisna: uygun Muhasebe ve Finans Uzmanı yok (AÇ-3)',
};
/** K32: kartın bağlı olduğu hasar dosyası (Hasar onarımı) var mı; başlıktaki dosya numarası ya da Dosya nesnesi. */
async function hasarDosyasiKarti(db: Pool | PoolClient, g: KartGirdisi): Promise<boolean> {
  const no = /^LGM-\d{4}-\d{2}-\d{4}/.exec(g.baslik)?.[0] ?? null;
  const dosya = g.nesneTuru === 'Dosya' && g.nesneKimligi && /^[0-9a-f-]{36}$/i.test(g.nesneKimligi) ? g.nesneKimligi : null;
  if (!no && !dosya) return false;
  return Boolean((await db.query(`SELECT 1 FROM dosya WHERE (dosya_no = $1 OR kimlik::text = $2) AND hizmet_turu = 'Hasar onarımı' LIMIT 1`, [no, dosya])).rowCount);
}
/**
 * K33 (uygulayıcı bildirimi 01.01.2027): izin listesi (0719) öncesinden kalan ya da kartAc dışında açık kalmış hasar dosyası kartlarına aynı kural uygulanır.
 * Listede olmayan açık işlem/görev kartı silinmez, kapatılmaz: bugun_disi işaretlenir (dosya sayfasında bilgi satırı) ve işlem izine "İzin listesi dışı (SDL)"
 * notu yazılır. Hasar dışı dosyaların kartlarına ve onay kartlarına dokunulmaz. İkinci çalıştırmada 0 döner; zamanlayıcı 5 dakikada bir çalıştırır.
 */
export async function hasarIzinListesiUygula(db: Pool | PoolClient): Promise<number> {
  const { rows } = await db.query(`UPDATE is_karti k SET bugun_disi = true FROM dosya d
     WHERE k.durum = 'Bekliyor' AND k.kategori IN ('islem', 'gorev') AND NOT k.bugun_disi AND NOT k.tur = ANY($1::text[]) AND d.hizmet_turu = 'Hasar onarımı'
       AND (d.dosya_no = substring(k.baslik from '^LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}') OR (k.nesne_turu = 'Dosya' AND d.kimlik::text = k.nesne_kimligi))
     RETURNING k.kimlik, k.tur, d.dosya_no`, [[...Object.keys(HASAR_IZINLI), ...BUGUNE_DUSMEZ]]);
  for (const k of rows) await izYaz(db, { aktor: null, eylem: 'Bugün Dışına Alındı', kanal: 'Sistem', nesneTuru: k.tur, nesneKimligi: k.kimlik, yeni: { dosya: k.dosya_no, bugun_disi: true }, gerekce: 'İzin listesi dışı (SDL): hasar dosyasında bu kart türü Bugün ekranına düşmez; dosya sayfasında bilgi satırı olarak kalır (K32, 0719).', sonuc: 'Başarılı' });
  return rows.length;
}
/**
 * K33 (01.01.2027): kuralı değişen kart türlerinin kural öncesinden açık kalan kartları silinmeden "Yerine Geçti" ile kapanır, işlem izine not düşülür.
 * SDL-M9: haftalık/aylık kalite kartları aylık Kalite Kontrol Listesine taşındı; SDL-M6: tekil marka/model kartı haftalık toplu onaya taşındı.
 * SDL-M5 izleme kartları (BUGUNE_DUSMEZ) kapatılmaz: kural gereği ilgili sayfada iş satırıdır ve Bugün'e zaten düşmez. İkinci çalıştırmada 0.
 */
export const ESKI_KURAL_KARTLARI: Record<string, string> = {
  'Eksik Kontrol Kayıtları': 'Aylık Kalite Kontrol Listesine taşındı (SDL-M9)', 'Uygunsuzluk Süre Raporu': 'Aylık Kalite Kontrol Listesine taşındı (SDL-M9)',
  'Kalite Verisi Doğrulama': 'Aylık Kalite Kontrol Listesine taşındı (SDL-M9)', 'Marka Model Onayı': 'Haftalık Marka/Model Toplu Onayına taşındı (SDL-M6)',
};
export async function eskiKuralKartlariKapat(db: Pool | PoolClient): Promise<number> {
  const { rows } = await db.query(`UPDATE is_karti SET durum = 'Yerine Geçti', kapanma_zamani = now() WHERE durum IN ('Bekliyor', 'İade Edildi') AND tur = ANY($1::text[]) RETURNING kimlik, tur`, [Object.keys(ESKI_KURAL_KARTLARI)]);
  for (const k of rows) await izYaz(db, { aktor: null, eylem: 'Eski Kural Kartı Kapatıldı', kanal: 'Sistem', nesneTuru: k.tur, nesneKimligi: k.kimlik, gerekce: ESKI_KURAL_KARTLARI[k.tur], sonuc: 'Başarılı' });
  return rows.length;
}
export const INCELENDI_METNI = 'İncelediğiniz kayda geçer; gönderen kişiye bilgi gider.';

export interface KartGirdisi {
  tur: string; baslik: string; ozet?: string; oncelik?: string; hazirlayan?: string | null; zincir?: string[];
  sahipKullanici?: string; sahipRol?: string; kategori?: 'onay' | 'islem' | 'gorev'; sonZaman?: Date | null; nesneTuru?: string; nesneKimligi?: string; simdi?: Date; ayrik?: string[]; tutar?: number | null; belgeSurumu?: string | null;
  /** DGV-1: doğan görevin kaynak ileti kodu (BLD/ONY); kullanıcıya gösterilmez. */ kaynakKod?: string;
}

export { rolSahipleri };

/** Modüllerin ortak giriş noktası (YG-1143): iş kartı açar ve sıradaki makama bildirir. */
/**
 * YG-1143, YAP-1 (modül arayüzü v1): bekleyen iş kartını kapatma görev motorunun işlevidir; diğer modüller is_karti tablosuna doğrudan yazmaz.
 * Aynı tür ve nesnedeki bekleyen bütün kartlar Tamamlandı olur; kapanan kart sayısı döner.
 */
/**
 * YG-045, YAP-1: bekleyen kartın başka bir LGM personeline devri görev motorunun işlevidir. sureYeniden ise hedef süre yeni kişinin atama anından, kartın kalan
 * değil toplam süre uzunluğuyla yeniden başlar (bildirimi görmemek başlangıcı geriye taşımaz); Kritik öncelikli kartın süresi kaydırılmaz (acil iş beklemez).
 * Hesap birleştirmesi gibi aynı kişinin kimlik değişikliğinde sureYeniden false verilir. Devredilen kart kimlikleri döner.
 */
export async function kartDevret(db: Pool | PoolClient, g: { kart?: string; eskiSahip?: string; yeniSahip: string; sureYeniden: boolean; kartlar?: string[] }): Promise<string[]> {
  if (!g.kart && !g.eskiSahip && !g.kartlar?.length) return [];
  return (await db.query(`UPDATE is_karti SET sahip_kullanici_ref = $1,
      son_zaman = CASE WHEN $2 AND son_zaman IS NOT NULL AND oncelik IS DISTINCT FROM 'Kritik' THEN now() + greatest(son_zaman - atama_zamani, interval '0') ELSE son_zaman END,
      atama_zamani = CASE WHEN $2 THEN now() ELSE atama_zamani END
    WHERE durum = 'Bekliyor' AND (kimlik::text = $3 OR sahip_kullanici_ref = $4 OR kimlik = ANY($5::uuid[])) RETURNING kimlik`, [g.yeniSahip, g.sureYeniden, g.kart ?? null, g.eskiSahip ?? null, g.kartlar ?? []])).rows.map((r) => r.kimlik as string);
}

export type KapanisDurumu = 'Tamamlandı' | 'Onaylandı' | 'Reddedildi' | 'Geri Çekildi' | 'Yerine Geçti'; // is_karti_durum_check ile aynı kapanış değerleri

export async function kartKapat(db: Pool | PoolClient, tur: string, nesne: string, durum: KapanisDurumu = 'Tamamlandı'): Promise<number> {
  return (await db.query(`UPDATE is_karti SET durum = $3, kapanma_zamani = now() WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor'`, [tur, nesne, durum])).rowCount ?? 0;
}

/**
 * YG-1143: diğer modüllerin iş kartı üzerindeki işlemleri bu seçimle sahibi modüle gelir (modüller is_karti tablosuna doğrudan yazmaz).
 * Verilen her alan VE ile bağlanır; durum süzgeci verilmezse kartın durumuna bakılmaz. Boş seçim reddedilir (tüm kartlara yazılmaz).
 */
export interface KartSecimi {
  kimlik?: string | string[]; tur?: string | string[]; nesne?: string | string[]; nesneBenzer?: string; baslikBenzer?: string;
  durum?: string[]; durumDisi?: string[]; acik?: boolean; kategori?: string;
  sahipKullanici?: string; sahipKullaniciDisi?: string[]; sahipRol?: string | string[]; sonZamanSonra?: Date | string; kaynakKod?: string | string[];
}

const dizi = (v: string | string[]) => (Array.isArray(v) ? v : [v]);

export function kartSecimKosulu(s: KartSecimi, p: unknown[]): string {
  const k: string[] = [];
  const ekle = (sql: string, v: unknown) => { p.push(v); k.push(sql.replace('?', `$${p.length}`)); };
  if (s.kimlik !== undefined) ekle('kimlik = ANY(?::uuid[])', dizi(s.kimlik));
  if (s.tur !== undefined) ekle('tur = ANY(?::text[])', dizi(s.tur));
  if (s.nesne !== undefined) ekle('nesne_kimligi = ANY(?::text[])', dizi(s.nesne));
  if (s.nesneBenzer !== undefined) ekle('nesne_kimligi LIKE ?', s.nesneBenzer);
  if (s.baslikBenzer !== undefined) ekle('baslik LIKE ?', s.baslikBenzer);
  if (s.durum) ekle('durum = ANY(?::text[])', s.durum);
  if (s.durumDisi) ekle('durum <> ALL(?::text[])', s.durumDisi);
  if (s.acik) k.push('kapanma_zamani IS NULL');
  if (s.kategori !== undefined) ekle('kategori = ?', s.kategori);
  if (s.sahipKullanici !== undefined) ekle('sahip_kullanici_ref = ?', s.sahipKullanici);
  if (s.sahipKullaniciDisi) ekle('sahip_kullanici_ref <> ALL(?::text[])', s.sahipKullaniciDisi);
  if (s.sahipRol !== undefined) ekle('sahip_rol_ref = ANY(?::text[])', dizi(s.sahipRol));
  if (s.sonZamanSonra !== undefined) ekle('son_zaman IS NOT NULL AND son_zaman > ?::timestamptz', s.sonZamanSonra);
  if (s.kaynakKod !== undefined) ekle('kaynak_kod = ANY(?::text[])', dizi(s.kaynakKod));
  if (!k.length) throw new Error('İş kartı seçimi boş olamaz.');
  return k.join(' AND ');
}

/** Seçilen kartları verilen durumla kapatır (kapanma zamanı yazılır); kapanan kart sayısını döner. */
export async function kartlariKapat(db: Pool | PoolClient, s: KartSecimi, durum: KapanisDurumu = 'Tamamlandı'): Promise<number> {
  const p: unknown[] = [durum];
  return (await db.query(`UPDATE is_karti SET durum = $1, kapanma_zamani = now() WHERE ${kartSecimKosulu(s, p)}`, p)).rowCount ?? 0;
}

/** Kartın süresi, önceliği, özeti, bağlı nesnesi veya üst kademe bilgisi değişir; değişen kart sayısını döner. */
export interface KartAlanlari {
  sonZaman?: Date | null; sonZamanEkleSn?: number; oncelik?: string; ozetEk?: string; nesneTuru?: string; nesneKimligi?: string;
  sahipRol?: string | null; ustRol?: string | null; ustKademeZamani?: Date; /** DGV-1 */ baslik?: string; kaynakKod?: string;
  /** KSF-2: görev kartının sahibi kişi (null: kart role düşer). */ sahipKullanici?: string | null;
  /** EKS8-T7: görev ayrılığında kart üst makama geçer; zincir baştan başlar. */ zincir?: string[]; ayrik?: string[];
  /** F5a-B5: kartın özeti baştan yazılır (tekrarlayan bulgu satırı). */ ozet?: string;
  /** ESK-1 A: yöneticinin gecikme hatırlatması (zaman ve hatırlatan rol). */ hatirlatma?: { zaman: Date; rol: string };
}

export async function kartGuncelle(db: Pool | PoolClient, s: KartSecimi, a: KartAlanlari): Promise<number> {
  const p: unknown[] = []; const set: string[] = [];
  const ata = (sql: string, v: unknown) => { p.push(v); set.push(sql.replace('?', `$${p.length}`)); };
  if (a.sonZaman !== undefined) ata('son_zaman = ?', a.sonZaman);
  if (a.sonZamanEkleSn !== undefined) ata('son_zaman = son_zaman + make_interval(secs => ?::float8)', a.sonZamanEkleSn);
  if (a.oncelik !== undefined) ata('oncelik = ?', a.oncelik);
  if (a.ozet !== undefined) ata('ozet = left(?, 400)', a.ozet);
  if (a.ozetEk !== undefined) ata(`ozet = left(coalesce(ozet, '') || ?, 400)`, a.ozetEk);
  if (a.nesneTuru !== undefined) ata('nesne_turu = ?', a.nesneTuru);
  if (a.nesneKimligi !== undefined) ata('nesne_kimligi = ?', a.nesneKimligi);
  if (a.sahipRol !== undefined) ata('sahip_rol_ref = ?', a.sahipRol);
  if (a.sahipKullanici !== undefined) ata('sahip_kullanici_ref = ?', a.sahipKullanici);
  if (a.ustRol !== undefined) ata('ust_rol_ref = ?', a.ustRol);
  if (a.ustKademeZamani !== undefined) ata('ust_kademe_zamani = ?', a.ustKademeZamani);
  if (a.zincir !== undefined) { ata('zincir = ?', a.zincir); set.push('kademe = 0'); }
  if (a.ayrik !== undefined) ata('ayrik_kullanicilar = ?', a.ayrik);
  if (a.baslik !== undefined) ata('baslik = ?', a.baslik);
  if (a.kaynakKod !== undefined) ata('kaynak_kod = ?', a.kaynakKod);
  if (a.hatirlatma !== undefined) { ata('hatirlatma_zamani = ?', a.hatirlatma.zaman); ata('hatirlatan_rol = ?', a.hatirlatma.rol); }
  if (!set.length) return 0;
  return (await db.query(`UPDATE is_karti SET ${set.join(', ')} WHERE ${kartSecimKosulu(s, p)}`, p)).rowCount ?? 0;
}

/** Süresi aşılan onay kartı bir kademe ilerler; son makam aşıldıysa üst rol zincire eklenir. */
export async function kartKademeIlerlet(db: Pool | PoolClient, kimlik: string, ekRol: string | null, zaman: Date): Promise<void> {
  await db.query(`UPDATE is_karti SET zincir = CASE WHEN $2::text IS NOT NULL THEN array_append(zincir, $2::text) ELSE zincir END, kademe = kademe + 1, kademe_zamani = $3 WHERE kimlik = $1`, [kimlik, ekRol, zaman]);
}

/** Rol devrinde bekleyen görevlerin sahibi ve bekleyen onayların sıradaki makamları yeni role geçer. */
export async function kartRolDevri(db: Pool | PoolClient, eskiRol: string, yeniRol: string): Promise<{ gorev: number; onay: number }> {
  const gorev = (await db.query(`UPDATE is_karti SET sahip_rol_ref = $2 WHERE sahip_rol_ref = $1 AND durum = 'Bekliyor'`, [eskiRol, yeniRol])).rowCount ?? 0;
  const onay = (await db.query(`UPDATE is_karti SET zincir = zincir[1:kademe] || array_replace(zincir[kademe + 1:], $1, $2) WHERE durum = 'Bekliyor' AND kategori = 'onay' AND $1 = ANY (zincir[kademe + 1:])`, [eskiRol, yeniRol])).rowCount ?? 0;
  return { gorev, onay };
}

export async function kartAc(db: Pool | PoolClient, g: KartGirdisi): Promise<string> {
  const kategori = g.kategori ?? (g.zincir?.length ? 'onay' : 'islem');
  const ilkZincir = g.zincir ?? [];
  // EKS6-T1 (CEO 20.12.2026, R01): son makamı Uzman olan zincirde son onay rolün bağlı olduğu Direktöre gider; uzman ara kademede kontrol eder.
  const uzmanZinciri = g.zincir?.length ? await uzmanSonMakamDuzelt(db, g.zincir) : ilkZincir;
  const uzmanDuzeltildi = uzmanZinciri.length !== ilkZincir.length || uzmanZinciri.some((r, n) => r !== ilkZincir[n]);
  if (g.zincir?.length) g = { ...g, zincir: await zinciriDuzelt(db, uzmanZinciri, g.hazirlayan, g.ayrik) };
  const atlanan = ilkZincir.filter((r) => !g.zincir!.includes(r)); // YG-168: görev ayrılığı atlaması işlem izine yazılır
  // YG-228: mesai dışında Kritik onay, son makam Direktör, GMY veya CEO ise ara kademeler beklenmeden son makama gider; ara kademeler bilgilenir.
  let ilkKademe = 0;
  if (kategori === 'onay' && g.oncelik === 'Kritik' && g.zincir!.length > 1 && !MESLEKI.has(g.tur) && !mesaiIcinde(g.simdi ?? new Date())) {
    const son = (await db.query(`SELECT rol_adi, kademe FROM rol WHERE kimlik = $1`, [g.zincir![g.zincir!.length - 1]])).rows[0];
    if (son && (son.kademe === 'Direktör' || son.rol_adi === 'Genel Müdür Yardımcısı' || son.rol_adi === 'CEO')) ilkKademe = g.zincir!.length - 1;
  }
  // YG-1607: 5 günü aşan süre gün sayısıyla izlenir (son gün 12:00, pazar ve tatilde ilk çalışma günü).
  let sonZaman = g.sonZaman ?? null; let sureNotu: string | null = null;
  if (sonZaman) { const { gunSuresiBitis, tatilGunleri } = await import('./sure.js'); const s = gunSuresiBitis(sonZaman, g.simdi ?? new Date(), g.oncelik ?? 'Normal', await tatilGunleri(db)); sonZaman = s.bitis; sureNotu = s.not; }
  const { rows } = await db.query(
    `INSERT INTO is_karti (tur, kategori, baslik, ozet, oncelik, hazirlayan_ref, zincir, sahip_kullanici_ref, sahip_rol_ref, son_zaman, nesne_turu, nesne_kimligi, kademe, ayrik_kullanicilar, tutar_eur, belge_surumu, sure_notu, atama_zamani, kaynak_kod)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING kimlik`,
    [g.tur, kategori, g.baslik, g.ozet ?? null, g.oncelik ?? 'Normal', g.hazirlayan ?? null, g.zincir ?? [], g.sahipKullanici ?? null, g.sahipRol ?? null, sonZaman, g.nesneTuru ?? null, g.nesneKimligi ?? null, ilkKademe, g.ayrik ?? [], g.tutar ?? null, g.belgeSurumu ?? null, sureNotu, g.simdi ?? new Date(), g.kaynakKod ?? null]); // YG-045: süre atama anından
  const id = rows[0].kimlik as string;
  if (uzmanDuzeltildi) await izYaz(db, { aktor: g.hazirlayan ?? null, eylem: 'Uzman Son Makam Direktöre Yönlendirildi', nesneTuru: g.tur, nesneKimligi: id, eski: { zincir: ilkZincir }, yeni: { zincir: g.zincir }, gerekce: 'R01: uzmanlar onay vermez; son onay rolün bağlı olduğu makama geçti, uzman ara kademede kontrol eder (EKS6-T1).', sonuc: 'Başarılı' });
  if (atlanan.length) await izYaz(db, { aktor: g.hazirlayan ?? null, eylem: 'Görev Ayrılığı Kademe Atlaması', nesneTuru: g.tur, nesneKimligi: id, eski: { zincir: ilkZincir }, yeni: { zincir: g.zincir, atlanan }, gerekce: 'Makamın sahipleri görev ayrılığına takıldığı için onay bir üst makama geçti.', sonuc: 'Başarılı' });
  if (ilkKademe) { const ara: string[] = []; for (const r of g.zincir!.slice(0, ilkKademe)) ara.push(...await rolSahipleri(db, r)); await bildir(db, { olay: `kart-ara:${id}`, kullanicilar: ara, baslik: `Bilgi: Doğrudan Son Makama Gitti: ${g.baslik}`, oncelik: g.oncelik, isRef: id }); }
  // MRK-3 (CEO 31.12.2026): kişiye verilmiş onay kartı (ör. dosyanın Operasyon Müdürü) ilk kademede yalnız o kişiye (ve vekiline) düşer.
  const hedef = kategori === 'onay' ? (g.sahipKullanici && ilkKademe === 0 ? [g.sahipKullanici] : await rolSahipleri(db, g.zincir![ilkKademe]!)) : g.sahipKullanici ? [g.sahipKullanici] : await rolSahipleri(db, g.sahipRol!);
  // K32: hasar dosyasında izin listesi dışındaki işlem/görev kartı Bugün'e ve bildirime düşmez; dosya sayfasında bilgi satırıdır.
  if (kategori !== 'onay' && !HASAR_IZINLI[g.tur] && !BUGUNE_DUSMEZ.has(g.tur) && await hasarDosyasiKarti(db, g)) { await db.query(`UPDATE is_karti SET bugun_disi = true WHERE kimlik = $1`, [id]); return id; }
  if (BUGUNE_DUSMEZ.has(g.tur)) return id; // SDL-M5: izleme kartı haftalık özette bildirilir; K32: "iş kime gitti" iletisine ve sağ alttaki Yeni İş kartına da girmez
  acilanKartKaydet(id); // SDL-3: işlemi yapan, işin kime gittiğini yanıtta görür
  await bildir(db, { olay: `kart-ac:${id}`, kullanicilar: hedef.filter((k) => k !== g.hazirlayan), baslik: `Yeni İş: ${g.baslik}`, ozet: g.ozet ?? null, isRef: id, oncelik: g.oncelik, eposta: true });
  return id;
}

/**
 * Görev ayrılığı yalnız son gönderimden sonraki kararlara bakar: iade edilip yeniden gönderilen kayda aynı makam yine karar verir.
 * DNT-118 (düzeltilmiş): önceki kademeye iadede kişi KENDİ kademesinde yeniden karar verebilir (yoksa kart kilitleniyordu);
 * aynı turda BAŞKA bir kademede karar vermiş kişi bu kademede karar veremez (iki kademeli onay tek kişide toplanmaz).
 */
const TUR_BASI = `('Yeniden Gönder')`;
const SON_GONDERIM = `(SELECT coalesce(max(g.kimlik), 0) FROM is_karti_adim g WHERE g.is_ref = k.kimlik AND g.karar IN ${TUR_BASI})`;
// YG-058: kart statüsü ortak akışla (Açık → İşlemde → Kapalı; Geri Çekildi Geçersiz); Beklemede ve Gecikmiş işarettir.
const ORTAK_STATU = `CASE WHEN k.durum = 'Geri Çekildi' THEN 'Geçersiz' WHEN k.durum IN ('Tamamlandı', 'Onaylandı', 'Reddedildi') THEN 'Kapalı' WHEN k.durum = 'İade Edildi' OR k.kademe > 0 THEN 'İşlemde' ELSE 'Açık' END AS ortak_statu,
  EXISTS (SELECT 1 FROM beklemede_isareti w WHERE w.dosya_ref::text = k.nesne_kimligi AND w.kaldirilma_zamani IS NULL) AS beklemede, (k.durum IN ('Bekliyor', 'İade Edildi') AND k.son_zaman < now()) AS gecikmis`;
// T3-132: Sipariş nesneli kartlar (ret, gecikme, onay) dosya numarasıyla eşlenir; "Siparişe Git" düğmesi dosyanın Tedarik bölümünü açar.
/** SDL-3: kartın bağlı olduğu dosyanın numarası (k takma adlı is_karti satırı için SQL ifadesi); Bugün listesi ve İş kime gitti bildirimi ortak kullanır. */
export const KART_DOSYA_NO = `(SELECT d.dosya_no FROM dosya d WHERE d.kimlik = CASE WHEN k.nesne_turu IN ('Dosya', 'dosya') THEN (SELECT x.kimlik FROM dosya x WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'İş Emri' THEN (SELECT x.dosya_ref FROM is_emri x WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'Teklif' THEN (SELECT x.dosya_ref FROM fiyat_teklifi x WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'Kapsam Cetveli' THEN (SELECT x.dosya_ref FROM kapsam_cetveli x WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'Uygunsuzluk' THEN (SELECT x.dosya_ref FROM uygunsuzluk x WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'Teknik Rapor' THEN (SELECT x.dosya_ref FROM teknik_rapor x WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'Talep' THEN (SELECT x.dosya_ref FROM talep x WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'Malzeme' THEN (SELECT s.dosya_ref FROM malzeme_giris_kabulu x JOIN tedarik_siparisi s ON s.kimlik = x.siparis_ref WHERE x.kimlik::text = k.nesne_kimligi) WHEN k.nesne_turu = 'Sipariş' THEN (SELECT x.dosya_ref FROM tedarik_siparisi x WHERE x.kimlik::text = k.nesne_kimligi) END)`;
const SECIM = `${ORTAK_STATU}, k.kimlik, k.tur, k.kategori, k.baslik, k.ozet, k.nesne_turu, k.nesne_kimligi, ${KART_DOSYA_NO} AS dosya_no, coalesce((SELECT y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.dosya_no = coalesce(${KART_DOSYA_NO}, substring(k.baslik from '^LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}'))), (SELECT y.yat_adi FROM talep t JOIN yat y ON y.kimlik = t.yat_ref WHERE k.nesne_turu = 'Talep' AND t.kimlik::text = k.nesne_kimligi)) AS yat_adi /* DNY-1: Bugün satırında dosya no yat adıyla; K33: ihbar kartında talebin yatı */, k.oncelik, k.son_zaman, k.sure_notu, k.olusturma_zamani, k.kademe, k.durum, k.hazirlayan_ref, cardinality(k.zincir) AS kademe_sayisi, (SELECT array_agg(r.rol_adi ORDER BY u.n) FROM unnest(k.zincir) WITH ORDINALITY u(rol, n) JOIN rol r ON r.kimlik = u.rol) AS zincir_adlari, (SELECT string_agg(coalesce((SELECT r.rol_adi FROM rol r WHERE r.kimlik = k.zincir[a.kademe + 1]), 'Onay Adımı ' || (a.kademe + 1)) || ': ' || a.gerekce, ' · ' ORDER BY a.kimlik) FROM is_karti_adim a WHERE a.is_ref = k.kimlik AND a.karar = 'Onaya Gönder' AND a.gerekce IS NOT NULL) AS arz_notlari, k.hatirlatma_zamani, k.hatirlatan_rol, coalesce((SELECT r.rol_adi FROM rol r WHERE r.kimlik = k.sahip_rol_ref), (SELECT r.rol_adi FROM rol_atamasi ra JOIN rol r ON r.kimlik = ra.rol_ref WHERE ra.kullanici_ref = k.sahip_kullanici_ref AND ra.atama_durumu = 'Aktif' AND r.kullanici_gruplari = 'LGM İç Rolü' ORDER BY ra.baslangic_tarihi LIMIT 1)) AS sahip_rol_adi`; // YG-166; ESK-1 A: hatırlatma ve sorumlu rol; T3-129: malzeme giriş kartının dosyası siparişten

/** YG-1143: başka modülün, nesnesi için bekleyen görev kartını tamamlaması bu işlevle yapılır (iş kartı tablosuna doğrudan yazılmaz). */
export async function kartTamamla(db: Pool | PoolClient, tur: string, nesne: string): Promise<number> {
  return (await db.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor'`, [tur, nesne])).rowCount ?? 0;
}

/** CEO 16.12.2026: hatırlatma varsayılanı; toplantıya 15 dakika, işin son tarihine 120 dakika kala. */
export const HATIRLATMA_VARSAYILAN = { acik: true, toplantiDk: 15, isDk: 120 };

/**
 * BGN-1 (CEO 18.12.2026): Bugün ekranındaki her listede öncelik sırası: süresi geçen → Kritik → süresi yaklaşan
 * (kalan süre toplam sürenin dörtte birinden veya 24 saatten az) → Yüksek → diğerleri; grup içinde son zamana, sonra açılışa göre.
 */
type Sirali = { son_zaman?: Date | string | null; olusturma_zamani?: Date | string | null; oncelik?: string | null };
export function oncelikGrubu(k: Sirali, simdi = Date.now()): number {
  const son = k.son_zaman ? +new Date(k.son_zaman) : null;
  if (son !== null && son < simdi) return 0;
  if (k.oncelik === 'Kritik') return 1;
  if (son !== null) { const kalan = son - simdi; const toplam = son - +new Date(k.olusturma_zamani ?? simdi); if (kalan < 86_400_000 || (toplam > 0 && kalan < toplam / 4)) return 2; }
  return k.oncelik === 'Yüksek' ? 3 : 4;
}
export function oncelikSirala<T extends Sirali>(l: T[], simdi = Date.now()): (T & { yaklasan: boolean })[] {
  const z = (x: Sirali) => (x.son_zaman ? +new Date(x.son_zaman) : Number.MAX_SAFE_INTEGER);
  return l.map((x) => ({ x, g: oncelikGrubu(x, simdi) })).sort((a, c) => a.g - c.g || z(a.x) - z(c.x) || +new Date(c.x.olusturma_zamani ?? 0) - +new Date(a.x.olusturma_zamani ?? 0)).map( /* BGN-1: eşitlikte yeni kart önce */({ x, g }) => ({ ...x, yaklasan: g === 2 }));
}

/**
 * ONB-1 (CEO 30.12.2026): onay bekleyen kaydın kimden beklendiği. Kayda bağlı açık iş kartından (onay kartında zincirin sıradaki makamı, görevde sahip rol
 * ve sahip kişi) "Genel Müdür Yardımcısı (Ad Soyad)" metni üretilir; kişi, kart kişiye verilmişse ya da rolün tek etkin sahibi varsa yazılır.
 */
export async function bekleyenMakamlar(db: Pool | PoolClient, nesneler: string[]): Promise<Record<string, string>> {
  if (!nesneler.length) return {};
  const r = await db.query(`WITH k AS (SELECT DISTINCT ON (nesne_kimligi) nesne_kimligi, kategori, zincir, kademe, sahip_rol_ref, sahip_kullanici_ref FROM is_karti
      WHERE durum = 'Bekliyor' AND nesne_kimligi = ANY($1::text[]) ORDER BY nesne_kimligi, (kategori = 'onay') DESC, olusturma_zamani DESC)
    SELECT k.nesne_kimligi n, x.rol_adi rol, coalesce(h.ad_soyad, (SELECT CASE WHEN count(DISTINCT a.kullanici_ref) = 1 THEN min(u.ad_soyad) END FROM ${ETKIN_ROL_ATAMASI} a JOIN kullanici_hesabi u ON u.kimlik = a.kullanici_ref WHERE a.rol_ref = x.kimlik AND a.atama_durumu = 'Aktif')) kisi
    FROM k LEFT JOIN rol x ON x.kimlik = CASE WHEN k.kategori = 'onay' AND cardinality(k.zincir) > 0 THEN k.zincir[k.kademe + 1] ELSE k.sahip_rol_ref END LEFT JOIN kullanici_hesabi h ON h.kimlik = k.sahip_kullanici_ref`, [nesneler]);
  const s: Record<string, string> = {};
  for (const x of r.rows) { const m = [x.rol, x.kisi && x.rol ? `(${x.kisi})` : x.kisi].filter(Boolean).join(' '); if (m) s[x.n] = m; }
  return s;
}

export function isYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  // ONB-1: listelerdeki onay bekleyen kayıtların bekleyen makamı (yalnız LGM iç rolleri; en çok 200 kayıt).
  s.get('/is/bekleyen-makam', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const l = String((i.query as { nesne?: string }).nesne ?? '').split(',').map((x) => x.trim()).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 200);
    return bekleyenMakamlar(b.db, l);
  });

  /** Kişinin karar verebileceği adaylar: rolü sıradaki makam; kendi hazırladığı ve daha önce karar verdiği kartlar hariç (YG-1034). */
  async function kartlarim(kullanici: string) {
    // ONZ-K1 (CEO 24.12.2026, A): "Rolü Önizle" hesabının Bugün ekranına hiçbir kart düşmez; rol kuyruğu, onay zinciri, süre uyarısı, takvim ve hatırlatma bu listeden beslenir.
    if (onizlemeHesabiMi((await b.db.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici])).rows[0]?.e_posta)) return { zincirde: undefined, onay: [], islem: [], gorev: [], iade: [], gonderilmis: [] } as unknown as Awaited<ReturnType<typeof kartlarimTum>>;
    return kartlarimTum(kullanici);
  }
  async function kartlarimTum(kullanici: string) {
    const etkin = await etkinRoller(b.db, kullanici, true); const roller = etkin.map((r) => r.kimlik);
    const vekilRoller = etkin.filter((r) => r.vekalet).map((r) => r.kimlik);
    // BGN-2 (30.12.2026): rol kartları (sahip rol, onayda sıradaki makam) etkinRoller ile bütün rol sahiplerine (asıl, ikiz görev, geçici vekil, vekâlet) düşer.
    // Kişiye verilmiş kartlar (dosyanın atanmış rol sahibi) vekâlet süresince vekilin Bugün'ünde de görünür (yalnız hazırlık vekâleti hariç); kart sahibinde kalır.
    const asiller = (await b.db.query(`SELECT DISTINCT v.asil_ref FROM vekalet v WHERE v.vekil_ref = $1 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date`, [kullanici])).rows.map((r) => r.asil_ref as string);
    const onay = await b.db.query(
      `SELECT ${SECIM}, h.ad_soyad AS hazirlayan_adi,
              (SELECT rol_adi FROM rol WHERE kimlik = k.zincir[k.kademe + 2]) AS sonraki_rol, (SELECT rol_adi FROM rol WHERE kimlik = k.zincir[k.kademe + 1]) AS makam, k.zincir[k.kademe + 1] = ANY($3) AS vekaleten
         FROM is_karti k LEFT JOIN kullanici_hesabi h ON h.kimlik = k.hazirlayan_ref
        WHERE k.durum = 'Bekliyor' AND k.kategori = 'onay' AND k.zincir[k.kademe + 1] = ANY($1)
          AND (k.sahip_kullanici_ref IS NULL OR k.kademe > 0 OR k.sahip_kullanici_ref = $2 OR k.sahip_kullanici_ref = ANY($4::text[])) -- MRK-3: kişiye verilmiş onay kartı
          AND k.hazirlayan_ref IS DISTINCT FROM $2
          AND NOT EXISTS (SELECT 1 FROM is_karti_adim a WHERE a.is_ref = k.kimlik AND a.yapan_ref = $2 AND a.kademe <> k.kademe AND a.kimlik > ${SON_GONDERIM})
        ORDER BY CASE k.oncelik WHEN 'Kritik' THEN 0 WHEN 'Yüksek' THEN 1 ELSE 2 END, k.son_zaman NULLS LAST, k.olusturma_zamani`, [roller, kullanici, vekilRoller, asiller]);
    const islem = await b.db.query(
      // GMYB-T14 (CEO 21.12.2026): kaynak_rol, kartın kişiye hangi rolü (sahip veya üst rol; vekâlet dahil) adına geldiğidir; çok rollü kişide kartta rozetle yazar.
      // EKSD-33 (CEO 22.12.2026): yukseltme, kartın kişiye yalnız gecikme yükseltmesiyle (üst rol) geldiğini söyler; iş sahibinde kalır, ekranda özet satırına iner.
      `SELECT ${SECIM}, (SELECT r.rol_adi FROM rol r WHERE r.kimlik = CASE WHEN k.sahip_rol_ref = ANY($2) THEN k.sahip_rol_ref WHEN k.ust_rol_ref = ANY($2) THEN k.ust_rol_ref END) AS kaynak_rol, (k.ust_rol_ref = ANY($2) AND k.sahip_kullanici_ref IS DISTINCT FROM $1 AND NOT coalesce(k.sahip_rol_ref = ANY($2), false)) AS yukseltme, (k.sahip_kullanici_ref = ANY($3::text[])) AS vekaleten FROM is_karti k WHERE k.durum = 'Bekliyor' AND k.kategori IN ('islem','gorev') AND NOT k.bugun_disi AND NOT k.tur = ANY($4::text[]) AND (k.sahip_kullanici_ref = $1 OR k.sahip_rol_ref = ANY($2) OR k.ust_rol_ref = ANY($2) OR k.sahip_kullanici_ref = ANY($3::text[])) ORDER BY k.son_zaman NULLS LAST, k.olusturma_zamani`, [kullanici, roller, asiller, [...BUGUNE_DUSMEZ]]); // SDL-M5
    const iade = await b.db.query(`SELECT ${SECIM}, (SELECT gerekce FROM is_karti_adim a WHERE a.is_ref = k.kimlik ORDER BY a.kimlik DESC LIMIT 1) AS gerekce FROM is_karti k WHERE k.durum = 'İade Edildi' AND k.hazirlayan_ref = $1 ORDER BY k.olusturma_zamani DESC`, [kullanici]);
    const gonderilmis = await b.db.query(
      `SELECT ${SECIM}, (SELECT rol_adi FROM rol WHERE kimlik = k.zincir[k.kademe + 1]) AS makam FROM is_karti k
        WHERE k.durum = 'Bekliyor' AND k.kategori = 'onay' AND k.hazirlayan_ref = $1 ORDER BY k.olusturma_zamani DESC`, [kullanici]);
    // YG-169: üst makam, sırası kendisine gelmeyen işi görüp kademeyi gerekçeyle atlayabilir.
    const ustAd = (await b.db.query(`SELECT rol_adi, kademe FROM rol WHERE kimlik = ANY($1)`, [roller])).rows;
    const genel = ustAd.some((r) => r.rol_adi === 'CEO' || r.rol_adi === 'Genel Müdür Yardımcısı');
    const zincirde = genel || ustAd.some((r) => r.kademe === 'Direktör') ? (await b.db.query(
      `SELECT ${SECIM}, (SELECT rol_adi FROM rol WHERE kimlik = k.zincir[k.kademe + 1]) AS makam FROM is_karti k
        WHERE k.durum = 'Bekliyor' AND k.kategori = 'onay' AND k.hazirlayan_ref IS DISTINCT FROM $2 AND NOT k.tur = ANY($3) AND NOT k.zincir[k.kademe + 1] = ANY($1) AND ($4 OR k.zincir && $1::text[]) ORDER BY k.olusturma_zamani DESC LIMIT 100`, [roller, kullanici, [...KADEME_ATLANMAZ], genel])).rows : undefined; // YG-1580: silsile bölümü yalnız Direktör ve üstüne
    const s = oncelikSirala; // BGN-1
    return { zincirde: zincirde ? s(zincirde) : zincirde, onay: s(onay.rows), islem: s(islem.rows.filter((r) => r.kategori === 'islem')), gorev: s(islem.rows.filter((r) => r.kategori === 'gorev')), iade: s(iade.rows), gonderilmis: s(gonderilmis.rows) };
  }

  /**
   * CEO 16.12.2026: hatırlatma kutusu. Kişinin süreli işleri ve önümüzdeki 24 saatteki toplantıları ile hatırlatma ayarı döner;
   * hangi kaydın ne zaman ekran ortasında açılacağını ayara göre ekran hesaplar (kapatma ve erteleme cihazda tutulur).
   */
  s.get('/hatirlatmalar', oturumlu, async (i) => {
    const o = i.oturum!;
    const k = await kartlarim(o.kullanici);
    const isler = [...k.onay, ...k.islem, ...k.gorev].filter((x) => x.son_zaman && +new Date(x.son_zaman) > Date.now() - 86_400_000 && +new Date(x.son_zaman) < Date.now() + 86_400_000)
      .map((x) => ({ anahtar: `is:${x.kimlik}`, tur: 'İş', baslik: x.baslik, zaman: x.son_zaman, kart: x.kimlik }));
    const toplantilar = (await b.db.query(`SELECT DISTINCT t.kimlik, t.konu, t.baslangic FROM toplanti t JOIN toplanti_katilimci p ON p.toplanti_ref = t.kimlik WHERE p.kullanici_ref = $1 AND t.durum = 'Planlandı' AND t.baslangic BETWEEN now() - interval '30 minutes' AND now() + interval '24 hours'`, [o.kullanici])).rows
      .map((t) => ({ anahtar: `toplanti:${t.kimlik}`, tur: 'Toplantı', baslik: t.konu, zaman: t.baslangic, toplanti: t.kimlik }));
    const ayar = (await b.db.query(`SELECT hatirlatma_ayari FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0]?.hatirlatma_ayari ?? null;
    return { ayar: { ...HATIRLATMA_VARSAYILAN, ...(ayar ?? {}) }, kayitlar: [...toplantilar, ...isler].sort((a, c) => +new Date(a.zaman) - +new Date(c.zaman)) };
  });

  // CEO 18.12.2026: CEO'nun Bugün ekranında yalnız onaya ilişkin işler kalır; toplantılarını ve onay dışı işlerini CEO Asistanı izler (salt okunur).
  s.get('/bugun/ceo-ajandasi', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'CEO Asistanı'`, [o.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const ceo = (await b.db.query(`SELECT a.kullanici_ref k, a.rol_ref r FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE x.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND a.atama_turu IN ('Asıl', 'Olağan') LIMIT 1`)).rows[0];
    if (!ceo) return { toplantilar: [], baskanlik: [], isler: [] };
    const toplantilar = (await b.db.query(`SELECT DISTINCT t.kimlik, t.konu, t.baslangic FROM toplanti t LEFT JOIN toplanti_katilimci p ON p.toplanti_ref = t.kimlik WHERE (p.kullanici_ref = $1 OR t.baskan_ref = $1) AND t.durum = 'Planlandı' AND t.baslangic BETWEEN now() AND now() + interval '7 days' ORDER BY t.baslangic LIMIT 30`, [ceo.k])).rows;
    const baskanlik = (await b.db.query(`SELECT t.kimlik, t.konu, t.baslangic, t.tutanak IS NOT NULL AS tutanak_var FROM toplanti t WHERE t.baskan_ref = $1 AND t.durum = 'Planlandı' AND t.baslangic < now() ORDER BY t.baslangic LIMIT 20`, [ceo.k])).rows;
    const isler = oncelikSirala((await b.db.query(`SELECT ${SECIM} FROM is_karti k WHERE k.durum = 'Bekliyor' AND k.kategori IN ('islem','gorev') AND (k.sahip_kullanici_ref = $1 OR k.sahip_rol_ref = $2) ORDER BY k.son_zaman NULLS LAST LIMIT 100`, [ceo.k, ceo.r])).rows);
    return { toplantilar, baskanlik, isler };
  });

  s.get('/bugun', oturumlu, async (i) => {
    const o = i.oturum!;
    const k = await kartlarim(o.kullanici);
    // YG-1635, BGN-1 (CEO 18.12.2026): süresi geçen ve yaklaşan işlerin tamamı; bunlar 5'ten azsa en yakın süreli işlerle 5'e tamamlanır.
    const sureli = oncelikSirala([...k.onay, ...k.islem, ...k.gorev].filter((x) => x.son_zaman)); const sim = Date.now();
    const oncelikli = sureli.filter((x) => +new Date(x.son_zaman) < sim || x.yaklasan);
    const sure = oncelikli.length >= 5 ? oncelikli : [...oncelikli, ...sureli.filter((x) => !oncelikli.includes(x)).sort((a, c) => +new Date(a.son_zaman) - +new Date(c.son_zaman))].slice(0, 5);
    const kapsam = o.grup === 'LGM İç Rolü' ? ['LGM', 'Tümü'] : ['Dış', 'Tümü'];
    const d = await b.db.query(
      `SELECT d.kimlik, CASE WHEN h.tercih_dili = 'İngilizce' AND d.baslik_en IS NOT NULL THEN d.baslik_en ELSE d.baslik END baslik, CASE WHEN h.tercih_dili = 'İngilizce' AND d.govde_en IS NOT NULL THEN d.govde_en ELSE d.govde END govde, d.ek_belge_ref, (SELECT max(s.surum_no) FROM belge_surum s WHERE s.belge_ref = d.ek_belge_ref) ek_surum, d.zorunlu, d.tur, d.yayim_zamani, r.zaman AS okundu
        FROM duyuru d JOIN kullanici_hesabi h ON h.kimlik = $1 LEFT JOIN duyuru_okuma r ON r.duyuru_ref = d.kimlik AND r.kullanici_ref = $1
        WHERE d.durum = 'Yayında' AND d.kapsam = ANY($2) AND (d.bitis_zamani IS NULL OR d.bitis_zamani > now()) AND (d.yayin_baslangic IS NULL OR d.yayin_baslangic <= now()) AND duyuru_hedefte(d.kimlik, $1) AND (NOT d.zorunlu OR r.zaman IS NULL) ORDER BY d.zorunlu DESC, d.yayim_zamani DESC LIMIT 5`, [o.kullanici, kapsam]);
    const ood = await b.db.query(`SELECT baslangic FROM olaganustu_donem WHERE bitis IS NULL ORDER BY baslangic DESC LIMIT 1`);
    // U2-040 (K37): aynı bekleyen kart için birden çok bildirim (açılış, karar, hatırlatma) tek sayılır.
    const say = await b.db.query(`SELECT count(DISTINCT coalesce(n.is_ref::text, n.kimlik::text))::int n FROM bildirim n WHERE n.kullanici_ref = $1 AND n.okunma_zamani IS NULL AND n.gizlenme_zamani IS NULL AND ${BILDIRIM_ISLEM_BEKLER()}`, [o.kullanici]); // K35: yalnız okunmamış ve işlem gerektiren
    // OND-04: dış kullanıcıda sayaç okunmamış Dosya Yazışması mesajlarını (LGM'den gelen) sayar.
    const msj = await b.db.query(o.grup === 'LGM İç Rolü' ? `SELECT count(*)::int n FROM ic_mesaj WHERE alici_ref = $1 AND okunma_zamani IS NULL` : `SELECT count(*)::int n FROM dosya_yazismasi WHERE dis_taraf_ref = $1 AND lgm AND okunma_zamani IS NULL`, [o.kullanici]);
    const vek = await b.db.query(`SELECT v.kimlik, v.bitis_tarihi::text AS bitis, h.ad_soyad AS asil, r.rol_adi AS rol, v.yalniz_hazirlik AS hazirlik FROM vekalet v JOIN kullanici_hesabi h ON h.kimlik = v.asil_ref JOIN rol r ON r.kimlik = v.rol_ref WHERE v.vekil_ref = $1 AND v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date ORDER BY v.bitis_tarihi`, [o.kullanici]);
    // YG-1586: Toplantı Başkanlığı; başkanı olunan planlı toplantılar (7 gün içinde başlayacak veya süresi bitip kapanışı bekleyen).
    const baskanlik = (await b.db.query(`SELECT t.kimlik, t.tpl_kod, (SELECT c.ad FROM toplanti_katalogu c WHERE c.kod = t.tpl_kod) AS tpl_ad, t.konu, t.baslangic, (t.baslangic + make_interval(mins => t.sure_dk)) < now() AS kapanis_bekliyor, t.tutanak IS NOT NULL AS tutanak_var, (SELECT count(*)::int FROM toplanti_katilimci p WHERE p.toplanti_ref = t.kimlik) AS katilimci
      FROM toplanti t WHERE t.baskan_ref = $1 AND t.durum = 'Planlandı' AND t.baslangic < now() + interval '7 days' ORDER BY t.baslangic LIMIT 20`, [o.kullanici])).rows;
    const tpl = await b.db.query(`SELECT DISTINCT t.kimlik, t.tpl_kod, (SELECT c.ad FROM toplanti_katalogu c WHERE c.kod = t.tpl_kod) AS tpl_ad, t.konu, t.baslangic, (SELECT count(*)::int FROM toplanti_katilimci q WHERE q.toplanti_ref = t.kimlik) AS katilimci FROM toplanti t JOIN toplanti_katilimci p ON p.toplanti_ref = t.kimlik WHERE p.kullanici_ref = $1 AND t.durum = 'Planlandı' AND t.baslangic BETWEEN now() - interval '1 hour' AND now() + interval '24 hours' ORDER BY t.baslangic`, [o.kullanici]);
    // YG-563: ana sayfada önümüzdeki 7 günün özel günleri (yalnız LGM personeline, rıza verenler).
    const ozel = o.grup === 'LGM İç Rolü' ? await ozelGunler(b.db) : [];
    // YG-1579, YG-1585: son 72 saatte kişinin tamamladığı veya karar verdiği işler; 7 günlük takvim (süreli işler ve toplantılar).
    const tamamlanan = o.grup !== 'LGM İç Rolü' ? [] : (await b.db.query(`SELECT k.kimlik, k.tur, k.baslik, k.durum, k.kapanma_zamani FROM is_karti k WHERE k.kapanma_zamani > now() - interval '72 hours' AND k.durum IN ('Tamamlandı', 'Onaylandı', 'Reddedildi')
        AND (k.sahip_kullanici_ref = $1 OR EXISTS (SELECT 1 FROM is_karti_adim a WHERE a.is_ref = k.kimlik AND a.yapan_ref = $1)) ORDER BY k.kapanma_zamani DESC LIMIT 20`, [o.kullanici])).rows;
    const hafta = Date.now() + 7 * 86_400_000;
    // CEO 11.12.2026: takvim bugünden (İstanbul günü 00:00) başlar; süresi önceki günlerde geçen iş takvimde değil, kendi kartında Geçti rozetiyle görünür.
    const bugunBas = Date.parse(`${new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })}T00:00:00+03:00`);
    const takvim = o.grup !== 'LGM İç Rolü' ? [] : [...[...k.onay, ...k.islem, ...k.gorev].filter((x) => x.son_zaman && +new Date(x.son_zaman) >= bugunBas && +new Date(x.son_zaman) <= hafta).map((x) => ({ zaman: x.son_zaman, baslik: x.baslik, tur: 'Son Zaman', kart: x.kimlik })),
      ...(await b.db.query(`SELECT DISTINCT t.kimlik, t.konu, t.baslangic FROM toplanti t JOIN toplanti_katilimci p ON p.toplanti_ref = t.kimlik WHERE p.kullanici_ref = $1 AND t.durum = 'Planlandı' AND t.baslangic BETWEEN now() AND now() + interval '7 days'`, [o.kullanici])).rows.map((t) => ({ zaman: t.baslangic, baslik: t.konu, tur: 'Toplantı', toplanti: t.kimlik }))]
      .sort((a, c) => +new Date(a.zaman) - +new Date(c.zaman));
    return { ...k, tamamlanan, takvim, toplantilar: tpl.rows, baskanlik, sureUyarilari: sure, duyurular: d.rows, ozelGunler: ozel, olaganustu: ood.rows[0]?.baslangic ?? null, okunmamisBildirim: say.rows[0].n, okunmamisMesaj: msj.rows[0].n, vekaletler: vek.rows };
  });

  // YG-502: süreli kartlar son zamandan önceki 30 dakikalık olay, toplantılar kendi süresiyle kişisel takvime eklenir (TKV-1: "Kişisel Takvime Ekle").
  s.get('/takvim/gorevlerim.ics', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const k = await kartlarim(o.kullanici); const { takvimDosyasi } = await import('./randevu.js');
    const kart = [...k.onay, ...k.islem, ...k.gorev].filter((x) => x.son_zaman).map((x) => ({ uid: `is-${x.kimlik}`, baslik: `${x.baslik} (Son Zaman)`, aciklama: `${x.tur}${x.ozet ? ` · ${x.ozet}` : ''} · YATONET 360 Bugün ekranından işleyiniz.`, yer: 'YATONET 360', baslangic: new Date(+new Date(x.son_zaman) - 30 * 60_000), dakika: 30 }));
    const tpl = (await b.db.query(`SELECT DISTINCT t.kimlik, t.konu, t.baslangic, t.sure_dk, t.gorusme_baglantisi FROM toplanti t JOIN toplanti_katilimci p ON p.toplanti_ref = t.kimlik WHERE p.kullanici_ref = $1 AND t.durum = 'Planlandı' AND t.baslangic BETWEEN now() AND now() + interval '30 days' ORDER BY t.baslangic`, [o.kullanici])).rows
      .map((t) => ({ uid: `tpl-${t.kimlik}`, baslik: t.konu as string, aciklama: 'Toplantı · YATONET 360', yer: (t.gorusme_baglantisi as string | null) ?? '', baslangic: new Date(t.baslangic), dakika: Number(t.sure_dk) }));
    y.header('content-type', 'text/calendar; charset=utf-8').header('content-disposition', 'attachment; filename="yatonet360-gorevlerim.ics"');
    return takvimDosyasi([...kart, ...tpl]);
  });

  s.post('/is/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const { karar, gerekce, kod, donulecekKademe, alanlar } = (i.body ?? {}) as { karar?: Karar; gerekce?: string; kod?: string; donulecekKademe?: number; alanlar?: Record<string, unknown> };
    if (!/^[0-9a-f-]{36}$/.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const g = (gerekce ?? '').trim();
    if ((karar === 'Gerekçeyle İade Et' || karar === 'Reddet' || karar === 'Kademe Atla') && !g) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    const etkin = await etkinRoller(b.db, o.kullanici, true); const roller = etkin.map((r) => r.kimlik);
    // BGN-2: vekil, vekâlet verenin kişiye verilmiş kartında da karar verir (Bugün'de gördüğü kart).
    const asiller = (await b.db.query(`SELECT DISTINCT v.asil_ref FROM vekalet v WHERE v.vekil_ref = $1 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date`, [o.kullanici])).rows.map((r) => r.asil_ref as string);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(`SELECT * FROM is_karti WHERE kimlik = $1 FOR UPDATE`, [id]);
      const k = rows[0];
      const dur = async (kod: number, hata: string) => { await c.query('ROLLBACK'); return y.code(kod).send({ hata }); };
      if (!k) return dur(404, 'Kayıt bulunamadı.');
      if (k.ayrik_kullanicilar?.includes(o.kullanici)) return dur(403, 'Görev ayrılığı gereği bu kaydı onaylayamazsınız; teknik kabulü veren kişi ödemeyi onaylamaz.'); // YG-827, YG-1036
      const makam: string | undefined = k.zincir[k.kademe];
      // YG-168/990 (CEO 25.11.2026): hazırlayan hiçbir kademede onay veremez; hazırlayan olmayan kişi art arda kademeleri taşıyorsa tek kararı hepsini sayar.
      // Her kademe adım kaydına ayrı yazılır, izde "kademeler tek kişide" notu kalır ve kayıt aylık görev ayrılığı gözetimine düşer.
      let birlesikSon = k.kademe;
      if (k.kategori === 'onay' && k.hazirlayan_ref !== o.kullanici && roller.includes(k.zincir[k.kademe])) while (birlesikSon + 1 < k.zincir.length && roller.includes(k.zincir[birlesikSon + 1])) birlesikSon++;
      const sonMakam = birlesikSon === k.zincir.length - 1;
      // YG-1043: makamın Rol Müfredatı tamamlanmadan o makamda karar verilmez (rolü dersten önce almış olan kişi hariç).
      if (k.kategori === 'onay' && makam && roller.includes(makam) && karar !== 'Geri Çek') {
        const e = (await c.query(`SELECT d.ad FROM akademi_ders d JOIN rol r ON r.kimlik = $2 WHERE d.aktif AND d.tur = 'Rol Müfredatı' AND r.rol_adi = ANY (d.roller)
          AND NOT EXISTS (SELECT 1 FROM akademi_beyan x WHERE x.ders_ref = d.kimlik AND x.personel_ref = $1)
          AND NOT EXISTS (SELECT 1 FROM rol_atamasi a WHERE a.kullanici_ref = $1 AND a.rol_ref = $2 AND a.atama_durumu = 'Aktif' AND a.olusturma_zamani <= d.olusturma_zamani) ORDER BY d.ad LIMIT 1`, [o.kullanici, makam])).rows[0];
        if (e) return dur(403, `Bu makamın zorunlu eğitimi (${e.ad}) tamamlanmadan karar verilemez; eğitimi Akademi'den tamamlamanızı rica ederiz.`);
      }
      // YG-1426: kalıcı askı kararı Hukuk ve Uyum görüşü verilmeden son makamda kapanmaz.
      if (k.tur === 'Kalıcı Askı Önerisi' && sonMakam && (karar === 'Onayla' || karar === 'Reddet') && (await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Kalıcı Askı Hukuk Görüşü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [k.nesne_kimligi])).rowCount) return dur(409, 'Hukuk ve Uyum Görüşü Bekleniyor; görüş verildikten sonra karar verebilirsiniz.');
      let yeni: { durum: string; kademe: number; kapanir: boolean };
      let hedef: string[] = []; let baslik = ''; let kapanisKarari: string = karar!; let kodDogrulandi = false;
      if (karar === 'Geri Çek') { // YG-167
        if (k.durum !== 'İade Edildi' || k.hazirlayan_ref !== o.kullanici) return dur(403, 'Bu işlem için yetkiniz bulunmamaktadır.');
        yeni = { durum: 'Geri Çekildi', kademe: k.kademe, kapanir: true };
        if (k.tur !== 'Fiyat Teklifi' && k.tur !== 'Teknik Rapor') kapanisKarari = 'Reddet';
      } else if (karar === 'Kademe Atla') { // YG-169, YG-170
        if (k.durum !== 'Bekliyor' || k.kategori !== 'onay') return dur(409, 'Bu kayıt üzerinde işlem yapılmıştır.');
        if (KADEME_ATLANMAZ.has(k.tur) || k.hazirlayan_ref === o.kullanici) return dur(403, 'Bu kayıtta kademe atlanmaz.');
        const ad = (await c.query(`SELECT kimlik, rol_adi, kademe FROM rol WHERE kimlik = ANY($1)`, [roller])).rows;
        if (!ad.some((r) => r.kademe === 'Direktör' || r.rol_adi === 'Genel Müdür Yardımcısı' || r.rol_adi === 'CEO')) return dur(403, 'Kademe atlama Direktör, Genel Müdür Yardımcısı ve CEO içindir.');
        const son = k.zincir.length - 1; let j = -1;
        for (let n = k.kademe; n <= son; n++) if (roller.includes(k.zincir[n])) j = n;
        const sonAd = (await c.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [k.zincir[son]])).rows[0].rol_adi;
        const nihai = j === son || ad.some((r) => r.rol_adi === 'CEO') || (ad.some((r) => r.rol_adi === 'Genel Müdür Yardımcısı') && sonAd !== 'CEO');
        if (j < 0 && !nihai) return dur(403, 'Bu kayıt onay silsilenizde değildir.');
        const atlanan = k.zincir.slice(k.kademe, nihai ? son : j); const ata: string[] = [];
        for (const r of atlanan) ata.push(...await rolSahipleri(c, r));
        await bildir(c, { olay: `kart-atla:${id}:${k.kademe}`, kullanicilar: ata, baslik: `Kademe Atlandı: ${k.baslik}`, ozet: g, isRef: id });
        if (nihai) { yeni = { durum: 'Onaylandı', kademe: son, kapanir: true }; hedef = k.hazirlayan_ref ? [k.hazirlayan_ref] : []; baslik = `Onaylandı: ${k.baslik}`; kapanisKarari = 'Onayla'; }
        else { yeni = { durum: 'Bekliyor', kademe: j + 1, kapanir: false }; hedef = await rolSahipleri(c, k.zincir[j + 1]); baslik = `Onayınızı Bekliyor: ${k.baslik}`; kapanisKarari = 'Onaya Gönder'; }
      } else if (karar === 'Yeniden Gönder') {
        if (k.durum !== 'İade Edildi' || k.hazirlayan_ref !== o.kullanici) return dur(403, 'Bu işlem için yetkiniz bulunmamaktadır.');
        yeni = { durum: 'Bekliyor', kademe: 0, kapanir: false };
        hedef = k.sahip_kullanici_ref ? [k.sahip_kullanici_ref] : await rolSahipleri(c, k.zincir[0]); baslik = `Yeniden Gönderildi: ${k.baslik}`; // MRK-3
      } else if (karar === 'İncelendi') { // YG-1694
        if (!(k.tur in INCELEME_TURLERI) || k.kategori === 'onay' || k.durum !== 'Bekliyor' || !(k.sahip_kullanici_ref === o.kullanici || asiller.includes(k.sahip_kullanici_ref) || roller.includes(k.sahip_rol_ref) || roller.includes(k.ust_rol_ref))) return dur(403, 'Bu işlem için yetkiniz bulunmamaktadır.');
        yeni = { durum: 'Tamamlandı', kademe: k.kademe, kapanir: true }; baslik = `İncelendi: ${k.baslik}`;
        const gr = INCELEME_TURLERI[k.tur]; hedef = k.hazirlayan_ref ? [k.hazirlayan_ref] : gr ? await rolSahipleri(c, (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [gr])).rows[0]?.kimlik ?? '') : [];
      } else if (karar === 'Tamamlandı') {
        if (k.tur in ISLEMLE_KAPANIR) return dur(409, ISLEMLE_KAPANIR[k.tur]!); // KSF-2
        // DGV-1 (CEO 24.12.2026): doğan görevi kartın sahibi veya dosyanın Dosya Sorumlusu tamamlandı olarak işaretler (teknik kapanış tıkanmaz).
        const dsDogan = k.tur === 'Doğan Görev' && Boolean((await c.query(`SELECT 1 FROM dosya WHERE kimlik::text = $1 AND dosya_sorumlusu_ref = $2`, [k.nesne_kimligi, o.kullanici])).rowCount);
        if (k.kategori === 'onay' || k.durum !== 'Bekliyor' || !(dsDogan || k.sahip_kullanici_ref === o.kullanici || asiller.includes(k.sahip_kullanici_ref) || roller.includes(k.sahip_rol_ref) || roller.includes(k.ust_rol_ref))) return dur(403, 'Bu işlem için yetkiniz bulunmamaktadır.');
        yeni = { durum: 'Tamamlandı', kademe: k.kademe, kapanir: true };
      } else {
        if (k.durum !== 'Bekliyor') return dur(409, 'Bu kayıt üzerinde işlem yapılmıştır.');
        // T3-126: hazırlayan kendi kaydında genel yetki iletisi yerine görev ayrılığını ve onayın hangi makamda olduğunu görür.
        const makamAdi = async () => (makam ? (await c.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [makam])).rows[0]?.rol_adi as string | undefined : undefined) ?? 'onay silsilesindeki sıradaki';
        if (k.kategori === 'onay' && k.hazirlayan_ref === o.kullanici) return dur(403, `Kendi hazırladığınız kaydı onaylayamazsınız; onay ${await makamAdi()} makamındadır ve bu makamın başka bir sahibi onaylar.`);
        if (k.kategori !== 'onay' || !makam || !roller.includes(makam)) return dur(403, 'Bu işlem için yetkiniz bulunmamaktadır.');
        // MRK-3 (CEO 31.12.2026): ilk kademesi kişiye verilmiş onay kartında (ör. dosyanın Operasyon Müdürü) karar o kişide veya vekilindedir.
        if (k.kademe === 0 && k.sahip_kullanici_ref && k.sahip_kullanici_ref !== o.kullanici && !asiller.includes(k.sahip_kullanici_ref)) return dur(403, 'Bu onay dosyanın atanmış rol sahibine açılmıştır.');
        // YG-1034, YG-990: hazırlayan veya zincirde daha önce karar veren aynı kaydı onaylayamaz.
        const once = await c.query(`SELECT 1 FROM is_karti_adim a WHERE a.is_ref = $1 AND a.yapan_ref = $2 AND a.kademe <> $3 AND a.kimlik > (SELECT coalesce(max(g.kimlik), 0) FROM is_karti_adim g WHERE g.is_ref = $1 AND g.karar IN ${TUR_BASI})`, [id, o.kullanici, k.kademe]);
        if (k.hazirlayan_ref === o.kullanici || once.rowCount) return dur(403, 'Kendi hazırladığınız veya daha önce karar verdiğiniz kaydı onaylayamazsınız.');
        if (karar === 'Gerekçeyle İade Et' && Number.isInteger(donulecekKademe) && donulecekKademe! >= 0 && donulecekKademe! < k.kademe) {
          // YG-153: iade önceki bir onay kademesine döner; o makam düzeltilecek hususu gerekçeyle görür.
          yeni = { durum: 'Bekliyor', kademe: donulecekKademe!, kapanir: false };
          hedef = await rolSahipleri(c, k.zincir[donulecekKademe!]); baslik = `Kademenize İade Edildi: ${k.baslik}`;
        } else if (karar === 'Gerekçeyle İade Et') {
          yeni = { durum: 'İade Edildi', kademe: 0, kapanir: false };
          hedef = k.hazirlayan_ref ? [k.hazirlayan_ref] : []; baslik = `İade Edildi: ${k.baslik}`;
        } else if (karar === 'Onaya Gönder' && sonMakam && birlesikSon > k.kademe) { // YG-168: son kademeyi de taşıyan kişinin kararı son onaydır
          yeni = { durum: 'Onaylandı', kademe: birlesikSon, kapanir: true }; kapanisKarari = 'Onayla';
          hedef = k.hazirlayan_ref ? [k.hazirlayan_ref] : []; baslik = `Onaylandı: ${k.baslik}`;
        } else if (karar === 'Onaya Gönder') {
          if (sonMakam) return dur(400, 'Son makamda "Onayla" veya "Reddet" kullanılır.');
          yeni = { durum: 'Bekliyor', kademe: birlesikSon + 1, kapanir: false };
          hedef = await rolSahipleri(c, k.zincir[birlesikSon + 1]); baslik = `Onayınızı Bekliyor: ${k.baslik}`;
        } else if (karar === 'Onayla' || karar === 'Reddet') {
          if (!sonMakam) return dur(400, 'Ara kademede "Onaya Gönder" veya "Gerekçeyle İade Et" kullanılır.');
          // YG-222: limit üstü son onayda doğrulama kodu yeniden istenir.
          const esik = (await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'onay_kod_esik_eur'`)).rows[0]?.deger;
          if (karar === 'Onayla' && esik !== null && esik !== undefined && k.tutar_eur !== null && Number(k.tutar_eur) > Number(esik)) {
            const h = (await c.query(`SELECT totp_gizli_sifreli, totp_son_adim FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
            const adim = h?.totp_gizli_sifreli && /^\d{6}$/.test(kod ?? '') ? totpDogrula(coz(h.totp_gizli_sifreli, b.anahtar), kod!, Number(h.totp_son_adim)) : null;
            if (!adim) { await c.query('ROLLBACK'); return y.code(401).send({ hata: 'Bu onay için doğrulama kodunu girmenizi rica ederiz.', kodGerekli: true }); }
            await hesapGuncelle(c, { kimlik: o.kullanici }, { totp_son_adim: adim }); kodDogrulandi = true;
          }
          yeni = { durum: karar === 'Onayla' ? 'Onaylandı' : 'Reddedildi', kademe: birlesikSon, kapanir: true };
          hedef = k.hazirlayan_ref ? [k.hazirlayan_ref] : []; baslik = `${yeni.durum}: ${k.baslik}`;
        } else return dur(400, 'Geçersiz karar.');
      }
      await c.query(`UPDATE is_karti SET durum = $2, kademe = $3, kademe_zamani = now(), kapanma_zamani = CASE WHEN $4 THEN now() END WHERE kimlik = $1`, [id, yeni.durum, yeni.kademe, yeni.kapanir]);
      if (!yeni.kapanir) acilanKartKaydet(id); // SDL-3: kademe ilerlemesi, yeniden gönderim ve iade de işi yeni makama (iadede hazırlayana) gönderir
      // Silinmez; kararın tamamı adım kaydında kalır (YG-1183).
      // YG-222: karar, o anki belge sürümüne (etiket ve içerik özeti) ve oturuma bağlı kaydedilir.
      const ozetBelge = (await c.query(`SELECT ozet_sha256 FROM belge_surum WHERE is_karti_ref = $1 ORDER BY surum_no DESC LIMIT 1`, [id])).rows[0]?.ozet_sha256 ?? null;
      const baglam = [k.belge_surumu ?? null, ozetBelge, o.oturum ?? null, kodDogrulandi];
      await c.query(`INSERT INTO is_karti_adim (is_ref, kademe, karar, gerekce, yapan_ref, rol_ref, vekaleten, belge_surumu, belge_ozeti, oturum_ref, kod_dogrulandi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [id, k.kademe, karar, g || null, o.kullanici, makam ?? null, Boolean(makam && etkin.find((r) => r.kimlik === makam)?.vekalet), ...baglam]);
      if (birlesikSon > k.kademe && ['Onaya Gönder', 'Onayla', 'Reddet'].includes(karar!)) { // YG-168: birleşik kademeler ayrı adım olarak
        for (let n = k.kademe + 1; n <= birlesikSon; n++) await c.query(`INSERT INTO is_karti_adim (is_ref, kademe, karar, gerekce, yapan_ref, rol_ref, vekaleten, belge_surumu, belge_ozeti, oturum_ref, kod_dogrulandi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [id, n, n === birlesikSon && kapanisKarari === 'Onayla' ? 'Onayla' : karar, 'Kademeler tek kişide (YG-168)', o.kullanici, k.zincir[n], Boolean(etkin.find((r) => r.kimlik === k.zincir[n])?.vekalet), ...baglam]);
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Birleşik Kademe Kararı', nesneTuru: k.tur, nesneKimligi: id, yeni: { kademeler: `${k.kademe + 1}–${birlesikSon + 1}`, not: 'Kademeler tek kişide' }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      }
      await KAPANIS.get(k.tur)?.(c, k, kapanisKarari as never, o.kullanici, alanlar && typeof alanlar === 'object' ? alanlar : undefined); // SDL-M2: kart alanları
      if (hedef.length) await bildir(c, { olay: `kart-karar:${id}:${(await c.query('SELECT count(*) n FROM is_karti_adim WHERE is_ref = $1', [id])).rows[0].n}`, kullanicilar: hedef.filter((x) => x !== o.kullanici), baslik, ozet: g || k.ozet, isRef: id, oncelik: k.oncelik, eposta: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: `İş Kartı: ${karar}`, nesneTuru: k.tur, nesneKimligi: id, eski: { durum: k.durum, kademe: k.kademe }, yeni: { durum: yeni.durum, kademe: yeni.kademe }, gerekce: g || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: yeni.durum, kademe: yeni.kademe };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-1626: okunmamışlar önde.
  s.get('/bildirimler', oturumlu, async (i) => {
    // YG-514: kayıt bağlantısı (dosya numarası başlıktan, iş kartı is_ref'ten); YG-509: gizlenenler listelenmez.
    // KRT-2 (CEO 24.12.2026): kart_bende = bağlı kart bekliyor ve kişinin Bugün sayfasında (sahibi, bekleyen makamı veya iade edilen hazırlayanı); "Onaya Git / İşe Git" yalnız bunda çıkar.
    // dosya_erisimi: kişi bağlı dosyayı görebiliyor mu; görmüyorsa "Dosyayı Aç" gösterilmez.
    const { rows } = await b.db.query(`WITH r AS (SELECT a.rol_ref FROM ${ETKIN_ROL_ATAMASI} a WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif')
      SELECT n.kimlik, n.zaman, n.baslik, n.ozet, n.okunma_zamani, n.is_ref, coalesce(d.dosya_no, substring(n.baslik FROM 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}')) dosya_no, c.durum gorev_durumu, c.tur kart_turu, ${BILDIRIM_TAMAMLANDI()} tamamlandi, ${BILDIRIM_ISLEM_BEKLER()} islem,
        (SELECT t.kimlik::text FROM onay_talebi t WHERE n.olay_anahtari LIKE 'onay-bag:%' AND t.kimlik::text = split_part(n.olay_anahtari, ':', 2) AND t.durum = 'Bekliyor') onay_ref, /* U4-Y08 (K40): bekleyen onay bildirimi onay ekranına götürür */
        coalesce(c.durum = 'Bekliyor' AND (c.sahip_kullanici_ref = $1 OR c.sahip_rol_ref IN (SELECT rol_ref FROM r) OR c.ust_rol_ref IN (SELECT rol_ref FROM r) OR (c.kategori = 'onay' AND c.zincir[c.kademe + 1] IN (SELECT rol_ref FROM r)))
          OR (c.durum = 'İade Edildi' AND c.hazirlayan_ref = $1), false) kart_bende
      FROM bildirim n LEFT JOIN dosya d ON d.kimlik = n.dosya_ref LEFT JOIN is_karti c ON c.kimlik = n.is_ref WHERE n.kullanici_ref = $1 AND n.gizlenme_zamani IS NULL ORDER BY (n.okunma_zamani IS NULL AND NOT ${BILDIRIM_TAMAMLANDI()}) DESC, n.zaman DESC LIMIT 200`, [i.oturum!.kullanici]);
    const { dosyaErisimi } = await import('./dosya.js'); const erisim = new Map<string, boolean>();
    for (const r of rows) {
      if (!r.dosya_no) { r.dosya_erisimi = false; continue; }
      if (!erisim.has(r.dosya_no)) { const k = (await b.db.query(`SELECT kimlik FROM dosya WHERE dosya_no = $1`, [r.dosya_no])).rows[0]?.kimlik as string | undefined; erisim.set(r.dosya_no, Boolean(k && (await dosyaErisimi(b.db, i.oturum!.kullanici, k)))); }
      r.dosya_erisimi = erisim.get(r.dosya_no);
    }
    // K35: listede görülen bilgi bildirimi okunmuş sayılır (sayaçtan düşer, bir sonraki açılışta Geçmiş altında durur).
    { const bilgi = rows.filter((r) => !r.okunma_zamani && !r.islem).map((r) => r.kimlik as string); if (bilgi.length) await b.db.query(`UPDATE bildirim SET okunma_zamani = now() WHERE kimlik = ANY($1::uuid[]) AND kullanici_ref = $2 AND okunma_zamani IS NULL`, [bilgi, i.oturum!.kullanici]); }
    // DNY-1: başlık ve özetteki dosya numarası yat adıyla gösterilir (kayıt yalın kalır).
    for (const r of rows) [r.baslik, r.ozet] = await dosyaNoEtiketle(b.db, r.baslik, r.ozet);
    return rows;
  });
  s.post('/bildirim/:id/gizle', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    return (await bildirimGizle(b.db, id, i.oturum!.kullanici)) ? { tamam: true } : y.code(404).send({ hata: 'Bildirim bulunamadı.' });
  });
  // K35 (CEO 02.01.2027): sağ alttaki listede görülen bilgi bildirimleri okunmuş sayılır; işlem bekleyenler işlem bitene kadar sayaçta kalır.
  s.post('/bildirimler/gorulen', oturumlu, async (i) => {
    const l = ((((i.body ?? {}) as { kimlikler?: unknown }).kimlikler as unknown[] | undefined) ?? []).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50);
    if (l.length) await b.db.query(`UPDATE bildirim n SET okunma_zamani = now() WHERE n.kimlik = ANY($1::uuid[]) AND n.kullanici_ref = $2 AND n.okunma_zamani IS NULL AND NOT ${BILDIRIM_ISLEM_BEKLER()}`, [l, i.oturum!.kullanici]);
    return { tamam: true };
  });
  s.post('/bildirimler/okundu', oturumlu, async (i) => {
    await tumBildirimOkundu(b.db, i.oturum!.kullanici); // YG-513
    return { tamam: true };
  });

  // YG-1632: okundu kaydı yalnız kişinin kapsamındaki duyuruya yazılır.
  s.post('/duyuru/:id/okudum', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!/^[0-9a-f-]{36}$/.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const kapsam = o.grup === 'LGM İç Rolü' ? ['LGM', 'Tümü'] : ['Dış', 'Tümü'];
    const r = await b.db.query(`INSERT INTO duyuru_okuma (duyuru_ref, kullanici_ref) SELECT kimlik, $2 FROM duyuru WHERE kimlik = $1 AND durum = 'Yayında' AND kapsam = ANY($3) AND duyuru_hedefte(kimlik, $2) ON CONFLICT DO NOTHING`, [id, o.kullanici, kapsam]);
    if (!r.rowCount) {
      const var_ = await b.db.query(`SELECT 1 FROM duyuru_okuma WHERE duyuru_ref = $1 AND kullanici_ref = $2`, [id, o.kullanici]);
      if (!var_.rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    }
    return { tamam: true };
  });
}

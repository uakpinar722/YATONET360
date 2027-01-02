import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli } from './eposta.js';
import { randomInt } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { KURAL } from './ayarlar.js';
import { belgeBagiKaydet, disTurEngeli, YAT_SAHIBI_BELGESI } from './belge.js';
import { izYaz } from './denetim.js';
import { acilisKancasi, dosyaErisimi, kapiKaydet } from './dosya.js';
import { dilKod, ihbarAlindiGonder, ihbarKaydet, rolId, talepKartSahibiMi, yatTarafinaYaz } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { cerezYaz, kimlikNormalle, tamOturumGerekli, type Baglam } from './kimlik.js';
import { ozet, rastgeleBelirtec } from './kripto.js';
import { rolBirSahibi } from './makam.js';
import { onayFormKaydet, onaySonucKaydet, onayTalebiAc } from './onay.js';
import { tarafNo, UUID } from './yat.js';
import { onayEngeli, talepEngeli } from './kurumsal.js';
import { metinGetir } from './metin.js';
import { beklemeNotu } from './bekleme_muhafaza.js';
import { dosyaTarafiGuncelle } from './dosya_arayuz.js';
import { onayTalebiGuncelle } from './onay_arayuz.js';
import { hesapOlustur, oturumAc, smsKoduEklePortal } from './kimlik_arayuz.js';
import { rolAta } from './erisim_arayuz.js';
import { tarafGuncelle, tarafOlustur, yatKayitGuncelle, yatGuncelleLehtarMuvafakatiRef, yatGuncelleYatSahibiRef } from './yat_arayuz.js';
import { SIMDI, esit, koru, yatMalikKayitEkle, yatYetkilisiKaydiKayitEkle, yatYetkilisiKaydiKayitGuncelle } from './kalan_arayuz.js';

type Db = Pool | PoolClient;
export const GRUP_YAT = 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)';
const MUSTERI_GRUPLARI = [GRUP_YAT, 'Kurumsal Müşteri'];
const benimDosyalarim = `EXISTS (SELECT 1 FROM dosya_tarafi t WHERE t.dosya_ref = d.kimlik AND t.kullanici_ref = $1 AND t.aktif AND t.taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci', 'Kaptan', 'İşletmeci', 'Yat Yönetim Şirketi')) OR EXISTS (SELECT 1 FROM kurumsal_kullanici u JOIN kurumsal_kurum c ON c.kimlik = u.kurum_ref JOIN yat ky ON ky.yat_sahibi_ref = c.taraf_ref WHERE u.kullanici_ref = $1 AND ky.kimlik = d.yat_ref)`;
/** DNT-Ö8 (CEO 22.12.2026): kullanıcı belgenin dosyasında Yat Sahibi veya Yetkili Temsilci mi (kurumsal müşteride yatın sahibi kurumun kullanıcısı); d dosya, $1 kullanıcı. */
const musteriTarafim = `(EXISTS (SELECT 1 FROM dosya_tarafi t WHERE t.dosya_ref = d.kimlik AND t.kullanici_ref = $1 AND t.aktif AND t.taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci')) OR EXISTS (SELECT 1 FROM kurumsal_kullanici u JOIN kurumsal_kurum c ON c.kimlik = u.kurum_ref JOIN yat ky ON ky.yat_sahibi_ref = c.taraf_ref WHERE u.kullanici_ref = $1 AND ky.kimlik = d.yat_ref))`;
// DNT-39: dış kullanıcıya belge ekranıyla aynı kural (belge.ts disTurEngeli): Kurumsal sınıf, gruba kapalı türler (iş emri, uyuşmazlık paketi), hassas ve imha edilmiş belgeler listelenmez.
// DNT-Ö8: müşteri belgeleri (YAT_SAHIBI_BELGESI) yalnız Yat Sahibi ve Yetkili Temsilciye; her sorgu musteri_tarafi sütununu vermek zorundadır (liste ve indirme aynı süzgeç).
const disaAcik = <T extends { belge_turu: string; bilgi_sinifi: string; olusturan_ref: string | null; musteri_tarafi: boolean }>(grup: string, k: string, l: T[]) => l
  .filter((e) => (e.olusturan_ref === k || !disTurEngeli(grup, e)) && (e.musteri_tarafi || !YAT_SAHIBI_BELGESI.includes(e.belge_turu)))
  .map(({ belge_turu: _t, bilgi_sinifi: _s, olusturan_ref: _o, musteri_tarafi: _m, ...x }) => x);
const BELGE_KOSUL = `e.bag_turu = 'Dosya' AND s.durum = 'Yürürlükte' AND e.bilgi_sinifi <> 'Kritik' AND e.imha_zamani IS NULL AND NOT coalesce(e.hassas_icerik, false)`;
/** KLN2 (CEO 21.12.2026): portalda listelenen belge indirilebilir ve ön izlenebilir; Belgelerim (birleştirilmemiş dosyalar) ile Dosya Özeti (müşteri grupları) listeleriyle aynı sorgu ve süzgeç. */
export async function portalBelgesiAcik(db: Db, kullanici: string, grup: string, belge: string): Promise<boolean> {
  const l = (await db.query(`SELECT e.belge_turu, e.bilgi_sinifi, e.olusturan_ref, ${musteriTarafim} AS musteri_tarafi, d.birlestirilen_ana_dosya_ref IS NULL AS ana FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik JOIN dosya d ON d.kimlik::text = e.bag_kimligi WHERE e.kimlik::text = $2 AND ${BELGE_KOSUL} AND (${benimDosyalarim})`, [kullanici, belge])).rows as { belge_turu: string; bilgi_sinifi: string; olusturan_ref: string | null; musteri_tarafi: boolean; ana: boolean }[];
  return disaAcik(grup, kullanici, l.filter((x) => x.ana || MUSTERI_GRUPLARI.includes(grup))).length > 0;
}

/** YG-1564: yat sahibine yalnız 17 durum adı gösterilir. Renk: sarı işlem bekleniyor, kırmızı iş durdu, yeşil ilerliyor, gri kapandı. */
export function musteriDurumu(d: { statu: string; asama: string | null; yat_sahibi_itirazi?: Date | null }, b: { beklemede: string[]; yasalBekleme?: boolean; acikIs?: boolean; ekBulgu?: boolean; isBasladi?: boolean; /** Y-05 (K38) */ kesifPlanlanmadi?: boolean }): { ad: string; renk: 'sarı' | 'kırmızı' | 'yeşil' | 'gri' } {
  if (d.statu === 'Kapalı') return { ad: 'Kapandı', renk: 'gri' };
  if (d.statu === 'Teknik Kapalı') return b.acikIs ? { ad: 'Açık İş Devam Ediyor', renk: 'yeşil' } : { ad: 'Teslim Edildi', renk: 'gri' };
  if (b.ekBulgu) return { ad: 'Ek Bulgu – İş Durduruldu', renk: 'kırmızı' };
  if (b.beklemede.includes('Muvafakat')) return { ad: 'Muvafakat Bekleniyor', renk: 'sarı' };
  if (b.beklemede.includes('Ödeme')) return { ad: 'Ödeme Bekleniyor', renk: 'sarı' };
  if (d.statu === 'Kontrollü Askıda' || b.beklemede.length) return { ad: 'Beklemede', renk: 'kırmızı' };
  if (b.yasalBekleme) return { ad: 'Yasal Bekleme Süresinde', renk: 'sarı' };
  switch (d.asama) {
    case 'Keşif': return b.kesifPlanlanmadi ? { ad: 'Talebiniz Alındı', renk: 'yeşil' } /* Y-05 (K38): firma keşfi henüz kabul etmediyse "Keşif Planlandı" yazılmaz */ : { ad: 'Keşif Planlandı', renk: 'yeşil' };
    case 'Teklif': return { ad: 'Teklif Hazırlanıyor', renk: 'yeşil' };
    case 'Onay': return { ad: 'Onay Bekleniyor', renk: 'sarı' };
    case 'Uygulama': return b.isBasladi ? { ad: 'Onarıma Devam Ediliyor', renk: 'yeşil' } : { ad: 'Planlama Başladı', renk: 'yeşil' };
    case 'Kontrol': return { ad: 'Test ve Kontrol Aşamasında', renk: 'yeşil' };
    case 'Teslim': return { ad: 'Teslime Hazır', renk: 'sarı' };
    default: return { ad: 'Talebiniz Alındı', renk: 'yeşil' };
  }
}

/**
 * YG-1564: müşteri durumunu besleyen göstergeler: cayma (yasal bekleme) süresi; ek bulgu bildirimi (BLD-04) yapılmış ve durdurulmuş iş emri;
 * teknik kapanış sonrası açık iş emri; başlamış (Aktif, Tamamlandı veya Durduruldu) iş emri.
 */
export async function musteriGostergeleri(db: Db, dosya: string, beklemede: string[]) {
  const { caymaEngeli } = await import('./teklif.js');
  const r = (await db.query(`SELECT
      EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.statu = 'Durduruldu' AND EXISTS (SELECT 1 FROM zamanlanmis_is z WHERE z.ad = 'bld04' AND z.anahtar = e.kimlik::text)) ek,
      EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu')) acik,
      EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu <> 'KN' AND e.statu IN ('Aktif', 'Tamamlandı', 'Durduruldu', 'Kapalı')) basladi,
      NOT EXISTS (SELECT 1 FROM kesif k WHERE k.dosya_ref = $1 AND k.durum <> 'İptal') AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu = 'KN' AND e.statu NOT IN ('Taslak', 'İç Onayda', 'Kabul Bekliyor', 'İptal', 'Yerine Geçti')) planlanmadi` /* K35 (U1-053): tamamlanan keşif iş emri onarım başladı sayılmaz */, [dosya])).rows[0];
  const cayma = await caymaEngeli(db, dosya);
  return { beklemede, yasalBekleme: Boolean(cayma) && !cayma!.includes('kullanmıştır'), ekBulgu: Boolean(r.ek), acikIs: Boolean(r.acik), isBasladi: Boolean(r.basladi), kesifPlanlanmadi: Boolean(r.planlanmadi) };
}

belgeBagiKaydet('Talep', async (db, k, id) => {
  if (!UUID.test(id)) return 'yok';
  const r = (await db.query(`SELECT olusturan_ref, olusturma_zamani FROM talep WHERE kimlik = $1`, [id])).rows[0];
  if (!r) return 'yok';
  if (r.olusturan_ref === k) return 'tamam';
  // YG-017: ihbar kaydetme yetkisi olan LGM personeli ihbara ilk fotoğrafları ekler ve görür.
  const { kullaniciIzinleri } = await import('./yetki.js');
  if ((await kullaniciIzinleri(db as Pool, k)).includes('ihbar.kaydet')) return 'tamam';
  // DNT-24: ihbara ait bekleyen kartın sahibi ihbar ekranındaki fotoğrafları da görür.
  return (await talepKartSahibiMi(db, id, k)) ? 'tamam' : 'yetkisiz';
});

/** YG-103, YG-476: lehtar varsa muvafakat girilmeden teklif onayı açılmaz; kilit yalnız teklif onayını durdurur. */
export async function muvafakatKilidi(db: Db, dosya: string): Promise<boolean> {
  const y = (await db.query(`SELECT y.lehtar_adi, y.lehtar_ref, y.lehtar_muvafakati_ref FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  return Boolean(y && (y.lehtar_adi || y.lehtar_ref) && !y.lehtar_muvafakati_ref);
}

/** YG-1468 sonrası kapı: mülkiyet beyanı olmadan da teklif hazırlanır, onay aşamasında kilit devreye girer. */
kapiKaydet('Onay', async (db, d) => (await muvafakatKilidi(db, d.kimlik) ? 'Teklif onayı için Lehtar muvafakati bekleniyor.' : null));
// YG-1439 (V-1147, K-170): zorunlu belgesi eksik dosya teklif onayı aşamasına geçmez; lehtar muvafakati yukarıdaki kapıyla durur.
// F2b (CEO 26.12.2026): ruhsat ve kimlik belgeleri (Genel grup: Ruhsat / Tonilato veya Tescil, Kimlik, tüzel kişide İmza Sirküleri ve Vergi Levhası) Onay aşamasına
// geçişi engellemez; RK2-A: ayrı kart açılmaz, eksik belge dosya sayfasında tek satır yönlendirmeyle ve onarım iş emri ekranında uyarıyla görünür.
kapiKaydet('Onay', async (db, d) => {
  const e = (await belgeListesi(db, d.kimlik)).filter((x) => x.durum === 'Eksik' && x.belge !== 'Lehtar Muvafakati' && x.grup !== 'Genel').map((x) => x.belge);
  return e.length ? `Teklif onayına geçmek için eksik belge: ${e.join(', ')}.` : null;
});

// YG-476, ONY-11: Mülkiyet ve Takyidat Beyanı; ıslak imzasız YATONET 360 beyanı.
const MULKIYET = ['Malik', 'Finansal kiralama (leasing)', 'Kredi / ipotekli', 'Miras (elbirliği)', 'Paylı'];
const TAKYIDAT = ['Yok', 'Rehin / ipotek', 'Haciz', 'İhtiyati tedbir / ihtiyati haciz', 'Diğer kısıt'];
/** YG-476, SDL-K7: mülkiyet beyanı formunun denetimi; ONY-11 ekranı ve ihbar formu (portal ve LGM) aynı kuralı kullanır. */
export function mulkiyetFormHatasi(f: any): string | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!MULKIYET.includes(f?.mulkiyet)) return 'Mülkiyet türünü seçiniz.';
  if (!Array.isArray(f?.takyidat) || !f.takyidat.length || f.takyidat.some((x: string) => !TAKYIDAT.includes(x))) return 'Yat üzerindeki kısıtlamalar bilgisini seçmenizi rica ederiz.';
  if (f.takyidat.includes('Yok') && f.takyidat.length > 1) return '"Yok" seçeneğini tek başına işaretlemenizi rica ederiz.';
  if ((f.mulkiyet !== 'Malik' || f.takyidat.includes('Rehin / ipotek')) && f.mulkiyet !== 'Miras (elbirliği)' && f.mulkiyet !== 'Paylı' && !f.lehtar?.trim()) return f.mulkiyet === 'Finansal kiralama (leasing)' ? 'Kiralayan (leasing) şirketinin adını yazınız.' : 'Lehtar adını yazınız.';
  if (f.mulkiyet !== 'Finansal kiralama (leasing)' && f.malikDegil && !String(f.malikAdi ?? '').trim()) return 'Yat belgesinde malik olarak yazılı kişinin adını yazınız.'; // YG-103
  if (f.faturaBilgisi != null && (typeof f.faturaBilgisi !== 'string' || f.faturaBilgisi.length > 500)) return 'Fatura bilgileri en çok 500 karakter olabilir.'; // YG-476
  return null;
}
onayFormKaydet('Mülkiyet Beyanı', async (_db, _t, f) => mulkiyetFormHatasi(f));
onaySonucKaydet('ONY-11', async (c, t, karar, k) => {
  if (karar === 'Onaylandı') await mulkiyetBeyaniUygula(c, t.dosya_ref, k.form, k.zaman, t.alici_kullanici_ref, t.alici_kullanici_ref);
});
/**
 * YG-476: ONY-11 beyanının sonucu. SDL-K7 (CEO 31.12.2026): ihbar formunda verilen beyan dosya açılınca aynı işlevle uygulanır. beyanEden yat sahibinin portal hesabıdır;
 * LGM ihbar formunda telefonla alınan beyanda boştur ve aktör kaydı alan LGM personelidir.
 */
export async function mulkiyetBeyaniUygula(c: PoolClient, dosya: string, f: any, zaman: Date, beyanEden: string | null, aktor: string | null): Promise<void> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const t = { dosya_ref: dosya, alici_kullanici_ref: beyanEden };
  const yat = (await c.query(`SELECT d.yat_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya d WHERE d.kimlik = $1`, [t.dosya_ref])).rows[0];
  await yatKayitGuncelle(c, { kimlik: esit(yat.yat_ref) }, { mulkiyet_turu: f.mulkiyet, takyidat: f.takyidat, lehtar_adi: f.lehtar?.trim() || null, beyan_zamani: zaman, beyan_eden_ref: t.alici_kullanici_ref, fatura_bilgisi_beyani: koru(String(f.faturaBilgisi ?? '').trim() || null), guncelleme_zamani: SIMDI }); // YG-476: fatura bilgileri aynı beyanda
  await izYaz(c, { aktor, eylem: 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı' /* TKY-Ö2: işlem geçmişinde görünür; eski kayıtlar eski adla kalır */, nesneTuru: 'Yat', nesneKimligi: yat.yat_ref, yeni: { mulkiyet: f.mulkiyet, takyidat: f.takyidat }, sonuc: 'Başarılı' });
  // YG-1446: lehtar beyan edilmiş ve muvafakat yoksa BLD-07 ile muvafakat belgesi istenir.
  if (await muvafakatKilidi(c, t.dosya_ref)) {
    const s = (await c.query(`SELECT d.yazisma_dili, d.vefat_isareti, y.yat_adi, x.telefon, x.eposta FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi x ON x.dosya_ref = d.kimlik AND x.taraf_rolu = 'Yat Sahibi' AND x.aktif WHERE d.kimlik = $1 LIMIT 1`, [t.dosya_ref])).rows[0];
    // T3-007: beyanda lehtar yazılmadıysa (Malik + Yok) yattaki kayıtlı lehtar adı kullanılır; f.lehtar tanımsızken hata vermez.
    const lehtarAd = f.lehtar?.trim() || (await c.query(`SELECT coalesce(y.lehtar_adi, x.unvan_ad_soyad) a FROM yat y LEFT JOIN taraf x ON x.kimlik = y.lehtar_ref WHERE y.kimlik = $1`, [yat.yat_ref])).rows[0]?.a || '—';
    if (s && !s.vefat_isareti && (s.telefon || s.eposta)) await yatTarafinaYaz(c, { olay: `bld07:${t.dosya_ref}`, kod: 'BLD-07', dil: dilKod(s.yazisma_dili), konu: `${yat.dosya_no} Muvafakat`, telefon: s.telefon, eposta: s.eposta, alanlar: { Yat: s.yat_adi, Yacht: s.yat_adi, Lehtar: lehtarAd, 'Loss payee': lehtarAd, 'Dosya No': yat.dosya_no } });
  }
  // YG-103, V-1117: leasingde beyan eden kiracıdır, malik (kiralayan) ayrı malik kaydıdır; malik ile kullanan farklıysa taraf yat belgesindeki malik olmalıdır.
  { const leasing = f.mulkiyet === 'Finansal kiralama (leasing)'; const kullanan = !leasing && Boolean(f.malikDegil);
    const malikAdi = leasing ? f.lehtar?.trim() : kullanan ? String(f.malikAdi).trim() : null;
    await yatKayitGuncelle(c, { kimlik: esit(yat.yat_ref) }, { beyan_eden_sifati: leasing ? 'Kiracı' : kullanan ? 'Kullanan' : 'Malik' });
    const ekleyen = t.alici_kullanici_ref ?? (await c.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0]?.r;
    if (malikAdi && ekleyen && !(await c.query(`SELECT 1 FROM yat_malik WHERE yat_ref = $1 AND lower(ad) = lower($2)`, [yat.yat_ref, malikAdi])).rowCount) await yatMalikKayitEkle(c, { yat_ref: yat.yat_ref, ad: malikAdi, ekleyen_ref: ekleyen }, []);
    // F5a-B8 (CEO 27.12.2026, A): "Taraf Yat Belgesindeki Malik Olmalı" kartı açılmaz; malik dosyada taraf değilse Dosya sayfasında tek satır yönlendirme görünür (yetkili_malik.ts malikYonlendirmeleri).
  }
  // YG-104: hacizli veya tedbirli yat Hukuk, Risk ve Uyum Direktörünün onayı olmadan taşınmaz; takyidat değerlendirmesi açılır.
  if (f.takyidat.some((x: string) => x === 'Haciz' || x.startsWith('İhtiyati'))) await kartAc(c, { tur: 'Takyidat Değerlendirmesi' /* teknik kart türü; başlık sade (TKY-Ö2) */, baslik: `${yat.dosya_no} · Haciz ve Tedbir Değerlendirmesi`, ozet: f.takyidat.join(', '), oncelik: 'Yüksek', kategori: 'islem', sahipRol: await rolId(c, 'Hukuk, Risk ve Uyum Direktörü'), nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref });
  // YG-1463: paylı yatta tek yetkili malik atama adımı. F5a-B8 (CEO 27.12.2026, A): "Yetkili Malik Atanacak" kartı açılmaz; yetkili malik seçilene kadar Dosya sayfasında tek satır yönlendirme görünür.
}

/** Dosya açılışında yat sahibine beyan ekranı açılır (YG-476); iletişim veya önceki beyan yoksa açılır. */
export async function beyanIste(c: Db, dosya: string, web: string, hazirlayan: string | null): Promise<boolean> {
  const r = (await c.query(`SELECT d.dosya_no, d.yazisma_dili, y.yat_adi, y.beyan_zamani, t.kimlik AS taraf, t.kisi_adi_soyadi, t.telefon, t.eposta, t.kullanici_ref FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (!r?.taraf || r.beyan_zamani || (!r.telefon && !r.eposta)) return false;
  if ((await c.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-11' AND durum = 'Bekliyor'`, [dosya])).rowCount) return false;
  await onayTalebiAc(c, { dosya, ony: 'ONY-11', dil: r.yazisma_dili === 'İngilizce' ? 'en' : 'tr', alanlar: { Yat: r.yat_adi, Yacht: r.yat_adi }, formTuru: 'Mülkiyet Beyanı', taraf: r.taraf, kullanici: r.kullanici_ref, aliciAd: r.kisi_adi_soyadi, telefon: r.telefon, eposta: r.eposta, hazirlayan /* TKY-Ö2: belge adı onaylı metnin başlığıdır (dile göre; eskiden sabit 'Mülkiyet ve Takyidat Beyanı') */, webAdresi: web });
  return true;
}

// YG-463, BLD-25: dosya açılınca yat sahibine izleme bağlantısı; ardından beyan ekranı (YG-476).
acilisKancasi(async (c, dosya, web, yapan) => {
  const r = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, t.telefon, t.eposta FROM dosya d JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (r?.telefon || r?.eposta) await yatTarafinaYaz(c, { olay: `bld25:${dosya}`, kod: 'BLD-25', dil: dilKod(r.yazisma_dili), konu: `${r.dosya_no} · ${dilKod(r.yazisma_dili) === 'en' ? 'Your File Has Been Opened' : 'Dosyanız Açıldı'}` /* K35 (U1-016) */, telefon: r.telefon, eposta: r.eposta, alanlar: { 'Dosya No': r.dosya_no, 'File No': r.dosya_no, 'bağlantı': web, link: web } });
  // YG-575: uygulama bağlantısı kurumsal WhatsApp hattından da aynı sabit şablonla (BLD-25, "kod sormaz" uyarısı) gider; gönderim kaydedilir.
  if (r?.telefon) { const { metinGetir } = await import('./metin.js'); const { whatsappKuyrugaAl } = await import('./bildirim.js');
    await whatsappKuyrugaAl(c, { olay: `bld25:${dosya}`, telefon: r.telefon, konu: 'BLD-25', metin: await metinGetir(c, 'BLD-25', dilKod(r.yazisma_dili), { 'Dosya No': r.dosya_no, 'File No': r.dosya_no, 'bağlantı': web, link: web }) }); }
  // SDL-K7 (CEO 31.12.2026): beyan ihbar formunda verildiyse dosyaya uygulanır, beyan_zamani dolar ve ayrı ONY-11 adımı açılmaz. Verilmediyse beyan bugünkü gibi ayrı istenir.
  const ib = (await c.query(`SELECT t.mulkiyet_beyani m FROM dosya d JOIN talep t ON t.kimlik = d.talep_ref WHERE d.kimlik = $1`, [dosya])).rows[0]?.m as { form: unknown; zaman: string; beyanEden: string | null; aktor: string | null } | null | undefined;
  if (ib?.form && !mulkiyetFormHatasi(ib.form)) await mulkiyetBeyaniUygula(c, dosya, ib.form, new Date(ib.zaman), ib.beyanEden, ib.aktor);
  await beyanIste(c, dosya, web, yapan);
});

/**
 * YG-1439: istenecek belge listesi sistemce oluşur. Genel: ruhsat/tonilato veya tescil belgesi; gerçek kişide kimlik, şirkette imza sirküleri ve vergi levhası; varsa olay fotoğrafları.
 * Yata özel: klaslıysa klas sertifikası; ihbarı yat sahibi dışında biri yaptıysa vekâletname veya Yetkili Temsilci Beyanı; lehtar varsa lehtar muvafakati.
 * Poliçe, ekspertiz raporu, ticari kullanım belgesi ve Transit Log istenmez (gönderilirse girilir). Sigortalı dosyada belge yerine yalnız hasar dosya no istenir.
 */
export async function belgeListesi(db: Pool | PoolClient, dosya: string) {
  const d = (await db.query(`SELECT d.musteri_turu, coalesce((SELECT k.sigorta_hasar_dosya_no FROM dosya_sigorta_kaydi k WHERE k.dosya_ref = d.kimlik AND k.sigorta_hasar_dosya_no IS NOT NULL LIMIT 1), (SELECT t.sigorta_hasar_dosya_no_beyan FROM talep t WHERE t.dosya_ref = d.kimlik LIMIT 1)) sigorta_hasar_dosya_no, y.klas_durumu, y.lehtar_adi, y.lehtar_ref, y.lehtar_muvafakati_ref, s.kisi_turu,
      (SELECT t.talep_sahibi_turu FROM talep t WHERE t.dosya_ref = d.kimlik ORDER BY t.olusturma_zamani LIMIT 1) ihbar_eden
    FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN taraf s ON s.kimlik = y.yat_sahibi_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!d) return [];
  const yuklu = (await db.query(`SELECT lower(coalesce(belge_turu, '') || ' ' || ad) a FROM belge WHERE bag_turu = 'Dosya' AND bag_kimligi::text = $1`, [dosya])).rows.map((r) => (r.a as string).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')); // BLT-1: İ/ı ve şapkalı harfler eşleşmeyi bozmaz
  const var_ = (...k: string[]) => yuklu.some((a) => k.some((x) => a.includes(x.normalize('NFKD').replace(/[\u0300-\u036f]/g, ''))));
  const tuzel = /tüzel|şirket/i.test(d.kisi_turu ?? '');
  const l: { belge: string; grup: 'Genel' | 'Yata Özel'; zorunlu: boolean; durum: string }[] = [];
  const ekle = (belge: string, grup: 'Genel' | 'Yata Özel', zorunlu: boolean, var__: boolean) => l.push({ belge, grup, zorunlu, durum: var__ ? 'Alındı' : zorunlu ? 'Eksik' : 'Varsa' });
  ekle('Ruhsat / Tonilato veya Tescil Belgesi', 'Genel', true, var_('ruhsat', 'tonilato', 'tescil'));
  if (tuzel) { ekle('İmza Sirküleri', 'Genel', true, var_('imza sirk')); ekle('Vergi Levhası', 'Genel', true, var_('vergi levha')); }
  else ekle('Kimlik', 'Genel', true, var_('kimlik', 'pasaport'));
  ekle('Olay Fotoğrafları', 'Genel', false, var_('fotoğraf', 'foto'));
  if (d.klas_durumu === 'Evet') ekle('Klas Sertifikası', 'Yata Özel', true, var_('klas'));
  if (d.ihbar_eden && !['Yat Sahibi', 'Sigorta Şirketi'].includes(d.ihbar_eden)) ekle('Vekâletname veya Yetkili Temsilci Beyanı', 'Yata Özel', true, var_('vekâlet', 'vekalet', 'yetkili temsilci'));
  if (d.lehtar_adi || d.lehtar_ref) l.push({ belge: 'Lehtar Muvafakati', grup: 'Yata Özel', zorunlu: true, durum: d.lehtar_muvafakati_ref ? 'Alındı' : 'Eksik' });
  if (d.musteri_turu === 'Sigorta Şirketi') l.push({ belge: 'Sigorta Hasar Dosya No', grup: 'Yata Özel', zorunlu: true, durum: d.sigorta_hasar_dosya_no ? 'Alındı' : 'Eksik' });
  return l;
}

export const RUHSAT_KIMLIK = 'Ruhsat ve Kimlik Belgelerini Yükle';
/** F2b: dosyanın eksik ruhsat ve kimlik belgeleri (belge listesinin Genel grubundaki zorunlu belgeler). */
export async function ruhsatKimlikEksikleri(db: Pool | PoolClient, dosya: string): Promise<string[]> {
  return (await belgeListesi(db, dosya)).filter((x) => x.grup === 'Genel' && x.zorunlu && x.durum === 'Eksik').map((x) => x.belge);
}
/**
 * F2b (CEO 26.12.2026) görevi RK2-A (CEO 26.12.2026) ile kart olmaktan çıktı: ruhsat veya kimlik eksikse kart AÇILMAZ; eksik belge dosya sayfasının üst bilgisinde
 * tek satır ("Eksik belge: …", tıklayınca Belgeler bölümü) ve onarım iş emri taslağındaki uyarıyla görünür. İşlev çağıranlar için yerinde kalır; kart açmaz.
 */
export async function ruhsatKimlikGorevi(_c: Pool | PoolClient, _dosya: string): Promise<void> {}
/**
 * RK2-A (CEO 26.12.2026): bekleyen tüm "Ruhsat ve Kimlik Belgelerini Yükle" kartları silinmez, "Yerine Geçti" durumuyla kapanır (gerekçe RK2-A, kart başına iz kaydı).
 * Kurulumda her çalıştırmada yürür (araclar/kurulum.ts kesifPlanEsitle); tekrar çalıştırılabilir. Kapanan kart sayısını döner.
 * AÇ-1'deki geriye dönük görev açma kaldırıldı; işlev adı kurulum çağrısıyla aynı kalır.
 */
export async function ruhsatKimlikGorevleriniEsitle(c: Pool | PoolClient): Promise<number> {
  const l = (await c.query(`SELECT kimlik, nesne_kimligi FROM is_karti WHERE tur = $1 AND durum IN ('Bekliyor', 'İade Edildi') ORDER BY olusturma_zamani`, [RUHSAT_KIMLIK])).rows;
  if (!l.length) return 0;
  const { kartlariKapat } = await import('./is_motoru.js');
  const n = await kartlariKapat(c, { kimlik: l.map((r) => r.kimlik as string), durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
  for (const r of l) await izYaz(c, { eylem: 'İş Kartı Yerine Geçti', nesneTuru: 'İş Kartı', nesneKimligi: r.kimlik, yeni: { tur: RUHSAT_KIMLIK, dosya: r.nesne_kimligi, durum: 'Yerine Geçti' }, gerekce: 'RK2-A (CEO 26.12.2026): ruhsat ve kimlik eksiği ayrı kart değil, dosya sayfasında tek satır yönlendirme', sonuc: 'Başarılı', kanal: 'Sistem' });
  return n;
}
/** F2b: dosyaya belge yüklenince ruhsat ve kimlik eksiği kalmadıysa görev kapanır. */
export async function ruhsatKimlikGoreviniKapat(c: Pool | PoolClient, dosya: string): Promise<void> {
  if (!(await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor'`, [RUHSAT_KIMLIK, dosya])).rowCount) return;
  if ((await ruhsatKimlikEksikleri(c, dosya)).length) return;
  await (await import('./is_motoru.js')).kartKapat(c, RUHSAT_KIMLIK, dosya);
}

export function portalYollari(s: FastifyInstance, b: Baglam) {
  s.get('/dosya/:id/belge-listesi', { preHandler: tamOturumGerekli(b) }, async (i, y) => { // YG-1439
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return belgeListesi(b.db, id);
  });
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const musteri = (g: string, y: FastifyReply) => (MUSTERI_GRUPLARI.includes(g) ? null : y.code(403).send({ hata: 'Bu sayfa yalnız yat sahibi ve yetkilisi için açıktır; anlayışınız için teşekkür ederiz.' }));

  // Y1: telefon → kod → bilgiler. Var olan numarada yanıt aynıdır; hesap açma son adımda reddedilir.
  /** DNT-9: oturumsuz SMS kodu isteği numara başına saatte 5, bağlantı adresi başına saatte 10 ile sınırlıdır; sınırlanmış adrese kod gönderilmez (SMS maliyeti ve rahatsız etme). */
  const smsSiniri = async (telefon: string, adres: string): Promise<string | null> => {
    if (await (await import('./guvenlik_izleme.js')).adresSinirli(b.db, adres)) return `Bu bağlantıdan işlem geçici olarak sınırlandırılmıştır; ${(await (await import('./sirket_bilgisi.js')).kurumsalHatMetni(b.db))} arayınız.`; // DSH-1
    const n = (await b.db.query(`SELECT count(*) FILTER (WHERE nesne_kimligi = $1)::int tel, count(*) FILTER (WHERE kaynak_adres = $2)::int adr FROM denetim_izi WHERE eylem = 'SMS Kodu İsteği' AND olay_zamani > now() - interval '1 hour' AND (nesne_kimligi = $1 OR kaynak_adres = $2)`, [ozet(telefon), adres])).rows[0];
    if (n.tel >= KURAL.smsKodNumaraSaatlik || n.adr >= KURAL.smsKodAdresSaatlik) return 'Çok fazla kod istendi; bir saat sonra yeniden deneyiniz.';
    await izYaz(b.db, { eylem: 'SMS Kodu İsteği', nesneTuru: 'Telefon', nesneKimligi: ozet(telefon), sonuc: 'Başarılı', adres });
    return null;
  };
  s.post('/kayit/kod', async (i, y) => {
    const { telefon } = (i.body ?? {}) as { telefon?: string };
    const n = kimlikNormalle(telefon ?? '');
    if (!n.telefon) return y.code(400).send({ hata: 'Cep telefonu numarasını başında ülke kodu olacak şekilde yazmanızı rica ederiz.' });
    const son = await b.db.query(`SELECT 1 FROM kayit_kodu WHERE telefon = $1 AND gonderim_zamani > now() - make_interval(secs => $2)`, [n.telefon, KURAL.smsYenidenGonderimSn]);
    if (son.rowCount) return y.code(429).send({ hata: 'Yeni kod için lütfen bir dakika bekleyiniz.' });
    { const h = await smsSiniri(n.telefon, i.ip); if (h) return y.code(429).send({ hata: h }); }
    if ((await b.db.query(`SELECT 1 FROM kayit_kodu WHERE telefon = $1 AND toplam_hatali >= 20 AND son_hata > now() - interval '24 hours'`, [n.telefon])).rowCount) return y.code(429).send({ hata: 'Bu numara için çok sayıda hatalı kod denendi; güvenliğiniz için 24 saat sonra yeniden denemenizi rica ederiz.' }); // DNT-165: kod yenileyerek sınırsız deneme önlendi
    const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await b.db.query(`INSERT INTO kayit_kodu VALUES ($1,$2, now() + make_interval(mins => $3), now(), 0) ON CONFLICT (telefon) DO UPDATE SET kod_ozeti = EXCLUDED.kod_ozeti, son_gecerlilik = EXCLUDED.son_gecerlilik, gonderim_zamani = now(), deneme = 0, toplam_hatali = CASE WHEN kayit_kodu.son_hata < now() - interval '24 hours' THEN 0 ELSE kayit_kodu.toplam_hatali END`, [n.telefon, ozet(n.telefon + kod), KURAL.smsKodGecerlilikDk]);
    // Yeni kayıtta e-posta henüz yoktur; SMS kesintisinde kurumsal hatta yönlendirilir (V-258, DSH-1).
    if (!(await (await import('./bildirim.js')).girisKoduGonder(b, n.telefon, null, `YATONET 360 doğrulama kodunuz: ${kod}. LGM kod sormaz; kodu kimseyle paylaşmayınız.`))) { const sb = await import('./sirket_bilgisi.js'); return y.code(503).send({ hata: `SMS şu anda gönderilemiyor. ${sb.cumleBasi(await sb.kurumsalHatMetni(b.db))} aramanızı rica ederiz.` }); } // DSH-1
    return { gonderildi: true };
  });

  s.post('/kayit/tamamla', async (i, y) => {
    const g = (i.body ?? {}) as { telefon?: string; kod?: string; ad?: string; eposta?: string; dil?: string; yetkili?: { rol?: string; sahipAd?: string; sahipTelefon?: string; sahipEposta?: string } };
    const n = kimlikNormalle(g.telefon ?? '');
    if (!n.telefon) return y.code(400).send({ hata: 'Telefon numarası doğrulanamadı; numarayı kontrol etmenizi rica ederiz.' });
    if (!g.ad?.trim()) return y.code(400).send({ hata: 'Lütfen ad soyad bilgisini yazınız.' });
    if (g.eposta && !epostaGecerli(g.eposta)) return y.code(400).send({ hata: 'E-posta adresini kontrol etmenizi rica ederiz.' });
    const st = g.yetkili ? kimlikNormalle(g.yetkili.sahipTelefon ?? '') : null; // YG-1561
    if (g.yetkili && (!['Yatın Kaptanı', 'Yat Sahibinin Yetkili Temsilcisi', 'Yat Yönetim Şirketi / İşletmeci', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Yat Brokeri', 'Diğer'].includes(g.yetkili.rol ?? '') || !g.yetkili.sahipAd?.trim() || !st?.telefon)) return y.code(400).send({ hata: 'Rolünüzü ve yat sahibinin adı ile telefonunu girmenizi rica ederiz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const dur = async (k: number, h: string) => { await c.query('ROLLBACK'); return y.code(k).send({ hata: h }); };
      const r = (await c.query(`SELECT * FROM kayit_kodu WHERE telefon = $1 FOR UPDATE`, [n.telefon])).rows[0];
      if (!r || new Date(r.son_gecerlilik) <= new Date() || r.deneme >= 5 || (r.toplam_hatali >= 20 && r.son_hata && +new Date(r.son_hata) > Date.now() - 86_400_000)) return dur(401, 'Doğrulama kodu hatalı veya süresi dolmuş.');
      if (ozet(n.telefon + String(g.kod ?? '')) !== r.kod_ozeti) { await c.query(`UPDATE kayit_kodu SET deneme = deneme + 1, toplam_hatali = toplam_hatali + 1, son_hata = now() WHERE telefon = $1`, [n.telefon]); await c.query('COMMIT'); return y.code(401).send({ hata: 'Doğrulama kodu eşleşmedi veya süresi doldu; yeni kod isteyerek tekrar denemenizi rica ederiz.' }); }
      if ((await c.query(`SELECT 1 FROM kullanici_hesabi WHERE cep_telefonu = $1`, [n.telefon])).rowCount) return dur(409, 'Bu numarayla hesabınız vardır; giriş yapınız.');
      if (g.eposta && (await c.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta COLLATE "C") = lower($1 COLLATE "C")`, [g.eposta])).rowCount) return dur(409, 'Bu e-postayla hesap vardır; giriş yapınız.');
      const h = { kimlik: await hesapOlustur(c, { hesap_turu: 'Müşteri/Kurum', kullanici_grubu: GRUP_YAT, ad_soyad: g.ad.trim(), kullanici_adi: n.telefon, e_posta: g.eposta?.trim() || null, cep_telefonu: n.telefon, dogrulama_yontemi: 'SMS kodu', tercih_dili: g.dil === 'en' ? 'İngilizce' : 'Türkçe' }) };
      await rolAta(c, h.kimlik, await rolId(c, 'Müşteri Portal Kullanıcısı'));
      await c.query(`DELETE FROM kayit_kodu WHERE telefon = $1`, [n.telefon]);
      if (g.yetkili) await yatYetkilisiKaydiKayitEkle(c, { kullanici_ref: h.kimlik, rol: g.yetkili.rol, sahip_ad: g.yetkili.sahipAd!.trim(), sahip_telefon: st!.telefon, sahip_eposta: g.yetkili.sahipEposta?.trim() || null }, []);
      // YG-463: ihbarda girilen numara hesabı açınca dosya kendiliğinden görünür.
      await tarafGuncelle(c, { telefon: n.telefon, kullanici_ref: null }, { kullanici_ref: h.kimlik });
      await dosyaTarafiGuncelle(c, { telefon: n.telefon, kullanici_ref: null, taraf_rolu: 'Yat Sahibi' }, { kullanici_ref: h.kimlik });
      await onayTalebiGuncelle(c, { telefon: n.telefon, alici_kullanici_ref: null, durum: 'Bekliyor' }, { alici_kullanici_ref: h.kimlik });
      const bel = rastgeleBelirtec();
      await oturumAc(c, { kullanici: h.kimlik, belirtecOzeti: ozet(bel), asama: 'Tamam', saat: KURAL.azamiOturumSaat, adres: i.ip.slice(0, 100) });
      await izYaz(c, { aktor: h.kimlik, eylem: 'Yat Sahibi Hesabı Açıldı', nesneTuru: 'Kullanıcı', nesneKimligi: h.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      if (g.yetkili) { // YG-1561, YY-M1: gönderim kaydı engellemez, gitmezse zaman boş kalır.
        try {
          const en = !st!.telefon!.startsWith('+90'); // YG-1896
          const rolEn: Record<string, string> = { 'Yatın Kaptanı': 'Captain of the Yacht', 'Yat Sahibinin Yetkili Temsilcisi': "Owner's Authorized Representative", 'Yat Yönetim Şirketi / İşletmeci': 'Yacht Management Company / Operator', 'Sigorta Brokeri': 'Insurance Broker', 'Sigorta Acentesi': 'Insurance Agent', 'Yat Brokeri': 'Yacht Broker', 'Diğer': 'Authorized Person' };
          await b.sms.gonder(st!.telefon!, await metinGetir(b.db, 'BLD-88', en ? 'en' : 'tr', en ? { 'Full Name': g.ad.trim(), Role: rolEn[g.yetkili.rol!]! } : { 'Ad Soyad': g.ad.trim(), Rol: g.yetkili.rol! }));
          await yatYetkilisiKaydiKayitGuncelle(b.db, { kullanici_ref: esit(h.kimlik) }, { sahip_bilgilendirme_zamani: SIMDI });
        } catch (e) { i.log.error(e); }
      }
      cerezYaz(y, b, bel);
      return { tamam: true };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-463: parolası olmayan yat sahibi telefon ve SMS koduyla girer. Yanıt hesabın varlığını açık etmez.
  s.post('/kimlik/telefon', async (i, y) => {
    const n = kimlikNormalle(String(((i.body ?? {}) as { telefon?: string }).telefon ?? ''));
    if (!n.telefon) return y.code(400).send({ hata: 'Cep telefonu numarasını başında ülke kodu olacak şekilde yazmanızı rica ederiz.' });
    { const s2 = await smsSiniri(n.telefon, i.ip); if (s2) return y.code(429).send({ hata: s2 }); }
    const h = (await b.db.query(`SELECT * FROM kullanici_hesabi WHERE cep_telefonu = $1 AND parola_ozeti IS NULL AND kullanici_grubu = $2 AND hesap_durumu = 'Aktif'`, [n.telefon, GRUP_YAT])).rows[0];
    if (!h) return { asama: 'kod', yontem: 'sms', kurulumGerekli: false, smsAcik: true, kanal: 'SMS' }; // DNT-9: kayıtlı olmayan numara aynı yanıtı alır (numaranın kayıtlı olup olmadığı anlaşılmaz)
    const bel = rastgeleBelirtec();
    const o = { kimlik: await oturumAc(b.db, { kullanici: h.kimlik, belirtecOzeti: ozet(bel), asama: 'Kod Bekliyor', dakika: KURAL.kodAsamasiDk, adres: i.ip.slice(0, 100) }) };
    cerezYaz(y, b, bel);
    const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await smsKoduEklePortal(b.db, [o.kimlik, ozet(o.kimlik + kod), KURAL.smsKodGecerlilikDk]);
    const ke = await import('./kod_eposta.js'); // KOD-2: yat sahibine e-posta en nazik hizmet diliyle
    const kanal = await (await import('./bildirim.js')).girisKoduGonder(b, n.telefon, h.e_posta, `YATONET 360 doğrulama kodunuz: ${kod}. LGM kod sormaz; kodu kimseyle paylaşmayınız.`, await ke.kodEpostasi(b.db, { kod, uslup: 'musteri', amac: 'giris', ad: h.ad_soyad, gecerlilikDk: KURAL.smsKodGecerlilikDk }));
    if (!kanal) { const sb = await import('./sirket_bilgisi.js'); return y.code(503).send({ hata: `SMS şu anda gönderilemiyor. ${sb.cumleBasi(await sb.kurumsalHatMetni(b.db))} aramanızı rica ederiz.` }); } // DSH-1
    return { asama: 'kod', yontem: 'sms', kurulumGerekli: false, smsAcik: true, kanal };
  });

  // YG-1449: muvafakati yat sahibi değil Dosya Sorumlusu girer; ONY-13 durumu yat sahibine görünür.
  s.post('/dosya/:id/muvafakat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { belge } = (i.body ?? {}) as { belge?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return y.code(404).send({ hata: 'Dosya bulunamadı veya erişim yetkiniz yok.' });
    if (!belge || !UUID.test(belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [belge, id])).rowCount) return y.code(400).send({ hata: 'Muvafakat belgesini dosyaya yükleyip seçmenizi rica ederiz.' });
    if (await (await import('./belge_kural.js')).bilgiBelgesiMi(b.db, belge)) return y.code(409).send({ hata: (await import('./belge_kural.js')).BILGI_HATA }); // YG-622
    // YG-214: muvafakat kilidini yalnız dosyanın Dosya Sorumlusu açar.
    if (!(await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND dosya_sorumlusu_ref = $2`, [id, o.kullanici])).rowCount) return y.code(403).send({ hata: 'Lehtar muvafakatini dosyanın Dosya Sorumlusu girer.' });
    await yatGuncelleLehtarMuvafakatiRef(b.db, [id, belge]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Lehtar Muvafakati Girildi', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  const kart = async (d: Record<string, any>, kim?: string) => {
    const bek = (await b.db.query(`SELECT neden FROM beklemede_isareti WHERE dosya_ref = $1 AND kaldirilma_zamani IS NULL`, [d.kimlik])).rows.map((r) => r.neden as string);
    const durum = musteriDurumu(d as never, await musteriGostergeleri(b.db, d.kimlik, bek)); // YG-1564
    // YG-1565: sonraki adım; yat sahibinden beklenen iş varsa o, yoksa LGM tarafındaki adım.
    const onayRow = (await b.db.query(`SELECT kimlik FROM onay_talebi WHERE dosya_ref = $1 AND alici_kullanici_ref = $2 AND durum = 'Bekliyor' AND son_gecerlilik > now() ORDER BY olusturma_zamani LIMIT 1`, [d.kimlik, kim ?? null])).rows[0]; const onayBek = onayRow ? 1 : 0; // U2-005 (K37): bekleyen onay kimliği Sıradaki Adım düğmesi için
    const mesajBek = (await b.db.query(`SELECT 1 FROM dosya_yazismasi WHERE dosya_ref = $1 AND dis_taraf_ref = $2 AND lgm AND okunma_zamani IS NULL LIMIT 1`, [d.kimlik, kim ?? null])).rowCount;
    const sonrakiAdim = durum.renk === 'gri' ? 'Dosyanız tamamlanmıştır; dilerseniz garanti talebinizi dosyanın içinden iletebilirsiniz.' : onayBek ? 'Onayınızı bekleyen belge bulunmaktadır.' : mesajBek ? 'Dosya Sorumlunuzdan yanıtlanmamış mesajınız bulunmaktadır.' : bek.length ? 'Beklenen bilgi veya belge için Dosya Sorumlunuz sizinle iletişime geçecektir.'
      // EKSD-3 (CEO 22.12.2026): sonraki adım dosyanın durumuna göre yazılır; Teslime Hazır dosyada yat sahibinin yapacağı iş söylenir.
      : durum.ad === 'Teslime Hazır' ? 'Yatınız teslime hazırdır; teslim randevunuzu Dosya Sorumlunuzla belirleyip teslim süresi içinde yatınızı teslim almanızı rica ederiz.'
      : durum.ad === 'Talebiniz Alındı' ? 'Talebiniz inceleniyor; keşif için Dosya Sorumlunuz sizinle iletişime geçecektir.'
      : durum.ad === 'Keşif Planlandı' ? 'Keşif planlanmıştır; keşif günü ve saati için Dosya Sorumlunuz sizinle iletişime geçecektir.'
      : durum.ad === 'Teklif Hazırlanıyor' ? 'Teklifiniz hazırlanıyor; hazır olduğunda onayınız için size bildirim göndereceğiz.'
      : durum.ad === 'Onay Bekleniyor' ? 'Teklifiniz onayınıza sunulmuştur; ana sayfadaki Sıradaki İşiniz bölümünden inceleyebilirsiniz.'
      : durum.ad === 'Planlama Başladı' ? 'Onarım planlanıyor; çalışma başladığında size bilgi vereceğiz.'
      : durum.ad === 'Onarıma Devam Ediliyor' ? 'Onarım sürüyor; ilerleme fotoğrafları ve raporu dosyanızda güncellenmektedir.'
      : durum.ad === 'Test ve Kontrol Aşamasında' ? 'Onarım tamamlandı; son test ve kontroller yapılıyor. Teslim için sizinle iletişime geçeceğiz.'
      : durum.ad === 'Yasal Bekleme Süresinde' ? 'Yasal bekleme süresi dolduğunda çalışmaya başlanacaktır.'
      : durum.ad === 'Açık İş Devam Ediyor' ? 'Yatınız teslim edildi; dosyada kalan iş tamamlanıyor.'
      : durum.ad === 'Ek Bulgu – İş Durduruldu' ? 'Çalışma sırasında ek bir bulgu tespit edildi; Dosya Sorumlunuz sizi bilgilendirecektir.'
      : 'Dosyanızda çalışmamız sürmektedir.';
    // K27 (CEO 01.01.2027): ana ekrandaki Sıradaki İşiniz listesine dosyada yat sahibinden beklenen iş (onay dışı) nazik cümleyle gelir.
    const sizdenBeklenen = durum.renk === 'gri' ? null : mesajBek ? 'Dosya Sorumlunuzun mesajını okumanızı rica ederiz.' : durum.ad === 'Teslime Hazır' ? 'teslim randevunuzu belirleyip yatınızı teslim almanızı rica ederiz.' : null;
    return { kimlik: d.kimlik, dosyaNo: d.dosya_no, yat: d.yat_adi, durum: durum.ad, renk: durum.renk, ilerleme: Number(d.ilerleme_yuzdesi), acilis: d.acilis_tarihi, dosyaSorumlusu: d.dosya_sorumlusu ?? null, sonrakiAdim, sizdenBeklenen, bekleyenOnay: durum.renk === 'gri' ? null : (onayRow?.kimlik ?? null) };
  };

  // YG-1565: Onayınızı Bekleyenler, Dosyalarım. YG-459: firma, maliyet ve iç yazışma yoktur.
  // YG-1374: yat sahibi, temsilci ve kurumsal kullanıcı yalnız kendi dosyalarında dosya no ve yat adıyla arar.
  s.get('/portal/ara', oturumlu, async (i) => {
    const q = String((i.query as { q?: string }).q ?? '').trim(); if (q.length < 2) return [];
    return (await b.db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE (${benimDosyalarim}) AND (tr_norm(d.dosya_no) LIKE '%' || tr_norm($2) || '%' OR tr_norm(y.yat_adi) LIKE '%' || tr_norm($2) || '%') ORDER BY d.acilis_tarihi DESC LIMIT 30`, [i.oturum!.kullanici, q])).rows;
  });
  // K35: yat sahibinin kayıtlı yatları; ihbar formunda "Yatımı Seç" ile yat adı, son bilinen yer, sigorta ve mülkiyet beyanı dolu gelir (kullanıcı değiştirebilir).
  s.get('/portal/yatlarim', oturumlu, async (i) => {
    if (i.oturum!.grup === 'LGM İç Rolü') return [];
    return (await b.db.query(`SELECT y.kimlik, y.yat_adi, y.mulkiyet_turu, y.takyidat, y.lehtar_adi, t.konum, t.sigortaci, t.ihtiyac
      FROM yat y JOIN taraf s ON s.kimlik = y.yat_sahibi_ref AND s.kullanici_ref = $1
      LEFT JOIN LATERAL (SELECT coalesce(x.yat_mevcut_konumu, d.konum) konum, x.sigortaci_beyan sigortaci, x.ihtiyac_tanimi ihtiyac FROM talep x LEFT JOIN dosya d ON d.talep_ref = x.kimlik WHERE x.yat_ref = y.kimlik ORDER BY x.olusturma_zamani DESC LIMIT 1) t ON true
      ORDER BY y.yat_adi LIMIT 50`, [i.oturum!.kullanici])).rows.map((r) => ({ kimlik: r.kimlik, ad: r.yat_adi, konum: r.konum ?? null,
        sigorta: r.sigortaci ? "Türkiye'de Sigortalı" : (/Sigorta Durumu: ([^·]+)/.exec(String(r.ihtiyac ?? ''))?.[1]?.trim() ?? null), sigortaci: r.sigortaci ?? null,
        beyan: r.mulkiyet_turu ? { mulkiyet: r.mulkiyet_turu, takyidat: r.takyidat ?? [], lehtar: r.lehtar_adi ?? '' } : null }));
  });
  s.get('/portal/ana', oturumlu, async (i, y) => {
    const o = i.oturum!; const red = musteri(o.grup, y); if (red) return red;
    const dosyalar = (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.statu, d.asama, d.ilerleme_yuzdesi, d.acilis_tarihi, y.yat_adi, h.ad_soyad AS dosya_sorumlusu FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE d.birlestirilen_ana_dosya_ref IS NULL AND (${benimDosyalarim}) ORDER BY d.statu = 'Kapalı', d.acilis_tarihi DESC`, [o.kullanici])).rows;
    const talepler = (await b.db.query(`SELECT t.kimlik, t.talep_no, t.statu, t.kayda_gecis_zamani, y.yat_adi FROM talep t JOIN yat y ON y.kimlik = t.yat_ref WHERE t.olusturan_ref = $1 AND t.dosya_ref IS NULL AND t.statu NOT IN ('Birleştirildi', 'Kapsam Dışı / Yönlendirme') ORDER BY t.kayda_gecis_zamani DESC`, [o.kullanici])).rows;
    const yetkili = (await b.db.query(`SELECT rol, sahip_ad, belge_durumu, ust_limit_eur, bitis_tarihi::text, odeme_yetkisi FROM yat_yetkilisi_kaydi WHERE kullanici_ref = $1`, [o.kullanici])).rows[0] ?? null; // YG-1566
    const onaylar = (await b.db.query(`SELECT t.kimlik, t.ony_kod, t.baslik, t.belge_adi, t.son_gecerlilik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM onay_talebi t LEFT JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.alici_kullanici_ref = $1 AND t.durum = 'Bekliyor' AND t.son_gecerlilik > now() AND (t.alici_taraf_ref IS NULL OR EXISTS (SELECT 1 FROM dosya_tarafi x WHERE x.kimlik = t.alici_taraf_ref AND x.aktif)) ORDER BY t.olusturma_zamani DESC`, [o.kullanici])).rows;
    if (yetkili?.belge_durumu === 'Geçerli') { const var0 = new Set(onaylar.map((x) => x.kimlik)); for (const x of await (await import('./yetki_ek.js')).yetkiliOnaylari(b.db, o.kullanici)) if (!var0.has(x.kimlik)) onaylar.push(x); } // YG-1566
    const limitAsan = yetkili?.belge_durumu === 'Geçerli' ? await (await import('./yetki_ek.js')).yetkiliLimitAsanlar(b.db, o.kullanici) : []; // YG-1449
    // EKSD-6 (CEO 22.12.2026): Kullanıcılarım menüsü yalnız kurum yetkilisinde görünür (kurum bağı olmayan veya yetkili olmayan kurumsal kullanıcıda çıkmaz).
    const kurumYetkilisi = o.grup === 'Kurumsal Müşteri' && Boolean((await (await import('./kurumsal.js')).kurumsalKullanici(b.db, o.kullanici))?.yetkili);
    return { yetkili, kurumYetkilisi, onaylar, limitAsan, dosyalar: await Promise.all(dosyalar.map((x) => kart(x, o.kullanici))), talepler: talepler.map((t) => ({ kimlik: t.kimlik, dosyaNo: t.talep_no, yat: t.yat_adi, durum: 'Talebiniz Alındı', renk: 'yeşil', zaman: t.kayda_gecis_zamani })) };
  });

  // YG-460: RP-RAP-001 İlerleme Raporu (PDF) yat sahibinin kendi dosyası için.
  s.get('/portal/dosya/:id/ilerleme-raporu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const red = musteri(o.grup, y); if (red) return red;
    if (!UUID.test(id) || !(await b.db.query(`SELECT 1 FROM dosya d WHERE d.kimlik = $2 AND (${benimDosyalarim})`, [o.kullanici, id])).rowCount) return y.code(404).send({ hata: 'Dosya bulunamadı; dosya bilgisini kontrol etmenizi rica ederiz.' });
    const r = await (await import('./ilerleme_rapor.js')).ilerlemeRaporuPdf(b.db, id); if (!r) return y.code(404).send({ hata: 'Dosya bulunamadı; dosya bilgisini kontrol etmenizi rica ederiz.' });
    return y.header('content-type', 'application/pdf').header('content-disposition', `attachment; filename="${r.dosyaAdi}"`).header('x-content-type-options', 'nosniff').send(r.pdf);
  });
  // YG-1566, YG-1565: Belgelerim; kullanıcının (yetkilide yetki kapsamındaki) dosyalarının yürürlükteki belgeleri, Kritik sınıf hariç.
  s.get('/portal/belgelerim', oturumlu, async (i) => disaAcik(i.oturum!.grup, i.oturum!.kullanici, (await b.db.query(`SELECT e.kimlik, e.ad, s.surum_no, d.dosya_no, y.yat_adi, e.olusturma_zamani, e.belge_turu, e.bilgi_sinifi, e.olusturan_ref, ${musteriTarafim} AS musteri_tarafi FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik JOIN dosya d ON d.kimlik::text = e.bag_kimligi JOIN yat y ON y.kimlik = d.yat_ref
      WHERE ${BELGE_KOSUL} AND d.birlestirilen_ana_dosya_ref IS NULL AND (${benimDosyalarim}) ORDER BY e.olusturma_zamani DESC LIMIT 200`, [i.oturum!.kullanici])).rows));
  s.get('/portal/dosya/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const red = musteri(o.grup, y); if (red) return red;
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Dosya bulunamadı; dosya bilgisini kontrol etmenizi rica ederiz.' });
    const d = (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.statu, d.asama, d.ilerleme_yuzdesi, d.acilis_tarihi, d.tahmini_teslim_tarihi::text, y.yat_adi, h.ad_soyad AS dosya_sorumlusu FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE d.kimlik = $2 AND (${benimDosyalarim})`, [o.kullanici, id])).rows[0];
    if (!d) return y.code(404).send({ hata: 'Dosya bulunamadı; dosya bilgisini kontrol etmenizi rica ederiz.' });
    const belgeler = disaAcik(o.grup, o.kullanici, (await b.db.query(`SELECT e.kimlik, e.ad, s.surum_no, e.olusturma_zamani, e.belge_turu, e.bilgi_sinifi, e.olusturan_ref, ${musteriTarafim} AS musteri_tarafi FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik JOIN dosya d ON d.kimlik::text = e.bag_kimligi WHERE ${BELGE_KOSUL} AND e.bag_kimligi = $2 ORDER BY e.olusturma_zamani DESC`, [o.kullanici, id])).rows); // DNT-39, DNT-Ö8
    // DNT-Ö8: teklif ve fatura kayıtları da müşteri belgesidir; Kaptan, İşletmeci ve Yat Yönetim Şirketi görmez.
    const musteriTarafi = Boolean((await b.db.query(`SELECT ${musteriTarafim} AS m FROM dosya d WHERE d.kimlik = $2`, [o.kullanici, id])).rows[0]?.m);
    const kurtarma = (await b.db.query(`SELECT k.hizmet_turu, k.baslama_zamani, CASE WHEN k.saglayici_aciklama_onayi THEN u.ticari_unvan END AS saglayici FROM kurtarma_operasyonu k JOIN kurulus u ON u.kimlik = k.saglayici_ref WHERE k.dosya_ref = $1`, [d.kimlik])).rows; // YG-486
    // YG-206: teklif yat sahibinden saklanmaz, salt okunur; firma ve maliyet bilgisi yoktur.
    const teklifler = (await b.db.query(`SELECT f.kimlik, f.teklif_no, f.surum_no, f.teklif_turu, f.teklif_muhatabi, f.statu, f.karar, f.genel_toplam_eur, f.bildirilen_sure_gun FROM fiyat_teklifi f WHERE f.dosya_ref = $1 AND f.statu IN ('Gönderildi', 'Karar') AND $2 ORDER BY f.olusturma_zamani`, [d.kimlik, musteriTarafi])).rows;
    const kalemler = (await b.db.query(`SELECT teklif_ref, sira_no, aciklama, miktar, birim, tutar_eur, onay_durumu FROM fiyat_teklifi_kalemi WHERE teklif_ref = ANY($1::uuid[]) ORDER BY sira_no`, [teklifler.map((x) => x.kimlik)])).rows;
    // YG-458: fatura bilgisi; belgeyi muhasebe iletir, burada yalnız kayıt görünür.
    const faturalar = (await b.db.query(`SELECT kimlik, fatura_no, fatura_tarihi::text, toplam_eur, toplam_tl, durum FROM musteri_faturasi WHERE dosya_ref = $1 AND fatura_no IS NOT NULL AND muhatap <> 'Sigorta Şirketi' AND $2 ORDER BY fatura_tarihi`, [d.kimlik, musteriTarafi])).rows;
    // YG-481, K28: teslime hazır uyarısı (kalan gün ve barınma gideri) yalnız dosya Aktif ve Teslim aşamasındayken döner; aşama geri alındıysa (ör. BLG-3) eski hazır bildirimi durum ve sıradaki adımla çelişmesin diye gösterilmez.
    // Y-12 (K38): yat teslim edildiyse (onaylı, onaysız, ıslak imzalı ya da kurumsal e-postayla) "teslime hazır / barınma gideri" hatırlatması gösterilmez.
    const teslimEdildi = Boolean((await b.db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [d.kimlik])).rowCount);
    const teslim = d.statu === 'Aktif' && d.asama === 'Teslim' && !teslimEdildi ? (await b.db.query(`SELECT teslime_hazir_zamani, teslim_son_tarihi::text, GREATEST(teslim_son_tarihi - current_date, 0) AS kalan_gun FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0] ?? null : null;
    // YG-1450: düğme yalnız süresi içinde ve bireysel kayıtta görünür.
    const cayma = Boolean((await b.db.query(`SELECT 1 FROM on_bilgilendirme_cayma_kaydi WHERE dosya_ref = $1 AND cayma_zamani IS NULL AND cayma_bitis > now() LIMIT 1`, [id])).rowCount);
    const fotograflar = (await b.db.query(`SELECT kimlik, aciklama, onay_zamani FROM portal_ilerleme_fotografi WHERE dosya_ref = $1 AND kaldirma_zamani IS NULL ORDER BY onay_zamani`, [d.kimlik])).rows; // YG-458
    // YG-055: yat sahibi yalnız onaylanmış kapsamın özetini görür (fiyat ve iç notlar olmadan).
    const kapsamOzeti = (await b.db.query(`SELECT s.satir_kodu, s.aciklama, s.miktar, s.birim FROM kapsam_satiri s WHERE s.cetvel_ref = (SELECT c.kimlik FROM kapsam_cetveli c WHERE c.dosya_ref = $1 AND c.durum = 'Onaylı' ORDER BY c.surum DESC LIMIT 1) ORDER BY s.satir_kodu`, [d.kimlik])).rows;
    // YG-477: yat sahibi kendi yatının mülkiyet türünü, takyidatını ve lehtarını görür.
    const mulkiyet = (await b.db.query(`SELECT y.mulkiyet_turu, y.takyidat, coalesce(y.lehtar_adi, (SELECT unvan_ad_soyad FROM taraf WHERE kimlik = y.lehtar_ref)) lehtar FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref WHERE x.kimlik = $1`, [d.kimlik])).rows[0] ?? null;
    for (const x of teklifler) if (x.karar === 'Süre Dolumu Kabulü') x.karar = null; // SGT-1: sigorta onayı olarak gösterilmez
    // YG-1449: lehtar varsa muvafakat durumu onaylı ONY-12 / ONY-13 metniyle gösterilir.
    let muvafakat: { baslik: string; metin: string } | null = null;
    { const mv = (await b.db.query(`SELECT coalesce(y.lehtar_adi, (SELECT unvan_ad_soyad FROM taraf WHERE kimlik = y.lehtar_ref)) lehtar, y.lehtar_muvafakati_ref, (SELECT olusturma_zamani FROM belge WHERE kimlik = y.lehtar_muvafakati_ref) z, x.yazisma_dili FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref WHERE x.kimlik = $1`, [d.kimlik])).rows[0];
      if (mv?.lehtar) { const dil = dilKod(mv.yazisma_dili); const s = (await b.db.query(`SELECT baslik, metin FROM sablon_metni WHERE kod = $1 AND dil = $2 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [mv.lehtar_muvafakati_ref ? 'ONY-13' : 'ONY-12', dil])).rows[0];
        const { doldur, gunAy } = await import('./metin.js'); const tarih = mv.z ? gunAy(mv.z) : '';
        if (s) muvafakat = { baslik: s.baslik, metin: doldur(s.metin, { Lehtar: mv.lehtar, 'Loss payee': mv.lehtar, tarih, date: tarih }) }; } }
    return { ...(await kart(d, o.kullanici)), mulkiyet, muvafakat, cayma, belgeler, fotograflar, kapsamOzeti, kurtarma, faturalar, teslim, beklemeNotu: await beklemeNotu(b.db, d.kimlik), teklifler: teklifler.map((x) => ({ ...x, kalemler: kalemler.filter((k) => k.teklif_ref === x.kimlik) })) };
  });

  // Portal kullanıcısının bekleyen onayı: bağlantıyı kaybetse de hesabından açar (YG-465).
  s.post('/portal/onay/:id/ac', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Onay kaydı bulunamadı; bağlantıyı kontrol etmenizi rica ederiz.' });
    // P-2 (KLC-1): kullanıcının kendi onayı tamamlanmışsa (geri tuşu, F5, eski bildirim) hata değil durum döner; ekran nazik "Onayınız alınmıştır" görünümünü gösterir.
    const biten = (await b.db.query(`SELECT durum FROM onay_talebi WHERE kimlik = $1 AND alici_kullanici_ref = $2 AND durum <> 'Bekliyor'`, [id, o.kullanici])).rows[0];
    if (biten) return { tamamlandi: true, durum: biten.durum as string };
    await (await import('./yetki_ek.js')).yetkiliyeDevret(b.db, id, o.kullanici); // YG-1031, YG-1070: kapsam, limit, süre içindeyse kod yetkiliye gider.
    const ot = (await b.db.query(`SELECT tutar_eur FROM onay_talebi WHERE kimlik = $1 AND alici_kullanici_ref = $2`, [id, o.kullanici])).rows[0];
    if (ot) { const oe = await onayEngeli(b.db, o.kullanici, ot.tutar_eur === null ? null : Number(ot.tutar_eur)); if (oe) { if (ot.tutar_eur !== null && /sınırınızın üzerinde/.test(oe)) return y.code(403).send({ hata: await (await import('./kalan.js')).limitYonlendir(b.db, id, o.kullanici, Number(ot.tutar_eur)) }); return y.code(403).send({ hata: oe }); } }
    const bel = rastgeleBelirtec();
    const r = await onayTalebiGuncelle(b.db, { kimlik: id, alici_kullanici_ref: o.kullanici, durum: 'Bekliyor' }, { portal_belirtec_ozeti: ozet(bel) }, ['kimlik']);
    if (!r.rowCount) return y.code(404).send({ hata: 'Onay kaydı bulunamadı; bağlantıyı kontrol etmenizi rica ederiz.' });
    return { belirtec: bel };
  });

  // YG-011, YG-1553, YG-1562: portal kısa formu; hasar içerikli talep Operasyona düşer. YG-485: aydınlatma ilk girişte onaylandı.
  // OND-12 (29.12.2026): dosya açılmadan önceki bildirimin ayrıntısı (özet, yer, fotoğraflar); fotoğraf ekleme 5 sınırıyla belge yükleme ucundan yapılır.
  // "Bildirimden Vazgeç" talebin durumunu kendisi değiştirmez: talebi işleyen kişiye (talebi alan) gerekçeli kart açılır, kapsam dışı kararını LGM verir.
  const talebim = async (id: string, k: string) => (UUID.test(id) ? (await b.db.query(`SELECT t.kimlik, t.talep_no, t.statu, t.ihtiyac_tanimi, t.yat_mevcut_konumu, t.talebi_alan_ref, t.kayda_gecis_zamani, y.yat_adi FROM talep t JOIN yat y ON y.kimlik = t.yat_ref WHERE t.kimlik = $1 AND t.olusturan_ref = $2 AND t.dosya_ref IS NULL`, [id, k])).rows[0] : undefined);
  s.get('/portal/talep/:id', oturumlu, async (i, y) => {
    const t = await talebim((i.params as { id: string }).id, i.oturum!.kullanici); if (!t) return y.code(404).send({ hata: 'Kayıt bulunamadı.' });
    const fotolar = (await b.db.query(`SELECT ad FROM belge WHERE bag_turu = 'Talep' AND bag_kimligi = $1 ORDER BY olusturma_zamani`, [t.kimlik])).rows.map((x) => x.ad as string);
    const vazgecildi = Boolean((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Bildirimden Vazgeçildi' AND nesne_kimligi = $1`, [t.kimlik])).rowCount);
    return { talepNo: t.talep_no, yat: t.yat_adi, ozet: t.ihtiyac_tanimi, konum: t.yat_mevcut_konumu, zaman: t.kayda_gecis_zamani, fotolar, fotoEklenebilir: Math.max(0, 5 - fotolar.length), vazgecildi };
  });
  s.post('/portal/talep/:id/vazgec', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await talebim((i.params as { id: string }).id, o.kullanici); if (!t) return y.code(404).send({ hata: 'Kayıt bulunamadı.' });
    const neden = ((i.body ?? {}) as { neden?: string }).neden?.trim() ?? '';
    if (neden.length < 3) return y.code(400).send({ hata: 'Vazgeçme nedeninizi kısaca yazmanızı rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Bildirimden Vazgeçildi' AND nesne_kimligi = $1`, [t.kimlik])).rowCount) return y.code(409).send({ hata: 'Vazgeçme bildiriminiz daha önce alınmıştır; teşekkür ederiz.' });
    await kartAc(b.db, { tur: 'Bildirimden Vazgeçildi', kategori: 'gorev', baslik: `${t.talep_no} · Bildirimden Vazgeçildi`, ozet: `${t.yat_adi} · Neden: ${neden.slice(0, 200)} · Talebi Kapsam Dışı / Yönlendirme olarak kapatınız.`, sahipKullanici: t.talebi_alan_ref, nesneTuru: 'Talep', nesneKimligi: t.kimlik });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bildirimden Vazgeçildi', nesneTuru: 'Talep', nesneKimligi: t.kimlik, gerekce: neden, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/portal/ihbar', oturumlu, async (i, y) => {
    const o = i.oturum!; const red = musteri(o.grup, y); if (red) return red;
    const ke = await talepEngeli(b.db, o.kullanici); if (ke) return y.code(403).send({ hata: ke });
    const g = (i.body ?? {}) as { yatAdi?: string; konum?: string; ozet?: string; sigorta?: string; sigortaci?: string; hasarNo?: string; tur?: 'Hasar' | 'Talep'; beyan?: Record<string, unknown> };
    if (!g.yatAdi?.trim()) return y.code(400).send({ hata: 'Lütfen yatın adını yazınız.' });
    if (!g.konum?.trim()) return y.code(400).send({ hata: 'Lütfen yatın bulunduğu yeri yazınız.' });
    if (!g.ozet?.trim()) return y.code(400).send({ hata: 'Lütfen olayı kısaca anlatınız.' });
    // T3-039: makul uzunluk sınırları (taşma ve kötüye kullanım önlenir).
    if (g.yatAdi.trim().length > 100) return y.code(400).send({ hata: 'Yatın adı en çok 100 karakter olabilir; kısaltmanızı rica ederiz.' });
    if (g.konum.trim().length > 300) return y.code(400).send({ hata: 'Yatın bulunduğu yer en çok 300 karakter olabilir; kısaltmanızı rica ederiz.' });
    if (g.ozet.trim().length > 2000) return y.code(400).send({ hata: 'Olay özeti en çok 2000 karakter olabilir; kısaltmanızı rica ederiz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // T3-005: aynı kullanıcının aynı yat ve özetle 10 dakika içindeki ikinci gönderimi yeni talep açmaz; var olan talep döner (yeniden deneme, çift basış).
      await c.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`portal-ihbar:${o.kullanici}`]);
      // K35-Y2: yat adı farklıysa aynı özet yeni talep açar (başka yat); aynı yat ve özet eski talebi gösterir.
      const tekrar = (await c.query(`SELECT t.kimlik, t.talep_no FROM talep t LEFT JOIN yat y ON y.kimlik = t.yat_ref WHERE t.olusturan_ref = $1 AND t.bildirim_kanali = 'Portal' AND t.olusturma_zamani > now() - interval '10 minutes' AND left(t.ihtiyac_tanimi, length($2)) = $2 AND (y.kimlik IS NULL OR lower(y.yat_adi) = lower($3)) ORDER BY t.olusturma_zamani DESC LIMIT 1`, [o.kullanici, g.ozet.trim(), g.yatAdi.trim()])).rows[0];
      if (tekrar) { await c.query('ROLLBACK'); return { kimlik: tekrar.kimlik, talepNo: tekrar.talep_no, tekrar: true }; }
      const h = (await c.query(`SELECT ad_soyad, cep_telefonu, e_posta, tercih_dili FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
      let sahip = (await c.query(`SELECT kimlik FROM taraf WHERE kullanici_ref = $1 LIMIT 1`, [o.kullanici])).rows[0];
      if (!sahip) sahip = await tarafOlustur(c, { taraf_no: await tarafNo(c), kisi_turu: 'Gerçek kişi', musteri_turu: 'Bireysel Müşteri', unvan_ad_soyad: h.ad_soyad, telefon: h.cep_telefonu, eposta: h.e_posta, taraf_rolleri: ['Yat Sahibi'], kullanici_ref: o.kullanici, olusturan_ref: o.kullanici });
      const yat = (await c.query(`SELECT kimlik FROM yat WHERE yat_sahibi_ref = $1 AND lower(yat_adi) = lower($2) LIMIT 1`, [sahip.kimlik, g.yatAdi.trim()])).rows[0];
      // YG-1553: mesai içinde Operasyon Müdürü kuyruğu; mesai dışında nöbetçi Dosya Sorumlusu (nöbetçi yoksa Operasyon Müdürü).
      const mesai = (await import('./bildirim.js')).mesaiIcinde(new Date());
      // DNT-20e: kart tek kişiye belirli sırayla düşer (Asıl sahip, vekil, ikiz görev sahibi, en erken atama); önizleme hesabı seçilmez (DNT-20a).
      const ilk = (!mesai ? await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu') : null) ?? (await rolBirSahibi(c, await rolId(c, 'Operasyon Müdürü'))) ?? o.kullanici;
      const r = await ihbarKaydet(c, {
        kanal: 'Portal', sahibiAdi: h.ad_soyad, sahibiTuru: 'Yat Sahibi', telefon: h.cep_telefonu ?? undefined, eposta: h.e_posta ?? undefined, konum: g.konum, yatDurumu: 'Beyan edilmedi', ihtiyac: `${g.ozet.trim()}${g.tur === 'Talep' ? ' · Bildirim Türü: Bakım veya Diğer Talep' : g.tur === 'Hasar' ? ' · Bildirim Türü: Hasar' : ''}${g.sigorta?.trim() ? ` · Sigorta Durumu: ${g.sigorta.trim().slice(0, 40)}` : ''}`, // EKS-4: tek formda seçilen tür açılışta görünür // DNT-135: yurt dışı sigorta veya sigortasız beyanı kaybolmaz; açılışta görünür
        yat: yat ? { yatId: yat.kimlik } : { adi: g.yatAdi, markaDiger: '', modelDiger: '' }, sigortaci: g.sigorta === 'Türkiye\'de Sigortalı' ? g.sigortaci : undefined, hasarNo: g.hasarNo, dil: h.tercih_dili, oncelik: 'Normal', cevaplar: {}, beyan: g.beyan && typeof g.beyan === 'object' ? g.beyan : undefined, // SDL-K7
      }, o.kullanici, { ilkSorumlu: ilk });
      if ('hata' in r) { await c.query('ROLLBACK'); return y.code(400).send({ hata: r.hata }); }
      if (!yat) await yatGuncelleYatSahibiRef(c, [sahip.kimlik, r.kimlik]);
      await ihbarAlindiGonder(c, r.kimlik, b.webAdresi);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Portal İhbarı', nesneTuru: 'Talep', nesneKimligi: r.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
      await c.query('COMMIT');
      return { kimlik: r.kimlik, talepNo: r.talepNo };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}


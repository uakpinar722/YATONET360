import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { belgeUret } from './belge_uret.js';
import { izYaz } from './denetim.js';
import { asamaKendiliginden, dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { aSinifiKalemi, asgariKabulSinifi, kaliteUzmaniAtamaGorevi } from './kalite.js';
import { gereklilikSatiriEkleKesif, kalitePlaniEkleKesif } from './kalite_arayuz.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { tutar } from './metin.js';
import { firmaFiyatKalemiKayitEkle } from './onay_arayuz.js';
import { R2 } from './para.js';
import { raporSonZamani } from './rapor.js';
import { firmaTeknikRaporuIncelendiKesif, firmaTeknikRaporuYazKesif, teknikRaporEkleKesif } from './rapor_arayuz.js';
import { altNumara, sureBitir, teklifSayaciBaslat } from './sure.js';
import { BEDEL, GMO_KALEMLERI, NITELIK, firmaAralikIsaretle, gmoMaliyet, parametre, teklifHazirligi, teklifOlustur, teklifOnayaEngeli, teklifOnayaGonder, teklifSatiri, yururlukSurumu, type IzBaglami } from './teklif.js';
import { KALEM_TURU, kalemTuruEsle, kalemTuruTuret, type KalemTuru } from './kalem_turu.js';
import { firmaFiyatTeklifiEkleFirma, firmaFiyatTeklifiGuncelleToplamEur } from './teklif_arayuz.js';
import { UUID, sayiGirdi } from './yat.js';
import { ekonomikKilitEngeli } from './yat_degeri.js';
import { bransEkle, KARTELA_DISI } from './kalem_brans.js';

/**
 * F2a (CEO 25.12.2026): keşif paketi. Sahadaki model: LGM firmaya keşif iş emri verir; firma keşif sonunda Teknik Servis Raporunu ve Fiyat Teklifini BİRLİKTE gönderir.
 * Teklif kalemleri LGM fiyat kartelasından seçilir; kartelada olmayan işlem "Diğer" ile firmaca yazılır ve fiyatlanır. LGM ayrı metraj basamağı yapmaz; metraj firmanın teklifinden gelir.
 * Firma kartela kaleminin yalnız MALİYET bandını (maliyet × (1 − bant) … maliyet × (1 + bant)) görür; LGM satış fiyatı ve fiyat katsayısı hiçbir firma ucunda yer almaz.
 * Paketi dosyanın Teknik Müdürü kontrol eder, gerekirse düzeltir (düzeltme kayda geçer), kabul ölçütlerini ve kalite kabul sınıfını yazar ve onaylar (SDL-K11).
 * Teknik Müdür onaylayınca (SDL-K11; önceden ortak onay) tek işlemde: cetvel Onaylı, LGM Teknik Raporu ve kalite planı onaylı, LGM fiyat teklifi (firma fiyatı × fiyat katsayısı × bölge katsayısı) kendiliğinden oluşur ve
 * zorunlu bilgi tamamsa parasal onay zincirine gider; dosya Teklif aşamasına geçer. F6-K2: onaylı ana teklifi olan dosyada ek kapsam için verilen keşif iş emrinin paketi
 * Ek Teknik Raporu ve ana teklife bağlı Ek Fiyat Teklifini kendiliğinden oluşturur. Acil Tedbir, yurt dışı fiyat talebi ve paketsiz eski dosyanın ek teklifi eski cetvel yolunda kalır.
 * F6a-K2 (CEO 28.12.2026, A): paketli dosyada elle cetvelle Ek Fiyat Teklifi açılmaz (teklif.ts POST /dosya/:id/teklif); ek kapsam için firmaya keşif iş emri verilir.
 * F6a-K1 (CEO 28.12.2026, B): ek paket LGM kontrolünde önceden işaretlenmiş gizli hasar riskine bağlanabilir (isaretliRiskler); bağlı ek iş ilave iş oranından hariçtir.
 */
type Db = Pool | PoolClient;
const OM = 'Operasyon Müdürü', TM = 'Teknik Müdür';
const KART = 'Keşif Paketi Kontrolü';
const TAMAMLA = 'Teklifi Tamamla';
/** Onaylı teklif kararları (firma_onarim.ts ONAYLI ile aynı). */
const ONAYLI_KARAR = ['Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü'];
const SATIR_TURU = ['Ana Kapsam', 'Opsiyon', 'Koşullu', 'Alternatif'];
/** U1-035 (K33): firma teklifinde tek kalemin birim fiyat üst sınırı (yazım hatası koruması; ekranda KesifPaketi.tsx BIRIM_FIYAT_UST ile aynı). */
export const BIRIM_FIYAT_UST = 1_000_000;
/** LGM içinde firma birim fiyatını görenler: paketi kontrol eden iki müdür ve teklif/maliyet yetkilileri (YG-296). */
const FIYAT_GORUR = ['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO', 'Teknik ve Operasyon Direktörü'];

const hata = (kod: number, mesaj: string) => Object.assign(new Error(mesaj), { statusCode: kod });
const sayi = (x: unknown) => Number(String(x ?? '').replace(',', '.'));
const gun = (t: string | Date) => new Date(t).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });

/** Maliyet bandı (firmanın gördüğü tek fiyat bilgisi, ekranda "Fiyat aralığı"). GMO tarifeli kalemde yatın boyutlarından hesaplanır; hesaplanamazsa bant gösterilmez. */
export async function maliyetBandi(db: Db, dosya: string, kod: string, maliyet: number | string | null, bant: number): Promise<{ alt: number; ust: number } | null> {
  if (maliyet === null || maliyet === undefined) return null;
  let m = Number(maliyet);
  if (GMO_KALEMLERI.includes(kod)) { try { m = await gmoMaliyet(db, dosya, m); } catch { return null; } }
  return { alt: R2(m * (1 - bant)), ust: R2(m * (1 + bant)) };
}

/** YG-281: kalite kabul sınıfı alt sınırı; kalite planı kuralına ek olarak paketteki kartela kalemlerinin branşı da aranır (teklif henüz onaylanmamıştır). */
export async function paketAsgariSinifi(db: Db, dosya: string, kodlar: string[]): Promise<{ sinif: 'A' | 'B' | null; neden: string | null }> {
  if (kodlar.some(aSinifiKalemi)) return { sinif: 'A', neden: 'taşıyıcı yapı, emniyet veya ana sistem işi' }; // KLT-A1: KOMPOZIT-01 yalnız yapısal alt kalemlerde
  return asgariKabulSinifi(db as PoolClient, dosya, null);
}

/**
 * Paketin kontrol kartı dosyanın Teknik Müdürüne (atanmamışsa role) açılır; açık kartı olan kişiye ikinci kart açılmaz.
 * SDL-K11 (CEO 31.12.2026): keşif paketini yalnız Teknik Müdür onaylar; Operasyon Müdürü paketi Dosya sayfasında görür, kart ve onay beklenmez.
 */
async function kontrolKartlari(c: PoolClient, p: { kimlik: string; dosya_ref: string }, ozet: string, roller: string[] = [TM]): Promise<void> {
  const d = (await c.query(`SELECT dosya_no, oncelik FROM dosya WHERE kimlik = $1`, [p.dosya_ref])).rows[0];
  const acilan = new Set<string>();
  for (const rol of roller) {
    const kisi = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [p.dosya_ref, rol])).rows[0]?.kullanici_ref as string | undefined;
    const sahip = kisi ?? `rol:${rol}`; if (acilan.has(sahip)) continue; acilan.add(sahip);
    const rid = await rolId(c, rol);
    if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' AND (sahip_kullanici_ref = $3 OR (sahip_kullanici_ref IS NULL AND sahip_rol_ref = $4)) LIMIT 1`, [KART, p.kimlik, kisi ?? null, rid])).rowCount) continue;
    await kartAc(c, { tur: KART, kategori: 'islem', baslik: `${d.dosya_no} · Keşif Paketi · LGM Kontrolü ve Onay`, ozet, oncelik: d.oncelik, ...(kisi ? { sahipKullanici: kisi } : { sahipRol: rid }), nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik });
  }
}

/** Paket satırları (firma fiyatıyla). Satış fiyatı ve katsayı hiç okunmaz. FKL-K5: kartelalı satıra ana, alt ve tali branş eklenir (LGM görünümü). */
/** TRF-1 (CEO 29.12.2026): firmanın Teknik Rapor kalemleri (fiyatsız); Fiyat Teklifi kalemlerinden (paketSatirlari) bağımsızdır. Eski paketlerde 0693 kopyası vardır. */
export async function raporKalemleri(db: Db, rapor: string): Promise<{ kartela: string | null; aciklama: string; birim: string; miktar: number }[]> {
  return (await db.query(`SELECT kartela_kodu kartela, aciklama, birim, miktar FROM firma_teknik_raporu_kalemi WHERE rapor_ref = $1 ORDER BY sira`, [rapor])).rows.map((x) => ({ ...x, miktar: Number(x.miktar) })) as { kartela: string | null; aciklama: string; birim: string; miktar: number }[];
}
/** TRF-1: iki listenin farkı (kartela kodu, yoksa açıklama ve birimle eşlenir); LGM ekranındaki "rapordan farklı kalemler" notu ve firmanın "Eksik Kalemleri Ekle" düğmesi için. */
export function kalemAnahtari(k: { kartela?: string | null; kartela_kodu?: string | null; aciklama: string; birim: string }): string { const kod = k.kartela ?? k.kartela_kodu; return kod ? `k:${kod}` : `a:${k.aciklama.trim().toLocaleLowerCase('tr')}|${k.birim}`; }
/** TRF-1: büyük listelerde (20+ kalem) maliyet bandı tek sorguyla (N+1 yok). */
async function bantHaritasi(db: Db, dosya: string, kodlar: string[]): Promise<Map<string, { alt: number; ust: number } | null>> {
  const sur = await yururlukSurumu(db); const bant = await parametre(db, 'bant_orani'); const m = new Map<string, { alt: number; ust: number } | null>();
  const l = kodlar.length ? (await db.query(`SELECT kod, maliyet_eur FROM kartela_kalemi WHERE surum = $1 AND kod = ANY($2::text[])`, [sur, [...new Set(kodlar)]])).rows : [];
  for (const x of l) m.set(x.kod, await maliyetBandi(db, dosya, x.kod, x.maliyet_eur, bant));
  return m;
}

async function paketSatirlari(db: Db, p: { cetvel_ref: string; firma_teklifi_ref: string }) {
  return bransEkle(db, (await db.query(`SELECT s.kimlik, s.satir_kodu, s.kartela_kodu, s.kartela_disi, s.aciklama, s.miktar, s.birim, s.isin_niteligi, s.bedel_turu, coalesce(s.kalem_turu, CASE WHEN s.bedel_turu IN ('Malzeme', 'Nakliye', 'Masraf') THEN s.bedel_turu WHEN s.isin_niteligi LIKE 'Yenileme%' THEN 'Yenileme' WHEN s.bedel_turu = 'İşçilik' THEN 'Onarım' END) kalem_turu, s.satir_turu, s.teknik_pay, s.olculemez, s.kabul_olcutu, f.birim_fiyat_eur, f.aralik_disi
      FROM kapsam_satiri s LEFT JOIN firma_fiyat_kalemi f ON f.satir_ref = s.kimlik AND f.teklif_ref = $2 WHERE s.cetvel_ref = $1 ORDER BY s.satir_kodu`, [p.cetvel_ref, p.firma_teklifi_ref])).rows);
}

/**
 * K32 (CEO 01.01.2027, tıklama azaltma; U1-039, U1-040, U1-041): paket LGM kontrolüne geldiğinde öneriler doldurulur, Teknik Müdür değiştirebilir.
 * - Kabul ölçütü: önceki revizyonda aynı kalemin ölçütü taşınır; yoksa kartela kaleminin işlem tanımından varsayılan metin. Malzeme, Nakliye ve Masraf kalemine ölçüt yazılmaz (aranmaz).
 * - Kalite kabul sınıfı: dosyanın asgari sınıfı (YG-281), asgari yoksa C.
 */
export const OLCUTSUZ_KALEM = ['Malzeme', 'Nakliye', 'Masraf'];
async function paketVarsayilanlari(c: PoolClient, paket: string, dosya: string, oncekiCetvel: string | null): Promise<void> {
  const p = (await c.query(`SELECT * FROM kesif_paketi WHERE kimlik = $1`, [paket])).rows[0];
  const satirlar = await paketSatirlari(c, p);
  for (const s of satirlar) {
    if (s.kabul_olcutu?.trim() || OLCUTSUZ_KALEM.includes(s.kalem_turu)) continue;
    const once = oncekiCetvel ? (await c.query(`SELECT kabul_olcutu FROM kapsam_satiri WHERE cetvel_ref = $1 AND kabul_olcutu IS NOT NULL AND (($2::text IS NOT NULL AND kartela_kodu = $2) OR lower(aciklama) = lower($3)) LIMIT 1`, [oncekiCetvel, s.kartela_kodu, s.aciklama])).rows[0]?.kabul_olcutu as string | undefined : undefined;
    const islem = s.kartela_kodu ? (await c.query(`SELECT islem FROM kartela_kalemi WHERE kod = $1 ORDER BY surum DESC LIMIT 1`, [s.kartela_kodu])).rows[0]?.islem as string | undefined : undefined;
    const olcut = once ?? `${islem ?? s.aciklama} iş tanımına ve üretici onarım kılavuzuna uygun tamamlanmış; yüzey ve işlev kontrolünde kusur yok.`;
    await c.query(`UPDATE kapsam_satiri SET kabul_olcutu = $2 WHERE kimlik = $1 AND (kabul_olcutu IS NULL OR kabul_olcutu = '')`, [s.kimlik, olcut]);
  }
  if (!p.kabul_sinifi) {
    const as = await paketAsgariSinifi(c, dosya, satirlar.map((x) => x.kartela_kodu).filter(Boolean));
    await c.query(`UPDATE kesif_paketi SET kabul_sinifi = $2 WHERE kimlik = $1 AND kabul_sinifi IS NULL`, [paket, as.sinif ?? 'C']);
  }
}

/** FKL-K5: LGM Teknik Raporunun yapılacak işler metni Ana / Alt / Tali Branş başlığı altında işlem kalemleriyle yazılır; kartela dışı kalem "Kartela Dışı" başlığındadır. */
export function bransliIsMetni(satirlar: { ana_brans: string | null; alt_brans: string | null; tali_brans: string | null; aciklama: string; miktar: number | string; birim: string; kabul_olcutu?: string | null }[]): string {
  const gruplar = new Map<string, string[]>();
  for (const s of satirlar) {
    const g = s.ana_brans ? `${s.ana_brans} / ${s.alt_brans} / ${s.tali_brans}` : KARTELA_DISI;
    if (!gruplar.has(g)) gruplar.set(g, []);
    gruplar.get(g)!.push(`- ${s.aciklama}: ${String(Number(s.miktar)).replace('.', ',')} ${s.birim}${s.kabul_olcutu ? ` · Kabul Ölçütü: ${s.kabul_olcutu}` : ''}`);
  }
  return [...gruplar].map(([g, l]) => `${g}\n${l.join('\n')}`).join('\n');
}

/** Paket onayının makamı (SDL-K11: yalnız Teknik Müdür); kişi adı yazılmaz, rol yazılır (OrtakKarar.tsx şeridiyle aynı yapı). */
function ortakDurum(p: any) {
  const makam = (ad: string, zaman: Date | null) => ({ makam: ad, durum: zaman ? 'Onayladı' : p.durum === 'İade Edildi' ? 'İade Etti' : 'Bekliyor', zaman, gerekce: null, onerilen: null, vekaleten: false, sira: !zaman && p.durum === 'Kontrolde' });
  const m = [makam(TM, p.tm_onay_zamani)];
  if (p.durum === 'İade Edildi') for (const x of m) if (x.durum === 'İade Etti' && p.iade_rol && x.makam !== p.iade_rol) x.durum = 'Bekliyor';
  return { konu: 'Keşif Paketi', tur: p.surum, sirali: false, makamlar: m, ust: null, anlasmazlik: false, sonuc: p.durum === 'Onaylandı' ? 'Anlaşıldı' : p.durum === 'İade Edildi' ? 'İade Edildi' : 'Bekliyor', sira: m.filter((x) => x.sira).map((x) => x.makam) };
}

/**
 * F4 (CEO 26.12.2026, ADM-1 A): ortak onay kartının üçüncü imzası (parasal onay). Teklifin bekleyen "Fiyat Teklifi" onay kartının sıradaki makamı (tutar kademesine göre
 * Ticari İşler Direktörü, Genel Müdür Yardımcısı veya CEO) "Bekliyor"; teklif onaylanmışsa son onay makamı "Onayladı". Taslak teklifte (Teklifi Tamamla) "Bekliyor" ve makamsız.
 */
async function parasalImza(db: Db, t: { kimlik: string; statu: string; son_onay_makami: string | null }) {
  const k = (await db.query(`SELECT k.kimlik, k.durum, r.rol_adi FROM is_karti k LEFT JOIN rol r ON r.kimlik = k.zincir[k.kademe + 1] WHERE k.tur = 'Fiyat Teklifi' AND k.nesne_kimligi = $1 ORDER BY k.olusturma_zamani DESC LIMIT 1`, [t.kimlik])).rows[0];
  const onayli = ['Onaylı', 'Gönderildi', 'Karar'].includes(t.statu);
  const makam = onayli ? (t.son_onay_makami ?? 'Parasal Onay') : (k?.durum === 'Bekliyor' ? k.rol_adi : null) ?? 'Parasal Onay';
  return { makam: `Parasal Onay · ${makam}`, durum: onayli ? 'Onayladı' : t.statu === 'Reddedildi' ? 'Reddetti' : 'Bekliyor', zaman: null, gerekce: null, onerilen: null, vekaleten: false, sira: !onayli && k?.durum === 'Bekliyor', kart: !onayli && k?.durum === 'Bekliyor' ? k.kimlik as string : null };
}

/** DMO-10 A: revize teklif istenebilir mi (son paket Onaylandı, dosyada karar almış ana teklif yok, isteyen dosyanın Dosya Sorumlusu). */
async function revizeIstenebilir(db: Db, p: { durum: string; dosya_ref: string }, kullanici: string): Promise<boolean> {
  if (p.durum !== 'Onaylandı') return false;
  const r = (await db.query(`SELECT d.dosya_sorumlusu_ref = $2 ds, EXISTS (SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref = d.kimlik AND f.teklif_turu = 'Fiyat Teklifi' AND f.ana_teklif_ref IS NULL AND f.statu = 'Karar') karar FROM dosya d WHERE d.kimlik = $1`, [p.dosya_ref, kullanici])).rows[0];
  return Boolean(r?.ds && !r.karar);
}
/** İki onay tamamlanınca tek işlemde kesinleşir: cetvel, LGM Teknik Raporu, kalite planı, LGM teklifi (ve onaya gönderim), aşama, kartlar ve bildirimler. */
async function kesinlestir(c: PoolClient, p: any, iz: IzBaglami): Promise<{ teklif: { kimlik: string; teklifNo: string; durum: string } | null; teklifNotu: string | null }> {
  const d = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1`, [p.dosya_ref])).rows[0];
  const e = (await c.query(`SELECT e.is_emri_no, e.kapsam, e.uygulama_yeri FROM is_emri e WHERE e.kimlik = $1`, [p.is_emri_ref])).rows[0];
  const fr = (await c.query(`SELECT * FROM firma_teknik_raporu WHERE kimlik = $1`, [p.firma_raporu_ref])).rows[0];
  const satirlar = await paketSatirlari(c, p);
  // 1) Cetvel onaylı (önceki onaylı sürüm Yerine Geçti); firma raporu LGM incelemesinden geçti.
  await c.query(`UPDATE kapsam_cetveli SET durum = 'Yerine Geçti' WHERE dosya_ref = $1 AND durum = 'Onaylı'`, [p.dosya_ref]);
  await c.query(`UPDATE kapsam_cetveli SET durum = 'Onaylı', onaylayan_ref = $2, onay_zamani = now() WHERE kimlik = $1`, [p.cetvel_ref, iz.aktor]);
  await firmaTeknikRaporuIncelendiKesif(c, [fr.kimlik, iz.aktor]);
  // 2) LGM Teknik Raporu firma raporu alanlarından ve LGM'nin kabul ölçütlerinden onaylı oluşur (dışa giden rapor; firma adı ve fiyat yazılmaz).
  const yat = (await c.query(`SELECT y.yat_adi, coalesce(m.marka || ' ' || m.model, nullif(concat_ws(' ', y.marka_diger, y.model_diger), '')) mm FROM yat y LEFT JOIN yat_marka_model m ON m.kimlik = y.marka_model_ref WHERE y.kimlik = $1`, [d.yat_ref])).rows[0];
  const ilk = (await c.query(`SELECT kimlik FROM teknik_rapor WHERE dosya_ref = $1 AND rapor_turu = 'İlk Rapor' AND durum = 'Onaylı' ORDER BY olusturma_zamani LIMIT 1`, [p.dosya_ref])).rows[0]?.kimlik ?? null;
  const rno = await altNumara(c, d.dosya_no, 'TR');
  const tr = (await teknikRaporEkleKesif(c, [rno, ilk ? 'Ek Teknik Rapor' : 'İlk Rapor', ilk, p.dosya_ref, fr.kimlik,
    `Keşif iş emri ${e.is_emri_no} kapsamında yerinde inceleme: ${e.kapsam}`,
    yat ? `Yat: ${yat.yat_adi}${yat.mm ? ` (${yat.mm})` : ''}` : 'Yat',
    `İnceleme Tarihi: ${gun(fr.inceleme_tarihi)}. Uygulama Yeri: ${e.uygulama_yeri}.`,
    `Yerinde inceleme (Çözüm Ortağı keşfi). Kalemlerin kabul ölçütleri ve ${p.kabul_sinifi} kalite kabul sınıfı Teknik Müdürün kontrolünde yazılmıştır.`,
    fr.bulgular, 'Kontrolde açık soru kaydedilmemiştir.', `${fr.firma_degerlendirmesi}${fr.tahmini_sure_gun ? `\nTahmini Süre: ${fr.tahmini_sure_gun} iş günü.` : ''}`,
    bransliIsMetni(satirlar), // FKL-K5: Ana / Alt / Tali Branş başlığı altında işlem kalemleri
    'Rapor, Çözüm Ortağının yerinde keşif bulgularına ve LGM Teknik Müdürünün kontrolüne dayanır.', 'Türkçe', p.tm_onay_ref ?? iz.aktor])).rows[0];
  await belgeUret(c, { tur: 'Teknik Rapor', nesne: tr.kimlik, dosya: p.dosya_ref });
  // 3) Kalite planı kabul sınıfı ve kalem ölçütlerinden onaylı oluşur (YG-288, YG-648; gereklilik her satırın kabul ölçütüne bağlıdır).
  const kp = (await kalitePlaniEkleKesif(c, [p.dosya_ref, p.kabul_sinifi, `Keşif paketi Rev.${p.surum} kalemleri; her kalemin kabul ölçütü gereklilik olarak doğrulanır.`, iz.aktor,
    'Çözüm Ortağı Teknik Raporu ve LGM kabul ölçütleri', 'Hazırlayan ve Onay: Teknik Müdür · Uygulama: Çözüm Ortağı · Saha kontrolü: Saha Koordinatörü · Kanıt ve kayıt: Teknik Uzman',
    `${p.kabul_sinifi} sınıfı kontrol düzeni`])).rows[0];
  for (const [n, s] of satirlar.filter((x) => !OLCUTSUZ_KALEM.includes(x.kalem_turu)).entries()) await gereklilikSatiriEkleKesif(c, [kp.kimlik, `KM${String(n + 1).padStart(2, '0')}`, `${s.satir_kodu} · ${s.aciklama}`, s.kabul_olcutu]); // K32: malzeme, nakliye ve masraf kalite gerekliliği değildir
  await kaliteUzmaniAtamaGorevi(c, { dosya_ref: p.dosya_ref, dosya_no: d.dosya_no, oncelik: d.oncelik, kabul_sinifi: p.kabul_sinifi });
  // 4) LGM fiyat teklifi: hazırlayan dosyanın Muhasebe ve Finans Uzmanı (ticari sorumlu); zorunlu bilgi eksikse "Teklifi Tamamla" görevi açılır. Hata onayı geri almaz.
  let teklif: { kimlik: string; teklifNo: string; durum: string } | null = null; let teklifNotu: string | null = null; let gonderilecek: Record<string, any> | null = null;
  const ts = d.ticari_sorumlu_ref as string | null;
  // TST-16: eksik dosya bilgisiyse (sigorta e-postası gibi) kart eksiği giderecek Dosya Sorumlusuna düşer; diğer eksiklerde teklifi hazırlayana.
  const tamamla = async (ozet: string, nesneTuru: string, nesne: string) => { const dsEksik = /Dosya Sorumlusu/.test(ozet) && d.dosya_sorumlusu_ref; return kartAc(c, { tur: TAMAMLA, kategori: 'islem', baslik: `${d.dosya_no} · Fiyat Teklifini Tamamla`, ozet, oncelik: d.oncelik, ...(dsEksik ? { sahipKullanici: d.dosya_sorumlusu_ref } : ts ? { sahipKullanici: ts } : { sahipRol: await rolId(c, 'Muhasebe ve Finans Uzmanı') }), nesneTuru, nesneKimligi: nesne }); };
  if (!ts) { teklifNotu = 'Dosyaya Muhasebe ve Finans Uzmanı atanmadığından teklif kendiliğinden hazırlanamadı.'; await tamamla(`Keşif paketi onaylandı. ${teklifNotu} Fiyat Teklifleri bölümünden teklifi hazırlayınız.`, 'Keşif Paketi', p.kimlik); }
  else {
    let gorev: [string, string, string] | null = null; // [özet, nesne türü, nesne]
    await c.query('SAVEPOINT f2a_teklif');
    try {
      // F6-K2 (CEO 28.12.2026): onaylı ana teklifi olan dosyada (onarım sırasında ek kapsam) firmanın ek keşif paketi Ek Fiyat Teklifi olur ve ana teklife bağlanır;
      // Ek Teknik Rapor yukarıda paketle kendiliğinden oluştu. LGM elle ek rapor veya metraj yazmaz (ek teklif onayı, ek süre ve ilave iş göstergesi bu bağla çalışır).
      const ana = (await c.query(`SELECT kimlik FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu = 'Karar' AND karar = ANY($2) ORDER BY karar_zamani DESC NULLS LAST LIMIT 1`, [p.dosya_ref, ONAYLI_KARAR])).rows[0]?.kimlik as string | undefined;
      const girdi = { firmaTeklifi: p.firma_teklifi_ref, ...(ana ? { ekTeklif: ana } : {}) };
      const h = await teklifHazirligi(c, d, girdi);
      if ('engel' in h) { teklifNotu = h.engel.hata; gorev = [`Keşif paketi onaylandı; teklif hazırlanamadı: ${h.engel.hata}`, 'Keşif Paketi', p.kimlik]; }
      else {
        const t = await teklifOlustur(c, d, h.hazir, girdi, ts, iz);
        const satir = (await teklifSatiri(c, t.kimlik))!;
        const engel = await teklifOnayaEngeli(c, satir);
        if (engel) { teklifNotu = engel.hata; gorev = [`${t.teklifNo} taslak hazırlandı; onaya gönderilemedi: ${engel.hata}`, 'Teklif', t.kimlik]; teklif = { kimlik: t.kimlik, teklifNo: t.teklifNo, durum: 'Taslak' }; }
        else { gonderilecek = satir; teklif = { kimlik: t.kimlik, teklifNo: t.teklifNo, durum: 'Taslak' }; } // SDL-K12: onaya gönderim dosya Teklif aşamasına geçtikten sonra (6b)
      }
      await c.query('RELEASE SAVEPOINT f2a_teklif');
    } catch (x) {
      await c.query('ROLLBACK TO SAVEPOINT f2a_teklif'); teklif = null;
      teklifNotu = (x as Error).message; gorev = [`Keşif paketi onaylandı; teklif kendiliğinden hazırlanamadı: ${teklifNotu}`, 'Keşif Paketi', p.kimlik];
    }
    if (gorev) await tamamla(...gorev);
  }
  // 5) Paket kapanır (onaylı paket keşfin tamamlandığını gösterir; saha.ts Teklif kapısı).
  await c.query(`UPDATE kesif_paketi SET durum = 'Onaylandı', onay_zamani = now(), teknik_rapor_ref = $2, kalite_plani_ref = $3, fiyat_teklifi_ref = $4 WHERE kimlik = $1`, [p.kimlik, tr.kimlik, kp.kimlik, teklif?.kimlik ?? null]);
  // 5b) KOD-2 (CEO 26.12.2026): keşif iş emri kendiliğinden Tamamlandı olur; iş emrine bağlı açık görev ve işlem kartları kapanır (firma modülünün işlevi, iz kaydıyla).
  await (await import('./firma_onarim.js')).kesifIsEmriniTamamla(c, p.is_emri_ref, iz.aktor, `Keşif paketi Rev.${p.surum} Teknik Müdürün onayıyla kabul edildi (KOD-2, SDL-K11)`);
  // 6) Dosya Teklif aşamasına kendiliğinden geçer; kapı engeli varsa aşama değişmez ve eksik Dosya Sorumlusuna görev olur (YG-158, aşama ucuyla aynı görev).
  await c.query('SAVEPOINT f2a_asama');
  let asamaEngeli: string | null = null;
  try { asamaEngeli = await asamaKendiliginden(c, p.dosya_ref, 'Teklif', 'Keşif paketi Teknik Müdürün onayıyla kabul edildi', iz.aktor); await c.query('RELEASE SAVEPOINT f2a_asama'); }
  catch (x) { await c.query('ROLLBACK TO SAVEPOINT f2a_asama'); asamaEngeli = (x as Error).message; }
  if (asamaEngeli && d.dosya_sorumlusu_ref && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND ozet = $2 AND durum NOT IN ('Tamamlandı', 'İptal')`, [p.dosya_ref, asamaEngeli])).rowCount)
    await kartAc(c, { tur: 'Aşama Kapısı Eksiği', kategori: 'gorev', baslik: `${d.dosya_no} · Teklif Aşamasına Geçiş İçin Eksik`, ozet: asamaEngeli, oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: p.dosya_ref });
  // 6b) SDL-K12 (CEO 31.12.2026): teklif onaya dosya Teklif aşamasına geçtikten sonra gönderilir; bant içi ve eşik altı teklif burada parasal onaysız onaylanır ve
  // sigortaya kendiliğinden gider (gönderim dosyayı Onay aşamasına alır). Gönderim hatası paket onayını geri almaz; teklif taslak kalır ve Teklifi Tamamla görevi açılır.
  if (gonderilecek && teklif) {
    await c.query('SAVEPOINT k12_teklif_onay');
    try { const g = await teklifOnayaGonder(c, gonderilecek, iz); await c.query('RELEASE SAVEPOINT k12_teklif_onay'); teklif.durum = g.sonMakam === 'Onaysız' ? 'Onaylı' : 'İç Onayda'; }
    catch (x) { await c.query('ROLLBACK TO SAVEPOINT k12_teklif_onay'); teklifNotu = (x as Error).message; await tamamla(`${teklif.teklifNo} taslak hazırlandı; onaya gönderilemedi: ${teklifNotu}`, 'Teklif', teklif.kimlik); }
  }
  // 7) Kartlar kapanır, ilgililere bildirim gider.
  await kartlariKapat(c, { tur: KART, nesne: p.kimlik, durum: ['Bekliyor'] });
  const firma = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [p.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
  await bildir(c, { olay: `kesif-paketi-onay:${p.kimlik}`, kullanicilar: firma, baslik: `${e.is_emri_no} · Teknik Rapor ve Fiyat Teklifiniz Kabul Edildi` });
  await bildir(c, { olay: `kesif-paketi-onay-lgm:${p.kimlik}`, kullanicilar: [d.dosya_sorumlusu_ref, ts].filter(Boolean), baslik: `${d.dosya_no} · Keşif Paketi Teknik Müdür Onayıyla Kabul Edildi`, ozet: teklif ? `${teklif.teklifNo} ${teklif.durum === 'İç Onayda' ? 'onay zincirine gönderildi' : teklif.durum === 'Onaylı' ? 'onaylandı (bant içi, eşik altı)' : 'taslak olarak hazırlandı'}.` : teklifNotu ?? undefined });
  await izYaz(c, { aktor: iz.aktor, oturum: iz.oturum, eylem: 'Keşif Paketi Onayla Kabul Edildi', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, yeni: { surum: p.surum, kabulSinifi: p.kabul_sinifi, teknikRapor: rno, kalitePlani: kp.surum, teklif: teklif?.teklifNo ?? null, teklifNotu }, sonuc: 'Başarılı', adres: iz.adres, iliski: iz.iliski });
  return { teklif, teklifNotu };
}

/**
 * KOD-3 (CEO 26.12.2026): dosya keşif paketi akışında mı? Paket gönderilmişse ya da firmaya keşif iş emri verilmiş ve eski düzenle (paketsiz) firma raporu yoksa evet.
 * GET /dosya/:id/kesif-paketi'deki eski cetvel ayrımıyla aynı tanım. Paketli dosyada Kapsam Hazırlık Toplantısı akıştan kalkar.
 */
export async function paketliAkis(db: Db, dosya: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1
    UNION ALL SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu = 'KN' AND e.statu NOT IN ('İptal', 'Yerine Geçti')
      AND NOT EXISTS (SELECT 1 FROM firma_teknik_raporu f WHERE f.dosya_ref = $1 AND NOT EXISTS (SELECT 1 FROM kesif_paketi k WHERE k.firma_raporu_ref = f.kimlik)) LIMIT 1`, [dosya])).rowCount);
}

/**
 * F6a-K2 (CEO 28.12.2026, A): dosyada ortak onaylı keşif paketi var mı? Varsa dosya paketli akışla teklif almıştır; ek kapsamın Ek Fiyat Teklifi yalnız ek keşif paketiyle
 * oluşur, elle cetvelle açılmaz. Paketi hiç onaylanmamış dosya (teklifi eski cetvel yolundan gelmiş) paketsiz sayılır ve elle ek teklif yolu açık kalır.
 */
export async function onayliPaketVar(db: Db, dosya: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1 AND durum = 'Onaylandı' LIMIT 1`, [dosya])).rowCount);
}

/** Dosyanın onaylı ana Fiyat Teklifi (ek paketin Ek Fiyat Teklifi buna bağlanır; kesinlestir ile aynı seçim). */
async function onayliAnaTeklif(db: Db, dosya: string): Promise<{ kimlik: string; karar_zamani: Date | null } | undefined> {
  return (await db.query(`SELECT kimlik, karar_zamani FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu = 'Karar' AND karar = ANY($2) ORDER BY karar_zamani DESC NULLS LAST LIMIT 1`, [dosya, ONAYLI_KARAR])).rows[0];
}

/**
 * F6a-K1 (CEO 28.12.2026, B): önceden işaretlenmiş gizli hasar riskleri. Onaylı ana teklif kararından önce Teknik Uzmanın tamamlanan keşif kaydında yazdığı erişilemeyen alan
 * ve onaylı teknik raporda "ek inceleme gerektiren alan" yanıtı. Ek keşif paketi LGM kontrolünde bunlardan birine bağlanabilir; bağlı paketten doğan Ek Fiyat Teklifi,
 * Teknik Uzman ve Teknik Müdür karnesindeki onay sonrası ilave iş oranında sayılmaz (karne_olcumler.ts ilaveIsOrani). Ana teklif yoksa paket ek paket değildir; liste boş döner.
 * kod: "kesif:<kimlik>" veya "rapor:<kimlik>" (sistem alanı; ekranda yalnız metin görünür).
 */
export async function isaretliRiskler(db: Db, dosya: string): Promise<{ ekPaket: boolean; riskler: { kod: string; metin: string }[] }> {
  const ana = await onayliAnaTeklif(db, dosya);
  if (!ana) return { ekPaket: false, riskler: [] };
  const sinir = ana.karar_zamani ?? new Date();
  const k = (await db.query(`SELECT kimlik, erisilemeyen_alanlar a, saha_cikis_zamani z FROM kesif WHERE dosya_ref = $1 AND durum = 'Tamamlandı' AND nullif(btrim(erisilemeyen_alanlar), '') IS NOT NULL AND saha_cikis_zamani <= $2 ORDER BY saha_cikis_zamani`, [dosya, sinir])).rows;
  const r = (await db.query(`SELECT kimlik, rapor_no, ek_inceleme_alani a FROM teknik_rapor WHERE dosya_ref = $1 AND durum = 'Onaylı' AND ek_inceleme_gerekir AND nullif(btrim(ek_inceleme_alani), '') IS NOT NULL AND olusturma_zamani <= $2 ORDER BY olusturma_zamani`, [dosya, sinir])).rows;
  return { ekPaket: true, riskler: [
    ...k.map((x) => ({ kod: `kesif:${x.kimlik}`, metin: `Keşif Kaydı (${gun(x.z)}) · Erişilemeyen Alan: ${x.a.trim()}` })),
    ...r.map((x) => ({ kod: `rapor:${x.kimlik}`, metin: `Teknik Rapor ${x.rapor_no} · Ek İnceleme Gerektiren Alan: ${x.a.trim()}` })),
  ] };
}
const riskKodu = (p: { risk_kesif_ref?: string | null; risk_rapor_ref?: string | null }) => (p.risk_kesif_ref ? `kesif:${p.risk_kesif_ref}` : p.risk_rapor_ref ? `rapor:${p.risk_rapor_ref}` : '');

export function kesifPaketiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const firmam = async (k: string) => (await b.db.query(`SELECT kurulus_ref FROM kurulus_kullanici WHERE kullanici_ref = $1 LIMIT 1`, [k])).rows[0]?.kurulus_ref as string | undefined;
  const firmaIsi = async (id: string, k: string) => { const f = await firmam(k); if (!f || !UUID.test(id)) return undefined; return (await b.db.query(`SELECT e.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.oncelik FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1 AND e.kurulus_ref = $2`, [id, f])).rows[0]; };
  const sonPaket = async (db: Db, kosul: 'is_emri_ref' | 'dosya_ref', id: string, kilit = false) => (await db.query(`SELECT * FROM kesif_paketi WHERE ${kosul} = $1 ORDER BY ${kosul === 'dosya_ref' ? 'olusturma_zamani DESC, ' : ''}surum DESC LIMIT 1${kilit ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  const birimler = async () => (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI' ORDER BY sira, deger`)).rows.map((r) => r.deger as string);
  const ekipRolleri = async (dosya: string, k: string) => (await b.db.query(`SELECT DISTINCT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [dosya, k, [OM, TM]])).rows.map((r) => r.rol as string);

  // ── Firma tarafı ──
  // Firma portalı kartela araması (işlem adı ve eş anlamlıları): maliyet bandıyla döner; LGM satış fiyatı ve katsayı içermez. Yalnız firmanın keşif iş emri bağlamında açılır (GMO bandı yatın boyutuna bağlıdır).
  s.get('/firma-portal/is-emri/:id/kartela', oturumlu, async (i, y) => {
    const e = await firmaIsi((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!e || e.is_emri_turu !== 'KN') return yok(y);
    const { q: q0, ana, alt } = i.query as { q?: string; ana?: string; alt?: string }; const q = String(q0 ?? '').trim();
    if (q.length < 2 && !alt?.trim()) return [];
    const bant = await parametre(b.db, 'bant_orani');
    // ISA-1 (CEO 29.12.2026): LGM ile aynı kelime kelime arama; firmada kodla arama yoktur (FKL-K5: kod ve branş görülmez, kod yalnız seçimin kimliğidir).
    // Firmanın kendi keşif paketlerinde seçtiği kalemler önce gelir. Fiyat aralığı yalnız dönen satırlar için hesaplanır.
    const { islemAra } = await import('./islem_arama.js');
    const l = q.length >= 2 || alt?.trim() ? await islemAra(b.db, { q: q.length >= 2 ? q : '', surum: (await yururlukSurumu(b.db)) ?? '', limit: await parametre(b.db, 'arama_oneri_azami'), kodla: false, sikKurulus: e.kurulus_ref, ana, alt }) : [];
    return Promise.all(l.map(async (x) => { const bd = await maliyetBandi(b.db, e.dosya_ref, x.kod as string, x.maliyet_eur as number | string | null, bant); return { kod: x.kod, islem: x.islem, birim: x.birim, bandAlt: bd?.alt ?? null, bandUst: bd?.ust ?? null }; }));
  });
  s.get('/firma-portal/kartela-branslar', oturumlu, async (i, y) => {
    if (!(await firmam(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT DISTINCT ana_brans, alt_brans FROM kartela_kalemi WHERE surum = $1 ORDER BY 1, 2`, [await yururlukSurumu(b.db)])).rows;
  });

  s.get('/firma-portal/is-emri/:id/kesif-paketi', oturumlu, async (i, y) => {
    const e = await firmaIsi((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!e) return yok(y);
    if (e.is_emri_turu !== 'KN') return y.code(409).send({ hata: 'Teknik Rapor ve Fiyat Teklifi keşif iş emrinde hazırlanır.' });
    const p = await sonPaket(b.db, 'is_emri_ref', e.kimlik);
    // Paketten önce eski düzenle gönderilmiş rapor varsa eski ekran sürer (yeni paket açılmaz).
    if (!p && (await b.db.query(`SELECT 1 FROM firma_teknik_raporu WHERE is_emri_ref = $1`, [e.kimlik])).rowCount) return { durum: 'Eski Akış' };
    const kl = (await b.db.query(`SELECT y.klas_durumu, y.kullanim_amaci FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [e.dosya_ref])).rows[0];
    const ortak = { sonZaman: await raporSonZamani(b.db, e.oncelik, new Date(e.firma_kabul_zamani ?? e.olusturma_zamani ?? Date.now())), birimler: await birimler(), resmiSor: kl?.klas_durumu === 'Evet' || kl?.kullanim_amaci === 'Charter', kabulBekliyor: ['Kabul Bekliyor', 'Çekinceli'].includes(e.statu) };
    if (!p) return { durum: 'Hazırlanacak', ...ortak };
    const r = (await b.db.query(`SELECT f.rapor_no, f.inceleme_tarihi::text tarih, f.bulgular, f.onerilen_islemler, f.tahmini_sure_gun sure, f.firma_degerlendirmesi, f.resmi_onay_gerekir, f.fotograflar FROM firma_teknik_raporu f WHERE f.kimlik = $1`, [p.firma_raporu_ref])).rows[0];
    const ps = await paketSatirlari(b.db, p); const bh = await bantHaritasi(b.db, e.dosya_ref, ps.map((x) => x.kartela_kodu).filter(Boolean)); // TRF-1: tek sorgu
    const kalemler = await Promise.all(ps.map(async (x) => {
      const bd = x.kartela_kodu ? bh.get(x.kartela_kodu) ?? null : null;
      return { tur: x.kalem_turu ?? 'Onarım', kartela: x.kartela_kodu, aciklama: x.aciklama, miktar: Number(x.miktar), birim: x.birim, fiyat: x.birim_fiyat_eur === null ? null : Number(x.birim_fiyat_eur), tutar: x.birim_fiyat_eur === null ? null : R2(Number(x.birim_fiyat_eur) * Number(x.miktar)), bandAlt: bd?.alt ?? null, bandUst: bd?.ust ?? null };
    }));
    return { durum: p.durum, surum: p.surum, iadeGerekcesi: p.durum === 'İade Edildi' ? p.iade_gerekcesi : null, rapor: { ...r, fotograflar: r.fotograflar ?? [] }, raporKalemleri: await raporKalemleri(b.db, p.firma_raporu_ref), kalemler, toplam: R2(kalemler.reduce((a, k) => a + (k.tutar ?? 0), 0)), ...ortak };
  });

  // Firma raporu ve teklifi tek işlemde: firma teknik raporu, kapsam cetveli (Onayda), kapsam satırları, firma fiyat teklifi ve kalemleri; fiyat aralığının üst sınırını aşan kalem işareti (FKL-K4); LGM kontrol kartları.
  s.post('/firma-portal/is-emri/:id/kesif-paketi', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsi((i.params as { id: string }).id, o.kullanici);
    const g = (i.body ?? {}) as { tarih?: string; bulgular?: string; oneriler?: string; sure?: number | string; degerlendirme?: string; resmiOnay?: boolean; fotograflar?: string[]; kalemler?: { kartela?: string | null; aciklama?: string; birim?: string; miktar?: number | string; fiyat?: number | string; /** KTR-1 */ tur?: string }[]; /** TRF-1 */ raporKalemleri?: { kartela?: string | null; aciklama?: string; birim?: string; miktar?: number | string }[] };
    if (!e) return yok(y);
    if (e.is_emri_turu !== 'KN') return y.code(409).send({ hata: 'Teknik Rapor ve Fiyat Teklifi keşif iş emrinde hazırlanır.' });
    // U2-008 (K37): keşifsiz teklif izni verilmiş dosyada firma keşif iş emrini ayrıca kabul etmez ve keşif tarihi girmez; Teknik Rapor ve Fiyat Teklifini göndermesi kabul sayılır.
    const kesifsizKabul = e.statu === 'Kabul Bekliyor' && Boolean((await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND kesifsiz_teklif_izni IS NOT NULL`, [e.dosya_ref])).rowCount);
    if (!kesifsizKabul && ['Kabul Bekliyor', 'Çekinceli', 'İptal', 'Kapalı', 'Yerine Geçti', 'Taslak', 'İç Onayda'].includes(e.statu)) return y.code(409).send({ hata: 'Raporu ve teklifi keşif iş emrini kabul ettikten sonra gönderebilirsiniz.' });
    { const kilit = await ekonomikKilitEngeli(b.db, e.dosya_ref); if (kilit) return y.code(409).send({ hata: kilit }); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.tarih ?? '') || !g.bulgular?.trim() || !g.degerlendirme?.trim()) return y.code(400).send({ hata: 'İnceleme tarihi, bulgular ve firma değerlendirmesini yazmanızı rica ederiz.' });
    if (g.tarih! > new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })) return y.code(400).send({ hata: 'İnceleme tarihi bugünden ileri olamaz; lütfen incelemeyi yaptığınız günü giriniz.' }); // K35 (U1-033)
    const sure = sayi(g.sure); if (!Number.isInteger(sure) || sure < 1) return y.code(400).send({ hata: 'Tahmini süreyi iş günü olarak tam sayı yazınız.' });
    const kl = (await b.db.query(`SELECT y.klas_durumu, y.kullanim_amaci FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [e.dosya_ref])).rows[0];
    if ((kl?.klas_durumu === 'Evet' || kl?.kullanim_amaci === 'Charter') && typeof g.resmiOnay !== 'boolean') return y.code(400).send({ hata: 'İşlemler için resmî / klas onayı gerekip gerekmediğini belirtmenizi rica ederiz.' }); // YG-1441
    const fotograflar = [...new Set((g.fotograflar ?? []).filter((x) => UUID.test(x)))];
    if (fotograflar.length && Number((await b.db.query(`SELECT count(*) n FROM belge WHERE kimlik = ANY($1::uuid[]) AND bag_turu = 'İş Emri' AND bag_kimligi = $2`, [fotograflar, e.kimlik])).rows[0].n) !== fotograflar.length) return y.code(400).send({ hata: 'Fotoğraflar bu iş emrine yüklenmiş olmalıdır.' });
    const ham = g.kalemler ?? [];
    if (!ham.length) return y.code(400).send({ hata: 'Fiyat Teklifine en az bir kalem ekleyiniz.' });
    if (ham.length > 500) return y.code(400).send({ hata: 'Fiyat Teklifinde en çok 500 kalem gönderilir.' }); // TRF-1: geniş sınır (ör. raporda 8, teklifte 23 kalem)
    const sur = await yururlukSurumu(b.db); const lst = await birimler();
    // KTR-1 (CEO 01.01.2027, karar 54): her satırın Kalem Türü altı değerden biridir (Onarım, Yenileme, Malzeme, İşçilik, Nakliye, Masraf); gönderilmezse Onarım.
    // Kartelada malzeme, nakliye ve masraf kalemi yoktur; bunlar ve kartela dışı işler elle yazılır. Fiyat aralığı (bant) denetimi yalnız kartela kalemindedir.
    const kalemler: { kartela: string | null; aciklama: string; birim: string; miktar: number; fiyat: number; tur: KalemTuru }[] = [];
    for (const [n, x] of ham.entries()) {
      const miktar = sayi(x.miktar), fiyat = sayi(x.fiyat);
      const tur = (x.tur ?? 'Onarım') as KalemTuru; if (!KALEM_TURU.includes(tur)) return y.code(400).send({ hata: `${n + 1}. kalemde kalem türünü listeden seçiniz.` });
      if (!(sayiGirdi(String(x.miktar ?? '').replace(',', '.')) && miktar > 0)) return y.code(400).send({ hata: `${n + 1}. kalemde miktarı yazınız.` });
      if (!sayiGirdi(String(x.fiyat ?? '').replace(',', '.'))) return y.code(400).send({ hata: `${n + 1}. kalemde birim fiyatı (EUR) yazınız.` });
      // U1-035 (K33): birim fiyat sıfırdan büyük ve makul üst sınırın (BIRIM_FIYAT_UST) altında olur; bant üstü uyarı ekrandadır (FKL-K4, gönderimi engellemez).
      if (!(fiyat > 0)) return y.code(400).send({ hata: `${n + 1}. kalemde birim fiyat sıfırdan büyük olmalıdır; tutarı kontrol etmenizi rica ederiz.` });
      if (fiyat > BIRIM_FIYAT_UST) return y.code(400).send({ hata: `${n + 1}. kalemde birim fiyat en çok ${tutar(BIRIM_FIYAT_UST)} EUR olabilir; tutarı kontrol etmenizi rica ederiz.` });
      if (x.kartela) {
        const k = (await b.db.query(`SELECT kod, islem, birim FROM kartela_kalemi WHERE kod = $1 AND surum = $2`, [x.kartela, sur])).rows[0];
        if (!k) return y.code(400).send({ hata: `${n + 1}. kalemin kartela kodu yürürlükteki kartelada bulunamadı: ${x.kartela}` });
        kalemler.push({ kartela: k.kod, aciklama: k.islem, birim: k.birim, miktar: R2(miktar * 1000) / 1000, fiyat: R2(fiyat), tur }); continue; // açıklama ve birim kartela kaleminden gelir
      }
      const aciklama = String(x.aciklama ?? '').trim(); const birim = lst.find((v) => v.toLocaleLowerCase('tr') === String(x.birim ?? '').trim().toLocaleLowerCase('tr'));
      if (aciklama.length < 3) return y.code(400).send({ hata: `${n + 1}. kalemde açıklamayı yazınız (en az 3 harf).` }); // DMO-3: web uyarısıyla aynı
      if (!birim) return y.code(400).send({ hata: `${n + 1}. kalemde birimi seçiniz.` }); // YG-1257
      if (/genel\s*gider|risk\s*pay/i.test(aciklama)) return y.code(400).send({ hata: 'Genel gider ve risk payı ayrı kalem olarak yazılmaz; birim fiyatlara dahildir.' }); // YG-182
      kalemler.push({ kartela: null, aciklama, birim, miktar: R2(miktar * 1000) / 1000, fiyat: R2(fiyat), tur });
    }
    // TRF-1 (CEO 29.12.2026): Teknik Rapor kalemleri Fiyat Teklifinden bağımsızdır (fiyatsız, miktarlı). Gönderilmezse (eski istemci) teklif kalemleri rapor kalemi sayılır.
    const trHam = Array.isArray(g.raporKalemleri) ? g.raporKalemleri : null;
    if (trHam && !trHam.length) return y.code(400).send({ hata: 'Teknik Rapora en az bir işlem kalemi ekleyiniz.' });
    if (trHam && trHam.length > 500) return y.code(400).send({ hata: 'Teknik Raporda en çok 500 kalem gönderilir.' });
    const trKalemler: { kartela: string | null; aciklama: string; birim: string; miktar: number }[] = [];
    if (!trHam) for (const k of kalemler.filter((x) => !['Malzeme', 'Nakliye', 'Masraf'].includes(x.tur))) trKalemler.push({ kartela: k.kartela, aciklama: k.aciklama, birim: k.birim, miktar: k.miktar });
    else for (const [n, x] of trHam.entries()) {
      const miktar = sayi(x.miktar);
      if (!(sayiGirdi(String(x.miktar ?? '').replace(',', '.')) && miktar > 0)) return y.code(400).send({ hata: `Teknik Raporun ${n + 1}. kaleminde miktarı yazınız.` });
      if (x.kartela) {
        const k = (await b.db.query(`SELECT kod, islem, birim FROM kartela_kalemi WHERE kod = $1 AND surum = $2`, [x.kartela, sur])).rows[0];
        if (!k) return y.code(400).send({ hata: `Teknik Raporun ${n + 1}. kaleminin kartela kodu yürürlükteki kartelada bulunamadı: ${x.kartela}` });
        trKalemler.push({ kartela: k.kod, aciklama: k.islem, birim: k.birim, miktar: R2(miktar * 1000) / 1000 }); continue;
      }
      const aciklama = String(x.aciklama ?? '').trim(); const birim = lst.find((v) => v.toLocaleLowerCase('tr') === String(x.birim ?? '').trim().toLocaleLowerCase('tr'));
      if (aciklama.length < 3) return y.code(400).send({ hata: `Teknik Raporun ${n + 1}. kaleminde yapılacak işi yazınız (en az 3 harf).` });
      if (!birim) return y.code(400).send({ hata: `Teknik Raporun ${n + 1}. kaleminde birimi seçiniz.` });
      trKalemler.push({ kartela: null, aciklama, birim, miktar: R2(miktar * 1000) / 1000 });
    }
    // U1-036 (K33): rapor ve teklif tutarlı olur; teklifteki kartela işlem kalemi Teknik Raporda da bulunur (rapordan silinen kalem teklifte kalamaz).
    // Malzeme, Nakliye, Masraf ve kartela dışı kalemler rapora bağlı değildir (TRF-1).
    if (trHam) { const rk = new Set(trKalemler.map((k) => k.kartela).filter(Boolean)); const fazla = kalemler.find((k) => k.kartela && !['Malzeme', 'Nakliye', 'Masraf'].includes(k.tur) && !rk.has(k.kartela));
      if (fazla) return y.code(400).send({ hata: `Fiyat Teklifindeki "${fazla.aciklama}" kalemi Teknik Raporda yok. Lütfen rapora ekleyiniz ya da tekliften çıkarınız.` }); }
    return islem(async (c) => {
      const d = (await c.query(`SELECT dosya_no, oncelik FROM dosya WHERE kimlik = $1 FOR NO KEY UPDATE`, [e.dosya_ref])).rows[0];
      if (kesifsizKabul) { // U2-008 (K37): gönderim keşif iş emrinin kabulüdür (iş emri kabul kaydı ve PDF'i, yat sahibine BLD-01 aynen)
        if (!(await c.query(`UPDATE is_emri SET statu = 'Başlangıç Kontrolünde', firma_yaniti = 'Kabul', firma_kabul_eden_ref = $2, firma_kabul_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Kabul Bekliyor'`, [e.kimlik, o.kullanici])).rowCount) throw hata(409, 'İş emrinin durumu değişti; sayfayı yenilemenizi rica ederiz.');
        await belgeUret(c, { tur: 'İş Emri', nesne: e.kimlik, dosya: e.dosya_ref });
        await (await import('./firma.js')).bld01Gonder(c, e.kimlik, b.webAdresi);
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İş Emri Yanıtı: Kabul', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, gerekce: 'Keşifsiz teklif izni: Teknik Rapor ve Fiyat Teklifi gönderimi kabul sayıldı (U2-008)', sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Firma Portalı' });
      }
      const onceki = await sonPaket(c, 'is_emri_ref', e.kimlik, true);
      if (onceki?.durum === 'Kontrolde') throw hata(409, 'Raporunuz ve teklifiniz LGM kontrolündedir; sonuç size bildirilir.');
      if (onceki?.durum === 'Onaylandı') throw hata(409, 'Raporunuz ve teklifiniz kabul edilmiştir.');
      const eskiRapor = (await c.query(`SELECT kimlik, inceleme_tarihi::text tarih, bulgular, onerilen_islemler, tahmini_sure_gun, firma_degerlendirmesi FROM firma_teknik_raporu WHERE is_emri_ref = $1`, [e.kimlik])).rows[0];
      if (eskiRapor && !onceki) throw hata(409, 'Bu iş emrinin raporu önceki düzenle kayıtlıdır.');
      // Önerilen işlemler serbest metni isteğe bağlıdır; esas teklif kalemleridir (yazılmadıysa kalem listesi yazılır).
      const oneriler = g.oneriler?.trim() || trKalemler.map((k) => `${k.aciklama}: ${String(k.miktar).replace('.', ',')} ${k.birim}`).join('\n'); // TRF-1: rapor kalemlerinden
      const fr = (await firmaTeknikRaporuYazKesif(c, [await altNumara(c, d.dosya_no, 'FR'), e.dosya_ref, e.kimlik, e.kurulus_ref, g.tarih, g.bulgular!.trim(), oneriler, sure, g.degerlendirme!.trim(), o.kullanici, typeof g.resmiOnay === 'boolean' ? g.resmiOnay : null, fotograflar])).rows[0];
      if (!fr.yeni && eskiRapor) await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma Raporu Yeniden Gönderildi', nesneTuru: 'Firma Teknik Raporu', nesneKimligi: fr.kimlik, eski: eskiRapor, yeni: { tarih: g.tarih, bulgular: g.bulgular!.trim(), oneriler, sure, degerlendirme: g.degerlendirme!.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Firma Portalı' });
      // TRF-1: rapor kalemleri raporla birlikte yeniden yazılır (iade sonrası yeniden gönderimde rapor kaydı aynı kalabilir).
      await c.query(`DELETE FROM firma_teknik_raporu_kalemi WHERE rapor_ref = $1`, [fr.kimlik]);
      for (const [n, k] of trKalemler.entries()) await c.query(`INSERT INTO firma_teknik_raporu_kalemi (rapor_ref, sira, kartela_kodu, aciklama, birim, miktar) VALUES ($1,$2,$3,$4,$5,$6)`, [fr.kimlik, n + 1, k.kartela, k.aciklama, k.birim, k.miktar]);
      if (onceki) { // iade edilen sürüm yerine geçer
        await kartlariKapat(c, { tur: 'Revize Teklif İstendi', nesne: e.kimlik, durum: ['Bekliyor'] }); // DMO-10 A
        await c.query(`UPDATE kesif_paketi SET durum = 'Yerine Geçti' WHERE kimlik = $1`, [onceki.kimlik]);
        await c.query(`UPDATE kapsam_cetveli SET durum = 'Yerine Geçti' WHERE kimlik = $1 AND durum = 'Onayda'`, [onceki.cetvel_ref]);
        await c.query(`UPDATE firma_fiyat_teklifi SET durum = 'Seçilmedi' WHERE kimlik = $1 AND durum = 'Gönderildi'`, [onceki.firma_teklifi_ref]);
      }
      const surum = (await c.query(`SELECT coalesce(max(surum), 0) + 1 n FROM kapsam_cetveli WHERE dosya_ref = $1`, [e.dosya_ref])).rows[0].n;
      const ik = (await c.query(`SELECT hariclar, varsayimlar FROM ilk_kapsam WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1`, [e.dosya_ref])).rows[0]; // YG-139
      const cv = (await c.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, durum, hazirlayan_ref, dahil_haric, varsayimlar) VALUES ($1,$2,'Onayda',$3,$4,$5) RETURNING kimlik`, [e.dosya_ref, surum, o.kullanici, ik?.hariclar ?? null, ik?.varsayimlar ?? null])).rows[0];
      const satirKimlik: string[] = [];
      for (const [n, k] of kalemler.entries()) {
        // KTR-1: işin niteliği ve bedel türü firmanın seçtiği kalem türünden yazılır; Teknik Müdür kontrolde düzeltebilir. Kabul ölçütünü LGM yazar.
        const es = kalemTuruEsle(k.tur);
        const sr = (await c.query(`INSERT INTO kapsam_satiri (cetvel_ref, satir_kodu, kartela_kodu, kartela_disi, aciklama, isin_niteligi, bedel_turu, miktar, birim, satir_turu, kalem_turu) VALUES ($1,$2,$3,$4,$5,$8,$9,$6,$7,'Ana Kapsam',$10) RETURNING kimlik`,
          [cv.kimlik, `S${String(n + 1).padStart(3, '0')}`, k.kartela, !k.kartela, k.aciklama, k.miktar, k.birim, es.nitelik, es.bedel, k.tur])).rows[0];
        satirKimlik.push(sr.kimlik);
        // YG-662, DMO-5: kartela dışı kalem kuyruğa fiyatla birlikte aşağıda girer (kuyrugaEkle).
      }
      const fno = await altNumara(c, d.dosya_no, 'FFT');
      const ft = (await firmaFiyatTeklifiEkleFirma(c, [fno, e.dosya_ref, e.kurulus_ref, cv.kimlik, await parametre(c, 'firma_teklif_gecerlilik_gun'), o.kullanici])).rows[0]; // YG-1540
      for (const [n, k] of kalemler.entries()) await firmaFiyatKalemiKayitEkle(c, { teklif_ref: ft.kimlik, satir_ref: satirKimlik[n], birim_fiyat_eur: k.fiyat }, []);
      // FKL-K6: Diğer kalem için program branş önerir; ilk maliyet önerisi firmanın bu kalemdeki en son birim fiyatıdır (kaynağı yazılır). Yürüyen işi beklemez.
      for (const [n, k] of kalemler.entries()) if (!k.kartela && !['Malzeme', 'Nakliye', 'Masraf'].includes(k.tur)) await (await import('./kartela_oneri.js')).kuyrugaEkle(c, { dosya: e.dosya_ref, satir: satirKimlik[n]!, aciklama: k.aciklama, birim: k.birim, fiyat: k.fiyat, kaynak: `Çözüm Ortağı birim fiyatı (${fno})` });
      await firmaFiyatTeklifiGuncelleToplamEur(c, [ft.kimlik]);
      const disi = await firmaAralikIsaretle(c, ft.kimlik); // YG-234, FKL-K4: fiyat aralığının üst sınırını aşan kalem işareti LGM ekranında (alt sınırın altı işaretlenmez)
      // F6a-K1: iade edilen sürümün işaretli gizli hasar riski bağı yeni sürüme taşınır (LGM kontrolünde değiştirilebilir).
      const p = (await c.query(`INSERT INTO kesif_paketi (dosya_ref, is_emri_ref, kurulus_ref, surum, firma_raporu_ref, cetvel_ref, firma_teklifi_ref, giren_ref, risk_kesif_ref, risk_rapor_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik, dosya_ref, surum`,
        [e.dosya_ref, e.kimlik, e.kurulus_ref, (onceki?.surum ?? 0) + 1, fr.kimlik, cv.kimlik, ft.kimlik, o.kullanici, onceki?.risk_kesif_ref ?? null, onceki?.risk_rapor_ref ?? null])).rows[0];
      await teklifSayaciBaslat(c, e.dosya_ref); // YG-199
      await paketVarsayilanlari(c, p.kimlik, e.dosya_ref, onceki?.cetvel_ref ?? null); // K32: kabul ölçütü ve kalite kabul sınıfı önerisi (Teknik Müdür yalnız gözden geçirip Onayla der)
      // DMO-12 A (CEO 29.12.2026): gönderim iki ayrı numaralı LGM belgesi üretir (Çözüm Ortağı Teknik Raporu fiyatsız, Çözüm Ortağı Fiyat Teklifi).
      // KOD-2: keşif iş emri gönderimle değil, paketin ortak onayıyla Tamamlandı olur (iade ve revize sırasında Aktif kalır).
      { const { belgeUret } = await import('./belge_uret.js'); await belgeUret(c, { tur: 'Çözüm Ortağı Teknik Raporu', nesne: p.kimlik, dosya: e.dosya_ref }); await belgeUret(c, { tur: 'Çözüm Ortağı Fiyat Teklifi', nesne: p.kimlik, dosya: e.dosya_ref }); }
      await sureBitir(c, { tur: 'Keşif', dosya: e.dosya_ref }); // F2b: keşfi firma yapar; paket gelince keşif süresi biter (Teknik Uzmanın keşif kaydı isteğe bağlıdır)
      const toplam = R2(kalemler.reduce((a, k) => a + R2(k.fiyat * k.miktar), 0));
      await kontrolKartlari(c, p, `Rev.${p.surum} · ${kalemler.length} kalem · Firma toplamı ${tutar(toplam)} EUR${disi ? ` · ${disi} kalem fiyat aralığının üst sınırını aşıyor` : ''}${kalemler.some((k) => !k.kartela) ? ' · Kartela dışı kalem var' : ''} · ${KALEM_TURU.map((t) => [t, kalemler.filter((k) => k.tur === t).length] as const).filter(([, n]) => n).map(([t, n]) => `${t} ${n}`).join(', ')}. Kabul ölçütlerini ve kalite kabul sınıfını yazıp onaylayınız.`);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: onceki ? 'Keşif Paketi Yeniden Gönderildi' : 'Keşif Paketi Gönderildi', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, yeni: { surum: p.surum, rapor: fr.rapor_no, teklif: fno, kalem: kalemler.length, toplam }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Firma Portalı' });
      return { kimlik: p.kimlik, surum: p.surum, raporNo: fr.rapor_no, teklifNo: fno, toplam };
    });
  });

  // ── LGM tarafı: kontrol ve ortak onay (Dosya sayfası) ──
  s.get('/dosya/:id/kesif-paketi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const p = await sonPaket(b.db, 'dosya_ref', id);
    const rollerim = await ekipRolleri(id, o.kullanici);
    // Eski cetvel yolu (Teknik Uzman cetveli) yalnız özel durumlarda: paket yoksa (yurt dışı, eski kayıt, keşif iş emri olmayan dosya) veya ek iş/revizyon için onaylı paket sonrasında.
    const knVar = Boolean((await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [id])).rowCount);
    const eskiKayit = Boolean((await b.db.query(`SELECT 1 FROM firma_teknik_raporu f WHERE f.dosya_ref = $1 AND NOT EXISTS (SELECT 1 FROM kesif_paketi k WHERE k.firma_raporu_ref = f.kimlik) LIMIT 1`, [id])).rowCount);
    const eskiCetvel = p ? p.durum === 'Onaylandı' : (!knVar || eskiKayit);
    if (!p) return { paket: null, eskiCetvel, knVar, rollerim };
    const genel = (await b.db.query(`SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [o.kullanici])).rows.map((r) => r.rol_adi as string);
    const fiyatGorur = rollerim.length > 0 || genel.some((r) => FIYAT_GORUR.includes(r));
    const r = (await b.db.query(`SELECT f.rapor_no, f.inceleme_tarihi::text tarih, f.bulgular, f.onerilen_islemler, f.tahmini_sure_gun sure, f.firma_degerlendirmesi, f.resmi_onay_gerekir, (SELECT coalesce(json_agg(json_build_object('kimlik', e.kimlik, 'ad', e.ad) ORDER BY e.ad), '[]') FROM belge e WHERE e.kimlik = ANY(f.fotograflar)) fotograflar, u.ticari_unvan firma FROM firma_teknik_raporu f JOIN kurulus u ON u.kimlik = f.kurulus_ref WHERE f.kimlik = $1`, [p.firma_raporu_ref])).rows[0];
    const satirlar = (await paketSatirlari(b.db, p)).map((x) => ({ ...x, miktar: Number(x.miktar), teknik_pay: Number(x.teknik_pay), birim_fiyat_eur: fiyatGorur && x.birim_fiyat_eur !== null ? Number(x.birim_fiyat_eur) : undefined, tutar: fiyatGorur && x.birim_fiyat_eur !== null ? R2(Number(x.birim_fiyat_eur) * Number(x.miktar)) : undefined }));
    const trK = await raporKalemleri(b.db, p.firma_raporu_ref); // TRF-1: Teknik Rapor kalemleri ayrı listelenir; fark varsa not
    const isS = satirlar.filter((x) => !['Malzeme', 'Nakliye', 'Masraf'].includes(x.kalem_turu)); // KTR-1: malzeme, nakliye ve masraf Teknik Rapor kalemi değildir, farka sayılmaz
    const ftA = new Set(isS.map(kalemAnahtari)); const trA = new Set(trK.map(kalemAnahtari)); const kalemFarki = trK.length > 0 && (trK.some((k) => !ftA.has(kalemAnahtari(k))) || isS.some((k) => !trA.has(kalemAnahtari(k))));
    // U2-001 (K37): aynı kalemin rapordaki ve teklifteki toplam miktarı farklıysa Teknik Müdür kalem adıyla görür (bilgi; TRF-1 gereği iki liste bağımsızdır).
    const topM = (l: { kartela?: string | null; kartela_kodu?: string | null; aciklama: string; birim: string; miktar: number }[]) => l.reduce((m, k) => m.set(kalemAnahtari(k), { ad: k.aciklama, n: Math.round(((m.get(kalemAnahtari(k))?.n ?? 0) + Number(k.miktar)) * 1000) / 1000 }), new Map<string, { ad: string; n: number }>());
    const trM = topM(trK), ftM = topM(isS); const miktarFarki = [...ftM.entries()].filter(([a, v]) => trM.has(a) && trM.get(a)!.n !== v.n).map(([a, v]) => ({ aciklama: v.ad, rapor: trM.get(a)!.n, teklif: v.n }));
    const iadeRol = p.iade_eden_ref ? (await b.db.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) ORDER BY bitis_zamani IS NULL DESC LIMIT 1`, [id, p.iade_eden_ref, [OM, TM]])).rows[0]?.rol ?? null : null;
    const gecmis = (await b.db.query(`SELECT surum, durum, iade_gerekcesi, iade_zamani FROM kesif_paketi WHERE is_emri_ref = $1 AND kimlik <> $2 ORDER BY surum DESC`, [p.is_emri_ref, p.kimlik])).rows;
    const teklif = p.fiyat_teklifi_ref ? (await b.db.query(`SELECT kimlik, teklif_no, statu, son_onay_makami FROM fiyat_teklifi WHERE kimlik = $1`, [p.fiyat_teklifi_ref])).rows[0] ?? null : null;
    // F4 (ADM-1 A): parasal onay keşif paketinin ortak onay kartında üçüncü imzadır; bekleyen kademenin makamı veya onaylayan son makam rol adıyla görünür.
    const ortak = ortakDurum({ ...p, iade_rol: iadeRol });
    const parasal = teklif ? await parasalImza(b.db, teklif) : null;
    if (parasal) ortak.makamlar.push(parasal as never);
    // F6a-K1: ek keşif paketinde önceden işaretlenmiş gizli hasar riski bağı (kontrolde seçilir; sonra yalnız seçilen metin görünür).
    const ir = p.durum === 'Kontrolde' || riskKodu(p) ? await isaretliRiskler(b.db, id) : { ekPaket: false, riskler: [] };
    const secili = riskKodu(p);
    const risk = { ekPaket: ir.ekPaket, riskler: p.durum === 'Kontrolde' ? ir.riskler : ir.riskler.filter((x) => x.kod === secili), secili };
    return {
      risk,
      revizeIstenebilir: await revizeIstenebilir(b.db, p, o.kullanici), // DMO-10 A
      paket: { kimlik: p.kimlik, surum: p.surum, durum: p.durum, kabulSinifi: p.kabul_sinifi, iadeGerekcesi: p.iade_gerekcesi, iadeRol, rapor: r, raporKalemleri: trK, kalemFarki, miktarFarki, satirlar, firmaToplam: fiyatGorur ? R2(satirlar.reduce((a, x) => a + (x.tutar ?? 0), 0)) : undefined, ortak, gecmis, teklif, parasal },
      asgariSinif: await paketAsgariSinifi(b.db, id, satirlar.map((x) => x.kartela_kodu).filter(Boolean)), birimler: await birimler(), eskiCetvel, knVar, rollerim, fiyatGorur,
      yontemRaporu: Boolean((await b.db.query(`SELECT yontem_raporu_gerekli FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.yontem_raporu_gerekli), // YNT-3
      // KOD-5 (CEO 26.12.2026): izin yazısı (Liman Başkanlığı vb.) gerektiren satırlar önceden bilgi uyarısı olarak görünür; engel değildir.
      izinUyarilari: await (await import('./uyum.js')).kapsamIzinUyarilari(b.db, id, satirlar, (await b.db.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.oncelik === 'Kritik'),
    };
  });

  /** Kontrol eden müdürün paketi (Kontrolde) ve rolleri; değilse yanıt kodu. */
  const kontrolcu = async (id: string, k: string): Promise<{ hata: [number, string] } | { p: any; roller: string[] }> => {
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, k, id))) return { hata: [404, 'Kayıt bulunamadı veya erişim yetkiniz yok.'] };
    const roller = await ekipRolleri(id, k);
    // SDL-K11: kabul ölçütleri, kalite sınıfı, düzeltme, iade ve onay Teknik Müdürün ekranındadır; Operasyon Müdürü paketi yalnız görür.
    if (!roller.includes(TM)) return { hata: [403, roller.length ? 'Keşif paketini Teknik Müdür kontrol eder ve onaylar; Operasyon Müdürü paketi görür, onayı beklenmez.' : 'Keşif paketini dosyanın Teknik Müdürü kontrol eder.'] };
    const p = await sonPaket(b.db, 'dosya_ref', id);
    if (!p || p.durum !== 'Kontrolde') return { hata: [409, 'Kontrol bekleyen keşif paketi bulunmamaktadır.'] };
    return { p, roller };
  };
  /**
   * Onaydan sonra yapılan düzeltme onayı düşürür; SDL-K11'den önceki Operasyon Müdürü onayı da temizlenir. Bölüm 4.1 (CEO 31.12.2026): kart yeniden açılmaz.
   * Düzeltmeyi yalnız Teknik Müdür yapar ve zaten paket ekranındadır; onayı aynı ekrandan yeniden verir (eski K-240 deseninde kendine yeni kart düşüyordu).
   */
  const onaylariDusur = async (c: PoolClient, p: any, neden: string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!p.tm_onay_zamani && !p.om_onay_zamani) return;
    await c.query(`UPDATE kesif_paketi SET om_onay_ref = NULL, om_onay_zamani = NULL, tm_onay_ref = NULL, tm_onay_zamani = NULL WHERE kimlik = $1`, [p.kimlik]);
    await izYaz(c, { eylem: 'Keşif Paketi Onayı Düştü', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, gerekce: `Paket onaydan sonra düzeltildi (${neden}); onay aynı ekrandan yeniden verilir, kart açılmaz.`, sonuc: 'Başarılı' });
  };

  // Satır düzeltmesi ve kabul ölçütü; firmanın birim fiyatı LGM'de değişmez. Her düzeltme eski ve yeni değerle iz kaydına düşer.
  s.post('/dosya/:id/kesif-paketi/satir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { satir?: string; aciklama?: string; miktar?: number | string; birim?: string; nitelik?: string; bedel?: string; tur?: string; teknikPay?: number | string; olculemez?: boolean; olcut?: string; /** KTR-1 */ kalemTuru?: string };
    const k = await kontrolcu(id, o.kullanici); if ('hata' in k) return y.code(k.hata[0]).send({ hata: k.hata[1] });
    const { p } = k;
    if (!g.satir || !UUID.test(g.satir)) return y.code(400).send({ hata: 'Satırı seçiniz.' });
    const s0 = (await b.db.query(`SELECT * FROM kapsam_satiri WHERE kimlik = $1 AND cetvel_ref = $2`, [g.satir, p.cetvel_ref])).rows[0];
    if (!s0) return y.code(404).send({ hata: 'Satır bu pakette bulunamadı.' });
    const lst = await birimler(); const yeni: Record<string, unknown> = {};
    if (g.aciklama !== undefined) { const a = g.aciklama.trim(); if (!a) return y.code(400).send({ hata: 'Açıklama boş bırakılamaz.' }); if (/genel\s*gider|risk\s*pay/i.test(a)) return y.code(400).send({ hata: 'Genel gider ve risk payı ayrı satır olarak yazılmaz; birim fiyatlara dahildir.' }); yeni.aciklama = a; }
    if (g.miktar !== undefined) { const m = sayi(g.miktar); if (!(m > 0)) return y.code(400).send({ hata: 'Miktar sıfırdan büyük olmalıdır.' }); yeni.miktar = R2(m * 1000) / 1000; }
    if (g.birim !== undefined) { const bu = lst.find((v) => v.toLocaleLowerCase('tr') === g.birim!.trim().toLocaleLowerCase('tr')); if (!bu) return y.code(400).send({ hata: `Birim ortak ölçü birimi listesinde yoktur: ${g.birim}. Listeden seçiniz.` }); yeni.birim = bu; } // YG-1257
    if (g.nitelik !== undefined) { if (!NITELIK.includes(g.nitelik)) return y.code(400).send({ hata: 'İşin niteliğini listeden seçiniz.' }); yeni.isin_niteligi = g.nitelik; }
    if (g.bedel !== undefined) { if (!BEDEL.includes(g.bedel)) return y.code(400).send({ hata: 'Bedel türünü listeden seçiniz.' }); yeni.bedel_turu = g.bedel; }
    // KTR-1: Kalem Türü seçilince nitelik ve bedel türü eşlemeyle yazılır; nitelik veya bedel ayrıca değişirse kalem türü yeniden türetilir (aynı kavram tek adla).
    if (g.kalemTuru !== undefined) { if (!KALEM_TURU.includes(g.kalemTuru as KalemTuru)) return y.code(400).send({ hata: 'Kalem türünü listeden seçiniz.' }); const es = kalemTuruEsle(g.kalemTuru as KalemTuru); yeni.kalem_turu = g.kalemTuru; yeni.isin_niteligi = es.nitelik; yeni.bedel_turu = es.bedel; }
    else if (yeni.isin_niteligi !== undefined || yeni.bedel_turu !== undefined) { const kt = kalemTuruTuret(String(yeni.isin_niteligi ?? s0.isin_niteligi), String(yeni.bedel_turu ?? s0.bedel_turu), s0.kalem_turu); if (kt) yeni.kalem_turu = kt; }
    if (g.tur !== undefined) { if (!SATIR_TURU.includes(g.tur)) return y.code(400).send({ hata: 'Satır türünü seçiniz: Ana Kapsam, Opsiyon, Koşullu veya Alternatif.' }); yeni.satir_turu = g.tur; } // YG-196
    if (g.teknikPay !== undefined) { const t = g.teknikPay === '' ? 0 : sayi(g.teknikPay); if (!(t >= 0)) return y.code(400).send({ hata: 'Teknik pay sıfır veya pozitif olmalıdır.' }); yeni.teknik_pay = t; } // YG-196
    if (g.olculemez !== undefined) yeni.olculemez = g.olculemez === true;
    if (g.olcut !== undefined) {
      const ol = g.olcut.trim();
      if (!ol) return y.code(400).send({ hata: 'Kabul Ölçütü boş bırakılamaz; işin hangi durumda tamam sayılacağını yazınız.' }); // YG-137
      if (lst.some((v) => v.toLocaleLowerCase('tr') === ol.toLocaleLowerCase('tr')) || /^\d+([.,]\d+)?\s*\S{0,6}$/.test(ol)) return y.code(400).send({ hata: 'Kabul Ölçütü ölçü birimi veya miktar değildir; işin hangi durumda tamam ve kabul edilmiş sayılacağını yazınız. Örnek: Yüzey düz, 3 kat vernik, kabarma ve akıntı yok.' }); // CÖL-1
      yeni.kabul_olcutu = ol;
    }
    const sutun: Record<string, string> = { aciklama: 'aciklama', miktar: 'miktar', birim: 'birim', isin_niteligi: 'isin_niteligi', bedel_turu: 'bedel_turu', kalem_turu: 'kalem_turu', satir_turu: 'satir_turu', teknik_pay: 'teknik_pay', olculemez: 'olculemez', kabul_olcutu: 'kabul_olcutu' };
    const degisen = Object.keys(yeni).filter((a) => String(s0[a] === null ? '' : a === 'miktar' || a === 'teknik_pay' ? Number(s0[a]) : s0[a]) !== String(yeni[a]));
    if (!degisen.length) return { degisen: 0 };
    return islem(async (c) => {
      const kp = (await c.query(`SELECT * FROM kesif_paketi WHERE kimlik = $1 FOR UPDATE`, [p.kimlik])).rows[0];
      if (kp.durum !== 'Kontrolde') throw hata(409, 'Paket bu arada sonuçlandı; sayfayı yenileyiniz.');
      const set = degisen.map((a, n) => `${sutun[a]} = $${n + 2}`).join(', ');
      await c.query(`UPDATE kapsam_satiri SET ${set} WHERE kimlik = $1`, [s0.kimlik, ...degisen.map((a) => yeni[a])]);
      if (degisen.includes('miktar')) await firmaFiyatTeklifiGuncelleToplamEur(c, [p.firma_teklifi_ref]); // firma birim fiyatı değişmez; toplam miktarla güncellenir
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Paketi Düzeltmesi', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, eski: { satir: s0.satir_kodu, ...Object.fromEntries(degisen.map((a) => [a, s0[a]])) }, yeni: { satir: s0.satir_kodu, ...Object.fromEntries(degisen.map((a) => [a, yeni[a]])) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await onaylariDusur(c, kp, `${s0.satir_kodu} satırı`);
      return { degisen: degisen.length };
    });
  });

  // Kalite kabul sınıfı (A–D); kalite planı kuralındaki alt sınır uygulanır (YG-281).
  s.post('/dosya/:id/kesif-paketi/sinif', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { sinif } = (i.body ?? {}) as { sinif?: string };
    const k = await kontrolcu(id, o.kullanici); if ('hata' in k) return y.code(k.hata[0]).send({ hata: k.hata[1] });
    const { p } = k;
    if (!['A', 'B', 'C', 'D'].includes(sinif ?? '')) return y.code(400).send({ hata: 'Kalite kabul sınıfını seçiniz: A, B, C veya D.' });
    const as = await paketAsgariSinifi(b.db, id, (await paketSatirlari(b.db, p)).map((x) => x.kartela_kodu).filter(Boolean));
    if (as.sinif && sinif! > as.sinif) return y.code(400).send({ hata: `Bu dosyada kabul sınıfı en az ${as.sinif} olmalıdır (${as.neden}).` });
    if (p.kabul_sinifi === sinif) return { kabulSinifi: sinif };
    return islem(async (c) => {
      const kp = (await c.query(`SELECT * FROM kesif_paketi WHERE kimlik = $1 FOR UPDATE`, [p.kimlik])).rows[0];
      if (kp.durum !== 'Kontrolde') throw hata(409, 'Paket bu arada sonuçlandı; sayfayı yenileyiniz.');
      await c.query(`UPDATE kesif_paketi SET kabul_sinifi = $2 WHERE kimlik = $1`, [p.kimlik, sinif]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Paketi Düzeltmesi', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, eski: { kabulSinifi: kp.kabul_sinifi }, yeni: { kabulSinifi: sinif }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await onaylariDusur(c, kp, 'kalite kabul sınıfı');
      return { kabulSinifi: sinif };
    });
  });

  // F6a-K1 (CEO 28.12.2026, B): ek keşif paketini önceden işaretlenmiş gizli hasar riskine bağlama (boş: yeni bulgu). Bağ değişirse iki onay yenilenir (ikisi de bağı görerek onaylar).
  s.post('/dosya/:id/kesif-paketi/risk', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { risk } = (i.body ?? {}) as { risk?: string | null };
    const k = await kontrolcu(id, o.kullanici); if ('hata' in k) return y.code(k.hata[0]).send({ hata: k.hata[1] });
    const { p } = k;
    const ir = await isaretliRiskler(b.db, id);
    if (!ir.ekPaket) return y.code(409).send({ hata: 'Gizli hasar riski bağı yalnız onaylı ana teklifi olan dosyadaki ek keşif paketinde seçilir.' });
    const kod = String(risk ?? '').trim();
    if (kod && !ir.riskler.some((x) => x.kod === kod)) return y.code(400).send({ hata: 'Ana teklif kararından önce keşif kaydında veya teknik raporda işaretlenmiş risklerden birini seçiniz; ilgisi yoksa Yeni Bulgu seçiniz.' });
    if (kod === riskKodu(p)) return { risk: kod };
    const [tur, ref] = kod ? kod.split(':') as [string, string] : ['', ''];
    return islem(async (c) => {
      const kp = (await c.query(`SELECT * FROM kesif_paketi WHERE kimlik = $1 FOR UPDATE`, [p.kimlik])).rows[0];
      if (kp.durum !== 'Kontrolde') throw hata(409, 'Paket bu arada sonuçlandı; sayfayı yenileyiniz.');
      await c.query(`UPDATE kesif_paketi SET risk_kesif_ref = $2, risk_rapor_ref = $3 WHERE kimlik = $1`, [p.kimlik, tur === 'kesif' ? ref : null, tur === 'rapor' ? ref : null]);
      const metin = (x: string) => ir.riskler.find((r) => r.kod === x)?.metin ?? 'Yeni Bulgu';
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Paketi Düzeltmesi', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, eski: { gizliHasarRiski: metin(riskKodu(kp)) }, yeni: { gizliHasarRiski: metin(kod) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await onaylariDusur(c, kp, 'gizli hasar riski bağı');
      return { risk: kod };
    });
  });

  // SDL-K11 (CEO 31.12.2026): paketi yalnız Teknik Müdür onaylar; onayla paket kesinleşir. Operasyon Müdürünün ortak onayı kalktı (aynı kişinin iki rolü taşıması engel değildir).
  s.post('/dosya/:id/kesif-paketi/onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const k = await kontrolcu(id, o.kullanici); if ('hata' in k) return y.code(k.hata[0]).send({ hata: k.hata[1] });
    const { p } = k;
    const rol = TM;
    const satirlar = await paketSatirlari(b.db, p);
    const olcutsuz = satirlar.filter((x) => !x.kabul_olcutu?.trim() && !OLCUTSUZ_KALEM.includes(x.kalem_turu)); // K32 (U1-039): malzeme, nakliye ve masraf ölçüt istemez
    if (olcutsuz.length) return y.code(409).send({ hata: `${olcutsuz.length} satırda Kabul Ölçütü eksik: ${olcutsuz.map((x) => x.satir_kodu).join(', ')}. Satırın Kabul Ölçütü alanını doldurup Kaydet deyiniz; ölçütsüz iş fiyatlanmaz ve atanmaz.`, eksik: olcutsuz.map((x) => x.satir_kodu) }); // YG-137, CÖL-1
    if (!p.kabul_sinifi) return y.code(409).send({ hata: 'Kalite kabul sınıfını seçiniz.' });
    { const as = await paketAsgariSinifi(b.db, id, satirlar.map((x) => x.kartela_kodu).filter(Boolean)); if (as.sinif && p.kabul_sinifi > as.sinif) return y.code(409).send({ hata: `Bu dosyada kabul sınıfı en az ${as.sinif} olmalıdır (${as.neden}).` }); }
    if (p.tm_onay_zamani) return y.code(409).send({ hata: 'Onayınız kayıtlıdır.' });
    // YNT-3 (CEO 01.01.2027, A): tek işaretleme noktası; onayla birlikte gelen "Onarım yöntem raporu gerekli" kutusu dosyaya yazılır (gönderilmezse değişmez, varsayılan Gerekmez).
    const yontem = (i.body as { yontemRaporu?: unknown } | undefined)?.yontemRaporu; const yontemVar = typeof yontem === 'boolean';
    const iz: IzBaglami = { aktor: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id };
    return islem(async (c) => {
      const kp = (await c.query(`SELECT * FROM kesif_paketi WHERE kimlik = $1 FOR UPDATE`, [p.kimlik])).rows[0];
      if (kp.durum !== 'Kontrolde') throw hata(409, 'Paket bu arada sonuçlandı; sayfayı yenileyiniz.');
      const g = (await c.query(`UPDATE kesif_paketi SET tm_onay_ref = $2, tm_onay_zamani = now() WHERE kimlik = $1 AND tm_onay_zamani IS NULL RETURNING *`, [p.kimlik, o.kullanici])).rows[0];
      if (!g) throw hata(409, 'Onayınız kayıtlıdır.');
      if (yontemVar) await c.query(`UPDATE dosya SET yontem_raporu_gerekli = $2 WHERE kimlik = $1`, [id, yontem]); // YNT-3
      if (yontem === true) await (await import('./yontem_raporu.js')).yontemHazirlaKartiAc(c, id); // YNT-3: Hazırla görevi yalnız kutu işaretlenince açılır
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Paketi Onayı', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, yeni: { makam: rol, surum: p.surum, ...(yontemVar ? { onarimYontemRaporu: yontem ? 'Gerekli' : 'Gerekmez' } : {}) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await kartlariKapat(c, { tur: KART, nesne: p.kimlik, sahipKullanici: o.kullanici, durum: ['Bekliyor'] });
      await kartlariKapat(c, { tur: KART, nesne: p.kimlik, durum: ['Bekliyor'] }); // SDL-K11: önceden Operasyon Müdürüne açılmış kart da kapanır
      const r = await kesinlestir(c, g, iz);
      return { durum: 'Onaylandı', onaylayan: rol, bekleyen: null, teklif: r.teklif, teklifNotu: r.teklifNotu };
    });
  });

  // Gerekçeyle firmaya iade: firma aynı ekranda düzeltip yeni sürümle gönderir.
  /**
   * DMO-10 A (CEO 29.12.2026): keşif paketi onaylandıktan sonra, teklif henüz karar almadan Dosya Sorumlusu firmadan gerekçeyle revize teklif ister. Paket "İade Edildi"
   * olur; firmanın keşif iş emri sayfasındaki Rapor adımı önceki rapor, kalem ve fiyatlar dolu olarak yeniden açılır. Firma gönderince yeni sürüm olağan LGM kontrolü
   * ve ortak onaydan geçer; onaylanınca LGM fiyat teklifi DMO-4 kuralıyla kendiliğinden revize olur (önceki sürüm Yerine Geçti, bekleyen onay talebi düşer).
   */
  s.post('/dosya/:id/kesif-paketi/revize-iste', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const p = await sonPaket(b.db, 'dosya_ref', id);
    if (!p || !(await revizeIstenebilir(b.db, p, o.kullanici))) return y.code(409).send({ hata: 'Revize teklif, keşif paketi onaylandıktan sonra ve teklif karar almadan önce dosyanın Dosya Sorumlusunca istenir. Karar verilmiş teklifte ek iş için ek teklif yolu kullanılır.' });
    if (!gerekce?.trim() || gerekce.trim().length < 5) return y.code(400).send({ hata: 'Revize isteme gerekçesini yazınız; firma düzeltmeyi bu gerekçeye göre yapar.' });
    return islem(async (c) => {
      const metin = `LGM revize teklif istedi: ${gerekce.trim()}. Düzeltip yeniden gönderiniz.`;
      if (!(await c.query(`UPDATE kesif_paketi SET durum = 'İade Edildi', iade_gerekcesi = $2, iade_eden_ref = $3, iade_zamani = now() WHERE kimlik = $1 AND durum = 'Onaylandı'`, [p.kimlik, metin.slice(0, 1000), o.kullanici])).rowCount) throw hata(409, 'Paket bu arada değişti; sayfayı yenileyiniz.');
      const e = (await c.query(`SELECT kimlik, is_emri_no FROM is_emri WHERE kimlik = $1`, [p.is_emri_ref])).rows[0];
      const firma = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [p.kurulus_ref])).rows.map((x) => x.kullanici_ref as string);
      await bildir(c, { olay: `kesif-paketi-revize:${p.kimlik}`, kullanicilar: firma, baslik: `${e.is_emri_no} · LGM Revize Teklif İstedi`, ozet: gerekce.trim().slice(0, 300), eposta: true });
      for (const k of firma) await kartAc(c, { tur: 'Revize Teklif İstendi', kategori: 'islem', baslik: `${e.is_emri_no} · Revize Teklif İstendi`, ozet: `${gerekce.trim().slice(0, 200)} · İş emrinin Rapor adımında düzeltip yeniden gönderiniz.`, sahipKullanici: k, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, ayrik: [p.kimlik] });
      // T3-002: revize istenince eski teklifin bekleyen parasal onay kartı geri çekilir ve sigortaya bekleyen gönderimi iptal edilir.
      if (p.fiyat_teklifi_ref) {
        await kartlariKapat(c, { tur: 'Fiyat Teklifi', nesne: p.fiyat_teklifi_ref, durum: ['Bekliyor', 'İade Edildi'] }, 'Geri Çekildi');
        await (await import('./sigorta_gonderim.js')).bekleyenGonderimiIptalEt(c, 'Fiyat Teklifi', p.fiyat_teklifi_ref, 'Firmadan revize teklif istendi');
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firmadan Revize Teklif İstendi', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, yeni: { surum: p.surum }, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'İade Edildi' };
    });
  });
  s.post('/dosya/:id/kesif-paketi/iade', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    const k = await kontrolcu(id, o.kullanici); if ('hata' in k) return y.code(k.hata[0]).send({ hata: k.hata[1] });
    const { p } = k;
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'İade gerekçesini yazınız; firma düzeltmeyi bu gerekçeye göre yapar.' });
    return islem(async (c) => {
      const r = await c.query(`UPDATE kesif_paketi SET durum = 'İade Edildi', iade_gerekcesi = $2, iade_eden_ref = $3, iade_zamani = now(), om_onay_ref = NULL, om_onay_zamani = NULL, tm_onay_ref = NULL, tm_onay_zamani = NULL WHERE kimlik = $1 AND durum = 'Kontrolde'`, [p.kimlik, gerekce.trim(), o.kullanici]);
      if (!r.rowCount) throw hata(409, 'Paket bu arada sonuçlandı; sayfayı yenileyiniz.');
      await kartlariKapat(c, { tur: KART, nesne: p.kimlik, durum: ['Bekliyor'] });
      const e = (await c.query(`SELECT is_emri_no FROM is_emri WHERE kimlik = $1`, [p.is_emri_ref])).rows[0];
      const firma = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [p.kurulus_ref])).rows.map((x) => x.kullanici_ref as string);
      await bildir(c, { olay: `kesif-paketi-iade:${p.kimlik}`, kullanicilar: firma, baslik: `${e.is_emri_no} · Teknik Rapor ve Fiyat Teklifi Düzeltme Bekliyor`, ozet: gerekce.trim().slice(0, 300), eposta: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Paketi Firmaya İade Edildi', nesneTuru: 'Keşif Paketi', nesneKimligi: p.kimlik, yeni: { surum: p.surum }, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'İade Edildi' };
    });
  });
}

/**
 * T3-004 kurulum eşitlemesi: aynı keşif iş emri veya dosyada yeni paket gelince eski "Kontrolde" paket sahipsiz kalıyordu. Dosyanın en son paketi dışındaki Kontrolde paketler
 * Yerine Geçti olur, kontrol kartları Yerine Geçti ile kapanır (ikinci çalıştırmada 0).
 */
export async function t3PaketEsitle(c: PoolClient): Promise<number> {
  const l = (await c.query(`UPDATE kesif_paketi p SET durum = 'Yerine Geçti' WHERE p.durum = 'Kontrolde' AND p.kimlik <> (SELECT x.kimlik FROM kesif_paketi x WHERE x.dosya_ref = p.dosya_ref ORDER BY x.olusturma_zamani DESC, x.surum DESC LIMIT 1) RETURNING p.kimlik`)).rows.map((r) => r.kimlik as string);
  if (l.length) await kartlariKapat(c, { tur: KART, nesne: l, acik: true }, 'Yerine Geçti');
  return l.length;
}

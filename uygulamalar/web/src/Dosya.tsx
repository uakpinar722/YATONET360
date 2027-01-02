import { virgulle } from './ceviri';
import { ZorunluNotu } from './ZorunluNotu';
import { IndirmeIzgara } from './Indirme';
import { useGeriYakala } from './geriYakala';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { UlkeSecimi } from './ListeKutusu';
import { IlerlemeCubugu } from './Grafik';
import { EksikSatiri, ilkEksigeGit } from './Eksik';
import { Blok, DosyaBaglami, OturumBaglami, bekleyenSayilari, bolumKimligi } from './SiradakiAdim';
import { hedefeGit } from './TakilanAdim';
import { FotografListesi } from './FotografListesi';
import { bolumAc } from './DosyaBag';
import { bekleyenIhbar, ihbarAlindi } from './DosyaBag';
import { MARKA_YARDIM, MARKA_YARDIM_HASAR, MarkaModelAlani, markaBilinir, markaHazir, type MarkaGirdisi, type Model } from './YatMarka';
import { TahrikSecimi, tahrikEksik } from './TahrikSecimi';
import { tahrikGoster } from './tahrik';
import { DurumSatiri } from './DurumSatiri';
import { Aciklama, ay } from './Aciklama';
import { TamamlanacakBilgiler } from './TamamlanacakBilgiler';
import { BOLUM_SIMGE, BOLUM_TONU, hatirlatilabilir, isCumlesi, isDugmesi, isSirala } from './isListesi';
import { EImza } from './EImza';
import { STablo, durumRenk, DOSYA_STATU_RENK, veriSirala, type Sira } from './SiraliTablo';
import { AD, AlanIzgara, OzetTanim, type OzetSatiri } from './AlanDeger';
import { YzOneriler } from './YzOneriler';
import { ParcaliSatir } from './ParcaliSatir';
import { Bos } from './Bos';
import { YatEkipmani, type Ekipman } from './YatEkipmani';
import { IzinKapisi, SahaKonumu } from './Izinler';
import { HasarBolgesi } from './HasarBolgesi';
import { Olcum } from './Olcum';
import { IsEmriSec, UretenSec } from './IsEmriBag';
import { OnayaGonder } from './Dugme';
import { GarantiYanit } from './GarantiYanit';
import { KontrolListeleri } from './KontrolListeleri';
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSigortaAdlari } from './SigortaListesi';
import { ListeKutusu } from './ListeKutusu';
import { useSayfa } from './Sayfalama';
import { DIGER_YER, useYerAdlari, yerEslesme } from './YerListesi';
import { ApiHatasi, belgeGonder, istek, type Ben } from './api';
import { useAyrintiGecmisi } from './ayrintiGecmisi';
import { TaslakNotu, taslakTemizle, useTaslakDurum } from './taslak'; // DMO-6
import { KayitSecici } from './KayitSecici';
import { FirmaAdaylari, TicariBolumu } from './Ticari';
import { BOS_BEYAN, MulkiyetAlanlari, beyanGovdesi, type MulkiyetBeyani } from './MulkiyetAlanlari'; // SDL-K7
import { KaliteBolumu, RaporBolumu, SigortaEposta, SigortaGonderimBolumu, TedarikBolumu, YatDegeriBolumu } from './Kalite';
import { TeklifTalebiBolumu, TesisIslemleri } from './Portallar';
import { MusteriTalimati } from './MusteriTalimati';
import { VeriDuzeltme } from './VeriDuzeltme';
import { KonuHedef, KonuIslem } from './KonuIslem';
import { BelgeInceleme } from './BelgeInceleme';
import { Malikler } from './Malikler';
import { SahipDevri } from './SahipDevri';
import { IsDurdur } from './IsDurdur';
import { KapsamToplantisi } from './KapsamToplantisi';
import { AcilDegerlendirme } from './AcilDegerlendirme';
import { GarantiMali } from './GarantiMali';
import { Yediemin } from './Yediemin';
import { BulunduguTesis } from './BulunduguTesis';
import { DosyaEksperi } from './Eksper';
import { sayiOku, tarih as gunBicim, isoZaman, tarihSaat, dosyaEt } from './bicim';
import { FotoYonu } from './FotoYonu';
import { IcKayitlar, PdfMini } from './IcKayitlar';
import { AraDugmesi } from './Santral';
import { KesintiKayitlari } from './KesintiKaydi';
import { GoruntuluGorusme } from './Goruntulu';
import { Bolum, SoruIpucu, Talimat } from './BolumAciklama';
import { KapanisOzeti } from './KapanisOzeti';
import { TeknikKabul } from './TeknikKabul';
import { yabanciBayrakliMi } from './bayrak';
/** ADM45-K2 (CEO 27.12.2026): ilerleme özetini isteyebilen taraf rolleri (API teslim_ek.ts ACENTE_ROLLERI ile aynı). */
const ACENTE_ROLLERI = ['Sigorta Brokeri', 'Sigorta Acentesi', 'Sigorta Brokeri / Acentesi'];

interface Secenek { kanallar: string[]; turler: string[]; yetki: string[]; sorular: string[]; tekneTuru: string[]; govde: string[]; klas: string[]; sifat: string[]; oncelikler: string[] }
interface IhbarSatir { kimlik: string; talep_no: string; statu: string; ilk_siniflandirma?: string | null; eksik_bilgiler?: string[]; oncelik: string; ihtiyac_tanimi: string; iletisim_kisileri?: string | null; yat_mevcut_konumu: string; bildirim_alinma_zamani: string; ilk_yanit_zamani: string | null; talep_sahibi_adi: string; yat_adi: string; ilk_yanit_son: string | null }
interface DosyaSatir { kimlik: string; dosya_no: string; statu: string; asama: string | null; oncelik: string; konum: string; yat_adi: string; dosya_sorumlusu: string | null; beklemede: string | null; sonraki_son: string | null; /** U5-Y05 (K40) */ arsivde?: boolean }
interface Sure { tur: string; baslangic: string; bitis: string; kaydirma_notu: string | null; tamamlanma: string | null; renk: 'yeşil' | 'sarı' | 'kırmızı' | null; baslangic_olayi?: string | null; sure_birimi?: string; sozlesme?: string | null }
interface Ekip { kimlik: string; rol: string; ad_soyad: string; kullanici: string }
interface Bekleme { kimlik: string; neden: string; hedef_tarih: string; sayac_durur: boolean; uzatma_sayisi: number; olusturma_zamani: string; kaldirilma_zamani: string | null; sorumlu: string; gun45_karari?: string | null; karar45_bekliyor?: boolean }
interface Konu { kimlik: string; surum?: number; konu_no: string; baslik: string; statu: string; hedef_tarih: string; sahip: string; gecikmis: boolean; asama?: string | null; kabul_olcutu?: string | null; gerekli_belge?: string | null; konu_turu?: string }
interface Belge { kimlik: string; ad: string; belge_turu: string; is_emri_no?: string | null; ureten?: string; paylasim?: string; surumler: { no: number; durum: string; yururluk?: string | null }[] }
interface DosyaAyrinti extends DosyaSatir { /** AŞM-1 */ elleAsama?: boolean; /** U1-018 (K33) */ kapiEngeli?: string | null; /** KŞF-1 (K34) */ kesifEngeli?: string | null; /** KŞF-Z1 */ kesifFirmasiGerekir?: boolean; /** U2-020 (K37) */ knBekleyen?: 'yanit' | 'rapor' | null; /** Karar 114 */ kesifsiz_teklif_izni?: { rol: string; zaman: string; gerekce: string } | null;
  /** F5a-B8 */ acilAcilis?: { gerekce: string | null; hedef: string | null; asildi: boolean } | null; eksikMalik?: string[];
  musteri_turu: string; musteri_turu_aciklama?: string | null; dosya_niteligi: string; kisa_teknik_tanim: string; zorluk_katsayisi: string; bireysel6502: boolean; rollerim: string[]; yetki: { dosyaSorumlusu: boolean; sigortaAdresi: boolean; musteriTuru: boolean; eksper?: boolean; /** Karar 114 */ kesifsizIzin?: boolean }; /** F3 */ eksikYat?: string[]; /** F3-K1 A */ eksikKlas?: string[]; eksikDosya?: string[]; ekipOnerisi?: EkipOnerisi | null; izinler: string[]; ustAtamaIzinleri?: string[]; calisma_durduruldu?: boolean; dosya_sorumlusu_ref: string | null; hasar_ilerleyebilir: boolean; vefat_isareti: boolean; yurt_disi?: boolean; ulasim_plani_zamani?: string | null;
  kapsam_6502?: boolean; gerceklesme?: { fiziksel: number | null; /** SDL-K13 */ fizikselDurum?: string | null; finansal: number | null }; durdurulanIsler?: { no: string; neden: string | null }[]; yat: { yat_adi: string; kayit_surumu?: number; /** KUL-1 */ kullanim_amaci?: string | null; klas_durumu?: string | null; klas_kurulusu?: string | null; tabi_kod?: string | null; sicil_limani?: string | null; tur: string | null; marka: string | null; model: string | null; /** U2-009 */ marka_model_ref?: string | null; marka_diger?: string | null; model_diger?: string | null; tam_boy_m: string | null; govde_malzemesi: string | null; govde_eslemesi?: { kontrolListesi: string | null; tur: string; branslar: string[] } | null; tahrik_turu: string | null; bayrak: string | null; gecici_kayit: boolean; katalog_teyit: string | null; kimlik?: string; turkiye_kalis_bitis?: string | null; yabanci_yat_belgesi?: string | null; yabanci_yat_belge_no?: string | null; yabanci_yat_belge_gecerlilik?: string | null; gecici_ithalat_bitis?: string | null; kislama_yeri?: string | null; mmsi?: string | null; mulkiyet_turu?: string | null; takyidat?: string[]; lehtar_adi?: string | null; motor_adedi?: number | null; motor_marka_model?: string | null; motor_gucu_hp?: string | null; lehtar_var?: boolean; lehtar_muvafakati_ref?: string | null };
  talep: { talep_sahibi_adi: string; talep_sahibi_turu: string; ihbar_yetki_durumu: string; yat_mevcut_durumu: string };
  musteri_risk_olayi?: string | null; /** RK2-A */ eksikBelge?: string[]; taraflar: { kimlik: string; taraf_rolu: string; kisi_adi_soyadi: string; telefon: string | null; eposta: string | null; /** ADM45-K2 */ ilerleme_ozeti_ister?: boolean; tarama_sonucu?: string | null; baslangic_zamani?: string | null; diger_dosya?: number }[];
  sigorta: { sigortaci_adi: string | null; sigorta_hasar_dosya_no: string | null; yat_adi?: string | null; police_no: string | null; eposta: string | null; onay_yetkilisi_eposta: string | null } | null;
  ekip: Ekip[]; sureler: Sure[]; teklifAdimlari?: { adim: string; son: string | null; tamamlandi: string | null }[]; bekleme: Bekleme[]; konular: Konu[]; yapilacaklar: { git?: { bolum?: string; dis?: string; yer?: string; not?: string }; is: string; sorumlu: string; kisi?: string | null; engel?: boolean; hedef?: string | null; form?: { hedef: string; rol?: string }; kart?: string; ustRol?: string | null; hatirlatma?: string | null; bitir?: boolean; /** U6-Y06 (K42) */ bilgi?: boolean }[];
  gecmis: { yeni_statu: string; yeni_asama: string | null; gerekce: string; olusturma_zamani: string; yapan: string | null; sonraki_sorumlu_rol: string | null; tamamlanan_kosullar?: string[] | null; belgeler?: string[] | null }[];
}
const saat = (s: string) => tarihSaat(s);
const gun = (s: string) => s.split('-').reverse().join('.');
/** BAY-1: iş satırındaki son tarih KRT-2 durum diliyle: gecikmişse kırmızı "⏱ n gün gecikti" (24 saatten azsa "n sa"), değilse "Son: gg.aa ss:dd" (24 saat içindeyse turuncu). */
function IsSonDurum({ hedef }: { hedef: string }) {
  const t = new Date(hedef); if (Number.isNaN(t.getTime())) return null; const gecen = Date.now() - t.getTime();
  if (gecen > 0) { const sa = Math.max(1, Math.floor(gecen / 3_600_000)); return <span className="kart-son ks-gec" title={`Son Tarih: ${saat(hedef)}`}><span aria-hidden="true">⏱ </span>{sa >= 24 ? `${Math.floor(sa / 24)} gün` : `${sa} sa`} gecikti</span>; }
  const kisa = t.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).replace(',', '');
  return <span className={`kart-son${-gecen <= 24 * 3_600_000 ? ' ks-yakin' : ''}`} title={`Son Tarih: ${saat(hedef)}`}>Son: {kisa}</span>;
}
/** K32 (U1-067): zorunlu form satırları iş sayılmaz; hiçbir adımı bekletmez, durumları Zorunlu Formlar bölümündedir. */
// U6-Y06 (K42): Bugün dışı izleme kartı (ör. Garanti İzleme) da iş sayılmaz; "iş kaldı" sayısına, Sıradaki Adıma ve son tarihe girmez, ayrı bilgi satırıdır.
const asamaIsleri = <T extends { is: string; bilgi?: boolean }>(l: T[]) => l.filter((x) => !x.is.startsWith('Form Bekleniyor: ') && !x.bilgi);
/** U6-Y06: izleme adı "LGM-… · Garanti İzleme" başlığından; dosya no zaten sayfanın başlığındadır. */
const izlemeAdi = (b: string) => b.replace(/^LGM-d{4}-d{2}-d{4}s*·s*/u, '');
const ASAMALAR = ['Keşif', 'Teklif', 'Onay', 'Uygulama', 'Kontrol', 'Teslim'];
/**
 * EKS-3 (CEO 19.12.2026): dosyanın aşamasına (Aktif statüde) veya statüsüne ait bloklar; bu bloklar "Bu Aşamada" rozetiyle açık başlar, diğerleri kapalıdır.
 * Kaynak koddaki mevcut kurallardır, yeni kural yoktur:
 * - Açılış Kontrolünde: yapılacaklar ekip atamaları ile boy ve gövde malzemesidir (api dosya.ts yapilacaklar).
 * - Keşif: Teklife geçiş kapısı tamamlanmış keşif, eksiksiz keşif fotoğrafı (genel kalemler ve bulgu bölgeleri) ile marka, boy, gövde ve tahrik ister (api saha.ts, dosya.ts); Keşif bloğunun işlemleri yalnız bu aşamada açılır.
 * - Teklif ve Onay: teklif adımları sunucudan gelir; Uygulamaya geçiş kapısı onaylanmış fiyat teklifi ister; cetvel teklifin dayanağıdır.
 * - Uygulama: Kontrole geçiş kapısı tamamlanmış ve teknik kabulü yapılmış iş emri ister; fotoğraf aşamaları İş Öncesi, Ara ve Sonrası; dönem günü iç ilerleme raporu görevi düşer (api ic_ilerleme.ts).
 * - Kontrol: Teslime geçiş kapısı tamamlanmış kontrol listesi ister.
 * - Teslim: teslim onayı Ödeme ve Fatura bloğundan yalnız Teslim aşamasında gönderilir (api ticari.ts); kapanış aşamaları teslim tutanağı, kapanış kontrolü ve mali kapanıştır (api kalan.ts); Teslim fotoğrafı.
 * - Kontrollü Askıda, Teknik Kapalı, Kapalı: bekleme, askı kaydı, kapanış, garanti ve yeniden açma blokları.
 * Ayrıca: süresi geçen veya yaklaşan süre varsa Süreler, yapılacak işin formu hangi bloktaysa o blok, bekleyen iş kartı olan blok da öne çıkar.
 */
const ASAMA_BLOKLARI: Record<string, string[]> = {
  'Açılış Kontrolünde': ['Dosya Ekibi', 'Yat'],
  Keşif: ['Keşif', 'Bulgular', 'Yönlendirmeli Fotoğraf', 'Yat'],
  Teklif: ['Teklif Adımları', 'Kapsam ve Metraj Cetveli', 'Fiyat Teklifleri'],
  Onay: ['Teklif Adımları', 'Fiyat Teklifleri'],
  Uygulama: ['İş Emirleri', 'Teknik Kabul', 'Yönlendirmeli Fotoğraf', 'İç İlerleme Raporu'],
  Kontrol: ['Teknik Kabul', 'Kontrol Listeleri'],
  Teslim: ['Ödeme ve Fatura', 'Teslim', 'Dosya Kapanış Özeti', 'Kapanış Aşamaları', 'Yönlendirmeli Fotoğraf'],
  'Kontrollü Askıda': ['Beklemede İşareti', 'Dosya Askı, İptal, Fesih ve Devir Kaydı'], // BLG-1: bölüm başlığıyla aynı ad (önekli ad bulunamıyordu)
  'Teknik Kapalı': ['Dosya Kapanış Özeti', 'Kapanış Aşamaları', 'Ödeme ve Fatura', 'Garanti ve Şikâyet'],
  Kapalı: ['Kapanış Aşamaları', 'Garanti ve Şikâyet', 'Yeniden Açma Talebi'],
};
const TUM_BOLUMLER = 'yatonet-dosya-tum-bolumler';
const EKIP_ROLLERI = ['Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Müdürü', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür', 'Saha Koordinatörü', 'Kalite Uzmanı', 'Yedek Kalite Uzmanı', 'Tedarik Uzmanı'];
const BEKLEME = ['Bilgi', 'Uzman Görüşü', 'Eksper', 'Sigorta Onayı', 'Müşteri Kararı', 'Parça', 'Hava', 'Erişim', 'Ödeme', 'Sigorta Kararı', 'Muvafakat'];

/** YG-034, YG-035: renk risk düzeyine göre. YG-1579: Kritik kırmızı, Normal ve Planlı gri; Yüksek YG-035 (K-153) ölçeğiyle turuncu (CEO 11.12.2026). */
/** KUL-1 (CEO 31.12.2026): yat kullanım amacı; kayıt değerleri 'Özel' / 'Ticari' (ihbar.ts, vergi.ts), ekranda iki dilli etiket. */
const KULLANIMLAR: readonly (readonly [string, string])[] = [['Özel', 'Özel (Private)'], ['Ticari', 'Ticari (Charter)']];
const KULLANIM_ETIKETI: Record<string, string> = Object.fromEntries(KULLANIMLAR);
export const Oncelik = ({ o }: { o: string }) => <span className={`oncelik o-${o === 'Kritik' ? 'k' : o === 'Yüksek' ? 'y' : o === 'Normal' ? 'n' : o === 'Planlı' ? 'p' : 'g'}`}>{o}</span>; // CEO 11.12.2026: K-153 ölçeği tam (Planlı yeşil, Normal sarı, Yüksek turuncu, Kritik kırmızı)
/** CEO 11.12.2026: dosya statüsü renkli rozet. */
export const STATU_RENK: Record<string, string> = DOSYA_STATU_RENK; // CEO 30.12.2026: dosya statüsü kendi renginde kalır (Kapalı gri, Teknik Kapalı lacivert); diğer durum rozetleri durumRenk
/**
 * CEO 15.12.2026: dosya süreleri tabloda; durum rozeti (Tamamlandı, Süresinde, Yaklaşıyor, Süresi Geçti), kalan/geçen süre, başlangıç olayı, son tarih ve sözleşme taahhüdü ayrı sütunlarda.
 */
function SureTablosu({ l }: { l: Sure[] }) {
  const simdi = Date.now();
  const fark = (ms: number) => { const dk = Math.round(Math.abs(ms) / 60000); const g = Math.floor(dk / 1440), sa = Math.floor((dk % 1440) / 60), d = dk % 60; return [g && `${g} Gün`, sa && `${sa} Saat`, !g && d && `${d} Dakika`].filter(Boolean).join(' ') || '1 Dakikadan Az'; };
  return <div className="tablo"><STablo className="kartli sure-tablo"><thead><tr><th>Süre</th><th className="sut-dar">Durum</th><th className="sut-dar">Başlangıç</th><th className="sut-dar">Son Tarih</th><th className="sut-dar">Sözleşme Taahhüdü</th></tr></thead>
    <tbody>{l.map((x) => { const kalan = new Date(x.bitis).getTime() - simdi;
      const [sinif, et] = x.tamamlanma ? ['yesil', 'Tamamlandı'] : kalan < 0 ? ['kirmizi', `Süresi Geçti · ${fark(kalan)}`] : x.renk === 'kırmızı' ? ['kirmizi', `${fark(kalan)} Kaldı`] : x.renk === 'sarı' ? ['sari', `${fark(kalan)} Kaldı`] : ['lac', `${fark(kalan)} Kaldı`];
      return <tr key={x.tur}><td data-ad="Süre"><b>{x.tur}</b></td>
        <td data-ad="Durum" className="sut-dar"><em className={`rozet ${sinif}`}>{et}</em></td>
        <td data-ad="Başlangıç" className="sut-dar"><span className="sure-hucre">{saat(x.baslangic)}{x.baslangic_olayi && <small>{x.baslangic_olayi}</small>}</span></td>
        <td data-ad="Son Tarih" className="sut-dar"><span className="sure-hucre">{x.tamamlanma ? <>{saat(x.tamamlanma)}<small>Tamamlanma</small></> : <>{saat(x.bitis)}{x.kaydirma_notu && <small className="kaydirma">{x.kaydirma_notu}</small>}</>}</span></td>
        <td data-ad="Sözleşme Taahhüdü" className="sut-dar">{x.sozlesme && x.sozlesme !== 'Tanımsız' ? x.sozlesme : '—'}</td></tr>; })}</tbody></STablo></div>;
}
// EKS-3: Blok ortak bileşendir (SiradakiAdim.tsx); dosya ayrıntısında kapalı açılır kutu olur, başka yerde eskisi gibi başlık ve kutudur.

/** EKSD-43 (CEO 22.12.2026): yat değeri bölümünü dosya ekibi dışında gören roller (sunucu yat_degeri.ts GORUNUR ile aynı). */
const YAT_DEGERI_GORUR = ['CEO', 'Genel Müdür Yardımcısı', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü', 'Hukuk, Risk ve Uyum Direktörü'];
/** DSY-S1 (CEO 24.12.2026): dosya listesi sıralama seçenekleri; sütun başlıkları da aynı sıralamayı değiştirir. */
/** DSY-S3 (CEO 25.12.2026): tablo sütun sırası → sunucudaki sıralama alanı. */
const SIRA_ALAN = ['no', 'yat', 'oncelik', 'durum', 'sorumlu'];
const SIRALAMA: { ad: string; s: { i: number; yon: 1 | -1 } }[] = [{ ad: 'En Yeni Dosya', s: { i: 0, yon: -1 } }, { ad: 'En Eski Dosya', s: { i: 0, yon: 1 } }, { ad: 'Önceliğe Göre (Kritik Önce)', s: { i: 2, yon: 1 } }, { ad: 'Duruma Göre', s: { i: 3, yon: 1 } }, { ad: 'Yat Adına Göre (A–Z)', s: { i: 1, yon: 1 } }, { ad: 'Dosya Sorumlusuna Göre', s: { i: 4, yon: 1 } }];
/** BLT-1: dosyaya yüklenebilen belge türleri; İstenecek Belgeler kontrolü bu adlarla eşleşir. */
const BELGE_TURLERI = ['Dosya Belgesi', 'Ruhsat / Tonilato', 'Tescil Belgesi', 'Kimlik', 'Pasaport', 'İmza Sirküleri', 'Vergi Levhası', 'Klas Sertifikası', 'Vekâletname', 'Yetkili Temsilci Beyanı', 'Olay Fotoğrafı', 'Ekspertiz Raporu', 'Poliçe'];
export function Dosyalar({ ben, acikDosya, acildi, acikIhbar = null }: { ben: Ben; acikDosya: string | null; acildi: () => void; /** P-1 (KLC-1): F5'te geri yüklenen açık ihbar */ acikIhbar?: string | null }) {
  const ihbarci = ben.izinler.includes('ihbar.kaydet'); const tumu = ben.izinler.includes('dosya.tum');
  const [ara, setAra] = useState(''); const [ihbarlar, setIhbarlar] = useState<IhbarSatir[]>([]); const [dosyalar, setDosyalar] = useState<DosyaSatir[]>([]);
  const [kapsam, setKapsam] = useState(tumu ? 'tum' : 'benim'); const [form, setForm] = useState(false); const [ihbarId, setIhbarId] = useState<string | null>(acikIhbar); const [dosyaId, setDosyaId] = useState<string | null>(acikDosya); const [hata, setHata] = useState('');
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'auto' }); }, [dosyaId, ihbarId]); // CEO 30.12.2026: listenin altındaki Aç ile açılan dosya/ihbar en üstten görünür (boşlukta kalmaz)
  useAyrintiGecmisi('dosya', dosyaId, setDosyaId, () => setDosyaId(null)); // TST2-08, TST2-09
  // U2-033 (K38): açık dosya her zaman geçerli geçmiş kaydına yazılır (Bugün'den ya da aramadan açılınca da); F5'te Panel aynı dosyayı açar. Panel'in sayfa kaydından sonra çalışsın diye ertelenir.
  useEffect(() => { const z = setTimeout(() => { try { const st = (history.state ?? {}) as Record<string, unknown>; if (st.yatonet && st.dosya !== (dosyaId ?? undefined)) history.replaceState({ ...st, dosya: dosyaId ?? undefined }, ''); } catch { /* geçmiş kapalı */ } }, 0); return () => clearTimeout(z); }, [dosyaId]);
  // P-1 (KLC-1): açık ihbar da geçerli geçmiş kaydına yazılır (kayıt Panel'in kullanıcı kimliğini taşır, SCK-1); F5'te Panel aynı ihbarı (Açılış Kararı formu) açar.
  useEffect(() => { const z = setTimeout(() => { try { const st = (history.state ?? {}) as Record<string, unknown>; if (st.yatonet && st.ihbar !== (ihbarId ?? undefined)) history.replaceState({ ...st, ihbar: ihbarId ?? undefined }, ''); } catch { /* geçmiş kapalı */ } }, 0); return () => clearTimeout(z); }, [ihbarId]);
  useGeriYakala(Boolean(ihbarId), () => { setIhbarId(null); yukle(); }); useGeriYakala(form, () => setForm(false)); // CEO 30.12.2026: Panel Geri bir adım
  useEffect(() => { const k = () => { setIhbarId(null); setForm(false); }; window.addEventListener('ayrinti-kapat', k); return () => window.removeEventListener('ayrinti-kapat', k); }, []); // K35 (U1-086): menüdeki Dosyalar açık ihbar ekranını da kapatır
  const [dSira, setDSira] = useState<Sira>({ i: 0, yon: -1 }); // DSY-S1 (CEO 24.12.2026): sıralama tüm listeye uygulanır, varsayılan en yeni
  const sira = useRef(0); // geç dönen eski arama yanıtı yeni sonucu ezmez
  const yukle = () => {
    const n = ++sira.current;
    void istek<DosyaSatir[]>(`/dosya?kapsam=${kapsam}${ara.trim() ? `&ara=${encodeURIComponent(ara.trim())}` : ''}${dSira ? `&sira=${SIRA_ALAN[dSira.i] ?? 'no'}:${dSira.yon === 1 ? 'artan' : 'azalan'}` : ''}`).then((l) => { if (n === sira.current) setDosyalar(l); }).catch((e) => setHata(e.message));
    if (ihbarci) void istek<IhbarSatir[]>('/ihbar').then(setIhbarlar).catch((e) => setHata(e.message));
  };
  useEffect(yukle, [kapsam, ara, dSira?.i, dSira?.yon]); // DSY-S3: sıralama değişince liste sunucudan o sırayla yeniden gelir
  useEffect(() => { if (acikDosya) { setDosyaId(acikDosya); setIhbarId(null); acildi(); } }, [acikDosya]);
  useEffect(() => { // Bugün kartındaki İhbara Git
    const ac = (id: string) => { setDosyaId(null); setForm(false); setIhbarId(id); ihbarAlindi(); };
    if (bekleyenIhbar) ac(bekleyenIhbar);
    const f = (e: Event) => ac((e as CustomEvent<string>).detail); window.addEventListener('ihbar-git', f); return () => window.removeEventListener('ihbar-git', f);
  }, []);
  const statuSira = (s: string) => String(Object.keys(STATU_RENK).indexOf(s) + 1 || 9);
  const { parca: dosyaSayfasi, gezgin: dosyaGezgini } = useSayfa(veriSirala(dosyalar, dSira, (d, i) => [d.dosya_no, d.yat_adi, d.oncelik, `${statuSira(d.statu)} ${d.asama ?? ''}`, d.dosya_sorumlusu ?? ''][i] ?? '')); // YG-1367
  if (dosyaId) return <DosyaEkrani key={dosyaId} /* U5-Y01 (K40): başka dosyaya geçince ekran kendi durumuyla açılır */ id={dosyaId} roller={ben.roller.map((r) => r.rol_adi)} geri={() => { setDosyaId(null); yukle(); }} />;
  if (ihbarId) return <IhbarEkrani key={ihbarId} id={ihbarId} geri={(d) => { setIhbarId(null); yukle(); if (d) setDosyaId(d); }} />;
  if (form) return <IhbarFormu bitti={(id) => { setForm(false); yukle(); if (id) setIhbarId(id); }} />;
  const araN = ara.trim().toLocaleLowerCase('tr-TR'); const ihbarGorunen = araN ? ihbarlar.filter((t) => `${t.talep_no ?? ''} ${t.yat_adi ?? ''}`.toLocaleLowerCase('tr-TR').includes(araN)) : ihbarlar; // K35 (U1-086)
  return (
    <>
      <h1>Dosyalar</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {ihbarci && <button className="btn" onClick={() => setForm(true)}>Yeni İhbar</button>}
      <div className="dl-ara-ust"><label htmlFor="dl-ara">Ara (İhbar No, Dosya No veya Yat Adı)</label><input id="dl-ara" value={ara} onChange={(e) => setAra(e.target.value)} /></div>
      {ihbarci && <>
        <Bolum b="Açılış Bekleyen İhbarlar" />{/* K35 (U1-086): arama en üstte; ihbarları ve dosyaları birlikte süzer */}
        {ihbarGorunen.length === 0 ? <Bos m={ara.trim() ? 'Aramaya uyan ihbar bulunmamaktadır.' : 'Bekleyen ihbar bulunmamaktadır.'} adim="Yeni ihbarı Yeni İhbar düğmesiyle kaydediniz." /> : (
          <div className="tablo"><STablo className="kartli"><thead><tr><th>Numara</th><th>Öncelik</th><th>Durum</th><th>İlk Yanıt</th><th /></tr></thead>
            <tbody>{ihbarGorunen.map((t) => <tr key={t.kimlik}><td data-ad="Numara">{dosyaEt(t.talep_no, t.yat_adi)}</td><td data-ad="Öncelik"><Oncelik o={t.oncelik} /></td><td data-ad="Durum"><IhbarDurumu t={t} /></td><td data-ad="İlk Yanıt">{t.ilk_yanit_zamani ? saat(t.ilk_yanit_zamani) : t.ilk_yanit_son ? `Son: ${saat(t.ilk_yanit_son)}` : '—'}</td><td data-ad="İşlem"><button className="btn2 kucuk birincil" onClick={() => setIhbarId(t.kimlik)}>Aç</button></td></tr>)}</tbody>
          </STablo></div>
        )}
      </>}
      <Bolum b="Dosya Listesi" ad={kapsam === 'tum' ? 'Tüm Dosyalar' : 'Dosyalarım'} />
      {tumu && <div className="dugmeler"><button className={kapsam === 'tum' ? 'btn2 kucuk secili' : 'btn2 kucuk'} onClick={() => setKapsam('tum')}>Tümü</button><button className={kapsam === 'benim' ? 'btn2 kucuk secili' : 'btn2 kucuk'} onClick={() => setKapsam('benim')}>Dosyalarım</button></div>}
      <div className="iki-tarih"><div><label htmlFor="dl-sira">Sırala</label><select id="dl-sira" value={SIRALAMA.findIndex((x) => x.s.i === dSira?.i && x.s.yon === dSira?.yon)} onChange={(e) => setDSira(SIRALAMA[Number(e.target.value)]?.s ?? null)}>{SIRALAMA.findIndex((x) => x.s.i === dSira?.i && x.s.yon === dSira?.yon) < 0 && <option value={-1}>Sütun Başlığına Göre</option>}{SIRALAMA.map((x, i) => <option key={x.ad} value={i}>{x.ad}</option>)}</select></div></div>
      {dosyalar.length === 0 ? <div className="ozet bos">Dosya bulunmamaktadır.{/* YG-1401: boş ekranda ilk adım */}
        <div className="ilk-adim">İlk adım: {ara.trim() ? 'dosya numarasını ya da yat adını kontrol ediniz; arama arşivdeki dosyaları da kapsar. Aramayı temizleyerek tüm dosyalarınızı görebilirsiniz.' /* U5-Y05 (K40) */ : ihbarci ? 'yukarıdaki "Yeni İhbar" düğmesiyle ihbarı kaydederek dosyayı başlatınız.' : 'size bir dosya atandığında burada listelenir ve Bugün sayfanıza bildirim düşer.'}</div></div> : (
        <>{dosyalar.length >= 300 && <Aciklama>Seçtiğiniz sıraya göre ilk 300 dosya gösterilmektedir. Aradığınız dosya listede yoksa Dosya Ara kutusuna dosya numarasını veya yat adını yazınız.</Aciklama>}
        <div className="tablo"><STablo className="kartli dosya-liste" sira={dSira} onSirala={setDSira} kutu={false}><thead><tr><th className="dl-no">Dosya No</th><th className="dl-on">Öncelik</th><th className="dl-durum">Durum</th><th className="dl-sor">Dosya Sorumlusu</th><th className="dl-ac" /></tr></thead>
          <tbody>{dosyaSayfasi.map((d) => <tr key={d.kimlik}><td data-ad="Dosya No">{dosyaEt(d.dosya_no, d.yat_adi)}</td><td data-ad="Öncelik"><Oncelik o={d.oncelik} /></td><td data-ad="Durum"><span className={`rozet ${STATU_RENK[d.statu] ?? durumRenk(d.statu)}`}>{d.statu}</span>{onaydaMi(d.statu) && <OnayBekleyen kimlik={d.kimlik} />}{d.asama && d.statu !== 'Kapalı' && <span className="durum-asama">{d.asama}</span>}{d.arsivde && <> <span className="rozet gri">Arşivde</span></>}{/* U5-Y05 (K40) */}{d.beklemede && <span className="rozet turuncu">Beklemede: {d.beklemede}</span>}</td><td data-ad="Dosya Sorumlusu">{d.dosya_sorumlusu ?? <span className="nk-yok">Atanmamış</span>}</td><td data-ad="İşlem"><button className="btn2 kucuk birincil" onClick={() => setDosyaId(d.kimlik)}>Aç</button></td></tr>)}</tbody>
        </STablo>{dosyaGezgini}</div></>
      )}
    </>
  );
}

/**
 * K33 (uygulayıcı bildirimi 01.01.2027): açılış bekleyen ihbarın durumu kısa rozetle; eksik bilgiler altında küçük harfle tek satır.
 * İlk sınıflandırma yalnız Acil ya da İncelemede ise ayrı rozettir (Eksik ve Yeni zaten görünür). "İhbar Alındı gönderilemedi" ayrı kısa uyarı rozetidir.
 */
const IHBAR_DURUM_KISA: Record<string, string> = { 'Yeni Talep': 'Yeni', 'Doğrulama Bekliyor': 'Doğrulama Bekliyor', 'Acil Eskalasyon': 'Acil', 'Teknik Ön İnceleme': 'Ön İnceleme' };
const IHBAR_ILETISIM_EKSIK = 'Yat sahibi iletişim bilgisi (İhbar Alındı gönderilemedi)';
function IhbarDurumu({ t }: { t: IhbarSatir }) {
  const eksik = (t.eksik_bilgiler ?? []).map((x) => (x === IHBAR_ILETISIM_EKSIK ? 'yat sahibi iletişim' : x.replace(/\s*\(.*\)$/u, '').toLocaleLowerCase('tr-TR')));
  const iletisimYok = (t.eksik_bilgiler ?? []).includes(IHBAR_ILETISIM_EKSIK);
  const kisa = IHBAR_DURUM_KISA[t.statu] ?? t.statu;
  return <>
    <span className={`rozet ${kisa === 'Acil' ? 'kirmizi' : kisa === 'Yeni' ? 'mavi' : 'sari'}`}>{kisa}</span>
    {t.ilk_siniflandirma && ['Acil', 'İncelemede'].includes(t.ilk_siniflandirma) && kisa !== t.ilk_siniflandirma && <> <span className="rozet gri">{t.ilk_siniflandirma}</span></>}
    {iletisimYok && <> <span className="rozet turuncu">İhbar Alındı Gönderilemedi</span></>}
    {eksik.length > 0 && <div className="not">Eksik: {virgulle(eksik)}</div>}
  </>;
}

/** YG-1467: on soruluk sıra; koşullu sorular kendiliğinden açılır. YG-034: Hayır yeşil, Bilinmiyor sarı, Evet kırmızı. */
function IhbarFormu({ bitti }: { bitti: (id?: string) => void }) {
  const [s, setS] = useState<Secenek | null>(null); const [hata, setHata] = useState('');
  const [altForm, setAltForm] = useTaslakDurum('ihbar:yeni', 'altForm', false); const [altNo, setAltNo] = useTaslakDurum('ihbar:yeni', 'altNo', ''); const [altZaman, setAltZaman] = useTaslakDurum('ihbar:yeni', 'altZaman', ''); // YG-278
  const [kanal, setKanal] = useTaslakDurum('ihbar:yeni', 'kanal', 'Telefon'); const [ad, setAd] = useTaslakDurum('ihbar:yeni', 'ad', ''); const [tur, setTur] = useTaslakDurum('ihbar:yeni', 'tur', ''); const [turAcik, setTurAcik] = useTaslakDurum('ihbar:yeni', 'turAcik', ''); const [tel, setTel] = useTaslakDurum('ihbar:yeni', 'tel', ''); const [ep, setEp] = useTaslakDurum('ihbar:yeni', 'ep', '');
  const [yerElle, setYerElle] = useTaslakDurum('ihbar:yeni', 'yerElle', false); // YG-1558
  const [sgElle, setSgElle] = useTaslakDurum('ihbar:yeni', 'sgElle', false); const yerler = useYerAdlari(); const sigortalar = useSigortaAdlari(); // ARM-1
  const [konum, setKonum] = useTaslakDurum('ihbar:yeni', 'konum', ''); const [durum, setDurum] = useTaslakDurum('ihbar:yeni', 'durum', ''); const [iKisi, setIKisi] = useTaslakDurum('ihbar:yeni', 'iKisi', ''); const [ozet, setOzet] = useTaslakDurum('ihbar:yeni', 'ozet', ''); const [acil, setAcil] = useTaslakDurum('ihbar:yeni', 'acil', false); const [dil, setDil] = useTaslakDurum('ihbar:yeni', 'dil', 'Türkçe');
  const [bey, setBey] = useTaslakDurum<MulkiyetBeyani>('ihbar:yeni', 'beyan', BOS_BEYAN); // SDL-K7
  const [cevap, setCevap] = useTaslakDurum<Record<string, string>>('ihbar:yeni', 'cevap', {}); const [oneri, setOneri] = useState('Normal'); const [oncelik, setOncelik] = useTaslakDurum('ihbar:yeni', 'oncelik', ''); const [onG, setOnG] = useTaslakDurum('ihbar:yeni', 'onG', '');
  const [yTur, setYTur] = useTaslakDurum('ihbar:yeni', 'yTur', ''); const [yAd, setYAd] = useTaslakDurum('ihbar:yeni', 'yAd', ''); const [ayniAd, setAyniAd] = useState(0); const [marka, setMarka] = useTaslakDurum('ihbar:yeni', 'marka', ''); const [mm, setMm] = useTaslakDurum<MarkaGirdisi>('ihbar:yeni', 'mm', {}); const [secili, setSecili] = useState<Model | undefined>();
  const [boy, setBoy] = useTaslakDurum('ihbar:yeni', 'boy', ''); const [kalis, setKalis] = useTaslakDurum('ihbar:yeni', 'kalis', ''); const [klasK, setKlasK] = useTaslakDurum('ihbar:yeni', 'klasK', ''); const [govde, setGovde] = useTaslakDurum('ihbar:yeni', 'govde', 'Bilinmiyor'); const [bayrak, setBayrak] = useTaslakDurum('ihbar:yeni', 'bayrak', 'Türkiye'); const [kullanim, setKullanim] = useTaslakDurum('ihbar:yeni', 'kullanim', 'Özel'); const [klas, setKlas] = useTaslakDurum('ihbar:yeni', 'klas', 'Bilinmiyor'); const [yil, setYil] = useTaslakDurum('ihbar:yeni', 'yil', ''); const [garanti, setGaranti] = useTaslakDurum('ihbar:yeni', 'garanti', '');
  const [sahipAd, setSahipAd] = useTaslakDurum('ihbar:yeni', 'sahipAd', ''); const [sahipTel, setSahipTel] = useTaslakDurum('ihbar:yeni', 'sahipTel', ''); const [sahipEp, setSahipEp] = useTaslakDurum('ihbar:yeni', 'sahipEp', ''); const [sigortaci, setSigortaci] = useTaslakDurum('ihbar:yeni', 'sigortaci', ''); const [hasarNo, setHasarNo] = useTaslakDurum('ihbar:yeni', 'hasarNo', '');
  useEffect(() => { void istek<Secenek>('/ihbar/secenek').then((x) => { setS(x); setTur((t) => t || (x.turler[0] ?? '')); setYTur((t) => t || (x.tekneTuru[0] ?? '')); }) /* DMO-6: geri gelen taslak korunur */.catch((e) => setHata(e.message)); }, []);
  useEffect(() => { void istek<{ onerilen: string }>('/ihbar/oncelik-oner', { cevaplar: cevap, acil }).then((r) => { setOneri(r.onerilen); setOncelik(''); }).catch(() => {}); }, [cevap, acil]);
  const buYil = new Date().getFullYear();
  const garantiAcik = !yil || buYil - Number(yil) <= 5;
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); setHata('');
    try {
      const r = await istek<{ kimlik: string; talepNo: string }>('/ihbar', {
        ...(altForm ? { alternatifFormNo: altNo, bildirimZamani: altZaman ? new Date(altZaman).toISOString() : undefined } : {}),
        kanal, sahibiAdi: ad, sahibiTuru: tur, sahibiTuruAciklama: turAcik, telefon: tel, eposta: ep || undefined, konum, yatDurumu: durum, ihtiyac: ozet, iletisimKisileri: iKisi || undefined, acil, cevaplar: cevap, oncelik: oncelik || undefined, oncelikGerekcesi: onG || undefined, dil, sigortaci: sigortaci || undefined, hasarNo: hasarNo || undefined,
        yatSahibi: sahipAd ? { ad: sahipAd, telefon: sahipTel || undefined, eposta: sahipEp || undefined } : undefined,
        beyan: tur === 'Yat Sahibi' ? beyanGovdesi(bey) : undefined, // SDL-K7: yalnız yat sahibi bildirirse
        yat: { adi: yAd, tur: yTur, markaModelId: mm.markaModelId, markaDiger: mm.markaModelId ? undefined : mm.markaDiger?.trim(), modelDiger: mm.markaModelId ? undefined : mm.modelDiger?.trim(), boy: boy ? sayiOku(boy, false) : undefined, govde, bayrak, kullanim, klas, uretimYili: yil ? Number(yil) : undefined, turkiyeKalisBitis: kalis || undefined, klasKurulusu: klasK || undefined },
      });
      taslakTemizle('ihbar:yeni'); // DMO-6
      bitti(r.kimlik);
    } catch (x) { setHata((x as Error).message); window.scrollTo(0, 0); }
  };
  if (!s) return hata ? <div className="hata" role="alert">{hata}</div> : null;
  return (
    <form className="ozet" onSubmit={(e) => void gonder(e)}>
      <h1>Yeni İhbar</h1>
      <TaslakNotu onek="ihbar:yeni" />
      {hata && <div className="hata" role="alert">{hata}</div>}
      {kanal === 'Telefon' && <Aciklama etiket="Not">İlk Telefon Kılavuzu: 1. Geçmiş olsun dileyiniz. 2. Herkesin güvende olup olmadığını, yaralı bulunup bulunmadığını sorunuz. 3. Yatın güvende olup olmadığını (su alma, yangın, sürüklenme) sorunuz. Ardından soruları sırayla sorunuz.</Aciklama>}{/* YG-1467 */}
      <label><input type="checkbox" checked={altForm} onChange={(e) => setAltForm(e.target.checked)} /> Sistem kesintisinde alternatif formla alındı</label>
      {altForm && <><label htmlFor="i-af">Alternatif Form No</label><input id="i-af" value={altNo} onChange={(e) => setAltNo(e.target.value)} />
        <label htmlFor="i-az">Formdaki Bildirim Zamanı</label><input id="i-az" type="datetime-local" value={altZaman} onChange={(e) => setAltZaman(e.target.value)} /></>}
      <Bolum b="İhbar Eden" />
      <div className="yan"><label htmlFor="i-kanal">Bildirim Kanalı</label><select id="i-kanal" value={kanal} onChange={(e) => setKanal(e.target.value)}>{s.kanallar.map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="i-ad">Adı Soyadı</label><input id="i-ad" value={ad} onChange={(e) => setAd(e.target.value)} />
      <label htmlFor="i-tur">İhbar Edenin Rolü</label><select id="i-tur" value={tur} onChange={(e) => setTur(e.target.value)}>{s.turler.map((x) => <option key={x}>{x}</option>)}</select></div>
      {tur === 'Diğer' && <><label htmlFor="i-tura">Kim Olduğu</label><input id="i-tura" value={turAcik} onChange={(e) => setTurAcik(e.target.value)} /></>}
      <div className="iki-tarih"><div><label htmlFor="i-tel">Telefon</label><input id="i-tel" value={tel} onChange={(e) => setTel(e.target.value)} /></div><div><label htmlFor="i-ep">E-posta</label><input id="i-ep" type="email" value={ep} onChange={(e) => setEp(e.target.value)} /></div></div>
      <label htmlFor="i-dil">Yazışma Dili</label><select id="i-dil" value={dil} onChange={(e) => setDil(e.target.value)}><option>Türkçe</option><option>İngilizce</option></select>
      <Bolum b="Yat" />
      <div className="yan"><label htmlFor="i-ytur">1. Tekne Türü</label><select id="i-ytur" value={yTur} onChange={(e) => setYTur(e.target.value)}>{s.tekneTuru.map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="i-yad">2. Yat Adı</label><input id="i-yad" value={yAd} onChange={(e) => setYAd(e.target.value)} onBlur={() => { const q = yAd.trim(); if (q.length < 2) { setAyniAd(0); return; } void istek<{ yat_adi: string }[]>(`/yat/ara?q=${encodeURIComponent(q)}`).then((l) => setAyniAd(l.filter((x) => x.yat_adi.trim().toLocaleLowerCase('tr') === q.toLocaleLowerCase('tr')).length)).catch(() => setAyniAd(0)); }} /></div>
      {ayniAd > 0 && <DurumSatiri tur="dikkat" bas={<>Aynı adlı {ayniAd} yat kaydı var</>}>Ad tekillik ölçütü değildir; gövde no (HIN), IMO veya sicil bilgisiyle doğru yatı seçiniz.</DurumSatiri>}
      {/* MRK-3 (CEO 31.12.2026): ortak marka ve model bileşeni; Marka listesinde en üstte Bilinmiyor, en altta Diğer; Model açılır listesinde Bilinmiyor ve Diğer. */}
      <MarkaModelAlani id="i-mm" etiketOnek="3. " deger={mm} degis={setMm} markaMetni={marka} markaMetniDegis={setMarka} modelSecildi={setSecili} />
      {secili?.boy_m ? <Aciklama>{`Boy: ${ay(secili.boy_m)} m (Katalogdan – Teyit Bekliyor)`}</Aciklama> : <><label htmlFor="i-boy">4. Yaklaşık Boy (m)</label><input id="i-boy" inputMode="decimal" value={boy} onChange={(e) => setBoy(e.target.value)} /></>}
      {secili?.govde_malzemesi ? <Aciklama>{`Gövde: ${ay(secili.govde_malzemesi)} (Katalogdan – Teyit Bekliyor)`}</Aciklama> : <><label htmlFor="i-govde">5. Gövde Malzemesi</label><select id="i-govde" value={govde} onChange={(e) => setGovde(e.target.value)}>{s.govde.map((x) => <option key={x}>{x}</option>)}</select></>}
      <label htmlFor="i-bayrak">6. Bayrak</label><UlkeSecimi id="i-bayrak" deger={bayrak} degis={setBayrak} />{/* LST-1 */}
      {yabanciBayrakliMi(bayrak) && <><label htmlFor="i-kalis">Türkiye'de Kalış Bitiş Tarihi</label><input id="i-kalis" type="date" value={kalis} onChange={(e) => setKalis(e.target.value)} />
        {kalis && new Date(kalis).getTime() - Date.now() < 60 * 86_400_000 && <DurumSatiri tur="dikkat" bas={"Kalış süresi 60 günden kısa; planlanan onarım bitişinden önce dolabilir"}>Dosya açılışında teslim planını buna göre kurunuz.</DurumSatiri>}</>}
      <div className="yan"><label htmlFor="i-kull">7. Kullanım</label><select id="i-kull" value={kullanim} onChange={(e) => setKullanim(e.target.value)}>{KULLANIMLAR.map(([v, e]) => <option key={v} value={v}>{e}</option>)}</select>{/* KUL-1: etiket Özel (Private) / Ticari (Charter), kayıt değeri aynı */}
      <label htmlFor="i-klas">8. Klas</label><select id="i-klas" value={klas} onChange={(e) => setKlas(e.target.value)}>{s.klas.map((x) => <option key={x}>{x}</option>)}</select></div>
      {klas === 'Evet' && <><label htmlFor="i-klk">Klas Kuruluşu</label><input id="i-klk" value={klasK} onChange={(e) => setKlasK(e.target.value)} /></>}
      <label htmlFor="i-yil">9. İmal Yılı (Bilinmiyorsa Boş)</label><input id="i-yil" inputMode="numeric" value={yil} onChange={(e) => setYil(e.target.value)} />
      {garantiAcik && <><label htmlFor="i-gar">10. Garanti</label><select id="i-gar" value={garanti} onChange={(e) => setGaranti(e.target.value)}><option value="">Bilinmiyor</option><option>Evet</option><option>Hayır</option></select></>}
      <Bolum b="Yat Sahibi (Biliniyorsa)" />
      <label htmlFor="i-sa">Adı Soyadı veya Unvanı</label><input id="i-sa" value={sahipAd} onChange={(e) => setSahipAd(e.target.value)} />
      <div className="iki-tarih"><div><label htmlFor="i-st">Telefon</label><input id="i-st" value={sahipTel} onChange={(e) => setSahipTel(e.target.value)} /></div><div><label htmlFor="i-se">E-posta</label><input id="i-se" type="email" value={sahipEp} onChange={(e) => setSahipEp(e.target.value)} /></div></div>
      {/* SDL-K7 (CEO 31.12.2026): ihbar eden yat sahibiyse mülkiyet beyanı burada alınır; dosya açılınca ayrı onay istenmez. Boş bırakılırsa beyan açılışta ayrıca istenir. */}
      {tur === 'Yat Sahibi' && <><Bolum b="Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı (Yat Sahibinden)" /><Aciklama>Yat sahibinin beyanını seçiniz. Bilinmiyorsa boş bırakınız; beyan dosya açılınca yat sahibinden ayrıca istenir.</Aciklama>
        <MulkiyetAlanlari onek="i-mb" b={bey} degis={setBey} ikinciKisi /></>}
      <Bolum b="Olay" />
      <label htmlFor="i-konum">Adres (Yatın Mevcut Konumu)</label><ListeKutusu id="i-konum" secenekler={yerler} sira={yerEslesme} deger={konum} degis={setKonum} digerEtiket={DIGER_YER} elle={yerElle} elleDegis={setYerElle} yerTutucu="Marina veya liman adını yazıp seçiniz" elleYerTutucu="Yeri yazınız" />
      {yerElle && <Aciklama>Listede olmayan yeri elle yazınız; yer ana veriye eklenmek üzere Paydaş Yönetimi Uzmanına iletilir.</Aciklama>}
      <label htmlFor="i-durum">Yatın Mevcut Durumu</label><input id="i-durum" value={durum} onChange={(e) => setDurum(e.target.value)} />
      <label htmlFor="i-ik">İletişim Kişileri (Ad, Rol, Telefon)</label><textarea id="i-ik" rows={2} value={iKisi} onChange={(e) => setIKisi(e.target.value)} />
      <label htmlFor="i-ozet">Olay Özeti</label><textarea id="i-ozet" rows={3} value={ozet} onChange={(e) => setOzet(e.target.value)} />
      <div className="iki-tarih"><div><label htmlFor="i-sg">Sigorta Şirketi</label><ListeKutusu id="i-sg" secenekler={sigortalar} deger={sigortaci} degis={setSigortaci} digerEtiket="Listede yok" elle={sgElle} elleDegis={setSgElle} elleYerTutucu="Sigorta şirketinin adını yazınız" /></div><div><label htmlFor="i-hn">Sigorta Hasar Dosya No</label><input id="i-hn" value={hasarNo} onChange={(e) => setHasarNo(e.target.value)} /></div></div>
      <Bolum b="Öncelik Soruları" />
      {s.sorular.map((q) => (
        <div key={q} className="soru"><span>{q}</span><div className="dugmeler">{['Hayır', 'Bilinmiyor', 'Evet'].map((c) => <button key={c} type="button" className={`cevap ${cevap[q] === c ? `c-${c === 'Evet' ? 'k' : c === 'Bilinmiyor' ? 's' : 'y'}` : ''}`} aria-pressed={cevap[q] === c} onClick={() => setCevap((o) => ({ ...o, [q]: c }))}>{c}</button>)}</div></div>
      ))}
      <label className="kutu"><input type="checkbox" checked={acil} onChange={(e) => setAcil(e.target.checked)} /><span>Acil Durum</span></label>
      <div className="not">Sistemin Önerdiği Öncelik: <Oncelik o={oneri} /></div>
      <label htmlFor="i-onc">Öncelik</label>
      <select id="i-onc" value={oncelik || oneri} onChange={(e) => setOncelik(e.target.value)}>{s.oncelikler.filter((o) => s.oncelikler.indexOf(o) <= s.oncelikler.indexOf(oneri)).map((o) => <option key={o}>{o}</option>)}</select>
      {oncelik && oncelik !== oneri && <><label htmlFor="i-ong">Öncelik Yükseltme Gerekçesi</label><input id="i-ong" value={onG} onChange={(e) => setOnG(e.target.value)} placeholder="Güvenlik, hizmet kesintisi, yat programı, müşteri etkisi veya mali sonuç" /></>}
      <button className="btn">İhbarı Kaydet</button>
      <button type="button" className="btn2 kucuk" onClick={() => { taslakTemizle('ihbar:yeni'); bitti(); }}>Vazgeç</button>
    </form>
  );
}

/** DNT-128: yurt dışındaki yat dosyası işaretlenir; CEO istisna onayı, Hukuk ve Uyum uygunluk kontrolü ve ulaşım planı bu işaretle başlar. Önceden işareti koyan ekran yoktu. */
function YurtDisiIsaretle({ id, yap }: { id: string; yap: (f: () => Promise<any>, m?: string) => Promise<void> | void }) {
  const [onay, setOnay] = useState(false);
  return <details><summary><span className="oz-bas">Yurt Dışındaki Yat</span></summary>
    <div className="not">Yat Türkiye dışındaysa işaretleyiniz. Teklif CEO istisna onayı ve Hukuk ve Uyum uygunluk kontrolü olmadan gönderilemez; keşfi LGM Teknik Uzmanı yapar, firmaya keşif iş emri açılmaz.</div>
    <label className="kutu" htmlFor={`yd-${id}`}><input id={`yd-${id}`} type="checkbox" required checked={onay} onChange={(e) => setOnay(e.target.checked)} /><span>Yatın Türkiye dışında olduğunu teyit ediyorum</span></label>
    <button type="button" className="btn2 ertele" disabled={!onay} onClick={() => void yap(() => istek(`/dosya/${id}/yurt-disi`, {}))}>Yurt Dışı Olarak İşaretle</button>
  </details>;
}

/**
 * F3 (CEO 26.12.2026, F3-A): ihbarı kontrol et ve dosyayı aç tek ekrandadır. Mükerrerlik program tarafından denetlenir (benzer dosya yoksa sorulmaz);
 * yetki doğrulaması, açılış kararı, sigorta bilgileri (e-posta adresi ve eksper isteğe bağlı) ve eksik yat bilgileri tek formda girilir; eksikler adıyla yazılır, tek düğme.
 */
/** NET-1: açılış formundaki eksik adının alan kimliği (Eksikleri Tamamla). */
/** U2-022 (K37): e-posta biçimi (sunucu denetimiyle aynı kaba kural). */
const EPOSTA_BICIM = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** U2-023 (K37): yat değeri üst sınırı (sunucu yat_degeri.ts YAT_DEGERI_UST ile aynı). */
const YAT_DEGERI_UST = 1_000_000_000;
const ACILIS_ALAN: Record<string, string> = { 'Yat değeri (en çok 1.000.000.000,00 EUR)': 'ae-yd','Eksperin e-postası (geçerli biçimde yazınız)': 'a-ee', 'Sigorta şirketinin e-posta adresi (geçerli biçimde yazınız)': 'a-se', 'Mükerrerlik kararı': 'm-karar', 'Ayrı olay gerekçesi': 'm-g', 'Doğrulamanın dayanağı': 'y-d', 'Sigorta şirketi': 'a-sg', 'Sigorta hasar dosya no': 'a-hn', 'Eksperin e-postası (yalnız adla eksper bağlanmaz)': 'a-ee', 'İzinli ve yasak işler': 'a-ko', 'Yeniden değerlendirme tarihi': 'a-t', 'Gerekçe': 'a-gr', 'Eksik alan gerekçesi': 'a-e', 'Tamamlama tarihi': 'a-t', 'Diğer tahrik türü': 'a-yt-d', 'Açılış özeti': 'a-o', 'Yat değeri (EUR)': 'ae-yd', 'Yat değerinin dayanağı': 'ae-ydd', 'Dosya ekibi: Dosya Sorumlusu': 'ae-Dosya Sorumlusu', 'Dosya ekibi: Operasyon Müdürü': 'ae-Operasyon Müdürü', 'Dosya ekibi: Teknik Müdür': 'ae-Teknik Müdür', 'Dosya ekibi: Teknik Uzman': 'ae-Teknik Uzman', 'Boy (m)': 'a-yb', 'Gövde malzemesi': 'a-yg' };
/** KLP-1 (CEO 31.12.2026): kalıp ölçüleri açıklamaları. */
const KALIP_GENISLIK_YARDIM = "Teknenin en geniş yerindeki gövde genişliği; ruhsat veya tonilato belgesinde 'kalıp genişliği' olarak yazar.";
const KALIP_DERINLIK_YARDIM = "Güverteden omurgaya gövde derinliği; ruhsat veya tonilato belgesinde 'kalıp derinliği' olarak yazar.";
/**
 * HZM-1 (CEO 30.12.2026): hizmet türü seçenekleri resmî değer listesinden (LST_HIZMET_TURU). Açıklama yalnız listede tanımı olan türler için yazılır (kaynak: değer
 * listesinin açıklama sütunu); Hasar onarımı, Teknik servis ve Koruyucu müdahale için kaynakta tanım yoktur, uydurulmaz. Türü dosya açıldıktan sonra düzelten bir yol
 * bulunmadığından son cümle "…açıklamaya yazınız." ile biter.
 */
const HIZMET_YARDIM = 'Dosyanın hizmet türünü seçiniz. Yat atık alım hizmeti: sintine, pis su ve çöp alımı; işi tesis veya lisanslı firma yapar. Bakım / Planlı Hizmet: bakım ve planlı hizmet; Teknik Rapor yerine Firma Teknik Raporu ve Yat Teslim Tutanağı düzenlenir. Hizmet listede yoksa en yakın türü seçip açıklamaya yazınız.';
/**
 * 6502 rozeti (CEO 30.12.2026): "6502 Kapsamında" yerine sade rozet. Metin koddaki kurala göre: kapsam = bireysel müşteri, gerçek kişi ve kullanım ticari veya
 * charter değil (onay_ek.ts kapsam6502, YG-027, YG-239); cayma süresi içinde erken başlama (erken ifa) onayı yoksa iş emri verilemez (teklif.ts caymaEngeli, YG-152).
 */
const CAYMA_YARDIM = 'Yat sahibi işi ticari olmayan amaçla yaptıran gerçek kişi (bireysel müşteri) olduğu için 6502 sayılı Kanun uygulanır: yat sahibinin cayma hakkı vardır ve cayma süresi dolmadan iş emri yalnız yat sahibinin erken başlama onayıyla verilir.';
/** OZT-1: olay özetine yapıştırılmış "· Sigorta Durumu: …" parçasını ayırır (yat sahibi portalı bu biçimde kaydeder). */
// Y-10 (K38): "· Bildirim Türü: …" iç eki de alıntıdan ayrılır (ayrı satırda gösterilir).
// U2-041 (K41): iki ek birlikteyken ilk ek çıkarılınca ikinci ekin sondaki boşluğu kalmadığından "· Bildirim Türü: Hasar" başlıkta kalıyordu; ekler düzenli ifadeyle çıkarılır.
export const ozetAyir = (x: string) => { const SG = /\s*·\s*Sigorta Durumu:\s*([^·]+)/u; const BT = /\s*·\s*Bildirim Türü:\s*([^·]+)/u; const m = SG.exec(x); const t = BT.exec(x); const metin = x.replace(SG, ' ').replace(BT, ' ').replace(/\s{2,}/g, ' '); return { metin: metin.trim(), sigorta: m ? m[1]!.trim() : '', tur: t ? t[1]!.trim() : '' }; };
/** IEK-2 (CEO 31.12.2026): ihbar eksiklerinin satır içi formu (yalnız eksik olan alanlar; sigorta hasar dosya no açılış formundadır). */
function IhbarEksikFormu({ id, eksik, yenile }: { id: string; eksik: string[]; yenile: () => unknown }) {
  const olayT = eksik.includes('Olay tarihi'); const olayY = eksik.includes('Olay yeri'); const sahip = eksik.includes('Yat sahibi'); const iletisim = sahip || eksik.some((x) => /iletişim/i.test(x));
  const [f, setF] = useState({ olayTarihi: '', olayYeri: '', sahipAdi: '', sahipTelefon: '', sahipEposta: '' }); const [h, setH] = useState(''); const [m, setM] = useState('');
  if (!olayT && !olayY && !iletisim) return null;
  const bos = !f.olayTarihi && !f.olayYeri.trim() && !f.sahipAdi.trim() && !f.sahipTelefon.trim() && !f.sahipEposta.trim();
  const kaydet = () => { setH(''); setM(''); void istek(`/ihbar/${id}/eksik-tamamla`, f).then(() => { setM('Eksik bilgiler kaydedildi.'); setF({ olayTarihi: '', olayYeri: '', sahipAdi: '', sahipTelefon: '', sahipEposta: '' }); return yenile(); }).catch((x) => setH((x as Error).message)); };
  return <div className="ie-eksik-form" id="ie-form">
    <div className="form-uc">
      {olayT && <div><label htmlFor="ief-t">Olay Tarihi</label><input id="ief-t" type="date" max={new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })} value={f.olayTarihi} onChange={(e) => setF({ ...f, olayTarihi: e.target.value })} /></div>}
      {olayY && <div><label htmlFor="ief-y">Olay Yeri</label><input id="ief-y" value={f.olayYeri} placeholder="Marina, koy veya liman" onChange={(e) => setF({ ...f, olayYeri: e.target.value })} /></div>}
      {sahip && <div><label htmlFor="ief-a">Yat Sahibi Adı Soyadı</label><input id="ief-a" value={f.sahipAdi} onChange={(e) => setF({ ...f, sahipAdi: e.target.value })} /></div>}
      {iletisim && <div><label htmlFor="ief-tel">Yat Sahibi Telefon</label><input id="ief-tel" inputMode="tel" placeholder="+90 5xx xxx xx xx" value={f.sahipTelefon} onChange={(e) => setF({ ...f, sahipTelefon: e.target.value })} /></div>}
      {iletisim && <div><label htmlFor="ief-ep">Yat Sahibi E-posta</label><input id="ief-ep" type="email" value={f.sahipEposta} onChange={(e) => setF({ ...f, sahipEposta: e.target.value })} /></div>}
    </div>
    <div className="dugmeler sag"><button type="button" className="btn2 kucuk birincil" disabled={bos} onClick={kaydet}>Kaydet</button></div>
    {h && <div className="hata" role="alert">{h}</div>}{m && <DurumSatiri tur="tamam" bas={m} />}
  </div>;
}

/** YDÖ-1: önerilen değerin formdaki yazımı (binlik ayraçsız, ondalık virgül). */
const sayiYazTr = (x: number) => String(x).replace('.', ',');
type AcilisEkip = { sec: Record<string, string>; yd: string; ydd: string; kf: string; /** YDÖ-1 */ ydOneri?: { deger: number; dayanak: string | null; tarih: string; dosyaNo: string } | null };
type Aday = { kimlik: string; ad_soyad: string; oran: number | null };
/**
 * SDL-K17 (CEO 31.12.2026): Dosyayı Aç formunda Dosya Ekibi (program dört rol için kapasitesi en uygun kişiyi önerir), Yat Değeri ve Dayanak (yalnız kendini Operasyon
 * Müdürü seçen kişi, YDG-2) ve isteğe bağlı Keşif Firması. Tek düğmeyle dosya açılır, ekip atanır, yat değeri kaydedilir, keşif iş emri yayımlanır. Atama yetkisi olmayan
 * kullanıcıda alan görünmez; ekip boş bırakılırsa Dosya sayfasındaki "Dosya Ekibini Ata" formu yedek yoldur.
 */
function AcilisEkipAlani({ id, v, degis, tuBekler, ydGoster, kesifGoster, gizle }: { id: string; v: AcilisEkip; degis: (x: AcilisEkip | ((y: AcilisEkip) => AcilisEkip)) => void; tuBekler: boolean; ydGoster: boolean; kesifGoster: boolean; gizle: () => void }) {
  const [adaylar, setAdaylar] = useState<Record<string, Aday[]>>({});
  const [kesif, setKesif] = useState<{ oneri: string[]; firmalar: { kimlik: string; ticari_unvan: string; branslar: string[]; bolge: boolean }[] } | null>(null);
  useEffect(() => {
    let iptal = false;
    void Promise.all(EKIP_DORT.map((r) => istek<Aday[]>(`/ihbar/${id}/ekip-oneri?rol=${encodeURIComponent(r)}`).then((l) => [r, l] as const))).then((l) => {
      if (iptal) return; setAdaylar(Object.fromEntries(l));
      degis((v0) => ({ ...v0, sec: Object.fromEntries(l.map(([r, x]) => [r, x.find((a) => a.oran === null || a.oran < 100)?.kimlik ?? ''])) })); // öneri: kapasitesi en uygun ilk kişi
    }).catch(() => { if (!iptal) gizle(); }); // atama yetkisi yok: alan gösterilmez, ekip Dosya sayfasında atanır
    // K32 (Dosyayı Aç alan azaltma): ilk aday (branşta yetkin, yoksa en son keşif yapan firma) önerili gelir; kullanıcı değiştirebilir ya da Seçilmedi diyebilir.
    void istek<NonNullable<typeof kesif>>(`/ihbar/${id}/kesif-adaylari`).then((x) => { if (iptal) return; setKesif(x); const ilk = x.firmalar[0]?.kimlik; if (ilk && kesifGoster) degis((v0) => (v0.kf ? v0 : { ...v0, kf: ilk })); }).catch(() => setKesif(null));
    return () => { iptal = true; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const roller = EKIP_DORT.filter((r) => r !== 'Teknik Uzman' || !tuBekler);
  return <fieldset className="form-kutu" id="a-ekip"><legend className="fk-baslik">Dosya Ekibi <SoruIpucu metin="Program her rol için kapasitesi en uygun kişiyi önerdi; gerekirse değiştiriniz. Kendinizi atamanız onay beklemez; üst makama bilgi gider. Ekibi boş bırakırsanız dosya açıldıktan sonra Dosya sayfasında atarsınız." etiket="Dosya Ekibi" /></legend>
    <div className="form-uc">{roller.map((r) => <div key={r}><label htmlFor={`ae-${r}`}>{r}</label><select id={`ae-${r}`} value={v.sec[r] ?? ''} onChange={(e) => degis({ ...v, sec: { ...v.sec, [r]: e.target.value } })}><option value="">Seçiniz</option>{(adaylar[r] ?? []).map((a) => <option key={a.kimlik} value={a.kimlik} disabled={a.oran !== null && a.oran >= 100}>{a.ad_soyad}{a.oran !== null ? ` · Kapasite %${a.oran}` : ''}</option>)}</select></div>)}</div>
    {tuBekler && <Aciklama>Teknik Uzman, boy ve gövde malzemesi girilince atanır (yukarıdaki Eksik Yat Bilgileri ya da sonra Dosya sayfası).</Aciklama>}
    {ydGoster && <div className="form-uc"><div><label htmlFor="ae-yd">Yat Değeri (EUR) <SoruIpucu metin="Yat değerini dayanağıyla giriniz; değer kesinleşir, keşif iş emri hemen çıkar ve teklif kendiliğinden gönderilebilir. Yat değeri olmadan keşif iş emri ve teklif bekler." etiket="Yat Değeri" /></label><input id="ae-yd" inputMode="decimal" value={v.yd} onChange={(e) => degis({ ...v, yd: e.target.value })} />{v.yd.trim() !== '' && (!(sayiOku(v.yd) > 0) || sayiOku(v.yd) > 1_000_000_000) && <div className="uyari" role="note">{sayiOku(v.yd) > 1_000_000_000 ? 'Yat değeri en çok 1.000.000.000,00 EUR olabilir; lütfen tutarı kontrol ediniz.' : 'Yat değeri sıfırdan büyük olmalıdır; lütfen tutarı kontrol ediniz.'}</div>}{/* U1-012 (K33) */}</div>
      <div><label htmlFor="ae-ydd">Dayanak</label><input id="ae-ydd" value={v.ydd} onChange={(e) => degis({ ...v, ydd: e.target.value })} /></div></div>}
    {ydGoster && v.ydOneri && v.yd === sayiYazTr(v.ydOneri.deger) && <Aciklama>{`Önceki dosyadan önerildi (${ay(v.ydOneri.dosyaNo)}, ${ay(gunBicim(v.ydOneri.tarih.slice(0, 10)))}). Değiştirebilirsiniz; Dosyayı Aç ile onaylanır.`}</Aciklama>}{/* YDÖ-1 */}
    {kesifGoster && <div className="kesif-firma"><label htmlFor="ae-kf">Keşif Firması <span className="istege-bagli">(İsteğe Bağlı)</span> <SoruIpucu metin="Firmayı seçerseniz ekip atanınca keşif iş emri bu firmaya kendiliğinden gönderilir; Teknik Müdüre bilgi gider ve firma kabul etmeden önce değiştirebilir. Seçmezseniz keşif iş emrini Teknik Müdür çıkarır." etiket="Keşif Firması" /></label>
      <select id="ae-kf" value={v.kf} onChange={(e) => degis({ ...v, kf: e.target.value })}><option value="">Seçilmedi (Teknik Müdür çıkarır)</option>{(kesif?.firmalar ?? []).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ticari_unvan} · {x.branslar.length ? `${x.branslar.join(', ')}${x.bolge ? '' : ' · Ulusal'}` : 'Branş kaydı yok'}</option>)}</select>
      {kesif && kesif.oneri.length > 0 && <small>Program ihbar metnine göre şu branşları önerdi: {kesif.oneri.join(', ')}.</small>}</div>}
  </fieldset>;
}

function IhbarEkrani({ id, geri }: { id: string; geri: (dosya?: string) => void }) {
  const [t, setT] = useState<any>(null); const [hata, setHata] = useState(''); const [dayanak, setDayanak] = useState(''); const [gerekce, setGerekce] = useState('');
  const [gar, setGar] = useState({ var: '', marka: '', model: '', bitis: '' }); const [karar, setKarar] = useState('Kabul'); const [eksikBilgi, setEksikBilgi] = useState(''); const [ozet, setOzet] = useState(''); const [hizmet, setHizmet] = useState('Hasar onarımı'); const [musteri, setMusteri] = useState('Bireysel Müşteri'); const [kosul, setKosul] = useState(''); const [tarih, setTarih] = useState(''); const [acilGecici, setAcilGecici] = useState(false); const [eksik, setEksik] = useState('');
  const [yetkisiz, setYetkisiz] = useState(false); // DNT-24: ihbar izni ve kart sahipliği olmayan kullanıcıya yönlendirmeli uyarı
  const [sg, setSg] = useState({ ad: '', hasar: '', police: '', eposta: '' }); // DNT-127: sigortalı açılışta sigorta bilgisi formda girilir ve düzeltilir; F3: sigorta e-postası da
  const [eks, setEks] = useState({ ad: '', eposta: '' }); // F3: sigorta şirketinin eksperi (isteğe bağlı)
  // K32 (U1-048): sigorta şirketinin kayıtlı adresi (şirket kaydı ya da portal kullanıcısı) yoksa adres alanı bir kez zorunlu istenir; varsa boş bırakılır.
  const [sgKayitli, setSgKayitli] = useState(true);
  useEffect(() => { const ad = sg.ad.trim(); if (!ad) { setSgKayitli(true); return; } let iptal = false; const z = setTimeout(() => { void istek<{ kayitli: boolean }>(`/sigorta-genel-eposta?ad=${encodeURIComponent(ad)}`).then((x) => { if (!iptal) setSgKayitli(x.kayitli); }).catch(() => { if (!iptal) setSgKayitli(true); }); }, 300); return () => { iptal = true; clearTimeout(z); }; }, [sg.ad]);
  // F5a-B2 (CEO 27.12.2026, A): sigorta şirketi listeden seçilir; listede yoksa "Listede yok" seçilip adı yazılır (listeyi yöneten uzmana bir kez kart düşer).
  const [sgl, setSgl] = useState<{ tam_unvan: string; kisa_ad: string; durum: string }[] | null>(null); const [sgYok, setSgYok] = useState(false);
  const [sgPasif, setSgPasif] = useState<{ tam_unvan: string; kisa_ad: string; durum: string }[]>([]); // U2-021 (K37): kayıtlı ama aktif olmayan şirketler
  useEffect(() => { void istek<{ tam_unvan: string; kisa_ad: string; durum: string }[]>('/sigorta-sirketleri?portal=1' /* U2-021 (K38) */).then((x) => { setSgl(x.filter((y) => y.durum === 'Aktif')); setSgPasif(x.filter((y) => y.durum !== 'Aktif')); }).catch(() => setSgl([])); }, []);
  useEffect(() => { if (!sgl || !sg.ad.trim() || sgYok) return; const a = sg.ad.trim().toLocaleLowerCase('tr-TR'); const b = sgl.find((x) => x.tam_unvan.toLocaleLowerCase('tr-TR') === a || x.kisa_ad.toLocaleLowerCase('tr-TR') === a);
    if (b) { if (b.tam_unvan !== sg.ad) setSg((s) => ({ ...s, ad: b.tam_unvan })); } else setSgYok(true); }, [sgl, sg.ad]);
  const [mkr, setMkr] = useState(''); const [ayrim, setAyrim] = useState(''); // F3: benzer dosya varsa Mükerrer Değil veya Ayrı Olay
  const [ym, setYm] = useState<{ markaModelId?: string; markaDiger?: string; modelDiger?: string }>({}); const [yt, setYt] = useState({ boy: '', govde: '', tahrik: '', kaynak: 'Ruhsat' }); // F3: eksik yat bilgileri
  const [hizmetler, setHizmetler] = useState<string[]>([]); // HZM-1: resmî değer listesi LST_HIZMET_TURU
  useEffect(() => { void istek<{ deger: string }[]>('/deger-listesi/LST_HIZMET_TURU').then((l) => setHizmetler(l.map((x) => x.deger))).catch(() => setHizmetler([])); }, []);
  const [ekipF, setEkipF] = useState<AcilisEkip>({ sec: {}, yd: '', ydd: '', kf: '' }); const [ekipYok, setEkipYok] = useState(false); const ben = useContext(OturumBaglami)?.kullanici; // SDL-K17
  const [gonderiliyor, setGonderiliyor] = useState(false); const [tahrikBos, setTahrikBos] = useState(false); const [acilisHata, setAcilisHata] = useState(''); // U2-022 // THR-1: Diğer seçili ve metin boş
  const yukle = () => istek<any>(`/ihbar/${id}`).then((x) => { setT(x); if (x.oncekiYatDegeri) setEkipF((e) => (e.yd || e.ydd ? e : { ...e, yd: sayiYazTr(x.oncekiYatDegeri.deger), ydd: x.oncekiYatDegeri.dayanak ?? `Önceki dosya ${x.oncekiYatDegeri.dosyaNo}`, ydOneri: x.oncekiYatDegeri })); /* YDÖ-1 */ setSg((s) => s.ad || s.hasar ? s : { ad: x.sigortaci_beyan ?? '', hasar: x.sigorta_hasar_dosya_no_beyan ?? '', police: '', eposta: '' }); if (x.sigortaci_beyan) setMusteri((m) => (m === 'Bireysel Müşteri' ? 'Sigorta Şirketi' : m)); }).catch((e) => { if (e instanceof ApiHatasi && e.kod === 403) setYetkisiz(true); else setHata(e.message); });
  // K32 (Dosyayı Aç tıklama azaltma): yat sahibi portal hesabından bildirdiyse doğrulama dayanağı ve açılış özeti ihbardan önerilir (kullanıcı değiştirebilir).
  useEffect(() => { if (!t) return; if (t.bildirim_kanali === 'Portal' && t.talep_sahibi_turu === 'Yat Sahibi') setDayanak((x) => x || 'Yat sahibi kendi portal hesabından bildirdi.'); setOzet((x) => x || String(t.ihtiyac_tanimi ?? '').split(' · ')[0]!.slice(0, 300)); }, [t?.kimlik]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void yukle(); }, [id]);
  const yap = async (f: () => Promise<any>) => { setHata(''); try { await f(); await yukle(); } catch (x) { setHata((x as Error).message); } };
  // DNT-24 (CEO 24.12.2026): yetki duvarında yalnız kırmızı yazı kalmaz; kullanıcıya ne yapacağı söylenir, geri dönüş düğmesi gösterilir.
  if (!t && yetkisiz) return <><button className="btn2 kucuk" onClick={() => geri()}>← Geri</button><Bos m="Bu ihbarı görme yetkiniz bulunmamaktadır." adim="Kart size yanlış düştüyse Yardım | BT Destek'e bildiriniz." sayfa="yardim" etiket="Yardım | BT Destek" /></>;
  if (!t) return hata ? <><button className="btn2 kucuk" onClick={() => geri()}>← Geri</button><div className="hata" role="alert">{hata}</div></> : null;
  const acar = karar === 'Kabul' || karar === 'Koşullu Açılış'; const sigortali = acar && musteri === 'Sigorta Şirketi';
  const benzer: any[] = !t.mukerrerlik_sonucu ? t.adaylar ?? [] : [];
  const yetkiTamam = t.ihbar_yetki_durumu === 'Doğrulandı';
  const yatEksik = { marka: !t.marka, boy: t.tam_boy_m == null, govde: !t.govde_malzemesi || t.govde_malzemesi === 'Bilinmiyor', tahrik: tahrikEksik(t.tahrik_turu) };
  const yatEksikVar = yatEksik.marka || yatEksik.boy || yatEksik.govde || yatEksik.tahrik;
  // SDL-K17: Teknik Uzman boy ve gövdeyi bekler (formda girilirse aynı düğmeyle atanır); yat değeri yalnız kendini Operasyon Müdürü seçen kişiye ve hasar onarımında görünür.
  const tuBekler = (yatEksik.boy && !yt.boy.trim()) || (yatEksik.govde && !yt.govde);
  const ekipRolleri = EKIP_DORT.filter((r) => r !== 'Teknik Uzman' || !tuBekler);
  const ekipAlani = acar && !ekipYok; const ekipSecili = ekipAlani && ekipRolleri.some((r) => ekipF.sec[r]);
  const ydGoster = ekipAlani && hizmet === 'Hasar onarımı' && Boolean(ben) && ekipF.sec['Operasyon Müdürü'] === ben; const ydZorunlu = ydGoster && karar === 'Kabul' && !acilGecici; const ydGirildi = ydGoster && (ydZorunlu || Boolean(ekipF.yd.trim() || ekipF.ydd.trim())); // K32 (demo yürüyüşü): yat değeri olmadan keşif iş emri çıkmaz ve teklif gitmez; açılışta bir kez istenir
  const kesifGoster = ekipAlani && t.oncelik !== 'Kritik';
  // Eksikler düğmenin üstünde adlarıyla yazılır; sunucu aynı kuralları ayrıca denetler.
  const ytb3 = hizmet === 'Hasar onarımı' && !['Kritik', 'Yüksek'].includes(t.oncelik); // YTB-3: yıldız, not ve eksik listesi aynı koşula bağlı
  const eksikler = [
    acar && benzer.length > 0 && !mkr && 'Mükerrerlik kararı', acar && mkr === 'Ayrı olay (gerekçeli)' && !ayrim.trim() && 'Ayrı olay gerekçesi',
    acar && !yetkiTamam && !acilGecici && (karar === 'Kabul' || t.ihbar_yetki_durumu === 'Bilgi Amaçlı') && !dayanak.trim() && 'Doğrulamanın dayanağı',
    sigortali && !sg.ad.trim() && 'Sigorta şirketi', sigortali && karar === 'Kabul' && !acilGecici && !sg.hasar.trim() && 'Sigorta hasar dosya no',
    sigortali && Boolean(eks.ad.trim()) && !eks.eposta.trim() && 'Eksperin e-postası (yalnız adla eksper bağlanmaz)',
    sigortali && karar === 'Kabul' && !acilGecici && !sgKayitli && !sg.eposta.trim() && 'Sigorta şirketinin e-posta adresi (kayıtlı adresi yok)',
    // U2-022 (K37): e-posta biçimi alanın yanında, düğmenin üstünde söylenir (önceden yalnız sunucu reddediyor, ileti sayfanın başında çıkıyordu).
    sigortali && Boolean(eks.eposta.trim()) && !EPOSTA_BICIM.test(eks.eposta.trim()) && 'Eksperin e-postası (geçerli biçimde yazınız)', sigortali && Boolean(sg.eposta.trim()) && !EPOSTA_BICIM.test(sg.eposta.trim()) && 'Sigorta şirketinin e-posta adresi (geçerli biçimde yazınız)', // K32 (U1-048) // EKS-A: e-posta yeterli, ad isteğe bağlı
    karar === 'Koşullu Açılış' && !kosul.trim() && 'İzinli ve yasak işler', karar === 'Bekletme' && !tarih && 'Yeniden değerlendirme tarihi',
    (karar === 'Yönlendirme' || karar === 'Ret') && !gerekce.trim() && 'Gerekçe', acilGecici && !eksik.trim() && 'Eksik alan gerekçesi', acilGecici && !tarih && 'Tamamlama tarihi',
    acar && yatEksikVar && yatEksik.tahrik && tahrikBos && 'Diğer tahrik türü',
    // K35-Y1: Normal ve Planlı öncelikte boy ve gövde boşken dosya açılırsa Teknik Uzman atanmaz, keşif çıkmaz ve Teknik Müdüre fazladan tur düşer; bu yüzden ekip seçilirken ikisi de istenir (boy modelden gelir).
    ekipSecili && !['Kritik', 'Yüksek'].includes(t.oncelik) && yatEksik.boy && !yt.boy.trim() && 'Boy (m)', ekipSecili && !['Kritik', 'Yüksek'].includes(t.oncelik) && yatEksik.govde && !yt.govde && 'Gövde malzemesi',
    // YTB-3 (CEO 02.01.2027, karar 118; K38-5 geri alındı): hasar onarımında açılış formunda marka-model ve tahrik zorunludur (teklif kapısı bunları bekler, dosya.ts yatEksikleri).
    // YTB-2'deki "bilinmiyorsa boş kalabilir" kuralı yalnız hasar onarımı için daraltıldı; diğer hizmet türlerinde aynen sürer. Kritik ve Yüksek öncelikte (acil) beklenmez.
    acar && ytb3 && yatEksik.marka && !markaBilinir(ym) && 'Marka ve model', acar && ytb3 && yatEksik.tahrik && tahrikEksik(yt.tahrik) && 'Tahrik', // U5-Y03 (K40): "Bilinmiyor" zorunluluğu delmez
    ...(ekipSecili ? ekipRolleri.filter((r) => !ekipF.sec[r]).map((r) => `Dosya ekibi: ${r}`) : []), ydGirildi && !(sayiOku(ekipF.yd) > 0) && 'Yat değeri (EUR)', ydGirildi && sayiOku(ekipF.yd) > YAT_DEGERI_UST && 'Yat değeri (en çok 1.000.000.000,00 EUR)' /* U2-023 (K37): sunucu sınırı (yat_degeri.ts) alan yanında; ek teyit yok */, ydGirildi && !ekipF.ydd.trim() && 'Yat değerinin dayanağı',
    !ozet.trim() && 'Açılış özeti',
  ].filter(Boolean) as string[];
  const acilis = async () => {
    setHata(''); setGonderiliyor(true);
    try {
      const yat = acar && yatEksikVar ? { ...ym, ...(yt.boy ? { boy: sayiOku(yt.boy, false) } : {}), ...(yt.govde ? { govde: yt.govde } : {}), ...(yt.tahrik.trim() ? { tahrik: yt.tahrik.trim() } : {}), kaynak: yt.kaynak } : undefined;
      const r = await istek<{ kimlik?: string }>(`/ihbar/${id}/acilis`, { karar, ozet, hizmetTuru: hizmet, musteriTuru: musteri, ...(musteri === 'Sigorta Şirketi' ? { sigortaci: sg.ad.trim() || undefined, sigortaListedeYok: sgYok || undefined, hasarNo: sg.hasar.trim() || undefined, policeNo: sg.police.trim() || undefined, sigortaEposta: sg.eposta.trim() || undefined, eksper: eks.eposta.trim() ? { ad: eks.ad.trim(), eposta: eks.eposta.trim() } : undefined } : {}), kosullar: kosul, eksikBilgi: eksikBilgi || undefined, yenidenTarih: tarih, gerekce, acilGecici, eksikGerekce: eksik, tamamlamaTarih: tarih, garantiliEkipman: gar.var === 'Evet' ? true : gar.var === 'Hayır' ? false : undefined, garantiMarka: gar.marka || undefined, garantiModel: gar.model || undefined, garantiBitis: gar.bitis || undefined,
        dayanak: dayanak.trim() || undefined, mukerrerlik: mkr ? { sonuc: mkr, gerekce: ayrim.trim() || undefined } : undefined, yat,
        ekip: ekipSecili ? { atamalar: Object.fromEntries(ekipRolleri.map((r) => [r, ekipF.sec[r]!])), yatDegeri: ydGirildi ? { deger: sayiOku(ekipF.yd), dayanak: ekipF.ydd.trim() } : undefined, kesifFirma: kesifGoster && ekipF.kf ? ekipF.kf : undefined } : undefined });
      geri(r.kimlik);
    } catch (x) { setHata((x as Error).message); setAcilisHata((x as Error).message); } finally { setGonderiliyor(false); } // U2-022: ileti düğmenin üstünde; sayfa başa kaydırılmaz
  };
  return (
    <>
      {/* YOL-1 (CEO 24.12.2026): tek başına duran geri bağlantısı yerine konum şeridi; Dosyalar'a dönüş buradan. */}
      <nav className="yol-izi" aria-label="Konum"><button type="button" onClick={() => geri()}>Dosyalar</button><span aria-hidden="true">›</span><b>İhbar {t.talep_no}</b></nav>
      <h1>{t.talep_no} · {t.yat_adi}</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      <IhbarFotograflari talep={id} />
      {/* F5a-B8 (CEO 27.12.2026, A): ihbardaki eksikler (ör. yat sahibi iletişim bilgisi) ayrı kart değil, tek satır. */}
      {/* NET-1 (CEO 30.12.2026): ne eksik, neyi engellediği (gerçek kurala göre: açılış formu yalnız Kabulde sigorta hasar dosya numarasını ister; diğerleri açılışı engellemez), kim nasıl tamamlar. */}
      {/* IEK-2 (CEO 31.12.2026): "eksikleri nereden gireceğiz?" — sigorta hasar dosya no çipi açılış formundaki alana götürür; olay tarihi, olay yeri ve yat sahibi bilgisi
          ihbar ekranında alan olmadığı için çiplerin altında satır içi küçük formla girilir (POST /ihbar/:id/eksik-tamamla). */}
      {(t.eksik_bilgiler?.length ?? 0) > 0 && (() => { const l: string[] = t.eksik_bilgiler; const hasar = l.some((x) => /hasar dosya/i.test(x)); return <><DurumSatiri tur="dikkat" bas={`Bu ihbarda ${l.length} bilgi eksik`} alanlar={l}
        cipTikla={(x) => { if (/hasar dosya/i.test(x)) ilkEksigeGit([{ ad: 'Sigorta hasar dosya no', id: 'a-hn', dolu: false }]); else document.getElementById('ie-form')?.querySelector<HTMLElement>('input')?.focus(); }}>
        İhbar edeni veya yat sahibini arayarak öğreniniz. Dosya bu eksiklerle açılabilir; eksikler açılıştan sonra Dosya sayfasından da girilebilir.{hasar ? ' Sigorta hasar dosya numarası olmadan Kabul kararı verilemez; aşağıdaki Sigorta Bilgileri alanına giriniz.' : ''}</DurumSatiri><IhbarEksikFormu id={id} eksik={l} yenile={yukle} /></>; })()}
      {/* OZT-1 (CEO 30.12.2026): özet kartı sade: üstte olay özeti alıntı satırı (yapışık "· Sigorta Durumu: …" ayrılır), yalnız iki rozet (öncelik ve sıradaki adım),
          kenarlıksız iki sütunlu tanım listesi (Kim bildirdi, Nerede, Yat, Sigorta); boş değer yazılmaz, eksikler NET-1 satırındadır. */}
      {(() => { const oz = ozetAyir(t.ihtiyac_tanimi ?? ''); const sg = [t.sigortaci_beyan, t.sigorta_hasar_dosya_no_beyan && `Hasar dosya no: ${t.sigorta_hasar_dosya_no_beyan}`, oz.sigorta].filter(Boolean).join(' · ');
        const satirlar: [string, string][] = ([
          ['Kim bildirdi', [t.talep_sahibi_adi, t.talep_sahibi_turu, t.bildirim_kanali && `${t.bildirim_kanali} ile`].filter(Boolean).join(' · ')],
          ['İletişim kişileri', t.iletisim_kisileri ?? ''],
          ['Nerede', [t.yat_mevcut_konumu, t.yat_mevcut_durumu].filter(Boolean).join(' · ')],
          ['Yat', [[t.marka, t.model].filter(Boolean).join(' '), t.tam_boy_m != null ? `${String(t.tam_boy_m).replace('.', ',')} m` : '', t.govde_malzemesi && t.govde_malzemesi !== 'Bilinmiyor' ? t.govde_malzemesi : ''].filter(Boolean).join(' · ')],
          ['Bildirim Türü', oz.tur],
          ['Sigorta', sg],
        ] as [string, string][]).filter(([, v]) => v.trim());
        return <div className="ozet ihb-ozet">
          {oz.metin && <blockquote className="ihb-alinti">“{oz.metin}”</blockquote>}
          <div className="ihb-ust"><Oncelik o={t.oncelik} /><span className="rozet lac">Sıradaki: Açılış Kararı</span>{t.onerilen_oncelik && t.onerilen_oncelik !== t.oncelik && <span className="ihb-oneri">Sistemin önerdiği: {t.onerilen_oncelik}</span>}</div>
          <dl className="ozet-tanim">{satirlar.map(([a, v]) => <div key={a} className="ot-satir"><dt>{a}</dt><dd>{v}</dd></div>)}</dl>
        {t.ilk_yanit_son && !t.ilk_yanit_zamani && <div className="ihb-yanit"><span>İlk yanıt için son zaman: <b>{saat(t.ilk_yanit_son)}</b></span><button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/ihbar/${id}/ilk-yanit`, {}))}>İlk Yanıt Verildi</button></div>}
        </div>; })()}
      {/* F3: mükerrerlik yalnız benzer dosya varsa sorulur; yoksa program açılışta "Mükerrer değil" yazar. */}
      {benzer.length > 0 && <Blok baslik="Benzer Dosyalar" numarasiz><YzOneriler ihbar={id} />{/* YG-1106 */}
        <DurumSatiri tur="dikkat" bas="Bu ihbara benzeyen açık dosya bulundu.">İhbar bunlardan birine aitse Bu Dosyaya Bağla deyiniz; değilse aşağıda Mükerrer Değil seçip açılışa devam ediniz.</DurumSatiri>
        {benzer.map((a: any) => <div key={a.kimlik} className="uyari"><b>{dosyaEt(a.dosya_no, a.yat_adi)}</b> · {a.neden} · {a.statu} <button type="button" className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/ihbar/${id}/mukerrerlik`, { sonuc: 'Mevcut dosyaya bağlandı', dosya: a.kimlik })).then(() => geri())}>Bu Dosyaya Bağla</button></div>)}
        <div className="ack-karar" id="m-karar" tabIndex={-1} role="radiogroup" aria-label="Mükerrerlik">{([['Mükerrer değil', 'yesil', 'Mükerrer Değil', 'Ayrı bir ihbar; dosya açılır.'], ['Ayrı olay (gerekçeli)', 'sari', 'Ayrı Olay', 'Aynı yatta başka bir olay; gerekçe yazılır.']] as const).map(([x, r, ad, a]) => <button type="button" role="radio" aria-checked={mkr === x} key={x} className={`ack-sec ${r}${mkr === x ? ' secili' : ''}`} onClick={() => setMkr(x)}><b>{ad}</b><small>{a}</small></button>)}</div>
        {mkr === 'Ayrı olay (gerekçeli)' && <><label htmlFor="m-g">Ayrı Olay Gerekçesi</label><input id="m-g" value={ayrim} onChange={(e) => setAyrim(e.target.value)} /></>}
      </Blok>}
      <Blok baslik="Açılış Kararı" numarasiz>
        {/* ACK-1 (CEO 24.12.2026): karar renkli seçim düğmeleriyle; alanlar başlıklı kutularda ve yan yana; açıklama karara göre değişir. */}
        <div className="ack-karar" role="radiogroup" aria-label="Karar">{([['Kabul', 'yesil', 'Dosya açılır; ekip aynı formda atanır.'], ['Koşullu Açılış', 'sari', 'Dosya açılır; izinli ve yasak işler yazılır.'], ['Bekletme', 'gri', 'Karar ileri bir tarihte yeniden değerlendirilir.'], ['Yönlendirme', 'lac', 'İş başka bir kuruluşa yönlendirilir.'], ['Ret', 'kirmizi', 'İhbar gerekçesiyle reddedilir.']] as const).map(([x, r, a]) => <button type="button" role="radio" aria-checked={karar === x} key={x} className={`ack-sec ${r}${karar === x ? ' secili' : ''}`} onClick={() => setKarar(x)}><b>{x}</b><small>{a}</small></button>)}</div>
        {acar && benzer.length === 0 && !t.mukerrerlik_sonucu && <DurumSatiri tur="tamam" bas="Mükerrer kayıt yok.">Bu yat için açık başka dosya bulunmadı. Kontrol kaydı dosya açılırken kendiliğinden yapılır; sizin bir şey yapmanız gerekmez.</DurumSatiri>}
        {acar && <fieldset className="form-kutu"><legend className="fk-baslik">Yetki Doğrulaması</legend>
          {yetkiTamam ? <AD et="Sonuç">Doğrulandı</AD> : <><label htmlFor="y-d">Doğrulamanın Dayanağı{karar === 'Kabul' ? '' : ' (Kabulde Zorunlu)'}</label><input id="y-d" placeholder="Ör. ruhsattaki ad ile ihbar eden aynı" value={dayanak} onChange={(e) => setDayanak(e.target.value)} /></>}
        </fieldset>}
        {acar && <fieldset className="form-kutu"><legend className="fk-baslik">Müşteri ve Hizmet</legend>
          <div className="form-uc"><div><label htmlFor="a-m">Müşteri Türü</label><select id="a-m" value={musteri} onChange={(e) => setMusteri(e.target.value)}>{['Bireysel Müşteri', 'Kurumsal Müşteri', 'Sigorta Şirketi'].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label htmlFor="a-h">Hizmet Türü <SoruIpucu metin={HIZMET_YARDIM} etiket="Hizmet Türü" /></label><select id="a-h" value={hizmet} onChange={(e) => setHizmet(e.target.value)}>{(hizmetler.length ? hizmetler : [hizmet]).map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label htmlFor="a-g">Garanti Süresinde Ekipman Var mı?</label><select id="a-g" value={gar.var} onChange={(e) => setGar({ ...gar, var: e.target.value })}><option value="">Bilinmiyor</option><option>Evet</option><option>Hayır</option></select></div></div>
          {gar.var === 'Evet' && <div className="form-uc"><div><label htmlFor="a-gm">Ekipman Markası</label><input id="a-gm" value={gar.marka} onChange={(e) => setGar({ ...gar, marka: e.target.value })} /></div><div><label htmlFor="a-gmo">Ekipman Modeli</label><input id="a-gmo" value={gar.model} onChange={(e) => setGar({ ...gar, model: e.target.value })} /></div><div><label htmlFor="a-gb">Garanti Bitiş Tarihi</label><input id="a-gb" type="date" value={gar.bitis} onChange={(e) => setGar({ ...gar, bitis: e.target.value })} /></div></div>}
        </fieldset>}
        {sigortali && <fieldset className="form-kutu"><legend className="fk-baslik">Sigorta Bilgileri</legend><div className="form-uc">
          <div><label htmlFor="a-sg">Sigorta Şirketi</label><select id="a-sg" required value={sgYok ? '__yok' : sg.ad} onChange={(e) => { if (e.target.value === '__yok') { setSgYok(true); setSg({ ...sg, ad: (sgl ?? []).some((x) => x.tam_unvan === sg.ad) ? (t.sigortaci_beyan ?? '') : sg.ad }); /* K35 (U1-011): beyan edilen ad korunur */ } else { setSgYok(false); setSg({ ...sg, ad: e.target.value }); } }}><option value="">Seçiniz</option>{(sgl ?? []).map((x) => <option key={x.tam_unvan} value={x.tam_unvan}>{x.tam_unvan}</option>)}<option value="__yok">Listede yok</option></select>
            {sgYok && <><label htmlFor="a-sgy">Sigorta Şirketinin Adı</label><input id="a-sgy" required value={sg.ad} onChange={(e) => setSg({ ...sg, ad: e.target.value })} /><small>{(() => { const a = sg.ad.trim().toLocaleLowerCase('tr-TR'); const p = a ? sgPasif.find((x) => x.tam_unvan.toLocaleLowerCase('tr-TR') === a || x.kisa_ad.toLocaleLowerCase('tr-TR') === a) : undefined; return p ? (p.durum === 'Listede Kayıtlı Değil' ? 'Bu şirketin YATONET 360 kullanıcısı vardır ancak sigorta şirketleri listesinde kayıtlı değildir; listeye eklenmesi için ilgili uzmana bir kez iş düşer.' : `Bu şirket kayıtlıdır ancak durumu ${p.durum}; bu yüzden listede görünmez. Etkinleştirilmesi için ilgili uzmana bir kez iş düşer.`) : 'Listeye eklenmesi için ilgili uzmana bir kez iş düşer.'; })()}</small></>}{/* U2-021 (K37) */}</div>
          <div><label htmlFor="a-hn">Sigorta Hasar Dosya No{karar === 'Kabul' ? '' : ' (Varsa)'}</label><input id="a-hn" required={karar === 'Kabul'} value={sg.hasar} onChange={(e) => setSg({ ...sg, hasar: e.target.value })} /></div>
          <div><label htmlFor="a-pn">Poliçe No</label><input id="a-pn" value={sg.police} onChange={(e) => setSg({ ...sg, police: e.target.value })} /></div></div>
          <label htmlFor="a-se">Sigorta Şirketinin E-posta Adresi <span className="istege-bagli">{sgKayitli ? '(Şirketin kayıtlı adresi var; boş bırakabilirsiniz)' : '(Şirketin kayıtlı adresi yok; lütfen yazınız)'}</span></label><input id="a-se" type="email" value={sg.eposta} onChange={(e) => setSg({ ...sg, eposta: e.target.value })} />
          {sg.eposta.trim() && eks.eposta.trim() && sg.eposta.trim().toLocaleLowerCase('en') === eks.eposta.trim().toLocaleLowerCase('en') && <div className="uyari" role="note">Sigorta adresi eksper adresiyle aynı; doğru mu? Sigorta şirketinin kendi adresini yazınız.</div>}{/* EPS-1 */}
          <div className="iki-tarih"><div><label htmlFor="a-ea">Sigorta Eksperi Ad Soyad <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="a-ea" value={eks.ad} onChange={(e) => setEks({ ...eks, ad: e.target.value })} /></div><div><label htmlFor="a-ee">Sigorta Eksperi E-posta <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="a-ee" type="email" value={eks.eposta} onChange={(e) => setEks({ ...eks, eposta: e.target.value })} /></div></div>
          <Aciklama>E-posta adresi ve eksper şimdi bilinmiyorsa boş bırakınız; dosya açıldıktan sonra Dosya sayfasından eklenir.</Aciklama>
        </fieldset>}
        {acar && yatEksikVar && <fieldset className="form-kutu eksik-yat" id="a-yat"><legend className="fk-baslik">Eksik Yat Bilgileri <SoruIpucu metin={ytb3 ? MARKA_YARDIM_HASAR : MARKA_YARDIM} etiket="Eksik Yat Bilgileri" /></legend><ZorunluNotu metin={ytb3 ? '* Teknik Uzman ataması ve teklif için gerekli.' : '* Teknik Uzman ataması için gerekli.'} />
          {/* YTB-2 (CEO 30.12.2026): Teknik Uzman ataması yalnız boy ve gövdeyi bekler (EkipToplu: "Boy ve Gövde Malzemesini Tamamla"); diğerleri bilinmiyorsa boş kalır. */}
          {(yatEksik.boy || yatEksik.govde) && <DurumSatiri tur="dikkat" bas="Boy ve gövde malzemesi gerekli">Girilmeden Teknik Uzman atanamaz.{ytb3 ? ' Hasar onarımında marka, model ve tahrik de zorunludur; dosya açılmadan giriniz.' : ' Diğerleri bilinmiyorsa boş bırakılabilir.'}</DurumSatiri>}
          {/* K32 (demo yürüyüşü): katalog modeli seçilince kataloğun boyu ve gövdesi boş alanlara gelir (kullanıcı değiştirebilir). */}
          {yatEksik.marka && <MarkaModelAlani id="a-mm" zorunlu={ytb3} deger={ym} degis={setYm} modelSecildi={(m) => { if (m) setYt((y) => ({ ...y, boy: y.boy || (m.boy_m != null ? String(m.boy_m).replace('.', ',') : ''), govde: y.govde || (['Fiber', 'Ahşap', 'Çelik', 'Alüminyum'].includes(m.govde_malzemesi ?? '') ? m.govde_malzemesi! : '') })); }} />}
          {(yatEksik.boy || yatEksik.govde || yatEksik.tahrik) && <div className="form-uc">
            {yatEksik.boy && <div><label htmlFor="a-yb">Boy (m)<span className="zorunlu-yildiz" aria-hidden="true"> *</span></label><input id="a-yb" inputMode="decimal" value={yt.boy} onChange={(e) => setYt({ ...yt, boy: e.target.value })} /></div>}
            {yatEksik.govde && <div><label htmlFor="a-yg">Gövde<span className="zorunlu-yildiz" aria-hidden="true"> *</span></label><select id="a-yg" value={yt.govde} onChange={(e) => setYt({ ...yt, govde: e.target.value })}><option value="">Seçiniz</option>{['Fiber', 'Ahşap', 'Çelik', 'Alüminyum'].map((x) => <option key={x}>{x}</option>)}</select></div>}
            {yatEksik.tahrik && <div><label htmlFor="a-yt">Tahrik{ytb3 && <span className="zorunlu-yildiz" aria-hidden="true"> *</span>}</label><TahrikSecimi id="a-yt" deger={yt.tahrik} degis={(x) => setYt({ ...yt, tahrik: x })} digerBos={setTahrikBos} bilinmiyorYok={ytb3} /></div>}
          </div>}
          {(yatEksik.boy || yatEksik.govde) && <div className="yt-kaynak"><label htmlFor="a-yk">Boy ve Gövde Bilgisi Nereden Alındı?</label><select id="a-yk" value={yt.kaynak.startsWith('Diğer') ? 'Diğer' : yt.kaynak} onChange={(e) => setYt({ ...yt, kaynak: e.target.value === 'Diğer' ? 'Diğer: ' : e.target.value })}>{['Ruhsat', 'Telefon (kaptan / yat sahibi)', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select>{yt.kaynak.startsWith('Diğer') && <><label htmlFor="a-ykd">Diğer Kaynak</label><input id="a-ykd" required placeholder="Bilginin kaynağını yazınız" value={yt.kaynak.replace(/^Diğer:? ?/, '')} onChange={(e) => setYt({ ...yt, kaynak: `Diğer: ${e.target.value}` })} /></>}</div>}
        </fieldset>}
        {karar === 'Koşullu Açılış' && <fieldset className="form-kutu"><legend className="fk-baslik">Koşullar</legend><label htmlFor="a-ko">İzinli ve Yasak İşler</label><textarea id="a-ko" rows={2} value={kosul} onChange={(e) => setKosul(e.target.value)} />
          <label htmlFor="a-eb">Sigortadan İstenecek Eksik Bilgi veya Belge (Sigorta Görevlendirmesinde)</label><input id="a-eb" value={eksikBilgi} onChange={(e) => setEksikBilgi(e.target.value)} /></fieldset>}
        {(karar === 'Yönlendirme' || karar === 'Ret') && <><label htmlFor="a-gr">Gerekçe</label><textarea id="a-gr" rows={2} value={gerekce} onChange={(e) => setGerekce(e.target.value)} /></>}
        {t.oncelik === 'Kritik' && karar === 'Kabul' && <label className="kutu"><input type="checkbox" checked={acilGecici} onChange={(e) => setAcilGecici(e.target.checked)} /><span>Acil Geçici Açılış</span></label>}
        {(acilGecici || karar === 'Bekletme') && <div className="iki-tarih">{acilGecici && <div><label htmlFor="a-e">Eksik Alan Gerekçesi</label><input id="a-e" value={eksik} onChange={(e) => setEksik(e.target.value)} /></div>}<div><label htmlFor="a-t">{acilGecici ? 'Tamamlama Tarihi' : 'Yeniden Değerlendirme Tarihi'}</label><input id="a-t" type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} /></div></div>}
        {ekipAlani && <AcilisEkipAlani id={id} v={ekipF} degis={setEkipF} tuBekler={tuBekler} ydGoster={ydGoster} kesifGoster={kesifGoster} gizle={() => setEkipYok(true)} />}
        <label htmlFor="a-o">Açılış Özeti</label><textarea id="a-o" className="ack-ozet" rows={2} placeholder="Kararın kısa gerekçesi ve ilk notlar" value={ozet} onChange={(e) => setOzet(e.target.value)} />
        {/* NET-1 (CEO 30.12.2026): işlem tamamlanamaz, kaç bilgi eksik, hangileri; Eksikleri Tamamla ilk eksik alana götürür. */}
        <EksikSatiri eksik={eksikler} eylem={`${karar} kaydedilemez`} alanlar={eksikler.map((e) => ({ ad: e, id: ACILIS_ALAN[e] ?? 'a-o', dolu: false }))} />
        {acilisHata && <div className="hata" role="alert">{acilisHata}</div>}{/* U2-022 (K37) */}
        <div className="dugmeler orta"><button className="btn2 birincil" disabled={eksikler.length > 0 || gonderiliyor} onClick={() => { setAcilisHata(''); void acilis(); }}>{acar ? 'Dosyayı Aç' : `Kararı Kaydet: ${karar}`}</button></div>
      </Blok>
    </>
  );
}

/** F3 (CEO 26.12.2026): tek ekranda atanan dört ekip rolü. */
/** AŞM-1 A: yapılacak yoksa aşamanın beklenen işi (sorumlu rolle). */
const BEKLENEN_IS: Record<string, string> = { Teklif: 'Keşif paketinin onayı (Teknik Müdür)', Onay: 'Fiyat teklifinin gönderimi (Dosya Sorumlusu)', Uygulama: 'Sigorta veya müşteri onayı (Dosya Sorumlusu izler)', Kontrol: 'Teknik kabul (Teknik Uzman)', Teslim: 'Kontrol listesi ve nihai kabul (Teknik Uzman)' };
const EKIP_DORT = ['Dosya Sorumlusu', 'Operasyon Müdürü', 'Teknik Müdür', 'Teknik Uzman'] as const;
type EkipOnerisi = { kimlik: string; durum: string; oneren: string; makam: string | null; iade_gerekcesi: string | null; satirlar: { rol: string; kullanici: string; ad_soyad: string }[] };
/**
 * F3 (CEO 26.12.2026, F3-A): dosya ekibi tek formda atanır. Program her rol için kapasitesi en uygun kişiyi önerir (YG-047, YG-146); kullanıcı değiştirebilir.
 * SDL-K2: izin sahibi kendini de doğrudan atar (onay kartı yok, üst makama bilgi). Yetkisi olmayan atama varsa öneri tek onayla kesinleşir; onay makamını program belirler.
 */
function EkipToplu({ id, d, gonder }: { id: string; d: DosyaAyrinti; gonder: (atamalar: Record<string, string>, kesifFirma?: string, yatDegeri?: { deger: number; dayanak: string }) => void }) {
  const tuVar = d.ekip.some((e) => e.rol === 'Teknik Uzman' || e.rol === 'Sorumlu Teknik Uzman (Koordinatör)');
  const bg = d.yapilacaklar.some((y) => y.is === 'Boy ve Gövde Malzemesini Tamamla');
  const roller = EKIP_DORT.filter((r) => (r === 'Teknik Uzman' ? !tuVar && !bg : !d.ekip.some((e) => e.rol === r)));
  const on = d.ekipOnerisi ?? null;
  const [adaylar, setAdaylar] = useState<Record<string, { kimlik: string; ad_soyad: string; oran: number | null }[]>>({});
  const [sec, setSec] = useState<Record<string, string>>({});
  const [kf, setKf] = useState<{ k: string; ad: string } | null>(null); const [kfAc, setKfAc] = useState(false); // SDL-K10
  const kesifSecilir = d.oncelik !== 'Kritik' && !d.yurt_disi;
  // SDL H2 (CEO 31.12.2026): yat değeri kesin değilse ve kullanıcı girebiliyorsa (YDG-2 ya da kendini Operasyon Müdürü seçiyorsa) ekip, yat değeri ve keşif firması tek formdadır.
  const ben = useContext(OturumBaglami)?.kullanici;
  const [ydV, setYdV] = useState<{ durum: string; gerekli?: boolean; girebilir: boolean } | null>(null); const [ydDeger, setYdDeger] = useState(''); const [ydDayanak, setYdDayanak] = useState('');
  useEffect(() => { void istek<{ durum: string; gerekli?: boolean; girebilir: boolean }>(`/dosya/${id}/yat-degeri`).then(setYdV).catch(() => setYdV(null)); }, [id]);
  const ydAlani = Boolean(ydV?.gerekli && ydV.durum !== 'Kesin' && (ydV.girebilir || (ben && sec['Operasyon Müdürü'] === ben)));
  const ydGirildi = ydAlani && Boolean(ydDeger.trim() || ydDayanak.trim());
  const anahtar = roller.join('|');
  useEffect(() => {
    let iptal = false;
    void Promise.all(roller.map((r) => istek<{ kimlik: string; ad_soyad: string; oran: number | null }[]>(`/dosya/${id}/ekip-oneri?rol=${encodeURIComponent(r)}`).then((l) => [r, l] as const).catch(() => [r, []] as const))).then((l) => {
      if (iptal) return;
      setAdaylar(Object.fromEntries(l));
      // Öneri: iade edilen önerideki kişi, yoksa kapasitesi en uygun ilk kişi (liste kapasiteye göre sıralı gelir; dolu kişi seçilmez).
      setSec(Object.fromEntries(l.map(([r, x]) => [r, on?.satirlar.find((s) => s.rol === r)?.kullanici ?? x.find((a) => a.oran === null || a.oran < 100)?.kimlik ?? ''])));
    });
    return () => { iptal = true; };
  }, [id, anahtar, on?.kimlik]); // eslint-disable-line react-hooks/exhaustive-deps
  if (on?.durum === 'Bekliyor') return <fieldset className="form-kutu" id="et-ata"><legend className="fk-baslik">Onay Bekleyen Ekip Önerisi</legend>
    <DurumSatiri tur="bilgi" bas={`Ekip önerisi ${on.makam ?? 'onay makamının'} onayında.`} islem={on.makam ?? null}>{on.oneren} ekibi önerdi; onaylandığında dört atama birlikte kesinleşir.</DurumSatiri>
    <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rol</th><th>Kişi</th></tr></thead>
      <tbody>{on.satirlar.map((x) => <tr key={x.rol}><td data-ad="Rol" className="sut-dar"><em className="rozet lac">{x.rol}</em></td><td data-ad="Kişi"><b>{x.ad_soyad}</b></td></tr>)}</tbody></STablo></div>
  </fieldset>;
  if (!roller.length) return null;
  const eksik = [...roller.filter((r) => !sec[r]), ...(ydGirildi && !(sayiOku(ydDeger) > 0) ? ['Yat Değeri (EUR)'] : []), ...(ydGirildi && !ydDayanak.trim() ? ['Dayanak'] : [])];
  return <fieldset className="form-kutu" id="et-ata"><legend className="fk-baslik">Dosya Ekibini Ata</legend>
    {on?.durum === 'İade Edildi' && <DurumSatiri tur="dikkat" bas={<>Önceki öneri iade edildi{on.iade_gerekcesi ? `: ${on.iade_gerekcesi}` : ''}</>}>Düzeltip yeniden gönderiniz.</DurumSatiri>}
    <Aciklama>Program her rol için kapasitesi en uygun kişiyi önerdi; gerekirse değiştiriniz. Kendinizi atamanız onay beklemez; üst makama bilgi gider.</Aciklama>
    <div className="form-uc">{roller.map((r) => <div key={r}><label htmlFor={`et-${r}`}>{r}</label><select id={`et-${r}`} value={sec[r] ?? ''} onChange={(e) => setSec({ ...sec, [r]: e.target.value })}><option value="">Seçiniz</option>{(adaylar[r] ?? []).map((a) => <option key={a.kimlik} value={a.kimlik} disabled={a.oran !== null && a.oran >= 100}>{a.ad_soyad}{a.oran !== null ? ` · Kapasite %${a.oran}` : ''}</option>)}</select></div>)}</div>
    {bg && !tuVar && <Aciklama>Teknik Uzman, boy ve gövde malzemesi girildikten sonra atanır (Yat bölümü).</Aciklama>}
    {ydAlani && <div className="form-uc"><div><label htmlFor="et-yd">Yat Değeri (EUR) <SoruIpucu metin="Yat değerini dayanağıyla girerseniz değer kesinleşir ve ekip atanınca keşif iş emri hemen çıkar. Bilmiyorsanız boş bırakınız; sonra Yat Değeri bölümünden girersiniz." etiket="Yat Değeri" /></label><input id="et-yd" inputMode="decimal" value={ydDeger} onChange={(e) => setYdDeger(e.target.value)} /></div>
      <div><label htmlFor="et-ydd">Dayanak</label><input id="et-ydd" value={ydDayanak} onChange={(e) => setYdDayanak(e.target.value)} /></div></div>}
    {/* SDL-K10 (CEO 31.12.2026): keşif firması isteğe bağlı; seçilirse ekip tamamlanınca keşif iş emri bu firmaya kendiliğinden gider, Teknik Müdüre bilgi düşer. */}
    {kesifSecilir && <div className="kesif-firma"><label>Keşif Firması <span className="istege-bagli">(İsteğe Bağlı)</span> <SoruIpucu metin="Firmayı seçerseniz ekip tamamlanınca keşif iş emri bu firmaya kendiliğinden gönderilir. Teknik Müdür, firma kabul etmeden önce firmayı değiştirebilir. Seçmezseniz keşif iş emrini Teknik Müdür çıkarır." etiket="Keşif Firması" /></label>
      {kf ? <DurumSatiri tur="tamam" bas={`Keşif firması: ${kf.ad}`}><button type="button" className="btn2 kucuk ertele cerceve" onClick={() => setKf(null)}>Kaldır</button></DurumSatiri>
        : kfAc ? <FirmaAdaylari dosya={id} tur="KN" sec={(k, ad) => { setKf({ k, ad }); setKfAc(false); }} /> : <div className="dugmeler"><button type="button" className="btn2 kucuk ertele" onClick={() => setKfAc(true)}>Keşif Firması Seç</button></div>}</div>}
    <EksikSatiri eksik={eksik} kucuk={false} eylem="Ekip atanamaz" alanlar={eksik.map((r) => ({ ad: r, id: r === 'Yat Değeri (EUR)' ? 'et-yd' : r === 'Dayanak' ? 'et-ydd' : `et-${r}`, dolu: false }))} />
    <button type="button" className="btn2 birincil" disabled={eksik.length > 0} onClick={() => gonder(Object.fromEntries(roller.map((r) => [r, sec[r]!])), kesifSecilir ? kf?.k : undefined, ydGirildi ? { deger: sayiOku(ydDeger), dayanak: ydDayanak.trim() } : undefined)}>Ekibi Ata</button>
  </fieldset>;
}

function DosyaEkrani({ id, geri, roller }: { id: string; geri: () => void; roller: string[] }) {
  const [d, setD] = useState<DosyaAyrinti | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [yd, setYd] = useState<Record<string, string> | null>(null); const [tBit, setTBit] = useState<Record<string, string>>({}); const [alt, setAlt] = useState({ tanim: '', gerekce: '' }); const [birA, setBirA] = useState(''); const [birG, setBirG] = useState(''); const [rol, setRol] = useState(''); const [adaylar, setAdaylar] = useState<{ kimlik: string; ad_soyad: string; oran: number | null }[]>([]); const [kisi, setKisi] = useState(''); const [devir, setDevir] = useState('');
  const [belgeler, setBelgeler] = useState<Belge[]>([]); const [bNeden, setBNeden] = useState(BEKLEME[0]!); const [bSorumlu, setBSorumlu] = useState(''); const [bTarih, setBTarih] = useState(''); const [bIe, setBIe] = useState(''); const [bKanit, setBKanit] = useState('');
  const [oYeni, setOYeni] = useState(''); const [oGerekce, setOGerekce] = useState(''); const [aGerekce, setAGerekce] = useState(''); const [gecisHata, setGecisHata] = useState(''); // CEO 31.12.2026: aşama geçişi hatası düğmenin yanında
  const [yatDuzelt, setYatDuzelt] = useState(false); const [yMarka, setYMarka] = useState<MarkaGirdisi>({}); const [yatKayit, setYatKayit] = useState(false); /* YTD-1 */ const [gitNot, setGitNot] = useState(""); // BLG-1
  // DMO-7: Yat Tipi ve Bayrak; null iken kayıtlı değer gösterilir (kullanıcı değiştirince kendi değeri).
  const [yTip, setYTip] = useState<string | null>(null); const [yKul, setYKul] = useState<string | null>(null); const [yBayrak, setYBayrak] = useState<string | null>(null); const [yatTurleri, setYatTurleri] = useState<string[]>([]);
  useEffect(() => { void istek<string[]>('/yat-turleri').then(setYatTurleri).catch(() => setYatTurleri([])); }, []);
  const [gnsl, setGnsl] = useState(''); const [drn, setDrn] = useState(''); const [yIe, setYIe] = useState(''); const [yUr, setYUr] = useState('');
  const [kTur, setKTur] = useState('İş'); const [kBaslik, setKBaslik] = useState(''); const [kOlcut, setKOlcut] = useState(''); const [kBelge, setKBelge] = useState(''); const [kSahip, setKSahip] = useState(''); const [kTarih, setKTarih] = useState(''); const [boy, setBoy] = useState(''); const [govde, setGovde] = useState(''); const [tahrik, setTahrik] = useState(''); const [yTahrikBos, setYTahrikBos] = useState(false); const [kaynak, setKaynak] = useState('Ruhsat');
  useEffect(() => { const f = (e: Event) => { if ((e as CustomEvent<string>).detail === id) void istek<DosyaAyrinti>(`/dosya/${id}`).then(setD).catch(() => undefined); }; window.addEventListener('dosya-ticari-degisti', f); return () => window.removeEventListener('dosya-ticari-degisti', f); }, [id]); // U4-Y06 (K40): ticari kayıttan sonra dosya özeti yenilenir
  const yukle = () => Promise.all([istek<DosyaAyrinti>(`/dosya/${id}`).then(setD), istek<Belge[]>(`/belge?bagTuru=Dosya&bagKimligi=${id}`).then(setBelgeler).catch(() => setBelgeler([]))]).catch((e) => setHata(e.message));
  useEffect(() => { void yukle(); }, [id]);
  // K32 (U1-019): eksik yat bilgisi formu kayıtlı boy, gövde ve tahrikle dolu gelir; yalnız eksik alan girilir, kayıtlı bilgi boş gönderilip silinmez.
  useEffect(() => { if (!d?.yat || yatDuzelt) return; setBoy(d.yat.tam_boy_m != null ? String(d.yat.tam_boy_m).replace('.', ',') : ''); setGovde(d.yat.govde_malzemesi ?? ''); setTahrik(d.yat.tahrik_turu ?? ''); }, [d?.yat?.tam_boy_m, d?.yat?.govde_malzemesi, d?.yat?.tahrik_turu]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => { setHata(''); void yukle(); }; window.addEventListener('kayit-yenile', f); return () => window.removeEventListener('kayit-yenile', f); }, [id]); // YG-1382
  useEffect(() => { if (!rol) { setAdaylar([]); return; } void istek<typeof adaylar>(`/dosya/${id}/ekip-oneri?rol=${encodeURIComponent(rol)}`).then(setAdaylar).catch((e) => setHata(e.message)); }, [rol, id]);
  const [sonrakiForm, setSonrakiForm] = useState(false); // YG-1360: adım tamamlanınca sıradaki form açılır
  // EKS-3: aşamaya ait olmayan kapalı bloklar "Diğer Bölümleri Göster" ile açılır; tercih kişi başına hatırlanır.
  const oturum = useContext(OturumBaglami); const akis = useRef<HTMLDivElement>(null); const [gizliSayi, setGizliSayi] = useState(0); const [toplamSayi, setToplamSayi] = useState(0); const [oturdu, setOturdu] = useState(false); /* BLM-1 */ const [aktifBolum, setAktifBolum] = useState('');
  const [tumu, setTumu] = useState(() => { try { return localStorage.getItem(TUM_BOLUMLER) === '1'; } catch { return false; } });
  const tumunuDegistir = () => { const y = !tumu; setTumu(y); try { localStorage.setItem(TUM_BOLUMLER, y ? '1' : '0'); } catch { /* tarayıcı depolaması kapalı */ } };
  // U1-025 (K33): kısayol gizli bir bölüme gidince bütün bölümler kalıcı açılmaz. Görünüm kısa süre açılır, aranan bölüm bulunup açılınca (open) eski görünüme döner;
  // açılan bölüm açık kaldığı için görünür kalır, diğer 90'ı aşkın bölüm gizli kalır. Seçim tarayıcıya yazılmaz.
  const [gecici, setGecici] = useState(false);
  useEffect(() => { if (!gecici) return undefined; const z = window.setTimeout(() => { setTumu(false); setGecici(false); }, 2500); return () => window.clearTimeout(z); }, [gecici]);
  const oneCikan = (x: DosyaAyrinti) => [...(ASAMA_BLOKLARI[x.statu === 'Aktif' ? x.asama ?? '' : x.statu] ?? []), ...(x.sureler.some((y) => !y.tamamlanma && (y.renk === 'kırmızı' || y.renk === 'sarı')) ? ['Süreler'] : [])];
  useEffect(() => {
    const a = akis.current; if (!a || !d) return;
    const one = oneCikan(d); const benim = new Set([...(oturum?.roller ?? []), ...d.rollerim]);
    const ad = (s: Element) => ((s.querySelector('.oz-bas, .kt-ad')?.textContent ?? s.firstChild?.textContent ?? s.textContent ?? '').trim());
    const isle = () => {
      // Kendi açılır kutusu olan bölümlerde (blok dışı) aşama işareti başlıktan bulunur.
      for (const s of a.querySelectorAll('details > summary')) { const k = s.parentElement as HTMLDetailsElement; if (!k.classList.contains('katla') && one.includes(ad(s))) k.dataset.asamada = '1'; }
      // Yapılacak işin formu hangi bloktaysa o blok öne çıkar; iş bu kişinin rolündeyse açık başlar.
      for (const y of d.yapilacaklar) { const el = y.form ? document.getElementById(y.form.hedef) : null; const k = el?.closest<HTMLDetailsElement>('details.katla'); if (k && !k.dataset.asamada) { k.dataset.asamada = '1'; if (benim.has(y.sorumlu)) k.open = true; } }
      const ust = [...a.querySelectorAll<HTMLDetailsElement>('details')].filter((x) => !x.parentElement?.closest('details') && !x.closest('td'));
      setToplamSayi(ust.length); setGizliSayi(ust.filter((x) => !x.open && !x.classList.contains('asamada') && !x.dataset.asamada).length);
    };
    // BLM-1 (CEO 02.01.2027, karar 118): bölümler dosyanın verisi geldikçe (bölüm bileşenleri kendi kayıtlarını yükledikçe) çizilir; önceden sayı ilk çizimde okunuyordu ve aynı
    // dosya türünde 17 ile 102 arasında değişiyordu (U3 Y-11: erken okuma). Sayı ve Yalnız Bu Aşama'nın gizlediği küme, sayfa 1,5 sn değişmeden kalınca (bütün bölümler yüklenince)
    // birlikte okunur; o ana kadar düğme sayısız görünür, ara (eksik) sayı gösterilmez.
    let t = 0; let o = 0; setOturdu(false); isle();
    const otur = () => { window.clearTimeout(o); o = window.setTimeout(() => { isle(); setOturdu(true); }, 1500); }; otur();
    const m = new MutationObserver(() => { window.clearTimeout(t); t = window.setTimeout(isle, 250); otur(); }); m.observe(a, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    return () => { m.disconnect(); window.clearTimeout(t); window.clearTimeout(o); };
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const yap = async (f: () => Promise<any>) => { setHata(''); setNot(''); try { const r = await f(); if (r?.uyari) setNot(r.uyari); await yukle(); setSonrakiForm(true); } catch (x) { setHata((x as Error).message); window.scrollTo(0, 0); } };
  // BLT-1 (CEO 24.12.2026): belge türü seçilir; istenen belge kontrolü türe bakar (dosya adına bağlı kalmaz).
  const [yBelgeTur, setYBelgeTur] = useState('Dosya Belgesi');
  const yukleBelge = async (f: File) => {
    const q = new URLSearchParams({ ad: f.name, tur: yBelgeTur, bagTuru: 'Dosya', bagKimligi: id, kaynak: 'Elden', dosya: f.name });
    if (yIe) q.set('isEmri', yIe); if (yUr) q.set('ureten', yUr); // YG-606
    const r = await belgeGonder(q, f);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.hata ?? 'Yükleme tamamlanamadı.');
    setBKanit(j.belge);
  };
  // YG-1360: formu açar (kapalı bölümleri açar, alana kaydırır ve odaklar).
  // FRM-1 (CEO 24.12.2026): form bu kullanıcının ekranında yoksa düğme sessiz kalmaz; işi kimin yapacağı yazılır.
  const formAc = (h: string, sorumlu?: string) => setTimeout(() => { const el = document.getElementById(h); if (!el) { setNot(`Bu işi ${sorumlu ?? 'ilgili rol'} yapar; form yalnız onun ekranında açılır. İş, onun Bugün sayfasında görünür.`); window.scrollTo(0, 0); return; } for (let p = el.closest('details'); p; p = p.parentElement?.closest('details') ?? null) p.open = true; el.scrollIntoView({ block: 'center' }); el.focus(); }, 0);
  useEffect(() => {
    if (!sonrakiForm || !d) return; setSonrakiForm(false);
    const s = d.yapilacaklar.find((x) => x.form && document.getElementById(x.form.hedef) && (!x.form.rol || document.querySelector(`#${x.form.hedef} option[value="${x.form.rol}"]`)));
    if (!s?.form) return; if (s.form.rol) { setRol(s.form.rol); setKisi(''); }
    formAc(s.form.hedef);
  }, [sonrakiForm, d]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setYatDuzelt(false), [d?.yat.kayit_surumu]); // YTB-1: kayıttan sonra form kapanır
  const [hatir, setHatir] = useState<Record<string, string>>({}); // CEO 31.12.2026: kanca erken dönüşten ÖNCE (dosya açılınca beyaz ekran nedeni buydu). BAY-1: bu oturumda gönderilen hatırlatmalar
  if (!d) return hata ? <div className="hata" role="alert">{hata}</div> : null;
  const yatEksik = [!(d.yat.marka && d.yat.model) && 'Marka / Model', d.yat.tam_boy_m == null && 'Boy', !d.yat.govde_malzemesi && 'Gövde', tahrikEksik(d.yat.tahrik_turu) && 'Tahrik'].filter(Boolean) as string[];
  const yatTam = yatEksik.length === 0;
  const yatDuzeltAc = () => { setYTip(null); setYKul(null); setYBayrak(null); setBoy(d.yat.tam_boy_m != null ? String(d.yat.tam_boy_m).replace('.', ',') : ''); setGovde(d.yat.govde_malzemesi ?? ''); setTahrik(d.yat.tahrik_turu ?? ''); setYatDuzelt(true); };
  /** EKS-Y (CEO 31.12.2026): yat özetindeki eksik hücreden Yat bilgisi düzenleme formu açılır ve ilgili kutuya gidilir (bulunamazsa y-b). */
  const YAT_EKSIK_HEDEF: Record<string, string> = { 'Yat Tipi': 'y-tp', Kullanım: 'y-ku', 'Marka / Model': `ym-${id}-m`, Boy: 'y-b', 'Gövde Malzemesi': 'y-g', Tahrik: 'y-t', Bayrak: 'y-by' };
  const yatEksikTamamla = (et: string) => {
    if (yatTam && !yatDuzelt) yatDuzeltAc();
    setTimeout(() => { const el = document.getElementById(YAT_EKSIK_HEDEF[et] ?? 'y-b') ?? document.getElementById('y-b'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus({ preventScroll: true }); }, 60);
  };
  const ds = d.rollerim.includes('Dosya Sorumlusu');
  const sonraki = d.asama ? ASAMALAR[ASAMALAR.indexOf(d.asama) + 1] : undefined;
  const acikBekleme = d.bekleme.filter((b) => !b.kaldirilma_zamani);
  // EKS-3: aşamaya ait bloklar, bu dosyanın bekleyen iş kartları ve kişinin sıradaki işi.
  const one = oneCikan(d); const benimRoller = new Set([...(oturum?.roller ?? []), ...d.rollerim]);
  const baglam = { one: new Set(one), bekleyen: bekleyenSayilari(oturum?.kartlar ?? [], 'dosya', d.dosya_no) };
  // BLG-1 (CEO 29.12.2026): Bölüme Git hiçbir zaman sessiz kalmaz. bolumAc önce "Diğer Bölümleri Göster"e basabilir; konumaGit gibi yeniden denenir. Bölüm yine
  // bulunamazsa nedeni tek satırla yazılır ve sayfa başa kayar. Dış tarafın işi (ör. firmanın izin belgesi) LGM ekranında bölüm açmaz, kimin yaptığı yazılır.
  const bolumeGit = (bolum: string | undefined, sorumlu?: string, git?: { dis?: string; yer?: string; not?: string }) => {
    setGitNot('');
    if (git?.not) { setGitNot(git.not); return; } // BLG-4: hedef bu sayfada değil; bölüm aranmaz, nedeni yazılır
    const yoksa = () => { setGitNot(git?.dis ? `Bu işi ${git.dis} yapar; ${git.yer ?? 'ilgili alan'} yalnız onun ekranında açılır. İş, onun bekleyen işlerinde görünür.` : bolum === 'Teknik Kabul' ? 'Teknik Kabul bölümü onarım iş emri verilip firma işi tamamlayınca açılır.' : `${bolum ?? 'İlgili'} bölümü bu ekranda açık değildir. Bu işi ${sorumlu ?? 'ilgili rol'} yapar; bölüm yalnız onun ekranında açılır. İş, onun Bugün sayfasında görünür.`); window.scrollTo({ top: 0, behavior: 'smooth' }); document.getElementById('yapilacaklar')?.focus(); };
    if (git?.dis || !bolum) { yoksa(); return; }
    let n = 0; const t = window.setInterval(() => { if (bolumAc(bolum)) window.clearInterval(t); else if (++n > 15) { window.clearInterval(t); yoksa(); } }, 200);
  };
  // DNT-20b (R01 §9): atama izni olmayan üst makam, izin sahibi rolün tek gerçek sahibi atanacakken (kimse kendini atayamaz) atamayı yapar (sunucu ustAtamaIzinleri).
  const ataIzni = (x: string) => d.izinler.includes(x) || (d.ustAtamaIzinleri ?? []).includes(x);
  // F3 (CEO 26.12.2026): açılış kontrolündeki dosyada ekip tek formda atanır (Dosya Ekibini Ata); onay bekleyen öneri de burada görünür.
  const topluEkip = d.statu === 'Açılış Kontrolünde' && (ataIzni('dosya.ata.operasyon') || ataIzni('dosya.ata.teknik') || Boolean(d.ekipOnerisi));
  const izinliRoller = EKIP_ROLLERI.filter((r) => (['Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Müdürü'].includes(r) && ataIzni('dosya.ata.operasyon')) || (['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür', 'Saha Koordinatörü'].includes(r) && ataIzni('dosya.ata.teknik')) || ((r === 'Kalite Uzmanı' || r === 'Yedek Kalite Uzmanı') && ataIzni('dosya.ata.kalite')) || (r === 'Tedarik Uzmanı' && ataIzni('dosya.ata.tedarik')));
  return (
    <>
      <nav className="yol-izi" aria-label="Konum"><button type="button" onClick={geri}>Dosyalar</button><span aria-hidden="true">›</span><b>{dosyaEt(d.dosya_no, d.yat_adi)}</b></nav>
      <h1>{dosyaEt(d.dosya_no, d.yat_adi)} · {d.yat.yat_adi}</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {not && <DurumSatiri tur="dikkat" bas={<>{not}</>} />}
      {d.musteri_risk_olayi && <DurumSatiri tur="dikkat" bas={<>Müşteri Risk Olayı: {d.musteri_risk_olayi}</>} />}
      {/* EKP-1 ve NET-1 (CEO 30.12.2026): eksik belge, yat, klas ve kullanım, acil açılış, malik ve dosya bilgisi satırları tek panelde (RK2-A, F3, F3-K1, F5a-B8 yönlendirmeleri aynı hedeflerle). */}
      {!['Kapalı', 'Teknik Kapalı', 'İptal'].includes(d.statu) && <TamamlanacakBilgiler d={d} git={bolumeGit} />}
      {/* DNT12-K2 (CEO 22.12.2026): vefat işaretli dosyada temsilci kaydı kutusu yalnız Hukuk, Risk ve Uyum Direktörüne görünür. */}
      {d.vefat_isareti && roller.includes('Hukuk, Risk ve Uyum Direktörü') && <VefatTemsilci id={id} belgeler={belgeler} tamam={(x) => { setHata(''); setNot(x); return yukle(); }} />}
      {/* OZT-1 (CEO 30.12.2026): dosya özet kartı ihbar özetiyle aynı dilde: üstte olay özeti (Kısa Teknik Tanım) alıntı satırı, yalnız iki rozet (öncelik ve sıradaki adım),
          kenarlıksız gruplu iki sütunlu tanım listesi; boş değer yazılmaz ("—" yok). Statü ve aşama listede; uyarılar (Hasar İlerleyebilir, Cayma Hakkı) değerin yanında. */}
      {(() => { const oz = ozetAyir(d.kisa_teknik_tanim ?? ''); const siradaki = d.statu === 'Aktif' ? (sonraki ? `Sıradaki: ${sonraki} Aşaması` : 'Sıradaki: Kapanış') : `Durum: ${d.statu}`;
        return <div className="ozet ihb-ozet">
        {oz.metin && <blockquote className="ihb-alinti">“{oz.metin}”</blockquote>}
        <div className="ihb-ust"><Oncelik o={d.oncelik} /><span className="rozet lac">{siradaki}</span></div>
        <OzetTanim gruplar={[
          { baslik: 'Dosya', satirlar: [['Durum', d.statu === 'Kapalı' ? 'Kapalı · Tamamlandı' /* U5-Y05 (K40): kapanmış dosyada son aşama adı yazılmaz */ : [d.statu, d.asama && `${d.asama} aşaması`].filter(Boolean).join(' · ')], ['Konum', d.konum],
            ['Hasar Durumu', d.hasar_ilerleyebilir ? <em className="rozet kirmizi">Hasar İlerleyebilir</em> : null]] },
          { baslik: 'Müşteri', satirlar: [['Müşteri Türü', d.musteri_turu === 'Belirlenmedi' ? <em className="rozet kirmizi">Belirlenmedi</em> : <>{d.musteri_turu}{d.bireysel6502 && <span className="rozet-soru"> <em className="rozet sari">Cayma Hakkı</em><SoruIpucu metin={CAYMA_YARDIM} etiket="Cayma Hakkı" /></span>}</>],
            ['Dosya Niteliği', d.dosya_niteligi]] },
          ...(d.sigorta ? [{ baslik: 'Sigorta', satirlar: [['Sigorta Şirketi', d.sigorta.sigortaci_adi], ['Hasar Dosya No', d.sigorta.sigorta_hasar_dosya_no], ['Poliçe No', d.sigorta.police_no], ['Sigorta Durumu', oz.sigorta]] as OzetSatiri[] }] : []),
        ]} />
        {/* EKSD-29 (CEO 22.12.2026): Beklemede işaretini kaldırma ikincil işlemdir, onay sorar ve yalnız dosyanın Dosya Sorumlusuna veya Operasyon Müdürüne görünür (süre durduran işareti açan makamlar). */}
        {acikBekleme.map((b) => <DurumSatiri key={b.kimlik} tur="dikkat" bas={`Beklemede: ${b.neden}`} dugme={(d.yetki.dosyaSorumlusu || benimRoller.has('Operasyon Müdürü')) ? <button type="button" className="btn2 kucuk hayir cerceve" onClick={() => { if (window.confirm(`Beklemede işareti (${b.neden}) kaldırılsın mı? Dosyanın süreleri yeniden işlemeye başlar.`)) void yap(() => istek(`/beklemede/${b.kimlik}/kaldir`, {})); }}>İşareti Kaldır</button> : undefined}>
          {[`Hedef: ${gun(b.hedef_tarih)}`, b.sorumlu && `Sorumlu: ${b.sorumlu}`, b.sayac_durur && 'Süre durdu'].filter(Boolean).join(' · ')}</DurumSatiri>)}
        {d.yetki.musteriTuru && <MusteriTuruBelirle id={id} aciklama={d.musteri_turu_aciklama ?? null} yenile={yukle} />}
        {d.yetki.dosyaSorumlusu && !['Kapalı', 'İptal'].includes(d.statu) && <OzetDuzenle id={id} musteriTuru={d.musteri_turu} tanim={d.kisa_teknik_tanim ?? ''} konum={d.konum ?? ''} yenile={yukle} />}{/* OND-16, OND-17 */}
        {d.sigorta && <SigortaEposta id={id} eposta={d.sigorta.eposta} ek3={d.sigorta.onay_yetkilisi_eposta} duzenler={d.yetki.sigortaAdresi} yenile={yukle} />}
      </div>; })()}
      {/* EKS-3 (CEO 19.12.2026): aşama ve statüye göre "Bu Aşamada Yapılacaklar" en üstte; sıradaki iş tek satır, yapılacaklar tablosu, aşamanın bölümleri ve sonraki aşamaya geçiş. */}
      {/* BAY-1 ve SAD-1 (CEO 30.12.2026): "Bu Aşamada Yapılacaklar" sade iş listesi: her iş düz bir cümle, kimin işi olduğu (Sizin işiniz rozeti veya "<rol> yapar"),
          KRT-2 son tarih durumu ve yalnız işi yapabilecek kişiye türüne uygun düğme. Sıra: gecikmiş, sizin işleriniz, diğerleri; ilk satır "Sıradaki Adım". */}
      <div id="yapilacaklar" tabIndex={-1}><Bolum b="Bu Aşamada Yapılacaklar" ad={`${d.statu === 'Aktif' ? d.asama ?? d.statu : d.statu} aşaması · ${asamaIsleri(d.yapilacaklar).filter((x) => !x.bitir).length ? `${asamaIsleri(d.yapilacaklar).filter((x) => !x.bitir).length} iş kaldı` : 'bekleyen iş yok'}`} />
        <div className="ozet asama-blok">
          {(() => {
            const l = isSirala(asamaIsleri(d.yapilacaklar), benimRoller);
            if (!l.length) return <DurumSatiri tur="bilgi" bas="Bu aşamada bekleyen kayıtlı iş yok.">{one.length ? `Aşağıdaki kısayollardan ${one[0]!.replace(/^FR-[A-Z]+-\d+ /, '')} bölümünden başlayabilirsiniz.` : 'Gerekli bölümü aşağıdan açınız.'}</DurumSatiri>;
            return <ol className="is-liste">{l.map((y, n) => { const benim = benimRoller.has(y.sorumlu); const c = isCumlesi(y.is, benim); const dg = isDugmesi(y);
              const tikla = () => { if (y.form) { if (y.form.rol) { setRol(y.form.rol); setKisi(''); } formAc(y.form.hedef, y.sorumlu); } else bolumeGit(y.git?.bolum ?? one[0], y.sorumlu, y.git); };
              return <li key={`${y.is}-${n}`} className={`is-satir${n === 0 ? ' sirada' : ''}${y.engel ? ' engelli' : ''}`}>
                <div className="is-govde">{n === 0 && <span className="is-etiket">Sıradaki Adım</span>}
                  <b className="is-cumle" title={y.is}>{c.cumle}</b>
                  <span className="is-meta">{benim ? <em className="rozet yesil">✓ Sizin işiniz</em> : <span>{y.sorumlu} yapar{y.kisi ? ` (${y.kisi})` : ''}</span>}</span>
                  {c.alt && <small className="is-alt">{c.alt}</small>}</div>
                {/* CEO 31.12.2026: süre/gecikme ve engel rozetleri kartın sağ üst köşesinde (programdaki diğer kartlarda durum rozetinin yeri); "<rol> yapar" metni altta kalır. */}
                {(y.hedef || y.engel) && <span className="is-rozetler">{y.hedef && <IsSonDurum hedef={y.hedef} />}{y.engel && <em className="rozet kirmizi">İlerlemeyi Engelliyor</em>}</span>}
                {benim && dg && <button type="button" className={`btn2 kucuk ${n === 0 ? 'birincil' : 'git'} is-dugme`} onClick={tikla}>{dg}</button>}
                {benim && y.bitir && y.kart && <button type="button" className="btn2 kucuk btn-olumlu cerceve is-dugme" onClick={() => void yap(() => istek(`/is/${y.kart}/karar`, { karar: 'Tamamlandı' }))}>Tamamlandı</button>}{/* SDL-M5: izleme kartı Bugün'e düşmez, burada kapanır */}
                {(() => { const h = hatirlatilabilir({ ...y, hatirlatma: (y.kart && hatir[y.kart]) || y.hatirlatma }, benimRoller); const z = (y.kart && hatir[y.kart]) || y.hatirlatma;
                  return h === 'hatirlatildi' ? <span className="bilgi-islem is-dugme">Hatırlatıldı ({new Date(z!).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})</span>
                    : h === 'dugme' ? <button type="button" className="btn2 kucuk ertele cerceve is-dugme" aria-label={`Sorumluya hatırlat: ${c.cumle}`} onClick={() => void yap(() => istek<{ hatirlatma: string }>(`/is/${y.kart}/hatirlat`, {}).then((r) => { setHatir((x) => ({ ...x, [y.kart!]: r.hatirlatma })); return r; }))}>Sorumluya Hatırlat</button> : null; })()}
              </li>; })}</ol>;
          })()}
          {d.yapilacaklar.filter((x) => x.bilgi).map((x) => <DurumSatiri key={`iz-${x.kart ?? x.is}`} tur="bilgi" bas={`${izlemeAdi(x.is)} sürüyor (otomatik).`}>Program kendiliğinden izler; sizden işlem beklenmez.</DurumSatiri>)}{/* U6-Y06 (K42) */}
          {gitNot && <DurumSatiri tur="bilgi" bas="Bu bölüm burada açılmıyor.">{gitNot}</DurumSatiri>}{/* BLG-1 */}
          {one.length > 0 && <nav className="kisayol-serit" aria-label="Bu aşamada sık kullanılan bölümler"><span className="ks-et">Bu aşamada sık kullanılan bölümler (basınca o bölüme gidilir):</span>
            <span className="ks-liste">{one.map((b) => { const n = baglam.bekleyen[b] ?? 0; const ad = b.replace(/^FR-[A-Z]+-\d+ /, ''); return <button key={b} type="button" className={`ks-bag ks-ton-${BOLUM_TONU[ad] ?? 'notr'}${aktifBolum === b ? ' etkin' : ''}`} aria-current={aktifBolum === b ? 'true' : undefined} onClick={() => { setAktifBolum(b); bolumeGit(b); }}>
              <span className="ks-simge" aria-hidden="true">{BOLUM_SIMGE[ad] ?? '›'}</span><span className="ks-ad">{ad}</span>{n > 0 && <em className="ks-sayi" aria-label={`${n} bekleyen`}>{n}</em>}</button>; })}</span></nav>}
          {/* AŞM-1 A: kendiliğinden ilerleyen aşamada elle geçiş yok; beklenen iş ve sorumlu rol yazılır */}
          {d.statu === 'Aktif' && sonraki && !d.elleAsama && <DurumSatiri tur="bilgi" bas="Aşama kendiliğinden ilerler.">Şu an beklenen: {(() => { const y = asamaIsleri(d.yapilacaklar).find((x) => x.engel) ?? asamaIsleri(d.yapilacaklar)[0]; return y ? `${isCumlesi(y.is, false).cumle.replace(/\.$/, '')} (${y.sorumlu})` : (sonraki === 'Teklif' || sonraki === 'Onay') && d.knBekleyen /* Y-05 (K38): keşifsiz izinde Teklif aşamasında da */ ? (d.knBekleyen === 'yanit' ? 'Firmanın keşif iş emrine yanıtı (Çözüm Ortağı)' : 'Firmanın Teknik Rapor ve Fiyat Teklifi (Çözüm Ortağı)') /* U2-020 (K37) */ : BEKLENEN_IS[sonraki] ?? 'sıradaki iş'; })()}</DurumSatiri>}
          {d.statu === 'Aktif' && sonraki && d.elleAsama && (d.yetki.dosyaSorumlusu || d.izinler.includes('dosya.statu')) && (() => {
            // Hazır olma bilgisi sunucunun "İlerlemeyi Engelliyor" işaretli işlerinden okunur; geçişin kendisi yine sunucu kapılarından (KAPILAR) geçer, kapı gevşetilmez.
            const engel = asamaIsleri(d.yapilacaklar).filter((x) => x.engel);
            if (engel.length) return <DurumSatiri tur="dikkat" bas={`${sonraki} aşamasına geçmek için önce yapılması gerekenler`}>{engel.map((x) => isCumlesi(x.is, false).cumle).join(' ')}</DurumSatiri>;
            // U1-018 (K33): sunucunun aşama kapısı ön denetimi engel bulduysa 'geçebilirsiniz' yazılmaz; neden ve tamamlatan düğme gösterilir.
            if (d.kapiEngeli) return <DurumSatiri tur="dikkat" bas={`${sonraki} aşamasına geçmek için önce tamamlanması gereken`}>{d.kapiEngeli}{/yat bilgisi eksik/i.test(d.kapiEngeli) && <> <button type="button" className="btn2 kucuk birincil" onClick={() => bolumeGit('Yat')}>Yat Bilgisini Tamamla</button></>}</DurumSatiri>;
            return <fieldset className="form-kutu asama-gecis" id="asama-gecis"><legend className="fk-baslik">Sonraki aşama: {sonraki}</legend>
              <DurumSatiri tur="tamam" bas={`${d.asama} aşamasında engelleyen iş yok · ${sonraki} aşamasına geçebilirsiniz.`}>Geçişte program aşama kapısını yeniden denetler; eksik varsa geçiş yapılmaz ve nedeni yazılır.</DurumSatiri>
              <label htmlFor="a-g">Geçiş Notu <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="a-g" placeholder={`Örnek: ${d.asama} tamamlandı, ${sonraki.toLocaleLowerCase('tr')} hazırlığına başlanabilir`} value={aGerekce} onChange={(e) => setAGerekce(e.target.value)} />
              <div className="dugmeler"><button type="button" className="btn2 evet" onClick={() => { setGecisHata(''); void istek(`/dosya/${id}/asama`, { asama: sonraki, gerekce: aGerekce.trim() || `${d.asama} aşaması tamamlandı; ${sonraki} aşamasına geçildi.` }).then(() => { setAGerekce(''); return yukle(); }).catch((x) => setGecisHata((x as Error).message)); }}>{sonraki} Aşamasına Geç</button></div>
              {gecisHata && <DurumSatiri tur="engel" bas="Geçiş yapılamadı">{gecisHata}</DurumSatiri>}
            </fieldset>; })()}
          {/* KŞF-1 (karar 113) ve karar 114: keşif engeli ve keşifsiz teklif izni (Operasyon Müdürü, Teknik Müdür); ayrı onay kartı yok */}
          {d.kesifEngeli && !d.kapiEngeli && (d.yetki.kesifsizIzin || d.yetki.dosyaSorumlusu) && <DurumSatiri tur="dikkat" bas="Teklif için keşif bekleniyor">{d.kesifEngeli}</DurumSatiri>}
          {d.kesifEngeli && <KesifsizTeklifIzni id={id} yetkili={Boolean(d.yetki.kesifsizIzin)} firmaGerekir={Boolean(d.kesifFirmasiGerekir)} bitti={() => void yukle()} />}
          {d.kesifsiz_teklif_izni && <p className="not">Keşifsiz teklif izni: {d.kesifsiz_teklif_izni.rol} · {tarihSaat(d.kesifsiz_teklif_izni.zaman)} · {d.kesifsiz_teklif_izni.gerekce}</p>}
        </div></div>
      {/* GOR-1 (CEO 30.12.2026): bölüm görünümü iki seçenekli anahtar; seçim tarayıcıda saklanır. Gizli bölüme gidilince Tüm bölümler kendiliğinden açılır (bolumAc, data-tumu-bolum). */}
      {/* GOR-2 (CEO 31.12.2026): çerçeveli bant ve iki parçalı seçim yerine tek satır: solda küçük gri durum metni, sağda tek bağlantı düğmesi. */}
      {gizliSayi > 0 || tumu ? <div className="gorunum-anahtar"><div className="ga-satir">
        <span className="ga-aciklama">{tumu ? 'Tüm bölümler gösteriliyor.' : oturdu ? `Bu aşamanın ${Math.max(0, toplamSayi - gizliSayi)} bölümü gösteriliyor.` : 'Bu aşamanın bölümleri gösteriliyor.'}</span>
        <button type="button" className="ga-bag" data-tumu-bolum aria-pressed={tumu} title="Gizli bölümlerde hiçbir bilgi silinmez. Kaydı olmayan koşullu bölümler (ör. Teknik Kabul, Teslim Süresi, Dış Gönderim Teyidi) kayıt oluşunca görünür." /* BLM-Ö1 */ onClick={(e) => { const oto = e.currentTarget.dataset.otomatik === '1'; delete e.currentTarget.dataset.otomatik; if (oto && !tumu) { setTumu(true); setGecici(true); return; } setGecici(false); tumunuDegistir(); }}>{tumu ? 'Yalnız Bu Aşama' : oturdu ? `Tüm Bölümleri Göster (${toplamSayi})` : 'Tüm Bölümleri Göster'}</button></div>
</div> : null}
      <DosyaBaglami.Provider value={baglam}><div ref={akis} className={`dosya-akis${tumu ? '' : ' digerleri-gizli'}`}>
      {d.sureler.length > 0 && <Blok baslik="Süreler"><SureTablosu l={d.sureler} /></Blok>}
      {(d.teklifAdimlari?.length ?? 0) > 0 && <Blok baslik="Teklif Adımları">{/* YG-1603; CEO 15.12.2026: durum rozetli tablo */}
        <div className="tablo"><STablo className="kartli teklif-adim-tablo">{/* TAD-1 (CEO 31.12.2026): dengeli sütunlar (Adım %34, Durum %18, Son Tarih %24, Tamamlanma %24); tarih sütunları sola yaslı, başlıkla aynı hizada */}<thead><tr><th>Adım</th><th>Durum</th><th>Son Tarih</th><th>Tamamlanma</th></tr></thead>
          <tbody>{d.teklifAdimlari!.map((x, i) => { const kalan = x.son && !x.tamamlandi ? Math.round((new Date(x.son).getTime() - Date.now()) / 3_600_000) : null;
            const [sinif, et] = x.tamamlandi ? ['yesil', 'Tamamlandı'] : kalan === null ? ['gri', 'Süre Tanımsız'] : kalan < 0 ? ['kirmizi', `${-kalan} Saat Aşıldı`] : kalan <= 24 ? ['sari', `${kalan} Saat Kaldı`] : ['lac', `${kalan} Saat Kaldı`];
            return <tr key={`${x.adim}-${i}`}><td data-ad="Adım"><b>{x.adim}</b></td><td data-ad="Durum"><em className={`rozet ${sinif}`}>{et}</em></td><td data-ad="Son Tarih" className="tad-tarih">{x.son ? saat(x.son) : '—'}</td><td data-ad="Tamamlanma" className="tad-tarih">{x.tamamlandi ? saat(x.tamamlandi) : '—'}</td></tr>; })}</tbody></STablo></div></Blok>}
      {d.gerceklesme && (d.gerceklesme.fiziksel !== null || d.gerceklesme.finansal !== null) && <div className="ozet" data-t="gerceklesme">{/* CEO 15.12.2026: ilerleme ve gerçekleşme çubuklu gösterge */}
        {/* GRF-1 (CEO 30.12.2026): halka göstergeler yerine aynı ölçekte iki ince yatay çubuk; finansal fiziksel ilerlemenin 15 puandan fazla önündeyse uyarı. */}<div className="ilc-grup">
          <IlerlemeCubugu et="Fiziksel İlerleme" oran={d.gerceklesme.fiziksel === null ? null : Number(d.gerceklesme.fiziksel)} aciklama="Firmanın girdiği ilerlemeyle dolar; hakediş doğrulanırken birlikte doğrulanır." renk="deniz" durum={d.gerceklesme.fizikselDurum} />
          <IlerlemeCubugu et="Finansal Gerçekleşme" oran={d.gerceklesme.finansal === null ? null : Number(d.gerceklesme.finansal)} aciklama="Hakediş ve faturalar kaydedildikçe dolar." renk="brz" />
          {d.gerceklesme.fiziksel !== null && d.gerceklesme.finansal !== null && Number(d.gerceklesme.finansal) - Number(d.gerceklesme.fiziksel) > 15 && <div className="ilc-uyari" role="note"><span aria-hidden="true">⚠ </span>Finansal gerçekleşme fiziksel ilerlemenin önünde.</div>}</div></div>}
      <Blok baslik="Yat">
        {/* CEO 15.12.2026: yat bilgisi etiketli satırlarda; kodlar gösterilmez; teyit, geçici kayıt ve kapsam rozet */}
        {/* CEO 31.12.2026: ilk satırda yat adı ve bayrağı belirgin; Geçici Yat Kaydı ve diğer rozetler açıklama simgesiyle başlığın sağında. */}
        <div className="yat-bas"><div className="yat-kimlik"><b className="yat-ad">{d.yat.yat_adi || 'Yat adı girilmedi'}</b>
</div>
        {(d.yat.katalog_teyit || d.yat.gecici_kayit || d.kapsam_6502) && <div className="ye-rozetler">{d.yat.katalog_teyit && <em className="rozet sari">{d.yat.katalog_teyit.replace(/(^|\s)(\S)/g, (_m: string, b: string, h: string) => b + h.toLocaleUpperCase('tr'))}</em>}{d.yat.gecici_kayit && <em className="rozet gri" title="Yat ruhsatla doğrulanana kadar geçici kayıttır.">Geçici Yat Kaydı<span className="rz-soru" role="img" aria-label="Yat ruhsatla doğrulanana kadar geçici kayıttır." tabIndex={0}>?</span></em>}{d.kapsam_6502 && <span className="rozet-soru"><em className="rozet lac">Bireysel Müşteri · Cayma Hakkı</em><SoruIpucu metin={CAYMA_YARDIM} etiket="Cayma Hakkı" /></span>}</div>}</div>
        {/* YAN-1 (CEO 30.12.2026): yat bilgisi duyarlı alan–değer ızgarasında (3 / 2 / 1 sütun, etiket üstte).
            CEO 31.12.2026: açık zeminli eşit hücreli kart ızgarası (yat-kart; etiket küçük, büyük harf ve bronz, değer koyu, hücre altında ince ayırıcı); boş değer sarı "Eksik" rozeti.
            Değerler kayıtta nasılsa öyle gösterilir (kısa veya anlamsız marka/model düzeltilmez). */}
        <AlanIzgara sinif="yat-kart" bosRozet eksikTamamla={yatEksikTamamla}><AD et="Yat Tipi">{d.yat.tur}</AD><AD et="Marka / Model">{[d.yat.marka, d.yat.model].filter(Boolean).join(' ')}</AD><AD et="Boy">{d.yat.tam_boy_m != null ? `${String(d.yat.tam_boy_m).replace('.', ',')} m` : ''}</AD>
          <AD et="Gövde Malzemesi">{d.yat.govde_malzemesi ? `${d.yat.govde_malzemesi}${d.yat.govde_eslemesi ? ` (${d.yat.govde_eslemesi.tur})` : ''}` : ''}</AD><AD et="Tahrik">{tahrikGoster(d.yat.tahrik_turu)}</AD>{/* BHB-1: İngilizce eski değer Türkçe (diesel → Dizel); ilk harf AD içinde büyür */}<AD et="Bayrak">{d.yat.bayrak ?? ''}</AD><AD et="Kullanım">{KULLANIM_ETIKETI[d.yat.kullanim_amaci ?? ''] ?? d.yat.kullanim_amaci ?? ''}</AD>{/* KUL-1 */}</AlanIzgara>{/* CEO 31.12.2026: bayrak da ızgarada (6 alan, 3 sütunda iki tam satır) */}
        {/* YG-096: klaslı veya koda tabi yatta uyarı */}
        {(d.yat.klas_durumu === 'Evet' || d.yat.tabi_kod) && <div className="uyari" role="note">{d.yat.klas_durumu === 'Evet' ? `Klaslı yat${d.yat.klas_kurulusu ? ` (${d.yat.klas_kurulusu})` : ''}` : ''}{d.yat.klas_durumu === 'Evet' && d.yat.tabi_kod ? ' · ' : ''}{d.yat.tabi_kod ? `Tabi olunan kod: ${d.yat.tabi_kod}` : ''}. Onarımda sörveyör katılımı gerekir; klas kuruluşuna en az 48 saat önce bildirim yapınız.</div>}
        {/* YTB-1 (CEO 24.12.2026): yat bilgileri bir kez girilince her aşamada yeniden istenmez; kayıtlı bilgi gösterilir, gerekirse Düzenle ile açılır. */}
        {yatTam && !yatDuzelt ? <DurumSatiri tur="tamam" bas="Yat bilgileri kayıtlı." dugme={<button type="button" className="btn2 kucuk birincil cerceve" onClick={yatDuzeltAc}>Yat Bilgisini Düzenle</button>}>Değişiklik gerekirse düzenleyiniz.</DurumSatiri> : <>
        {yatEksik.length > 0 && <DurumSatiri tur="dikkat" bas={`${yatEksik.length} yat bilgisi eksik`} alanlar={yatEksik}>Teklif aşamasına geçiş bunu bekler. Yalnız eksikleri girip kaydediniz; kayıtlı bilgiler korunur.</DurumSatiri>}{/* NET-1 */}
          {/* YTD-1 (CEO 30.12.2026): satır başına üç alan (orta ekranda iki, telefonda bir): Marka · Model · Yat Tipi (altında MRK-1 seçenekleri), Boy · Gövde · Tahrik,
              Bayrak · kaynak; Kalıp ölçüleri; tek "Yat Bilgisini Kaydet" (marka-model ve teknik bilgiler aynı uç noktaya tek istekte gider), ardından Vazgeç. */}
          {/* U2-009 (K37, U1-019): kayıtlı marka ve model seçim kutularında dolu gelir; değiştirilmezse yeniden yazılmaz (yMarka boş kalır). */}
          <MarkaModelAlani id={`ym-${id}`} deger={Object.keys(yMarka).length ? yMarka : d.yat.marka_model_ref ? { markaModelId: d.yat.marka_model_ref } : d.yat.marka_diger ? { markaDiger: d.yat.marka_diger, modelDiger: d.yat.model_diger ?? undefined } : {}} ilkMarkaMetni={d.yat.marka ?? ''} degis={setYMarka} mevcut={{ marka: d.yat.marka, model: d.yat.model }}
            ucuncu={<div><label htmlFor="y-tp">Yat Tipi</label><select id="y-tp" value={yTip ?? d.yat.tur ?? ''} onChange={(e) => setYTip(e.target.value)}><option value="">Seçiniz</option>{[...new Set([...(d.yat.tur && !yatTurleri.includes(d.yat.tur) ? [d.yat.tur] : []), ...yatTurleri])].map((x) => <option key={x}>{x}</option>)}</select></div>} />
          {/* YKE-1 (CEO 31.12.2026): kutular eşit genişlik ve 48px yükseklikte; ek kutu (Diğer) satırı kaydırmasın diye etiketler büyümez, Diğer Kaynak kendi hücresinde. */}
          {/* KUL-1 (CEO 31.12.2026): Kullanım satırın başında (Kullanım · Boy · Gövde), ardından Tahrik · Bayrak, sonra bilginin kaynağı. Kayıt değeri Özel / Ticari. */}
          <div className="form-uc yat-duzen kisa-etiket">
            <div><label htmlFor="y-ku">Kullanım</label><select id="y-ku" value={yKul ?? d.yat.kullanim_amaci ?? ''} onChange={(e) => setYKul(e.target.value)}><option value="">Seçiniz</option>{KULLANIMLAR.map(([v, e]) => <option key={v} value={v}>{e}</option>)}</select></div>
            <div><label htmlFor="y-b">Boy (m)</label><input id="y-b" inputMode="decimal" value={boy} onChange={(e) => setBoy(e.target.value)} /></div>
            <div><label htmlFor="y-g">Gövde</label><select id="y-g" value={govde} onChange={(e) => setGovde(e.target.value)}><option value="">Seçiniz</option>{['Fiber', 'Ahşap', 'Çelik', 'Alüminyum'].map((x) => <option key={x}>{x}</option>)}</select></div>
          </div>
          <Aciklama>Ticari kullanım vergi uygulamasını etkiler.</Aciklama>
          <div className="form-uc yat-duzen kisa-etiket">
            <div><label htmlFor="y-t">Tahrik</label><TahrikSecimi id="y-t" deger={tahrik} degis={setTahrik} digerBos={setYTahrikBos} /></div>
            <div><label htmlFor="y-by">Bayrak</label><UlkeSecimi id="y-by" deger={yBayrak ?? d.yat.bayrak ?? ''} degis={setYBayrak} />{/* LST-1 */}</div>
          </div>
          <div className="form-uc yat-duzen">
            <div><label htmlFor="y-k">Boy ve Gövde Bilgisi Nereden Alındı?</label><select id="y-k" value={kaynak.startsWith('Diğer') ? 'Diğer' : kaynak} onChange={(e) => setKaynak(e.target.value === 'Diğer' ? 'Diğer: ' : e.target.value)}>{['Ruhsat', 'Telefon (kaptan / yat sahibi)', 'Teknik Uzman keşfi', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select></div>
            {kaynak.startsWith('Diğer') && <div><label htmlFor="y-kd">Diğer Kaynak</label><input id="y-kd" required placeholder="Bilginin kaynağını yazınız" value={kaynak.replace(/^Diğer:? ?/, '')} onChange={(e) => setKaynak(`Diğer: ${e.target.value}`)} /></div>}
          </div>
          {/* KLP-1 (CEO 31.12.2026): "Kalıp" terimi anlaşılmıyordu; etiket önce genel adı söyler, ? açıklaması belgede nasıl yazdığını anlatır. İkisi isteğe bağlı. */}
          <div className="form-uc"><div><label htmlFor="y-gn">Genişlik (Kalıp, m) <span className="istege-bagli">(İsteğe Bağlı)</span> <SoruIpucu metin={KALIP_GENISLIK_YARDIM} etiket="Genişlik" /></label><input id="y-gn" inputMode="decimal" value={gnsl} onChange={(e) => setGnsl(e.target.value)} /></div><div><label htmlFor="y-dr">Derinlik (Kalıp, m) <span className="istege-bagli">(İsteğe Bağlı)</span> <SoruIpucu metin={KALIP_DERINLIK_YARDIM} etiket="Derinlik" /></label><input id="y-dr" inputMode="decimal" value={drn} onChange={(e) => setDrn(e.target.value)} /></div></div>
          {(() => {
            const markaYarim = (yMarka.markaDiger !== undefined || yMarka.modelDiger !== undefined) && !markaHazir(yMarka);
            const eksik = [yTahrikBos && 'Diğer tahrik türü', markaYarim && 'Marka ve model (listede olmayan)'].filter((x): x is string => Boolean(x));
            const kaydet = async () => {
              setHata(''); setNot(''); setYatKayit(false);
              try {
                await istek(`/dosya/${id}/yat-bilgisi`, { surum: d.yat.kayit_surumu, ...(markaHazir(yMarka) ? (yMarka.markaModelId ? { markaModelId: yMarka.markaModelId } : { markaDiger: yMarka.markaDiger!.trim(), modelDiger: yMarka.modelDiger!.trim() }) : {}),
                  kullanim: yKul !== null && yKul && yKul !== (d.yat.kullanim_amaci ?? '') ? yKul : undefined, /* KUL-1 */ yatTipi: yTip !== null && yTip !== (d.yat.tur ?? '') ? yTip || undefined : undefined, bayrak: yBayrak !== null && yBayrak.trim() !== (d.yat.bayrak ?? '') ? yBayrak.trim() || undefined : undefined, boy: boy ? sayiOku(boy, false) : undefined, govde: govde || undefined, tahrik: tahrik || undefined, kaynak, genislik: gnsl ? sayiOku(gnsl) : undefined, derinlik: drn ? sayiOku(drn) : undefined });
                setYMarka({}); setYatDuzelt(false); setYatKayit(true); await yukle();
              } catch (x) { setHata((x as Error).message); window.scrollTo(0, 0); }
            };
            return <><EksikSatiri eksik={eksik} eylem="Yat bilgisi kaydedilemez" alanlar={eksik.map((a) => ({ ad: a, id: a.startsWith('Diğer') ? 'y-t-d' : yMarka.markaDiger?.trim() ? `ym-${id}-do` : `ym-${id}-dm`, dolu: false }))} />
              <div className="dugmeler sag"><button type="button" className="btn2 birincil" disabled={eksik.length > 0} onClick={() => void kaydet()}>Yat Bilgisini Kaydet</button>{yatDuzelt && <button type="button" className="btn2" onClick={() => setYatDuzelt(false)}>Vazgeç</button>}</div></>;
          })()}</>}
        {yatKayit && <DurumSatiri tur="tamam" bas="Yat bilgisi kaydedildi." />}
      </Blok>
      {d.izinler.includes('dosya.ata.operasyon') && !['Kapalı', 'Teknik Kapalı'].includes(d.statu) && <Blok baslik="Alt Dosya">
        <Aciklama>Ayrı yetki veya bütçe gerektiren iş için ana dosyaya bağlı alt dosya açılır; taraflar kopyalanır, ekip ayrıca atanır.</Aciklama>
        <label htmlFor="ad-t">Kısa Teknik Tanım</label><input required id="ad-t" value={alt.tanim} onChange={(e) => setAlt({ ...alt, tanim: e.target.value })} />
        <label htmlFor="ad-g">Ayrı Dosya Gerekçesi</label><input required id="ad-g" value={alt.gerekce} onChange={(e) => setAlt({ ...alt, gerekce: e.target.value })} />
        <EksikSatiri eylem="Alt dosya açılamaz" eksik={[!alt.tanim.trim() && 'Kısa Teknik Tanım', !alt.gerekce.trim() && 'Ayrı Dosya Gerekçesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!alt.tanim.trim() || !alt.gerekce.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/alt-dosya`, alt))}>Alt Dosya Aç</button>
      </Blok>}
      {d.izinler.includes('dosya.ata.operasyon') && d.statu !== 'Kapalı' && <Blok baslik="Mükerrer Dosyayı Birleştir">
        <Aciklama>Bu dosya kapanır, Birleştirildi statüsü alır; bekleyen görevler, onaylar ve açık süre sayaçları ana dosyaya geçer. Belgeler kopyalanmaz.</Aciklama>
        <label htmlFor="br-a">Ana Dosya</label><KayitSecici id="br-a" deger={birA} sec={setBirA} ara={(q) => istek<{ dosya_no: string; yat_adi: string; statu: string }[]>(`/dosya/${id}/birlestir/ara?q=${encodeURIComponent(q)}`).then((l) => l.map((x) => ({ deger: x.dosya_no, ad: x.dosya_no, etiketler: [x.yat_adi, x.statu] })))} ipucu="Dosya No veya Yat Adı" bos={{ m: 'Birleştirilebilecek dosya bulunmamaktadır.', adim: 'Ana dosya açık olmalı ve görebildiğiniz dosyalar arasında bulunmalıdır; ana dosyanın Dosya Sorumlusuyla görüşünüz.' }} />
        <label htmlFor="br-g">Gerekçe</label><input required id="br-g" value={birG} onChange={(e) => setBirG(e.target.value)} />
        <EksikSatiri eylem="Dosya birleştirilemez" eksik={[!birA.trim() && 'Ana Dosya', !birG.trim() && 'Gerekçe'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!birA.trim() || !birG.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/birlestir`, { anaNo: birA, gerekce: birG }))}>Dosyayı Birleştir</button>
      </Blok>}
      <IcKayitlar dosya={id} />{/* YG-1364 */}
      <Blok baslik="Dosya Ekibi">
        {/* CEO 15.12.2026: ekip tabloda (rol rozeti, kişi); atama formu yalnız atama yetkisi olana, alanlar yan yana */}
        {d.ekip.length === 0 ? <Bos m="Henüz ekip ataması yapılmadı." adim="Dosyaya rol atandığında ekip burada görünür." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rol</th><th>Kişi</th></tr></thead>
          <tbody>{d.ekip.map((e) => <tr key={e.kimlik}><td data-ad="Rol" className="sut-dar"><em className="rozet lac">{e.rol}</em></td><td data-ad="Kişi"><b>{e.ad_soyad}</b></td></tr>)}</tbody></STablo></div>}
        {topluEkip && <EkipToplu id={id} d={d} gonder={(atamalar, kesifFirma, yatDegeri) => void yap(() => istek<{ durum: string; makam?: string | null }>(`/dosya/${id}/ekip-toplu`, { atamalar, kesifFirma, yatDegeri }).then((x) => ({ uyari: x.durum === 'Onaya Gönderildi' ? `Ekip önerisi ${x.makam ?? 'onay makamının'} onayına gönderildi.` : 'Dosya ekibi atandı.' })))} />}{/* F3 */}
        {izinliRoller.length > 0 && !topluEkip && <fieldset className="form-kutu"><legend className="fk-baslik">Ekip Ataması</legend><div className="form-uc"><div>
          <label htmlFor="e-r">Atanacak Rol</label><select required id="e-r" value={rol} onChange={(e) => { setRol(e.target.value); setKisi(''); }}><option value="">Seçiniz</option>{izinliRoller.map((r) => <option key={r}>{r}</option>)}</select></div>
          {rol && <><div><label htmlFor="e-k">Kişi</label><select required id="e-k" value={kisi} onChange={(e) => setKisi(e.target.value)}><option value="">Seçiniz</option>{adaylar.map((a) => <option key={a.kimlik} value={a.kimlik} disabled={a.oran !== null && a.oran >= 100}>{a.ad_soyad}{a.oran !== null ? ` · Kapasite %${a.oran}` : ''}</option>)}</select></div></>}
          {rol && d.ekip.some((e) => e.rol === rol) && <div><label htmlFor="e-d">Devir Notu</label><input id="e-d" value={devir} onChange={(e) => setDevir(e.target.value)} /></div>}</div>
          <EksikSatiri eylem="Atama yapılamaz" eksik={[!rol && 'Atanacak Rol', !kisi && 'Kişi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!rol || !kisi} onClick={() => void yap(() => istek(`/dosya/${id}/ekip`, { kullanici: kisi, rol, devirNotu: devir })).then(() => { setRol(''); setKisi(''); setDevir(''); })}>Ata</button>
        </fieldset>}
      </Blok>
      {ds && <Blok baslik="Öncelik">
        {d.oncelik === 'Kritik' && <button className="btn2 evet" onClick={() => void yap(() => istek(`/dosya/${id}/risk-kontrol`, {}))}>Risk Kontrol Altına Alındı</button>}
        <label htmlFor="o-y">Yeni Öncelik</label><select required id="o-y" value={oYeni} onChange={(e) => setOYeni(e.target.value)}><option value="">Seçiniz</option>{['Kritik', 'Yüksek', 'Normal', 'Planlı'].filter((x) => x !== d.oncelik).map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="o-g">Gerekçe</label><input id="o-g" value={oGerekce} onChange={(e) => setOGerekce(e.target.value)} />
        <EksikSatiri eylem="Öncelik değiştirilemez" eksik={[!oYeni && 'Yeni Öncelik'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!oYeni} onClick={() => void yap(() => istek(`/dosya/${id}/oncelik`, { oncelik: oYeni, gerekce: oGerekce }))}>Önceliği Değiştir</button>
      </Blok>}
      <Blok baslik="Belgeler">
        {belgeler.length === 0 && <div className="not">Belge bulunmamaktadır.<div className="ilk-adim">İlk adım: Belgeyi aşağıdaki Belge Yükle alanından yükleyiniz.</div></div>}
        {/* BLS-2 (CEO 31.12.2026): belgeler tablo yerine kart satırları: solda belge adı, altında "Tür · Rev.n · Durum · Yürürlük"; sağda üç renkli işlem
            (İndir · Ön İzle · Paylaş), üzerine gelince tek satır açıklama; kullanım dışı revizyonlar küçük "Önceki Revizyonlar (n)" bağlantısında (YG-593). */}
        {belgeler.length > 0 && <ul className="belge-kartlar">{belgeler.map((b) => { const gecerli = b.surumler.find((x) => x.durum === 'Yürürlükte') ?? b.surumler[0]; const eski = b.surumler.filter((x) => x !== gecerli);
            const alt = [b.belge_turu, gecerli ? `Rev.${gecerli.no}` : null, gecerli?.durum, gecerli?.yururluk ? String(gecerli.yururluk).slice(0, 10).split('-').reverse().join('.') : null].filter(Boolean).join(' · ');
            return <li key={b.kimlik} className="belge-kart"><div className="bk-govde"><b className="bk-ad">{b.ad}</b><small className="bk-alt">{alt}</small>
                {(b.is_emri_no || b.ureten || b.paylasim) && <div className="ye-rozetler belge-ek">{b.is_emri_no && <em className="rozet gri">İş Emri {b.is_emri_no}</em>}{b.ureten && <em className="rozet gri">Üreten: {b.ureten}</em>}{b.paylasim && <em className="rozet mavi">Paylaşım: {b.paylasim}</em>}</div>}
                {eski.length > 0 && <details className="bk-eski"><summary>Önceki Revizyonlar ({eski.length})</summary>{eski.map((x) => <div className="not" key={x.no}>Rev.{x.no} · {x.durum === 'Yerine Geçti' || x.durum === 'Arşiv' ? `Kullanım Dışı (${x.durum})` : x.durum} · <a href={`/api/belge/${b.kimlik}/surum/${x.no}/indir`}>İndir</a></div>)}</details>}</div>
              <div className="bk-islem">{gecerli && <a className="bk-dugme bk-pdf" href={`/api/belge/${b.kimlik}/surum/${gecerli.no}/indir`} title="Belgeyi bilgisayarınıza indirir"><PdfMini /><span>İndir</span></a>}
                {gecerli && <a className="bk-dugme bk-goz" href={`/api/belge/${b.kimlik}/surum/${gecerli.no}/onizleme`} target="_blank" rel="noreferrer" title="Belgeyi yeni sekmede açar"><GozSimge /><span>Ön İzle</span></a>}
                <Paylas belge={b.kimlik} no={gecerli?.no} /><EImza belge={b.kimlik} /></div></li>; })}</ul>}

        <IsEmriSec dosya={id} deger={yIe} degisti={setYIe} kimlik="b-yie" /><UretenSec dosya={id} deger={yUr} degisti={setYUr} kimlik="b-yur" />
        <div className="iki-tarih"><div><label htmlFor="b-yt">Belge Türü</label><select id="b-yt" value={yBelgeTur} onChange={(e) => setYBelgeTur(e.target.value)}>{BELGE_TURLERI.map((x) => <option key={x}>{x}</option>)}</select></div><div><label htmlFor="b-y">Belge Yükle</label><input id="b-y" type="file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void yap(() => yukleBelge(f)); e.target.value = ''; }} /></div></div>
      </Blok>
      {d.statu !== 'Kapalı' && <Blok anahtar="Dosya Beklemede İşareti" baslik="Beklemede İşareti">
        {d.izinler.includes('dosya.ata.operasyon') && acikBekleme.filter((b) => b.karar45_bekliyor).map((b) => <Gun45Karar key={b.kimlik} b={b} yap={yap} />)}{/* EKS11-K6 */}
        <div className="yan"><label htmlFor="k-n">Neden</label><select id="k-n" value={bNeden} onChange={(e) => setBNeden(e.target.value)}>{BEKLEME.map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="k-s">Sorumlu</label><select id="k-s" value={bSorumlu} onChange={(e) => setBSorumlu(e.target.value)}><option value="">Seçiniz</option>{[...new Map(d.ekip.map((e) => [e.kullanici, e])).values()].map((e) => <option key={`${e.rol}-${e.kullanici}`} value={e.kullanici}>{e.rol} ({e.ad_soyad})</option>)}</select>
        <label htmlFor="k-t">Hedef Tarih</label><input id="k-t" type="date" value={bTarih} onChange={(e) => setBTarih(e.target.value)} /></div>
        <label htmlFor="k-k">Kanıt Belgesi</label><select id="k-k" value={bKanit} onChange={(e) => setBKanit(e.target.value)}><option value="">Seçiniz</option>{belgeler.map((b) => <option key={b.kimlik} value={b.kimlik}>{b.ad}</option>)}</select>
        <IsEmriSec dosya={id} deger={bIe} degisti={setBIe} kimlik="b-ie" />
        <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/beklemede`, { neden: bNeden, sorumlu: bSorumlu, hedefTarih: bTarih, kanitBelge: bKanit, isEmri: bIe || undefined }))}>İşareti Aç</button>
      </Blok>}
      <Blok baslik="Açık Konular">
        {d.konular.length === 0 && <div className="not">Açık konu bulunmamaktadır.<div className="ilk-adim">İlk adım: Takip gereken konuyu Konu Aç ile açınız.</div></div>}
        {d.konular.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Konu</th><th>Sahip</th><th className="sut-dar">Statü</th><th className="sut-dar">Hedef Tarih</th><th>İşlem</th></tr></thead>
          <tbody>{d.konular.map((k) => <tr key={k.kimlik}><td data-ad="Konu"><div className="konu-bas"><b>{k.baslik}</b><span className="ye-rozetler"><em className="rozet gri">{k.konu_no}</em>{k.konu_turu && <em className="rozet lac">{k.konu_turu}</em>}</span></div>{(k.asama || k.kabul_olcutu || k.gerekli_belge) && <details className="belge-eski"><summary>Ayrıntı</summary><ParcaliSatir parcalar={[k.asama && `Aşama: ${k.asama}`, k.kabul_olcutu && `Kabul Ölçütü: ${k.kabul_olcutu}`, k.gerekli_belge && `Gerekli Belge: ${k.gerekli_belge}`]} /></details>}</td><td data-ad="Sahip">{k.sahip}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(k.statu)}`}>{k.statu}</em>{onaydaMi(k.statu) && <OnayBekleyen kimlik={k.kimlik} />}</td><td data-ad="Hedef Tarih" className="sut-dar">{gun(k.hedef_tarih)}{k.gecikmis && <> <em className="rozet kirmizi">Gecikmiş</em></>}</td>
            <td data-ad="İşlem"><KonuIslem kimlik={k.kimlik} surum={k.surum} statu={k.statu} yenile={() => void yukle()} />{d.rollerim.includes('Dosya Sorumlusu') && <KonuHedef kimlik={k.kimlik} surum={k.surum} statu={k.statu} yenile={() => void yukle()} />}</td></tr>)}</tbody></STablo></div>}
        <label htmlFor="n-tr">Konu Türü</label><select id="n-tr" value={kTur} onChange={(e) => setKTur(e.target.value)}>{['İş', 'Belge', 'Eğitim'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="n-b">Yeni Konu</label><input id="n-b" value={kBaslik} onChange={(e) => setKBaslik(e.target.value)} />
        <div className="iki-tarih"><div><label htmlFor="n-s">Sahibi</label><select id="n-s" value={kSahip} onChange={(e) => setKSahip(e.target.value)}><option value="">Seçiniz</option>{[...new Map(d.ekip.map((e) => [e.kullanici, e])).values()].map((e) => <option key={`${e.rol}-${e.kullanici}`} value={e.kullanici}>{e.rol} ({e.ad_soyad})</option>)}</select></div><div><label htmlFor="n-t">Hedef Tarih</label><input id="n-t" type="date" value={kTarih} onChange={(e) => setKTarih(e.target.value)} /></div></div>
        <label htmlFor="n-ko">Kabul Ölçütü</label><input id="n-ko" value={kOlcut} onChange={(e) => setKOlcut(e.target.value)} />
        <label htmlFor="n-gb">Gerekli Belge</label><input id="n-gb" value={kBelge} onChange={(e) => setKBelge(e.target.value)} />
        <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/konu`, { baslik: kBaslik, sahip: kSahip, hedefTarih: kTarih, kabulOlcutu: kOlcut, gerekliBelge: kBelge || undefined, konuTuru: kTur })).then(() => { setKBaslik(''); setKOlcut(''); setKBelge(''); })}>Konu Aç</button>
      </Blok>
      <SahaBolumu id={id} d={d} belgeler={belgeler} roller={roller} yenile={() => void yukle()} />
      {(d.rollerim.length > 0 || (oturum?.roller ?? []).some((r) => YAT_DEGERI_GORUR.includes(r))) && <YatDegeriBolumu id={id} />}{/* EKSD-43: sunucu kuralıyla aynı roller (yat_degeri.ts GORUNUR) */}
      <SigortaGonderimBolumu id={id} />
      <RaporBolumu id={id} rollerim={d.rollerim} />
      <GarantiMali id={id} />
      <Yediemin id={id} />
      <BulunduguTesis id={id} />
      {d.oncelik === 'Kritik' && <AcilDegerlendirme id={id} tu={d.rollerim.some((r) => r === 'Teknik Uzman' || r === 'Sorumlu Teknik Uzman (Koordinatör)')} />}
      <KapsamToplantisi id={id} />
      <TicariBolumu id={id} rollerim={d.rollerim} roller={roller} asama={d.asama} teslimBitti={['Teknik Kapalı', 'Kapalı'].includes(d.statu)} />
      <KaliteBolumu id={id} roller={roller} />
      <TesisIslemleri id={id} ds={d.ekip.some((e) => e.rol === 'Saha Koordinatörü') ? d.rollerim.includes('Saha Koordinatörü') : d.rollerim.includes('Dosya Sorumlusu')} />{/* YG-1032 */}
      <TeklifTalebiBolumu id={id} roller={roller} />
      <TedarikBolumu id={id} roller={roller} />
      <Blok baslik="Yat Belgeleri ve Kışlama">
        <div>Mülkiyet Türü: {d.yat.mulkiyet_turu ?? '---'} · Yat Üzerindeki Kısıtlamalar: {(d.yat.takyidat ?? []).length ? d.yat.takyidat!.join(', ') : 'Yok'} · Lehtar: {d.yat.lehtar_adi ?? (d.yat.lehtar_var ? 'Kayıtlı' : 'Yok')}</div>
        <div>MMSI: {d.yat.mmsi ?? '---'} · Motor: {d.yat.motor_marka_model ? `${d.yat.motor_adedi ? `${d.yat.motor_adedi} x ` : ''}${d.yat.motor_marka_model}${d.yat.motor_gucu_hp ? ` (${Number(d.yat.motor_gucu_hp).toLocaleString('tr-TR')} HP)` : ''}` : '---'}</div>
        <div>Sicil Limanı: {d.yat.sicil_limani ?? '---'} · Kışlama Yeri: {d.yat.kislama_yeri ?? '---'} · Yabancı Yat Belgesi: {d.yat.yabanci_yat_belgesi ?? '---'}{d.yat.yabanci_yat_belge_no ? ` (${d.yat.yabanci_yat_belge_no})` : ''} · Geçerlilik: {d.yat.yabanci_yat_belge_gecerlilik ?? '---'} · Geçici İthalat Bitişi: {d.yat.gecici_ithalat_bitis ?? '---'} · Türkiye'de Kalış Bitişi: {d.yat.turkiye_kalis_bitis ?? '---'}</div>
        {yd ? <div className="tam">
          <div className="yan"><label htmlFor="yb-mm">MMSI</label><input id="yb-mm" inputMode="numeric" maxLength={9} value={yd.mmsi ?? ''} onChange={(e) => setYd({ ...yd, mmsi: e.target.value })} />
          <label htmlFor="yb-ma">Motor Adedi</label><input id="yb-ma" type="number" min="0" max="10" value={yd.motor_adedi ?? ''} onChange={(e) => setYd({ ...yd, motor_adedi: e.target.value })} />
          <label htmlFor="yb-mt">Motor Marka / Model</label><input id="yb-mt" value={yd.motor_marka_model ?? ''} onChange={(e) => setYd({ ...yd, motor_marka_model: e.target.value })} /></div>
          <div className="yan"><label htmlFor="yb-mg">Motor Gücü (HP, Adet Başına)</label><input id="yb-mg" type="number" min="0" step="0.1" value={yd.motor_gucu_hp ?? ''} onChange={(e) => setYd({ ...yd, motor_gucu_hp: e.target.value })} />
          <label htmlFor="yb-sl">Sicil Limanı</label><input id="yb-sl" value={yd.sicil_limani ?? ''} onChange={(e) => setYd({ ...yd, sicil_limani: e.target.value })} />
          <label htmlFor="yb-k">Kışlama Yeri</label><input id="yb-k" value={yd.kislama_yeri ?? ''} onChange={(e) => setYd({ ...yd, kislama_yeri: e.target.value })} /></div>
          <div className="yan"><label htmlFor="yb-t">Yabancı Yat Belgesi</label><select id="yb-t" value={yd.yabanci_yat_belgesi ?? ''} onChange={(e) => setYd({ ...yd, yabanci_yat_belgesi: e.target.value })}><option value="">Yok / Türk bayraklı</option><option>Seyir İzin Belgesi (Transit Log)</option><option>Yat Kayıt Belgesi</option></select>
          <label htmlFor="yb-n">Belge No</label><input id="yb-n" value={yd.yabanci_yat_belge_no ?? ''} onChange={(e) => setYd({ ...yd, yabanci_yat_belge_no: e.target.value })} />
          <label htmlFor="yb-g">Belge Geçerlilik Tarihi</label><input id="yb-g" type="date" value={yd.yabanci_yat_belge_gecerlilik ?? ''} onChange={(e) => setYd({ ...yd, yabanci_yat_belge_gecerlilik: e.target.value })} /></div>
          <div className="yan"><label htmlFor="yb-i">Geçici İthalat Bitiş Tarihi</label><input id="yb-i" type="date" value={yd.gecici_ithalat_bitis ?? ''} onChange={(e) => setYd({ ...yd, gecici_ithalat_bitis: e.target.value })} />
          <label htmlFor="yb-s">Türkiye'de Kalış Bitiş Tarihi</label><input id="yb-s" type="date" value={yd.turkiye_kalis_bitis ?? ''} onChange={(e) => setYd({ ...yd, turkiye_kalis_bitis: e.target.value })} /></div>
          <label htmlFor="yb-r">Değişiklik Gerekçesi</label><input required id="yb-r" value={yd.gerekce ?? ''} onChange={(e) => setYd({ ...yd, gerekce: e.target.value })} />
          <EksikSatiri eylem="Yat bilgisi düzeltilemez" eksik={[!yd.gerekce?.trim() && 'Değişiklik Gerekçesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!yd.gerekce?.trim()} onClick={() => { const { gerekce, ...alanlar } = yd; void yap(() => istek(`/yat/${d.yat.kimlik}/duzelt`, { alanlar, gerekce, kaynak: 'Ruhsat' })).then(() => setYd(null)); }}>Kaydet</button></div>
          : d.yat.kimlik && d.izinler.includes('yat.duzelt') && <button className="btn2 kucuk birincil" onClick={() => setYd({ mmsi: d.yat.mmsi ?? '', motor_adedi: d.yat.motor_adedi == null ? '' : String(d.yat.motor_adedi), motor_marka_model: d.yat.motor_marka_model ?? '', motor_gucu_hp: d.yat.motor_gucu_hp ?? '', sicil_limani: d.yat.sicil_limani ?? '', kislama_yeri: d.yat.kislama_yeri ?? '', yabanci_yat_belgesi: d.yat.yabanci_yat_belgesi ?? '', yabanci_yat_belge_no: d.yat.yabanci_yat_belge_no ?? '', yabanci_yat_belge_gecerlilik: d.yat.yabanci_yat_belge_gecerlilik ?? '', gecici_ithalat_bitis: d.yat.gecici_ithalat_bitis ?? '', turkiye_kalis_bitis: d.yat.turkiye_kalis_bitis ?? '', gerekce: '' })}>Yat Belgelerini Düzenle</button>}
      </Blok>
      <Blok baslik="Taraflar">{d.taraflar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rol</th><th>Ad Soyad</th><th>İletişim</th><th className="sut-dar">Başlangıç</th><th>Diğer Dosyaları</th><th className="sut-dar">Tarama</th><th>İşlem</th></tr></thead>
        <tbody>{d.taraflar.map((t) => <tr key={t.kimlik}><td data-ad="Rol" className="sut-dar"><em className="rozet lac">{t.taraf_rolu}</em></td><td data-ad="Ad Soyad"><b>{t.kisi_adi_soyadi}</b></td><td data-ad="İletişim"><div className="iletisim">{t.telefon && <span>☎ {t.telefon}</span>}{t.eposta && <span>✉ {t.eposta}</span>}{!t.telefon && !t.eposta && '—'}</div></td><td data-ad="Başlangıç" className="sut-dar">{t.baslangic_zamani ? new Date(t.baslangic_zamani).toLocaleDateString('tr-TR') : '—'}</td><td data-ad="Diğer Dosyaları">{t.diger_dosya || '—'}</td><td data-ad="Tarama" className="sut-dar">{t.tarama_sonucu ? <em className={`rozet ${durumRenk(t.tarama_sonucu)}`}>{t.tarama_sonucu}</em> : '—'}</td><td data-ad="İşlem">{!['Kapalı', 'Teknik Kapalı'].includes(d.statu) && <AraDugmesi dosya={id} taraf={t.kimlik} telefon={t.telefon} />}{ACENTE_ROLLERI.includes(t.taraf_rolu) && <><label className="kutu" htmlFor={`tio-${t.kimlik}`}><input id={`tio-${t.kimlik}`} type="checkbox" checked={!!t.ilerleme_ozeti_ister} disabled={!d.rollerim.some((r) => r === 'Dosya Sorumlusu' || r === 'Operasyon Müdürü')} onChange={(e) => void yap(() => istek(`/dosya-tarafi/${t.kimlik}/ilerleme-ozeti`, { ister: e.target.checked }))} /><span>İlerleme özetini almak istiyor</span></label>{t.ilerleme_ozeti_ister && !t.eposta && <DurumSatiri tur="bilgi" bas={"E-posta adresi olmadığından özet gönderilemez"} />}</>}{d.rollerim.includes('Dosya Sorumlusu') && <div className="tam"><label htmlFor={`tb-${t.kimlik}`}>Sonlandırma Gerekçesi</label><input required id={`tb-${t.kimlik}`} value={tBit[t.kimlik] ?? ''} onChange={(e) => setTBit({ ...tBit, [t.kimlik]: e.target.value })} /><button className="btn2 kucuk hayir" disabled={!tBit[t.kimlik]?.trim()} onClick={() => void yap(() => istek(`/dosya-tarafi/${t.kimlik}/bitir`, { gerekce: tBit[t.kimlik] }))}>İlişkiyi Sonlandır</button></div>}</td></tr>)}</tbody></STablo></div>}</Blok>
      {!['Kapalı', 'Teknik Kapalı'].includes(d.statu) && <Blok baslik="Çalışmayı Durdurma" sade><IsDurdur dosya={id} durdu={!!d.calisma_durduruldu} baslatabilir={d.izinler.includes('dosya.ata.teknik')} firmaDurdurdu={d.durdurulanIsler ?? []} /></Blok>}
      <BelgeInceleme dosya={id} />
      <KesintiKayitlari dosya={id} />
      <GoruntuluGorusme dosya={id} />
      <Malikler dosya={id} />
      {d.yat.kimlik && d.izinler.includes('yat.duzelt') && <SahipDevri yat={d.yat.kimlik} />}
      {d.yat.kimlik && <><VeriDuzeltme nesneTuru="Yat" nesne={d.yat.kimlik} baslik="Yat Kaydında Düzeltme Talebi" /><VeriDuzeltme nesneTuru="Taraf" yat={d.yat.kimlik} baslik="Yat Sahibi Kaydında Düzeltme Talebi" /></>}
      {d.musteri_turu === 'Kurumsal Müşteri' && d.rollerim.includes('Dosya Sorumlusu') && <MusteriTalimati dosya={id} />}
      <Blok baslik="Durum Geçmişi">{d.gecmis.length === 0 ? <Bos m="Durum geçişi bulunmamaktadır." adim="Dosyanın statüsü değiştikçe her geçiş burada gerekçesiyle listelenir." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th className="sut-dar">Statü</th><th>Aşama</th><th>Gerekçe</th><th>Yapan</th><th>Sıradaki</th></tr></thead>
        <tbody>{d.gecmis.map((g, i) => <tr key={i}><td className="sut-dar">{saat(g.olusturma_zamani)}</td><td className="sut-dar"><em className={`rozet ${STATU_RENK[g.yeni_statu] ?? durumRenk(g.yeni_statu)}`}>{g.yeni_statu}</em></td><td>{g.yeni_asama ?? '—'}</td><td>{g.gerekce}{g.tamamlanan_kosullar?.length ? <Aciklama>{`Tamamlanan: ${ay(g.tamamlanan_kosullar.join(', '))}`}</Aciklama> : null}{g.belgeler?.length ? <Aciklama>{`Belgeler: ${ay(g.belgeler.join(', '))}`}</Aciklama> : null}</td><td>{g.yapan ?? '—'}</td><td>{g.sonraki_sorumlu_rol ?? '—'}</td></tr>)}</tbody></STablo></div>}</Blok>
      </div></DosyaBaglami.Provider>
    </>
  );
}

/**
 * ONY-1 (CEO 24.12.2026): "… onayı bekliyor" yazısı onayı verecek kişiyi ve kartın yerini söyler; ad soyad sunucudan gelir.
 * Onay oturumdaki kişiye düşmüyorsa kim olduğu ve kartın onun Bugün sayfasında olduğu yazılır; önizleme hesabına ayrıca onay verilemeyeceği notu çıkar.
 */
export function OnayBekliyorYazi({ konu, rolun, kisi, onizlemede }: { konu: string; rolun: string; kisi?: { ad: string; ben: boolean; rolun?: string } | null; onizlemede?: boolean }) {
  // KSF-2: görev ayrılığıyla üst makama çıkan onayda makam sunucudan gelir (ör. Genel Müdür Yardımcısının).
  const makam = kisi?.rolun ?? rolun;
  if (!kisi || kisi.ben) return <>{konu}, {makam} onayını bekliyor.</>;
  return <><span>{konu}, {makam} ({kisi.ad}) onayını bekliyor; onay kartı onun Bugün sayfasındadır.</span>{onizlemede && <DurumSatiri tur="bilgi" bas="Önizlemede onay verilemez.">İlgili kişinin girişiyle onaylayınız.</DurumSatiri>}</>;
}
interface Saha {
  /** DMO-1: yurt içinde iptal edilmemiş keşif iş emri yoksa true; plan formu yerine yönlendirme gösterilir. */ kesifIsEmriGerekir?: boolean;
  kesifler: { kimlik: string; amac_kapsam: string; durum: string; planlanan_baslangic: string; cikis_durumu: string | null; plan_onay_zamani?: string | null; izinli_islemler?: string[]; yapilan_islemler?: string[]; onaylar: boolean; onayBekleyen?: { ad: string; ben: boolean; rolun?: string } | null; tamamlar: boolean }[];
  onizlemede?: boolean;
  bulgular: { kimlik: string; bulgu_no: string; konum_referansi: string; bolge_kodu: string | null; aciklama: string; hasar_onem_derecesi: string; bulgu_etiketi: string; yonlendirme: string; beyanla_celisen: boolean; tam_ziya_onerisi: boolean; sigortaciya_bildirim_zamani: string | null; teyit_bekliyor?: boolean }[];
  gorseller: { gorsel_no: string | null; asama: string; cekim_kalemi: string; bolge_kodu: string | null; cekilemedi_nedeni: string | null }[];
  bolgeler?: unknown[];
  olcumler: { olcum_no: string; olcum_noktasi: string; olculen_buyukluk: string; ozet_deger: string; birim: string; gecerlilik: string; sinir_disi: boolean }[];
  kontrolListeleri: { kimlik: string; kayit_no: string; kontrol_listesi: string; statu: string }[];
  fotoEksik: string[]; /** U4 (Y-07) */ firmaKesfi?: boolean;
  /** FOT-2: kalem başına en çok fotoğraf (sistem parametresi foto_kalem_siniri) */ fotoKalemSiniri?: number;
  garantiKayitlari: { kimlik: string; kayit_no: string; kayit_turu: string[]; statu: string; oncelik: string; yanit_son: string | null; karar: string | null; sikayet_sonucu: string | null }[];
}
const KALEMLER = ['Genel – Baş', 'Genel – Kıç', 'Genel – Sancak', 'Genel – İskele', 'Genel – Güverte', 'Bölge – Geniş Plan', 'Bölge – Yakın Plan (Ölçekli)', 'Kimlik – Yat Adı', 'Kimlik – Sicil', 'Kimlik – HIN'];
/** FTG-2 (CEO 31.12.2026): çekim kaleminin gösterim adı; kayıt değeri (LST_FOTO_CEKIM_KALEMI) değişmez, eşleme yalnız arayüzdedir. */
const KALEM_GORUNUM: Record<string, string> = { 'Kimlik – HIN': 'Tekne Kimlik No (HIN)', 'Kimlik – Sicil': 'Sicil / Ruhsat No' };
const KALEM_ACIKLAMA: Record<string, string> = { 'Kimlik – HIN': 'Kıç aynalığındaki 14 haneli tekne numarası.' };
const kalemAd = (k: string) => KALEM_GORUNUM[k] ?? k.split(' – ').slice(1).join(' – ');
const kalemEt = (k: string) => `${k.split(' – ')[0]} – ${kalemAd(k)}`;
const FOTO_ASAMA = ['Keşif', 'İş Öncesi', 'Ara', 'Sonrası', 'Teslim']; // LST_FOTO_ASAMA
const CEKILEMEDI = ['Denize bakıyor / bağlı taraf', 'Yat suda, su altı görülemiyor', 'Erişim yok', 'Güvenlik riski', 'Diğer'];
const KAPANMA = ['Tamamlandı', 'Sigortaca Onaylanmayan', 'Müşteri Vazgeçti', 'Müşteri Vazgeçti – Yanıt Alınamadı', 'Hükmi Tam Ziya', 'Tam Ziya', 'Birleştirildi', 'Hatalı Açılış', 'Devredildi'];

/** YG-175, YG-1425: garanti kapsam kararı; iyi niyet tutarına göre GMY veya CEO onayına gider. */
/**
 * EKS11-K6 (CEO 21.12.2026): 45. gün karar kartı Beklemede İşareti bölümüne götürür; karar burada verilir (/beklemede/:id/karar).
 * Düğmeler yalnız sunucunun karar yetkisi verdiği rolde (dosya.ata.operasyon) ve kart açıkken çıkar; kart sunucuda kararla kapanır.
 * Kontrollü Askıda kararında sunucu yeniden başlama koşulunu zorunlu tutar (BLD-10 ile yat sahibine iletilir).
 */
function Gun45Karar({ b, yap }: { b: Bekleme; yap: (f: () => Promise<any>) => Promise<void> }) {
  const [kosul, setKosul] = useState('');
  const ver = (karar: string) => void yap(() => istek(`/beklemede/${b.kimlik}/karar`, karar === 'Kontrollü Askıda' ? { karar, kosul: kosul.trim() } : { karar }));
  return (
    <div className="uyari" role="group" aria-label="45. Gün Kararı">
      <b>45. Gün Kararı · {b.neden}</b>
      <div className="ilk-adim">Dosya 45 gündür beklemededir. Kararınızı aşağıdaki üç düğmeden biriyle veriniz; dosya kendiliğinden kapanmaz. Kontrollü Askıda için önce yeniden başlama koşulunu yazınız; koşul yat sahibine bildirilir.</div>
      <label htmlFor={`k45-${b.kimlik}`}>Yeniden Başlama Koşulu (Kontrollü Askıda İçin)</label><input id={`k45-${b.kimlik}`} value={kosul} onChange={(e) => setKosul(e.target.value)} />
      <div className="dugmeler"><button className="btn2 evet" onClick={() => ver('Devam')}>Devam</button><button className="btn2 ertele cerceve" disabled={!kosul.trim()} onClick={() => ver('Kontrollü Askıda')}>Kontrollü Askıda</button><button className="btn2 hayir cerceve" onClick={() => ver('Kapanış')}>Kapanış</button></div>
    </div>
  );
}

function GarantiKarar({ id, yap, kararVerir }: { id: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void>; kararVerir: boolean }) {
  const [karar, setKarar] = useState('Garanti'); const [gerekce, setGerekce] = useState(''); const [tutar, setTutar] = useState(''); const [neden, setNeden] = useState('');
  const [kn, setKn] = useState({ problem: '', dogrudan: '', katki: '', bariyer: '', kokNeden: '', tekrar: '' }); // YG-1420
  const KN: [keyof typeof kn, string][] = [['problem', 'Problem Tanımı'], ['dogrudan', 'Doğrudan Neden'], ['katki', 'Katkı Faktörleri'], ['bariyer', 'Bariyer Analizi'], ['kokNeden', 'Kök Neden'], ['tekrar', 'Tekrar Olasılığı']];
  return (
    <div>
      <details><summary>Kök Neden Analizi</summary><Talimat b="Kök Neden Analizi" />
        
        {KN.map(([a, l]) => <span key={a}><label htmlFor={`gkn-${a}-${id}`}>{l}</label><input id={`gkn-${a}-${id}`} value={kn[a]} onChange={(e) => setKn({ ...kn, [a]: e.target.value })} /></span>)}
        <EksikSatiri eylem="Analiz kaydedilemez" eksik={[!kn.problem.trim() && 'Problem Tanımı', !kn.dogrudan.trim() && 'Doğrudan Neden', !kn.kokNeden.trim() && 'Kök Neden'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!kn.problem.trim() || !kn.dogrudan.trim() || !kn.kokNeden.trim()} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/kok-neden`, kn), 'Kök neden analizi kaydedildi.')}>Analizi Kaydet</button>
      </details>
      {kararVerir && <><label htmlFor={`gk-${id}`}>Kapsam Kararı</label><select id={`gk-${id}`} value={karar} onChange={(e) => setKarar(e.target.value)}>{['Garanti', 'Üretici Garantisi', 'İyi Niyet', 'Ücretli İş', 'Kapsam Dışı'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor={`gn-${id}`}>Neden Araştırması (Bulunan Neden)</label><input id={`gn-${id}`} value={neden} onChange={(e) => setNeden(e.target.value)} />
      <label htmlFor={`gg-${id}`}>Karar Gerekçesi</label><input required id={`gg-${id}`} value={gerekce} onChange={(e) => setGerekce(e.target.value)} />
      <label htmlFor={`gt-${id}`}>{karar === 'İyi Niyet' ? 'İyi Niyet Tutarı (EUR)' : 'Düzeltme Maliyeti (EUR)'}</label><input required id={`gt-${id}`} type="number" min="0" step="0.01" value={tutar} onChange={(e) => setTutar(e.target.value)} />
      <EksikSatiri eylem="Karar kaydedilemez" eksik={[!gerekce.trim() && 'Karar Gerekçesi', karar === 'İyi Niyet' && !tutar && 'İyi Niyet Tutarı (EUR)'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!gerekce.trim() || (karar === 'İyi Niyet' && !tutar)} onClick={() => void yap(() => istek(`/garanti-sikayet/${id}/karar`, { karar, gerekce, nedenArastirmasi: neden || undefined, maliyet: tutar ? Number(tutar) : undefined }), karar === 'İyi Niyet' ? 'İyi niyet kararı onaya gönderildi.' : 'Karar kaydedildi.')}>Kararı Kaydet</button></>}
    </div>
  );
}

/** YG-056, YG-127, YG-1452: keşif, bulgu, yönlendirmeli fotoğraf; YG-075, YG-148: kapanış ve tutanak; YG-1425: garanti ve şikâyet. */
function SahaBolumu({ id, d, belgeler, roller, yenile }: { id: string; d: DosyaAyrinti; belgeler: Belge[]; roller: string[]; yenile: () => void }) {
  const [v, setV] = useState<Saha | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [izinli, setIzinli] = useState<string[]>([]); const [yapilan, setYapilan] = useState<string[]>([]); const [izinliListe, setIzinliListe] = useState<string[]>([]); // YG-056
  useEffect(() => { void istek<string[]>('/kesif-izinli-islemler').then(setIzinliListe).catch(() => {}); }, []);
  const [ekipmanlar, setEkipmanlar] = useState<Ekipman[]>([]); const [bEk, setBEk] = useTaslakDurum(`saha:${id}`, 'bEk', ''); // YG-001
  const [bCelis, setBCelis] = useTaslakDurum(`saha:${id}`, 'bCelis', false); const [bZiya, setBZiya] = useTaslakDurum(`saha:${id}`, 'bZiya', false); // DNT-142
  const [amac, setAmac] = useTaslakDurum(`saha:${id}`, 'amac', ''); const [kBas, setKBas] = useTaslakDurum(`saha:${id}`, 'kBas', ''); const [kBit, setKBit] = useTaslakDurum(`saha:${id}`, 'kBit', ''); const [inc, setInc] = useTaslakDurum(`saha:${id}`, 'inc', ''); const [cikis, setCikis] = useTaslakDurum(`saha:${id}`, 'cikis', 'Hazır'); const [sup, setSup] = useTaslakDurum(`saha:${id}`, 'sup', 'Hayır'); const [sayim, setSayim] = useTaslakDurum(`saha:${id}`, 'sayim', false); const [eris, setEris] = useTaslakDurum(`saha:${id}`, 'eris', ''); const [erisT, setErisT] = useTaslakDurum(`saha:${id}`, 'erisT', '');
  const [bTur, setBTur] = useTaslakDurum(`saha:${id}`, 'bTur', 'İlk Gözlem'); const [bTy, setBTy] = useState<Record<string, { tur: string; ger: string }>>({});
  const [bKonum, setBKonum] = useTaslakDurum(`saha:${id}`, 'bKonum', ''); const [bBolge, setBBolge] = useTaslakDurum(`saha:${id}`, 'bBolge', ''); const [bAcik, setBAcik] = useTaslakDurum(`saha:${id}`, 'bAcik', ''); const [bOnem, setBOnem] = useTaslakDurum(`saha:${id}`, 'bOnem', 'Orta'); const [bHedef, setBHedef] = useTaslakDurum(`saha:${id}`, 'bHedef', '');
  const [gIs, setGIs] = useState(''); const [isKalemleri, setIsKalemleri] = useState<{ kimlik: string; teklif_no: string; sira_no: number; aciklama: string }[]>([]); // YG-381
  useEffect(() => { void istek<typeof isKalemleri>(`/dosya/${id}/is-kalemleri`).then(setIsKalemleri).catch(() => setIsKalemleri([])); }, [id]);
  const [gAsama, setGAsama] = useState('Keşif'); const [gKalem, setGKalem] = useState(KALEMLER[0]!); const [gBelgeler, setGBelgeler] = useState<string[]>([]); /* FOT-2: kayıt bekleyen fotoğraflar */ const [gBolge, setGBolge] = useState(''); const [gOlcek, setGOlcek] = useState(''); const [gNeden, setGNeden] = useState(''); const [gAcik, setGAcik] = useState(''); const [gSonuc, setGSonuc] = useState(''); // İZL-7
  const [lmBelge, setLmBelge] = useState(''); const [iTur, setITur] = useState('Askı'); const [iNeden, setINeden] = useState(''); const [iGer, setIGer] = useState(''); const [iYapilan, setIYapilan] = useState(''); const [iAcik, setIAcik] = useState(''); const [iTeslim, setITeslim] = useState(''); const [iDev, setIDev] = useState('');
  const [kNeden, setKNeden] = useState(''); const [beyan, setBeyan] = useState(false);
  const [kk, setKk] = useState<Record<string, boolean>>({}); // DNT-114: kapanış kontrol maddeleri kullanıcıya sorulur
  const [gsTur, setGsTur] = useState('Garanti bildirimi'); const [gsYd, setGsYd] = useState(false); const [gsYer, setGsYer] = useState(false); const [gsAcik, setGsAcik] = useState('');
  const yukle = () => istek<Saha>(`/dosya/${id}/saha`).then(setV).catch((e) => setHata(e.message));
  useEffect(() => { void yukle(); }, [id]);
  const yap = async (f: () => Promise<any>, tamam?: string) => { setHata(''); setNot(''); try { await f(); if (tamam) setNot(tamam); await yukle(); yenile(); } catch (x) { setHata((x as Error).message); } };
  if (!v) return hata ? <div className="hata" role="alert">{hata}</div> : null;
  // İZL-7: kayıttan sonra sonuç satırı ve sıradaki bekleyen kaleme geçiş (kutucuk yeniden yüklemede ✓ olur).
  const gTamam = (m: string) => { const sonraki = KALEMLER.find((k) => k !== gKalem && !v.gorseller.some((g) => g.cekim_kalemi === k && g.asama === gAsama && (g.gorsel_no || g.cekilemedi_nedeni))); setGSonuc(sonraki ? `${m} Sıradaki: ${kalemEt(sonraki)}.` : `${m} Bu aşamanın bütün kalemleri tamam.`); if (sonraki) setGKalem(sonraki); };
  const acikKesif = v.kesifler.find((k) => k.durum === 'Planlandı');
  const izinliSecenek = izinliListe;
  return (
    <>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {not && <DurumSatiri tur="tamam" bas={not} />}
      <YatEkipmani dosya={id} degisti={setEkipmanlar} />{/* YG-001 */}
      <Olcum dosya={id} olcumler={v.olcumler} ekip={d.ekip} yenile={() => void yukle()} />{/* YG-134 */}
      <HasarBolgesi dosya={id} bolgeler={(v.bolgeler ?? []) as never} yenile={() => void yukle()} />{/* YG-131 */}
      <Blok baslik="Keşif">
        <TaslakNotu onek={`saha:${id}`} />{/* DMO-6 */}
        {v.kesifler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Planlanan Başlangıç</th><th>Amaç ve Kapsam</th><th className="sut-dar">Durum</th><th>Çıkış Durumu</th><th>İşlem</th></tr></thead>
          <tbody>{v.kesifler.map((k) => <tr key={k.kimlik}><td data-ad="Planlanan Başlangıç" className="sut-dar"><b>{saat(k.planlanan_baslangic)}</b></td><td data-ad="Amaç ve Kapsam">{k.amac_kapsam}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(k.durum)}`}>{k.durum}</em>{onaydaMi(k.durum) && <OnayBekleyen kimlik={k.kimlik} />}</td><td data-ad="Çıkış Durumu">{k.cikis_durumu || '—'}</td>
            <td data-ad="İşlem">{k.durum === 'Planlandı' && !k.plan_onay_zamani ? (k.onaylar ? <>Plan onayınızı bekliyor <button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/kesif/${k.kimlik}/plan-onay`, {}))}>Planı Onayla</button></> : <OnayBekliyorYazi konu="Plan" rolun="dosyanın Teknik Müdürünün" kisi={k.onayBekleyen} onizlemede={v.onizlemede} />) : '—'}</td></tr>)}</tbody></STablo></div>}
        {/* DMO-1 (28.12.2026): yurt içinde keşfi çözüm ortağı keşif iş emriyle yapar; keşif iş emri yokken plan formu yerine tek yönlendirme gösterilir. */}
        {/* KYB-1 (CEO 31.12.2026): "İş Emrine Git" hiçbir yere gitmiyordu (keşif iş emri formu yalnız Teknik Müdüre görünür). Teknik Müdür forma gider; diğer roller için
            düğme yoktur, işin kimde olduğu yazılır. */}
        {d.statu === 'Aktif' && d.asama === 'Keşif' && !acikKesif && v.kesifIsEmriGerekir && (() => { const tm = d.rollerim.includes('Teknik Müdür'); const tmAd = d.ekip.find((e) => e.rol === 'Teknik Müdür')?.ad_soyad;
          return <div className="uyari" role="status">{tm ? 'Keşif için çözüm ortağına keşif iş emri veriniz. ' : `Keşif iş emri bekleniyor. Dosyanın Teknik Müdürü${tmAd ? ` (${tmAd})` : ''} İş Emirleri bölümünden açacak.`}
            {tm && <button type="button" className="btn2 kucuk birincil" onClick={() => { bolumAc('İş Emirleri'); hedefeGit('e-t', bolumKimligi('İş Emirleri')); }}>Keşif İş Emri Oluştur</button>}</div>; })()}
        {d.statu === 'Aktif' && d.asama === 'Keşif' && !acikKesif && !v.kesifIsEmriGerekir && d.rollerim.some((r) => ['Dosya Sorumlusu', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'].includes(r)) && <>
          <label htmlFor="ks-a">Keşfin Amacı ve Kapsamı</label><input id="ks-a" value={amac} onChange={(e) => setAmac(e.target.value)} />
          <div className="iki-tarih"><div><label htmlFor="ks-b">Başlangıç</label><input id="ks-b" type="datetime-local" value={kBas} onChange={(e) => setKBas(e.target.value)} /></div><div><label htmlFor="ks-s">Bitiş</label><input id="ks-s" type="datetime-local" value={kBit} onChange={(e) => setKBit(e.target.value)} /></div></div>
          <fieldset><legend>Keşifte İzinli İşlemler</legend>{izinliSecenek.map((x) => <label key={x} className="kutu"><input type="checkbox" checked={izinli.includes(x)} onChange={(e) => setIzinli(e.target.checked ? [...izinli, x] : izinli.filter((z) => z !== x))} /><span>{x}</span></label>)}</fieldset>
          <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/kesif`, { amac, baslangic: isoZaman(kBas), bitis: isoZaman(kBit), izinli }).then((r) => { taslakTemizle(`saha:${id}`); return r; }))}>Keşif Görevi Aç</button>
        </>}
        {acikKesif?.tamamlar && d.asama === 'Keşif' && !v.firmaKesfi && v.fotoEksik.length > 0 && <DurumSatiri tur="dikkat" bas={<>Eksik Fotoğraf: {virgulle(v.fotoEksik)}</>} />}{/* Y-07 (K38): yalnız keşfi tamamlayacak kişiye ve Keşif aşamasında; keşfi firma yaptığında ya da sonraki aşamalarda dosyayı her açışta uyarı çıkmaz */}
        {acikKesif?.tamamlar && <>
          <div className="yan"><label htmlFor="ks-i">İncelenen Alanlar</label><input id="ks-i" value={inc} onChange={(e) => setInc(e.target.value)} />
          <label htmlFor="ks-e">Erişilemeyen Alanlar</label><input id="ks-e" value={eris} onChange={(e) => setEris(e.target.value)} /></div>
          {eris && <><label htmlFor="ks-et">Açık Konu Hedef Tarihi</label><input id="ks-et" type="date" value={erisT} onChange={(e) => setErisT(e.target.value)} /></>}
          <div className="yan"><label htmlFor="ks-c">Çıkış Durumu</label><select id="ks-c" value={cikis} onChange={(e) => setCikis(e.target.value)}>{['Hazır', 'Koşullu', 'Açık'].map((x) => <option key={x}>{x}</option>)}</select>
          <label htmlFor="ks-t">Asbest veya Eski TBT Boyası Şüphesi Var mı?</label><select id="ks-t" value={sup} onChange={(e) => setSup(e.target.value)}>{['Hayır', 'Bilinmiyor', 'Evet'].map((x) => <option key={x}>{x}</option>)}</select></div>
          <fieldset><legend>Keşifte Yapılan İşlemler (Yalnız İzinli Olanlar)</legend>{(acikKesif.izinli_islemler ?? []).length === 0 && <DurumSatiri tur="bilgi" bas={"Bu keşifte söküm, numune, çalıştırma veya parça değişimi izni yoktur"} />}{(acikKesif.izinli_islemler ?? []).map((x) => <label key={x} className="kutu"><input type="checkbox" checked={yapilan.includes(x)} onChange={(e) => setYapilan(e.target.checked ? [...yapilan, x] : yapilan.filter((z) => z !== x))} /><span>{x}</span></label>)}</fieldset>
          <label className="kutu"><input type="checkbox" checked={sayim} onChange={(e) => setSayim(e.target.checked)} /><span>Kanıt Sayımı Yapıldı</span></label>
          {/* KSF-1 (CEO 24.12.2026): plan onaylanmadan Keşfi Tamamla kapalı ve nedeni yazılı; hata düğmenin hemen üstünde görünür, girilen bilgiler korunur. */}
          {!acikKesif.plan_onay_zamani && <div className="uyari" role="note">Keşif planı henüz onaylanmadı{acikKesif.onayBekleyen && !acikKesif.onayBekleyen.ben ? ` (Onaylayacak: ${acikKesif.onayBekleyen.ad})` : ''}. Girdiğiniz bilgiler bu ekranda korunur; plan onaylanınca Keşfi Tamamla'ya basınız.</div>}
          {hata && <div className="hata" role="alert">{hata}</div>}
          <button className="btn2 evet" disabled={!acikKesif.plan_onay_zamani} onClick={() => void yap(() => istek(`/kesif/${acikKesif.kimlik}/tamamla`, { tarih: new Date().toISOString(), incelenen: inc, erisilemeyen: eris || undefined, hedefTarih: erisT || undefined, cikis, supheli: sup, kanitSayimi: sayim, yapilan }).then((r) => { taslakTemizle(`saha:${id}`); return r; }))}>Keşfi Tamamla</button>
        </>}
      </Blok>
      <BelgeListesi dosya={id} />
      <SahaTalebi dosya={id} atar={d.izinler.includes('dosya.ata.teknik')} />
      <KapanisAsamalari dosya={id} />
      <BeklemeMuhafaza dosya={id} />
      <ToplantiKararlari dosya={id} />
      <Blok baslik="Bulgular">
        {v.bulgular.filter((b) => b.teyit_bekliyor && d.rollerim.some((r) => ['Dosya Sorumlusu', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'].includes(r))).map((b) => { const x = bTy[b.kimlik] ?? { tur: 'Beyan', ger: '' }; return <div className="uyari" key={`t-${b.kimlik}`}>Teyit Bekliyor: {b.bulgu_no} · {b.aciklama}
          <label htmlFor={`bt-t-${b.kimlik}`}>Ayrıştırılan Bilgi Türü</label><select id={`bt-t-${b.kimlik}`} value={x.tur} onChange={(e) => setBTy({ ...bTy, [b.kimlik]: { ...x, tur: e.target.value } })}>{['Beyan', 'İlk Gözlem', 'Doğrulanmış Olgu', 'Teknik Varsayım'].map((s) => <option key={s}>{s}</option>)}</select>
          <label htmlFor={`bt-g-${b.kimlik}`}>Teyit Gerekçesi</label><input required id={`bt-g-${b.kimlik}`} value={x.ger} onChange={(e) => setBTy({ ...bTy, [b.kimlik]: { ...x, ger: e.target.value } })} />
          <button className="btn2 kucuk evet" disabled={!x.ger.trim()} onClick={() => void yap(() => istek(`/bulgu/${b.kimlik}/teyit`, { bilgiTuru: x.tur, gerekce: x.ger }), 'Bulgu teyit edildi.')}>Teyit Et</button></div>; })}
        {v.bulgular.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Bulgu No</th><th className="sut-dar">Önem Derecesi</th><th className="sut-dar">Bölge</th><th>Konum Referansı</th><th>Açıklama</th><th>Sigorta Bildirimi</th></tr></thead>
          <tbody>{v.bulgular.map((b) => <tr key={b.kimlik}><td data-ad="Bulgu No" className="sut-dar"><b>{b.bulgu_no}</b></td><td data-ad="Önem Derecesi" className="sut-dar">{b.hasar_onem_derecesi}</td><td data-ad="Bölge" className="sut-dar">{b.bolge_kodu || '—'}</td><td data-ad="Konum Referansı">{b.konum_referansi}</td><td data-ad="Açıklama">{b.aciklama}</td>
            <td data-ad="Sigorta Bildirimi">{(b.beyanla_celisen || b.tam_ziya_onerisi) ? (b.sigortaciya_bildirim_zamani ? <em className="rozet yesil">Sigortaya Bildirildi</em> : <button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/bulgu/${b.kimlik}/sigorta-bildirimi`, {}))}>Sigortaya Bildirildi</button>) : '—'}</td></tr>)}</tbody></STablo></div>}
        {d.rollerim.some((r) => ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü', 'Teknik Müdür'].includes(r)) && <><label htmlFor="bg-k">Konum Referansı</label><input id="bg-k" value={bKonum} onChange={(e) => setBKonum(e.target.value)} placeholder="Baştan 8 m, sancak" />
        <div className="iki-tarih"><div><label htmlFor="bg-b">Bölge Kodu</label><input id="bg-b" value={bBolge} onChange={(e) => setBBolge(e.target.value)} placeholder="S1" /></div><div><label htmlFor="bg-o">Önem</label><select id="bg-o" value={bOnem} onChange={(e) => setBOnem(e.target.value)}>{['Kritik', 'Yüksek', 'Orta', 'Düşük', 'Gözlem'].map((x) => <option key={x}>{x}</option>)}</select></div></div>
        <label htmlFor="bg-a">Açıklama</label><input id="bg-a" value={bAcik} onChange={(e) => setBAcik(e.target.value)} />
        <div className="yan"><label htmlFor="bg-bt">Bilgi Türü</label><select id="bg-bt" value={bTur} onChange={(e) => setBTur(e.target.value)}>{['İlk Gözlem', 'Doğrulanmış Olgu', 'Beyan', 'Teknik Varsayım', 'Çelişkili Bilgi'].map((x) => <option key={x} value={x}>{x === 'Çelişkili Bilgi' ? 'Çelişkili Bilgi (beyan ile gözlem ayrıştırılamıyor, teyit bekler)' : x}</option>)}</select>
        <label htmlFor="bg-h">Hedef Tarih</label><input id="bg-h" type="date" value={bHedef} onChange={(e) => setBHedef(e.target.value)} /></div>
        {/* DNT-142: sigortalı dosyada beyanla çelişen bulgu veya tam ziya önerisi Dosya Sorumlusuna "Sigorta Bildirimi" görevi açar; önceden bu işaretler formda yoktu */}
        {d.dosya_niteligi === 'Sigorta bağlantılı' && <><label className="kutu" htmlFor="bg-cl"><input id="bg-cl" type="checkbox" checked={bCelis} onChange={(e) => setBCelis(e.target.checked)} /><span>Yat sahibinin beyanıyla çelişiyor (sigortaya bildirilir)</span></label>
          <label className="kutu" htmlFor="bg-tz"><input id="bg-tz" type="checkbox" checked={bZiya} onChange={(e) => setBZiya(e.target.checked)} /><span>Tam ziya önerisi (onarım ekonomik değil; sigortaya bildirilir)</span></label></>}
        {ekipmanlar.length > 0 && <><label htmlFor="b-ek">Ekipman</label><select id="b-ek" value={bEk} onChange={(e) => setBEk(e.target.value)}><option value="">Ekipmana bağlı değil</option>{ekipmanlar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ekipman_no} · {x.ad}</option>)}</select></>}
        <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/bulgu`, { konum: bKonum, bolge: bBolge || undefined, aciklama: bAcik, etiket: 'Hasar', bilgiTuru: bTur, onem: bOnem, yonlendirme: 'Onarım', sorumlu: d.ekip.find((e) => e.rol.includes('Teknik Uzman'))?.kullanici, hedefTarih: bHedef, ekipman: bEk || undefined, beyanlaCelisen: bCelis || undefined, tamZiya: bZiya || undefined }).then((r) => { taslakTemizle(`saha:${id}`); return r; }).then((r) => { setBCelis(false); setBZiya(false); return r; }))}>Bulgu Ekle</button></>}
      </Blok>
      <Blok baslik="Yönlendirmeli Fotoğraf">
        {/* YG-1452: çekim listesi seçilen aşamaya göre; çekilen satır yeşil, çekilemeyen sarı rozetle görünür. */}
        <div className="ftg-asama"><span className="ftg-grup-et">Aşama</span><div className="mh-suzgec" role="tablist" aria-label="Aşama">{FOTO_ASAMA.map((x) => <button type="button" role="tab" key={x} aria-selected={gAsama === x} className={gAsama === x ? 'secili' : undefined} onClick={() => setGAsama(x)}>{x}</button>)}</div></div>
        {/* FTG-1 (CEO 24.12.2026): çekim listesi gruplu kutucuklarda; ilerleme çubuğu, sıradaki çekim vurgulu; kutucuğa basınca kalem seçilir.
            FTG-2 (CEO 31.12.2026): ayrı Kalem açılır listesi kaldırıldı (kutucuk aynı işi yapıyordu), seçili kalem tek satırda; kutucuklar eşit boy ve hizada,
            seçili ve sıradaki durum iç gölgeyle (genel .sirada sınıfı kutucuğu büyütüp kaydırıyordu, ftg-sirada oldu); her kutucukta fotoğraf sayısı; gösterim adları
            (HIN, Sicil) yalnız arayüzde eşlenir, kayıt değeri değişmez. */}
        {(() => { const durum = (k: string) => { const l = v.gorseller.filter((g) => g.cekim_kalemi === k && g.asama === gAsama); const y = l.find((g) => g.gorsel_no) ?? l[0]; return { l, y, d: y?.gorsel_no ? 'cekildi' : y?.cekilemedi_nedeni ? 'cekilemedi' : 'bekliyor' }; };
          const ds = KALEMLER.map((k) => ({ k, ...durum(k) })); const biten = ds.filter((x) => x.d !== 'bekliyor').length; const siradaki = ds.find((x) => x.d === 'bekliyor')?.k;
          const gruplar = [...new Set(KALEMLER.map((k) => k.split(' – ')[0]!))];
          return <div className="ftg"><div className="ftg-ozet"><b>{biten} / {ds.length}</b> Fotoğraf Tamam<span className="ftg-cubuk"><span style={{ width: `${Math.round((biten / Math.max(ds.length, 1)) * 100)}%` }} /></span>{siradaki && <span className="ftg-sira">Sıradaki: <b>{kalemEt(siradaki)}</b></span>}</div>
            {gruplar.map((gr) => { const grk = ds.filter((x) => x.k.startsWith(gr + ' – ')); const notlar = grk.filter((x) => KALEM_ACIKLAMA[x.k]);
              return <div key={gr} className="ftg-grup"><div className="ftg-grup-et">{gr}</div><div className="ftg-kutular">{grk.map((x) => { const nolar = x.l.filter((g) => g.gorsel_no).map((g) => `${g.gorsel_no}${g.bolge_kodu ? ` (${g.bolge_kodu})` : ''}`);
                return <button type="button" key={x.k} aria-pressed={x.k === gKalem} title={[KALEM_ACIKLAMA[x.k], nolar.join(', ')].filter(Boolean).join(' · ') || undefined} className={`ftg-kutu ${x.d}${x.k === siradaki ? ' ftg-sirada' : ''}${x.k === gKalem ? ' secili' : ''}`} onClick={() => { setGKalem(x.k); document.getElementById('gr-k')?.scrollIntoView({ block: 'center' }); }}>
                  <span className="ftg-isaret" aria-hidden="true">{x.d === 'cekildi' ? '✓' : x.d === 'cekilemedi' ? '!' : ''}</span><span className="ftg-ad">{kalemAd(x.k)}</span>
                  <small>{x.d === 'cekildi' ? `${nolar.length} Fotoğraf` : x.d === 'cekilemedi' ? `Çekilemedi · ${x.y!.cekilemedi_nedeni}` : 'Bekliyor'}</small></button>; })}</div>
                {notlar.length > 0 && <div className="ftg-not">{notlar.map((x) => <span key={x.k}><b>{kalemAd(x.k)}:</b> {KALEM_ACIKLAMA[x.k]}</span>)}</div>}</div>; })}</div>; })()}
        <div className="ftg-secili" id="gr-k" tabIndex={-1}><span className="ftg-secili-et">Seçili Çekim:</span> <b>{kalemEt(gKalem)}</b></div>
        <FotoYonu kalem={gKalem} bolge={gBolge} />
        {gKalem.startsWith('Bölge') && <><label htmlFor="gr-b">Bölge Kodu</label><input id="gr-b" value={gBolge} onChange={(e) => setGBolge(e.target.value)} /></>}
        {gKalem.includes('Yakın') && <><label htmlFor="gr-o">Ölçek Referansı</label><input id="gr-o" value={gOlcek} onChange={(e) => setGOlcek(e.target.value)} /></>}
        {/* YG-1271: saha fotoğrafı uygulama içi kamerayla çekilir; çekim zamanı sunucu saatiyle, konum cihazdan kilitlenir; galeriden yüklenen dosya kabul edilmez.
            FOT-2 (CEO onaylı, 31.12.2026): kaleme bir seferde birden çok fotoğraf eklenir; art arda çekilen fotoğraflar kayıt bekleyen listede toplanır ve tek düğmeyle kaydedilir.
            Kalem başına üst sınır sistem parametresidir (foto_kalem_siniri, varsayılan 10). */}
        {(() => { const sinir = v.fotoKalemSiniri ?? 10; const kayitli = v.gorseller.filter((g) => g.cekim_kalemi === gKalem && g.asama === gAsama && g.gorsel_no).length; const kalan = Math.max(sinir - kayitli - gBelgeler.length, 0);
          return <>
            <IzinKapisi tur="Kamera">{/* MB-2: kamera izni aydınlatmayla istenir */}<label htmlFor="gr-c">Fotoğraf Çek</label><input id="gr-c" type="file" accept="image/*" capture="environment" multiple disabled={kalan === 0} onChange={(e) => { const fl = [...(e.target.files ?? [])].slice(0, kalan); e.target.value = ''; if (!fl.length) return;
              const gonder = (k?: GeolocationPosition) => void yap(async () => { const yeni: string[] = [];
                try {
                  for (const f of fl) { const q = new URLSearchParams({ ad: `Saha Fotoğrafı ${new Date().toLocaleString('tr-TR')}`, tur: 'Saha Fotoğrafı', bagTuru: 'Dosya', bagKimligi: id, kaynak: 'Sistem', dosya: f.name || 'foto.jpg', kamera: '1', ...(k ? { enlem: String(k.coords.latitude), boylam: String(k.coords.longitude) } : {}) });
                    const r = await belgeGonder(q, f); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.hata ?? 'Fotoğraf yüklenemedi.'); yeni.push(j.belge); }
                } finally { if (yeni.length) setGBelgeler((o) => [...o, ...yeni.filter((b) => !o.includes(b))]); }
              }, `${fl.length} fotoğraf çekildi. İsterseniz yeniden Fotoğraf Çek ile ekleyiniz; bitince Fotoğrafları Kaydet deyiniz.`);
              if (navigator.geolocation) navigator.geolocation.getCurrentPosition((k) => gonder(k), () => gonder(), { timeout: 5000, maximumAge: 60000 }); else gonder(); }} /></IzinKapisi>
            <div className="not ftg-sinir">{kalan === 0 ? `Bu kaleme en çok ${sinir} fotoğraf eklenir; sınıra ulaşıldı.` : `Art arda birden çok fotoğraf çekebilirsiniz. Bu kalemde kayıtlı ${kayitli} fotoğraf var; en çok ${sinir} fotoğraf eklenir.`}</div>
            <SahaKonumu dosya={id} />
            {gBelgeler.length > 0 && <div className="ftg-kuyruk" aria-live="polite"><span className="ftg-kuyruk-et">Kaydedilecek: <b>{gBelgeler.length} Fotoğraf</b></span>{gBelgeler.map((b, n) => <button type="button" key={b} className="secim-cip" aria-label={`${n + 1}. fotoğrafı listeden çıkar`} onClick={() => setGBelgeler((o) => o.filter((x) => x !== b))}>{n + 1}. Fotoğraf ×</button>)}</div>}
            <label htmlFor="gr-f">Daha Önce Yüklenmiş Fotoğraf <span className="istege-bagli">(İsteğe Bağlı)</span></label><select id="gr-f" value="" disabled={kalan === 0} onChange={(e) => { const b = e.target.value; if (b) setGBelgeler((o) => (o.includes(b) ? o : [...o, b])); }}><option value="">Seçiniz</option>{belgeler.filter((b) => !gBelgeler.includes(b.kimlik)).map((b) => <option key={b.kimlik} value={b.kimlik}>{b.ad}</option>)}</select>
            {isKalemleri.length > 0 && <><label htmlFor="gr-i">İş Kalemi</label><select id="gr-i" value={gIs} onChange={(e) => setGIs(e.target.value)}><option value="">Bağlama</option>{isKalemleri.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.teklif_no} · {x.sira_no}. {x.aciklama}</option>)}</select></>}
            <button className="btn2 birincil" onClick={() => void yap(async () => { setGSonuc(''); if (!gBelgeler.length) throw new Error('Önce Fotoğraf Çek ile fotoğraf çekiniz.');
              const bekleyen = [...gBelgeler]; const nolar: string[] = [];
              try { while (bekleyen.length) { const r = await istek<{ gorselNo: string }>(`/dosya/${id}/gorsel`, { asama: gAsama, kalem: gKalem, belge: bekleyen[0], bolge: gBolge || undefined, olcek: gOlcek || undefined, isKalemi: gIs || undefined }); nolar.push(r.gorselNo); bekleyen.shift(); } }
              finally { setGBelgeler(bekleyen); if (nolar.length && bekleyen.length) setGSonuc(`${kalemEt(gKalem)}: ${nolar.length} fotoğraf kaydedildi (${nolar.join(', ')}); ${bekleyen.length} fotoğraf kaydedilemedi, listede bekliyor.`); }
              gTamam(`${kalemEt(gKalem)}: ${nolar.length} fotoğraf kaydedildi (${nolar.join(', ')}). Kalem tamamlandı.`); })}>{gBelgeler.length > 1 ? `${gBelgeler.length} Fotoğrafı Kaydet` : 'Fotoğrafı Kaydet'}</button>
          </>; })()}
        {!gKalem.startsWith('Bölge') && <><label htmlFor="gr-n">Çekilemedi Nedeni</label><select required id="gr-n" value={gNeden} onChange={(e) => setGNeden(e.target.value)}><option value="">Seçiniz</option>{CEKILEMEDI.map((x) => <option key={x}>{x}</option>)}</select>{gNeden === 'Diğer' && <><label htmlFor="gr-na">Açıklama</label><input required id="gr-na" value={gAcik} onChange={(e) => setGAcik(e.target.value)} placeholder="Neden çekilemediğini kısaca yazınız" /></>}
          <EksikSatiri eylem="Çekilemedi kaydedilemez" eksik={[!gNeden && 'Çekilemedi Nedeni', gNeden === 'Diğer' && !gAcik.trim() && 'Açıklama'].filter((x): x is string => Boolean(x))} />
          <button className="btn2 hayir" disabled={!gNeden || (gNeden === 'Diğer' && !gAcik.trim())} onClick={() => void yap(async () => { setGSonuc(''); await istek(`/dosya/${id}/gorsel`, { asama: gAsama, kalem: gKalem, cekilemedi: gNeden, cekilemediAciklama: gNeden === 'Diğer' ? gAcik.trim() : undefined }); gTamam(`${kalemEt(gKalem)}: Çekilemedi olarak kaydedildi (${gNeden === 'Diğer' ? gAcik.trim() : gNeden}). Kalem tamamlandı.`); setGNeden(''); setGAcik(''); })}>Çekilemedi</button></>}
        {gSonuc && <DurumSatiri tur="tamam" bas={gSonuc} />}
      </Blok>
      {d.statu === 'Kapalı' && <YenidenAc id={id} yap={yap} />}
      {d.statu !== 'Kapalı' && d.rollerim.includes('Dosya Sorumlusu') && <BelgeTalebi id={id} yap={yap} />}
      {d.statu !== 'Kapalı' && (d.yetki.eksper ?? d.rollerim.includes('Dosya Sorumlusu')) && <DosyaEksperi id={id} />}{/* F3: dosyanın Operasyon Müdürü de ekler */}{/* YG-1570 */}
      {d.statu !== 'Kapalı' && !d.yurt_disi && (d.rollerim.includes('Dosya Sorumlusu') || d.rollerim.includes('Yedek Sorumlu') || roller.includes('Operasyon Müdürü')) && <YurtDisiIsaretle id={id} yap={yap} />}{/* DNT-128 */}
      {d.statu !== 'Kapalı' && d.yurt_disi && d.rollerim.includes('Dosya Sorumlusu') && <UlasimPlani id={id} yap={yap} mevcut={d.ulasim_plani_zamani ?? null} />}{/* YG-1486 */}
      {d.statu !== 'Kapalı' && d.yurt_disi && (d.rollerim.includes('Dosya Sorumlusu') || d.rollerim.includes('Operasyon Müdürü')) && <FiyatTalebi id={id} yap={yap} />}{/* V-1316 */}
      {d.statu !== 'Kapalı' && d.rollerim.includes('Dosya Sorumlusu') && <>
        {/* F4 (CEO 26.12.2026): teknik kapanış, sigortaya kapanış e-postası ve dosyayı kapatma tek "Kapanış Özeti" ekranı ve tek onaydır. Eski iki adımlı kapanış yalnız eski akıştaki (Teknik Kapalı) dosyada görünür. */}
        {d.statu === 'Aktif' && <DoganGorevler id={id} />}{/* DGV-1 */}
        <KapanisOzeti id={id} yenile={() => { void yukle(); yenile(); }} eski={<>
        <Blok baslik="Kapanış Kontrolü">
          <DoganGorevler id={id} />{/* DGV-1 */}
          <label htmlFor="kp-n">Kapanma Nedeni (Kapalı için)</label><select id="kp-n" value={kNeden} onChange={(e) => setKNeden(e.target.value)}><option value="">Seçiniz</option>{KAPANMA.map((x) => <option key={x}>{x}</option>)}</select>
          {/* DNT-114: maddeler önceden sabit "Evet" gönderiliyordu; her biri işaretlenir, işaretlenmeyen eksiklik olarak döner */}
          {([['yetkiKapsam', 'Yetki ve kapsam kontrol edildi'], ['uygulama', 'Onaylı kapsamdaki uygulama tamamlandı'], ['testKabul', 'Test ve teknik kabul tamamlandı'], ['acikKonu', 'Açık konu ve görev kalmadı'], ['garanti', 'Garanti bağı kuruldu (garanti yoksa karar kaydedildi)'], ...(d.statu === 'Teknik Kapalı' ? [['arsiv', 'Kayıtlar arşive hazır']] : [])] as [string, string][]).map(([k, ad]) => <label key={k} className="kutu"><input type="checkbox" checked={Boolean(kk[k])} onChange={(e) => setKk({ ...kk, [k]: e.target.checked })} /><span>{ad}</span></label>)}
          <label className="kutu"><input type="checkbox" checked={beyan} onChange={(e) => setBeyan(e.target.checked)} /><span>Bu dosyayla ilgili aktarılmamış yazışma yok</span></label>
          <OnayaGonder rol="Operasyon Müdürü" className="btn2" onClick={() => void yap(() => istek(`/dosya/${id}/kapanis`, { cikis: d.statu === 'Teknik Kapalı' ? 'Kapalı' : 'Teknik Kapalı', neden: kNeden || undefined, yetkiKapsam: Boolean(kk.yetkiKapsam), uygulama: Boolean(kk.uygulama), testKabul: Boolean(kk.testKabul), acikKonu: Boolean(kk.acikKonu), garanti: Boolean(kk.garanti), arsiv: Boolean(kk.arsiv), yazismaBeyani: beyan }), 'Operasyon Müdürünün onayına gönderildi.')}>{d.statu === 'Teknik Kapalı' ? 'Kapanışı Onaya Gönder' : 'Teknik Kapanışı Onaya Gönder'}</OnayaGonder>
        </Blok>
        </>} />
        {d.yat.lehtar_var && <Blok anahtar="FR-HUK-003 Lehtar Muvafakatı" baslik="Lehtar Muvafakatı">
          {d.yat.lehtar_muvafakati_ref ? <DurumSatiri tur="tamam" bas="Lehtar muvafakati girilmiştir." /> : <DurumSatiri tur="engel" bas="Lehtar muvafakati girilmeden teklif onayı açılmaz." />}
          <IndirmeIzgara ogeler={[{ ad: 'Muvafakat Yazısı Örneği (Türkçe)', href: `/api/dosya/${id}/lehtar-muvafakat.pdf?dil=tr`, bicim: 'pdf', yeniSekme: true }, { ad: 'Muvafakat Yazısı Örneği (İngilizce)', href: `/api/dosya/${id}/lehtar-muvafakat.pdf?dil=en`, bicim: 'pdf', yeniSekme: true }]} />
          {!d.yat.lehtar_muvafakati_ref && <><label htmlFor="lm-b">Muvafakat Belgesi</label><select id="lm-b" value={lmBelge} onChange={(e) => setLmBelge(e.target.value)}><option value="">Seçiniz</option>{belgeler.map((b) => <option key={b.kimlik} value={b.kimlik}>{b.ad}</option>)}</select>
          <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/muvafakat`, { belge: lmBelge }))}>Muvafakati Kaydet</button></>}
        </Blok>}
        <Blok anahtar="FR-OPS-011 Dosya Askı, İptal, Fesih ve Devir Kaydı" baslik="Dosya Askı, İptal, Fesih ve Devir Kaydı">
          <label htmlFor="is-t">İşlem</label><select id="is-t" value={iTur} onChange={(e) => setITur(e.target.value)}>{['Askı', 'İptal', 'Fesih', 'Devir'].map((x) => <option key={x}>{x}</option>)}</select>
          {iTur !== 'Askı' && <><label htmlFor="is-n">Kapanma Nedeni</label><select id="is-n" value={iNeden} onChange={(e) => setINeden(e.target.value)}><option value="">Seçiniz</option>{KAPANMA.map((x) => <option key={x}>{x}</option>)}</select></>}
          {iTur === 'Devir' && <><label htmlFor="is-d">Devralan Taraf</label><input id="is-d" value={iDev} onChange={(e) => setIDev(e.target.value)} /></>}
          <label htmlFor="is-g">Gerekçe</label><input id="is-g" value={iGer} onChange={(e) => setIGer(e.target.value)} />
          <div className="yan"><label htmlFor="is-y">Yapılan İşler</label><input id="is-y" value={iYapilan} onChange={(e) => setIYapilan(e.target.value)} />
          <label htmlFor="is-a">Açık İşler</label><input id="is-a" value={iAcik} onChange={(e) => setIAcik(e.target.value)} />
          <label htmlFor="is-e">Teslim Edilenler</label><input id="is-e" value={iTeslim} onChange={(e) => setITeslim(e.target.value)} /></div>
          <OnayaGonder rol="Operasyon Müdürü" className="btn2" onClick={() => void yap(() => istek(`/dosya/${id}/islem`, { tur: iTur, neden: iNeden || undefined, devralan: iDev || undefined, gerekce: iGer, talepEden: 'Dosya Sorumlusu', yatDurumu: d.talep.yat_mevcut_durumu, yapilan: iYapilan, acik: iAcik, teslim: iTeslim }), 'Operasyon Müdürünün onayına gönderildi.')}>Tutanağı Onaya Gönder</OnayaGonder>
        </Blok>
      </>}
      <TeknikKabul id={id} yenile={() => { void yukle(); yenile(); }} />{/* F4: kontrol listesi ve nihai kabul teknik kabul ekranında */}
      <Blok baslik="Kontrol Listeleri"><KontrolListeleri dosya={id} kayitlar={v.kontrolListeleri} yap={yap} /></Blok>
      <Blok baslik="Garanti ve Şikâyet">
        {v.garantiKayitlari.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kayıt No</th><th className="sut-dar">Statü</th><th className="sut-dar">Öncelik</th><th className="sut-dar">Yanıt Son</th><th>Karar</th><th>Şikâyet Sonucu</th></tr></thead>
          <tbody>{v.garantiKayitlari.map((g) => <tr key={g.kimlik}><td data-ad="Kayıt No" className="sut-dar"><b>{g.kayit_no}</b></td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(g.statu)}`}>{g.statu}</em>{onaydaMi(g.statu) && <OnayBekleyen kimlik={g.kimlik} />}</td><td data-ad="Öncelik" className="sut-dar"><Oncelik o={g.oncelik} /></td><td data-ad="Yanıt Son" className="sut-dar">{g.yanit_son ? saat(g.yanit_son) : '—'}</td><td data-ad="Karar">{g.karar || '—'}</td><td data-ad="Şikâyet Sonucu">{g.sikayet_sonucu || '—'}</td></tr>)}</tbody></STablo></div>}
        {v.garantiKayitlari.map((g) => <div key={`gi-${g.kimlik}`} className="ozet kart-sol"><b>{g.kayit_no}</b>{!g.karar && g.statu !== 'Kapalı' && g.kayit_turu.includes('Garanti bildirimi') && <GarantiKarar id={g.kimlik} yap={yap} kararVerir={d.rollerim.includes('Teknik Müdür') || d.izinler.includes('dosya.ata.teknik')} />}<GarantiYanit id={g.kimlik} yap={yap} /></div>)}
        <label htmlFor="gs-t">Kayıt Türü</label><select id="gs-t" value={gsTur} onChange={(e) => setGsTur(e.target.value)}><option>Garanti bildirimi</option><option>Şikâyet</option></select>
        <label htmlFor="gs-a">{gsTur === 'Şikâyet' ? 'Şikâyet Konusu' : 'Belirti'}</label><input id="gs-a" value={gsAcik} onChange={(e) => setGsAcik(e.target.value)} />
        {gsTur !== 'Şikâyet' && <><label><input type="checkbox" checked={gsYd} onChange={(e) => setGsYd(e.target.checked)} /> Yat Yurt Dışında</label>{gsYd && <label><input type="checkbox" checked={gsYer} onChange={(e) => setGsYer(e.target.checked)} /> Yerinde Müdahale İsteniyor (Ayrı Teklif)</label>}</>}
        <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/garanti-sikayet`, { turler: [gsTur], kanal: 'Telefon', oncelik: 'Normal', belirti: gsTur === 'Şikâyet' ? undefined : gsAcik, konu: gsTur === 'Şikâyet' ? gsAcik : undefined, yurtDisi: gsTur !== 'Şikâyet' && gsYd ? true : undefined, yerinde: gsTur !== 'Şikâyet' && gsYd && gsYer ? true : undefined }))}>Kaydı Aç</button>
      </Blok>
    </>
  );
}

/** Üst arama: eski numara ana dosyaya yönlendirir (YG-024). */
/** YG-080: kapalı dosya yeni bilgi/olgu, hata veya müşteri bildirimi gerekçesiyle Operasyon Müdürü onayına gönderilerek yeniden açılır. */
/** YG-1486: yurt dışı dosyada randevu sayacı ulaşım planı tarihinden başlar. */
/** V-1316: yurt dışı dosyada keşif LGM Teknik Uzmanınca yapılır; onaylı kapsam fiyatlandırma için seçilen Çözüm Ortağına fiyat talebiyle gider. */
function FiyatTalebi({ id, yap }: { id: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> }) {
  const [l, setL] = useState<{ kimlik: string; ticari_unvan: string; engel: string | null }[]>([]); const [f, setF] = useState('');
  useEffect(() => { void istek<typeof l>('/firma/uygunluk').then(setL).catch(() => setL([])); }, []);
  return <Blok baslik="Fiyat Talebi (Yurt Dışı)">
    <p>Yurt dışındaki yatta keşfi Teknik Uzmanımız yapar. Onaylı kapsamın fiyatı, seçtiğiniz Çözüm Ortağından fiyat talebiyle alınır.</p>
    <label htmlFor="ft-f">Çözüm Ortağı</label><select id="ft-f" value={f} onChange={(e) => setF(e.target.value)}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik} disabled={Boolean(x.engel)}>{x.ticari_unvan}{x.engel ? ` (${x.engel})` : ''}</option>)}</select>
    <EksikSatiri eylem="Fiyat talebi gönderilemez" eksik={[!f && 'Çözüm Ortağı'].filter((x): x is string => Boolean(x))} /><div className="dugmeler"><button className="btn2 birincil" disabled={!f} onClick={() => void yap(() => istek(`/dosya/${id}/fiyat-talebi`, { firma: f }).then(() => setF('')), 'Fiyat talebi firmaya gönderildi.')}>Fiyat Talebi Gönder</button></div>
  </Blok>;
}

function UlasimPlani({ id, yap, mevcut }: { id: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void>; mevcut: string | null }) {
  const [z, setZ] = useState('');
  return <Blok baslik="Ulaşım Planı">
    {mevcut && <p>Kayıtlı plan: {new Date(mevcut).toLocaleString('tr-TR')}</p>}
    <label htmlFor="up-z">Ulaşım Planı Tarihi</label><input id="up-z" type="datetime-local" value={z} onChange={(e) => setZ(e.target.value)} />
    <EksikSatiri eylem="Ulaşım planı kaydedilemez" eksik={[!z && 'Ulaşım Planı Tarihi'].filter((x): x is string => Boolean(x))} /><div className="dugmeler"><button className="btn2 birincil" disabled={!z} onClick={() => void yap(() => istek(`/dosya/${id}/ulasim-plani`, { zaman: isoZaman(z) }), 'Ulaşım planı kaydedildi; randevu sayacı bu tarihten başladı.')}>Kaydet</button></div>
  </Blok>;
}

/** YG-551: yat sahibinden belge isteme (BLD-17) ve ulaşılamama bildirimi (BLD-18). */
function BelgeTalebi({ id, yap }: { id: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> }) {
  const [l, setL] = useState(''); const [st, setSt] = useState('');
  return <Blok baslik="Belge Talebi">
    <div className="yan"><label htmlFor="bt-l">İstenen Belgeler (Virgülle Ayırınız)</label><input required id="bt-l" value={l} onChange={(e) => setL(e.target.value)} />
    <label htmlFor="bt-s">Belgelerin İletilmesi İçin Son Tarih</label><input required id="bt-s" type="date" value={st} onChange={(e) => setSt(e.target.value)} /></div>
    <EksikSatiri eylem="Belge talebi gönderilemez" eksik={[!l.trim() && 'İstenen Belgeler', !st && 'Son Tarih'].filter((x): x is string => Boolean(x))} /><div className="dugmeler"><button className="btn2 birincil" disabled={!l.trim() || !st} onClick={() => void yap(() => istek(`/dosya/${id}/belge-talebi`, { belgeler: l.split(','), sonTarih: st }), 'Belge talebi yat sahibine gönderildi.').then(() => setL(''))}>Yat Sahibine Gönder</button>
      <button className="btn2 ertele cerceve" disabled={!st} title={st ? undefined : "Önce Belgelerin İletilmesi İçin Son Tarih alanını doldurunuz."} onClick={() => void yap(() => istek(`/dosya/${id}/belge-talebi`, { eksikler: true, sonTarih: st }), 'Eksik belgeler yat sahibinden istendi.')}>Eksik Belgeleri İste</button>{/* YG-1439 */}
      <button className="btn2 hayir cerceve" onClick={() => void yap(() => istek(`/dosya/${id}/belge-talebi`, { ulasilamadi: true }), 'Ulaşılamama bildirimi gönderildi.')}>Ulaşılamadı Bildir</button></div>
  </Blok>;
}

function YenidenAc({ id, yap }: { id: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> }) {
  const [tur, setTur] = useState(''); const [g, setG] = useState('');
  return <Blok baslik="Yeniden Açma Talebi">
    <label htmlFor="ya-t">Gerekçe Türü</label><select required id="ya-t" value={tur} onChange={(e) => setTur(e.target.value)}><option value="">Seçiniz</option>{['Yeni Bilgi', 'Hata', 'Müşteri Bildirimi'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="ya-g">Yeniden Açma Gerekçesi</label><textarea required id="ya-g" value={g} onChange={(e) => setG(e.target.value)} />
    <OnayaGonder rol="Operasyon Müdürü" className="btn2" disabled={!tur || !g.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/yeniden-ac`, { tur, gerekce: g }), 'Yeniden açma talebi Operasyon Müdürü onayına gönderildi.')}>Onaya Gönder</OnayaGonder>
  </Blok>;
}

/** Karar 114 (CEO 01.01.2027): keşif yapılmadan teklif gerekiyorsa Operasyon Müdürü ya da Teknik Müdür gerekçeyle tek tıkla izin verir; yetkisiz kişi düğmeyi görmez. */
/** KŞF-Z1 (CEO 02.01.2027, karar 117): dosyada keşif firması (açık keşif iş emri) yoksa aynı ekranda tek alanla firma seçilir; öneri (ilk aday) dolu gelir, teklif isteği o firmaya gider. */
function KesifsizTeklifIzni({ id, yetkili, firmaGerekir, bitti }: { id: string; yetkili: boolean; firmaGerekir: boolean; bitti: () => void }) {
  const [g, setG] = useState(''); const [h, setH] = useState(''); const [m, setM] = useState('');
  const [firmalar, setFirmalar] = useState<{ kimlik: string; ticari_unvan: string; branslar: string[] }[]>([]); const [firma, setFirma] = useState('');
  useEffect(() => { if (!yetkili || !firmaGerekir) return; void istek<{ firmalar: { kimlik: string; ticari_unvan: string; branslar: string[] }[] }>(`/dosya/${id}/kesif-adaylari`).then((x) => { setFirmalar(x.firmalar); setFirma((f) => f || (x.firmalar[0]?.kimlik ?? '')); }).catch(() => setFirmalar([])); }, [id, yetkili, firmaGerekir]);
  if (!yetkili) return <p className="not">Keşifsiz teklif için Operasyon Müdürü ya da Teknik Müdür izin verebilir.</p>;
  const eksik = [g.trim().length < 5 && 'Gerekçe', firmaGerekir && !firma && 'Teklif İstenecek Firma'].filter((x): x is string => Boolean(x));
  return <div className="form-kutu kesifsiz-izin">
    {firmaGerekir && <><label htmlFor="ksf-f">Teklif İstenecek Firma <SoruIpucu metin="Dosyada keşif firması bulunmadığından teklif isteği seçtiğiniz firmaya gider. Program yatın bulunduğu bölgeye ve hasarın branşına en uygun firmayı önerdi; gerekirse değiştiriniz." etiket="Teklif İstenecek Firma" /></label><select id="ksf-f" required value={firma} onChange={(e) => setFirma(e.target.value)}><option value="">Seçiniz</option>{firmalar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ticari_unvan}{x.branslar.length ? ` · ${x.branslar.join(', ')}` : ''}</option>)}</select></>}
    <label htmlFor="ksf-g">Gerekçe</label><textarea id="ksf-g" className="metin-alani" required placeholder="Örnek: Yat yurt dışında; yerinde keşif yapılamıyor, fotoğraf ve ekspertiz raporuyla teklif hazırlanacak." value={g} onChange={(e) => setG(e.target.value)} />
    <EksikSatiri eylem="İzin verilemez" eksik={eksik} /><div className="dugmeler"><button type="button" className="btn2 evet" disabled={eksik.length > 0} onClick={() => { setH(''); void istek<{ asamaEngeli: string | null }>(`/dosya/${id}/kesifsiz-teklif-izni`, { gerekce: g.trim(), ...(firmaGerekir ? { firma } : {}) }).then((r) => { setM(`${r.asamaEngeli ? `İzin kaydedildi. Teklif aşamasına geçmek için: ${r.asamaEngeli}` : 'İzin kaydedildi; teklif aşaması açıldı.'}${firmaGerekir ? ' Teklif isteği seçilen firmaya gönderildi.' : ''}`); setG(''); bitti(); }).catch((x) => setH((x as Error).message)); }}>Keşifsiz Teklife İzin Ver</button></div>
    {h && <DurumSatiri tur="engel" bas="İzin verilemedi">{h}</DurumSatiri>}{m && <p className="not" role="status">{m}</p>}
  </div>;
}

export function AramaSonucu({ q, ac }: { q: string; ac: (id: string) => void }) {
  const [r, setR] = useState<{ kimlik: string; dosya_no: string; yat_adi: string; statu: string; oncelik: string; ana_kimlik: string | null; ana_no: string | null }[] | null>(null); const [hata, setHata] = useState('');
  const [fl, setFl] = useState<{ kimlik: string; sicil_no: string; ticari_unvan: string; kayit_rolu: string; ag_statusu: string }[]>([]); const [yetkisiz, setYetkisiz] = useState(false);
  useEffect(() => { setR(null); void istek<{ dosyalar: NonNullable<typeof r>; firmalar?: typeof fl; yetkisizKayit?: boolean }>(`/ara?q=${encodeURIComponent(q)}`).then((x) => { setR(x.dosyalar); setFl(x.firmalar ?? []); setYetkisiz(Boolean(x.yetkisizKayit)); const tam = x.dosyalar.filter((d) => d.dosya_no === q.trim()); if (tam.length === 1) ac(tam[0]!.kimlik); /* CEO 15.12.2026: tam dosya numarasıyla gelince dosya doğrudan açılır */ }).catch((e) => setHata(e.message)); }, [q]);
  return (
    <>
      <h1>Arama: {q}</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {/* KRT-2 (CEO 24.12.2026): dosya kayıtlı ama görme yetkisi yoksa "Sonuç bulunamadı" yerine yönlendirme */}
      {r && r.length === 0 && (yetkisiz ? <Bos m="Bu dosya numarası kayıtlı, ancak dosyayı görme yetkiniz yok." adim="Dosyada görev almanız gerekiyorsa Operasyon Müdürüne başvurunuz." /> : <Bos m="Sonuç bulunamadı." adim="Aramayı dosya numarası, yat adı veya kişi adıyla yeniden deneyiniz." />)}
      {r && r.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya No</th><th>Durum</th><th className="sut-dar" /></tr></thead><tbody>{r.map((d) => <tr key={d.kimlik}><td data-ad="Dosya No">{dosyaEt(d.dosya_no, d.yat_adi)}{d.ana_no ? ` → ${d.ana_no}` : ''}</td><td data-ad="Durum"><Oncelik o={d.oncelik} /> {d.statu}</td><td data-ad="İşlem" className="sut-dar sag-hiza"><button className="btn2 kucuk birincil" onClick={() => ac(d.ana_kimlik ?? d.kimlik)}>Aç</button></td></tr>)}</tbody></STablo></div>}
      {fl.length > 0 && <><Bolum b="Firmalar" /><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sicil No</th><th>Ticari Unvan</th><th>Kayıt Rolü</th><th className="sut-dar">Ağ Statüsü</th></tr></thead>
        <tbody>{fl.map((x) => <tr key={x.kimlik}><td data-ad="Sicil No" className="sut-dar"><b>{x.sicil_no}</b></td><td data-ad="Ticari Unvan">{x.ticari_unvan}</td><td data-ad="Kayıt Rolü">{x.kayit_rolu}</td><td data-ad="Ağ Statüsü" className="sut-dar"><em className={`rozet ${durumRenk(x.ag_statusu)}`}>{x.ag_statusu}</em></td></tr>)}</tbody></STablo></div></>}
    </>
  );
}

/** YG-611, YG-1166: alıcısı ve süresi belli bağlantı; varsayılan 7 gün. */
/** BLS-2: belge işlem simgeleri (göz: ön izleme, paylaş: üç düğüm). */
function GozSimge() { return <svg className="bk-simge" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="3.2" fill="currentColor" /></svg>; }
function PaylasSimge() { return <svg className="bk-simge" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3" fill="currentColor" /><circle cx="6" cy="12" r="3" fill="currentColor" /><circle cx="18" cy="19" r="3" fill="currentColor" /><path d="M8.6 10.6l6.8-4M8.6 13.4l6.8 4" stroke="currentColor" strokeWidth="2" /></svg>; }

function Paylas({ belge, no }: { belge: string; no?: number }) {
  const [ac, setAc] = useState(false); const [f, setF] = useState({ alici: '', gun: 7 }); const [m, setM] = useState('');
  if (!ac) return <button type="button" className="bk-dugme bk-paylas" title="Belgeyi seçtiğiniz kişiyle paylaşır" onClick={() => setAc(true)}><PaylasSimge /><span>Paylaş</span></button>; // BLS-2
  return <span className="ozet bk-tam"><label htmlFor={`p-a-${belge}`}>Alıcı E-posta</label><input required id={`p-a-${belge}`} value={f.alici} onChange={(e) => setF({ ...f, alici: e.target.value })} /><label htmlFor={`p-g-${belge}`}>Süre (Gün, En Çok 30)</label><input id={`p-g-${belge}`} type="number" min={1} max={30} value={f.gun} onChange={(e) => setF({ ...f, gun: Number(e.target.value) })} /><button className="btn2 kucuk" disabled={!f.alici.trim()} onClick={() => void istek<{ baglanti?: string }>(`/belge/${belge}/surum/${no}/paylas`, f).then((r) => setM(r.baglanti ? `Bağlantı: ${r.baglanti}` : 'Paylaşım sigorta teyidine gönderildi.')).catch((e) => setM(e.message))}>Bağlantı Oluştur</button>{m && <span className="not" role="status">{m}</span>}</span>;
}

/** YG-1439: istenecek belgeler sistemce listelenir; eksik zorunlu belge sarı görünür. */
function BelgeListesi({ dosya }: { dosya: string }) {
  const [l, setL] = useState<{ belge: string; grup: string; zorunlu: boolean; durum: string }[]>([]);
  useEffect(() => { void istek<typeof l>(`/dosya/${dosya}/belge-listesi`).then(setL).catch(() => setL([])); }, [dosya]);
  if (!l.length) return null;
  return <Blok baslik="İstenecek Belgeler"><div className="tablo"><STablo className="kartli"><thead><tr><th>Grup</th><th>Belge</th><th className="sut-dar">Durum</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.belge}><td data-ad="Grup"><b>{x.grup}</b></td><td data-ad="Belge">{x.belge}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div></Blok>;
}

/** YG-051, YG-052: Saha Koordinatörü talebi ve geri çekme Teknik Müdür onayına; ret halinde T&O Direktörüne taşınır. */
function SahaTalebi({ dosya, atar }: { dosya: string; atar: boolean }) {
  const [tur, setTur] = useState('Atama'); const [ger, setGer] = useState(''); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  // SDL Bölüm 4.2: atama yetkisi olan kişi talep göndermez, Saha Koordinatörünü doğrudan seçip atar (tek adım).
  const dogrudan = atar && tur === 'Atama'; const [kisi, setKisi] = useState(''); const [adaylar, setAdaylar] = useState<{ kimlik: string; ad_soyad: string; oran: number | null }[]>([]);
  useEffect(() => { if (!dogrudan) return; void istek<typeof adaylar>(`/dosya/${dosya}/ekip-oneri?rol=${encodeURIComponent('Saha Koordinatörü')}`).then((l) => { setAdaylar(l); setKisi((k) => k || (l.find((a) => a.oran === null || a.oran < 100)?.kimlik ?? '')); }).catch(() => setAdaylar([])); }, [dosya, dogrudan]);
  const yap = async (u: string, g: Record<string, unknown>, m: string) => { setHata(''); setNot(''); try { await istek(u, g); setNot(m); setGer(''); } catch (x) { setHata((x as Error).message); } };
  return (
    <Blok baslik="Saha Koordinatörü Talebi">
      {hata && <div className="hata" role="alert">{hata}</div>}{not && <DurumSatiri tur="tamam" bas={not} />}
      <label htmlFor="ss-t">Talep Türü</label><select id="ss-t" value={tur} onChange={(e) => setTur(e.target.value)}><option value="Atama">Saha Koordinatörü Ataması</option><option value="Geri Çekme">Geri Çekme</option></select>
      <label htmlFor="ss-g">{tur === 'Atama' ? 'Gerekçe' : 'Devir Notu'}</label><input id="ss-g" value={ger} onChange={(e) => setGer(e.target.value)} />
      {dogrudan && <><label htmlFor="ss-k">Saha Koordinatörü</label><select id="ss-k" value={kisi} onChange={(e) => setKisi(e.target.value)}><option value="">Seçiniz</option>{adaylar.map((a) => <option key={a.kimlik} value={a.kimlik} disabled={a.oran !== null && a.oran >= 100}>{a.ad_soyad}{a.oran !== null ? ` · Kapasite %${a.oran}` : ''}</option>)}</select></>}
      {dogrudan && <EksikSatiri eylem="Atama yapılamaz" eksik={[!kisi && 'Saha Koordinatörü'].filter((x): x is string => Boolean(x))} />}{/* BTN-3 */}
      {dogrudan ? <button className="btn2 birincil" disabled={!kisi} onClick={() => void yap(`/dosya/${dosya}/saha-sorumlusu-talebi`, { tur, gerekce: ger, kullanici: kisi }, 'Saha Koordinatörü atandı.')}>Saha Koordinatörünü Ata</button>
        : <button className="btn2 birincil" onClick={() => void yap(`/dosya/${dosya}/saha-sorumlusu-talebi`, { tur, gerekce: ger }, 'Talep Teknik Müdür kararına gönderildi.')}>Teknik Müdüre Gönder</button>}
      {!dogrudan && <button className="btn2 ertele" onClick={() => void yap(`/dosya/${dosya}/saha-sorumlusu-talebi/direktor`, { gerekce: ger }, 'Talep Teknik ve Operasyon Direktörü kararına taşındı.')}>Reddedilen Talebi Direktöre Taşı</button>}
    </Blok>
  );
}

/** YG-073: teslim, teknik, mali, kurumsal kapanış ve garanti takibi ayrı satırlarda. */
function KapanisAsamalari({ dosya }: { dosya: string }) {
  const [l, setL] = useState<{ asama: string; durum: string; kosul: string }[]>([]);
  useEffect(() => { const yk = () => void istek<typeof l>(`/dosya/${dosya}/kapanis-asamalari`).then(setL).catch(() => setL([])); yk();
    const f = (e: Event) => { if ((e as CustomEvent<string>).detail === dosya) yk(); }; window.addEventListener('dosya-ticari-degisti', f); return () => window.removeEventListener('dosya-ticari-degisti', f); }, [dosya]); // U4-Y06 (K40)
  if (!l.length) return null;
  return <Blok baslik="Kapanış Aşamaları"><div className="tablo"><STablo className="kartli"><thead><tr><th>Aşama</th><th className="sut-dar">Durum</th><th>Koşul</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.asama}><td data-ad="Aşama"><b>{x.asama}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Koşul">{x.kosul}</td></tr>)}</tbody></STablo></div></Blok>;
}

/** YG-895: onay beklerken tesisin fiilî bekleme ve muhafaza gideri; günlük kalem ve haftalık özet (LGM bekleme ücreti yok). */
function BeklemeMuhafaza({ dosya }: { dosya: string }) {
  type K = { kimlik: string; tesis: string; teklif_no: string; surum_no: number; gunluk_eur: string; baslangic: string; bitis: string | null; gun: number; toplam: string; haftalar: { hafta: string; gun: number; toplam: string }[] };
  const [v, setV] = useState<{ kayitlar: K[]; girer: boolean; teklif: { kimlik: string; teklif_no: string; surum_no: number } | null; tesisler: { kimlik: string; ticari_unvan: string }[] } | null>(null);
  const [f, setF] = useState({ tesis: '', gunlukEur: '' }); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>(`/dosya/${dosya}/bekleme-muhafaza`).then(setV).catch(() => setV(null));
  useEffect(yk, [dosya]);
  if (!v || (!v.kayitlar.length && !(v.girer && v.teklif && v.tesisler.length))) return null;
  const eur = (x: string | number) => `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;
  const t = (x: string) => gunBicim(x);
  return <Blok baslik="Bekleme ve Muhafaza (Tesis Gideri)">{m && <div className="not" role="status">{m}</div>}
    {v.kayitlar.map((x) => <div key={x.kimlik} className="ozet"><div>{x.tesis} · {x.teklif_no}-{x.surum_no} · Günlük {eur(x.gunluk_eur)} · Başlangıç: {t(x.baslangic)}{x.bitis ? ` · Bitiş: ${t(x.bitis)}` : ' · Sürüyor'} · {x.gun} gün · Toplam {eur(x.toplam)}</div>
      {x.haftalar.map((h) => <div key={h.hafta} className="not">Hafta {h.hafta.split('-').reverse().join('.')}: {h.gun} gün · {eur(h.toplam)}</div>)}</div>)}
    {v.girer && v.teklif && !v.kayitlar.some((x) => !x.bitis) && v.tesisler.length > 0 && <>
      <div className="yan"><label htmlFor="bm-t">Tesis</label><select required id="bm-t" value={f.tesis} onChange={(e) => setF({ ...f, tesis: e.target.value })}><option value="">Seçiniz</option>{v.tesisler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ticari_unvan}</option>)}</select>
      <label htmlFor="bm-g">Günlük Fiilî Gider (EUR, Tesis Tarifesinden)</label><input id="bm-g" inputMode="decimal" value={f.gunlukEur} onChange={(e) => setF({ ...f, gunlukEur: e.target.value })} /></div>
      <div className="dugmeler"><button className="btn2 kucuk" disabled={!f.tesis || !(sayiOku(f.gunlukEur) > 0)} onClick={() => void istek(`/dosya/${dosya}/bekleme-muhafaza`, { tesis: f.tesis, gunlukEur: sayiOku(f.gunlukEur, false) }).then(() => { setM('Kayıt açıldı; günlük kalemler teklifin iletildiği günden işlenir.'); setF({ tesis: '', gunlukEur: '' }); yk(); }).catch((e) => setM(e.message))}>Kaydet ({v.teklif.teklif_no}-{v.teklif.surum_no})</button></div></>}
  </Blok>;
}

/** YG-1408: dosyaya bağlı toplantı kararları ve görev durumu. */
function ToplantiKararlari({ dosya }: { dosya: string }) {
  const [l, setL] = useState<{ metin: string; hedef: string; sorumlu: string; tpl_kod: string; konu: string; gorev_durumu: string | null }[]>([]);
  useEffect(() => { void istek<typeof l>(`/dosya/${dosya}/toplanti-kararlari`).then(setL).catch(() => setL([])); }, [dosya]);
  if (!l.length) return null;
  return <><Bolum b="Toplantı Kararları" /><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Toplantı</th><th>Konu</th><th>Karar</th><th>Sorumlu</th><th className="sut-dar">Hedef</th><th className="sut-dar">Görev</th></tr></thead>
    <tbody>{l.map((k, n) => <tr key={n}><td className="sut-dar">{k.tpl_kod}</td><td>{k.konu}</td><td>{k.metin}</td><td>{k.sorumlu}</td><td className="sut-dar">{k.hedef.split('-').reverse().join('.')}</td><td className="sut-dar">{k.gorev_durumu ? <em className={`rozet ${durumRenk(k.gorev_durumu)}`}>{k.gorev_durumu}</em> : '—'}</td></tr>)}</tbody></STablo></div></>;
}

/** YG-017: ihbar kaydında ilk fotoğraflar (kaynak kanalıyla, en çok 5); dosya açılınca dosyaya geçer. */
function IhbarFotograflari({ talep }: { talep: string }) {
  const [l, setL] = useState<{ kimlik: string; ad: string }[]>([]); const [kanal, setKanal] = useState('WhatsApp'); const [m, setM] = useState('');
  // KAN-1 (CEO 30.12.2026): kanal resmî listeden (LST_BELGE_KAYNAK_KANALI); yalnız elle seçilen kanallar (WhatsApp, E-posta, Elden) ve Diğer; Diğer'de kanal adı zorunlu.
  const [kanallar, setKanallar] = useState<string[]>(['WhatsApp', 'E-posta', 'Elden', 'Diğer']); const [kanalDiger, setKanalDiger] = useState('');
  useEffect(() => { void istek<{ deger: string }[]>('/deger-listesi/LST_BELGE_KAYNAK_KANALI').then((x) => { const l = x.map((y) => y.deger).filter((y) => !['Firma Portalı', 'Sistem'].includes(y)); if (l.length) setKanallar(l); }).catch(() => {}); }, []);
  const yk = () => istek<{ kimlik: string; ad: string }[]>(`/belge?bagTuru=Talep&bagKimligi=${talep}`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [talep]);
  const yukle = async (f: File) => {
    setM('');
    if (kanal === 'Diğer' && !kanalDiger.trim()) { const h = 'Diğer seçildiğinde kanalın adını yazınız (Diğer Kanal).'; setM(h); throw new Error(h); }
    const q = new URLSearchParams({ ad: f.name, tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: talep, kaynak: kanal, dosya: f.name, ...(kanal === 'Diğer' ? { kanalDiger: kanalDiger.trim() } : {}) });
    const r = await belgeGonder(q, f);
    const j = (await r.json().catch(() => ({}))) as { hata?: string; belge?: string };
    if (!r.ok) { const h = r.status === 409 ? 'Bu fotoğraf zaten eklendi.' : (j.hata ?? 'Fotoğraf eklenemedi.'); setM(h); throw new Error(h); }
    await yk(); return j.belge ?? null;
  };
  return <Blok baslik="İlk Fotoğraflar" numarasiz>{m && <div className="hata" role="alert">{m}</div>}
    {/* IHB-2 (CEO 24.12.2026): eklenen fotoğraflar sayaçlı kutucukta; kanal ve dosya seçimi yan yana. */}
    {/* FOT-2 (CEO 30.12.2026): eklenen fotoğraflar küçük resim ızgarasında; kanal seçimi başlık satırında. Bu ekrandan fotoğraf çıkarılmaz. */}
    <FotografListesi id="if-f" azami={5} degerler={l.map((x) => x.kimlik)} kaldirilabilir={false} degis={() => void yk()} yukle={async (f) => { const k = await yukle(f); if (!k) throw new Error(m || 'Fotoğraf eklenemedi.'); return k; }}
      ustEk={l.length < 5 ? <><label htmlFor="if-k">Fotoğrafın Geldiği Kanal</label><select id="if-k" value={kanal} onChange={(e) => setKanal(e.target.value)}>{kanallar.map((x) => <option key={x}>{x}</option>)}</select>{kanal === 'Diğer' && <><label htmlFor="if-kd">Diğer Kanal</label><input id="if-kd" required placeholder="Örnek: Telegram" value={kanalDiger} onChange={(e) => setKanalDiger(e.target.value)} /></>}</> : undefined} /></Blok>;{/* FOT-1: çoklu seçim */}
}

/** MT-3 (CEO 14.12.2026): acil kayıtta "Diğer / Bilinmiyor" seçilen dosyada Dosya Sorumlusu müşteri türünü belirler; belirlenene kadar teklif hazırlanamaz. */
/** DNT12-K2 (CEO 22.12.2026): Hukuk, Risk ve Uyum Direktörü temsilcinin adını, e-postasını ve dosyaya yüklenmiş mirasçılık belgesini kaydeder; vefat askısı kalkar, kutu kapanır. */
function VefatTemsilci({ id, belgeler, tamam }: { id: string; belgeler: Belge[]; tamam: (m: string) => unknown }) {
  const [t, setT] = useState(''); const [e, setE] = useState(''); const [b, setB] = useState(''); const [m, setM] = useState('');
  const kaydet = () => { setM(''); void istek(`/dosya/${id}/vefat-temsilci`, { temsilci: t.trim(), eposta: e.trim(), belge: b }).then(() => tamam('Temsilci kaydedildi; vefat askısı kalktı ve işlemler yeniden başladı.')).catch((x: Error) => setM(x.message)); };
  return <div id="vt-k" className="form-kutu"><Bolum b="Vefat Temsilcisi Kaydı" />
    <Aciklama>Mirasçılık belgesini dosyaya yükleyin, temsilcinin adını ve e-postasını yazıp Kaydet deyin; işlemler yeniden başlar ve bekletilen bilgilendirme Dosya Sorumlusunca gönderilebilir.</Aciklama>
    {belgeler.length === 0 ? <Bos m="Dosyaya yüklenmiş belge bulunmamaktadır." adim="Mirasçılık belgesini aşağıdaki Belgeler bölümünde Belge Yükle alanından yükleyiniz; belge burada seçilebilir olur." /> : <>
      <div className="form-iki"><div><label htmlFor="vt-t">Temsilci (Ad Soyad)</label><input required id="vt-t" value={t} onChange={(x) => setT(x.target.value)} /></div>
        <div><label htmlFor="vt-e">E-posta</label><input required id="vt-e" type="email" value={e} onChange={(x) => setE(x.target.value)} /></div></div>
      <label htmlFor="vt-b">Mirasçılık Belgesi</label><select required id="vt-b" value={b} onChange={(x) => setB(x.target.value)}><option value="">Seçiniz</option>{belgeler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select>
      {m && <div className="hata" role="alert">{m}</div>}
      <button type="button" className="btn2 kucuk evet" disabled={!t.trim() || !e.trim() || !b} onClick={kaydet}>Kaydet</button></>}
  </div>;
}

function MusteriTuruBelirle({ id, aciklama, yenile }: { id: string; aciklama: string | null; yenile: () => unknown }) {
  const [t, setT] = useState(''); const [m, setM] = useState('');
  return <div id="mt-b" className="uyari">
    <b>Müşteri Türünü Belirle</b>{aciklama && <div>Acil kayıttaki açıklama: {aciklama}</div>}
    <div>Fiyat teklifi müşteri türü belirlenince hazırlanabilir. Sigorta Şirketi seçilirse dosya sigorta bağlantılı olur.</div>
    <div className="yan"><label htmlFor="mt-s">Müşteri Türü</label><select id="mt-s" value={t} onChange={(e) => setT(e.target.value)}><option value="">Seçiniz</option>{['Bireysel Müşteri', 'Kurumsal Müşteri', 'Sigorta Şirketi'].map((x) => <option key={x}>{x}</option>)}</select></div>
    {m && <div className="hata" role="alert">{m}</div>}
    <button type="button" className="btn2 kucuk evet" disabled={!t} onClick={() => void istek(`/dosya/${id}/musteri-turu`, { tur: t }).then(() => yenile()).catch((e: Error) => setM(e.message))}>Kaydet</button>
  </div>;
}

/**
 * DGV-1 (CEO 24.12.2026): teknik kapanışı bekleten açık doğan görevler. Kaynak işi gerçekleşen görev kendiliğinden kapanır; kalanı kartın sahibi
 * veya Dosya Sorumlusu genel kart karar ucuyla tamamlandı olarak işaretler. Liste boşsa hiçbir şey gösterilmez.
 */
function DoganGorevler({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; ad: string; ozet: string | null; kapatabilir: boolean }[]>([]); const [hata, setHata] = useState('');
  const yukle = () => istek<typeof l>(`/dosya/${id}/dogan-gorevler`).then(setL).catch(() => setL([]));
  useEffect(() => { void yukle(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l.length) return null;
  return <div className="dogan-gorevler">
    <div className="not">Kapanıştan önce tamamlanması gereken görevler:</div>
    {hata && <div className="hata" role="alert">{hata}</div>}
    <ul>{l.map((g) => <li key={g.kimlik}><span><b>{g.ad}</b>{g.ozet && <small>{g.ozet}</small>}</span>
      {g.kapatabilir && <button type="button" className="btn2 kucuk evet" onClick={() => void istek(`/is/${g.kimlik}/karar`, { karar: 'Tamamlandı' }).then(yukle).catch((e) => setHata((e as Error).message))}>Tamamlandı Olarak İşaretle</button>}</li>)}</ul>
  </div>;
}

/** OND-16, OND-17: Dosya Sorumlusu Kısa Teknik Tanımı, Konumu ve Müşteri Türünü gerekçeyle düzenler (teklif onaya gittiyse müşteri türü Operasyon Müdürü onayına gider). */
function OzetDuzenle({ id, musteriTuru, tanim, konum, yenile }: { id: string; musteriTuru: string; tanim: string; konum: string; yenile: () => unknown }) {
  const [ac, setAc] = useState(false); const [f, setF] = useState({ tanim, konum, tur: musteriTuru, gerekce: '' }); const [m, setM] = useState(''); const [h, setH] = useState('');
  // SEC-1 (CEO 30.12.2026): konum yer listesinden (ARM-1 liste kutusu, listede yoksa açık yol); gerekçe türü seçimle, Diğer kısa metin ister. Gerekçe bugünkü gibi metin olarak gider ("Tür: ek açıklama").
  const yerler = useYerAdlari(); const [konumElle, setKonumElle] = useState(false); const [gTur, setGTur] = useState(''); const [gEk, setGEk] = useState('');
  useEffect(() => { if (yerler.length && f.konum.trim() && !yerler.includes(f.konum.trim())) setKonumElle(true); }, [yerler, ac]); // eslint-disable-line react-hooks/exhaustive-deps
  const gerekce = gTur === 'Diğer' ? gEk.trim() : gTur ? (gEk.trim() ? `${gTur}: ${gEk.trim()}` : gTur) : '';
  const gEksik = [!gTur && 'Gerekçe', gTur === 'Diğer' && gEk.trim().length < 5 && 'Gerekçe açıklaması (en az 5 karakter)'].filter((x): x is string => Boolean(x));
  if (!ac) return <div className="dugmeler"><button type="button" className="btn2 kucuk birincil" onClick={() => { setF({ tanim, konum, tur: musteriTuru, gerekce: '' }); setGTur(''); setGEk(''); setAc(true); }}>Dosya Bilgisini Düzenle</button></div>;
  const kaydet = async () => {
    setH(''); setM('');
    try {
      const l: string[] = [];
      if (f.tanim.trim() !== tanim || f.konum.trim() !== konum) { await istek(`/dosya/${id}/ozet-bilgi`, { ...(f.tanim.trim() !== tanim ? { tanim: f.tanim } : {}), ...(f.konum.trim() !== konum ? { konum: f.konum } : {}), gerekce }); l.push('Dosya bilgisi güncellendi.'); }
      if (musteriTuru !== 'Belirlenmedi' && f.tur !== musteriTuru) { const r = await istek<{ durum: string; makam?: string }>(`/dosya/${id}/musteri-turu-degistir`, { tur: f.tur, gerekce }); l.push(r.durum === 'Değiştirildi' ? 'Müşteri türü değiştirildi.' : `Müşteri türü değişikliği ${r.makam} onayına gönderildi.`); }
      setM(l.join(' ') || 'Değişiklik yok.'); setAc(false); await yenile();
    } catch (x) { setH((x as Error).message); }
  };
  return <div className="ozet">{h && <div className="hata" role="alert">{h}</div>}{m && <DurumSatiri tur="tamam" bas={m} />}
    {/* DSB-1 (CEO 31.12.2026): Kısa Teknik Tanım çok satırlı; Konum ve Müşteri Türü yan yana; "Listeye Dön" Konum kutusunun sağ içinde; Gerekçe ve Ek Açıklama aynı satırda;
        eksik bandında ayrı düğme yok, çipe basınca alana gidilir; Kaydet ve Vazgeç sağa yaslı. */}
    <label htmlFor={`od-t-${id}`}>Kısa Teknik Tanım</label><textarea id={`od-t-${id}`} rows={3} value={f.tanim} onChange={(e) => setF({ ...f, tanim: e.target.value })} />
    <div className="form-iki od-satir"><div><label htmlFor={`od-k-${id}`}>Konum</label><ListeKutusu id={`od-k-${id}`} secenekler={yerler} sira={yerEslesme} deger={f.konum} degis={(x) => setF({ ...f, konum: x })} digerEtiket="Listede yok" elle={konumElle} elleDegis={setKonumElle} yerTutucu="Marina, liman veya tesis adını yazıp seçiniz" elleYerTutucu="Yeri yazınız" /></div>
    {musteriTuru !== 'Belirlenmedi' && <div><label htmlFor={`od-m-${id}`}>Müşteri Türü</label><select id={`od-m-${id}`} value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Bireysel Müşteri', 'Kurumsal Müşteri', 'Sigorta Şirketi'].map((x) => <option key={x}>{x}</option>)}</select></div>}</div>
    {musteriTuru !== 'Belirlenmedi' && <>
      {f.tur !== musteriTuru && <Aciklama>Müşteri türü değişince dosya niteliği ve ödeme sorumlusu yeni türe göre kurulur. Teklif onaya gittiyse değişiklik Operasyon Müdürü onayına gider; fatura veya tahsilat kaydı varsa değiştirilemez.</Aciklama>}</>}
    <div className="iki-tarih"><div><label htmlFor={`od-g-${id}`}>Gerekçe</label><select id={`od-g-${id}`} required value={gTur} onChange={(e) => setGTur(e.target.value)}><option value="">Seçiniz</option>{['Yanlış girilmiş', 'Yeni bilgi geldi', 'Yat sahibi bildirdi', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select></div>
      <div><label htmlFor={`od-ge-${id}`}>{gTur === 'Diğer' ? 'Gerekçe Açıklaması' : <>Ek Açıklama <span className="istege-bagli">(İsteğe Bağlı)</span></>}</label><input id={`od-ge-${id}`} value={gEk} onChange={(e) => setGEk(e.target.value)} /></div></div>
    <EksikSatiri cipGit eksik={gEksik} eylem="Dosya bilgisi kaydedilemez" alanlar={gEksik.map((a) => ({ ad: a, id: a === 'Gerekçe' ? `od-g-${id}` : `od-ge-${id}`, dolu: false }))} />
    <div className="dugmeler sag"><button className="btn2 kucuk birincil" disabled={gEksik.length > 0} onClick={() => void kaydet()}>Kaydet</button><button type="button" className="btn2 kucuk" onClick={() => setAc(false)}>Vazgeç</button></div></div>;
}

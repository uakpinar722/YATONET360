/**
 * EKS-1 (CEO 19.12.2026, ekran sadeliği hayati kuralı): LGM iç rollerinin sol menüsü yalnız rolün asıl işinden oluşur.
 * Hedef: saha ve uygulama en çok 5, uzman en çok 8, direktör en çok 10, CEO ve Genel Müdür Yardımcısı onay odaklı 6 öğe.
 *
 * Her sayfanın iki kuralı vardır:
 * - erisim: sayfayı kim açabilir. Bölümlerinin API'de açık olduğu rollerin birleşimidir (MOD-1); bir bölümün rol kuralı değişirse
 *   bu liste de güncellenir (değişiklik yayılımı). Asıl yetki denetimi her uç noktada sunucudadır (YG-988).
 * - ana: sayfa kimin sol menüsünde durur. Erişimi olup sol menüde olmayan sayfa kaybolmaz; İdari Talebim sayfasının başındaki
 *   "Diğer Sayfalarım" kutusuna taşınır (hiçbir işlev silinmez, yalnız yeri değişir).
 * Sistem Ayarları, Yönetim ve Raporlar ve Duyuru Yayımla yalnız bir bölümünde yazma veya okuma yetkisi olan rollere açıktır (EKS-1).
 * EKS12-T2 (CEO 20.12.2026): Dosyalar, dosya işi olmayan altı rolde (DOSYASIZ) sol menüde değil İdari Talebim altındadır; kişinin etkin
 *   rollerinden (asıl, ikiz görev, vekâlet) biri dosya işi yapıyorsa Dosyalar sol menüde kalır.
 * EKS12-T3 (CEO 20.12.2026): İşlem ve Form Kataloğu ile Veri ve Durum Sözlüğü tüm LGM rollerine salt okunur "Kataloglar ve Sözlükler" sayfasında açıktır
 *   (14.12.2026 "kataloglar herkese açık" kararı; mevcut okuma uç noktaları, düzenleme denetimi sunucuda).
 * EKS-4 (CEO 19.12.2026): Teklif Performansı ile Teklif Statü Geçişleri tek sayfadır (teklifperf); eski teklifgecis bağlantısı aynı sayfayı açar.
 * Nöbet ile Acil tek sayfadır; Erişim Talebi, Vekâlet, Toplantılar, Periyodik İşler, Eğitim ve Akademi ve Simülasyon İdari Talebim altındadır.
 * EKS-6 (CEO 19.12.2026): Muhasebe ve Finans Uzmanı tek ekranda çalışır; Bugün dört sekmeli ekrandır (Bugün, Teklif ve Proforma, Ödeme Hazırlığı, Tahsilat ve Mutabakat;
 *   MuhasebeFinans.tsx). Çözüm Ortağı ve Tedarikçi Ödemeleri sayfası Ödeme Hazırlığı sekmesine taşındı (ayrı menü öğesi yok, eski bağlantı sekmeyi açar).
 *   MF Uzmanının sol menüsü Bugün, Dosyalar, Nöbet ve Acil; Göstergeler ve Bütçe, Sistem Ayarları ve Teklif Performansı İdari Talebim altında (Diğer Sayfalarım).
 *   Kişinin başka etkin rolü varsa o rolün öğeleri menüde kalır (etkin rollerin birleşimi, EKS12-T2).
 */

export interface MenuOgesi { s: string; ad: string; ik: string }
type Rol = { rol_adi: string; kademe?: string; atama_turu?: string };
export interface MenuGirdisi { roller: Rol[]; izinler: string[]; vekaletRolleri?: string[] }

const CEO = 'CEO', GMY = 'Genel Müdür Yardımcısı', ASISTAN = 'CEO Asistanı';
const TID = 'Ticari İşler Direktörü', SPI = 'Strateji ve Paydaş İlişkileri Direktörü', HRU = 'Hukuk, Risk ve Uyum Direktörü', TOD = 'Teknik ve Operasyon Direktörü';
const OPM = 'Operasyon Müdürü', TM = 'Teknik Müdür';
const BIU = 'Bilgi İşlem Uzmanı', HUU = 'Hukuk ve Uyum Uzmanı', RU = 'Risk Uzmanı', IKU = 'İnsan Kaynakları Uzmanı', IIU = 'İdari İşler Uzmanı', KU = 'Kalite Uzmanı';
const MFU = 'Muhasebe ve Finans Uzmanı', MPG = 'Müşteri ve Paydaş Gelişim Uzmanı', PYU = 'Paydaş Yönetimi Uzmanı', TDU = 'Tedarik Uzmanı', DS = 'Dosya Sorumlusu', SK = 'Saha Koordinatörü';

/** MOD-1 (CEO 14.12.2026): konu sayfalarına erişim; o sayfadaki bölümlerin API'de açık olduğu rollerin birleşimi. Bölümler yetkisiz rolde kendini gizler. */
export const KONU_ROLLERI = {
  mali: [CEO, GMY, TID, MFU, SPI, BIU, HRU, TOD, IKU, PYU],
  bt: [BIU, TID, CEO, GMY, HRU, MFU, RU, SPI],
  hukuk: [HRU, HUU, RU, CEO, GMY, TID, SPI, TOD, MPG, OPM, TM, PYU, TDU, IIU],
  ik: [IKU, RU, TID, CEO, GMY, IIU, SPI, HRU, TOD], // ROL-1: ikiz görev atamalarını direktörler de görür
  paydas: [MPG, PYU, SPI, GMY, CEO, HRU, OPM, DS],
  // EKS-1: Sistem Ayarları yalnız bir bölümünde yazma yetkisi olan rollere açıktır (şirket bilgisi alanı, banka hesabı, parametre önerisi,
  // onay yetkisi, kartela, katalog, yetki matrisi, arayüz metni, bölge katsayısı, görev eşiği, form kataloğu, şablon, durum sözlüğü, tatil takvimi).
  ayarlar: [CEO, GMY, TID, SPI, HRU, TOD, OPM, TM, BIU, HUU, RU, IKU, IIU, KU, MFU, MPG, PYU, DS],
  // EKS-1: Yönetim ve Raporlar yalnız herkese açık üç bölüm (haritalar, sahiplik) dışında en az bir bölümü okuyabilen rollere açıktır.
  yonetim: [CEO, ASISTAN, GMY, TID, SPI, HRU, TOD, OPM, TM, MFU, BIU, KU, PYU, MPG, DS, TDU],
  kvkk: [HRU, HUU, BIU, GMY, CEO, MFU, TID, OPM, TM],
  tahsilat: [TID, GMY, CEO],
  teklif: [CEO, GMY, TID, MFU, TOD, OPM],
  eskalasyon: [CEO, GMY, TOD, OPM],
  sozsure: [MPG, TID],
} as const;
/** YG-560, YG-561: duyuruyu Müdür ve üstü kademe yayımlar; SNR-K1 (CEO 21.12.2026): Uzman taslağı hazırlar ve bağlı olduğu Direktörün onayına gönderir; sunucu kuralıyla aynı. */
const DUYURU_KADEME = ['CEO', 'Genel Müdür Yardımcısı', 'Direktör', 'Müdür', 'Uzman'];

type Ana = readonly string[] | 'hepsi' | ((adlar: string[]) => boolean);
/** EKS12-T2: dosya işi olmayan roller; bu rollerin dışında bir etkin rolü olan kişide Dosyalar sol menüde kalır. */
export const DOSYASIZ: readonly string[] = [BIU, IKU, IIU, ASISTAN, PYU, HUU];
interface Kural { s: string; ad: string; ik: string; erisim: (g: MenuGirdisi, rolde: (l: readonly string[]) => boolean) => boolean; ana: Ana }
const herkes = () => true;
const liste = (l: readonly string[]) => (_g: MenuGirdisi, rolde: (l: readonly string[]) => boolean) => rolde(l);
const izinli = (iz: string) => (g: MenuGirdisi) => g.izinler.includes(iz);

/** Sayfa kuralları. Sıra yalnız okunurluk içindir; menüde Bugün başta, diğerleri harf sırasıyla görünür (CEO 11.12.2026). */
const KURALLAR: Kural[] = [
  { s: 'ana', ad: 'Bugün', ik: '☀', erisim: herkes, ana: 'hepsi' },
  { s: 'ceodiger', ad: 'Diğer İşlerim', ik: '☰', erisim: (g) => g.roller.some((r) => r.rol_adi === CEO && (!r.atama_turu || r.atama_turu === 'Asıl' || r.atama_turu === 'Olağan')), ana: 'hepsi' }, // CEO 18.12.2026
  { s: 'saha', ad: 'Saha', ik: '⚓', erisim: liste([SK]), ana: 'hepsi' }, // YG-1609 (A23)
  { s: 'dosya', ad: 'Dosyalar', ik: '▣', erisim: herkes, ana: (adlar) => adlar.some((r) => !DOSYASIZ.includes(r)) }, // EKS12-T2
  { s: 'nobet', ad: 'Nöbet ve Acil', ik: '✚', erisim: herkes, ana: 'hepsi' }, // EKS-1: Nöbet ve Acil tek sayfa
  { s: 'atama', ad: 'Atama', ik: '⇢', erisim: (g) => (g.vekaletRolleri ?? []).some((r) => [OPM, TM].includes(r)), ana: 'hepsi' }, // YG-1583, YG-1587: yalnız vekâlette
  { s: 'ticgosterge', ad: 'Göstergeler ve Bütçe', ik: '▤', erisim: liste(KONU_ROLLERI.mali), ana: [CEO, GMY, TID, TOD] }, // YG-1613; EKS-6: MF Uzmanında Diğer Sayfalarım
  { s: 'tickapanis', ad: 'Tahsilat ve Kapanış', ik: '₺', erisim: liste(KONU_ROLLERI.tahsilat), ana: [TID] }, // YG-1613
  { s: 'ayarlar', ad: 'Sistem Ayarları ve Parametreler', ik: '⚙', erisim: liste(KONU_ROLLERI.ayarlar), ana: [TID, TOD, HRU, TM, BIU] }, // EKS-6: MF Uzmanında Diğer Sayfalarım
  { s: 'bt', ad: 'Bilgi Güvenliği ve BT', ik: '⚿', erisim: liste(KONU_ROLLERI.bt), ana: [BIU, TID, SPI] },
  { s: 'hukuk', ad: 'Hukuk, Uyum ve Denetim', ik: '§', erisim: liste(KONU_ROLLERI.hukuk), ana: [HRU, HUU, RU] },
  { s: 'yonetim', ad: 'Yönetim ve Raporlar', ik: '▥', erisim: liste(KONU_ROLLERI.yonetim), ana: [CEO, GMY, ASISTAN, TID, SPI, HRU, TOD, OPM, TM] },
  { s: 'ik', ad: 'İnsan Kaynakları ve İdari İşler', ik: '☺', erisim: liste(KONU_ROLLERI.ik), ana: [IKU, IIU, TID] },
  { s: 'paydas', ad: 'Müşteri ve Paydaş', ik: '◎', erisim: liste(KONU_ROLLERI.paydas), ana: [MPG, PYU, SPI] },
  { s: 'sicil', ad: 'Firma Sicili', ik: '▦', erisim: (g) => izinli('firma.kayit')(g) || izinli('firma.onay')(g), ana: 'hepsi' }, // EKS-9: karar veren Direktör de görür
  { s: 'roller', ad: 'Rol Kataloğu', ik: '▤', erisim: izinli('rol_katalogu.goruntule'), ana: [BIU] },
  { s: 'iz', ad: 'İşlem İzi', ik: '☰', erisim: izinli('denetim_izi.goruntule'), ana: [RU] },
  { s: 'erisimrol', ad: 'Erişim ve Rol', ik: '⚿', erisim: izinli('erisim.uygula'), ana: 'hepsi' },
  { s: 'kurtarma', ad: 'Hesap Kurtarma', ik: '⚿', erisim: izinli('hesap_kurtarma.ac'), ana: 'hepsi' },
  { s: 'kvkk', ad: 'KVKK ve Uyum', ik: '⚖', erisim: liste(KONU_ROLLERI.kvkk), ana: [HRU, HUU] },
  { s: 'ek2', ad: 'Sigortacı Yetkilileri ve Onay Adresleri', ik: '✉', erisim: liste([MPG]), ana: 'hepsi' },
  // EKS-6: Çözüm Ortağı ve Tedarikçi Ödemeleri (tedodeme) yalnız MF Uzmanına açıktı; bölümleri MF ekranının Ödeme Hazırlığı sekmesindedir, menü öğesi yoktur.
  { s: 'teklifperf', ad: 'Teklif Performansı', ik: '▤', erisim: liste(KONU_ROLLERI.teklif), ana: [TID, TOD, OPM] }, // EKS-4: Teklif Statü Geçişleri bu sayfanın bölümü; EKS-6: MF Uzmanında Diğer Sayfalarım
  { s: 'eskalasyon', ad: 'Beklemede Eskalasyonları', ik: '▤', erisim: liste(KONU_ROLLERI.eskalasyon), ana: [GMY, TOD, OPM] },
  { s: 'sozsure', ad: 'Sözleşme Şartları', ik: '⏱', erisim: liste(KONU_ROLLERI.sozsure), ana: [MPG] },
  { s: 'karnepar', ad: 'Karne Parametreleri', ik: '⚙', erisim: liste([TOD]), ana: 'hepsi' },
  // EKS-1: kişinin kendi idari işleri; sol menüde değil, İdari Talebim altında.
  { s: 'erisim', ad: 'Erişim Talebi', ik: '＋', erisim: herkes, ana: [] },
  { s: 'vekalet', ad: 'Vekâlet', ik: '⇄', erisim: herkes, ana: [] },
  { s: 'toplanti', ad: 'Toplantılar', ik: '▦', erisim: herkes, ana: [] },
  { s: 'periyodik', ad: 'Periyodik İşler', ik: '↻', erisim: herkes, ana: [] },
  { s: 'egitim', ad: 'Eğitim ve Akademi', ik: '🎓', erisim: herkes, ana: [] },
  { s: 'simulasyon', ad: 'Simülasyon', ik: '▶', erisim: herkes, ana: [] },
  { s: 'kataloglar', ad: 'Kataloglar ve Sözlükler', ik: '▤', erisim: herkes, ana: [] }, // EKS12-T3: salt okunur
  { s: 'duyuru', ad: 'Duyuru Yayımla', ik: '📣', erisim: (g) => g.roller.some((r) => DUYURU_KADEME.includes(r.kademe ?? '')), ana: [] },
];

/** İdari Talebim altındaki kişisel sayfaların sırası (önce en sık kullanılan). */
const IDARI_SIRA = ['toplanti', 'vekalet', 'erisim', 'periyodik', 'egitim', 'simulasyon', 'kataloglar', 'duyuru'];

/** LGM iç kullanıcısının sol menüsü (ana) ve İdari Talebim altındaki diğer sayfaları (idari). */
export function lgmMenusu(g: MenuGirdisi): { ana: MenuOgesi[]; idari: MenuOgesi[] } {
  const adlar = [...new Set([...g.roller.map((r) => r.rol_adi), ...(g.vekaletRolleri ?? [])])]; // etkin roller: asıl, ikiz görev ve vekâlet
  const rolde = (l: readonly string[]) => adlar.some((r) => l.includes(r));
  const ana: MenuOgesi[] = []; const idari: MenuOgesi[] = [];
  for (const k of KURALLAR) {
    if (!k.erisim(g, rolde)) continue;
    const oge = { s: k.s, ad: k.ad, ik: k.ik };
    (k.ana === 'hepsi' || (typeof k.ana === 'function' ? k.ana(adlar) : rolde(k.ana)) ? ana : idari).push(oge);
  }
  const sira = (s: string) => { const i = IDARI_SIRA.indexOf(s); return i < 0 ? -1 : i; };
  idari.sort((x, z) => sira(x.s) - sira(z.s) || x.ad.localeCompare(z.ad, 'tr')); // rol sayfaları önce (harf sırası), kişisel idari sayfalar sonra
  return { ana, idari };
}

/**
 * DNT14-1 (DNT12-K3, CEO 23.12.2026): rol sayılan vekâletler API'deki ETKIN_ROL_ATAMASI kuralıyla aynıdır: bugün yürürlükte olan vekâlet,
 * yalnız hazırlık vekâleti hariç (YG-1058). Kutu, menü ve bölüm süzmede bu liste kullanılır; kişinin kendi rolleri (ben.roller) ayrı kalır.
 */
export const vekaletRolAdlari = (l?: readonly { rol: string; hazirlik?: boolean }[] | null): string[] => (l ?? []).filter((v) => !v.hazirlik).map((v) => v.rol);

/** EKS-6: kişinin etkin rollerinden (asıl, ikiz görev, vekâlet) biri Muhasebe ve Finans Uzmanıysa Bugün dört sekmeli Muhasebe ve Finans ekranıdır. */
export const mfEkraniVar = (g: Pick<MenuGirdisi, 'roller' | 'vekaletRolleri'>) => [...g.roller.map((r) => r.rol_adi), ...(g.vekaletRolleri ?? [])].includes(MFU);

/** EKS-2: boş Bugün ekranında "İlk Adım" düğmesinin götüreceği asıl iş sayfası (Bugün dışındaki ilk rol sayfası; yoksa Dosyalar). */
export function asilIsSayfasi(g: MenuGirdisi): MenuOgesi {
  const { ana } = lgmMenusu(g);
  return ana.find((m) => !['ana', 'ceodiger', 'dosya', 'nobet', 'atama'].includes(m.s)) ?? ana.find((m) => m.s === 'dosya') ?? ana[0]!;
}

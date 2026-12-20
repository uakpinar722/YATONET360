import { useContext, type ReactNode } from 'react';
import { KartListesi, MaliErkenUyarilar, MaliKontrol, MasrafBelgeKontrol, SigortaTutarKontrol, TahsilatIzleme, aciliyetSirasi, kartBaslik, kartiGoster, type Kart } from './Bugun';
import { Bos } from './Bos';
import { Talimat } from './BolumAciklama';
import { konumaGit } from './DosyaBag';
import { MutabakatRaporlari } from './DosyaEk';
import { KdvIade } from './GarantiMali';
import { KART_HEDEFI } from './kartHedefleri';
import { FisAsliTeslim } from './MenfaatMasraf';
import { AylikMutabakat } from './Mutabakat';
import { OdemeTakvimi } from './OdemeTakvimi';
import { IbanTeyit } from './Sicil';
import { KonuSayfasi, OturumBaglami, SiradakiAdim, bolumKimligi, bolumeGit, type KonuBolumu } from './SiradakiAdim';
import { TevkifatListesi } from './Tevkifat';
import { FirmaOdemeleri, MahsupItirazlari, OnMuhasebe, TedarikciAcikFaturalar, VergiKayitlari } from './Ticari';
import { TopluOdeme } from './TopluOdeme';

/**
 * EKS-6 (CEO 19.12.2026, ekran sadeliği hayati kuralı): Muhasebe ve Finans Uzmanı tek ekranda çalışır. Ekran dört sekmedir:
 * Bugün (genel Bugün sayfası), Teklif ve Proforma, Ödeme Hazırlığı, Tahsilat ve Mutabakat. Sekmeler mevcut bileşenlerden kurulur; yeni işlev ve uç nokta yoktur.
 * Kişinin etkin rollerinden (asıl, ikiz görev, vekâlet) biri Muhasebe ve Finans Uzmanıysa Bugün bu ekrandır; diğer rollerinin sayfaları menüde kalır.
 * R01: MF Uzmanı onay vermez (onaylar Direktör ve Genel Müdür Yardımcısındadır); acil ödemeyi MF Uzmanı hazırlar, Ticari İşler Direktörü ikinci kontrolü yapar,
 * Genel Müdür Yardımcısı onaylar; fatura muhasebeciden çıkar, LGM muhasebeciye yalnız proformayı gönderir.
 */
export type MfSekme = 'ana' | 'mfteklif' | 'mfodeme' | 'mftahsilat';
export const MF_SEKMELERI: { s: MfSekme; ad: string; yonlendirme: string }[] = [
  { s: 'ana', ad: 'Bugün', yonlendirme: 'Onay, işlem ve süre kartlarınız burada; teklif, ödeme ve tahsilat işleriniz üstteki sekmelerdedir. Sekme başlığındaki sayı o sekmede bekleyen işi gösterir.' },
  { s: 'mfteklif', ad: 'Teklif ve Proforma', yonlendirme: 'Teklifi ve proformayı dosyada hazırlayıp onaya gönderirsiniz; onaylanan proformayı muhasebeciye gönderirsiniz, faturayı muhasebeci düzenler.' },
  { s: 'mfodeme', ad: 'Ödeme Hazırlığı', yonlendirme: 'Ödemeleri listeye alıp onaya gönderirsiniz; acil ödemeyi siz hazırlarsınız, Ticari İşler Direktörü kontrol eder, Genel Müdür Yardımcısı onaylar. Onaydan sonra bankada ödeyip referansı girersiniz.' },
  { s: 'mftahsilat', ad: 'Tahsilat ve Mutabakat', yonlendirme: 'Vadesi geçen alacakları, eşleşmeyen banka hareketlerini, sigorta ödemelerini ve mutabakatları buradan izler ve kaydedersiniz.' },
];
export const MF_SAYFALARI: readonly string[] = MF_SEKMELERI.map((x) => x.s);

/** Göstergeler ve Bütçe sayfasından MF ekranına taşınan bölümler ve sekmeleri; MF Uzmanı rolü olan kişide Göstergeler sayfasında tekrar edilmez. */
const MF_BOLUM_SEKME: Record<string, MfSekme> = {
  'Sigorta Mutabakat Raporları': 'mftahsilat', 'Aylık Mutabakat': 'mftahsilat', 'Sigorta Toplu Ödemesi': 'mftahsilat', 'Ön Muhasebe': 'mftahsilat', 'KDV İade Dosyaları': 'mftahsilat',
  'Teslim Edilecek Fiş Asılları': 'mfodeme', 'IBAN Teyidi': 'mfodeme',
};
export const MF_TASINAN: readonly string[] = Object.keys(MF_BOLUM_SEKME);

/** MF Uzmanı rolü olan kişide kart düğmelerinin hedefi: eski Ödemeler sayfası ve taşınan Göstergeler bölümleri MF sekmesinde açılır. */
export function mfHedefSayfa(sayfa: string, bolum: string | null): string {
  if (sayfa === 'tedodeme') return 'mfodeme';
  if (sayfa === 'ticgosterge' && bolum && MF_BOLUM_SEKME[bolum]) return MF_BOLUM_SEKME[bolum]!;
  return sayfa;
}

/** Dosyada yapılan iş kartlarının sekmesi (kart türüne göre); dosya dışındaki kartlar düğmesinin götürdüğü sayfadan bulunur. */
const TEKLIF_TURLERI = new Set(['Proforma', 'Fatura No Bekleniyor', 'Muhasebeden Fatura Geldi', 'Sigorta Portalına Fatura Yükleme', 'Sigorta Portalına Yükleme', 'Fatura İtirazı', 'Sigorta Ödeme Farkı']);
const ODEME_TURLERI = new Set(['Masraf Fişi', 'Hakediş Doğrulama', 'Hakediş Mahsubu', 'Malzeme Avansı', 'Garanti Masrafı', 'Üçüncü Kişi Ödemesi', 'Sorumlu Sıfatıyla KDV Beyanı', 'Damga Vergisi Beyanı', 'Cayma İade Hesabı', 'Cayma İade Ödemesi', 'Tesis Faturası Kontrolü']);
const TAHSILAT_TURLERI = new Set(['Açık Avans', 'Ödeme Talebi', 'Keşif Ücreti Ödeme Talebi', 'Eksik Tahsilatı İste', 'Ödeme Bağlantısı Tahsilatı', 'Alacak Takibi', 'Hukuk Kararı', 'Savunma Süresi', 'Vefat Alacak Askısı', 'Alacak Düzeltme Belgesi', 'Teslim Öncesi Ödeme', 'Eşleşmeyen Banka Hareketleri', 'Barınma Gideri']);
export function kartSekmesi(k: Kart): MfSekme | null {
  const h = KART_HEDEFI[k.tur];
  if (h && h[0] !== 'dosya') { const s = mfHedefSayfa(h[0], h[1]); return MF_SAYFALARI.includes(s) && s !== 'ana' ? (s as MfSekme) : null; }
  if (h?.[1] === 'Fiyat Teklifleri' || TEKLIF_TURLERI.has(k.tur)) return 'mfteklif';
  if (ODEME_TURLERI.has(k.tur)) return 'mfodeme';
  if (TAHSILAT_TURLERI.has(k.tur)) return 'mftahsilat';
  return null;
}

const ISLER: Record<Exclude<MfSekme, 'ana'>, string> = { mfteklif: 'Teklif ve Proforma İşleriniz', mfodeme: 'Ödeme İşleriniz', mftahsilat: 'Tahsilat ve Mutabakat İşleriniz' };
const dosyaNo = (k: Kart) => /^LGM-\d{4}-\d{2}-\d{4}/.exec(k.baslik)?.[0] ?? k.dosya_no ?? null;

/** Sekmenin bölümleri; her bölüm mevcut bileşendir (bölüm adı bileşenin kendi başlığıdır). */
function bolumler(s: Exclude<MfSekme, 'ana'>, isler: ReactNode, yenile: () => void): KonuBolumu[] {
  const ilk: KonuBolumu = { b: ISLER[s], el: isler, ac: true };
  if (s === 'mfteklif') return [ilk,
    { b: 'Kontrol Bekleyenler', el: <SigortaTutarKontrol /> }, // sigorta onay tutarı ile onaylı teklif farkı
  ];
  if (s === 'mfodeme') return [ilk,
    { b: 'Çözüm Ortağı Ödemeleri', el: <FirmaOdemeleri /> }, // ödeme listesi ve acil ödeme istisnası
    { b: 'Açık Faturalar', el: <TedarikciAcikFaturalar /> }, // tedarikçi faturaları
    { b: 'Masraf Belge Kontrolü', el: <MasrafBelgeKontrol yenile={yenile} />, acik: true },
    { b: 'Ödeme Listesi Ön Kontrolü', el: <MaliKontrol kisim="odeme" /> },
    { b: 'IBAN Teyidi', el: <IbanTeyit /> },
    { b: 'Ödeme Takvimi', el: <OdemeTakvimi /> },
    { b: 'Teslim Edilecek Fiş Asılları', el: <FisAsliTeslim /> },
    { b: 'KDV ve Vergi Profili', el: <VergiKayitlari /> },
    { b: 'Mahsup İtirazları', el: <MahsupItirazlari />, roller: ['Ticari İşler Direktörü'] }, // itiraz kararı Ticari İşler Direktörünün; MF Uzmanında görünmez
  ];
  return [ilk,
    { b: 'Tahsilat', el: <TahsilatIzleme /> },
    { b: 'Kontrol Uyarıları', el: <MaliKontrol kisim="banka" /> }, // eşleşmeyen banka hareketi, kur uyuşmazlığı
    { b: 'Mali Erken Uyarılar', el: <MaliErkenUyarilar /> },
    { b: 'Sigorta Toplu Ödemesi', el: <TopluOdeme /> },
    { b: 'Sigorta Mutabakat Raporları', el: <MutabakatRaporlari /> },
    { b: 'Aylık Mutabakat', el: <AylikMutabakat />, acik: true },
    { b: 'Ön Muhasebe', el: <OnMuhasebe /> }, // banka ve kasa hareketleri
    { b: 'KDV Tevkifatlı Faturalar', el: <TevkifatListesi /> },
    { b: 'KDV İade Dosyaları', el: <KdvIade />, acik: true },
  ];
}

/** Sekmelerdeki bekleyen iş kartları (Bugün sayfasındaki kartlardan, tür eşlemesiyle). */
export function mfKartlari(kartlar: readonly Kart[]): Record<MfSekme, Kart[]> {
  const r: Record<MfSekme, Kart[]> = { ana: [...kartlar], mfteklif: [], mfodeme: [], mftahsilat: [] };
  for (const k of kartlar) { const s = kartSekmesi(k); if (s) r[s].push(k); }
  return r;
}

/** Kartın işinin yapıldığı yere gider (kart düğmesiyle aynı hedef); hedefi olmayan kart listede gösterilir. */
function karttaGit(k: Kart, isler: string) {
  const h = KART_HEDEFI[k.tur]; const no = dosyaNo(k);
  if (h && (h[0] !== 'dosya' || no)) { konumaGit(h[0], h[1], no); return; }
  if (no) { window.dispatchEvent(new CustomEvent('dosya-git', { detail: no })); return; }
  bolumeGit(bolumKimligi(isler)); kartiGoster(k.kimlik);
}

/** Dört sekmeli Muhasebe ve Finans ekranı; Bugün sekmesinin içeriği Panel'den gelir. */
export function MuhasebeFinansEkrani({ sekme, git, bugun, yenile }: { sekme: MfSekme; git: (s: MfSekme) => void; bugun: ReactNode; yenile: () => void }) {
  const c = useContext(OturumBaglami);
  const kl = mfKartlari(c?.kartlar ?? []);
  const t = MF_SEKMELERI.find((x) => x.s === sekme) ?? MF_SEKMELERI[0]!;
  return <>
    <div className="dugmeler mf-sekmeler" role="tablist" aria-label="Muhasebe ve Finans">{MF_SEKMELERI.map((x) => { const n = kl[x.s].length;
      return <button key={x.s} type="button" role="tab" aria-selected={sekme === x.s} className={sekme === x.s ? 'btn kucuk' : 'btn2 kucuk'} onClick={() => git(x.s)}>{x.ad}{n > 0 && <em className="sayi dolu" aria-label={`${n} bekleyen iş`}>{n}</em>}</button>; })}</div>
    {sekme === 'ana' ? bugun : <MfSekmesi s={sekme} ad={t.ad} yonlendirme={t.yonlendirme} l={kl[sekme]} yenile={yenile} />}
  </>;
}

function MfSekmesi({ s, ad, yonlendirme, l, yenile }: { s: Exclude<MfSekme, 'ana'>; ad: string; yonlendirme: string; l: Kart[]; yenile: () => void }) {
  const isler = ISLER[s]; const sirali = aciliyetSirasi(l); const ilk = sirali[0];
  // Bölüm başlıklarındaki bekleyen sayısı: sekmenin işleri ve kart düğmesinin götürdüğü bölüm.
  const bek: Record<string, number> = { [isler]: l.length };
  for (const k of l) { const h = KART_HEDEFI[k.tur]; if (h?.[1] && h[0] !== 'dosya') bek[h[1]] = (bek[h[1]] ?? 0) + 1; }
  const bas = <>
    {ilk ? <SiradakiAdim tekSatir acil={ilk.oncelik === 'Kritik' || Boolean(ilk.gecikmis)} baslik="Sıradaki Adım" metin={`Bu sekmede ${l.length} iş sizi bekliyor. Sıradaki: ${kartBaslik(ilk.baslik)}`} dugme={KART_HEDEFI[ilk.tur]?.[2] ?? 'İşe Git'} tikla={() => karttaGit(ilk, isler)} />
      : <SiradakiAdim tekSatir bos baslik="Sıradaki Adım" metin="Bu sekmede sizi bekleyen iş yok. Yeni iş geldiğinde burada ve sekme başlığında sayısıyla görünür." />}
    <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin={yonlendirme} />
    <Talimat b={ad} />
  </>;
  const liste = l.length ? <KartListesi l={sirali} yenile={yenile} /> : <Bos m="Bu sekmede bekleyen iş kartınız bulunmamaktadır." adim="Size bu konuda iş açıldığında kart burada ve Bugün sekmesinde görünür; karttaki düğme işin yapılacağı yere götürür." />;
  return <KonuSayfasi key={s} baslik={ad} sayfa={s} yonlendirme={yonlendirme} bekleyen={bek} bas={bas} bolumler={bolumler(s, liste, yenile)} />;
}

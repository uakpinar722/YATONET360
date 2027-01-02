import { useContext, useEffect, useState, type ReactNode } from 'react';
import { durumRenk } from './SiraliTablo';
import { istek } from './api';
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
import { dosyaEt } from './bicim';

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
  { s: 'mfodeme', ad: 'Ödeme Hazırlığı', yonlendirme: 'Ödeme talimatı kendiliğinden hazırlanır; tutarı 5.000,00 EUR üstündeki talimatı Ticari İşler Direktörü onaylar. Ödeme planı tarihi gelince bankada ödeyip referansı girer, Ödendi Olarak Kaydet dersiniz.' }, // U2-028 (K37, S1-015)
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
    { b: 'Banka Ekstresi', el: <BankaEkstresi /> }, // OND-05: Eşleşmeyen Banka Hareketleri görevinin yönlendirdiği bölüm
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

/**
 * EKS-6 (CEO 20.12.2026 düzeltmesi): sekme rozeti iş kartları ile bölümlerin bekleyen kayıtlarının toplamıdır. Bölüm sayıları bölümlerin zaten kullandığı
 * okuma uç noktalarından istemcide sayılır (yeni uç nokta yok); erişimi olmayan uç nokta 0 sayılır. Bekleyen kayıt: MF Uzmanının işlem yapacağı kayıt.
 */
type Sayac = { s: Exclude<MfSekme, 'ana'>; b: string; yol: string; say: (x: any) => number; rol?: string };
const SAYACLAR: Sayac[] = [
  { s: 'mfteklif', b: 'Kontrol Bekleyenler', yol: '/ticari/kontrol-bekleyenler', say: (x) => (x.yetkili ? x.kayitlar.length : 0) }, // sigorta onay tutarı kontrolü
  { s: 'mfodeme', b: 'Çözüm Ortağı Ödemeleri', yol: '/firma-odemeleri', say: (x: { plan: string; acil_onayli: boolean }[]) => { const b = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); return x.filter((t) => t.plan <= b || t.acil_onayli).length; } }, // SDL-M3: ödemeye hazır (liste ayrıca onaylanmaz)
  { s: 'mfodeme', b: 'Açık Faturalar', yol: '/tedarikci-odemeleri', say: (x: { liste_no: string | null; liste_durumu: string | null; eslestirme: string | null }[]) => x.filter((f) => (!f.liste_no && f.eslestirme === 'Eşleşti') || f.liste_durumu === 'Onaylandı').length },
  { s: 'mfodeme', b: 'Masraf Belge Kontrolü', yol: '/masraf/belge-kontrol', say: (x: unknown[]) => x.length }, // iş kartıyla çakışan fiş ayrıca sayılmaz
  { s: 'mfodeme', b: 'Ödeme Listesi Ön Kontrolü', yol: '/mali-kontrol', say: (x) => (x.odemeListeleri ?? []).length },
  { s: 'mfodeme', b: 'IBAN Teyidi', yol: '/banka-hesabi/bekleyen', say: (x: { teyit_eder?: boolean }[]) => x.filter((h) => h.teyit_eder !== false).length },
  { s: 'mfodeme', b: 'Teslim Edilecek Fiş Asılları', yol: '/masraf/asil-bekleyen', say: (x: unknown[]) => x.length },
  { s: 'mfodeme', b: 'Mahsup İtirazları', yol: '/mahsup-itirazlar', say: (x: unknown[]) => x.length, rol: 'Ticari İşler Direktörü' },
  { s: 'mftahsilat', b: 'Tahsilat', yol: '/tahsilat-izleme', say: (x: unknown[]) => x.length }, // vadesi geçen fatura
  { s: 'mftahsilat', b: 'Kontrol Uyarıları', yol: '/mali-kontrol', say: (x) => x.eslesmeyen.length + x.kurUyusmazligi.length },
  { s: 'mftahsilat', b: 'Mali Erken Uyarılar', yol: '/mali-erken-uyarilar', say: (x: unknown[]) => x.length },
  { s: 'mftahsilat', b: 'Sigorta Mutabakat Raporları', yol: '/mutabakat', say: (x: { durum: string; gonderir: boolean }[]) => x.filter((r) => r.durum === 'Hazır' && r.gonderir).length }, // gönderilecek rapor
  { s: 'mftahsilat', b: 'KDV İade Dosyaları', yol: '/kdv-iade', say: (x: { durum: string }[]) => x.filter((d) => d.durum !== 'Sonuçlandı').length },
];
type Sayim = Record<Exclude<MfSekme, 'ana'>, Record<string, number>>;
function useBolumSayilari(roller: readonly string[], tazele: unknown): Sayim {
  const [v, setV] = useState<Sayim>({ mfteklif: {}, mfodeme: {}, mftahsilat: {} });
  const rk = roller.join('|');
  useEffect(() => {
    let iptal = false; const al = new Map<string, Promise<unknown>>();
    const getir = (y: string) => { if (!al.has(y)) al.set(y, istek<unknown>(y).catch(() => null)); return al.get(y)!; };
    void Promise.all(SAYACLAR.filter((x) => !x.rol || roller.includes(x.rol)).map(async (x) => { const d = await getir(x.yol); let n = 0; try { n = d ? x.say(d) : 0; } catch { n = 0; } return [x, n] as const; })).then((l) => {
      if (iptal) return; const r: Sayim = { mfteklif: {}, mfodeme: {}, mftahsilat: {} };
      for (const [x, n] of l) if (n > 0) r[x.s][x.b] = n;
      setV(r);
    });
    return () => { iptal = true; };
  }, [rk, tazele]);
  return v;
}

/** Dört sekmeli Muhasebe ve Finans ekranı; Bugün sekmesinin içeriği Panel'den gelir. */
export function MuhasebeFinansEkrani({ sekme, git, bugun, yenile }: { sekme: MfSekme; git: (s: MfSekme) => void; bugun: ReactNode; yenile: () => void }) {
  const c = useContext(OturumBaglami);
  const kl = mfKartlari(c?.kartlar ?? []);
  const t = MF_SEKMELERI.find((x) => x.s === sekme) ?? MF_SEKMELERI[0]!;
  const bs = useBolumSayilari(c?.roller ?? [], `${sekme}|${(c?.kartlar ?? []).map((k) => k.kimlik).join(',')}`);
  // Masraf fişi hem iş kartı hem Masraf Belge Kontrolü kaydıdır; sekme toplamında bir kez sayılır.
  const masrafKart = kl.mfodeme.filter((k) => k.tur === 'Masraf Fişi').length;
  const toplam = (s: MfSekme) => (s === 'ana' ? kl.ana.length : kl[s].length + Object.entries(bs[s]).reduce((a, [b, n]) => a + (s === 'mfodeme' && b === 'Masraf Belge Kontrolü' ? Math.max(0, n - masrafKart) : n), 0));
  return <>
    <div className="dugmeler mf-sekmeler" role="tablist" aria-label="Muhasebe ve Finans">{MF_SEKMELERI.map((x) => { const n = toplam(x.s);
      return <button key={x.s} type="button" role="tab" aria-selected={sekme === x.s} className={sekme === x.s ? 'btn kucuk' : 'btn2 kucuk'} onClick={() => git(x.s)}>{x.ad}{n > 0 && <em className="sayi dolu" aria-label={`${n} bekleyen iş`}>{n}</em>}</button>; })}</div>
    {sekme === 'ana' ? bugun : <MfSekmesi s={sekme} ad={t.ad} yonlendirme={t.yonlendirme} l={kl[sekme]} bolumSay={bs[sekme]} yenile={yenile} />}
  </>;
}

function MfSekmesi({ s, ad, yonlendirme, l, bolumSay, yenile }: { s: Exclude<MfSekme, 'ana'>; ad: string; yonlendirme: string; l: Kart[]; bolumSay: Record<string, number>; yenile: () => void }) {
  const isler = ISLER[s]; const sirali = aciliyetSirasi(l); const ilk = sirali[0];
  // Bölüm başlıklarındaki bekleyen sayısı: sekmenin işleri ve kart düğmesinin götürdüğü bölüm.
  // EKS-6 düzeltmesi: bölümlerin bekleyen kayıt sayısı da eklenir (sekme rozetiyle aynı sayım).
  const bek: Record<string, number> = { [isler]: l.length, ...bolumSay };
  for (const k of l) { const h = KART_HEDEFI[k.tur]; if (h?.[1] && h[0] !== 'dosya' && !bolumSay[h[1]]) bek[h[1]] = (bek[h[1]] ?? 0) + 1; }
  const ilkBolum = bolumler(s, null, yenile).map((x) => x.b).find((b) => b !== isler && (bek[b] ?? 0) > 0);
  const bas = <>
    {ilk ? <SiradakiAdim tekSatir acil={ilk.oncelik === 'Kritik' || Boolean(ilk.gecikmis)} baslik="Sıradaki Adım" metin={`Bu sekmede ${l.length} iş sizi bekliyor. Sıradaki: ${kartBaslik(ilk.baslik)}`} dugme={KART_HEDEFI[ilk.tur]?.[2] ?? 'İşe Git'} tikla={() => karttaGit(ilk, isler)} />
      : ilkBolum ? <SiradakiAdim tekSatir baslik="Sıradaki Adım" metin={`${ilkBolum} bölümünde ${bek[ilkBolum]} kayıt sizi bekliyor.`} dugme="Bölüme Git" tikla={() => bolumeGit(bolumKimligi(ilkBolum))} />
      : <SiradakiAdim tekSatir bos baslik="Sıradaki Adım" metin="Bu sekmede sizi bekleyen iş yok. Yeni iş geldiğinde burada ve sekme başlığında sayısıyla görünür." />}
    <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin={yonlendirme} />
    <Talimat b={ad} />
  </>;
  // EKSD-28 (CEO 22.12.2026): iş kartı yokken boş durum cümlesi sekmedeki diğer bölümlerde kontrolünüzü bekleyen kayıtları da sayar.
  const digerBek = ilkBolum ? <Bos m={`Bu sekmede bekleyen iş kartınız yok; ${ilkBolum} bölümünde ${bek[ilkBolum]} kayıt kontrolünüzü bekliyor.`} adim={`${ilkBolum} bölümünü açıp satırdaki düğmeyle kaydı sonuçlandırınız.`} /> : null;
  const liste = l.length ? <KartListesi l={sirali} yenile={yenile} /> : digerBek ?? <Bos m="Bu sekmede bekleyen iş kartınız bulunmamaktadır." adim="Size bu konuda iş açıldığında kart burada ve Bugün sekmesinde görünür; karttaki düğme işin yapılacağı yere götürür." />;
  return <KonuSayfasi key={s} tekTalimat baslik={ad} sayfa={s} yonlendirme={yonlendirme} bekleyen={bek} bas={bas} bolumler={bolumler(s, liste, yenile)} />;
}

type Hareket = { kimlik: string; tarih: string; tutar: number; para_birimi: string; aciklama: string | null; karsi_taraf: string | null; eslesme_durumu: string; oneri_gerekcesi: string | null; fatura: string | null; fatura_no: string | null; dosya_no: string | null; yat_adi?: string | null; kalan_eur: number | null };
/**
 * OND-05 (29.12.2026): banka ekstresi yükleme ve eşleşmeyen hareketlerde karar (mevcut /banka uçları). Önerilen fatura varsa tek düğmeyle eşleştirilir;
 * yoksa açık alacaklardan fatura seçilir. Reddet ve Kapsam Dışı gerekçe ister.
 */
function BankaEkstresi() {
  const [v, setV] = useState<{ hareketler: Hareket[]; karar: boolean } | null>(null); const [faturalar, setFaturalar] = useState<{ kimlik: string; dosya_no: string; yat_adi?: string | null; fatura_no: string | null; muhatap: string; kalan: number }[]>([]);
  const [f, setF] = useState({ hesap: '', paraBirimi: 'EUR' }); const [dosya, setDosya] = useState<File | null>(null); const [m, setM] = useState(''); const [h, setH] = useState('');
  const [sec, setSec] = useState<Record<string, string>>({}); const [not, setNot] = useState<Record<string, string>>({});
  const yk = () => { void istek<NonNullable<typeof v>>('/banka/hareketler').then(setV).catch((e) => setH((e as Error).message)); void istek<typeof faturalar>('/tahsilat-izleme').then((x) => setFaturalar(Array.isArray(x) ? x : [])).catch(() => setFaturalar([])); };
  useEffect(yk, []);
  const is = (p: Promise<unknown>, t: string) => { setH(''); setM(''); void p.then(() => { setM(t); yk(); }).catch((e) => setH((e as Error).message)); };
  const aktar = async () => { if (!dosya) return; is(istek('/banka/ekstre', { ...f, dosyaAdi: dosya.name, icerik: await dosya.text() }), 'Ekstre aktarıldı; hareketler aşağıda listelendi.'); setDosya(null); };
  if (!v) return h ? <div className="hata" role="alert">{h}</div> : null;
  const tr = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <>{h && <div className="hata" role="alert">{h}</div>}{m && <div className="not" role="status">{m}</div>}
    {v.karar && <div className="yan"><label htmlFor="be-h">Banka Hesabı</label><input id="be-h" placeholder="Örnek: Ziraat EUR" value={f.hesap} onChange={(e) => setF({ ...f, hesap: e.target.value })} />
      <label htmlFor="be-p">Para Birimi</label><select id="be-p" value={f.paraBirimi} onChange={(e) => setF({ ...f, paraBirimi: e.target.value })}><option>EUR</option><option value="TRY">TL</option></select>
      <label htmlFor="be-d">Ekstre Dosyası (CSV)</label><input id="be-d" type="file" accept=".csv,.txt" onChange={(e) => setDosya(e.target.files?.[0] ?? null)} />
      <button className="btn2 birincil" disabled={!f.hesap.trim() || !dosya} onClick={() => void aktar()}>Ekstreyi Aktar</button></div>}
    {v.hareketler.length === 0 ? <Bos m="Eşleşmeyen banka hareketi bulunmamaktadır." adim="Banka ekstresini aktardığınızda tahsilata eşleşmeyen hareketler burada listelenir." />
      : <div className="tablo"><table className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th className="tutar">Tutar</th><th>Açıklama</th><th>Öneri</th><th>Karar</th></tr></thead><tbody>
        {v.hareketler.map((x) => { const fat = sec[x.kimlik] ?? x.fatura ?? ''; return <tr key={x.kimlik}>
          <td data-ad="Tarih" className="sut-dar">{x.tarih.split('-').reverse().join('.')}</td><td data-ad="Tutar" className="tutar">{tr(x.tutar)} {x.para_birimi === 'TRY' ? 'TL' : x.para_birimi}</td>
          <td data-ad="Açıklama">{[x.karsi_taraf, x.aciklama].filter(Boolean).join(' · ') || '—'}</td>
          <td data-ad="Öneri">{x.fatura_no ? <><b>{x.fatura_no}</b>{x.dosya_no ? ` · ${dosyaEt(x.dosya_no, x.yat_adi)}` : ''}{x.oneri_gerekcesi ? <div className="not">{x.oneri_gerekcesi}</div> : null}</> : <em className={`rozet ${durumRenk(x.eslesme_durumu)}`}>{x.eslesme_durumu}</em>}</td>
          <td data-ad="Karar">{v.karar && x.tutar > 0 ? <div className="tam">
            {!x.fatura && <><label htmlFor={`be-f-${x.kimlik}`}>Eşleşecek Fatura</label><select id={`be-f-${x.kimlik}`} value={fat} onChange={(e) => setSec({ ...sec, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{faturalar.map((z) => <option key={z.kimlik} value={z.kimlik}>{z.fatura_no ?? 'Proforma'} · {dosyaEt(z.dosya_no, z.yat_adi)} · {z.muhatap} · Kalan {tr(z.kalan)} EUR</option>)}</select></>}
            <label htmlFor={`be-n-${x.kimlik}`}>Gerekçe (Reddet ve Kapsam Dışında Zorunlu)</label><input id={`be-n-${x.kimlik}`} value={not[x.kimlik] ?? ''} onChange={(e) => setNot({ ...not, [x.kimlik]: e.target.value })} />
            <div className="dugmeler"><button className="btn2 kucuk evet" disabled={!fat} onClick={() => is(istek(`/banka/hareket/${x.kimlik}/karar`, { karar: 'Onayla', fatura: fat }), 'Hareket faturaya eşleşti; tahsilat kaydedildi.')}>Eşleştir</button>
              <button className="btn2 kucuk hayir cerceve" disabled={!not[x.kimlik]?.trim()} onClick={() => is(istek(`/banka/hareket/${x.kimlik}/karar`, { karar: 'Kapsam Dışı', not: not[x.kimlik] }), 'Hareket kapsam dışı işaretlendi.')}>Kapsam Dışı</button></div></div> : '—'}</td></tr>; })}
      </tbody></table></div>}</>;
}

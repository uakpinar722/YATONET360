import { createContext, Fragment, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { BOLUM_ACIKLAMA, Bolum, SoruIpucu, Talimat } from './BolumAciklama';
import { Bos } from './Bos';
import { ZorunluNotu } from './ZorunluNotu';
import { KART_HEDEFI } from './kartHedefleri';
import type { Kart } from './Bugun';

/**
 * EKS-7 (CEO 19.12.2026, ekran sadeliği hayati kuralı): dış kullanıcı ana sayfasının en üstündeki tek büyük "Sıradaki Adım" kartı.
 * En acil bekleyen işi tek cümle ve tek düğmeyle gösterir; bekleyen iş yoksa bunu açıkça söyler ve portalın ana işini önerir.
 */
/* CEO 31.12.2026: acil kartta da düğme lacivert (geçiş düğmesi); kırmızı yalnız olumsuz karar düğmesidir. Aciliyeti kartın kırmızı kenarı gösterir. */
export function SiradakiAdim({ metin, dugme, tikla, acil = false, bos = false, baslik = 'Sıradaki Adım', ilkAdim, tekSatir = false }: { metin: string; dugme?: string; tikla?: () => void; acil?: boolean; bos?: boolean; baslik?: string; ilkAdim?: string; tekSatir?: boolean }) {
  // EKS-3 (CEO 19.12.2026): büyük sayfaların başında aynı kart tek satır yönlendirme olarak (başlık etiketi, tek cümle, varsa tek düğme).
  if (tekSatir) return <div className={['sirada', 'sirada-tek', acil ? 'sirada-acil' : '', bos ? 'sirada-bos' : ''].filter(Boolean).join(' ')} role="status"><span className="st-et">{baslik}</span><span className="sirada-metin">{metin}</span>{dugme && tikla && <button type="button" className={['btn2', 'kucuk', 'birincil'].join(' ')} onClick={tikla}>{dugme}</button>}</div>;
  // EKS-2 (CEO 19.12.2026): LGM Bugün sayfasında aynı kart "Sıradaki Adımınız" başlığıyla; bekleyen iş yoksa İlk Adım yönlendirmesi kartın içinde.
  return <><Bolum b={baslik} sinif="sirada-baslik" />{/* BGN-N1 (CEO 24.12.2026, A): tek işi gösteren kart numarasız; sonraki bölümler 1’den başlar */}
    <div className={`sirada${acil ? ' sirada-acil' : ''}${bos ? ' sirada-bos' : ''}`} role="status">
      <p className="sirada-metin">{metin}</p>
      {ilkAdim && <div className="ilk-adim"><span className="ia-et">İlk Adım</span><span className="ia-metin">{ilkAdim}</span></div>}
      {dugme && tikla && <button type="button" className={['btn', 'birincil', 'sirada-dugme'].join(' ')} onClick={tikla}>{dugme}</button>}
    </div></>;
}

/**
 * EKS-6 (CEO 19.12.2026, EKS-2/EKS-3 deseni): uzun listede ilk açılışta en acil 10 kayıt görünür, kalanı "Tümünü Göster (n)" ile açılır; hiçbir kayıt kaybolmaz.
 * Liste sırası çağıranındır (en acil önce). Hook erken dönüşten önce çağrılır.
 */
export function useIlkOn<T>(l: readonly T[] | null | undefined, n = 10): { gorunen: T[]; tumu: ReactNode } {
  const [tum, setTum] = useState(false);
  const x = [...(l ?? [])];
  return { gorunen: tum ? x : x.slice(0, n), tumu: !tum && x.length > n ? <div className="grup-tumu"><button type="button" className="btn2 kucuk" onClick={() => setTum(true)}>Tümünü Göster ({x.length})</button></div> : null };
}
/** Tablo gövdesi için aynı kural: ilk 10 satır, kalanı tablonun son satırındaki "Tümünü Göster (n)" ile. */
export function IlkOn<T>({ l, ciz, sutun }: { l: readonly T[]; ciz: (x: T) => ReactNode; sutun: number }) {
  const { gorunen, tumu } = useIlkOn(l);
  return <>{gorunen.map(ciz)}{tumu && <tr><td colSpan={sutun}>{tumu}</td></tr>}</>;
}

/**
 * GMY Bugün sadeleştirme (CEO 21.12.2026; EKS-2b/EKS-3 kapalı bölüm kuralı): Bugün sayfasında kendisi iş kartı olmayan bilgi bölümü kapalı başlar,
 * başlığında kayıt sayısı (ve varsa gecikmiş/zorunlu rozeti) yazar; böylece bekleyen bir şey sayısız gizlenmez. İçerik kapalıyken de sayfadadır;
 * bildirimden veya takvimden bir karta gidilince (kartiGoster) kart bulunur ve bölüm kendiliğinden açılır.
 * ac verilirse açık başlar (Sıradaki Adımınız bu bölümü gösteriyorsa). Başlık anahtarı data-bolum'dadır; bolumAc ve ekran turu bölümü bulur ve açar.
 */
/**
 * ESK-1 A (CEO 30.12.2026): yalnız bilgi veren kutu ve satırların ortak görünümü (soğuk mavi-gri renk ailesi, ⓘ simgesi, küçük BİLGİ etiketi, "· İşlem: <sorumlu rol>").
 * İş kartlarının bronz ve kırmızı renklerinden ayrışır; okuyan kişi işlem yapması gerektiğini düşünmez.
 */
export function BilgiEtiketi({ islem }: { islem?: string | null }) {
  return <><span className="bilgi-simge" aria-hidden="true">ⓘ</span><em className="bilgi-etiket">Bilgi</em>{islem && <span className="bilgi-islem">· İşlem: {islem}</span>}</>;
}
/** ESK-1 A: salt okunur bilgi notu (ör. "işlem dosyanın sorumlu rolündedir"); ortak bilgi görünümüyle. */
export function BilgiNotu({ islem, children }: { islem?: string | null; children: ReactNode }) {
  return <div className="bilgi-not" role="note"><BilgiEtiketi islem={islem} /> <span className="bilgi-metin">{children}</span></div>;
}

/** bilgi verilirse kutu yalnız bilgi verir (ESK-1 A): ortak bilgi görünümü ve başlıkta "· İşlem: <bilgi>". */
/** İş 7 (CEO 01.01.2027): Bugün Diğer Kayıtlar bölümünün içinde kayıt sayısı 0 olan kapalı bölüm görünmez. */
export const SifirGizle = createContext(false);

/** DRS-1 (CEO 01.01.2027): iç içe kapalı bölümlerde "? Nasıl kullanılır?" art arda iki kez görünmez; içteki bölüm dıştakinin talimatıyla açıklanır. */
const IcBolum = createContext(false);
export function KapaliBolum({ b, sayi, ek, ac = false, id, uyari = false, bilgi, children }: { b: string; sayi: string; ek?: ReactNode; ac?: boolean; id?: string; uyari?: boolean; bilgi?: string; children: ReactNode }) {
  const [acik, setAcik] = useState(ac); const ic = useContext(IcBolum);
  useEffect(() => { if (ac) setAcik(true); }, [ac]);
  const sifir = useContext(SifirGizle) && /^0(\s|$)/.test(sayi.trim());
  return <details hidden={sifir} className={`katla bugun-katla${bilgi ? ' bilgi-kutu' : uyari ? ' bekleyenli' : ''}`} id={id} open={acik} onToggle={(e) => setAcik(e.currentTarget.open)}>
    <summary data-bolum={b}>{bilgi && <span className="bilgi-simge" aria-hidden="true">ⓘ</span>}<span className="kt-ad">{b}</span>{bilgi && <em className="bilgi-etiket">Bilgi</em>}<em className="rozet gri">{sayi}</em>{bilgi && <span className="bilgi-islem">· İşlem: {bilgi}</span>}{ek}</summary>
    {!ic && <Talimat b={b} />}<IcBolum.Provider value>{children}</IcBolum.Provider>
  </details>;
}

/**
 * GMY Bugün tercihleri (CEO 21.12.2026; GMYB-T3, T6, T12): Bugün sayfasında yalnız bilgi veren küçük bölüm tek satırdır: başlık etiketi, tek cümle ve ? açıklaması.
 * Başlık anahtarı data-bolum'dadır; bolumAc ve kart düğmeleri bölümü bulur.
 */
export function TekSatirBolum({ b, children }: { b: string; children: ReactNode }) {
  const metin = BOLUM_ACIKLAMA[b];
  return <div className="sirada sirada-tek tek-bilgi bilgi-kutu" data-bolum={b}><span className="bilgi-simge" aria-hidden="true">ⓘ</span><span className="st-et">{b}</span><em className="bilgi-etiket">Bilgi</em><span className="sirada-metin">{children}</span>{metin && <SoruIpucu metin={metin} etiket={`${b} hakkında açıklama`} />}</div>;
}

/** Sayfa içindeki bölüme kaydırır (Sıradaki Adım düğmesi listedeki işe götürür). */
export const bolumeGit = (id: string) => { const e = document.getElementById(id); if (e) { for (let d = e.parentElement?.closest('details') ?? null; d; d = d.parentElement?.closest('details') ?? null) d.open = true; /* İş 7: Diğer Kayıtlar içindeki bölüm */ e.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (e instanceof HTMLDetailsElement) e.open = true; } };
/** Menüdeki başka sayfaya geçer (Panel "sayfa-git" olayını dinler). */
export const sayfayaGit = (sayfa: string) => window.dispatchEvent(new CustomEvent('sayfa-git', { detail: sayfa }));

export type Adim = { ad: string; durum: 'bitti' | 'simdi' | 'sonra'; ozet?: string; gelecek: string; icerik: ReactNode | null };

/**
 * EKS-7: iş emri ayrıntısı adım adım ilerler. Yalnız sıradaki adım açık gelir; tamamlanan adım kısa özetle kapalı durur,
 * gelecek adım gri ve tek satırla ne olacağını söyler. Şu an işlem yapılabilen her adım dokununca açılır; hiçbir işlem kaybolmaz.
 */
export function AdimAdim({ adimlar }: { adimlar: Adim[] }) {
  const [acik, setAcik] = useState(() => adimlar.findIndex((a) => a.durum === 'simdi'));
  return <><Bolum b="İş Emri Adımları" />
    <ol className="adimlar">{adimlar.map((a, i) => {
      const ac = acik === i && Boolean(a.icerik);
      const not = a.durum === 'bitti' ? a.ozet ?? 'Tamamlandı' : a.durum === 'simdi' ? 'Sıradaki Adım' : a.gelecek;
      return <li key={a.ad} className={['adim', `adim-${a.durum}`, ac ? 'acik' : ''].join(' ').trim()}>
        <button type="button" className="adim-bas" disabled={!a.icerik} aria-expanded={ac} onClick={() => setAcik(ac ? -1 : i)}>
          <span className="adim-no" aria-hidden="true">{a.durum === 'bitti' ? '✓' : i + 1}</span>
          <span className="adim-yazi"><span className="adim-ad">{a.ad}</span><span className="adim-not">{not}</span></span>
          {a.icerik && <span className="adim-ok" aria-hidden="true">{ac ? '▴' : '▾'}</span>}
        </button>
        {ac && <div className="adim-govde">{a.icerik}</div>}
      </li>;
    })}</ol></>;
}

/** Adım içindeki zorunlu iş: kısa talimatla işaretli kutu (güvenlik gereği, menfaat bildirimi gibi). */
export const Zorunlu = ({ metin, children }: { metin: string; children: ReactNode }) => <div className="zorunlu-is"><div className="zorunlu-et"><b>Zorunlu</b> · {metin}</div>{children}</div>;
/**
 * EKS-3 (CEO 19.12.2026, ekran sadeliği hayati kuralı): büyük sayfalarda tek satır yönlendirme, yalnız yetkili bölümler, kapalı açılan bölümler.
 * Oturum bağlamı Panel'den gelir: kişinin etkin rolleri (asıl, ikiz görev, vekâlet) ve Bugün sayfasındaki bekleyen iş kartları.
 * Bekleyen iş sayısı kartın türünden bulunur (KART_HEDEFI: kart türü → sayfa ve bölüm başlığı); yeni sayım uç noktası yoktur.
 */
export interface OturumBaglamDegeri { roller: readonly string[]; kartlar: readonly Kart[]; /** EKP-1: oturumdaki kullanıcının kimliği (kullanıcı başına tarayıcı tercihleri). */ kullanici?: string }
/** EKS-6 (CEO 19.12.2026, R01): Muhasebe ve Finans Uzmanı onay vermez; kartın şu anki makamı MF Uzmanıysa kart ekranda kontrol kartı olarak gösterilir (son onay düğmesi yok). */
export const MF_UZMANI = 'Muhasebe ve Finans Uzmanı';
export const mfMakami = (k: Kart) => (k.makam ?? k.zincir_adlari?.[k.kademe] ?? null) === MF_UZMANI;
export const OturumBaglami = createContext<OturumBaglamDegeri | null>(null);

const kartDosyasi = (k: Kart) => /^LGM-\d{4}-\d{2}-\d{4}/.exec(k.baslik)?.[0] ?? k.dosya_no ?? null;
/** Sayfadaki her bölüm başlığı için bekleyen iş sayısı; dosya ayrıntısında yalnız o dosyanın kartları sayılır. */
export function bekleyenSayilari(kartlar: readonly Kart[], sayfa: string, dosyaNo?: string): Record<string, number> {
  const s: Record<string, number> = {};
  for (const k of kartlar) {
    const h = KART_HEDEFI[k.tur]; if (!h || h[0] !== sayfa || !h[1]) continue;
    if (dosyaNo && kartDosyasi(k) !== dosyaNo) continue;
    s[h[1]] = (s[h[1]] ?? 0) + 1;
  }
  return s;
}
export const bolumKimligi = (b: string) => `bolum-${b.toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/g, '-').replace(/^-|-$/g, '')}`;

/**
 * EKS-3: dosya ayrıntısının bağlamı. one: dosyanın aşama ve statüsüne ait bloklar (Dosya.tsx ASAMA_BLOKLARI); bekleyen: bu dosyanın bekleyen iş kartları.
 * Bağlam içindeki Blok kapalı açılır kutu olur; aşamaya ait veya işi bekleyen blok açık başlar ve rozetle öne çıkar. Bağlam dışında Blok eskisi gibi başlık ve kutudur.
 */
export interface DosyaBaglamDegeri { one: ReadonlySet<string>; bekleyen: Readonly<Record<string, number>> }
export const DosyaBaglami = createContext<DosyaBaglamDegeri | null>(null);

/** Başlıklı blok (CEO 14.12.2026: başlıkta ? talimatı). anahtar: açıklama sözlüğündeki ad görünen başlıktan farklıysa; sade: içerik ayrı kutuya alınmaz. */
/** EKSD-39 (CEO 22.12.2026, EKS7-T5): numarasiz verilirse kutu sayfa sırasında numaralanmaz (adım kutuları numarasız, tamamlanan adım ✓ ile). */
export function Blok({ baslik, anahtar, sade = false, numarasiz = false, tamam = false, children }: { baslik: string; anahtar?: string; sade?: boolean; numarasiz?: boolean; tamam?: boolean; children: ReactNode }) {
  const c = useContext(DosyaBaglami);
  const b = anahtar ?? baslik;
  const govde = sade ? children : <div className="ozet"><ZorunluNotu />{children}</div>;
  if (!c) return <><Bolum b={b} ad={tamam ? `✓ ${baslik}` : anahtar ? baslik : undefined} sinif={numarasiz || /^\d+\. /.test(baslik) ? 'numarali' : undefined} />{govde}</>;
  const one = c.one.has(b) || c.one.has(baslik); const n = c.bekleyen[b] ?? c.bekleyen[baslik] ?? 0;
  return <details className={`katla${one ? ' asamada' : ''}${n ? ' bekleyenli' : ''}`} id={bolumKimligi(baslik)} open={one || n > 0}>
    <summary data-bolum={b}><span className="kt-ad">{tamam ? `✓ ${baslik}` : baslik}</span>{one && <em className="rozet yesil">Bu Aşamada</em>}{n > 0 && <em className="rozet kirmizi">{n} Bekleyen</em>}</summary>
    <Talimat b={b} />{/* EKSD-29 (CEO 22.12.2026): dosya ayrıntısında blok zaten kapalı açılan kutudur; içerik ikinci kutuya alınmaz (iç içe kutu tek kata iner). */}<div className="blok-duz"><ZorunluNotu />{children}</div>
  </details>;
}

/** Konu sayfasının bir bölümü. roller: bölümün okuma uç noktasının sunucuda açık olduğu roller (yoksa sayfaya erişen herkes); acik: bölüm zaten kendi açılır kutusudur, sarmalanmaz; ac: bölüm açık başlar. */
export interface KonuBolumu { b: string; el: ReactNode; roller?: readonly string[]; acik?: boolean; ac?: boolean }

/**
 * EKS-3: konu sayfası (Sistem Ayarları, Bilgi Güvenliği, Hukuk, Yönetim, İK, Müşteri ve Paydaş, Göstergeler, Tahsilat).
 * En üstte tek satır yönlendirme; yalnız rolün yetkili olduğu bölümler yüklenir; bölümler kapalı başlar, bekleyen işi olan bölüm açık başlar ve "n Bekleyen" rozetini taşır.
 */
/**
 * EKS-6 (CEO 19.12.2026): haric verilen bölümler bu sayfada gösterilmez (kişinin başka bir ekranında, ör. Muhasebe ve Finans sekmelerinde durduğu için);
 * bekleyen verilirse bölüm başlıklarındaki bekleyen iş sayıları kart türü eşlemesi yerine bundan okunur; bas verilirse sayfa başındaki tek satır onun yerine kullanılır.
 */
/** EKSD-28 (CEO 22.12.2026): tekTalimat verilirse sayfada tek "Nasıl kullanılır?" çubuğu kalır (bas içinde); bölümlerin açıklaması başlıktaki ? düğmesiyle açılır. */
export function KonuSayfasi({ baslik, sayfa, yonlendirme, bolumler, ust, haric, bekleyen, bas, tekTalimat = false }: { baslik: string; sayfa: string; yonlendirme: string; bolumler: KonuBolumu[]; ust?: ReactNode; haric?: readonly string[]; bekleyen?: Readonly<Record<string, number>>; bas?: ReactNode; tekTalimat?: boolean }) {
  const c = useContext(OturumBaglami);
  const gorunen = bolumler.filter((x) => (!x.roller || !c || x.roller.some((r) => c.roller.includes(r))) && !haric?.includes(x.b));
  const bek = bekleyen ?? (c ? bekleyenSayilari(c.kartlar, sayfa) : {});
  const ilk = gorunen.find((x) => (bek[x.b] ?? 0) > 0);
  const toplam = gorunen.reduce((t, x) => t + (bek[x.b] ?? 0), 0);
  return <>
    <h1>{baslik}</h1>
    {bas !== undefined ? bas : gorunen.length === 0 ? null : ilk
      ? <SiradakiAdim tekSatir acil baslik="Sıradaki Adım" metin={`${ilk.b} bölümünde ${bek[ilk.b]} iş sizi bekliyor${toplam > bek[ilk.b]! ? `; bu sayfada toplam ${toplam} bekleyen iş var` : ''}.`} dugme="Bölüme Git" tikla={() => bolumeGit(bolumKimligi(ilk.b))} />
      : <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin={yonlendirme} />}
    {ust}
    {gorunen.length === 0 ? <Bos m="Bu sayfada rolünüze açık bölüm bulunmamaktadır." adim="Bir bölüme erişmeniz gerekiyorsa Kurumsal Hizmetler altındaki Erişim Talebi sayfasından talep açınız." />
      : gorunen.map((x) => x.acik ? <Fragment key={x.b}>{x.el}</Fragment> : <KonuKatla key={x.b} b={x.b} n={bek[x.b] ?? 0} ac={x.ac} tekTalimat={tekTalimat}>{x.el}</KonuKatla>)}
  </>;
}

/**
 * Kapalı açılan konu bölümü. Kapalıyken içerik yüklenmez; ilk açılışta yüklenir ve sonra açık kapalı fark etmeden yerinde kalır.
 * İçerik kendi başlığını taşıyorsa aynı başlık iki kez görünmesin diye içteki ilk başlık gizlenir; içerik açılır kutuysa kendiliğinden açılır ve özet bilgisi başlığa taşınır.
 * Bölüm boş kalırsa "İlk Adım" yönlendirmesi gösterilir.
 */
export function KonuKatla({ b, n, ac = false, tekTalimat = false, children }: { b: string; n: number; ac?: boolean; tekTalimat?: boolean; children: ReactNode }) {
  const [yuklendi, setYuklendi] = useState(ac || n > 0);
  const govde = useRef<HTMLDivElement>(null); const [ek, setEk] = useState(''); const [bos, setBos] = useState(false); const [icBaslik, setIcBaslik] = useState(false);
  useEffect(() => { if (n > 0) setYuklendi(true); }, [n]);
  useEffect(() => {
    const g = govde.current; if (!yuklendi || !g) return;
    let zaman = 0;
    const bak = () => {
      const d = g.querySelector<HTMLDetailsElement>(':scope > details');
      if (d && !d.dataset.katla) { d.dataset.katla = '1'; d.open = true; }
      setEk(d?.querySelector(':scope > summary .oz-ek')?.textContent?.trim() ?? '');
      // İçteki ilk başlık bölüm adıyla aynı değilse (birden çok alt bölümlü içerik) alt başlık olarak kalır.
      const ilk = g.firstElementChild; const t = ilk?.classList.contains('bolum') ? (ilk.firstChild?.textContent ?? '').trim() : b; setIcBaslik(t !== b && !t.startsWith(`${b} `));
      window.clearTimeout(zaman); const dolu = g.childElementCount > 0; if (dolu) setBos(false); else zaman = window.setTimeout(() => setBos(g.childElementCount === 0), 1500);
    };
    bak(); const m = new MutationObserver(bak); m.observe(g, { childList: true, subtree: true, characterData: true });
    return () => { m.disconnect(); window.clearTimeout(zaman); };
  }, [yuklendi]);
  return <details className={`katla konu-katla${n ? ' bekleyenli' : ''}`} id={bolumKimligi(b)} open={ac || n > 0} onToggle={(e) => { if (e.currentTarget.open) setYuklendi(true); }}>
    <summary data-bolum={b}><span className="kt-ad">{b}</span>{ek && <span className="oz-ek">{ek}</span>}{n > 0 && <em className="rozet kirmizi">{n} Bekleyen</em>}{tekTalimat && BOLUM_ACIKLAMA[b] && <SoruIpucu metin={BOLUM_ACIKLAMA[b]!} etiket={`${b} hakkında açıklama`} />}</summary>
    {yuklendi && <>{!tekTalimat && <Talimat b={b} />}<div className={`katla-govde${icBaslik ? ' ic-baslik' : ''}`} ref={govde}>{children}</div>
      {bos && <Bos m="Bu bölümde şu an gösterilecek kayıt bulunmamaktadır." adim="Yeni kayıt oluştuğunda burada listelenir; ne yapacağınızı Nasıl Kullanılır? açıklamasında bulursunuz." />}</>}
  </details>;
}

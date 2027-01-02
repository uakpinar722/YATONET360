import { useEffect, useRef, useState } from 'react';
import { basHarfBuyuk } from './Yazim';
import { DurumSatiri } from './DurumSatiri';
import { veIle } from './tamamlanacak';
/**
 * ZOR-1 (CEO kuralı, programın tamamı): "zorunlu alanları tamamlayınız" gibi genel ileti yazılmaz; eksik alanlar adıyla sayılır.
 * Zorunlu alanın etiketinde kırmızı * bulunur (stil.css: label + [required] kendiliğinden; Zorunlu bileşeni elle). Birden çok koşula bağlı
 * düğmenin yanında canlı "Eksik: …" satırı durur; eksikle basılınca ilk eksik alana kaydırılır ve imleç oraya konur.
 */
export type EksikAlan = { ad: string; id: string; dolu: boolean };

/**
 * K32 (U1-003, U1-052; dış kullanıcı dil üslubu, CEO 01.01.2027): oturumdaki kullanıcının üslubu. İç kullanıcıda kısa ve net ("Kaydedilemez: 2 Bilgi Eksik"),
 * müşteri tarafında (yat sahibi, sigorta, eksper, acente, kurum) en nazik, çözüm ortağı ve tedarikçide saygılı ve yönlendirici. Panel oturum açılınca ayarlar.
 */
export type Uslup = 'ic' | 'musteri' | 'ortak';
export const KULLANICI_USLUBU: { tur: Uslup } = { tur: 'ic' };
export const uslupBelirle = (grup: string | undefined): Uslup => (!grup || grup === 'LGM İç Rolü' ? 'ic' : /İş Birliği Firması|Tedarikçi|Tesis Yetkilisi/.test(grup) ? 'ortak' : 'musteri');

/**
 * U2-015, U2-019 (K37): eksik satırı yalnız kullanıcının kullandığı formda görünür. Form kabı eksik satırının en yakın form, fieldset, form kutusu, açılır bölüm veya blok
 * kabıdır; başka bir forma yazmak bu satırı açmaz (önceden sayfadaki her giriş bütün gizli satırları açıyordu). İç kullanıcıda formda yazılı bir alan varsa satır
 * baştan görünür; hiç kullanılmamış (boş) yan formda görünmez. Dış kullanıcıda ilk girişte görünür.
 */
const KAP = 'form, fieldset, .form-kutu, details, .blok, .ozet, section';
const kabi = (c: HTMLElement | null) => (c?.parentElement?.closest<HTMLElement>(KAP) ?? c?.parentElement ?? null);
const kapDolu = (k: HTMLElement) => [...k.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file])')].some((x) => x.value.trim() !== '');

/** Etiketin yanındaki kırmızı yıldız (required özniteliği verilemeyen alanlar için: belge seçici, liste). */
export function Zorunlu() { return <span className="zorunlu-yildiz" aria-hidden="true"> *</span>; }

/**
 * NET-1 (CEO 30.12.2026): düğmenin yanındaki eksik satırı sarı durum satırıdır (DurumSatiri dikkat): kalın ilk cümle işlemin tamamlanamadığını ve kaç bilginin
 * eksik olduğunu söyler ("Kabul kaydedilemez: 2 bilgi eksik."), ardından eksikler sade ve küçük harfle sayılır; alanlar verilirse "Eksikleri Tamamla" ilk eksik
 * alana götürür. eylem verilmezse "Bu işlem tamamlanamaz" yazılır. Boşsa hiçbir şey çizilmez.
 */
export function EksikSatiri({ eksik, onek, eylem, alanlar, git, kucuk = true, cipGit = false }: { /** DSB-1 (CEO 31.12.2026): true ise "Eksikleri Tamamla" düğmesi yerine eksik alan çipine basınca o alana gidilir (kapalı Kaydet ile aynı şey iki kez söylenmez). */ cipGit?: boolean; eksik: string[]; /** Eski çağrılar için: "Günü Kapatmak için Eksik" gibi önek eylem yerine kullanılır. */ onek?: string; eylem?: string; alanlar?: EksikAlan[]; git?: () => void; /** Adlar olduğu gibi yazılır (rol adları büyük harfle kalır). */ kucuk?: boolean }) {
  // K35-Y3: başarılı kayıttan sonra form boşalınca (kullanıcı yazmadan eksik sayısı artınca) satır gizlenir; kullanıcı bir alana yazınca ya da eksik azalınca yeniden görünür.
  const onceki = useRef(eksik.length); const capa = useRef<HTMLSpanElement>(null); const sonGirdi = useRef(0);
  const [gizli, setGizli] = useState(true); // dış kullanıcıda form açılır açılmaz (ya da kayıttan sonra yeniden kurulunca) uyarı çıkmaz; ilk girişte görünür
  useEffect(() => { if (KULLANICI_USLUBU.tur === 'ic') { const k = kabi(capa.current); setGizli(k ? !kapDolu(k) : false); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Yalnız bu satırın form kabındaki giriş sayılır (U2-015).
  // U2-034 (K37): müşteri tarafında seçim (ör. kayıtlı yatı seçmek formu doldurur) uyarıyı açmaz; yalnız yazı alanına giriş açar.
  useEffect(() => { const f = (e: Event) => { const k = kabi(capa.current); if (KULLANICI_USLUBU.tur === 'musteri' && e.target instanceof HTMLSelectElement) return; if (k && e.target instanceof Node && k.contains(e.target)) { sonGirdi.current = Date.now(); setGizli(false); } };
    document.addEventListener('input', f, true); document.addEventListener('change', f, true); return () => { document.removeEventListener('input', f, true); document.removeEventListener('change', f, true); }; }, []);
  // K35-Y3: başarılı kayıttan sonra form boşalınca (bu formda yazmadan eksik sayısı artınca) satır gizlenir; eksik azalınca ya da bu forma yazılınca yeniden görünür.
  useEffect(() => { if (eksik.length > onceki.current && Date.now() - sonGirdi.current > 600) setGizli(true); else if (eksik.length < onceki.current && sonGirdi.current) setGizli(false); onceki.current = eksik.length; }, [eksik.length]);
  if (!eksik.length || gizli) return <span ref={capa} className="eksik-capa" hidden />;
  // CEO 31.12.2026: başlık büyük harf kuralıyla (ör. "Öncelik Değiştirilemez: 1 Bilgi Eksik").
  const u = KULLANICI_USLUBU.tur; const bilgi = eksik.length > 1 ? 'bilgileri' : 'bilgiyi';
  const bas = u === 'musteri' ? `Lütfen şu ${bilgi} tamamlamanızı rica ederiz` : u === 'ortak' ? `Lütfen şu ${bilgi} girmenizi rica ederiz` // K32: dış kullanıcıda "Kaydedilemez / Bilgi Eksik" yazılmaz
    : `${basHarfBuyuk(eylem ?? (onek ? onek.replace(/ için Eksik$/, '').replace(/^Eksik$/, '') || 'Bu İşlem Tamamlanamaz' : 'Bu İşlem Tamamlanamaz'))}: ${eksik.length} Bilgi Eksik`;
  const tikla = git ?? (alanlar?.length ? () => { ilkEksigeGit(alanlar); } : undefined);
  // NET-1 B: eksik alanlar çip olarak (ekran etiketi biçiminde); rol adı gibi özel adlar (kucuk={false}) cümleyle yazılır.
  if (cipGit && alanlar?.length && kucuk) return <><span ref={capa} className="eksik-capa" hidden /><DurumSatiri tur="dikkat" className="eksik-durum" bas={bas} alanlar={eksik} cipTikla={(x) => { const a = alanlar.find((y) => y.ad === x); if (a) ilkEksigeGit([a]); }} /></>;
  return <><span ref={capa} className="eksik-capa" hidden /><DurumSatiri tur="dikkat" className="eksik-durum" bas={bas} alanlar={kucuk ? eksik : undefined} dugme={tikla ? <button type="button" className="btn2 kucuk birincil" onClick={tikla}>Eksikleri Tamamla</button> : undefined}>
    {kucuk ? null : `Eksik: ${veIle(eksik)}.`}
  </DurumSatiri></>;
}

/** Doldurulmamış alanlar (sırayla). */
export const eksikAlanlar = (l: EksikAlan[]) => l.filter((a) => !a.dolu);

/** İlk eksik alana kaydırır ve odaklar; eksik yoksa false döner (işlem sürer). */
export function ilkEksigeGit(l: EksikAlan[]): boolean {
  const e = eksikAlanlar(l)[0];
  if (!e) return false;
  const el = document.getElementById(e.id) as HTMLElement | null;
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const odak = el.matches('input, select, textarea, button, [tabindex]') ? el : el.querySelector<HTMLElement>('input, select, textarea, button');
    odak?.focus({ preventScroll: true });
  }
  return true;
}

/** API yanıtındaki eksik alan adları (hata gövdesinde eksik: string[]); yoksa boş liste. */
export const yanitEksikleri = (h: unknown): string[] => {
  const e = (h as { eksik?: unknown } | null)?.eksik;
  return Array.isArray(e) ? e.filter((x): x is string => typeof x === 'string') : [];
};

/** RNK-1 (CEO 30.12.2026): etiketteki "(İsteğe Bağlı)" eki küçük gri yazıyla gösterilir (label .istege-bagli). */
export function EtiketMetni({ metin }: { metin: string }) {
  const n = metin.indexOf(' (İsteğe Bağlı)');
  return n < 0 ? <>{metin}</> : <>{metin.slice(0, n)} <span className="istege-bagli">(İsteğe Bağlı)</span>{metin.slice(n + 15)}</>;
}

/**
 * NET-1 D (CEO 30.12.2026): kartta eksik bilgi tek gruplu sarı bloktur: "⚠ 2 eksik bilgi:" başlığı ve madde işaretli alanlar aynı kutuda, sığarsa tek satırda,
 * sığmazsa kutunun içinde alt satıra geçer; en çok 3 alan, sonra "+n diğer". Eksik yoksa çizilmez. Diğer bilgi çipleri (Sigortasız vb.) bu bloğun dışında, ayrı satırdadır.
 */
export function EksikBlok({ alanlar, enCok = 3 }: { alanlar: string[]; enCok?: number }) {
  if (!alanlar.length) return null;
  return <div className="eksik-blok" role="note" aria-label={`${alanlar.length} Eksik Bilgi: ${alanlar.join(', ')}`}>
    <b className="eb-baslik"><span aria-hidden="true">⚠ </span>{alanlar.length} Eksik Bilgi:</b>
    <ul className="eb-liste">{alanlar.slice(0, enCok).map((a) => <li key={a}>{a}</li>)}{alanlar.length > enCok && <li className="eb-diger">+{alanlar.length - enCok} diğer</li>}</ul>
  </div>;
}

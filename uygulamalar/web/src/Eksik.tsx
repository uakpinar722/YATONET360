import { virgulle } from './ceviri';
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
 * U2-015, U2-019 (K37); U2-015, Y-03, Y-04 (K38): eksik uyarısı yalnız gönderim denemesinde. Satırın form kabı en yakın form, fieldset, form kutusu, açılır bölüm veya
 * blok kabıdır; satıra bağlı düğme, kapta satırdan sonra gelen ilk düğmedir. Sarı satır (ve onun anlık iletisi) yalnız bu düğmeye basılınca ya da form gönderilince
 * görünür; yazı yazmak, başka forma dokunmak ya da aynı kaptaki başka düğme açmaz. Başarılı kayıttan sonra boşalan form susar. Bağlı düğme kapalıysa yanında kısa,
 * sessiz bir not neyin eksik olduğunu söyler (durum satırı değildir, anlık ileti üretmez); yazılmakta olan alan bu notta sayılmaz. İç kullanıcıda not yalnız kullanılan
 * formda görünür (boş yan formlar sade kalır); dış kullanıcıda form açılınca görünür.
 */
const KAP = 'form, fieldset, .form-kutu, details, .blok, .ozet, section';
const kabi = (c: HTMLElement | null) => (c?.parentElement?.closest<HTMLElement>(KAP) ?? c?.parentElement ?? null);
/** Satırın bağlı olduğu düğme: kapta satırdan sonra gelen ilk düğme (eksik satırının kendi düğmesi hariç); yoksa kaptaki son düğme. */
const bagliDugme = (c: HTMLElement | null): HTMLButtonElement | null => {
  const k = kabi(c); if (!c || !k) return null;
  const l = [...k.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('.eksik-durum, .eksik-ipucu'));
  return l.find((b) => Boolean(c.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)) ?? l.at(-1) ?? null;
};
/** Odaktaki alanın etiketi (yazılmakta olan alan eksik notunda sayılmaz). */
const alanEtiketi = (e: Element): string => { const x = e as HTMLInputElement; return ((x.labels?.[0]?.innerText ?? x.getAttribute('aria-label') ?? x.placeholder ?? '') as string).replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ').trim(); };

/** Etiketin yanındaki kırmızı yıldız (required özniteliği verilemeyen alanlar için: belge seçici, liste). */
export function Zorunlu() { return <span className="zorunlu-yildiz" aria-hidden="true"> *</span>; }

/**
 * NET-1 (CEO 30.12.2026): düğmenin yanındaki eksik satırı sarı durum satırıdır (DurumSatiri dikkat): kalın ilk cümle işlemin tamamlanamadığını ve kaç bilginin
 * eksik olduğunu söyler ("Kabul kaydedilemez: 2 bilgi eksik."), ardından eksikler sade ve küçük harfle sayılır; alanlar verilirse "Eksikleri Tamamla" ilk eksik
 * alana götürür. eylem verilmezse "Bu işlem tamamlanamaz" yazılır. Boşsa hiçbir şey çizilmez.
 */
export function EksikSatiri({ eksik, onek, eylem, alanlar, git, kucuk = true, cipGit = false, secim = false, yan = false }: { /** U2-015 (K41): isteğe bağlı yan form (ekip kartı, teknik durum notu, parça girişi); kapalı düğme notu dış kullanıcıda da yalnız forma dokununca görünür, ana adım formları (ör. Fatura Bilgisi, Y-04) aynen. */ yan?: boolean; /** U5 (K40): eksik yalnız işaretleme/seçimse müşteriye "seçiniz" denir. */ secim?: boolean; /** DSB-1 (CEO 31.12.2026): true ise "Eksikleri Tamamla" düğmesi yerine eksik alan çipine basınca o alana gidilir (kapalı Kaydet ile aynı şey iki kez söylenmez). */ cipGit?: boolean; eksik: string[]; /** Eski çağrılar için: "Günü Kapatmak için Eksik" gibi önek eylem yerine kullanılır. */ onek?: string; eylem?: string; alanlar?: EksikAlan[]; git?: () => void; /** Adlar olduğu gibi yazılır (rol adları büyük harfle kalır). */ kucuk?: boolean }) {
  const onceki = useRef(eksik.length); const capa = useRef<HTMLSpanElement>(null); const sonGirdi = useRef(0);
  const [deneme, setDeneme] = useState(false); // gönderim denemesi (bağlı düğmeye basıldı ya da form gönderildi): yalnız o zaman sarı satır
  const [kayitSonrasi, setKayitSonrasi] = useState(false); // K35-Y3: başarılı kayıttan sonra boşalan form susar; bu forma yazılınca kalkar
  const [dokunuldu, setDokunuldu] = useState(false); const [dugmeKapali, setDugmeKapali] = useState(false); const [odak, setOdak] = useState('');
  // İç kullanıcıda not yalnız kişi bu forma odaklanınca ya da yazınca görünür (önceden dolu gelen alanlar formu kullanılmış saymaz; ilgisiz yan form sessiz kalır).
  useEffect(() => { setDugmeKapali(Boolean(bagliDugme(capa.current)?.disabled)); }); // her çizimde: düğmenin kapalı olup olmadığı (değişmezse yeniden çizim olmaz)
  useEffect(() => {
    const icinde = (e: Event) => { const k = kabi(capa.current); return Boolean(k && e.target instanceof Node && k.contains(e.target)); };
    const tik = (e: Event) => { const d = bagliDugme(capa.current); if (d && e.target instanceof Node && d.contains(e.target)) { setDeneme(true); setKayitSonrasi(false); } };
    const gonder = (e: Event) => { if (icinde(e)) { setDeneme(true); setKayitSonrasi(false); } };
    // Alanın formu: alandan sonra gelen ilk eksik satırı bu satırsa alan bu forma aittir (aynı kaptaki başka form, ör. Hukuk Kararı Önerisi, bu satırı açmaz).
    const buForm = (e: Event) => { if (!icinde(e) || !(e.target instanceof Node)) return false; const k = kabi(capa.current); if (!k) return true; const t = e.target; const sonra = [...k.querySelectorAll('.eksik-capa')].find((c) => Boolean(t.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); return sonra === capa.current; };
    const girdi = (e: Event) => { if (!buForm(e)) return; if (KULLANICI_USLUBU.tur === 'musteri' && e.target instanceof HTMLSelectElement) return; /* U2-034 */ sonGirdi.current = Date.now(); setKayitSonrasi(false); setDokunuldu(true); };
    const odakGir = (e: Event) => { if (buForm(e) && e.target instanceof Element) { setDokunuldu(true); setOdak(alanEtiketi(e.target)); } };
    const odakCik = (e: Event) => { if (icinde(e)) setOdak(''); };
    document.addEventListener('click', tik, true); document.addEventListener('submit', gonder, true); document.addEventListener('input', girdi, true); document.addEventListener('change', girdi, true);
    document.addEventListener('focusin', odakGir, true); document.addEventListener('focusout', odakCik, true);
    return () => { document.removeEventListener('click', tik, true); document.removeEventListener('submit', gonder, true); document.removeEventListener('input', girdi, true); document.removeEventListener('change', girdi, true); document.removeEventListener('focusin', odakGir, true); document.removeEventListener('focusout', odakCik, true); };
  }, []);
  // K35-Y3: bu formda yazmadan eksik sayısı artarsa (başarılı kayıttan sonra form boşaldı) sarı satır ve not susar; eksik kalmayınca deneme sıfırlanır.
  // U4-Y01 (K39): bağlı düğmeye basıldıktan (deneme) sonra eksik sayısı artarsa form başarılı kayıttan sonra boşalmıştır; son yazmanın üzerinden 600 ms geçmemiş olsa da susar.
  useEffect(() => { if (eksik.length > onceki.current && (deneme || Date.now() - sonGirdi.current > 600)) { setDeneme(false); setKayitSonrasi(true); } if (!eksik.length) setDeneme(false); onceki.current = eksik.length; }, [eksik.length]);
  const u0 = KULLANICI_USLUBU.tur;
  const bosaldi = deneme && eksik.length > onceki.current; // U4-Y01: boşalma ilk çizimde de susar (etki çalışmadan sarı satır ve anlık ileti bir kez görünüyordu)
  if (!eksik.length || kayitSonrasi || bosaldi) return <span ref={capa} className="eksik-capa" hidden />;
  if (!deneme) {
    // Y-04 (K38): kapalı düğmenin yanında kısa ve nazik not (yazılmakta olan alan hariç); iç kullanıcıda yalnız kullanılan formda.
    // ÇEV-1 (K43): seçiniz/doldurunuz fiili ayrı kalıpta; tek kalıpta fiil yer tutucuya düşüp İngilizce ekranda Türkçe kalıyordu.
    const gorunen = eksik.filter((x) => !odak || !(odak === x || odak.startsWith(x) || x.startsWith(odak)));
    if (!dugmeKapali || !gorunen.length || ((u0 === 'ic' || yan) && !dokunuldu)) return <span ref={capa} className="eksik-capa" hidden />;
    const m = u0 === 'musteri' ? (secim ? `Devam edebilmeniz için lütfen şunları seçiniz: ${veIle(gorunen)}.` : `Devam edebilmeniz için lütfen şunları doldurunuz: ${veIle(gorunen)}.`) : u0 === 'ortak' ? `Göndermek için gerekli bilgiler: ${veIle(gorunen)}.` : `Eksik: ${veIle(gorunen)}.`;
    return <><span ref={capa} className="eksik-capa" hidden /><span className="eksik-ipucu">{m}</span></>;
  }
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
  return <div className="eksik-blok" role="note" aria-label={`${alanlar.length} Eksik Bilgi: ${virgulle(alanlar)}`}>
    <b className="eb-baslik"><span aria-hidden="true">⚠ </span>{alanlar.length} Eksik Bilgi:</b>
    <ul className="eb-liste">{alanlar.slice(0, enCok).map((a) => <li key={a}>{a}</li>)}{alanlar.length > enCok && <li className="eb-diger">+{alanlar.length - enCok} diğer</li>}</ul>
  </div>;
}

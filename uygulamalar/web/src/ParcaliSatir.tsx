import { basHarfBuyuk } from './Yazim';
/**
 * CEO 11.12.2026: "a · b · c" biçimindeki bilgi satırı; kısa parçalar ayraçlı bilgi satırı olur, uzun cümle altta düz metin kalır.
 * "Etiket: değer" biçimli parça (Gerekli kanıt, Beklenen eylem, Hedef zaman …) etiketli bilgi şeridi olur. Her parçanın ilk harfi büyük gösterilir.
 * Kısa parça: 30 karakteri geçmeyen ve nokta ile bitmeyen parça.
 */
const ilk = (m: string) => m.replace(/^(\s*)(\p{L})/u, (_t, o: string, h: string) => o + h.toLocaleUpperCase('tr-TR'));
const basHarf = (m: string) => basHarfBuyuk(m); // CEO 14.12.2026: bağlaçlar küçük
/**
 * CEO 14.12.2026: birden çok cümleli açıklama tek paragraf değil, zebra satırlı liste olur. Aynı etiketle başlayan cümleler
 * (ör. art arda "Firma fiyatı geldi: …") tek satırda birleşir. Cümle sonu: nokta + boşluk + büyük harf ("Rev.1" bölünmez).
 */
export function cumleler(m: string): { etiket: string | null; degerler: string[] }[] {
  const l: { etiket: string | null; degerler: string[] }[] = [];
  for (const c of m.split(/(?<=[.!?])\s+(?=[\p{Lu}0-9])/u).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean)) {
    const e = /^([^:]{2,40}):\s+(.+)$/su.exec(c); const et = e ? e[1]!.trim() : null; const d = e ? e[2]!.trim() : c;
    const o = et ? l.find((x) => x.etiket === et) : undefined;
    if (o) o.degerler.push(d); else l.push({ etiket: et, degerler: [d] });
  }
  return l;
}
const ETIKETLI = /^([^:·]{2,28}):\s+(.+)$/s;
/** CEO 11.12.2026: etiketinde "tarih" geçen parça tarih şeridi; gerekçe / uyarı / hatırlatma parçası dikkat çeken ikaz şeridi olur. */
const IKAZ = /^(gerekçe|uyarı|hatırlatma|dikkat)$/iu;
const etiketSinifi = (e: string) => (IKAZ.test(e.trim()) ? ' pe-ikaz' : /tarih/iu.test(e) ? ' pe-tarih' : '');
const SIMGE: Record<string, string> = { ' pe-ikaz': 'M12 2 1 21h22L12 2zm1 15h-2v2h2v-2zm0-7h-2v5h2v-5z', ' pe-tarih': 'M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zm-2 8h14v10H5V10z' };
export function ParcaliSatir({ metin, parcalar }: { metin?: string | null; parcalar?: (string | number | null | undefined | false)[] }) {
  const l = (parcalar ?? (metin ?? '').split(' · ')).filter((x): x is string | number => x !== null && x !== undefined && x !== false && String(x).trim() !== '').map((x) => ilk(String(x).trim()));
  if (!l.length) return null;
  const etiketli = l.filter((x) => ETIKETLI.test(x) && !/^https?$/i.test(x.split(':')[0]!));
  const digerleri = l.filter((x) => !etiketli.includes(x));
  const kisa = (x: string) => x.length <= 30 && !/[.!?]$/.test(x);
  const rozet = digerleri.filter(kisa); const uzun = digerleri.filter((x) => !kisa(x));
  return <div className="parcali">
    {rozet.length > 0 && <div className="ps-rozetler">{rozet.map((x, n) => <span key={n} className="ps-rozet">{x}</span>)}</div>}
    {uzun.map((x, n) => { const c = cumleler(x); return c.length > 1
      ? <ul key={`u${n}`} className="ps-liste">{c.map((y, i) => <li key={i}>{y.etiket ? <><b>{y.etiket}</b>{y.degerler.join(', ')}</> : y.degerler[0]}</li>)}</ul>
      : <div key={`u${n}`} className="ps-metin">{x}</div>; })}
    {etiketli.map((x, n) => { const m = x.match(ETIKETLI)!; const k = etiketSinifi(m[1]!); return <div key={`e${n}`} className={`ps-etiketli${k}`} role={k === ' pe-ikaz' ? 'note' : undefined}>
      {k && <svg className="pe-simge" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d={SIMGE[k]} fill="currentColor" /></svg>}<span className="pe-et">{basHarf(m[1]!.trim())}</span><span className="pe-deger">{ilk(m[2]!.trim())}</span></div>; })}
  </div>;
}
/** Bilgi satırında boş (null / undefined) değer yazılmaz. */
export const yz = (v: unknown) => (v === null || v === undefined ? '' : String(v));

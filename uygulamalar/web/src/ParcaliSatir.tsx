/**
 * CEO 11.12.2026: "a · b · c" biçimindeki bilgi satırı; kısa parçalar ayraçlı bilgi satırı olur, uzun cümle altta düz metin kalır.
 * "Etiket: değer" biçimli parça (Gerekli kanıt, Beklenen eylem, Hedef zaman …) etiketli bilgi şeridi olur. Her parçanın ilk harfi büyük gösterilir.
 * Kısa parça: 30 karakteri geçmeyen ve nokta ile bitmeyen parça.
 */
const ilk = (m: string) => m.replace(/^(\s*)(\p{L})/u, (_t, o: string, h: string) => o + h.toLocaleUpperCase('tr-TR'));
const basHarf = (m: string) => m.replace(/(^|\s)(\p{L})/gu, (_t, o: string, h: string) => o + h.toLocaleUpperCase('tr-TR'));
const ETIKETLI = /^([^:·]{2,28}):\s+(.+)$/s;
export function ParcaliSatir({ metin, parcalar }: { metin?: string | null; parcalar?: (string | number | null | undefined | false)[] }) {
  const l = (parcalar ?? (metin ?? '').split(' · ')).filter((x): x is string | number => x !== null && x !== undefined && x !== false && String(x).trim() !== '').map((x) => ilk(String(x).trim()));
  if (!l.length) return null;
  const etiketli = l.filter((x) => ETIKETLI.test(x) && !/^https?$/i.test(x.split(':')[0]!));
  const digerleri = l.filter((x) => !etiketli.includes(x));
  const kisa = (x: string) => x.length <= 30 && !/[.!?]$/.test(x);
  const rozet = digerleri.filter(kisa); const uzun = digerleri.filter((x) => !kisa(x));
  return <div className="parcali">
    {rozet.length > 0 && <div className="ps-rozetler">{rozet.map((x, n) => <span key={n} className="ps-rozet">{x}</span>)}</div>}
    {uzun.map((x, n) => <div key={`u${n}`} className="ps-metin">{x}</div>)}
    {etiketli.map((x, n) => { const m = x.match(ETIKETLI)!; return <div key={`e${n}`} className="ps-etiketli"><span className="pe-et">{basHarf(m[1]!.trim())}</span><span className="pe-deger">{ilk(m[2]!.trim())}</span></div>; })}
  </div>;
}
/** Bilgi satırında boş (null / undefined) değer yazılmaz. */
export const yz = (v: unknown) => (v === null || v === undefined ? '' : String(v));

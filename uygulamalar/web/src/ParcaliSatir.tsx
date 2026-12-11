/**
 * CEO 11.12.2026: "a · b · c" biçimindeki bilgi satırı; kısa parçalar (kod, sayı, tarih, kişi) rozet olur, uzun cümle altta düz metin kalır.
 * Her parçanın ilk harfi büyük gösterilir. Kısa parça: 30 karakteri geçmeyen ve nokta ile bitmeyen parça.
 */
const ilk = (m: string) => m.replace(/^(\s*)(\p{L})/u, (_t, o: string, h: string) => o + h.toLocaleUpperCase('tr-TR'));
export function ParcaliSatir({ metin, parcalar }: { metin?: string | null; parcalar?: (string | number | null | undefined | false)[] }) {
  const l = (parcalar ?? (metin ?? '').split(' · ')).filter((x): x is string | number => x !== null && x !== undefined && x !== false && String(x).trim() !== '').map((x) => ilk(String(x).trim()));
  if (!l.length) return null;
  const kisa = (x: string) => x.length <= 30 && !/[.!?]$/.test(x);
  const rozet = l.filter(kisa); const uzun = l.filter((x) => !kisa(x));
  return <div className="parcali">
    {rozet.length > 0 && <div className="ps-rozetler">{rozet.map((x, n) => <span key={n} className="ps-rozet">{x}</span>)}</div>}
    {uzun.map((x, n) => <div key={n} className="ps-metin">{x}</div>)}
  </div>;
}

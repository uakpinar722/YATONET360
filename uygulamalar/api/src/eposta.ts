/**
 * EPS-1 (29.12.2026): dış adreslerin tek e-posta doğrulayıcısı. Boşluk kırpılır, küçük harfe çevrilir; sonda nokta, ardışık nokta, @ çevresinde nokta,
 * boşluk ve en az iki harfli olmayan üst alan adı reddedilir. Geçerliyse normalleştirilmiş adres, değilse null döner.
 * Örnek: "Eksper@Deneme.yatonet.local." → null (sonda nokta); " Ali@Ornek.com " → "ali@ornek.com".
 */
export function epostaNormal(girdi: string | null | undefined): string | null {
  const e = String(girdi ?? '').trim().toLocaleLowerCase('en');
  if (!e || e.length > 254) return null;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e)) return null;
  if (/\.\./.test(e) || /^\.|\.@|@\.|\.$/.test(e) || /(^|\.)-|-(\.|$)/.test(e.split('@')[1]!)) return null;
  return e;
}
/** Geçerli e-posta mı (normalleştirmeden). */
export const epostaGecerli = (girdi: string | null | undefined) => epostaNormal(girdi) !== null;

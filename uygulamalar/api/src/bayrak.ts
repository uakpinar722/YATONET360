/**
 * DNT-153: bayrak serbest metindir; Türk bayrağı tek kuralla tanınır (vergi, gümrük ve yabancı yat belgeleri aynı sonucu verir).
 * Büyük/küçük harf, boşluk, nokta ve Türkçe karakter farkı gözetilmez: "TÜRKİYE", "Türkiye Cumhuriyeti", "Turkish", "TR", "T.C." Türk bayrağıdır.
 */
const TURK = new Set(['tr', 'tc', 'turk', 'turkiye', 'turkey', 'turkish', 'turkiyecumhuriyeti', 'republicofturkiye', 'republicofturkey']);
export function turkBayrakliMi(bayrak: string | null | undefined): boolean {
  return TURK.has(String(bayrak ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ü/g, 'u').replace(/[^a-z]/g, ''));
}
/** Bayrak girilmiş ve Türk bayrağı değilse yabancı bayraklıdır; boş bayrak yabancı sayılmaz. */
export const yabanciBayrakliMi = (bayrak: string | null | undefined) => Boolean(String(bayrak ?? '').trim()) && !turkBayrakliMi(bayrak);

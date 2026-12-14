/** CEO 14.12.2026: başlıkta her kelimenin ilk harfi büyük; bağlaçlar (ve, veya, ile, ya, da/de, ki, mi) küçük kalır. İlk kelime her zaman büyük. */
const BAGLAC = new Set(['ve', 'veya', 'ile', 'ya', 'da', 'de', 'ki', 'mi']);
const DAR = /(^|[\s(])(\p{L}+)/gu;
const GENIS = /(^|[\s(/-])(\p{L}+)/gu;
export const basHarfBuyuk = (m: string, genis = false) => m.replace(genis ? GENIS : DAR, (_t, o: string, w: string, ofs: number) =>
  ofs > 0 && BAGLAC.has(w.toLocaleLowerCase('tr-TR')) ? o + w.toLocaleLowerCase('tr-TR') : o + w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1));

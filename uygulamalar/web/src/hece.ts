/**
 * CEO 11.12.2026: iki yana yaslı Türkçe metinde satır arası boşluklar büyümesin diye uzun kelimelere görünmez bölme noktası (U+00AD) konur;
 * tarayıcı yalnız satır sonunda gerekirse tireyle böler. Türkçe hece kuralı: iki ünlü arasındaki tek ünsüz sonraki heceye, ünsüz kümesinin
 * son ünsüzü sonraki heceye geçer; yan yana iki ünlü ayrı hecedir. Büyük harfli adlar (LİMİT GLOBAL MARINE, YATONET) ve rakamlı sözcükler bölünmez.
 */
const UNLU = 'aeıioöuüâîûAEIİOÖUÜÂÎÛ';
const unlu = (h: string) => UNLU.includes(h);
const HARF = /^[a-zçğıöşüâîû]+$/;

export function heceyeBol(kelime: string): string {
  if (kelime.length < 7) return kelime;
  const bas = kelime[0]!; const govde = kelime.slice(1);
  if (!HARF.test(govde)) return kelime; // büyük harfli, kesme işaretli, rakamlı veya yabancı karakterli sözcük
  if (!/[a-zçğıöşüâîûA-ZÇĞIİÖŞÜÂÎÛ]/.test(bas)) return kelime;
  const k = kelime; const sinir: number[] = [];
  for (let i = 1; i < k.length; i++) {
    const once = k.slice(0, i);
    if (![...once].some(unlu)) continue;
    if (!unlu(k[i]!) && i + 1 < k.length && unlu(k[i + 1]!)) sinir.push(i); // ünsüz + ünlü yeni hece başlatır
    else if (unlu(k[i]!) && unlu(k[i - 1]!)) sinir.push(i); // ünlü + ünlü
  }
  let s = ''; let son = 0;
  for (const i of sinir) { if (i - 0 < 2 || k.length - i < 3) continue; s += k.slice(son, i) + '­'; son = i; }
  return s + k.slice(son);
}

/** Metindeki kelimelere bölme noktası koyar; yalnız Türkçe için kullanılır (İngilizcede tarayıcı kendi böler). */
export const heceli = (metin: string, dil: 'tr' | 'en' = 'tr') => (dil === 'tr' ? metin.replace(/[A-Za-zÇĞIİÖŞÜÂÎÛçğıöşüâîû]+/g, heceyeBol) : metin);

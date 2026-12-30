import { esitlikAnahtari } from './secimKutusu.js';

/** THR-1 (CEO 30.12.2026): tahrik türü listesinin saf yardımcıları (LST_TAHRIK_TURU). */
export const DIGER_TAHRIK = 'Diğer';

/** Kayıtlı değerin listede karşılığı: liste değeri, ya da Diğer (metin korunur). Boş değer boş seçimdir. */
export function tahrikEslestir(deger: string, liste: readonly string[]): { secim: string; metin: string } {
  const d = deger.trim(); if (!d) return { secim: '', metin: '' };
  const es = liste.find((x) => x !== DIGER_TAHRIK && esitlikAnahtari(x) === esitlikAnahtari(d));
  return es ? { secim: es, metin: '' } : { secim: DIGER_TAHRIK, metin: d };
}

/** THR-1: tahrik eksik mi (boş veya "Bilinmiyor"); api dosya.ts yatEksikleri ile aynı kural. */
export const tahrikEksik = (x: string | null | undefined) => !x?.trim() || x.trim().toLocaleLowerCase('tr') === 'bilinmiyor';

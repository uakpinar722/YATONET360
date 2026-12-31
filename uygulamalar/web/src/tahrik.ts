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

/**
 * BHB-1 (CEO 31.12.2026): eski kayıtlarda serbest metin olarak kalmış İngilizce tahrik/yakıt değerlerinin gösterimdeki Türkçe karşılığı (kayıt yeniden yazılmaz).
 * Resmî liste (LST_TAHRIK_TURU) Türkçedir; burada yalnız tam eşleşen yaygın İngilizce sözcükler çevrilir, diğer değerler olduğu gibi gösterilir.
 */
const TAHRIK_TR: Record<string, string> = {
  diesel: 'Dizel', petrol: 'Benzinli', gasoline: 'Benzinli', gas: 'Benzinli', electric: 'Elektrikli', hybrid: 'Hibrit', outboard: 'Dıştan takma motor',
  inboard: 'İçten motorlu, şaftlı', sterndrive: 'İçten-dıştan motorlu (Z tahrik)', 'stern drive': 'İçten-dıştan motorlu (Z tahrik)', waterjet: 'Su jeti', 'water jet': 'Su jeti', jet: 'Su jeti',
  pod: 'Pod tahrik (IPS / Zeus vb.)', sail: 'Yelken (motorsuz)', sailing: 'Yelken (motorsuz)', unknown: 'Bilinmiyor',
};
export const tahrikGoster = (x: string | null | undefined): string => { const d = (x ?? '').trim(); return TAHRIK_TR[d.toLocaleLowerCase('en')] ?? d; };

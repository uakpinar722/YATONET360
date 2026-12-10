// DNT-5: para tutarlarında tek yuvarlama kuralı. Kuruşa yuvarlarken kayan nokta hatası düzeltilir (1,005 → 1,01; 2,675 → 2,68).
// Yarım kuruş sıfırdan uzağa yuvarlanır; eksi tutarda da aynı mutlak sonuç çıkar (−1,005 → −1,01).
export const R2 = (x: number): number => { const n = Math.round(Number((Math.abs(x) * 100).toPrecision(12))) / 100; return x < 0 ? -n : n; };
/** DNT-17: metin olarak gelen tutar (Excel yapıştırma, form). Virgül varsa Türkçe biçim (1.234,56); virgül yoksa 1–9 ile başlayan üçlü gruplar binlik
 * ayıracıdır (4.000 → 4000); diğer durumda nokta ondalıktır (12.5). Web'deki sayiOku ile aynı kural. */
export const trSayi = (x: unknown): number => {
  if (typeof x === 'number') return x;
  let s = String(x ?? '').replace(/\s/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Number(s);
};

// DNT-5: para tutarlarında tek yuvarlama kuralı. Kuruşa yuvarlarken kayan nokta hatası düzeltilir (1,005 → 1,01; 2,675 → 2,68).
// Yarım kuruş sıfırdan uzağa yuvarlanır; eksi tutarda da aynı mutlak sonuç çıkar (−1,005 → −1,01).
export const R2 = (x: number): number => { const n = Math.round(Number((Math.abs(x) * 100).toPrecision(12))) / 100; return x < 0 ? -n : n; };

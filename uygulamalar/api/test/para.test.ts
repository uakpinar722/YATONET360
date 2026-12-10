import { describe, expect, it } from 'vitest';
import { R2, trSayi } from '../src/para.js';

// DNT-5: kuruşa yuvarlamada kayan nokta hatası tutarı bir kuruş eksik göstermemelidir.
describe('para yuvarlama (DNT-5)', () => {
  it('yarım kuruş yukarı, kayan nokta düzeltilir, eksi tutar simetrik', () => {
    expect(R2(1.005)).toBe(1.01); expect(R2(2.675)).toBe(2.68); expect(R2(1234.565)).toBe(1234.57);
    expect(R2(0.1 + 0.2)).toBe(0.3); expect(R2(-1.005)).toBe(-1.01); expect(R2(10)).toBe(10); expect(R2(0)).toBe(0);
  });
});

describe('metin tutar (DNT-17)', () => {
  it('Excel yapıştırmasında binlik ayıracı ve Türkçe ondalık', () => {
    expect(trSayi('4.000')).toBe(4000); expect(trSayi('1.234,56')).toBe(1234.56); expect(trSayi('12.5')).toBe(12.5); expect(trSayi('0.125')).toBe(0.125); expect(trSayi(7)).toBe(7); expect(trSayi('')).toBeNaN();
  });
});

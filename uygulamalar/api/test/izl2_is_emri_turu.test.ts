import { describe, expect, it } from 'vitest';

// İZL-2 (29.12.2026): iş emri formunda tür ve diğer seçim kutularının değeri her zaman seçeneklerinden biridir; GRD-1 A: Ek İş ve Garanti bağlanacak iş emri yoksa listelenmez.
type T = { izinliIsEmriTurleri: (r: string[], v: boolean) => (readonly [string, string])[]; gecerliSecim: (d: string, s: string[], z?: boolean) => string };
const yukle = async () => (await import(/* @vite-ignore */ new URL('../../web/src/isEmriTurleri.ts', import.meta.url).href)) as T;

describe('İZL-2 iş emri türü ve seçim eşitlemesi', () => {
  it('türler role ve dosyadaki iş emrine göre; geçersiz değer ilk izinli türe döner', async () => {
    const { izinliIsEmriTurleri: iz, gecerliSecim: gs } = await yukle();
    const a = (r: string[], v: boolean) => iz(r, v).map(([k]) => k);
    expect(a(['Operasyon Müdürü'], true)).toEqual(['KN', 'ON', 'EK', 'PH']);
    expect(a(['Operasyon Müdürü'], false)).toEqual(['KN', 'ON', 'PH']);
    expect(a(['Teknik Müdür'], true)).toEqual(['GR']);
    expect(a(['Teknik Müdür'], false)).toEqual([]);
    expect(a(['Dosya Sorumlusu'], true)).toEqual([]);
    expect(a(['Operasyon Müdürü', 'Teknik Müdür'], true)).toEqual(['KN', 'ON', 'EK', 'GR', 'PH']);
    // Demo 0168: rol sonradan Operasyon Müdürü oldu, eski değer GR kaldı → KN
    expect(gs('GR', a(['Operasyon Müdürü'], true), true)).toBe('KN');
    expect(gs('GR', a(['Operasyon Müdürü', 'Teknik Müdür'], true), true)).toBe('GR'); // iki rol: geçerli seçim korunur
    expect(gs('KN', a(['Teknik Müdür'], true), true)).toBe('GR');
    expect(gs('x', [], true)).toBe('');
    expect(gs('eski-teklif', ['t1', 't2'])).toBe(''); // boş seçenekli kutu "Seçiniz"e döner
    expect(gs('t2', ['t1', 't2'])).toBe('t2');
  });
});

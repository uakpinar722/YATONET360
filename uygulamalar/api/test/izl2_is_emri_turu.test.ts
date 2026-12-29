import { describe, expect, it } from 'vitest';

// İZL-2 (29.12.2026): iş emri formunda tür ve diğer seçim kutularının değeri her zaman seçeneklerinden biridir; GRD-1 A: Ek İş ve Garanti bağlanacak iş emri yoksa listelenmez.
type T = { izinliIsEmriTurleri: (tm: boolean, v: boolean) => (readonly [string, string])[]; gecerliSecim: (d: string, s: string[], z?: boolean) => string };
const yukle = async () => (await import(/* @vite-ignore */ new URL('../../web/src/isEmriTurleri.ts', import.meta.url).href)) as T;

describe('İZL-2 iş emri türü ve seçim eşitlemesi', () => {
  it('türler role ve dosyadaki iş emrine göre; geçersiz değer ilk izinli türe döner', async () => {
    const { izinliIsEmriTurleri: iz, gecerliSecim: gs } = await yukle();
    const a = (tm: boolean, v: boolean) => iz(tm, v).map(([k]) => k);
    // İSE-1 (CEO 29.12.2026): bütün türleri Teknik Müdür (atanmış, vekil veya ikiz görevli) çıkarır; GRD-1: Ek İş ve Garanti bağlanacak iş emri varken.
    expect(a(true, true)).toEqual(['KN', 'ON', 'EK', 'GR', 'PH']);
    expect(a(true, false)).toEqual(['KN', 'ON', 'PH']);
    expect(a(false, true)).toEqual([]);
    // Demo 0168: eski taslakta kalan geçersiz değer ilk izinli türe döner; geçerli seçim korunur
    expect(gs('GR', a(true, false), true)).toBe('KN');
    expect(gs('GR', a(true, true), true)).toBe('GR');
    expect(gs('x', [], true)).toBe('');
    expect(gs('eski-teklif', ['t1', 't2'])).toBe(''); // boş seçenekli kutu "Seçiniz"e döner
    expect(gs('t2', ['t1', 't2'])).toBe('t2');
  });
});

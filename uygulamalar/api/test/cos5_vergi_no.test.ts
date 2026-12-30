import { describe, expect, it } from 'vitest';
import { firmaVergiNoGecerli, tcknGecerli, vergiNoGecerli } from '../src/yat.js';
import { firmaVergiNoGecerli as webGecerli } from '../../web/src/bicim.js';

/** COS-5 A (CEO 30.12.2026): şahıs işletmesinde vergi numarası yerine 11 haneli TC Kimlik No. Sentetik numaralar algoritmayla üretilir (gerçek kişi numarası değil). */
const tcknUret = (ilk9: string) => {
  const h = [...ilk9].map(Number);
  const d10 = (((h[0]! + h[2]! + h[4]! + h[6]! + h[8]!) * 7 - (h[1]! + h[3]! + h[5]! + h[7]!)) % 10 + 10) % 10;
  const d11 = (h.reduce((a, x) => a + x, 0) + d10) % 10;
  return `${ilk9}${d10}${d11}`;
};
const vknUret = (ilk9: string) => [...'0123456789'].map((c) => ilk9 + c).find(vergiNoGecerli)!;

describe('COS-5 A: firma vergi no veya TC Kimlik No', () => {
  const tckn = [tcknUret('100000001'), tcknUret('234567891'), tcknUret('987654321')];
  const vkn = [vknUret('123456789'), vknUret('800000001')];
  it('algoritmayla üretilen TCKN ve VKN kabul edilir (sunucu ve ekran aynı)', () => {
    for (const t of tckn) { expect(tcknGecerli(t)).toBe(true); expect(firmaVergiNoGecerli(t)).toBe(true); expect(webGecerli(t)).toBe(true); }
    for (const v of vkn) { expect(firmaVergiNoGecerli(v)).toBe(true); expect(webGecerli(v)).toBe(true); }
  });
  it('kontrol hanesi bozuk, 0 ile başlayan, eksik/fazla haneli ve harfli numara reddedilir', () => {
    const bozuk = [...tckn.map((t) => t.slice(0, 10) + String((Number(t[10]) + 1) % 10)), ...tckn.map((t) => t.slice(0, 9) + String((Number(t[9]) + 1) % 10) + t[10]),
      ...vkn.map((v) => v.slice(0, 9) + String((Number(v[9]) + 1) % 10)), '0' + tckn[0]!.slice(1), '123456789', '123456789012', '12345abc901', ''];
    for (const x of bozuk) { expect(firmaVergiNoGecerli(x), x).toBe(false); expect(webGecerli(x), x).toBe(false); }
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * GERİ-1 (CEO 30.12.2026, #4): Panel üstündeki "Geri" yalnız bir adım geri gider. Sayfa içinde açık ayrıntı (dosya, iş emri, ihbar, yeni ihbar formu,
 * toplantı) varsa önce en son açılan kapanır. Panel Geri'nin göründüğü sayfalarda aynı işi yapan "← X" düğmesi yinelenmez.
 */
const W = join(import.meta.dirname, '..', '..', 'web', 'src');
const oku = (f: string) => readFileSync(join(W, f), 'utf8');

describe('GERİ-1: Geri bir adım', () => {
  it('Panel Geri önce ayrinti-geri olayını yayar; yakalanırsa sayfa değişmez', () => {
    expect(oku('Panel.tsx')).toMatch(/const geri = \(\) => \{ if \(!ayrintiGeri\(\)\) return;/);
  });
  it('açık ayrıntılar yığında; yalnız en son açılan kapanır', () => {
    const g = oku('geriYakala.ts');
    expect(g).toMatch(/const yigin/);
    expect(g).toMatch(/yigin\[yigin\.length - 1\]/);
  });
  it('dosya ve iş emri ayrıntısı (useAyrintiGecmisi), ihbar, yeni ihbar formu ve toplantı Geri ile kapanır', () => {
    expect(oku('ayrintiGecmisi.ts')).toMatch(/useGeriYakala\(Boolean\(acik\)/);
    expect(oku('Dosya.tsx')).toMatch(/useGeriYakala\(Boolean\(ihbarId\)/);
    expect(oku('Dosya.tsx')).toMatch(/useGeriYakala\(form,/);
    expect(oku('Toplanti.tsx')).toMatch(/useGeriYakala\(/);
  });
  it('Geri görünen sayfada yinelenen "← İş Emirlerim" / "← Toplantılar" düğmesi yok', () => {
    expect(oku('Ticari.tsx')).toMatch(/\{bolum === 'ana' && <button [^\n]*← Ana Sayfa<\/button>\}/); // K27: iş emri ana ekrandan açılır, dönüş ana ekranadır; İşlerim sayfasında Geri kullanılır
    expect(oku('Toplanti.tsx')).not.toMatch(/>← Toplantılar</);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** TST-3 denetim satırları T3-115, T3-116, T3-119 (statik bulgular) için düzeltme denetimi. */
const K = join(import.meta.dirname, '..', '..');
const oku = (y: string) => readFileSync(join(K, y), 'utf8');

describe('T3-115/116/119', () => {
  it('T3-115: yazılı onayda kanal seçilmeden değer atanmaz; "YATONET 360" sunucuya KEP diye çevrilmez; düğme kanal seçilene kadar soluk', () => {
    const s = oku('web/src/Ticari.tsx');
    expect(s).not.toContain("kanal === 'YATONET 360' ? 'KEP' : kanal");
    expect(s).toMatch(/const yaziliKanal = \(k: string\) => Boolean\(k\) && k !== 'YATONET 360';/);
    expect((s.match(/!yaziliKanal\(kanal\)/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
  it('T3-116: parça sonucu kaydedildikten sonra seçim kilitli; yat sahibi LGM seçimini değiştiremez', () => {
    const s = oku('api/src/teslim_ek.ts');
    expect(s).toMatch(/if \(p\.sonuc\) return y\.code\(409\)/);
    expect(s).toMatch(/WHERE kimlik = \$1 AND sonuc IS NULL`, \[id, secim, o\.kullanici\]/);
  });
  it('T3-119: Başlangıç Kontrolündeki işe İşi Durdur kararı işi durdurur', () => {
    expect(oku('api/src/saha_kayit.ts')).toMatch(/g\.karar === 'İşi Durdur' && \['Aktif', 'Başlangıç Kontrolünde'\]\.includes\(e\.statu\)/);
  });
});

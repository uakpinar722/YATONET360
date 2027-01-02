// BLM-1 (CEO 02.01.2027, karar 118): "Tüm Bölümleri Göster" sayısı ve Yalnız Bu Aşama'nın gizlediği küme sayfa oturunca birlikte okunur; ara (eksik) sayı gösterilmez.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const w = readFileSync(join(__dirname, '..', '..', 'web', 'src', 'Dosya.tsx'), 'utf8');
describe('BLM-1 bölüm sayısı', () => {
  it('sayı oturmadan gösterilmez; sayı ve gizleme aynı ölçümden', () => {
    expect(w).toContain("oturdu ? `Tüm Bölümleri Göster (${toplamSayi})` : 'Tüm Bölümleri Göster'");
    expect(w).toContain("oturdu ? `Bu aşamanın ${Math.max(0, toplamSayi - gizliSayi)} bölümü gösteriliyor.`");
    expect(w).toContain('o = window.setTimeout(() => { isle(); setOturdu(true); }, 1500)');
  });
});

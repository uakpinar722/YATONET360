import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** GRF-1 kalanı (CEO 30.12.2026): tek değerli halka göstergeler ince yatay çubuktur; hedef verilirse çubukta hedef çizgisi ve hedefe göre renk. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
describe('GRF-1 tek değerli gösterge çubuğu', () => {
  it('ekranlarda halka gösterge kalmadı', () => {
    const kalan = readdirSync(WEB).filter((f) => f.endsWith('.tsx') && f !== 'Grafik.tsx' && /<Halka[\s>]/.test(readFileSync(join(WEB, f), 'utf8')));
    expect(kalan).toEqual([]);
  });
  it('çubuk hedef çizgisi, hedefe göre renk ve benzersiz erişilebilir etiket taşır', () => {
    const g = readFileSync(join(WEB, 'Grafik.tsx'), 'utf8');
    expect(g).toContain("p >= hedef ? 'yesil' : uyari !== undefined && p < uyari ? 'kirmizi' : 'sari'");
    expect(g).toContain('className="ilc-hedef"'); expect(g).toContain('const kim = useId();'); expect(g).toContain('aria-labelledby={kim}');
    expect(readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8')).toMatch(/\.ilc-hedef \{ position: absolute;/);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** MRK-2 (CEO 30.12.2026): Marka ve Model eşit iki sütun; iki seçenek düğmesi aynı ızgarada, hücre genişliğinde, yumuşak dolgulu ikincil; telefonda tek sütun. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
describe('MRK-2 marka / model hizası', () => {
  it('alanlar ve düğmeler aynı ızgarada', () => {
    const t = readFileSync(join(WEB, 'YatMarka.tsx'), 'utf8');
    expect(t).toContain("'mm-iki mm-izgara'"); expect(t).toContain("mm-dugme mm-d1"); expect(t).toContain("mm-dugme mm-d2");
    expect((t.match(/className="secim-cip mm-dugme mm-d[12]"/g) ?? []).length).toBe(3); // MRK-3 (CEO 31.12.2026): Elle Yaz / Listeden Seç / Bilinmiyor küçük düğmeleri
    expect(t).toContain('Listede bulamazsanız:'); expect(t).toContain('>Elle Yaz</button>'); expect(t).toContain('>Bilinmiyor</button>');
    expect(t).toContain('-m`}>Marka</label>'); expect(t).not.toContain('(Kayıtlı: '); expect(t).toContain('Kayıtlı: <span className="mm-k-et">Marka</span>');
    expect(t).not.toContain('className="secim-cip" onClick={() => { setYok(true)');
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    expect(css).toContain('.mm-iki { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));');
    expect(css).toMatch(/\.mm-secenek \.btn2\.mm-dugme \{[^}]*justify-content: center;[^}]*width: 100%;/);
    expect(css).toContain('.mm-izgara > .mm-yonlendir { grid-row: 2; grid-column: 1 / 3;');
    expect(css).toMatch(/@media \(max-width: 640px\) \{ \.mm-iki, \.mm-secenek\.mm-iki, \.mm-secenek\.form-uc \{ grid-template-columns: 1fr; \} \}/);
  });
  it('MRK-1 / MRK-3: yeni ihbar formunda eski Listede Yok (Diğer) onay kutusu yok; ortak yönlendirme satırı aynı ızgarada', () => {
    const d = readFileSync(join(WEB, 'Dosya.tsx'), 'utf8');
    expect(d).not.toContain('Listede Yok (Diğer)');
    expect(d).toContain('<MarkaYonlendirme elle={diger}'); expect(d).toContain('setDMarka(BILINMIYOR); setDModel(BILINMIYOR);');
    expect(d).not.toContain('>Marka veya model listede yok</button>');expect(d).not.toContain('<div className="mm-secenek mm-iki">');
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * MRK-2 (CEO 30.12.2026): Marka ve Model eşit sütunlar (Yat Tipi verilirse üçüncü sütun); telefonda tek sütun.
 * MRK-3 (CEO 31.12.2026): "Listede bulamazsanız: Elle Yaz · Bilinmiyor" satırı ve ayrı düğmeler kalktı. Marka listesinde en üstte Bilinmiyor, en altta Diğer;
 * Model açılır listesinde Seçiniz, Bilinmiyor, modeller, Diğer. Diğer seçilince zorunlu elle giriş kutusu açılır; onay Operasyon Müdüründedir.
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
describe('MRK-2 / MRK-3 marka ve model seçimi', () => {
  it('alanlar aynı ızgarada; Elle Yaz satırı yok; sabit Bilinmiyor ve Diğer seçenekleri var', () => {
    const t = readFileSync(join(WEB, 'YatMarka.tsx'), 'utf8');
    expect(t).toContain("'mm-iki mm-izgara'"); expect(t).toContain("'form-uc mm-izgara'");
    expect(t).not.toContain('Listede bulamazsanız:'); expect(t).not.toContain('>Elle Yaz</button>'); expect(t).not.toContain('MarkaYonlendirme');
    expect(t).toContain('[{ marka: BILINMIYOR, sabit: true }, ...l.filter('); expect(t).toContain('{ marka: DIGER, sabit: true }]');
    expect(t).toContain('placeholder="Seçiniz"');
    expect(t).toMatch(/<option value="">Seçiniz<\/option>\s*<option value=\{MODEL_BILINMIYOR\}>\{BILINMIYOR\}<\/option>\s*\{modeller\.map/);
    expect(t).toContain('<option value={MODEL_DIGER}>{DIGER}</option>');
    expect(t).toContain('Marka (Listede Olmayan)<span className="zorunlu-yildiz"'); expect(t).toContain('Model (Listede Olmayan)<span className="zorunlu-yildiz"');
    expect(t).toContain("return { markaDiger: BILINMIYOR, modelDiger: BILINMIYOR };"); // BILINMIYOR veri sözleşmesi
    expect(t).not.toContain('Teknik Müdür onay'); expect(t).toContain('Operasyon Müdürü onay');
    expect(t).toContain('-m`}>{etiketOnek}Marka</label>'); expect(t).toContain('Kayıtlı: <span className="mm-k-et">Marka</span>');
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    expect(css).toContain('.mm-iki { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));');
    expect(css).toContain('.mm-izgara > .mm-h-dm { grid-row: 2; grid-column: 1; }'); expect(css).toContain('.mm-izgara > .mm-h-dmo { grid-row: 2; grid-column: 2; }');
    expect(css).toMatch(/@media \(max-width: 640px\) \{ \.mm-izgara > :is\(\.mm-h-marka, \.mm-h-model, \.mm-h-dm, \.mm-h-dmo\) \{ grid-row: auto; grid-column: 1; \} \}/);
  });
  it('yeni ihbar formu ortak bileşeni kullanır; eski Diğer onay kutusu ve yönlendirme satırı yok', () => {
    const d = readFileSync(join(WEB, 'Dosya.tsx'), 'utf8');
    expect(d).not.toContain('Listede Yok (Diğer)'); expect(d).not.toContain('<MarkaYonlendirme');
    expect(d).toContain('<MarkaModelAlani id="i-mm" etiketOnek="3. "');
  });
});

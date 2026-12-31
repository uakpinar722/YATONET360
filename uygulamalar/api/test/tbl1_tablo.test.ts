import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** TBL-1 (CEO 30.12.2026): ortak tablo (STablo) boş sütunu gizler, kısa listede sıralama simgesi göstermez; hizalama kuralları CSS'te. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');

describe('TBL-1 ortak tablo', () => {
  it('boş sütun gizlenir (vazgeçilebilir), sıralama simgesi yalnız 5 satırdan uzun tabloda', () => {
    const t = readFileSync(join(WEB, 'SiraliTablo.tsx'), 'utf8');
    expect(t).toContain("const BOS = /^(|—|–|-|---)$/;");
    expect(t).toMatch(/bosSutunGizle = true/);
    expect(t).toContain('const SIRALAMA_ESIGI = 5;');
    expect(t).toContain('satirlar.length <= SIRALAMA_ESIGI && !onSirala');
  });
  it('hizalama: kısa sütun ve tarih sola, tutar sağa, işlem düğmesi sağa; içerik genişliği', () => {
    const c = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8'); const b = c.slice(c.indexOf('/* TBL-1'));
    expect(b).toMatch(/table th\.sut-dar, table td\.sut-dar \{ text-align: left;/);
    expect(b).toMatch(/table th\.tutar, table td\.tutar, table th\.miktar, table td\.miktar \{ text-align: right;/);
    expect(b).toMatch(/td\.sut-dar:last-child:has\(button, \.btn2\)/);
    expect(b).toMatch(/table-layout: auto/);
  });
  it('ISA-1 (CEO 31.12.2026): başlığı boş veya İşlem olan son sütundaki düğmeler alt satıra iner, yan yana ve ortada', () => {
    const s = readFileSync(join(WEB, 'SiraliTablo.tsx'), 'utf8');
    expect(s).toContain("const dugmeSutunu = (et === '' || /^İşlem(ler)?$/u.test(et)) && satirlar.some((s) => dugmeVar(sonHucre(s)));");
    expect(s).toContain("yalniz-dugme");
    expect(readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8')).toContain('.islem-ic.yalniz-dugme { justify-content: center;');
  });
});

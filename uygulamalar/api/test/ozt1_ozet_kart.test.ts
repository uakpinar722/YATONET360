import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** OZT-1 (CEO 30.12.2026): ihbar, dosya ve firma özet kartları: alıntı satırı, iki rozet, kenarlıksız gruplu iki sütunlu tanım listesi, "—" yok. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');
describe('OZT-1 özet kartları', () => {
  it('ortak tanım listesi boş satırı ve boş grubu yazmaz', () => {
    const a = oku('AlanDeger.tsx');
    expect(a).toContain('export function OzetTanim');
    expect(a).toContain('.filter(([, v]) => !bosMu(v))');
    expect(oku('stil_kabuk.css')).toContain('dl.ozet-tanim .ot-grup-bas { grid-column: 1 / -1;');
  });
  it('dosya özeti: alıntı, iki rozet, gruplu liste', () => {
    const d = oku('Dosya.tsx');
    const i = d.indexOf('OZT-1 (CEO 30.12.2026): dosya özet kartı'); expect(i).toBeGreaterThan(0);
    const b = d.slice(i, d.indexOf('EKS-3 (CEO 19.12.2026): aşama', i));
    expect(b).toContain('<blockquote className="ihb-alinti">');
    expect(b).toContain('<div className="ihb-ust"><Oncelik o={d.oncelik} /><span className="rozet lac">{siradaki}</span></div>');
    expect(b).toContain('<OzetTanim gruplar={[');
    expect(b).not.toContain("?? '—'");
  });
  it('firma özeti: alıntı, iki rozet, gruplu liste, boş grup tek Bilgi satırı', () => {
    const f = oku('FirmaOzet.tsx');
    expect(f).toContain('<blockquote className="ihb-alinti">');
    expect(f).toContain('<OzetTanim gruplar={[');
    expect(f).toContain('Kaydı olmayan: ');
    expect(f).not.toContain("'---'");
  });
});

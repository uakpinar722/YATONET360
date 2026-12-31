import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * DGM-OK (CEO 31.12.2026): düğme metinlerinde "→" ok ve "✓" tik işareti (ayrıca ✔ › ») kullanılmaz.
 * Kapsam dışı: ekran okuyucudan gizli göstergeler (aria-hidden span: seçili çip tiki, adım/durum simgesi) ve yol izi ayraçları ("} › {").
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const ACILIS = /^<button\b(?:[^>{]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*>/;
const GIZLI = /<span\b[^>]*aria-hidden="true"[^>]*>(?:[^<]|<(?!\/span>))*<\/span>/g;
describe('DGM-OK düğme metninde ok ve tik yok', () => {
  it('web/src düğmelerinde → ✓ ✔ › » bulunmaz', () => {
    const bulunan: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) {
      const t = readFileSync(join(WEB, f), 'utf8');
      for (const m of t.matchAll(/<button\b[^]*?<\/button>/g)) {
        const icerik = m[0].replace(ACILIS, '').replace(GIZLI, '').replace(/\} › \{/g, '');
        if (/[→✓✔›»]/.test(icerik)) bulunan.push(`${f}:${t.slice(0, m.index).split('\n').length}: ${icerik.replace(/\s+/g, ' ').slice(0, 120)}`);
      }
    }
    expect(bulunan).toEqual([]);
  });
});

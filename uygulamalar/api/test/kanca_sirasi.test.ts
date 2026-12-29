import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T3-001 (29.12.2026): React kanca sırası. Bileşende erken dönüşten ("if (…) return …") sonra kanca (useX) çağrılırsa ekran beyaz kalır (firma portalı).
 * eslint-plugin-react-hooks kurulu değildir; bu basit statik denetim bileşen gövdesinin üst düzeyinde (iki boşluk girinti) erken dönüşten sonra gelen kancayı yakalar.
 */
describe('kanca sırası (rules-of-hooks, T3-001)', () => {
  it('hiçbir bileşende erken dönüşten sonra kanca çağrılmaz', () => {
    const k = join(import.meta.dirname, '..', '..', 'web', 'src');
    const ihlal: string[] = [];
    for (const f of readdirSync(k).filter((x) => x.endsWith('.tsx'))) {
      const L = readFileSync(join(k, f), 'utf8').split(/\r?\n/);
      let ic = false; let ad = ''; let donus = -1;
      L.forEach((s, n) => {
        const m = /^(?:export\s+)?(?:default\s+)?function\s+([A-Z]\w*)|^(?:export\s+)?const\s+([A-Z]\w*)\s*=\s*\(/.exec(s);
        if (m) { ic = true; ad = m[1] ?? m[2] ?? ''; donus = -1; return; }
        if (/^\}/.test(s)) { ic = false; return; }
        if (!ic) return;
        if (donus < 0 && /^ {2}if \(.*\) return\b/.test(s)) donus = n;
        if (donus >= 0 && /^ {2}(const \[[^\]]*\] = |const \{[^}]*\} = |const \w+ = )?use[A-Z]\w*\(/.test(s)) ihlal.push(`${f}:${n + 1} ${ad} (erken dönüş: satır ${donus + 1})`);
      });
    }
    expect(ihlal).toEqual([]);
  });
});

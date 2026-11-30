import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * YG-1567: birden çok yerde geçen aynı ifade her yerde aynı yazılır. Ekran ve PDF metinlerinde onaylı yazım kullanılır; yasak çeşit testte yakalanır.
 * (Dış kaynaktaki Excel sütun adları, örn. ana veri aktarımındaki "E-Posta", bu denetimin dışındadır.)
 */
const YAZIM: [RegExp, string][] = [
  [/E-Posta/, 'E-posta'], [/\bEposta\b/, 'E-posta'], [/7\/24 (destek hattı|Destek hattı|destek Hattı)/, '7/24 Destek Hattı'], [/24\/7 support line/, '24/7 Support Line'],
  [/Çözüm ortağı/, 'Çözüm Ortağı'], [/Dosya sorumlusu/, 'Dosya Sorumlusu'],
];
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const kaynaklar = [...readdirSync(WEB).filter((f) => f.endsWith('.tsx')).map((f) => join(WEB, f)), join(import.meta.dirname, '..', 'src', 'belge_uret.ts')];

describe('ifade birliği (YG-1567)', () => {
  it('ekran ve PDF metinlerinde onaylı yazım kullanılır', () => {
    const bulunan: string[] = [];
    for (const p of kaynaklar) {
      const t = readFileSync(p, 'utf8');
      for (const [re, dogru] of YAZIM) { const m = t.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)); if (m) bulunan.push(`${p.split(/[\/]/).pop()}: "${m[0]}" yerine "${dogru}" (${m.length})`); }
    }
    expect(bulunan).toEqual([]);
  });
});

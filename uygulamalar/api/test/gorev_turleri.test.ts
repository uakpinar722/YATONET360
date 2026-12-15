import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { koddakiGorevTurleri } from '../araclar/gorev_turleri_cikar.js';

// CEO 15.12.2026: Görev Türü Eşikleri seçim listesi koddaki onay ve görev kartı türlerini eksiksiz içerir.
describe('görev türü listesi', () => {
  it('kodda açılan her onay ve görev kartı türü listededir (yeni tür eklenince: npx tsx araclar/gorev_turleri_cikar.ts --yaz)', () => {
    const liste = new Set(JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'veri', 'sablon', 'gorev_turleri.json'), 'utf8')) as string[]);
    expect(koddakiGorevTurleri().filter((x) => !liste.has(x))).toEqual([]);
  });
});

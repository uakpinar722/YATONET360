import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * YG-1143 (kısmen): modüller arası yazma sınırı. Modül, kaynak dosya adının ilk parçasıdır (firma, firma_ek, firma_police → firma).
 * Bugünkü çapraz yazmalar modul_siniri.json'da dondurulmuştur; listede olmayan bir modülün başka modül tablosuna yeni doğrudan yazması
 * testi kırar. Yeni iş, tablonun sahibi modülün dışa açtığı işlevle (ör. kartAc, kapanisKaydet, bildir) yapılmalıdır.
 */
const KAYNAK = join(import.meta.dirname, '..', 'src');
const DONUK = join(import.meta.dirname, 'modul_siniri.json');

export function yazmalar(): Record<string, string[]> {
  const m: Record<string, Set<string>> = {};
  for (const f of readdirSync(KAYNAK).filter((x) => x.endsWith('.ts'))) {
    const modul = f.replace(/\.ts$/, '').split('_')[0]!;
    for (const [, t] of readFileSync(join(KAYNAK, f), 'utf8').matchAll(/(?:INSERT INTO|UPDATE|DELETE FROM)\s+([a-z_]+)/g)) {
      if (t === 'set') continue;
      (m[t!] ??= new Set()).add(modul);
    }
  }
  return Object.fromEntries(Object.entries(m).filter(([, s]) => s.size > 1).map(([t, s]) => [t, [...s].sort()] as const).sort((x, y) => x[0].localeCompare(y[0])));
}

describe('modül sınırı (YG-1143)', () => {
  it('dondurulmuş liste dışında yeni çapraz modül yazması yok', () => {
    const donuk = JSON.parse(readFileSync(DONUK, 'utf8')) as Record<string, string[]>;
    const yeni = Object.entries(yazmalar()).flatMap(([t, l]) => l.filter((m) => !(donuk[t] ?? []).includes(m)).map((m) => `${m} → ${t}`));
    expect(yeni, 'Başka modülün tablosuna doğrudan yazma eklendi; sahibi modülün işlevini kullanınız').toEqual([]);
  });
});

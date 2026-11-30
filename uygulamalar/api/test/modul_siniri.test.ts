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

const donukSayisi = () => JSON.parse(readFileSync(DONUK, 'utf8')) as Record<string, string[]>;

describe('modül sınırı (YG-1143)', () => {
  it('dondurulmuş liste dışında yeni çapraz modül yazması yok', () => {
    const donuk = JSON.parse(readFileSync(DONUK, 'utf8')) as Record<string, string[]>;
    const yeni = Object.entries(yazmalar()).flatMap(([t, l]) => l.filter((m) => !(donuk[t] ?? []).includes(m)).map((m) => `${m} → ${t}`));
    expect(yeni, 'Başka modülün tablosuna doğrudan yazma eklendi; sahibi modülün işlevini kullanınız').toEqual([]);
  });
  it('YAP-1: dondurulmuş liste yalnız küçülür; taşınan yazma listeden çıkarılmadıkça test kırılır', () => {
    const donuk = JSON.parse(readFileSync(DONUK, 'utf8')) as Record<string, string[]>; const simdi = yazmalar();
    const eskimis = Object.entries(donuk).flatMap(([t, l]) => l.filter((m) => !(simdi[t] ?? []).includes(m)).map((m) => `${m} → ${t}`));
    expect(eskimis, 'Çapraz yazma sahibi modüle taşındı; modul_siniri.json listesinden çıkarınız').toEqual([]);
  });
  it('YAP-1: sürümlü arayüz sözleşmesindeki işlevler sahibi modülden dışa açılır', async () => {
    const { ARAYUZ_SURUMU, MODUL_ARAYUZU } = await import('../src/modul_arayuzu.js');
    expect(ARAYUZ_SURUMU).toMatch(/^\d+\.\d+$/);
    for (const a of MODUL_ARAYUZU) { const k = readFileSync(join(KAYNAK, a.dosya), 'utf8'); for (const f of a.islevler) expect(k, `${a.dosya} ${f}`).toMatch(new RegExp(`export (async )?function ${f}\\b`)); }
    expect((donukSayisi()['is_karti'] ?? []).length).toBeLessThanOrEqual(38); // YAP-1 ilk adım: 65 → 38 modül
  });
});

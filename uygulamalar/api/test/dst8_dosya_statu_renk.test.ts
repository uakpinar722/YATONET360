import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** #8 (CEO 30.12.2026): dosya statüsü rozetinde Kapalı gri, Teknik Kapalı lacivert kalır; genel durumRenk (Kapalı yeşil) dosya statüsüne uygulanmaz. */
const W = join(import.meta.dirname, '..', '..', 'web', 'src');
describe('DST-8: dosya statü renkleri', () => {
  it('DOSYA_STATU_RENK: Kapalı gri, Teknik Kapalı lacivert; Dosya.tsx STATU_RENK bunu kullanır', () => {
    const s = readFileSync(join(W, 'SiraliTablo.tsx'), 'utf8');
    expect(s).toMatch(/DOSYA_STATU_RENK[^\n]*'Teknik Kapalı': 'lac', Kapalı: 'gri'/);
    expect(readFileSync(join(W, 'Dosya.tsx'), 'utf8')).toMatch(/export const STATU_RENK: Record<string, string> = DOSYA_STATU_RENK;/);
    for (const f of ['KurumsalFilo.tsx', 'YatGecmis.tsx', 'Broker.tsx']) expect(readFileSync(join(W, f), 'utf8')).toMatch(/dosyaStatuRenk\(x\.statu\)/);
  });
});

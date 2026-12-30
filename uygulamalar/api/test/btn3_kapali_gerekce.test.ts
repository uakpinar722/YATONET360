import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * BTN-3 tamamlama (CEO 30.12.2026): kapalı ana (birincil) düğmenin yanında nedeni yazar: EksikSatiri veya tek satırlık DurumSatiri dikkat / engel.
 * Yalnız ipucu (title) yetmez. Ana formların dosyaları denetlenir: dosya açılış, Yat, alt dosya ve ekip (Dosya), firma Teknik Rapor / Fiyat Teklifi (KesifPaketi),
 * Günlük Kayıt ve firma portalı (Portallar), Hakediş, teklif ve iş emri (Ticari), yöntem raporu (YontemRaporu), Firma Sicili (Sicil).
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const ANA = ['Dosya.tsx', 'KesifPaketi.tsx', 'Portallar.tsx', 'Ticari.tsx', 'YontemRaporu.tsx', 'Sicil.tsx'];
describe('BTN-3 kapalı düğmenin gerekçesi', () => {
  it('ana formlarda kapalı birincil düğmenin önünde gerekçe satırı vardır', () => {
    const ihlal: string[] = [];
    for (const d of ANA) {
      const s = readFileSync(join(WEB, d), 'utf8');
      for (const m of s.matchAll(/<button className="btn2[^"]*birincil[^"]*" disabled=\{/g)) {
        if (!/EksikSatiri|tur="dikkat"|tur="engel"/.test(s.slice(Math.max(0, m.index! - 500), m.index))) ihlal.push(`${d}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
    expect(ihlal).toEqual([]);
  });
});

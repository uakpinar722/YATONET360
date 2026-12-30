import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * IPC-1 (CEO 30.12.2026): alan ve kutu altı açıklama satırları her cümlede ve " · " ile ayrılan her parçada büyük harfle başlar. Ortak bileşen Aciklama
 * (etiket "Açıklama:", "Not:" veya "Örnek:"); dinamik metinde bolumBuyut kullanılır. Test, Aciklama ve not / alan-ipucu / fl-ipucu sınıflı satırlarda
 * küçük harfle başlayan metni veya " · " sonrası küçük harfi yakalar.
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');

describe('IPC-1 açıklama satırları', () => {
  it('bolumBuyut her cümleyi ve her parçayı Türkçeye uygun büyütür', async () => {
    const { bolumBuyut } = await import('../../web/src/metinSatir.js');
    expect(bolumBuyut('JPG, PNG veya HEIC · en fazla 5 fotoğraf')).toBe('JPG, PNG veya HEIC · En fazla 5 fotoğraf');
    expect(bolumBuyut('ilk cümle. ikinci cümle · ışık')).toBe('İlk cümle. İkinci cümle · Işık');
  });
  it('açıklama satırları küçük harfle başlamaz', () => {
    const ihlal: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) {
      const t = readFileSync(join(WEB, f), 'utf8');
      const desenler = [/<(?:div|span|small|p)[^>]*className="(?:not|alan-ipucu|fl-ipucu)"[^>]*>([^<{]+)</g, /<Aciklama[^>]*>([^<{]+)</g];
      for (const d of desenler) for (const m of t.matchAll(d)) { const s = m[1]!.trim(); if (/^\p{Ll}/u.test(s) || / · \p{Ll}/u.test(s)) ihlal.push(`${f}: ${s.slice(0, 70)}`); }
    }
    expect(ihlal).toEqual([]);
  });
  it('IPC-1 taşıması: yönlendirici açıklama satırları ortak Aciklama bileşenindedir', () => {
    let n = 0;
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) n += (readFileSync(join(WEB, f), 'utf8').match(/<Aciklama[ >]/g) ?? []).length;
    expect(n).toBeGreaterThanOrEqual(110);
  });
  it('ortak bileşen etiketi ve iki yana yaslı (tiresiz) görünümü taşır (CEO 30.12.2026)', () => {
    expect(readFileSync(join(WEB, 'Aciklama.tsx'), 'utf8')).toContain('<span className="ack-etiket">{etiket}:</span>');
    expect(readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8')).toMatch(/\.aciklama \{[^}]*text-align: justify; text-align-last: left; hyphens: manual;/);
  });
});

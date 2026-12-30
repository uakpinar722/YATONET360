import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** DRM-1 kalanı (CEO 30.12.2026): işlem sonucu iletisi DurumSatiri: başarı tamam, hata engel (SonucSatiri; hata iletisi hataIletisi ile işaretli). */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');
const DOSYALAR = ['DosyaEk.tsx', 'Ticari.tsx', 'Portal.tsx', 'Portallar.tsx', 'Sicil.tsx', 'Kvkk.tsx', 'Ik.tsx', 'Toplanti.tsx', 'SigortaPanel.tsx', 'SigortaIhbar.tsx', 'SigortaHesaplari.tsx', 'SigortaFark.tsx', 'SigortaPerformans.tsx', 'OdemeTakvimi.tsx'];
describe('DRM-1 sonuç satırı', () => {
  it('ortak SonucSatiri: hata engel, başarı tamam', () => {
    const d = oku('DurumSatiri.tsx');
    expect(d).toContain('export function SonucSatiri');
    expect(d).toContain("tur={h ? 'engel' : 'tamam'}");
  });
  it('sonuç iletileri gri not satırı değil', () => {
    for (const f of DOSYALAR) {
      const s = oku(f);
      expect(s, f).not.toMatch(/\{(\w+) && <div className="not" role="status">\{\1\}<\/div>\}/);
      expect(s, f).not.toMatch(/\{(\w+) && <div className="hata" role="alert">\{\1\}<\/div>\}/);
    }
  });
});

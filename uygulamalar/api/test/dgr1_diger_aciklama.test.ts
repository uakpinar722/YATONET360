import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { digerAd, digerDenetle } from '../src/metin.js';

/**
 * DGR-1 (CEO 30.12.2026, #3b): açılır listede "Diğer" seçilince zorunlu açıklama kutusu açılır (3–60 karakter), API denetler ve
 * <sütun>_diger alanında saklar, ekranda "Diğer: açıklama" görünür. Örnek: Duyuru Şeridi (0699). Göç 0700.
 */
const KOK = join(import.meta.dirname, '..', '..');
const oku = (y: string) => readFileSync(join(KOK, y), 'utf8');
// [web dosyası, api dosyası, sütun]
const KAPSAM: [string, string, string][] = [
  ['CeoYazisma.tsx', 'ceo_yazisma.ts', 'kanal_diger'],
  ['DosyaEk.tsx', 'dosya.ts', 'kanal_diger'],
  ['DosyaEk.tsx', 'teyit.ts', 'gelis_kanali_diger'],
  ['GarantiMali.tsx', 'garanti_mali.ts', 'kalem_diger'],
  ['GarantiMali.tsx', 'garanti_mali.ts', 'kanal_diger'],
  ['Ik.tsx', 'ik.ts', 'tur_diger'],
  ['OdemeTakvimi.tsx', 'odeme_takvimi.ts', 'tur_diger'],
  ['Ticari.tsx', 'ticari.ts', 'masraf_turu_diger'],
  ['Kvkk.tsx', 'kvkk.ts', 'olay_turu_diger'],
  ['Toplanti.tsx', 'toplanti.ts', 'karar_turu_diger'],
  ['YonetimTakip.tsx', 'yonetim_takip.ts', 'kurum_turu_diger'],
  ['Portallar.tsx', 'portallar.ts', 'kalem_diger'],
];

describe('DGR-1: Diğer seçiminde zorunlu açıklama', () => {
  it('ortak denetim: Diğer dışında yok sayılır; Diğer ise 3–60 karakter zorunlu; görünür ad "Diğer: açıklama"', () => {
    expect(digerDenetle('E-posta', 'x', 'Kanal')).toEqual({ deger: null });
    expect(digerDenetle('Diğer', '  ab ', 'Kanal').hata).toMatch(/Kanal|"Diğer"/);
    expect(digerDenetle('Diğer', 'a'.repeat(61), 'Kanal').hata).toBeTruthy();
    expect(digerDenetle('Diğer', '  Noter  ', 'Kanal')).toEqual({ deger: 'Noter' });
    expect(digerAd('Diğer', 'Noter')).toBe('Diğer: Noter');
    expect(digerAd('Diğer', null)).toBe('Diğer');
    expect(digerAd('Posta', 'x')).toBe('Posta');
  });

  it('göç 0700 her sütunu kısıtıyla ekler; geri ve doğrula karşılıkları var', () => {
    const g = oku('../veritabani/gocler/0700_dgr1_diger_aciklama.sql');
    const geri = oku('../veritabani/gocler/geri/0700_dgr1_diger_aciklama.sql');
    const d = oku('../veritabani/gocler/dogrula/0700_dgr1_diger_aciklama.sql');
    for (const [, , s] of KAPSAM) { expect(g).toContain(`ADD COLUMN IF NOT EXISTS ${s} text`); expect(geri).toContain(`DROP COLUMN IF EXISTS ${s}`); expect(d).toContain(`column_name = '${s}'`); }
  });

  it('her ekranda açıklama kutusu (DigerGirdi) ve görünür ad, her API ucunda denetim ve kayıt var', () => {
    for (const [w, a, s] of KAPSAM) {
      const ws = oku(`web/src/${w}`); const as = oku(`api/src/${a}`);
      expect(ws, w).toMatch(/<DigerGirdi /);
      expect(as, a).toMatch(/digerDenetle\(/);
      expect(as, `${a} ${s}`).toContain(s);
    }
    expect(oku('web/src/DigerGirdi.tsx')).toMatch(/if \(secim !== 'Diğer'\) return null;/);
  });
});

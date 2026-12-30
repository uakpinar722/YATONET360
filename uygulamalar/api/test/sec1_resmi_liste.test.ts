import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** SEC-1 (CEO 30.12.2026): resmî listesi olan alan serbest metin değil seçim kutusu (+ Diğer ve kısa metin). */
const oku = (f: string) => readFileSync(join(import.meta.dirname, '..', '..', f), 'utf8');
const web = (f: string) => oku(join('web', 'src', f));
describe('SEC-1 resmî liste seçimi', () => {
  it('ortak bileşen: liste sunucudan, Diğer seçilince metin kutusu, liste okunamazsa serbest metin', () => {
    const l = web('ListeKutusu.tsx');
    expect(l).toContain('export function ResmiListeSecimi');
    expect(l).toContain('`/deger-listesi/${kod}`');
    expect(l).toContain('<option value="__diger">Diğer</option>');
  });
  it('sunucu: listeler açık; firma portalına yalnız gecikme, durdurma ve ölçü birimi', () => {
    const d = oku(join('api', 'src', 'dosya.ts'));
    expect(d).toContain("'LST_PARA_BIRIMI', 'LST_BIRIM', 'LST_REVIZYON_NEDENI', 'LST_GECIKME_NEDENI', 'LST_DURDURMA_NEDENI', 'LST_OLCU_BIRIMI'");
    expect(d).toContain("const DIS_ACIK_LISTELER = new Set(['LST_GECIKME_NEDENI', 'LST_DURDURMA_NEDENI', 'LST_OLCU_BIRIMI']);");
  });
  it('alanlar seçim kutusunda', () => {
    expect(web('Portallar.tsx')).toContain('liste="LST_GECIKME_NEDENI"');
    expect(web('Portallar.tsx').match(/liste="LST_OLCU_BIRIMI"/g)).toHaveLength(2);
    expect(web('Kilometre.tsx')).toContain('liste="LST_GECIKME_NEDENI"');
    expect(web('Ticari.tsx')).toContain('liste="LST_DURDURMA_NEDENI"');
    expect(web('Ticari.tsx')).toContain('liste="LST_REVIZYON_NEDENI"');
    expect(web('Bugun.tsx').match(/liste="LST_BIRIM"/g)).toHaveLength(2);
  });
});

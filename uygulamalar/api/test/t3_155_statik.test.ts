import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** TST-3 denetim satırı T3-155 (a, b, c, e, g) için düzeltme denetimi (statik). (d) İLR-A, (f) T3-143 parçasında. */
const K = join(import.meta.dirname, '..', '..');
const oku = (y: string) => readFileSync(join(K, y), 'utf8');

describe('T3-155', () => {
  it('(a) ret kararlı teklifte Avans Talebi düğmesi yok', () => {
    expect(oku('web/src/Ticari.tsx')).toContain("{t.karar !== 'Ret' && t.karar !== 'Reddedildi' && <>{/* T3-155 (a)");
  });
  it('(b) koşullu kabulün çekince olarak işlendiği firmaya yazılır', () => {
    expect(oku('api/src/firma.ts')).toContain('Koşullu kabulünüz çekince olarak kaydedildi');
  });
  it('(c) avans tahsilinde işe başlama kartı güncellenir ve sahibine bildirilir', () => {
    expect(oku('api/src/ticari.ts')).toContain('Avans tahsil edildi. Diğer ön koşullar tamamsa işe başlama kontrolünde Başlanabilir seçiniz.');
  });
  it('(e) parça sonucu kaydedilince Talimatsız Parça İadesi kartı kapanır; (g) hakediş brütü iki haneye yuvarlanır', () => {
    expect(oku('api/src/teslim_ek.ts')).toContain("await kartKapat(b.db, 'Talimatsız Parça İadesi', id);");
    expect(oku('api/src/ticari.ts')).toContain('g.brut = R2(Number(g.brut));');
  });
});

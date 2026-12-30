import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORM_HEDEFI } from '../src/zorunlu_form.js';

/**
 * BLG-4 (CEO 30.12.2026): açık dosyada imkânsız "Form Bekleniyor: Görev Kabul ve Açılış Onayı" satırı çıkmaz. FR-OPS-004 açılış kararıyla, acil kısa kayıtla
 * (acil_gecici_acilis, YG-259) veya alt dosyada (ana_dosya_ref, YG-003) karşılanır. Hedef bu sayfada olmadığından bölüm aranmaz, açıklama yazılır.
 * Bölüme Git yalnız tam anahtar veya tam başlıkla eşleşir; "ile başlayan" gevşek eşleşme ilgisiz bölüme götürüyordu.
 */
const SRC = join(import.meta.dirname, '..', 'src'); const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');

describe('BLG-4 açılış onayı ve bölüme git', () => {
  it('FR-OPS-004 üç açılış yolunun hepsinde karşılanır', () => {
    const t = readFileSync(join(SRC, 'zorunlu_form.ts'), 'utf8');
    const sql = /const ACILIS_ONAYI = `([^`]+)`/.exec(t)?.[1] ?? '';
    expect(sql).toMatch(/dosya_acilis_karari a WHERE a\.dosya_ref = d\.kimlik/);
    expect(sql).toMatch(/d\.acil_gecici_acilis/);
    expect(sql).toMatch(/d\.ana_dosya_ref IS NOT NULL/);
    expect(t).toMatch(/kod: 'FR-OPS-004', ad: 'Görev Kabul ve Açılış Onayı', sql: ACILIS_ONAYI/);
    // acil kısa kayıt yolu dosyayı acil_gecici_acilis ile açar; normal açılış kararı yazar
    expect(readFileSync(join(SRC, 'acil.ts'), 'utf8')).toMatch(/acil_gecici_acilis: true/);
    expect(readFileSync(join(SRC, 'dosya.ts'), 'utf8')).toMatch(/INSERT INTO dosya_acilis_karari/);
  });
  it('FR-OPS-004 hedefi dosya sayfasında bölüm aramaz, açıklama verir', () => {
    expect(FORM_HEDEFI['FR-OPS-004']?.bolum).toBeUndefined();
    expect(FORM_HEDEFI['FR-OPS-004']?.not).toMatch(/ihbar ekranında/);
    expect(readFileSync(join(WEB, 'Dosya.tsx'), 'utf8')).toMatch(/if \(git\?\.not\) \{ setGitNot\(git\.not\); return; \}/);
  });
  it('bolumAc gevşek "ile başlayan" eşleşme kullanmaz', () => {
    const b = readFileSync(join(WEB, 'DosyaBag.tsx'), 'utf8');
    const fn = b.slice(b.indexOf('export function bolumAc'), b.indexOf('export function bolumAc') + 1500);
    expect(fn).not.toMatch(/startsWith\(bolum\)/);
    expect(fn).toMatch(/dataset\.bolum === bolum/);
  });
});

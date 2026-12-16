import { describe, expect, it } from 'vitest';
import { unvanTurkce } from '../src/unvan.js';

// CEO 16.12.2026: Türkçe ekranlarda firma unvanları Türkçe karakterlerle yazılır.
describe('Unvan Türkçe karakter düzeltmesi', () => {
  it('bilinen kelimeler ve şirket türü kısaltmaları düzelir', () => {
    expect(unvanTurkce('HAGEM DENIZCILIK GEMI VE MAKINA SANAYI TICARET LTD.STI')).toBe('HAGEM DENİZCİLİK GEMİ VE MAKİNA SANAYİ TİCARET LTD. ŞTİ.');
    expect(unvanTurkce('SIRENA MARINE DENIZCILIK SAN. VE TIC. A.S.')).toBe('SIRENA MARINE DENİZCİLİK SAN. VE TİC. A.Ş.');
    expect(unvanTurkce('LOÇA MÜHENDISLIK GEMI MAK. VE PLASTIK GIDA SAN. TIC. LTD. STI.')).toBe('LOÇA MÜHENDİSLİK GEMİ MAK. VE PLASTİK GIDA SAN. TİC. LTD. ŞTİ.');
    expect(unvanTurkce('Vega Denizcilik San. ve Tic. Ltd. Sti.')).toBe('Vega Denizcilik San. ve Tic. Ltd. Şti.');
  });
  it('doğru yazılmış ve bilinmeyen kelimelere dokunmaz (I ile İ ayrımı)', () => {
    for (const x of ['KAYIK ONARIM YATÇILIK', 'ARKIN PRUVA', 'Ege Yat Bakım A.Ş.', 'Deniz Marin Ltd. Şti.', 'KASTEL YACHTING']) expect(unvanTurkce(x)).toBe(x);
  });
});

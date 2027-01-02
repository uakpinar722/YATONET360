// U5-Y03 (K40, YTB-3, karar 118): hasar onarımı açılışında (Kritik ve Yüksek öncelik dışında) "Bilinmiyor" marka, model ve tahrik zorunluluğu delmez;
// seçenek açılış formunda sunulmaz, eksik listesi "Bilinmiyor"u eksik sayar, uyarı "zorunludur" der. Sunucu karşılığı f3_acilis testinde.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const oku = (d: string) => readFileSync(join(__dirname, '..', '..', 'web', 'src', d), 'utf8');
describe('U5-Y03 YTB-3 Bilinmiyor', () => {
  it('açılış formu: seçenek yok, eksik listesi ve uyarı zorunlu dilinde', () => {
    const d = oku('Dosya.tsx'); const m = oku('YatMarka.tsx'); const t = oku('TahrikSecimi.tsx');
    expect(d).toContain("acar && ytb3 && yatEksik.marka && !markaBilinir(ym) && 'Marka ve model', acar && ytb3 && yatEksik.tahrik && tahrikEksik(yt.tahrik) && 'Tahrik'");
    expect(d).toContain('bilinmiyorYok={ytb3}');
    expect(d).toContain('Hasar onarımında marka, model ve tahrik de zorunludur; dosya açılmadan giriniz.');
    expect(d).not.toContain('şimdi girerseniz sonradan ek iş çıkmaz');
    expect(m).toContain('bilinmiyorYok={zorunlu}'); expect(m).toContain('{!zorunlu && <option value={MODEL_BILINMIYOR}>');
    expect(m).toContain("export const markaBilinir = (g: MarkaGirdisi) => markaHazir(g) && !esitTr(g.markaDiger ?? '', BILINMIYOR) && !esitTr(g.modelDiger ?? '', BILINMIYOR);");
    expect(t).toContain("liste.filter((x) => !bilinmiyorYok || x.trim().toLocaleLowerCase('tr') !== 'bilinmiyor')");
    // Kritik ve Yüksek istisnası aynen
    expect(d).toContain("const ytb3 = hizmet === 'Hasar onarımı' && !['Kritik', 'Yüksek'].includes(t.oncelik);");
  });
});

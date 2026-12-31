import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** TST-3 denetim satırları T3-137, T3-146, T3-147 için düzeltme denetimi (statik). */
const K = join(import.meta.dirname, '..', '..');
const oku = (y: string) => readFileSync(join(K, y), 'utf8');

describe('T3-137/146/147', () => {
  it('T3-137: listede tutar etiketli; karar ekranında tutar dökümü ve teknik rapor bağlantısı', () => {
    const w = oku('web/src/Ticari.tsx');
    expect(w).toContain('Genel Toplam (KDV ve Tevkifat Dahil): ${eur(b.genel_toplam_eur)}');
    expect(w).toContain('<AD et="KDV">{eur(t.kdv_tutari_eur)}</AD>');
    expect(w).toContain('href={`/api/sigorta/rapor/${r.kimlik}`}');
    expect(oku('web/src/Eksper.tsx')).toContain('Genel Toplam (KDV ve Tevkifat Dahil)');
    expect(oku('api/src/sigorta.ts')).toContain('return { ...tk, kalemler, raporlar };');
  });
  it('T3-146: öğleden sonra açılan kartın son zamanı ertesi iş günü; Uygulama aşamasında kart onarım işi başlayınca', () => {
    const s = oku('api/src/hatirlatma_ek.ts');
    expect(s).toContain('if (simdi >= son) {');
    expect(s).toContain("e.statu IN ('Aktif', 'Durduruldu', 'Tamamlandı', 'Kapalı')");
  });
  it('T3-147: teknik kabul sıradaki adımı iş durumuna uyar; keşif paketi onay iletisi teklif sonuçlanınca kalkar', () => {
    expect(oku('web/src/TeknikKabul.tsx')).toContain('İşe başlama kontrolü bekleniyor;');
    expect(oku('web/src/KesifPaketi.tsx')).toContain("p.teklif?.statu === 'Karar' ? ''");
  });
});

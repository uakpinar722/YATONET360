import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** TST-3 denetim satırları T3-130, T3-131, T3-135, T3-138, T3-140, T3-152, T3-156 için düzeltme denetimi (statik). */
const K = join(import.meta.dirname, '..', '..');
const oku = (y: string) => readFileSync(join(K, y), 'utf8');

describe('T3-130/131/135/138/140/152/156', () => {
  it('T3-130: İş Tamamlandı teyit sorar, sonraki adımı söyler; nihai hakedişi bekleyen iş emri açık listede kalır', () => {
    const w = oku('web/src/Ticari.tsx');
    expect(w).toContain("'İlerlemesi eksik kalemler var'"); // SDL-K13: firma beyanı dahil
    expect(w).toContain('bu kalemlerin kalan miktarı tamamlanmış sayılır ve ilerleme %100 olur'); // İLR-1 (CEO 02.01.2027)
    expect(w).toContain('Şimdi Hakediş bölümünden nihai hakedişinizi gönderiniz.');
    expect(w).toContain('KAPALI_IE.includes(e.statu) && !e.hakedisBekliyor');
    expect(oku('api/src/firma.ts')).toContain('AS hakedis_bekliyor FROM is_emri e');
  });
  it('T3-131: iade edilen hakedişin kanıtı yeniden kullanılabilir; firmaya İade Edildi yazar', () => {
    expect(oku('api/src/ticari.ts')).toContain("SELECT 1 FROM hakedis WHERE kanit_belge_ref = $1 AND statu <> 'Reddedildi'");
    expect(oku('web/src/Ticari.tsx')).toContain("h.statu === 'Reddedildi' ? 'İade Edildi' : h.statu");
  });
  it('T3-135: Bekletilir sonucunda İşe Başlama Kontrolü kartı kapanmaz; T3-156: kart başlığında dosya numarası tekrarlanmaz', () => {
    const s = oku('api/src/firma.ts');
    expect(s).toContain("if (sonuc !== 'Bekletilir') await kartlariKapat(c, { tur: ISE_BASLAMA");
    expect(s).not.toContain('baslik: `${e.dosya_no} · ${e.is_emri_no} · İşe Başlama Kontrolü`');
  });
  it('T3-138: ilerleme ve hakediş kanıtı ayrı durumda; T3-152: alan KDV hariç ve ileti kalan bedeli yazar', () => {
    const w = oku('web/src/Ticari.tsx');
    expect(w).toContain('deger={hBelge} sec={setHBelge}');
    expect(w).toContain('Ara Hakediş Brüt (EUR, KDV Hariç)');
    expect(oku('api/src/ticari.ts')).toContain('Toplam hakediş iş emri bedelini aşıyor: kalan bedel');
  });
  it('T3-140: kabul, durdurma ve sapma sonuç iletisi verir', () => {
    expect(oku('web/src/Ticari.tsx')).toContain('İş durduruldu; LGM bilgilendirildi.');
    expect(oku('web/src/Ticari.tsx')).toContain('İş emrini kabul ettiniz.');
    expect(oku('web/src/Portallar.tsx')).toContain('Sapma kaydedildi; Dosya Sorumlusuna iletildi.');
  });
});

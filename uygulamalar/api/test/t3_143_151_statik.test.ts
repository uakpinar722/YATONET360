import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { doganGorevAdi, parantezDisiBol } from '../src/ihbar.js';

/** TST-3 denetim satırları T3-143, T3-148, T3-150, T3-151, T3-155 (f) için düzeltme denetimi. */
const K = join(import.meta.dirname, '..', '..');
const oku = (y: string) => readFileSync(join(K, y), 'utf8');

describe('T3-143/148/150/151/155f', () => {
  it('T3-148: parantez içindeki ; görevi bölmez; başlıkta kapanmamış parantez kalmaz', () => {
    const t = 'Muhasebe ve Finans Uzmanı – avans için proformayı en kısa sürede muhasebe hizmetine iletmek (silsile: Ticari İşler Direktörü; limit üstü Genel Müdür Yardımcısı / CEO – D-036); Dosya Sorumlusu – takip';
    const l = parantezDisiBol(t);
    expect(l).toHaveLength(2);
    expect(l[0]).toContain('limit üstü Genel Müdür Yardımcısı / CEO – D-036)');
    expect(doganGorevAdi('BLD-26', 'avans için proformayı muhasebe hizmetine iletmek (silsile: Ticari İşler Direktörü')).not.toContain('(');
    expect(oku('api/src/ihbar.ts')).toContain("new RegExp(`${kx}(['’][a-zçğıöşü]+)?`, 'g')");
  });
  it('T3-143: durdurma kalkınca İş Durduruldu kartları kapanır, bekleyen BLD-04 gönderimi iptal edilir; T3-155 (f): ikinci yeniden başlatma 409', () => {
    const s = oku('api/src/saha_kayit.ts');
    expect(s).toContain("await kartlariKapat(c, { tur: 'İş Durduruldu', nesne: isEmri, durum: ['Bekliyor', 'İade Edildi'] }, 'Tamamlandı');");
    expect(s).toContain("bekleyenGonderimiIptalEt(c, 'BLD-04', isEmri");
    expect(s).toContain("İş emri bu arada yeniden başlatıldı; sayfayı yenileyiniz.");
  });
  it('T3-150: sipariş hazırlanınca Malzeme Talebi kartı kapanır; T3-151: boş durum metni malzeme talebi der', () => {
    expect(oku('api/src/tedarik.ts')).toContain("await kartlariKapat(c, { tur: 'Malzeme Talebi', nesne: fl, durum: ['Bekliyor'] })");
    const b = oku('web/src/Bugun.tsx');
    expect(b).not.toContain('Onaylanan idari talep dağıtıma hazır');
    expect(b).toContain('Onaylanan malzeme talebi dağıtıma hazır olduğunda burada görünür.');
  });
});

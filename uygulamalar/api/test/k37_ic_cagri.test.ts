import { describe, expect, it } from 'vitest';
import { istekBaglami } from '../src/denetim.js';
import { icCagri, icCagriKaydet, icCagriSil } from '../src/ic_cagri.js';

// U2-007 (K37): aynı süreçte ikinci sunucu örneği (saatlik Sistem Öz Denetimi) kurulup kapanınca ana uygulamanın iç çağrısı (ödeme talimatı, iş emri)
// kapalı havuza bağlı kalmaz. İstek içinde isteğin havuzu, istek dışında verilen havuz, o da yoksa ilk kurulan sunucu kullanılır.
describe('U2-007 iç çağrı kaydı havuza göre', () => {
  it('ikinci örnek ana uygulamanın yerine geçmez; kapanınca kaydı silinir', async () => {
    const ana = {}, oz = {};
    icCagriKaydet('deneme', ana, (() => 'ana') as never);
    icCagriKaydet('deneme', oz, (() => 'oz') as never);
    expect((icCagri<() => string>('deneme'))!()).toBe('ana'); // istek dışı: ilk kurulan
    expect((icCagri<() => string>('deneme', oz))!()).toBe('oz'); // verilen havuz
    expect(istekBaglami.run({ havuz: oz }, () => icCagri<() => string>('deneme')!())).toBe('oz'); // isteğin sunucu örneği
    expect(istekBaglami.run({ havuz: ana }, () => icCagri<() => string>('deneme', oz)!())).toBe('ana');
    icCagriSil(oz);
    expect((icCagri<() => string>('deneme', oz))!()).toBe('ana');
    icCagriSil(ana);
    expect(icCagri('deneme')).toBeNull();
  });
});

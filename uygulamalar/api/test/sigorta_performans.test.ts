import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { onayliPerformans, sigortaPerformansIsle } from '../src/sigorta_performans.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { my: 'Müşteri ve Paydaş Gelişim Uzmanı', mpm: 'Müşteri ve Paydaş Gelişim Uzmanı', skg: 'Strateji ve Paydaş İlişkileri Direktörü', ds: 'Dosya Sorumlusu' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test97', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('sigortacı aylık performans raporu (YG-767)', () => {
  it('ay başında açılır; veri 3. iş günü, rapor 5. iş günü 12:00; Müdür hazırlar, Direktör onaylar; onaylı rapor mutabakat belgesine girer', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi) VALUES ($1,'Deneme Sigorta') ON CONFLICT (dosya_ref) DO UPDATE SET sigortaci_adi = 'Deneme Sigorta'`, [d.kimlik]);
    expect(await sigortaPerformansIsle(o.db, new Date('2026-12-01T06:00:00Z'))).toBeGreaterThanOrEqual(1);
    const r = (await o.sup.query(`SELECT kimlik, veri_son, hazir_son FROM sigorta_performans_raporu WHERE sigortaci_adi = 'Deneme Sigorta' AND donem = '2026-11'`)).rows[0];
    expect(new Date(r.veri_son).getUTCHours()).toBe(9); expect(+new Date(r.hazir_son)).toBeGreaterThan(+new Date(r.veri_son));
    // F5a-B6 (CEO 27.12.2026): veri kartı açılmaz; program veriyi hesaplayıp rapora yazar, rapor Hazırlanıyor olur ve değerlendirme kartı açılır.
    expect(await o.kart('Sigorta Performans Verisi', r.kimlik)).toBeUndefined();
    expect((await o.kart('Sigorta Performans Raporu', r.kimlik)).durum).toBe('Bekliyor');
    expect((await o.ist('POST', `/api/sigorta-performans/${r.kimlik}/veri`, await o.gir('ds'))).statusCode).toBe(404); // R01: Müdür Yardımcısı ve Müdür kademeleri Uzmanda birleşti; birim dışı rol veri hazırlayamaz
    expect((await o.ist('POST', `/api/sigorta-performans/${r.kimlik}/veri`, await o.gir('my'))).statusCode).toBe(409); // veri zaten program tarafından yazıldı
    const v = (await o.sup.query(`SELECT veri FROM sigorta_performans_raporu WHERE kimlik = $1`, [r.kimlik])).rows[0].veri;
    expect(v).toMatchObject({ dosyaSayisi: expect.any(Number), sikayet: 0 });
    expect((await o.ist('POST', `/api/sigorta-performans/${r.kimlik}/onaya`, await o.gir('mpm'), { not: 'Süre uyumu iyi' })).statusCode).toBe(200);
    const k = (await o.kart('Sigorta Performans Onayı', r.kimlik)).kimlik;
    expect((await o.karar(k, 'skg', 'Onayla')).statusCode).toBe(200);
    expect(await onayliPerformans(o.db, 'Deneme Sigorta', '2026-11')).toMatchObject({ mudur_notu: 'Süre uyumu iyi' });
    expect(await sigortaPerformansIsle(o.db, new Date('2026-12-02T06:00:00Z'))).toBe(0);
  });
});

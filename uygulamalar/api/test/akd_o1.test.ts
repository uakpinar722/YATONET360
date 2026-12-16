import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { gerekliEgitimler } from '../src/adimlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// AKD-Ö1 (CEO 16.12.2026): yürütülen her rolün oryantasyonu okunur; role yeni atamada (asıl, vekâlet, ikiz görev) ders yeniden beyan edilir;
// tamamlanmadan programda ilerlenmez. Yalnız gerçek programda (üretim) uygulanır.
let o: Ortam;
const ESKI = process.env.YATONET_ORTAM;
beforeAll(async () => { o = await ortamKur('yatonet360_test_akd_o1', { ds: 'Dosya Sorumlusu', tu: 'Teknik Uzman' }); }, 180_000);
afterAll(async () => { await o.kapat(); });
afterEach(() => { if (ESKI === undefined) delete process.env.YATONET_ORTAM; else process.env.YATONET_ORTAM = ESKI; });

describe('Yeni atamada rol oryantasyonu (AKD-Ö1)', () => {
  it('atamadan önceki beyan yetmez; üretimde ders istenir ve program kilitlenir, yeniden beyanla açılır; deneme ortamında istenmez', async () => {
    const ders = (await o.sup.query(`INSERT INTO akademi_ders (ad, tur, icerik, roller, olusturan_ref) VALUES ('AKD-Ö1 Deneme · Teknik Uzman Oryantasyonu', 'Oryantasyon', 'İçerik', ARRAY['Teknik Uzman'], $1) RETURNING kimlik, surum`, [o.K.ds])).rows[0];
    // Kişi dersi önceden okumuş; sonra role yeni ikiz görev ataması yapılıyor.
    await o.sup.query(`INSERT INTO akademi_beyan (ders_ref, surum, personel_ref, beyan_zamani) VALUES ($1, $2, $3, now() - interval '2 days')`, [ders.kimlik, ders.surum, o.K.ds]);
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) SELECT $1, kimlik, 'İkiz Görev' FROM rol WHERE rol_adi = 'Teknik Uzman'`, [o.K.ds]);
    expect((await gerekliEgitimler(o.db, o.K.ds!, false)).map((x) => x.kimlik)).not.toContain(ders.kimlik);
    expect((await gerekliEgitimler(o.db, o.K.ds!, true)).map((x) => x.kimlik)).toContain(ders.kimlik);

    process.env.YATONET_ORTAM = 'uretim';
    const c = await o.gir('ds');
    const r = await o.ist('GET', '/api/yetki/roller', c); expect(r.statusCode).toBe(428); expect(r.json().eksik).toContain('egitim');
    expect(((await o.ist('GET', '/api/ilk-giris/egitim', c)).json() as { kimlik: string }[]).map((x) => x.kimlik)).toContain(ders.kimlik);
    { const b = await o.ist('POST', `/api/ilk-giris/egitim/${ders.kimlik}`, c); expect(b.statusCode, b.body).toBe(200); }
    expect((await gerekliEgitimler(o.db, o.K.ds!, true)).map((x) => x.kimlik)).not.toContain(ders.kimlik);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Eğitim Katılım Beyanı' AND aktor_ref = $1 AND nesne_kimligi = $2::text`, [o.K.ds, ders.kimlik])).rows[0].n).toBe(1);

    process.env.YATONET_ORTAM = 'gelistirme';
    expect((await gerekliEgitimler(o.db, o.K.ds!)).map((x) => x.kimlik)).not.toContain(ders.kimlik);
  });

  it('yeni vekâlette de vekilin dersi yeniden istenir', async () => {
    const ders = (await o.sup.query(`INSERT INTO akademi_ders (ad, tur, icerik, roller, olusturan_ref) VALUES ('AKD-Ö1 Deneme · Dosya Sorumlusu Oryantasyonu', 'Oryantasyon', 'İçerik', ARRAY['Dosya Sorumlusu'], $1) RETURNING kimlik, surum`, [o.K.ds])).rows[0];
    await o.sup.query(`INSERT INTO akademi_beyan (ders_ref, surum, personel_ref, beyan_zamani) VALUES ($1, $2, $3, now() - interval '2 days')`, [ders.kimlik, ders.surum, o.K.tu]);
    expect((await gerekliEgitimler(o.db, o.K.tu!, true)).map((x) => x.kimlik)).not.toContain(ders.kimlik);
    await o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, baslangic_tarihi, bitis_tarihi, kapsam, atayan_ref) SELECT 'VKL-2026-99001', $1, $2, kimlik, 'İzin', current_date, current_date + 5, 'Tam', $1 FROM rol WHERE rol_adi = 'Dosya Sorumlusu'`, [o.K.ds, o.K.tu]);
    expect((await gerekliEgitimler(o.db, o.K.tu!, true)).map((x) => x.kimlik)).toContain(ders.kimlik);
  });
});

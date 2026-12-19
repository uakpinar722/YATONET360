import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anahtarSureIsle, sayfala, surumYolu } from '../src/api_surum.js';
import { ortamKur, type Ortam } from './yardimci.js';
import { istanbulBugun } from '../src/yat.js';

const KADRO = { bim: 'Bilgi İşlem Uzmanı', ds: 'Dosya Sorumlusu' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test125', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('sürümlü API ve entegrasyon anahtarı (YG-1301, YG-1302, YG-1303)', () => {
  it('/api/v1 güncel sürüme yönlenir, yanıt sürüm başlığı taşır; sayfalama standardı', async () => {
    expect(surumYolu('/api/v1/yetkilerim')).toBe('/api/yetkilerim'); expect(surumYolu('/api/yetkilerim')).toBe('/api/yetkilerim'); expect(surumYolu('/saglik')).toBe('/saglik');
    const ds = await o.gir('ds');
    const a = await o.ist('GET', '/api/v1/entegrasyon-anahtari', ds); expect(a.statusCode).toBe(404); expect(a.headers['x-api-surum']).toBe('1');
    expect(sayfala({ sayfa: '3', adet: '500' })).toEqual({ limit: 200, offset: 400, sayfa: 3 }); expect(sayfala(undefined)).toEqual({ limit: 50, offset: 0, sayfa: 1 });
  });
  it('anahtar bir kez gösterilir, özeti saklanır; hizmet hesabı anahtarla girer; iptal ve süre sonunda kabul edilmez; süre izlenir (T-YG1303)', async () => {
    const bim = await o.gir('bim'); const ds = await o.gir('ds');
    expect((await o.ist('POST', '/api/entegrasyon-anahtari', ds, { ad: 'X', hizmetHesabi: 'Y' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/entegrasyon-anahtari', bim, { ad: 'Sigorta Aktarımı', hizmetHesabi: 'sigorta-entegrasyon', gun: 400 })).statusCode).toBe(400);
    const r = (await o.ist('POST', '/api/entegrasyon-anahtari', bim, { ad: 'Sigorta Aktarımı', hizmetHesabi: 'sigorta-entegrasyon', izinler: ['dosya.durum'], gun: 20 })).json();
    expect(r.anahtar).toMatch(/^ygt_[0-9a-f]{8}_/);
    expect((await o.sup.query(`SELECT count(*)::int n FROM entegrasyon_anahtari WHERE anahtar_ozeti = $1`, [r.anahtar])).rows[0].n).toBe(0);
    const kimlik = (anahtar: string) => o.s.inject({ method: 'GET', url: '/api/v1/entegrasyon/kimlik', headers: { 'x-yatonet-anahtar': anahtar } });
    expect((await kimlik('ygt_yanlis_anahtar_degeri_000000')).statusCode).toBe(404);
    const k = await kimlik(r.anahtar); expect(k.statusCode, k.body).toBe(200); expect(k.json()).toMatchObject({ hizmetHesabi: 'sigorta-entegrasyon', izinler: ['dosya.durum'], apiSurum: 1 });
    expect(await anahtarSureIsle(o.db)).toBe(1); expect(await anahtarSureIsle(o.db)).toBe(0);
    expect((await o.kart('Entegrasyon Anahtarı Yenileme', r.kimlik)).durum).toBe('Bekliyor');
    expect((await o.ist('POST', `/api/entegrasyon-anahtari/${r.kimlik}/iptal`, bim, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/entegrasyon-anahtari/${r.kimlik}/iptal`, bim, { gerekce: 'Sızma şüphesi' })).statusCode).toBe(200);
    expect((await kimlik(r.anahtar)).statusCode).toBe(404);
    const r2 = (await o.ist('POST', '/api/entegrasyon-anahtari', bim, { ad: 'Eski', hizmetHesabi: 'h', gun: 1 })).json();
    await anahtarSureIsle(o.db, new Date(Date.now() + 3 * 86_400_000));
    expect((await o.sup.query(`SELECT durum FROM entegrasyon_anahtari WHERE kimlik = $1`, [r2.kimlik])).rows[0].durum).toBe('Süresi Doldu');
  });
  it('API sürüm takvimi: kapanış, kullanan sistemin hazırlık süresinden önce olamaz (T-YG1301)', async () => {
    const bim = await o.gir('bim'); const yakin = istanbulBugun(new Date(Date.now() + 10 * 86_400_000)); const uzak = istanbulBugun(new Date(Date.now() + 200 * 86_400_000));
    expect((await o.ist('POST', '/api/api-surumu', bim, { surum: 1, aciklama: 'İlk sürüm', kapanis: yakin, hazirlikGun: 90 })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/api-surumu', bim, { surum: 1, aciklama: 'İlk sürüm', kapanis: uzak, hazirlikGun: 90 })).statusCode).toBe(200);
    const v = (await o.ist('GET', '/api/entegrasyon-anahtari', bim)).json();
    expect(v.surumler[0]).toMatchObject({ surum: 1, kapanis_tarihi: uzak, hazirlik_suresi_gun: 90 });
  });
});

describe('sistem alanları (YG-1380)', () => {
  it('her tablo birincil anahtar ve zaman damgası taşır; yeni tablo bu kurala uymalıdır (T-YG1380)', async () => {
    const eksik = (await o.sup.query(`SELECT t.table_name FROM information_schema.tables t WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      AND (NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.data_type LIKE 'timestamp%')
        OR NOT EXISTS (SELECT 1 FROM information_schema.table_constraints k WHERE k.table_schema = 'public' AND k.table_name = t.table_name AND k.constraint_type = 'PRIMARY KEY'))`)).rows.map((r) => r.table_name);
    expect(eksik).toEqual([]);
  });
});

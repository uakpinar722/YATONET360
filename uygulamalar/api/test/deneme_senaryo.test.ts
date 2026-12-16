import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DGR-2 (CEO 16.12.2026): deneme senaryoları program içinde; adımda sorun ekran görüntüsüyle bildirilir, CEO'ya düşer. Deneme girişi kapalıyken uç noktalar yoktur.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_dgr2', { patron: 'CEO', ds: 'Dosya Sorumlusu' }); }, 180_000);
afterAll(async () => { await o.kapat(); });
const ESKI = { ortam: process.env.YATONET_ORTAM, kod: process.env.DENEME_GIRIS_KODU };
afterEach(() => { process.env.YATONET_ORTAM = ESKI.ortam; if (ESKI.kod === undefined) delete process.env.DENEME_GIRIS_KODU; else process.env.DENEME_GIRIS_KODU = ESKI.kod; });
const ac = () => { process.env.DENEME_GIRIS_KODU = 'DENEME-KOD-123'; process.env.YATONET_ORTAM = 'gelistirme'; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4ISeHFTEMLQkAkL9BAbKfPiIAAAAASUVORK5CYII=';

describe('Deneme senaryoları ve sorun bildirimi (DGR-2)', () => {
  it('deneme girişi kapalıyken ve üretimde uç noktalar 404 döner', async () => {
    const c = await o.gir('ds');
    delete process.env.DENEME_GIRIS_KODU;
    expect((await o.ist('GET', '/api/deneme/senaryolar', c)).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/deneme/sorun', c, { senaryoKod: 'YS-1', adimNo: 1, aciklama: 'Düğme çalışmadı.' })).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/deneme/sorunlar', c)).statusCode).toBe(404);
    process.env.DENEME_GIRIS_KODU = 'DENEME-KOD-123'; process.env.YATONET_ORTAM = 'uretim';
    expect((await o.ist('GET', '/api/deneme/senaryolar', c)).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/deneme/senaryolar')).statusCode).toBe(404);
  });

  it('deneme kişisi kendi senaryolarını görür; eşleşmeyen hesap tüm kişileri görür', async () => {
    ac();
    expect((await o.ist('GET', '/api/deneme/senaryolar')).statusCode).toBe(401);
    const g = await o.ist('POST', '/api/deneme/giris', undefined, { kod: 'DENEME-KOD-123', eposta: 'ceo@deneme.yatonet.local' }); expect(g.statusCode, g.body).toBe(200);
    const kisi = g.cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string;
    const c = (await o.ist('GET', '/api/deneme/senaryolar', kisi)).json();
    expect(c.ceo).toBe(true); expect(c.tumu).toBe(false);
    expect(c.senaryolar.map((k: { id: string }) => k.id)).toEqual(['ceo']);
    const p = (await o.ist('GET', '/api/deneme/senaryolar', await o.gir('patron'))).json();
    expect(p.ceo).toBe(true); expect(p.tumu).toBe(true);
    const d = (await o.ist('GET', '/api/deneme/senaryolar', await o.gir('ds'))).json();
    expect(d.ceo).toBe(false); expect(d.tumu).toBe(true); expect(d.senaryolar.length).toBeGreaterThan(10);
  });

  it('sorun görüntüyle bildirilir, CEO bildirim alır, listeler, görüntüyü indirir ve durumu işler', async () => {
    ac();
    const ds = await o.gir('ds'), ceo = await o.gir('patron');
    expect((await o.ist('POST', '/api/deneme/sorun', ds, { senaryoKod: 'YOK-9', adimNo: 1, aciklama: 'Düğme çalışmadı.' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/deneme/sorun', ds, { senaryoKod: 'YS-1', adimNo: 99, aciklama: 'Düğme çalışmadı.' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/deneme/sorun', ds, { senaryoKod: 'YS-1', adimNo: 1, aciklama: 'yok' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/deneme/sorun', ds, { senaryoKod: 'YS-1', adimNo: 1, aciklama: 'Düğme çalışmadı.', gorsel: 'data:image/png;base64,QUJDREVGR0hJSktMTU5PUA==' })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/deneme/sorun', ds, { senaryoKod: 'YS-1', adimNo: 3, aciklama: 'Fotoğraf eklenemedi.', gorsel: PNG });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().sorunNo).toMatch(/^DS-\d{4}$/);
    const n = (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [o.K.patron, `Deneme Sorunu ${r.json().sorunNo} · Hasar İhbarı Açma · 3. Adım`])).rows[0].n;
    expect(n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Deneme Sorunu Bildirildi' AND aktor_ref = $1`, [o.K.ds])).rows[0].n).toBe(1);

    expect((await o.ist('GET', '/api/deneme/sorunlar', ds)).statusCode).toBe(403);
    const l = await o.ist('GET', '/api/deneme/sorunlar', ceo); expect(l.statusCode, l.body).toBe(200);
    const s = l.json().sorunlar.find((x: { sorun_no: string }) => x.sorun_no === r.json().sorunNo);
    expect(s).toMatchObject({ senaryo_kod: 'YS-1', senaryo_ad: 'Hasar İhbarı Açma', kisi: 'Yat Sahibi', adim_no: 3, durum: 'Açık', gorsel_var: true });
    expect((await o.ist('GET', `/api/deneme/sorun/${s.kimlik}/gorsel`, ds)).statusCode).toBe(403);
    const g = await o.ist('GET', `/api/deneme/sorun/${s.kimlik}/gorsel`, ceo);
    expect(g.statusCode).toBe(200); expect(g.headers['content-type']).toBe('image/png');
    expect(String(g.headers['content-disposition'])).toContain(`${r.json().sorunNo}.png`);
    expect(g.rawPayload.subarray(0, 4).toString('latin1')).toBe('\x89PNG');

    expect((await o.ist('POST', `/api/deneme/sorun/${s.kimlik}/durum`, ds, { durum: 'Çözüldü' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/deneme/sorun/${s.kimlik}/durum`, ceo, { durum: 'Bilinmeyen' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/deneme/sorun/${s.kimlik}/durum`, ceo, { durum: 'Çözüldü', not: 'Düzeltildi.' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum, durum_notu FROM deneme_sorunu WHERE kimlik = $1`, [s.kimlik])).rows[0]).toEqual({ durum: 'Çözüldü', durum_notu: 'Düzeltildi.' });
    expect((await o.ist('POST', `/api/deneme/sorun/${s.kimlik}/durum`, ceo, { durum: 'Geçersiz' })).statusCode).toBe(409);
  });
});

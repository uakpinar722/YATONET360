import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gonderilenler } from '../src/is_gonderim.js';
import { kartAc } from '../src/is_motoru.js';
import { izYaz } from '../src/denetim.js';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * SDL-3 (CEO 31.12.2026): "İş kime gitti?" görünürlüğü. Kart açan işlemin yanıtında gonderildi alanı (rol, kişi, başlık) dolu gelir; alıcı yeni işini
 * GET /is/yeni ile gönderenle birlikte görür; kart açmayan yanıtta ve hata yanıtında alan yoktur. Yeni basamak yoktur: akış aynı kalır.
 */
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', idr: 'İdari İşler Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', cg: 'CEO' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_sdl3', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('SDL-3 iş kime gitti', () => {
  it('kart açan işlemin yanıtında gonderildi dolu; alıcı yeni işini gönderenle görür; kademe kararı da bildirir', async () => {
    const r = await o.ist('POST', '/api/idari-talep', await o.gir('ds'), { konu: 'Yazıcı', gerekce: 'Arıza' });
    expect(r.statusCode, r.body).toBe(200);
    const j = r.json(); expect(j.talepNo).toBeTruthy();
    expect(Array.isArray(j.gonderildi)).toBe(true); expect(j.gonderildi.length).toBeGreaterThan(0);
    expect(j.gonderildi[0]).toMatchObject({ rol: 'Operasyon Müdürü', baslik: expect.stringContaining('Yazıcı'), tur: 'İdari Talep', bende: false });
    expect(j.gonderildi[0]).toHaveProperty('kisi');

    // Alıcı: Operasyon Müdürü yeni işini gönderenle (Dosya Sorumlusu ve adı) görür; gönderenin kendisine bu iş düşmez.
    const y = (await o.ist('GET', '/api/is/yeni', await o.gir('opm'))).json();
    const is = y.isler.find((x: { kart: string }) => x.kart === j.gonderildi[0].kart);
    expect(is).toMatchObject({ baslik: expect.stringContaining('Yazıcı'), gonderen: { rol: 'Dosya Sorumlusu', ad: expect.stringContaining('Dosya Sorumlusu ds') } });
    expect(y.simdi).toBeTruthy(); expect(y).not.toHaveProperty('gonderildi');
    expect((await o.ist('GET', '/api/is/yeni', await o.gir('ds'))).json().isler.some((x: { kart: string }) => x.kart === j.gonderildi[0].kart)).toBe(false);

    // Son makamın onayı yeni görev kartı açar (İdari İşler Uzmanı); karar yanıtı da işin kime gittiğini söyler.
    const k = await o.karar(j.gonderildi[0].kart, 'opm', 'Onayla'); expect(k.statusCode, k.body).toBe(200);
    expect(k.json().gonderildi).toEqual(expect.arrayContaining([expect.objectContaining({ rol: 'İdari İşler Uzmanı', tur: 'İdari Talep Hazırlığı' })]));
  });

  it('hata yanıtında ve kart açmayan yanıtta gonderildi yok', async () => {
    const h = await o.ist('POST', '/api/idari-talep', await o.gir('ds'), { konu: 'Toner' }); expect(h.statusCode).toBe(400);
    expect(h.json()).not.toHaveProperty('gonderildi');
    expect((await o.ist('GET', '/api/idari-talep', await o.gir('ds'))).json()).not.toHaveProperty('gonderildi');
  });

  it('kişiye verilen kartta kişi adı yazılır; işlemi yapan aynı kişiyse bende ve rolü döner', async () => {
    const id = await kartAc(o.db, { tur: 'Deneme Görevi', kategori: 'gorev', baslik: 'SDL-3 Kişiye Görev', sahipKullanici: o.K.idr });
    const [g] = await gonderilenler(o.db, [id], [], o.K.ds!);
    expect(g).toMatchObject({ rol: 'İdari İşler Uzmanı', kisi: expect.stringContaining('İdari İşler Uzmanı idr'), baslik: 'SDL-3 Kişiye Görev', bende: false });
    const [b] = await gonderilenler(o.db, [id], [], o.K.idr!);
    expect(b).toMatchObject({ bende: true, benimRolum: 'İdari İşler Uzmanı' });
  });

  it('U1-022: hazırlayanı olmayan kartta gönderen, kartı açan isteğin işlem izindeki kişidir ("otomatik" yazılmaz)', async () => {
    const id = await kartAc(o.db, { tur: 'Deneme Görevi', kategori: 'gorev', baslik: 'U1-022 Kendiliğinden Açılan', sahipKullanici: o.K.idr });
    const il = `u1022-${Date.now()}`;
    await o.sup.query(`UPDATE bildirim SET iliski_kimligi = $2 WHERE is_ref = $1`, [id, il]);
    await izYaz(o.db, { aktor: o.K.ds!, eylem: 'Deneme İşlemi', sonuc: 'Başarılı', iliski: il });
    const is = (await o.ist('GET', '/api/is/yeni', await o.gir('idr'))).json().isler.find((x: { kart: string }) => x.kart === id);
    expect(is).toMatchObject({ gonderen: { rol: 'Dosya Sorumlusu', ad: expect.stringContaining('Dosya Sorumlusu ds') } });
  });
});

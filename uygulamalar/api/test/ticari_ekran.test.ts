import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// YG-1613: Ticari İşler Direktörünün ayrı "Göstergeler ve Bütçe" ve "Tahsilat ve Kapanış" ekranları.
const KADRO = { tid: 'Ticari İşler Direktörü', ds: 'Dosya Sorumlusu', ts: 'Teknik Sorumlu' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_ticari_ekran', KADRO); });
afterAll(async () => { await o.kapat(); });

describe('Ticari İşler Direktörü ekranları (YG-1613)', () => {
  it('yetkisiz role kapalıdır', async () => {
    const ds = await o.gir('ds');
    expect((await o.ist('GET', '/api/ticari/gostergeler', ds)).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/ticari/kapanis', ds)).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/ticari/butce-birim?yil=2026&birim=Teknik%20ve%20Operasyon%20Direktörlüğü', ds)).statusCode).toBe(404);
  });
  it('CEO 11.12.2026: bütçe birim ayrıntısı aylık seri, kaynak dağılımı ve en büyük kalemleri verir', async () => {
    const tid = await o.gir('tid');
    expect((await o.ist('GET', '/api/ticari/butce-birim?yil=abc&birim=X', tid)).statusCode).toBe(400);
    const r = await o.ist('GET', `/api/ticari/butce-birim?yil=2026&birim=${encodeURIComponent('Teknik ve Operasyon Direktörlüğü')}`, tid); expect(r.statusCode, r.body).toBe(200);
    const v = r.json(); expect(v.aylik).toHaveLength(12); expect(Array.isArray(v.kaynaklar)).toBe(true); expect(v.enBuyuk.length).toBeLessThanOrEqual(10);
    expect(v.gerceklesen).toBeCloseTo(v.aylik.reduce((a: number, x: number) => a + x, 0), 1);
  });
  it('göstergeler dönem verisinden okunur; geciken mutabakat gönderimi uyarı verir', async () => {
    await o.sup.query(`INSERT INTO sigorta_mutabakat_raporu (sigortaci_adi, donem, kesim_tarihi, gonderim_son) VALUES ('Deneme Sigorta', '2026-10', '2026-10-31', '2026-11-05')`);
    const r = await o.ist('GET', '/api/ticari/gostergeler?donem=2026-10', await o.gir('tid')); expect(r.statusCode, r.body).toBe(200);
    const v = r.json();
    expect(v.donem).toBe('2026-10');
    expect(v.mutabakat).toEqual({ toplam: 1, gonderilen: 0, geciken: 1 });
    expect(v.teklif.hedef).toBe(70);
    expect(v.butce.yil).toBe(2026);
    expect(v.sigortaTahsilat.vadeGun).toBe(30);
    expect(Object.keys(v.maliSonuc)).toEqual(['kesim', 'faturalanmamisIs', 'tahsilEdilmemis', 'firmayaOdenmemis']);
  });
  it('teknik kapanışı yapılmış dosya mali kapanış bekleyenlerde iş günüyle görünür', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET statu = 'Teknik Kapalı' WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO kapanis_kontrolu (dosya_ref, hazirlayan_ref, yetki_kapsam_kontrolu, uygulama_kontrolu, test_kabul_kontrolu, acik_konu_kontrolu, garanti_kontrolu, arsiv_kontrolu, yazisma_beyani, cikis_statusu, durum, kapanis_zamani)
      VALUES ($1,$2,true,true,true,true,true,true,true,'Teknik Kapalı','Onaylandı', now() - interval '40 days')`, [d.kimlik, o.K.ds]);
    const v = (await o.ist('GET', '/api/ticari/kapanis', await o.gir('tid'))).json();
    const x = v.bekleyen.find((y: { kimlik: string }) => y.kimlik === d.kimlik);
    expect(x.isGunu).toBeGreaterThan(15);
    expect(x.durum).toBe('Uyarı');
    expect([v.hedef, v.uyari]).toEqual([10, 15]);
  });
});

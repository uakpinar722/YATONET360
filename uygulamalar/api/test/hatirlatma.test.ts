import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// CEO 16.12.2026: süresi yaklaşan iş ve toplantı ekran ortasında hatırlatılır; kullanıcı açar/kapatır ve ne kadar önce hatırlatılacağını ayarlar.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_hatirlatma', { ds: 'Dosya Sorumlusu', tu: 'Teknik Uzman' }); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('Hatırlatma kutusu', () => {
  it('24 saat içindeki toplantı listelenir, uzaktaki listelenmez; varsayılan ayar döner', async () => {
    const ds = await o.gir('ds');
    const yakin = (await o.sup.query(`INSERT INTO toplanti (tpl_kod, konu, baslangic, sure_dk, baskan_ref, duzenleyen_ref, durum) VALUES ('TPL-01', 'Yakın Toplantı', now() + interval '10 minutes', 30, $1, $1, 'Planlandı') RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const uzak = (await o.sup.query(`INSERT INTO toplanti (tpl_kod, konu, baslangic, sure_dk, baskan_ref, duzenleyen_ref, durum) VALUES ('TPL-01', 'Uzak Toplantı', now() + interval '3 days', 30, $1, $1, 'Planlandı') RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    for (const t of [yakin, uzak]) await o.sup.query(`INSERT INTO toplanti_katilimci (toplanti_ref, kullanici_ref) VALUES ($1, $2)`, [t, o.K.ds]);
    const r = await o.ist('GET', '/api/hatirlatmalar', ds); expect(r.statusCode, r.body).toBe(200);
    const v = r.json() as { ayar: { acik: boolean; toplantiDk: number; isDk: number }; kayitlar: { tur: string; baslik: string; toplanti?: string }[] };
    expect(v.ayar).toEqual({ acik: true, toplantiDk: 15, isDk: 120 });
    expect(v.kayitlar.map((x) => x.baslik)).toContain('Yakın Toplantı');
    expect(v.kayitlar.map((x) => x.baslik)).not.toContain('Uzak Toplantı');
    // Başkasının toplantısı görünmez.
    expect(((await o.ist('GET', '/api/hatirlatmalar', await o.gir('tu'))).json().kayitlar as { baslik: string }[]).map((x) => x.baslik)).not.toContain('Yakın Toplantı');
  });

  it('ayar kaydedilir ve sınırlar denetlenir', async () => {
    const ds = await o.gir('ds');
    expect((await o.ist('POST', '/api/profil/hatirlatma', ds, { acik: false, toplantiDk: 30, isDk: 240 })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/hatirlatmalar', ds)).json().ayar).toEqual({ acik: false, toplantiDk: 30, isDk: 240 });
    for (const g of [{ acik: 'evet', toplantiDk: 30, isDk: 240 }, { acik: true, toplantiDk: 1, isDk: 240 }, { acik: true, toplantiDk: 30, isDk: 5000 }, { acik: true, toplantiDk: 30.5, isDk: 240 }, {}])
      expect((await o.ist('POST', '/api/profil/hatirlatma', ds, g)).statusCode).toBe(400);
    await expect(o.sup.query(`UPDATE kullanici_hesabi SET hatirlatma_ayari = '{"acik": true, "toplantiDk": 500, "isDk": 60}' WHERE kimlik = $1`, [o.K.ds])).rejects.toThrow();
  });
});

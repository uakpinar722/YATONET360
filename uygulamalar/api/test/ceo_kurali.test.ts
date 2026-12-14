import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// CEO-1, IDT-1, ZMT-1, YDG-1 (CEO 14.12.2026): CEO kişisel/operasyonel giriş formu doldurmaz; CEO adına kaydı CEO Asistanı girer.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_ceok', { ust: 'CEO', asi: 'CEO Asistanı', ds: 'Dosya Sorumlusu', tid: 'Ticari İşler Direktörü', mfm: 'Muhasebe ve Finans Müdürü' }); }, 120_000);
afterAll(async () => { await o.kapat(); });
const G = { ulke: 'Yunanistan', baslangic: '2027-03-01', bitis: '2027-03-03' };

describe('CEO giriş formu doldurmaz (CEO-1)', () => {
  it('CEO kişisel ve operasyonel kayıt açamaz; ekran bayrakları buna göre gelir', async () => {
    const c = await o.gir('ust');
    for (const [u, p] of [['/api/zimmet', { ekipman: 'Dizüstü', tarih: '2026-12-01' }], ['/api/idari-talep', { konu: 'Kırtasiye', gerekce: 'Ofis' }], ['/api/izin', { tur: 'Mazeret', baslangic: '2027-02-01', bitis: '2027-02-01' }],
      ['/api/masraf', { tur: 'Yemek', tarih: '2026-12-01', tutarTl: 100, kur: 40, belgeOzeti: 'F1' }], ['/api/yurtdisi-gorev', G], ['/api/puantaj', { tarih: '2026-12-01', gunTuru: 'Çalışma' }]] as const) {
      const r = await o.ist('POST', u, c, p); expect(r.statusCode, u).toBe(403); expect(r.body, u + ' ' + JSON.stringify(r.headers)).toContain('CEO Asistanı');
    }
    expect((await o.ist('GET', '/api/idari-talep', c)).json().acabilir).toBe(false);
    expect((await o.ist('GET', '/api/personel-ek', c)).json().beyanEder).toBe(false);
    const d = await o.gir('ds');
    const it = (await o.ist('GET', '/api/idari-talep', d)).json(); expect(it.acabilir).toBe(true); expect(it.limitler).toEqual({ tid: 5000, gmy: 10000 });
    expect((await o.ist('GET', '/api/personel-ek', d)).json().beyanEder).toBe(true);
  });

  it('CEO Asistanı CEO adına yurt dışı görevlendirmeyi onaysız kaydeder; başkası CEO adına giremez (YDG-1)', async () => {
    const r = await o.ist('POST', '/api/yurtdisi-gorev', await o.gir('asi'), { ...G, adina: 'CEO' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().onaysiz).toBe(true);
    const k = (await o.sup.query(`SELECT personel_ref, durum FROM yurtdisi_gorev WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(k.durum).toBe('Onaylandı');
    expect((await o.sup.query(`SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif'`, [k.personel_ref])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE nesne_kimligi = $1`, [r.json().kimlik])).rowCount).toBe(0);
    expect((await o.sup.query(`SELECT aktor_ref FROM denetim_izi WHERE eylem = 'CEO Adına Yurt Dışı Görevlendirme' AND nesne_kimligi = $1`, [r.json().kimlik])).rows[0]?.aktor_ref).toBe(o.K.asi);
    expect((await o.ist('POST', '/api/yurtdisi-gorev', await o.gir('ds'), { ...G, adina: 'CEO' })).statusCode).toBe(403);
  });

  it('düğme altındaki onay makamı asıl rolden gelir (YDG-1)', async () => {
    const m = (await o.ist('GET', '/api/yurtdisi-gorev/makam', await o.gir('ds'))).json().makam;
    expect(typeof m).toBe('string'); expect(m).not.toBe('Birim Amiriniz');
  });

  it('Ön Muhasebe kaydını yalnız Muhasebe ve Finans Müdürü girer; CEO ve TİD izler (ONM-1)', async () => {
    const G2 = { tarih: '2026-12-01', kalem: 'Kırtasiye', tutar: 50 };
    for (const k of ['ust', 'tid']) {
      const c = await o.gir(k);
      expect((await o.ist('GET', '/api/on-muhasebe/hesaplar', c)).statusCode, k).toBe(200);
      expect((await o.ist('GET', '/api/on-muhasebe/yetki', c)).json().giris, k).toBe(false);
      const r = await o.ist('POST', '/api/on-muhasebe/genel-gider', c, G2); expect(r.statusCode, k).toBe(403); expect(r.body).toContain('Muhasebe ve Finans Müdürü yapar');
    }
    const m = await o.gir('mfm');
    expect((await o.ist('GET', '/api/on-muhasebe/yetki', m)).json().giris).toBe(true);
    expect((await o.ist('POST', '/api/on-muhasebe/genel-gider', m, G2)).statusCode).toBe(200);
  });
});

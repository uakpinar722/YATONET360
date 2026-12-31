import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * SDL H2 (CEO 31.12.2026): Operasyon Müdürü Dosya Ekibini Ata formunda ekip, yat değeri ve keşif firmasını tek formda girer; "Ekibi Ata" önce yat değerini kaydeder,
 * sonra ekibi atar ve keşif iş emrini yayımlar. Yat değerini giremeyen kişide (YDG-2) bugünkü yol sürer: yat değeri görevi ve Keşif Talebi Hazır görevi düşer.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', sc: 'Paydaş Yönetimi Uzmanı' };
let o: Ortam; let firma: string;
const dosya = async () => (await o.dosyaAc({ sigortaci: 'SG', hasarNo: `H-H2-${Math.random()}`, yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' })).kimlik as string;
const kesifler = async (d: string) => (await o.sup.query(`SELECT kurulus_ref, statu FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN'`, [d])).rows;
const yatDegeri = async (d: string) => (await o.sup.query(`SELECT durum, deger_eur FROM dosya_yat_degeri WHERE dosya_ref = $1`, [d])).rows[0];
const ekip = (om: string) => ({ 'Dosya Sorumlusu': o.K.ds!, 'Operasyon Müdürü': om, 'Teknik Müdür': o.K.ty!, 'Teknik Uzman': o.K.tu! });
const onayla = async (d: string) => { const k = await o.kart('Dosya Ekibi Onayı', d); if (k) expect((await o.karar(k.kimlik, 'tm', 'Onayla')).statusCode).toBe(200); };

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_sdl_h2', KADRO);
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'H2 Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
}, 180_000);
afterAll(async () => { await o?.kapat(); });

describe('SDL H2 tek form: ekip + yat değeri + keşif firması', () => {
  it('formda yat değeri görünür (hasar dosyası, değer kesin değil)', async () => {
    const d = await dosya();
    const v = (await o.ist('GET', `/api/dosya/${d}/yat-degeri`, await o.gir('opm'))).json();
    expect(v).toMatchObject({ durum: 'Bekliyor', gerekli: true });
  });

  it('kendini Operasyon Müdürü atayan kişi yat değerini aynı formda girer: değer kesinleşir, keşif iş emri kendiliğinden çıkar, yat değeri görevi açılmaz', async () => {
    const d = await dosya();
    const r = await o.ist('POST', `/api/dosya/${d}/ekip-toplu`, await o.gir('opm'), { atamalar: ekip(o.K.opm!), kesifFirma: firma, yatDegeri: { deger: 2500000, dayanak: 'Poliçe değeri' } });
    expect(r.statusCode, r.body).toBe(200);
    expect(await yatDegeri(d)).toMatchObject({ durum: 'Kesin' }); expect(Number((await yatDegeri(d)).deger_eur)).toBe(2500000);
    await onayla(d);
    expect((await kesifler(d)).map((x) => [x.kurulus_ref, x.statu])).toEqual([[firma, 'Kabul Bekliyor']]);
    expect(await o.kart('Keşif Talebi Hazır', d)).toBeUndefined();
    expect(await o.kart('Yat Değeri Görüşü', d)).toBeUndefined();
  });

  it('yat değeri boş bırakılırsa bugünkü yol: iş emri çıkmaz, engel Keşif Talebi Hazır görevinde, Operasyon Müdürüne yat değeri görevi', async () => {
    const d = await dosya();
    expect((await o.ist('POST', `/api/dosya/${d}/ekip-toplu`, await o.gir('opm'), { atamalar: ekip(o.K.opm!), kesifFirma: firma })).statusCode).toBe(200);
    await onayla(d);
    expect(await kesifler(d)).toHaveLength(0);
    expect((await o.kart('Keşif Talebi Hazır', d)).ozet).toContain('yat değeri');
    expect((await o.kart('Yat Değeri Görüşü', d)).sahip_kullanici_ref).toBe(o.K.opm);
  });

  it('yat değerini giremeyen kişi (başkasını Operasyon Müdürü atayan) gönderirse reddedilir; eksik dayanak reddedilir', async () => {
    const d = await dosya();
    expect((await o.ist('POST', `/api/dosya/${d}/ekip-toplu`, await o.gir('opm'), { atamalar: ekip(o.K.oy!), yatDegeri: { deger: 1000000, dayanak: 'Ekspertiz' } })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${d}/ekip-toplu`, await o.gir('opm'), { atamalar: ekip(o.K.opm!), yatDegeri: { deger: 1000000, dayanak: ' ' } })).statusCode).toBe(400);
    expect(await yatDegeri(d)).toBeUndefined();
  });
});

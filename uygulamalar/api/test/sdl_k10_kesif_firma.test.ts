import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * SDL-K10 (CEO 31.12.2026): keşif firmasını Operasyon Müdürü dosya açılışında (Dosya Ekibini Ata formu) isteğe bağlı seçer. Ekip tamamlanınca keşif iş emri
 * (mali limit 0, onaysız) bu firmaya kendiliğinden yayımlanır; Teknik Müdüre bilgi gider ve firma kabul etmeden "Firmayı Değiştir" der.
 * Firma seçilmezse bugünkü yol (Teknik Müdürün "Keşif Talebi Hazır" görevi) sürer.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', sc: 'Paydaş Yönetimi Uzmanı' };
let o: Ortam; let firmaA: string; let firmaB: string;
const tumEkip = () => ({ 'Dosya Sorumlusu': o.K.ds!, 'Operasyon Müdürü': o.K.oy!, 'Teknik Müdür': o.K.ty!, 'Teknik Uzman': o.K.tu! });
const dosya = async () => {
  const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo: `H-K10-${Math.random()}`, yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' });
  await o.sup.query(`INSERT INTO dosya_yat_degeri (dosya_ref, durum, deger_eur, ek_police_durumu) VALUES ($1,'Kesin',10000000,'Gerekli değil') ON CONFLICT DO NOTHING`, [d.kimlik]);
  return d.kimlik as string;
};
const kesifler = async (d: string) => (await o.sup.query(`SELECT kimlik, kurulus_ref, statu, firma_bedeli_eur, hazirlayan_ref FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' ORDER BY olusturma_zamani`, [d])).rows;
const toplu = async (d: string, x: Record<string, unknown>) => o.ist('POST', `/api/dosya/${d}/ekip-toplu`, await o.gir('opm'), { atamalar: tumEkip(), ...x });

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_sdl_k10', KADRO);
  firmaA = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Keşif Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  firmaB = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Yedek Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firmaA, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  await o.agaKabul(firmaB, { risk: 'Standart', gerekce: 'Belgeler tamam' });
}, 180_000);
afterAll(async () => { await o?.kapat(); });

describe('SDL-K10 keşif firması açılışta', () => {
  it('firma seçilirse ekip tamamlanınca keşif iş emri onaysız yayımlanır; Keşif Talebi Hazır görevi açılmaz, Teknik Müdüre bilgi gider', async () => {
    const d = await dosya();
    const r = await toplu(d, { kesifFirma: firmaA }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().durum).toBe('Onaya Gönderildi'); // teknik atama Teknik Müdür onayına gider; firma dosyada bekler
    expect(await kesifler(d)).toHaveLength(0);
    const k = await o.kart('Dosya Ekibi Onayı', d); expect((await o.karar(k.kimlik, 'tm', 'Onayla')).statusCode).toBe(200);
    const l = await kesifler(d); expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ kurulus_ref: firmaA, statu: 'Kabul Bekliyor', hazirlayan_ref: o.K.ty }); expect(Number(l[0].firma_bedeli_eur)).toBe(0);
    expect(await o.kart('Keşif Talebi Hazır', d)).toBeUndefined();
    expect(await o.kart('İş Emri', l[0].kimlik)).toBeUndefined(); // mali limit 0: onay kartı yok
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Keşif İş Emri Keşif Tersane A.Ş. Firmasına Gönderildi'`, [o.K.ty])).rowCount).toBe(1);
  });

  it('Teknik Müdür firma kabul etmeden firmayı değiştirir: eski iş emri İptal, aynısı yeni firmaya gider; başkası değiştiremez', async () => {
    const d = await dosya();
    expect((await toplu(d, { kesifFirma: firmaA })).statusCode).toBe(200);
    await o.karar((await o.kart('Dosya Ekibi Onayı', d)).kimlik, 'tm', 'Onayla');
    const [e] = await kesifler(d);
    expect((await o.ist('POST', `/api/is-emri/${e.kimlik}/firma-degistir`, await o.gir('ds'), { firma: firmaB })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/is-emri/${e.kimlik}/firma-degistir`, await o.gir('ty'), { firma: firmaA })).statusCode).toBe(409);
    const r = await o.ist('POST', `/api/is-emri/${e.kimlik}/firma-degistir`, await o.gir('ty'), { firma: firmaB }); expect(r.statusCode, r.body).toBe(200);
    const l = await kesifler(d);
    expect(l.map((x) => [x.kurulus_ref, x.statu])).toEqual([[firmaA, 'İptal'], [firmaB, 'Kabul Bekliyor']]);
    expect((await o.ist('POST', `/api/is-emri/${e.kimlik}/firma-degistir`, await o.gir('ty'), { firma: firmaA })).statusCode).toBe(409); // iptal edilen iş emrinde yeniden değiştirilmez
  });

  it('firma seçilmezse bugünkü yol: iş emri açılmaz, Teknik Müdüre Keşif Talebi Hazır görevi', async () => {
    const d = await dosya();
    expect((await toplu(d, {})).statusCode).toBe(200);
    await o.karar((await o.kart('Dosya Ekibi Onayı', d)).kimlik, 'tm', 'Onayla');
    expect(await kesifler(d)).toHaveLength(0);
    expect((await o.kart('Keşif Talebi Hazır', d)).sahip_kullanici_ref).toBe(o.K.ty);
  });

  it('seçilen firmaya iş emri denetimlerden biri yüzünden açılamazsa engel Keşif Talebi Hazır görevinde yazar', async () => {
    const d = await dosya();
    expect((await toplu(d, { kesifFirma: firmaA })).statusCode).toBe(200);
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Geçici Askıda' WHERE kimlik = $1`, [firmaA]);
    try {
      await o.karar((await o.kart('Dosya Ekibi Onayı', d)).kimlik, 'tm', 'Onayla');
      expect(await kesifler(d)).toHaveLength(0);
      expect((await o.kart('Keşif Talebi Hazır', d)).ozet).toContain('Açılışta seçilen Keşif Tersane A.Ş. firmasına keşif iş emri gönderilemedi');
    } finally { await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Aktif' WHERE kimlik = $1`, [firmaA]); }
  });

  it('listede olmayan firma reddedilir', async () => {
    const d = await dosya();
    expect((await toplu(d, { kesifFirma: o.K.ds })).statusCode).toBe(400);
  });
});

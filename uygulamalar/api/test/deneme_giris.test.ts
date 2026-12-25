import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DGR-1 (CEO 16.12.2026): deneme ortamında hazır deneme kişileriyle SMS/doğrulama kodu olmadan giriş; üretimde ve kod tanımsızken kapalı.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_dgr1', { ds: 'Dosya Sorumlusu' }); }, 180_000);
afterAll(async () => { await o.kapat(); });
const ESKI = { ortam: process.env.YATONET_ORTAM, kod: process.env.DENEME_GIRIS_KODU };
afterEach(() => { process.env.YATONET_ORTAM = ESKI.ortam; if (ESKI.kod === undefined) delete process.env.DENEME_GIRIS_KODU; else process.env.DENEME_GIRIS_KODU = ESKI.kod; });
const KOD = 'DENEME-KOD-123';

describe('Deneme girişi (DGR-1)', () => {
  it('kod tanımsızken ve üretimde uç nokta yoktur (404)', async () => {
    delete process.env.DENEME_GIRIS_KODU;
    expect((await o.ist('GET', '/api/deneme/giris')).statusCode).toBe(404);
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'uretim';
    expect((await o.ist('GET', '/api/deneme/giris')).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' })).statusCode).toBe(404);
  });

  it('doğru kodla deneme hesabına oturum açılır; hatalı kod ve deneme dışı hesap reddedilir; iz kaydı yazılır', async () => {
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'gelistirme';
    const l = (await o.ist('GET', '/api/deneme/giris')).json(); expect(l.acik).toBe(true);
    expect(l.hesaplar.some((x: { e_posta: string }) => x.e_posta === 'ds@deneme.yatonet.local')).toBe(true);
    expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: 'YANLIS', eposta: 'ds@deneme.yatonet.local' })).statusCode).toBe(401);
    expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ceo@lgm.com.tr' })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' }); expect(r.statusCode, r.body).toBe(200);
    const c = r.cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string; expect(c).toBeTruthy();
    expect((await o.ist('GET', '/api/ben', c)).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Deneme Girişi' AND sonuc = 'Başarılı' AND aktor_ref = $1`, [o.K.ds])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Deneme Girişi' AND sonuc = 'Başarısız'`)).rows[0].n).toBeGreaterThan(0);
  });

  it('deneme ortamında 30 dakikalık hareketsizlik oturumu kapatmaz; üretimde kapatır (CEO 16.12.2026)', async () => {
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'gelistirme';
    const c = (await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' })).cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string;
    const eski = async () => o.sup.query(`UPDATE oturum SET son_islem_zamani = now() - interval '2 hours' WHERE kullanici_ref = $1 AND bitis_zamani IS NULL`, [o.K.ds]);
    await eski(); expect((await o.ist('GET', '/api/ben', c)).statusCode).toBe(200);
    process.env.YATONET_ORTAM = 'uretim'; await eski();
    expect((await o.ist('GET', '/api/ben', c)).statusCode).toBe(401);
  });
});

describe('Rol önizleme (RL-1)', () => {
  it('DNM-5: deneme oturumunda deneme hesaplarına giden son iletiler listelenir; deneme dışı alıcı ve üretim kapalı', async () => {
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'gelistirme';
    const { KOK } = await import('../src/ayarlar.js'); const { join } = await import('node:path'); const fs = await import('node:fs');
    const f = join(KOK, '.araclar', 'eposta_kutusu.txt'); const once = fs.existsSync(f) ? fs.readFileSync(f) : null;
    try {
      fs.mkdirSync(join(KOK, '.araclar'), { recursive: true });
      fs.appendFileSync(f, '2099-01-01T00:00:00.000Z yatsahibi@deneme.yatonet.local Onay kodunuz 123456.' + String.fromCharCode(10) + '2099-01-01T00:00:01.000Z gercek@ornek.com Onay kodunuz 654321.' + String.fromCharCode(10));
      expect((await o.ist('GET', '/api/deneme/giden-iletiler')).statusCode).toBe(401);
      const g = await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' });
      const c = g.cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string;
      const l = (await o.ist('GET', '/api/deneme/giden-iletiler', c)).json();
      expect(l[0]).toMatchObject({ alici: 'yatsahibi@deneme.yatonet.local', kanal: 'E-posta' }); expect(l[0].metin).toContain('123456');
      expect(l.some((x: { alici: string }) => x.alici === 'gercek@ornek.com')).toBe(false);
      process.env.YATONET_ORTAM = 'uretim'; expect((await o.ist('GET', '/api/deneme/giden-iletiler', c)).statusCode).toBe(404);
    } finally { if (once) fs.writeFileSync(f, once); else fs.rmSync(f, { force: true }); }
  });

  it('ONK-2: deneme oturumunda kendi doğrulama uygulaması kodu alınır ve geçerlidir; üretimde kapalı', async () => {
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'gelistirme';
    expect((await o.ist('GET', '/api/deneme/onay-kodu')).statusCode).toBe(401);
    const g = await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' });
    const c = g.cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string;
    const r = await o.ist('GET', '/api/deneme/onay-kodu', c); expect(r.statusCode).toBe(200);
    const { coz, totpDogrula } = await import('../src/kripto.js');
    const h = (await o.sup.query(`SELECT totp_gizli_sifreli, totp_son_adim FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.ds])).rows[0];
    expect(totpDogrula(coz(h.totp_gizli_sifreli, 'ab'.repeat(32)), r.json().kod, Number(h.totp_son_adim ?? 0))).not.toBeNull();
    process.env.YATONET_ORTAM = 'uretim'; expect((await o.ist('GET', '/api/deneme/onay-kodu', c)).statusCode).toBe(404);
  });

  it('deneme oturumundan tek rollü önizleme hesabına geçilir; yalnız rol- önekli deneme hesapları', async () => {
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'gelistirme';
    const h = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) SELECT hesap_turu, kullanici_grubu, 'Önizleme · Dosya Sorumlusu', 'rol-dosya-sorumlusu@deneme.yatonet.local', 'rol-dosya-sorumlusu@deneme.yatonet.local', parola_ozeti, dogrulama_yontemi FROM kullanici_hesabi WHERE kimlik = $1 RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) SELECT $1, kimlik, 'İkiz Görev' FROM rol WHERE rol_adi = 'Dosya Sorumlusu'`, [h]);
    expect((await o.ist('GET', '/api/deneme/roller')).statusCode).toBe(401);
    const g = await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' });
    const c = g.cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string;
    const l = (await o.ist('GET', '/api/deneme/roller', c)).json(); expect(l.roller.map((x: { e_posta: string }) => x.e_posta)).toContain('rol-dosya-sorumlusu@deneme.yatonet.local'); expect(l.onizlemede).toBe(false);
    expect((await o.ist('POST', '/api/deneme/rol-onizle', c, { eposta: 'ds@deneme.yatonet.local' })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/deneme/rol-onizle', c, { eposta: 'rol-dosya-sorumlusu@deneme.yatonet.local' }); expect(r.statusCode, r.body).toBe(200);
    const c2 = r.cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string;
    expect((await o.ist('GET', '/api/deneme/roller', c2)).json().onizlemede).toBe(true);
    // DNT-107: önizlemeye geçilen deneme oturumu kapanır.
    expect((await o.ist('GET', '/api/ben', c)).statusCode).toBe(401);
    process.env.YATONET_ORTAM = 'uretim';
    expect((await o.ist('GET', '/api/deneme/roller', c2)).statusCode).toBe(404);
  });
});

// Dosyanın sonunda: hatalı deneme sınırı dolunca bu adresten giriş 15 dakika kapanır.
describe('Deneme kodu deneme sınırı', () => {
  it('DNT-106: aynı adresten 10 hatalı kod denemesinden sonra doğru kod da 429 alır', async () => {
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'gelistirme';
    const once = (await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Deneme Girişi' AND sonuc = 'Başarısız' AND olay_zamani > now() - interval '15 minutes'`)).rows[0].n as number;
    for (let n = once; n < 10; n++) expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: 'YANLIS', eposta: 'ds@deneme.yatonet.local' })).statusCode).toBe(401);
    expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' })).statusCode).toBe(429);
  });
});

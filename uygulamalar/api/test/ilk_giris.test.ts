import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { kurVeritabani } from '../araclar/kurulum.js';
import { COOKIE_ADI, ortamOku } from '../src/ayarlar.js';
import { davetOlustur } from '../src/ilk_giris.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { DenemeKutusu } from '../src/sms.js';
import { sunucuKur } from '../src/sunucu.js';

const VT = 'yatonet360_test2';
const PAROLA = 'Davetli-Parolasi-2026!';
let s: FastifyInstance; let sup: pg.Client; let db: pg.Pool; const sms = new DenemeKutusu(null);
const H = { 'x-yatonet': '1' };
const cerez = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
const ist = (m: 'GET' | 'POST', url: string, c?: string, payload?: object) => s.inject({ method: m, url, headers: H, cookies: c ? { [COOKIE_ADI]: c } : {}, payload });

beforeAll(async () => {
  const e = ortamOku();
  const a = new pg.Client({ host: 'localhost', user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'postgres' });
  await a.connect(); await a.query(`DROP DATABASE IF EXISTS ${VT} WITH (FORCE)`); await a.end();
  sup = await kurVeritabani(VT, { superParola: e.POSTGRES_SUPER_PAROLA!, uygulamaParola: e.YATONET_DB_PAROLA!, denemeHesap: false });
  db = new pg.Pool({ host: 'localhost', user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: VT });
  s = await sunucuKur({ db, sms, eposta: new DenemeKutusu(null), webAdresi: 'http://x', anahtar: 'cd'.repeat(32), guvenliCerez: false });
  // EGT-1: bu dosya ilk giriş mekanizmasını kendi dersleriyle sınar; sistem dersleri (akademi_dersleri.json) egitim_icerik.test.ts içinde ayrıca sınanır.
  await sup.query(`UPDATE akademi_ders SET aktif = false WHERE kod IS NOT NULL`);
});
afterAll(async () => { await s.close(); await db.end(); await sup.end(); });

let n = 0;
const yeni = (grup: string, rol: string, ek: object = {}) => davetOlustur(db, { adSoyad: 'Deneme Kişi', eposta: `k${++n}@deneme.yatonet.local`, grup, rol, ilkKurulum: true, ...ek });
/** Davet bağlantısından tam oturuma. */
async function davetle(belirtec: string, dil = 'tr') {
  const p = await ist('POST', '/api/ilk-giris/parola', undefined, { belirtec, parola: PAROLA, dil });
  expect(p.statusCode).toBe(200);
  const c = cerez(p);
  const q = await ist('GET', '/api/kimlik/kurulum', c);
  const d = await ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) });
  expect(d.statusCode).toBe(200);
  return cerez(d);
}

describe('davet (G2-1)', () => {
  it('yalnız e-postayla, rolsüz veya sorumlusuz hesap açılmaz (YG1005-HESAP)', async () => {
    const { hesapAcmaEksigi } = await import('../src/ilk_giris.js');
    const D = { adSoyad: 'Deneme Kişi', eposta: 'x@deneme.yatonet.local', grup: 'LGM İç Rolü', rol: 'Teknik Uzman', olusturan: 'K' };
    expect(hesapAcmaEksigi(D)).toBeNull();
    expect(hesapAcmaEksigi({ ...D, adSoyad: 'x@deneme.yatonet.local' })).toContain('yalnız e-posta');
    expect(hesapAcmaEksigi({ ...D, rol: '' })).toContain('görev');
    expect(hesapAcmaEksigi({ ...D, olusturan: null })).toContain('sorumlu');
    await expect(davetOlustur(db, { ...D, olusturan: null, eposta: `k${++n}@deneme.yatonet.local` })).rejects.toThrow('sorumlu');
  });
  it('bağlantı geçerliyken bilgi verir, belirteç veritabanında açık tutulmaz', async () => {
    const { belirtec } = await yeni('LGM İç Rolü', 'Dosya Sorumlusu');
    expect((await ist('POST', '/api/ilk-giris/davet', undefined, { belirtec })).json()).toMatchObject({ lgm: true, gun: 7 });
    const { rows } = await sup.query(`SELECT count(*)::int n FROM davet WHERE belirtec_ozeti = $1`, [belirtec]);
    expect(rows[0].n).toBe(0);
  });
  it('geçersiz bağlantı reddedilir', async () => {
    expect((await ist('POST', '/api/ilk-giris/davet', undefined, { belirtec: 'yok' })).statusCode).toBe(410);
  });
  it('süresi dolan bağlantı çalışmaz', async () => {
    const { belirtec, kimlik } = await yeni('LGM İç Rolü', 'Dosya Sorumlusu');
    await sup.query(`UPDATE davet SET son_gecerlilik = now() - interval '1 minute' WHERE kullanici_ref = $1`, [kimlik]);
    expect((await ist('POST', '/api/ilk-giris/parola', undefined, { belirtec, parola: PAROLA })).statusCode).toBe(410);
  });
  it('bağlantı bir kez kullanılır', async () => {
    const { belirtec } = await yeni('LGM İç Rolü', 'Dosya Sorumlusu');
    expect((await ist('POST', '/api/ilk-giris/parola', undefined, { belirtec, parola: PAROLA })).statusCode).toBe(200);
    expect((await ist('POST', '/api/ilk-giris/parola', undefined, { belirtec, parola: PAROLA })).statusCode).toBe(410);
  });
  it('kısa veya sızdırılmış parola kabul edilmez, bağlantı boşa gitmez (G2-2)', async () => {
    const { belirtec } = await yeni('LGM İç Rolü', 'Dosya Sorumlusu');
    expect((await ist('POST', '/api/ilk-giris/parola', undefined, { belirtec, parola: 'kisa' })).statusCode).toBe(400);
    expect((await ist('POST', '/api/ilk-giris/parola', undefined, { belirtec, parola: 'passwordpassword' })).statusCode).toBe(400);
    expect((await ist('POST', '/api/ilk-giris/davet', undefined, { belirtec })).statusCode).toBe(200);
  });
  it('parola belirlenmemiş hesapla giriş yapılamaz', async () => {
    await yeni('LGM İç Rolü', 'Dosya Sorumlusu');
    expect((await ist('POST', '/api/kimlik/giris', undefined, { kimlik: `k${n}@deneme.yatonet.local`, parola: PAROLA })).statusCode).toBe(401);
  });
});

describe('ilk giriş adımları (KVKK-10)', () => {
  it('LGM personeli: koşul adımı yok, KVKK-05 ve izinler', async () => {
    const c = await davetle((await yeni('LGM İç Rolü', 'Bilgi İşlem Uzmanı')).belirtec);
    const ben = (await ist('GET', '/api/ben', c)).json();
    expect(ben.eksik).toEqual(['aydinlatma', 'izinler']);
    expect((await ist('GET', '/api/ilk-giris/metin/aydinlatma', c)).json().kod).toBe('KVKK-05');
    expect((await ist('POST', '/api/ilk-giris/kosullar', c, { kabul: true })).statusCode).toBe(409);
  });
  it('adımlar bitmeden diğer yollar kapalı', async () => {
    const c = await davetle((await yeni('LGM İç Rolü', 'Bilgi İşlem Uzmanı')).belirtec);
    const r = await ist('GET', '/api/yetki/roller', c);
    expect(r.statusCode).toBe(428); expect(r.json().eksik).toContain('aydinlatma');
    // CEO 16.12.2026: tam metnin sonundaki kutu işaretlenmeden (bilgilendim: true gelmeden) aydınlatma kaydı yazılmaz.
    expect((await ist('POST', '/api/ilk-giris/aydinlatma', c)).statusCode).toBe(400); expect((await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: 'evet' })).statusCode).toBe(400);
    await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true });
    await ist('POST', '/api/ilk-giris/izinler', c, {});
    expect((await ist('GET', '/api/yetki/roller', c)).statusCode).toBe(200);
  });
  it('kurumsal kullanıcı: PRT-01 ve KVKK-04, rıza istenmez', async () => {
    const c = await davetle((await yeni('Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı')).belirtec, 'en');
    expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual(['kosullar', 'aydinlatma']);
    const m = (await ist('GET', '/api/ilk-giris/metin/aydinlatma', c)).json();
    expect(m.kod).toBe('KVKK-04'); expect(m.dil).toBe('en');
    expect((await ist('POST', '/api/ilk-giris/izinler', c, {})).statusCode).toBe(409);
    expect((await ist('POST', '/api/ilk-giris/kosullar', c)).statusCode).toBe(400); // CEO 16.12.2026: kutu işaretlenmeden kabul yazılmaz
    await ist('POST', '/api/ilk-giris/kosullar', c, { kabul: true });
    expect((await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true })).json().eksik).toEqual([]);
    const { rows } = await sup.query(`SELECT prt_surumu, dil FROM kullanim_kosullari_kabulu ORDER BY kabul_zamani DESC LIMIT 1`);
    expect(rows[0]).toEqual({ prt_surumu: 'R00', dil: 'İngilizce' });
  });
  it('Çözüm Ortağı KVKK-03; İngilizcesi yoksa Türkçe gösterilir', async () => {
    const c = await davetle((await yeni('İş Birliği Firması', 'Firma Yetkilisi')).belirtec, 'en');
    const m = (await ist('GET', '/api/ilk-giris/metin/aydinlatma', c)).json();
    expect(m.kod).toBe('KVKK-03'); expect(m.dil).toBe('tr');
  });
  it('rıza verilmeden de hesap kullanılır (YG-1207)', async () => {
    const c = await davetle((await yeni('Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'Müşteri Portal Kullanıcısı')).belirtec);
    await ist('POST', '/api/ilk-giris/kosullar', c, { kabul: true }); await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true });
    expect((await ist('POST', '/api/ilk-giris/izinler', c, {})).json().eksik).toEqual([]);
    const { rows } = await sup.query(`SELECT count(*)::int n FROM acik_riza r JOIN kullanici_hesabi k ON k.kimlik = r.ilgili_kisi_ref WHERE k.e_posta = $1`, [`k${n}@deneme.yatonet.local`]);
    expect(rows[0].n).toBe(0);
  });
  it('rıza amaç ve kanal bazında ayrı kaydedilir, listede olmayan değer alınmaz (YG-1208, YG-1210)', async () => {
    const c = await davetle((await yeni('Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'Müşteri Portal Kullanıcısı')).belirtec);
    await ist('POST', '/api/ilk-giris/izinler', c, { amaclar: ['Bakım ve sezon hatırlatmaları', 'uydurma'], kanallar: ['SMS', 'Telefon', 'güvercin'] });
    const { rows } = await sup.query(`SELECT riza_turu, amac, kanal, durum, kaynak, metin_surumu FROM acik_riza r JOIN kullanici_hesabi k ON k.kimlik = r.ilgili_kisi_ref WHERE k.e_posta = $1 ORDER BY riza_turu, kanal`, [`k${n}@deneme.yatonet.local`]);
    expect(rows.map((r) => r.amac ?? r.kanal)).toEqual(['Bakım ve sezon hatırlatmaları', 'SMS', 'Telefon']);
    expect(rows[0]).toMatchObject({ durum: 'Verildi', kaynak: 'İlk Giriş Ekranı', metin_surumu: 'R00' });
  });
  it('amaç seçilmeden kanal onayı kaydedilmez', async () => {
    const c = await davetle((await yeni('Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'Müşteri Portal Kullanıcısı')).belirtec);
    await ist('POST', '/api/ilk-giris/izinler', c, { kanallar: ['SMS'] });
    const { rows } = await sup.query(`SELECT count(*)::int n FROM acik_riza r JOIN kullanici_hesabi k ON k.kimlik = r.ilgili_kisi_ref WHERE k.e_posta = $1`, [`k${n}@deneme.yatonet.local`]);
    expect(rows[0].n).toBe(0);
  });
  it('ilk girişte önceden yayımlanmış zorunlu eğitim, ayrıcalıklı rolde rol müfredatı beyanı aranır; sonradan yayımlanan ders kilitlemez (YG-1396)', async () => {
    const yazar = (await sup.query(`SELECT kimlik FROM kullanici_hesabi LIMIT 1`)).rows[0].kimlik;
    const z = (await sup.query(`INSERT INTO akademi_ders (ad, tur, icerik, olusturan_ref, olusturma_zamani) VALUES ('KVKK Temel','Zorunlu','İçerik',$1, now() - interval '1 day') RETURNING kimlik`, [yazar])).rows[0].kimlik;
    const m = (await sup.query(`INSERT INTO akademi_ders (ad, tur, icerik, roller, olusturan_ref, olusturma_zamani) VALUES ('Ayrıcalıklı Erişim','Rol Müfredatı','İçerik','{Bilgi İşlem Uzmanı}',$1, now() - interval '1 day') RETURNING kimlik`, [yazar])).rows[0].kimlik;
    try {
      const c = await davetle((await yeni('LGM İç Rolü', 'Bilgi İşlem Uzmanı')).belirtec);
      await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true }); await ist('POST', '/api/ilk-giris/izinler', c, {});
      expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual(['egitim']);
      expect((await ist('GET', '/api/yetki/roller', c)).statusCode).toBe(428);
      expect((await ist('GET', '/api/ilk-giris/egitim', c)).json().map((x: { kimlik: string }) => x.kimlik).sort()).toEqual([z, m].sort());
      expect((await ist('POST', `/api/ilk-giris/egitim/${z}`, c)).json().eksik).toEqual(['egitim']);
      expect((await ist('POST', `/api/ilk-giris/egitim/${m}`, c)).json().eksik).toEqual([]);
      await sup.query(`INSERT INTO akademi_ders (ad, tur, icerik, olusturan_ref) VALUES ('Yeni Zorunlu','Zorunlu','İçerik',$1)`, [yazar]);
      expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual([]);
    } finally { await sup.query(`UPDATE akademi_ders SET aktif = false`); }
  });
  it('Çözüm Ortağı portal rehberi beyanı olmadan işlem yapamaz; sigorta kullanıcısından istenmez (YG-1396)', async () => {
    const c = await davetle((await yeni('İş Birliği Firması', 'Firma Yetkilisi')).belirtec);
    expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual(['kosullar', 'aydinlatma', 'rehber']);
    await ist('POST', '/api/ilk-giris/kosullar', c, { kabul: true }); await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true });
    expect((await ist('GET', '/api/yetki/roller', c)).statusCode).toBe(428);
    expect((await ist('POST', '/api/ilk-giris/rehber', c, {})).statusCode).toBe(400);
    expect((await ist('POST', '/api/ilk-giris/rehber', c, { okudum: true })).json().eksik).toEqual([]);
    const s = await davetle((await yeni('Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı')).belirtec);
    expect((await ist('POST', '/api/ilk-giris/rehber', s, { okudum: true })).statusCode).toBe(409);
  });
  it('yeni metin sürümünde adım yeniden açılır (KVKK-10 Bölüm 5)', async () => {
    const c = await davetle((await yeni('Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı')).belirtec);
    await ist('POST', '/api/ilk-giris/kosullar', c, { kabul: true }); await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true });
    expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual([]);
    await sup.query(`INSERT INTO hukuki_metin (kod, dil, surum, baslik, govde) SELECT kod, dil, 'R01', baslik, govde FROM hukuki_metin WHERE kod = 'PRT-01' AND surum = 'R00'`);
    expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual(['kosullar']);
    await sup.query(`DELETE FROM hukuki_metin WHERE kod = 'PRT-01' AND surum = 'R01'`);
  });
  // KVK-T1 (CEO 22.12.2026): KVKK-03 R01'de yalnız rol adı değişti; 0654 göçü R00'ı yerine geçirir, Çözüm Ortağı kullanıcısında aydınlatma adımı yeniden açılır.
  it('KVKK-03 R01 yürürlükte; yeni sürüm Çözüm Ortağında aydınlatma adımını yeniden açar (KVK-T1)', async () => {
    const yeniAd = 'Hukuk, Risk ve Uyum Direktörünün onayıyla bilgi verilir', eskiAd = 'Hukuk ve Uyum Direktörünün onayıyla bilgi verilir';
    const r01 = (await sup.query(`SELECT durum, govde::text g, degisiklik_gerekcesi FROM hukuki_metin WHERE kod = 'KVKK-03' AND surum = 'R01'`)).rows[0];
    expect(r01.durum).toBe('Yürürlükte'); expect(r01.g).toContain(yeniAd); expect(r01.g).not.toContain(eskiAd); expect(r01.degisiklik_gerekcesi).toContain('CEO onayı: 22.12.2026');
    // Göç öncesi durum: R00 (eski rol adı) yürürlükte, R01 yok sayılır.
    await sup.query(`UPDATE hukuki_metin SET durum = 'Taslak' WHERE kod = 'KVKK-03' AND surum = 'R01'`);
    await sup.query(`INSERT INTO hukuki_metin (kod, dil, surum, baslik, govde) SELECT kod, dil, 'R00', baslik, replace(govde::text, $1, $2)::jsonb FROM hukuki_metin WHERE kod = 'KVKK-03' AND surum = 'R01'`, [yeniAd, eskiAd]);
    try {
      const c = await davetle((await yeni('İş Birliği Firması', 'Firma Yetkilisi')).belirtec);
      await ist('POST', '/api/ilk-giris/kosullar', c, { kabul: true }); await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true }); await ist('POST', '/api/ilk-giris/rehber', c, { okudum: true });
      expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual([]);
      expect(JSON.stringify((await ist('GET', '/api/ilk-giris/metin/aydinlatma', c)).json())).toContain(eskiAd);
      const { readFileSync } = await import('node:fs');
      await sup.query(readFileSync(new URL('../../../veritabani/gocler/0654_kvkk03_r01.sql', import.meta.url), 'utf8'));
      expect((await sup.query(readFileSync(new URL('../../../veritabani/gocler/dogrula/0654_kvkk03_r01.sql', import.meta.url), 'utf8'))).rows[0].tamam).toBe(true);
      expect((await sup.query(`SELECT surum, durum FROM hukuki_metin WHERE kod = 'KVKK-03' ORDER BY surum`)).rows).toEqual([{ surum: 'R00', durum: 'Yerine Geçti' }, { surum: 'R01', durum: 'Yürürlükte' }]);
      expect((await ist('GET', '/api/ben', c)).json().eksik).toEqual(['aydinlatma']); // yeni sürüm bir sonraki girişte yeniden okunur
      const m = (await ist('GET', '/api/ilk-giris/metin/aydinlatma', c)).json(); expect(m.surum).toBe('R01'); expect(JSON.stringify(m)).toContain(yeniAd);
      expect((await ist('POST', '/api/ilk-giris/aydinlatma', c, { bilgilendim: true })).json().eksik).toEqual([]);
    } finally {
      await sup.query(`DELETE FROM aydinlatma_kaydi WHERE aydinlatma_metni = 'KVKK-03' AND metin_surumu = 'R00'`);
      await sup.query(`DELETE FROM hukuki_metin WHERE kod = 'KVKK-03' AND surum = 'R00'`);
      await sup.query(`UPDATE hukuki_metin SET durum = 'Yürürlükte' WHERE kod = 'KVKK-03' AND surum = 'R01'`);
    }
  });
  it('başka grubun metni ve izinsiz metin istenemez', async () => {
    const c = await davetle((await yeni('LGM İç Rolü', 'Dosya Sorumlusu')).belirtec);
    expect((await ist('GET', '/api/ilk-giris/metin/KVKK-01', c)).statusCode).toBe(404);
    expect((await ist('GET', '/api/ilk-giris/metin/aydinlatma')).statusCode).toBe(401);
  });
  it('metinler Word belgelerinden yüklü', async () => {
    const { rows } = await sup.query(`SELECT kod, dil FROM hukuki_metin ORDER BY kod, dil`);
    expect(rows.length).toBe(10);
    const g = (await sup.query(`SELECT govde FROM hukuki_metin WHERE kod = 'KVKK-05' AND dil = 'tr'`)).rows[0].govde;
    expect(g.length).toBeGreaterThan(50);
  });
});

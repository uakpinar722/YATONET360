import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { denemeHesaplari, kurVeritabani } from '../araclar/kurulum.js';
import { COOKIE_ADI, ortamOku } from '../src/ayarlar.js';
import { bildir, kuyrukIsle, mesaiIcinde, onayHatirlat, sonrakiMesai } from '../src/bildirim.js';
import { kartAc } from '../src/is_motoru.js';
import type { Baglam } from '../src/kimlik.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { DenemeKutusu } from '../src/sms.js';
import { sunucuKur } from '../src/sunucu.js';

const VT = 'yatonet360_test8'; const PAROLA = 'Sinama-Parolasi-2026!'; const D = '@deneme.yatonet.local';
const CEO = 'ceo' + D, BIM = 'bimuduru' + D, DES = 'destek' + D, SIS = 'sistem' + D, YAT = 'yatsahibi' + D, FIR = 'firma' + D;
let s: FastifyInstance; let sup: pg.Client; let db: pg.Pool; let bag: Baglam;
const sms = new DenemeKutusu(null), posta = new DenemeKutusu(null);
const H = { 'x-yatonet': '1' };
const ckr = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
const ist = (m: 'GET' | 'POST', url: string, c: string, payload?: object) => s.inject({ method: m, url, headers: H, cookies: { [COOKIE_ADI]: c }, payload });
const K: Record<string, string> = {}; const oturum: Record<string, string> = {};
// 03.11.2026 Salı 14:00 TSİ = 11:00 UTC
const SALI = new Date('2026-11-03T11:00:00Z'), GECE = new Date('2026-11-03T20:00:00Z');

async function gir(ep: string) {
  if (oturum[ep]) return oturum[ep]!;
  const g = await s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, payload: { kimlik: ep, parola: PAROLA } });
  const c = ckr(g);
  if (g.json().yontem === 'sms') { await ist('POST', '/api/kimlik/sms', c); return (oturum[ep] = ckr(await ist('POST', '/api/kimlik/dogrula', c, { kod: sms.gidenler.at(-1)!.metin.match(/\d{6}/)![0] }))); }
  const q = await ist('GET', '/api/kimlik/kurulum', c);
  return (oturum[ep] = ckr(await ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) })));
}

beforeAll(async () => {
  const e = ortamOku();
  const a = new pg.Client({ host: 'localhost', user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'postgres' });
  await a.connect(); await a.query(`DROP DATABASE IF EXISTS ${VT} WITH (FORCE)`); await a.end();
  sup = await kurVeritabani(VT, { superParola: e.POSTGRES_SUPER_PAROLA!, uygulamaParola: e.YATONET_DB_PAROLA!, denemeHesap: false });
  await sup.query(`UPDATE akademi_ders SET aktif = false WHERE kod IS NOT NULL`); // EGT-1: sistem dersleri egitim_icerik.test.ts içinde sınanır; burada ilk giriş eğitim adımı kilitlemez
  await denemeHesaplari(sup, null);
  await sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = $1, izin_adimi_zamani = now()`, [await parolaOzetle(PAROLA)]);
  await sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT kimlik, 'Çalışan', CASE WHEN kullanici_grubu = 'LGM İç Rolü' THEN 'KVKK-05' WHEN kullanici_grubu = 'İş Birliği Firması' THEN 'KVKK-03' ELSE 'KVKK-01' END, (SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = (CASE WHEN kullanici_grubu = 'LGM İç Rolü' THEN 'KVKK-05' WHEN kullanici_grubu = 'İş Birliği Firması' THEN 'KVKK-03' ELSE 'KVKK-01' END)::text AND hm.durum = 'Yürürlükte'), 'Türkçe', 'Web' FROM kullanici_hesabi`);
  await sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) SELECT kimlik, 'R00', 'Türkçe' FROM kullanici_hesabi`);
  for (const ep of [CEO, BIM, DES, SIS, YAT, FIR]) K[ep] = (await sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [ep])).rows[0].kimlik;
  db = new pg.Pool({ host: 'localhost', user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: VT });
  bag = { db, sms, eposta: posta, anahtar: 'ee'.repeat(32), guvenliCerez: false, webAdresi: 'http://x' };
  s = await sunucuKur(bag);
});
afterAll(async () => { await s.close(); await db.end(); await sup.end(); });
beforeEach(async () => { posta.gidenler.length = 0; await sup.query(`UPDATE gonderim SET durum = 'Gönderildi' WHERE durum = 'Bekliyor'`); });

describe('mesai kuralı (YG-521)', () => {
  it('mesai sınırları', () => {
    expect(mesaiIcinde(SALI)).toBe(true); expect(mesaiIcinde(GECE)).toBe(false);
    expect(mesaiIcinde(new Date('2026-11-07T10:00:00Z'))).toBe(true);  // Cumartesi 13:00
    expect(mesaiIcinde(new Date('2026-11-07T13:00:00Z'))).toBe(false); // Cumartesi 16:00
    expect(mesaiIcinde(new Date('2026-11-08T09:00:00Z'))).toBe(false); // Pazar
  });
  it('sonraki iş günü 09:00', async () => {
    expect(sonrakiMesai(GECE).toISOString()).toBe('2026-11-04T06:00:00.000Z');
    expect(sonrakiMesai(new Date('2026-11-03T03:00:00Z')).toISOString()).toBe('2026-11-03T06:00:00.000Z'); // sabah 06:00 → aynı gün
    expect(sonrakiMesai(new Date('2026-11-07T14:00:00Z')).toISOString()).toBe('2026-11-09T06:00:00.000Z'); // Cumartesi akşam → Pazartesi
    expect(sonrakiMesai(SALI)).toBe(SALI);
    { const { sonrakiIsMesaisi } = await import('../src/bildirim.js'); // T-YG521-TATIL
      await sup.query(`INSERT INTO resmi_tatil (tarih, ad, yarim_gun) VALUES ('2031-11-04', 'Deneme Tatili', false) ON CONFLICT DO NOTHING`).catch(() => {});
      const r = await sonrakiIsMesaisi(db, new Date('2031-11-03T20:00:00Z'));
      expect(r.toISOString()).toBe('2031-11-05T06:00:00.000Z'); }
  });
});

describe('bildirim kuyruğu (YG-507…YG-513)', () => {
  it('aynı olay iki kez gitmez; sistem içi anında, e-posta kuyruktan', async () => {
    await bildir(db, { olay: 'o1', kullanicilar: [K[CEO]!, K[CEO]!], baslik: 'B', eposta: true }, SALI);
    await bildir(db, { olay: 'o1', kullanicilar: [K[CEO]!], baslik: 'B', eposta: true }, SALI);
    expect((await sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = 'o1'`)).rows[0].n).toBe(1);
    expect(posta.gidenler).toHaveLength(0);
    expect(await kuyrukIsle(bag, SALI)).toBeGreaterThanOrEqual(1);
    expect(posta.gidenler).toHaveLength(1);
    expect(await kuyrukIsle(bag, SALI)).toBe(0);
    expect((await sup.query(`SELECT durum FROM gonderim WHERE olay_anahtari = 'o1'`)).rows[0].durum).toBe('Gönderildi');
  });
  it('mesai dışında olağan bildirim bekler, Kritik hemen çıkar', async () => {
    await bildir(db, { olay: 'gece-normal', kullanicilar: [K[CEO]!], baslik: 'N', eposta: true }, GECE);
    await bildir(db, { olay: 'gece-kritik', kullanicilar: [K[CEO]!], baslik: 'K', oncelik: 'Kritik', eposta: true }, GECE);
    await kuyrukIsle(bag, GECE);
    expect(posta.gidenler.map((g) => g.metin)).toEqual(['K']);
    await kuyrukIsle(bag, new Date('2026-11-04T06:00:01Z'));
    expect(posta.gidenler.map((g) => g.metin)).toEqual(['K', 'N']);
  });
  it('başarısız gönderim üç kez denenir, sonra alternatif kanala geçer (YG-513)', async () => {
    const bozuk = { gonder: async () => { throw new Error('servis kapalı'); } };
    const b2: Baglam = { ...bag, eposta: bozuk, sms };
    const once = sms.gidenler.length;
    await bildir(db, { olay: 'hata1', kullanicilar: [K[BIM]!], baslik: 'H', eposta: true }, SALI);
    let t = SALI;
    for (let i = 0; i < 3; i++) { await kuyrukIsle(b2, t); t = new Date(t.getTime() + 40 * 60_000); }
    const g = (await sup.query(`SELECT durum, deneme, son_hata FROM gonderim WHERE olay_anahtari = 'hata1'`)).rows[0];
    expect(g).toEqual({ durum: 'Başarısız', deneme: 3, son_hata: 'servis kapalı' });
    await kuyrukIsle(b2, t);
    expect(sms.gidenler.length).toBe(once + 1);
  });
  it('300 karakteri aşan SMS ilk cümle ve bağlantıyla gider; kayıtta tam metin kalır (YG1446-SMS)', async () => {
    const { disGonder, smsMetni } = await import('../src/bildirim.js');
    const uzun = `Dosyanız için yeni bir adım vardır. ${'Ayrıntı metni burada yer alır. '.repeat(12)}https://x/d/1`;
    expect(smsMetni('Kısa metin.')).toBe('Kısa metin.');
    expect(smsMetni('a'.repeat(400)).length).toBe(300);
    await disGonder(db, { olay: 'uzun-sms', telefon: '+905550001446', konu: 'K', metin: uzun, acil: true }, SALI);
    await kuyrukIsle(bag, SALI);
    expect(sms.gidenler.filter((g) => g.telefon === '+905550001446').map((g) => g.metin)).toEqual(['Dosyanız için yeni bir adım vardır. https://x/d/1']);
    expect((await sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = 'uzun-sms'`)).rows[0].metin).toBe(uzun);
  });
  it('okundu ve işlem yapıldı izlenir; Kritik teslim hatası görev olur (T-YG513-DURUM)', async () => {
    const id = await kartAc(db, { tur: 'Deneme', kategori: 'gorev', baslik: 'Okuma Denemesi', sahipKullanici: K[CEO]! });
    await kuyrukIsle(bag, new Date(Date.now() + 5 * 86_400_000), 1000);
    const durum = async () => (await sup.query(`SELECT durum FROM gonderim WHERE olay_anahtari = $1`, [`kart-ac:${id}`])).rows[0].durum;
    expect(await durum()).toBe('Gönderildi');
    expect((await ist('POST', '/api/bildirimler/okundu', await gir(CEO))).statusCode).toBe(200);
    expect(await durum()).toBe('Okundu');
    await sup.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE kimlik = $1`, [id]);
    expect(await durum()).toBe('İşlem Yapıldı');
    const bozuk = { gonder: async () => { throw new Error('invalid recipient'); } };
    await bildir(db, { olay: 'kritik-hata1', kullanicilar: [K[SIS]!], baslik: 'Acil Deneme', oncelik: 'Kritik', eposta: true }, SALI);
    await kuyrukIsle({ ...bag, eposta: bozuk, sms: bozuk }, SALI, 1000);
    const kt = (await sup.query(`SELECT k.oncelik, k.kategori FROM is_karti k JOIN gonderim g ON g.kimlik::text = k.nesne_kimligi::text WHERE k.tur = 'Kritik Bildirim Teslim Hatası' AND g.olay_anahtari = 'kritik-hata1'`)).rows[0];
    expect(kt).toEqual({ oncelik: 'Kritik', kategori: 'gorev' });
  });
  it('dış kullanıcı seçtiği kanaldan alır; LGM personeli seçemez (YG-519)', async () => {
    const y = await gir(YAT);
    expect((await ist('POST', '/api/profil/kanal', y, { kanal: 'Güvercin' })).statusCode).toBe(400);
    expect((await ist('POST', '/api/profil/kanal', y, { kanal: 'SMS' })).statusCode).toBe(200);
    expect((await ist('GET', '/api/profil', y)).json().kanal).toBe('SMS');
    await bildir(db, { olay: 'kanal1', kullanicilar: [K[YAT]!], baslik: 'K', eposta: true }, SALI);
    expect((await sup.query(`SELECT kanal FROM gonderim WHERE olay_anahtari = 'kanal1'`)).rows[0].kanal).toBe('SMS');
    expect((await ist('POST', '/api/profil/kanal', await gir(CEO), { kanal: 'SMS' })).statusCode).toBe(403);
  });
  it('askıdaki kişiye dış kanaldan gitmez', async () => {
    await sup.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Askıda' WHERE kimlik = $1`, [K[FIR]]);
    await bildir(db, { olay: 'ask1', kullanicilar: [K[FIR]!], baslik: 'A', eposta: true }, SALI);
    expect((await sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari = 'ask1'`)).rows[0].n).toBe(0);
    await sup.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Aktif' WHERE kimlik = $1`, [K[FIR]]);
  });
  it('onay kartı makama e-postayla da bildirilir (YG-527)', async () => {
    const R = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`)).rows[0].kimlik; // R01: deneme hesabı bimuduru@ Ticari İşler Direktörüdür
    const id = await kartAc(db, { tur: 'Deneme', baslik: 'E', hazirlayan: K[SIS], zincir: [R] });
    expect((await sup.query(`SELECT kullanici_ref, kanal FROM gonderim WHERE olay_anahtari = $1`, [`kart-ac:${id}`])).rows[0]).toEqual({ kullanici_ref: K[BIM], kanal: 'E-posta' });
  });
});

describe('onay hatırlatma (YG-527)', () => {
  const kart = async () => {
    const R = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`)).rows[0].kimlik; // R01: deneme hesabı bimuduru@ Ticari İşler Direktörüdür
    const id = await kartAc(db, { tur: 'Deneme', baslik: 'Süreli', hazirlayan: K[SIS], zincir: [R], sonZaman: new Date(Date.now() - 3_600_000) });
    await sup.query(`UPDATE is_karti SET olusturma_zamani = now() - interval '2 hours' WHERE kimlik = $1`, [id]);
    return id;
  };
  it('süre dolunca bir kez hatırlatır; iki katında üst kademeye SMS; tekrar üretmez', async () => {
    const id = await kart();
    await onayHatirlat(db);
    await onayHatirlat(db);
    expect((await sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`onay-sure:${id}:0`])).rows[0].n).toBe(1);
    expect((await sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari = $1`, [`onay-iki-kat:${id}:0`])).rows[0].n).toBe(0);
    await sup.query(`UPDATE is_karti SET olusturma_zamani = now() - interval '10 hours', son_zaman = now() - interval '5 hours' WHERE kimlik = $1`, [id]);
    await onayHatirlat(db);
    // Üst makam (BT Direktörü) deneme kadrosunda yok: bildirim açılmaz, hata da üretmez.
    expect((await sup.query(`SELECT count(*)::int n FROM zamanlanmis_is WHERE ad = 'onay_suresi_iki_kat' AND anahtar = $1`, [`${id}:0`])).rows[0].n).toBe(1);
  });
  it('Olağanüstü Olay Döneminde süre işlemez (YG-1629)', async () => {
    const id = await kart();
    await sup.query(`INSERT INTO olaganustu_donem DEFAULT VALUES`);
    await onayHatirlat(db);
    expect((await sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`onay-sure:${id}:0`])).rows[0].n).toBe(0);
    await sup.query(`UPDATE olaganustu_donem SET bitis = now() WHERE bitis IS NULL`);
  });
});

describe('duyuru (YG-560, YG-561)', () => {
  const yeni = (c: string, b: object) => ist('POST', '/api/duyuru', c, { baslik: 'D', kapsam: 'LGM', ...b });
  it('Müdür LGM içi duyuruyu doğrudan yayımlar; Uzman doğrudan yayımlayamaz; dış kullanıcı hiç', async () => {
    expect((await yeni(await gir(BIM), { baslik: 'İç' })).json().durum).toBe('Yayında');
    { // YG560-EK: ek duyuru kaydına yüklenir ve bağlanır; hedefteki kullanıcı Bugün ekranında eki görür
      const b = await gir(BIM); const id = (await yeni(b, { baslik: 'Ekli Duyuru' })).json().kimlik;
      const yk = await s.inject({ method: 'POST', url: `/api/belge/yukle?ad=Ek&tur=${encodeURIComponent('Dosya Belgesi')}&bagTuru=Duyuru&bagKimligi=${id}&kaynak=Elden&dosya=ek.pdf`, headers: { ...H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: b }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) });
      expect(yk.statusCode, yk.body).toBe(200);
      expect((await ist('POST', `/api/duyuru/${id}/ek`, await gir(CEO), { belge: yk.json().belge })).statusCode).toBe(404);
      expect((await ist('POST', `/api/duyuru/${id}/ek`, b, { belge: yk.json().belge })).statusCode).toBe(200);
      const g = (await ist('GET', '/api/bugun', await gir(CEO))).json().duyurular.find((x: { baslik: string }) => x.baslik === 'Ekli Duyuru');
      expect(g?.ek_belge_ref).toBe(yk.json().belge);
    }
    expect((await yeni(await gir(DES), {})).json().durum).toBe('Onay Bekliyor'); // SNR-K1: Uzman taslağı onaya gider, doğrudan yayımlanmaz
    expect((await yeni(await gir(YAT), {})).statusCode).toBe(403);
  });
  // SNR-K1 (CEO 21.12.2026): Uzman taslağı hazırlayıp onaya gönderir; bağlı olduğu Direktör onaylayınca yayımlanır, reddedilirse yayımlanmaz.
  it('Uzman taslağı Onaya Gönder ile Direktöre gider; onayla yayımlanır, retle yayımlanmaz (SNR-K1)', async () => {
    const u = await gir(DES), d = await gir(BIM), c = await gir(CEO);
    const yk = (await ist('GET', '/api/duyuru/yetkim', u)).json();
    expect(yk.kapsamlar).toEqual(['LGM', 'Dış', 'Tümü']); expect(yk.onaysiz).toEqual([]); expect(yk.onaylayan).toBe('Ticari İşler Direktörü');
    expect((await ist('GET', '/api/duyuru/yetkim', d)).json()).toMatchObject({ onaysiz: ['LGM'], onaylayan: 'Genel Müdür Yardımcısı' });
    const gorur = async (b: string) => (await ist('GET', '/api/bugun', c)).json().duyurular.map((x: { baslik: string }) => x.baslik).includes(b);
    for (const [kapsam, karar, sonuc] of [['LGM', 'Onayla', 'Yayında'], ['LGM', 'Reddet', 'Reddedildi']] as const) { // SNR-K4: LGM içi Uzman duyurusu yalnız Direktör onayıdır
      const baslik = `Uzman Taslağı ${kapsam} ${karar}`;
      const r = await yeni(u, { baslik, kapsam });
      expect(r.json().durum, r.body).toBe('Onay Bekliyor');
      expect(await gorur(baslik)).toBe(false);
      const kart = (await sup.query(`SELECT k.kimlik, k.baslik, r.rol_adi FROM duyuru d JOIN is_karti k ON k.kimlik = d.is_karti_ref JOIN rol r ON r.kimlik = k.zincir[cardinality(k.zincir)] WHERE d.kimlik = $1`, [r.json().kimlik])).rows[0];
      expect(kart.rol_adi).toBe('Ticari İşler Direktörü'); // Uzmanın bağlı olduğu Direktör
      expect(kart.baslik).toBe(`${kapsam === 'LGM' ? 'Duyuru Onayı' : 'Dış Duyuru Onayı'} · ${baslik}`);
      expect((await ist('POST', `/api/is/${kart.kimlik}/karar`, u, { karar: 'Onayla' })).statusCode).not.toBe(200); // Uzman kendi taslağını onaylayamaz
      const k = await ist('POST', `/api/is/${kart.kimlik}/karar`, d, karar === 'Reddet' ? { karar, gerekce: 'Metin eksik' } : { karar });
      expect(k.statusCode, k.body).toBe(200);
      expect((await sup.query(`SELECT durum FROM duyuru WHERE kimlik = $1`, [r.json().kimlik])).rows[0].durum).toBe(sonuc);
      expect(await gorur(baslik)).toBe(sonuc === 'Yayında');
      expect((await sup.query(`SELECT cardinality(zincir) n FROM is_karti WHERE kimlik = $1`, [kart.kimlik])).rows[0].n).toBe(1); // tek adım
    }
  });
  // SNR-K4 (CEO 22.12.2026): Uzmanın dış kullanıcıları kapsayan duyurusu sırayla önce birim Direktörü, sonra Genel Müdür Yardımcısı onayından geçer.
  it('Uzmanın dış duyurusu Direktör → Genel Müdür Yardımcısı onayıyla yayımlanır; iki adımdan birinde ret yayımlatmaz (SNR-K4)', async () => {
    const u = await gir(DES), d = await gir(BIM), c = await gir(YAT); // dış kapsamı yat sahibi görür
    expect((await ist('GET', '/api/duyuru/yetkim', u)).json()).toMatchObject({ onaylayan: 'Ticari İşler Direktörü', disOnaylayan: 'Ticari İşler Direktörü ve Genel Müdür Yardımcısı' });
    expect((await ist('GET', '/api/duyuru/yetkim', d)).json()).toMatchObject({ onaylayan: 'Genel Müdür Yardımcısı', disOnaylayan: 'Genel Müdür Yardımcısı' });
    const gmy = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı'`)).rows[0].kimlik as string;
    const tid = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`)).rows[0].kimlik as string;
    await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [K[SIS], gmy]);
    try {
      const g = await gir(SIS);
      const gorur = async (b: string) => (await ist('GET', '/api/bugun', c)).json().duyurular.map((x: { baslik: string }) => x.baslik).includes(b);
      const durum = async (id: string) => (await sup.query(`SELECT durum FROM duyuru WHERE kimlik = $1`, [id])).rows[0].durum as string;
      for (const [kapsam, ret] of [['Dış', null], ['Tümü', null], ['Dış', 'Direktör'], ['Tümü', 'GMY']] as const) {
        const baslik = `Uzman Dış ${kapsam} ${ret ?? 'Onay'}`;
        const r = await yeni(u, { baslik, kapsam }); const id = r.json().kimlik as string;
        expect(r.json().durum, r.body).toBe('Onay Bekliyor');
        const kart = (await sup.query(`SELECT k.kimlik, k.zincir, k.kademe FROM duyuru x JOIN is_karti k ON k.kimlik = x.is_karti_ref WHERE x.kimlik = $1`, [id])).rows[0];
        expect(kart.zincir).toEqual([tid, gmy]); expect(kart.kademe).toBe(0); // sıralı zincir: önce Direktör, sonra GMY
        expect((await ist('POST', `/api/is/${kart.kimlik}/karar`, g, { karar: 'Onayla' })).statusCode).not.toBe(200); // GMY sırası gelmeden onaylayamaz
        if (ret === 'Direktör') {
          expect((await ist('POST', `/api/is/${kart.kimlik}/karar`, d, { karar: 'Onayla' })).statusCode).toBe(400); // ara kademede son onay verilmez
          expect((await ist('POST', `/api/is/${kart.kimlik}/karar`, d, { karar: 'Gerekçeyle İade Et', gerekce: 'Metin eksik' })).statusCode).toBe(200); // Direktör adımındaki ret
          expect(await durum(id)).toBe('İade Edildi'); expect(await gorur(baslik)).toBe(false); continue;
        }
        const k1 = await ist('POST', `/api/is/${kart.kimlik}/karar`, d, { karar: 'Onaya Gönder' }); // Direktör onaylayıp Genel Müdür Yardımcısına gönderir
        expect(k1.statusCode, k1.body).toBe(200);
        expect(await durum(id)).toBe('Onay Bekliyor'); expect(await gorur(baslik)).toBe(false); // Direktör onayı tek başına yayımlatmaz
        expect((await sup.query(`SELECT kademe, durum FROM is_karti WHERE kimlik = $1`, [kart.kimlik])).rows[0]).toMatchObject({ kademe: 1, durum: 'Bekliyor' });
        const k2 = await ist('POST', `/api/is/${kart.kimlik}/karar`, g, ret === 'GMY' ? { karar: 'Reddet', gerekce: 'Uygun değil' } : { karar: 'Onayla' });
        expect(k2.statusCode, k2.body).toBe(200);
        expect(await durum(id)).toBe(ret === 'GMY' ? 'Reddedildi' : 'Yayında');
        expect(await gorur(baslik)).toBe(ret !== 'GMY');
      }
    } finally { await sup.query(`DELETE FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2`, [K[SIS], gmy]); }
  });
  // DNT-167: onaylayan makam eki görür; onay sürecine giren duyurunun eki Uzman tarafından sonradan değiştirilemez (onaysız içerik yayımı).
  it('duyuru eki: Direktör onaylamadan önce eki açar; onaydan sonra ek değiştirilemez (DNT-167)', async () => {
    const u = await gir(DES), d = await gir(BIM), c = await gir(YAT);
    const yukle = async (id: string) => { const r = await s.inject({ method: 'POST', url: `/api/belge/yukle?ad=Ek${Math.random()}&tur=${encodeURIComponent('Dosya Belgesi')}&bagTuru=Duyuru&bagKimligi=${id}&kaynak=Elden&dosya=ek.pdf`, headers: { ...H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: u }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };
    const gmy = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı'`)).rows[0].kimlik as string;
    await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [K[SIS], gmy]);
    try {
      const g = await gir(SIS);
      const r = await yeni(u, { baslik: 'Ekli Uzman Duyurusu', kapsam: 'Dış' }); const id = r.json().kimlik as string;
      const ek1 = await yukle(id), ek2 = await yukle(id); // ikinci ek onaydan önce yüklenir, sonra bağlanmak istenir
      expect((await ist('POST', `/api/duyuru/${id}/ek`, u, { belge: ek1 })).statusCode).toBe(200); // ilk makam karar vermeden önce ek bağlanır
      expect((await ist('GET', `/api/belge/${ek1}/surum/1/indir`, d)).statusCode).toBe(200); // Direktör onaylayacağı eki açar
      expect((await ist('GET', `/api/belge/${ek1}/surum/1/indir`, c)).statusCode).toBe(404); // yayımlanmadan hedef kitle açamaz
      const kart = (await sup.query(`SELECT is_karti_ref k FROM duyuru WHERE kimlik = $1`, [id])).rows[0].k as string;
      expect((await ist('POST', `/api/is/${kart}/karar`, d, { karar: 'Onaya Gönder' })).statusCode).toBe(200);
      expect((await ist('GET', `/api/belge/${ek1}/surum/1/indir`, g)).statusCode).toBe(200); // Genel Müdür Yardımcısı da açar
      expect((await s.inject({ method: 'POST', url: `/api/belge/yukle?ad=Ek2&tur=${encodeURIComponent('Dosya Belgesi')}&bagTuru=Duyuru&bagKimligi=${id}&kaynak=Elden&dosya=ek.pdf`, headers: { ...H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: u }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) })).statusCode).not.toBe(200); // Direktör onayından sonra duyuruya yeni ek yüklenmez
      expect((await ist('POST', `/api/duyuru/${id}/ek`, u, { belge: ek2 })).statusCode).toBe(409); // Direktör onayından sonra değişmez
      expect((await ist('POST', `/api/is/${kart}/karar`, g, { karar: 'Onayla' })).statusCode).toBe(200);
      expect((await ist('POST', `/api/duyuru/${id}/ek`, u, { belge: ek2 })).statusCode).toBe(409); // yayımlanan duyurunun eki değişmez
      expect((await ist('GET', `/api/belge/${ek1}/surum/1/indir`, c)).statusCode).toBe(200); // DNT-168: yayımlanan duyurunun eki hedefteki dış kullanıcıya açılır
      expect((await sup.query(`SELECT ek_belge_ref FROM duyuru WHERE kimlik = $1`, [id])).rows[0].ek_belge_ref).toBe(ek1);
      // Oluştururken verilen başka kayda ait belge ek olarak bağlanmaz
      const r2 = await ist('POST', '/api/duyuru', u, { baslik: 'Ek Kimlikli', kapsam: 'LGM', ekBelge: ek1 });
      expect((await sup.query(`SELECT ek_belge_ref FROM duyuru WHERE kimlik = $1`, [r2.json().kimlik])).rows[0].ek_belge_ref).toBeNull();
    } finally { await sup.query(`DELETE FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2`, [K[SIS], gmy]); }
  });
  // DNT-Ö6 (CEO 22.12.2026): duyuru onay kartlarında (SNR-K1/K4) Kademe Atla kapalıdır; Genel Müdür Yardımcısı Direktör adımını atlayamaz, kart silsile bölümünde görünmez.
  it('duyuru onayında kademe atlanmaz; kart silsile bölümünde listelenmez (DNT-Ö6)', async () => {
    const u = await gir(DES);
    const gmy = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı'`)).rows[0].kimlik as string;
    await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [K[SIS], gmy]);
    try {
      const g = await gir(SIS);
      const id = (await yeni(u, { baslik: 'Atlanmaz Duyuru', kapsam: 'Dış' })).json().kimlik as string;
      const kart = (await sup.query(`SELECT is_karti_ref k FROM duyuru WHERE kimlik = $1`, [id])).rows[0].k as string;
      const bg = (await ist('GET', '/api/bugun', g)).json();
      expect((bg.zincirde ?? []).map((x: any) => x.kimlik)).not.toContain(kart);
      const r = await ist('POST', `/api/is/${kart}/karar`, g, { karar: 'Kademe Atla', gerekce: 'Acil' });
      expect(r.statusCode, r.body).toBe(403);
      expect((await sup.query(`SELECT kademe, durum FROM is_karti WHERE kimlik = $1`, [kart])).rows[0]).toMatchObject({ kademe: 0, durum: 'Bekliyor' });
    } finally { await sup.query(`DELETE FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2`, [K[SIS], gmy]); }
  });
  it('dış kapsamlı duyuru üst kademe onayına gider, onaylanmadan görünmez', async () => {
    const b = await gir(BIM);
    const d = await yeni(b, { baslik: 'Dış Duyuru', kapsam: 'Dış' });
    expect(d.json().durum).toBe('Onay Bekliyor');
    const y = await gir(YAT);
    expect((await ist('GET', '/api/bugun', y)).json().duyurular.map((x: any) => x.baslik)).not.toContain('Dış Duyuru');
    const kart = (await sup.query(`SELECT is_karti_ref k FROM duyuru WHERE kimlik = $1`, [d.json().kimlik])).rows[0].k;
    const zincir = (await sup.query(`SELECT r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[1] WHERE k.kimlik = $1`, [kart])).rows[0].rol_adi;
    expect(zincir).toBe('Genel Müdür Yardımcısı'); // R01: Ticari İşler Direktörünün üst makamı GMY
    // Makama geçici sahip verilir
    const rid = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [zincir])).rows[0].kimlik;
    await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [K[SIS], rid]);
    await ist('POST', `/api/is/${kart}/karar`, await gir(SIS), { karar: 'Onayla' });
    await sup.query(`DELETE FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2`, [K[SIS], rid]);
    expect((await ist('GET', '/api/bugun', y)).json().duyurular.map((x: any) => x.baslik)).toContain('Dış Duyuru');
  });
  it('CEO duyurusu her kapsamda onaysızdır', async () => {
    expect((await yeni(await gir(CEO), { kapsam: 'Tümü' })).json().durum).toBe('Yayında');
  });
  it('okunma oranı üretilir', async () => {
    const b = await gir(BIM);
    const id = (await yeni(b, { baslik: 'Zorunlu Rapor', zorunlu: true })).json().kimlik;
    await ist('POST', `/api/duyuru/${id}/okudum`, await gir(CEO));
    const r = (await ist('GET', '/api/duyuru/yayimlarim', b)).json().find((x: any) => x.kimlik === id);
    expect(r.okuyan).toBe(1); expect(r.hedef).toBeGreaterThan(1);
  });
  it('rol hedefli duyuru yalnız o role görünür; yayın başlangıcı ve İngilizce metin (YG560-HEDEF)', async () => {
    const b = await gir(BIM); const c = await gir(CEO);
    expect((await yeni(b, { baslik: 'Hedefli', hedefRoller: ['Olmayan Rol'] })).statusCode).toBe(400);
    const id = (await yeni(b, { baslik: 'Yalnız CEO', hedefRoller: ['CEO'], baslikEn: 'CEO Only', govdeEn: 'Text' })).json().kimlik;
    await yeni(b, { baslik: 'İleri Tarihli', yayinBaslangic: '2099-01-01' });
    await sup.query(`UPDATE kullanici_hesabi SET tercih_dili = 'İngilizce' WHERE kimlik = $1`, [K[CEO]]);
    const ceoGorur = (await ist('GET', '/api/bugun', c)).json().duyurular.map((x: any) => x.baslik);
    await sup.query(`UPDATE kullanici_hesabi SET tercih_dili = 'Türkçe' WHERE kimlik = $1`, [K[CEO]]);
    expect(ceoGorur).toContain('CEO Only'); expect(ceoGorur).not.toContain('İleri Tarihli');
    expect((await ist('GET', '/api/bugun', b)).json().duyurular.map((x: any) => x.baslik)).not.toContain('Yalnız CEO');
    expect((await ist('POST', `/api/duyuru/${id}/okudum`, b)).statusCode).not.toBe(200);
    const r = (await ist('GET', '/api/duyuru/yayimlarim', b)).json().find((x: any) => x.kimlik === id);
    expect(r.hedef).toBe(1);
    { // YG-560: bölge hedefli duyuru yalnız o bölgedeki kuruluşların kullanıcılarına; LGM personeli bölge süzgecine girmez
      const bd = (await yeni(b, { baslik: 'Güney Ege Firmaları', hedefBolgeler: ['3. Güney Ege'] })).json().kimlik;
      expect((await ist('GET', '/api/bugun', c)).json().duyurular.map((x: any) => x.baslik)).not.toContain('Güney Ege Firmaları');
      expect((await sup.query(`SELECT hedef_bolgeler FROM duyuru WHERE kimlik = $1`, [bd])).rows[0].hedef_bolgeler).toEqual(['3. Güney Ege']);
    }
  });
  it('eksik başlık ve geçersiz kapsam reddedilir', async () => {
    const b = await gir(BIM);
    expect((await yeni(b, { baslik: ' ' })).statusCode).toBe(400);
    expect((await yeni(b, { kapsam: 'Herkes' })).statusCode).toBe(400);
  });
});

describe('iç mesaj (YG-1663)', () => {
  it('gönderilir, sayaç artar, okununca düşer', async () => {
    const c = await gir(CEO), b = await gir(BIM);
    await ist('POST', '/api/mesaj/ic/okundu', b, { karsi: K[CEO] });
    expect((await ist('POST', '/api/mesaj/ic', c, { alici: K[BIM], metin: 'Merhaba' })).statusCode).toBe(200);
    expect((await ist('GET', '/api/bugun', b)).json().okunmamisMesaj).toBe(1);
    const l = (await ist('GET', '/api/mesaj/ic', b)).json();
    expect(l[0]).toMatchObject({ metin: 'Merhaba', benden: false, karsi: K[CEO] });
    await ist('POST', '/api/mesaj/ic/okundu', b, { karsi: K[CEO] });
    expect((await ist('GET', '/api/bugun', b)).json().okunmamisMesaj).toBe(0);
  });
  it('dış kullanıcı iç mesaja giremez, dış kullanıcıya yazılamaz, boş mesaj yok', async () => {
    const y = await gir(YAT), c = await gir(CEO);
    expect((await ist('GET', '/api/mesaj/ic', y)).statusCode).toBe(403);
    expect((await ist('POST', '/api/mesaj/ic', y, { alici: K[CEO], metin: 'x' })).statusCode).toBe(403);
    expect((await ist('POST', '/api/mesaj/ic', c, { alici: K[YAT], metin: 'x' })).statusCode).toBe(400);
    expect((await ist('POST', '/api/mesaj/ic', c, { alici: K[BIM], metin: ' ' })).statusCode).toBe(400);
    expect((await ist('POST', '/api/mesaj/ic', c, { alici: K[CEO], metin: 'x' })).statusCode).toBe(400);
  });
  it('başkasının yazışması görünmez; mesaj silinemez, düzeltilemez', async () => {
    const c = await gir(CEO), d = await gir(DES);
    await ist('POST', '/api/mesaj/ic', c, { alici: K[BIM], metin: 'Gizli' });
    expect((await ist('GET', '/api/mesaj/ic', d)).json().map((m: any) => m.metin)).not.toContain('Gizli');
    await expect(db.query(`DELETE FROM ic_mesaj`)).rejects.toThrow();
    await expect(db.query(`UPDATE ic_mesaj SET metin = 'x'`)).rejects.toThrow();
  });
  it('özel gün duyurusu ana sayfada ayrı türle döner (T-YG563-OZEL)', async () => {
    const y = await gir(CEO);
    expect((await ist('POST', '/api/duyuru', y, { baslik: 'Denizcilik Bayramı', kapsam: 'LGM', tur: 'Kutlama' })).statusCode).toBe(400);
    expect((await ist('POST', '/api/duyuru', y, { baslik: 'Denizcilik Bayramı', kapsam: 'LGM', tur: 'Özel Gün' })).statusCode).toBe(200);
    expect((await ist('POST', '/api/duyuru', y, { baslik: 'Ofis Taşınması', kapsam: 'LGM', tur: 'Diğer' })).json().hata).toContain('duyuru türünü yazınız'); // CEO 11.12.2026
    expect((await ist('POST', '/api/duyuru', y, { baslik: 'Ofis Taşınması', kapsam: 'LGM', tur: 'Diğer', turAciklamasi: 'Ofis Bilgilendirmesi' })).statusCode).toBe(200);
    const b = (await ist('GET', '/api/bugun', y)).json();
    expect(b.duyurular.find((x: any) => x.baslik === 'Denizcilik Bayramı').tur).toBe('Özel Gün');
    expect(Array.isArray(b.ozelGunler)).toBe(true);
  });
});

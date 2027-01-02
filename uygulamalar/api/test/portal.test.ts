import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { denemeHesaplari, kurVeritabani } from '../araclar/kurulum.js';
import { COOKIE_ADI, KURAL, ortamOku } from '../src/ayarlar.js';
KURAL.smsKodAdresSaatlik = 1000; // DNT-9: testler tek adresten çok sayıda kayıt açar; adres sınırı denetim testinde (denetim_dnt) sınanır
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { DenemeKutusu } from '../src/sms.js';
import { musteriDurumu } from '../src/portal.js';
import { sunucuKur } from '../src/sunucu.js';

const VT = 'yatonet360_test12'; const PAROLA = 'Sinama-Parolasi-2026!'; const D = '@deneme.yatonet.local';
const KADRO: Record<string, string> = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', hd: 'Hukuk, Risk ve Uyum Direktörü' };
let s: FastifyInstance; let sup: pg.Client; let db: pg.Pool;
const sms = new DenemeKutusu(null), posta = new DenemeKutusu(null);
const H = { 'x-yatonet': '1' };
const ckr = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
const ist = (m: 'GET' | 'POST', url: string, c?: string, payload?: object) => s.inject({ method: m, url, headers: H, cookies: c ? { [COOKIE_ADI]: c } : {}, payload });
const K: Record<string, string> = {}; const oturum: Record<string, string> = {};
async function gir(k: string) {
  if (oturum[k]) return oturum[k]!;
  const c = ckr(await s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, payload: { kimlik: k + D, parola: PAROLA } }));
  const q = await ist('GET', '/api/kimlik/kurulum', c);
  return (oturum[k] = ckr(await ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) })));
}
const smsKod = () => sms.gidenler.at(-1)!.metin.match(/\d{6}/)![0];
let n = 0;
const kaydol = async (tel: string, ad = 'Deneme Sahip') => {
  await ist('POST', '/api/kayit/kod', undefined, { telefon: tel });
  let r = await ist('POST', '/api/kayit/tamamla', undefined, { telefon: tel, kod: smsKod(), ad, eposta: `sahip${++n}@deneme.yatonet.local` });
  if (r.statusCode === 409) { // YG-1757: dosya açılışında hesap kendiliğinden açıldıysa telefon + SMS koduyla girilir
    const g = await ist('POST', '/api/kimlik/telefon', undefined, { telefon: tel }); r = await ist('POST', '/api/kimlik/dogrula', ckr(g), { kod: smsKod() });
  }
  expect(r.statusCode, r.body).toBe(200);
  const c = ckr(r);
  const kimlik = (await ist('GET', '/api/ben', c)).json().kimlik;
  await sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1, 'Müşteri', 'KVKK-01', (SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-01')::text AND hm.durum = 'Yürürlükte'), 'Türkçe', 'Web')`, [kimlik]);
  await sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [kimlik]);
  await sup.query(`UPDATE kullanici_hesabi SET izin_adimi_zamani = now() WHERE kimlik = $1`, [kimlik]);
  return { c, kimlik };
};
const dosyaAc = async (e: { sahipTel?: string; dil?: string } = {}) => {
  const c = await gir('ds');
  const t = await ist('POST', '/api/ihbar', c, { kanal: 'Telefon', sahibiAdi: 'Kaptan', sahibiTuru: 'Yatın Kaptanı', yetkiDurumu: 'Doğrulandı', telefon: '+905550001111', konum: 'Bodrum', yatDurumu: 'Bağlı', ihtiyac: 'Hasar', dil: e.dil, yat: { adi: `Portal Yat ${++n}`, markaDiger: 'A', modelDiger: 'B', boy: 12, govde: 'Fiber', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' }, yatSahibi: { ad: 'Sahip', telefon: e.sahipTel ?? '+905550002222', eposta: `yatsahip${n}@deneme.yatonet.local` } });
  expect(t.statusCode, t.body).toBe(200);
  await ist('POST', `/api/ihbar/${t.json().kimlik}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' });
  const a = await ist('POST', `/api/ihbar/${t.json().kimlik}/acilis`, c, { karar: 'Kabul', ozet: 'Ö', musteriTuru: 'Bireysel Müşteri' });
  expect(a.statusCode, a.body).toBe(200);
  return a.json() as { kimlik: string; dosyaNo: string };
};
const beyanLinki = async (dosya: string) => {
  const t = (await sup.query(`SELECT kimlik FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-11'`, [dosya])).rows[0];
  const g = (await sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`onay-bag:${t.kimlik}`])).rows[0];
  return g.metin.match(/#onay=([\w-]+)/)[1] as string;
};
const FORM = { mulkiyet: 'Malik', takyidat: ['Yok'] };

beforeAll(async () => {
  const e = ortamOku();
  const a = new pg.Client({ host: 'localhost', user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'postgres' });
  await a.connect(); await a.query(`DROP DATABASE IF EXISTS ${VT} WITH (FORCE)`); await a.end();
  sup = await kurVeritabani(VT, { superParola: e.POSTGRES_SUPER_PAROLA!, uygulamaParola: e.YATONET_DB_PAROLA!, denemeHesap: false });
  await sup.query(`UPDATE akademi_ders SET aktif = false WHERE kod IS NOT NULL`); // EGT-1: sistem dersleri egitim_icerik.test.ts içinde sınanır; burada ilk giriş eğitim adımı kilitlemez
  await denemeHesaplari(sup, null);
  const oz = await parolaOzetle(PAROLA);
  for (const [k, rol] of Object.entries(KADRO)) {
    const { rows } = await sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) VALUES ('İç Kullanıcı','LGM İç Rolü',$1,$2,$2,$3,'Doğrulama uygulaması (6 haneli kod)') RETURNING kimlik`, [`Deneme ${rol}`, k + D, oz]);
    K[k] = rows[0].kimlik;
    await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [K[k], rol]);
  }
  await sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = $1, izin_adimi_zamani = now()`, [oz]);
  await sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT kimlik, 'Çalışan', CASE WHEN kullanici_grubu = 'LGM İç Rolü' THEN 'KVKK-05' WHEN kullanici_grubu = 'İş Birliği Firması' THEN 'KVKK-03' ELSE 'KVKK-01' END, (SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = (CASE WHEN kullanici_grubu = 'LGM İç Rolü' THEN 'KVKK-05' WHEN kullanici_grubu = 'İş Birliği Firması' THEN 'KVKK-03' ELSE 'KVKK-01' END)::text AND hm.durum = 'Yürürlükte'), 'Türkçe', 'Web' FROM kullanici_hesabi`);
  await sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) SELECT kimlik, 'R00', 'Türkçe' FROM kullanici_hesabi`);
  db = new pg.Pool({ host: 'localhost', user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: VT });
  s = await sunucuKur({ db, sms, eposta: posta, anahtar: 'ab'.repeat(32), guvenliCerez: false, webAdresi: 'http://x' });
}, 120_000);
afterAll(async () => { await s.close(); await db.end(); await sup.end(); });

describe('müşteri durum adları (YG-1564)', () => {
  it('iç aşamalar 17 müşteri adına eşlenir, renkler doğru', () => {
    const m = (statu: string, asama: string | null, e: object = {}) => musteriDurumu({ statu, asama }, { beklemede: [], ...e });
    expect(m('Açılış Kontrolünde', null)).toEqual({ ad: 'Talebiniz Alındı', renk: 'yeşil' });
    expect(m('Aktif', 'Onay')).toEqual({ ad: 'Onay Bekleniyor', renk: 'sarı' });
    expect(m('Aktif', 'Uygulama', { isBasladi: true }).ad).toBe('Onarıma Devam Ediliyor');
    expect(m('Aktif', 'Teklif', { beklemede: ['Muvafakat'] }).ad).toBe('Muvafakat Bekleniyor');
    expect(m('Aktif', 'Teklif', { beklemede: ['Hava'] })).toEqual({ ad: 'Beklemede', renk: 'kırmızı' });
    expect(m('Kontrollü Askıda', 'Uygulama').ad).toBe('Beklemede');
    expect(m('Aktif', 'Uygulama', { ekBulgu: true })).toEqual({ ad: 'Ek Bulgu – İş Durduruldu', renk: 'kırmızı' });
    expect(m('Teknik Kapalı', 'Teslim', { acikIs: true }).ad).toBe('Açık İş Devam Ediyor');
    expect(m('Kapalı', 'Teslim')).toEqual({ ad: 'Kapandı', renk: 'gri' });
  });
});

describe('yat sahibi kaydı ve SMS girişi (Y1, YG-463)', () => {
  it('yanlış kodla hesap açılmaz; doğru kodla açılır; ilk giriş adımları kapıda bekler', async () => {
    await ist('POST', '/api/kayit/kod', undefined, { telefon: '+905550100001' });
    expect((await ist('POST', '/api/kayit/tamamla', undefined, { telefon: '+905550100001', kod: '000000', ad: 'X' })).statusCode).toBe(401);
    const r = await ist('POST', '/api/kayit/tamamla', undefined, { telefon: '+905550100001', kod: smsKod(), ad: 'Yeni Sahip' });
    expect(r.statusCode, r.body).toBe(200);
    const c = ckr(r);
    expect((await ist('GET', '/api/portal/ana', c)).statusCode).toBe(428);
    expect((await ist('GET', '/api/ben', c)).json().grup).toContain('Bireysel');
  });
  it('aynı numara ikinci kez kaydolamaz', async () => {
    await kaydol('+905550100002');
    await sup.query(`DELETE FROM kayit_kodu`);
    await ist('POST', '/api/kayit/kod', undefined, { telefon: '+905550100002' });
    expect((await ist('POST', '/api/kayit/tamamla', undefined, { telefon: '+905550100002', kod: smsKod(), ad: 'İkinci' })).statusCode).toBe(409);
  });
  it('parolasız yat sahibi telefonla SMS kodu ile girer; bilinmeyen numara aynı yanıtı alır, oturum açmaz', async () => {
    await kaydol('+905550100003');
    const g = await ist('POST', '/api/kimlik/telefon', undefined, { telefon: '+905550100003' });
    expect(g.json().asama).toBe('kod');
    const o = ckr(await ist('POST', '/api/kimlik/dogrula', ckr(g), { kod: smsKod() }));
    expect((await ist('GET', '/api/portal/ana', o)).statusCode).toBe(200);
    const once = sms.gidenler.length;
    const b = await ist('POST', '/api/kimlik/telefon', undefined, { telefon: '+905550199999' });
    expect(b.json().asama).toBe('kod'); expect(sms.gidenler.length).toBe(once); expect(ckr(b)).toBeUndefined();
  });
});

describe('onay ekranı (YG-466, YG-476, YG-1433)', () => {
  it('dosya açılınca BLD-25 ve beyan bağlantısı gider; bağlantı girişsiz açılır', async () => {
    const d = await dosyaAc();
    expect((await sup.query(`SELECT kanal FROM gonderim WHERE olay_anahtari = $1 ORDER BY kanal`, [`bld25:${d.kimlik}`])).rows.map((x) => x.kanal)).toEqual(['E-posta', 'SMS', 'WhatsApp']); // YG-575
    const j = (await ist('GET', `/api/onay/${await beyanLinki(d.kimlik)}`)).json();
    expect(j.baslik).toBe('Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı') /* TKY-Ö1 */; expect(j.dugme).toBe('Beyanımı onaylıyorum'); expect(j.durum).toBe('Bekliyor');
    expect((await ist('GET', '/api/onay/gecersizbelirtecgecersizbelirtec')).statusCode).toBe(404);
  });
  it('kod olmadan, hatalı kodla ve eksik beyanla onay verilmez; doğru beyanla kayıt düşer ve yat güncellenir', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik); const kr = (x: object) => ist('POST', `/api/onay/${b}/karar`, undefined, x);
    expect((await kr({ kod: '123456', form: FORM })).statusCode).toBe(400);
    await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' });
    expect((await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' })).statusCode).toBe(429);
    const kod = smsKod();
    expect((await kr({ kod: kod === '000000' ? '000001' : '000000', form: FORM })).statusCode).toBe(401);
    expect((await kr({ kod, form: { mulkiyet: 'Yanlış', takyidat: ['Yok'] } })).statusCode).toBe(400);
    expect((await kr({ kod, form: { mulkiyet: 'Malik', takyidat: ['Yok', 'Haciz'] } })).statusCode).toBe(400);
    const r = await kr({ kod, form: FORM });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().onayKodu).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const k = (await sup.query(`SELECT k.* FROM yatonet_onay_kaydi k JOIN onay_talebi t ON t.kimlik = k.onay_talebi_ref WHERE t.dosya_ref = $1`, [d.kimlik])).rows[0];
    expect([k.karar, k.kanal, k.onaylayan_ad]).toEqual(['Onaylandı', 'SMS Kodu', 'Sahip']); expect(k.metin_ozeti).toHaveLength(64);
    const y = (await sup.query(`SELECT y.mulkiyet_turu, y.takyidat, y.beyan_zamani FROM yat y JOIN dosya d ON d.yat_ref = y.kimlik WHERE d.kimlik = $1`, [d.kimlik])).rows[0];
    expect(y.mulkiyet_turu).toBe('Malik'); expect(y.takyidat).toEqual(['Yok']); expect(y.beyan_zamani).not.toBeNull();
    expect((await kr({ kod, form: FORM })).statusCode).toBe(409);
    expect((await ist('GET', `/api/onay/${b}`)).json().durum).toBe('Onaylandı');
  });
  it('DNT-165: ilişkisi bitirilen taraf bekleyen onayı veremez', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik);
    await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' }); const kod = smsKod();
    await sup.query(`UPDATE dosya_tarafi SET aktif = false WHERE kimlik = (SELECT alici_taraf_ref FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-11' ORDER BY olusturma_zamani DESC LIMIT 1)`, [d.kimlik]);
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod, form: FORM })).statusCode).toBe(409);
  });
  it('DNT-165: kayıt kodunda yeni kod istemek toplam hatalı deneme sınırını sıfırlamaz', async () => {
    const tel = '+905550109999';
    await ist('POST', '/api/kayit/kod', undefined, { telefon: tel });
    await sup.query(`UPDATE kayit_kodu SET toplam_hatali = 20, son_hata = now(), gonderim_zamani = now() - interval '2 minutes' WHERE telefon = $1`, [tel]);
    expect((await ist('POST', '/api/kayit/kod', undefined, { telefon: tel })).statusCode).toBe(429);
    expect((await ist('POST', '/api/kayit/tamamla', undefined, { telefon: tel, kod: smsKod(), ad: 'X' })).statusCode).toBe(401);
  });
  it('5 hatalı denemeden sonra yeni kod istenir', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik);
    await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' });
    for (let i = 0; i < 5; i++) await ist('POST', `/api/onay/${b}/karar`, undefined, { kod: 'x', form: FORM });
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod: smsKod(), form: FORM })).statusCode).toBe(423);
  });
  it('haciz beyanında Hukuk, Risk ve Uyum Direktörüne değerlendirme kartı açılır', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik);
    await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' });
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod: smsKod(), form: { mulkiyet: 'Malik', takyidat: ['Haciz'] } })).statusCode).toBe(200);
    const k = (await sup.query(`SELECT * FROM is_karti WHERE tur = 'Takyidat Değerlendirmesi' AND nesne_kimligi = $1`, [d.kimlik])).rows[0];
    expect(k.oncelik).toBe('Yüksek');
  });
  it('lehtar beyanında muvafakat girilmeden onay aşamasına geçilmez (YG-103)', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik);
    await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' });
    const kod = smsKod();
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod, form: { mulkiyet: 'Kredi / ipotekli', takyidat: ['Rehin / ipotek'] } })).statusCode).toBe(400);
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod, form: { mulkiyet: 'Kredi / ipotekli', takyidat: ['Rehin / ipotek'], lehtar: 'Deneme Banka' } })).statusCode).toBe(200);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/muvafakat`, await gir('opm'), {})).statusCode).toBe(400);
    const kilit = (await sup.query(`SELECT y.lehtar_adi, y.lehtar_muvafakati_ref FROM yat y JOIN dosya d ON d.yat_ref = y.kimlik WHERE d.kimlik = $1`, [d.kimlik])).rows[0];
    expect(kilit).toEqual({ lehtar_adi: 'Deneme Banka', lehtar_muvafakati_ref: null });
    expect((await sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`bld07:${d.kimlik}%`])).rows[0]?.metin).toContain('Deneme Banka'); // YG-1446 BLD-07
  });
  it('fatura bilgileri aynı beyan ekranında alınır ve yat kaydına işlenir (T-YG476)', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik);
    await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' }); const kod = smsKod();
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod, form: { mulkiyet: 'Malik', takyidat: ['Yok'], faturaBilgisi: 'x'.repeat(501) } })).statusCode).toBe(400);
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod, form: { mulkiyet: 'Malik', takyidat: ['Yok'], faturaBilgisi: ' Deneme Unvan · VKN 0000000000 · Merkez VD ' } })).statusCode).toBe(200);
    expect((await sup.query(`SELECT y.fatura_bilgisi_beyani FROM yat y JOIN dosya d ON d.yat_ref = y.kimlik WHERE d.kimlik = $1`, [d.kimlik])).rows[0].fatura_bilgisi_beyani).toBe('Deneme Unvan · VKN 0000000000 · Merkez VD');
  });
  it('leasingde beyan eden kiracı, kiralayan malik olarak kaydedilir; malik ile kullanan farklıysa Dosya Sorumlusuna görev (YG-103)', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik);
    await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' }); const kod = smsKod();
    const r0 = await ist('POST', `/api/onay/${b}/karar`, undefined, { kod, form: { mulkiyet: 'Finansal kiralama (leasing)', takyidat: ['Yok'] } }); expect(r0.statusCode).toBe(400); expect(r0.json().hata).toContain('Kiralayan');
    expect((await ist('POST', `/api/onay/${b}/karar`, undefined, { kod, form: { mulkiyet: 'Finansal kiralama (leasing)', takyidat: ['Yok'], lehtar: 'Deneme Leasing AŞ' } })).statusCode).toBe(200);
    const y = (await sup.query(`SELECT y.kimlik, y.beyan_eden_sifati FROM yat y JOIN dosya d ON d.yat_ref = y.kimlik WHERE d.kimlik = $1`, [d.kimlik])).rows[0];
    expect(y.beyan_eden_sifati).toBe('Kiracı');
    expect((await sup.query(`SELECT ad FROM yat_malik WHERE yat_ref = $1`, [y.kimlik])).rows.map((x) => x.ad)).toContain('Deneme Leasing AŞ');
    const d2 = await dosyaAc(); const b2 = await beyanLinki(d2.kimlik);
    await ist('POST', `/api/onay/${b2}/kod`, undefined, { kanal: 'SMS' }); const kod2 = smsKod();
    expect((await ist('POST', `/api/onay/${b2}/karar`, undefined, { kod: kod2, form: { mulkiyet: 'Malik', takyidat: ['Yok'], malikDegil: true } })).statusCode).toBe(400);
    expect((await ist('POST', `/api/onay/${b2}/karar`, undefined, { kod: kod2, form: { mulkiyet: 'Malik', takyidat: ['Yok'], malikDegil: true, malikAdi: 'Belgedeki Malik' } })).statusCode).toBe(200);
    expect((await sup.query(`SELECT y.beyan_eden_sifati FROM yat y JOIN dosya d ON d.yat_ref = y.kimlik WHERE d.kimlik = $1`, [d2.kimlik])).rows[0].beyan_eden_sifati).toBe('Kullanan');
    // F5a-B8 (CEO 27.12.2026): kart açılmaz; malik dosyada Yat Sahibi tarafı değilse Dosya sayfasında tek satır yönlendirme görünür.
    expect((await sup.query(`SELECT count(*)::int n FROM is_karti WHERE nesne_kimligi = $1 AND baslik LIKE '%Taraf Yat Belgesindeki Malik Olmalı'`, [d2.kimlik])).rows[0].n).toBe(0);
    expect(await (await import('../src/yetkili_malik.js')).malikYonlendirmeleri(sup, d2.kimlik)).toEqual([expect.stringContaining('dosyada Yat Sahibi tarafı olarak kaydedilmeli')]);
  });
  it('paylı yatta malikler SMS kodlu ekranda yetkili maliki seçer; oybirliğinde onay ve fatura muhatabı ona geçer (YG-1463)', async () => {
    const d = await dosyaAc(); const c = await gir('ds');
    await sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$2)`, [d.kimlik, K.ds]);
    const yat = (await sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    const taraf = async (ad: string, tel: string) => (await sup.query(`INSERT INTO taraf (taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, taraf_rolleri, telefon, olusturan_ref) VALUES ($1,'Gerçek kişi','Bireysel Müşteri',$2,'{Yat Sahibi}',$3,$4) RETURNING kimlik`, [`TR-YM${Date.now()}${ad.length}`, ad, tel, K.ds])).rows[0].kimlik as string;
    const t1 = await taraf('Birinci Malik', '+905550002201'); const t2 = await taraf('İkinci Malik', '+905550002202');
    const malik = async (ad: string, tr: string) => (await sup.query(`INSERT INTO yat_malik (yat_ref, ad, taraf_ref, pay_orani, ekleyen_ref) VALUES ($1,$2,$3,50,$4) RETURNING kimlik`, [yat, ad, tr, K.ds])).rows[0].kimlik as string;
    const m1 = await malik('Birinci Malik', t1); await malik('İkinci Malik', t2);
    { const rb = await ist('POST', `/api/dosya/${d.kimlik}/yetkili-malik-beyani`, c, {}); expect(rb.json().gonderilen, rb.body).toBe(2); }
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yetkili-malik-beyani`, c, {})).statusCode).toBe(409);
    const linkler = (await sup.query(`SELECT g.metin FROM onay_talebi t JOIN gonderim g ON g.olay_anahtari = 'onay-bag:' || t.kimlik WHERE t.dosya_ref = $1 AND t.ony_kod = 'ONY-11M'`, [d.kimlik])).rows.map((r) => (r.metin as string).match(/#onay=([\w-]+)/)![1]!);
    expect(linkler).toHaveLength(2);
    const e = (await ist('GET', `/api/onay/${linkler[0]}`)).json(); expect(e.formTuru).toBe('Yetkili Malik Seçimi'); expect(e.secenekler).toHaveLength(2);
    for (const bl of linkler) {
      await ist('POST', `/api/onay/${bl}/kod`, undefined, { kanal: 'SMS' }); const kod = smsKod();
      expect((await ist('POST', `/api/onay/${bl}/karar`, undefined, { kod, form: { malik: 'yok' } })).statusCode).toBe(400);
      const r = await ist('POST', `/api/onay/${bl}/karar`, undefined, { kod, form: { malik: m1 } }); expect(r.statusCode, r.body).toBe(200);
    }
    expect((await sup.query(`SELECT yetkili FROM yat_malik WHERE kimlik = $1`, [m1])).rows[0].yetkili).toBe(true);
    expect((await sup.query(`SELECT taraf_ref, sifat FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif`, [d.kimlik])).rows[0]).toEqual({ taraf_ref: t1, sifat: 'Yetkili Malik' });
  });
  it('vefat işaretinde bağlantı kapanır (YG-1477)', async () => {
    const d = await dosyaAc(); const b = await beyanLinki(d.kimlik);
    await sup.query(`UPDATE dosya SET vefat_isareti = true WHERE kimlik = $1`, [d.kimlik]);
    expect((await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'SMS' })).statusCode).toBe(409);
  });
  it('yurt dışı numarada e-posta kodu açılır; yurt içinde iki SMS denemesine kadar kapalıdır (YG-479)', async () => {
    const d = await dosyaAc({ sahipTel: '+441234567890' }); const b = await beyanLinki(d.kimlik);
    expect((await ist('GET', `/api/onay/${b}`)).json().epostaKodu).toBe(true);
    expect((await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'E-posta' })).statusCode).toBe(200);
    const y = await dosyaAc(); const bb = await beyanLinki(y.kimlik);
    expect((await ist('POST', `/api/onay/${bb}/kod`, undefined, { kanal: 'E-posta' })).statusCode).toBe(403);
    expect(sms).toBeDefined();
  });
  it('onay düğmesi kanaldan bağımsız "Onaylıyorum"; gerçek kanal bilgi satırında (S4)', async () => {
    const tsv = readFileSync('../../veri/sablon/onay_ekran_metinleri.tsv', 'utf8').split(/\r?\n/).map((l) => l.split('\t'));
    for (const k of ['ONY-23', 'ONY-24', 'ONY-25', 'ONY-26', 'ONY-27', 'ONY-30']) expect(tsv.find((r) => r[0] === k)?.slice(7, 9), k).toEqual(['Onaylıyorum', 'I approve']);
    expect(tsv.filter((r) => /SMS|e-posta|E-mail/i.test(`${r[7]} ${r[8]}`)).map((r) => r[0])).toEqual([]);
    expect((await sup.query(`SELECT DISTINCT dugme FROM sablon_metni WHERE kod IN ('ONY-23','ONY-24','ONY-25','ONY-26','ONY-27','ONY-30') AND dil = 'tr'`)).rows.map((r) => r.dugme)).toEqual(['Onaylıyorum']);
    const d = await dosyaAc({ sahipTel: '+441234567891' }); const b = await beyanLinki(d.kimlik);
    expect((await ist('GET', `/api/onay/${b}`)).json().kodKanali).toBeNull();
    expect((await ist('POST', `/api/onay/${b}/kod`, undefined, { kanal: 'E-posta' })).json().kanal).toBe('E-posta');
    const e = (await ist('GET', `/api/onay/${b}`)).json(); expect(e.kodKanali).toBe('E-posta Kodu'); expect(e.dugme).not.toMatch(/SMS/);
  });
  it('İngilizce dosyada ekran ve mesaj İngilizce', async () => {
    const d = await dosyaAc({ dil: 'İngilizce' });
    const j = (await ist('GET', `/api/onay/${await beyanLinki(d.kimlik)}`)).json();
    expect(j.dugme).toBe('I confirm my declaration'); expect(j.metin).not.toContain('[');
  });
});

describe('portaldan iptal/devir talebi (YG-108)', () => {
  it('yalnız kendi dosyasında; gerekçe zorunlu; Dosya Sorumlusuna görev düşer; ikinci talep alınmaz', async () => {
    const tel = '+905550100108'; const d = await dosyaAc({ sahipTel: tel }); const a = await kaydol(tel); const b = await kaydol('+905550100109');
    await sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = (SELECT kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = 'Dosya Sorumlusu' LIMIT 1) WHERE kimlik = $1 AND dosya_sorumlusu_ref IS NULL`, [d.kimlik]);
    const u = `/api/portal/dosya/${d.kimlik}/iptal-devir-talebi`;
    expect((await ist('POST', u, b.c, { tur: 'İptal', gerekce: 'G' })).statusCode).toBe(404);
    expect((await ist('POST', u, a.c, { tur: 'İptal' })).statusCode).toBe(400);
    expect((await ist('POST', u, a.c, { tur: 'Devir', gerekce: 'Satış' })).json().hata).toContain('devredileceği');
    expect((await ist('POST', u, a.c, { tur: 'Devir', gerekce: 'Yat satıldı', devralan: 'Yeni Sahip' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Müşteri İptal/Devir Talebi' AND nesne_kimligi = $1`, [d.kimlik])).rowCount).toBe(1);
    expect((await ist('POST', u, a.c, { tur: 'İptal', gerekce: 'G' })).statusCode).toBe(409);
    { // YG-1449, ONY-16: Bilgi Paylaşım İzni yalnız yat sahibinden; seçilen taraflar kaydedilir
      const p = `/api/portal/dosya/${d.kimlik}/bilgi-paylasim`;
      expect((await ist('GET', p, b.c)).statusCode).toBe(404);
      const g0 = (await ist('GET', p, a.c)).json(); expect(g0.secenekler).toContain('Lehtar'); expect(g0.metin).not.toContain('[');
      expect((await ist('POST', p, a.c, { taraflar: ['Komşu'] })).statusCode).toBe(400);
      expect((await ist('POST', p, a.c, { taraflar: ['Lehtar', 'Broker'] })).statusCode).toBe(200);
      expect((await ist('GET', p, a.c)).json().secili).toEqual(['Lehtar', 'Broker']);
    }
  });
});

describe('portal görünürlüğü (YG-459, YG-1565)', () => {
  it('kayıt olan yat sahibi numarasıyla eşleşen dosyayı görür; başkasınınkini görmez; firma ve iç bilgi yoktur', async () => {
    const tel = '+905550100010'; const d = await dosyaAc({ sahipTel: tel });
    expect((await sup.query(`SELECT 1 FROM kullanici_hesabi WHERE cep_telefonu = $1 AND parola_ozeti IS NULL`, [tel])).rowCount).toBe(1); // YG-1757: hesap açılışta oluşur
    const a = await kaydol(tel); const b = await kaydol('+905550100011');
    const ana = (await ist('GET', '/api/portal/ana', a.c)).json();
    expect(ana.dosyalar.map((x: any) => x.dosyaNo)).toEqual([d.dosyaNo]);
    expect(ana.dosyalar[0].durum).toBe('Talebiniz Alındı');
    expect(ana.onaylar).toHaveLength(1);
    expect((await ist('GET', '/api/portal/ana', b.c)).json().dosyalar).toEqual([]);
    expect((await ist('GET', `/api/portal/dosya/${d.kimlik}`, b.c)).statusCode).toBe(404);
    const dj = await ist('GET', `/api/portal/dosya/${d.kimlik}`, a.c);
    expect(dj.statusCode).toBe(200);
    for (const yasak of ['statu', 'asama', 'zorluk_katsayisi', 'kisa_teknik_tanim']) expect(dj.json()[yasak]).toBeUndefined();
    expect(dj.json().mulkiyet).toHaveProperty('takyidat'); // YG-477
    { // YG-1449: lehtar varsa muvafakat durumu ONY-12 metniyle
      await sup.query(`UPDATE yat SET lehtar_adi = 'Deneme Banka' FROM dosya x WHERE x.kimlik = $1 AND yat.kimlik = x.yat_ref`, [d.kimlik]);
      const mv = (await ist('GET', `/api/portal/dosya/${d.kimlik}`, a.c)).json().muvafakat;
      expect(mv.metin).toContain('Deneme Banka'); expect(mv.metin).not.toContain('[');
      await sup.query(`UPDATE yat SET lehtar_adi = NULL FROM dosya x WHERE x.kimlik = $1 AND yat.kimlik = x.yat_ref`, [d.kimlik]);
    }
    expect((await ist('GET', `/api/dosya/${d.kimlik}`, a.c)).statusCode).toBe(404);
    { // DNT-39: Belgelerim ve dosya ayrıntısı belge ekranının dış kullanıcı kuralını uygular
      const bel = async (ad: string, tur: string, sinif: string, ek = '') => { const e = (await sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref${ek ? ', hassas_icerik' : ''}) VALUES ($1,$2,$3,'Dosya',$4,'Sistem',current_date,$5${ek ? ', true' : ''}) RETURNING kimlik`, [ad, tur, sinif, d.kimlik, K.ds])).rows[0].kimlik;
        await sup.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum) VALUES ($1,1,'a.pdf','pdf',1,$2,$2,'Sistem',$3,'Yürürlükte')`, [e, `oz-${ad}`, K.ds]); };
      await bel('Açık Belge', 'Fiyat Teklifi', 'Gizli'); await bel('İç Yazı', 'Not', 'Kurumsal'); await bel('İş Emri Belgesi', 'İş Emri', 'Gizli'); await bel('Hassas Görsel', 'Fotoğraf', 'Gizli', 'h');
      const adlar = (l: { ad: string }[]) => l.map((x) => x.ad).sort();
      expect(adlar((await ist('GET', '/api/portal/belgelerim', a.c)).json())).toEqual(['Açık Belge']);
      expect(adlar((await ist('GET', `/api/portal/dosya/${d.kimlik}`, a.c)).json().belgeler)).toEqual(['Açık Belge']);
    }
    // Hesaptan açma: bağlantı kaybolsa da onay açılır.
    const o = await ist('POST', `/api/portal/onay/${ana.onaylar[0].kimlik}/ac`, a.c, {});
    expect((await ist('GET', `/api/onay/${o.json().belirtec}`)).json().baslik).toBe('Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı');
    expect((await ist('POST', `/api/portal/onay/${ana.onaylar[0].kimlik}/ac`, b.c, {})).statusCode).toBe(404);
    // P-2 (KLC-1): tamamlanmış onaya dönülünce (geri tuşu, F5) 404 değil durum gelir; başka kullanıcı yine 404 alır.
    await sup.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE kimlik = $1`, [ana.onaylar[0].kimlik]);
    const bitti = await ist('POST', `/api/portal/onay/${ana.onaylar[0].kimlik}/ac`, a.c, {});
    expect(bitti.statusCode).toBe(200); expect(bitti.json()).toEqual({ tamamlandi: true, durum: 'Onaylandı' });
    expect((await ist('POST', `/api/portal/onay/${ana.onaylar[0].kimlik}/ac`, b.c, {})).statusCode).toBe(404);
  });
  // DNT-Ö8 (CEO 22.12.2026): Kaptan, İşletmeci ve Yat Yönetim Şirketi müşteri belgelerini (Fiyat Teklifi, Proforma, Operasyon Sonuç Bilgilendirmesi
  // ve aynı sınıftaki ticari belgeler) görmez ve indiremez; yalnız Yat Sahibi ve Yetkili Temsilci görür. Liste ve indirme aynı kuraldan.
  it('DNT-Ö8: Kaptan, İşletmeci ve Yat Yönetim Şirketi müşteri belgelerini görmez ve indiremez; operasyonel belgeyi görür', async () => {
    const tel = '+905550100090'; const d = await dosyaAc({ sahipTel: tel }); const sahip = await kaydol(tel);
    const { belgeErisimi } = await import('../src/belge.js');
    const bel = async (ad: string, tur: string) => { const e = (await sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,$2,'Gizli','Dosya',$3,'Sistem',current_date,$4) RETURNING kimlik`, [ad, tur, d.kimlik, K.ds])).rows[0].kimlik as string;
      await sup.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum) VALUES ($1,1,'a.pdf','pdf',1,$2,$2,'Sistem',$3,'Yürürlükte')`, [e, `oz-o8-${ad}`, K.ds]); return e; };
    const ticari: Record<string, string> = {};
    for (const t of ['Fiyat Teklifi', 'Proforma', 'Operasyon Sonuç Bilgilendirmesi', 'Ödeme Talebi', 'Onay Belgesi']) ticari[t] = await bel(`Ö8 ${t}`, t);
    const op = await bel('Ö8 Teknik Rapor', 'Teknik Rapor');
    const adlar = (l: { ad: string }[]) => l.map((x) => x.ad).filter((x) => x.startsWith('Ö8')).sort();
    const hepsi = [...Object.keys(ticari).map((t) => `Ö8 ${t}`), 'Ö8 Teknik Rapor'].sort();
    expect(adlar((await ist('GET', '/api/portal/belgelerim', sahip.c)).json())).toEqual(hepsi);
    expect(adlar((await ist('GET', `/api/portal/dosya/${d.kimlik}`, sahip.c)).json().belgeler)).toEqual(hepsi);
    for (const [n, rol] of ['Kaptan', 'İşletmeci', 'Yat Yönetim Şirketi', 'Yetkili Temsilci'].entries()) {
      const k = await kaydol(`+90555010009${n + 1}`, `Taraf ${n}`);
      await sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, kullanici_ref, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [d.kimlik, rol, `Taraf ${n}`, `+90555010009${n + 1}`, k.kimlik, K.ds]);
      const grup = (await sup.query(`SELECT kullanici_grubu FROM kullanici_hesabi WHERE kimlik = $1`, [k.kimlik])).rows[0].kullanici_grubu as string;
      const beklenen = rol === 'Yetkili Temsilci' ? hepsi : ['Ö8 Teknik Rapor'];
      expect(adlar((await ist('GET', '/api/portal/belgelerim', k.c)).json()), rol).toEqual(beklenen);
      const dz = await ist('GET', `/api/portal/dosya/${d.kimlik}`, k.c); expect(dz.statusCode, rol).toBe(200);
      expect(adlar(dz.json().belgeler), rol).toEqual(beklenen);
      for (const id of Object.values(ticari)) expect(Boolean(await belgeErisimi(db, k.kimlik, grup, id)), rol).toBe(rol === 'Yetkili Temsilci');
      expect(Boolean(await belgeErisimi(db, k.kimlik, grup, op)), rol).toBe(true);
      if (rol !== 'Yetkili Temsilci') { expect(dz.json().teklifler, rol).toEqual([]); expect(dz.json().faturalar, rol).toEqual([]); }
    }
  });
  it('portal ihbarı Operasyon Müdürüne düşer, numara alır; en fazla 5 fotoğraf; belge yükleyemez', async () => {
    const a = await kaydol('+905550100020');
    const c = await ist('POST', '/api/portal/ihbar', a.c, { yatAdi: 'Portal Teknesi', konum: 'Fethiye', ozet: 'Çarpma', sigorta: 'Yurt Dışında Sigortalı' });
    expect(c.statusCode, c.body).toBe(200); expect(c.json().talepNo).toMatch(/^LGM-/);
    const id = c.json().kimlik;
    expect((await sup.query(`SELECT ihtiyac_tanimi FROM talep WHERE kimlik = $1`, [id])).rows[0].ihtiyac_tanimi).toContain('Sigorta Durumu: Yurt Dışında Sigortalı'); // DNT-135
    expect((await sup.query(`SELECT ilk_sorumlu_ref, bildirim_kanali FROM talep WHERE kimlik = $1`, [id])).rows[0]).toEqual({ ilk_sorumlu_ref: K.opm, bildirim_kanali: 'Portal' });
    const yukle = (ad: string) => s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${ad}&tur=Foto&bagTuru=Talep&bagKimligi=${id}&kaynak=Sistem&dosya=${ad}`, headers: { ...H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: a.c }, payload: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, n++]) });
    for (let i = 1; i <= 5; i++) { const r = await yukle(`f${i}.jpg`); expect(r.statusCode, r.body).toBe(200); }
    expect((await yukle('f6.jpg')).statusCode).toBe(409);
    expect((await yukle('b.pdf')).statusCode).toBe(400);
    expect((await ist('GET', '/api/portal/ana', a.c)).json().talepler[0].durum).toBe('Talebiniz Alındı');
  });
  it('LGM personeli portal ana ekranına giremez', async () => {
    expect((await ist('GET', '/api/portal/ana', await gir('ds'))).statusCode).toBe(403);
  });
});

describe('SDL-K7: mülkiyet beyanı ihbar formunda', () => {
  const onySayisi = async (dosya: string) => (await sup.query(`SELECT count(*)::int n FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-11'`, [dosya])).rows[0].n as number;
  const yatBeyani = async (dosya: string) => (await sup.query(`SELECT y.mulkiyet_turu, y.takyidat, y.lehtar_adi, y.beyan_eden_ref, y.beyan_zamani IS NOT NULL beyanli FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  const lgmIhbar = (sahibiTuru: string, beyan?: object) => gir('ds').then((c) => ist('POST', '/api/ihbar', c, { kanal: 'Telefon', sahibiAdi: 'Sahip', sahibiTuru, yetkiDurumu: 'Doğrulandı', telefon: '+905550001111', konum: 'Bodrum', yatDurumu: 'Bağlı', ihtiyac: 'Hasar', beyan,
    yat: { adi: `K7 Yat ${++n}`, markaDiger: 'A', modelDiger: 'B', boy: 12, govde: 'Fiber', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' }, yatSahibi: { ad: 'Sahip', telefon: '+905550002222', eposta: `k7sahip${n}@deneme.yatonet.local` } }));
  const ac = async (talep: string, x: object = {}) => {
    const c = await gir('ds'); await ist('POST', `/api/ihbar/${talep}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' });
    const a = await ist('POST', `/api/ihbar/${talep}/acilis`, c, { karar: 'Kabul', ozet: 'Ö', musteriTuru: 'Bireysel Müşteri', ...x }); expect(a.statusCode, a.body).toBe(200);
    return a.json().kimlik as string;
  };
  it('K35-Y2 (T3-005): aynı özet ve aynı yat 10 dakika içinde eski talebi döner; yat adı farklıysa yeni talep açılır', async () => {
    const a = await kaydol('+905550100072');
    const g = { konum: 'Göcek', ozet: 'Güverte boyası kabarmış', beyan: { mulkiyet: 'Malik', takyidat: ['Yok'] } };
    const r1 = await ist('POST', '/api/portal/ihbar', a.c, { ...g, yatAdi: 'K35 Mavi' }); expect(r1.statusCode, r1.body).toBe(200);
    const r2 = await ist('POST', '/api/portal/ihbar', a.c, { ...g, yatAdi: 'k35 mavi' }); expect(r2.statusCode, r2.body).toBe(200);
    expect(r2.json()).toMatchObject({ talepNo: r1.json().talepNo, tekrar: true });
    const r3 = await ist('POST', '/api/portal/ihbar', a.c, { ...g, yatAdi: 'K35 Beyaz' }); expect(r3.statusCode, r3.body).toBe(200);
    expect(r3.json().talepNo).not.toBe(r1.json().talepNo); expect(r3.json().tekrar).toBeUndefined();
  });
  it('portalda beyan bildirimle verilir; dosya açılınca yata yazılır, ayrı ONY-11 onayı açılmaz', async () => {
    const a = await kaydol('+905550100071');
    expect((await ist('POST', '/api/portal/ihbar', a.c, { yatAdi: 'K7 Portal', konum: 'Fethiye', ozet: 'Çarpma', beyan: { mulkiyet: 'Kredi / ipotekli', takyidat: ['Yok'] } })).statusCode).toBe(400); // lehtar zorunlu, aynı kural
    const r = await ist('POST', '/api/portal/ihbar', a.c, { yatAdi: 'K7 Portal', konum: 'Fethiye', ozet: 'Çarpma', beyan: { mulkiyet: 'Kredi / ipotekli', takyidat: ['Rehin / ipotek'], lehtar: 'Deniz Bankası' } });
    expect(r.statusCode, r.body).toBe(200);
    const d = await ac(r.json().kimlik, { dayanak: 'Portal hesabı' });
    expect(await onySayisi(d)).toBe(0);
    expect(await yatBeyani(d)).toMatchObject({ mulkiyet_turu: 'Kredi / ipotekli', takyidat: ['Rehin / ipotek'], lehtar_adi: 'Deniz Bankası', beyan_eden_ref: a.kimlik, beyanli: true });
  });
  it('LGM ihbar formunda yat sahibinden alınan beyan açılışta uygulanır; yat sahibi değilse beyan kabul edilmez', async () => {
    expect((await lgmIhbar('Yatın Kaptanı', FORM)).statusCode).toBe(400);
    const t = await lgmIhbar('Yat Sahibi', FORM); expect(t.statusCode, t.body).toBe(200);
    const d = await ac(t.json().kimlik);
    expect(await onySayisi(d)).toBe(0);
    expect(await yatBeyani(d)).toMatchObject({ mulkiyet_turu: 'Malik', takyidat: ['Yok'], beyan_eden_ref: null, beyanli: true });
    expect((await sup.query(`SELECT aktor_ref FROM denetim_izi WHERE eylem = 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı' AND nesne_kimligi = (SELECT yat_ref::text FROM dosya WHERE kimlik = $1)`, [d])).rows[0].aktor_ref).toBe(K.ds);
  });
  it('beyan verilmezse bugünkü gibi ayrı ONY-11 istenir', async () => {
    const t = await lgmIhbar('Yat Sahibi'); expect(t.statusCode).toBe(200);
    expect(await onySayisi(await ac(t.json().kimlik))).toBe(1);
  });
});

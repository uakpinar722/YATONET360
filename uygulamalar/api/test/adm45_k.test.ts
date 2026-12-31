import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * ADM45-K1 A ve ADM45-K2 A (CEO 27.12.2026):
 * (K1) Sigortalı dosyada yat sahibinin iletişim bilgisi yoksa özet yat sahibine gönderilmez; yalnız sigortaya ve eksperine aynı çift teyitle gider.
 * (K2) Dosyadaki Sigorta Brokeri / Acentesi tarafı "İlerleme özetini almak istiyor" işaretliyse ve e-postası varsa özetin çift teyitli gönderiminde alıcıdır
 *      (sigortalı olmayan dosyada da). İşareti yalnız Dosya Sorumlusu ve dosyanın Operasyon Müdürü koyar; iz kaydı yazılır.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', gmy: 'Genel Müdür Yardımcısı' };
const SIGORTA_EP = 'hasar.k45@sg-sigorta.com.tr';
const EKSPER_EP = 'eksper.k45@ekspertiz.com.tr';
const ACENTE_EP = 'acente.k45@acente.com.tr';
let o: Ortam;

const sigortaliDosya = async (hasarNo: string) => {
  const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo, yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' });
  await o.ekipKur(d.kimlik);
  expect((await o.ist('POST', `/api/dosya/${d.kimlik}/sigorta-eposta`, await o.gir('ds'), { eposta: SIGORTA_EP })).statusCode).toBe(200);
  const e = await o.ist('POST', `/api/dosya/${d.kimlik}/eksper`, await o.gir('ds'), { ad: 'K45 Eksper', eposta: EKSPER_EP, unvan: 'K45 Ekspertiz' });
  expect(e.statusCode, e.body).toBe(200);
  return d;
};
const acenteEkle = async (dosya: string) => (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, sifat, eposta) VALUES ($1,'Sigorta Brokeri','K45 Acente','Sigorta Acentesi',$2) RETURNING kimlik`, [dosya, ACENTE_EP])).rows[0].kimlik as string;
const sahipIletisimsiz = (dosya: string) => o.sup.query(`UPDATE dosya_tarafi SET telefon = NULL, eposta = NULL WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [dosya]);
const gonderim = async (id: string) => (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE kimlik = $1`, [id])).rows[0];
const teyitKarti = async (id: string) => (await o.sup.query(`SELECT * FROM is_karti WHERE tur = 'Dış Gönderim Teyidi' AND nesne_kimligi = $1`, [id])).rows[0];
const hedefler = async (id: string) => (await o.sup.query(`SELECT hedef FROM gonderim WHERE olay_anahtari LIKE $1 ORDER BY hedef`, [`ilerleme-sigorta:${id}%`])).rows.map((x) => x.hedef as string);
const yatSahibineGiden = async (dosya: string) => (await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari LIKE $1`, [`bld93:${dosya}:%`])).rows[0].n as number;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_adm45k', KADRO);
  await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('ADM45-K1 A: yat sahibi iletişimsiz sigortalı dosya', () => {
  it('özet yat sahibine gitmez; sigortaya ve eksperine çift teyitle gider; formda kısa açıklama bilgisi döner', async () => {
    const d = await sigortaliDosya('H-K45-1'); await sahipIletisimsiz(d.kimlik);
    const ds = await o.gir('ds');
    const t = (await o.ist('GET', `/api/dosya/${d.kimlik}/ilerleme-ozeti/taslak`, ds)).json();
    expect(t).toMatchObject({ sigortaya: true, eksper: true, acente: false, yatSahibiIletisimYok: true });
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/ilerleme-ozeti`, ds, { sonrakiAdim: 'Laminasyon sürüyor.' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ yatSahibine: false }); expect(r.json().gonderim).toBeTruthy();
    expect(await yatSahibineGiden(d.kimlik)).toBe(0);
    const g = await gonderim(r.json().gonderim);
    expect(g).toMatchObject({ tur: 'İlerleme Özeti', alici: SIGORTA_EP, durum: 'Gönderildi', otomatik: true });
    expect(g.veri).toMatchObject({ ekAlicilar: [EKSPER_EP], alicilar: ['Sigorta', 'Eksper'] });
    expect(await teyitKarti(g.kimlik)).toBeUndefined(); expect((await o.sup.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`sdl-k1:${g.kimlik}`])).rows[0]?.baslik).toBe(`Gönderildi: ${d.dosyaNo} İlerleme Özeti · Alıcı: Sigorta ve Eksper`);
    expect(await hedefler(g.kimlik)).toEqual([EKSPER_EP, SIGORTA_EP].sort());
    expect((await o.sup.query(`SELECT yeni_deger FROM denetim_izi WHERE eylem = 'Müşteri İlerleme Özeti Gönderildi' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].yeni_deger).toMatchObject({ yatSahibine: false });
  });

  it('dış alıcı da yoksa (sigortasız, işaretli acente yok) özet gönderilemez', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await sahipIletisimsiz(d.kimlik);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/ilerleme-ozeti`, await o.gir('ds'), { sonrakiAdim: 'X' });
    expect(r.statusCode).toBe(409); expect(r.json().hata).toBe('Yat sahibinin iletişim bilgisi bulunamadı.');
  });
});

describe('ADM45-K2 A: acente ve brokere isteğe bağlı ilerleme özeti', () => {
  const S: { dosya?: string; dosyaNo?: string; acente?: string } = {};
  it('işaretsiz acente alıcı değildir', async () => {
    const d = await sigortaliDosya('H-K45-2'); S.dosya = d.kimlik; S.dosyaNo = d.dosyaNo; S.acente = await acenteEkle(d.kimlik);
    const taraf = (await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).json().taraflar.find((x: { kimlik: string }) => x.kimlik === S.acente);
    expect(taraf).toMatchObject({ taraf_rolu: 'Sigorta Brokeri', ilerleme_ozeti_ister: false });
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/ilerleme-ozeti`, await o.gir('ds'), { sonrakiAdim: 'Boya hazırlığı.' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().yatSahibine).toBe(true);
    const g = await gonderim(r.json().gonderim);
    expect(g.veri.alicilar).toEqual(['Sigorta', 'Eksper']); expect(g.veri.ekAlicilar).not.toContain(ACENTE_EP);
  });

  it('yetkisiz rol (Teknik Uzman) işaretleyemez; Operasyon Müdürü işaretler, iz kaydı yazılır', async () => {
    const tu = await o.ist('POST', `/api/dosya-tarafi/${S.acente}/ilerleme-ozeti`, await o.gir('tu'), { ister: true });
    expect(tu.statusCode).toBe(403);
    expect((await o.sup.query(`SELECT ilerleme_ozeti_ister FROM dosya_tarafi WHERE kimlik = $1`, [S.acente])).rows[0].ilerleme_ozeti_ister).toBe(false);
    // Yat sahibi satırı işaretlenmez.
    const ys = (await o.sup.query(`SELECT kimlik FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' LIMIT 1`, [S.dosya])).rows[0].kimlik;
    expect((await o.ist('POST', `/api/dosya-tarafi/${ys}/ilerleme-ozeti`, await o.gir('ds'), { ister: true })).statusCode).toBe(409);
    const r = await o.ist('POST', `/api/dosya-tarafi/${S.acente}/ilerleme-ozeti`, await o.gir('oy'), { ister: true });
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ ister: true });
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Acente İlerleme Özeti İsteği İşaretlendi' AND nesne_kimligi = $1 AND aktor_ref = $2`, [S.dosya, o.K.oy])).rows[0].n).toBe(1);
  });

  it('işaretli acente aynı çift teyitte alıcıdır; kart başlığı "Alıcı: Sigorta, Eksper ve Acente"', async () => {
    await o.sup.query("UPDATE belge SET ad = ad || ' (önceki)' WHERE bag_turu = 'Dosya' AND bag_kimligi::text = $1 AND ad LIKE '%RAP006%'", [S.dosya]);
    const ds = await o.gir('ds');
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/ilerleme-ozeti/taslak`, ds)).json()).toMatchObject({ acente: true, yatSahibiIletisimYok: false });
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/ilerleme-ozeti`, ds, { sonrakiAdim: 'Jelkot uygulanıyor.' });
    expect(r.statusCode, r.body).toBe(200);
    const g = await gonderim(r.json().gonderim);
    expect(g).toMatchObject({ alici: SIGORTA_EP }); expect(g.veri).toMatchObject({ ekAlicilar: [EKSPER_EP, ACENTE_EP], alicilar: ['Sigorta', 'Eksper', 'Acente'] });
    expect(await teyitKarti(g.kimlik)).toBeUndefined(); expect((await o.sup.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`sdl-k1:${g.kimlik}`])).rows[0]?.baslik).toBe(`Gönderildi: ${S.dosyaNo} İlerleme Özeti · Alıcı: Sigorta, Eksper ve Acente`);
    expect(await hedefler(g.kimlik)).toEqual([ACENTE_EP, EKSPER_EP, SIGORTA_EP].sort());
  });

  it('sigortalı olmayan dosyada işaretli acente çift teyitli dış gönderimle alır; yat sahibine özet ayrıca gider', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const a = await acenteEkle(d.kimlik);
    expect((await o.ist('POST', `/api/dosya-tarafi/${a}/ilerleme-ozeti`, await o.gir('ds'), { ister: true })).statusCode).toBe(200);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/ilerleme-ozeti`, await o.gir('ds'), { sonrakiAdim: 'Motor bakımı.' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().yatSahibine).toBe(true);
    const g = await gonderim(r.json().gonderim);
    expect(g).toMatchObject({ tur: 'İlerleme Özeti', alici: ACENTE_EP, durum: 'Gönderildi', otomatik: true }); expect(g.veri).toMatchObject({ ekAlicilar: [], alicilar: ['Acente'], aliciSigorta: false });
    expect(g.metin).not.toContain('Hasar Dosya No'); expect(g.metin).not.toContain('Öngörülen teslim tarihi');
    expect(await teyitKarti(g.kimlik)).toBeUndefined(); expect((await o.sup.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`sdl-k1:${g.kimlik}`])).rows[0]?.baslik).toBe(`Gönderildi: ${d.dosyaNo} İlerleme Özeti · Alıcı: Acente`);
    expect(await hedefler(g.kimlik)).toEqual([ACENTE_EP]);
    // İşaret kaldırılınca sonraki özette alıcı değildir; başka dış alıcı da olmadığından gönderim açılmaz.
    expect((await o.ist('POST', `/api/dosya-tarafi/${a}/ilerleme-ozeti`, await o.gir('oy'), { ister: false })).statusCode).toBe(200);
    await o.sup.query("UPDATE belge SET ad = ad || ' (önceki)' WHERE bag_turu = 'Dosya' AND bag_kimligi::text = $1 AND ad LIKE '%RAP006%'", [d.kimlik]);
    const r2 = await o.ist('POST', `/api/dosya/${d.kimlik}/ilerleme-ozeti`, await o.gir('ds'), { sonrakiAdim: 'Test sürüşü.' });
    expect(r2.statusCode, r2.body).toBe(200); expect(r2.json().gonderim).toBeNull();
  });
});

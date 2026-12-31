import { createHmac, generateKeyPairSync } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', sy: 'Bilgi İşlem Uzmanı', btd: 'Ticari İşler Direktörü', bim: 'Bilgi İşlem Uzmanı', gmy: 'Genel Müdür Yardımcısı', skd: 'Strateji ve Paydaş İlişkileri Direktörü', cg: 'CEO' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test132', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

type Cagri = { adres: string; govde: string; basliklar: Record<string, string> };
const getirici = (yanit: (a: string) => { status: number; govde: string }, kayit: Cagri[]) => async (adres: string, s: { headers?: Record<string, string>; body?: string }) => {
  kayit.push({ adres, govde: s.body ?? '', basliklar: s.headers ?? {} }); const y = yanit(adres);
  return { ok: y.status >= 200 && y.status < 300, status: y.status, text: async () => y.govde, json: async () => JSON.parse(y.govde), arrayBuffer: async () => new TextEncoder().encode(y.govde).buffer };
};

describe('Kurulum rehberi yardım satırı (YG-491)', () => {
  it('program soruları portal@ ve kurumsal numarayla (DSH-1); bilgi yoksa satır çıkmaz', async () => {
    await o.sup.query(`DELETE FROM sirket_bilgisi WHERE anahtar IN ('genel_telefon', 'destek_hatti', 'portal_eposta')`);
    expect((await o.s.inject({ method: 'GET', url: '/api/kurulum-rehberi?dil=tr' })).json().yardim).toBeNull();
    await o.sup.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('destek_hatti', '+90 555 111 11 11'), ('genel_telefon', '+90 850 000 00 00'), ('portal_eposta', 'portal@ornek.local')`);
    expect((await o.s.inject({ method: 'GET', url: '/api/kurulum-rehberi?dil=tr' })).json().yardim).toBe('Yardım için: +90 850 000 00 00 / portal@ornek.local.');
    expect((await o.s.inject({ method: 'GET', url: '/api/kurulum-rehberi?dil=en' })).json().yardim).toBe('For help: +90 850 000 00 00 / portal@ornek.local.');
  });
});

describe('SMS operatörü (YG-1006)', () => {
  it('ortam tanımlıysa şablonla gönderir, değilse deneme kutusu kalır; sağlayıcı hatası iletilir', async () => {
    const { httpSmsGondericisi, jsonSablonDoldur } = await import('../src/sms.js');
    expect(httpSmsGondericisi({})).toBeNull();
    expect(jsonSablonDoldur('{"m":"{{metin}}"}', { metin: 'a"b\nc' })).toBe('{"m":"a\\"b\\nc"}');
    const k: Cagri[] = []; const g = httpSmsGondericisi({ SMS_API_ADRESI: 'https://sms.ornek/gonder', SMS_API_ANAHTARI: 'Basic abc', SMS_BASLIK: 'LIMITGLOBAL' }, getirici(() => ({ status: 200, govde: 'ok' }), k) as never)!;
    expect(g.gercekSaglayici).toBe(true);
    await g.gonder('+90 555 000 11 22', 'Kodunuz 123456');
    expect(JSON.parse(k[0]!.govde)).toEqual({ baslik: 'LIMITGLOBAL', telefon: '+905550001122', metin: 'Kodunuz 123456' }); expect(k[0]!.basliklar.authorization).toBe('Basic abc');
    const h = httpSmsGondericisi({ SMS_API_ADRESI: 'https://sms.ornek/gonder', SMS_BASLIK: 'X', SMS_GOVDE_SABLONU: '{"msgheader":"{{baslik}}","messages":[{"msg":"{{metin}}","no":"{{telefon}}"}]}' }, getirici(() => ({ status: 500, govde: 'hata' }), []) as never)!;
    await expect(h.gonder('05550001122', 'x')).rejects.toThrow(/SMS sağlayıcısı 500/);
  });
});

describe('E-posta alan adı ve gönderici adı (YG-1327)', () => {
  it('SPF, DKIM ve DMARC DNS kayıtları denetlenir; gönderici adı ortamdan gelir', async () => {
    const { epostaAlanAdiDenetle, gondericiAdi } = await import('../src/sms.js');
    expect(await epostaAlanAdiDenetle({})).toBeNull(); expect(gondericiAdi({})).toBe('LİMİT GLOBAL MARINE');
    const dns: Record<string, string[][]> = { 'lgm.ornek': [['v=spf1 include:saglayici.ornek -all']], 's1._domainkey.lgm.ornek': [['v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIB']], '_dmarc.lgm.ornek': [['v=DMARC1; p=quarantine']] };
    const c = async (ad: string) => { if (!dns[ad]) throw new Error('ENOTFOUND'); return dns[ad]!; };
    const d = await epostaAlanAdiDenetle({ EPOSTA_ALAN_ADI: 'lgm.ornek', EPOSTA_DKIM_SECICI: 's1', EPOSTA_SPF_ICERIR: 'saglayici.ornek', EPOSTA_GONDERICI_ADI: 'LGM Operasyon' }, c);
    expect(d).toMatchObject({ gonderen: 'operasyon@lgm.ornek', gondericiAdi: 'LGM Operasyon', spf: { var: true, saglayici: true }, dkim: { var: true }, dmarc: { politika: 'quarantine' }, tamam: true });
    expect((await epostaAlanAdiDenetle({ EPOSTA_ALAN_ADI: 'lgm.ornek' }, c))!.tamam).toBe(false); // DKIM seçicisi yok
    const v = (await o.ist('GET', '/api/entegrasyon/saglayicilar', await o.gir('btd'))).json() as { saglayicilar: { ad: string; tanimli: boolean; anahtarlar: string[] }[] };
    expect(v.saglayicilar.map((x) => x.ad)).toContain('Netsantral Karşılama (Custom API)'); expect(JSON.stringify(v)).not.toMatch(/PAROLA=|sk-ant/);
    expect((await o.ist('GET', '/api/entegrasyon/saglayicilar', await o.gir('ds'))).statusCode).toBe(404);
  });
});

describe('Mobil anlık bildirim (YG-508, YG-498)', () => {
  it('Android FCM ve iOS APNs: kilit ekranında sabit metin; geçersiz belirteçte cihaz iptal edilir; bildirim bir kez gider', async () => {
    const { anlikGondericisi, anlikBildirimIsle, KILIT_EKRANI_METNI } = await import('../src/mobil.js');
    expect(anlikGondericisi({})).toBeNull();
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const k: { adres: string; govde: string; basliklar: Record<string, string> }[] = [];
    const tasima = async (adres: string, i: { headers: Record<string, string>; body: string }) => {
      k.push({ adres, govde: i.body, basliklar: i.headers });
      if (adres.includes('oauth2')) return { status: 200, metin: JSON.stringify({ access_token: 'erisim', expires_in: 3600 }) };
      if (adres.includes('belirtec-gecersiz')) return { status: 410, metin: '{"reason":"Unregistered"}' };
      if (adres.includes('fcm') && i.body.includes('android-gecersiz')) return { status: 404, metin: '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}' };
      return { status: 200, metin: '{}' };
    };
    const g = anlikGondericisi({ FCM_PROJE_KIMLIGI: 'lgm-proje', FCM_HIZMET_HESABI: 'bildirim@lgm-proje.iam.gserviceaccount.com', FCM_OZEL_ANAHTAR: rsa.replace(/\n/g, '\\n'), APNS_ANAHTAR_KIMLIGI: 'ABC123', APNS_TAKIM_KIMLIGI: 'TEAM1', APNS_OZEL_ANAHTAR: ec, APNS_KONU: 'com.lgm.yatonet', APNS_ORTAM: 'sandbox' }, tasima)!;
    const ekle = async (platform: string, belirtec: string) => (await o.sup.query(`INSERT INTO mobil_cihaz (kullanici_ref, platform, bildirim_belirteci) VALUES ($1,$2,$3) RETURNING kimlik`, [o.K.ds, platform, belirtec])).rows[0].kimlik as string;
    const a1 = await ekle('Android', 'android-gecerli'); const a2 = await ekle('Android', 'android-gecersiz'); const i1 = await ekle('iOS', 'ios-gecerli'); const i2 = await ekle('iOS', 'belirtec-gecersiz');
    await o.sup.query(`INSERT INTO bildirim (kullanici_ref, baslik, ozet) VALUES ($1, 'Teklif onayınızı bekliyor', 'DS-1 gizli içerik')`, [o.K.ds]);
    expect(await anlikBildirimIsle(o.db, g)).toBe(2);
    const fcm = k.find((x) => x.adres === 'https://fcm.googleapis.com/v1/projects/lgm-proje/messages:send' && x.govde.includes('android-gecerli'))!;
    expect(fcm.basliklar.authorization).toBe('Bearer erisim'); expect(JSON.parse(fcm.govde).message.notification.body).toBe(KILIT_EKRANI_METNI.tr); expect(fcm.govde).not.toContain('gizli');
    const ap = k.find((x) => x.adres === 'https://api.sandbox.push.apple.com/3/device/ios-gecerli')!; expect(ap.basliklar['apns-topic']).toBe('com.lgm.yatonet'); expect(ap.basliklar.authorization).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(k.filter((x) => x.adres.includes('oauth2')).length).toBe(1);
    const d = (await o.sup.query(`SELECT kimlik, durum, iptal_nedeni FROM mobil_cihaz WHERE kimlik = ANY($1)`, [[a1, a2, i1, i2]])).rows;
    expect(d.filter((x) => x.durum === 'İptal').map((x) => x.kimlik).sort()).toEqual([a2, i2].sort());
    expect(await anlikBildirimIsle(o.db, g)).toBe(0);
  });
});

describe('İYS bildirimi (YG-1208, YG-1211, YG-1329)', () => {
  it('ticari ileti onayı ONAY, geri alma RET olarak bildirilir; İYS kaynaklı geri alma geri bildirilmez; bir kez gider', async () => {
    const { iysBildirimIsle, iysTelefon } = await import('../src/hesabim.js');
    expect(iysTelefon('0 555 123 45 67')).toBe('+905551234567'); expect(iysTelefon('212 1')).toBeNull();
    await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = '+905551234567' WHERE kimlik = $1`, [o.K.ds]);
    const ek = async (kanal: string, durum = 'Verildi', geriKanal: string | null = null) => o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu, onay_adimi, durum, geri_alma_zamani, geri_alma_kanali) VALUES ($1,'Ticari elektronik ileti onayı',$2,'Profil','R00','Profil',$3,$4,$5)`, [o.K.ds, kanal, durum, durum === 'Verildi' ? null : new Date(), geriKanal]);
    await ek('SMS'); await ek('E-posta'); await ek('WhatsApp', 'Geri Alındı', 'İYS');
    const E = { IYS_KULLANICI: 'k', IYS_PAROLA: 'p', IYS_KODU: '600000', IYS_MARKA_KODU: '600001', IYS_API_ADRESI: 'https://iys.ornek' };
    expect(await iysBildirimIsle(o.db, {})).toEqual({ gonderilen: 0, atlanan: 0, hata: 0 });
    const k: Cagri[] = []; const getir = getirici((a) => (a.endsWith('/oauth2/token') ? { status: 200, govde: '{"access_token":"j"}' } : { status: 200, govde: '{}' }), k);
    expect(await iysBildirimIsle(o.db, E, getir as never)).toEqual({ gonderilen: 2, atlanan: 1, hata: 0 });
    const r = k.filter((x) => x.adres === 'https://iys.ornek/sps/600000/brands/600001/consents').map((x) => JSON.parse(x.govde));
    expect(r.map((x) => [x.type, x.status, x.recipient]).sort()).toEqual([['EPOSTA', 'ONAY', expect.stringContaining('@')], ['MESAJ', 'ONAY', '+905551234567']].sort());
    expect(k.find((x) => x.adres.includes('consents'))!.basliklar.authorization).toBe('Bearer j');
    expect(await iysBildirimIsle(o.db, E, getir as never)).toEqual({ gonderilen: 0, atlanan: 0, hata: 0 });
    await o.sup.query(`UPDATE acik_riza SET durum = 'Geri Alındı', geri_alma_zamani = now() + interval '1 second', geri_alma_kanali = 'YATONET 360 profili' WHERE ilgili_kisi_ref = $1 AND kanal = 'SMS'`, [o.K.ds]);
    k.length = 0; expect((await iysBildirimIsle(o.db, E, getir as never)).gonderilen).toBe(1);
    expect(JSON.parse(k.find((x) => x.adres.includes('consents'))!.govde)).toMatchObject({ type: 'MESAJ', status: 'RET', source: 'HS_WEB', recipientType: 'BIREYSEL' });
  });
});

describe('Piyasa bilgi kuru ve toplantı bağlantısı (YG-1324, YG-588)', () => {
  it('piyasa kuru ayrı servisten alınır ve hesaplarda kullanılmaz; toplantıya görüntülü görüşme bağlantısı kendiliğinden eklenir', async () => {
    const { piyasaKurIsle, yolDegeri } = await import('../src/doviz.js');
    expect(yolDegeri({ a: { b: '38,5' } }, 'a.b')).toBe(38.5);
    expect(await piyasaKurIsle(o.db, {})).toBe(0);
    const getir = async () => ({ ok: true, json: async () => ({ veri: { EURTRY: 48.1234, USDTRY: '41,2' } }) });
    expect(await piyasaKurIsle(o.db, { PIYASA_KUR_ADRESI: 'https://kur.ornek/son', PIYASA_KUR_ALANLARI: 'EUR=veri.EURTRY;USD=veri.USDTRY;GBP=veri.GBPTRY' }, getir as never)).toBe(2);
    const p = (await o.ist('GET', '/api/piyasa-kurlari', await o.gir('ds'))).json() as { pb: string; kur: number; kaynak: string }[];
    expect(p.map((x) => [x.pb, x.kur, x.kaynak])).toEqual([['EUR', 48.1234, 'kur.ornek'], ['USD', 41.2, 'kur.ornek']]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM doviz_kuru WHERE kaynak <> 'TCMB' AND kaynak <> 'Elle'`)).rows[0].n).toBe(0);
    const { gorusmeBaglantisiUret } = await import('../src/toplanti.js');
    expect(gorusmeBaglantisiUret({})).toBeNull(); expect(gorusmeBaglantisiUret({ TOPLANTI_ADRESI: 'http://acik.ornek' })).toBeNull();
    const b1 = gorusmeBaglantisiUret({ TOPLANTI_ADRESI: 'https://toplanti.lgm.ornek/' })!; expect(b1).toMatch(/^https:\/\/toplanti\.lgm\.ornek\/LGM-[\w-]{16}$/); expect(gorusmeBaglantisiUret({ TOPLANTI_ADRESI: 'https://toplanti.lgm.ornek' })).not.toBe(b1);
  });
});

describe('Bulut santral (YG-1509, YG-1510, YG-1665, YG-263, YG-1686)', () => {
  let sunucu: Server; const gelen: { yol: string; govde: string; yetki?: string }[] = [];
  beforeAll(async () => {
    sunucu = createServer((i, y) => { let g = ''; i.on('data', (d) => { g += d; }); i.on('end', () => { gelen.push({ yol: i.url ?? '', govde: g, yetki: i.headers.authorization }); y.writeHead(200, { 'content-type': 'application/json' }); y.end('{"tamam":true}'); }); });
    await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', () => r()));
    const p = (sunucu.address() as { port: number }).port;
    Object.assign(process.env, { SANTRAL_WEBHOOK_SIRRI: 'santral-sirri', SANTRAL_ARAMA_ADRESI: `http://127.0.0.1:${p}/ara`, SANTRAL_DURDUR_ADRESI: `http://127.0.0.1:${p}/durdur`, SANTRAL_ANAHTARI: 'Bearer s' });
  });
  afterAll(() => { for (const k of ['SANTRAL_WEBHOOK_SIRRI', 'SANTRAL_ARAMA_ADRESI', 'SANTRAL_DURDUR_ADRESI', 'SANTRAL_ANAHTARI']) delete process.env[k]; sunucu.close(); });
  const webhook = (g: object, sir = 'santral-sirri') => { const ham = JSON.stringify(g); return o.s.inject({ method: 'POST', url: '/api/webhook/santral', headers: { 'content-type': 'application/json', 'x-santral-imza': createHmac('sha256', sir).update(ham).digest('hex') }, payload: ham }); };

  it('gelen aramada anons ve kayıt; firma ve sigorta numarasında kayıt yok; kayıt tek eşleşen dosyaya Görüşme Ses Kaydı olarak bağlanır; acil çağrı numarası alınır', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`UPDATE dosya_tarafi SET telefon = '+905441112233' WHERE dosya_ref = $1 AND taraf_rolu <> 'Sigorta Şirketi'`, [d.kimlik]);
    await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kurumsal_telefon) VALUES ('SNT-1', 'Santral Deneme Firma', 'Çözüm Ortağı', '0 232 444 55 66') ON CONFLICT DO NOTHING`).catch(async () => o.sup.query(`UPDATE kurulus SET kurumsal_telefon = '0 232 444 55 66' WHERE kimlik = (SELECT kimlik FROM kurulus LIMIT 1)`));
    expect((await webhook({ olay: 'Başladı', cagriKimligi: 'c-0', yon: 'Gelen', numara: '+905441112233' }, 'yanlis')).statusCode).toBe(401);
    const r = await webhook({ olay: 'Başladı', cagriKimligi: 'c-1', yon: 'Gelen', numara: '+90 544 111 22 33', dahili: '201' });
    expect(r.json()).toMatchObject({ kayit: true, anons: true, anonsMetni: 'Hizmet kalitesi ve işlemlerinizin kaydı amacıyla görüşmemiz kayıt altına alınmaktadır.', dilMenusu: { metin: 'For English, please press 9.', tus: '9' }, anonsMetniEn: 'This call is being recorded for service quality purposes and to keep a record of your transactions.' }); // onaylı BLD-86 (en)
    expect((await webhook({ olay: 'Başladı', cagriKimligi: 'c-2', yon: 'Gelen', numara: '02324445566' })).json()).toMatchObject({ kayit: false, anons: false, anonsMetni: null, anonsMetniEn: null, karsilama: { tr: "LİMİT GLOBAL MARINE'e hoş geldiniz." } });
    const son = (await o.ist('GET', '/api/santral/son-gelen-aramalar', await o.gir('ds'))).json() as { numara: string; dosya_no: string | null }[];
    expect(son.find((x) => x.numara === '+905441112233')!.dosya_no).toBe(d.dosyaNo);
    const { kaydiBagla } = await import('../src/santral.js');
    await o.sup.query(`UPDATE santral_cagri SET bitis = now(), kayit_adresi = 'https://santral.ornek/kayit/c-1.mp3' WHERE cagri_kimligi = 'c-1'`);
    const cid = (await o.sup.query(`SELECT kimlik FROM santral_cagri WHERE cagri_kimligi = 'c-1'`)).rows[0].kimlik;
    const sk = await kaydiBagla(o.db, cid, getirici(() => ({ status: 200, govde: 'ID3-ses' }), []) as never);
    const s = (await o.sup.query(`SELECT s.dosya_ref, s.yon, s.anons_yapildi, b.belge_turu, b.bag_kimligi FROM gorusme_ses_kaydi s JOIN belge b ON b.kimlik = s.kayit_dosyasi_ref WHERE s.kimlik = $1`, [sk])).rows[0];
    expect(s).toMatchObject({ dosya_ref: d.kimlik, yon: 'Gelen', anons_yapildi: true, belge_turu: 'Görüşme Ses Kaydı', bag_kimligi: d.kimlik });
    expect(await kaydiBagla(o.db, cid)).toBeNull(); // bir kez bağlanır
    expect((await o.sup.query(`SELECT kayit_alinir, istisna_nedeni FROM santral_cagri WHERE cagri_kimligi = 'c-2'`)).rows[0]).toEqual({ kayit_alinir: false, istisna_nedeni: 'Firma Numarası' });
  });

  it('dosyadaki kişi dahiliden aranır, olay referansla eşleşir; itirazda kayıt santralde durdurulur; dahiliyi Bilgi İşlem tanımlar', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const t = (await o.sup.query(`UPDATE dosya_tarafi SET telefon = '+905447778899' WHERE kimlik = (SELECT kimlik FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif AND taraf_rolu <> 'Sigorta Şirketi' LIMIT 1) RETURNING kimlik`, [d.kimlik])).rows[0].kimlik;
    const ds = await o.gir('ds'); const sy = await o.gir('sy');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/santral-cagri`, ds, { taraf: t })).statusCode).toBe(409); // dahili tanımsız
    expect((await o.ist('POST', '/api/santral/dahili', ds, { kullanici: o.K.ds, dahili: '201' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/santral/dahili', sy, { kullanici: o.K.ds, dahili: '201' })).statusCode).toBe(200);
    const a = await o.ist('POST', `/api/dosya/${d.kimlik}/santral-cagri`, ds, { taraf: t }); expect(a.statusCode, a.body).toBe(200);
    const istek = gelen.find((x) => x.yol === '/ara')!; expect(JSON.parse(istek.govde)).toEqual({ dahili: '201', numara: '+905447778899', referans: a.json().kimlik, kayit: 'evet' }); expect(istek.yetki).toBe('Bearer s');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/santral-cagri`, await o.gir('bim'), { taraf: t })).statusCode).toBe(404); // dosyaya erişimi yok
    expect((await webhook({ olay: 'Başladı', cagriKimligi: 'c-9', yon: 'Giden', numara: '+905447778899', referans: a.json().kimlik })).json()).toMatchObject({ kayit: true, anons: false, anonsMetni: null });
    const g = (await o.ist('GET', '/api/santral/gorusmelerim', ds)).json() as { kimlik: string; dosya_no: string }[]; expect(g[0]!.dosya_no).toBe(d.dosyaNo);
    expect((await o.ist('POST', `/api/santral/cagri/${a.json().kimlik}/kaydi-durdur`, await o.gir('opm'), {})).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/santral/cagri/${a.json().kimlik}/kaydi-durdur`, ds, {})).json().durum).toBe('Kayıt durduruldu (itiraz)');
    expect(JSON.parse(gelen.find((x) => x.yol === '/durdur')!.govde)).toEqual({ cagriKimligi: 'c-9' });
    expect((await o.ist('POST', `/api/santral/cagri/${a.json().kimlik}/kaydi-durdur`, ds, {})).statusCode).toBe(409);
    await webhook({ olay: 'Bitti', cagriKimligi: 'c-9', sureSn: 95 });
    expect((await o.sup.query(`SELECT sure_sn, kayit_durduruldu, durduran_ref FROM santral_cagri WHERE kimlik = $1`, [a.json().kimlik])).rows[0]).toEqual({ sure_sn: 95, kayit_durduruldu: true, durduran_ref: o.K.ds });
  });
});

describe('WhatsApp şablonları Meta incelemesi ve hassas içerik süzgeci (YG-571)', () => {
  it('gövde onaylı metinden üretilir; yasak değişkenli metin reddedilir; Meta gönderimi ve sonucu izlenir; parametre ters eşleştirmeyle çıkar ve süzülür', async () => {
    const W = await import('../src/whatsapp_gonderici.js');
    expect(W.metaGovdesi('LGM: [Dosya No] dosyanız: [bağlantı].')).toEqual({ govde: 'LGM: {{1}} dosyanız: {{2}}.', parametreler: ['Dosya No', 'bağlantı'] });
    expect(W.parametreCikar('LGM: [Dosya No] dosyanız: [bağlantı].', 'LGM: D-2026-1 dosyanız: https://a.b/c.')).toEqual(['D-2026-1', 'https://a.b/c']);
    expect(W.parametreCikar('LGM: [Dosya No] dosyanız.', 'Başka metin')).toBeNull();
    expect(W.whatsappDegeri('ali@ornek.com 05551234567 1.250,00 EUR kod 123456 tamam', 'tr')).toBe('kod tamam');
    expect(W.whatsappDegeri('Kıçta korozyon tespit edildi', 'tr')).toBe("ayrıntılar YATONET 360'ta");
    const bim = await o.gir('bim');
    const a = (await o.ist('GET', '/api/whatsapp-sablonu-adaylari', bim)).json() as { kod: string; dil: string; uygun: boolean; govde: string }[];
    expect(a.find((x) => x.kod === 'BLD-25' && x.dil === 'tr')).toMatchObject({ uygun: true, govde: expect.stringContaining('{{1}}') });
    const r = await o.ist('POST', '/api/whatsapp-sablonu', bim, { bldKodu: 'BLD-25', dil: 'tr', gerekce: 'Onaylı metinden' }); expect(r.statusCode, r.body).toBe(200);
    const s = (await o.sup.query(`SELECT meta_adi, govde, meta_inceleme, parametreler FROM whatsapp_sablonu WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(s).toMatchObject({ meta_adi: 'lgm_bld_25_tr', meta_inceleme: 'Gönderilmedi', parametreler: ['Dosya No', 'bağlantı'] });
    await o.sup.query(`UPDATE whatsapp_sablonu SET durum = 'Onaylandı' WHERE kimlik = $1`, [r.json().kimlik]);
    const k: Cagri[] = []; let durum = 'PENDING';
    const getir = async (adres: string, s2: { body?: string; headers?: Record<string, string> }) => { k.push({ adres, govde: s2.body ?? '', basliklar: s2.headers ?? {} });
      const j = adres.includes('?fields=') ? { data: [{ name: 'lgm_bld_25_tr', language: 'tr', status: durum }] } : { id: 'meta-1', status: 'PENDING' };
      return { ok: true, status: 200, json: async () => j } as unknown as Response; };
    const E = { WHATSAPP_ISLETME_HESABI_KIMLIGI: 'waba1', WHATSAPP_ERISIM_JETONU: 'j' };
    expect(await W.metaSablonIsle(o.db, E, getir as never)).toEqual({ gonderilen: 1, sonuclanan: 0 });
    const g = JSON.parse(k[0]!.govde); expect(g).toMatchObject({ name: 'lgm_bld_25_tr', language: 'tr', category: 'UTILITY' }); expect(g.components[0].example.body_text[0]).toHaveLength(2);
    expect(await W.sablonSec(o.db, 'BLD-25', 'tr')).toBeNull(); // Meta incelemesindeyken kullanılmaz
    durum = 'APPROVED'; expect((await W.metaSablonIsle(o.db, E, getir as never)).sonuclanan).toBe(1);
    expect((await W.sablonSec(o.db, 'BLD-25', 'tr'))!.meta_adi).toBe('lgm_bld_25_tr');
  });
});

describe('Ön izleme, virüs tarayıcısı, nesne depolama ve silinemez yedek (YG-602, YG-1270, YG-1274)', () => {
  it('S3 imzalı istek, nesne kilidi başlıkları; ClamAV INSTREAM sonucu; bağlantısız tarayıcı temiz saymaz', async () => {
    const { nesneDeposu, clamavTarayicisi } = await import('../src/nesne_depo.js');
    expect(nesneDeposu({})).toBeNull(); expect(clamavTarayicisi({})).toBeNull();
    const k: { adres: string; s: { method: string; headers: Record<string, string>; signal?: AbortSignal } }[] = [];
    const nd = nesneDeposu({ NESNE_DEPO_ADRESI: 'https://depo.ornek', NESNE_DEPO_BOLGE: 'tr-ist', NESNE_DEPO_ERISIM_ANAHTARI: 'AK', NESNE_DEPO_GIZLI_ANAHTAR: 'GK' }, (async (adres: string, s: { method: string; headers: Record<string, string>; signal?: AbortSignal }) => { k.push({ adres, s }); return { status: 200, text: async () => '', arrayBuffer: async () => new TextEncoder().encode('veri').buffer }; }) as never)!;
    await nd.koy('yedek', 'yatonet360/gece.yed', Buffer.from('sifreli'), new Date('2027-01-10T00:00:00Z'));
    expect(k[0]!.adres).toBe('https://depo.ornek/yedek/yatonet360/gece.yed');
    expect(k[0]!.s.signal).toBeInstanceOf(AbortSignal); // DNT-111: depo isteği zaman aşımıyla gider
    expect(k[0]!.s.headers).toMatchObject({ 'x-amz-object-lock-mode': 'COMPLIANCE', 'x-amz-object-lock-retain-until-date': '2027-01-10T00:00:00Z' });
    expect(k[0]!.s.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/tr-ist\/s3\/aws4_request, SignedHeaders=content-md5;content-type;host;x-amz-content-sha256;x-amz-date;x-amz-object-lock-mode;x-amz-object-lock-retain-until-date, Signature=[0-9a-f]{64}$/);
    expect((await nd.al('belge', 'ab/cd/x'))!.toString()).toBe('veri');
    const sunucu = createServer(() => {}); const net = await import('node:net');
    const clam = net.createServer((s) => { let b = Buffer.alloc(0); s.on('data', (d) => { b = Buffer.concat([b, d]); if (b.subarray(-4).equals(Buffer.alloc(4))) s.end(b.includes(Buffer.from('X5O!P%@AP')) ? 'stream: Eicar-Signature FOUND\0' : 'stream: OK\0'); }); });
    await new Promise<void>((r) => clam.listen(0, '127.0.0.1', () => r())); sunucu.close();
    const t = clamavTarayicisi({ CLAMAV_ADRESI: `127.0.0.1:${(clam.address() as { port: number }).port}` })!;
    const { writeFileSync, mkdtempSync } = await import('node:fs'); const { join } = await import('node:path'); const { tmpdir } = await import('node:os');
    const d = mkdtempSync(join(tmpdir(), 'clam-')); writeFileSync(join(d, 'temiz.txt'), 'merhaba'); writeFileSync(join(d, 'kirli.txt'), 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR');
    expect(await t.temizMi(join(d, 'temiz.txt'))).toBe(true); expect(await t.temizMi(join(d, 'kirli.txt'))).toBe(false);
    clam.close(); expect(await clamavTarayicisi({ CLAMAV_ADRESI: '127.0.0.1:19' })!.temizMi(join(d, 'temiz.txt'))).toBe(false);
  });
  it('belge ön izlemesi özgünden akar, bütünlük değerini bildirir; desteklenmeyen tür 415', async () => {
    const dz = await o.dosyaAc(); await o.ekipKur(dz.kimlik); const ds = await o.gir('ds');
    const { Depo } = await import('../src/depo.js'); const { Readable } = await import('node:stream'); const depo = new Depo();
    const ek = async (ad: string, uz: string, icerik: Buffer) => { const al = await depo.al(Readable.from(icerik), 1000); const an = depo.yerlestir(al.yol, al.ozet);
      const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'Diğer','Kurumsal','Dosya',$2,'Sistem',current_date,$3) RETURNING kimlik`, [ad, dz.kimlik, o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum, onay_zamani) VALUES ($1,1,$2,$3,$4,$5,$6,'Sistem',$7,'Yürürlükte',now())`, [be, `${ad}.${uz}`, uz, al.boyut, al.ozet, an, o.K.ds]); return { be, ozet: al.ozet }; };
    const p = await ek('rapor', 'pdf', Buffer.from('%PDF-1.4 deneme')); const z = await ek('cizim', 'dwg', Buffer.from('AC1027'));
    const r = await o.ist('GET', `/api/belge/${p.be}/surum/1/onizleme`, ds);
    expect([r.statusCode, r.headers['content-type'], r.headers['x-yatonet-ozet'], String(r.headers['content-disposition']).startsWith('inline')]).toEqual([200, 'application/pdf', p.ozet, true]);
    expect(r.rawPayload.toString()).toBe('%PDF-1.4 deneme');
    expect((await o.ist('GET', `/api/belge/${z.be}/surum/1/onizleme`, ds)).statusCode).toBe(415);
    expect((await o.ist('GET', `/api/belge/${p.be}/surum/1/onizleme`, await o.gir('bim'))).statusCode).toBe(404);
  });
});

describe('Duyuru şeridi, pazarlama iletisi ve kesinti kaydı (YG-1542, YG-559, YG-484, YG-1283)', () => {
  it('Direktör şerit talep eder, GMY onaylar veya iade eder, BT yayımlar ve kaldırır', async () => {
    const btd = await o.gir('btd'); const gmy = await o.gir('gmy');
    expect((await o.ist('POST', '/api/duyuru-seridi', await o.gir('ds'), { tur: 'Bayram', metinTr: 'Bayram tatili', baslangic: '2027-03-19T06:00:00Z' })).statusCode).toBe(404);
    const t = await o.ist('POST', '/api/duyuru-seridi', btd, { tur: 'Bayram', metinTr: 'Bayram süresince 7/24 Destek Hattımız açıktır.', baslangic: '2027-03-19T06:00:00Z', bitis: '2027-03-22T21:00:00Z' }); expect(t.statusCode, t.body).toBe(200);
    { const m = await o.ist('POST', '/api/duyuru-seridi', btd, { tur: 'Mevzuat Değişikliği Bilgilendirmesi', metinTr: 'Mevzuat değişikliği bilgilendirmesi.', baslangic: '2027-04-01T06:00:00Z' }); expect(m.statusCode, m.body).toBe(200); } // CEO 11.12.2026 ŞRT: yeni tür veri tabanı kuralından geçer
    { // SRT-D: Diğer türde tür adı zorunlu (3–60); kart başlığı ve liste "Diğer: <ad>".
      const D = (turDiger?: string) => o.ist('POST', '/api/duyuru-seridi', btd, { tur: 'Diğer', turDiger, metinTr: 'Marina etkinliği duyurusu.', baslangic: '2027-05-01T06:00:00Z' });
      const d0 = await D(); expect(d0.statusCode).toBe(400); expect(d0.json().eksik).toEqual(['Diğer Tür']); expect((await D('ab')).statusCode).toBe(400);
      const d1 = await D('Regata'); expect(d1.statusCode, d1.body).toBe(200);
      expect((await o.kart('Duyuru Şeridi', d1.json().kimlik)).baslik).toBe('Web Sitesi Duyuru Şeridi Onayı · Diğer: Regata');
      expect((await o.ist('GET', '/api/duyuru-seritleri', btd)).json().seritler.find((x: { kimlik: string }) => x.kimlik === d1.json().kimlik).tur_diger).toBe('Regata');
      const d2 = await o.ist('POST', '/api/duyuru-seridi', btd, { tur: 'Bayram', turDiger: 'Yok sayılır', metinTr: 'Bayram duyurusu metni.', baslangic: '2027-05-01T06:00:00Z' }); expect(d2.statusCode).toBe(200);
      expect((await o.sup.query(`SELECT tur_diger FROM duyuru_seridi WHERE kimlik = $1`, [d2.json().kimlik])).rows[0].tur_diger).toBeNull(); }
    const id = t.json().kimlik; expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Duyuru Şeridi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount).toBe(1);
    { // ONB-1: onay bekleyen kaydın bekleyen makamı (rol ve tek sahibi); yalnız LGM iç rolleri.
      const bm = await o.ist('GET', `/api/is/bekleyen-makam?nesne=${id},yanlis`, btd); expect(bm.statusCode, bm.body).toBe(200);
      const ad = (await o.sup.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.gmy])).rows[0].ad_soyad;
      expect(bm.json()).toMatchObject({ [id]: `Genel Müdür Yardımcısı (${ad})` }); }
    expect((await o.ist('POST', `/api/duyuru-seridi/${id}/yayin`, btd, { islem: 'Yayımlandı' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/duyuru-seridi/${id}/karar`, gmy, { onay: false })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/duyuru-seridi/${id}/karar`, gmy, { onay: true })).json().durum).toBe('Onaylandı');
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Duyuru Şeridi Yayımı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount).toBe(1);
    expect((await o.ist('POST', `/api/duyuru-seridi/${id}/yayin`, btd, { islem: 'Yayımlandı' })).json().durum).toBe('Yayında');
    expect((await o.ist('POST', `/api/duyuru-seridi/${id}/yayin`, btd, { islem: 'Kaldırıldı' })).json().durum).toBe('Kaldırıldı');
    expect((await o.sup.query(`SELECT yayinlayan_ref, kaldiran_ref FROM duyuru_seridi WHERE kimlik = $1`, [id])).rows[0]).toEqual({ yayinlayan_ref: o.K.btd, kaldiran_ref: o.K.btd });
  });
  it('pazarlama iletisi CEO onayından sonra yalnız kanalda onayı olana gider, onaysız engellenir, her iletide ret bağlantısı vardır', async () => {
    const r1 = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE kullanici_grubu LIKE 'Bireysel%' AND hesap_durumu = 'Aktif' LIMIT 2`)).rows.map((x) => x.kimlik as string);
    while (r1.length < 2) { const n = r1.length + 1; r1.push((await o.sup.query(`INSERT INTO kullanici_hesabi (kimlik, kullanici_adi, ad_soyad, e_posta, cep_telefonu, kullanici_grubu, hesap_turu, hesap_durumu, dogrulama_yontemi) SELECT 'bry-' || $1, 'bry' || $1, 'Bireysel ' || $1, 'bry' || $1 || '@ornek.com', '+90532111220' || $1, 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'Müşteri/Kurum', 'Aktif', dogrulama_yontemi FROM kullanici_hesabi WHERE kimlik = $2 RETURNING kimlik`, [String(n), o.K.ds])).rows[0].kimlik); }
    await o.sup.query(`UPDATE kullanici_hesabi SET e_posta = 'onayli@ornek.com' WHERE kimlik = $1`, [r1[0]]);
    await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu, onay_adimi) VALUES ($1,'Ticari elektronik ileti onayı','E-posta','Profil','R00','Profil')`, [r1[0]]);
    const skd = await o.gir('skd');
    const p = await o.ist('POST', '/api/pazarlama-iletisi', skd, { konu: 'Sezon bakımı', metinTr: 'Sezon öncesi bakım dönemimiz başladı.', kanallar: ['E-posta'] }); expect(p.statusCode, p.body).toBe(200);
    expect((await o.ist('POST', `/api/pazarlama-iletisi/${p.json().kimlik}/gonder`, skd, {})).statusCode).toBe(409);
    const kart = await o.kart('Pazarlama İletisi', p.json().kimlik);
    expect((await o.ist('GET', `/api/is/bekleyen-makam?nesne=${p.json().kimlik}`, skd)).json()[p.json().kimlik]).toMatch(/^CEO/); // ONB-1: onay kartında zincirin sıradaki makamı
    expect((await o.karar(kart.kimlik, 'cg', 'Onayla')).statusCode).toBe(200);
    const gr = await o.ist('POST', `/api/pazarlama-iletisi/${p.json().kimlik}/gonder`, skd, {}); expect(gr.statusCode, gr.body).toBe(200); const g = gr.json(); expect(g.kuyruk).toBe(1); expect(g.engel).toBeGreaterThanOrEqual(1);
    const kayit = (await o.sup.query(`SELECT kisi_ref, sonuc FROM pazarlama_gonderimi WHERE ileti_ref = $1`, [p.json().kimlik])).rows;
    expect(kayit.find((x) => x.kisi_ref === r1[0])!.sonuc).toBe('Kuyruğa Alındı'); expect(kayit.find((x) => x.kisi_ref === r1[1])!.sonuc).toBe('Engellendi');
    const m = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1`, [`pazarlama:${p.json().kimlik}:${r1[0]}:E-posta`])).rows[0].metin as string;
    expect(m).toMatch(/\/api\/iletisim\/ret\?k=.+&m=E-posta&i=[0-9a-f]{32}/);
  });
  it('kesinti döneminde yapılan iş dosyaya gerçek zamanıyla işlenir; BT nöbetçisine kesintide uyarı gider', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesinti-kaydi`, ds, { tur: 'Telefon Görüşmesi', gercekZaman: new Date(Date.now() + 3_600_000).toISOString(), aciklama: 'Gelecek' })).statusCode).toBe(400);
    const z = new Date(Date.now() - 3 * 3_600_000).toISOString();
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesinti-kaydi`, ds, { tur: 'Telefon Görüşmesi', gercekZaman: z, aciklama: 'Yat sahibiyle teslim saati konuşuldu' })).body).toContain('kimlik');
    const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/kesinti-kayitlari`, ds)).json().kayitlar as { gercek_zaman: string; giris_zamani: string }[];
    expect(new Date(l[0]!.gercek_zaman).toISOString()).toBe(z); expect(new Date(l[0]!.giris_zamani).getTime()).toBeGreaterThan(new Date(z).getTime());
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/kesinti-kayitlari`, await o.gir('bim'))).statusCode).toBe(404);
    { const cz = (await o.sup.query(`INSERT INTO nobet_cizelgesi (donem, durum, hazirlayan_ref) VALUES (to_char(now(), 'YYYY-MM'), 'Yürürlükte', $1) RETURNING kimlik`, [o.K.sy])).rows[0].kimlik; // DNT-23: önceki ekleme yanlış tabloya yapılıyordu
      await o.sup.query(`INSERT INTO nobet_vardiyasi (cizelge_ref, katman, kullanici_ref, baslangic, bitis) VALUES ($1,'BT',$2,now() - interval '1 hour',now() + interval '1 hour')`, [cz, o.K.sy]); }
    const { nobetci } = await import('../src/acil.js'); const bt = await nobetci(o.db, 'BT');
    await o.sup.query(`INSERT INTO olay_kaydi (olay_turu, ozet, durum, acan_ref) VALUES ('BT Kesintisi veya Veri İhlali', 'Uygulama erişilemiyor', 'Açık', $1)`, [o.K.sy]);
    const { olayIsle } = await import('../src/guvenlik.js'); await olayIsle(o.db);
    expect(bt).toBe(o.K.sy); expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE 'bt-nobetci:%'`, [bt])).rowCount).toBe(1);
  });
});

describe('NetGSM: SMS v3, OTP, teslim raporu, İYS ve Netsantral karşılama (V-1298)', () => {
  it('jeton alınır ve 401de yenilenir; SMS v3 Türkçe gider, iş kimliği döner; doğrulama kodu OTP servisinden gider', async () => {
    const { netgsmSmsGondericisi, netgsmAlici } = await import('../src/sms.js');
    expect(netgsmAlici('0555 123 45 67')).toBe('+905551234567'); expect(netgsmAlici('905551234567')).toBe('+905551234567');
    expect(netgsmSmsGondericisi({ NETGSM_KULLANICI: 'u', NETGSM_SIFRE: 'p', SMS_BASLIK: 'X' })).toBeNull(); // NGS-1: SMS v3 yalnız API anahtarıyla
    const k: Cagri[] = []; let red401 = true; let jeton = 0;
    const getir = async (adres: string, s: { headers?: Record<string, string>; body?: string }) => {
      k.push({ adres, govde: s.body ?? '', basliklar: s.headers ?? {} });
      if (adres.endsWith('/auth/v3/token/refresh')) { jeton++; return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: `j${jeton}`, refresh_token: 'anahtar-test', expires_in: 86400 }) }; }
      if (red401 && s.headers?.authorization === 'Bearer j1') { red401 = false; return { ok: false, status: 401, text: async () => '{"code":"UNAUTHENTICATED"}' }; }
      if (adres.endsWith('/sms/v3/send/otp')) return { ok: true, status: 202, text: async () => '{"jobId":"otp-1"}' };
      return { ok: true, status: 202, text: async () => '{"jobId":"job-1","status":"QUEUED","accepted":1,"rejected":0}' };
    };
    const g = netgsmSmsGondericisi({ NETGSM_API_ANAHTARI: 'anahtar-test', SMS_BASLIK: 'LIMITGLOBAL', NETGSM_API_ADRESI: 'https://netgsm.ornek' }, getir as never)!;
    expect(await g.gonder('05551234567', 'Dosyanız açıldı: ğüş')).toBe('job-1');
    const sms = k.filter((x) => x.adres === 'https://netgsm.ornek/sms/v3/send').at(-1)!;
    expect(JSON.parse(sms.govde)).toEqual({ sender: 'LIMITGLOBAL', messages: [{ text: 'Dosyanız açıldı: ğüş', recipient: '+905551234567' }], encoding: 'TURKISH' }); expect(sms.basliklar.authorization).toBe('Bearer j2');
    expect(JSON.parse(k.find((x) => x.adres.endsWith('/auth/v3/token/refresh'))!.govde)).toEqual({ refresh_token: 'anahtar-test' });
    expect(k.some((x) => x.adres.endsWith('/auth/v3/token'))).toBe(false); // NGS-1: belgede olmayan kullanıcı adı/şifre jeton yolu kullanılmaz
    expect(await g.gonder('+905551234567', 'Doğrulama kodunuz 123456', 'Doğrulama Kodu')).toBe('otp-1');
    expect(JSON.parse(k.find((x) => x.adres.endsWith('/send/otp'))!.govde)).toEqual({ sender: 'LIMITGLOBAL', text: 'Dogrulama kodunuz 123456', recipient: '+905551234567' });
    const h = netgsmSmsGondericisi({ NETGSM_API_ANAHTARI: 'anahtar-red', SMS_BASLIK: 'X', NETGSM_API_ADRESI: 'https://netgsm.ornek' }, (async (adres: string) => adres.includes('/auth/') ? { ok: true, status: 200, text: async () => '{"access_token":"a","expires_in":86400}' } : { ok: true, status: 202, text: async () => '{"jobId":"x","accepted":0,"rejectedItems":[{"reason":"INVALID_RECIPIENT"}]}' }) as never)!;
    await expect(h.gonder('05551234567', 'x')).rejects.toThrow(/INVALID_RECIPIENT/);
  });
  it('teslim raporu kayıtlı başlıkla kabul edilir ve gönderime yazılır', async () => {
    process.env.NETGSM_RAPOR_ANAHTARI = 'rapor-anahtari';
    try {
      await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, durum, saglayici_kimligi, plan_zamani) VALUES ('netgsm-test', 'SMS', '+905551112233', 'K', 'M', 'Gönderildi', 'job-9', now())`);
      const govde = { numbers: [{ jobid: 'job-9', number: '5551112233', status: 1, operator: 10, deliveredDate: '2026-12-04 10:15:00', errorCode: 0 }] };
      expect((await o.s.inject({ method: 'POST', url: '/api/webhook/netgsm-sms-rapor', headers: { 'content-type': 'application/json', 'x-yatonet-rapor': 'yanlis' }, payload: govde })).statusCode).toBe(401);
      expect((await o.s.inject({ method: 'POST', url: '/api/webhook/netgsm-sms-rapor', headers: { 'content-type': 'application/json', 'x-yatonet-rapor': 'rapor-anahtari' }, payload: govde })).json()).toMatchObject({ islenen: 1 });
      expect((await o.sup.query(`SELECT durum FROM gonderim WHERE olay_anahtari = 'netgsm-test'`)).rows[0].durum).toBe('Teslim Edildi');
    } finally { delete process.env.NETGSM_RAPOR_ANAHTARI; }
  });
  it('İYS izinleri NetGSM üzerinden toplu bildirilir; reddedilen kayıt bekler', async () => {
    const { iysBildirimIsle } = await import('../src/hesabim.js');
    await o.sup.query(`UPDATE acik_riza SET iys_bildirim_zamani = greatest(now(), coalesce(geri_alma_zamani, now())) + interval '1 second'`);
    const kisi = (await o.sup.query(`INSERT INTO kullanici_hesabi (kimlik, kullanici_adi, ad_soyad, e_posta, cep_telefonu, kullanici_grubu, hesap_turu, hesap_durumu, dogrulama_yontemi) SELECT 'iys-n', 'iysn', 'İYS N', 'iysn@ornek.com', '+905321112299', 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'Müşteri/Kurum', 'Aktif', dogrulama_yontemi FROM kullanici_hesabi WHERE kimlik = $1 RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    for (const kanal of ['SMS', 'E-posta']) await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu, onay_adimi) VALUES ($1,'Ticari elektronik ileti onayı',$2,'Profil','R00','Profil')`, [kisi, kanal]);
    const k: Cagri[] = [];
    const getir = async (adres: string, s: { headers?: Record<string, string>; body?: string }) => { k.push({ adres, govde: s.body ?? '', basliklar: s.headers ?? {} });
      if (adres.includes('/auth/v3/token')) return { ok: true, status: 200, text: async () => '{"access_token":"t","expires_in":86400}' };
      return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, errorCode: 0, data: { uid: 'u1', erroritem: [{ index: 1, field: 'recipient', message: 'geçersiz' }] } }) }; };
    expect(await iysBildirimIsle(o.db, { NETGSM_API_ANAHTARI: 'iys-anahtar', IYS_MARKA_KODU: '123456', NETGSM_API_ADRESI: 'https://netgsm.ornek' }, getir as never)).toEqual({ gonderilen: 1, atlanan: 0, hata: 1 });
    const g = JSON.parse(k.find((x) => x.adres === 'https://netgsm.ornek/iys/v1/consents')!.govde);
    expect(g).toMatchObject({ brandCode: 123456, path: 'SMSAPI' }); expect(g.permissions.map((x: { type: string; status: string; source: string }) => [x.type, x.status, x.source])).toEqual([['MESAJ', 'ONAY', 'HS_WEB'], ['EPOSTA', 'ONAY', 'HS_WEB']]);
  });
  it('Netsantral Custom API: kayıtlı akışta seçilen dilde anons, firma numarasında kayıtsız akış; anahtarsız istek reddedilir', async () => {
    process.env.NETSANTRAL_IVR_ANAHTARI = 'ivr-anahtari';
    try {
      expect((await o.s.inject({ method: 'GET', url: '/api/webhook/netsantral-ivr?arayan_no=05441112233&arama_id=a1&tus_bilgisi=-1&anahtar=yanlis' })).statusCode).toBe(401);
      expect((await o.s.inject({ method: 'GET', url: '/api/webhook/netsantral-ivr?arayan_no=05447770011&santral_no=8503035463&arama_id=a2&tus_bilgisi=-1&anahtar=ivr-anahtari' })).json()).toMatchObject({ status: 'success', result: '1', data: 'Hizmet kalitesi ve işlemlerinizin kaydı amacıyla görüşmemiz kayıt altına alınmaktadır.' });
      expect((await o.s.inject({ method: 'POST', url: '/api/webhook/netsantral-ivr', headers: { 'content-type': 'application/json' }, payload: { arayan_no: '05447770012', arama_id: 'a3', tus_bilgisi: '9', anahtar: 'ivr-anahtari' } })).json().data).toContain('call is being recorded');
      expect((await o.s.inject({ method: 'GET', url: '/api/webhook/netsantral-ivr?arayan_no=02324445566&arama_id=a4&tus_bilgisi=-1&anahtar=ivr-anahtari' })).json()).toMatchObject({ status: 'success', result: '2', data: '' });
      expect((await o.sup.query(`SELECT numara, kayit_alinir FROM santral_cagri WHERE cagri_kimligi = 'netsantral:a2'`)).rows[0]).toEqual({ numara: '+905447770011', kayit_alinir: true });
    } finally { delete process.env.NETSANTRAL_IVR_ANAHTARI; }
  });
});

describe('Sesli arama, Gelen Talep, kanal seçimi, yazışma ekleri, görüntülü görüşme, kasa ve site formu (V-1300)', () => {
  it('sesli arama: bağlantı tanımsızsa kaydedilir, tanımlıysa santrale gider; aynı olayda bir kez', async () => {
    const { sesliArama } = await import('../src/santral.js');
    await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = '+905321110001' WHERE kimlik = $1`, [o.K.opm]);
    expect(await sesliArama(o.db, { olay: 'deneme-1', kullanicilar: [o.K.opm!], metin: 'Kritik talep' })).toBe(0);
    expect((await o.sup.query(`SELECT sonuc FROM sesli_arama WHERE olay_anahtari = 'deneme-1'`)).rows[0].sonuc).toBe('Bağlantı Tanımsız');
    const k: Cagri[] = []; process.env.SANTRAL_SESLI_ARAMA_ADRESI = 'https://santral.ornek/sesli';
    try {
      expect(await sesliArama(o.db, { olay: 'deneme-2', kullanicilar: [o.K.opm!, o.K.opm!], metin: 'Kritik talep' }, getirici(() => ({ status: 200, govde: '{}' }), k) as never)).toBe(1);
      expect(JSON.parse(k[0]!.govde)).toEqual({ numara: '+905321110001', metin: 'Kritik talep', referans: 'deneme-2' });
      expect(await sesliArama(o.db, { olay: 'deneme-2', kullanicilar: [o.K.opm!], metin: 'x' }, getirici(() => ({ status: 200, govde: '{}' }), k) as never)).toBe(0);
    } finally { delete process.env.SANTRAL_SESLI_ARAMA_ADRESI; }
  });
  it('kayıtsız telefon görüşmesinden Gelen Talep; hasar içerikli talep Operasyona; WhatsApp hasar bildirimine BLD-65, olağanüstü dönemde yat tarafına BLD-60', async () => {
    const { kanaldanGelenTalep } = await import('../src/gelen_talep.js');
    const a = await kanaldanGelenTalep(o.db, { kanal: 'Telefon', telefon: '+905449990001', adSoyad: 'Arayan', mesaj: 'Teknemiz karaya oturdu, hasar var' });
    expect(a).toMatchObject({ konu: 'Yat / hasar / bakım', rol: 'Operasyon Müdürü' });
    expect((await kanaldanGelenTalep(o.db, { kanal: 'Telefon', telefon: '+905449990002', adSoyad: 'Arayan', mesaj: 'Fiyat bilgisi istiyorum' })).konu).toBe('Diğer');
    await webhookSantral({ olay: 'Başladı', cagriKimligi: 'gt-1', yon: 'Gelen', numara: '+905449990003' });
    const cid = (await o.sup.query(`SELECT kimlik FROM santral_cagri WHERE cagri_kimligi = 'gt-1'`)).rows[0].kimlik;
    const r = await o.ist('POST', `/api/santral/cagri/${cid}/gelen-talep`, await o.gir('ds'), { ozet: 'Motor arızası nedeniyle yardım istiyor', hasar: true }); expect(r.statusCode, r.body).toBe(200); expect(r.json().rol).toBe('Operasyon Müdürü');
    await o.sup.query(`INSERT INTO sirket_bilgisi (anahtar, deger, guncelleyen_ref) VALUES ('destek_hatti', '+90 552 446 0 546', $1) ON CONFLICT (anahtar) DO NOTHING`, [o.K.ds]).catch(() => o.sup.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('destek_hatti', '+90 552 446 05 46') ON CONFLICT (anahtar) DO NOTHING`));
    const { gelenIletiIsle } = await import('../src/gelen_ileti.js');
    // Dosya işlem açılmadan önce açılır: açık işlem gönderim satırını kilitlerken ayrı bağlantıdaki dosya açılışı mesai dışında bildirim birleştirmesinde aynı satırı bekler (CI 10.12.2026).
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya_tarafi SET telefon = '+905449990010' WHERE dosya_ref = $1 AND taraf_rolu <> 'Sigorta Şirketi'`, [d.kimlik]);
    const c = await o.db.connect();
    try {
      await c.query('BEGIN');
      const y = await gelenIletiIsle(c, { saglayiciKimligi: `wa-h-${Date.now()}`, gonderen: '905449990009', tur: 'Metin', metin: 'Teknemde hasar var, su alıyor değil ama çarpma oldu', zaman: new Date() }, new Date(), 'https://yatonet.ornek');
      expect(y.yanit).toBe('BLD-65');
      await c.query(`INSERT INTO olaganustu_donem (ilan_eden, sebep, bolge, olay) VALUES ($1, 'Deneme', 'Bodrum', 'Fırtına')`, [o.K.ds]);
      const z = await gelenIletiIsle(c, { saglayiciKimligi: `wa-o-${Date.now()}`, gonderen: '905449990010', tur: 'Metin', metin: 'Durum nedir?', zaman: new Date() }, new Date(), 'https://yatonet.ornek');
      expect(z.yanit).toBe('BLD-60');
      expect((await c.query(`SELECT metin FROM gonderim WHERE kanal = 'WhatsApp' AND hedef = '+905449990010' ORDER BY olusturma_zamani DESC LIMIT 1`)).rows[0].metin).toContain('Bodrum');
    } finally { await c.query('ROLLBACK'); c.release(); }
  });
  const webhookSantral = async (g: object) => { process.env.SANTRAL_WEBHOOK_SIRRI = 'santral-sirri'; try { const ham = JSON.stringify(g); return await o.s.inject({ method: 'POST', url: '/api/webhook/santral', headers: { 'content-type': 'application/json', 'x-santral-imza': createHmac('sha256', 'santral-sirri').update(ham).digest('hex') }, payload: ham }); } finally { delete process.env.SANTRAL_WEBHOOK_SIRRI; } };

  it('WhatsApp hattı tanımlıysa yat tarafına SMS yerine WhatsApp (teslime hazırda ayrıca SMS); portal hesabı varsa portal kaydı', async () => {
    const { yatTarafinaYaz } = await import('../src/ihbar.js');
    const d = await o.dosyaAc(); const t = (await o.sup.query(`SELECT kimlik, telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [d.kimlik])).rows[0];
    await o.sup.query(`UPDATE dosya_tarafi SET telefon = '+905449990020', eposta = 'sahip20@ornek.com', kullanici_ref = $2 WHERE kimlik = $1`, [t.kimlik, o.K.ds]);
    Object.assign(process.env, { WHATSAPP_TELEFON_KIMLIGI: 'tel', WHATSAPP_ERISIM_JETONU: 'jet' });
    try {
      await yatTarafinaYaz(o.db, { olay: 'kanal-1', kod: 'BLD-25', dil: 'tr', konu: `${d.dosyaNo} YATONET 360`, telefon: '+905449990020', eposta: 'sahip20@ornek.com', alanlar: { 'Dosya No': d.dosyaNo, 'File No': d.dosyaNo, 'bağlantı': 'https://y.ornek', link: 'https://y.ornek' } });
      await yatTarafinaYaz(o.db, { olay: 'kanal-2', kod: 'BLD-12', dil: 'tr', konu: `${d.dosyaNo} Teslime Hazır`, telefon: '+905449990020', eposta: 'sahip20@ornek.com', alanlar: { 'Dosya No': d.dosyaNo, 'File No': d.dosyaNo, Yat: 'Deniz', Yacht: 'Deniz', tarih: '10.12.2026', date: '10.12.2026', 'bağlantı': 'https://y.ornek', link: 'https://y.ornek' } });
    } finally { delete process.env.WHATSAPP_TELEFON_KIMLIGI; delete process.env.WHATSAPP_ERISIM_JETONU; }
    const k = async (olay: string) => (await o.sup.query(`SELECT kanal, konu FROM gonderim WHERE olay_anahtari = $1 ORDER BY kanal`, [olay])).rows;
    expect((await k('kanal-1')).map((x) => x.kanal)).toEqual(['E-posta', 'WhatsApp']); expect((await k('kanal-1')).find((x) => x.kanal === 'WhatsApp')!.konu).toBe('BLD-25');
    expect((await k('kanal-2')).map((x) => x.kanal)).toEqual(['E-posta', 'SMS', 'WhatsApp']);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = 'portal:kanal-1' AND kullanici_ref = $1`, [o.K.ds])).rowCount).toBe(1);
  });
  it('yazışmada ek ve konum; dış tarafın e-posta yanıtı aynı yazışmaya düşer; çalıştırılabilir ek reddedilir', async () => {
    const { disKanalYanitiYaz, CALISTIRILABILIR } = await import('../src/dosya_yazisma.js');
    expect(CALISTIRILABILIR.test('kurulum.exe')).toBe(true); expect(CALISTIRILABILIR.test('foto.jpg')).toBe(false);
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const dis = (await o.sup.query(`INSERT INTO kullanici_hesabi (kimlik, kullanici_adi, ad_soyad, e_posta, cep_telefonu, kullanici_grubu, hesap_turu, hesap_durumu, dogrulama_yontemi) SELECT 'yz-dis', 'yzdis', 'Yat Sahibi Y', 'yz@ornek.com', '+905321112200', 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'Müşteri/Kurum', 'Aktif', dogrulama_yontemi FROM kullanici_hesabi WHERE kimlik = $1 RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`UPDATE dosya_tarafi SET kullanici_ref = $2 WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik, dis]);
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Hasar Fotoğrafı','Diğer','Kurumsal','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum, onay_zamani) VALUES ($1,1,'foto.jpg','jpg',1,'x','x','Sistem',$2,'Yürürlükte',now())`, [be, o.K.ds]);
    const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yazisma`, ds, { taraf: dis, ek: be, konum: '36.9,27.4' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yazisma`, ds, { taraf: dis, konum: 'bodrum' })).statusCode).toBe(400);
    const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/yazisma`, ds)).json().mesajlar as { ek_ad: string | null; konum: string | null; kanal: string }[];
    expect(l.at(-1)).toMatchObject({ ek_ad: 'Hasar Fotoğrafı', konum: '36.9,27.4', kanal: 'Program' });
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [dis, `${d.dosyaNo} · Yeni Mesaj`])).rowCount).toBe(1);
    expect(await disKanalYanitiYaz(o.db, { dosya: d.kimlik, kullanici: dis, metin: 'Fotoğrafı aldım, teşekkürler', kanal: 'E-posta' })).toBeTruthy();
    expect((await o.sup.query(`SELECT kanal FROM dosya_yazismasi WHERE dosya_ref = $1 AND NOT lgm`, [d.kimlik])).rows.map((x) => x.kanal)).toEqual(['E-posta']);
    expect(await disKanalYanitiYaz(o.db, { dosya: d.kimlik, kullanici: o.K.btd!, metin: 'x', kanal: 'E-posta' })).toBeNull();
  });
  it('görüntülü görüşme dosyadan başlatılır; adım sayacı dosya ekranında; güvenli kasa ve site formu kökeni', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/goruntulu-gorusme`, ds, { kullanicilar: [o.K.tu] })).statusCode).toBe(409);
    process.env.TOPLANTI_ADRESI = 'https://toplanti.lgm.ornek';
    try {
      const k = (await o.ist('GET', `/api/dosya/${d.kimlik}/goruntulu-katilimcilar`, ds)).json(); expect(k.tanimli).toBe(true);
      const r = await o.ist('POST', `/api/dosya/${d.kimlik}/goruntulu-gorusme`, ds, { kullanicilar: [o.K.tu, o.K.btd] }); expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ katilimci: 1, baglanti: expect.stringMatching(/^https:\/\/toplanti\.lgm\.ornek\/LGM-/) });
      expect((await o.sup.query(`SELECT ozet FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [o.K.tu, `Görüntülü Görüşme: ${d.dosyaNo}`])).rows[0].ozet).toContain(r.json().baglanti);
    } finally { delete process.env.TOPLANTI_ADRESI; }
    expect(Array.isArray((await o.ist('GET', `/api/dosya/${d.kimlik}`, ds)).json().teklifAdimlari)).toBe(true);
    const { kasaYukle } = await import('../src/ayarlar.js');
    expect(await kasaYukle({})).toBeNull();
    let adres = ''; const sonuc = await kasaYukle({ KASA_ADRESI: 'https://kasa.ornek', KASA_BELIRTECI: 'b', KASA_YOLU: 'gizli/yatonet360/uretim' }, (async (a: string, s: { headers: Record<string, string> }) => { adres = a; expect(s.headers['X-Vault-Token']).toBe('b'); return { ok: true, status: 200, json: async () => ({ data: { data: { KASA_DENEME_DEGERI: 'gizli', 'kucuk-harf': 'yok' }, metadata: { version: 7 } } }) }; }) as never);
    expect(adres).toBe('https://kasa.ornek/v1/gizli/data/yatonet360/uretim'); expect(sonuc).toEqual({ adet: 2, surum: 7 }); expect(process.env.KASA_DENEME_DEGERI).toBe('gizli'); delete process.env.KASA_DENEME_DEGERI;
    process.env.SITE_KOKENI = 'https://www.site.ornek';
    try {
      const on = await o.s.inject({ method: 'OPTIONS', url: '/api/iletisim/gelen-talep', headers: { origin: 'https://www.site.ornek', 'access-control-request-method': 'POST' } });
      expect([on.statusCode, on.headers['access-control-allow-origin']]).toEqual([204, 'https://www.site.ornek']);
      const yab = await o.s.inject({ method: 'OPTIONS', url: '/api/iletisim/gelen-talep', headers: { origin: 'https://kotu.ornek' } }); expect(yab.headers['access-control-allow-origin']).toBeUndefined();
      const p = await o.s.inject({ method: 'POST', url: '/api/iletisim/gelen-talep', headers: { origin: 'https://www.site.ornek', 'content-type': 'application/json', 'x-yatonet': '1' }, payload: { konu: 'Yat / hasar / bakım', adSoyad: 'Site Ziyaretçisi', eposta: 'z@ornek.com', mesaj: 'Hasar bildirimi' } });
      expect([p.statusCode, p.headers['access-control-allow-origin']]).toEqual([200, 'https://www.site.ornek']); expect(p.json().talepNo).toMatch(/^GT-/);
    } finally { delete process.env.SITE_KOKENI; }
  });
});

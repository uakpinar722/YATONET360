import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cihazTuru } from '../src/akilli_baglanti.js';
import { aktarilmamisIletiUyar, aktarimSonZamani, gelenIletiIsle, kritikSozcuk, metaIletileri, metaImzaDogrula, telefonNormal, type GelenIleti } from '../src/gelen_ileti.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', mpm: 'Müşteri ve Paydaş Gelişim Uzmanı', hud: 'Hukuk, Risk ve Uyum Direktörü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test128', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

// Salı 10:00 TSİ mesai içi, Salı 22:00 TSİ mesai dışı
const MESAI = new Date('2026-12-01T07:00:00Z'); const GECE = new Date('2026-12-01T19:00:00Z');
let sayac = 0;
const ileti = (gonderen: string, metin: string, zaman = MESAI, x: Partial<GelenIleti> = {}): GelenIleti => ({ saglayiciKimligi: `wamid.T${Date.now()}${sayac++}`, gonderen, tur: 'Metin', metin, zaman, ...x });
const isle = async (g: GelenIleti, simdi = g.zaman) => {
  const c = await o.db.connect();
  try { await c.query('BEGIN'); const r = await gelenIletiIsle(c, g, simdi); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
};

describe('WhatsApp gelen kutusu (YG-012, YG-260, YG-566, YG-567, YG-1332, YG-1508)', () => {
  it('numara normalleşir, kritik sözcük tanınır, aktarım süresi öncelikten hesaplanır', () => {
    expect([telefonNormal('+90 532 111 22 33'), telefonNormal('0532 111 22 33'), telefonNormal('5321112233'), telefonNormal('0044 20 7946 0958')]).toEqual(['905321112233', '905321112233', '905321112233', '442079460958']);
    expect(kritikSozcuk('Tekne SU ALIYOR, acil!')).toBe('su alıyor'); expect(kritikSozcuk('Kıç tarafta yangın var')).toBe('yangın'); expect(kritikSozcuk('Bakım randevusu almak istiyorum')).toBeNull();
    expect(aktarimSonZamani(MESAI, 'Kritik').getTime() - MESAI.getTime()).toBe(30 * 60_000);
    expect(aktarimSonZamani(MESAI, 'Normal').getTime() - MESAI.getTime()).toBe(24 * 3_600_000);
  });

  it('Meta resmî API gövdesi ayrıştırılır ve imza doğrulanır', () => {
    const govde = { entry: [{ changes: [{ value: { contacts: [{ wa_id: '905551112233', profile: { name: 'Kaptan' } }], messages: [
      { id: 'wamid.A', from: '905551112233', timestamp: '1764583200', type: 'text', text: { body: 'Merhaba' } },
      { id: 'wamid.B', from: '905551112233', timestamp: '1764583260', type: 'image', image: { id: 'MED1', caption: 'Hasar' } },
      { id: 'wamid.C', from: '905551112233', timestamp: '1764583320', type: 'location', location: { latitude: 36.85, longitude: 28.27, name: 'Marmaris' } },
      { id: 'wamid.D', from: '905551112233', timestamp: '1764583380', type: 'document', document: { id: 'MED2', filename: 'police.pdf' } }] } }] }] };
    const { iletiler } = metaIletileri(govde);
    expect(iletiler.map((x) => [x.tur, x.metin, x.medyaKimligi, x.konum])).toEqual([['Metin', 'Merhaba', null, null], ['Fotoğraf', 'Hasar', 'MED1', null], ['Konum', 'Marmaris', null, '36.85,28.27'], ['Belge', null, 'MED2', null]]);
    expect(iletiler[0]!.ad).toBe('Kaptan');
    const ham = JSON.stringify(govde); const imza = `sha256=${createHmac('sha256', 'sir').update(ham).digest('hex')}`;
    expect(metaImzaDogrula('sir', imza, ham)).toBe(true); expect(metaImzaDogrula('sir', imza, `${ham} `)).toBe(false); expect(metaImzaDogrula('sir', undefined, ham)).toBe(false);
  });

  it('kayıtsız numara Gelen Talep açar ve onaylı karşılama alır (mesai içi BLD-66, dışı BLD-66M); ikinci ileti aynı talebe eklenir; aynı ileti iki kez işlenmez', async () => {
    await o.sup.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('destek_hatti', '+90 850 000 00 00') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger`).catch(async () => { await o.sup.query(`UPDATE sirket_bilgisi SET deger = '+90 850 000 00 00' WHERE anahtar = 'destek_hatti'`); });
    const g = ileti('+90 539 000 11 01', 'Merhaba, fiyat bilgisi almak istiyorum');
    const r = await isle(g);
    expect(r).toMatchObject({ durum: 'Gelen Talep', gonderenTuru: 'Kayıtsız', yanit: 'BLD-66' });
    const t = (await o.sup.query(`SELECT t.kanal, t.konu, t.yonlenen_rol FROM gelen_ileti i JOIN gelen_talep t ON t.kimlik = i.gelen_talep_ref WHERE i.kimlik = $1`, [r.kimlik])).rows[0];
    expect(t).toMatchObject({ kanal: 'WhatsApp', konu: 'Diğer' });
    const q = (await o.sup.query(`SELECT kanal, hedef, metin FROM gonderim WHERE olay_anahtari = $1`, [`wa-yanit:${r.kimlik}`])).rows[0];
    expect(q).toMatchObject({ kanal: 'WhatsApp', hedef: '+905390001101' }); expect(q.metin).toContain('+90 850 000 00 00'); expect(q.metin).toContain('birimimiz');
    const r2 = await isle(ileti('905390001101', 'Ek bilgi', new Date(MESAI.getTime() + 60_000)));
    expect(r2.durum).toBe('Gelen Talep');
    expect((await o.sup.query(`SELECT count(DISTINCT gelen_talep_ref)::int n FROM gelen_ileti WHERE gonderen = '905390001101'`)).rows[0].n).toBe(1);
    expect((await isle(g)).tekrar).toBe(true);
    const gece = await isle(ileti('+90 539 000 11 02', 'Akşam yazıyorum', GECE));
    expect(gece.yanit).toBe('BLD-66M');
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1`, [`wa-yanit:${gece.kimlik}`])).rows[0].metin).toContain('mesai saatlerimiz');
  });

  it('kritik sözcük önceliği Kritik yapar, 30 dakikalık aktarım süresi ve Kritik alarm üretir; kayıtsız acil yazı hasar konusuyla açılır', async () => {
    const r = await isle(ileti('+90 539 000 11 03', 'Teknemiz batıyor yardım edin', GECE));
    const i = (await o.sup.query(`SELECT oncelik, kritik_sozcuk, aktarim_son_zamani, alinma_zamani FROM gelen_ileti WHERE kimlik = $1`, [r.kimlik])).rows[0];
    expect(i).toMatchObject({ oncelik: 'Kritik', kritik_sozcuk: 'batıyor' });
    expect(i.aktarim_son_zamani.getTime() - i.alinma_zamani.getTime()).toBe(30 * 60_000);
    expect((await o.sup.query(`SELECT t.konu FROM gelen_ileti i JOIN gelen_talep t ON t.kimlik = i.gelen_talep_ref WHERE i.kimlik = $1`, [r.kimlik])).rows[0].konu).toBe('Yat / hasar / bakım');
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`wa-kritik:${r.kimlik}`, o.K.opm])).rowCount).toBe(1);
  });

  it('dosya tarafının numarası dosyayı önerir ve Dosya Sorumlusunun kuyruğuna düşer; Dosya Sorumlusu aktarır, alınma ve aktarım saati ayrı tutulur', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.sup.query(`UPDATE dosya_tarafi SET telefon = '+90 539 000 22 01' WHERE dosya_ref = $1`, [d.kimlik]);
    const r = await isle(ileti('905390002201', 'Fotoğrafları gönderiyorum'), new Date());
    expect(r).toMatchObject({ durum: 'Bekliyor', gonderenTuru: 'Dosya Tarafı' });
    const ds = await o.gir('ds');
    const l = (await o.ist('GET', '/api/gelen-iletiler', ds)).json().iletiler as { kimlik: string; oneriler: { kimlik: string }[] }[];
    const x = l.find((y) => y.kimlik === r.kimlik)!; expect(x.oneriler.map((y) => y.kimlik)).toEqual([d.kimlik]);
    expect((await o.ist('POST', `/api/gelen-ileti/${r.kimlik}/aktar`, ds, { dosyaNo: 'YOK-0000' })).statusCode).toBe(400);
    const a = await o.ist('POST', `/api/gelen-ileti/${r.kimlik}/aktar`, ds, { dosya: d.kimlik }); expect(a.statusCode, a.body).toBe(200);
    expect((await o.ist('POST', `/api/gelen-ileti/${r.kimlik}/aktar`, ds, { dosya: d.kimlik })).statusCode).toBe(409);
    const dl = (await o.ist('GET', `/api/dosya/${d.kimlik}/whatsapp-iletileri`, ds)).json();
    expect(dl[0]).toMatchObject({ metin: 'Fotoğrafları gönderiyorum', gonderen_turu: 'Dosya Tarafı' }); expect(dl[0].aktarim_zamani).toBeTruthy(); expect(dl[0].alinma_zamani).toBeTruthy();
  });

  it('personelin tek açık dosyası varsa ileti doğrudan o dosyaya düşer, birden fazlaysa "Hangi dosya?" sorulur ve personel seçer', async () => {
    await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = '+905390003301' WHERE kimlik = $1`, [o.K.tu]);
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE kullanici_ref = $1 AND bitis_zamani IS NULL`, [o.K.tu]);
    const d1 = await o.dosyaAc(); await o.ekipKur(d1.kimlik);
    const r1 = await isle(ileti('905390003301', 'Ölçümler tamam'), new Date());
    expect(r1.gonderenTuru).toBe('Personel');
    expect((await o.sup.query(`SELECT durum, dosya_ref FROM gelen_ileti WHERE kimlik = $1`, [r1.kimlik])).rows[0]).toMatchObject({ durum: 'Dosyaya Aktarıldı', dosya_ref: d1.kimlik });
    const d2 = await o.dosyaAc(); await o.ekipKur(d2.kimlik);
    const r2 = await isle(ileti('905390003301', 'İkinci not'), new Date());
    expect(r2.durum).toBe('Dosya Sorusu');
    expect((await o.sup.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`wa-hangi-dosya:${r2.kimlik}`, o.K.tu])).rows[0].baslik).toBe('Hangi dosya?');
    const tu = await o.gir('tu');
    const x = ((await o.ist('GET', '/api/gelen-iletiler', tu)).json().iletiler as { kimlik: string; durum: string; oneriler: unknown[] }[]).find((y) => y.kimlik === r2.kimlik)!;
    expect(x.durum).toBe('Dosya Sorusu'); expect(x.oneriler).toHaveLength(2);
    expect((await o.ist('POST', `/api/gelen-ileti/${r2.kimlik}/aktar`, tu, { dosyaNo: d2.dosyaNo })).statusCode).toBe(200);
  });

  it('aktarım süresi geçen ileti için bir kez uyarı gider', async () => {
    const r = await isle(ileti('905390002201', 'Bekleyen ileti', new Date(Date.now() - 3 * 86_400_000)), new Date()); // önceki testin dosya tarafı
    expect(r.durum).toBe('Bekliyor');
    expect(await aktarilmamisIletiUyar(o.db)).toBeGreaterThanOrEqual(1);
    expect((await o.sup.query(`SELECT uyari_zamani FROM gelen_ileti WHERE kimlik = $1`, [r.kimlik])).rows[0].uyari_zamani).toBeTruthy();
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`wa-aktarim-gecikti:${r.kimlik}`, o.K.opm])).rowCount).toBe(1);
    const once = (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`wa-aktarim-gecikti:${r.kimlik}`])).rows[0].n;
    await aktarilmamisIletiUyar(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`wa-aktarim-gecikti:${r.kimlik}`])).rows[0].n).toBe(once);
  });

  it('Meta alıcısı abonelik doğrulamasını ve imzalı teslimi kabul eder; imzasız teslim reddedilir', async () => {
    process.env.WHATSAPP_DOGRULAMA_JETONU = 'dogrulama-yg566'; process.env.WHATSAPP_UYGULAMA_SIRRI = 'uygulama-sirri-yg566';
    const v = await o.s.inject({ method: 'GET', url: '/api/webhook/whatsapp-meta?hub.mode=subscribe&hub.verify_token=dogrulama-yg566&hub.challenge=12345' });
    expect([v.statusCode, v.body]).toEqual([200, '12345']);
    expect((await o.s.inject({ method: 'GET', url: '/api/webhook/whatsapp-meta?hub.mode=subscribe&hub.verify_token=yanlis&hub.challenge=1' })).statusCode).toBe(403);
    const ham = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: `wamid.M${Date.now()}`, from: '905390005501', timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: 'Meta üzerinden' } }] } }] }] });
    const imza = `sha256=${createHmac('sha256', 'uygulama-sirri-yg566').update(ham).digest('hex')}`;
    expect((await o.s.inject({ method: 'POST', url: '/api/webhook/whatsapp-meta', headers: { 'content-type': 'application/json' }, payload: ham })).statusCode).toBe(401);
    const r = await o.s.inject({ method: 'POST', url: '/api/webhook/whatsapp-meta', headers: { 'content-type': 'application/json', 'x-hub-signature-256': imza }, payload: ham });
    expect([r.statusCode, r.json().alinan]).toEqual([200, 1]);
    expect((await o.sup.query(`SELECT 1 FROM gelen_ileti WHERE gonderen = '905390005501' AND metin = 'Meta üzerinden'`)).rowCount).toBe(1);
  });
});

describe('Telefon ve e-posta ihbarının aktarım süresi (YG-012)', () => {
  it('Normal öncelikte 24 saatten geç kayda alınan telefon ihbarı Operasyon Müdürüne bildirilir; süresinde alınan bildirilmez', async () => {
    const d = await o.dosyaAc({ bildirimZamani: new Date(Date.now() - 2 * 86_400_000).toISOString() });
    const t = (await o.sup.query(`SELECT t.kimlik, t.bildirim_alinma_zamani, t.kayda_gecis_zamani FROM talep t JOIN dosya d ON d.talep_ref = t.kimlik WHERE d.kimlik = $1`, [d.kimlik])).rows[0];
    expect(t.kayda_gecis_zamani.getTime() - t.bildirim_alinma_zamani.getTime()).toBeGreaterThan(24 * 3_600_000);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`ihbar-aktarim-gecikti:${t.kimlik}`, o.K.opm])).rowCount).toBe(1);
    const z = await o.dosyaAc();
    const t2 = (await o.sup.query(`SELECT t.kimlik FROM talep t JOIN dosya d ON d.talep_ref = t.kimlik WHERE d.kimlik = $1`, [z.kimlik])).rows[0];
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1`, [`ihbar-aktarim-gecikti:${t2.kimlik}`])).rowCount).toBe(0);
  });
});

describe('Akıllı bağlantı (YG-489)', () => {
  it('cihaz tarayıcı kimliğinden algılanır, cihaz türü kullanıcıya yazılır ve mağaza adresine yönlenir; APK yalnız Android kullanıcısına gider', async () => {
    expect([cihazTuru('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), cihazTuru('Mozilla/5.0 (Linux; Android 15; Pixel 9)'), cihazTuru('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')]).toEqual(['iOS', 'Android', 'Bilgisayar']);
    const ds = await o.gir('ds');
    const b1 = await o.ist('POST', '/api/akilli-baglanti', ds, { kullanici: o.K.tu }); expect(b1.statusCode, b1.body).toBe(200);
    const yol = b1.json().yol as string; expect((await o.ist('POST', '/api/akilli-baglanti', ds, { kullanici: o.K.tu })).json().yol).toBe(yol);
    const w = await o.s.inject({ method: 'GET', url: yol, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0)' } }); expect([w.statusCode, w.headers.location]).toEqual([302, '/']);
    await o.sup.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('mobil_android_apk', 'https://indir.ornek/yatonet360.apk') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger`);
    await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = '+905390003301' WHERE kimlik = $1`, [o.K.tu]);
    expect((await o.ist('POST', `/api/kullanici/${o.K.tu}/apk-gonder`, ds)).statusCode).toBe(409);
    const a = await o.s.inject({ method: 'GET', url: yol, headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 15)' } }); expect(a.headers.location).toBe('https://indir.ornek/yatonet360.apk');
    expect((await o.sup.query(`SELECT cihaz_turu FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.tu])).rows[0].cihaz_turu).toBe('Android');
    expect((await o.ist('POST', `/api/kullanici/${o.K.tu}/apk-gonder`, ds)).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE kanal = 'WhatsApp' AND olay_anahtari LIKE $1`, [`apk:${o.K.tu}:%`])).rows[0].metin).toBe('https://indir.ornek/yatonet360.apk');
  });
});

describe('Görüşme ses kaydı erişimi (YG-1511)', () => {
  it('yalnız Dosya Sorumlusu ve dosyanın Operasyon Müdürü dinler; şikâyette MPİ Müdürü açılır; her dinleme loglanır; genel belge indirmesi kapalıdır; imhada temizlenir', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Görüşme','Görüşme Ses Kaydı','Gizli','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    const { Depo } = await import('../src/depo.js'); const { Readable } = await import('node:stream'); const depo = new Depo(); const v = Buffer.from('OggS-deneme'); const al = await depo.al(Readable.from(v), 100); const anahtar = depo.yerlestir(al.yol, al.ozet);
    await o.sup.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum, onay_zamani) VALUES ($1,1,'gorusme.ogg','ogg',$2,$3,$4,'Sistem',$5,'Yürürlükte',now())`, [be, al.boyut, al.ozet, anahtar, o.K.ds]);
    const sk = (await o.sup.query(`INSERT INTO gorusme_ses_kaydi (dosya_ref, kayit_dosyasi_ref, yon, karsi_taraf_rolu, gorusme_zamani, anons_yapildi, itiraz_edildi, kayit_durduruldu, gorusme_ozeti, olusturan) VALUES ($1,$2,'Gelen','Yat Sahibi',now(),true,false,false,'Özet',$3) RETURNING kimlik`, [d.kimlik, be, o.K.ds])).rows[0].kimlik;
    const ds = await o.gir('ds'); const oy = await o.gir('oy'); const mpm = await o.gir('mpm'); const tu = await o.gir('tu');
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/ses-kayitlari`, ds)).json()).toHaveLength(1);
    { const r = await o.ist('GET', `/api/dosya/${d.kimlik}/ses-kayitlari`, tu); expect(r.statusCode).toBe(200); expect(r.json()).toEqual([]); } // U4-Y05 (K40): yetkisiz LGM kullanıcısı kaydı görmez, 404 de almaz
    const dn = await o.ist('GET', `/api/ses-kaydi/${sk}/dinle`, ds); expect([dn.statusCode, dn.body]).toEqual([200, 'OggS-deneme']);
    expect((await o.ist('GET', `/api/ses-kaydi/${sk}/dinle`, oy)).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/ses-kaydi/${sk}/dinle`, mpm)).statusCode).toBe(404);
    const log = (await o.sup.query(`SELECT erisim_logu FROM gorusme_ses_kaydi WHERE kimlik = $1`, [sk])).rows[0].erisim_logu as { kullanici: string; rol: string }[];
    expect(log.map((x) => [x.kullanici, x.rol])).toEqual([[o.K.ds, 'Dosya Sorumlusu'], [o.K.oy, 'Operasyon Müdürü']]);
    expect((await o.ist('GET', `/api/belge/${be}/surum/1/indir`, ds)).statusCode).toBe(404);
    const { sesKayitlariniImhaEt, sesKaydiSaklamaYaz } = await import('../src/ses_kaydi.js');
    await sesKaydiSaklamaYaz(o.db, d.kimlik, new Date('2026-12-01T10:00:00Z'));
    expect((await o.sup.query(`SELECT to_char(saklama_bitis, 'YYYY-MM-DD') s FROM gorusme_ses_kaydi WHERE kimlik = $1`, [sk])).rows[0].s).toBe('2031-12-01');
    expect(await sesKayitlariniImhaEt(o.db, d.kimlik, 'İmha edildi')).toEqual([be]);
    expect((await o.sup.query(`SELECT gorusme_ozeti, erisim_logu FROM gorusme_ses_kaydi WHERE kimlik = $1`, [sk])).rows[0]).toEqual({ gorusme_ozeti: 'İmha edildi', erisim_logu: [] });
  });
});

describe('WhatsApp "Evet" yanıtında onay bağlantısı (YG-573)', () => {
  it('bekleyen onay talebi olan numaraya bağlantı yenilenip onaylı metinle gider; eski bağlantı geçersiz olur', async () => {
    const { evetMi } = await import('../src/gelen_ileti.js');
    expect([evetMi('Evet'), evetMi(' EVET! '), evetMi('yes.'), evetMi('evet ama'), evetMi('Hayır')]).toEqual([true, true, true, false, false]);
    const d = await o.dosyaAc();
    const t = (await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, dil, alici_ad, telefon, belirtec_ozeti, son_gecerlilik, belge_adi) VALUES ($1,'ONY-01','Fiyat Teklifi','Metin','Onaylıyorum','tr','Sahip','+905390006601','eski-ozet', now() + interval '2 days','Fiyat Teklifi') RETURNING kimlik`, [d.kimlik])).rows[0].kimlik;
    const c = await o.db.connect(); let r;
    try { await c.query('BEGIN'); const { gelenIletiIsle } = await import('../src/gelen_ileti.js'); r = await gelenIletiIsle(c, { saglayiciKimligi: `wamid.E${Date.now()}`, gonderen: '905390006601', tur: 'Metin', metin: 'Evet', zaman: new Date() }, new Date(), 'http://web'); await c.query('COMMIT'); } finally { c.release(); }
    expect(r!.yanit).toBe('Onay Bağlantısı');
    expect((await o.sup.query(`SELECT belirtec_ozeti FROM onay_talebi WHERE kimlik = $1`, [t])).rows[0].belirtec_ozeti).not.toBe('eski-ozet');
    const q = (await o.sup.query(`SELECT kanal, hedef, metin FROM gonderim WHERE olay_anahtari LIKE $1`, [`onay-evet:${t}:%`])).rows[0];
    expect(q).toMatchObject({ kanal: 'WhatsApp', hedef: '+905390006601' }); expect(q.metin).toContain('http://web/#onay=');
  });
});

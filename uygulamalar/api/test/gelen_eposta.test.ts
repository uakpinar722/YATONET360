import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { aktarilmamisEpostaUyar, epostaEsitle, gelenEpostaIsle, guvenlikOlayi, type GelenEposta, type ImapIstemci } from '../src/gelen_eposta.js';
import { smtpGondericisi } from '../src/sms.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', tod: 'Teknik ve Operasyon Direktörü', bim: 'Bilgi İşlem Uzmanı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', mpm: 'Müşteri ve Paydaş Gelişim Uzmanı', ikm: 'İnsan Kaynakları Uzmanı', tdu: 'Tedarik Uzmanı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test129', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

const MESAI = new Date('2026-12-01T07:00:00Z');
let n = 0;
const ep = (x: Partial<GelenEposta>): GelenEposta => ({ kutu: 'operasyon', mesajKimligi: `<t${Date.now()}.${n++}@deneme>`, gonderen: 'x@deneme.yatonet.local', konu: 'Konu', metin: 'Metin', zaman: MESAI, ...x });
const isle = async (g: GelenEposta, simdi = g.zaman) => {
  const c = await o.db.connect();
  try { await c.query('BEGIN'); const r = await gelenEpostaIsle(c, g, simdi); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
};
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

describe('Kurumsal e-posta kutuları (YG-1538, YG-568, YG-1508, YG-1668, YG-1579)', () => {
  it('info@ kutusuna kayıtsız adresten gelen ilk e-posta Gelen Talep açar ve onaylı karşılama alır; ikincisi aynı talebe eklenir; aynı ileti iki kez alınmaz', async () => {
    await o.sup.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('destek_hatti', '+90 850 000 00 00') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger`);
    const g = ep({ kutu: 'info', gonderen: 'Yeni.Kisi@ornek.local', gonderenAdi: 'Yeni Kişi', konu: 'Bilgi talebi' });
    const r = await isle(g);
    expect(r).toMatchObject({ durum: 'Gelen Talep', gonderenTuru: 'Kayıtsız' });
    const t = (await o.sup.query(`SELECT t.kanal, t.e_posta, t.ad_soyad FROM gelen_eposta e JOIN gelen_talep t ON t.kimlik = e.gelen_talep_ref WHERE e.kimlik = $1`, [r.kimlik])).rows[0];
    expect(t).toMatchObject({ kanal: 'E-posta', e_posta: 'yeni.kisi@ornek.local', ad_soyad: 'Yeni Kişi' });
    const q = (await o.sup.query(`SELECT kanal, metin FROM gonderim WHERE olay_anahtari = $1`, [`eposta-yanit:${r.kimlik}`])).rows[0];
    expect(q.kanal).toBe('E-posta'); expect(q.metin).toContain('+90 850 000 00 00');
    const r2 = await isle(ep({ kutu: 'info', gonderen: 'yeni.kisi@ornek.local', konu: 'Ek' }));
    expect((await o.sup.query(`SELECT count(DISTINCT gelen_talep_ref)::int n FROM gelen_eposta WHERE kimlik = ANY($1)`, [[r.kimlik, r2.kimlik]])).rows[0].n).toBe(1);
    expect((await isle(g)).tekrar).toBe(true);
  });

  it('konudaki dosya numarası ve dosya tarafının adresi dosyayı önerir; kritik sözcük önceliği yükseltir; izinsiz ek alınmaz', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'taraf.eposta@ornek.local' WHERE dosya_ref = $1`, [d.kimlik]);
    const r = await isle(ep({ gonderen: 'taraf.eposta@ornek.local', konu: `${d.dosyaNo} hakkında`, metin: 'Tekne su alıyor', ekler: [{ ad: 'rapor.pdf', tur: 'application/pdf', icerik: PDF }, { ad: 'kur.exe', tur: 'application/x-msdownload', icerik: Buffer.from('MZ') }] }), new Date());
    const e = (await o.sup.query(`SELECT gonderen_turu, onerilen_dosyalar, oncelik, kritik_sozcuk, ekler, aktarim_son_zamani - alinma_zamani fark FROM gelen_eposta WHERE kimlik = $1`, [r.kimlik])).rows[0];
    expect(e).toMatchObject({ gonderen_turu: 'Dosya Tarafı', onerilen_dosyalar: [d.kimlik], oncelik: 'Kritik', kritik_sozcuk: 'su alıyor' });
    expect(e.ekler.map((x: { ad: string; red?: string }) => [x.ad, x.red ?? null])).toEqual([['rapor.pdf', null], ['kur.exe', 'Tür kabul edilmiyor']]);
    // Dosya Sorumlusu operasyon@ kutusunda görür ve aktarır; ek dosyaya belge olur
    const ds = await o.gir('ds');
    const l = (await o.ist('GET', '/api/eposta-kutusu/operasyon', ds)).json() as { kimlik: string; ekler: { ad: string }[] }[];
    expect(l.find((x) => x.kimlik === r.kimlik)?.ekler.map((x) => x.ad)).toEqual(['rapor.pdf', 'kur.exe']);
    const a = await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/aktar`, ds, { dosya: d.kimlik }); expect(a.statusCode, a.body).toBe(200);
    expect(a.json().belgeler).toHaveLength(2); // e-postanın kendisi ve izinli ek
    expect((await o.sup.query(`SELECT belge_turu FROM belge WHERE kimlik = $1`, [a.json().belgeler[0]])).rows[0].belge_turu).toBe('Gelen E-posta');
    expect((await o.sup.query(`SELECT ad, belge_turu FROM belge WHERE kimlik = $1`, [a.json().belgeler[1]])).rows[0]).toEqual({ ad: 'rapor.pdf', belge_turu: 'E-posta Eki' });
    expect((await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/aktar`, ds, { dosya: d.kimlik })).statusCode).toBe(409);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/epostalar`, ds)).json()[0].aktarim_zamani).toBeTruthy();
  });

  it('kutu erişimi birim bazlıdır: Teknik ve Operasyon Direktörü özeti salt okunur görür; cevapsız görünümü yöneticinindir; kapatma gerekçe ister', async () => {
    const r = await isle(ep({ konu: 'Genel soru' }), new Date());
    const ds = await o.gir('ds'); const tod = await o.gir('tod'); const opm = await o.gir('opm'); const mpm = await o.gir('mpm');
    const oz = (await o.ist('GET', '/api/eposta-kutulari', tod)).json() as { kod: string; tam: boolean; yeni: number }[];
    expect(oz.map((x) => [x.kod, x.tam])).toEqual([['operasyon', false], ['tedarik', false], ['teknik', false]]);
    expect(oz.find((x) => x.kod === 'operasyon')!.yeni).toBeGreaterThanOrEqual(1);
    // GMYB-T11 (CEO 21.12.2026): erişimi veren rol yanıtta yazar (çok rollü kişide kutu o rolün panosunda)
    expect((oz as unknown as { roller: string[] }[]).every((x) => x.roller.includes('Teknik ve Operasyon Direktörü'))).toBe(true);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon', tod)).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon', mpm)).statusCode).toBe(404);
    expect(((await o.ist('GET', '/api/eposta-kutulari', mpm)).json() as { kod: string }[]).map((x) => x.kod)).toEqual(['info']);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon?cevapsiz=1', ds)).statusCode).toBe(403);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon?cevapsiz=1', opm)).json().map((x: { kimlik: string }) => x.kimlik)).toContain(r.kimlik);
    expect((await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/kapat`, ds, { gerekce: ' ' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/kapat`, ds, { gerekce: 'Reklam' })).statusCode).toBe(200);
  });

  it('portal@ kutusundaki güvenlik olayı yalnız Ticari İşler Direktörlüğüne görünür', async () => {
    expect(guvenlikOlayi('Şüpheli giriş denemesi', '')).toBe(true); expect(guvenlikOlayi('Şifremi unuttum', 'Giriş yapamıyorum')).toBe(false);
    const g = await isle(ep({ kutu: 'portal', konu: 'Hesabımda şüpheli giriş var' }), new Date());
    const s = await isle(ep({ kutu: 'portal', konu: 'Şifremi unuttum' }), new Date());
    const bim = (await o.ist('GET', '/api/eposta-kutusu/portal', await o.gir('bim'))).json().map((x: { kimlik: string }) => x.kimlik);
    // R01: portal@ kutusunu Bilgi İşlem Uzmanı (Ticari İşler Direktörlüğü) kullanır; firma yazışmalarını Paydaş Yönetimi Uzmanına YATONET 360'ta iletir, kutu firma birimine açık değildir.
    expect((await o.ist('GET', '/api/eposta-kutusu/portal', await o.gir('fym'))).statusCode).not.toBe(200);
    expect(bim).toEqual(expect.arrayContaining([g.kimlik, s.kimlik]));
    expect((await o.ist('POST', `/api/gelen-eposta/${g.kimlik}/kapat`, await o.gir('fym'), { gerekce: 'x' })).statusCode).toBe(404);
  });

  it('İK\'ya yönlendirilen başvuru info@ kutusundan silinir; IMAP eşitlemesi yeni iletiyi alır, yanıtlanma işaretini okur ve silinecek iletiyi kutudan siler', async () => {
    const r = await isle(ep({ kutu: 'info', gonderen: 'aday@ornek.local', konu: 'İş başvurusu', metin: 'Özgeçmişim ektedir' }), new Date());
    const talep = (await o.sup.query(`SELECT gelen_talep_ref FROM gelen_eposta WHERE kimlik = $1`, [r.kimlik])).rows[0].gelen_talep_ref;
    await o.sup.query(`UPDATE gelen_eposta SET uid = 7 WHERE kimlik = $1`, [r.kimlik]);
    const y = await o.ist('POST', `/api/gelen-talep/${talep}/yonlendir`, await o.gir('mpm'), { rol: 'İnsan Kaynakları Uzmanı' }); expect(y.statusCode, y.body).toBe(200);
    expect((await o.sup.query(`SELECT silinecek, metin FROM gelen_eposta WHERE kimlik = $1`, [r.kimlik])).rows[0]).toEqual({ silinecek: true, metin: null });
    expect(((await o.ist('GET', '/api/eposta-kutusu/info', await o.gir('mpm'))).json() as { kimlik: string }[]).map((x) => x.kimlik)).not.toContain(r.kimlik);
    const ham = Buffer.from(['From: Kaptan <kaptan.imap@ornek.local>', 'To: info@ornek.local', 'Subject: IMAP deneme', 'Message-ID: <imap-1@ornek>', 'Date: Tue, 01 Dec 2026 10:00:00 +0300', 'Content-Type: text/plain; charset=utf-8', '', 'Merhaba, bilgi rica ederim.'].join('\r\n'));
    const silinen: string[] = [];
    const sahte = (): ImapIstemci => ({
      connect: async () => {}, logout: async () => {}, mailboxOpen: async () => ({ uidValidity: 42 }),
      fetch: (aralik, sorgu) => (async function* () {
        if (sorgu.source) { if (aralik.startsWith('1:')) yield { uid: 8, source: ham }; }
        else yield { uid: 8, flags: new Set(['\\Seen', '\\Answered']) };
      })(),
      messageDelete: async (aralik) => { silinen.push(aralik); return true; },
    });
    const alinan = await epostaEsitle(o.db, async (k) => (k === 'info' ? sahte() : null));
    expect(alinan).toBe(1);
    const e = (await o.sup.query(`SELECT gonderen, konu, yanitlandi, durum FROM gelen_eposta WHERE kutu = 'info' AND mesaj_kimligi = '<imap-1@ornek>'`)).rows[0];
    expect(e).toEqual({ gonderen: 'kaptan.imap@ornek.local', konu: 'IMAP deneme', yanitlandi: true, durum: 'Gelen Talep' });
    expect(silinen).toEqual(['7']);
    expect((await o.sup.query(`SELECT son_uid, uid_gecerlilik, son_hata FROM eposta_kutusu WHERE kod = 'info'`)).rows[0]).toEqual({ son_uid: '8', uid_gecerlilik: '42', son_hata: null });
    expect(await epostaEsitle(o.db, async (k) => (k === 'info' ? sahte() : null))).toBe(0);
  });

  it('aktarım süresi geçen e-posta için kutu yöneticisine bir kez uyarı gider', async () => {
    const r = await isle(ep({ konu: 'Eski e-posta', zaman: new Date(Date.now() - 3 * 86_400_000) }), new Date());
    expect(await aktarilmamisEpostaUyar(o.db)).toBeGreaterThanOrEqual(1);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`eposta-aktarim-gecikti:${r.kimlik}`, o.K.opm])).rowCount).toBe(1);
    const once = (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`eposta-aktarim-gecikti:${r.kimlik}`])).rows[0].n;
    await aktarilmamisEpostaUyar(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`eposta-aktarim-gecikti:${r.kimlik}`])).rows[0].n).toBe(once);
  });

  // SNR-K3 (CEO 21.12.2026): tedarik@ kutusunu Tedarik Uzmanı izler ve sorumludur; Teknik ve Operasyon Direktörü de görür.
  it('tedarik@ kutusunun sorumlusu Tedarik Uzmanıdır; Teknik ve Operasyon Direktörü salt okunur görür, gecikme uyarısı Tedarik Uzmanına gider (SNR-K3)', async () => {
    const r = await isle(ep({ kutu: 'tedarik', konu: 'Tedarikçi gecikmesi' }), new Date());
    const tdu = await o.gir('tdu'); const tod = await o.gir('tod');
    const u = ((await o.ist('GET', '/api/eposta-kutulari', tdu)).json() as { kod: string; tam: boolean; yonetici: boolean; roller: string[] }[]).find((x) => x.kod === 'tedarik');
    expect(u).toMatchObject({ tam: true, yonetici: true, roller: ['Tedarik Uzmanı'] });
    const d = ((await o.ist('GET', '/api/eposta-kutulari', tod)).json() as { kod: string; tam: boolean; yonetici: boolean; roller: string[] }[]).find((x) => x.kod === 'tedarik');
    expect(d).toMatchObject({ tam: false, yonetici: false, roller: ['Teknik ve Operasyon Direktörü'] });
    expect((await o.ist('GET', '/api/eposta-kutusu/tedarik', tdu)).json().map((x: { kimlik: string }) => x.kimlik)).toContain(r.kimlik);
    expect((await o.ist('GET', '/api/eposta-kutusu/tedarik?cevapsiz=1', tdu)).json().map((x: { kimlik: string }) => x.kimlik)).toContain(r.kimlik);
    expect((await o.ist('GET', '/api/eposta-kutusu/tedarik?cevapsiz=1', tod)).statusCode).not.toBe(200);
    const g = await isle(ep({ kutu: 'tedarik', konu: 'Eski tedarik e-postası', zaman: new Date(Date.now() - 3 * 86_400_000) }), new Date());
    await aktarilmamisEpostaUyar(o.db);
    const al = (await o.sup.query(`SELECT kullanici_ref FROM bildirim WHERE olay_anahtari = $1`, [`eposta-aktarim-gecikti:${g.kimlik}`])).rows.map((x) => x.kullanici_ref);
    expect(al).toContain(o.K.tdu); expect(al).not.toContain(o.K.tod);
  });

  it('SMTP göndericisi otomatik e-postayı operasyon@ adresinden gönderir ve yanıt adresi operasyon@ olur; bağlantı bilgisi yoksa kurulmaz', async () => {
    expect(smtpGondericisi({})).toBeNull();
    const giden: Record<string, unknown>[] = [];
    const g = smtpGondericisi({ EPOSTA_ALAN_ADI: 'ornek.local' }, { sendMail: async (m: object) => { giden.push(m as Record<string, unknown>); return {}; } })!;
    expect((g as unknown as { gercekSaglayici: boolean }).gercekSaglayici).toBe(true);
    await g.gonder('alici@ornek.local', 'Metin', [], 'Konu');
    expect(giden[0]).toMatchObject({ from: { name: 'LİMİT GLOBAL MARINE', address: 'operasyon@ornek.local' }, replyTo: 'operasyon@ornek.local', to: 'alici@ornek.local', subject: 'Konu', text: 'Metin' });
  });
});

describe('Platform bildirimi, Ek-2 e-posta onayı, talimat kaydı ve CRM paydaş kayıtları (YG-1466, YG-1326, YG-108, YG-1698)', () => {
  it('platform bildirim e-postası Sosyal Medya Kutusuna kayıt açar ve e-posta kapatılır', async () => {
    const r = await isle(ep({ kutu: 'info', gonderen: 'notification@facebookmail.com', konu: 'Sayfanıza yeni yorum', metin: 'Yorum: https://facebook.com/p/1 kötü hizmet' }), new Date());
    const e = (await o.sup.query(`SELECT durum, kapanis_gerekcesi FROM gelen_eposta WHERE kimlik = $1`, [r.kimlik])).rows[0];
    expect(e.durum).toBe('Kapatıldı'); expect(e.kapanis_gerekcesi).toMatch(/^Sosyal Medya Kutusuna aktarıldı: SMK-/);
    const s = (await o.sup.query(`SELECT kaynak, platform, baglanti, giren_ref FROM sosyal_medya_kaydi WHERE kayit_no = $1`, [e.kapanis_gerekcesi.split(': ')[1]])).rows[0];
    expect(s).toEqual({ kaynak: 'Platform Bildirimi', platform: 'Facebook', baglanti: 'https://facebook.com/p/1', giren_ref: null });
  });

  it('Ek-2 onay yetkilisinin e-postası 8 saatlik kayıt görevi açar; aktarımda e-postanın kendisi belge olur ve talimat olarak kaydedilir', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const sahte = vi.spyOn(await import('../src/sigorta_ek2.js'), 'onayYetkilileri').mockResolvedValue([{ ad: 'Hasar Müdürü', gorev: 'Müdür', eposta: 'onay@sigorta.local' }]);
    const r = await isle(ep({ gonderen: 'onay@sigorta.local', konu: `${d.dosyaNo} teklif onayı`, metin: 'Teklifi onaylıyoruz.' }), new Date());
    sahte.mockRestore();
    const g = (await o.sup.query(`SELECT tur, sahip_kullanici_ref, son_zaman - $2::timestamptz fark FROM is_karti WHERE tur = 'Kurumsal E-posta Onayı' AND nesne_kimligi = $1`, [r.kimlik, MESAI])).rows[0];
    expect(g.sahip_kullanici_ref).toBe(o.K.ds);
    const ds = await o.gir('ds');
    const a = await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/aktar`, ds, { dosya: d.kimlik }); expect(a.statusCode, a.body).toBe(200);
    expect(a.json().dosya).toBe(d.kimlik);
    expect((await o.sup.query(`SELECT belge_turu FROM belge WHERE kimlik = $1`, [a.json().belgeler[0]])).rows[0].belge_turu).toBe('Gelen E-posta');
    const t = await o.ist('POST', `/api/dosya/${d.kimlik}/talimat`, ds, { kanal: 'E-posta', tur: 'Talimat', gonderen: 'onay@sigorta.local', zaman: MESAI.toISOString(), metin: 'Teklifi onaylıyoruz.' }); expect(t.statusCode, t.body).toBe(200);
  });

  it('CRM paydaş kaydı türüyle açılır, sigorta şirketinde tam unvan listeden gelir, zorunlu alan eksikleri gösterilir ve karnede ölçülür', async () => {
    const { paydasEksikleri } = await import('../src/paydas.js');
    expect(paydasEksikleri({ tur: 'Kurumsal Müşteri', unvan: 'A Ltd.', kisi_turu: 'Tüzel kişi', telefon: '+90 555', il: 'Muğla' })).toEqual(['Vergi numarası', 'Yetkili kişi']);
    expect(paydasEksikleri({ tur: 'Yat Sahibi', unvan: 'Ad Soyad', kisi_turu: 'Gerçek kişi', eposta: 'a@b.local', il: 'Muğla' })).toEqual([]);
    const mpm = await o.gir('mpm');
    expect((await o.ist('GET', '/api/paydaslar', await o.gir('ds'))).statusCode).toBe(404);
    const sg = (await o.sup.query(`SELECT tsb_kodu, tam_unvan FROM sigorta_sirketi ORDER BY tsb_kodu LIMIT 1`)).rows[0];
    if (sg) {
      const s = await o.ist('POST', '/api/paydas', mpm, { tur: 'Sigorta Şirketi', sigorta_tsb_kodu: sg.tsb_kodu, unvan: 'Kısa Ad', kisi_turu: 'Gerçek kişi', vergi_no: '1', yetkili_ad: 'Yetkili', telefon: '+90 212', il: 'İstanbul' }); expect(s.statusCode, s.body).toBe(200);
      expect((await o.sup.query(`SELECT unvan, kisi_turu FROM paydas_kaydi WHERE kimlik = $1`, [s.json().kimlik])).rows[0]).toEqual({ unvan: sg.tam_unvan, kisi_turu: 'Tüzel kişi' });
    }
    const k = await o.ist('POST', '/api/paydas', mpm, { tur: 'Kurumsal Müşteri', unvan: 'Deniz A.Ş.', kisi_turu: 'Tüzel kişi', telefon: '+90 252', il: 'Muğla' }); expect(k.json().eksikler).toEqual(['Vergi numarası', 'Yetkili kişi']);
    const l = (await o.ist('GET', '/api/paydaslar', mpm)).json(); expect(l.kayitlar.find((x: { kimlik: string }) => x.kimlik === k.json().kimlik).eksikler).toHaveLength(2); expect(l.tamlik).toBeLessThan(100);
    const { EK_SORGU } = await import('../src/karne_olcumler.js');
    const r = (await o.db.query(EK_SORGU['Müşteri ve Paydaş Gelişim Uzmanı']!['CRM kayıt tamlığı']!.sql, [o.K.mpm!, '2026-12'])).rows[0];
    expect(Number(r.payda)).toBeGreaterThan(Number(r.pay));
    expect((await o.ist('POST', '/api/paydas', mpm, { tur: 'Uydurma', unvan: 'x', kisi_turu: 'Tüzel kişi' })).statusCode).toBe(400);
  });
});

describe('Sigorta bildirim e-postasından dosya açılış taslağı (YG-013)', () => {
  it('Operasyon Müdürünün şablon kurallarıyla alanlar ayrıştırılır, eksik zorunlu alan gösterilir; taslak ihbara bağlanır', async () => {
    const { sablonlaAyristir } = await import('../src/gelen_eposta.js');
    expect(sablonlaAyristir('Hasar Dosya No: H-2026-77\nYat: Deniz Yıldızı', [{ alan: 'Hasar Dosya No', desen: 'Hasar Dosya No:\\s*(\\S+)' }, { alan: 'Yat Adı', desen: 'Yat:\\s*([^\\n]+)' }, { alan: 'Olay Yeri', desen: '([' }])).toEqual({ alanlar: { 'Hasar Dosya No': 'H-2026-77', 'Yat Adı': 'Deniz Yıldızı' }, eksik: ['Olay Tarihi'] });
    const opm = await o.gir('opm'); const ds = await o.gir('ds');
    expect((await o.ist('POST', '/api/eposta-sablon-kurali', ds, { gonderenAlanAdi: 'sigorta-t.local', alan: 'Yat Adı', desen: 'x' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/eposta-sablon-kurali', opm, { gonderenAlanAdi: 'sigorta-t.local', alan: 'Yat Adı', desen: '([' })).statusCode).toBe(400);
    for (const [alan, desen] of [['Hasar Dosya No', 'Hasar Dosya No:\\s*(\\S+)'], ['Yat Adı', 'Yat Adı:\\s*([^\\n]+)'], ['Olay Tarihi', 'Olay Tarihi:\\s*([\\d.]+)']])
      expect((await o.ist('POST', '/api/eposta-sablon-kurali', opm, { gonderenAlanAdi: 'sigorta-t.local', alan, desen })).statusCode).toBe(200);
    const r = await isle(ep({ gonderen: 'hasar@sigorta-t.local', konu: 'Yeni hasar ihbarı', metin: 'Hasar Dosya No: SG-99812\nYat Adı: Mavi Rüzgar\nOlay Tarihi: 28.11.2026' }), new Date());
    const tsl = (await o.ist('GET', '/api/ihbar-taslaklari', ds)).json() as { kimlik: string; alanlar: Record<string, string>; eksik_alanlar: string[] }[];
    const x = tsl.find((y) => y.alanlar['Hasar Dosya No'] === 'SG-99812')!;
    expect(x.alanlar).toEqual({ 'Hasar Dosya No': 'SG-99812', 'Yat Adı': 'Mavi Rüzgar', 'Olay Tarihi': '28.11.2026' }); expect(x.eksik_alanlar).toEqual([]);
    expect((await o.sup.query(`SELECT gelen_eposta_ref FROM ihbar_taslagi WHERE kimlik = $1`, [x.kimlik])).rows[0].gelen_eposta_ref).toBe(r.kimlik);
    const d = await o.dosyaAc(); const tno = (await o.sup.query(`SELECT t.talep_no FROM talep t JOIN dosya d ON d.talep_ref = t.kimlik WHERE d.kimlik = $1`, [d.kimlik])).rows[0].talep_no;
    expect((await o.ist('POST', `/api/ihbar-taslagi/${x.kimlik}/sonuc`, ds, { talepNo: 'YOK-1' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/ihbar-taslagi/${x.kimlik}/sonuc`, ds, { talepNo: tno })).json().durum).toBe('İhbara Dönüştü');
    expect((await o.ist('POST', `/api/ihbar-taslagi/${x.kimlik}/sonuc`, ds, { gerekce: 'x' })).statusCode).toBe(409);
    expect((await o.sup.query(`SELECT 1 FROM ihbar_taslagi t JOIN gelen_eposta e ON e.kimlik = t.gelen_eposta_ref WHERE e.gonderen = 'yabanci@baska.local'`)).rowCount).toBe(0);
  });
});

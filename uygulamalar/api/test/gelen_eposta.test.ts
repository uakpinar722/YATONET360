import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aktarilmamisEpostaUyar, epostaEsitle, gelenEpostaIsle, guvenlikOlayi, type GelenEposta, type ImapIstemci } from '../src/gelen_eposta.js';
import { smtpGondericisi } from '../src/sms.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Yöneticisi', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür', tod: 'Teknik ve Operasyon Direktörü', bim: 'Bilgi İşlem Müdürü', fym: 'Firma Yönetimi Müdürü', mpm: 'Müşteri ve Paydaş İlişkileri Müdürü', ikm: 'İnsan Kaynakları Müdürü' };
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
    expect(a.json().belgeler).toHaveLength(1);
    expect((await o.sup.query(`SELECT ad, belge_turu FROM belge WHERE kimlik = $1`, [a.json().belgeler[0]])).rows[0]).toEqual({ ad: 'rapor.pdf', belge_turu: 'E-posta Eki' });
    expect((await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/aktar`, ds, { dosya: d.kimlik })).statusCode).toBe(409);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/epostalar`, ds)).json()[0].aktarim_zamani).toBeTruthy();
  });

  it('kutu erişimi birim bazlıdır: Teknik ve Operasyon Direktörü özeti salt okunur görür; cevapsız görünümü yöneticinindir; kapatma gerekçe ister', async () => {
    const r = await isle(ep({ konu: 'Genel soru' }), new Date());
    const ds = await o.gir('ds'); const tod = await o.gir('tod'); const opm = await o.gir('opm'); const mpm = await o.gir('mpm');
    const oz = (await o.ist('GET', '/api/eposta-kutulari', tod)).json() as { kod: string; tam: boolean; yeni: number }[];
    expect(oz.map((x) => [x.kod, x.tam])).toEqual([['operasyon', false], ['tedarik', false], ['teknik', false]]);
    expect(oz.find((x) => x.kod === 'operasyon')!.yeni).toBeGreaterThanOrEqual(1);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon', tod)).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon', mpm)).statusCode).toBe(404);
    expect(((await o.ist('GET', '/api/eposta-kutulari', mpm)).json() as { kod: string }[]).map((x) => x.kod)).toEqual(['info']);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon?cevapsiz=1', ds)).statusCode).toBe(403);
    expect((await o.ist('GET', '/api/eposta-kutusu/operasyon?cevapsiz=1', opm)).json().map((x: { kimlik: string }) => x.kimlik)).toContain(r.kimlik);
    expect((await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/kapat`, ds, { gerekce: ' ' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/gelen-eposta/${r.kimlik}/kapat`, ds, { gerekce: 'Reklam' })).statusCode).toBe(200);
  });

  it('portal@ kutusundaki güvenlik olayı yalnız Bilgi İşlem Müdürlüğüne görünür', async () => {
    expect(guvenlikOlayi('Şüpheli giriş denemesi', '')).toBe(true); expect(guvenlikOlayi('Şifremi unuttum', 'Giriş yapamıyorum')).toBe(false);
    const g = await isle(ep({ kutu: 'portal', konu: 'Hesabımda şüpheli giriş var' }), new Date());
    const s = await isle(ep({ kutu: 'portal', konu: 'Şifremi unuttum' }), new Date());
    const bim = (await o.ist('GET', '/api/eposta-kutusu/portal', await o.gir('bim'))).json().map((x: { kimlik: string }) => x.kimlik);
    const fym = (await o.ist('GET', '/api/eposta-kutusu/portal', await o.gir('fym'))).json().map((x: { kimlik: string }) => x.kimlik);
    expect(bim).toEqual(expect.arrayContaining([g.kimlik, s.kimlik])); expect(fym).toContain(s.kimlik); expect(fym).not.toContain(g.kimlik);
    expect((await o.ist('POST', `/api/gelen-eposta/${g.kimlik}/kapat`, await o.gir('fym'), { gerekce: 'x' })).statusCode).toBe(404);
  });

  it('İK\'ya yönlendirilen başvuru info@ kutusundan silinir; IMAP eşitlemesi yeni iletiyi alır, yanıtlanma işaretini okur ve silinecek iletiyi kutudan siler', async () => {
    const r = await isle(ep({ kutu: 'info', gonderen: 'aday@ornek.local', konu: 'İş başvurusu', metin: 'Özgeçmişim ektedir' }), new Date());
    const talep = (await o.sup.query(`SELECT gelen_talep_ref FROM gelen_eposta WHERE kimlik = $1`, [r.kimlik])).rows[0].gelen_talep_ref;
    await o.sup.query(`UPDATE gelen_eposta SET uid = 7 WHERE kimlik = $1`, [r.kimlik]);
    const y = await o.ist('POST', `/api/gelen-talep/${talep}/yonlendir`, await o.gir('mpm'), { rol: 'İnsan Kaynakları Müdürü' }); expect(y.statusCode, y.body).toBe(200);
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

  it('SMTP göndericisi otomatik e-postayı operasyon@ adresinden gönderir ve yanıt adresi operasyon@ olur; bağlantı bilgisi yoksa kurulmaz', async () => {
    expect(smtpGondericisi({})).toBeNull();
    const giden: Record<string, unknown>[] = [];
    const g = smtpGondericisi({ EPOSTA_ALAN_ADI: 'ornek.local' }, { sendMail: async (m: object) => { giden.push(m as Record<string, unknown>); return {}; } })!;
    expect((g as unknown as { gercekSaglayici: boolean }).gercekSaglayici).toBe(true);
    await g.gonder('alici@ornek.local', 'Metin', [], 'Konu');
    expect(giden[0]).toMatchObject({ from: { name: 'LİMİT GLOBAL MARINE', address: 'operasyon@ornek.local' }, replyTo: 'operasyon@ornek.local', to: 'alici@ornek.local', subject: 'Konu', text: 'Metin' });
  });
});

import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamOku } from '../src/ayarlar.js';
import type { Baglam } from '../src/kimlik.js';
import { bildir, disGonder, kaliciHata, kuyrukIsle, whatsappBelgeKuyrugaAl, whatsappKuyrugaAl } from '../src/bildirim.js';
import { numaraGuncellikIsle } from '../src/numara_dogrulama.js';
import { metaWhatsappGondericisi, whatsappDurumIsle } from '../src/whatsapp_gonderici.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', bim: 'Bilgi İşlem Uzmanı', btfy: 'Ticari İşler Direktörü', hd: 'Hukuk, Risk ve Uyum Direktörü', mpm: 'Strateji ve Paydaş İlişkileri Direktörü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test130', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('Numara doğrulama (YG-517)', () => {
  it('onaylı BLD-110 SMS bağlantısı numarayı doğrular; numara değişince ve 12 ay sonra doğrulama düşer', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    const t = (await o.ist('GET', `/api/dosya/${d.kimlik}/numara-dogrulama`, ds)).json()[0];
    expect(t.iletisim_dogrulandi).toBe(false);
    const r = await o.ist('POST', `/api/dosya-tarafi/${t.kimlik}/numara-dogrula`, ds, {}); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', `/api/dosya-tarafi/${t.kimlik}/numara-dogrula`, ds, {})).statusCode).toBe(429);
    const g = (await o.sup.query(`SELECT kanal, metin FROM gonderim WHERE olay_anahtari LIKE 'numara-dogrula:%' AND hedef = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [t.telefon])).rows[0];
    expect(g.kanal).toBe('SMS'); expect(g.metin).toContain(d.dosyaNo); expect(g.metin).toContain('48 saat');
    const jeton = /numara-dogrula\/([\w-]+)/.exec(g.metin)![1]!;
    expect((await o.s.inject({ method: 'GET', url: '/api/numara-dogrula/yanlis' })).statusCode).toBe(410);
    const a = await o.s.inject({ method: 'GET', url: `/api/numara-dogrula/${jeton}` }); expect(a.statusCode).toBe(200); expect(a.body).toContain('doğrulandı');
    expect((await o.s.inject({ method: 'GET', url: `/api/numara-dogrula/${jeton}` })).statusCode).toBe(410);
    expect((await o.sup.query(`SELECT iletisim_dogrulandi FROM dosya_tarafi WHERE kimlik = $1`, [t.kimlik])).rows[0].iletisim_dogrulandi).toBe(true);
    await o.sup.query(`UPDATE dosya_tarafi SET iletisim_dogrulama_zamani = now() - interval '13 months' WHERE kimlik = $1`, [t.kimlik]);
    expect(await numaraGuncellikIsle(o.db)).toBeGreaterThanOrEqual(1);
    expect((await o.sup.query(`SELECT iletisim_dogrulandi FROM dosya_tarafi WHERE kimlik = $1`, [t.kimlik])).rows[0].iletisim_dogrulandi).toBe(false);
    await o.sup.query(`UPDATE dosya_tarafi SET iletisim_dogrulandi = true, iletisim_dogrulama_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
    await o.sup.query(`UPDATE dosya_tarafi SET telefon = '+905390009999' WHERE kimlik = $1`, [t.kimlik]);
    expect((await o.sup.query(`SELECT iletisim_dogrulandi, iletisim_dogrulama_zamani FROM dosya_tarafi WHERE kimlik = $1`, [t.kimlik])).rows[0]).toEqual({ iletisim_dogrulandi: false, iletisim_dogrulama_zamani: null });
  });
});

describe('Şirket iletişim bilgileri (YG-676, YG-722, YG-1581)', () => {
  it('iletişim uç noktası, PDF alt bilgisi ve FR-OPS-016 destek hattı ile KVKK satırı', async () => {
    const v = (await o.s.inject({ method: 'GET', url: '/api/iletisim-bilgileri' })).json();
    expect(v).toEqual({ genelTelefon: '+90 850 303 54 63', destekHatti: '+90 552 446 0 546', genelEposta: 'info@limitglobalmarine.com.tr', portalEposta: 'portal@limitglobalmarine.com.tr', webAdresi: 'www.limitglobalmarine.com.tr' });
    const { sirketAltBilgisiYukle } = await import('../src/pdf.js');
    expect(await sirketAltBilgisiYukle(o.db)).toBe('www.limitglobalmarine.com.tr · +90 850 303 54 63 · MERSİS: 0609148305300001 · Ticaret Sicil No: 1165621');
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const { ihbarAlindiTanim } = await import('../src/belge_uret.js');
    const tn = await ihbarAlindiTanim(o.db, d.kimlik); const json = JSON.stringify(tn.t.bolumler);
    expect(json).toContain('LGM 7/24 Destek Hattı'); expect(json).toContain('+90 552 446 0 546'); // DH-1 expect(json).toContain('www.limitglobalmarine.com.tr/kvkk');
  });
});

describe('WhatsApp Business Platform (YG-1330, YG-1459, YG-513, YG-1662, YG-1171)', () => {
  it('şablon önerisini Bilgi İşlem Uzmanı gönderir, Direktör onaylar; önceki onaylı şablon pasif olur', async () => {
    const bim = await o.gir('bim'); const btfy = await o.gir('btfy');
    expect((await o.ist('POST', '/api/whatsapp-sablonu', btfy, { bldKodu: 'GENEL', dil: 'tr', metaAdi: 'lgm_genel', gerekce: 'x' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/whatsapp-sablonu', bim, { bldKodu: 'BLD-YOK', dil: 'tr', metaAdi: 'lgm_genel', gerekce: 'x' })).statusCode).toBe(400);
    for (const ad of ['lgm_genel_v1', 'lgm_genel_v2']) {
      const r = await o.ist('POST', '/api/whatsapp-sablonu', bim, { bldKodu: 'GENEL', dil: 'tr', metaAdi: ad, gerekce: 'Meta onaylı genel bildirim şablonu' }); expect(r.statusCode, r.body).toBe(200);
      const kart = (await o.sup.query(`SELECT is_karti_ref FROM whatsapp_sablonu WHERE kimlik = $1`, [r.json().kimlik])).rows[0].is_karti_ref;
      const k = await o.ist('POST', `/api/is/${kart}/karar`, btfy, { karar: 'Onayla' }); expect(k.statusCode, k.body).toBe(200);
    }
    expect((await o.sup.query(`SELECT meta_adi, durum FROM whatsapp_sablonu WHERE bld_kodu = 'GENEL' ORDER BY olusturma_zamani`)).rows).toEqual([{ meta_adi: 'lgm_genel_v1', durum: 'Pasif' }, { meta_adi: 'lgm_genel_v2', durum: 'Onaylandı' }]);
  });

  it('oturum penceresinde serbest metin, dışında onaylı şablon gider; ileti kimliği kaydedilir ve teslim, okundu, başarısız raporu işlenir', async () => {
    const istekler: { yol: string; govde: Record<string, unknown> }[] = []; let n = 0;
    const getir = (async (url: string, s: { body: string | FormData }) => { const yol = String(url).split('/').slice(-1)[0]!; istekler.push({ yol, govde: typeof s.body === 'string' ? JSON.parse(s.body) : {} }); return { ok: true, json: async () => (yol === 'media' ? { id: 'MEDYA1' } : { messages: [{ id: `wamid.G${++n}` }] }) }; }) as unknown as typeof fetch;
    const wa = metaWhatsappGondericisi({ WHATSAPP_TELEFON_KIMLIGI: '123', WHATSAPP_ERISIM_JETONU: 'jeton' }, getir)!;
    expect(metaWhatsappGondericisi({})).toBeNull();
    process.env.YATONET_TEST_ALICILARI = '+905390007701,+905390007702';
    await o.sup.query(`INSERT INTO gelen_ileti (saglayici_kimligi, gonderen, gonderen_turu, icerik_turu, metin, alinma_zamani, aktarim_son_zamani) VALUES ('wamid.P1', '905390007701', 'Kayıtsız', 'Metin', 'Merhaba', now(), now())`);
    await whatsappKuyrugaAl(o.db, { olay: 'wa-deneme-1', telefon: '+905390007701', konu: 'BLD-66', metin: 'Pencere içi metin' });
    await whatsappKuyrugaAl(o.db, { olay: 'wa-deneme-2', telefon: '+905390007702', konu: 'BLD-12', metin: 'Pencere dışı metin' });
    const b = { db: o.db, sms: o.sms, eposta: o.posta, whatsapp: wa } as unknown as Parameters<typeof kuyrukIsle>[0];
    // Mesai saatinde önceki testlerin e-postaları da hemen planlanır; 50 kayıtlık sınır WhatsApp iletilerini dışarıda bırakmasın.
    await kuyrukIsle(b, new Date(), 1000);
    expect(istekler.find((x) => (x.govde as { to?: string }).to === '+905390007701')?.govde).toMatchObject({ type: 'text', text: { body: 'Pencere içi metin' } });
    expect(istekler.find((x) => (x.govde as { to?: string }).to === '+905390007702')?.govde).toMatchObject({ type: 'template', template: { name: 'lgm_genel_v2', components: [{ parameters: [{ text: 'Pencere dışı metin' }] }] } });
    const g = (await o.sup.query(`SELECT olay_anahtari, saglayici_kimligi, durum FROM gonderim WHERE olay_anahtari IN ('wa-deneme-1', 'wa-deneme-2') ORDER BY olay_anahtari`)).rows;
    expect(g.map((x) => x.durum)).toEqual(['Gönderildi', 'Gönderildi']); expect(g[0].saglayici_kimligi).toMatch(/^wamid\.G/);
    await whatsappDurumIsle(o.db, [{ kimlik: g[0].saglayici_kimligi, durum: 'delivered', zaman: new Date() }, { kimlik: g[0].saglayici_kimligi, durum: 'read', zaman: new Date() }, { kimlik: g[1].saglayici_kimligi, durum: 'failed', zaman: new Date(), hata: 'Re-engagement message' }]);
    expect((await o.sup.query(`SELECT olay_anahtari, durum, teslim_hatasi, okunma_zamani IS NOT NULL okundu FROM gonderim WHERE olay_anahtari IN ('wa-deneme-1', 'wa-deneme-2') ORDER BY olay_anahtari`)).rows).toEqual([{ olay_anahtari: 'wa-deneme-1', durum: 'Okundu', teslim_hatasi: null, okundu: true }, { olay_anahtari: 'wa-deneme-2', durum: 'Başarısız', teslim_hatasi: 'Re-engagement message', okundu: false }]);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari LIKE 'wa-teslim-basarisiz:%' AND kullanici_ref = $1`, [o.K.opm])).rowCount).toBeGreaterThanOrEqual(1);
    delete process.env.YATONET_TEST_ALICILARI;
  });

  it('WhatsApp belgesi hasar paylaşım kapısından geçmeden kuyruğa girmez; dosya tarafına gider', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Rapor','Teknik Rapor','Gizli','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    const sv = (await o.sup.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum, onay_zamani) VALUES ($1,1,'rapor.pdf','pdf',10,'x','yok/rapor','Sistem',$2,'Yürürlükte',now()) RETURNING kimlik`, [be, o.K.ds])).rows[0].kimlik;
    expect(await whatsappBelgeKuyrugaAl(o.db, { olay: 'wa-belge-1', telefon: '+905390008801', dosya: d.kimlik, konu: 'Rapor', metin: 'Rapor', ekler: [sv] })).toMatch(/paylaşım talebi/);
    const tel = (await o.sup.query(`SELECT telefon FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif AND telefon IS NOT NULL LIMIT 1`, [d.kimlik])).rows[0].telefon;
    expect(await whatsappBelgeKuyrugaAl(o.db, { olay: 'wa-belge-2', telefon: tel, dosya: d.kimlik, konu: 'Rapor', metin: 'Rapor', ekler: [sv] })).toBeNull();
    expect((await o.sup.query(`SELECT kanal, ek_surumler FROM gonderim WHERE olay_anahtari = 'wa-belge-2'`)).rows[0]).toEqual({ kanal: 'WhatsApp', ek_surumler: [sv] });
  });
});

describe('Görüşme kaydını durdurma ve özet (YG-1520)', () => {
  it('Dosya Sorumlusu itirazda kaydı durdurur; özet dosyaya girilir ve karşı tarafa gider', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const rol = (await o.sup.query(`SELECT taraf_rolu FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif AND (eposta IS NOT NULL OR telefon IS NOT NULL) LIMIT 1`, [d.kimlik])).rows[0].taraf_rolu;
    const sk = (await o.sup.query(`INSERT INTO gorusme_ses_kaydi (dosya_ref, kayit_dosyasi_ref, yon, karsi_taraf_rolu, gorusme_zamani, anons_yapildi, itiraz_edildi, kayit_durduruldu, olusturan) VALUES ($1,$4,'Gelen',$2,now(),true,false,false,$3) RETURNING kimlik`, [d.kimlik, rol, o.K.ds, (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Ses','Görüşme Ses Kaydı','Gizli','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik])).rows[0].kimlik;
    const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/ses-kaydi/${sk}/durdur`, await o.gir('tu'), {})).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/ses-kaydi/${sk}/durdur`, ds, {})).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/ses-kaydi/${sk}/durdur`, ds, {})).statusCode).toBe(409);
    expect((await o.sup.query(`SELECT kayit_durduruldu, itiraz_edildi, durduran_ref FROM gorusme_ses_kaydi WHERE kimlik = $1`, [sk])).rows[0]).toEqual({ kayit_durduruldu: true, itiraz_edildi: true, durduran_ref: o.K.ds });
    const z = await o.ist('POST', `/api/ses-kaydi/${sk}/ozet`, ds, { ozet: 'Teslim tarihi 10 Aralık olarak teyit edildi.' }); expect(z.statusCode, z.body).toBe(200); expect(z.json().gonderildi).toBe(true);
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1`, [`gorusme-ozeti:${sk}`])).rows[0].metin).toBe('Teslim tarihi 10 Aralık olarak teyit edildi.');
  });
});

// DNT-174…DNT-194 (CEO 22.12.2026 bildirim denetimi): kuyruk işçisi, kanal ve gizlilik düzeltmelerinin kalıcı testleri.
type Giden = { hedef: string; metin: string; ek?: unknown };
const sahte = () => { const l: Giden[] = []; return { l, g: { async gonder(h: string, m: string, ek?: unknown) { l.push({ hedef: h, metin: m, ek }); return '' as unknown as void; } } }; };
const bag = (x: Partial<Baglam>): Baglam => ({ db: o.db, sms: sahte().g, eposta: sahte().g, anahtar: 'ab'.repeat(32), guvenliCerez: false, webAdresi: 'http://x', ...x } as Baglam);
const temizle = () => o.sup.query(`UPDATE gonderim SET durum = 'Gönderildi' WHERE durum = 'Bekliyor'`);
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
const VT = 'yatonet360_test130';

describe('Bildirim kuyruğu denetimi (DNT-174…DNT-194)', () => {
  it('DNT-182: bağlantı tur ortasında koparsa gönderilmiş ileti Gönderildi kalır, izi yazılmıştır ve yeniden gitmez', async () => {
    await temizle();
    const T = new Date('2026-11-04T07:00:00Z'); const a = randomUUID();
    for (const n of [1, 2]) await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, plan_zamani) VALUES ($1,'E-posta',$2,'K2','K2 ileti',$3)`, [`dnt182:${n}:${a}`, `dnt182-${n}-${a}@ornek.com`, new Date(T.getTime() + n * 1000)]);
    const giden: Giden[] = []; let kes!: () => void; const kesildi = new Promise<void>((r) => { kes = r; });
    const posta = { async gonder(h: string, m: string) { giden.push({ hedef: h, metin: m }); if (giden.length === 2) { await kesildi; throw new Error('bağlantı yok'); } } };
    const ayri = new pg.Pool({ host: 'localhost', user: 'yatonet_uygulama', password: ortamOku().YATONET_DB_PAROLA, database: VT, max: 2 }); ayri.on('error', () => {}); ayri.on('connect', (cl) => { cl.on('error', () => {}); });
    const islem = kuyrukIsle(bag({ db: ayri, eposta: posta }), new Date(T.getTime() + 60_000)).then(() => 'tamam', (e) => `hata: ${(e as Error).message}`);
    while (giden.length < 2) await bekle(20);
    await o.sup.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND usename = 'yatonet_uygulama' AND state LIKE 'idle in transaction%'`, [VT]); // süreç veya bağlantı kesintisi
    kes(); expect(await islem).toMatch(/^hata/); await ayri.end().catch(() => {});
    const ilk = (await o.sup.query(`SELECT kimlik, durum FROM gonderim WHERE olay_anahtari = $1`, [`dnt182:1:${a}`])).rows[0];
    expect(ilk.durum).toBe('Gönderildi');
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Entegrasyon Çağrısı' AND sonuc = 'Başarılı'`, [ilk.kimlik])).rows[0].n).toBe(1);
    const yeni = sahte(); await kuyrukIsle(bag({ eposta: yeni.g }), new Date(T.getTime() + 120_000));
    expect(yeni.l.map((x) => x.hedef)).toEqual([`dnt182-2-${a}@ornek.com`]);
  });

  it('DNT-184: Kritik ileti 09:00 yığınının (50+) önünde gider', async () => {
    await temizle();
    const T = new Date('2026-11-05T06:00:00Z'); const a = randomUUID();
    await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, plan_zamani) SELECT 'dnt184:' || g || ':' || $2, 'E-posta', 'dnt184-' || g || '@ornek.com', 'Toplu', 'Ertelenmiş', $1 FROM generate_series(1, 60) g`, [T, a]);
    await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, oncelik, plan_zamani) VALUES ($1,'SMS','+905550007070','ACİL','Acil ileti','Kritik',$2)`, [`dnt184-kritik:${a}`, new Date(T.getTime() + 5000)]);
    const s = sahte();
    expect(await kuyrukIsle(bag({ sms: s.g }), new Date(T.getTime() + 10_000))).toBe(50);
    expect((await o.sup.query(`SELECT durum FROM gonderim WHERE olay_anahtari = $1`, [`dnt184-kritik:${a}`])).rows[0].durum).toBe('Gönderildi');
    expect(s.l.map((x) => x.hedef)).toEqual(['+905550007070']);
  });

  // Sahte Meta (fetch) ve sahte veri tabanı: gönderici birim testleri.
  const getirKayit = (medyaHata = false, belgeHata = false) => {
    const istekler: { yol: string; govde: any }[] = [];
    const getir = (async (adres: string, s: { body: unknown }) => {
      const yol = String(adres).split('/').pop()!; const govde = typeof s.body === 'string' ? JSON.parse(s.body) : 'FormData'; istekler.push({ yol, govde });
      if (yol === 'media') return medyaHata ? { ok: false, status: 500, json: async () => ({ error: { message: 'medya yüklenemedi' } }) } : { ok: true, status: 200, json: async () => ({ id: 'MEDYA1' }) };
      if (belgeHata && govde.type === 'document') return { ok: false, status: 500, json: async () => ({ error: { message: 'belge iletisi gitmedi' } }) };
      return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.${istekler.length}` }] }) };
    }) as unknown as typeof fetch;
    return { istekler, getir };
  };
  const sahteDb = (pencere: boolean, kayit: unknown[][] = []) => ({ query: async (sql: string, p: unknown[]) => {
    kayit.push(p);
    if (/FROM gelen_ileti/.test(sql)) return { rowCount: pencere ? 1 : 0, rows: pencere ? [{}] : [] };
    if (/FROM whatsapp_sablonu/.test(sql)) return { rowCount: 1, rows: [{ meta_adi: `lgm_bld_26_${p[1]}`, parametreler: ['Dosya No'], bld_kodu: 'BLD-26' }] };
    if (/FROM sablon_metni/.test(sql)) return { rowCount: 1, rows: [{ metin: p[1] === 'tr' ? 'LİMİT GLOBAL MARINE: [Dosya No] numaralı dosyanız için ödeme talebi iletilmiştir.' : 'LİMİT GLOBAL MARINE: A payment request has been issued for file [File No].' }] };
    return { rowCount: 0, rows: [] };
  } });
  const META = { WHATSAPP_TELEFON_KIMLIGI: '1', WHATSAPP_ERISIM_JETONU: 'x' };

  it('DNT-185, DNT-186: yerel numara E.164 olur; oturum penceresindeki serbest metinden tutar süzülür', async () => {
    const { istekler, getir } = getirKayit();
    await metaWhatsappGondericisi(META, getir)!.gonder(sahteDb(true) as never, { telefon: '0532 123 45 67', metin: 'LİMİT GLOBAL MARINE: Ödeme talebi 1.500,00 EUR tutarındadır.', konu: 'BLD-26' });
    expect(istekler[0]!.govde.to).toBe('+905321234567');
    expect(istekler[0]!.govde.text.body).not.toContain('1.500,00');
    expect(istekler[0]!.govde.text.body).toContain('Ödeme talebi');
  });

  it('DNT-185: şablon dili numara önekinden değil alıcının dilinden seçilir (+90 numaralı İngilizce alıcı)', async () => {
    const { istekler, getir } = getirKayit(); const kayit: unknown[][] = [];
    await metaWhatsappGondericisi(META, getir)!.gonder(sahteDb(false, kayit) as never, { telefon: '+905321234567', metin: 'LİMİT GLOBAL MARINE: A payment request has been issued for file LGM-2026-12-0001.', konu: 'BLD-26', dil: 'en' });
    expect(istekler).toHaveLength(1);
    expect(istekler[0]!.govde.template).toMatchObject({ name: 'lgm_bld_26_en', language: { code: 'en' }, components: [{ parameters: [{ text: 'LGM-2026-12-0001' }] }] });
  });

  it('DNT-183: ek yüklenemezse metin hiç gitmez; belge iletisi düşerse yeniden denemede metin tekrar gitmez', async () => {
    const yol = join(tmpdir(), `dnt183_${randomUUID()}.pdf`); writeFileSync(yol, '%PDF-1.4 deneme');
    const ileti = { telefon: '+905321234567', metin: 'Belgeniz ektedir.', konu: 'BLD-26', ekler: [{ ad: 'a.pdf', yol }] };
    const m = getirKayit(true); const w = metaWhatsappGondericisi(META, m.getir)!;
    for (let n = 0; n < 2; n++) await expect(w.gonder(sahteDb(true) as never, ileti)).rejects.toThrow(/medya/);
    expect(m.istekler.filter((x) => x.yol === 'messages')).toHaveLength(0);
    const b2 = getirKayit(false, true); const w2 = metaWhatsappGondericisi(META, b2.getir)!;
    const h = await w2.gonder(sahteDb(true) as never, ileti).then(() => null, (e) => e as Error & { metinKimligi?: string });
    expect(h?.metinKimligi).toMatch(/^wamid\./);
    const b3 = getirKayit(); const id = await metaWhatsappGondericisi(META, b3.getir)!.gonder(sahteDb(true) as never, { ...ileti, metinKimligi: h!.metinKimligi });
    expect(id).toBe(h!.metinKimligi);
    expect(b3.istekler.filter((x) => x.yol === 'messages').map((x) => x.govde.type)).toEqual(['document']);
  });

  it('DNT-183: kuyruk, belge iletisi düşen WhatsApp gönderiminde metin kimliğini yazar; yeniden denemede metin tekrar gitmez', async () => {
    await temizle(); process.env.YATONET_TEST_ALICILARI = '+905390007799';
    const olay = `dnt183:${randomUUID()}`;
    await whatsappKuyrugaAl(o.db, { olay, telefon: '+905390007799', konu: 'BLD-26', metin: 'Belgeniz ektedir.' });
    const cagri: (string | null | undefined)[] = [];
    const wa = { gercekSaglayici: true as const, async gonder(_db: unknown, i: { metinKimligi?: string | null }) { cagri.push(i.metinKimligi); if (cagri.length === 1) throw Object.assign(new Error('WhatsApp: belge iletisi gitmedi'), { metinKimligi: 'wamid.METIN' }); return i.metinKimligi ?? 'wamid.YENI'; } };
    await kuyrukIsle(bag({ whatsapp: wa }), new Date());
    expect((await o.sup.query(`SELECT durum, saglayici_kimligi FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0]).toEqual({ durum: 'Bekliyor', saglayici_kimligi: 'wamid.METIN' });
    await kuyrukIsle(bag({ whatsapp: wa }), new Date(Date.now() + 120_000));
    expect(cagri).toEqual([null, 'wamid.METIN']);
    expect((await o.sup.query(`SELECT durum FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0].durum).toBe('Gönderildi');
    delete process.env.YATONET_TEST_ALICILARI;
  });

  it('DNT-174, DNT-175: geçersiz e-posta ve telefonda alternatif zinciri bir halkada durur; Kritik görev alıcı ve kanal başına saatte bir açılır, görev iletisinin hatası görev açmaz', async () => {
    await temizle();
    await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = '+905550003333' WHERE kimlik = $1`, [o.K.oy]);
    const olay = `dnt174:${randomUUID()}`;
    const kartSay = async () => (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Kritik Bildirim Teslim Hatası'`)).rows[0].n as number;
    const once = await kartSay();
    await bildir(o.db, { olay, kullanicilar: [o.K.oy!], baslik: 'Kritik Döngü', eposta: true, oncelik: 'Kritik' });
    const hatali = { async gonder() { throw Object.assign(new Error('Geçersiz alıcı'), { kalici: true }); } };
    for (let t = 1; t <= 6; t++) await kuyrukIsle(bag({ sms: hatali, eposta: hatali }), new Date(Date.now() + t * 60_000), 500);
    const l = (await o.sup.query(`SELECT kanal, durum FROM gonderim WHERE olay_anahtari LIKE $1 ORDER BY olusturma_zamani`, [`${olay}%`])).rows;
    expect(l).toEqual([{ kanal: 'E-posta', durum: 'Başarısız' }, { kanal: 'SMS', durum: 'Başarısız' }]);
    expect(await kartSay() - once).toBe(2); // E-posta ve SMS için birer görev; görev e-postalarının hatası yeni görev açmadı
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE durum = 'Bekliyor' AND olay_anahtari NOT LIKE 'kanal-kesinti:%'`)).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = 'İletişim Bilginizi Kontrol Ediniz' AND olay_anahtari = $2`, [o.K.oy, `iletisim-kontrol:${olay}`])).rows[0].n).toBe(1);
  });

  it('DNT-174: "invalid" geçen sağlayıcı hatası kalıcı sayılmaz; sağlayıcı kesintisinde ileti başına görev değil tek Kanal Kesintisi bildirimi', async () => {
    await temizle();
    expect(kaliciHata(new Error('Invalid login: 535 Authentication failed'))).toBe(false);
    expect(kaliciHata(new Error('invalid recipient'))).toBe(true);
    const a = randomUUID(); const T = Date.now();
    await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, oncelik, plan_zamani) SELECT 'dnt174k:' || g || ':' || $1, 'E-posta', 'dnt174k-' || g || '@ornek.com', 'Kritik', 'Kritik ileti', 'Kritik', now() FROM generate_series(1, 5) g`, [a]);
    const kesik = { async gonder() { throw new Error('Invalid login: 535 Authentication failed'); } };
    for (const dk of [1, 3, 10]) await kuyrukIsle(bag({ eposta: kesik }), new Date(T + dk * 60_000), 500);
    const l = (await o.sup.query(`SELECT kimlik, durum, kok_neden FROM gonderim WHERE olay_anahtari LIKE $1`, [`dnt174k:%:${a}`])).rows;
    expect(l.map((x) => [x.durum, x.kok_neden])).toEqual(Array(5).fill(['Başarısız', 'Sağlayıcı veya bağlantı hatası']));
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Kritik Bildirim Teslim Hatası' AND nesne_kimligi = ANY($1::text[])`, [l.map((x) => x.kimlik)])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE 'kanal-kesinti:E-posta:%'`, [o.K.bim])).rows[0].n).toBe(1);
  });

  it('DNT-190: portal hesabı olmayan alıcıya giden ileti kalıcı düşünce Dosya Sorumlusu haberdar olur', async () => {
    await temizle();
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const g = (await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, dosya_ref) VALUES ($1,'SMS','+905550009090','Bilgi','Bilgi',$2) RETURNING kimlik`, [`dnt190:${randomUUID()}`, d.kimlik])).rows[0].kimlik;
    await kuyrukIsle(bag({ sms: { async gonder() { throw new Error('unknown number'); } } }), new Date(Date.now() + 60_000), 500);
    expect((await o.sup.query(`SELECT durum, son_hata, deneme, plan_zamani, olusturma_zamani, now() simdi FROM gonderim WHERE kimlik = $1`, [g])).rows[0]).toMatchObject({ durum: 'Başarısız' });
    expect((await o.sup.query(`SELECT baslik FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [o.K.ds, `teslim-basarisiz:${g}`])).rows).toEqual([{ baslik: '⚠ Dış İleti Ulaştırılamadı' }]);
  });

  it('DNT-190 (kök neden): turdan hemen önce, aynı milisaniyede kuyruğa giren ileti aynı turda işlenir (tur başı milisaniyeye kırpılmaz)', async () => {
    await temizle();
    // İleti tur başından hemen önce eklenir ve kayıt zamanı, tur başını okuyan sorgunun okuduğu saatle mikro saniyesine kadar eşitlenir (en kötü durum: aynı an).
    // Eski kodda tur başı JS Date'e (milisaniye) kırpıldığından bu ileti turdan düşüyor, "Bekliyor" kalıyordu (CI 17:00 UTC hatası).
    const a = randomUUID(); let n = 0;
    const sarmal = { connect: async () => {
      const c = await o.db.connect() as pg.PoolClient & Record<string, unknown>; const q = c.query.bind(c); const birak = c.release; let ilk = true;
      c.query = ((...x: Parameters<typeof q>) => {
        if (!ilk || !/clock_timestamp\(\)/.test(String(x[0]))) return q(...x);
        ilk = false; const olay = `dnt190ms:${++n}:${a}`;
        return q(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin) VALUES ($1,'E-posta',$2,'Ms','Ms ileti')`, [olay, `dnt190ms-${n}@ornek.com`])
          .then(() => q(`WITH z AS (SELECT clock_timestamp() c), u AS (UPDATE gonderim SET olusturma_zamani = (SELECT c FROM z) WHERE olay_anahtari = '${olay}') ${String(x[0]).replace('clock_timestamp()', '(SELECT c FROM z)')}`));
      }) as typeof q;
      c.release = ((h?: Error | boolean) => { delete (c as Record<string, unknown>).query; c.release = birak; return birak(h); }) as typeof birak;
      return c;
    } };
    const s = sahte();
    for (let t = 0; t < 5; t++) await kuyrukIsle(bag({ db: sarmal as never, eposta: s.g }), new Date(Date.now() + 60_000), 500);
    expect((await o.sup.query(`SELECT durum, count(*)::int n FROM gonderim WHERE olay_anahtari LIKE $1 GROUP BY durum`, [`dnt190ms:%:${a}`])).rows).toEqual([{ durum: 'Gönderildi', n: 5 }]);
  });

  it('DNT-176: mesai dışı birleştirme, gönderilmekte olan (kilitli) satıra yazmaz; yeni bildirim ayrı kayıtla kuyrukta kalır (iki gerçek bağlantı)', async () => {
    await temizle();
    const GECE = new Date('2026-11-03T20:00:00Z'); // Salı 23:00 TSİ
    await bildir(o.db, { olay: `dnt176-1:${randomUUID()}`, kullanicilar: [o.K.ds!], baslik: 'Yarış Bir', eposta: true }, GECE);
    const r1 = (await o.sup.query(`SELECT kimlik, plan_zamani FROM gonderim WHERE kullanici_ref = $1 AND durum = 'Bekliyor'`, [o.K.ds])).rows;
    expect(r1).toHaveLength(1);
    let birak!: () => void; const kapi = new Promise<void>((r) => { birak = r; });
    const giden: Giden[] = [];
    const posta = { async gonder(h: string, m: string) { giden.push({ hedef: h, metin: m }); await kapi; } };
    const islem = kuyrukIsle(bag({ eposta: posta }), new Date(new Date(r1[0].plan_zamani).getTime() + 60_000)); // birinci bağlantı: satırı kilitler, gönderimde bekler
    while (!giden.length) await bekle(20);
    let bitti = false;
    const ikinci = bildir(o.db, { olay: `dnt176-2:${randomUUID()}`, kullanicilar: [o.K.ds!], baslik: 'Yarış İki', eposta: true }, GECE).then(() => { bitti = true; }); // ikinci bağlantı
    for (let n = 0; n < 100 && !bitti; n++) await bekle(20);
    expect(bitti).toBe(true); // kilitli satırı beklemedi
    birak(); await islem; await ikinci;
    expect(giden.map((x) => x.metin)).toEqual(['Yarış Bir']);
    expect((await o.sup.query(`SELECT durum, metin FROM gonderim WHERE kimlik = $1`, [r1[0].kimlik])).rows[0]).toEqual({ durum: 'Gönderildi', metin: 'Yarış Bir' });
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE kullanici_ref = $1 AND durum = 'Bekliyor'`, [o.K.ds])).rows).toEqual([{ metin: 'Yarış İki' }]);
  });

  const yatSahibi = async () => (await o.sup.query(`SELECT kimlik, cep_telefonu FROM kullanici_hesabi WHERE e_posta = 'yatsahibi@deneme.yatonet.local'`)).rows[0] as { kimlik: string; cep_telefonu: string };
  const pazarlamaIletisi = async (kanal: string, metin: string) => (await o.sup.query(`INSERT INTO pazarlama_iletisi (konu, metin_tr, kanallar, hazirlayan_ref, durum) VALUES ('Kampanya',$2, ARRAY[$3], $1, 'Onaylandı') RETURNING kimlik`, [o.K.mpm, metin, kanal])).rows[0].kimlik as string;

  it('DNT-177, WA-PZR-1: yalnız WhatsApp onayı olan kişiye ticari ileti SMS ile gitmez; kuyrukta kalan WhatsApp pazarlama kaydı da başka kanala geçmez', async () => {
    await temizle(); const y = await yatSahibi();
    await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu) VALUES ($1, 'Ticari elektronik ileti onayı', 'WhatsApp', 'Test', 'R00')`, [y.kimlik]);
    const id = await pazarlamaIletisi('WhatsApp', 'Yaz kampanyası. '.repeat(25));
    const { pazarlamaGonder } = await import('../src/pazarlama.js');
    await pazarlamaGonder(o.db, id, o.K.mpm!, 'http://x', 'ab'.repeat(32));
    expect((await o.sup.query(`SELECT sonuc, neden FROM pazarlama_gonderimi WHERE ileti_ref = $1 AND kisi_ref = $2`, [id, y.kimlik])).rows).toEqual([{ sonuc: 'Engellendi', neden: 'Pazarlama iletisi WhatsApp kanalından gönderilmez' }]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari LIKE $1`, [`pazarlama:${id}:%`])).rows[0].n).toBe(0);
    // Önceden kuyruğa girmiş WhatsApp pazarlama kaydı: SMS'e düşmez, kayıtla durur.
    const olay = `pazarlama:${id}:${y.kimlik}:WhatsApp`;
    await whatsappKuyrugaAl(o.db, { olay, telefon: y.cep_telefonu, konu: 'Kampanya', metin: 'Yaz kampanyası.' });
    const s = sahte(); await kuyrukIsle(bag({ sms: s.g }), new Date(Date.now() + 60_000), 500);
    expect(s.l.filter((x) => x.metin.includes('Yaz kampanyası'))).toHaveLength(0);
    const g = (await o.sup.query(`SELECT kimlik, durum, son_hata FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0];
    expect(g).toMatchObject({ durum: 'Başarısız', son_hata: 'Engellendi: pazarlama iletisi WhatsApp kanalından gönderilmez (WA-PZR-1)' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Dış İleti Durduruldu' AND nesne_kimligi = $1`, [g.kimlik])).rows[0].n).toBe(1);
  });

  it('DNT-177: WhatsApp yedeği SMS olduğunda da 300 karakter sınırı ve sağlayıcı kimliği uygulanır', async () => {
    await temizle(); const olay = `dnt177-sms:${randomUUID()}`;
    await whatsappKuyrugaAl(o.db, { olay, telefon: '+905390001777', konu: 'BLD-12', metin: `Dosyanız için yeni bir adım vardır. ${'Ayrıntı metni burada yer alır. '.repeat(15)}` });
    const l: Giden[] = []; const sms = { async gonder(h: string, m: string) { l.push({ hedef: h, metin: m }); return 'IS-177'; } };
    await kuyrukIsle(bag({ sms }), new Date(Date.now() + 60_000), 500);
    expect(l.find((x) => x.hedef === '+905390001777')?.metin.length).toBeLessThanOrEqual(300);
    expect((await o.sup.query(`SELECT durum, saglayici_kimligi FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0]).toEqual({ durum: 'Gönderildi', saglayici_kimligi: 'IS-177' });
  });

  it('DNT-179: ret bağlantısıyla onay geri alınınca kuyruktaki ticari ileti gönderim anında durdurulur', async () => {
    await temizle(); const y = await yatSahibi();
    await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu) VALUES ($1, 'Ticari elektronik ileti onayı', 'SMS', 'Test', 'R00')`, [y.kimlik]);
    const id = await pazarlamaIletisi('SMS', 'Kış bakım kampanyamız başladı.');
    const { pazarlamaGonder } = await import('../src/pazarlama.js'); const { retBaglantisi } = await import('../src/mobil.js');
    expect((await pazarlamaGonder(o.db, id, o.K.mpm!, 'http://x', 'ab'.repeat(32))).kuyruk).toBeGreaterThanOrEqual(1);
    const ret = await o.s.inject({ method: 'GET', url: retBaglantisi('', 'ab'.repeat(32), y.kimlik, 'SMS') });
    expect(ret.statusCode, ret.body).toBe(200);
    const s = sahte(); await kuyrukIsle(bag({ sms: s.g }), new Date(Date.now() + 7 * 86_400_000), 500);
    expect(s.l.filter((x) => x.metin.includes('Kış bakım'))).toHaveLength(0);
    expect((await o.sup.query(`SELECT durum, son_hata FROM gonderim WHERE olay_anahtari = $1`, [`pazarlama:${id}:${y.kimlik}:SMS`])).rows[0]).toEqual({ durum: 'Başarısız', son_hata: 'İzin geri alındı: ticari ileti onayı gönderim anında geçerli değil' });
  });

  const dosyaBelgesi = async (dosya: string, depo = 'yok/rapor') => {
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($3,'Teknik Rapor','Gizli','Dosya',$1,'Sistem',(now() AT TIME ZONE 'Europe/Istanbul')::date,$2) RETURNING kimlik`, [dosya, o.K.ds, `Rapor ${randomUUID().slice(0, 8)}`])).rows[0].kimlik as string;
    const sv = (await o.sup.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, yukleyen_ref, durum, onay_zamani) VALUES ($1,1,'rapor.pdf','pdf',10,'x',$3,'Sistem',$2,'Yürürlükte',now()) RETURNING kimlik`, [be, o.K.ds, depo])).rows[0].kimlik as string;
    return { be, sv };
  };
  const dosyaKur = async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const eposta = (await o.sup.query(`SELECT eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND aktif AND eposta IS NOT NULL AND taraf_rolu <> 'Sigorta Şirketi' LIMIT 1`, [d.kimlik])).rows[0].eposta as string;
    return { d, eposta };
  };

  it('DNT-187: gizlilik kapısı dış iletiyi durdurunca denetim izine "Dış İleti Durduruldu" yazılır (hedef maskeli)', async () => {
    const olay = `dnt187:${randomUUID()}`;
    expect(await disGonder(o.db, { olay, eposta: 'kim@ornek.com', konu: 'Bilgi', metin: 'Bulgu LGM-2026-12-0001-B001 ayrıntısı ektedir.' })).toBe(false);
    const iz = (await o.sup.query(`SELECT sonuc, gerekce, yeni_deger FROM denetim_izi WHERE eylem = 'Dış İleti Durduruldu' AND nesne_kimligi = $1`, [olay])).rows;
    expect(iz).toHaveLength(1); expect(iz[0].sonuc).toBe('Başarısız'); expect(iz[0].gerekce).toBeTruthy();
    expect(JSON.stringify(iz[0].yeni_deger)).not.toContain('kim@ornek.com');
  });

  it('DNT-189: başarısız ekli ileti, dosya tarafı olmayan yeni adrese yeniden çalıştırılamaz; dosya tarafına çalıştırılabilir', async () => {
    const { d, eposta } = await dosyaKur(); const { sv } = await dosyaBelgesi(d.kimlik);
    const g = (await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, durum, deneme, son_hata, kok_neden, ek_surumler, dosya_ref) VALUES ($1,'E-posta','yanlis@ornek.com','Rapor','Rapor ektedir.','Başarısız',3,'Kalıcı hata','Geçersiz veya engelli hedef',$2,$3) RETURNING kimlik`, [`dnt189:${randomUUID()}`, [sv], d.kimlik])).rows[0].kimlik;
    const bim = await o.gir('bim');
    const r = await o.ist('POST', `/api/gonderim/${g}/yeniden`, bim, { hedef: 'baska.kisi@ornek.com', kokNeden: 'Yanlış iletişim bilgisi', gerekce: 'Adres düzeltildi' });
    expect(r.statusCode, r.body).toBe(409); expect(r.json().hata).toMatch(/paylaşım/);
    expect((await o.sup.query(`SELECT durum, hedef FROM gonderim WHERE kimlik = $1`, [g])).rows[0]).toEqual({ durum: 'Başarısız', hedef: 'yanlis@ornek.com' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Gönderim Yeniden Çalıştırma Reddedildi' AND nesne_kimligi = $1`, [g])).rows[0].n).toBe(1);
    const t = await o.ist('POST', `/api/gonderim/${g}/yeniden`, bim, { hedef: eposta, kokNeden: 'Yanlış iletişim bilgisi', gerekce: 'Dosya tarafının adresi' });
    expect(t.statusCode, t.body).toBe(200);
  });

  it('DNT-193: bekleme sırasında imha edilen ya da kritik depodaki ek gönderim anında iletiyi durdurur; Dosya Sorumlusu haberdar olur', async () => {
    await temizle();
    const { d, eposta } = await dosyaKur(); const a = await dosyaBelgesi(d.kimlik); const k = await dosyaBelgesi(d.kimlik, 'kritik/x');
    const ins = async (sv: string) => (await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, ek_surumler, dosya_ref) VALUES ($1,'E-posta',$2,'Rapor','Rapor ektedir.',$3,$4) RETURNING kimlik`, [`dnt193:${randomUUID()}`, eposta, [sv], d.kimlik])).rows[0].kimlik as string;
    const g1 = await ins(a.sv); const g2 = await ins(k.sv);
    await o.sup.query(`UPDATE belge SET imha_zamani = now() WHERE kimlik = $1`, [a.be]);
    const p = sahte(); await kuyrukIsle(bag({ eposta: p.g }), new Date(Date.now() + 60_000), 500);
    // Mesai içinde dosya açılışının kendi iletileri de gider; yalnız ekli iletiler sayılır.
    expect(p.l.filter((x) => x.hedef === eposta && Array.isArray(x.ek) && x.ek.length > 0)).toHaveLength(0);
    const l = (await o.sup.query(`SELECT kimlik, durum, son_hata FROM gonderim WHERE kimlik = ANY($1::uuid[])`, [[g1, g2]])).rows;
    expect(l.map((x) => x.durum)).toEqual(['Başarısız', 'Başarısız']);
    expect(l.find((x) => x.kimlik === g1).son_hata).toMatch(/imha/); expect(l.find((x) => x.kimlik === g2).son_hata).toMatch(/kritik/);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = ANY($2::text[])`, [o.K.ds, [`ek-durduruldu:${g1}`, `ek-durduruldu:${g2}`]])).rows[0].n).toBe(2);
  });

  it('DNT-194: ek listesi iletiyle aynı komutta yazılır; var olan (gönderilmiş) kaydın eki sonradan değişmez', async () => {
    const { d, eposta } = await dosyaKur(); const a = await dosyaBelgesi(d.kimlik); const b2 = await dosyaBelgesi(d.kimlik);
    const olay = `dnt194:${randomUUID()}`;
    expect(await disGonder(o.db, { olay, eposta, konu: 'Rapor', metin: 'Rapor ektedir.', acil: true, ekler: [a.sv] })).toBe(true);
    expect((await o.sup.query(`SELECT ek_surumler FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0].ek_surumler).toEqual([a.sv]);
    await o.sup.query(`UPDATE gonderim SET durum = 'Gönderildi' WHERE olay_anahtari = $1`, [olay]);
    await disGonder(o.db, { olay, eposta, konu: 'Rapor', metin: 'Rapor ektedir.', acil: true, ekler: [b2.sv] });
    expect((await o.sup.query(`SELECT ek_surumler FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0].ek_surumler).toEqual([a.sv]);
  });

  it('DNT-192: gönderim kişi dizini ve Kritik öncelikli kuyruk dizini vardır; tümünü okundu sorgusu kişi dizinini kullanır', async () => {
    const d = (await o.sup.query(`SELECT indexname FROM pg_indexes WHERE tablename = 'gonderim' AND indexname IN ('gonderim_kullanici', 'gonderim_kuyruk_oncelik', 'gonderim_dosya') ORDER BY 1`)).rows.map((r) => r.indexname);
    expect(d).toEqual(['gonderim_dosya', 'gonderim_kullanici', 'gonderim_kuyruk_oncelik']);
    await o.sup.query(`SET enable_seqscan = off`);
    try {
      const p = (await o.sup.query(`EXPLAIN SELECT 1 FROM gonderim WHERE kullanici_ref = $1`, [o.K.ds])).rows.map((r) => r['QUERY PLAN']).join(' ');
      expect(p).toContain('gonderim_kullanici');
    } finally { await o.sup.query(`RESET enable_seqscan`); }
  });

  it('BLD-K1: WhatsApp seçen kullanıcıya WhatsApp hattı bağlı değilken ileti e-postayla gider; e-postası yoksa SMS', async () => {
    await temizle();
    const y = (await o.sup.query(`UPDATE kullanici_hesabi SET bildirim_kanali = 'WhatsApp' WHERE e_posta = 'yatsahibi@deneme.yatonet.local' RETURNING kimlik, e_posta, cep_telefonu`)).rows[0];
    try {
      const olay = `bldk1:${randomUUID()}`;
      await bildir(o.db, { olay, kullanicilar: [y.kimlik], baslik: 'Uzun Bildirim', ozet: 'Ayrıntı '.repeat(60), eposta: true, oncelik: 'Kritik' });
      expect((await o.sup.query(`SELECT kanal, hedef FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows).toEqual([{ kanal: 'E-posta', hedef: y.e_posta }]);
      // Hat bağlıyken WhatsApp kanalında kuyruğa girmiş kayıt: hat koptuysa e-postayla gider.
      const olay2 = `bldk1-wa:${randomUUID()}`;
      await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kullanici_ref, kanal, hedef, konu, metin, oncelik) VALUES ($1,$2,'WhatsApp',$3,'Bilgi','Bilgi metni','Kritik')`, [olay2, y.kimlik, y.cep_telefonu]);
      const s = sahte(); const p = sahte(); await kuyrukIsle(bag({ sms: s.g, eposta: p.g }), new Date(Date.now() + 60_000), 500);
      expect(p.l.filter((x) => x.metin === 'Bilgi metni').map((x) => x.hedef)).toEqual([y.e_posta]);
      expect(s.l.filter((x) => x.metin === 'Bilgi metni')).toHaveLength(0);
      expect((await o.sup.query(`SELECT kanal, durum FROM gonderim WHERE olay_anahtari = $1`, [olay2])).rows[0]).toEqual({ kanal: 'E-posta', durum: 'Gönderildi' });
      // E-postası olmayan kullanıcı: SMS.
      const z = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, cep_telefonu, parola_ozeti, dogrulama_yontemi, bildirim_kanali, hesap_durumu) SELECT hesap_turu, kullanici_grubu, 'Deneme Epostasız', $1, '+905390001234', parola_ozeti, dogrulama_yontemi, 'WhatsApp', 'Aktif' FROM kullanici_hesabi WHERE e_posta = 'yatsahibi@deneme.yatonet.local' RETURNING kimlik`, [`epostasiz-${randomUUID().slice(0, 8)}`])).rows[0].kimlik;
      const olay3 = `bldk1-sms:${randomUUID()}`;
      await bildir(o.db, { olay: olay3, kullanicilar: [z], baslik: 'Bilgi', eposta: true, oncelik: 'Kritik' });
      expect((await o.sup.query(`SELECT kanal FROM gonderim WHERE olay_anahtari = $1`, [olay3])).rows).toEqual([{ kanal: 'SMS' }]);
    } finally { await o.sup.query(`UPDATE kullanici_hesabi SET bildirim_kanali = 'E-posta' WHERE kimlik = $1`, [y.kimlik]); }
  });

  it('WA-PZR-1: WhatsApp pazarlama kanalı kalıcı olarak yok; hat bağlı olsa da ekranda seçilemez, gönderimde engellenir', async () => {
    const mpm = await o.gir('mpm');
    expect((await o.ist('GET', '/api/pazarlama-kanallari', mpm)).json()).toMatchObject({ kanallar: ['SMS', 'E-posta'] });
    const r = await o.ist('POST', '/api/pazarlama-iletisi', mpm, { konu: 'Sezon', metinTr: 'Sezon öncesi bakım dönemimiz başladı.', kanallar: ['WhatsApp'] });
    expect(r.statusCode).toBe(400); expect(r.json().hata).toMatch(/WhatsApp kanalından gönderilmez/);
    Object.assign(process.env, { WHATSAPP_TELEFON_KIMLIGI: '1', WHATSAPP_ERISIM_JETONU: 'x', WHATSAPP_PAZARLAMA_SABLONU: 'lgm_pazarlama_tr' }); // hat bağlı; eski şablon değişkeni artık okunmaz
    try {
      expect((await o.ist('GET', '/api/pazarlama-kanallari', mpm)).json()).toMatchObject({ kanallar: ['SMS', 'E-posta'] });
      const y = await yatSahibi();
      await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu) VALUES ($1, 'Ticari elektronik ileti onayı', 'WhatsApp', 'Test', 'R00')`, [y.kimlik]);
      const id = await pazarlamaIletisi('WhatsApp', 'Bahar kampanyası başladı.');
      const { pazarlamaGonder } = await import('../src/pazarlama.js');
      await pazarlamaGonder(o.db, id, o.K.mpm!, 'http://x', 'ab'.repeat(32));
      expect((await o.sup.query(`SELECT sonuc, neden FROM pazarlama_gonderimi WHERE ileti_ref = $1 AND kisi_ref = $2`, [id, y.kimlik])).rows).toEqual([{ sonuc: 'Engellendi', neden: 'Pazarlama iletisi WhatsApp kanalından gönderilmez' }]);
      // Hat bağlıyken bile kuyruktaki WhatsApp pazarlama satırı gönderilmez.
      await temizle(); const olay = `pazarlama:${id}:${y.kimlik}:WhatsApp`;
      await whatsappKuyrugaAl(o.db, { olay, telefon: y.cep_telefonu, konu: 'Kampanya', metin: 'Bahar kampanyası başladı.' });
      const w: unknown[] = []; await kuyrukIsle(bag({ whatsapp: { gercekSaglayici: true, async gonder(_d: unknown, i: unknown) { w.push(i); return 'wamid.x'; } } } as Partial<Baglam>), new Date(Date.now() + 60_000), 500);
      expect(w).toHaveLength(0);
      expect((await o.sup.query(`SELECT durum, son_hata FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0]).toEqual({ durum: 'Başarısız', son_hata: 'Engellendi: pazarlama iletisi WhatsApp kanalından gönderilmez (WA-PZR-1)' });
    } finally { for (const k of ['WHATSAPP_TELEFON_KIMLIGI', 'WHATSAPP_ERISIM_JETONU', 'WHATSAPP_PAZARLAMA_SABLONU']) delete process.env[k]; }
  });

  it('WA-PZR-1: pazarlama şablonu değişkeni ve kurulum uyarısı kalktı; WhatsApp gönderici pazarlama şablonu kullanmaz', async () => {
    const { SAGLAYICILAR } = await import('../src/entegrasyon.js');
    expect(SAGLAYICILAR.flatMap((x) => x.anahtarlar)).not.toContain('WHATSAPP_PAZARLAMA_SABLONU');
    const { readFileSync } = await import('node:fs');
    for (const f of ['bildirim.ts', 'whatsapp_gonderici.ts', 'pazarlama.ts', 'entegrasyon.ts']) expect(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), f).not.toContain('WHATSAPP_PAZARLAMA_SABLONU');
    const n = getirKayit(); // pencere kapalı: işlem (GENEL) şablonu seçilir; MARKETING yolu yoktur
    await expect(metaWhatsappGondericisi({ ...META, WHATSAPP_PAZARLAMA_SABLONU: 'lgm_pazarlama' } as never, n.getir)!.gonder(sahteDb(false) as never, { telefon: '+905321234567', metin: 'Bahar kampanyası başladı.', konu: 'Kampanya', dil: 'tr' })).rejects.toThrow();
    expect(n.istekler.some((x) => (x.govde as { template?: { name?: string } } | undefined)?.template?.name === 'lgm_pazarlama')).toBe(false);
  });

  it('WA-PZR-1: bildirim kanalı WhatsApp olan kişiye pazarlama BLD-K1 sırasıyla tek kanaldan gider: önce e-posta, olmazsa SMS', async () => {
    await temizle();
    const y = (await o.sup.query(`UPDATE kullanici_hesabi SET bildirim_kanali = 'WhatsApp' WHERE e_posta = 'yatsahibi@deneme.yatonet.local' RETURNING kimlik`)).rows[0];
    try {
      await o.sup.query(`UPDATE acik_riza SET durum = 'Geri Alındı', gonderim_engeli = true WHERE ilgili_kisi_ref = $1 AND riza_turu = 'Ticari elektronik ileti onayı'`, [y.kimlik]);
      for (const k of ['E-posta', 'SMS']) await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu) VALUES ($1, 'Ticari elektronik ileti onayı', $2, 'Test', 'R00')`, [y.kimlik, k]);
      const ileti = async () => (await o.sup.query(`INSERT INTO pazarlama_iletisi (konu, metin_tr, kanallar, hazirlayan_ref, durum) VALUES ('Kampanya','Sonbahar bakım kampanyası', ARRAY['SMS','E-posta'], $1, 'Onaylandı') RETURNING kimlik`, [o.K.mpm])).rows[0].kimlik as string;
      const { pazarlamaGonder } = await import('../src/pazarlama.js');
      const a = await ileti(); await pazarlamaGonder(o.db, a, o.K.mpm!, 'http://x', 'ab'.repeat(32));
      expect((await o.sup.query(`SELECT kanal FROM pazarlama_gonderimi WHERE ileti_ref = $1 AND kisi_ref = $2 AND sonuc = 'Kuyruğa Alındı'`, [a, y.kimlik])).rows).toEqual([{ kanal: 'E-posta' }]);
      await o.sup.query(`UPDATE acik_riza SET durum = 'Geri Alındı', gonderim_engeli = true WHERE ilgili_kisi_ref = $1 AND kanal = 'E-posta' AND riza_turu = 'Ticari elektronik ileti onayı'`, [y.kimlik]);
      const b2 = await ileti(); await pazarlamaGonder(o.db, b2, o.K.mpm!, 'http://x', 'ab'.repeat(32));
      expect((await o.sup.query(`SELECT kanal, sonuc FROM pazarlama_gonderimi WHERE ileti_ref = $1 AND kisi_ref = $2 ORDER BY kanal`, [b2, y.kimlik])).rows).toEqual([{ kanal: 'SMS', sonuc: 'Kuyruğa Alındı' }]);
    } finally {
      await o.sup.query(`UPDATE kullanici_hesabi SET bildirim_kanali = 'E-posta' WHERE kimlik = $1`, [y.kimlik]);
      await o.sup.query(`UPDATE acik_riza SET durum = 'Geri Alındı', gonderim_engeli = true WHERE ilgili_kisi_ref = $1 AND riza_turu = 'Ticari elektronik ileti onayı'`, [y.kimlik]);
    }
  });

  it('BLD-K2: pazarlama iletisi mesai dışında gönderilmez, sonraki iş günü mesai başına kayar', async () => {
    await temizle(); const y = await yatSahibi();
    await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu) VALUES ($1, 'Ticari elektronik ileti onayı', 'SMS', 'Test', 'R00')`, [y.kimlik]);
    const GECE = new Date('2026-11-03T20:00:00Z'); // Salı 23:00 TSİ
    const olay = `pazarlama:${randomUUID()}:${y.kimlik}:SMS`;
    await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, plan_zamani) VALUES ($1,'SMS',$2,'Kampanya','Gece kampanyası',$3)`, [olay, y.cep_telefonu, GECE]);
    const s = sahte(); await kuyrukIsle(bag({ sms: s.g }), new Date(GECE.getTime() + 60_000), 500);
    expect(s.l.filter((x) => x.metin.includes('Gece kampanyası'))).toHaveLength(0);
    const g = (await o.sup.query(`SELECT durum, plan_zamani FROM gonderim WHERE olay_anahtari = $1`, [olay])).rows[0];
    expect(g.durum).toBe('Bekliyor'); expect(new Date(g.plan_zamani).toISOString()).toBe('2026-11-04T06:00:00.000Z'); // Çarşamba 09:00 TSİ
    await kuyrukIsle(bag({ sms: s.g }), new Date('2026-11-04T06:01:00Z'), 500);
    expect(s.l.filter((x) => x.metin.includes('Gece kampanyası'))).toHaveLength(1);
  });

  it('BLD-K4: vefat işaretli dosyanın yat sahibi pazarlama listesine girmez; kuyruktaki pazarlama iletisi de gönderim anında durur', async () => {
    await temizle(); const y = await yatSahibi();
    const { d } = await dosyaKur();
    await o.sup.query(`UPDATE dosya_tarafi SET kullanici_ref = $2 WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik, y.kimlik]);
    await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu) VALUES ($1, 'Ticari elektronik ileti onayı', 'SMS', 'Test', 'R00')`, [y.kimlik]);
    const once = await pazarlamaIletisi('SMS', 'Vefattan önce kuyruğa giren kampanya.');
    const { pazarlamaGonder } = await import('../src/pazarlama.js');
    await pazarlamaGonder(o.db, once, o.K.mpm!, 'http://x', 'ab'.repeat(32));
    await o.sup.query(`UPDATE dosya SET vefat_isareti = true WHERE kimlik = $1`, [d.kimlik]);
    try {
      const sonra = await pazarlamaIletisi('SMS', 'Vefattan sonra hazırlanan kampanya.');
      await pazarlamaGonder(o.db, sonra, o.K.mpm!, 'http://x', 'ab'.repeat(32));
      expect((await o.sup.query(`SELECT count(*)::int n FROM pazarlama_gonderimi WHERE ileti_ref = $1 AND kisi_ref = $2`, [sonra, y.kimlik])).rows[0].n).toBe(0);
      const s = sahte(); await kuyrukIsle(bag({ sms: s.g }), new Date(Date.now() + 7 * 86_400_000), 500); // vefat engeli mesai kaydırmasından önce işler
      expect(s.l.filter((x) => x.metin.includes('kampanya'))).toHaveLength(0);
      expect((await o.sup.query(`SELECT durum, son_hata FROM gonderim WHERE olay_anahtari = $1`, [`pazarlama:${once}:${y.kimlik}:SMS`])).rows[0]).toEqual({ durum: 'Başarısız', son_hata: 'Vefat işareti: vefat eden yat sahibine otomatik ileti gitmez' });
    } finally { await o.sup.query(`UPDATE dosya SET vefat_isareti = false WHERE kimlik = $1`, [d.kimlik]); }
  });

  it('BLD-K3: sistemin ürettiği ileti kapıda durunca akış sürer, Dosya Sorumlusuna ileti başına bir kez "İleti Gönderilemedi" görevi açılır', async () => {
    const { d, eposta } = await dosyaKur(); const olay = `bld101:${randomUUID()}`;
    const g = { olay, eposta, konu: `${d.dosyaNo} Faturanız Düzenlendi`, metin: 'Bulgu LGM-2026-12-0001-B001 ayrıntısı.' };
    expect(await disGonder(o.db, g)).toBe(false);
    expect(await disGonder(o.db, g)).toBe(false);
    const k = (await o.sup.query(`SELECT baslik, sahip_kullanici_ref, kategori, nesne_kimligi FROM is_karti WHERE tur = 'Dış İleti Gönderilemedi' AND nesne_kimligi = $1`, [d.kimlik])).rows;
    expect(k).toHaveLength(1);
    expect(k[0]).toMatchObject({ sahip_kullanici_ref: o.K.ds, kategori: 'gorev', baslik: `${d.dosyaNo} · İleti Gönderilemedi: ${d.dosyaNo} Faturanız Düzenlendi` });
  });

  it('BLD-K3: kullanıcının başlattığı onay bağlantısı ve pazarlama gönderimi kapıda durursa işlem geri alınır ve 409 döner; görev açılmaz', async () => {
    const { onayTalebiAc } = await import('../src/onay.js');
    const c = await o.db.connect();
    try {
      await c.query('BEGIN');
      await expect(onayTalebiAc(c, { ony: 'ONY-27', alanlar: { 'Dosya No': 'LGM-2026-12-0001', 'File No': 'LGM-2026-12-0001', 'bağlantı': 'http://x', link: 'http://x' }, aliciAd: 'Alıcı', eposta: 'kim@ornek.com', webAdresi: 'http://x', konu: 'Bulgu LGM-2026-12-0001-B001' })).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/^Onay bağlantısı gönderilemedi: /) });
    } finally { await c.query('ROLLBACK'); c.release(); }
    const y = await yatSahibi();
    await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu) VALUES ($1, 'Ticari elektronik ileti onayı', 'E-posta', 'Test', 'R00')`, [y.kimlik]);
    const id = await pazarlamaIletisi('E-posta', 'Bulgu LGM-2026-12-0001-B001 içeren hatalı kampanya metni.');
    const once = (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Dış İleti Gönderilemedi'`)).rows[0].n;
    const r = await o.ist('POST', `/api/pazarlama-iletisi/${id}/gonder`, await o.gir('mpm'), {});
    expect(r.statusCode, r.body).toBe(409); expect(r.json().hata).toMatch(/^Pazarlama iletisi gönderilemedi: /);
    expect((await o.sup.query(`SELECT durum FROM pazarlama_iletisi WHERE kimlik = $1`, [id])).rows[0].durum).toBe('Onaylandı');
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari LIKE $1`, [`pazarlama:${id}:%`])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Dış İleti Gönderilemedi'`)).rows[0].n).toBe(once);
  });
});

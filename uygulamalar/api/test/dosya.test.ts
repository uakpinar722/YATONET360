import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { denemeHesaplari, kurVeritabani } from '../araclar/kurulum.js';
import { COOKIE_ADI, ortamOku } from '../src/ayarlar.js';
import { acikKonuGecikmeIsle, beklemedeIsle, sureIsle } from '../src/dosya.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { DenemeKutusu } from '../src/sms.js';
import { bitisKaydir, mesafeEki, sureRengi } from '../src/sure.js';
import { sunucuKur } from '../src/sunucu.js';
import { tcknGecerli, vergiNoGecerli } from '../src/yat.js';

const VT = 'yatonet360_test11'; const PAROLA = 'Sinama-Parolasi-2026!'; const D = '@deneme.yatonet.local';
const KADRO: Record<string, string> = {
  ds: 'Dosya Sorumlusu', ds2: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', omy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü',
  tu: 'Teknik Uzman', ty: 'Teknik Müdür', tmy: 'Teknik Müdür', tm: 'Teknik Müdür', tod: 'Teknik ve Operasyon Direktörü', saha: 'Saha Koordinatörü',
};
let s: FastifyInstance; let sup: pg.Client; let db: pg.Pool;
const sms = new DenemeKutusu(null), posta = new DenemeKutusu(null);
const H = { 'x-yatonet': '1' };
const ckr = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
const ist = (m: 'GET' | 'POST', url: string, c: string, payload?: object) => s.inject({ method: m, url, headers: H, cookies: { [COOKIE_ADI]: c }, payload });
const K: Record<string, string> = {}; const oturum: Record<string, string> = {};

async function gir(k: string) {
  if (oturum[k]) return oturum[k]!;
  const g = await s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, payload: { kimlik: k + D, parola: PAROLA } });
  const c = ckr(g);
  const q = await ist('GET', '/api/kimlik/kurulum', c);
  return (oturum[k] = ckr(await ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) })));
}
const SORU_SU = 'Su alma veya batma riski var mı?'; const SORU_KOZ = 'Kozmetik hasar, bakım veya sezon dışı iş mi?'; const SORU_ILER = 'Hasar ilerleyebilir mi (sintine pompası sürekli çalışıyor, güverteden su giriyor)?';
let sayac = 0;
const ihbarGovde = (e: object = {}) => ({
  kanal: 'Telefon', sahibiAdi: 'Deneme Kaptan', sahibiTuru: 'Yatın Kaptanı', telefon: '+905550001111', konum: 'Marmaris', yatDurumu: 'Bağlı', ihtiyac: 'Pervane hasarı',
  yat: { adi: `Deneme Yat ${++sayac}`, markaDiger: 'Marka', modelDiger: 'Model', boy: 14, govde: 'Fiber', tur: 'Motor Yat', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' }, yatSahibi: { ad: 'Deneme Sahip', telefon: '+905550002222', eposta: 'sahip@deneme.yatonet.local' }, cevaplar: {}, ...e,
});
const ihbar = async (e: object = {}, k = 'ds') => { const r = await ist('POST', '/api/ihbar', await gir(k), ihbarGovde(e)); expect(r.statusCode, r.body).toBe(200); return r.json(); };
const dosyaAc = async (e: object = {}, ac: object = {}) => {
  const t = await ihbar({ yetkiDurumu: 'Doğrulandı', ...e });
  const c = await gir('ds');
  expect((await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' })).statusCode).toBe(200);
  const r = await ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { karar: 'Kabul', ozet: 'Açılış', musteriTuru: 'Bireysel Müşteri', ...ac });
  expect(r.statusCode, r.body).toBe(200);
  return { ...r.json(), talep: t };
};
const ata = async (id: string, kim: string, rol: string, yapan: string, e: object = {}) => ist('POST', `/api/dosya/${id}/ekip`, await gir(yapan), { kullanici: K[kim], rol, ...e });
const ekipKur = async (id: string) => {
  for (const [kim, rol, yapan] of [['ds', 'Dosya Sorumlusu', 'opm'], ['oy', 'Operasyon Müdürü', 'opm'], ['tu', 'Teknik Uzman', 'tm'], ['ty', 'Teknik Müdür', 'tm']] as const) {
    const r = await ata(id, kim, rol, yapan); expect(r.statusCode, r.body).toBe(200);
  }
};
const belgeYukle = async (id: string, k = 'ds') => {
  const r = await s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent('Kanıt ' + Math.random())}&tur=${encodeURIComponent('Yazışma')}&bagTuru=Dosya&bagKimligi=${id}&kaynak=${encodeURIComponent('E-posta')}&dosya=k.pdf`, headers: { ...H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: await gir(k) }, payload: Buffer.from('%PDF-1.4 sinama') });
  expect(r.statusCode, r.body).toBe(200); return r.json().belge as string;
};
const kart = async (tur: string, nesne: string) => (await sup.query(`SELECT * FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 ORDER BY olusturma_zamani DESC LIMIT 1`, [tur, nesne])).rows[0];
const karar = async (id: string, k: string, kr: string, gerekce?: string) => ist('POST', `/api/is/${id}/karar`, await gir(k), { karar: kr, gerekce });

beforeAll(async () => {
  const e = ortamOku();
  const a = new pg.Client({ host: 'localhost', user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'postgres' });
  await a.connect(); await a.query(`DROP DATABASE IF EXISTS ${VT} WITH (FORCE)`); await a.end();
  sup = await kurVeritabani(VT, { superParola: e.POSTGRES_SUPER_PAROLA!, uygulamaParola: e.YATONET_DB_PAROLA!, denemeHesap: false });
  await sup.query(`UPDATE akademi_ders SET aktif = false WHERE kod IS NOT NULL`); // EGT-1: sistem dersleri egitim_icerik.test.ts içinde sınanır; burada ilk giriş eğitim adımı kilitlemez
  await denemeHesaplari(sup, null);
  const oz = await parolaOzetle(PAROLA);
  for (const [k, rol] of Object.entries(KADRO)) {
    const { rows } = await sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, cep_telefonu, parola_ozeti, dogrulama_yontemi) VALUES ('İç Kullanıcı','LGM İç Rolü',$1,$2,$2,$3,$4,'Doğrulama uygulaması (6 haneli kod)') RETURNING kimlik`, [`Deneme ${rol} ${k}`, k + D, `+90555100${String(Object.keys(K).length).padStart(4, '0')}`, oz]);
    K[k] = rows[0].kimlik;
    await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [K[k], rol]);
  }
  await sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = $1, izin_adimi_zamani = now()`, [oz]);
  await sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT kimlik, 'Çalışan', CASE WHEN kullanici_grubu = 'LGM İç Rolü' THEN 'KVKK-05' WHEN kullanici_grubu = 'İş Birliği Firması' THEN 'KVKK-03' ELSE 'KVKK-01' END, (SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = (CASE WHEN kullanici_grubu = 'LGM İç Rolü' THEN 'KVKK-05' WHEN kullanici_grubu = 'İş Birliği Firması' THEN 'KVKK-03' ELSE 'KVKK-01' END)::text AND hm.durum = 'Yürürlükte'), 'Türkçe', 'Web' FROM kullanici_hesabi`);
  await sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) SELECT kimlik, 'R00', 'Türkçe' FROM kullanici_hesabi`);
  K.sistem = (await sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, ['destek' + D])).rows[0].kimlik;
  db = new pg.Pool({ host: 'localhost', user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: VT });
  s = await sunucuKur({ db, sms, eposta: posta, anahtar: 'ab'.repeat(32), guvenliCerez: false, webAdresi: 'http://x' });
}, 120_000);
afterAll(async () => { await s.close(); await db.end(); await sup.end(); });
beforeEach(() => { posta.gidenler.length = 0; });

describe('süre hesabı (YG-042, YG-1607)', () => {
  it('pazar, gece ve tatil bitişi ilk çalışma günü 12:00 olur; Kritik kaymaz', () => {
    const paz = new Date('2026-11-08T10:00:00Z'); // Pazar 13:00
    const r = bitisKaydir(paz, 'Normal');
    expect(r.bitis.toISOString()).toBe('2026-11-09T09:00:00.000Z'); expect(r.not).toContain('Pazartesi');
    expect(bitisKaydir(paz, 'Kritik').bitis).toEqual(paz);
    expect(bitisKaydir(new Date('2026-11-09T20:00:00Z'), 'Yüksek').bitis.toISOString()).toBe('2026-11-10T09:00:00.000Z'); // 23:00 → ertesi gün 12:00
    expect(bitisKaydir(new Date('2026-11-10T02:00:00Z'), 'Yüksek').bitis.toISOString()).toBe('2026-11-10T09:00:00.000Z'); // 05:00 → aynı gün 12:00
    expect(bitisKaydir(new Date('2026-11-10T10:00:00Z'), 'Normal', new Set(['2026-11-10'])).bitis.toISOString()).toBe('2026-11-11T09:00:00.000Z');
    const ar = new Set(['2026-11-10']); // arife: 11:00 geçerli, 15:00 ertesi gün 12:00'a kayar
    expect(bitisKaydir(new Date('2026-11-10T08:00:00Z'), 'Normal', new Set(), ar).not).toBeNull();
    expect(bitisKaydir(new Date('2026-11-10T12:00:00Z'), 'Normal', new Set(), ar).bitis.toISOString()).toBe('2026-11-11T09:00:00.000Z');
  });
  it('mesafe eki: 150 km altı yok, üstü 4 saat, 250 km sonrası her 100 km 1,5 saat', () => {
    expect([mesafeEki(100), mesafeEki(200), mesafeEki(250), mesafeEki(251), mesafeEki(400)]).toEqual([0, 4, 4, 5.5, 7]);
  });
  it('renk: son dörtte birde sarı, aşınca kırmızı', () => {
    const a = new Date('2026-11-10T00:00:00Z'), z = new Date('2026-11-10T04:00:00Z');
    expect([sureRengi(a, z, new Date('2026-11-10T01:00:00Z')), sureRengi(a, z, new Date('2026-11-10T03:30:00Z')), sureRengi(a, z, new Date('2026-11-10T05:00:00Z'))]).toEqual(['yeşil', 'sarı', 'kırmızı']);
  });
});

describe('kimlik doğrulamaları (YG-926)', () => {
  it('TCKN ve vergi numarası algoritmaları', () => {
    expect(tcknGecerli('10000000146')).toBe(true); expect(tcknGecerli('10000000147')).toBe(false); expect(tcknGecerli('01234567890')).toBe(false);
    expect(vergiNoGecerli('1234567890')).toBe(true); expect(vergiNoGecerli('1234567891')).toBe(false); expect(vergiNoGecerli('12345')).toBe(false);
  });
  it('taraf: mükerrer kimlik reddedilir, TCKN maskeli döner', async () => {
    const c = await gir('ds');
    const a = await ist('POST', '/api/taraf', c, { kisiTuru: 'Gerçek kişi', ad: 'Maskeli Kişi', tckn: '10000000146', telefon: '+905550001234' });
    expect(a.statusCode, a.body).toBe(200); expect(a.json().taraf_no).toMatch(/^TR-\d{6}$/);
    expect((await ist('POST', '/api/taraf', c, { kisiTuru: 'Gerçek kişi', ad: 'Başka', tckn: '10000000146', telefon: '+905550001234' })).statusCode).toBe(409);
    expect((await ist('POST', '/api/taraf', c, { kisiTuru: 'Gerçek kişi', ad: 'Hatalı', tckn: '10000000147', telefon: '+905550001234' })).statusCode).toBe(400);
    expect((await ist('POST', '/api/taraf', c, { kisiTuru: 'Gerçek kişi', ad: 'İletişimsiz' })).json().hata).toMatch(/en az birini/); // YG-1378
    expect((await ist('POST', '/api/taraf', c, { kisiTuru: 'Gerçek kişi', ad: 'Hatalı Posta', eposta: 'abc@' })).json().hata).toMatch(/E-posta/);
    expect((await ist('GET', '/api/taraf/ara?q=Maskeli', c)).json()[0].tckn).toBe('10*******46');
  });
});

describe('marka-model (YG-1527, YG-1529)', () => {
  it('ana veri yüklüdür; seçim listesinde yalnız kaynakla doğrulanan marka ve model görünür (YMM-K2); doğrulanan model seçilince boy ve gövde "teyit bekliyor" ile gelir', async () => {
    expect((await sup.query(`SELECT count(*)::int n FROM yat_marka_model`)).rows[0].n).toBeGreaterThanOrEqual(15384); // YMM-K2: doğrulamada bulunan yeni modeller eklenir
    const c = await gir('ds');
    // YMM-K2 A: doğrulanmamış satır silinmez ama listede görünmez; seçilse de boyu ve gövdesi yat kaydına kopyalanmaz. Test doğrulama dosyasına güvenmez.
    const dog = async (marka: string, model?: string) => sup.query(`UPDATE yat_marka_model SET dogrulama = 'Doğrulandı', kaynak_url = 'https://ornek.kaynak/test' WHERE marka = $1 AND ($2::text IS NULL OR model = $2)`, [marka, model ?? null]);
    await sup.query(`UPDATE yat_marka_model SET dogrulama = 'Doğrulanmadı' WHERE marka = '3D Tender'`);
    expect((await ist('GET', '/api/yat/marka?q=3D', c)).json().some((m: any) => m.marka === '3D Tender')).toBe(false);
    expect((await ist('GET', `/api/yat/model?marka=${encodeURIComponent('3D Tender')}`, c)).json()).toEqual([]);
    { const k = (await sup.query(`SELECT kimlik FROM yat_marka_model WHERE marka = '3D Tender' AND model = 'DREAM 7'`)).rows[0].kimlik as string;
      const t0 = await ihbar({ yat: { adi: 'Doğrulanmamış Katalog Yat', markaModelId: k, bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
      const y0 = (await sup.query(`SELECT y.* FROM yat y JOIN talep t ON t.yat_ref = y.kimlik WHERE t.kimlik = $1`, [t0.kimlik])).rows[0];
      expect([y0.marka_model_ref, y0.tam_boy_m, y0.katalog_teyit, y0.boy_kaynagi]).toEqual([k, null, null, null]); }
    await dog('3D Tender', 'DREAM 7'); await dog('3D Tender', 'DREAM 6');
    for (const mk of (await sup.query(`SELECT DISTINCT marka FROM yat_marka_model WHERE tr_norm(marka) LIKE 'ma%' ORDER BY marka LIMIT 6`)).rows.concat((await sup.query(`SELECT DISTINCT marka FROM yat_marka_model WHERE tr_norm(marka) LIKE '_%ma%' ORDER BY marka LIMIT 6`)).rows).map((r) => r.marka as string)) await dog(mk);
    expect((await ist('GET', `/api/yat/model?marka=${encodeURIComponent('3D Tender')}`, c)).json().map((m: any) => m.model).sort()).toEqual(['DREAM 6', 'DREAM 7']);
    expect((await ist('GET', '/api/yat/marka?q=3D', c)).json().some((m: any) => m.marka === '3D Tender')).toBe(true);
    { const l = (await ist('GET', '/api/yat/marka?q=ma', c)).json() as { marka: string }[]; const i0 = l.findIndex((m) => !m.marka.toLowerCase().startsWith('ma')); // YG-1558: baştan eşleşenler önce
      if (i0 >= 0) expect(l.slice(i0).every((m) => !m.marka.toLowerCase().startsWith('ma'))).toBe(true); }
    const m = (await ist('GET', `/api/yat/model?marka=${encodeURIComponent('3D Tender')}&q=DREAM%207`, c)).json()[0];
    expect(m.boy_m).toBe(7.47); expect(m.govde_malzemesi).toBe('Fiber');
    const t = await ihbar({ yat: { adi: 'Katalog Yat', markaModelId: m.kimlik, bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    const y = (await sup.query(`SELECT y.* FROM yat y JOIN talep t ON t.yat_ref = y.kimlik WHERE t.kimlik = $1`, [t.kimlik])).rows[0];
    expect([Number(y.tam_boy_m), y.govde_malzemesi, y.katalog_teyit, y.boy_kaynagi, y.gecici_kayit]).toEqual([7.47, 'Fiber', 'Katalogdan – teyit bekliyor', 'Ana veri (katalog)', true]);
  });
  it('marka seçilmeden veya "Diğer" yazılmadan kayıt olmaz', async () => {
    expect((await ist('POST', '/api/ihbar', await gir('ds'), ihbarGovde({ yat: { adi: 'Markasız', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } }))).statusCode).toBe(400);
  });
});

describe('geçici yat kaydı (DNT-22a; YG-023, YG-214, YG-2229)', () => {
  const acilan: string[] = []; // bu bölümün ekip atamaları sonda biter; sonraki bölümlerin kapasite sınırı etkilenmez
  afterAll(async () => { await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = ANY($1::uuid[]) AND bitis_zamani IS NULL`, [acilan]); });
  const yat = async (talep: string) => (await sup.query(`SELECT y.kimlik, y.gecici_kayit, y.diger_onay_durumu FROM yat y JOIN talep t ON t.yat_ref = y.kimlik WHERE t.kimlik = $1`, [talep])).rows[0] as { kimlik: string; gecici_kayit: boolean; diger_onay_durumu: string | null };
  const izi = async (yatId: string) => (await sup.query(`SELECT degisen -> 'gecici_kayit' d FROM kayit_degisikligi WHERE tablo = 'yat' AND nesne = $1 AND degisen ? 'gecici_kayit'`, [yatId])).rows.map((r) => r.d);
  it('mükerrerlik kontrolü yapıldıktan sonra kimlik Yat Bilgisini Kaydet ile tamamlanınca kalkar; "Diğer" modelin onay beklemesi yat kaydını geçici tutmaz', async () => {
    const d = await dosyaAc(); acilan.push(d.kimlik); await ekipKur(d.kimlik); // "Diğer" ile yazılmış marka ve model (Teknik Müdür onayı bekliyor), boy, gövde var; tahrik yok
    let y = await yat(d.talep.kimlik);
    expect([y.gecici_kayit, y.diger_onay_durumu]).toEqual([true, 'Bekliyor']); // mükerrerlik kontrolü yapıldı ama kimlik eksik (tahrik)
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await gir('ds'), { tahrik: 'Tek dizel, şaft' })).statusCode).toBe(200);
    y = await yat(d.talep.kimlik);
    expect([y.gecici_kayit, y.diger_onay_durumu]).toEqual([false, 'Bekliyor']); // model listesi onayı ayrı konu; yat kaydı kalıcı oldu
    expect(await izi(y.kimlik)).toEqual([{ eski: true, yeni: false }]); // kayıt izi tetikleyicisi (yat_iz)
  });
  it('OND-16/17: Dosya Sorumlusu tanım ve konumu gerekçeyle düzenler; müşteri türünü teklif onaya gitmeden hemen değiştirir; başkası değiştiremez; iz kaydı yazılır', async () => {
    const d = await dosyaAc(); acilan.push(d.kimlik); await ekipKur(d.kimlik); const c = await gir('ds');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/ozet-bilgi`, c, { konum: 'Tuzla Tersanesi' })).json().hata).toBe('Değişiklik gerekçesini yazınız.');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/ozet-bilgi`, c, { konum: 'Tuzla Tersanesi', gerekce: 'Yat tersaneye çekildi' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT konum FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].konum).toBe('Tuzla Tersanesi');
    await sup.query(`UPDATE dosya SET musteri_turu = 'Bireysel Müşteri', dosya_niteligi = 'Doğrudan hizmet', odeme_sorumlusu = ARRAY['Yat sahibi'] WHERE kimlik = $1`, [d.kimlik]);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/musteri-turu-degistir`, await gir('tm'), { tur: 'Sigorta Şirketi', gerekce: 'Sigortalı çıktı' })).statusCode).not.toBe(200);
    const r = await ist('POST', `/api/dosya/${d.kimlik}/musteri-turu-degistir`, c, { tur: 'Sigorta Şirketi', gerekce: 'Poliçe sonradan bildirildi' }); expect(r.json(), r.body).toEqual({ durum: 'Değiştirildi' });
    expect((await sup.query(`SELECT musteri_turu, dosya_niteligi, odeme_sorumlusu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0]).toEqual({ musteri_turu: 'Sigorta Şirketi', dosya_niteligi: 'Sigorta bağlantılı', odeme_sorumlusu: ['Sigorta'] });
    expect((await sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Müşteri Türü Değiştirildi' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(1);
  });
  it('DMO-7: Yat Tipi listeden ve Bayrak aynı formdan yazılır; listede olmayan tip reddedilir; bayrak girilince klas eksiğinden bayrak düşer', async () => {
    const d = await dosyaAc(); acilan.push(d.kimlik); await ekipKur(d.kimlik); const c = await gir('ds');
    const turler = (await ist('GET', '/api/yat-turleri', c)).json() as string[]; expect(turler.length).toBeGreaterThan(0);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { yatTipi: 'Uydurma Tip' })).statusCode).toBe(400);
    await sup.query(`UPDATE yat SET bayrak = NULL WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    const once = (await ist('GET', `/api/dosya/${d.kimlik}`, c)).json();
    expect(JSON.stringify(once.eksikKlas ?? [])).toContain('bayrak');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { yatTipi: turler[0], bayrak: 'Malta' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT y.tur, y.bayrak FROM yat y JOIN dosya d ON d.yat_ref = y.kimlik WHERE d.kimlik = $1`, [d.kimlik])).rows[0]).toEqual({ tur: turler[0], bayrak: 'Malta' });
    expect(JSON.stringify((await ist('GET', `/api/dosya/${d.kimlik}`, c)).json().eksikKlas ?? [])).not.toContain('bayrak');
  });
  it('kimlik önceden tamamsa mükerrerlik kararıyla kalkar; karar verilmeden ve mevcut dosyaya bağlanan ihbarda geçici kalır', async () => {
    const mm = (await sup.query(`SELECT kimlik FROM yat_marka_model WHERE boy_m IS NOT NULL AND govde_malzemesi IS NOT NULL AND govde_malzemesi <> 'Bilinmiyor' AND tahrik_turu IS NOT NULL LIMIT 1`)).rows[0].kimlik as string;
    await sup.query(`UPDATE yat_marka_model SET dogrulama = 'Doğrulandı' WHERE kimlik = $1`, [mm]); // YMM-K2: katalogdan kopyalama yalnız doğrulanmış modelde
    const c = await gir('ds');
    const t = await ihbar({ yat: { adi: `Katalog Tam ${Math.random()}`, markaModelId: mm, bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    expect((await yat(t.kimlik)).gecici_kayit).toBe(true); // kimlik tam, mükerrerlik kontrolü yapılmadı (YG-023)
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' })).statusCode).toBe(200);
    expect((await yat(t.kimlik)).gecici_kayit).toBe(false);
    // Mevcut dosyaya bağlanan ihbarın yat kaydı ana kayıt değildir; geçici kalır.
    const d = await dosyaAc();
    const t2 = await ihbar({ yat: { adi: `Katalog Bağlı ${Math.random()}`, markaModelId: mm, bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    expect((await ist('POST', `/api/ihbar/${t2.kimlik}/mukerrerlik`, c, { sonuc: 'Mevcut dosyaya bağlandı', dosya: d.kimlik })).statusCode).toBe(200);
    expect((await yat(t2.kimlik)).gecici_kayit).toBe(true);
  });
  it('"Bilinmiyor" marka-model kimliği eksik saymaz; gövde malzemesi bilinmiyorsa geçici kalır, Yat Bilgisini Kaydet ile tamamlanınca kalkar', async () => {
    const d = await dosyaAc({ yat: { adi: `Bilinmeyen ${Math.random()}`, markaDiger: 'Bilinmiyor', modelDiger: 'Bilinmiyor', boy: 11, govde: 'Bilinmiyor', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    acilan.push(d.kimlik); expect((await ata(d.kimlik, 'ds', 'Dosya Sorumlusu', 'opm')).statusCode).toBe(200); const c = await gir('ds');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { tahrik: 'Dıştan takma' })).statusCode).toBe(200);
    expect((await yat(d.talep.kimlik)).gecici_kayit).toBe(true); // gövde malzemesi bilinmiyor
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { govde: 'Fiber', kaynak: 'Ruhsat' })).statusCode).toBe(200);
    expect((await yat(d.talep.kimlik)).gecici_kayit).toBe(false);
  });
});

describe('ihbar kaydı (YG-006, YG-020, YG-033)', () => {
  it('T-YG002: ilk durum Eksik / İncelemede / Yeni / Acil ve eksik bilgi listesi', async () => {
    const ilk = async (e: object) => (await sup.query(`SELECT ilk_siniflandirma, eksik_bilgiler FROM talep WHERE kimlik = $1`, [(await ihbar(e)).kimlik])).rows[0];
    expect(await ilk({})).toEqual({ ilk_siniflandirma: 'Eksik', eksik_bilgiler: ['Olay tarihi', 'Olay yeri'] });
    expect((await ilk({ olayTarihi: '2026-11-01', olayYeri: 'Marmaris' })).ilk_siniflandirma).toBe('İncelemede');
    expect((await ilk({ olayTarihi: '2026-11-01', olayYeri: 'Marmaris', yetkiDurumu: 'Doğrulandı' })).ilk_siniflandirma).toBe('Yeni');
    expect((await ilk({ acil: true })).ilk_siniflandirma).toBe('Acil');
  });
  it('T-YG032: yat programı ve mali sonuç soruları önceliği Yüksek önerir (YG032-S1, S2)', async () => {
    for (const s of ['Yatın yakın tarihli programı (sefer, kiralama, teslim veya etkinlik) aksıyor ya da aksayacak mı?', 'Gecikme önemli bir mali kayba yol açar mı (kira kaybı, sözleşme cezası, ek barınma veya hasarın büyümesi)?'])
      expect((await sup.query(`SELECT onerilen_oncelik FROM talep WHERE kimlik = $1`, [(await ihbar({ cevaplar: { [s]: 'Evet' }, oncelik: 'Yüksek' })).kimlik])).rows[0].onerilen_oncelik).toBe('Yüksek');
  });
  it('yalnız yetkili rol kaydeder', async () => {
    expect((await ist('POST', '/api/ihbar', await gir('tu'), ihbarGovde())).statusCode).toBe(403);
  });
  it('numara LGM-YYYY-AA-NNNN biçiminde boşluksuz artar; reddedilen kayıt numara tüketmez', async () => {
    const a = await ihbar();
    expect(a.talepNo).toMatch(/^LGM-\d{4}-\d{2}-\d{4}$/);
    expect((await ist('POST', '/api/ihbar', await gir('ds'), ihbarGovde({ konum: '' }))).statusCode).toBe(400);
    const b = await ihbar();
    expect(Number(b.talepNo.slice(-4))).toBe(Number(a.talepNo.slice(-4)) + 1);
  });
  it('"Diğer" açıklamasız, iletişimsiz ve geleceğe tarihli kayıt reddedilir', async () => {
    const c = await gir('ds');
    expect((await ist('POST', '/api/ihbar', c, ihbarGovde({ sahibiTuru: 'Diğer' }))).statusCode).toBe(400);
    expect((await ist('POST', '/api/ihbar', c, ihbarGovde({ telefon: '' }))).statusCode).toBe(400);
    expect((await ist('POST', '/api/ihbar', c, ihbarGovde({ bildirimZamani: new Date(Date.now() + 3_600_000).toISOString() }))).statusCode).toBe(400);
  });
  it('öneri: evet olan en üst sınıf; bilinmiyor üst sayılır; yanıtsız hayırdır', async () => {
    const c = await gir('ds'); const on = async (x: object) => (await ist('POST', '/api/ihbar/oncelik-oner', c, { cevaplar: x })).json().onerilen;
    expect(await on({})).toBe('Normal');
    expect(await on({ [SORU_KOZ]: 'Evet' })).toBe('Planlı');
    expect(await on({ [SORU_ILER]: 'Evet', [SORU_KOZ]: 'Evet' })).toBe('Yüksek');
    expect(await on({ [SORU_SU]: 'Bilinmiyor' })).toBe('Kritik');
    expect(await on({ [SORU_SU]: 'Hayır' })).toBe('Normal');
  });
  it('önerinin altına inilemez, üstüne çıkılabilir', async () => {
    const c = await gir('ds');
    expect((await ist('POST', '/api/ihbar', c, ihbarGovde({ cevaplar: { [SORU_ILER]: 'Evet' }, oncelik: 'Normal' }))).statusCode).toBe(400);
    expect((await ist('POST', '/api/ihbar', c, ihbarGovde({ oncelik: 'Yüksek', oncelikGerekcesi: 'Yat programı' }))).json().oncelik).toBe('Yüksek');
  });
  it('Kritik: Operasyon Müdürüne teyit kartı, Operasyon Müdürüne acil bildirim, ilk yanıt 30 dakika', async () => {
    const t = await ihbar({ acil: true });
    expect(t.oncelik).toBe('Kritik');
    const k = await kart('Kritik Öncelik Teyidi', t.kimlik);
    expect(k.zincir).toHaveLength(1);
    expect((await sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE 'Acil İhbar%'`, [K.opm])).rowCount).toBeGreaterThan(0);
    const u = (await sup.query(`SELECT baslangic, bitis FROM dosya_sure WHERE talep_ref = $1 AND tur = 'İlk Yanıt'`, [t.kimlik])).rows[0];
    expect((+u.bitis - +u.baslangic) / 60_000).toBe(30);
  });
  it('yat sahibine BLD-35 kuyruğa yazılır; marina bildirir ve sahip iletişimi yoksa görev açılır', async () => {
    const t = await ihbar({ sahibiTuru: 'Marina / Tesis', yetkiDurumu: 'Bilgi Amaçlı' });
    const g = (await sup.query(`SELECT kanal, hedef, metin FROM gonderim WHERE olay_anahtari = $1 ORDER BY kanal`, [`bld35:${t.kimlik}`])).rows;
    expect(g.map((x) => x.hedef).sort()).toEqual(['+905550002222', 'sahip@deneme.yatonet.local']);
    expect(g[0].metin).toContain(t.talepNo);
    const t2 = await ihbar({ sahibiTuru: 'Marina / Tesis', yetkiDurumu: 'Bilgi Amaçlı', yatSahibi: undefined });
    // F5a-B8 (CEO 27.12.2026): kart açılmaz; eksik ihbarın eksik bilgi listesine yazılır.
    expect(await kart('Eksik Bilgi', t2.kimlik)).toBeUndefined();
    expect((await sup.query(`SELECT eksik_bilgiler FROM talep WHERE kimlik = $1`, [t2.kimlik])).rows[0].eksik_bilgiler).toContain('Yat sahibi iletişim bilgisi (İhbar Alındı gönderilemedi)');
  });
  it('İngilizce yazışmada BLD-35 İngilizce gider', async () => {
    const t = await ihbar({ dil: 'İngilizce' });
    const g = (await sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`bld35:${t.kimlik}`])).rows[0];
    expect(g.metin).toContain('We are sorry'); expect(g.metin).not.toContain('[');
  });
  it('ilk yanıt bir kez kaydedilir ve sayaç kapanır', async () => {
    const t = await ihbar(); const c = await gir('ds');
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/ilk-yanit`, c)).statusCode).toBe(200);
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/ilk-yanit`, c)).statusCode).toBe(409);
    expect((await sup.query(`SELECT tamamlanma FROM dosya_sure WHERE talep_ref = $1`, [t.kimlik])).rows[0].tamamlanma).not.toBeNull();
  });
});

describe('mükerrerlik ve açılış kararı (YG-007, YG-023, YG-030, YG-100)', () => {
  it('kontrol tamamlanmadan dosya açılmaz; beyanla Kabul edilmez, Koşullu Açılış izinli ve yasak ister', async () => {
    const t = await ihbar(); const c = await gir('ds'); const ac = (x: object) => ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { ozet: 'Ö', musteriTuru: 'Bireysel Müşteri', ...x });
    expect((await ac({ karar: 'Kabul' })).statusCode).toBe(409);
    await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' });
    expect((await ac({ karar: 'Kabul' })).statusCode).toBe(409);
    expect((await ac({ karar: 'Koşullu Açılış' })).statusCode).toBe(400);
    const r = await ac({ karar: 'Koşullu Açılış', kosullar: 'Yalnız keşif' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().dosyaNo).toBe(t.talepNo); // YG-006: numara aynen sürer.
    expect((await ac({ karar: 'Koşullu Açılış', kosullar: 'x' })).statusCode).toBe(409);
  });
  it('yetki doğrulanınca Kabul açılır; dosya, sigorta ve taraflar kurulur', async () => {
    const t = await ihbar({ sigortaci: 'Deneme Sigorta', hasarNo: 'H-1' }); const c = await gir('ds');
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/yetki`, c, { durum: 'Doğrulandı' })).statusCode).toBe(400);
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/yetki`, c, { durum: 'Doğrulandı', dayanak: 'Ruhsat' })).statusCode).toBe(200);
    await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' });
    await sup.query(`UPDATE talep SET sigorta_hasar_dosya_no_beyan = NULL WHERE kimlik = $1`, [t.kimlik]); // YG029-KANIT
    const r0 = await ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { karar: 'Kabul', ozet: 'Ö', musteriTuru: 'Sigorta Şirketi' });
    expect(r0.statusCode).toBe(409); expect(r0.json().hata).toContain('hasar dosya numarası');
    const r = await ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { karar: 'Kabul', ozet: 'Ö', musteriTuru: 'Sigorta Şirketi', hasarNo: 'H-1' });
    expect(r.statusCode, r.body).toBe(200);
    const d = (await sup.query(`SELECT * FROM dosya WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect([d.statu, d.asama, d.dosya_niteligi, d.odeme_sorumlusu]).toEqual(['Açılış Kontrolünde', null, 'Sigorta bağlantılı', ['Sigorta']]);
    expect((await sup.query(`SELECT sigorta_hasar_dosya_no FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [d.kimlik])).rows[0].sigorta_hasar_dosya_no).toBe('H-1');
    expect((await sup.query(`SELECT taraf_rolu FROM dosya_tarafi WHERE dosya_ref = $1 ORDER BY talep_sahibi_mi DESC`, [d.kimlik])).rows.map((x) => x.taraf_rolu)).toEqual(['Kaptan', 'Yat Sahibi']);
    // F3 (CEO 26.12.2026): ekip tek ekranda atanır; tek "Dosya Ekibini Ata" kartı açılır, ayrı teknik atama kartı açılmaz.
    expect((await kart('Dosya Ekibi Ataması', d.kimlik)).baslik).toBe(`${d.dosya_no} · Dosya Ekibini Ata`); expect(await kart('Teknik Ekip Ataması', d.kimlik)).toBeUndefined();
  });
  it('ikinci ihbar ilk dosyaya bağlanır, numarası saklanır, ihbar edene ilk dosya numarası bildirilir', async () => {
    const a = await dosyaAc(); const t = await ihbar(); const c = await gir('ds');
    expect((await ist('GET', `/api/ihbar/${t.kimlik}`, c)).statusCode).toBe(200);
    const r = await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Mevcut dosyaya bağlandı', dosya: a.kimlik });
    expect(r.json().dosyaNo).toBe(a.dosyaNo);
    expect((await sup.query(`SELECT statu FROM talep WHERE kimlik = $1`, [t.kimlik])).rows[0].statu).toBe('Birleştirildi');
    expect((await sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`birlesti:${t.kimlik}`])).rows[0].metin).toContain(a.dosyaNo);
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { karar: 'Kabul', ozet: 'Ö', musteriTuru: 'Bireysel Müşteri' })).statusCode).toBe(409);
  });
  it('DNT-48: kapalı dosyaya bağlanmaz; birleştirilmiş dosya yerine ana dosyaya bağlanır', async () => {
    const c = await gir('ds');
    const kapali = await dosyaAc(); await sup.query(`UPDATE dosya SET statu = 'Kapalı', kapanma_nedeni = 'Bitti' WHERE kimlik = $1`, [kapali.kimlik]);
    const t1 = await ihbar();
    expect((await ist('POST', `/api/ihbar/${t1.kimlik}/mukerrerlik`, c, { sonuc: 'Mevcut dosyaya bağlandı', dosya: kapali.kimlik })).json().hata).toContain('Kapalı dosyaya bağlanamaz');
    const ana = await dosyaAc(); const alt = await dosyaAc(); await sup.query(`UPDATE dosya SET birlestirilen_ana_dosya_ref = $2 WHERE kimlik = $1`, [alt.kimlik, ana.kimlik]);
    const t2 = await ihbar();
    const r = await ist('POST', `/api/ihbar/${t2.kimlik}/mukerrerlik`, c, { sonuc: 'Mevcut dosyaya bağlandı', dosya: alt.kimlik }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().dosyaNo).toBe(ana.dosyaNo);
    expect((await sup.query(`SELECT mukerrer_dosya_ref FROM talep WHERE kimlik = $1`, [t2.kimlik])).rows[0].mukerrer_dosya_ref).toBe(ana.kimlik);
  });
  it('sicil bilgisi aynı yatta yeni yat kaydı açılmaz (T-YG090-SICIL)', async () => {
    const s = `TCSICIL-${Date.now()}`;
    const a = await dosyaAc({ yat: { adi: 'Sicil Yat A', markaDiger: 'M', modelDiger: 'M', boy: 10, govde: 'Fiber', sicil: s, bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    const t = await ihbar({ yat: { adi: 'Başka Ad', sicil: ` ${s.toLowerCase()} `, markaDiger: 'M', modelDiger: 'M', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    const y = (await sup.query(`SELECT (SELECT yat_ref FROM dosya WHERE kimlik = $1) a, (SELECT yat_ref FROM talep WHERE kimlik = $2) b`, [a.kimlik, t.kimlik])).rows[0];
    expect(y.b).toBe(y.a);
  });
  it('aynı yatta açık dosya aday olarak görünür; ayrı olay gerekçe ister', async () => {
    const a = await dosyaAc({ yat: { adi: 'Mükerrer Yat', markaDiger: 'M', modelDiger: 'M', boy: 10, govde: 'Fiber', govdeNo: 'GOV-1', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    const t = await ihbar({ yat: { adi: 'Mükerrer Yat', govdeNo: 'GOV-1', markaDiger: 'M', modelDiger: 'M', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } }); const c = await gir('ds');
    const j = (await ist('GET', `/api/ihbar/${t.kimlik}`, c)).json();
    expect(j.adaylar.map((x: any) => x.dosya_no)).toContain(a.dosyaNo);
    expect(j.adaylar[0].neden).toBe('Aynı Yat');
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Ayrı olay (gerekçeli)' })).statusCode).toBe(400);
  });
  it('Ret ve Yönlendirme gerekçe ister, numarayı Kapsam Dışı saklar', async () => {
    const t = await ihbar(); const c = await gir('ds'); const ac = (x: object) => ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { ozet: 'Ö', ...x });
    expect((await ac({ karar: 'Ret' })).statusCode).toBe(400);
    expect((await ac({ karar: 'Ret', gerekce: 'Kapsam dışı' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT statu FROM talep WHERE kimlik = $1`, [t.kimlik])).rows[0].statu).toBe('Kapsam Dışı / Yönlendirme');
    expect((await sup.query(`SELECT 1 FROM sigorta_gonderim WHERE tur = 'BLD-70' AND nesne_kimligi = $1`, [t.kimlik])).rowCount).toBe(0); // sigortadan gelmedi
    const s = await ihbar({ sahibiTuru: 'Sigorta Şirketi', yetkiDurumu: 'Doğrulandı', sigortaci: 'Deneme Sigorta', hasarNo: 'H-70', eposta: 'sg70@deneme.yatonet.local' }); // YG-1505 BLD-70
    expect((await ist('POST', `/api/ihbar/${s.kimlik}/acilis`, c, { ozet: 'Ö', karar: 'Ret', gerekce: 'Kapsam dışı' })).statusCode).toBe(200);
    const sg = (await sup.query(`SELECT alici, metin FROM sigorta_gonderim WHERE tur = 'BLD-70' AND nesne_kimligi = $1`, [s.kimlik])).rows[0];
    expect(sg.alici).toBe('sg70@deneme.yatonet.local'); expect(sg.metin).toContain('H-70'); expect(sg.metin).toContain('Deneme Sigorta');
  });
  it('yabancı sigortacı muhatap seçilemez', async () => {
    const t = await ihbar({ sahibiTuru: 'Yabancı Sigortacı / Sörveyör', yetkiDurumu: 'Doğrulandı', sigortaci: 'Foreign' }); const c = await gir('ds');
    await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' });
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { karar: 'Kabul', ozet: 'Ö', musteriTuru: 'Sigorta Şirketi' })).statusCode).toBe(400);
  });
  it('acil geçici açılış: yalnız Kritik, gerekçe ve tarih zorunlu, yetki beklemez', async () => {
    const t = await ihbar({ acil: true }); const c = await gir('ds'); const ac = (x: object) => ist('POST', `/api/ihbar/${t.kimlik}/acilis`, c, { karar: 'Kabul', ozet: 'Ö', musteriTuru: 'Bireysel Müşteri', ...x });
    await ist('POST', `/api/ihbar/${t.kimlik}/mukerrerlik`, c, { sonuc: 'Mükerrer değil' });
    expect((await ac({ acilGecici: true })).statusCode).toBe(400);
    const r = await ac({ acilGecici: true, eksikGerekce: 'Telefonla alındı', tamamlamaTarih: '2026-12-01' });
    expect(r.statusCode, r.body).toBe(200);
    expect((await sup.query(`SELECT tur FROM dosya_sure WHERE dosya_ref = $1 ORDER BY tur`, [r.json().kimlik])).rows.map((x) => x.tur)).toEqual(['Sahaya Ulaşma', 'Teknik Uzman Ataması']);
  });
});

describe('dosya ekibi (YG-047, YG-048, YG-146, YG-1530)', () => {
  it('yetki: DS, Yedek ve OY Operasyon Müdürü; teknik roller Teknik Müdür atar; yanlış rol kişi seçilemez', async () => {
    const d = await dosyaAc();
    expect((await ata(d.kimlik, 'ds', 'Dosya Sorumlusu', 'tm')).statusCode).toBe(403);
    expect((await ata(d.kimlik, 'tu', 'Teknik Uzman', 'opm')).statusCode).toBe(403);
    expect((await ata(d.kimlik, 'tu', 'Dosya Sorumlusu', 'opm')).statusCode).toBe(400);
    expect((await ist('GET', `/api/dosya/${d.kimlik}`, await gir('saha'))).statusCode).toBe(404);
  });
  it('dört rol atanınca dosya Aktif + Keşif olur, atama kartları kapanır, ekip görür', async () => {
    const d = await dosyaAc();
    await ekipKur(d.kimlik);
    const j = (await ist('GET', `/api/dosya/${d.kimlik}`, await gir('tu'))).json();
    expect([j.statu, j.asama]).toEqual(['Aktif', 'Keşif']);
    expect(j.ekip).toHaveLength(4);
    expect(j.gecmis.at(-1).yeni_statu).toBe('Aktif');
    expect((await kart('Dosya Ekibi Ataması', d.kimlik)).durum).toBe('Tamamlandı');
    expect(await kart('Teknik Ekip Ataması', d.kimlik)).toBeUndefined(); // F3: ayrı teknik kart açılmaz
    expect((await sup.query(`SELECT tamamlanma FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Teknik Uzman Ataması'`, [d.kimlik])).rows[0].tamamlanma).not.toBeNull();
    expect((await sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [K.tu, `Dosyaya Atandınız: ${d.dosyaNo}`])).rowCount).toBe(1);
  });
  it('devir notu olmadan yeni sorumluya geçilmez; önceki atama silinmez; yedek DS ile aynı olamaz', async () => {
    const d = await dosyaAc(); await ekipKur(d.kimlik);
    expect((await ata(d.kimlik, 'ds2', 'Dosya Sorumlusu', 'opm')).statusCode).toBe(400);
    expect((await ata(d.kimlik, 'ds', 'Yedek Sorumlu', 'opm')).statusCode).toBe(400);
    expect((await ata(d.kimlik, 'ds2', 'Dosya Sorumlusu', 'opm', { devirNotu: 'İzin' })).statusCode).toBe(200);
    const r = (await sup.query(`SELECT kullanici_ref, bitis_zamani, devir_notu FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Dosya Sorumlusu' ORDER BY atama_zamani`, [d.kimlik])).rows;
    expect(r).toHaveLength(2); expect(r[0].devir_notu).toBe('İzin'); expect(r[1].bitis_zamani).toBeNull();
    expect((await sup.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].r).toBe(K.ds2);
  });
  it('boy ve gövde bilinmeyen Normal dosyada Teknik Uzman atanmaz; tamamlanınca kart açılır; Yüksekte ön şart yok', async () => {
    const yat = { adi: 'Eksik Yat', markaDiger: 'X', modelDiger: 'Y', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' };
    const d = await dosyaAc({ yat });
    expect((await ata(d.kimlik, 'tu', 'Teknik Uzman', 'tm')).statusCode).toBe(409);
    expect(await kart('Teknik Ekip Ataması', d.kimlik)).toBeUndefined();
    await ata(d.kimlik, 'ds', 'Dosya Sorumlusu', 'opm');
    const c = await gir('ds');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { boy: 12 })).statusCode).toBe(400);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { boy: 12, govde: 'Ahşap', kaynak: 'Ruhsat' })).statusCode).toBe(200);
    // F3: Dosya Ekibini Ata kartı açıkken Teknik Uzman o formda seçilir (ayrı teknik kart açılmaz); tek rollü atama da çalışır.
    expect(await kart('Teknik Ekip Ataması', d.kimlik)).toBeUndefined(); expect((await kart('Dosya Ekibi Ataması', d.kimlik)).durum).toBe('Bekliyor');
    expect((await ata(d.kimlik, 'tu', 'Teknik Uzman', 'tm')).statusCode).toBe(200);
    const y = await dosyaAc({ yat: { adi: 'Eksik Yüksek', markaDiger: 'X', modelDiger: 'Y', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' }, oncelik: 'Yüksek', oncelikGerekcesi: 'G' });
    expect((await ata(y.kimlik, 'tu', 'Teknik Uzman', 'tm')).statusCode).toBe(200);
  });
  it('kapasite: %80 uyarı, %100 atama reddi; Saha Koordinatörü en fazla 3', async () => {
    const a = await dosyaAc(); const b = await dosyaAc(); const c = await dosyaAc(); const e = await dosyaAc();
    expect((await ata(a.kimlik, 'saha', 'Saha Koordinatörü', 'tm')).statusCode).toBe(200);
    expect((await ata(b.kimlik, 'saha', 'Saha Koordinatörü', 'tm')).statusCode).toBe(200);
    const u = await ata(c.kimlik, 'saha', 'Saha Koordinatörü', 'tm');
    expect(u.json().uyari).toContain('%100');
    expect((await sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE 'İş Yükü Uyarısı%'`, [K.opm])).rows[0].n).toBeGreaterThanOrEqual(1); // T-YG543-YUK
    expect((await ata(e.kimlik, 'saha', 'Saha Koordinatörü', 'tm')).statusCode).toBe(409);
    const o = (await ist('GET', `/api/dosya/${e.kimlik}/ekip-oneri?rol=${encodeURIComponent('Saha Koordinatörü')}`, await gir('tm'))).json();
    expect(o[0].oran).toBe(100);
  });
});

describe('öncelik (YG-036, YG-1595)', () => {
  const hazir = async (e: object = {}) => { const d = await dosyaAc(e); await ekipKur(d.kimlik); return d; };
  it('DS yükseltir; ekip dışı yapamaz', async () => {
    const d = await hazir();
    expect((await ist('POST', `/api/dosya/${d.kimlik}/oncelik`, await gir('tm'), { oncelik: 'Yüksek' })).statusCode).toBe(403);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/oncelik`, await gir('ds'), { oncelik: 'Yüksek' })).json().durum).toBe('Yükseltildi');
  });
  it('düşürme gerekçe ister, OY ve TY birlikte onaylar; karara kadar öncelik kalır', async () => {
    const d = await hazir({ oncelik: 'Yüksek', oncelikGerekcesi: 'G' }); const c = await gir('ds');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/oncelik`, c, { oncelik: 'Normal' })).statusCode).toBe(400);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/oncelik`, c, { oncelik: 'Normal', gerekce: 'Tehlike geçti' })).json().durum).toBe('Onaya Gönderildi');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/oncelik`, c, { oncelik: 'Normal', gerekce: 'Tekrar' })).statusCode).toBe(409);
    const t = (await sup.query(`SELECT kimlik FROM oncelik_talebi WHERE dosya_ref = $1`, [d.kimlik])).rows[0];
    const k = await kart('Öncelik Düşürme', t.kimlik);
    expect((await karar(k.kimlik, 'oy', 'Onaya Gönder')).statusCode).toBe(200);
    expect((await sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].oncelik).toBe('Yüksek');
    expect((await karar(k.kimlik, 'ty', 'Onayla')).statusCode).toBe(200);
    expect((await sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].oncelik).toBe('Normal');
  });
  it('K9C-K3: ilk görüş ayrılığından sonra konu doğrudan Teknik ve Operasyon Direktörüne gider; Direktörün reddi kapatır', async () => {
    const d = await hazir({ oncelik: 'Yüksek', oncelikGerekcesi: 'G' });
    await ist('POST', `/api/dosya/${d.kimlik}/oncelik`, await gir('ds'), { oncelik: 'Planlı', gerekce: 'G' });
    const t = (await sup.query(`SELECT kimlik FROM oncelik_talebi WHERE dosya_ref = $1`, [d.kimlik])).rows[0];
    await karar((await kart('Öncelik Düşürme', t.kimlik)).kimlik, 'oy', 'Onaya Gönder');
    await karar((await kart('Öncelik Düşürme', t.kimlik)).kimlik, 'ty', 'Reddet', 'Hayır');
    expect((await sup.query(`SELECT kademe FROM oncelik_talebi WHERE kimlik = $1`, [t.kimlik])).rows[0].kademe).toBe(1);
    const tod = await sup.query(`SELECT * FROM is_karti WHERE tur = 'Öncelik Düşürme' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [t.kimlik]);
    expect(tod.rowCount).toBe(1); expect(tod.rows[0].zincir).toEqual([(await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü'`)).rows[0].kimlik]);
    await karar(tod.rows[0].kimlik, 'tod', 'Reddet', 'Hayır');
    expect((await sup.query(`SELECT durum FROM oncelik_talebi WHERE kimlik = $1`, [t.kimlik])).rows[0].durum).toBe('Reddedildi');
    expect((await sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].oncelik).toBe('Yüksek');
  });
  it('Risk Kontrol Altına Alındı Kritiği Yükseğe indirir, sahaya ulaşma sayacını kapatır', async () => {
    const t = await hazir({ acil: true });
    expect((await ist('POST', `/api/dosya/${t.kimlik}/risk-kontrol`, await gir('tu'))).statusCode).toBe(403);
    expect((await ist('POST', `/api/dosya/${t.kimlik}/risk-kontrol`, await gir('ds'))).json().oncelik).toBe('Yüksek');
    expect((await sup.query(`SELECT tamamlanma FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Sahaya Ulaşma'`, [t.kimlik])).rows[0].tamamlanma).not.toBeNull();
    expect((await sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Talebi Hazır' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [t.kimlik])).rows[0].n).toBe(1); // DNT-133
    expect((await ist('POST', `/api/dosya/${t.kimlik}/risk-kontrol`, await gir('ds'))).statusCode).toBe(409);
  });
});

describe('aşama kapıları (YG-065, YG-1468)', () => {
  it('açılışı yapana düşen eksik bilgi görevleri Dosya Sorumlusu atanınca ona devredilir (DNT-131)', async () => {
    const d = await dosyaAc();
    await sup.query(`INSERT INTO is_karti (tur, kategori, baslik, sahip_kullanici_ref, nesne_turu, nesne_kimligi) VALUES ('Eksik Dosya Bilgisi','gorev','E',$1,'Dosya',$2)`, [K.opm, d.kimlik]);
    await ekipKur(d.kimlik);
    const s = (await sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE tur = 'Eksik Dosya Bilgisi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rows;
    expect(s.length).toBeGreaterThan(0); expect(s.every((x) => x.sahip_kullanici_ref === K.ds)).toBe(true);
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [d.kimlik]);
  });
  it('marka ve model dosya ekranından girilir; listede yoksa Diğer ile yazılır, hemen geçerlidir ve haftalık toplu onay listesine girer (CEO 17.12.2026, SDL-M6)', async () => {
    const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds');
    const yat = (await sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    await sup.query(`UPDATE yat SET marka_model_ref = NULL, marka_diger = NULL, model_diger = NULL WHERE kimlik = $1`, [yat]);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { markaDiger: 'Deneme Tersanesi' })).statusCode).toBe(400);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { markaModelId: '00000000-0000-0000-0000-000000000000' })).statusCode).toBe(400);
    { const r = await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { markaDiger: 'Deneme Tersanesi', modelDiger: 'DT 47' }); expect(r.statusCode, r.body).toBe(200); }
    expect((await sup.query(`SELECT marka_diger, model_diger, diger_onay_durumu FROM yat WHERE kimlik = $1`, [yat])).rows[0]).toMatchObject({ marka_diger: 'Deneme Tersanesi', model_diger: 'DT 47', diger_onay_durumu: 'Bekliyor' });
    expect((await sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Marka Model Onayı' AND ozet = 'Deneme Tersanesi / DT 47'`)).rowCount).toBe(0); // SDL-M6: kayıt başına kart yok
    expect((await (await import('../src/yat.js')).bekleyenMarkaModeller(db)).some((x) => x.marka === 'Deneme Tersanesi' && x.model === 'DT 47')).toBe(true);
    const mm = (await sup.query(`SELECT kimlik FROM yat_marka_model LIMIT 1`)).rows[0].kimlik;
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { markaModelId: mm })).statusCode).toBe(200);
    expect((await sup.query(`SELECT marka_model_ref, marka_diger FROM yat WHERE kimlik = $1`, [yat])).rows[0]).toMatchObject({ marka_model_ref: mm, marka_diger: null });
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [d.kimlik]); // sonraki testlerin kapasite hesabını etkilemesin
  });
  it('Diğer markadan doğrulanmış modele geçilince (SDL-M6 öncesi açılmış) Marka Model Onayı kartı kapanır; aynı adı kullanan başka yat varsa açık kalır (S5)', async () => {
    const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds'); const ad = `S5 Tersanesi ${Math.random().toString(36).slice(2, 7)}`;
    const yat = (await sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref as string;
    const yat2 = (await sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [(await dosyaAc()).kimlik])).rows[0].yat_ref as string;
    const mm = (await sup.query(`SELECT kimlik FROM yat_marka_model LIMIT 1`)).rows[0].kimlik;
    const kartim = async () => (await sup.query(`SELECT durum, ozet, nesne_kimligi FROM is_karti WHERE tur = 'Marka Model Onayı' AND ozet LIKE $1`, [`${ad} / S5%`])).rows;
    const yaz = async (g: object) => { const r = await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, g); expect(r.statusCode, r.body).toBe(200); };
    await yaz({ markaDiger: ad, modelDiger: 'S5 40' });
    expect(await kartim()).toHaveLength(0); // SDL-M6: yeni girişte kart açılmaz; eski kart elle kurulur
    { const { kartAc } = await import('../src/is_motoru.js'); const om = (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0].kimlik;
      await kartAc(db, { tur: 'Marka Model Onayı', baslik: `Marka–Model Listesine Ekleme · ${ad} S5 40`, ozet: `${ad} / S5 40`, hazirlayan: K.ds, zincir: [om], nesneTuru: 'Yat', nesneKimligi: yat }); }
    expect(await kartim()).toMatchObject([{ durum: 'Bekliyor', nesne_kimligi: yat }]);
    await sup.query(`UPDATE yat SET marka_model_ref = NULL, marka_diger = $2, model_diger = 'S5 40', diger_onay_durumu = 'Bekliyor' WHERE kimlik = $1`, [yat2, ad]);
    await yaz({ markaModelId: mm }); // başka yat aynı Diğer adını kullanıyor: kart açık kalır, o yata aktarılır
    expect(await kartim()).toMatchObject([{ durum: 'Bekliyor', nesne_kimligi: yat2 }]);
    await yaz({ markaDiger: ad, modelDiger: 'S5 40' });
    expect(await kartim()).toHaveLength(1); // aynı ad için ikinci kart açılmaz
    await sup.query(`UPDATE yat SET marka_model_ref = $2, marka_diger = NULL, model_diger = NULL, diger_onay_durumu = NULL WHERE kimlik = $1`, [yat2, mm]);
    await yaz({ markaModelId: mm }); // adı kullanan başka yat kalmadı: kart kapanır
    const k = await kartim(); expect(k).toHaveLength(1); expect(k[0].durum).toBe('Tamamlandı'); expect(k[0].ozet).toContain('Doğrulanmış modele geçildi');
    expect((await sup.query(`SELECT gerekce FROM denetim_izi WHERE eylem = 'Marka Model Onayı Kartı Kapandı' AND nesne_kimligi = $1 ORDER BY olay_zamani DESC LIMIT 1`, [yat])).rows[0]?.gerekce).toBe('Doğrulanmış modele geçildi');
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [d.kimlik]);
  });
  it('yalnız sıradaki aşama; teklif öncesi marka, boy, gövde ve tahrik zorunlu', async () => {
    const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Onay', gerekce: 'x' })).statusCode).toBe(400);
    const r = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Teklif', gerekce: 'x' });
    expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('tahrik');
    await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Teklif', gerekce: 'x' });
    // K32 (U1-018): elle denemede kart açılmaz; engel ve Yat Bilgisini Tamamla düğmesi yanıtta döner.
    expect((await sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rows[0].n).toBe(0);
    await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { tahrik: 'Çift dizel' });
    await sup.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, planlanan_baslangic, planlanan_bitis, sorumlu_ref, durum, olusturan_ref) VALUES ($1,'Sınama',now(),now() + interval '1 hour',$2,'Tamamlandı',$2)`, [d.kimlik, K.tu]);
    { // YG-158: yetkisiz kaynaktan gelen karar doğrulanmadan kapı geçilmez; yat sahibinden gelen kilitlemez
      const ys = (await sup.query(`SELECT kimlik FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [d.kimlik])).rows[0].kimlik;
      const z = new Date(Date.now() - 3_600_000).toISOString();
      expect((await ist('POST', `/api/dosya/${d.kimlik}/talimat`, c, { kanal: 'E-posta', tur: 'Talimat', gonderen: 'Yat sahibi', zaman: z, metin: 'Devam', kaynakTaraf: ys })).json().kaynakYetkili).toBe(true);
      const yk = await ist('POST', `/api/dosya/${d.kimlik}/talimat`, c, { kanal: 'WhatsApp', tur: 'Karar', gonderen: 'Marina personeli', zaman: z, metin: 'Yat taşınsın' }); expect(yk.json().kaynakYetkili).toBe(false);
      expect((await sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Yetkisiz Kaynak Talimatı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rowCount).toBe(1);
      const r1 = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Teklif', gerekce: 'Keşif bitti' }); expect(r1.statusCode).toBe(409); expect(r1.json().hata).toContain('Yetkisiz kaynak');
      expect((await ist('POST', `/api/talimat/${yk.json().kimlik}/kaynak`, await gir('tu'), { sonuc: 'Doğrulandı', not: 'x' })).statusCode).not.toBe(200);
      expect((await ist('POST', `/api/talimat/${yk.json().kimlik}/kaynak`, c, { sonuc: 'Doğrulandı' })).statusCode).toBe(400);
      { const x = await ist('POST', `/api/talimat/${yk.json().kimlik}/kaynak`, c, { sonuc: 'Dikkate Alınmadı', not: 'Yat sahibi telefonda teyit etmedi' }); expect(x.statusCode, x.body).toBe(200); }
      expect((await sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Yetkisiz Kaynak Talimatı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rowCount).toBe(0);
    }
    expect((await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Teklif', gerekce: 'Keşif bitti' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND durum <> 'Tamamlandı'`, [d.kimlik])).rows[0].n).toBe(0);
  });
});

describe('Beklemede (YG-068, YG-069, YG-070, YG-1491)', () => {
  const hazir = async () => { const d = await dosyaAc(); await ekipKur(d.kimlik); return d; };
  const bek = async (id: string, e: object = {}) => ist('POST', `/api/dosya/${id}/beklemede`, await gir('ds'), { neden: 'Hava', sorumlu: K.ds, hedefTarih: '2099-01-01', kanitBelge: await belgeYukle(id), ...e });
  it('neden, sorumlu, hedef ve kanıt olmadan açılmaz; sözlük dışı neden yok; statü korunur', async () => {
    const d = await hazir();
    expect((await bek(d.kimlik, { neden: 'Keyfî' })).statusCode).toBe(400);
    expect((await bek(d.kimlik, { hedefTarih: '2020-01-01' })).statusCode).toBe(400);
    expect((await bek(d.kimlik, { kanitBelge: null })).statusCode).toBe(400);
    expect((await bek(d.kimlik, { sorumlu: K.saha })).statusCode).toBe(400);
    const r = await bek(d.kimlik);
    expect(r.statusCode, r.body).toBe(200); expect(r.json().sayacDurur).toBe(true);
    expect((await sup.query(`SELECT statu, asama FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0]).toEqual({ statu: 'Aktif', asama: 'Keşif' });
    expect((await bek(d.kimlik)).statusCode).toBe(409);
    // EKSD1-K1 (CEO 22.12.2026): işareti yalnız Dosya Sorumlusu veya Operasyon Müdürü kaldırır; diğer roller 403.
    expect((await ist('POST', `/api/beklemede/${r.json().kimlik}/kaldir`, await gir('tu'), {})).statusCode).toBe(403);
    expect((await ist('POST', `/api/beklemede/${r.json().kimlik}/kaldir`, await gir('ds'), {})).statusCode).toBe(200);
    expect((await ist('POST', `/api/beklemede/${r.json().kimlik}/kaldir`, await gir('ds'), {})).statusCode).toBe(409);
    expect((await ist('POST', `/api/beklemede/${(await bek(d.kimlik)).json().kimlik}/kaldir`, await gir('opm'), {})).statusCode).toBe(200);
  });
  it('sayaç: Bilgi işler, Parça yalnız tedarikçi kaynaklıysa durur', async () => {
    const d = await hazir();
    expect((await bek(d.kimlik, { neden: 'Bilgi' })).json().sayacDurur).toBe(false);
    expect((await bek(d.kimlik, { neden: 'Parça' })).json().sayacDurur).toBe(false);
    await sup.query(`UPDATE beklemede_isareti SET kaldirilma_zamani = now() WHERE dosya_ref = $1 AND neden = 'Parça'`, [d.kimlik]);
    expect((await bek(d.kimlik, { neden: 'Parça', tedarikciKaynakli: true })).json().sayacDurur).toBe(true);
  });
  it('sayaç durduran işaret bitişi ileri taşır', async () => {
    const d = await hazir(); await bek(d.kimlik);
    await sup.query(`UPDATE beklemede_isareti SET olusturma_zamani = now() - interval '5 hours' WHERE dosya_ref = $1`, [d.kimlik]);
    await sup.query(`UPDATE dosya_sure SET baslangic = now() - interval '10 hours' WHERE dosya_ref = $1 AND tur = 'Randevu İletişimi'`, [d.kimlik]);
    const once = (await sup.query(`SELECT bitis FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Randevu İletişimi'`, [d.kimlik])).rows[0].bitis;
    const j = (await ist('GET', `/api/dosya/${d.kimlik}`, await gir('ds'))).json();
    const sn = (+new Date(j.sureler.find((x: any) => x.tur === 'Randevu İletişimi').bitis) - +once) / 1000;
    expect(sn).toBeGreaterThan(5 * 3600 - 60); expect(sn).toBeLessThan(5 * 3600 + 60);
  });
  it('10. gün yükseltme, 45. gün karar kartı; otomatik kapanmaz; karar kaydedilir', async () => {
    const d = await hazir(); const r = await bek(d.kimlik);
    await sup.query(`UPDATE beklemede_isareti SET olusturma_zamani = now() - interval '11 days' WHERE kimlik = $1`, [r.json().kimlik]);
    await beklemedeIsle(db);
    expect((await sup.query(`SELECT eskalasyon_zamani FROM beklemede_isareti WHERE kimlik = $1`, [r.json().kimlik])).rows[0].eskalasyon_zamani).not.toBeNull();
    expect((await sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [K.opm, `Beklemede 10. Gün: ${d.dosyaNo}`])).rowCount).toBe(1);
    await sup.query(`UPDATE beklemede_isareti SET olusturma_zamani = now() - interval '46 days' WHERE kimlik = $1`, [r.json().kimlik]);
    await beklemedeIsle(db); await beklemedeIsle(db);
    expect((await sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Beklemede 45. Gün Kararı' AND nesne_kimligi = $1`, [r.json().kimlik])).rows[0].n).toBe(1);
    expect((await sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].statu).toBe('Aktif');
    expect((await ist('POST', `/api/beklemede/${r.json().kimlik}/karar`, await gir('ds'), { karar: 'Devam' })).statusCode).toBe(403);
    expect((await ist('POST', `/api/beklemede/${r.json().kimlik}/karar`, await gir('opm'), { karar: 'Kontrollü Askıda' })).statusCode).toBe(400); // TZ-9: yeniden başlama koşulu zorunlu (BLD-10)
    expect((await ist('POST', `/api/beklemede/${r.json().kimlik}/karar`, await gir('opm'), { karar: 'Kontrollü Askıda', kosul: 'hava koşullarının düzelmesi' })).statusCode).toBe(200);
    expect((await ist('POST', `/api/beklemede/${r.json().kimlik}/karar`, await gir('opm'), { karar: 'Devam' })).statusCode).toBe(409); // DNT-42: karar bir kez verilir
    expect((await sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].statu).toBe('Kontrollü Askıda');
  });
  it('EKS11-K6: 45. gün kartını tutan Operasyon Müdürü kararı dosyanın Beklemede İşareti bölümünden verir; kart kapanır', async () => {
    const d = await hazir(); const id = (await bek(d.kimlik)).json().kimlik;
    await sup.query(`UPDATE beklemede_isareti SET olusturma_zamani = now() - interval '46 days' WHERE kimlik = $1`, [id]);
    await beklemedeIsle(db);
    const kart = (await sup.query(`SELECT k.durum, r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.sahip_rol_ref WHERE k.tur = 'Beklemede 45. Gün Kararı' AND k.nesne_kimligi = $1`, [id])).rows[0];
    expect(kart).toMatchObject({ durum: 'Bekliyor', rol_adi: 'Operasyon Müdürü' });
    const opm = (await ist('GET', `/api/dosya/${d.kimlik}`, await gir('opm'))).json();
    expect(opm.izinler).toContain('dosya.ata.operasyon'); // düğmeler yalnız bu izinde çıkar
    expect(opm.bekleme.find((b: any) => b.kimlik === id).karar45_bekliyor).toBe(true);
    expect((await ist('GET', `/api/dosya/${d.kimlik}`, await gir('ds'))).json().izinler).not.toContain('dosya.ata.operasyon');
    expect((await ist('POST', `/api/beklemede/${id}/karar`, await gir('opm'), { karar: 'Devam' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT durum FROM is_karti WHERE tur = 'Beklemede 45. Gün Kararı' AND nesne_kimligi = $1`, [id])).rows[0].durum).toBe('Tamamlandı');
    const sonra = (await ist('GET', `/api/dosya/${d.kimlik}`, await gir('opm'))).json().bekleme.find((b: any) => b.kimlik === id);
    expect(sonra).toMatchObject({ karar45_bekliyor: false, gun45_karari: 'Devam', kaldirilma_zamani: null });
    expect((await sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].statu).toBe('Aktif');
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [d.kimlik]); // sonraki testlerde kişi kapasitesi dolmasın
  });
  it('uzatma 15 gün; ilk üçü Operasyon Müdürü, 4. uzatma Direktör', async () => {
    const d = await hazir(); const id = (await bek(d.kimlik)).json().kimlik; const c = await gir('ds');
    expect((await ist('POST', `/api/beklemede/${id}/uzat`, c, {})).statusCode).toBe(400);
    expect((await ist('POST', `/api/beklemede/${id}/uzat`, c, { gerekce: 'Hava devam' })).statusCode).toBe(200);
    expect((await ist('POST', `/api/beklemede/${id}/uzat`, c, { gerekce: 'Yine' })).statusCode).toBe(409);
    expect((await karar((await kart('Beklemede Uzatma', id)).kimlik, 'opm', 'Onayla')).statusCode).toBe(200);
    const b = (await sup.query(`SELECT hedef_tarih::text h, uzatma_sayisi u FROM beklemede_isareti WHERE kimlik = $1`, [id])).rows[0];
    expect([b.h, b.u]).toEqual(['2099-01-16', 1]);
    await sup.query(`UPDATE beklemede_isareti SET uzatma_sayisi = 3 WHERE kimlik = $1`, [id]);
    await ist('POST', `/api/beklemede/${id}/uzat`, c, { gerekce: 'Dördüncü' });
    const k = await kart('Beklemede Uzatma', id);
    expect((await karar(k.kimlik, 'opm', 'Onayla')).statusCode).toBe(403);
    expect((await karar(k.kimlik, 'tod', 'Onayla')).statusCode).toBe(200);
  });
});

describe('süre aşımı ve açık konu (YG-040, YG-059)', () => {
  it('aşılan süre bir kez bildirilir', async () => {
    const t = await ihbar();
    await sup.query(`UPDATE dosya_sure SET bitis = now() - interval '1 minute' WHERE talep_ref = $1`, [t.kimlik]);
    await sureIsle(db); await sureIsle(db);
    expect((await sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [K.opm, `Süre Aşıldı · İlk Yanıt: ${t.talepNo}`])).rows[0].n).toBe(1);
  });
  it('sahipsiz konu açılmaz; kanıt olmadan doğrulamaya geçmez; sahibi kendi konusunu kapatamaz', async () => {
    const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/konu`, c, { baslik: 'K', hedefTarih: '2026-12-01', kabulOlcutu: 'Ö' })).statusCode).toBe(400);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/konu`, c, { baslik: 'K', sahip: K.ds, hedefTarih: '2026-12-01' })).json().hata).toContain('Kabul ölçütü'); // YG-057
    const r = await ist('POST', `/api/dosya/${d.kimlik}/konu`, c, { baslik: 'K', sahip: K.ds, hedefTarih: '2026-12-01', kabulOlcutu: 'Ö' });
    expect(r.json().konu_no).toBe(`${d.dosyaNo}-AK01`);
    const id = r.json().kimlik;
    expect((await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'Kapalı' })).statusCode).toBe(409);
    await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'İşlemde' });
    expect((await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'Doğrulamada' })).statusCode).toBe(400);
    await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'Doğrulamada', kanit: 'Foto' });
    expect((await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'Kapalı' })).statusCode).toBe(403);
    expect((await ist('POST', `/api/konu/${id}/durum`, await gir('tu'), { statu: 'Kapalı' })).statusCode).toBe(200);
    // YG1382-CAKISMA: eski sürümle gelen güncelleme reddedilir ve çakışma işaretlenir; güncel sürümle geçer
    const kd = (await ist('GET', `/api/dosya/${d.kimlik}`, c)).json();
    const sk = kd.konular.find((x: { kimlik: string }) => x.kimlik === id).surum as number;
    const ck = await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'İşlemde', gerekce: 'G', surum: sk - 1 });
    expect(ck.statusCode).toBe(409); expect(ck.json().cakisma).toBe(true); expect(ck.json().hata).toContain('Güncel kaydı');
    expect((await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'İşlemde', gerekce: 'G', surum: sk })).statusCode).toBe(200);
    const sy = kd.yat.kayit_surumu as number;
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { tahrik: 'Dizel', surum: sy })).statusCode).toBe(200);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, c, { tahrik: 'Dizel', surum: sy })).json().cakisma).toBe(true);
  });
  it('DNT-43: takvimde olmayan tarih alana özgü iletiyle 400; eşzamanlı iki geçişten yalnız biri yazılır', async () => {
    const { takvimTarihi } = await import('../src/dosya.js');
    expect([takvimTarihi('2026-02-28'), takvimTarihi('2028-02-29'), takvimTarihi('2026-02-31'), takvimTarihi('2026-13-01'), takvimTarihi('2026-1-01'), takvimTarihi(undefined)]).toEqual([true, true, false, false, false, false]);
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds');
    await sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, K.ds]);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/konu`, c, { baslik: 'K', sahip: K.ds, hedefTarih: '2026-02-31', kabulOlcutu: 'Ö' })).json().hata).toBe('Hedef tarihi geçerli giriniz.');
    const id = (await ist('POST', `/api/dosya/${d.kimlik}/konu`, c, { baslik: 'K', sahip: K.tu, hedefTarih: '2026-12-01', kabulOlcutu: 'Ö' })).json().kimlik;
    expect((await ist('POST', `/api/konu/${id}/hedef`, c, { tarih: '2026-04-31', gerekce: 'G' })).json().hata).toBe('Yeni hedef tarih ve gerekçe zorunludur.');
    await ist('POST', `/api/konu/${id}/durum`, c, { statu: 'İşlemde' });
    const [a1, a2] = await Promise.all([ist('POST', `/api/konu/${id}/durum`, c, { statu: 'Doğrulamada', kanit: 'Foto' }), ist('POST', `/api/konu/${id}/durum`, await gir('tu'), { statu: 'Geçersiz' })]);
    expect([a1.statusCode, a2.statusCode].filter((x) => x === 200)).toHaveLength(1);
    expect([a1.statusCode, a2.statusCode].filter((x) => x === 409)).toHaveLength(1);
  });
  it('Uygulama, Kontrol ve Teslim aşama kapıları (YG065-KAPI)', async () => {
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds');
    await sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2, statu = 'Aktif', asama = 'Onay' WHERE kimlik = $1`, [d.kimlik, K.ds]);
    const r1 = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Uygulama', gerekce: 'x' }); expect(r1.statusCode).toBe(409); expect(r1.json().hata).toContain('onaylanmış bir fiyat teklifi'); expect(r1.json()).toMatchObject({ islem: 'Eksiği Tamamla', hedef: 'yapilacaklar' }); // YG-067
    await sup.query(`UPDATE dosya SET asama = 'Uygulama' WHERE kimlik = $1`, [d.kimlik]);
    const r2 = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Kontrol', gerekce: 'x' }); expect(r2.statusCode).toBe(409); expect(r2.json().hata).toContain('yayımlanmış bir iş emri');
    { // BLG-2: yalnız keşif iş emri varken Kontrole geçilmez
      await sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-TK126','TK Firma','Çözüm Ortağı',$1) ON CONFLICT DO NOTHING`, [K.ds]);
      const kn = (await sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'KN',$2,(SELECT kimlik FROM kurulus WHERE sicil_no = 'S-TK126'),'Y','K','Tamamlandı',$3) RETURNING kimlik`, [`${d.dosyaNo}-KN99`, d.kimlik, K.ds])).rows[0].kimlik;
      const rkn = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Kontrol', gerekce: 'x' }); expect(rkn.statusCode).toBe(409); expect(rkn.json().hata).toContain('keşif iş emri sayılmaz');
      void kn; // keşif iş emri Tamamlandı kalır; onarım iş emri eklenince kapı yalnız teknik kabulü arar
    }
    { // DNT-126: firma "İş Tamamlandı" dese de teknik kabul olmadan Kontrole geçilmez
      await sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-TK126','TK Firma','Çözüm Ortağı',$1) ON CONFLICT DO NOTHING`, [K.ds]);
      const e = (await sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,(SELECT kimlik FROM kurulus WHERE sicil_no = 'S-TK126'),'Y','K','Tamamlandı',$3) RETURNING kimlik`, [`${d.dosyaNo}-ON26`, d.kimlik, K.ds])).rows[0].kimlik;
      const rk = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Kontrol', gerekce: 'x' }); expect(rk.statusCode).toBe(409); expect(rk.json().hata).toContain('teknik kabulü');
      await sup.query(`UPDATE is_emri SET teknik_kabul_sonucu = 'Kabul' WHERE kimlik = $1`, [e]);
      expect((await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Kontrol', gerekce: 'x' })).statusCode).toBe(200);
      await sup.query(`UPDATE dosya SET asama = 'Uygulama' WHERE kimlik = $1`, [d.kimlik]);
    }
    await sup.query(`UPDATE dosya SET asama = 'Kontrol' WHERE kimlik = $1`, [d.kimlik]);
    await sup.query(`INSERT INTO kontrol_listesi_kaydi (kayit_no, dosya_ref, kontrol_listesi, hazirlayan_ref) VALUES ($1, $2, 'KL-T', $3)`, [`${d.dosyaNo}-KLT`, d.kimlik, K.ds]);
    const r3 = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Teslim', gerekce: 'x' }); expect(r3.statusCode).toBe(409); expect(r3.json().hata).toContain('1 kontrol listesinin');
    await sup.query(`UPDATE kontrol_listesi_kaydi SET statu = 'Tamamlandı' WHERE dosya_ref = $1`, [d.kimlik]);
    expect((await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Teslim', gerekce: 'x' })).statusCode).toBe(200);
  });
  it('gecikmiş konu sahibine/DS ve 3 günde Operasyon Müdürüne bir kez yükselir; hedef tarihi yalnız DS gerekçeyle değiştirir (T-YG059)', async () => {
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds');
    await sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, K.ds]);
    const id = (await ist('POST', `/api/dosya/${d.kimlik}/konu`, c, { baslik: 'Gecikecek', sahip: K.tu, hedefTarih: '2026-12-01', kabulOlcutu: 'Ö' })).json().kimlik;
    expect((await ist('POST', `/api/konu/${id}/hedef`, await gir('tu'), { tarih: '2026-12-10', gerekce: 'G' })).statusCode).toBe(403);
    expect((await ist('POST', `/api/konu/${id}/hedef`, c, { tarih: '2026-12-10' })).statusCode).toBe(400);
    expect((await ist('POST', `/api/konu/${id}/hedef`, c, { tarih: '2026-12-10', gerekce: 'Parça bekleniyor' })).statusCode).toBe(200);
    const t0 = new Date('2026-12-14T09:00:00+03:00');
    expect(await acikKonuGecikmeIsle(db, t0)).toBeGreaterThanOrEqual(2); await acikKonuGecikmeIsle(db, t0);
    expect((await sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [K.tu, `konu-gecikme:${id}:2026-12-10`])).rows[0].n).toBe(1);
    expect((await sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [K.opm, `konu-gecikme-ust:${id}:2026-12-10`])).rows[0].n).toBe(1);
  });
});

describe('arama ve erişim', () => {
  it('yalnız erişilebilir dosya döner; dosya.tum her şeyi görür', async () => {
    const d = await dosyaAc({ yat: { adi: 'Aranan Tekne', markaDiger: 'X', modelDiger: 'Y', boy: 10, govde: 'Fiber', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    expect((await ist('GET', '/api/ara?q=Aranan', await gir('saha'))).json().dosyalar).toEqual([]);
    expect((await ist('GET', '/api/ara?q=Aranan', await gir('opm'))).json().dosyalar[0].dosya_no).toBe(d.dosyaNo);
    expect((await ist('GET', '/api/dosya', await gir('saha'))).json().find((x: any) => x.dosya_no === d.dosyaNo)).toBeUndefined();
    expect((await ist('GET', '/api/dosya?kapsam=tum', await gir('opm'))).json().find((x: any) => x.dosya_no === d.dosyaNo)).toBeDefined();
  });
  it('DSY-S3: seçilen sıralama sunucuda uygulanır (en yeni önce / en eski önce)', async () => {
    const t = await gir('opm');
    const yeni = (await ist('GET', '/api/dosya?kapsam=tum&sira=no:azalan', t)).json() as { acilis_tarihi: string; dosya_no: string }[];
    const eski = (await ist('GET', '/api/dosya?kapsam=tum&sira=no:artan', t)).json() as { dosya_no: string }[];
    expect(yeni.length).toBeGreaterThan(1);
    expect(yeni[0]!.dosya_no).toBe(eski[eski.length - 1]!.dosya_no);
    expect((await ist('GET', '/api/dosya?kapsam=tum&sira=gecersiz', t)).statusCode).toBe(200);
  });
  it('dış kullanıcı dosya listesine giremez', async () => {
    const g = await s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, payload: { kimlik: 'yatsahibi' + D, parola: PAROLA } });
    const c = ckr(g); await ist('POST', '/api/kimlik/sms', c);
    const o = ckr(await ist('POST', '/api/kimlik/dogrula', c, { kod: sms.gidenler.at(-1)!.metin.match(/\d{6}/)![0] }));
    expect((await ist('GET', '/api/dosya', o)).statusCode).toBe(403);
    expect((await ist('GET', '/api/ihbar', o)).statusCode).toBe(403);
  });
});

describe('durum boyutları (YG-005)', () => {
  it('boyutlar kayıtlardan hesaplanır; engelleyen boyut tek tanımdan gelir; dış rol göremez', async () => {
    const d = await dosyaAc(); await ekipKur(d.kimlik); const c = await gir('ds');
    const r = await ist('GET', `/api/dosya/${d.kimlik}/durum-boyutlari`, c); expect(r.statusCode, r.body).toBe(200);
    const m = Object.fromEntries(r.json().map((x: { boyut: string }) => [x.boyut, x]));
    expect(Object.keys(m)).toEqual(['Müşteri Onayı', 'Satın Alma', 'Teknik İlerleme', 'Kalite', 'Ödeme', 'Kapanış']);
    expect(m['Müşteri Onayı'].durum).toBe('Başlamadı'); expect(m['Satın Alma'].durum).toBe('Gerekmez');
    expect(m['Teknik İlerleme'].engelleyenler).toEqual(['Müşteri Onayı']);
    expect(m['Kapanış'].engelleyenler).toEqual(['Teknik İlerleme', 'Kalite', 'Ödeme']);
    const { ENGELLER } = await import('../src/durum_boyutlari.js'); expect(ENGELLER['Kapanış'].engelleyen).toContain('Satın Alma');
  });
});

describe('talimat ve karar kaydı (YG-569, YG-570)', () => {
  it('özgün metin, gönderen ve zamanla kaydedilir; zorunlu alanlar (T-YG569-TALIMAT)', async () => {
    const d = await dosyaAc(); const c = await gir('opm');
    expect((await ist('POST', `/api/dosya/${d.kimlik}/talimat`, c, { kanal: 'WhatsApp Grubu', gonderen: 'Kaptan', zaman: new Date().toISOString() })).statusCode).toBe(400);
    const r = await ist('POST', `/api/dosya/${d.kimlik}/talimat`, c, { kanal: 'WhatsApp Grubu', tur: 'Karar', gonderen: 'Kaptan', zaman: new Date(Date.now() - 3_600_000).toISOString(), metin: 'Yarın 10:00 çekeğe alınsın.', not: 'Grup kararı' });
    expect(r.statusCode, r.body).toBe(200);
    const l = (await ist('GET', `/api/dosya/${d.kimlik}/talimatlar`, c)).json();
    expect(l[0]).toMatchObject({ kanal: 'WhatsApp Grubu', tur: 'Karar', ozgun_metin: 'Yarın 10:00 çekeğe alınsın.', aktaran_notu: 'Grup kararı' });
    // YG-568: aktarım sınırı önceliğe göredir (Normal ve Planlıda 24 saat, Kritik ve Yüksekte ilk yanıt süresi); aşılırsa geç aktarım işaretlenir.
    const on = (await sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].oncelik as string; const sn = on === 'Kritik' ? 0.5 : on === 'Yüksek' ? 2 : 24;
    expect(r.json()).toMatchObject({ gecAktarim: sn < 1, aktarimSiniriSaat: sn });
    const gc = await ist('POST', `/api/dosya/${d.kimlik}/talimat`, c, { kanal: 'E-posta', tur: 'Bilgi', gonderen: 'Kaptan', zaman: new Date(Date.now() - 30 * 3_600_000).toISOString(), metin: 'Eski bilgi' }); expect(gc.json().gecAktarim).toBe(true);
    expect((await ist('GET', `/api/dosya/${d.kimlik}/talimatlar`, c)).json().some((x: { gec_aktarim: boolean }) => x.gec_aktarim)).toBe(true);
  });
});

describe('taraf ilişkisi tarihleri (YG-092, YG-515)', () => {
  it('ilişki gerekçeyle sonlanır, kimlik silinmez, listeden düşer', async () => {
    const d = await dosyaAc(); await sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, K.ds]);
    await sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$2) ON CONFLICT DO NOTHING`, [d.kimlik, K.ds]);
    const t = (await sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, olusturan_ref) VALUES ($1,'Yetkili Temsilci','Eski Temsilci',$2) RETURNING kimlik`, [d.kimlik, K.ds])).rows[0].kimlik;
    const c = await gir('ds');
    expect((await ist('POST', `/api/dosya-tarafi/${t}/bitir`, c, {})).statusCode).toBe(400);
    expect((await ist('POST', `/api/dosya-tarafi/${t}/bitir`, c, { gerekce: 'Vekâlet sona erdi' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT aktif, bitis_gerekcesi FROM dosya_tarafi WHERE kimlik = $1`, [t])).rows[0]).toEqual({ aktif: false, bitis_gerekcesi: 'Vekâlet sona erdi' });
  });
});

describe('DNT-44: eşzamanlı taraf, öncelik ve açılış tarihi', () => {
  it('iki yat sahibi kaydı aynı anda sonlandırılamaz; dosya sahipsiz kalmaz', async () => {
    const d = await dosyaAc(); await sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, K.ds]);
    await sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$2) ON CONFLICT DO NOTHING`, [d.kimlik, K.ds]);
    await sup.query(`UPDATE dosya_tarafi SET aktif = false WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik]);
    const ys = async (ad: string) => (await sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, olusturan_ref) VALUES ($1,'Yat Sahibi',$2,$3) RETURNING kimlik`, [d.kimlik, ad, K.ds])).rows[0].kimlik as string;
    const [t1, t2] = [await ys('Sahip Bir'), await ys('Sahip İki')]; const c = await gir('ds');
    const r = await Promise.all([t1, t2].map((t) => ist('POST', `/api/dosya-tarafi/${t}/bitir`, c, { gerekce: 'Satış' })));
    expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    expect((await sup.query(`SELECT count(*)::int n FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif`, [d.kimlik])).rows[0].n).toBe(1);
  });
  it('eşzamanlı iki düşürme talebinden biri kaydolur, öbürü 409 alır', async () => {
    await sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); const d = await dosyaAc({ oncelik: 'Yüksek', oncelikGerekcesi: 'G' }); await ekipKur(d.kimlik); const c = await gir('ds');
    const r = await Promise.all(['Normal', 'Planlı'].map((x) => ist('POST', `/api/dosya/${d.kimlik}/oncelik`, c, { oncelik: x, gerekce: 'Tehlike geçti' })));
    expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409]);
  });
  it('bekletmede takvimde olmayan yeniden değerlendirme tarihi alana özgü iletiyle reddedilir', async () => {
    const t = await ihbar();
    expect((await ist('POST', `/api/ihbar/${t.kimlik}/acilis`, await gir('ds'), { karar: 'Bekletme', ozet: 'Ö', yenidenTarih: '2026-02-30' })).json().hata).toBe('Yeniden değerlendirme tarihini giriniz.');
    // DNT-132: geçerli tarihte bekletme, o tarihte kararı verene yeniden değerlendirme görevi açar; önceki açılış kartı kapanır.
    const r = await ist('POST', `/api/ihbar/${t.kimlik}/acilis`, await gir('ds'), { karar: 'Bekletme', ozet: 'Yat sahibinden belge bekleniyor', yenidenTarih: '2030-03-04' }); expect(r.statusCode, r.body).toBe(200);
    const k = (await sup.query(`SELECT baslik, durum, sahip_kullanici_ref, son_zaman FROM is_karti WHERE tur = 'İhbar Açılış Kontrolü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [t.kimlik])).rows;
    expect(k).toHaveLength(1); expect(k[0].baslik).toContain('Yeniden Değerlendir'); expect(k[0].sahip_kullanici_ref).toBe(K.ds); expect(new Date(k[0].son_zaman).toISOString().slice(0, 10)).toBe('2030-03-04');
  });
});

describe('yat belgeleri ve kışlama (YG-098)', () => {
  it('kışlama yeri ve yabancı yat belge alanları düzeltilir ve dosyada görünür', async () => {
    const d = await dosyaAc(); const c = await gir('ds');
    const yat = (await sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    const r = await ist('POST', `/api/yat/${yat}/duzelt`, c, { alanlar: { kislama_yeri: 'Göcek Marina', yabanci_yat_belgesi: 'Seyir İzin Belgesi (Transit Log)', yabanci_yat_belge_no: 'TL-1', gecici_ithalat_bitis: '2027-05-01' }, gerekce: 'Ruhsattan', kaynak: 'Ruhsat' });
    expect(r.statusCode, r.body).toBe(200);
    expect((await sup.query(`SELECT kislama_yeri, gecici_ithalat_bitis::text g FROM yat WHERE kimlik = $1`, [yat])).rows[0]).toEqual({ kislama_yeri: 'Göcek Marina', g: '2027-05-01' });
    expect((await ist('POST', `/api/yat/${yat}/duzelt`, c, { alanlar: { sicil_limani: 'Bodrum' }, gerekce: 'Ruhsattan', kaynak: 'Ruhsat' })).statusCode).toBe(200); // YG-1442
    expect((await sup.query(`SELECT sicil_limani FROM yat WHERE kimlik = $1`, [yat])).rows[0].sicil_limani).toBe('Bodrum');
    expect((await ist('POST', `/api/yat/${yat}/duzelt`, c, { alanlar: { mmsi: '27112' }, gerekce: 'G' })).statusCode).toBe(400); // YG-091
    for (const k of ['constructor', 'toString', 'hasOwnProperty']) expect((await ist('POST', `/api/yat/${yat}/duzelt`, c, { alanlar: { [k]: 'x' }, gerekce: 'G' })).statusCode, k).toBe(400); // DNT-173: nesne yöntemi adı alan değildir (500 değil)
    expect((await ist('POST', `/api/yat/${yat}/duzelt`, c, { alanlar: { mmsi: '271123456', motor_adedi: 2, motor_marka_model: 'Volvo Penta D6', motor_gucu_hp: 440 }, gerekce: 'Ruhsattan', kaynak: 'Ruhsat' })).statusCode).toBe(200);
    expect((await sup.query(`SELECT mmsi, motor_adedi FROM yat WHERE kimlik = $1`, [yat])).rows[0]).toEqual({ mmsi: '271123456', motor_adedi: 2 });
  });
});

describe('görev ayrılığı (YG-054)', () => {
  it('SDL-K2: kendini atama kart açmaz, üst makama bilgi gider; aynı dosyada uygulayan ve kontrol eden aynı kişi olamaz', async () => {
    const d = await dosyaAc();
    await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü' ON CONFLICT DO NOTHING`, [K.opm]);
    const r = await ata(d.kimlik, 'opm', 'Operasyon Müdürü', 'opm'); expect(r.statusCode, r.body).toBe(200);
    expect((await sup.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Operasyon Müdürü' AND bitis_zamani IS NULL`, [d.kimlik, K.opm])).rowCount).toBe(1);
    expect((await sup.query(`SELECT 1 FROM is_karti WHERE nesne_kimligi = $1 AND kategori = 'onay' AND durum = 'Bekliyor'`, [d.kimlik])).rowCount).toBe(0); // kart açılmaz
    expect((await sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Kendi Ataması (Bilgi)' AND nesne_kimligi = $1`, [d.kimlik])).rowCount).toBe(1); // üst makama bilgi
    await sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Kalite Uzmanı',$3)`, [d.kimlik, K.tu, K.tm]);
    const r2 = await ata(d.kimlik, 'tu', 'Teknik Uzman', 'tm'); expect(r2.statusCode).toBe(409); expect(r2.json().hata).toContain('uygulayan ve kontrol eden');
  });
});

describe('DNT-40: durum geçişi bayat durumla yazılmaz', () => {
  it('aynı geçiş ikinci kez kaydedilmez; arada değişen dosyada geçiş geri alınır', async () => {
    const { statuYaz } = await import('../src/dosya.js');
    const d = await dosyaAc();
    await sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Keşif' WHERE kimlik = $1`, [d.kimlik]);
    const gecmis = async () => (await sup.query(`SELECT count(*)::int n FROM dosya_statu_gecmisi WHERE dosya_ref = $1 AND yeni_asama = 'Teklif'`, [d.kimlik])).rows[0].n;
    const yaz = async (eski: { statu: string; asama: string }, yeni: { statu: string; asama: string }) => {
      const c = await db.connect();
      try { await c.query('BEGIN'); await statuYaz(c, { kimlik: d.kimlik, ...eski }, yeni, 'Deneme', K.ds!); await c.query('COMMIT'); }
      catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    };
    await yaz({ statu: 'Aktif', asama: 'Keşif' }, { statu: 'Aktif', asama: 'Teklif' });
    await yaz({ statu: 'Aktif', asama: 'Keşif' }, { statu: 'Aktif', asama: 'Teklif' }); // çift istek
    expect(await gecmis()).toBe(1);
    await sup.query(`UPDATE dosya SET statu = 'Kontrollü Askıda' WHERE kimlik = $1`, [d.kimlik]);
    await expect(yaz({ statu: 'Aktif', asama: 'Teklif' }, { statu: 'Aktif', asama: 'Uygulama' })).rejects.toThrow(/değişti/); // askıya alınmış dosya bayat kararla ilerlemez
    expect((await sup.query(`SELECT statu, asama FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0]).toEqual({ statu: 'Kontrollü Askıda', asama: 'Teklif' });
  });
});

// İZL-3 (29.12.2026): dosya aşamaya kendiliğinden ulaşınca o aşama ve öncesi için açık "Aşama Kapısı Eksiği" kartları kapanır; elle geçişte yalnız
// Dosya Sorumlusunun giderebileceği eksikte (yat bilgisi, muvafakat, eksik belge) kart açılır, bekleme durumunda yalnız 409 iletisi döner.
describe('İZL-3 aşama kapısı kartları', () => {
  it('kendiliğinden geçişte açık kart kapanır; bekleme eksiğinde kart açılmaz; sonraki aşamanın kartı açık kalır', async () => {
    const d = await dosyaAc(); await ekipKur(d.kimlik);
    await sup.query(`UPDATE dosya SET asama = 'Teklif' WHERE kimlik = $1`, [d.kimlik]);
    const c = await gir('ds');
    const r = await ist('POST', `/api/dosya/${d.kimlik}/asama`, c, { asama: 'Onay', gerekce: 'x' });
    expect(r.statusCode).toBe(409);
    const { dsGiderir } = await import('../src/dosya.js'); expect(dsGiderir('Onay aşamasına geçmek için fiyat teklifi iç onaydan geçmelidir.')).toBe(false); expect(dsGiderir('Teklife geçmek için yat bilgisi eksik: tahrik.')).toBe(true);
    const say = async () => (await sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [d.kimlik])).rows[0].n as number;
    if (!dsGiderir(r.json().hata)) expect(await say()).toBe(0); // bekleme durumu: kart yok
    await sup.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1`, [d.kimlik]);
    const { kartAc } = await import('../src/is_motoru.js');
    await kartAc(db, { tur: 'Aşama Kapısı Eksiği', kategori: 'gorev', baslik: `${d.dosyaNo} · Onay Aşamasına Geçiş İçin Eksik`, ozet: 'eski', sahipKullanici: K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    await kartAc(db, { tur: 'Aşama Kapısı Eksiği', kategori: 'gorev', baslik: `${d.dosyaNo} · Uygulama Aşamasına Geçiş İçin Eksik`, ozet: 'sonraki', sahipKullanici: K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    const { statuYaz } = await import('../src/dosya.js'); const k = await db.connect();
    try { await k.query('BEGIN'); await statuYaz(k, { kimlik: d.kimlik, statu: 'Aktif', asama: 'Teklif' }, { statu: 'Aktif', asama: 'Onay' }, 'Teklif gönderildi', null); await k.query('COMMIT'); } finally { k.release(); }
    expect((await sup.query(`SELECT ozet FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND kapanma_zamani IS NULL`, [d.kimlik])).rows.map((x) => x.ozet)).toEqual(['sonraki']);
  });
});

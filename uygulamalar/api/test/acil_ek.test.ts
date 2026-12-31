import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { NOBET_KATMANLARI, NOBETCI_ROLLERI } from '../src/acil.js';
import { nobetCagriIsle } from '../src/acil_ek.js';
import { ihbarKaydet } from '../src/ihbar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', omy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', tod: 'Teknik ve Operasyon Direktörü', ts: 'Muhasebe ve Finans Uzmanı', gmy: 'Genel Müdür Yardımcısı', gmy2: 'Genel Müdür Yardımcısı', sc: 'Paydaş Yönetimi Uzmanı', bid: 'Bilgi İşlem Uzmanı', bim: 'Ticari İşler Direktörü', hud: 'Hukuk, Risk ve Uyum Direktörü', cg: 'CEO' };
let o: Ortam;
const ck = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
const giris = async (ep: string) => { const c = ck(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: ep, parola: PAROLA } })); const g = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli as string; return { c: ck(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(g, suankiAdim()) })), g }; };

beforeAll(async () => { o = await ortamKur('yatonet360_test39', KADRO); await o.sup.query(`INSERT INTO sirket_bilgisi VALUES ('destek_hatti','0000') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger`); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('nöbet çağrısı (YG-243)', () => {
  it('15 dakikada dönülmezse Genel Müdür Yardımcısına, sonra CEO\'ya çıkar; dönülünce durur (NBT-1)', async () => {
    const ds = await o.gir('ds');
    expect((await o.ist('POST', '/api/nobet/cagri', ds, { hat: 'Yanlış', arayan: 'A', ozet: 'Ö' })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/nobet/cagri', ds, { hat: 'Operasyon', arayan: 'Kaptan', telefon: '05', ozet: 'Su alıyor' }); expect(r.statusCode, r.body).toBe(200);
    expect(await nobetCagriIsle(o.db)).toBe(0);
    const rol = async () => (await o.sup.query(`SELECT sorumlu_rol, kademe FROM nobet_cagrisi WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    let t = Date.now() + 16 * 60_000; await nobetCagriIsle(o.db, new Date(t)); expect(await rol()).toEqual({ sorumlu_rol: 'Teknik ve Operasyon Direktörü', kademe: 1 }); // NBT-2
    t += 16 * 60_000; await nobetCagriIsle(o.db, new Date(t)); expect(await rol()).toEqual({ sorumlu_rol: 'Genel Müdür Yardımcısı', kademe: 2 });
    const yanitsiz = async (k?: string) => (await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE 'Yanıtsız Nöbet%'`, [k])).rowCount;
    expect(await yanitsiz(o.K.gmy)).toBe(1); expect(await yanitsiz(o.K.oy)).toBe(0); expect(await yanitsiz(o.K.ty)).toBe(0); // NBT-1: Operasyon Müdürü ve Teknik Müdür nöbet zincirinde yok
    // T-YG1582: yükselen çağrı yalnız yükseldiği kademenin rolünde kart olarak görünür
    expect((await o.ist('GET', '/api/nobet/yukselen-cagrilarim', await o.gir('gmy'))).json().map((x: { kimlik: string }) => x.kimlik)).toContain(r.json().kimlik);
    expect((await o.ist('GET', '/api/nobet/yukselen-cagrilarim', await o.gir('oy'))).json()).toEqual([]);
    expect((await o.ist('GET', '/api/nobet/yukselen-cagrilarim', ds)).json()).toEqual([]);
    t += 16 * 60_000; await nobetCagriIsle(o.db, new Date(t)); expect(await rol()).toEqual({ sorumlu_rol: 'CEO', kademe: 3 }); expect(await yanitsiz(o.K.cg)).toBe(1);
    t += 16 * 60_000; await nobetCagriIsle(o.db, new Date(t)); expect((await rol()).sorumlu_rol).toBe('CEO');
    expect((await o.ist('GET', '/api/nobet/cagrilar', ds)).json()).toHaveLength(1);
    expect((await o.ist('POST', `/api/nobet/cagri/${r.json().kimlik}/donus`, ds, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/nobet/cagri/${r.json().kimlik}/donus`, ds, { not: 'Arandı' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/nobet/cagri/${r.json().kimlik}/donus`, ds, { not: 'Arandı' })).statusCode).toBe(409);
    expect(await nobetCagriIsle(o.db, new Date(t + 3_600_000))).toBe(0);
  });
});

describe('NBT-1 (CEO 24.12.2026): nöbette yalnız iki nöbetçi rolü', () => {
  it('nöbetçi listesi iki roldür; mesai dışı ihbar Nöbetçi Dosya Sorumlusuna düşer; 15 dakikada dönülmeyen teknik çağrı GMY\'ye çıkar', async () => {
    expect([...NOBETCI_ROLLERI]).toEqual(['Dosya Sorumlusu', 'Teknik Uzman']);
    expect(NOBET_KATMANLARI.filter((k) => k !== 'BT')).toEqual(['Dosya Sorumlusu', 'Teknik Uzman']); // BT katmanı Bilgi İşlem desteğidir, operasyon nöbetçisi değildir
    const cz = (await o.sup.query(`INSERT INTO nobet_cizelgesi (donem, surum, durum, hazirlayan_ref) VALUES ('2098-01', 1, 'Yürürlükte', $1) RETURNING kimlik`, [o.K.opm])).rows[0].kimlik;
    const vardiya = (katman: string, k?: string) => o.sup.query(`INSERT INTO nobet_vardiyasi (cizelge_ref, katman, kullanici_ref, baslangic, bitis) VALUES ($1,$2,$3,'2020-01-01T00:00:00Z','2099-01-01T00:00:00Z') RETURNING kimlik`, [cz, katman, k]);
    await vardiya('Dosya Sorumlusu', o.K.ds); await vardiya('Teknik Uzman', o.K.tu);
    // Kaldırılan katmanda aktif vardiya açılamaz; eski kayıt yalnız pasif durur (0665).
    await expect(vardiya('Operasyon Müdürü', o.K.oy)).rejects.toThrow(/nobet_vardiyasi_aktif_katman_check/);
    await o.sup.query(`INSERT INTO nobet_vardiyasi (cizelge_ref, katman, kullanici_ref, baslangic, bitis, aktif) VALUES ($1,'Teknik Müdür',$2,'2020-01-01T00:00:00Z','2099-01-01T00:00:00Z',false)`, [cz, o.K.ty]);
    try {
      // Bugün ve Nöbet sayfasındaki "Nöbetçiler" kutusu yalnız iki rolü taşır.
      const n = (await o.ist('GET', '/api/nobet/simdi', await o.gir('ds'))).json();
      expect(Object.keys(n).filter((k) => !['mesaiIcinde', 'branslar'].includes(k)).sort()).toEqual(['dosyaSorumlusu', 'teknikUzman']);
      expect(n.dosyaSorumlusu).toBeTruthy(); expect(n.teknikUzman).toBeTruthy();
      // Çizelgeye Operasyon Müdürü veya Teknik Müdür nöbeti yazılamaz; adaylarda bu katmanlar yoktur.
      const opm = await o.gir('opm'); const vd = (katman: string, k?: string) => ({ katman, kullanici: k, baslangic: '2098-02-01T00:00:00Z', bitis: '2098-03-01T00:00:00Z' });
      for (const [kt, k] of [['Operasyon Müdürü', o.K.oy], ['Teknik Müdür', o.K.ty]] as const) expect((await o.ist('POST', '/api/nobet/cizelge', opm, { donem: '2098-02', vardiyalar: [vd('Dosya Sorumlusu', o.K.ds), vd('Teknik Uzman', o.K.tu), vd(kt, k)] })).statusCode, kt).toBe(400);
      expect(new Set(((await o.ist('GET', '/api/nobet/adaylar', opm)).json() as { katmanlar: string[] }[]).flatMap((x) => x.katmanlar))).toEqual(new Set(['Dosya Sorumlusu', 'Teknik Uzman', 'BT']));
      // Mesai dışı (Pazar 23.00) dış kanaldan gelen ihbarın açılış görevi Nöbetçi Dosya Sorumlusuna düşer.
      const simdi = new Date('2026-11-15T20:00:00Z'); const c = await o.db.connect(); let talep: string;
      try {
        await c.query('BEGIN');
        const r = await ihbarKaydet(c, { kanal: 'Portal', sahibiAdi: 'Gece Sahibi', sahibiTuru: 'Yat Sahibi', telefon: '+905550109001', konum: 'Göcek', yatDurumu: 'Su alıyor', ihtiyac: 'Gece su alma ihbarı', yat: { adi: 'Gece Teknesi', markaDiger: '', modelDiger: '' }, cevaplar: {} }, o.K.sc!, { ilkSorumlu: o.K.opm! }, simdi);
        await c.query('COMMIT'); if ('hata' in r) throw new Error(r.hata); talep = r.kimlik;
      } finally { c.release(); }
      expect((await o.kart('İhbar Açılış Kontrolü', talep)).sahip_kullanici_ref).toBe(o.K.ds);
      // Teknik hatta dönülmeyen çağrı Nöbetçi Teknik Uzmandan 15 dakika sonra Genel Müdür Yardımcısına çıkar; Teknik Müdüre gitmez.
      const cg = await o.ist('POST', '/api/nobet/cagri', await o.gir('ds'), { hat: 'Teknik', arayan: 'Kaptan', ozet: 'Makine arızası' }); expect(cg.statusCode, cg.body).toBe(200);
      const satir = async () => (await o.sup.query(`SELECT sorumlu_rol, sorumlu_ref, kademe FROM nobet_cagrisi WHERE kimlik = $1`, [cg.json().kimlik])).rows[0];
      expect(await satir()).toEqual({ sorumlu_rol: 'Teknik Uzman', sorumlu_ref: o.K.tu, kademe: 0 });
      await nobetCagriIsle(o.db, new Date(Date.now() + 14 * 60_000)); expect((await satir()).kademe).toBe(0);
      await nobetCagriIsle(o.db, new Date(Date.now() + 16 * 60_000)); expect(await satir()).toEqual({ sorumlu_rol: 'Teknik ve Operasyon Direktörü', sorumlu_ref: null, kademe: 1 }); // NBT-2
      expect((await o.sup.query(`SELECT kullanici_ref FROM bildirim WHERE olay_anahtari LIKE $1`, [`nobet-cagri:${cg.json().kimlik}:1:%`])).rows.map((x) => x.kullanici_ref)).toEqual([o.K.tod]);
      await o.sup.query(`UPDATE nobet_cagrisi SET donus_zamani = now(), donus_notu = 'Arandı', donen_ref = $2 WHERE kimlik = $1`, [cg.json().kimlik, o.K.tod]); // TOD oturumu açılmaz: kurtarma testi TOD'un TOTP kurulumunu kendisi yapar
    } finally { await o.sup.query(`UPDATE nobet_cizelgesi SET durum = 'Yerine Geçti' WHERE kimlik = $1`, [cz]); }
  });
});

describe('olay komutası (YG-261)', () => {
  it('BT kesintisinde Cilt II tablosundaki roller bilgilenir', async () => {
    const r = await o.ist('POST', '/api/olay-komutasi', await o.gir('ds'), { tur: 'BT Kesintisi veya Veri İhlali', ozet: 'Sunucu kapalı' }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ ilkMudahale: 'Bilgi İşlem Uzmanı', olayYoneticisi: ['Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü'] }); // R01
    for (const k of [o.K.bid, o.K.bim, o.K.hud, o.K.gmy]) expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [k, `olay:${r.json().kimlik}%`])).rowCount).toBe(1);
    // T-YG1584: olay yöneticisi kendi kartını görür, ilk müdahale eden görmez
    const oy = (await o.ist('GET', '/api/olay/yoneticisi-oldugum', await o.gir('bim'))).json(); expect(oy.find((x: { kimlik: string }) => x.kimlik === r.json().kimlik).bilgilendir).toContain('CEO');
    expect((await o.ist('GET', '/api/olay/yoneticisi-oldugum', await o.gir('ds'))).json()).toEqual([]);
    { // YG-264: olay yöneticisi devralır, süreklilik seviyesini yalnız devralan kaydeder
      const ol = r.json().kimlik; const bim = await o.gir('bim');
      expect((await o.ist('POST', `/api/olay/${ol}/devral`, await o.gir('ds'))).statusCode).toBe(403);
      expect((await o.ist('POST', `/api/olay/${ol}/sureklilik`, bim, { seviye: 'Bölgesel kesinti' })).statusCode).toBe(403);
      expect((await o.ist('POST', `/api/olay/${ol}/devral`, bim)).statusCode).toBe(200);
      expect((await o.ist('POST', `/api/olay/${ol}/sureklilik`, bim, { seviye: 'Yok' })).statusCode).toBe(400);
      expect((await o.ist('POST', `/api/olay/${ol}/sureklilik`, bim, { seviye: 'Bölgesel kesinti' })).statusCode).toBe(200);
      const k = (await o.ist('GET', '/api/olay/yoneticisi-oldugum', bim)).json().find((x: { kimlik: string }) => x.kimlik === ol); expect(k).toMatchObject({ ben: true, sureklilik_seviyesi: 'Bölgesel kesinti' }); expect(k.seviyeler).toHaveLength(4);
      expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [o.K.gmy, `olay:${ol}:seviye:%`])).rows[0].n).toBe(1);
    }
    expect((await o.ist('POST', '/api/olay-komutasi', await o.gir('ds'), { tur: 'Yok', ozet: 'X' })).statusCode).toBe(400);
  });
});

describe('temas ve BLD-56 (YG-1481, YG-1506, YG-277)', () => {
  it('muhatap listesi; refakatli girişte mesaj ve görev', async () => {
    const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'sahip@acil.local' WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik]); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/acil/${d.kimlik}/temas`, ds, { tur: 'Polis', ozet: 'X' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/acil/${d.kimlik}/temas`, ds, { tur: 'Sahil Güvenlik', ozet: 'Bildirildi' })).statusCode).toBe(200);
    const r = await o.ist('POST', `/api/acil/${d.kimlik}/temas`, ds, { tur: 'Refakatli Giriş', ozet: 'Marina görevlisiyle' }); expect(r.statusCode, r.body).toBe(200);
    const m = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`bld56:${r.json().kimlik}%`])).rows[0].metin as string; expect(m).toContain('0000'); expect(m).not.toContain('[');
    expect((await o.ist('GET', `/api/acil/${d.kimlik}/temas`, ds)).json()).toHaveLength(2);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Refakatli Giriş Araması' AND nesne_kimligi = $1`, [d.kimlik])).rowCount).toBe(1);
  });
});

describe('olağanüstü dönem (YG-1459, YG-1489, YG-265)', () => {
  it('öneri Operasyon Müdürü; GMY görüş sonrası CEO ulaşılamazsa GMY ilan eder; kapanış; aciliyet sırası', async () => {
    expect((await o.ist('POST', '/api/olaganustu/oneri', await o.gir('ds'), { bolge: 'Muğla', olay: 'Fırtına' })).statusCode).toBe(403);
    const r = await o.ist('POST', '/api/olaganustu/oneri', await o.gir('opm'), { bolge: 'Muğla', olay: 'Fırtına' }); expect(r.statusCode, r.body).toBe(200);
    const k = await o.kart('Olağanüstü Dönem İlanı', r.json().kimlik); expect(k.zincir).toHaveLength(2); await o.sup.query(`UPDATE is_karti SET kademe = 0 WHERE kimlik = $1`, [k.kimlik]); // Mesai dışında YG-228 son makama atlar; görüş adımı saatten bağımsız sınanır.
    expect((await o.karar(k.kimlik, 'gmy', 'Onaya Gönder')).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/olaganustu/oneri/${r.json().kimlik}/gmy-ilan`, await o.gir('gmy'), {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/olaganustu/oneri/${r.json().kimlik}/gmy-ilan`, await o.gir('ds'), { gerekce: 'G' })).statusCode).toBe(404);
    const il = await o.ist('POST', `/api/olaganustu/oneri/${r.json().kimlik}/gmy-ilan`, await o.gir('gmy'), { gerekce: 'CEO aranıyor, ulaşılamadı' }); expect(il.statusCode, il.body).toBe(200);
    expect((await o.sup.query(`SELECT bolge FROM olaganustu_donem WHERE bitis IS NULL`)).rows[0].bolge).toBe('Muğla');
    expect((await o.ist('POST', '/api/olaganustu/oneri', await o.gir('opm'), { bolge: 'B', olay: 'O' })).statusCode).toBe(409);
    const a = await o.dosyaAc({}, {}); const b = await o.dosyaAc({}, {}); await o.ekipKur(a.kimlik); await o.ekipKur(b.kimlik);
    await o.sup.query(`INSERT INTO acil_mudahale (dosya_ref, olay_turu, tehlike, talimat_veren_ref) VALUES ($1,'Sürüklenme veya Bağlama Tehlikesi','T',$2),($3,'Can Güvenliği','T',$2)`, [a.kimlik, o.K.ds, b.kimlik]);
    const s = (await o.ist('GET', '/api/olaganustu/sira', await o.gir('ds'))).json() as { dosya_no: string; sira: number }[];
    expect(s[0]!.dosya_no).toBe(b.dosyaNo); expect(s.findIndex((x) => x.dosya_no === a.dosyaNo)).toBeLessThan(s.findIndex((x) => x.sira === 6));
    expect((await o.ist('POST', '/api/olaganustu/bitir', await o.gir('ds'), {})).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/olaganustu/bitir', await o.gir('opm'), {})).statusCode).toBe(200);
    // YG-1542 (T-YG1542): ilanda ve bitişte GMY'ye duyuru şeridi görevi
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Duyuru Şeridi'`)).rows[0].n).toBeGreaterThanOrEqual(2);
    expect((await o.sup.query(`SELECT ozet FROM is_karti WHERE tur = 'Duyuru Şeridi' ORDER BY olusturma_zamani LIMIT 1`)).rows[0].ozet).toContain('aciliyet sırasıyla'); // BLD-98
    expect((await o.sup.query(`SELECT 1 FROM olaganustu_donem WHERE bitis IS NULL`)).rowCount).toBe(0);
  });
});

describe('kurtarma (YG-210, YG-276, YG-486, YG-1515)', () => {
  let d: { kimlik: string; dosyaNo: string }; let firma: string; let frm: { c: string; g: string }; let tod: { c: string; g: string };
  const YENI = async () => {
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/kurtarma`, await o.gir('ds'), { hizmet: 'Dalgıçlık', saglayici: firma, acil: false }); expect(r.statusCode, r.body).toBe(200); return r.json().kimlik as string;
  };
  beforeAll(async () => {
    d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'kurtarma@acil.local', telefon = '05000000000' WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik]);
    firma = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-K','Kurtarma Firma','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    for (const b of ['Türk Bayrağı Belgesi', 'Römorkörcülük Faaliyet İzni', 'Dalış Belgesi']) await o.sup.query(`INSERT INTO sicil_belgesi (kurulus_ref, tur) VALUES ($1,$2)`, [firma, b]);
    const oz = await parolaOzetle(PAROLA);
    const fk = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani, portal_rehberi_beyani) VALUES ('Dış','İş Birliği Firması','F','frm.kurtarma','frm@kurtarma.local',$1,'Doğrulama uygulaması (6 haneli kod)',now(),now()) RETURNING kimlik`, [oz])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1,$2)`, [firma, fk]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Çalışan','KVKK-03',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-03')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [fk]);
    await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [fk]);
    frm = await giris('frm@kurtarma.local');
    const te = (await o.sup.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.tod])).rows[0].e_posta; tod = await giris(te);
  });
  it('EKSD-8: acil müsaitlik kutusu kayıtlı süreyle açılır; müsait değilken süre gönderilmezse kayıtlı süre korunur', async () => {
    const u = '/api/firma-portal/acil-musaitlik';
    expect((await o.ist('POST', u, frm.c, { musait: true })).statusCode).toBe(400);
    expect((await o.ist('POST', u, frm.c, { musait: true, yanitDk: 45 })).statusCode).toBe(200);
    expect((await o.ist('GET', u, frm.c)).json()).toMatchObject({ musait: true, yanitDk: 45 });
    expect((await o.ist('POST', u, frm.c, { musait: false })).statusCode).toBe(200);
    expect((await o.ist('GET', u, frm.c)).json()).toMatchObject({ musait: false, yanitDk: 45 });
    expect((await o.ist('GET', u, await o.gir('ds'))).statusCode).toBe(404);
  });
  it('eksik onay eksik tarafa aralıkla hatırlatılır; üçüncüde Operasyon Müdürü bilgilenir, sonra durur (YG-210)', async () => {
    const { kurtarmaOnayHatirlat } = await import('../src/kurtarma_hatir.js');
    const k = await YENI();
    const t0 = new Date((await o.sup.query(`SELECT olusturma_zamani FROM kurtarma_operasyonu WHERE kimlik = $1`, [k])).rows[0].olusturma_zamani).getTime();
    const an = (saat: number) => new Date(t0 + saat * 3_600_000 + 60_000);
    expect(await kurtarmaOnayHatirlat(o.db, an(1))).toBe(0);
    expect(await kurtarmaOnayHatirlat(o.db, an(4))).toBeGreaterThanOrEqual(1);
    const b1 = (await o.sup.query(`SELECT kullanici_ref, ozet FROM bildirim WHERE olay_anahtari = $1`, [`kurtarma-hatir:${k}:1`])).rows;
    expect(b1.map((x) => x.kullanici_ref)).toContain(o.K.tod); expect(b1[0].ozet).toContain('Hizmet sağlayıcı');
    expect(await kurtarmaOnayHatirlat(o.db, an(4))).toBe(0);
    await kurtarmaOnayHatirlat(o.db, an(12));
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`kurtarma-hatir:${k}:3`, o.K.opm])).rowCount).toBe(1);
    await kurtarmaOnayHatirlat(o.db, an(16));
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1`, [`kurtarma-hatir:${k}:4`])).rowCount).toBe(0);
  });
  it('acil olmayanda üçlü onay olmadan, dalışta belge olmadan başlamaz; yat sahibi onayı ONY-30', async () => {
    const k = await YENI();
    const u = `/api/kurtarma/${k}/baslat`; const ds = await o.gir('ds');
    expect((await o.ist('POST', u, ds, {})).json().hata).toContain('Üç tarafın');
    const on = (await o.sup.query(`SELECT t.ony_kod, t.tutar_eur FROM kurtarma_operasyonu k JOIN onay_talebi t ON t.kimlik = k.onay_talebi_ref WHERE k.kimlik = $1`, [k])).rows[0]; expect(on.ony_kod).toBe('ONY-30'); expect(on.tutar_eur).toBeNull();
    expect((await o.ist('POST', `/api/firma-portal/kurtarma/${k}/onay`, frm.c, { kod: '000000' })).statusCode).toBe(401);
    expect((await o.ist('POST', `/api/firma-portal/kurtarma/${k}/onay`, ds, { kod: '000000' })).statusCode).toBe(404);
    await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = 'frm@kurtarma.local'`);
    expect((await o.ist('POST', `/api/firma-portal/kurtarma/${k}/onay`, frm.c, { kod: totpKodu(frm.g, suankiAdim()) })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/kurtarma/${k}/koordinator-onay`, ds, { kod: '000000' })).statusCode).toBe(403);
    await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE kimlik = $1`, [o.K.tod]);
    expect((await o.ist('POST', `/api/kurtarma/${k}/koordinator-onay`, tod.c, { kod: totpKodu(tod.g, suankiAdim()) })).statusCode).toBe(200);
    expect((await o.ist('POST', u, ds, {})).json().hata).toContain('Üç tarafın');
    await o.sup.query(`UPDATE kurtarma_operasyonu SET yat_sahibi_onay_zamani = now() WHERE kimlik = $1`, [k]);
    expect((await o.ist('POST', u, ds, {})).json().hata).toContain('Liman izni');
    const bl = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Dalış','K','Gizli','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    expect((await o.ist('POST', u, ds, { limanIzni: bl, dalisPlani: bl, enerjiIzolasyonu: bl })).statusCode).toBe(200);
  });
  it('Ek-1 operasyonel iş emri: Dosya Sorumlusu hazırlar, Operasyon Müdürü onaylar, sağlayıcı kabul eder; değişiklik yeni sürüm, Ek-2 sürümü buradan (T-YG645-EK1)', async () => {
    const k = await YENI(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const ds = await o.gir('ds'); const u = `/api/kurtarma/${k}/ek1`;
    const v = (await o.ist('GET', u, ds)).json(); expect(v.satirlar).toHaveLength(16); expect(v.oneri['Operasyon / Dosya No / Sürüm']).toBe(`${d.dosyaNo} / Rev.1`); expect(v.oneri['Hizmet Türü']).toBe('Dalgıçlık');
    expect((await o.ist('POST', u, ds, { degerler: { 'Hizmet Türü': 'Dalgıçlık' } })).statusCode).toBe(400);
    const D = Object.fromEntries((v.satirlar as string[]).map((x) => [x, v.oneri[x] || 'Uygulanmaz']));
    const r1 = await o.ist('POST', u, ds, { degerler: D }); expect(r1.statusCode, r1.body).toBe(200); expect(r1.json().surum).toBe(1);
    expect((await o.ist('POST', `/api/firma-portal/kurtarma/${k}/ek1/kabul`, frm.c, {})).statusCode).toBe(409);
    await o.karar((await o.kart('Kurtarma Ek-1 Onayı', r1.json().kimlik)).kimlik, 'oy', 'Onayla');
    expect((await o.ist('GET', `/api/firma-portal/kurtarma/${k}/ek1`, frm.c)).json()).toMatchObject({ surum: 1, durum: 'Onaylandı' });
    expect((await o.ist('POST', `/api/firma-portal/kurtarma/${k}/ek1/kabul`, frm.c, {})).json()).toMatchObject({ surum: 1 });
    const r2 = await o.ist('POST', u, ds, { degerler: { ...D, 'İş Kapsamı / Hariç Tutulanlar': 'Ek dalış' } }); expect(r2.json().surum).toBe(2);
    expect((await o.sup.query(`SELECT surum, durum FROM kurtarma_ek1 WHERE operasyon_ref = $1 ORDER BY surum`, [k])).rows).toEqual([{ surum: 1, durum: 'Yerine Geçti' }, { surum: 2, durum: 'Onayda' }]);
    await o.karar((await o.kart('Kurtarma Ek-1 Onayı', r2.json().kimlik)).kimlik, 'oy', 'Onayla');
    const { ek1Surumu } = await import('../src/kurtarma_ek1.js'); expect(await ek1Surumu(o.db, k)).toBe(2);
    expect((await o.ist('GET', u, await o.gir('sc'))).statusCode).toBe(404);
  });
  it('acilde iş onay beklemez; yine de dalış belgesi aranır', async () => {
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/kurtarma`, await o.gir('ds'), { hizmet: 'Çekme / Refakat', saglayici: firma, acil: true }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', `/api/kurtarma/${r.json().kimlik}/baslat`, await o.gir('ds'), {})).statusCode).toBe(200);
    const r2 = await o.ist('POST', `/api/dosya/${d.kimlik}/kurtarma`, await o.gir('ds'), { hizmet: 'Dalgıçlık', saglayici: firma, acil: true });
    expect((await o.ist('POST', `/api/kurtarma/${r2.json().kimlik}/baslat`, await o.gir('ds'), {})).json().hata).toContain('Liman izni');
  });
  it('NBT-K1: mesai dışında koordinatör onayı Teknik ve Operasyon Direktöründe; 15 dakikada onay gelmezse Genel Müdür Yardımcısına çıkar', async () => {
    const { kurtarmaKoordinatorSuresi } = await import('../src/acil_ek.js');
    const k = await YENI(); const k2 = await YENI();
    await o.sup.query(`UPDATE kurtarma_operasyonu SET koordinator_son_zaman = NULL WHERE kimlik = ANY($1)`, [[k, k2]]);
    expect(await kurtarmaKoordinatorSuresi(o.db, k2, new Date('2026-12-24T09:00:00Z'))).toBeNull(); // Perşembe 12:00: mesai içi, Direktörde kalır
    const gece = new Date('2026-12-26T21:00:00Z'); // Pazar 00:00
    const son = await kurtarmaKoordinatorSuresi(o.db, k, gece); expect(son!.getTime() - gece.getTime()).toBe(15 * 60_000);
    const kart = async () => (await o.sup.query(`SELECT r.rol_adi FROM is_karti c JOIN rol r ON r.kimlik = c.sahip_rol_ref WHERE c.tur = 'Kurtarma Koordinatör Onayı' AND c.nesne_kimligi = $1 AND c.kapanma_zamani IS NULL`, [k])).rows[0]?.rol_adi;
    const makam = async (x: string) => (await o.sup.query(`SELECT koordinator_makam FROM kurtarma_operasyonu WHERE kimlik = $1`, [x])).rows[0].koordinator_makam;
    expect(await kart()).toBe('Teknik ve Operasyon Direktörü');
    const gmy = await giris((await o.sup.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.gmy2])).rows[0].e_posta); // kodlu onay için kurulumu yapılmamış ikinci GMY hesabı
    await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE kimlik = $1`, [o.K.gmy2]);
    expect((await o.ist('POST', `/api/kurtarma/${k}/koordinator-onay`, gmy.c, { kod: totpKodu(gmy.g, suankiAdim()) })).statusCode).toBe(403); // henüz Direktörde
    await nobetCagriIsle(o.db, new Date(gece.getTime() + 14 * 60_000)); expect(await makam(k)).toBe('Teknik ve Operasyon Direktörü');
    await nobetCagriIsle(o.db, new Date(gece.getTime() + 16 * 60_000));
    expect(await makam(k)).toBe('Genel Müdür Yardımcısı'); expect(await kart()).toBe('Genel Müdür Yardımcısı'); expect(await makam(k2)).toBe('Teknik ve Operasyon Direktörü');
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`kurtarma-koordinator-gmy:${k}`, o.K.gmy2])).rowCount).toBe(1);
    { const g = await o.ist('GET', `/api/dosya/${d.kimlik}/kurtarma`, gmy.c); expect(g.statusCode, g.body).toBe(200); } expect((await o.ist('GET', `/api/dosya/${d.kimlik}/kurtarma`, gmy.c)).json().find((x: { kimlik: string }) => x.kimlik === k)).toMatchObject({ koordinatorOnaylar: true, koordinator_makam: 'Genel Müdür Yardımcısı' });
    await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE kimlik = $1`, [o.K.gmy2]);
    expect((await o.ist('POST', `/api/kurtarma/${k}/koordinator-onay`, gmy.c, { kod: totpKodu(gmy.g, suankiAdim()) })).statusCode).toBe(200);
    expect(await kart()).toBeUndefined(); // kart kapandı
    expect(await nobetCagriIsle(o.db, new Date(gece.getTime() + 40 * 60_000))).toBe(0); // onaylanan operasyon yeniden yükselmez
  });
});

describe('acil müsaitlik (YG-273) ve firma yanıtı (YG-1483)', () => {
  it('sicil sıra verir, firma müsaitlik ve yanıt süresi bildirir', async () => {
    const f = (await o.sup.query(`SELECT kurulus_ref FROM kurulus_kullanici LIMIT 1`)).rows[0]?.kurulus_ref ?? (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-M','M','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    expect((await o.ist('POST', `/api/firma/${f}/acil-bilgi`, await o.gir('ds'), { hizmetVerir: true, aramaSirasi: 1 })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/firma/${f}/acil-bilgi`, await o.gir('sc'), { hizmetVerir: true, aramaSirasi: 2 })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT acil_hizmet_verir, acil_arama_sirasi FROM kurulus WHERE kimlik = $1`, [f])).rows[0]).toEqual({ acil_hizmet_verir: true, acil_arama_sirasi: 2 });
  });
  it('Kritik dosyada acil tedbir değerlendirmesi; uzaktan yöntemde firma ön keşfi, fotoğraf, görüntülü görüşme ve yerinde keşif görevi (YG-1483)', async () => {
    const d = await o.dosyaAc({}, {}); await o.sup.query(`UPDATE dosya SET oncelik = 'Kritik' WHERE kimlik = $1`, [d.kimlik]); await o.ekipKur(d.kimlik);
    const k = await o.kart('Acil Tedbir Değerlendirmesi', d.kimlik); expect(k.sahip_kullanici_ref).toBe(o.K.tu); expect(new Date(k.son_zaman).getTime() - Date.now()).toBeLessThanOrEqual(4 * 3_600_000 + 60_000);
    const u = `/api/dosya/${d.kimlik}/acil-degerlendirme`; const tu = await o.gir('tu');
    expect((await o.ist('POST', u, await o.gir('ds'), { yontem: 'Yerinde', sonuc: 'S', tedbir: 'T' })).statusCode).toBe(403);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-AD1','AD Firma','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const U = { yontem: 'Uzaktan (Firma Ön Keşfi ve Görüntülü)', firma: f, firmaOzeti: 'Sintine suyu yükseliyor', gorusmeZamani: new Date(Date.now() - 600_000).toISOString(), sonuc: 'Su girişi kıç salmastradan', tedbir: 'Pompa ve geçici sızdırmazlık' };
    expect((await o.ist('POST', u, tu, { ...U, firmaOzeti: '' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, tu, U)).json().hata).toContain('fotoğraf');
    { const bl = await o.belge(d.kimlik, 'ds', 'Yönlendirmeli', 'jpg'); await o.sup.query(`INSERT INTO gorsel_kanit (gorsel_no, dosya_ref, belge_ref, cekim_zamani, ceken_ref, ceken_rol, konum, asama, cekim_kalemi, cekim_turu) VALUES ($1,$2,$3,now(),$4,'Teknik Uzman','Kıç','Keşif','Salmastra','Detay')`, [`${d.dosyaNo}-GK01`, d.kimlik, bl, o.K.ds]); }
    const r = await o.ist('POST', u, tu, U); expect(r.statusCode, r.body).toBe(200); expect(r.json().yerindeKesif).toBe(true);
    expect((await o.kart('Acil Tedbir Değerlendirmesi', d.kimlik)).durum).toBe('Tamamlandı');
    expect((await o.kart('Yerinde Keşif', d.kimlik)).oncelik).toBe('Yüksek');
    expect((await o.ist('GET', u, tu)).json().kayitlar).toHaveLength(1);
    const n = await o.dosyaAc({}, {}); await o.ekipKur(n.kimlik);
    expect((await o.ist('POST', `/api/dosya/${n.kimlik}/acil-degerlendirme`, tu, { yontem: 'Yerinde', sonuc: 'S', tedbir: 'T' })).statusCode).toBe(409);
  });
  it('süresinde kabul edilmeyen iş emrinde Dosya Sorumlusuna Firma Değiştir görevi', async () => {
    const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-Y','Y','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, yanit_son, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Kabul Bekliyor',now() - interval '1 minute',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.ds])).rows[0].kimlik;
    await nobetCagriIsle(o.db);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Firma Değiştir' AND nesne_kimligi = $1`, [e])).rowCount).toBe(1);
  });
});

describe('konum (YG-1658)', () => {
  it('sahibi gönderir; izin yoksa kayıtlı konum; nöbetçi görür ve durdurur', async () => {
    const p = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani) VALUES ('Dış','Kurumsal Müşteri','P','p.konum','p@konum.local',$1,'Doğrulama uygulaması (6 haneli kod)',now()) RETURNING kimlik`, [await parolaOzetle(PAROLA)])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Çalışan','KVKK-04',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-04')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [p]);
    await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [p]);
    const c = (await giris('p@konum.local')).c;
    const r = await o.ist('POST', '/api/portal/acil', c, { tur: 'Yangın', yatAdi: 'Y', konum: 'Göcek' }); expect(r.statusCode, r.body).toBe(200); const t = r.json().talep as string; expect(t).toBeTruthy();
    { // T-YG1656-FOTO: acil bildirime fotoğraf eklenir, nöbetçiye Kritik bildirim gider
      const y = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?${new URLSearchParams({ ad: 'yangin.jpg', tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: t, kaynak: 'Sistem', dosya: 'yangin.jpg' })}`, headers: { 'x-yatonet': '1', 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: c }, payload: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]) });
      expect(y.statusCode, y.body).toBe(200);
      expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim b JOIN talep q ON q.ilk_sorumlu_ref = b.kullanici_ref WHERE q.kimlik = $1 AND b.baslik LIKE 'Acil İhbara Fotoğraf Eklendi%'`, [t])).rows[0].n).toBe(1);
    }
    // YG-259: müşteri kendi açtığı acil dosyaya yat sahibi olarak bağlanır; dosya portalında görünür.
    expect((await o.sup.query(`SELECT x.taraf_rolu FROM dosya_tarafi x JOIN talep q ON q.dosya_ref = x.dosya_ref WHERE q.kimlik = $1 AND x.kullanici_ref = $2`, [t, p])).rows[0].taraf_rolu).toBe('Yat Sahibi');
    expect((await o.ist('POST', `/api/portal/acil/${t}/konum`, await o.gir('ds'), { enlem: 36, boylam: 28 })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/portal/acil/${t}/konum`, c, { enlem: 95, boylam: 28 })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/portal/acil/${t}/konum`, c, { enlem: 36.75, boylam: 28.9 })).statusCode).toBe(200);
    // DNT-Ö1: konumu talebin sorumlusu (nöbetçi Dosya Sorumlusu, yoksa Operasyon Müdürü) görür ve durdurur.
    const sorRef = (await o.sup.query(`SELECT coalesce(d.dosya_sorumlusu_ref, q.ilk_sorumlu_ref) r FROM talep q LEFT JOIN dosya d ON d.kimlik = q.dosya_ref WHERE q.kimlik = $1`, [t])).rows[0].r;
    const sor = Object.keys(o.K).find((x) => o.K[x] === sorRef)!; expect(sor).toBeTruthy();
    const l = (await o.ist('GET', '/api/acil-konum', await o.gir(sor))).json(); expect(l.find((x: any) => x.talep_ref === t)).toMatchObject({ enlem: '36.750000', kaynak: 'Cihaz', durdurabilir: true });
    { // DNT-Ö1 (CEO 15.12.2026): nöbette olmayan, sorumlu olmayan iç kullanıcı görmez ve durduramaz; üst kademe görür ve (CEO 15.12.2026) durdurabilir; görüntüleme iz kaydına yazılır.
      expect((await o.ist('GET', '/api/acil-konum', await o.gir('ts'))).json().some((x: any) => x.talep_ref === t)).toBe(false);
      expect((await o.ist('POST', `/api/acil-konum/${t}/durdur`, await o.gir('ts'), {})).statusCode).toBe(403);
      expect((await o.ist('GET', '/api/acil-konum', await o.gir('gmy'))).json().find((x: any) => x.talep_ref === t)).toMatchObject({ durdurabilir: true });
      expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Acil Konum Görüntülendi' AND aktor_ref = $1`, [o.K.gmy])).rows[0].n).toBeGreaterThan(0);
    }
    expect((await o.ist('POST', `/api/portal/acil/${t}/konum`, c, {})).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT metin FROM konum_kaydi WHERE talep_ref = $1 AND kaynak = 'Kayıtlı Konum'`, [t])).rows[0].metin).toBe('Göcek');
    { // YG-1658: arka plan gönderimi imzalı belirteçle; sahte veya başkasının belirteci geçmez; durdurulunca durdu döner
      expect((await o.ist('POST', `/api/portal/acil/${t}/konum-belirteci`, await o.gir('ds'), {})).statusCode).toBe(404);
      const bl = (await o.ist('POST', `/api/portal/acil/${t}/konum-belirteci`, c, {})).json().belirtec as string; expect(bl.split('.')).toHaveLength(4);
      const arka = (g: object) => o.s.inject({ method: 'POST', url: '/api/portal/acil-konum-arka', headers: { 'x-yatonet': '1', 'content-type': 'application/json' }, payload: g });
      expect((await arka({ belirtec: bl.slice(0, -1) + (bl.endsWith('a') ? 'b' : 'a'), enlem: 36, boylam: 28 })).statusCode).toBe(401);
      const r1 = await arka({ belirtec: bl, enlem: 36.8, boylam: 28.95 }); expect(r1.statusCode, r1.body).toBe(200); expect(r1.json().durdu).toBe(false);
      expect((await o.sup.query(`SELECT count(*)::int n FROM konum_kaydi WHERE talep_ref = $1 AND enlem = 36.8`, [t])).rows[0].n).toBe(1);
      await o.ist('POST', `/api/acil-konum/${t}/durdur`, await o.gir(sor), {});
      expect((await arka({ belirtec: bl, enlem: 36.8, boylam: 28.95 })).json().durdu).toBe(true);
    }
    await o.ist('POST', `/api/acil-konum/${t}/durdur`, await o.gir(sor), {});
    expect((await o.ist('POST', `/api/portal/acil/${t}/konum`, c, { enlem: 36, boylam: 28 })).json().durdu).toBe(true);
    expect((await o.ist('GET', '/api/acil-konum', await o.gir(sor))).json().some((x: any) => x.talep_ref === t)).toBe(false);
  });
});

describe('acil müsaitlik hatırlatması (YG-327)', () => {
  it('7 gündür güncellenmeyen firmaya haftada bir hatırlatma', async () => {
    const { musaitlikHatirlat } = await import('../src/acil_ek.js');
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, ag_statusu, kayit_asamasi, acil_hizmet_verir, acil_musaitlik_zamani, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı','Aktif','Onaylı',true,now() - interval '9 days',$3) RETURNING kimlik`, [`MS${Date.now()}`, `Müsaitlik ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [f, o.K.ds]);
    const n1 = await musaitlikHatirlat(o.db); const n2 = await musaitlikHatirlat(o.db);
    expect(n1).toBeGreaterThanOrEqual(1); expect(n2).toBe(0);
  });
});

describe('geçici ithalat hatırlatması (YG-557)', () => {
  it('bitişe 30 gün kala Dosya Sorumlusuna bir kez', async () => {
    const { geciciIthalatHatirlat } = await import('../src/acil_ek.js');
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`UPDATE yat SET gecici_ithalat_bitis = current_date + 20 WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    expect(await geciciIthalatHatirlat(o.db)).toBeGreaterThanOrEqual(1);
    expect(await geciciIthalatHatirlat(o.db)).toBe(0);
  });
});

describe('BT kesintisinde olay komutası ve kurtarma sırası (YG-1282)', () => {
  it('komuta rolleri döner; kurtarma adımları sırayla işlenir', async () => {
    const r = await o.ist('POST', '/api/olay-komutasi', await o.gir('ds'), { tur: 'BT Kesintisi veya Veri İhlali', ozet: 'Sunucu erişilemiyor' }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().komuta['Teknik Kurtarma Lideri']).toBe('Bilgi İşlem Uzmanı'); expect(r.json().kurtarmaSirasi[0]).toBe('Kimlik');
    const id = r.json().kimlik as string; const u = `/api/olay/${id}/kurtarma-adimi`; const bim = await o.gir('bid'); // R01: teknik kurtarmayı Bilgi İşlem Uzmanı yürütür
    expect((await o.ist('POST', u, await o.gir('ds'), { hizmet: 'Kimlik', sonuc: 'Açıldı' })).statusCode).toBe(403);
    expect((await o.ist('POST', u, bim, { hizmet: 'Veri', sonuc: 'Açıldı' })).json().hata).toContain('Kimlik');
    expect((await o.ist('POST', u, bim, { hizmet: 'Kimlik', sonuc: 'Açıldı' })).statusCode).toBe(200);
    expect((await o.ist('POST', u, bim, { hizmet: 'Ağ', sonuc: 'Başarısız – Geri Dönüldü' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, bim, { hizmet: 'Ağ', sonuc: 'Başarısız – Geri Dönüldü', aciklama: 'Güvenlik duvarı kuralı geri alındı' })).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/olay/${id}/kurtarma`, bim)).json().siradaki).toBe('Ağ');
    expect((await o.ist('GET', `/api/olay/${id}/kurtarma`, await o.gir('ds'))).statusCode).toBe(404); // DNT-92: olay listesi ve zaman çizelgesiyle aynı izleyen rolleri
  });
});

describe('çevresel olay resmî bildirim süreleri (YG-277, TZ-3)', () => {
  it('süre girilene kadar boştur; yalnız Hukuk, Risk ve Uyum Direktörü dayanakla girer', async () => {
    const l = (await o.ist('GET', '/api/acil/resmi-bildirim-sureleri', await o.gir('ds'))).json(); expect(l.duzenler).toBe(false);
    expect(l.sureler.map((x: { muhatap: string }) => x.muhatap).sort()).toEqual(['Liman Başkanlığı', 'Sahil Güvenlik', 'İl Çevre Müdürlüğü'].sort());
    expect((await o.ist('POST', '/api/acil/resmi-bildirim-suresi', await o.gir('ds'), { muhatap: 'Sahil Güvenlik', saat: 2, dayanak: 'X' })).statusCode).toBe(403);
    const hud = await o.gir('hud');
    expect((await o.ist('POST', '/api/acil/resmi-bildirim-suresi', hud, { muhatap: 'Sahil Güvenlik', saat: 2 })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/acil/resmi-bildirim-suresi', hud, { muhatap: 'Başka', saat: 2, dayanak: 'X' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/acil/resmi-bildirim-suresi', hud, { muhatap: 'Sahil Güvenlik', saat: 2, dayanak: 'Deneme dayanağı' })).statusCode).toBe(200);
    expect(((await o.ist('GET', '/api/acil/resmi-bildirim-sureleri', hud)).json().sureler as { muhatap: string; sure_saat: string }[]).find((x) => x.muhatap === 'Sahil Güvenlik')!.sure_saat).toBe('2');
  });
});

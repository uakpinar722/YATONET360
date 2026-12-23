import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rolId } from '../src/ihbar.js';
import { kartAc } from '../src/is_motoru.js';
import { istanbulBugun } from '../src/yat.js';
import { vekaletRolAdlari } from '../../web/src/menuKurgusu.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT12-K3 (CEO 23.12.2026, A): API'deki rol adı denetimlerinde yürürlükteki vekâlet o rolü taşımak sayılır (web ekranı gibi).
// Süresi biten, kapatılan ya da yalnız hazırlık vekâleti rol vermez; görev ayrılığı (hazırlayan onaylayamaz) vekile de uygulanır.
const KADRO = { vek: 'Teknik Uzman', vopm: 'Operasyon Müdürü', vtm: 'Teknik Müdür', vkm: 'Kalite Uzmanı', vss: 'Saha Koordinatörü', kceo: 'CEO', ru1: 'Risk Uzmanı', ru2: 'Risk Uzmanı', hru: 'Hukuk, Risk ve Uyum Direktörü', kuz: 'Kalite Uzmanı', biu: 'Bilgi İşlem Uzmanı', spd: 'Strateji ve Paydaş İlişkileri Direktörü', pyu: 'Paydaş Yönetimi Uzmanı' };
const PANO: [string, string, keyof typeof KADRO][] = [['/api/operasyon-pano', 'Operasyon Müdürü', 'vopm'], ['/api/teknik-pano', 'Teknik Müdür', 'vtm'], ['/api/kalite-pano', 'Kalite Uzmanı', 'vkm'], ['/api/saha-sorumlusu/ana', 'Saha Koordinatörü', 'vss']];
let o: Ortam; let n = 0;
beforeAll(async () => { o = await ortamKur('yatonet360_test_vekalet_rol', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

const vekalet = async (asil: string, rol: string, x: { bas?: string; bit?: string; durum?: string; hazirlik?: boolean } = {}) => (await o.sup.query(
  `INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref, durum, yalniz_hazirlik) VALUES ($1,$2,$3,$4,'İzin','Açık işler',${x.bas ?? 'current_date'},${x.bit ?? 'current_date + 5'},$5,$6,$7) RETURNING kimlik`,
  [`VKL-2026-97${String(++n).padStart(2, '0')}`, asil, o.K.vek, await rolId(o.db, rol), o.K.kceo, x.durum ?? 'Aktif', Boolean(x.hazirlik)])).rows[0].kimlik as string;
const kapat = (id: string) => o.sup.query(`UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE kimlik = $1`, [id]);

describe('vekâlet rol denetiminde rol sayılır (DNT12-K3)', () => {
  it('vekâleti olmayan kişi panoları açamaz; yürürlükteki vekâletle açar; asıl görevli de açmaya devam eder', async () => {
    const c = await o.gir('vek');
    for (const [u] of PANO) expect((await o.ist('GET', u, c)).statusCode, u).toBe(404);
    const idler: string[] = [];
    for (const [, rol, asil] of PANO) idler.push(await vekalet(o.K[asil]!, rol));
    for (const [u, , asil] of PANO) {
      const r = await o.ist('GET', u, c); expect(r.statusCode, `${u} ${r.body}`).toBe(200);
      expect((await o.ist('GET', u, await o.gir(asil))).statusCode, u).toBe(200);
    }
    for (const id of idler) await kapat(id);
    for (const [u] of PANO) expect((await o.ist('GET', u, c)).statusCode, `${u} kapalı vekâlet`).toBe(404);
  });
  it('süresi biten ya da henüz başlamayan vekâlet ve yalnız hazırlık vekâleti rol vermez', async () => {
    const c = await o.gir('vek');
    const a = await vekalet(o.K.vopm!, 'Operasyon Müdürü', { bas: 'current_date - 10', bit: 'current_date - 1' });
    expect((await o.ist('GET', '/api/operasyon-pano', c)).statusCode).toBe(404); await kapat(a);
    const b = await vekalet(o.K.vopm!, 'Operasyon Müdürü', { bas: 'current_date + 1', bit: 'current_date + 5' });
    expect((await o.ist('GET', '/api/operasyon-pano', c)).statusCode).toBe(404); await kapat(b);
    const h = await vekalet(o.K.vtm!, 'Teknik Müdür', { hazirlik: true }); // YG-1058: hazırlık vekâletinde makamın kararları Genel Müdür Yardımcısına düşer
    expect((await o.ist('GET', '/api/teknik-pano', c)).statusCode).toBe(404); await kapat(h);
  });
  it('görev ayrılığı sürer: vekil kendi hazırladığı işi vekâlet ettiği makamda onaylayamaz; makam üste çıkar (YG-1034, YG-1647)', async () => {
    const v = await vekalet(o.K.vopm!, 'Operasyon Müdürü'); const opm = await rolId(o.db, 'Operasyon Müdürü');
    const k = await kartAc(o.db, { tur: 'Deneme Onayı', baslik: 'Vekil Görev Ayrılığı', hazirlayan: o.K.vek, zincir: [opm] });
    expect((await o.sup.query(`SELECT zincir FROM is_karti WHERE kimlik = $1`, [k])).rows[0].zincir).not.toContain(opm);
    const r = await o.karar(k, 'vek', 'Onayla'); expect(r.statusCode, r.body).toBe(403);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k])).rows[0].durum).toBe('Bekliyor');
    // Başkasının hazırladığı işte vekil makam adına karar verir.
    const k2 = await kartAc(o.db, { tur: 'Deneme Onayı', baslik: 'Vekil Kararı', hazirlayan: o.K.vtm!, zincir: [await rolId(o.db, 'Operasyon Müdürü')] });
    const r3 = await o.karar(k2, 'vek', 'Onayla'); expect(r3.statusCode, r3.body).toBe(200);
    await kapat(v);
  });
  // DNT14-1: web ekranının rol listesi (asıl roller + vekaletRolAdlari) API'deki ETKIN_ROL_ATAMASI ile aynıdır; ekranda kutusu görünen rolün ucu 404 vermez.
  it('web rol listesi API ile aynı: yalnız hazırlık vekâleti ekranda rol sayılmaz; tam vekâlet sayılır ve uç açılır', async () => {
    const c = await o.gir('vek');
    const h = await vekalet(o.K.vtm!, 'Teknik Müdür', { hazirlik: true }); const v = await vekalet(o.K.vopm!, 'Operasyon Müdürü');
    const l = (await o.ist('GET', '/api/bugun', c)).json().vekaletler as { rol: string; hazirlik: boolean }[];
    expect(l.map((x) => [x.rol, x.hazirlik]).sort()).toEqual([['Operasyon Müdürü', false], ['Teknik Müdür', true]]); // Vekâlet satırı ikisinde de görünür
    expect(vekaletRolAdlari(l)).toEqual(['Operasyon Müdürü']);
    expect((await o.ist('GET', '/api/operasyon-pano', c)).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/teknik-pano', c)).statusCode).toBe(404);
    const ben = (await o.ist('GET', '/api/ben', c)).json().roller as { rol_adi: string }[]; // kişinin kendi rolleri ayrı kalır
    expect(ben.map((x) => x.rol_adi)).toEqual(['Teknik Uzman']);
    await kapat(h); await kapat(v);
  });
  it('süresi biten asıl atama web listesinde olmadığı gibi API rol denetiminde de rol vermez (YG-1008)', async () => {
    const id = (await o.sup.query(`UPDATE rol_atamasi a SET baslangic_tarihi = current_date - 10, bitis_tarihi = current_date - 1 FROM rol r WHERE r.kimlik = a.rol_ref AND r.rol_adi = 'Operasyon Müdürü' AND a.kullanici_ref = $1 RETURNING a.kimlik, a.baslangic_tarihi`, [o.K.vopm])).rows[0];
    try {
      const c = await o.gir('vopm');
      expect(((await o.ist('GET', '/api/ben', c)).json().roller as { rol_adi: string }[]).map((x) => x.rol_adi)).not.toContain('Operasyon Müdürü');
      expect((await o.ist('GET', '/api/operasyon-pano', c)).statusCode).toBe(404);
    } finally { await o.sup.query(`UPDATE rol_atamasi SET baslangic_tarihi = current_date, bitis_tarihi = NULL WHERE kimlik = $1`, [id.kimlik]); }
    expect((await o.ist('GET', '/api/operasyon-pano', await o.gir('vopm'))).statusCode).toBe(200);
  });
  // DNT14-2: sorgu biçimi farklı olduğu için DNT12-K3'te kalan rol denetimleri de vekâleti sayar (ör. karar kontrol listesinde makam).
  it('vekil, vekâlet ettiği makamdaki onay kartının karar kontrollerini görür; vekâlet kapanınca göremez', async () => {
    const opm = await rolId(o.db, 'Operasyon Müdürü');
    const k = await kartAc(o.db, { tur: 'Deneme Onayı', baslik: 'Vekil Karar Kontrolü', hazirlayan: o.K.vtm!, zincir: [opm] });
    const c = await o.gir('vek');
    expect((await o.ist('GET', `/api/is/${k}/karar-kontrolleri`, c)).statusCode).toBe(404);
    const v = await vekalet(o.K.vopm!, 'Operasyon Müdürü');
    const r = await o.ist('GET', `/api/is/${k}/karar-kontrolleri`, c); expect(r.statusCode, r.body).toBe(200);
    await kapat(v);
    expect((await o.ist('GET', `/api/is/${k}/karar-kontrolleri`, c)).statusCode).toBe(404);
  });
  it('YG-1645: Bilgi İşlem Uzmanının vekili erişim envanteri işlemlerini yapar (erisim_inceleme.ts ETKIN_ROL_ATAMASI)', async () => {
    const c = await o.gir('vek');
    expect((await o.ist('GET', '/api/erisim-inceleme/envanter', c)).statusCode).toBe(404);
    const v = await vekalet(o.K.biu!, 'Bilgi İşlem Uzmanı');
    expect((await o.ist('GET', '/api/erisim-inceleme/envanter', c)).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/erisim-inceleme/envanter/incelendi', c, { donem: 'x' })).statusCode).toBe(400); // yetki geçer, girdi denetimi çalışır
    await kapat(v);
    expect((await o.ist('GET', '/api/erisim-inceleme/envanter', c)).statusCode).toBe(404);
  });
});

describe('Kabul Sistemi dağıtımı (K9C-K2, YG-1650)', () => {
  it('Strateji ve Paydaş İlişkileri Direktörü bölümü atama düğmesiyle görür; Paydaş Yönetimi Uzmanı düğmesiz izler', async () => {
    const d = (await o.ist('GET', '/api/firma/kabul-sistemi', await o.gir('spd'))).json(); expect(d.atar).toBe(true); expect(d.hazirlar).toBe(false);
    const u = (await o.ist('GET', '/api/firma/kabul-sistemi', await o.gir('pyu'))).json(); expect(u.atar).toBe(false); expect(u.hazirlar).toBe(true);
  });
});

describe('Risk Uzmanının vekili (K9C-K4R, CEO 23.12.2026)', () => {
  type Sec = { kimlik: string; rol: string; rolAdi: string; vekiller: { kimlik: string }[] };
  const secenek = async (k: string) => ((await o.ist('GET', '/api/vekalet', await o.gir(k))).json().secenek as Sec[]).filter((x) => x.kimlik === o.K.ru1 && x.rolAdi === 'Risk Uzmanı');
  const ata = async (k: string, vekil: string) => o.ist('POST', '/api/vekalet', await o.gir(k), { asil: o.K.ru1, rol: await rolId(o.db, 'Risk Uzmanı'), vekil, neden: 'İzin', kapsam: 'Açık işler', baslangic: istanbulBugun(), bitis: istanbulBugun() });
  const kapatK = (r: { json: () => { kimlik: string } }) => kapat(r.json().kimlik);
  const sahip = async (rol: string, haric: string[] = []) => (await o.sup.query(`SELECT a.kullanici_ref k FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE r.rol_adi = $1 AND a.atama_durumu = 'Aktif' AND h.hesap_durumu = 'Aktif' AND h.kullanici_grubu = 'LGM İç Rolü' AND NOT (a.kullanici_ref = ANY($2::text[]))`, [rol, haric])).rows.map((x) => x.k as string);
  const kapaRol = async (rol: string, haric: string[]) => (await o.sup.query(`UPDATE rol_atamasi a SET atama_durumu = 'Kapalı' FROM rol r WHERE r.kimlik = a.rol_ref AND r.rol_adi = $1 AND a.atama_durumu = 'Aktif' AND NOT (a.kullanici_ref = ANY($2::text[])) RETURNING a.kimlik`, [rol, haric])).rows.map((x) => x.kimlik as string);
  const ac = (idler: string[]) => o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kimlik = ANY($1)`, [idler]);
  it('önce başka Risk Uzmanı, yoksa Kalite Uzmanı; Direktör vekil olamaz; birim amiri atar', async () => {
    const l = await secenek('hru'); expect(l).toHaveLength(1); expect(l[0]!.vekiller.map((v) => v.kimlik).sort()).toEqual((await sahip('Risk Uzmanı', [o.K.ru1!])).sort());
    expect((await ata('hru', o.K.kuz!)).json().hata).toContain('Öncelikli vekil adayı');
    const diger = await kapaRol('Risk Uzmanı', [o.K.ru1!]);
    try {
      expect((await secenek('hru'))[0]!.vekiller.map((v) => v.kimlik).sort()).toEqual((await sahip('Kalite Uzmanı')).sort());
      expect((await ata('hru', o.K.hru!)).statusCode).toBe(400);
      const r = await ata('hru', o.K.kuz!); expect(r.statusCode, r.body).toBe(200); await kapatK(r);
    } finally { await ac(diger); }
  });
  it('Kalite Uzmanı da yokken Direktöre düşmez; vekili CEO görevlendirir', async () => {
    const diger = [...await kapaRol('Risk Uzmanı', [o.K.ru1!]), ...await kapaRol('Kalite Uzmanı', [])];
    try {
      expect((await secenek('hru'))[0]!.vekiller).toEqual([]);
      const r = await ata('hru', o.K.hru!); expect(r.statusCode).toBe(400); expect(r.json().hata).toContain('CEO görevlendirir');
    } finally { await ac(diger); }
  });
  it('CEO her zaman başka kişi görevlendirebilir (Direktör hariç)', async () => {
    const c = await secenek('kceo'); expect(c).toHaveLength(1);
    const v = c[0]!.vekiller.map((x) => x.kimlik); expect(v).toContain(o.K.biu); expect(v).toContain(o.K.ru2); expect(v).not.toContain(o.K.hru); expect(v).not.toContain(o.K.ru1); expect(v).not.toContain(o.K.kceo);
    expect((await ata('kceo', o.K.hru!)).statusCode).toBe(400);
    const a = await ata('kceo', o.K.biu!); expect(a.statusCode, a.body).toBe(200); await kapatK(a);
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rolId } from '../src/ihbar.js';
import { kartAc } from '../src/is_motoru.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT12-K3 (CEO 23.12.2026, A): API'deki rol adı denetimlerinde yürürlükteki vekâlet o rolü taşımak sayılır (web ekranı gibi).
// Süresi biten, kapatılan ya da yalnız hazırlık vekâleti rol vermez; görev ayrılığı (hazırlayan onaylayamaz) vekile de uygulanır.
const KADRO = { vek: 'Teknik Uzman', vopm: 'Operasyon Müdürü', vtm: 'Teknik Müdür', vkm: 'Kalite Uzmanı', vss: 'Saha Koordinatörü', kceo: 'CEO' };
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
});


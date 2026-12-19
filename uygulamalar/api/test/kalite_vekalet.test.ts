import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { denemeZinciri } from '../src/akademi.js';
import { rolId } from '../src/ihbar.js';
import { karneMakami } from '../src/personel_karne.js';
import { ortamKur, type Ortam } from './yardimci.js';

// YG-1692: Kalite Uzmanı Hukuk, Risk ve Uyum Direktörüne vekâlet ederken Risk Uzmanının izin kararı idari silsileyle "Vekâleten" Kalite Uzmanına düşer;
// iç denetim kayıtları ve raporları ne Direktöre ne vekiline açılır; Risk Uzmanının karnesi ve deneme süresi kararı CEO'dadır.
const KADRO = { vidm: 'Risk Uzmanı', vkm: 'Kalite Uzmanı', vrkd: 'Hukuk, Risk ve Uyum Direktörü', vceo: 'CEO' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_kalite_vekalet', KADRO); });
afterAll(async () => { await o.kapat(); });

describe('Kalite Uzmanının Direktör vekâleti (YG-1692)', () => {
  it('Risk Uzmanının izni vekile Vekâleten düşer; iç denetim kayıtları vekile ve Direktöre kapalıdır', async () => {
    const rkd = await rolId(o.sup as never, 'Hukuk, Risk ve Uyum Direktörü');
    await o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref) VALUES ('VKL-2026-9692',$1,$2,$3,'İzin','Açık işler',current_date,current_date + 5,$1)`, [o.K.vrkd, o.K.vkm, rkd]);
    const tatil = await (await import('../src/sure.js')).tatilGunleri(o.db); // 11.12.2026: +21 gün Yılbaşına denk geldi; resmî tatil de atlanır
    const g = new Date(Date.now() + 21 * 86_400_000); while ([0, 6].includes(g.getUTCDay()) || tatil.has(g.toISOString().slice(0, 10))) g.setUTCDate(g.getUTCDate() + 1);
    const t = g.toISOString().slice(0, 10);
    const r = await o.ist('POST', '/api/izin', await o.gir('vidm'), { tur: 'Mazeret', baslangic: t, bitis: t }); expect(r.statusCode, r.body).toBe(200);
    const k = await o.kart('İzin Talebi', r.json().kimlik);
    expect(k.zincir).toEqual([rkd]); // idari silsile: Hukuk, Risk ve Uyum Direktörlüğü → Hukuk, Risk ve Uyum Direktörü
    const kr = await o.karar(k.kimlik, 'vkm', 'Onayla'); expect(kr.statusCode, kr.body).toBe(200);
    expect((await o.sup.query(`SELECT vekaleten FROM is_karti_adim WHERE is_ref = $1 AND yapan_ref = $2`, [k.kimlik, o.K.vkm])).rows[0].vekaleten).toBe(true);
    for (const x of ['vkm', 'vrkd']) expect((await o.ist('GET', '/api/ic-denetim', await o.gir(x))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/ic-denetim', await o.gir('vceo'))).statusCode).toBe(200);
  });
  it('Risk Uzmanının karnesi ve deneme süresi kararı CEO\'dadır', async () => {
    const idm = await rolId(o.sup as never, 'Risk Uzmanı'); const ceo = await rolId(o.sup as never, 'CEO');
    expect(await denemeZinciri(o.db, idm)).toEqual([ceo]);
    expect(await karneMakami(o.db, { ad: 'Risk Uzmanı', kimlik: idm })).toBe(ceo);
  });
});

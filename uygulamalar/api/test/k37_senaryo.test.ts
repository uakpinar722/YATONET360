import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rolZorunluSenaryolari } from '../src/egitim.js';
import { ortamKur, type Ortam } from './yardimci.js';

// U2-042, U2-043 (K37): EGT-HSR-02 altı gerçek LGM adımıdır; OM, DS, TM, TU ve MFU için zorunlu ve listenin başında. Eski sürümler arşivdedir.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k37_senaryo', { ds: 'Dosya Sorumlusu' }); });
afterAll(async () => { await o.kapat(); });

describe('U2-042 altı LGM adımı senaryosu', () => {
  it('EGT-HSR-02 beş rolde zorunlu ve ilk sırada; HSR-01, ORT-24 ve KL-10 arşivde, yerine geçen kayıt yazılı', async () => {
    for (const r of ['Operasyon Müdürü', 'Dosya Sorumlusu', 'Teknik Müdür', 'Teknik Uzman', 'Muhasebe ve Finans Uzmanı']) {
      const l = await rolZorunluSenaryolari(o.db, [r]);
      expect(l[0]?.kod, r).toBe('EGT-HSR-02');
    }
    const s = (await o.sup.query(`SELECT kod, aktif, yerine_gecen, arsiv_tarihi FROM egitim_senaryosu WHERE kod IN ('EGT-HSR-01', 'EGT-HSR-02', 'EGT-ORT-24', 'EGT-ORT-24-R2', 'EGT-KL-10', 'EGT-KL-10-R2') ORDER BY kod`)).rows;
    const m = Object.fromEntries(s.map((x) => [x.kod, x]));
    expect(m['EGT-HSR-01']).toMatchObject({ aktif: false, yerine_gecen: 'EGT-HSR-02' }); expect(m['EGT-HSR-01'].arsiv_tarihi).not.toBeNull();
    expect(m['EGT-ORT-24']).toMatchObject({ aktif: false, yerine_gecen: 'EGT-ORT-24-R2' }); expect(m['EGT-KL-10']).toMatchObject({ aktif: false, yerine_gecen: 'EGT-KL-10-R2' });
    for (const k of ['EGT-HSR-02', 'EGT-ORT-24-R2', 'EGT-KL-10-R2']) expect(m[k].aktif, k).toBe(true);
    const a = (await o.sup.query(`SELECT adimlar FROM egitim_senaryosu WHERE kod = 'EGT-HSR-02'`)).rows[0].adimlar as { rol: string }[];
    expect(a.map((x) => x.rol)).toEqual(['Operasyon Müdürü', 'Teknik Müdür', 'Dosya Sorumlusu', 'Teknik Uzman', 'Muhasebe ve Finans Uzmanı', 'Muhasebe ve Finans Uzmanı']);
    expect(JSON.stringify((await o.sup.query(`SELECT adimlar FROM egitim_senaryosu WHERE kod = 'EGT-ORT-24-R2'`)).rows[0].adimlar)).not.toMatch(/Ticari İşler Direktörüyle birlikte onaylarım/);
  });
});

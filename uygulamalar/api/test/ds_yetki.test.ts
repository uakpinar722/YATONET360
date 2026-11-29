import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', ds2: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test126', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('Dosya Sorumlusu yetki bütünlüğü (YG-1020)', () => {
  it('atandığı dosyada talep, plan, firma seçimi, iş emri hazırlığı ve iletişim yollarına erişir; atanmadığı dosyada erişemez (T-YG1020)', async () => {
    const d = await o.dosyaAc({}, {});
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND kullanici_ref = $2`, [d.kimlik, o.K.ds2]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$3)`, [d.kimlik, o.K.ds, o.K.opm]);
    const ds = await o.gir('ds'); const ds2 = await o.gir('ds2'); const u = `/api/dosya/${d.kimlik}`;
    const YOLLAR: [string, 'GET' | 'POST', string][] = [
      ['talep (talimat kaydı)', 'GET', `${u}/talimatlar`], ['talep (talimat girişi)', 'POST', `${u}/talimat`],
      ['firma seçimi', 'GET', `${u}/firma-adaylari`], ['iş emri hazırlığı', 'GET', `${u}/is-emri-secenekleri`], ['iş emri hazırlığı', 'POST', `${u}/is-emri`],
      ['iletişim', 'GET', `${u}/yazisma`], ['iletişim', 'POST', `${u}/yazisma`], ['dosya ve plan', 'GET', u],
    ];
    for (const [ad, m, yol] of YOLLAR) {
      const a = await o.ist(m, yol, ds, m === 'POST' ? {} : undefined); expect([403, 404], `${ad} ${m} ${yol}: ${a.body}`).not.toContain(a.statusCode);
      const b2 = await o.ist(m, yol, ds2, m === 'POST' ? {} : undefined); expect([403, 404], `${ad} ${m} ${yol} (atanmamış)`).toContain(b2.statusCode);
    }
  });
});

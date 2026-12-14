import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// CEO 14.12.2026: iç mesaj alıcı listesi roldür; parantezde rolü o sırada yürüten personel (vekil > asıl > ikiz görev); yürüteni olmayan rol en altta.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_msja', { ds: 'Dosya Sorumlusu', imd: 'İdari İşler Müdürü', ids: 'İdari İşler Sorumlusu' }); }, 120_000);
afterAll(async () => { await o.kapat(); });
type S = { rol: string; kimlik: string | null; ad_soyad: string | null };
const liste = async (k: string) => (await o.ist('GET', '/api/mesaj/kisiler', await o.gir(k))).json() as S[];

describe('iç mesaj alıcı listesi', () => {
  it('rol ve yürüten personel; kendi rolü yok; atanmamış rol en altta', async () => {
    const l = await liste('ds');
    expect(l.some((x) => x.kimlik === o.K.ds)).toBe(false);
    expect(l.find((x) => x.rol === 'İdari İşler Müdürü' && x.kimlik === o.K.imd)).toBeTruthy();
    const ilkBos = l.findIndex((x) => !x.kimlik);
    if (ilkBos >= 0) expect(l.slice(ilkBos).every((x) => !x.kimlik)).toBe(true);
    const dolu = l.filter((x) => x.kimlik).map((x) => x.rol); expect([...dolu].sort((a, b) => a.localeCompare(b, 'tr'))).toEqual(dolu);
  });

  it('asıl sahip vekâlet verince rolün yanında vekil görünür', async () => {
    const rol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'İdari İşler Müdürü'`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref) VALUES ('VKL-2026-9911',$1,$2,$3,'İzin','Açık işler',current_date,current_date + 3,$1)`, [o.K.imd, o.K.ids, rol]);
    const l = (await liste('ds')).filter((x) => x.rol === 'İdari İşler Müdürü');
    expect(l.map((x) => x.kimlik)).toContain(o.K.ids);
    expect(l.map((x) => x.kimlik)).not.toContain(o.K.imd);
  });
});

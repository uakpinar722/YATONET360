import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bransOner } from '../src/brans_onerisi.js';
import { ortamKur, type Ortam } from './yardimci.js';

// BRN-1 (CEO 29.12.2026): iş emri formunda firma önerisi: çoklu branş, katmanlı genişletme, keşif için branş ön seçimi.
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür' };
let o: Ortam; let n = 0;
beforeAll(async () => { o = await ortamKur('yatonet360_test140', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

const B = [{ kod: 'TAHRIK-01', ad: 'Şanzıman, şaft ve pervane sistemi' }, { kod: 'KOMPOZIT-01', ad: 'Kompozit, cam elyafı ve karbon' }, { kod: 'BOYA-01', ad: 'Dış yüzey, boya ve kaplama' }, { kod: 'MUTFAK-01', ad: 'Mutfak, pantry ve çamaşırhane' }, { kod: 'ELEKTRIK-01', ad: 'Elektrik üretim ve dağıtım sistemleri' }];

describe('BRN-1 branş ön seçimi (saf işlev)', () => {
  it('ihbar metninden olası branşlar; Türkçe harf farkı önemsiz; yanlış eşleşme yok; en çok 3', () => {
    expect(bransOner(['Pervane hasar gördü, gövdede ÇATLAK var'], B)).toEqual(expect.arrayContaining(['TAHRIK-01', 'KOMPOZIT-01']));
    expect(bransOner(['jelkot çizildi'], B)).toEqual(['BOYA-01']);
    expect(bransOner(['Ocak ayında tıkanma oldu, çamur birikti'], B)).toEqual([]); // "ocak", "tık", "çam" yanlış eşleşmez
    expect(bransOner([null, '', undefined], B)).toEqual([]);
    expect(bransOner(['pervane şaft kablo pano boya jelkot çatlak fiber mutfak fırın'], B)).toHaveLength(3);
    expect(bransOner(['pervane'], [{ kod: 'KOMPOZIT-01', ad: 'Kompozit' }])).toEqual([]); // listede olmayan branş önerilmez
  });
});

describe('BRN-1 firma adayları: çoklu branş ve katman genişletme', () => {
  it('firma herhangi bir branşta yetkinse listelenir ve branşları yazılır; Bölge → Komşu → Mobil Ekip → Ulusal birikimli; branş listesinde bölgedeki firma sayısı ve ön seçim', async () => {
    const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET konum = 'Marmaris Muğla' WHERE kimlik = $1`, [d.kimlik]);
    const fk = async (ad: string, y: [string, string, string | null][]) => { const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, ag_statusu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı','Onaylı','Aktif',$3) RETURNING kimlik`, [`S-BRN${++n}-${Date.now()}`, ad, o.K.ds])).rows[0].kimlik as string;
      for (const [b, k, bl] of y) await o.sup.query(`INSERT INTO brans_yetkinligi (kurulus_ref, ana_brans, kapsama, bolge) VALUES ($1,$2,$3,$4)`, [f, b, k, bl]); return f; };
    await fk('BRN Muğla Kompozit', [['KOMPOZIT-01', 'Bölge', 'Muğla'], ['BOYA-01', 'Bölge', 'Muğla']]);
    await fk('BRN Muğla Tahrik', [['TAHRIK-01', 'Bölge', 'Muğla']]);
    await fk('BRN Mobil Boya', [['BOYA-01', 'Mobil Ekip', null]]);
    await fk('BRN Ulusal Kompozit', [['KOMPOZIT-01', 'Ulusal', null]]);
    const c = await o.gir('oy'); const u = `/api/dosya/${d.kimlik}/firma-adaylari?brans=${encodeURIComponent('KOMPOZIT-01,BOYA-01')}`;
    const ad = async (katman: string) => ((await o.ist('GET', `${u}&katman=${encodeURIComponent(katman)}`, c)).json() as { ticari_unvan: string; branslar: string[] }[]).filter((x) => x.ticari_unvan.startsWith('BRN '));
    const b0 = await ad('Bölge'); expect(b0.map((x) => x.ticari_unvan)).toEqual(['BRN Muğla Kompozit']); expect(b0[0]!.branslar.sort()).toEqual(['BOYA-01', 'KOMPOZIT-01']);
    expect((await ad('Komşu')).map((x) => x.ticari_unvan)).toEqual(['BRN Muğla Kompozit']);
    expect((await ad('Mobil Ekip')).map((x) => x.ticari_unvan)).toEqual(['BRN Muğla Kompozit', 'BRN Mobil Boya']);
    expect((await ad('Ulusal')).map((x) => x.ticari_unvan)).toEqual(['BRN Muğla Kompozit', 'BRN Mobil Boya', 'BRN Ulusal Kompozit']);
    expect((await ad('Ulusal')).some((x) => x.ticari_unvan === 'BRN Muğla Tahrik')).toBe(false); // seçilmeyen branş
    await o.sup.query(`UPDATE talep SET ihtiyac_tanimi = 'Pervane hasarı ve gövdede çatlak' WHERE kimlik = (SELECT talep_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    const r = (await o.ist('GET', `/api/dosya/${d.kimlik}/firma-branslari`, c)).json() as { branslar: { kod: string; bolgeFirma: number }[]; oneri: string[] };
    expect(r.branslar.find((x) => x.kod === 'KOMPOZIT-01')?.bolgeFirma).toBeGreaterThanOrEqual(1);
    expect(r.oneri).toEqual(expect.arrayContaining(['TAHRIK-01', 'KOMPOZIT-01']));
  });
});

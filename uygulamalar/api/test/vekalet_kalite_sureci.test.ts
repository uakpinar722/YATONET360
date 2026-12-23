import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kaliteVekiliMi } from '../src/makam.js';
import { ortamKur, type Ortam } from './yardimci.js';

// VKL-K1 (CEO 23.12.2026, A; K9C-K4R istisnası): Risk Uzmanına vekâlet eden Kalite Uzmanı "Kalite süreci" işaretli iç denetim kaydında işlem yapamaz;
// kaydı CEO'nun görevlendirdiği kişi yürütür. İşaretsiz kayıtta vekil çalışır; Risk Uzmanı rolünü kendi atamasıyla taşıyan Kalite Uzmanı etkilenmez.
const KADRO = { kru: 'Risk Uzmanı', kku: 'Kalite Uzmanı', kku2: 'Kalite Uzmanı', kceo: 'CEO', kgor: 'Teknik Uzman' };
let o: Ortam; let kalite = ''; let olagan = '';
const ac = async (k: string, kaliteSureci: boolean, surec: string) => o.ist('POST', '/api/ic-denetim', await o.gir(k), { surec, kapsam: 'Kayıt ve kanıt incelemesi', cikarYok: true, sonOnIkiAyGorevYok: true, kaliteSureci });
const bulgu = async (k: string, id: string) => o.ist('POST', `/api/ic-denetim/${id}/bulgu`, await o.gir(k), { sinif: 'Gözlem', tanim: 'Kayıt eksik' });
const liste = async (k: string) => (await o.ist('GET', '/api/ic-denetim', await o.gir(k))).json();
const bitis = () => new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_vkl_k1', KADRO);
  const a = await ac('kru', true, 'Kalite Kontrol Süreci'); expect(a.statusCode, a.body).toBe(200); kalite = a.json().kimlik;
  const b = await ac('kru', false, 'Dosya Kapanış Süreci'); expect(b.statusCode, b.body).toBe(200); olagan = b.json().kimlik;
  // Risk Uzmanı izinde; vekili Kalite Uzmanı (vekâlet tablosu, kendi Risk Uzmanı ataması yok).
  await o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref) SELECT 'VKL-2026-96601', $1, $2, kimlik, 'İzin', 'Açık işler', current_date, current_date + 5, $3 FROM rol WHERE rol_adi = 'Risk Uzmanı'`, [o.K.kru, o.K.kku, o.K.kceo]);
  // Kalite Uzmanı 2 Risk Uzmanı rolünü kendi atamasıyla (ikiz görev) taşır.
  await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu, bagli_roller) SELECT $1, kimlik, 'İkiz Görev', ARRAY[]::text[] FROM rol WHERE rol_adi = 'Risk Uzmanı'`, [o.K.kku2]);
}, 120_000);
afterAll(async () => { await o.kapat(); });

describe('VKL-K1: Kalite süreci işareti', () => {
  it('işaret kayda yazılır; mevcut ve işaretsiz kayıt false', async () => {
    const r = (await o.sup.query(`SELECT kimlik::text k, kalite_sureci FROM ic_denetim WHERE kimlik = ANY($1::uuid[])`, [[kalite, olagan]])).rows;
    expect(Object.fromEntries(r.map((x) => [x.k, x.kalite_sureci]))).toEqual({ [kalite]: true, [olagan]: false });
    expect((await o.sup.query(`SELECT column_default d FROM information_schema.columns WHERE table_name = 'ic_denetim' AND column_name = 'kalite_sureci'`)).rows[0].d).toBe('false');
  });

  it('vekil Kalite Uzmanı işaretli kayıtta engellenir: görmez, açamaz, atayamaz, bulgu yazamaz; CEO bilgilenir', async () => {
    expect(await kaliteVekiliMi(o.db, o.K.kku!)).toBe(true);
    const l = await liste('kku'); const ids = l.denetimler.map((d: any) => d.kimlik);
    expect(ids).not.toContain(kalite); expect(ids).toContain(olagan); expect(l.kaliteVekili).toBe(true);
    const y = await ac('kku', true, 'Kalite Planı'); expect(y.statusCode).toBe(403); expect(y.json().hata).toMatch(/CEO'nun görevlendirdiği/);
    const at = await o.ist('POST', `/api/ic-denetim/${kalite}/ata`, await o.gir('kku'), { denetci: o.K.kku, bitis: bitis(), amac: 'Kontrol' });
    expect(at.statusCode).toBe(403);
    await o.sup.query(`UPDATE ic_denetim SET denetci_ref = $2 WHERE kimlik = $1`, [kalite, o.K.kku]); // denetçisi görünse de işlem yapamaz
    expect((await bulgu('kku', kalite)).statusCode).toBe(404);
    expect((await o.ist('GET', `/api/ic-denetim/${kalite}/kanitlar`, await o.gir('kku'))).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/ic-denetim/${kalite}/kanit`, await o.gir('kku'), { tur: 'Belge', aciklama: 'x' })).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/ic-denetim/ek', await o.gir('kku'))).json().bulgular.every((x: any) => x.denetim_no !== l.denetimler.find((d: any) => d.kimlik === kalite)?.denetim_no)).toBe(true);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE 'kalite-sureci:%'`, [o.K.kceo])).rows[0].n).toBeGreaterThan(0);
    await o.sup.query(`UPDATE ic_denetim SET denetci_ref = $2 WHERE kimlik = $1`, [kalite, o.K.kru]);
  });

  it('vekil Kalite Uzmanı işaretsiz kayıtta çalışır', async () => {
    await o.sup.query(`UPDATE ic_denetim SET denetci_ref = $2 WHERE kimlik = $1`, [olagan, o.K.kku]);
    const r = await bulgu('kku', olagan); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', `/api/ic-denetim/${olagan}/kanit`, await o.gir('kku'), { tur: 'Belge', aciklama: 'Kapanış kaydı' })).statusCode).toBe(200);
  });

  it('Risk Uzmanı rolünü kendi atamasıyla taşıyan Kalite Uzmanı etkilenmez', async () => {
    expect(await kaliteVekiliMi(o.db, o.K.kku2!)).toBe(false);
    expect((await liste('kku2')).denetimler.map((d: any) => d.kimlik)).toContain(kalite);
    const at = await o.ist('POST', `/api/ic-denetim/${kalite}/ata`, await o.gir('kku2'), { denetci: o.K.kku2, bitis: bitis(), amac: 'Kontrol' });
    expect(at.statusCode, at.body).toBe(200);
    expect((await bulgu('kku2', kalite)).statusCode).toBe(200);
  });

  it('CEO işaretli kayda kişi görevlendirir; görevlendirilen kaydı görür ve yürütür, rapor doğrudan CEO\'ya gider', async () => {
    const l = await liste('kceo');
    expect(l.kaliteAtayabilir).toBe(true);
    const aday = l.kaliteAdaylari.map((x: any) => x.kimlik);
    expect(aday).toContain(o.K.kgor); expect(aday).not.toContain(o.K.kku); expect(aday).not.toContain(o.K.kceo);
    expect((await o.ist('POST', `/api/ic-denetim/${kalite}/ata`, await o.gir('kceo'), { denetci: o.K.kku, bitis: bitis(), amac: 'Kontrol' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/ic-denetim/${olagan}/ata`, await o.gir('kceo'), { denetci: o.K.kgor, bitis: bitis(), amac: 'Kontrol' })).statusCode).toBe(404); // işaretsiz kayıtta denetçiyi Risk Uzmanı atar
    const at = await o.ist('POST', `/api/ic-denetim/${kalite}/ata`, await o.gir('kceo'), { denetci: o.K.kgor, bitis: bitis(), amac: 'Kalite süreci denetimi' });
    expect(at.statusCode, at.body).toBe(200);
    const g = await liste('kgor'); expect(g.denetimler.map((d: any) => d.kimlik)).toEqual([kalite]); expect(g.acabilir).toBe(false);
    expect((await bulgu('kgor', kalite)).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/ic-denetim/${kalite}/kanitlar`, await o.gir('kgor'))).statusCode).toBe(200);
    const r = await o.ist('POST', `/api/ic-denetim/${kalite}/rapor`, await o.gir('kgor'), { ozet: 'Kalite süreci denetimi tamamlandı' }); expect(r.statusCode, r.body).toBe(200);
    const k = await o.kart('İç Denetim Raporu', kalite);
    expect(k.zincir).toEqual([(await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'CEO'`)).rows[0].kimlik]);
  });

  // DNT-19b: açılış yalnız açan kişi Risk Uzmanı rolünü yürürlükteki vekâletle taşıyorsa vekâleten yazılır (R01 birleşmesinden kalan "hep vekâleten" düzeltildi).
  it('DNT-19b: kendi rolüyle açılan kayıt vekâleten değildir; vekilin açtığı kayıt vekâletendir', async () => {
    const vk = async (id: string) => (await o.sup.query(`SELECT vekaleten FROM ic_denetim WHERE kimlik = $1`, [id])).rows[0].vekaleten as boolean;
    expect(await vk(kalite)).toBe(false); expect(await vk(olagan)).toBe(false); // Risk Uzmanı kendi atamasıyla açtı
    const a = await ac('kku', false, 'Ödeme Süreci'); expect(a.statusCode, a.body).toBe(200); expect(await vk(a.json().kimlik)).toBe(true); // vekâlet tablosuyla vekil
    const b2 = await ac('kku2', false, 'Teklif Süreci'); expect(b2.statusCode, b2.body).toBe(200); expect(await vk(b2.json().kimlik)).toBe(false); // ikiz görev kendi atamasıdır
    expect((await o.ist('GET', '/api/ic-denetim', await o.gir('kku'))).json().denetimler.find((d: any) => d.kimlik === a.json().kimlik).vekaleten).toBe(true);
    const r = await o.ist('POST', `/api/ic-denetim/${a.json().kimlik}/rapor`, await o.gir('kku'), { ozet: 'Ödeme süreci denetimi' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.kart('İç Denetim Raporu', a.json().kimlik)).ozet).toBe('Vekâleten Yürütüldü');
    const r2 = await o.ist('POST', `/api/ic-denetim/${b2.json().kimlik}/rapor`, await o.gir('kku2'), { ozet: 'Teklif süreci denetimi' }); expect(r2.statusCode, r2.body).toBe(200);
    const k2 = await o.kart('İç Denetim Raporu', b2.json().kimlik);
    expect(k2.ozet).toBeNull(); expect(k2.zincir).toEqual([(await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'CEO'`)).rows[0].kimlik]); // R01: rapor doğrudan CEO'ya
  });

  it('DNT-19b: vekâlet sona erince aynı kişinin açtığı kayıt vekâleten değildir (rol de yoktur)', async () => {
    await o.sup.query(`UPDATE vekalet SET bitis_tarihi = current_date - 1, baslangic_tarihi = current_date - 3 WHERE kimlik = 'VKL-2026-96601'`);
    expect((await ac('kku', false, 'Satın Alma Süreci')).statusCode).toBe(404);
    await o.sup.query(`UPDATE vekalet SET bitis_tarihi = current_date + 5, baslangic_tarihi = current_date WHERE kimlik = 'VKL-2026-96601'`);
  });
});

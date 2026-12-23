import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { onizlemeHesaplari } from '../araclar/deneme_rol_hesaplari.js';
import { rolId } from '../src/ihbar.js';
import { kartAc } from '../src/is_motoru.js';
import { testKararMakami, testKararVerir } from '../src/kalite.js';
import { atamaUstMakamlari, rolAlicilari, rolBirSahibi, rolSahibiMi, rolSahipleri, zinciriDuzelt } from '../src/makam.js';
import { onaySureIsle } from '../src/onay_sure.js';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * DNT-20 (R01 §9, CEO 19.12.2026): "kimse kendi hazırladığını onaylayamaz; makamda hazırlayandan başka kimse yoksa onay bir üst makama çıkar" ve
 * "kimse kendini atayamaz". Rol Önizleme hesapları (RL-1) bu hesapta rol sahibi sayılmaz (DNT-20a).
 */
const KADRO = {
  ds: 'Dosya Sorumlusu', om: 'Operasyon Müdürü', tm: 'Teknik Müdür', tod: 'Teknik ve Operasyon Direktörü', gmy: 'Genel Müdür Yardımcısı',
  hru: 'Hukuk, Risk ve Uyum Direktörü', tu: 'Teknik Uzman', ku: 'Kalite Uzmanı', yz: 'Teknik Uzman',
};
let o: Ortam;
const ad = async (k: string) => (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [k])).rows[0].rol_adi as string;
const zincirAdlari = async (k: string) => (await o.sup.query(`SELECT array_agg(r.rol_adi ORDER BY u.n) a FROM is_karti c, unnest(c.zincir) WITH ORDINALITY u(rol, n) JOIN rol r ON r.kimlik = u.rol WHERE c.kimlik = $1`, [k])).rows[0].a as string[];
const onizleme = async (rol: string) => (await o.sup.query(`SELECT h.kimlik FROM kullanici_hesabi h JOIN rol_atamasi a ON a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = $1 AND h.e_posta LIKE 'rol-%@deneme.yatonet.local'`, [rol])).rows[0].kimlik as string;
/** tm'ye Teknik ve Operasyon Direktörü rolünü verir, tod'un atamasını kapatır (aynı kişi senaryosu); geri al ile eski hâline döner. */
const todAyniKisi = async () => {
  await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü')`, [o.K.tod!]);
  await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) SELECT $1, kimlik, 'İkiz Görev' FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü' ON CONFLICT (kullanici_ref, rol_ref, baslangic_tarihi) DO UPDATE SET atama_durumu = 'Aktif'`, [o.K.tm!]);
  return async () => {
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü')`, [o.K.tm!]);
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü')`, [o.K.tod!]);
  };
};

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_dnt20', KADRO);
  const s = await onizlemeHesaplari(o.sup); // RL-1: her etkin iç rol için önizleme hesabı (İkiz Görev)
  expect(s?.rol).toBeGreaterThan(0);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('DNT-20a önizleme hesapları rol sahibi sayılmaz', () => {
  it('rolSahipleri ve rolAlicilari önizleme hesabını çıkarır; rolSahibiMi (ekran ve işlem yetkisi) sayar', async () => {
    const tm = await rolId(o.db, 'Teknik Müdür'); const p = await onizleme('Teknik Müdür');
    expect(await rolSahipleri(o.db, tm)).toEqual([o.K.tm!]);
    expect(await rolSahipleri(o.db, tm, true)).toEqual(expect.arrayContaining([o.K.tm!, p]));
    expect(await rolSahibiMi(o.db, tm, p)).toBe(true);
    expect(await rolAlicilari(o.db, ['Teknik Müdür'])).toEqual([o.K.tm!]);
  });
  it('önizleme hesabı varken hazırlayan makamın tek gerçek sahibiyse onay üst makama çıkar; kart gerçek kişiye gider', async () => {
    const k = await kartAc(o.db, { tur: 'Deneme Onayı', baslik: 'DNT-20a Deneme', hazirlayan: o.K.om!, zincir: [await rolId(o.db, 'Operasyon Müdürü')] });
    expect(await zincirAdlari(k)).toEqual(['Teknik ve Operasyon Direktörü']);
    const alan = (await o.sup.query(`SELECT kullanici_ref FROM bildirim WHERE is_ref = $1`, [k])).rows.map((r) => r.kullanici_ref as string);
    expect(alan).toEqual([o.K.tod!]);
  });
  it('önizleme hesabı kendi rolüyle girer ve rolünün ekranını görür', async () => {
    const p = await onizleme('Teknik Müdür');
    const roller = (await o.db.query(`SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [p])).rows.map((r) => r.rol_adi);
    expect(roller).toEqual(['Teknik Müdür']);
    const { kullaniciIzinleri } = await import('../src/yetki.js');
    expect(await kullaniciIzinleri(o.db, p)).toContain('dosya.ata.teknik');
  });
});

describe('DNT-20b kendi kendini atama üst makama çıkar', () => {
  it('üst makam zinciri: Operasyon Müdürü ve Teknik Müdür → Teknik ve Operasyon Direktörü; Hukuk, Risk ve Uyum Direktörü → Genel Müdür Yardımcısı', async () => {
    expect(await Promise.all((await atamaUstMakamlari(o.db, 'dosya.ata.operasyon', o.K.om!)).map(ad))).toEqual(['Teknik ve Operasyon Direktörü']);
    expect(await Promise.all((await atamaUstMakamlari(o.db, 'dosya.ata.teknik', o.K.tm!)).map(ad))).toEqual(['Teknik ve Operasyon Direktörü']);
    expect(await atamaUstMakamlari(o.db, 'dosya.ata.operasyon', o.K.ds!)).toEqual([]); // başka biri atanıyorsa üst makam doğmaz
  });
  it('tek Operasyon Müdürü kendini atayamaz; görev Teknik ve Operasyon Direktörüne gider ve atamayı o yapar', async () => {
    const d = await o.dosyaAc();
    const r = await o.ata(d.kimlik, 'om', 'Operasyon Müdürü', 'om'); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Teknik ve Operasyon Direktörü');
    const kart = (await o.sup.query(`SELECT c.durum, r.rol_adi FROM is_karti c JOIN rol r ON r.kimlik = c.sahip_rol_ref WHERE c.tur = 'Dosya Ekibi Ataması' AND c.nesne_kimligi = $1 AND r.rol_adi = 'Teknik ve Operasyon Direktörü'`, [d.kimlik])).rows;
    expect(kart).toEqual([{ durum: 'Bekliyor', rol_adi: 'Teknik ve Operasyon Direktörü' }]);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('tod'))).json().ustAtamaIzinleri).toEqual(expect.arrayContaining(['dosya.ata.operasyon']));
    expect((await o.ata(d.kimlik, 'ds', 'Dosya Sorumlusu', 'tod')).statusCode).toBe(403); // yalnız tek sahibin ataması üst makamda
    const a = await o.ata(d.kimlik, 'om', 'Operasyon Müdürü', 'tod'); expect(a.statusCode, a.body).toBe(200);
    expect((await o.sup.query(`SELECT c.durum FROM is_karti c JOIN rol r ON r.kimlik = c.sahip_rol_ref WHERE c.tur = 'Dosya Ekibi Ataması' AND c.nesne_kimligi = $1 AND r.rol_adi = 'Teknik ve Operasyon Direktörü'`, [d.kimlik])).rows[0].durum).toBe('Tamamlandı');
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Üst Makam Ataması' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(1);
    // Dosya Sorumlusunu Operasyon Müdürü atamaya devam eder.
    expect((await o.ata(d.kimlik, 'ds', 'Dosya Sorumlusu', 'om')).statusCode).toBe(200);
  });
  it('tek Teknik Müdür kendini atayamaz; Teknik ve Operasyon Direktörü atar', async () => {
    const d = await o.dosyaAc();
    const r = await o.ata(d.kimlik, 'tm', 'Teknik Müdür', 'tm'); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Teknik ve Operasyon Direktörü');
    const a = await o.ata(d.kimlik, 'tm', 'Teknik Müdür', 'tod'); expect(a.statusCode, a.body).toBe(200);
  });
  it('Teknik Müdür aynı zamanda Teknik ve Operasyon Direktörüyse atama Genel Müdür Yardımcısına çıkar', async () => {
    const geri = await todAyniKisi();
    try {
      expect(await Promise.all((await atamaUstMakamlari(o.db, 'dosya.ata.teknik', o.K.tm!)).map(ad))).toEqual(['Genel Müdür Yardımcısı']);
      const d = await o.dosyaAc();
      const r = await o.ata(d.kimlik, 'tm', 'Teknik Müdür', 'tm'); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Genel Müdür Yardımcısı');
      expect((await o.ata(d.kimlik, 'tm', 'Teknik Müdür', 'tod')).statusCode).toBe(403);
      const a = await o.ata(d.kimlik, 'tm', 'Teknik Müdür', 'gmy'); expect(a.statusCode, a.body).toBe(200);
    } finally { await geri(); }
  });
  it('Kalite Uzmanını atayan Hukuk, Risk ve Uyum Direktörü kendini atayamaz; atama Genel Müdür Yardımcısına çıkar', async () => {
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı')`, [o.K.ku!]);
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) SELECT $1, kimlik, 'İkiz Görev' FROM rol WHERE rol_adi = 'Kalite Uzmanı' ON CONFLICT DO NOTHING`, [o.K.hru!]);
    try {
      expect(await Promise.all((await atamaUstMakamlari(o.db, 'dosya.ata.kalite', o.K.hru!)).map(ad))).toEqual(['Genel Müdür Yardımcısı']);
      const d = await o.dosyaAc();
      const r = await o.ata(d.kimlik, 'hru', 'Kalite Uzmanı', 'hru'); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Genel Müdür Yardımcısı');
      expect((await o.sup.query(`SELECT 1 FROM is_karti c JOIN rol r ON r.kimlik = c.sahip_rol_ref WHERE c.tur = 'Kalite Uzmanı Ataması' AND c.nesne_kimligi = $1 AND r.rol_adi = 'Genel Müdür Yardımcısı' AND c.durum = 'Bekliyor'`, [d.kimlik])).rowCount).toBe(1);
      const a = await o.ata(d.kimlik, 'hru', 'Kalite Uzmanı', 'gmy'); expect(a.statusCode, a.body).toBe(200);
      expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Kalite Uzmanı Ataması' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rowCount).toBe(0);
    } finally {
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı')`, [o.K.hru!]);
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı')`, [o.K.ku!]);
    }
  });
  it('kimse kendini atayamaz: üst makam bile kendini atayamaz', async () => {
    const d = await o.dosyaAc();
    const r = await o.ata(d.kimlik, 'ds', 'Dosya Sorumlusu', 'ds'); expect([403, 409]).toContain(r.statusCode);
  });
});

describe('DNT-20c mesleki onaylarda hazırlayan tek makam sahibiyse üst makam', () => {
  for (const tur of ['Teknik Rapor', 'Kapsam Cetveli', 'Kalite Planı']) {
    it(`${tur}: Teknik Müdür hazırladıysa Teknik ve Operasyon Direktörü; Teknik Uzman hazırladıysa Teknik Müdür`, async () => {
      const tm = await rolId(o.db, 'Teknik Müdür');
      const k = await kartAc(o.db, { tur, baslik: `${tur} DNT-20c`, hazirlayan: o.K.tm!, zincir: [tm], nesneTuru: tur });
      expect(await zincirAdlari(k)).toEqual(['Teknik ve Operasyon Direktörü']);
      expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Görev Ayrılığı Kademe Atlaması' AND nesne_kimligi = $1`, [k])).rows[0].n).toBe(1);
      expect((await o.karar(k, 'tm', 'Onayla')).statusCode).not.toBe(200);
      const r = await o.karar(k, 'tod', 'Gerekçeyle İade Et', 'Üst makam kararı (deneme)'); expect(r.statusCode, r.body).toBe(200); // karar makamı Direktör
      const k2 = await kartAc(o.db, { tur, baslik: `${tur} DNT-20c TU`, hazirlayan: o.K.tu!, zincir: [tm], nesneTuru: tur });
      expect(await zincirAdlari(k2)).toEqual(['Teknik Müdür']);
    });
  }
  it('Teknik Müdür aynı zamanda Teknik ve Operasyon Direktörüyse Genel Müdür Yardımcısı', async () => {
    const geri = await todAyniKisi();
    try {
      const k = await kartAc(o.db, { tur: 'Teknik Rapor', baslik: 'TR DNT-20c GMY', hazirlayan: o.K.tm!, zincir: [await rolId(o.db, 'Teknik Müdür')], nesneTuru: 'Teknik Rapor' });
      expect(await zincirAdlari(k)).toEqual(['Genel Müdür Yardımcısı']);
    } finally { await geri(); }
  });
  it('süre aşımıyla üst kademeye geçmez ve kademe atlanmaz (YG-171, YG-172 korunur)', async () => {
    const k = await kartAc(o.db, { tur: 'Kalite Planı', baslik: 'KP süre', hazirlayan: o.K.tu!, zincir: [await rolId(o.db, 'Teknik Müdür')], nesneTuru: 'Kalite Planı' });
    await o.sup.query(`UPDATE is_karti SET kademe_zamani = now() - interval '30 days' WHERE kimlik = $1`, [k]);
    await onaySureIsle(o.db);
    const c = (await o.sup.query(`SELECT kademe, durum, cardinality(zincir) n FROM is_karti WHERE kimlik = $1`, [k])).rows[0];
    expect(c).toEqual({ kademe: 0, durum: 'Bekliyor', n: 1 });
    expect((await o.karar(k, 'tod', 'Kademe Atla', 'Atla')).statusCode).toBe(403);
  });
});

describe('DNT-20d test kararı üç ayrı kişi; Teknik Müdür hazırlayan veya kontrol edense üst makam', () => {
  const testAc = async (dosya: string, hazirlayan: string, kontrol: string | null) => (await o.sup.query(`INSERT INTO test_kaydi (test_no, dosya_ref, test_grubu, amac_kapsam, yontem, kabul_olcutu, durdurma_kosulu, cihazlar, durum, hazirlayan_ref, kontrol_eden_ref, sonuc)
    VALUES ($1, $2, 'Makine ve Tahrik', 'A', 'Y', '10 bar', 'D', '{}', 'Kararda', $3, $4, 'Başarılı') RETURNING kimlik`, [`TS-${Math.random()}`, dosya, hazirlayan, kontrol])).rows[0].kimlik as string;
  it('olağan durumda kararı Teknik Müdür verir', async () => {
    const t = { hazirlayan_ref: o.K.tu!, kontrol_eden_ref: o.K.ku! };
    expect(await ad(await testKararMakami(o.db, t))).toBe('Teknik Müdür');
    expect((await testKararVerir(o.db, o.K.tm!, t)).verir).toBe(true);
    expect((await testKararVerir(o.db, o.K.tod!, t)).verir).toBe(false);
  });
  it('Teknik Müdür kontrol ettiyse karar Teknik ve Operasyon Direktörüne çıkar; üç ayrı kişi korunur', async () => {
    const d = await o.dosyaAc(); const id = await testAc(d.kimlik, o.K.tu!, o.K.tm!);
    const r = await o.ist('POST', `/api/test/${id}/karar`, await o.gir('tm'), {}); expect(r.statusCode).toBe(403); expect(r.json().hata).toContain('ayrı kişi');
    expect(await ad(await testKararMakami(o.db, { hazirlayan_ref: o.K.tu!, kontrol_eden_ref: o.K.tm! }))).toBe('Teknik ve Operasyon Direktörü');
    const g = await o.ist('GET', `/api/dosya/${d.kimlik}/kalite`, await o.gir('tod'));
    expect(g.statusCode, g.body).toBe(200); expect(g.json().testler.find((x: { kimlik: string }) => x.kimlik === id)?.karar_verir).toBe(true);
    const k = await o.ist('POST', `/api/test/${id}/karar`, await o.gir('tod'), {}); expect(k.statusCode, k.body).toBe(200);
    expect((await o.sup.query(`SELECT karar_veren_ref FROM test_kaydi WHERE kimlik = $1`, [id])).rows[0].karar_veren_ref).toBe(o.K.tod!);
  });
  it('Teknik Müdür hazırladıysa karar Teknik ve Operasyon Direktöründe; o da aynı kişiyse Genel Müdür Yardımcısında', async () => {
    const d = await o.dosyaAc(); const id = await testAc(d.kimlik, o.K.tm!, o.K.tu!);
    expect((await testKararVerir(o.db, o.K.yz!, { hazirlayan_ref: o.K.tm!, kontrol_eden_ref: o.K.tu! })).verir).toBe(false); // Teknik Uzman karar vermez
    const geri = await todAyniKisi();
    try {
      expect(await ad(await testKararMakami(o.db, { hazirlayan_ref: o.K.tm!, kontrol_eden_ref: o.K.tu! }))).toBe('Genel Müdür Yardımcısı');
      expect((await testKararVerir(o.db, o.K.tod!, { hazirlayan_ref: o.K.tm!, kontrol_eden_ref: o.K.tu! })).verir).toBe(false); // rolü kapandı
      expect((await o.ist('POST', `/api/test/${id}/karar`, await o.gir('tm'), {})).statusCode).toBe(403); // hazırlayan karar vermez
      const k = await o.ist('POST', `/api/test/${id}/karar`, await o.gir('gmy'), {}); expect(k.statusCode, k.body).toBe(200);
    } finally { await geri(); }
  });
});

describe('DNT-20e role düşen tek kişilik iş belirli sırayla seçilir', () => {
  it('Asıl sahip, sonra vekil, sonra ikiz görev; önizleme hesabı hiç seçilmez', async () => {
    const om = await rolId(o.db, 'Operasyon Müdürü');
    await o.sup.query(`UPDATE rol_atamasi SET atama_turu = 'Asıl' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.om!, om]);
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) VALUES ($1, $2, 'İkiz Görev') ON CONFLICT DO NOTHING`, [o.K.ds!, om]);
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu, baslangic_tarihi) VALUES ($1, $2, 'Geçici Vekil', current_date - 1) ON CONFLICT DO NOTHING`, [o.K.yz!, om]);
    try {
      for (let i = 0; i < 3; i++) expect(await rolBirSahibi(o.db, om)).toBe(o.K.om!);
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.om!, om]);
      expect(await rolBirSahibi(o.db, om)).toBe(o.K.yz!); // vekil
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.yz!, om]);
      expect(await rolBirSahibi(o.db, om)).toBe(o.K.ds!); // ikiz görev; önizleme hesabı değil
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.ds!, om]);
      expect(await rolBirSahibi(o.db, om)).toBeNull(); // yalnız önizleme hesabı kaldı
    } finally {
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.om!, om]);
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = ANY($1) AND rol_ref = $2`, [[o.K.ds!, o.K.yz!], om]);
    }
  });
  it('görev ayrılığı zinciri önizleme hesabını makamda saymaz (zinciriDuzelt)', async () => {
    expect(await Promise.all((await zinciriDuzelt(o.db, [await rolId(o.db, 'Teknik Müdür')], o.K.tm!)).map(ad))).toEqual(['Teknik ve Operasyon Direktörü']);
  });
});

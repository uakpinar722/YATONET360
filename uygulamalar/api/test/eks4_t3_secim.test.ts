import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';
import { vergiNoGecerli } from '../src/yat.js';

/**
 * EKS4-T3 (CEO 20.12.2026): sistem kodu yazdırılan alanlar seçim kutusuna çevrildi. Seçim kutusunu dolduran yalnız okuma uçları formun kayıt ucuyla
 * aynı yetki denetimini uygular: izinli rol listeyi alır, diğer roller 404 alır. Kayıt uçları değişmedi.
 */
const KADRO = { tid: 'Ticari İşler Direktörü', bim: 'Bilgi İşlem Uzmanı', ds: 'Dosya Sorumlusu', ru: 'Risk Uzmanı', ik: 'İnsan Kaynakları Uzmanı', mpm: 'Müşteri ve Paydaş Gelişim Uzmanı', opm: 'Operasyon Müdürü', hud: 'Hukuk, Risk ve Uyum Direktörü', pym: 'Paydaş Yönetimi Uzmanı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_eks4t3', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

type P = { kimlik: string; ad_soyad: string; roller: string[] };

describe('EKS4-T3 seçim kutusu uçları', () => {
  it('ücret bandı yetkisi: personel listesini yalnız Ticari İşler Direktörü alır; ad soyad ve etkin rollerle', async () => {
    const r = await o.ist('GET', '/api/ucret-bandi/personel', await o.gir('tid')); expect(r.statusCode, r.body).toBe(200);
    const ds = (r.json() as P[]).find((x) => x.kimlik === o.K.ds); expect(ds?.ad_soyad).toContain('Dosya Sorumlusu'); expect(ds?.roller).toEqual(['Dosya Sorumlusu']);
    for (const k of ['bim', 'ds', 'ik']) expect((await o.ist('GET', '/api/ucret-bandi/personel', await o.gir(k))).statusCode).toBe(404);
  });

  it('kesinti referans sorumlusu: listeyi kesintiyi yöneten roller alır, diğerleri alamaz; seçilen kimlikle referans üretilir', async () => {
    const bim = await o.gir('bim');
    for (const k of ['bim', 'tid']) expect((await o.ist('GET', '/api/kesinti/personel', await o.gir(k))).statusCode).toBe(200);
    for (const k of ['ds', 'ru']) expect((await o.ist('GET', '/api/kesinti/personel', await o.gir(k))).statusCode).toBe(404);
    const l = (await o.ist('GET', '/api/kesinti/personel', bim)).json() as P[];
    const k = (await o.ist('POST', '/api/kesinti', bim, { tur: 'Kesinti', neden: 'Deneme', kapsam: 'Tümü' })).json().kimlik as string;
    const r = await o.ist('POST', `/api/kesinti/${k}/referans`, bim, { sorumlu: l.find((x) => x.kimlik === o.K.ds)!.kimlik, adet: 1 }); expect(r.statusCode, r.body).toBe(200);
  });

  it('güvenlik tedbiri hedef kullanıcısı: yalnız tedbir kararı veren rol arar; kendi hesabı listelenmez; ad soyadla süzülür', async () => {
    const tid = await o.gir('tid');
    const r = await o.ist('GET', '/api/guvenlik/hedef-kullanicilar?q=Dosya', tid); expect(r.statusCode, r.body).toBe(200);
    const l = r.json() as P[]; expect(l.map((x) => x.kimlik)).toContain(o.K.ds); expect(l.every((x) => x.ad_soyad.includes('Dosya'))).toBe(true);
    expect(((await o.ist('GET', '/api/guvenlik/hedef-kullanicilar', tid)).json() as P[]).map((x) => x.kimlik)).not.toContain(o.K.tid);
    for (const k of ['bim', 'ds']) expect((await o.ist('GET', '/api/guvenlik/hedef-kullanicilar', await o.gir(k))).statusCode).toBe(404);
  });

  it('sürüm ve dış erişim: bağlı kayıt ve değişiklik bileti seçenekleri yalnız BT rollerine; kayıt no ve özetle', async () => {
    await o.sup.query(`INSERT INTO degisiklik_bileti (bilet_no, konu, gerekce, hazirlayan_ref) VALUES ('DB-EKS4','Seçim kutusu','Gerekçe',$1)`, [o.K.bim]);
    const r = await o.ist('GET', '/api/surum-hizmet/secenekler', await o.gir('bim')); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().biletler).toEqual(expect.arrayContaining([expect.objectContaining({ no: 'DB-EKS4', ozet: 'Seçim kutusu', durum: 'Onayda' })]));
    expect(Array.isArray(r.json().problemler) && Array.isArray(r.json().olaylar)).toBe(true);
    expect((await o.ist('GET', '/api/surum-hizmet/secenekler', await o.gir('tid'))).statusCode).toBe(200);
    for (const k of ['ds', 'ru']) expect((await o.ist('GET', '/api/surum-hizmet/secenekler', await o.gir(k))).statusCode).toBe(404);
  });

  it('eğitim kaydı (Risk Uzmanı): personel listesi rollerle gelir; İnsan Kaynakları Uzmanına liste gelmez', async () => {
    const r = await o.ist('GET', '/api/isg/kayitlar', await o.gir('ru')); expect(r.statusCode, r.body).toBe(200);
    expect((r.json().personel as P[]).find((x) => x.kimlik === o.K.ik)?.roller).toEqual(['İnsan Kaynakları Uzmanı']);
    expect((await o.ist('GET', '/api/isg/kayitlar', await o.gir('ik'))).json().personel).toEqual([]);
    expect((await o.ist('GET', '/api/isg/kayitlar', await o.gir('ds'))).statusCode).toBe(404);
  });
});

/**
 * EKS4-T3 tercihleri (CEO 21.12.2026): TN1 Taraf No yerine müşteri kaydı seçimi, DN1 birleştirmede ana dosya seçimi, RL1 rol onay kutuları.
 * Her arama ucu formun kayıt ucuyla aynı yetki denetimini uygular; izinli rol yalnız kayıt ucunun kabul edeceği kayıtları alır, diğer roller 404 alır.
 */
type T = { taraf_no: string; unvan_ad_soyad: string; musteri_turu: string | null; pasif: boolean };
describe('EKS4-T3 tercihleri: taraf, ana dosya ve rol seçimi', () => {
  let k1 = ''; let b1 = ''; let n = 0;
  const taraf = async (no: string, ad: string, tur: string, ek = '') => (await o.sup.query(`INSERT INTO taraf (taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, vergi_no, taraf_rolleri, olusturan_ref${ek ? ', durum' : ''}) VALUES ($1,'Tüzel kişi',$2,$3,$4,'{Yat Sahibi}',$5${ek ? ', $6' : ''}) RETURNING kimlik`, [no, tur, ad, [...'0123456789'].map((c) => `80000000${++n}`.slice(-9) + c).find(vergiNoGecerli), o.K.ds, ...(ek ? [ek] : [])])).rows[0].kimlik as string;
  const nolar = (r: { json: () => unknown }) => (r.json() as T[]).map((x) => x.taraf_no);
  beforeAll(async () => {
    k1 = await taraf('TR-EKS-K1', 'Eks Kurum Alfa', 'Kurumsal Müşteri');
    const k2 = await taraf('TR-EKS-K2', 'Eks Kurum Beta', 'Kurumsal Müşteri');
    await o.sup.query(`INSERT INTO kurumsal_kurum (taraf_ref, unvan, ek2_onay_siniri, kaydeden_ref) VALUES ($1,'Eks Kurum Beta',100,$2)`, [k2, o.K.ds]);
    b1 = await taraf('TR-EKS-B1', 'Eks Bireysel Gama', 'Bireysel Müşteri');
    await taraf('TR-EKS-P1', 'Eks Pasif Delta', 'Bireysel Müşteri', 'Pasif');
  });

  it('TN1 kurumsal müşteri (talep kararı ve kurum tanımı): yalnız Müşteri ve Paydaş Gelişim Uzmanı; yalnız kurumu tanımlanmamış kurumsal müşteri; kimlik numarası dönmez', async () => {
    const mpm = await o.gir('mpm');
    for (const u of ['/api/kurum-talebi/taraf/ara', '/api/kurumsal-kurum/ara']) {
      const r = await o.ist('GET', `${u}?q=Eks`, mpm); expect(r.statusCode, r.body).toBe(200);
      expect(nolar(r)).toEqual(['TR-EKS-K1']);
      expect(Object.keys((r.json() as T[])[0]!).sort()).toEqual(['musteri_turu', 'pasif', 'taraf_no', 'unvan_ad_soyad']);
      expect(nolar(await o.ist('GET', `${u}?q=${(await o.sup.query(`SELECT vergi_no FROM taraf WHERE kimlik = $1`, [k1])).rows[0].vergi_no}`, mpm))).toEqual(['TR-EKS-K1']);
      for (const k of ['tid', 'ds', 'hud']) expect((await o.ist('GET', `${u}?q=Eks`, await o.gir(k))).statusCode).toBe(404);
    }
  });

  it('TN1 tarama ve risk olayı, KDV istisna yazısı, firma sicili: her biri kendi kayıt ucunun rolleriyle; seçilen taraf no kayıt ucunca kabul edilir', async () => {
    for (const k of ['hud', 'tid']) expect(nolar(await o.ist('GET', '/api/taraf-risk-olayi/ara?q=Eks', await o.gir(k)))).toContain('TR-EKS-B1');
    for (const k of ['ds', 'mpm']) expect((await o.ist('GET', '/api/taraf-risk-olayi/ara?q=Eks', await o.gir(k))).statusCode).toBe(404);
    const hud = await o.gir('hud'); const no = nolar(await o.ist('GET', '/api/taraf-risk-olayi/ara?q=Gama', hud))[0]!;
    expect((await o.ist('POST', '/api/taraf-tarama', hud, { tarafNo: no, sonuc: 'Temiz' })).statusCode).toBe(200);
    expect(nolar(await o.ist('GET', '/api/taraf-kdv-istisna/ara?q=Eks', await o.gir('tid')))).toContain('TR-EKS-K1');
    for (const k of ['hud', 'ds']) expect((await o.ist('GET', '/api/taraf-kdv-istisna/ara?q=Eks', await o.gir(k))).statusCode).toBe(404);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-EKS4T3','Eks Firma','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const pym = await o.gir('pym'); const r = await o.ist('GET', `/api/firma/${f}/cikar-taraf/ara?q=Eks`, pym); expect(r.statusCode, r.body).toBe(200); expect(nolar(r)).toContain('TR-EKS-P1');
    for (const k of ['tid', 'ds']) expect((await o.ist('GET', `/api/firma/${f}/cikar-taraf/ara?q=Eks`, await o.gir(k))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/firma/x/cikar-taraf/ara', pym)).statusCode).toBe(404);
  });

  it('TN1 yat maliki ve sahip devri: dosyaya erişen LGM personeli; sahip devrinde yalnız aktif taraf, mevcut sahip hariç; yetkisize 404', async () => {
    const d = await o.dosyaAc(); const opm = await o.gir('opm');
    const r = await o.ist('GET', `/api/dosya/${d.kimlik}/malik/taraf/ara?q=Gama`, opm); expect(r.statusCode, r.body).toBe(200); expect(nolar(r)).toEqual(['TR-EKS-B1']);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/malik`, opm, { ad: 'Malik', tarafNo: nolar(r)[0] })).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/malik/taraf/ara?q=Gama`, await o.gir('bim'))).statusCode).toBe(404);
    const yat = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref as string;
    await o.sup.query(`UPDATE yat SET yat_sahibi_ref = $2 WHERE kimlik = $1`, [yat, b1]);
    const s = await o.ist('GET', `/api/yat/${yat}/sahip-devri/taraf/ara?q=Eks`, opm); expect(s.statusCode, s.body).toBe(200);
    expect(nolar(s)).toContain('TR-EKS-K1'); expect(nolar(s)).not.toContain('TR-EKS-B1'); expect(nolar(s)).not.toContain('TR-EKS-P1');
    expect((await o.ist('POST', `/api/yat/${yat}/sahip-devri`, opm, { tarafNo: 'TR-EKS-K1', devirTarihi: '2026-01-02', dayanak: 'Satış sözleşmesi' })).statusCode).toBe(200);
    for (const k of ['bim', 'tid']) expect((await o.ist('GET', `/api/yat/${yat}/sahip-devri/taraf/ara`, await o.gir(k))).statusCode).toBe(404);
  });

  it('DN1 ana dosya: yalnız birleştirme yetkisi olan; liste görebildiği açık dosyalar, kendisi, kapalı ve görmediği kritik dosya hariç; seçilen dosya no ile birleşir', async () => {
    const [a, b, c, k] = [await o.dosyaAc(), await o.dosyaAc(), await o.dosyaAc(), await o.dosyaAc()]; const opm = await o.gir('opm');
    await o.sup.query(`UPDATE dosya SET erisim_seviyesi = 'Kritik (erişim grubu)' WHERE kimlik = $1`, [c.kimlik]);
    await o.sup.query(`UPDATE dosya SET statu = 'Kapalı', kapanma_nedeni = 'İptal' WHERE kimlik = $1`, [k.kimlik]);
    const r = await o.ist('GET', `/api/dosya/${b.kimlik}/birlestir/ara`, opm); expect(r.statusCode, r.body).toBe(200);
    const l = (r.json() as { dosya_no: string; yat_adi: string }[]).map((x) => x.dosya_no);
    expect(l).toContain(a.dosyaNo); for (const x of [b, c, k]) expect(l).not.toContain(x.dosyaNo);
    expect(((await o.ist('GET', `/api/dosya/${b.kimlik}/birlestir/ara?q=${encodeURIComponent(a.dosyaNo)}`, opm)).json() as { dosya_no: string }[]).map((x) => x.dosya_no)).toEqual([a.dosyaNo]);
    for (const x of ['ds', 'tid', 'bim']) expect((await o.ist('GET', `/api/dosya/${b.kimlik}/birlestir/ara`, await o.gir(x))).statusCode).toBe(404);
    // DNT-169: listede olmayan (görmediği kritik) dosyaya kimlikle ya da dosya numarasıyla birleştirme yapılamaz
    for (const g of [{ ana: c.kimlik }, { anaNo: c.dosyaNo }]) expect((await o.ist('POST', `/api/dosya/${b.kimlik}/birlestir`, opm, { ...g, gerekce: 'Aynı olay' })).statusCode).toBe(404);
    expect((await o.sup.query(`SELECT birlestirilen_ana_dosya_ref FROM dosya WHERE kimlik = $1`, [b.kimlik])).rows[0].birlestirilen_ana_dosya_ref).toBeNull();
    expect((await o.ist('POST', `/api/dosya/${b.kimlik}/birlestir`, opm, { anaNo: a.dosyaNo, gerekce: 'Aynı olay' })).json().anaNo).toBe(a.dosyaNo);
    expect((await o.ist('GET', `/api/dosya/${b.kimlik}/birlestir/ara`, opm)).json()).toEqual([]);
  });

  it('RL1 rol onay kutuları: rol listesi yalnız kaydedebilen rollere; virgül içeren rol adı dizi olarak kaydedilir', async () => {
    const ak = (await o.ist('GET', '/api/akademi', await o.gir('ik'))).json(); expect(ak.roller).toContain('Hukuk, Risk ve Uyum Direktörü');
    expect((await o.ist('GET', '/api/akademi', await o.gir('ds'))).json().roller).toEqual([]);
    for (const k of ['ik', 'ru']) expect((await o.ist('GET', '/api/ik/egitim-plani', await o.gir(k))).json().roller).toContain('Hukuk, Risk ve Uyum Direktörü');
    const ik = await o.gir('ik');
    expect((await o.ist('POST', '/api/ik/egitim-plani', ik, { yil: 2027, ad: 'Eks Eğitimi', roller: ['Hukuk, Risk ve Uyum Direktörü', 'Dosya Sorumlusu'], ay: 3 })).statusCode).toBe(200);
    expect(((await o.ist('GET', '/api/ik/egitim-plani?yil=2027', ik)).json().planlar as { egitim_adi: string; hedef_roller: string[] }[]).find((x) => x.egitim_adi === 'Eks Eğitimi')?.hedef_roller).toEqual(['Hukuk, Risk ve Uyum Direktörü', 'Dosya Sorumlusu']);
    expect((await o.ist('POST', '/api/akademi/ders', ik, { ad: 'Eks Dersi', tur: 'Seçimli', icerik: 'İçerik', roller: ['Hukuk, Risk ve Uyum Direktörü'] })).statusCode).toBe(200);
  });
});

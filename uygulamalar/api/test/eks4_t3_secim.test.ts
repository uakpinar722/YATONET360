import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * EKS4-T3 (CEO 20.12.2026): sistem kodu yazdırılan alanlar seçim kutusuna çevrildi. Seçim kutusunu dolduran yalnız okuma uçları formun kayıt ucuyla
 * aynı yetki denetimini uygular: izinli rol listeyi alır, diğer roller 404 alır. Kayıt uçları değişmedi.
 */
const KADRO = { tid: 'Ticari İşler Direktörü', bim: 'Bilgi İşlem Uzmanı', ds: 'Dosya Sorumlusu', ru: 'Risk Uzmanı', ik: 'İnsan Kaynakları Uzmanı' };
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

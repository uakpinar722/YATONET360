import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * YG-3045 (ORG R01 e-posta, CEO 19.12.2026): numaralı kurumsal e-posta hesabı (lgm1@ …), ad.soyad@ takma adı ve görünen ad; hesap–kişi atama geçmişi
 * başlangıç ve bitişiyle tutulur; devirden önce kutu arşivlenip boşaltılır (teyit zorunlu); kişi kartında iş e-postası, kişisel e-postadan ayrı görünür.
 */
const KADRO = { biu: 'Bilgi İşlem Uzmanı', tid: 'Ticari İşler Direktörü', iks: 'İnsan Kaynakları Uzmanı', ds: 'Dosya Sorumlusu', ds2: 'Dosya Sorumlusu' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_ik_eposta', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('YG-3045: numaralı e-posta hesabı ve atama geçmişi', () => {
  it('Bilgi İşlem Uzmanı atar; Direktör görür, atayamaz; diğer roller göremez', async () => {
    const biu = await o.gir('biu'); const U = '/api/eposta-hesabi';
    expect((await o.ist('GET', U, await o.gir('ds'))).statusCode).toBe(404);
    const t = await o.ist('GET', U, await o.gir('tid')); expect(t.statusCode).toBe(200); expect(t.json()).toMatchObject({ yonetir: false, personeller: [] });
    const g = { hesap: 'lgm1@limitglobalmarine.com', personel: o.K.ds, takmaAd: 'ad.soyad@limitglobalmarine.com', gorunenAd: 'Ad Soyad' };
    expect((await o.ist('POST', U, await o.gir('tid'), g)).statusCode).toBe(403);
    expect((await o.ist('POST', U, biu, { ...g, hesap: 'ad.soyad@limitglobalmarine.com' })).json().hata).toContain('numaralı');
    expect((await o.ist('POST', U, biu, { ...g, takmaAd: 'lgm9@limitglobalmarine.com' })).statusCode).toBe(400);
    expect((await o.ist('POST', U, biu, { ...g, gorunenAd: ' ' })).statusCode).toBe(400);
    const r = await o.ist('POST', U, biu, { ...g, baslangic: '2026-01-05' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', U, biu, { ...g, personel: o.K.ds2, takmaAd: 'baska.kisi@limitglobalmarine.com' })).json().hata).toContain('kullanımdadır');
    expect((await o.ist('POST', U, biu, { ...g, hesap: 'lgm2@limitglobalmarine.com', takmaAd: 'yeni.ad@limitglobalmarine.com' })).json().hata).toContain('her personel bir');
    const v = (await o.ist('GET', U, biu)).json();
    expect(v.aktif).toHaveLength(1); expect(v.aktif[0]).toMatchObject({ hesap: 'lgm1@limitglobalmarine.com', takma_ad: 'ad.soyad@limitglobalmarine.com', durum: 'Aktif', bitis: null });
    expect(v.personeller.some((x: { kimlik: string }) => x.kimlik === o.K.ds)).toBe(false);
    // Kişi kartında iş e-postası (takma ad) ve kişisel e-posta ayrı
    const p = (await o.ist('GET', '/api/ik/personel', await o.gir('iks'))).json().find((x: { kimlik: string }) => x.kimlik === o.K.ds);
    expect(p.is_eposta).toBe('ad.soyad@limitglobalmarine.com'); expect(p.kisisel_eposta).toMatch(/@deneme\.yatonet\.local$/);
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'E-posta Hesabı Atandı' AND nesne_kimligi = $1`, [r.json().kimlik])).rowCount).toBe(1);
  });
  it('devir arşiv teyidi ister; hesap yeni kişiye geçer; bir tarihteki kaydı kişiye bağlanır', async () => {
    const biu = await o.gir('biu'); const U = '/api/eposta-hesabi';
    const a = (await o.ist('GET', U, biu)).json().aktif[0].kimlik as string;
    expect((await o.ist('POST', `${U}/${a}/sonlandir`, biu, {})).json().hata).toContain('arşivlenip boşaltıldığını');
    expect((await o.ist('POST', `${U}/${a}/sonlandir`, await o.gir('tid'), { arsivTeyidi: true })).statusCode).toBe(403);
    expect((await o.ist('POST', `${U}/${a}/sonlandir`, biu, { arsivTeyidi: true, bitis: '2025-12-31' })).statusCode).toBe(400);
    expect((await o.ist('POST', `${U}/${a}/sonlandir`, biu, { arsivTeyidi: true, bitis: '2026-06-30' })).statusCode).toBe(200);
    const g = { hesap: 'LGM1@limitglobalmarine.com', personel: o.K.ds2, takmaAd: 'yeni.kisi@limitglobalmarine.com', gorunenAd: 'Yeni Kişi' };
    expect((await o.ist('POST', U, biu, { ...g, baslangic: '2026-06-30' })).json().hata).toContain('önceki atamasının bitişinden sonra');
    expect((await o.ist('POST', U, biu, { ...g, baslangic: '2026-07-01' })).statusCode).toBe(200);
    const kim = async (tarih: string) => ((await o.ist('GET', `${U}/kim?hesap=lgm1@limitglobalmarine.com&tarih=${tarih}`, await o.gir('tid'))).json() as { ad_soyad: string; takma_ad: string }[]).map((x) => x.takma_ad);
    expect(await kim('2026-03-01')).toEqual(['ad.soyad@limitglobalmarine.com']);
    expect(await kim('2026-07-15')).toEqual(['yeni.kisi@limitglobalmarine.com']);
    expect(await kim('2025-12-01')).toEqual([]);
    const gecmis = (await o.ist('GET', U, biu)).json().gecmis;
    expect(gecmis).toHaveLength(1); expect(gecmis[0]).toMatchObject({ durum: 'Sona Erdi', baslangic: '2026-01-05', bitis: '2026-06-30' });
    expect((await o.sup.query(`SELECT arsiv_teyidi_zamani IS NOT NULL t, bitiren_ref FROM eposta_hesap_atamasi WHERE kimlik = $1`, [a])).rows[0]).toEqual({ t: true, bitiren_ref: o.K.biu });
    await expect(o.sup.query(`UPDATE eposta_hesap_atamasi SET durum = 'Sona Erdi', bitis = current_date WHERE durum = 'Aktif'`)).rejects.toThrow(); // arşiv teyidi olmadan sona eremez
  });
});

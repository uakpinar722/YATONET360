// UYM-2 (K40, CEO 02.01.2027, karar 121): önceden açılmış MUM-011 (KDV/tevkifat) görevleri, faturası kaydedilmişse aynı kuralla kapanır (silinmez, iz yazılır);
// faturası kaydedilmemiş görev ve başka türdeki uyum görevleri açık kalır; ikinci çalışmada 0. Yeni faturada akış hasar_kilavuzu_e2e H18'de sınanır.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k40_uym2', { ds: 'Dosya Sorumlusu', mf: 'Muhasebe ve Finans Uzmanı' }); });
afterAll(async () => { await o?.kapat(); });

describe('UYM-2 mevcut MUM-011 görevleri', () => {
  it('faturası kaydedilmiş görev kapanır, kartı Tamamlandı olur; diğerleri açık kalır', async () => {
    const d = await o.dosyaAc(); const { kartAc } = await import('../src/is_motoru.js');
    const tk = (await o.sup.query(`INSERT INTO teklif (teklif_no, dosya_ref, teklif_turu, teklif_muhatabi, statu, hazirlayan_ref) VALUES ($1, $2, 'Ana Teklif', 'Yat Sahibi', 'Karar', $3) RETURNING kimlik`, [`${d.dosyaNo}-TK99`, d.kimlik, o.K.mf]).catch(() => ({ rows: [{ kimlik: null }] }))).rows[0].kimlik;
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_no, fatura_tarihi, kur, kur_tarihi, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',1000,0,1000,'Faturalandı','GIB-K40-UYM2','2027-01-02',40.5,'2027-01-01','2027-02-01',$4)`, [`${d.dosyaNo}-PF99`, d.kimlik, tk, o.K.mf]);
    const gorev = async (nesne: string, mum: string | null) => (await o.sup.query(`INSERT INTO uyum_gorevi (mum_no, ad, nesne_turu, nesne, son_tarih, sorumlu_rol, dogrulayan_rol, gerekli_kanit) VALUES ($1, 'Hizmet tesliminde KDV hesaplanması', 'Fatura No', $2, current_date + 30, 'Muhasebe ve Finans Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', 'Fatura') RETURNING kimlik`, [mum, nesne])).rows[0].kimlik as string;
    const u1 = await gorev('GIB-K40-UYM2', 'MUM-011'); const u2 = await gorev('GIB-K40-YOK', 'MUM-011'); const u3 = await gorev('GIB-K40-UYM2', null);
    const kart = async (u: string) => kartAc(o.db, { tur: 'Uyum Görevi', kategori: 'islem', baslik: 'Uyum Görevi · Hizmet tesliminde KDV hesaplanması', sahipKullanici: o.K.mf, nesneTuru: 'Uyum Görevi', nesneKimligi: u });
    const k1 = await kart(u1); const k2 = await kart(u2); const k3 = await kart(u3);
    const { uyumKdvGorevleriniKapat } = await import('../src/uyum.js');
    expect(await uyumKdvGorevleriniKapat(o.db)).toBe(1);
    const dr = async (t: string, k: string) => (await o.sup.query(`SELECT durum FROM ${t} WHERE kimlik = $1`, [k])).rows[0].durum;
    expect([await dr('uyum_gorevi', u1), await dr('is_karti', k1)]).toEqual(['Kapalı', 'Tamamlandı']);
    expect([await dr('uyum_gorevi', u2), await dr('is_karti', k2)]).toEqual(['Açık', 'Bekliyor']);
    expect([await dr('uyum_gorevi', u3), await dr('is_karti', k3)]).toEqual(['Açık', 'Bekliyor']);
    expect((await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Uyum Görevi Kapandı'`, [u1])).rows[0].gerekce).toContain('UYM-2');
    expect(await uyumKdvGorevleriniKapat(o.db)).toBe(0);
  });
});

// UYM-1 (CEO 02.01.2027, karar 118): önceden açılmış "Uyum Görevi · Fatura, e-Fatura/e-Arşiv…" kartları silinmeden "Fatura ve Tahsilat kartıyla birleştirildi" notuyla kapanır;
// uyum görevi kaydı açık kalır. Yeni teslimde ayrı kart açılmaz (hasar_kilavuzu_e2e H18). Demo veritabanına elle yazılmaz: zamanlanmış iş (uyumIsle) bunu yapar.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k39_uym1', { ds: 'Dosya Sorumlusu', mf: 'Muhasebe ve Finans Uzmanı' }); });
afterAll(async () => { await o?.kapat(); });

describe('UYM-1 mevcut Uyum Görevi · Fatura kartları', () => {
  it('senkron iş kartı Yerine Geçti ile kapatır, iz yazar; uyum görevi açık kalır; ikinci çalışmada 0; diğer uyum kartlarına dokunmaz', async () => {
    const d = await o.dosyaAc();
    const { kartAc } = await import('../src/is_motoru.js');
    const u = (await o.sup.query(`INSERT INTO uyum_gorevi (mum_no, ad, nesne_turu, nesne, son_tarih, sorumlu_rol, dogrulayan_rol, gerekli_kanit) VALUES ('MUM-009', 'Fatura, e-Fatura/e-Arşiv düzenlenmesi ve süresi', 'Dosya', $1, current_date + 7, 'Muhasebe ve Finans Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', 'e-Fatura/e-Arşiv kaydı') RETURNING kimlik`, [d.kimlik])).rows[0].kimlik as string;
    const k = await kartAc(o.db, { tur: 'Uyum Görevi', kategori: 'islem', baslik: `Uyum Görevi · Fatura, e-Fatura/e-Arşiv düzenlenmesi ve süresi (${d.dosyaNo})`, sahipKullanici: o.K.mf, nesneTuru: 'Uyum Görevi', nesneKimligi: u });
    const v = (await o.sup.query(`INSERT INTO uyum_gorevi (mum_no, ad, nesne_turu, nesne, son_tarih, sorumlu_rol, dogrulayan_rol, gerekli_kanit) VALUES (NULL, 'Aylık muhtasar beyanname', 'Takvim', '2099-01', current_date + 7, 'Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', 'Beyanname') RETURNING kimlik`)).rows[0].kimlik as string;
    const k2 = await kartAc(o.db, { tur: 'Uyum Görevi', kategori: 'islem', baslik: 'Uyum Görevi · Aylık muhtasar beyanname', sahipKullanici: o.K.mf, nesneTuru: 'Uyum Görevi', nesneKimligi: v });
    const { uyumFaturaKartlariniBirlestir } = await import('../src/uyum.js');
    expect(await uyumFaturaKartlariniBirlestir(o.db)).toBe(1);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k])).rows[0].durum).toBe('Yerine Geçti');
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k2])).rows[0].durum).toBe('Bekliyor');
    expect((await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Kart Birleştirildi'`, [k])).rows[0].gerekce).toContain('Fatura ve Tahsilat kartıyla birleştirildi');
    expect((await o.sup.query(`SELECT durum FROM uyum_gorevi WHERE kimlik = $1`, [u])).rows[0].durum).toBe('Açık');
    expect(await uyumFaturaKartlariniBirlestir(o.db)).toBe(0);
  });
});

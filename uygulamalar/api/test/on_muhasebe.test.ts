import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Yöneticisi', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür', mfm: 'Muhasebe ve Finans Müdürü', mfmy: 'Muhasebe ve Finans Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test131', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('Ön muhasebe aylık mutabakat (YG-917)', () => {
  it('banka ve cari hesapta ay sonu bakiyesi mutabakata gelir; fark sınıflandırılmadan kaydedilmez; yetkisiz rol ve açık ay reddedilir; karnede ölçülür', async () => {
    await o.sup.query(`INSERT INTO hesap_hareketi (hesap_turu, hesap_adi, tarih, yon, tutar_eur, aciklama, giren_ref, cari_turu, cari_ref) VALUES
      ('Banka', 'Banka EUR', '2026-10-05', 'Giriş', 1000, 'Tahsilat', $1, 'Sigorta Şirketi', 'TSB-T1'), ('Banka', 'Banka EUR', '2026-10-20', 'Çıkış', 200, 'Ödeme', $1, NULL, NULL), ('Kasa', 'Kasa', '2026-11-03', 'Giriş', 50, 'Sonraki ay', $1, NULL, NULL)`, [o.K.mfm]);
    const mfm = await o.gir('mfm');
    expect((await o.ist('GET', '/api/on-muhasebe/mutabakat?donem=2026-10', await o.gir('ds'))).statusCode).toBe(403);
    const l = (await o.ist('GET', '/api/on-muhasebe/mutabakat?donem=2026-10', mfm)).json().hesaplar as { hesap_turu: string; anahtar: string; bakiye: number }[];
    expect(l.map((h) => [h.hesap_turu, h.anahtar, h.bakiye])).toEqual([['Banka', 'Banka EUR', 800], ['Cari', 'Sigorta Şirketi:TSB-T1', 1000]]);
    expect((await o.ist('POST', '/api/on-muhasebe/mutabakat', mfm, { donem: '2026-10', hesapTuru: 'Banka', anahtar: 'Banka EUR', karsiBakiye: 790 })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/on-muhasebe/mutabakat', mfm, { donem: '2026-10', hesapTuru: 'Banka', anahtar: 'Banka EUR', karsiBakiye: 790, farkSinifi: 'Banka Masrafı' }); expect(r.statusCode, r.body).toBe(200); expect(r.json().fark).toBe(-10);
    expect((await o.ist('POST', '/api/on-muhasebe/mutabakat', mfm, { donem: '2099-01', hesapTuru: 'Banka', anahtar: 'Banka EUR', karsiBakiye: 1 })).statusCode).toBe(409);
    const { EK_SORGU } = await import('../src/karne_olcumler.js');
    const m = (await o.db.query(EK_SORGU['Muhasebe ve Finans Müdürü']!['Aylık mutabakat tamamlama']!.sql, [o.K.mfm!, '2026-10'])).rows[0];
    expect([Number(m.payda), Number(m.pay)]).toEqual([2, 0]); // kayıt bugün yapıldı; ay kapanışı + 5 iş günü geçmişti
    const c = (await o.db.query(EK_SORGU['Muhasebe ve Finans Müdür Yardımcısı']!['Cari mutabakat zamanlılığı']!.sql, [o.K.mfmy!, '2026-10'])).rows[0];
    expect(Number(c.payda)).toBe(1);
  });
});

describe('Kurumsal e-postayla teslim onayı (YG-443)', () => {
  it('sigortalı dosyada Ek-2 yetkilisinin aktarılmış e-postası teslimi onaylar; yetkili olmayan adres reddedilir', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref) VALUES ($1)`, [d.kimlik]);
    await o.sup.query(`INSERT INTO teslim_kaydi (dosya_ref, teslim_eden_ref, durum) VALUES ($1,$2,'Onay Bekliyor')`, [d.kimlik, o.K.tu]);
    const ep = async (gonderen: string) => (await o.sup.query(`INSERT INTO gelen_eposta (kutu, mesaj_kimligi, gonderen, gonderen_turu, konu, metin, alinma_zamani, aktarim_son_zamani, durum, dosya_ref, aktarim_zamani) VALUES ('operasyon', $1, $2, 'Kayıtlı Taraf', 'Teslim onayı', 'Teslimi onaylıyoruz.', now(), now(), 'Dosyaya Aktarıldı', $3, now()) RETURNING kimlik`, [`<t${Date.now()}${Math.random()}@x>`, gonderen, d.kimlik])).rows[0].kimlik;
    const yabanci = await ep('baska@ornek.local'); const yetkili = await ep('hasar@sigorta.local');
    const sahte = vi.spyOn(await import('../src/sigorta_ek2.js'), 'onayYetkilileri').mockResolvedValue([{ ad: 'Hasar Müdürü', gorev: 'Müdür', eposta: 'hasar@sigorta.local' }]);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teslim-kurumsal-eposta`, ds, { eposta: yabanci })).statusCode).toBe(409);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/teslim-kurumsal-eposta`, ds, { eposta: yetkili });
    sahte.mockRestore();
    expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT durum, alici_turu, teslim_alan, kurumsal_eposta_ref FROM teslim_kaydi WHERE dosya_ref = $1`, [d.kimlik])).rows[0]).toEqual({ durum: 'Teslim Edildi', alici_turu: 'Sigorta Şirketi', teslim_alan: 'Hasar Müdürü (Müdür)', kurumsal_eposta_ref: yetkili });
  });
});

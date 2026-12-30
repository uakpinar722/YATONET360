import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// K3 paketi (TST-3 bölüm 3): para ve geri alınamaz işlem güvenliği.
let o: Ortam;
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', ts: 'Muhasebe ve Finans Uzmanı', ts2: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', tu: 'Teknik Uzman', tm: 'Teknik Müdür', gmy: 'Genel Müdür Yardımcısı' };
beforeAll(async () => { o = await ortamKur('yatonet360_test_k3_paket', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

const gun = (fark: number) => { const t = new Date(`${new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + fark); return t.toISOString().slice(0, 10); };
let say = 0;
const fatura = async (d: { kimlik: string; dosyaNo: string }, durum = 'Faturalandı') => (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_no, fatura_tarihi, kur, kur_tarihi, kur_kaynagi, vade, hazirlayan_ref)
  VALUES ($1,$2,'Yat Sahibi',100,20,120,$3,$4,$5,99,$6,'Elle',$5::date + 30,$7) RETURNING kimlik`, [`PF-K3-${d.dosyaNo}-${++say}`, d.kimlik, durum, durum === 'Muhasebeye İletildi' ? null : `K3F${Date.now()}${say}`, durum === 'Muhasebeye İletildi' ? null : gun(-1), durum === 'Muhasebeye İletildi' ? null : gun(-2), o.K.ts])).rows[0].kimlik as string;

describe('T3-201, T3-205: mali tarih ve elle kur', () => {
  it('fatura ve tahsilat tarihi bugünü geçemez, makul olmayan eski tarih reddedilir', async () => {
    const { maliTarihHatasi } = await import('../src/ticari.js');
    expect(maliTarihHatasi(gun(1), 'Fatura Tarihi', 90)).toContain('ileri olamaz');
    expect(maliTarihHatasi(gun(-91), 'Fatura Tarihi', 90)).toContain('eski olamaz');
    expect(maliTarihHatasi('01.03.2027', 'Fatura Tarihi', 90)).toContain('takvimden');
    expect(maliTarihHatasi(gun(0), 'Fatura Tarihi', 90)).toBeNull();
    const d = await o.dosyaAc(); const f = await fatura(d); const ts = await o.gir('ts');
    const ileri = await o.ist('POST', '/api/tahsilat', ts, { fatura: f, tutar: 1, tarih: gun(150), kanal: 'Havale' });
    expect(ileri.statusCode).toBe(400); expect(ileri.json().hata).toContain('Tahsilat Tarihi bugünden');
    expect((await o.ist('POST', '/api/tahsilat', ts, { fatura: f, tutar: 1, tarih: '2001-01-01', kanal: 'Havale' })).json().hata).toContain('eski olamaz');
    expect((await o.ist('POST', '/api/tahsilat', ts, { fatura: f, tutar: 0, tarih: gun(0), kanal: 'Havale' })).json().hata).toContain('sıfırdan büyük');
    const ileriF = await o.ist('POST', `/api/fatura/${await fatura(d, 'Muhasebeye İletildi')}/bilgi`, ts, { no: 'K3-ILERI', tarih: gun(60), kur: 99, kurTarihi: gun(59), pdf: '00000000-0000-0000-0000-000000000000' });
    expect(ileriF.statusCode).toBe(400);
  });

  it('elle kur en yakın TCMB kurundan %5\'ten fazla farklıysa reddedilir; mesaj elle kuru TCMB kuru diye anmaz', async () => {
    await o.sup.query(`INSERT INTO doviz_kuru (tarih, para_birimi, satis, kaynak) VALUES ('2025-03-10','EUR',40,'TCMB') ON CONFLICT (tarih, para_birimi) DO UPDATE SET satis = EXCLUDED.satis, kaynak = 'TCMB'`);
    const { faturaKuru } = await import('../src/doviz.js');
    const k = await faturaKuru(o.db, '2025-03-25', { kur: 99, tarih: '2025-03-24' });
    expect('hata' in k && k.hata).toContain('TCMB satış kurundan (40)');
    expect(await faturaKuru(o.db, '2025-03-25', { kur: 40.8, tarih: '2025-03-24' })).toEqual({ kur: 40.8, tarih: '2025-03-24', kaynak: 'Elle' });
    const t = await faturaKuru(o.db, '2025-03-25', { kur: 40.8, tarih: '2025-03-25' });
    expect('hata' in t && t.hata).not.toContain('TCMB');
  });
});

describe('T3-201, T3-208: fatura bilgisi düzeltme', () => {
  it('gerekçeli istek Ticari İşler Direktörü onayıyla proformayı fatura bilgisi bekler duruma döndürür; tahsilat varsa düzeltilmez', async () => {
    const d = await o.dosyaAc(); const f = await fatura(d); const ts = await o.gir('ts');
    // Faturalanmış proformaya yeniden bilgi: doğru yönlendirme
    expect((await o.ist('POST', `/api/fatura/${f}/bilgi`, ts, { no: 'X', tarih: gun(0), pdf: '00000000-0000-0000-0000-000000000000' })).json().hata).toBeTruthy();
    expect([403, 404]).toContain((await o.ist('POST', `/api/fatura/${f}/bilgi-duzeltme`, await o.gir('ds'), { gerekce: 'Tarih yanlış girildi' })).statusCode);
    const kisa = await o.ist('POST', `/api/fatura/${f}/bilgi-duzeltme`, ts, { gerekce: 'yanlış' }); expect(kisa.statusCode).toBe(400); expect(kisa.json().eksik).toEqual(['Düzeltme Gerekçesi']);
    const r = await o.ist('POST', `/api/fatura/${f}/bilgi-duzeltme`, ts, { gerekce: 'Fatura tarihi ve kur yanlış girildi' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', `/api/fatura/${f}/bilgi-duzeltme`, ts, { gerekce: 'Fatura tarihi ve kur yanlış girildi' })).statusCode).toBe(409);
    const k = await o.kart('Fatura Bilgisi Düzeltme', f); expect(k.durum).toBe('Bekliyor');
    const kr = await o.karar(k.kimlik, 'tid', 'Onayla'); expect(kr.statusCode, kr.body).toBe(200);
    const x = (await o.sup.query(`SELECT durum, fatura_no, kur, duzeltme_sayisi FROM musteri_faturasi WHERE kimlik = $1`, [f])).rows[0];
    expect(x).toMatchObject({ durum: 'Muhasebeye İletildi', fatura_no: null, kur: null, duzeltme_sayisi: 1 });
    expect((await o.sup.query(`SELECT eski_deger FROM denetim_izi WHERE eylem = 'Fatura Bilgisi Düzeltildi' AND nesne_kimligi = $1`, [f])).rows[0].eski_deger).toHaveProperty('kurKaynagi', 'Elle');
    // Tahsilatlı fatura düzeltilmez
    const f2 = await fatura(d); await o.sup.query(`INSERT INTO tahsilat (fatura_ref, dosya_ref, tutar_eur, tarih, kanal, giren_ref) VALUES ($1,$2,10,current_date,'Havale',$3)`, [f2, d.kimlik, o.K.ts]);
    const red = await o.ist('POST', `/api/fatura/${f2}/bilgi-duzeltme`, ts, { gerekce: 'Fatura tarihi yanlış girildi' }); expect(red.statusCode).toBe(409); expect(red.json().hata).toContain('tahsilat');
  });
});

describe('T3-204, T3-216: kapanış özeti açık kartları hesaplar ve listeler', () => {
  it('açık kart varken "Açık konu ve görev yok" önerisi işaretsiz gelir, kart adıyla listelenir; işaretsiz madde ekrandaki adıyla yazılır', async () => {
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET statu = 'Aktif', dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]); await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1, $2, 'Dosya Sorumlusu', $3)`, [d.kimlik, o.K.ds, o.K.opm]);
    const { kartAc } = await import('../src/is_motoru.js');
    await kartAc(o.db, { tur: 'K3 Deneme Görevi', kategori: 'gorev', baslik: `${d.dosyaNo} · Malzeme Talebi`, sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    const ds = await o.gir('ds');
    const vr = await o.ist('GET', `/api/dosya/${d.kimlik}/kapanis-ozeti`, ds); expect(vr.statusCode, vr.body).toBe(200); const v = vr.json();
    expect(v.acikKartlar.map((x: { baslik: string }) => x.baslik)).toContain(`${d.dosyaNo} · Malzeme Talebi`); expect(v.oneri.acikKonu).toBe(false);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/kapanis-ozeti`, ds, { yetkiKapsam: false, acikKonu: true, yazismaBeyani: true, bilgiIadesi: v.bilgiIadesiSecenekleri[0] });
    expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('"Yetki ve kapsam kayıtları tamam');
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { alacakIsle } from '../src/ticari.js';
import { isBasiAvansEngeli } from '../src/tedarik.js';
import { kdvBelirle, kdvHesapla } from '../src/vergi.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', mfm: 'Ticari İşler Direktörü' /* R01: eski MF Müdürünün vergi profili ve istisna kararı */, tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam; let say = 0;
const belge = async (bag = 'Vergi Dayanağı', id = 'x') => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'K','Gizli',$2,$3,'Sistem',current_date,$4) RETURNING kimlik`, [`D-${Math.random()}`, bag, id, o.K.mfm])).rows[0].kimlik as string;
const teklif = async (d: { kimlik: string; dosyaNo: string }, muhatap: string, kalem: [string, number][]) => {
  say++; const top = kalem.reduce((a, k) => a + k[1], 0);
  const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, karar, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, hazirlayan_ref) VALUES ($1,$2,$3,20,'Karar','Tam Onay',$4,$5,$6,$7) RETURNING kimlik`, [`${d.dosyaNo}-T${say}`, d.kimlik, muhatap, top, top * 0.2, top * 1.2, o.K.ts])).rows[0].kimlik as string;
  let n = 0; for (const [bt, tu] of kalem) await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_satis_fiyati_eur, tutar_eur, onay_durumu) VALUES ($1,$2,'K','Onarım',$3,1,'adet',$4,$4,'Onaylandı')`, [t, ++n, bt, tu]);
  return t;
};
const sigortali = async (ad: string) => { const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_niteligi = 'Sigorta bağlantılı', musteri_turu = 'Sigorta Şirketi' WHERE kimlik = $1`, [d.kimlik]); await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, sigorta_hasar_dosya_no, olusturan_ref) VALUES ($1,$2,'H-1',$3) ON CONFLICT (dosya_ref) DO UPDATE SET sigortaci_adi = EXCLUDED.sigortaci_adi, sigorta_hasar_dosya_no = 'H-1'`, [d.kimlik, ad, o.K.ds]); return d; };

beforeAll(async () => { o = await ortamKur('yatonet360_test37', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('KDV hesabı', () => {
  it('keşif mahsubu düşülse de işçilikli iş yalnız parça satışı sayılmaz (DNT-152); Türk bayrağı tek kuralla tanınır (DNT-153)', async () => {
    expect(kdvHesapla(850, 900, 20, { durum: 'KDV istisnası', kapsam: 'Tam', tevkifat: null }, false).kdv).toBe(0);
    expect(kdvHesapla(850, 900, 20, { durum: 'KDV istisnası', kapsam: 'Tam', tevkifat: null }, true).kdv).toBe(170);
    const { yabanciBayrakliMi } = await import('../src/bayrak.js');
    expect(['TÜRKİYE', 'Türkiye Cumhuriyeti', 'TURKISH', 'T.C.', 'tr', 'Türk', ''].map(yabanciBayrakliMi)).toEqual([false, false, false, false, false, false, false]);
    expect(['Malta', 'Turks and Caicos', 'United Kingdom'].map(yabanciBayrakliMi)).toEqual([true, true, true]);
  });
  it('istisna (13/a, hizmet ihracı) tüm onarıma; yalnız parça satışında yok; yurt dışında ifada yalnız malzeme; tevkifat KDV payı, fatura sınırı altında yok (MC-1–4)', () => {
    expect(kdvHesapla(1000, 300, 20, { durum: 'KDV istisnası', kapsam: 'Tam', tevkifat: null })).toEqual({ taban: 0, kdv: 0, tevkifat: 0, toplam: 1000 });
    expect(kdvHesapla(1000, 1000, 20, { durum: 'KDV istisnası', kapsam: 'Tam', tevkifat: null }).kdv).toBe(200); // yalnız parça satışı
    expect(kdvHesapla(1000, 300, 20, { durum: 'KDV istisnası', kapsam: 'Malzeme', tevkifat: null })).toEqual({ taban: 300, kdv: 60, tevkifat: 0, toplam: 1060 });
    expect(kdvHesapla(1000, 0, 20, { durum: 'KDV tevkifatlı', tevkifat: { pay: 7, payda: 10 }, tevkifatSiniriEur: 1500 }).tevkifat).toBe(0); // 1.200 ≤ sınır
    expect(kdvHesapla(1000, 0, 20, { durum: 'KDV tevkifatlı', tevkifat: { pay: 7, payda: 10 }, tevkifatSiniriEur: 1000 }).tevkifat).toBe(140);
    expect(kdvHesapla(1000, 0, 20, { durum: 'KDV tevkifatlı', tevkifat: { pay: 7, payda: 10 } })).toEqual({ taban: 1000, kdv: 200, tevkifat: 140, toplam: 1060 });
    expect(kdvHesapla(1000, 300, 20, { durum: 'Standart KDV', tevkifat: null }).kdv).toBe(200);
  });
});

describe('vergi profili (YG-879)', () => {
  it('dayanaksız kaydedilmez; yalnız Müdür; yürürlükten önceki faturaya uygulanmaz', async () => {
    const P = { sigortaci: 'Vergi Sigorta', uygulama: 'KDV tevkifatlı', pay: 7, payda: 10, yururluk: '2026-06-01' }; const m = await o.gir('mfm');
    expect((await o.ist('POST', '/api/sigorta-vergi-profili', await o.gir('ts'), { ...P, belge: await belge() })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/sigorta-vergi-profili', m, P)).json().hata).toContain('özelge');
    expect((await o.ist('POST', '/api/sigorta-vergi-profili', m, { ...P, pay: undefined, belge: await belge() })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sigorta-vergi-profili', m, { ...P, belge: await belge() })).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/sigorta-vergi-profili', m, { ...P, belge: await belge() })).statusCode).toBe(409);
    const d = await sigortali('Vergi Sigorta');
    // MC-1: profil yürürlükten önce de varsayılan 7/10 tevkifat uygulanır; keşif bedelinde 9/10
    expect(await kdvBelirle(o.db, d.kimlik, 'Sigorta Şirketi', new Date('2026-05-31'))).toMatchObject({ durum: 'KDV tevkifatlı', tevkifat: { pay: 7, payda: 10 } });
    expect(await kdvBelirle(o.db, d.kimlik, 'Sigorta Şirketi', new Date('2026-05-31'), false)).toMatchObject({ durum: 'KDV tevkifatlı', tevkifat: { pay: 9, payda: 10 } }); // keşif bedeli 9/10
    expect(await kdvBelirle(o.db, d.kimlik, 'Sigorta Şirketi', new Date('2026-06-01'))).toMatchObject({ durum: 'KDV tevkifatlı', tevkifat: { pay: 7, payda: 10 } });
    // Sonraki profil eskisini silmez, yalnız kendi tarihinden sonra geçer.
    expect((await o.ist('POST', '/api/sigorta-vergi-profili', m, { sigortaci: 'Vergi Sigorta', uygulama: 'Standart KDV', yururluk: '2026-09-01', belge: await belge() })).statusCode).toBe(200);
    expect((await kdvBelirle(o.db, d.kimlik, 'Sigorta Şirketi', new Date('2026-08-31'))).durum).toBe('KDV tevkifatlı');
    expect((await kdvBelirle(o.db, d.kimlik, 'Sigorta Şirketi', new Date('2026-09-01'))).durum).toBe('Standart KDV');
    await o.ist('POST', '/api/sigorta-vergi-profili', m, { ...P, yururluk: '2026-10-01', belge: await belge() });
    const t = await teklif(d, 'Sigorta Şirketi', [['İşçilik', 1000]]);
    const r = await o.ist('POST', `/api/teklif/${t}/proforma`, await o.gir('ts')); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT kdv_durumu, tevkifat_orani, tevkifat_eur, toplam_eur FROM musteri_faturasi WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ kdv_durumu: 'KDV tevkifatlı', tevkifat_orani: '7/10', tevkifat_eur: '140.00', toplam_eur: '1060.00' });
  });
});

describe('KDV istisnası (YG-878, YG-881)', () => {
  it('13/a yalnız ticari yatta ve parça dahil tüm onarıma; yazı süresi dolunca kalkar; KDV TL üzerinden (YG-874, MC-2)', async () => {
    const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik);
    await o.sup.query(`UPDATE yat SET kullanim_amaci = 'Ticari' WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    const taraf = (await o.sup.query(`SELECT t.kimlik, t.taraf_no FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref JOIN taraf t ON t.kimlik = y.yat_sahibi_ref WHERE d.kimlik = $1`, [d.kimlik])).rows[0];
    const m = await o.gir('mfm');
    expect((await o.ist('POST', '/api/taraf-kdv-istisna', m, { tarafNo: taraf.taraf_no, belge: await belge() })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/taraf-kdv-istisna', m, { tarafNo: taraf.taraf_no, belge: await belge(), bitis: '2099-01-01' })).statusCode).toBe(200);
    const t = await teklif(d, 'Yat Sahibi', [['İşçilik', 700], ['Malzeme', 300]]); const ts = await o.gir('ts');
    const r = await o.ist('POST', `/api/teklif/${t}/proforma`, ts); expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ kdvHaric: 1000, kdv: 0, toplam: 1000 });
    await o.sup.query(`UPDATE musteri_faturasi SET durum = 'Muhasebeye İletildi' WHERE kimlik = $1`, [r.json().kimlik]);
    const fpdf = async (fatura: string, dosya: string) => { const p = await o.belge(dosya, 'ts'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [p, fatura]); return p; };
    const fb = await o.ist('POST', `/api/fatura/${r.json().kimlik}/bilgi`, ts, { no: `F${Date.now()}`, tarih: '2026-11-03', kur: 40.1234, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: '2026-11-02', pdf: await fpdf(r.json().kimlik, d.kimlik) }); expect(fb.statusCode, fb.body).toBe(200);
    // 1.000 EUR × 40,1234 = 40.123,40 TL; istisnada KDV yok
    expect((await o.sup.query(`SELECT kdv_tl, toplam_tl FROM musteri_faturasi WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ kdv_tl: '0.00', toplam_tl: '40123.40' });
    await o.sup.query(`UPDATE yat SET kullanim_amaci = 'Özel' WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    expect((await kdvBelirle(o.db, d.kimlik, 'Yat Sahibi')).durum).toBe('Standart KDV'); // özel yatta belge olsa da istisna yok
    await o.sup.query(`UPDATE yat SET kullanim_amaci = 'Ticari' WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    await o.sup.query(`UPDATE taraf SET kdv_istisna_bitis = '2020-01-01' WHERE kimlik = $1`, [taraf.kimlik]);
    expect((await kdvBelirle(o.db, d.kimlik, 'Yat Sahibi')).durum).toBe('Standart KDV');
  });
});

describe('hizmet ihracı ve yurt dışında ifa (MC-3, MC-4)', () => {
  it('yabancı bayraklı ve malikleri yurt dışında yerleşik yatta istisna 302; yerleşik malik varsa yok; yurt dışı dosyada yalnız malzeme KDV', async () => {
    const d = await o.dosyaAc({}, {}); const yat = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    await o.sup.query(`UPDATE yat SET bayrak = 'Malta' WHERE kimlik = $1`, [yat]);
    expect((await kdvBelirle(o.db, d.kimlik, 'Yat Sahibi')).durum).toBe('Standart KDV'); // malik kaydı yoksa varsayılmaz
    await o.sup.query(`INSERT INTO yat_malik (yat_ref, ad, pay_orani, ekleyen_ref, yurt_disi, tebligat_adresi_tr) VALUES ($1,'Yabancı Malik',100,$2,true,'İstanbul')`, [yat, o.K.ds]);
    expect(await kdvBelirle(o.db, d.kimlik, 'Yat Sahibi')).toMatchObject({ durum: 'KDV istisnası', kapsam: 'Tam' });
    expect((await kdvBelirle(o.db, d.kimlik, 'Yat Sahibi')).aciklama).toContain('302');
    expect((await kdvBelirle(o.db, d.kimlik, 'Sigorta Şirketi')).durum).toBe('KDV tevkifatlı'); // sigortaya kesilen fatura ihracat değil
    await o.sup.query(`UPDATE dosya SET yurt_disi = true WHERE kimlik = $1`, [d.kimlik]);
    expect(await kdvBelirle(o.db, d.kimlik, 'Sigorta Şirketi')).toMatchObject({ durum: 'KDV istisnası', kapsam: 'Malzeme' });
  });
});

describe('keşif ücreti (YG-864, YG-865, YG-1487)', () => {
  it('bireyselde tarife + bölge dışı; ödenmeden KN yok; teklife mahsup', async () => {
    const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); const ts = await o.gir('ts');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-ucreti`, await o.gir('ds'), { sonTarih: '2099-01-01' })).statusCode).toBe(403);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-ucreti`, ts, { sonTarih: '2099-01-01', bolgeDisi: 40 }); expect(r.statusCode, r.body).toBe(200); expect(r.json().tutar).toBe(190);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-ucreti`, ts, { sonTarih: '2099-01-01' })).statusCode).toBe(409);
  });
  it('Keşif Teklifi ONY-24 ile onaya gider; onayla Muhasebe ve Finans Uzmanına ödeme talebi görevi; sigortalıda gitmez (YG-211)', async () => {
    const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-teklifi`, await o.gir('tu'), {})).statusCode).toBe(403);
    await o.sup.query(`UPDATE dosya_tarafi SET aktif = false WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik]);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-teklifi`, ds, {})).json().hata).toContain('iletişim');
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003333',$2)`, [d.kimlik, o.K.ds]);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-teklifi`, ds, { bolgeDisi: 40 }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().tutar).toBeGreaterThanOrEqual(190);
    const ot = (await o.sup.query(`SELECT metin, durum FROM onay_talebi WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(ot.durum).toBe('Bekliyor'); expect(ot.metin).toContain('Keşif Teklifi'); expect(ot.metin).not.toContain('[');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-teklifi`, ds, {})).statusCode).toBe(409);
    { // onay: Box 1 zorunlu; onayla Muhasebe ve Finans Uzmanına Keşif Ücreti Ödeme Talebi görevi
      const m = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`onay-bag:${r.json().kimlik}`])).rows[0].metin; const bel = m.match(/#onay=([\w-]+)/)[1];
      const ek = (await o.ist('GET', `/api/onay/${bel}`)).json(); const ilk = ek.kutular?.[0]?.ad ?? ek.kutular?.[0];
      await o.ist('POST', `/api/onay/${bel}/kod`, undefined, { kanal: 'SMS' }); const kod = o.sms.gidenler.at(-1)!.metin.match(/\d{6}/)![0];
      const kr = await o.ist('POST', `/api/onay/${bel}/karar`, undefined, { kod, kutular: ilk ? { [ilk]: true } : {} }); expect(kr.statusCode, kr.body).toBe(200);
      expect((await o.kart('Keşif Ücreti Ödeme Talebi', d.kimlik)).baslik).toContain('Keşif Ücreti');
    }
    const s = await sigortali('Keşif Sigorta 2');
    expect((await o.ist('POST', `/api/dosya/${s.kimlik}/kesif-teklifi`, await o.gir('ts'), {})).json().hata).toContain('Sigortalı');
  });
  it('sigortalıda talep değil proforma; teklif olmadan da faturalanır; ikinci kez olmaz', async () => {
    const d = await sigortali('Keşif Sigorta'); const ts = await o.gir('ts');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-ucreti`, ts, { sonTarih: '2099-01-01' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-faturasi`, ts, {})).statusCode).toBe(400);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-faturasi`, ts, { tutar: 500 }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT teklif_ref, toplam_eur, aciklama FROM musteri_faturasi WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ teklif_ref: null, toplam_eur: '510.00', aciklama: 'Keşif Bedeli' }); // 500 + 100 KDV − 90 tevkifat (9/10)
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesif-faturasi`, ts, { tutar: 500 })).statusCode).toBe(409);
    const k = await o.kart('Proforma', r.json().kimlik); // R01: Müdür ara kademesi kalktı; limit makamı onaylar
    expect((await o.karar(k.kimlik, 'tid', 'Onayla')).statusCode).toBe(200);
    { // YG-1487: Ek-1 mutabakatı varsa tutar kayıttan okunur
      const e = await sigortali('Keşif Sigorta 3'); const ad = (await o.sup.query(`SELECT sigortaci_adi FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [e.kimlik])).rows[0].sigortaci_adi as string;
      expect((await o.ist('POST', '/api/sigorta-kesif-bedeli', ts, { sigortaci: ad, tutar: 400, dayanak: 'Ek-1 m.3' })).statusCode).toBe(403);
      expect((await o.ist('POST', '/api/sigorta-kesif-bedeli', await o.gir('tid'), { sigortaci: ad, tutar: 400, dayanak: 'Ek-1 m.3' })).statusCode).toBe(200);
      expect((await o.ist('POST', `/api/dosya/${e.kimlik}/kesif-faturasi`, ts, { tutar: 500 })).statusCode).toBe(409);
      const r2 = await o.ist('POST', `/api/dosya/${e.kimlik}/kesif-faturasi`, ts, {}); expect(r2.statusCode, r2.body).toBe(200);
      expect((await o.sup.query(`SELECT kdv_haric_eur FROM musteri_faturasi WHERE kimlik = $1`, [r2.json().kimlik])).rows[0].kdv_haric_eur).toBe('400.00');
      await o.sup.query(`DELETE FROM sigorta_kesif_bedeli WHERE lower(sigortaci_adi) = lower($1)`, [ad]);
    }
  });
});

describe('dış bildirimler ve avans (YG-421, YG-897, YG-908)', () => {
  it('fatura bilgisi firmaya BLD-80; tahsilat BLD-27; vade ertesi BLD-28; 30 günü aşan avans görevi', async () => {
    const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'sahip@bld.local' WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik]);
    const firma = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'BLD Firma','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-B${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1,$2)`, [firma, o.K.tu]);
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, firma_bedeli_eur, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',800,$4)`, [`${d.dosyaNo}-ON01`, d.kimlik, firma, o.K.ds]);
    const t = await teklif(d, 'Yat Sahibi', [['İşçilik', 1000]]); const ts = await o.gir('ts');
    const r = await o.ist('POST', `/api/teklif/${t}/proforma`, ts); await o.sup.query(`UPDATE musteri_faturasi SET durum = 'Muhasebeye İletildi' WHERE kimlik = $1`, [r.json().kimlik]);
    const pdf = await o.belge(d.kimlik, 'ts'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [pdf, r.json().kimlik]);
    expect((await o.ist('POST', `/api/fatura/${r.json().kimlik}/bilgi`, ts, { no: `FB${Date.now()}`, tarih: '2026-11-03', kur: 40.5, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: '2026-11-02', pdf })).statusCode).toBe(200);
    const m80 = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`bld80:${r.json().kimlik}:%`])).rows[0].metin as string;
    expect(m80).toContain(`${d.dosyaNo}-ON01`); expect(m80).toContain('800,00'); expect(m80).not.toContain('['); expect(m80).not.toContain('§'); expect(m80).toContain('32.400,00 TL'); expect(m80).toContain('Fatura açıklamasına'); // YG-421 Rev.
    expect((await o.ist('POST', '/api/tahsilat', ts, { fatura: r.json().kimlik, tutar: 100, tarih: '2026-11-03', kanal: 'Havale' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM gonderim WHERE olay_anahtari LIKE $1`, [`bld27:${d.kimlik}:%`])).rowCount).toBeGreaterThan(0);
    await alacakIsle(o.db, new Date('2026-11-05T12:00:00Z'));
    const m28 = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari LIKE $1 LIMIT 1`, [`bld28:${r.json().kimlik}%`])).rows[0]?.metin as string; expect(m28).toContain(d.dosyaNo);
    const av = (await o.sup.query(`INSERT INTO odeme_talebi (dosya_ref, tur, tutar_eur, muhatap, son_tarih, durum, hazirlayan_ref, olusturma_zamani) VALUES ($1,'Avans',500,'Yat Sahibi','2026-11-05','Gönderildi',$2, now() - interval '31 days') RETURNING kimlik`, [d.kimlik, o.K.ts])).rows[0].kimlik;
    await alacakIsle(o.db); expect((await o.kart('Açık Avans', av)).baslik).toContain('30 Günü Aşan');
    expect(await isBasiAvansEngeli(o.db, d.kimlik)).toContain('İş başı avansı');
    { // T3-124: ileti ne beklendiğini ve kimin nereden kaydedeceğini yazar; Muhasebe ve Finans Uzmanına bir kez tahsilat görevi açılır, tahsilatla kapanır
      const m = await isBasiAvansEngeli(o.db, d.kimlik); expect(m).toContain('müşteriye gönderildi, tahsilat bekleniyor'); expect(m).toContain('Tahsilat formundan');
      await isBasiAvansEngeli(o.db, d.kimlik);
      expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Avans Tahsilatını Kaydet' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [av])).rows[0].n).toBe(1);
      expect((await o.ist('POST', '/api/tahsilat', await o.gir('ts'), { odemeTalebi: av, tarih: '2026-11-20', kanal: 'Havale', tutar: 500 })).statusCode).toBe(200);
      expect((await o.kart('Avans Tahsilatını Kaydet', av)).durum).toBe('Tamamlandı');
    }
    await o.sup.query(`UPDATE odeme_talebi SET durum = 'Ödendi' WHERE kimlik = $1`, [av]);
    expect(await isBasiAvansEngeli(o.db, d.kimlik)).toBeNull();
  });
});

describe('ödeme sorumluluğu (YG-894, YG-896)', () => {
  it('sigorta ödemezse yat sahibine aktarılır, BLD-30 gider, PDF kuyruğa girer; sigorta öderse aktarılmaz', async () => {
    const d = await sigortali('Sorumluluk Sigorta'); const ds = await o.gir('ds'); const u = `/api/dosya/${d.kimlik}/ayri-kalem`;
    expect((await o.ist('POST', u, ds, { tur: 'Boya', aciklama: 'A', tutar: 10 })).statusCode).toBe(400);
    const a = await o.ist('POST', u, ds, { tur: 'Bekleme ve Muhafaza', aciklama: 'Çekek bekleme', tutar: 300 }); expect(a.statusCode, a.body).toBe(200);
    const b = await o.ist('POST', u, ds, { tur: 'Acil Tedbir', aciklama: 'Pompa', tutar: 200 });
    expect((await o.ist('POST', `/api/ayri-kalem/${a.json().kimlik}/karar`, ds, { karar: 'Sigorta Ödemez' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/ayri-kalem/${a.json().kimlik}/karar`, await o.gir('ts'), { karar: 'Sigorta Öder' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/ayri-kalem/${b.json().kimlik}/karar`, ds, { karar: 'Sigorta Öder' })).json().durum).toBe('Sigorta Öder');
    // DNT-73: eşzamanlı iki 'Sigorta Ödemez' kararından yalnız biri yat sahibine ödeme talebi açar.
    const r2 = await Promise.all([1, 2].map(() => o.ist('POST', `/api/ayri-kalem/${a.json().kimlik}/karar`, ds, { karar: 'Sigorta Ödemez', sonTarih: '2099-01-01' })));
    expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]); const r = r2.find((x) => x.statusCode === 200)!;
    expect((await o.sup.query(`SELECT count(*)::int n FROM odeme_talebi t JOIN odeme_sorumlulugu_kalemi k ON k.dosya_ref = t.dosya_ref WHERE k.kimlik = $1 AND t.muhatap = 'Yat Sahibi' AND t.tutar_eur = 300`, [a.json().kimlik])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT durum, muhatap, tutar_eur FROM odeme_talebi WHERE kimlik = $1`, [r.json().odemeTalebi])).rows[0]).toEqual({ durum: 'Gönderildi', muhatap: 'Yat Sahibi', tutar_eur: '300.00' });
    expect((await o.sup.query(`SELECT 1 FROM belge_uretim WHERE tur = 'Ödeme Sorumluluğu' AND nesne = $1`, [r.json().odemeTalebi])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT 1 FROM gonderim WHERE olay_anahtari LIKE $1`, [`bld30:${r.json().odemeTalebi}%`])).rowCount).toBeGreaterThan(0);
    expect((await o.ist('POST', `/api/ayri-kalem/${a.json().kimlik}/karar`, ds, { karar: 'Sigorta Öder' })).statusCode).toBe(409);
    // YG-896: fatura kuru yokken TL sütunu yok; kur gelince TL tutar basılır.
    const { sorumlulukTanim } = await import('../src/belge_uret.js'); const ot = r.json().odemeTalebi as string;
    const sutun = async () => ((await sorumlulukTanim(o.db, ot, 'K', 'w')).t.bolumler as { sutunlar?: { ad: string }[]; satirlar?: string[][] }[])[0]!;
    expect((await sutun()).sutunlar!.map((x) => x.ad).some((x) => x.includes('TL'))).toBe(false);
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_no, fatura_tarihi, kur, kur_tarihi, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',1,0,1,'Faturalandı',$1,'2026-11-05',50.1234,'2026-11-04',$3)`, [`PF-SR-${d.kimlik.slice(0, 8)}`, d.kimlik, o.K.ds]);
    const s2 = await sutun(); expect(s2.sutunlar!.at(-1)!.ad).toBe('Tutar (TL, 04.11.2026 kuru)'); expect(s2.satirlar![0]!.at(-1)).toBe('15.037,02');
  });
});

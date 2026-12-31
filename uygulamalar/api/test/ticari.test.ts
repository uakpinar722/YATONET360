import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kartelaEksperRaporuIsle, proformaSureIsle, riskUyariIsle } from '../src/ticari.js';
import { eurCevir, faturaKuru, kurGetir, tcmbKurIsle } from '../src/doviz.js';
import { isGununeKaydir, masrafTakvimi, odemeTakvimiUyariIsle, onerilenVadeler } from '../src/odeme_takvimi.js';
import { aritmetikKontrol, cetvelDegistiEngeli, parasalZincir } from '../src/teklif.js';
import { rolId } from '../src/ihbar.js';
import { alacakIsle, avansHesapla, firmaOdemePlani, hakedisKesintisi, ibanGecerli, izinGunu, masrafOdenecek, teslimEngeli, yillikHak } from '../src/ticari.js';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';
import { istanbulBugun } from '../src/yat.js';
import { randomUUID } from 'node:crypto';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', mfm: 'Muhasebe ve Finans Uzmanı', mfy: 'Muhasebe ve Finans Uzmanı', fmy: 'Paydaş Yönetimi Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı', ik: 'İnsan Kaynakları Uzmanı', my: 'Muhasebe ve Finans Uzmanı' };
let o: Ortam; let firma: string; let firmaC: string; let tkSay = 10; // teklif numarası sayaçla: aynı dosyada çakışma olmaz
const IBAN_OK = 'TR330006100519786457841326';

const teklifVer = async (d: { kimlik: string; dosyaNo: string }, muhatap: string, tutar = 1000, statu = 'Karar', karar = 'Tam Onay') => {
  const kdv = Math.round(tutar * 20) / 100; const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, karar, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,$3,20,$4,$5,$6,$7,$8,$6,$9) RETURNING kimlik`, [`${d.dosyaNo}-TK${++tkSay}`, d.kimlik, muhatap, statu, karar, tutar, kdv, tutar + kdv, o.K.ts])).rows[0];
  await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_satis_fiyati_eur, tutar_eur, onay_durumu) VALUES ($1,1,'K','Onarım','İşçilik',1,'saat',$2,$2,'Onaylandı')`, [t.kimlik, tutar]);
  return t.kimlik as string;
};
const onayVer = async (tur: string, id: string, ...kim: string[]) => { const k = await o.kart(tur, id); for (let n = 0; n < kim.length; n++) { const r = await o.karar(k.kimlik, kim[n]!, n === kim.length - 1 ? 'Onayla' : 'Onaya Gönder'); expect(r.statusCode, r.body).toBe(200); } };
const dosya = async (m = 'Bireysel Müşteri') => { await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); const d = await o.dosyaAc(m === 'Sigorta Şirketi' ? { sigortaci: 'SG', hasarNo: 'H1' } : {}, { musteriTuru: m }); await o.ekipKur(d.kimlik); return d; };

beforeAll(async () => {
  o = await ortamKur('yatonet360_test16', KADRO);
  await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'odeme_talimati_tid_esik_eur'`); // SDL-K16: bu dosya ödeme talimatı ikili onayını sınar; eşik 0 ile eski davranış korunur
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Hakediş Firma', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma);
  const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'firma@deneme.yatonet.local'`)).rows[0].kimlik;
  await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: fk });
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: 'firma@deneme.yatonet.local', parola: 'Sinama-Parolasi-2026!' } }));
  const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  firmaC = ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
}, 120_000);
afterAll(async () => { await o.kapat(); });

describe('parasal kurallar', () => {
  it('avans (YG-906): sigorta eşiği, bireysel %50, kritik sigorta ve kurumsal yok', () => {
    expect(avansHesapla('Sigorta Şirketi', 20000, false)).toBe(0);
    expect(avansHesapla('Sigorta Şirketi', 20000.01, false)).toBe(10000.01);
    expect(avansHesapla('Bireysel Müşteri', 1000, false)).toBe(500);
    expect(avansHesapla('Bireysel Müşteri', 1000, true)).toBe(500);
    expect(avansHesapla('Kurumsal Müşteri', 1000, false)).toBe(500);
    expect(avansHesapla('Kurumsal Müşteri', 1000, true)).toBe(0);
    expect(avansHesapla('Sigorta Şirketi', 50000, true)).toBe(0);
  });
  it('hakediş kesintisi (YG-838): 10.000 eşik dahil değil', () => {
    expect(hakedisKesintisi(1000, 10000)).toBe(0); expect(hakedisKesintisi(1000, 10000.01)).toBe(50); expect(hakedisKesintisi(1000, 20000, 10000, 5, true)).toBe(0);
  });
  it('firma ödeme planı (YG-843): tahsilat + 45; en geç 120', () => {
    const k = new Date('2026-01-01T00:00:00Z');
    expect(firmaOdemePlani(new Date('2026-01-10T00:00:00Z'), k)).toEqual({ tarih: new Date('2026-02-24T00:00:00Z'), tahsilataBagli: true });
    expect(firmaOdemePlani(new Date('2026-04-20T00:00:00Z'), k).tahsilataBagli).toBe(false);
    expect(firmaOdemePlani(null, k).tarih).toEqual(new Date('2026-05-01T00:00:00Z'));
  });
  it('masraf limiti (YG-921): aşan kısım ödenmez', () => {
    const l = { km: 0.2, yemek: 25, konaklama: 90 };
    expect(masrafOdenecek('Yemek', 40, 1, l)).toBe(25); expect(masrafOdenecek('Konaklama', 80, 1, l)).toBe(80); expect(masrafOdenecek('Km', 50, 100, l)).toBe(20); expect(masrafOdenecek('Diğer', 40, 1, l)).toBe(40);
  });
  it('izin (YG-948): gün hesabı ve kıdem', () => {
    expect(izinGunu('2026-11-09', '2026-11-13')).toBe(5);
    expect(izinGunu('2026-11-07', '2026-11-08')).toBe(0);
    expect(izinGunu('2026-11-09', '2026-11-13', new Set(['2026-11-10']))).toBe(4);
    expect([yillikHak(0), yillikHak(1), yillikHak(5), yillikHak(15)]).toEqual([0, 14, 20, 26]);
  });
  it('IBAN mod 97', () => {
    expect(ibanGecerli(IBAN_OK)).toBe(true); expect(ibanGecerli('TR330006100519786457841327')).toBe(false); expect(ibanGecerli('DE89370400440532013000')).toBe(false);
  });
});

describe('ödeme talebi ve fatura (YG-884, YG-885, YG-906)', () => {
  it('avans hesaplanır, limit makamı onaylar (R01), onayda BLD-26', async () => {
    const d = await dosya(); const t = await teklifVer(d, 'Yat Sahibi'); const u = `/api/teklif/${t}/odeme-talebi`;
    expect((await o.ist('POST', u, await o.gir('ds'), { tur: 'Avans', sonTarih: '2099-01-01' })).statusCode).toBe(403);
    expect((await o.ist('POST', u, await o.gir('ts'), { tur: 'Avans', sonTarih: '2026-01-01' })).json().hata).toContain('bugün veya sonrası'); // Statik 8
    expect((await o.ist('POST', u, await o.gir('ts'), { tur: 'Avans', sonTarih: 'yarın' })).json().hata).toContain('takvimden');
    const r = await o.ist('POST', u, await o.gir('ts'), { tur: 'Avans', sonTarih: '2099-01-01' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().tutar).toBe(600);
    expect((await o.ist('POST', u, await o.gir('ts'), { tur: 'Avans', sonTarih: '2099-01-01' })).statusCode).toBe(409); // DNT-26: ikinci avans talebi açılmaz
    await onayVer('Ödeme Talebi', r.json().kimlik, 'tid'); // R01: Uzman hazırlar, limit makamı (Ticari İşler Direktörü) onaylar; Müdür ara kademesi kalktı
    expect((await o.sup.query(`SELECT durum FROM odeme_talebi WHERE kimlik = $1`, [r.json().kimlik])).rows[0].durum).toBe('Gönderildi');
    expect((await o.ist('POST', '/api/tahsilat', await o.gir('ts'), { odemeTalebi: r.json().kimlik, tutar: 600.01, tarih: '2026-11-20', kanal: 'Havale' })).statusCode).toBe(409); // DNT-27: talep tutarını aşan tahsilat
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`bld26:${r.json().kimlik}`])).rows[0].metin).toContain('Avans');
  });
  it('sigortada eşik altı avans alınmaz; cayma süresinde erken ifa yoksa avans yok', async () => {
    const d = await dosya('Sigorta Şirketi'); const t = await teklifVer(d, 'Sigorta Şirketi');
    expect((await o.ist('POST', `/api/teklif/${t}/odeme-talebi`, await o.gir('ts'), { tur: 'Avans', sonTarih: '2099-01-01' })).json().hata).toContain('avans alınmaz');
    const b = await dosya(); const tb = await teklifVer(b, 'Yat Sahibi');
    await o.sup.query(`INSERT INTO on_bilgilendirme_cayma_kaydi (teklif_ref, dosya_ref, on_bilgilendirme_zamani, sozlesme_zamani, cayma_bitis, erken_ifa_onayi) VALUES ($1,$2,now(),now(),now() + interval '14 days',false)`, [tb, b.kimlik]);
    expect((await o.ist('POST', `/api/teklif/${tb}/odeme-talebi`, await o.gir('ts'), { tur: 'Avans', sonTarih: '2099-01-01' })).json().hata).toContain('cayma');
  });
  it('AVN-1 A (CEO 30.12.2026): sigortalı dosyada avans ve 20.000,00 EUR eşiği yalnız sigortaca onaylanan kalemlerin KDV dahil toplamından', async () => {
    const { kdvBelirle, kdvHesapla } = await import('../src/vergi.js'); const { avansTabani } = await import('../src/ticari.js');
    const kur = async (onayli: number, onaysiz: number) => {
      const d = await dosya('Sigorta Şirketi'); const t = await teklifVer(d, 'Sigorta Şirketi', onayli + onaysiz, 'Karar', 'Kısmi Onay');
      await o.sup.query(`UPDATE fiyat_teklifi_kalemi SET tutar_eur = $2, birim_satis_fiyati_eur = $2 WHERE teklif_ref = $1`, [t, onayli]);
      await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_satis_fiyati_eur, tutar_eur, onay_durumu) VALUES ($1,2,'K2','Onarım','İşçilik',1,'saat',$2,$2,'Onaylanmadı')`, [t, onaysiz]);
      const beklenen = Math.round(kdvHesapla(onayli, 0, 20, await kdvBelirle(o.sup as never, d.kimlik, 'Sigorta Şirketi'), false).toplam * 100) / 100;
      return { t, beklenen };
    };
    // Onaylanan 15.000,00 EUR (KDV dahil eşiği geçmez) + onaylanmayan 15.000,00 EUR: genel toplam eşiği aşsa da avans alınmaz.
    const a = await kur(15000, 15000); expect(a.beklenen).toBeLessThanOrEqual(20000); expect(await avansTabani(o.sup as never, a.t)).toBe(a.beklenen);
    expect((await o.ist('POST', `/api/teklif/${a.t}/odeme-talebi`, await o.gir('ts'), { tur: 'Avans', sonTarih: '2099-01-01' })).json().hata).toContain('avans alınmaz');
    // Onaylanan 20.000,00 EUR + onaylanmayan 10.000,00 EUR: avans onaylanan kalemlerin KDV dahil toplamının %50'si; onaylanmayan kalem sayılmaz.
    const b = await kur(20000, 10000); expect(b.beklenen).toBeGreaterThan(20000);
    const r = await o.ist('POST', `/api/teklif/${b.t}/odeme-talebi`, await o.gir('ts'), { tur: 'Avans', sonTarih: '2099-01-01' }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().tutar).toBe(Math.round(b.beklenen * 50) / 100);
    // Tam onayda taban teklifin genel toplamıdır (değişiklik yok); sigortalı olmayan dosyada da genel toplam.
    const d3 = await dosya('Sigorta Şirketi'); const t3 = await teklifVer(d3, 'Sigorta Şirketi', 30000); expect(await avansTabani(o.sup as never, t3)).toBe(36000);
    const d4 = await dosya(); const t4 = await teklifVer(d4, 'Yat Sahibi', 1000); await o.sup.query(`UPDATE fiyat_teklifi_kalemi SET onay_durumu = 'Onaylanmadı' WHERE teklif_ref = $1`, [t4]); expect(await avansTabani(o.sup as never, t4)).toBe(1200);
  });
  it('tam akış: proforma, onay, muhasebe, fatura bilgisi, kısmi ve tam tahsilat; LGM numara üretmez', async () => {
    const d = await dosya('Sigorta Şirketi'); const t = await teklifVer(d, 'Sigorta Şirketi', 1000); const c = await o.gir('ts');
    { // TZ-2: Ticari Serbest Bırakma beklemedeyken proforma hazırlanmaz
      const TB = `/api/dosya/${d.kimlik}/ticari-bekletme`;
      expect((await o.ist('POST', TB, await o.gir('ds'), { neden: 'Ödeme', hedefTarih: '2099-01-01' })).statusCode).toBe(403);
      expect((await o.ist('POST', TB, c, { neden: 'Hava', hedefTarih: '2099-01-01' })).statusCode).toBe(400);
      const bk = await o.ist('POST', TB, c, { neden: 'Girdi Bekleniyor', hedefTarih: '2099-01-01' }); expect(bk.statusCode, bk.body).toBe(200);
      expect((await o.ist('POST', `/api/teklif/${t}/proforma`, c)).json().hata).toContain('Ticari serbest bırakma');
      expect((await o.sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].statu).not.toBe('Kontrollü Askıda');
      await o.sup.query(`UPDATE beklemede_isareti SET kaldirilma_zamani = now() WHERE kimlik = $1`, [bk.json().kimlik]);
    }
    { // MC-1: sigortacı profili Standart KDV ise varsayılan 7/10 tevkifat uygulanmaz (bu sınama tahsilat akışına odaklanır)
      const bk = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('P','K','Gizli','Vergi Dayanağı','SG','Sistem',current_date,$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO sigorta_vergi_profili (sigortaci_adi, kdv_uygulamasi, yururluk, dayanak_belge_ref, kaydeden_ref) SELECT 'SG','Standart KDV','2020-01-01',$1,$2 WHERE NOT EXISTS (SELECT 1 FROM sigorta_vergi_profili WHERE sigortaci_adi = 'SG')`, [bk, o.K.ds]); }
    const p = await o.ist('POST', `/api/teklif/${t}/proforma`, c);
    expect(p.statusCode, p.body).toBe(200);
    expect(p.json()).toMatchObject({ kdvHaric: 1000, kdv: 200, toplam: 1200 }); expect(p.json().proformaNo).toBe(`${d.dosyaNo}-OT01`);
    expect((await o.ist('POST', `/api/teklif/${t}/proforma`, c)).statusCode).toBe(409);
    const id = p.json().kimlik;
    if (p.json().onay === 'Gerekmedi') expect(await o.kart('Proforma', id)).toBeUndefined(); // F4 (ADM-2 A): teklifle aynı tutardaki proforma TİD onayı istemez
    else { expect((await o.ist('POST', `/api/fatura/${id}/muhasebeye`, c)).statusCode).toBe(409); await onayVer('Proforma', id, 'tid'); } // R01: Müdür ara kademesi kalktı
    expect((await o.sup.query(`SELECT fatura_no FROM musteri_faturasi WHERE kimlik = $1`, [id])).rows[0].fatura_no).toBeNull();
    expect((await o.ist('POST', `/api/fatura/${id}/muhasebeye`, c)).statusCode).toBe(200);
    const B = { no: 'ABC2026000000001', tarih: '2026-11-10', kur: 40.1234, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: '2026-11-09' };
    expect((await o.ist('POST', `/api/fatura/${id}/bilgi`, await o.gir('ds'), B)).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/fatura/${id}/bilgi`, c, { ...B, kurTarihi: '2026-11-10' })).statusCode).toBe(400);
    // YG-1025: Muhasebe Hizmeti proformayı görür; PDF olmadan fatura bilgisi giremez.
    const mh = (await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Muhasebe Hizmeti' RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const dsc = await o.gir('ds');
    expect(((await o.ist('GET', '/api/muhasebe/proformalar', dsc)).json() as { kimlik: string }[]).some((x) => x.kimlik === id)).toBe(true);
    expect((await o.ist('POST', `/api/fatura/${id}/bilgi`, dsc, B)).json().hata).toContain('PDF');
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kimlik = $1`, [mh]);
    expect((await o.ist('POST', `/api/fatura/${id}/bilgi`, c, B)).json().hata).toContain('PDF'); // YG-884
    const pdf = await o.belge(d.kimlik, 'ts'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [pdf, id]);
    const f = await o.ist('POST', `/api/fatura/${id}/bilgi`, c, { ...B, pdf, gelis: new Date(Date.now() - 9 * 3_600_000).toISOString() });
    expect((await o.sup.query(`SELECT gec_islendi FROM musteri_faturasi WHERE kimlik = $1`, [id])).rows[0].gec_islendi).toBe(true);
    expect(f.json()).toMatchObject({ toplamTl: 48148.08, vade: '2026-12-10' });
    { const g = (await o.sup.query(`SELECT metin, d.musteri_turu FROM gonderim, musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE olay_anahtari LIKE $1 AND m.kimlik = $2 LIMIT 1`, [`bld101:${id}%`, id])).rows[0]; // YG530-BLD101
      if (g) expect(g.metin).toContain('ABC2026000000001'); else expect((await o.sup.query(`SELECT d.musteri_turu, m.muhatap FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.kimlik = $1`, [id])).rows[0].muhatap).toBe('Sigorta Şirketi'); }
    const th = (x: object) => o.ist('POST', '/api/tahsilat', c, { fatura: id, tarih: '2026-11-20', kanal: 'Havale', ...x });
    expect((await th({ tutar: 100, kanal: 'Çek' })).statusCode).toBe(400);
    expect((await th({ tutar: 1300 })).statusCode).toBe(409);
    expect((await th({ tutar: 700, referans: 'EFT-2026-1' })).json()).toMatchObject({ durum: 'Kısmi Tahsil', kalan: 500 });
    expect((await th({ tutar: 100, referans: ' eft-2026-1 ' })).statusCode).toBe(409); // DNT-27: aynı banka referansı ikinci kez kaydedilmez
    { // YG-640: FR-TIC-010 tek form
      const fm = (await o.ist('GET', `/api/fatura/${id}/takip-formu`, c)).json();
      expect(fm).toMatchObject({ formKodu: 'FR-TIC-010', kalanEur: 500, proforma: { proformaNo: `${d.dosyaNo}-OT01`, muhatapTuru: 'Sigorta Şirketi' }, fatura: { faturaNo: 'ABC2026000000001', pdf: true, gecIslendi: true } });
      expect(fm.tahsilatlar).toHaveLength(1);
      expect((await o.ist('GET', `/api/fatura/00000000-0000-0000-0000-000000000000/takip-formu`, c)).statusCode).toBe(404);
    }
    // YG-1608 (T-YG1608): vadesi geçen fatura tahsilat izlemesinde; yetkisiz rol göremez
    await o.sup.query(`UPDATE musteri_faturasi SET vade = current_date - 3 WHERE kimlik = $1`, [id]);
    expect((await o.ist('GET', '/api/tahsilat-izleme', c)).json().find((x: { kimlik: string }) => x.kimlik === id)).toMatchObject({ kalan: 500, gecikme: 3 });
    expect((await o.ist('GET', '/api/tahsilat-izleme', await o.gir('ds'))).statusCode).toBe(404);
    await o.sup.query(`UPDATE musteri_faturasi SET vade = '2026-12-10' WHERE kimlik = $1`, [id]);
    // YG-904 (T-YG904): eksik kalan kısım için görev açılır
    expect((await o.sup.query(`SELECT ozet FROM is_karti WHERE tur = 'Eksik Tahsilatı İste' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rows[0]?.ozet).toContain('500,00 EUR');
    expect((await th({ tutar: 500 })).json()).toMatchObject({ durum: 'Tahsil Edildi', kalan: 0 });
    expect((await o.ist('POST', '/api/tahsilat', c, { fatura: id, tarih: '2026-11-20', kanal: 'POS', tutar: 20000.01 })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/tahsilat', c, { fatura: id, tarih: '2026-11-20', kanal: 'POS', tutar: 100 })).statusCode).toBe(409); // T-YG1460-POS: banka seçimine kadar kapalı
  });
  it('hasar numarası yoksa sigortaya proforma kesilmez', async () => {
    const d = await dosya('Sigorta Şirketi'); await o.sup.query(`UPDATE dosya_sigorta_kaydi SET sigorta_hasar_dosya_no = NULL WHERE dosya_ref = $1`, [d.kimlik]);
    const t = await teklifVer(d, 'Sigorta Şirketi');
    expect((await o.ist('POST', `/api/teklif/${t}/proforma`, await o.gir('ts'))).json().hata).toContain('Hasar dosya');
  });
  it('alacak takip: 1, 15, 30 ve 60. gün basamakları; sigorta ihtarsız; vefatta askı', async () => {
    const d = await dosya(); const f = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',100,20,120,'Faturalandı',current_date - 61,$4) RETURNING kimlik`, [`${d.dosyaNo}-PF09`, d.kimlik, await teklifVer(d, 'Yat Sahibi'), o.K.ts])).rows[0];
    await alacakIsle(o.db); await alacakIsle(o.db);
    expect((await o.sup.query(`SELECT basamak, sorumlu_rol FROM alacak_takip_adimi WHERE fatura_ref = $1 ORDER BY kimlik`, [f.kimlik])).rows.map((r) => [r.basamak, r.sorumlu_rol])).toEqual([['24 Saat', KADRO.ts], ['15 Gün', 'Ticari İşler Direktörü'], ['30 Gün', 'Genel Müdür Yardımcısı'], ['60 Gün', 'CEO']]);
    const v = await dosya(); await o.sup.query(`UPDATE dosya SET vefat_isareti = true WHERE kimlik = $1`, [v.kimlik]);
    const fv = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',100,20,120,'Faturalandı',current_date - 20,$4) RETURNING kimlik`, [`${v.dosyaNo}-PF09`, v.kimlik, await teklifVer(v, 'Yat Sahibi'), o.K.ts])).rows[0];
    await alacakIsle(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM alacak_takip_adimi WHERE fatura_ref = $1`, [fv.kimlik])).rows[0].n).toBe(0);
    expect(await o.kart('Vefat Alacak Askısı', fv.kimlik)).toBeDefined();
  });
});

describe('proforma ve fatura 48 saat izlemesi (YG-885)', () => {
  it('nihai kabulden 48 saat sonra proforma yoksa Muhasebe ve Finans Uzmanına bir kez bildirim (T-YG885-48)', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`INSERT INTO kabul_kaydi (dosya_ref, kabul_turu, kaydeden_ref, olusturma_zamani) VALUES ($1,'Nihai Kabul',$2, now() - interval '49 hours')`, [d.kimlik, o.K.ty]);
    expect(await proformaSureIsle(o.db)).toBeGreaterThanOrEqual(1); await proformaSureIsle(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [o.K.ts, `proforma-48:${d.kimlik}`])).rows[0].n).toBe(1);
  });
  it('mali erken uyarılar açık uyarı kartlarını ve 15 günü geçen alacağı verir (T-YG1613)', async () => {
    const d = await dosya(); const tid = await o.gir('tid');
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, sahip_rol_ref, nesne_turu, nesne_kimligi) SELECT 'Kredi Limiti Uyarısı', 'islem', 'Deneme Müşteri · Kredi Limiti %80', 'Bekliyor', kimlik, 'Taraf', $1 FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`, [d.kimlik]);
    const l = (await o.ist('GET', '/api/mali-erken-uyarilar', tid)).json();
    expect(l.some((x: { tur: string }) => x.tur === 'Müşteri Limiti %80')).toBe(true);
    expect((await o.ist('GET', '/api/mali-erken-uyarilar', await o.gir('ds'))).statusCode).toBe(404);
  });
  it('Kapsam Hazırlık Toplantısı kapanınca Fiyat Teklifi Hazırla görevi açılır (T-YG1599)', async () => {
    const d = await dosya(); const { kapsamToplantisiGorevi } = await import('../src/toplanti.js');
    const tp = (await o.sup.query(`INSERT INTO toplanti (tpl_kod, konu, baslangic, sure_dk, duzenleyen_ref, baskan_ref, dosya_ref, tutanak, durum) VALUES ('TPL-06','Kapsam',now() - interval '2 hours',60,$1,$1,$2,'Teklif iki seçenekli hazırlanacak','Tamamlandı') RETURNING kimlik`, [o.K.ds, d.kimlik])).rows[0].kimlik;
    expect(await kapsamToplantisiGorevi(o.db, tp)).toBe(true);
    const k = await o.kart('Fiyat Teklifi Hazırla', d.kimlik); expect(k.ozet).toContain('iki seçenekli');
    expect(await kapsamToplantisiGorevi(o.db, tp)).toBe(true); expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Fiyat Teklifi Hazırla' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(1);
  });
  it('Kapsam Hazırlık Toplantısı: ön koşul, ortak boşluk, kontrol listesi, aktarım hedefli karar ve görev (YG-1598)', async () => {
    const d = await dosya(); const { ortakBosluk } = await import('../src/kapsam_toplantisi.js');
    await o.sup.query(`UPDATE dosya SET ticari_sorumlu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ts]);
    const ds = await o.gir('ds'); const u = `/api/dosya/${d.kimlik}/kapsam-toplantisi`;
    const v0 = (await o.ist('GET', u, ds)).json(); expect(v0.onKosul.join(' ')).toContain('Firma Teknik Raporu'); expect(v0.kontrolListesi).toHaveLength(7);
    expect((await o.ist('POST', u, ds, {})).statusCode).toBe(409);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'KT Firma','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-KT${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'KN',$2,$3,'M','K','Aktif',$4) RETURNING kimlik`, [`${d.dosyaNo}-KN01`, d.kimlik, f, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO firma_teknik_raporu (rapor_no, dosya_ref, is_emri_ref, kurulus_ref, inceleme_tarihi, bulgular, onerilen_islemler, tahmini_sure_gun, firma_degerlendirmesi, giren_ref) VALUES ($1,$2,$3,$4,current_date,'b','o',7,'f',$5)`, [`${d.dosyaNo}-FR01`, d.kimlik, e, f, o.K.ds]);
    const ce = (await o.sup.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, durum, hazirlayan_ref) VALUES ($1,1,'Onaylı',$2) RETURNING kimlik`, [d.kimlik, o.K.tu])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kapsam_satiri (cetvel_ref, satir_kodu, aciklama, isin_niteligi, bedel_turu, miktar, birim) VALUES ($1,'S1','İşçilik','Onarım','Sabit',2,'Adet')`, [ce]);
    await o.sup.query(`INSERT INTO firma_fiyat_teklifi (teklif_no, dosya_ref, kurulus_ref, gecerlilik, giren_ref, durum) VALUES ($1,$2,$3,'2099-01-01',$4,'Gönderildi')`, [`FT-KT${Date.now()}`, d.kimlik, f, o.K.ds]);
    const v1 = (await o.ist('GET', u, ds)).json(); expect(v1.onKosul).toEqual([]); expect(v1.ds).toBe(true);
    expect(v1.kontrolListesi.find((x: any) => x.madde === 'Teknik Referans').uyari).toBe(true); // kabul ölçütü yok
    expect(v1.kontrolListesi.find((x: any) => x.madde === 'Ölçüm ve Metraj').uyari).toBe(false);
    expect(v1.katilimcilar.map((x: any) => x.rol)).toEqual(expect.arrayContaining(['Dosya Sorumlusu', 'Teknik Uzman', 'Muhasebe ve Finans Uzmanı']));
    expect((await o.ist('POST', u, await o.gir('tu'), {})).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/toplanti', ds, { kod: 'TPL-06', dosya: d.kimlik, konu: 'K', baslangic: new Date(Date.now() + 7_200_000).toISOString() })).statusCode).toBe(409);
    const r = await o.ist('POST', u, ds, { baslangic: new Date(Date.now() + 7_200_000).toISOString() }); expect(r.statusCode, r.body).toBe(200); const tp = r.json().kimlik;
    expect((await o.sup.query(`SELECT gundem, kontrol_listesi IS NOT NULL k FROM toplanti WHERE kimlik = $1`, [tp])).rows[0]).toMatchObject({ k: true, gundem: expect.stringContaining('⚠ Teknik Referans') });
    expect((await o.ist('POST', u, ds, {})).statusCode).toBe(409);
    // İlk ortak boşluk: mesai, Pazar ve zorunlu toplantı dışında
    expect((await ortakBosluk(o.db, [o.K.ds!], 60, new Date('2030-01-07T06:00:00Z')))!.toISOString()).toBe('2030-01-07T07:00:00.000Z');
    expect((await ortakBosluk(o.db, [o.K.ds!], 60, new Date('2030-01-05T15:00:00Z')))!.toISOString()).toBe('2030-01-07T06:00:00.000Z');
    const mt = (await o.sup.query(`INSERT INTO toplanti (tpl_kod, konu, baslangic, sure_dk, duzenleyen_ref, baskan_ref) VALUES ('TPL-10','Dolu','2030-01-07T07:00:00Z',60,$1,$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO toplanti_katilimci (toplanti_ref, kullanici_ref, katilim) VALUES ($1,$2,'Zorunlu')`, [mt, o.K.ds]);
    expect((await ortakBosluk(o.db, [o.K.ds!], 60, new Date('2030-01-07T06:00:00Z')))!.toISOString()).toBe('2030-01-07T08:00:00.000Z');
    // Kararlar aktarım hedefiyle; sorumlu sistemce
    const ku = `/api/kapsam-toplantisi/${tp}/karar`;
    expect((await o.ist('POST', ku, ds, { metin: 'X', aktarim: 'Yanlış', hedef: '2099-01-01' })).statusCode).toBe(400);
    expect((await o.ist('POST', ku, await o.gir('tu'), { metin: 'X', aktarim: 'Metraj', hedef: '2099-01-01' })).statusCode).toBe(404);
    for (const [a, m] of [['Metraj', 'Güverte alanı yeniden ölçülecek'], ['Fiyat Teklifi', 'Teklif iki seçenekli'], ['Bilgi', 'Firma bilgilendirildi']]) { const x = await o.ist('POST', ku, ds, { metin: m, aktarim: a, hedef: '2099-01-01' }); expect(x.statusCode, x.body).toBe(200); }
    const kr = (await o.sup.query(`SELECT sorumlu_ref FROM toplanti_karar WHERE toplanti_ref = $1 ORDER BY zaman`, [tp])).rows.map((x) => x.sorumlu_ref);
    expect(kr).toEqual([o.K.tu, o.K.ts, o.K.ds]);
    await o.sup.query(`UPDATE toplanti SET baslangic = now() - interval '1 hour', tutanak = 'Tutanak' WHERE kimlik = $1`, [tp]);
    const kp = await o.ist('POST', `/api/toplanti/${tp}/kapat`, ds, {}); expect(kp.statusCode, kp.body).toBe(200);
    expect((await o.kart('Kapsam Toplantısı Kararı', tp)).sahip_kullanici_ref).toBe(o.K.tu);
    const fk = await o.kart('Fiyat Teklifi Hazırla', ce); expect(fk.ozet).toContain('iki seçenekli'); expect(fk.ozet).not.toContain('Güverte');
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [o.K.ty, `tpl06-bilgi:${tp}`])).rows[0].n).toBe(1);
    expect((await o.ist('GET', u, ds)).json().kararlar).toHaveLength(3);
  });
  it('ekip süre uyarıları proforma ve fatura bilgisi sürelerini verir (T-YG1610)', async () => {
    const d = await dosya(); await o.sup.query(`INSERT INTO kabul_kaydi (dosya_ref, kabul_turu, kaydeden_ref) VALUES ($1,'Nihai Kabul',$2)`, [d.kimlik, o.K.ty]);
    const l = (await o.ist('GET', '/api/muhasebe-ekip-sureleri', await o.gir('my'))).json();
    expect(l.some((x: { kimlik: string }) => x.kimlik === d.kimlik)).toBe(true);
    expect((await o.ist('GET', '/api/muhasebe-ekip-sureleri', await o.gir('ds'))).statusCode).toBe(404);
    { // T-YG1610-BELGE: belge kontrolü kademesindeki masraf fişi Muhasebe ve Finans Uzmanının listesinde
      const r = await o.ist('POST', '/api/masraf', await o.gir('ds'), { tur: 'Yemek', tarih: istanbulBugun(), tutarTl: 400, kur: 40, belgeOzeti: 'F1610' });
      const k = await o.kart('Masraf Fişi', r.json().kimlik); const myR = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Muhasebe ve Finans Uzmanı'`)).rows[0].kimlik;
      await o.sup.query(`UPDATE is_karti SET kademe = array_position(zincir, $2) - 1 WHERE kimlik = $1`, [k.kimlik, myR]);
      expect((await o.ist('GET', '/api/masraf/belge-kontrol', await o.gir('my'))).json().find((x: { kimlik: string }) => x.kimlik === k.kimlik)).toMatchObject({ masraf_turu: 'Yemek', gorsel_var: false });
      expect((await o.ist('GET', '/api/masraf/belge-kontrol', await o.gir('ds'))).statusCode).toBe(404);
    }
  });
  it('muhasebeye iletilen proformada 48 saatte fatura no yoksa Muhasebe ve Finans Uzmanına görev (T-YG546)', async () => {
    const d = await dosya(); const t = await teklifVer(d, 'Yat Sahibi', 1000, 'Taslak', null as never);
    const f = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, muhasebe_iletim_zamani, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',1000,200,1200,'Muhasebeye İletildi', now() - interval '49 hours', $4) RETURNING kimlik`, [`PF-546-${Date.now()}`, d.kimlik, t, o.K.ts])).rows[0].kimlik;
    await proformaSureIsle(o.db);
    expect(await o.kart('Fatura No Bekleniyor', f)).toBeDefined();
  });
});

describe('güvence kesintisi iadesi (YG-838)', () => {
  it('son hakedişten 12 ay sonra Muhasebe ve Finans Uzmanına iade görevi bir kez (T-YG838-IADE)', async () => {
    const d = await o.dosyaAc();
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'Güvence Firma','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-GV${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'Y','K','Kapalı',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON66`, d.kimlik, f, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO hakedis (hakedis_no, is_emri_ref, dosya_ref, sira_no, bu_donem_brut, kumulatif, kesinti, net, statu, giren_ref, olusturma_zamani) VALUES ($1,$2,$3,1,12000,12000,600,11400,'Ödendi',$4, now() - interval '13 months')`, [`${d.dosyaNo}-HK66`, e, d.kimlik, o.K.ds]);
    await riskUyariIsle(o.db); await riskUyariIsle(o.db);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Güvence Kesintisi İadesi' AND nesne_kimligi = $1`, [e])).rows[0].n).toBe(1);
  });
});

describe('kartela eksper raporu (YG-773)', () => {
  it('ayda bir kez TİD bildirimi (T-YG773)', async () => {
    const t0 = new Date('2031-05-03T08:00:00Z');
    expect(await kartelaEksperRaporuIsle(o.db, t0)).toBe(1); expect(await kartelaEksperRaporuIsle(o.db, t0)).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = 'kartela-eksper:2031-04'`, [o.K.tid])).rows[0].n).toBe(1);
  });
});

describe('teklif aritmetik kontrolü ve cetvel değişimi (YG-190, YG-156)', () => {
  it('kalem, ara toplam ve genel toplam tutarsızlığı yakalanır; cetveli değişen teklif engellenir (T-YG190)', async () => {
    const d = await dosya(); const t = await teklifVer(d, 'Yat Sahibi', 1000, 'Taslak', null as never);
    expect(await aritmetikKontrol(o.db, t)).toBeNull();
    await o.sup.query(`UPDATE fiyat_teklifi_kalemi SET tutar_eur = 999 WHERE teklif_ref = $1`, [t]);
    expect(await aritmetikKontrol(o.db, t)).toContain('1. kalemde');
    await o.sup.query(`UPDATE fiyat_teklifi_kalemi SET tutar_eur = 1000 WHERE teklif_ref = $1`, [t]);
    await o.sup.query(`UPDATE fiyat_teklifi SET genel_toplam_eur = 1199.99 WHERE kimlik = $1`, [t]);
    expect(await aritmetikKontrol(o.db, t)).toContain('genel toplam');
    const cv = (await o.sup.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, durum, hazirlayan_ref) VALUES ($1, 1, 'Yerine Geçti', $2) RETURNING kimlik`, [d.kimlik, o.K.tu])).rows[0].kimlik;
    await o.sup.query(`UPDATE fiyat_teklifi SET cetvel_ref = $2 WHERE kimlik = $1`, [t, cv]);
    expect(await cetvelDegistiEngeli(o.db, t)).toContain('Rev.1');
    await o.sup.query(`UPDATE kapsam_cetveli SET durum = 'Onaylı' WHERE kimlik = $1`, [cv]);
    expect(await cetvelDegistiEngeli(o.db, t)).toBeNull();
  });
});

describe('parasal zincir üst kademeleri (YG-165)', () => {
  it('son makam GMY/CEO iken TİD (ticari) ve GMY ara kademe olarak girer; ticari olmayan zincire TİD girmez (T-YG165)', async () => {
    const r = async (x: string) => rolId(o.db, x);
    const tid = await r('Ticari İşler Direktörü'); const gmy = await r('Genel Müdür Yardımcısı'); const mfm = await r('Muhasebe ve Finans Uzmanı');
    expect(await parasalZincir(o.db, ['Muhasebe ve Finans Uzmanı'], 'Ticari İşler Direktörü')).toEqual([mfm, tid]);
    expect(await parasalZincir(o.db, ['Muhasebe ve Finans Uzmanı'], 'Genel Müdür Yardımcısı')).toEqual([mfm, tid, gmy]);
    const z = await parasalZincir(o.db, ['Muhasebe ve Finans Uzmanı'], 'CEO');
    expect(z.slice(0, 3)).toEqual([mfm, tid, gmy]); expect(z).toHaveLength(4);
    expect(await parasalZincir(o.db, ['Operasyon Müdürü'], 'Genel Müdür Yardımcısı')).not.toContain(tid);
  });
});

describe('ödeme takvimi (YG-918)', () => {
  it('vade önerisi, tatil kaydırması, elle kalem, 72 saat uyarısı tek kez, ödendi (T-YG918)', async () => {
    expect(await onerilenVadeler(o.db, new Date('2026-11-17T09:00:00+03:00'))).toEqual({ masraf: '2026-11-21', maas: '2026-12-01' });
    expect(await isGununeKaydir(o.db, '2026-11-22')).toBe('2026-11-23');
    const ts = await o.gir('ts');
    expect((await o.ist('POST', '/api/odeme-takvimi/kalem', await o.gir('ds'), { tur: 'SGK', aciklama: 'Prim', vade: '2026-11-22' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/odeme-takvimi/kalem', ts, { tur: 'Kira', aciklama: 'K', vade: '2026-11-22' })).statusCode).toBe(400);
    const k = (await o.ist('POST', '/api/odeme-takvimi/kalem', ts, { tur: 'SGK', aciklama: 'Ekim primi', tutarTl: 1500, vade: '2026-11-22' })).json();
    expect(k.vade).toBe('2026-11-23');
    const t0 = new Date('2026-11-21T10:00:00+03:00');
    expect(await odemeTakvimiUyariIsle(o.db, t0)).toBeGreaterThan(0); await odemeTakvimiUyariIsle(o.db, t0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [o.K.ts, `odeme-vade-72:SGK:${k.kimlik}`])).rows[0].n).toBe(1);
    expect((await o.ist('GET', '/api/odeme-takvimi', ts)).json().satirlar.some((s: { kimlik?: string }) => s.kimlik === k.kimlik)).toBe(true);
    expect((await o.ist('POST', `/api/odeme-takvimi/kalem/${k.kimlik}/odendi`, ts)).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/odeme-takvimi', ts)).json().satirlar.some((s: { kimlik?: string }) => s.kimlik === k.kimlik)).toBe(false);
  });
});

describe('doğan görev (YG-1465)', () => {
  it('şablon gönderimiyle Dosya Sorumlusuna ilk yanıt süreli görev açılır, aynı gönderimde tekrar açılmaz (T-YG1465)', async () => {
    const { doganGorevAc } = await import('../src/ihbar.js');
    const d = await dosya();
    await o.sup.query(`UPDATE sablon_metni SET dogan_gorev = 'Dosya Sorumlusu – en kısa sürede (üst sınır: öncelik ilk yanıt süresi) arama' WHERE kod = 'BLD-08' AND dil = 'tr'`);
    const t0 = new Date('2026-11-18T10:00:00+03:00');
    expect(await doganGorevAc(o.db, 'BLD-08', d.dosyaNo, 'deneme-1465', t0)).toBe(1);
    expect(await doganGorevAc(o.db, 'BLD-08', d.dosyaNo, 'deneme-1465', t0)).toBe(0);
    const k = await o.kart('Doğan Görev', d.kimlik);
    expect(k.ozet).toBe('En kısa sürede arama') /* CEO 11.12.2026: talimatın ilk harfi büyük */; expect(k.sahip_kullanici_ref).toBe(o.K.ds);
    const oncelik = (await o.sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].oncelik as string;
    expect(new Date(k.son_zaman).getTime() - t0.getTime()).toBe(({ Kritik: 0.5, Yüksek: 2, Normal: 4, Planlı: 8 } as Record<string, number>)[oncelik]! * 3_600_000);
    expect(await doganGorevAc(o.db, 'BLD-01', d.dosyaNo, 'deneme-1465b', t0)).toBe(0);
    await o.sup.query(`UPDATE sablon_metni SET dogan_gorev = 'Dosya Sorumlusu – yanıt gelince en kısa sürede randevuyu kesinleştirmek' WHERE kod = 'BLD-08' AND dil = 'tr'`);
    expect(await doganGorevAc(o.db, 'BLD-08', d.dosyaNo, 'deneme-1465c', t0)).toBe(1);
    expect((await o.kart('Doğan Görev', d.kimlik)).son_zaman).toBeNull();
  });
  it('doğan görevde yarı sürede sahibine uyarı, dolunca Operasyon Müdürüne bildirim; her eşik bir kez (YG-1465)', async () => {
    const { doganGorevAc, doganGorevIsle } = await import('../src/ihbar.js');
    const d = await dosya();
    await o.sup.query(`UPDATE sablon_metni SET dogan_gorev = 'Dosya Sorumlusu – en kısa sürede (üst sınır: öncelik ilk yanıt süresi) arama' WHERE kod = 'BLD-08' AND dil = 'tr'`);
    const t0 = new Date('2026-11-18T10:00:00+03:00');
    expect(await doganGorevAc(o.db, 'BLD-08', d.dosyaNo, 'deneme-1465y', t0)).toBe(1);
    const k = (await o.sup.query(`SELECT kimlik, son_zaman FROM is_karti WHERE tur = 'Doğan Görev' AND nesne_kimligi = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [d.kimlik])).rows[0];
    await o.sup.query(`UPDATE is_karti SET olusturma_zamani = $2 WHERE kimlik = $1`, [k.kimlik, t0]);
    const son = new Date(k.son_zaman).getTime(); const yari = new Date(t0.getTime() + (son - t0.getTime()) / 2 + 60_000);
    const say = async (o_: string) => (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari = $1`, [`${o_}:${k.kimlik}`])).rows[0].n as number;
    await doganGorevIsle(o.db, new Date(t0.getTime() + 60_000)); expect(await say('dogan-yari')).toBe(0);
    await doganGorevIsle(o.db, yari); await doganGorevIsle(o.db, yari); expect(await say('dogan-yari')).toBe(1);
    await doganGorevIsle(o.db, new Date(son + 60_000)); await doganGorevIsle(o.db, new Date(son + 120_000));
    expect(await say('dogan-doldu')).toBeGreaterThan(0);
    const n = await say('dogan-doldu'); await doganGorevIsle(o.db, new Date(son + 180_000)); expect(await say('dogan-doldu')).toBe(n);
    const { kapanisEksikleri } = await import('../src/saha.js'); // YG-1465: açık doğan görevle dosya kapanmaz
    expect((await kapanisEksikleri(o.db, { kimlik: d.kimlik }, null)).some((x) => x.startsWith('Açık Doğan Görev'))).toBe(true); // DGV-1: görev adlarıyla
    await o.sup.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE tur = 'Doğan Görev' AND nesne_kimligi = $1`, [d.kimlik]);
    expect((await kapanisEksikleri(o.db, { kimlik: d.kimlik }, null)).some((x) => x.startsWith('Açık Doğan Görev'))).toBe(false);
  });
});

describe('tedarikçi fatura düzenleme metni (BLD-97, MTN-1)', () => {
  it('onaylı metin sipariş, tarih ve kurla eksiksiz dolar (T-YG1429)', async () => {
    const { metinGetir } = await import('../src/metin.js');
    const m = await metinGetir(o.db, 'BLD-97', 'tr', { 'Sipariş No': 'SP-1', tarih: '10.11.2026', 'kur tarihi': '09.11.2026', kur: '40,1234', tutar: '100,00', 'tutar TL': '4.012,34', 'bağlantı': 'http://x' });
    expect(m).toContain('SP-1 numaralı sipariş'); expect(m).toContain('4.012,34 TL'); expect(m).not.toContain('[');
  });
});

describe('tahsilat vadesi (YG-900)', () => {
  it('sigortada şirketin ödeme günü, en çok 30 gün; yoksa 30 gün; yat sahibinde fatura günü (T-YG900)', async () => {
    const { tahsilatVadeGunu } = await import('../src/ticari.js');
    const d = await dosya();
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi) VALUES ($1, 'Vade Sigorta A.Ş.') ON CONFLICT (dosya_ref) DO UPDATE SET sigortaci_adi = EXCLUDED.sigortaci_adi`, [d.kimlik]);
    expect(await tahsilatVadeGunu(o.db, d.kimlik, 'Sigorta Şirketi')).toBe(30);
    expect(await tahsilatVadeGunu(o.db, d.kimlik, 'Yat Sahibi')).toBe(0);
    const tid = await o.gir('tid');
    expect((await o.ist('POST', '/api/sozlesme-odeme-vadesi', tid, { sigortaci: 'Vade Sigorta A.Ş.', gun: 45, dayanak: 'Yazı' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sozlesme-odeme-vadesi', await o.gir('ds'), { sigortaci: 'Vade Sigorta A.Ş.', gun: 20, dayanak: 'Yazı' })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/sozlesme-odeme-vadesi', tid, { sigortaci: 'vade sigorta a.ş.', gun: 20, dayanak: 'Sigorta şirketi yazısı' })).statusCode).toBe(200);
    expect(await tahsilatVadeGunu(o.db, d.kimlik, 'Sigorta Şirketi')).toBe(20);
  });
});

describe('TCMB döviz kuru (YG-1356, YG-825, YG-955)', () => {
  it('yayın okunur, tekrar yazılmaz, elle giriş TCMB kaydını değiştirmez, çapraz çevrim (T-YG1356)', async () => {
    const xml = `<Tarih_Date Tarih="02.01.2026" Date="01/02/2026"><Currency CrossOrder="0" Kod="USD" CurrencyCode="USD"><ForexBuying>40.0000</ForexBuying><ForexSelling>40.5000</ForexSelling></Currency><Currency CrossOrder="9" Kod="EUR" CurrencyCode="EUR"><ForexBuying>45.0000</ForexBuying><ForexSelling>45.0000</ForexSelling></Currency></Tarih_Date>`;
    expect(await tcmbKurIsle(o.db, async () => xml)).toBe(2); expect(await tcmbKurIsle(o.db, async () => xml)).toBe(0);
    expect(await tcmbKurIsle(o.db, async () => { throw new Error('erişim yok'); })).toBe(0);
    expect((await kurGetir(o.db, 'EUR', '2026-01-05'))?.kur).toBe(45);
    expect(await eurCevir(o.db, 900, 'USD', '2026-01-02')).toBe(810);
    expect(await eurCevir(o.db, 900, 'GBP', '2026-01-02')).toBeNull();
    expect((await o.ist('POST', '/api/doviz-kuru', await o.gir('ds'), { tarih: '2026-01-02', pb: 'GBP', satis: 50 })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/doviz-kuru', await o.gir('ts'), { tarih: '2026-01-02', pb: 'EUR', satis: 50 })).statusCode).toBe(409);
    expect((await o.ist('POST', '/api/doviz-kuru', await o.gir('ts'), { tarih: '2026-01-02', pb: 'GBP', satis: 54 })).statusCode).toBe(200);
    expect(await eurCevir(o.db, 900, 'GBP', '2026-01-02')).toBe(1080);
    // YG-875 (T-YG875): fatura kuru önceki iş günü kaydından kopyalanır; farklı elle değer reddedilir; kayıt yoksa elle kabul edilir
    expect(await faturaKuru(o.db, '2026-01-05')).toEqual({ kur: 45, tarih: '2026-01-02', kaynak: 'TCMB' });
    // EKSD-10 (CEO 22.12.2026): hakediş formu fatura tarihinin kurunu salt okunur gösterir
    expect((await o.ist('GET', '/api/doviz-kuru/fatura?tarih=2026-01-05', await o.gir('ds'))).json()).toMatchObject({ kur: 45, tarih: '2026-01-02' });
    expect((await o.ist('GET', '/api/doviz-kuru/fatura?tarih=x', await o.gir('ds'))).statusCode).toBe(400);
    expect(await faturaKuru(o.db, '2026-01-05', { kur: 46, tarih: '2026-01-02' })).toHaveProperty('hata');
    expect(await faturaKuru(o.db, '2026-03-05', { kur: 47.5, tarih: '2026-03-04' })).toEqual({ kur: 47.5, tarih: '2026-03-04', kaynak: 'Elle' });
    expect(await faturaKuru(o.db, '2026-03-05')).toHaveProperty('hata');
    expect((await o.ist('GET', '/api/doviz-kurlari', await o.gir('ds'))).json().map((x: { pb: string }) => x.pb)).toEqual(['EUR', 'USD', 'GBP']);
    // YG-236 (T-YG236): teklif gönderilince o günkü EUR satış kuru teklife yazılır
    const tk = await teklifVer(await dosya(), 'Yat Sahibi', 1000, 'Taslak', null as never);
    await o.sup.query(`UPDATE fiyat_teklifi SET statu = 'Gönderildi' WHERE kimlik = $1`, [tk]);
    expect(Number((await o.sup.query(`SELECT teklif_kuru FROM fiyat_teklifi WHERE kimlik = $1`, [tk])).rows[0].teklif_kuru)).toBeGreaterThan(0);
  });
});

describe('teslim kilidi (YG-087, YG-910, YG-216)', () => {
  it('bireyselde bakiye teslimi durdurur; sigortada vade engellemez; GMY istisnası açar; ONY-27 gider', async () => {
    const d = await dosya(); const t = await teklifVer(d, 'Yat Sahibi');
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',100,20,120,'Faturalandı',current_date,$4)`, [`${d.dosyaNo}-OT01`, d.kimlik, t, o.K.ts]);
    expect(await teslimEngeli(o.db, d.kimlik)).toContain('120,00 EUR');
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/teslim-durumu`, await o.gir('ds'))).json().engel).toContain('Ödeme bekleniyor');
    await o.sup.query(`UPDATE dosya SET asama = 'Teslim' WHERE kimlik = $1`, [d.kimlik]);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teslim`, await o.gir('ds'))).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teslim-istisnasi`, await o.gir('tu'), { gerekce: 'Özel durum' })).statusCode).toBe(403); // DNT-144
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teslim-istisnasi`, await o.gir('ds'), { gerekce: 'Özel durum' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teslim-istisnasi`, await o.gir('ds'), { gerekce: 'Tekrar' })).statusCode).toBe(409);
    await o.karar((await o.kart('Teslim İstisnası', d.kimlik)).kimlik, 'gmy', 'Onayla');
    expect(await teslimEngeli(o.db, d.kimlik)).toBeNull();
    { // YG-1434: teknik kabulsüz onarım iş emri veya sonuçlanmamış test teslimi kilitler (istisna açmaz)
      const ie = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) SELECT $1, 'ON', $2, (SELECT kimlik FROM kurulus LIMIT 1), 'Tesis', 'Deneme', 'Tamamlandı', $3 RETURNING kimlik`, [`${d.dosyaNo}-ONT1`, d.kimlik, o.K.ds])).rows[0].kimlik;
      expect(await teslimEngeli(o.db, d.kimlik)).toContain('teknik kabulü'); await o.sup.query(`UPDATE is_emri SET teknik_kabul_sonucu = 'Kabul' WHERE kimlik = $1`, [ie]);
      expect(await teslimEngeli(o.db, d.kimlik)).toBeNull();
    }
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teslim`, await o.gir('ds'), { teslimEden: o.K.ds })).json().hata).toContain('Teknik Uzman'); // YG-1434: DS teslim eden olamaz
    await o.sup.query(`UPDATE dosya SET tahmini_teslim_tarihi = current_date + 5 WHERE kimlik = $1`, [d.kimlik]);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/teslim`, await o.gir('ds'));
    expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT teslim_eden_ref, teslim_eden_rolu, baslatan_ref FROM teslim_kaydi WHERE dosya_ref = $1`, [d.kimlik])).rows[0]).toEqual({ teslim_eden_ref: o.K.tu, teslim_eden_rolu: 'Teknik Uzman', baslatan_ref: o.K.ds });
    // H15 (Bölüm 4.2): teslim formu varsayılanlarla gelir; süre değerlendirmesi "Uzama Yok", alıcı yat sahibinin portal hesabıyla doğrulanmış ve Teslime Hazır bildirimi yapılmış olur.
    expect((await o.sup.query(`SELECT sonuc FROM teslim_sure_degerlendirmesi WHERE dosya_ref = $1`, [d.kimlik])).rows.map((x) => x.sonuc)).toEqual(['Uzama Yok']);
    expect((await o.sup.query(`SELECT yontem FROM teslim_alici_dogrulama WHERE dosya_ref = $1`, [d.kimlik])).rows.map((x) => x.yontem)).toEqual(['Portal Hesabı']);
    expect((await o.sup.query(`SELECT teslime_hazir_zamani FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].teslime_hazir_zamani).not.toBeNull();
    { // YG-1434: Teknik Uzman ve Saha Koordinatörü yoksa sıra Çözüm Ortağı ekip liderine geçer
      const { teslimEdenAdaylari } = await import('../src/teslim_ek.js');
      expect((await teslimEdenAdaylari(o.db, d.kimlik))!.rol).toBe('Teknik Uzman');
      await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND rol IN ('Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL`, [d.kimlik]);
      const fu = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) SELECT 'Dış Kullanıcı', 'İş Birliği Firması', 'Ekip Lideri', 'el1434@deneme.yatonet.local', 'el1434@deneme.yatonet.local', parola_ozeti, dogrulama_yontemi FROM kullanici_hesabi WHERE kimlik = $1 RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) SELECT kurulus_ref, $2 FROM is_emri WHERE dosya_ref = $1 LIMIT 1`, [d.kimlik, fu]);
      const a = await teslimEdenAdaylari(o.db, d.kimlik);
      expect(a!.rol).toBe('Çözüm Ortağı Ekip Lideri'); expect(a!.kisiler.map((x) => x.kullanici)).toContain(fu);
    }
    const e = (await o.sup.query(`SELECT baslik, metin, kutular FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27'`, [d.kimlik])).rows[0];
    expect(e.baslik).toContain(d.dosyaNo); expect(e.metin).not.toContain('Kutu'); expect(e.kutular[0].ad).toContain('teslim aldım'); expect(e.kutular[0].ad).not.toContain('[');
    const s = await dosya('Sigorta Şirketi'); const ts = await teklifVer(s, 'Sigorta Şirketi');
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Sigorta Şirketi',100,20,120,'Faturalandı',current_date,$4)`, [`${s.dosyaNo}-PF01`, s.kimlik, ts, o.K.ts]);
    expect(await teslimEngeli(o.db, s.kimlik)).toBeNull();
  });
  it('hacizli yat değerlendirme olmadan teslim edilemez', async () => {
    const d = await dosya(); await o.sup.query(`UPDATE yat SET takyidat = '{Haciz}' WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    expect(await teslimEngeli(o.db, d.kimlik)).toContain('Hukuk');
  });
  it('kapalıya geçişte tahsilat ve firma ödemesi aranır (YG-067)', async () => {
    const d = await dosya(); const t = await teklifVer(d, 'Yat Sahibi'); const c = await o.gir('ds');
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',100,20,120,'Faturalandı',current_date,$4)`, [`${d.dosyaNo}-OT01`, d.kimlik, t, o.K.ts]);
    await o.sup.query(`UPDATE dosya SET statu = 'Teknik Kapalı' WHERE kimlik = $1`, [d.kimlik]);
    const e = await o.ist('POST', `/api/dosya/${d.kimlik}/kapanis`, c, { cikis: 'Kapalı', neden: 'Müşteri Vazgeçti', yetkiKapsam: true, uygulama: true, testKabul: true, acikKonu: true, garanti: true, arsiv: true, yazismaBeyani: true });
    expect(e.statusCode).toBe(409); expect(e.json().eksikler).toContain('Tahsilat Bekliyor');
  });
});

describe('hakediş ve firma ödemesi (YG-829, YG-834, YG-836, YG-838, YG-928)', () => {
  // YG-837: hakediş aylık verildiği için iş emri bir ay önce başlamış sayılır.
  const isEmri = async (bedel: number, baslangic = "current_date - 40") => {
    const d = await dosya();
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, statu, teknik_kabul_sonucu, hazirlayan_ref, baslangic_tarihi) VALUES ($1,'ON',$2,$3,'Y','K',$4,'Aktif','Kabul',$5,${baslangic}) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, firma, bedel, o.K.oy])).rows[0];
    // HKD-2: ara hakediş doğrulanmış ilerlemeyle sınırlı; bu bloktaki iş emirlerinde tek kalem tam doğrulanmış (ilerleme %100), tavan bedelin yarısı.
    await o.sup.query(`INSERT INTO is_emri_kalemi (is_emri_ref, aciklama, miktar, birim, gerceklesen_miktar) VALUES ($1, 'Onarım', 1, 'adet', 1)`, [e.kimlik]);
    return { d, e: e.kimlik as string };
  };
  it('kanıt zorunlu ve tek; kümülatif bedeli aşamaz; kesinti 10.000 üstünde', async () => {
    const { d, e } = await isEmri(12000); const u = `/api/firma-portal/is-emri/${e}/hakedis`;
    const yukle = async () => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=K${Math.random()}.pdf&tur=${encodeURIComponent('İş Emri Kanıtı')}&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${e}&kaynak=Elden&dosya=k.pdf`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: firmaC }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };
    const b1 = await yukle(); const b2 = await yukle();
    expect((await o.ist('POST', u, firmaC, { brut: 100 })).statusCode).toBe(400);
    await o.sup.query(`INSERT INTO faturasiz_is_bildirimi (kaynak_turu, kaynak_ref, dosya_ref, neden, esas_tarih, kur, kur_tarihi, kur_kaynagi, tutar_eur) VALUES ('İş Emri', $1, $2, 'Garanti', '2026-01-05', 44.25, '2026-01-02', 'TCMB', 1000)`, [e, d.kimlik]);
    // HKD-1 (CEO 30.12.2026): fatura no, tarih ve kur hakedişte alınmaz (tek giriş yeri Fatura Bilgisi; DNT-23 testi); gönderilse de yazılmaz.
    const r = await o.ist('POST', u, firmaC, { brut: 1000, belge: b1, faturaNo: 'F-1', faturaTarihi: '2026-01-05', faturaKuru: 99 });
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ hakedisNo: `${d.dosyaNo}-HK01`, kesinti: 50, net: 950 });
    expect((await o.sup.query(`SELECT firma_fatura_no, firma_fatura_tarihi, firma_fatura_kuru FROM hakedis WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ firma_fatura_no: null, firma_fatura_tarihi: null, firma_fatura_kuru: null });
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${e}`, firmaC)).json().faturaBildirimi).toEqual({ tarih: '2026-01-05', kur: 44.25 }); // Hakediş formunda salt okunur
    expect((await o.ist('POST', u, firmaC, { brut: 100, belge: b1 })).json().hata).toContain('Aynı kanıt');
    expect((await o.ist('POST', u, firmaC, { brut: 5000.01, belge: b2 })).json().hata).toContain('En çok 5.000,00 EUR ara hakediş verebilirsiniz'); // HKD-2: yarı tavan 6.000,00 − 1.000,00
  });
  it('hakediş aylık ya da 20.000 EUR dilimle; bedeli tamamlayan son hakediş beklemez (YG-837)', async () => {
    const { d, e } = await isEmri(50000, 'current_date'); const u = `/api/firma-portal/is-emri/${e}/hakedis`;
    const bl = async () => o.belge(d.kimlik, 'ds');
    expect((await o.ist('POST', u, firmaC, { brut: 5000, belge: await bl() })).json().hata).toContain('dilimlerle');
    expect((await o.ist('POST', u, firmaC, { brut: 20000, belge: await bl() })).json().tur).toBe('Ara Hakediş'); // YG-1430: tek ekran, ara/nihai
    expect((await o.ist('POST', u, firmaC, { brut: 5000, belge: await bl() })).json().hata).toContain('dilimlerle');
    // HKD-1: iş tamamlanınca nihai hakediş kalan tutarın tamamıdır (firmanın yazdığı tutar yok sayılır); V-342 beklemez.
    await o.sup.query(`UPDATE is_emri SET statu = 'Tamamlandı' WHERE kimlik = $1`, [e]);
    const nh = await o.ist('POST', u, firmaC, { brut: 1, belge: await bl() }); expect(nh.json().tur).toBe('Nihai Hakediş');
    expect(Number((await o.sup.query(`SELECT bu_donem_brut FROM hakedis WHERE kimlik = $1`, [nh.json().kimlik])).rows[0].bu_donem_brut)).toBe(30000);
    expect((await o.ist('POST', u, firmaC, { brut: 1, belge: await bl() })).json().hata).toContain('nihai hakedişi verilmiştir');
  });
  it('DNT-20f: Saha Koordinatörü yoksa Dosya Sorumlusu hakedişi gerekçesiyle iade eder; gerekçesiz iade edilmez', async () => {
    const { d, e } = await isEmri(5000); const b1 = await o.belge(d.kimlik, 'ds');
    const h = (await o.ist('POST', `/api/firma-portal/is-emri/${e}/hakedis`, firmaC, { brut: 1000, belge: b1, faturaNo: `F-${Math.random()}` })).json().kimlik;
    const ds = await o.gir('ds');
    const r0 = await o.ist('POST', `/api/hakedis/${h}/dogrula`, ds, { karar: 'Reddet' }); expect(r0.statusCode).toBe(400); expect(r0.json().hata).toContain('gerekçe');
    const r = await o.ist('POST', `/api/hakedis/${h}/dogrula`, ds, { karar: 'Reddet', gerekce: 'Kanıt fotoğrafı eksik' }); expect(r.statusCode, r.body).toBe(200); expect(r.json().statu).toBe('Reddedildi');
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Hakediş Gerekçeyle İade Edildi' AND nesne_kimligi = $1`, [h])).rows[0].n).toBe(1);
  });
  it('Statik 49: Saha Koordinatörü atanınca açık Hakediş Doğrulama kartı ona geçer; doğrulamayı o yapar', async () => {
    const { d, e } = await isEmri(5000); const b1 = await o.belge(d.kimlik, 'ds');
    const h = (await o.ist('POST', `/api/firma-portal/is-emri/${e}/hakedis`, firmaC, { brut: 1000, belge: b1, faturaNo: `F-${Math.random()}` })).json().kimlik;
    expect((await o.kart('Hakediş Doğrulama', h)).sahip_kullanici_ref).toBe(o.K.ds);
    const ra = (await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Saha Koordinatörü' RETURNING kimlik`, [o.K.tu])).rows[0].kimlik; // kadroda Saha Koordinatörü yok; geçici rol, sonunda kapatılır
    const a = await o.ata(d.kimlik, 'tu', 'Saha Koordinatörü', 'tm'); expect(a.statusCode, a.body).toBe(200);
    expect((await o.kart('Hakediş Doğrulama', h))).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.tu });
    expect((await o.ist('POST', `/api/hakedis/${h}/dogrula`, await o.gir('ds'))).statusCode).toBe(403);
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL`, [d.kimlik]); // sonraki sınamalar Saha Koordinatörsüz kurgudadır
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kimlik = $1`, [ra]);
  });
  it('doğrulama: Saha yoksa DS; talimat kapıları: fatura, IBAN, SGK; ikili onay; plan 120 gün', async () => {
    const { d, e } = await isEmri(5000); const b1 = await o.belge(d.kimlik, 'ds');
    await o.sup.query(`UPDATE kurulus SET yurt_disi_firma = true WHERE kimlik = $1`, [firma]); // MC-9
    const h = (await o.ist('POST', `/api/firma-portal/is-emri/${e}/hakedis`, firmaC, { brut: 1000, belge: b1, faturaNo: `F-${Math.random()}` })).json().kimlik;
    await o.sup.query(`UPDATE hakedis SET firma_fatura_no = $2 WHERE kimlik = $1`, [h, `F-${Math.random()}`]); // HKD-1: fatura Fatura Bilgisi adımında girilir; kapı sırası için yalnız numara
    expect((await o.kart('Sorumlu Sıfatıyla KDV Beyanı', h))?.ozet).toContain('2 No.lu KDV'); await o.sup.query(`UPDATE kurulus SET yurt_disi_firma = false WHERE kimlik = $1`, [firma]);
    const ts = await o.gir('ts');
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('doğrulanmamıştır');
    { const k = await o.kart('Hakediş Doğrulama', h); expect(k?.durum).toBe('Bekliyor'); expect(k.sahip_kullanici_ref).toBe(o.K.ds); } // DNT-121
    expect((await o.ist('POST', `/api/hakedis/${h}/dogrula`, await o.gir('tu'))).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/hakedis/${h}/dogrula`, await o.gir('ds'))).json().statu).toBe('Doğrulandı');
    expect((await o.kart('Hakediş Doğrulama', h)).durum).toBe('Tamamlandı');
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('IBAN');
    const sc = await o.gir('sc');
    expect((await o.ist('POST', `/api/firma/${firma}/iban`, sc, { iban: 'TR000000000000000000000000' })).statusCode).toBe(400);
    const ib = (await o.ist('POST', `/api/firma/${firma}/iban`, sc, { iban: IBAN_OK })).json().kimlik;
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('IBAN');
    expect((await o.ist('POST', `/api/banka-hesabi/${ib}/teyit`, await o.gir('mfy'), { kanal: 'e-posta' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/banka-hesabi/${ib}/teyit`, await o.gir('mfy'), { kanal: 'Sicildeki numaradan geri arama' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('IBAN'); // geri arama tek başına geçerli kılmaz
    const ibk = await o.kart('Banka Hesabı Onayı', ib); expect((await o.zincirYurut(ibk.kimlik, ['mfy'])).at(-1)).toBe('Ticari İşler Direktörü'); // R01: firma banka hesabında ikinci onay (eski MF Müdürü) Ticari İşler Direktöründe
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('SGK');
    await o.ist('POST', `/api/firma/${firma}/belge`, sc, { tur: 'SGK Borcu Yoktur Yazısı', bitis: '2099-01-01' });
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('Vergi borcu'); // YG-341
    await o.ist('POST', `/api/firma/${firma}/belge`, sc, { tur: 'Vergi Borcu Yoktur Yazısı' });
    expect((await o.sup.query(`SELECT gecerlilik_bitis - (now() AT TIME ZONE 'Europe/Istanbul')::date g FROM sicil_belgesi WHERE kurulus_ref = $1 AND tur = 'Vergi Borcu Yoktur Yazısı'`, [firma])).rows[0].g).toBe(730);
    // YG-846: firma faturası Esas Müşteri Faturası ile aynı tarih ve kurda
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('tarih ve kuru');
    const fu = `/api/firma-portal/hakedis/${h}/fatura`; const fn = `F-${Math.random()}`;
    expect((await o.ist('POST', fu, firmaC, { no: fn })).statusCode).toBe(400);
    // EKSD-10, DNT-22b: Fatura Düzenleme Bildirimi gelmeden firma faturası girilmez; kur firmadan alınmaz
    { const r0 = await o.ist('POST', fu, firmaC, { no: fn, tarih: '2026-11-02' }); expect(r0.statusCode).toBe(409); expect(r0.json().hata).toContain('Fatura Düzenleme Bildirimi'); }
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('tarih ve kuru');
    { // YG-1482: faturasız işte (garanti, iptal) esas, fatura düzenleme bildirimindeki teknik kabul tarihi ve kurudur; müşteri faturası beklenmez
      const fb = await o.sup.query(`INSERT INTO faturasiz_is_bildirimi (kaynak_turu, kaynak_ref, dosya_ref, neden, esas_tarih, kur, kur_tarihi, kur_kaynagi, tutar_eur) SELECT 'İş Emri', is_emri_ref, dosya_ref, 'Garanti', '2026-11-03', 40.6, '2026-11-02', 'TCMB', 1000 FROM hakedis WHERE kimlik = $1 RETURNING kimlik`, [h]);
      { const r1 = await o.ist('POST', fu, firmaC, { no: fn, tarih: '2026-11-02' }); expect(r1.statusCode).toBe(400); expect(r1.json().hata).toContain('03.11.2026'); }
      { const r1 = await o.ist('POST', fu, firmaC, { no: fn, tarih: '2026-11-03', kur: 99 }); expect(r1.statusCode, r1.body).toBe(200); expect(r1.json().kur).toBe(40.6); }
      expect(Number((await o.sup.query(`SELECT firma_fatura_kuru FROM hakedis WHERE kimlik = $1`, [h])).rows[0].firma_fatura_kuru)).toBe(40.6);
      await o.sup.query(`UPDATE faturasiz_is_bildirimi SET kur = 40.7 WHERE kimlik = $1`, [fb.rows[0].kimlik]); // bildirim sonradan düzeltilirse ödeme kapısı farkı yakalar
      expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('bildirimindeki');
      await o.sup.query(`DELETE FROM faturasiz_is_bildirimi WHERE kimlik = $1`, [fb.rows[0].kimlik]);
    }
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('Esas Müşteri');
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_no, fatura_tarihi, kur, kur_tarihi, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',1000,0,1000,'Faturalandı',$4,'2026-11-02',40.5,'2026-10-30','2026-11-02',$5)`, [`PF-${d.dosyaNo}`, d.kimlik, await teklifVer(d, 'Yat Sahibi'), `MF-${d.dosyaNo}`, o.K.ts]);
    expect((await o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)).json().hata).toContain('aynı değildir');
    expect((await o.ist('POST', fu, firmaC, { no: fn, tarih: '2026-11-02' })).statusCode).toBe(200);
    // YG-420 (T-YG420): Muhasebe ve Finans Uzmanı faturayı gerekçeyle iade eder; firma yeniden girer.
    const iu = `/api/hakedis/${h}/fatura-iade`;
    expect((await o.ist('POST', iu, await o.gir('ds'), { gerekce: 'G' })).statusCode).toBe(403);
    expect((await o.ist('POST', iu, ts, {})).statusCode).toBe(400);
    expect((await o.ist('POST', iu, ts, { gerekce: 'Unvan hatalı' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT firma_fatura_no, fatura_iade_gerekcesi FROM hakedis WHERE kimlik = $1`, [h])).rows[0]).toEqual({ firma_fatura_no: null, fatura_iade_gerekcesi: 'Unvan hatalı' });
    expect((await o.ist('POST', iu, ts, { gerekce: 'G' })).statusCode).toBe(409);
    expect((await o.ist('POST', fu, firmaC, { no: fn, tarih: '2026-11-02' })).statusCode).toBe(200);
    // DNT-28: aynı anda iki talimat isteği firmaya çift ödeme açmaz; biri kabul, diğeri 409
    const [r1, r2] = await Promise.all([o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts), o.ist('POST', `/api/hakedis/${h}/odeme-talimati`, ts)]);
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 409]); const r = r1.statusCode === 200 ? r1 : r2;
    expect((await o.sup.query(`SELECT count(*)::int n FROM odeme_talimati WHERE hakedis_ref = $1`, [h])).rows[0].n).toBe(1);
    expect(r.statusCode, r.body).toBe(200); expect(r.json().tahsilataBagli).toBe(false);
    const k = await o.kart('Firma Ödeme Talimatı', r.json().kimlik);
    expect(k.zincir).toHaveLength(1); // R01: Uzman hazırlar, ikinci kontrol ve onay Ticari İşler Direktöründe (eski Müdür ara kademesi kalktı)
    expect((await o.karar(k.kimlik, 'mfm', 'Onayla')).statusCode).toBe(403);
    expect((await o.karar(k.kimlik, 'tid', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM odeme_talimati WHERE kimlik = $1`, [r.json().kimlik])).rows[0].durum).toBe('Onaylandı');
    expect((await o.ist('POST', iu, ts, { gerekce: 'G' })).statusCode).toBe(409); // talimat açıldıktan sonra iade yok
    // Ödeme kaydı odeme.test.ts: V-131, YG-830
    const u = `/api/firma-odemeleri/${r.json().kimlik}/odendi`; const my = await o.gir('my');
    expect((await o.ist('POST', u, await o.gir('ds'), { referans: 'B1' })).statusCode).toBe(404);
    expect((await o.ist('POST', u, ts, { referans: 'B1' })).json().hata).toContain('hazırlayan');
    expect((await o.ist('POST', u, await o.gir('tid'), { referans: 'B1' })).statusCode).toBe(404); // R01: onaylayan Direktör ödeme kaydı yapamaz
    expect((await o.ist('POST', u, await o.gir('mfm'), { referans: 'B1' })).json().hata).toContain('planı tarihi'); // başka Uzman görev ayrılığından geçer; liste ayrıca onaylanmaz (SDL-M3), plan tarihine takılır
    expect((await o.ist('GET', '/api/firma-odemeleri', my)).json().some((x: { kimlik: string }) => x.kimlik === r.json().kimlik)).toBe(true);
  });
  // DNT-23 (EKSD-10, DNT-22b): bildirim çoğunlukla hakedişten sonra gelir; firma portalı iş emri ayrıntısında gönderilen hakedişleri bildirim tarih ve kuruyla
  // listeler, ana sayfadaki Sıradaki Adım "Fatura Bilgisi" bekleyenini gösterir; fatura tarihi bildirimdeki tarihle aynı olmalı, kur bildirimden yazılır.
  it('DNT-23: firma portalında gönderilen hakedişin Fatura Bilgisi; yanlış tarih reddedilir, bildirimdeki kur yazılır', async () => {
    const { d, e } = await isEmri(5000); const b1 = await o.belge(d.kimlik, 'ds');
    { // T3-111: durdurulmuş iş emrine hakediş gönderilmez (sunucu denetimi)
      const s0 = (await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [e])).rows[0].statu; await o.sup.query(`UPDATE is_emri SET statu = 'Durduruldu' WHERE kimlik = $1`, [e]);
      const r = await o.ist('POST', `/api/firma-portal/is-emri/${e}/hakedis`, firmaC, { brut: 1000, belge: b1 }); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('durdurulmuşken');
      await o.sup.query(`UPDATE is_emri SET statu = $2 WHERE kimlik = $1`, [e, s0]); }
    const h = (await o.ist('POST', `/api/firma-portal/is-emri/${e}/hakedis`, firmaC, { brut: 1000, belge: b1 })).json().kimlik as string;
    type Hk = { kimlik: string; hakedisNo: string; statu: string; faturaNo: string | null; faturaTarihi: string | null; faturaBekleniyor: boolean; iadeGerekcesi: string | null; faturaBildirimi: { tarih: string; kur: number } | null };
    const ie = async () => (await o.ist('GET', `/api/firma-portal/is-emri/${e}`, firmaC)).json().hakedisler as Hk[];
    const bek = async () => ((await o.ist('GET', '/api/firma-portal/bekleyenler', firmaC)).json() as { tur: string; baslik: string; isEmri: string | null }[]).filter((x) => x.tur === 'Fatura Bilgisi' && x.isEmri === e);
    // Bildirim gelmeden: hakediş listede, fatura bekleniyor ama Fatura Bilgisi alanı açılmaz ve firmadan beklenen iş yoktur
    expect(await ie()).toEqual([expect.objectContaining({ kimlik: h, hakedisNo: `${d.dosyaNo}-HK01`, statu: 'Doğrulama Bekliyor', faturaNo: null, faturaBekleniyor: true, faturaBildirimi: null })]);
    expect(await bek()).toEqual([]);
    await o.sup.query(`INSERT INTO faturasiz_is_bildirimi (kaynak_turu, kaynak_ref, dosya_ref, neden, esas_tarih, kur, kur_tarihi, kur_kaynagi, tutar_eur) VALUES ('İş Emri', $1, $2, 'Garanti', '2026-11-03', 40.6, '2026-11-02', 'TCMB', 1000)`, [e, d.kimlik]);
    expect((await ie())[0]!.faturaBildirimi).toEqual({ tarih: '2026-11-03', kur: 40.6 });
    expect((await bek()).map((x) => x.baslik)).toEqual([expect.stringContaining(`${d.dosyaNo}-HK01`)]);
    const fu = `/api/firma-portal/hakedis/${h}/fatura`; const no = `FRM-${Math.random()}`;
    // Yanlış tarih reddedilir; beklenen tarih hata metninde yazar, hakediş değişmez
    { const r = await o.ist('POST', fu, firmaC, { no, tarih: '2026-11-04' }); expect(r.statusCode).toBe(400); expect(r.json().hata).toContain('03.11.2026'); }
    expect((await o.sup.query(`SELECT firma_fatura_no FROM hakedis WHERE kimlik = $1`, [h])).rows[0].firma_fatura_no).toBeNull();
    expect((await o.ist('POST', fu, firmaC, { no, tarih: '2026-11-03', belge: randomUUID() })).statusCode).toBe(400); // PDF bu iş emrine yüklenmiş olmalı
    const pdf = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=F${Math.random()}.pdf&tur=${encodeURIComponent('Firma Faturası')}&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${e}&kaynak=Elden&dosya=f.pdf`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: firmaC }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) });
    expect(pdf.statusCode, pdf.body).toBe(200);
    // Doğru tarihle gönderim: kur firmadan alınmaz, bildirimdeki kur yazılır; PDF hakedişe bağlanır
    { const r = await o.ist('POST', fu, firmaC, { no, tarih: '2026-11-03', kur: 99, belge: pdf.json().belge }); expect(r.statusCode, r.body).toBe(200); expect(r.json().kur).toBe(40.6); }
    expect((await o.sup.query(`SELECT firma_fatura_no, firma_fatura_tarihi::text t, firma_fatura_kuru::float8 k, firma_fatura_belge_ref::text b FROM hakedis WHERE kimlik = $1`, [h])).rows[0]).toEqual({ firma_fatura_no: no, t: '2026-11-03', k: 40.6, b: pdf.json().belge });
    expect(await ie()).toEqual([expect.objectContaining({ faturaNo: no, faturaTarihi: '2026-11-03', faturaBekleniyor: false, faturaBildirimi: null })]);
    expect(await bek()).toEqual([]);
    // YG-420: iade fatura bilgisiyle PDF bağını da boşaltır; Fatura Bilgisi alanı gerekçeyle yeniden açılır
    expect((await o.ist('POST', `/api/hakedis/${h}/fatura-iade`, await o.gir('ts'), { gerekce: 'Unvan hatalı' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT firma_fatura_belge_ref FROM hakedis WHERE kimlik = $1`, [h])).rows[0].firma_fatura_belge_ref).toBeNull();
    expect((await ie())[0]).toMatchObject({ faturaBekleniyor: true, iadeGerekcesi: 'Unvan hatalı', faturaBildirimi: { tarih: '2026-11-03', kur: 40.6 } });
    expect(await bek()).toHaveLength(1);
  });
});

describe('izin ve masraf (YG-920, YG-921, YG-948, YG-951)', () => {
  it('bakiye tanımsız ve yetersiz reddedilir; açık dosyada vekil zorunlu; onayda bakiye düşer', async () => {
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE kullanici_ref = $1`, [o.K.ik]);
    const c = await o.gir('ik'); const I = { tur: 'Yıllık', baslangic: '2027-03-01', bitis: '2027-03-05' };
    expect((await o.ist('POST', '/api/izin', c, I)).statusCode).toBe(409);
    await o.sup.query(`INSERT INTO izin_bakiyesi VALUES ($1, 2027, 14, 12)`, [o.K.ik]);
    expect((await o.ist('POST', '/api/izin', c, I)).json().hata).toContain('kalan 2');
    await o.sup.query(`UPDATE izin_bakiyesi SET kullanilan = 0, hak = 20 WHERE personel_ref = $1`, [o.K.ik]);
    const r = await o.ist('POST', '/api/izin', c, { ...I, bolunmus: true });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().gun).toBe(5);
    const k = await o.kart('İzin Talebi', r.json().kimlik);
    expect(k.ozet).toBe('5 gün'); expect(k.zincir).toHaveLength(1); // SDL-M7: 5 iş gününü aşmayan izin tek kademe (bağlı yönetici)
    // YG-1057 (T-YG1057): 10 gün ve üzeri izinde rol vekâleti yoksa amir kararı durur
    { const { KAPANIS } = await import('../src/kapanis.js'); const iz = (await o.sup.query(`INSERT INTO izin_talebi (personel_ref, izin_turu, baslangic, bitis, gun, durum) VALUES ($1,'Yıllık','2027-06-01','2027-06-14',10,'Birim Amirinde') RETURNING kimlik`, [o.K.ik])).rows[0].kimlik;
      const cl = await o.db.connect(); try { await expect(KAPANIS.get('İzin Talebi')!(cl, { nesne_kimligi: iz, ozet: null }, 'Onaya Gönder', o.K.tid!)).rejects.toThrow('rol vekâleti'); } finally { cl.release(); }
      await o.sup.query(`DELETE FROM izin_talebi WHERE kimlik = $1`, [iz]); }
    const ikm = (await o.sup.query(`SELECT 1 FROM rol WHERE rol_adi = 'İnsan Kaynakları Uzmanı'`)).rowCount; expect(ikm).toBe(1);
    expect((await o.sup.query(`SELECT durum FROM izin_talebi WHERE kimlik = $1`, [r.json().kimlik])).rows[0].durum).toBe('Birim Amirinde');
    expect(k.zincir[0]).not.toBe((await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'İnsan Kaynakları Uzmanı'`)).rows[0].kimlik); // KT-1
    expect((await o.sup.query(`SELECT kullanilan FROM izin_bakiyesi WHERE personel_ref = $1`, [o.K.ik])).rows[0].kullanilan).toBe(0);
    const d = await dosya();
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET kullanici_ref = $2 WHERE dosya_ref = $1 AND rol = 'Dosya Sorumlusu'`, [d.kimlik, o.K.ik]);
    expect((await o.ist('POST', '/api/izin', c, { tur: 'Mazeret', baslangic: '2027-04-05', bitis: '2027-04-05' })).json().hata).toContain('vekil');
  });
  it('masraf: limit, 30 gün, belgesiz ve mükerrer', async () => {
    const c = await o.gir('ds'); const bug = istanbulBugun(); const M = { tur: 'Yemek', tarih: bug, tutarTl: 2000, kur: 40, belgeOzeti: 'F1' };
    expect((await o.ist('POST', '/api/masraf', c, { ...M, belgeOzeti: '' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/masraf', c, { ...M, tarih: '2020-01-01' })).statusCode).toBe(409);
    const r = await o.ist('POST', '/api/masraf', c, M);
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ odenecek: 25, kesilen: 25 });
    expect((await o.ist('POST', '/api/masraf', c, M)).statusCode).toBe(409);
    { // T-YG920-TASLAK: taslak fiş onaya düşmez, gönderilince kart açılır; hatırlatma 14'ünde
      const ts = await o.ist('POST', '/api/masraf', c, { ...M, belgeOzeti: 'F920T', taslak: true });
      expect(ts.json().durum).toBe('Taslak'); expect(await o.kart('Masraf Fişi', ts.json().kimlik)).toBeUndefined();
      expect((await o.ist('GET', '/api/masraf/taslaklarim', c)).json().map((x: { kimlik: string }) => x.kimlik)).toContain(ts.json().kimlik);
      { const { masrafSonTeslim } = await import('../src/ticari.js'); // YG-1628: son teslim fiş + 30 gün 12:00 İstanbul
        expect(masrafSonTeslim('2026-11-01').toISOString()).toBe('2026-12-01T09:00:00.000Z');
        const x = (await o.ist('GET', '/api/masraf/taslaklarim', c)).json().find((k: { kimlik: string }) => k.kimlik === ts.json().kimlik);
        const b = new Date(`${x.fis_tarihi}T00:00:00Z`); b.setUTCDate(b.getUTCDate() + 30); expect(x.son_teslim).toBe(b.toISOString().slice(0, 10)); }
      const { masrafTaslakHatirlat } = await import('../src/ticari.js');
      expect(await masrafTaslakHatirlat(o.db, new Date('2026-11-14T09:00:00Z'))).toBeGreaterThanOrEqual(1);
      expect(await masrafTaslakHatirlat(o.db, new Date('2026-11-13T09:00:00Z'))).toBe(0);
      expect((await o.ist('POST', `/api/masraf/${ts.json().kimlik}/gonder`, await o.gir('tid'))).statusCode).toBe(404);
      expect((await o.ist('POST', `/api/masraf/${ts.json().kimlik}/gonder`, c)).statusCode).toBe(200);
      expect(await o.kart('Masraf Fişi', ts.json().kimlik)).toBeDefined();
    }
    // YG-921 (T-YG921): konaklama sınır aşımı gerekçeyle TİD onayına gider ve tamamı ödenecek olur; reddedilen belge yeniden girilir
    const ks = await o.ist('POST', '/api/masraf', c, { ...M, tur: 'Konaklama', tutarTl: 6000, belgeOzeti: 'F921', istisna: 'Bölgede uygun otel yok' });
    expect(ks.json()).toMatchObject({ odenecek: 150, kesilen: 0 });
    const kk = await o.kart('Masraf Fişi', ks.json().kimlik); const tidR = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`)).rows[0].kimlik;
    expect(kk.zincir).toContain(tidR);
    await o.sup.query(`UPDATE personel_masraf_fisi SET durum = 'Reddedildi' WHERE kimlik = $1`, [ks.json().kimlik]);
    expect((await o.ist('POST', '/api/masraf', c, { ...M, tur: 'Konaklama', tutarTl: 6000, belgeOzeti: 'F921' })).json()).toMatchObject({ odenecek: 90, kesilen: 60 });
    // YG-922: yakıt girilmez; km Saha Koordinatörü dışında ön onay ister
    expect((await o.ist('POST', '/api/masraf', c, { ...M, tur: 'Yakıt', belgeOzeti: 'F2' })).statusCode).toBe(400);
    const K = { ...M, tur: 'Km', miktar: 100, tutarTl: 400, belgeOzeti: 'F3' };
    expect((await o.ist('POST', '/api/masraf', c, K)).json().hata).toContain('özel araç');
    expect((await o.ist('POST', '/api/ozel-arac-onayi', c, { tarih: '2020-01-01', guzergah: 'Bodrum', gerekce: 'Keşif' })).statusCode).toBe(409);
    const oa = await o.ist('POST', '/api/ozel-arac-onayi', c, { tarih: bug, guzergah: 'Marmaris–Bodrum', gerekce: 'Keşif' }); expect(oa.statusCode, oa.body).toBe(200);
    expect((await o.kart('Özel Araç Kullanımı', oa.json().kimlik)).durum).toBe('Bekliyor');
    await o.sup.query(`UPDATE ozel_arac_onayi SET durum = 'Onaylandı' WHERE kimlik = $1`, [oa.json().kimlik]);
    expect((await o.ist('POST', '/api/masraf', c, K)).statusCode).toBe(200);
  });
});

describe('Muhasebe ve Finans Uzmanı ataması (YG-1600)', () => {
  it('yalnız Ticari İşler Direktörü görür (R01); yalnız Muhasebe ve Finans Uzmanı atanır; görev kapanır, yeniden açılmaz', async () => {
    const d = await dosya(); const K = 'Muhasebe ve Finans Uzmanı Ataması';
    const { ticariAtamaAc } = await import('../src/ticari_atama.js');
    const ac = async () => { const c = await o.db.connect(); try { await ticariAtamaAc(c, d.kimlik); } finally { c.release(); } };
    await ac(); await ac();
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2`, [K, d.kimlik])).rows[0].n).toBe(1);
    expect((await o.ist('GET', '/api/ticari-atama', await o.gir('ts'))).statusCode).toBe(404);
    const my = await o.gir('tid'); const v = (await o.ist('GET', '/api/ticari-atama', my)).json();
    expect(v.bekleyenler.some((x: { kimlik: string }) => x.kimlik === d.kimlik)).toBe(true); expect(v.adaylar.some((x: { kimlik: string }) => x.kimlik === o.K.ts)).toBe(true);
    const u = `/api/dosya/${d.kimlik}/ticari-sorumlu`;
    expect((await o.ist('POST', u, await o.gir('ts'), { kullanici: o.K.ts })).statusCode).toBe(404);
    expect((await o.ist('POST', u, my, { kullanici: o.K.tu })).statusCode).toBe(400);
    const r = await o.ist('POST', u, my, { kullanici: o.K.ts }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.kart(K, d.kimlik)).durum).toBe('Tamamlandı');
    expect((await o.sup.query(`SELECT ticari_sorumlu_ref r FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].r).toBe(o.K.ts);
    expect((await o.ist('GET', '/api/ticari-atama', my)).json().bekleyenler.some((x: { kimlik: string }) => x.kimlik === d.kimlik)).toBe(false);
    await ac(); expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2`, [K, d.kimlik])).rows[0].n).toBe(1);
  });
});

describe('fiş aslı (YG-1622)', () => {
  it('kâğıt fişte teslim izlenir, e-Fatura izlenmez; ödeme asılı beklemez; aylık hatırlatma bir kez', async () => {
    const c = await o.gir('ds'); const M = { tur: 'Yemek', tarih: istanbulBugun(new Date(Date.now() - 86_400_000)), tutarTl: 100, kur: 40, miktar: 1 };
    const k = (await o.ist('POST', '/api/masraf', c, { ...M, belgeOzeti: `K-${Math.random()}` })).json().kimlik as string;
    const e = (await o.ist('POST', '/api/masraf', c, { ...M, belgeOzeti: `E-${Math.random()}`, belgeTuru: 'e-Fatura' })).json().kimlik as string;
    expect((await o.ist('POST', '/api/masraf', c, { ...M, belgeOzeti: 'X', belgeTuru: 'Z' })).statusCode).toBe(400);
    const my = await o.gir('my'); expect((await o.ist('GET', '/api/masraf/asil-bekleyen', c)).statusCode).toBe(404);
    const l = (await o.ist('GET', '/api/masraf/asil-bekleyen', my)).json().map((x: { kimlik: string }) => x.kimlik); expect(l).toContain(k); expect(l).not.toContain(e);
    expect((await o.ist('POST', `/api/masraf/${e}/asil-teslim`, my, {})).statusCode).toBe(409);
    const { fisAsliHatirlat } = await import('../src/menfaat_masraf.js'); const ileri = new Date(Date.now() + 40 * 86_400_000);
    const n1 = await fisAsliHatirlat(o.db, ileri); const n2 = await fisAsliHatirlat(o.db, ileri); expect(n1).toBeGreaterThan(0); expect(n2).toBe(0);
    expect((await o.ist('POST', `/api/masraf/${k}/asil-teslim`, my, {})).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT asil_teslim_alan_ref r FROM personel_masraf_fisi WHERE kimlik = $1`, [k])).rows[0].r).toBe(o.K.my);
  });
  it('yıllık izin hakkı kıdemden hesaplanır (YG-948)', async () => {
    const { yillikIzinHakki } = await import('../src/ticari.js');
    expect(yillikIzinHakki('2026-01-10', '2026-12-01')).toBe(0); expect(yillikIzinHakki('2025-01-10', '2026-01-10')).toBe(14);
    // YG-948, V-1110: 18 ve daha küçük ile 50 ve daha büyük yaşta en az 20 gün; hak doğmadan yaş kuralı uygulanmaz.
    expect(yillikIzinHakki('2025-01-10', '2026-01-10', '2008-03-01')).toBe(20); expect(yillikIzinHakki('2025-01-10', '2026-01-10', '1976-01-10')).toBe(20);
    expect(yillikIzinHakki('2025-01-10', '2026-01-10', '1976-01-11')).toBe(14); expect(yillikIzinHakki('2011-01-10', '2026-01-10', '1970-01-01')).toBe(26); expect(yillikIzinHakki('2026-01-10', '2026-12-01', '1960-01-01')).toBe(0);
    expect(yillikIzinHakki('2020-01-10', '2026-01-10')).toBe(20); expect(yillikIzinHakki('2011-01-10', '2026-01-10')).toBe(26); expect(yillikIzinHakki('2021-01-10', '2026-01-10')).toBe(14);
  });
  it('tevkifatlı faturalar aylık listelenir ve KDV iade dökümü alınır (YG-882)', async () => {
    const u = '/api/muhasebe/tevkifatli?ay=2026-10';
    expect((await o.ist('GET', u, await o.gir('ds'))).statusCode).toBe(404);
    const c = await o.gir('mfm'); expect((await o.ist('GET', '/api/muhasebe/tevkifatli?ay=10-2026', c)).statusCode).toBe(400);
    const r = await o.ist('GET', u, c); expect(r.statusCode, r.body).toBe(200); expect(Array.isArray(r.json().faturalar)).toBe(true);
    const csv = await o.ist('GET', `${u}&bicim=csv`, c); expect(csv.statusCode).toBe(200); expect(csv.headers['content-type']).toContain('text/csv'); expect(csv.body).toContain('Tevkifat (EUR)'); expect(csv.body).toContain('Filtre;Fatura ayı:'); expect(csv.body).toContain('Üretim Zamanı;'); // YG-736
  });
  it('masraf karar sırası: ilk amir, belge kontrolü, son makam; Uzmanın kendi fişini Ticari İşler Direktörü kontrol eder (YG-1621, R01)', async () => {
    const rid = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
    const M = { tur: 'Yemek', tarih: istanbulBugun(new Date(Date.now() - 86_400_000)), tutarTl: 100, kur: 40, miktar: 1 };
    const a = (await o.ist('POST', '/api/masraf', await o.gir('ds'), { ...M, belgeOzeti: `Z1-${Math.random()}` })).json().kimlik as string;
    expect((await o.kart('Masraf Fişi', a)).zincir).toEqual([await rid('Muhasebe ve Finans Uzmanı'), await rid('Operasyon Müdürü')]);
    const b2 = (await o.ist('POST', '/api/masraf', await o.gir('my'), { ...M, belgeOzeti: `Z2-${Math.random()}` })).json().kimlik as string;
    expect((await o.kart('Masraf Fişi', b2)).zincir).toEqual([await rid('Ticari İşler Direktörü')]); // R01: Uzmanın kendi fişinde belge kontrolü ve son karar Ticari İşler Direktöründe (amir bir kez karar verir)
  });
  it('teklif performans verisi dönem bazında (YG-227)', async () => {
    expect((await o.ist('GET', '/api/teklif-performans?donem=2026-11', await o.gir('ds'))).statusCode).toBe(404);
    const r = await o.ist('GET', '/api/teklif-performans?donem=2026-11', await o.gir('tid')); expect(r.statusCode, r.body).toBe(200);
    expect(Object.keys(r.json())).toEqual(['donem', 'ozet', 'durumlar', 'kararlar', 'muhataplar']); expect(r.json().donem).toBe('2026-11');
    // Teklif Statü Geçişi ve Beklemede Eskalasyonu ekranları
    expect((await o.ist('GET', '/api/teklif-statu-gecisleri', await o.gir('ds'))).statusCode).toBe(404);
    const g = await o.ist('GET', `/api/teklif-statu-gecisleri?donem=${new Date().toISOString().slice(0, 7)}`, await o.gir('tid')); expect(g.statusCode, g.body).toBe(200); expect(Array.isArray(g.json().gecisler)).toBe(true);
    const f = (await o.sup.query(`SELECT kimlik, statu FROM fiyat_teklifi ORDER BY olusturma_zamani DESC LIMIT 1`)).rows[0];
    if (f) { await o.sup.query(`UPDATE fiyat_teklifi SET karar = karar WHERE kimlik = $1`, [f.kimlik]); expect((await o.sup.query(`SELECT count(*)::int n FROM teklif_statu_gecmisi WHERE teklif_ref = $1`, [f.kimlik])).rows[0].n).toBeGreaterThan(0); }
    expect((await o.ist('GET', '/api/beklemede-eskalasyonlari', await o.gir('ds'))).statusCode).toBe(404);
    const e = await o.ist('GET', '/api/beklemede-eskalasyonlari', await o.gir('opm')); expect(e.statusCode, e.body).toBe(200); expect(Array.isArray(e.json())).toBe(true);
  });
  it('ödeme yat sahibine geçtiyse proforma KDV hesabı yat sahibine göre hesaplanır; sigortanın tevkifatı taşınmaz (DNT-152)', async () => {
    const d = await dosya('Sigorta Şirketi'); const t = await teklifVer(d, 'Sigorta Şirketi', 1000);
    await o.sup.query(`UPDATE dosya_sigorta_kaydi SET sigortaci_adi = 'Profilsiz Sigorta' WHERE dosya_ref = $1`, [d.kimlik]);
    await o.sup.query(`UPDATE dosya SET odeme_yat_sahibine_zamani = now() WHERE kimlik = $1`, [d.kimlik]);
    const p = await o.ist('POST', `/api/teklif/${t}/proforma`, await o.gir('ts'));
    expect(p.statusCode, p.body).toBe(200); expect(p.json()).toMatchObject({ kdv: 200, toplam: 1200, kdvDurumu: 'Standart KDV' });
    expect((await o.sup.query(`SELECT muhatap, tevkifat_eur FROM musteri_faturasi WHERE kimlik = $1`, [p.json().kimlik])).rows[0]).toEqual({ muhatap: 'Yat Sahibi', tevkifat_eur: '0.00' });
  });
  it('sigorta ödemeyi yat sahibine yapacaksa dosya yat sahibine yönlenir (YG-892)', async () => {
    const d = await dosya(); const u = `/api/dosya/${d.kimlik}/odeme-yat-sahibine`;
    expect((await o.ist('POST', u, await o.gir('ds'), { dayanak: 'x' })).statusCode).toBe(403);
    const c = await o.gir('ts');
    expect((await o.ist('POST', u, c, {})).statusCode).toBe(400);
    await o.sup.query(`UPDATE dosya SET musteri_turu = 'Bireysel Müşteri', dosya_niteligi = 'Doğrudan hizmet' WHERE kimlik = $1`, [d.kimlik]);
    expect((await o.ist('POST', u, c, { dayanak: 'E-posta 16.11.2026' })).statusCode).toBe(409);
    await o.sup.query(`UPDATE dosya SET musteri_turu = 'Sigorta Şirketi' WHERE kimlik = $1`, [d.kimlik]);
    const r = await o.ist('POST', u, c, { dayanak: 'E-posta 16.11.2026' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT odeme_yat_sahibine_dayanak FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].odeme_yat_sahibine_dayanak).toBe('E-posta 16.11.2026');
    expect((await o.ist('POST', u, c, { dayanak: 'tekrar' })).statusCode).toBe(409);
  });
  it('Y seviyesi ölçütlerden önerilir, üstü verilmez (YG-308)', async () => {
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu) VALUES ($1, 'Y Deneme', 'Çözüm Ortağı') RETURNING kimlik`, [`YS-${Date.now()}`])).rows[0].kimlik;
    const { yetkinlikOnerisi } = await import('../src/firma.js');
    expect((await yetkinlikOnerisi(o.db, f, 'KOMPOZIT-01', { deneyim: 12, belgeli: true, uretici: true, muhendislik: true })).seviye).toBe('Y1');
    const c = await o.gir('fym'); const u = `/api/firma/${f}/brans`;
    const r = await o.ist('POST', u, c, { brans: 'KOMPOZIT-01', deneyim: 12, seviye: 'Y3' });
    expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('Y1');
    const r2 = await o.ist('POST', u, c, { brans: 'KOMPOZIT-01', deneyim: 12, kisit: 'Teak döşeme hariç' }); expect(r2.statusCode, r2.body).toBe(200); expect(r2.json().seviye).toBe('Y1');
    // T-YG664: branş tek sınıflandırmadan gelir; serbest metin reddedilir. Kartelada her işlem kodu bir ana branş koduyla başlar.
    expect((await o.ist('POST', u, c, { brans: 'Kompozit', deneyim: 12 })).json().hata).toMatch(/ana branş listesinden/);
    const yabanci = (await o.sup.query(`SELECT count(*)::int n FROM kartela_kalemi k WHERE NOT EXISTS (SELECT 1 FROM deger_listesi l WHERE l.liste_kodu = 'LST_ANA_BRANS' AND l.deger = split_part(k.kod, '.', 1))`)).rows[0].n;
    expect(yabanci).toBe(0);
  });
});

describe('garanti maliyet, üretici garanti başvurusu ve KDV iade dosyası (YG-899)', () => {
  it('alan kuralları, onay zinciri ve durum sırası', async () => {
    const d = await o.dosyaAc(); const ts = await o.gir('ts'); const ds = await o.gir('ds');
    const u = `/api/dosya/${d.kimlik}/garanti-maliyet`;
    expect((await o.ist('POST', u, ds, { kalem: 'Parça', tutar: 100, karsilayan: 'LGM' })).statusCode).not.toBe(200);
    expect((await o.ist('POST', u, ts, { kalem: 'Parça', tutar: 100, karsilayan: 'Üretici' })).json().hata).toContain('mahsup');
    const r = await o.ist('POST', u, ts, { kalem: 'Parça', tutar: '250,50', karsilayan: 'Üretici', mahsup: 'UGB-01' }); expect(r.statusCode, r.body).toBe(200);
    const k = await o.kart('Garanti Maliyet Kaydı', r.json().kimlik); await o.karar(k.kimlik, 'tid', 'Onayla');
    expect((await o.sup.query(`SELECT durum, tutar_eur::float t FROM garanti_maliyet_kaydi WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ durum: 'Onaylandı', t: 250.5 });
    const ub = `/api/dosya/${d.kimlik}/uretici-garanti-basvurusu`;
    expect((await o.ist('POST', ub, ts, { marka: 'Volvo Penta', ariza: 'Yağ kaçağı', arizaTarihi: '2026-11-01', uretici: 'Yetkili Servis' })).json().hata).toContain('Seri');
    const b = await o.ist('POST', ub, ts, { marka: 'Volvo Penta', model: 'D6', seriNo: 'S123', ariza: 'Yağ kaçağı', arizaTarihi: '2026-11-01', uretici: 'Yetkili Servis' }); expect(b.statusCode, b.body).toBe(200);
    const du = `/api/uretici-garanti-basvurusu/${b.json().kimlik}/durum`;
    expect((await o.ist('POST', du, ts, { durum: 'Kabul' })).statusCode).toBe(409);
    expect((await o.ist('POST', du, ts, { durum: 'Gönderildi' })).statusCode).toBe(400);
    expect((await o.ist('POST', du, ts, { durum: 'Gönderildi', basvuruTarihi: '2026-11-05', kanal: 'E-posta' })).statusCode).toBe(200);
    expect((await o.ist('POST', du, ts, { durum: 'Kısmen Kabul', kararTarihi: '2026-11-20', karsilanan: 100 })).json().hata).toContain('sonuç notu');
    expect((await o.ist('POST', du, ts, { durum: 'Kısmen Kabul', kararTarihi: '2026-11-20', karsilanan: 100, sonucNotu: 'İşçilik karşılanmadı' })).statusCode).toBe(200);
    expect((await o.ist('GET', u, ts)).json().basvurular[0].durum).toBe('Kısmen Kabul');
    const f = (await o.sup.query(`INSERT INTO musteri_faturasi (dosya_ref, proforma_no, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',100,20,120,'Faturalandı',$3) RETURNING kimlik`, [d.kimlik, `${d.dosyaNo}-PF99`, o.K.ts])).rows[0].kimlik;
    const mfm = await o.gir('mfm');
    expect((await o.ist('POST', '/api/kdv-iade', await o.gir('ds'), { donem: '2026-11', faturalar: [], tutar: 1 })).statusCode).toBe(403); // R01: KDV iade dosyasını Muhasebe ve Finans Uzmanı hazırlar; birim dışı rol giremez
    expect((await o.ist('POST', '/api/kdv-iade', mfm, { donem: '2026-11', faturalar: [], tutar: 1000 })).statusCode).toBe(400);
    if (f) {
      const kd = await o.ist('POST', '/api/kdv-iade', mfm, { donem: '2026-11', faturalar: [f], tutar: 1000 }); expect(kd.statusCode, kd.body).toBe(200);
      const il = `/api/kdv-iade/${kd.json().kimlik}/ilerlet`;
      expect((await o.ist('POST', il, mfm, {})).statusCode).toBe(400);
      { // DNT-64: aynı durumdan eşzamanlı iki ilerletmeden yalnız biri yazılır.
        const r2 = await Promise.all([1, 2].map(() => o.ist('POST', il, mfm, { gonderim: '2026-12-01' })));
        // İkinci istek ilkinin yazmasından sonra okursa yeni durumun zorunlu alanı eksik kalır (400); önce okursa koşullu yazma reddeder (409).
        const kd2 = r2.map((x) => x.statusCode).sort(); expect(kd2[0]).toBe(200); expect([400, 409]).toContain(kd2[1]); expect(r2.find((x) => x.statusCode === 200)!.json().durum).toBe('Mali Müşavirde'); }
      expect((await o.ist('POST', il, mfm, { basvuruNo: 'VD-1' })).json().durum).toBe('Başvuruldu');
      expect((await o.ist('POST', il, mfm, { sonucTutari: 950 })).json().durum).toBe('Sonuçlandı');
      expect((await o.ist('POST', il, mfm, {})).statusCode).toBe(409);
    }
  });
});

describe('dış bağlantılar (YG-1318, YG-1320, YG-1321, YG-884, YG-903, YG-1323, YG-1307, YG-1492)', () => {
  const SIR = 'deneme-sirri-dis-baglanti';
  const wh = async (kaynak: string, olayTuru: string, veri: unknown) => {
    const { webhookImzasi } = await import('../src/webhook.js');
    const g = JSON.stringify({ olay_kimligi: `${kaynak}-${Math.random()}`, olay_turu: olayTuru, olusma_zamani: new Date().toISOString(), veri }); const z = String(Math.floor(Date.now() / 1000));
    const r = await o.s.inject({ method: 'POST', url: `/api/webhook/${kaynak}`, headers: { 'content-type': 'application/json', 'x-yatonet-zaman': z, 'x-yatonet-imza': webhookImzasi(SIR, z, g) }, payload: g });
    expect(r.statusCode, r.body).toBe(200);
    return r.json().sonuc as string;
  };
  it('proforma muhasebeye aktarılır; muhasebe ve e-fatura dönüşü onaya hazır bekler, tek kayıtla işlenir', async () => {
    const tb = await import('../src/ticari_baglanti.js'); const giden: { adres: string; govde: string }[] = [];
    tb.getiriciAyarla(async (adres, s) => { giden.push({ adres, govde: s.body }); return { ok: true, status: 200, text: async () => '{}' }; });
    process.env.WEBHOOK_SIRRI_MUHASEBE = SIR; process.env.WEBHOOK_SIRRI_EFATURA = SIR;
    try {
      const c = await o.gir('ts'); const d = await dosya('Bireysel Müşteri'); const no = `${d.dosyaNo}-PF31`;
      const id = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',100,20,120,'Proforma',$4) RETURNING kimlik`, [no, d.kimlik, await teklifVer(d, 'Yat Sahibi'), o.K.ts])).rows[0].kimlik;
      delete process.env.MUHASEBE_AKTARIM_ADRESI;
      expect((await o.ist('POST', `/api/fatura/${id}/muhasebeye`, c)).json().aktarim).toBe('Bağlantı Tanımsız');
      await o.sup.query(`UPDATE musteri_faturasi SET durum = 'Proforma' WHERE kimlik = $1`, [id]);
      process.env.MUHASEBE_AKTARIM_ADRESI = 'http://muhasebe.ornek/proforma';
      expect((await o.ist('POST', `/api/fatura/${id}/muhasebeye`, c)).json().aktarim).toBe('Gönderildi');
      expect(giden.at(-1)!.adres).toBe('http://muhasebe.ornek/proforma'); expect(JSON.parse(giden.at(-1)!.govde)).toMatchObject({ proformaNo: no, dosyaNo: d.dosyaNo, muhatap: 'Yat Sahibi', toplamEur: '120.00' });
      // gelen fatura: geçersiz PDF reddedilir (Hata), geçerli olan Muhasebe ve Finans Uzmanına görev açar
      expect(await wh('muhasebe', 'fatura', { proformaNo: no, faturaNo: 'GIB2026000000031', faturaTarihi: '2026-11-10', pdf: Buffer.from('sahte').toString('base64') })).toBe('Hata');
      const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
      expect(await wh('muhasebe', 'fatura', { proformaNo: no, faturaNo: 'GIB2026000000031', faturaTarihi: '2026-11-10', pdf })).toBe('İşlendi');
      expect(await wh('efatura', 'fatura', { proformaNo: no, faturaNo: 'GIB2026000000032', faturaTarihi: '2026-11-10', ettn: '1b2c3d4e-0000-4000-8000-000000000032', pdf })).toBe('İşlendi'); // düzeltilmiş gönderim öncekinin yerine geçer
      const g = (await o.ist('GET', `/api/fatura/${id}/gelen-bilgi`, c)).json().gelen;
      expect(g).toMatchObject({ kaynak: 'e-Fatura Entegratörü', no: 'GIB2026000000032', tarih: '2026-11-10', ettn: '1b2c3d4e-0000-4000-8000-000000000032' }); expect(g.pdf).toBeTruthy();
      expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Muhasebeden Fatura Geldi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rows[0].n).toBe(1);
      const f = await o.ist('POST', `/api/fatura/${id}/bilgi`, c, { no: g.no, tarih: g.tarih, pdf: g.pdf, gelis: g.gelis, kur: 40.1234, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: '2026-11-09' });
      expect(f.statusCode, f.body).toBe(200);
      expect((await o.ist('GET', `/api/fatura/${id}/gelen-bilgi`, c)).json().gelen).toBeNull();
      expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Muhasebeden Fatura Geldi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rows[0].n).toBe(0);
      expect(await wh('muhasebe', 'fatura', { proformaNo: no, faturaNo: 'GIB2026000000033', faturaTarihi: '2026-11-10' })).toBe('Hata'); // faturalanmış proformaya yeni bilgi gelmez
      // YG-1492: bordro aktarımı muhasebe programına JSON olarak gider
      process.env.MUHASEBE_BORDRO_ADRESI = 'http://muhasebe.ornek/bordro';
      expect(await tb.bordroAktar(o.db, '2026-11', [{ tur: 'Puantaj', fazlaSaat: 2 }], o.K.ik!)).toBe('Gönderildi');
      expect(JSON.parse(giden.at(-1)!.govde)).toEqual({ ay: '2026-11', satirlar: [{ tur: 'Puantaj', fazlaSaat: 2 }] });
      expect((await o.ist('GET', '/api/muhasebe/aktarimlar', c)).json().map((x: { tur: string; sonuc: string }) => `${x.tur}:${x.sonuc}`).slice(0, 3)).toEqual(['Bordro:Gönderildi', 'Proforma:Gönderildi', 'Proforma:Bağlantı Tanımsız']);
    } finally { tb.getiriciAyarla(null); for (const k of ['WEBHOOK_SIRRI_MUHASEBE', 'WEBHOOK_SIRRI_EFATURA', 'MUHASEBE_AKTARIM_ADRESI', 'MUHASEBE_BORDRO_ADRESI']) delete process.env[k]; }
  });
  it('ödeme bağlantısı banka seçimine kadar kapalı; 3D Secure sonucu tahsilata komisyonla işlenir; POS komisyonu kaydedilir', async () => {
    const tb = await import('../src/ticari_baglanti.js'); const giden: { adres: string; govde: string }[] = [];
    tb.getiriciAyarla(async (adres, s) => { giden.push({ adres, govde: s.body }); return { ok: true, status: 200, text: async () => '{"veri":{"url":"https://odeme.ornek/o/abc"}}' }; });
    process.env.WEBHOOK_SIRRI_ODEME = SIR;
    try {
      const c = await o.gir('ts'); const d = await dosya('Bireysel Müşteri');
      const id = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, fatura_no, fatura_tarihi, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,current_date,$3,$4,'Yat Sahibi',1000,200,1200,'Faturalandı',current_date + 30,$5) RETURNING kimlik`, [`${d.dosyaNo}-PF32`, `GIB${Date.now()}`, d.kimlik, await teklifVer(d, 'Yat Sahibi'), o.K.ts])).rows[0].kimlik;
      expect((await o.ist('POST', '/api/odeme-baglantisi', c, { fatura: id })).json().hata).toContain('kapalıdır');
      expect((await o.ist('GET', '/api/odeme-baglantisi/durum', c)).json().acik).toBe(false);
      await o.sup.query(`UPDATE sistem_parametresi SET deger = 1 WHERE kod = 'pos_odeme_baglantisi_acik'`);
      process.env.ODEME_BAGLANTI_ADRESI = 'http://odeme.ornek/baglanti'; process.env.ODEME_BAGLANTI_URL_ALANI = 'veri.url';
      expect((await o.ist('POST', '/api/odeme-baglantisi', await o.gir('ds'), { fatura: id })).statusCode).toBe(403);
      const r = await o.ist('POST', '/api/odeme-baglantisi', c, { fatura: id }); expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ baglanti: 'https://odeme.ornek/o/abc', tutar: 1200 });
      expect(JSON.parse(giden.at(-1)!.govde)).toMatchObject({ tutar: '1200.00', paraBirimi: 'EUR', siparisNo: r.json().kimlik, guvenlik: '3D' });
      const ob = r.json().kimlik as string;
      expect((await o.ist('POST', '/api/tahsilat', c, { fatura: id, odemeBaglantisi: ob, tarih: '2026-12-01' })).json().hata).toContain('alınmamıştır');
      expect(await wh('odeme', 'odeme-sonucu', { referans: ob, durum: 'Başarılı', tutar: 1200, komisyon: 18.5, islemNo: 'P-1', ucDGuvenli: false })).toBe('Hata'); // 3D Secure zorunlu
      expect(await wh('odeme', 'odeme-sonucu', { referans: ob, durum: 'Başarılı', tutar: 1200, komisyon: 18.5, islemNo: 'P-1', ucDGuvenli: true })).toBe('İşlendi');
      expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Ödeme Bağlantısı Tahsilatı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [ob])).rows[0].n).toBe(1);
      const th = await o.ist('POST', '/api/tahsilat', c, { fatura: id, odemeBaglantisi: ob, tarih: '2026-12-01' }); expect(th.statusCode, th.body).toBe(200);
      expect((await o.sup.query(`SELECT kanal, tutar_eur::float8 t, kart_komisyonu_eur::float8 k, referans FROM tahsilat WHERE fatura_ref = $1`, [id])).rows).toEqual([{ kanal: 'Ödeme Bağlantısı', t: 1200, k: 18.5, referans: 'P-1' }]);
      expect((await o.ist('POST', '/api/tahsilat', c, { fatura: id, odemeBaglantisi: ob, tarih: '2026-12-01' })).json().hata).toContain('işlenmiştir');
      expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Ödeme Bağlantısı Tahsilatı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [ob])).rows[0].n).toBe(0);
      // POS: kart komisyonu kayda geçer, müşteriye yansıtılmaz; komisyon havalede girilmez
      const id2 = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, fatura_no, fatura_tarihi, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,current_date,$3,$4,'Yat Sahibi',100,20,120,'Faturalandı',current_date + 30,$5) RETURNING kimlik`, [`${d.dosyaNo}-PF33`, `GIB${Date.now()}2`, d.kimlik, await teklifVer(d, 'Yat Sahibi'), o.K.ts])).rows[0].kimlik;
      expect((await o.ist('POST', '/api/tahsilat', c, { fatura: id2, kanal: 'Havale', tutar: 120, tarih: '2026-12-01', kartKomisyonu: 2 })).statusCode).toBe(400);
      expect((await o.ist('POST', '/api/tahsilat', c, { fatura: id2, kanal: 'POS', tutar: 120, tarih: '2026-12-01', kartKomisyonu: 2.4 })).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT tutar_eur::float8 t, kart_komisyonu_eur::float8 k FROM tahsilat WHERE fatura_ref = $1`, [id2])).rows[0]).toEqual({ t: 120, k: 2.4 });
    } finally { tb.getiriciAyarla(null); await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'pos_odeme_baglantisi_acik'`); for (const k of ['WEBHOOK_SIRRI_ODEME', 'ODEME_BAGLANTI_ADRESI', 'ODEME_BAGLANTI_URL_ALANI']) delete process.env[k]; }
  });
  it('kur farkı faturası muhasebeden döner veya elle girilir; RP-TIC-001 satırında ve itirazlı kalemler ayrı bölümde (YG-766)', async () => {
    process.env.WEBHOOK_SIRRI_MUHASEBE = SIR;
    try {
      const c = await o.gir('ts'); const d = await dosya('Sigorta Şirketi'); const fno = `GIB${Date.now()}K`;
      const f = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, fatura_no, fatura_tarihi, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, vade, hazirlayan_ref) VALUES ($1,$2,'2026-10-05',$3,$4,'Sigorta Şirketi',1000,200,1200,'Faturalandı','2026-11-04',$5) RETURNING kimlik`, [`${d.dosyaNo}-PF41`, fno, d.kimlik, await teklifVer(d, 'Sigorta Şirketi'), o.K.ts])).rows[0].kimlik;
      expect(await wh('muhasebe', 'kur-farki-faturasi', { faturaNo: fno, kurFarkiFaturaNo: `${fno}KF1`, faturaTarihi: '2026-10-20', tutarTl: 1520.75 })).toBe('İşlendi');
      expect(await wh('muhasebe', 'kur-farki-faturasi', { faturaNo: fno, kurFarkiFaturaNo: `${fno}KF1`, faturaTarihi: '2026-10-20', tutarTl: 1520.75 })).toBe('Hata');
      expect((await o.ist('POST', `/api/fatura/${f}/kur-farki-faturasi`, await o.gir('ds'), { no: 'X', tarih: '2026-10-21', tutarTl: 10 })).statusCode).toBe(403);
      expect((await o.ist('POST', `/api/fatura/${f}/kur-farki-faturasi`, c, { no: `${fno}KF2`, tarih: '2026-11-02', tutarTl: -210.5 })).statusCode).toBe(200);
      expect((await o.ist('GET', `/api/fatura/${f}/kur-farki-faturalari`, c)).json().map((x: { kaynak: string }) => x.kaynak)).toEqual(['Muhasebe Programı', 'Elle']);
      const sg = `Sigortacı ${Date.now()}`;
      const once = (await o.sup.query(`INSERT INTO sigorta_mutabakat_raporu (sigortaci_adi, donem, kesim_tarihi, gonderim_son, durum) VALUES ($1,'2026-09','2026-09-30',now(),'Sonuçlandı') RETURNING kimlik`, [sg])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO sigorta_mutabakat_satiri (rapor_ref, dosya_ref, fatura_ref, onayli_tutar, odenen_tutar, acik_bakiye, itiraz_edildi, itiraz_notu, mutabik) VALUES ($1,$2,$3,1200,0,1200,true,'Tutar itirazı',false)`, [once, d.kimlik, f]);
      const r = (await o.sup.query(`INSERT INTO sigorta_mutabakat_raporu (sigortaci_adi, donem, kesim_tarihi, gonderim_son) VALUES ($1,'2026-10','2026-10-31',now()) RETURNING kimlik`, [sg])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO sigorta_mutabakat_satiri (rapor_ref, dosya_ref, fatura_ref, onayli_tutar, odenen_tutar, acik_bakiye) VALUES ($1,$2,$3,1200,0,1200)`, [r, d.kimlik, f]);
      const t = (await (await import('../src/belge_uret.js')).mutabakatTanim(o.db, r)).t;
      const satir = JSON.stringify(t.bolumler);
      expect(satir).toContain('Kur Farkı Faturası'); expect(satir).toContain(`${fno}KF1 · 20.10.2026 · 1.520,75 TL`); expect(satir).not.toContain(`${fno}KF2`); // kesimden sonraki kur farkı sonraki döneme
      expect(satir).toContain('İtirazlı Kalemler'); expect(satir).toContain('Tutar itirazı');
    } finally { delete process.env.WEBHOOK_SIRRI_MUHASEBE; }
  });
  it('banka bağlantısından gelen ekstre dosya yüklemesiyle aynı işlenir; aynı içerik ikinci kez aktarılmaz', async () => {
    process.env.WEBHOOK_SIRRI_BANKA = SIR;
    try {
      const icerik = `Tarih;Açıklama;Tutar;Referans\n05.12.2026;BANKA BAGLANTISI ${Date.now()};250,00;BB1`;
      expect(await wh('banka', 'ekstre', { hesap: 'TR00 EUR Hesabı', paraBirimi: 'EUR', icerik })).toBe('İşlendi');
      expect((await o.sup.query(`SELECT kaynak, yukleyen_ref, hareket_sayisi FROM banka_ekstresi ORDER BY zaman DESC LIMIT 1`)).rows[0]).toEqual({ kaynak: 'Banka Bağlantısı', yukleyen_ref: null, hareket_sayisi: 1 });
      expect(await wh('banka', 'ekstre', { hesap: 'TR00 EUR Hesabı', paraBirimi: 'EUR', icerik })).toBe('Hata');
    } finally { delete process.env.WEBHOOK_SIRRI_BANKA; }
  });
});

describe('YG-2456: masraf takviminde pazar ve resmî tatil kaydırması', () => {
  it('son teslim, onay (KLN-3) ve ödeme günü pazar veya resmî tatilde ilk iş gününe kayar; kalan giriş günü fiş tarihinden', async () => {
    await o.sup.query(`INSERT INTO resmi_tatil (tarih, ad) VALUES ('2033-03-15', 'Deneme'), ('2033-05-02', 'Deneme'), ('2033-05-05', 'Deneme') ON CONFLICT DO NOTHING`);
    // 19 Mart 2033 cumartesi iş günüdür; onay kaymaz.
    expect(await masrafTakvimi(o.db, '2033-03-01', new Date('2033-03-10T09:00:00+03:00'))).toEqual({ kalanGun: 21, sonTeslim: '2033-03-16', onay: '2033-03-19', odeme: '2033-03-21', teslimKaydirildi: true, onayKaydirildi: false, odemeKaydirildi: false });
    // 1 Mayıs 2033 pazar, 2 Mayıs tatil: son teslim 3 Mayıs; 5 Mayıs tatil: onay 6 Mayıs; 7 Mayıs cumartesi iş günüdür.
    expect(await masrafTakvimi(o.db, '2033-04-01', new Date('2033-04-20T09:00:00+03:00'))).toMatchObject({ sonTeslim: '2033-05-03', onay: '2033-05-06', odeme: '2033-05-07', teslimKaydirildi: true, onayKaydirildi: true, odemeKaydirildi: false });
    // 19 Haziran 2033 pazar: onay 20 Haziran.
    expect(await masrafTakvimi(o.db, '2033-06-01', new Date('2033-06-10T09:00:00+03:00'))).toMatchObject({ onay: '2033-06-20', onayKaydirildi: true });
    expect(await masrafTakvimi(o.db, '2033-01-01', new Date('2033-04-20T09:00:00+03:00'))).toMatchObject({ kalanGun: 0 });
    // DNT-170: teslim günü sabahı ve tatile kayan teslim gününe kadar dönem değişmez; 12:00'den sonra sonraki dönem
    expect(await masrafTakvimi(o.db, '2033-03-01', new Date('2033-03-15T10:00:00+03:00'))).toMatchObject({ sonTeslim: '2033-03-16', onay: '2033-03-19' });
    expect(await masrafTakvimi(o.db, '2033-03-01', new Date('2033-03-16T11:00:00+03:00'))).toMatchObject({ sonTeslim: '2033-03-16', onay: '2033-03-19' });
    expect(await masrafTakvimi(o.db, '2033-03-01', new Date('2033-03-16T13:00:00+03:00'))).toMatchObject({ sonTeslim: '2033-04-01', onay: '2033-04-05' });
    expect(await masrafTakvimi(o.db, '2033-04-01', new Date('2033-05-02T09:00:00+03:00'))).toMatchObject({ sonTeslim: '2033-05-03', onay: '2033-05-06' });
    const c = await o.gir('ds'); expect((await o.ist('GET', '/api/masraf/takvim?fisTarihi=x', c)).statusCode).toBe(400);
    expect(Object.keys((await o.ist('GET', `/api/masraf/takvim?fisTarihi=${istanbulBugun()}`, c)).json())).toEqual(['kalanGun', 'sonTeslim', 'onay', 'odeme', 'teslimKaydirildi', 'onayKaydirildi', 'odemeKaydirildi']);
  });
});

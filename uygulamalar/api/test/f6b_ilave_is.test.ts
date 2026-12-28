import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';

/**
 * F6a-K1 (CEO 28.12.2026, B): Teknik Uzman karnesindeki "Onay sonrası ilave iş oranı" Teknik Müdürün gözetim göstergesiyle aynı tanımdadır (onaylı Ek Fiyat Teklifi /
 * onaylı ana teklif, zorluk katsayısıyla ağırlıklı); ek keşif paketi LGM kontrolünde önceden işaretlenmiş gizli hasar riskine (ana teklif kararından önce keşif kaydında
 * erişilemeyen alan veya onaylı teknik raporda ek inceleme alanı) bağlandıysa o paketten doğan Ek Fiyat Teklifi oranda sayılmaz.
 * F6a-K2 (CEO 28.12.2026, A): keşif paketli dosyada elle cetvelle Ek Fiyat Teklifi ucu reddeder (ek kapsam için keşif iş emri yönlendirmesi); paketsiz eski dosyada açık kalır.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı' };
const FIRMA_EP = 'firma@deneme.yatonet.local';
const KARTELA = 'KESIF-01.01.03-01';
const RAPOR = { tarih: '2026-12-20', bulgular: 'İskele baş bordada boya kabarması', sure: 5, degerlendirme: 'Onarım yerinde yapılabilir' };
const RISK_ALANI = 'Makine dairesi alt bölümü (söküm yapılmadan incelenemedi)';
let o: Ortam; let firma: string; let firmaC: string;

async function firmaGir() {
  const g = await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: 'Sinama-Parolasi-2026!' } });
  const c = ana.ckr(g); const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
}
async function kesifIsEmri(dosya: string, kapsam = 'Keşif') {
  const r = await o.ist('POST', `/api/dosya/${dosya}/is-emri`, await o.gir('oy'), { tur: 'KN', firma, yer: 'Marmaris', kapsam, bedel: 0 });
  expect(r.statusCode, r.body).toBe(200);
  await o.sup.query(`UPDATE is_emri SET statu = 'Başlangıç Kontrolünde', firma_yaniti = 'Kabul', firma_kabul_zamani = now() WHERE kimlik = $1`, [r.json().kimlik]);
  return r.json().kimlik as string;
}
/** Teklife hazır dosya (yat bilgisi, ticari sorumlu, yetki onayı). */
async function dosyaHazir() {
  const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
  await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
  await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
  await o.sup.query(`UPDATE dosya SET ticari_sorumlu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ts]);
  await o.sup.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE dosya_ref = $1`, [d.kimlik]);
  await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `x${Math.random()}`]);
  return { dosya: d.kimlik as string, dosyaNo: d.dosyaNo as string };
}
const paketGonder = (isEmri: string, kalemler: object[]) => o.ist('POST', `/api/firma-portal/is-emri/${isEmri}/kesif-paketi`, firmaC, { ...RAPOR, kalemler });
async function olcutVeSinif(dosya: string) {
  const v = (await o.ist('GET', `/api/dosya/${dosya}/kesif-paketi`, await o.gir('oy'))).json();
  for (const s of v.paket.satirlar) expect((await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/satir`, await o.gir('oy'), { satir: s.kimlik, olcut: 'Yüzey düz, iki kat boya, kabarma yok' })).statusCode).toBe(200);
  expect((await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: 'C' })).statusCode).toBe(200);
}
async function ortakOnay(dosya: string) {
  expect((await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/onay`, await o.gir('oy'), {})).statusCode).toBe(200);
  const r = await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/onay`, await o.gir('ty'), {}); expect(r.statusCode, r.body).toBe(200);
  return r.json();
}
const kararVer = (t: string) => o.sup.query(`UPDATE fiyat_teklifi SET statu = 'Karar', karar = 'Tam Onay', karar_zamani = now() WHERE kimlik = $1`, [t]); // onay akışı teklif testlerinde
const toplam = async (t: string) => Number((await o.sup.query(`SELECT genel_toplam_eur FROM fiyat_teklifi WHERE kimlik = $1`, [t])).rows[0].genel_toplam_eur);

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_f6b_ilave_is', KADRO);
  firmaC = await firmaGir();
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'İlave İş Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  const k = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  expect((await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: k })).statusCode).toBe(200);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('F6a-K1: Teknik Uzman onay sonrası ilave iş oranı; önceden işaretlenmiş gizli hasar riskinden doğan ek iş hariç', () => {
  let h: { dosya: string; dosyaNo: string }; let anaTeklif: string; let ekRiskli: string; let ekYeni: string;

  it('ilk pakette risk bağı seçilemez; ana teklif onaylanınca ek pakette keşif kaydının erişilemeyen alanı ve teknik raporun ek inceleme alanı listelenir', async () => {
    h = await dosyaHazir();
    const ie = await kesifIsEmri(h.dosya);
    expect((await paketGonder(ie, [{ kartela: KARTELA, miktar: 10, fiyat: 50 }])).statusCode).toBe(200);
    await olcutVeSinif(h.dosya);
    const ilk = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(ilk.risk.ekPaket).toBe(false); expect(ilk.risk.riskler).toEqual([]);
    const y0 = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/risk`, await o.gir('oy'), { risk: '' });
    expect(y0.statusCode).toBe(409); expect(y0.json().hata).toContain('ek keşif paketinde');
    anaTeklif = (await ortakOnay(h.dosya)).teklif.kimlik;
    // Teknik Uzmanın isteğe bağlı keşif kaydı (ana teklif kararından önce tamamlandı) ve onaylı LGM Teknik Raporundaki ek inceleme alanı: önceden işaretlenmiş riskler.
    await o.sup.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, planlanan_baslangic, planlanan_bitis, sorumlu_ref, olusturan_ref, durum, incelenen_alanlar, erisilemeyen_alanlar, saha_cikis_zamani)
      VALUES ($1, 'Hasar tespiti', now() - interval '3 days', now() - interval '2 days', $2, $2, 'Tamamlandı', 'Güverte ve borda', $3, now() - interval '2 days')`, [h.dosya, o.K.tu, RISK_ALANI]);
    await o.sup.query(`UPDATE teknik_rapor SET ek_inceleme_gerekir = true, ek_inceleme_alani = 'Yakıt tankı arkası' WHERE dosya_ref = $1 AND rapor_turu = 'İlk Rapor'`, [h.dosya]);
    await kararVer(anaTeklif);
    // Ana teklif kararından SONRA yazılan erişilemeyen alan önceden işaretlenmiş sayılmaz.
    await o.sup.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, planlanan_baslangic, planlanan_bitis, sorumlu_ref, olusturan_ref, durum, incelenen_alanlar, erisilemeyen_alanlar, saha_cikis_zamani)
      VALUES ($1, 'Ek inceleme', now(), now() + interval '1 hour', $2, $2, 'Tamamlandı', 'Kıç', 'Sonradan yazılan alan', now() + interval '1 minute')`, [h.dosya, o.K.tu]);
    const ek = await kesifIsEmri(h.dosya, 'Ek kapsam: söküm sonrası makine dairesinde gizli hasar');
    expect((await paketGonder(ek, [{ aciklama: 'Makine yatağı çatlak onarımı', birim: 'adet', miktar: 1, fiyat: 900 }])).statusCode).toBe(200);
    const v = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('ty'))).json();
    expect(v.risk.ekPaket).toBe(true); expect(v.risk.secili).toBe('');
    expect(v.risk.riskler.map((x: { metin: string }) => x.metin)).toEqual([expect.stringContaining(`Erişilemeyen Alan: ${RISK_ALANI}`), expect.stringContaining('Ek İnceleme Gerektiren Alan: Yakıt tankı arkası')]);
  });

  it('risk bağı Operasyon Müdürü veya Teknik Müdürce seçilir; listede olmayan değer reddedilir; bağ değişince verilmiş onay düşer ve iz kaydına geçer', async () => {
    await olcutVeSinif(h.dosya);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('oy'), {})).statusCode).toBe(200);
    const yanlis = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/risk`, await o.gir('ty'), { risk: 'kesif:00000000-0000-4000-8000-000000000000' });
    expect(yanlis.statusCode).toBe(400);
    const v = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('ty'))).json();
    const kod = v.risk.riskler[0].kod as string;
    const r = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/risk`, await o.gir('ty'), { risk: kod }); expect(r.statusCode, r.body).toBe(200);
    const p = (await o.sup.query(`SELECT kimlik, risk_kesif_ref, risk_rapor_ref, om_onay_zamani FROM kesif_paketi WHERE dosya_ref = $1 AND durum = 'Kontrolde'`, [h.dosya])).rows[0];
    expect(p.risk_kesif_ref).toBe(kod.split(':')[1]); expect(p.risk_rapor_ref).toBeNull(); expect(p.om_onay_zamani).toBeNull();
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Keşif Paketi Düzeltmesi' AND yeni_deger::text LIKE '%gizliHasarRiski%'`, [p.kimlik])).rows[0].n).toBe(1);
    ekRiskli = (await ortakOnay(h.dosya)).teklif.kimlik;
    expect((await o.sup.query(`SELECT teklif_turu, ana_teklif_ref FROM fiyat_teklifi WHERE kimlik = $1`, [ekRiskli])).rows[0]).toEqual({ teklif_turu: 'Ek Fiyat Teklifi', ana_teklif_ref: anaTeklif });
    await kararVer(ekRiskli);
    // Onaydan sonra seçilen risk yalnız metin olarak görünür.
    const s = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('ty'))).json();
    expect(s.risk.secili).toBe(kod); expect(s.risk.riskler).toHaveLength(1);
  });

  it('gösterge Teknik Uzmanın dosyasında onaylı Ek Fiyat Teklifini ana teklife oranlar; riske bağlı ek iş hariç; Teknik Müdür tanımı aynı sonucu verir', async () => {
    // İkinci ek kapsam yeni bulgudur (risk bağı yok): oranda sayılır.
    const ek2 = await kesifIsEmri(h.dosya, 'Ek kapsam: yeni bulgu');
    expect((await paketGonder(ek2, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }])).statusCode).toBe(200);
    await olcutVeSinif(h.dosya);
    ekYeni = (await ortakOnay(h.dosya)).teklif.kimlik;
    await kararVer(ekYeni);
    await o.sup.query(`UPDATE dosya SET teslim_tarihi = (now() AT TIME ZONE 'Europe/Istanbul')::date, zorluk_katsayisi = 1.5 WHERE kimlik = $1`, [h.dosya]);
    const donem = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date()).slice(0, 7);
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    expect(olculebilir('Teknik Uzman', 'Onay sonrası ilave iş oranı')).toBe(true);
    const tu = (await o.sup.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Uzman' LIMIT 1`, [h.dosya])).rows[0].kullanici_ref;
    const tm = (await o.sup.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' LIMIT 1`, [h.dosya])).rows[0].kullanici_ref;
    const beklenen = [1.5 * await toplam(anaTeklif), 1.5 * await toplam(ekYeni)];
    expect(await toplam(ekRiskli)).toBeGreaterThan(0);
    const u = (await o.db.query(E['Teknik Uzman']!['Onay sonrası ilave iş oranı']!.sql, [tu, donem])).rows[0];
    expect([Number(u.payda), Number(u.pay)]).toEqual(beklenen);
    const m = (await o.db.query(E['Teknik Müdür']!['Gözetim dosyalarında onay sonrası ilave iş oranı']!.sql, [tm, donem])).rows[0];
    expect([Number(m.payda), Number(m.pay)]).toEqual(beklenen);
    // Bağ kaldırılsaydı riskli ek iş de sayılırdı (hariç tutmanın yalnız bağdan geldiğinin kanıtı).
    await o.sup.query(`UPDATE kesif_paketi SET risk_kesif_ref = NULL WHERE fiyat_teklifi_ref = $1`, [ekRiskli]);
    const u2 = (await o.db.query(E['Teknik Uzman']!['Onay sonrası ilave iş oranı']!.sql, [tu, donem])).rows[0];
    expect(Number(u2.pay)).toBe(1.5 * (await toplam(ekYeni) + await toplam(ekRiskli)));
    // Karne kataloğundaki tanım yeni hesapla aynıdır.
    expect((await o.sup.query(`SELECT hesap FROM karne_gosterge WHERE rol_adi = 'Teknik Uzman' AND gosterge = 'Onay sonrası ilave iş oranı'`)).rows[0].hesap).toMatch(/Ek Fiyat Teklifi.*gizli hasar riskine bağlanan ek keşif paketinden doğanlar hariç/);
  });
});

describe('F6a-K2: paketli dosyada elle cetvelle Ek Fiyat Teklifi kapalı; paketsiz eski dosyada açık', () => {
  it('paketli dosyada ek teklif ucu keşif iş emrine yönlendirerek reddeder; ekran bilgisi izinli firma teklifi listesini boş verir', async () => {
    const h = await dosyaHazir();
    const ie = await kesifIsEmri(h.dosya);
    expect((await paketGonder(ie, [{ kartela: KARTELA, miktar: 10, fiyat: 50 }])).statusCode).toBe(200);
    await olcutVeSinif(h.dosya);
    const anaT = (await ortakOnay(h.dosya)).teklif.kimlik; await kararVer(anaT);
    const ff = (await o.sup.query(`SELECT firma_teklifi_ref FROM kesif_paketi WHERE dosya_ref = $1`, [h.dosya])).rows[0].firma_teklifi_ref;
    const r = await o.ist('POST', `/api/dosya/${h.dosya}/teklif`, await o.gir('ts'), { firmaTeklifi: ff, ekTeklif: anaT });
    expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('firmaya keşif iş emri verilmesini');
    expect((await o.ist('GET', `/api/dosya/${h.dosya}/teklifler`, await o.gir('ts'))).json().elleEkFirma).toEqual([]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_turu = 'Ek Fiyat Teklifi'`, [h.dosya])).rows[0].n).toBe(0);
  });

  it('keşif paketi olmayan eski dosyada elle cetvelle Ek Fiyat Teklifi hazırlanır', async () => {
    const h = await dosyaHazir();
    const cv = (await o.sup.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, durum, hazirlayan_ref) VALUES ($1, 1, 'Onaylı', $2) RETURNING kimlik`, [h.dosya, o.K.tu])).rows[0].kimlik;
    const st = (await o.sup.query(`INSERT INTO kapsam_satiri (cetvel_ref, satir_kodu, kartela_kodu, kartela_disi, aciklama, isin_niteligi, bedel_turu, miktar, birim, satir_turu, kabul_olcutu) VALUES ($1,'S001',$2,false,'İnceleme','Onarım','İşçilik',2,'saat','Ana Kapsam','Ölçüt') RETURNING kimlik`, [cv, KARTELA])).rows[0].kimlik;
    const { firmaFiyatTeklifiEkleFirma } = await import('../src/teklif_arayuz.js');
    const ff = (await firmaFiyatTeklifiEkleFirma(o.sup, [`${h.dosyaNo}-FFT91`, h.dosya, firma, cv, 30, o.K.ts])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO firma_fiyat_kalemi (teklif_ref, satir_ref, birim_fiyat_eur) VALUES ($1,$2,51)`, [ff, st]);
    const anaT = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, cetvel_ref, teklif_muhatabi, kdv_orani, statu, karar, karar_zamani, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',20,'Karar','Tam Onay',now(),1000,0,1000,1000,$4) RETURNING kimlik`, [`${h.dosyaNo}-TK91`, h.dosya, cv, o.K.ts])).rows[0].kimlik;
    expect((await o.ist('GET', `/api/dosya/${h.dosya}/teklifler`, await o.gir('ts'))).json().elleEkFirma).toBeNull();
    const r = await o.ist('POST', `/api/dosya/${h.dosya}/teklif`, await o.gir('ts'), { firmaTeklifi: ff, ekTeklif: anaT, muhatap: 'Yat Sahibi' });
    expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT teklif_turu, ana_teklif_ref FROM fiyat_teklifi WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ teklif_turu: 'Ek Fiyat Teklifi', ana_teklif_ref: anaT });
  });
});

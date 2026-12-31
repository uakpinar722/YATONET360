// TST-1: uçtan uca senaryo. Tek dosya ihbardan kapanışa kadar yalnız API üzerinden yürür: ihbar, mükerrerlik, açılış, ekip, keşif iş emri,
// kapsam cetveli, firma fiyatı, fiyat teklifi, iç onay, sigortaya gönderim ve karar, onarım iş emri, firma kabulü, başlangıç, ilerleme,
// teknik kabul, iş emri kapanışı, proforma, muhasebe, fatura bilgisi, tahsilat, Teknik Kapalı ve Kapalı. Her adımın ayrıntılı kuralları kendi
// modül testinde sınanır; burada adımların birbirine bağlandığı ve dosyanın sonunda tutarlı kapandığı doğrulanır.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';
import { pdfKapat } from '../src/pdf.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı', mfm: 'Muhasebe ve Finans Uzmanı', hud: 'Hukuk, Risk ve Uyum Direktörü', cg: 'CEO', idr: 'İdari İşler Uzmanı' };
const FIRMA_EP = 'firma@deneme.yatonet.local'; const PAROLA = 'Sinama-Parolasi-2026!';
let o: Ortam; let firma: string; let firmaC: string; let firmaGizli: string;

const firmaGir = async () => {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: PAROLA } }));
  firmaGizli = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli;
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(firmaGizli, suankiAdim()) }));
};
const ok = (r: { statusCode: number; body: string }) => { expect(r.statusCode, r.body).toBe(200); return JSON.parse(r.body || '{}'); };
const onayVer = async (tur: string, id: string, ...kim: string[]) => { const k = await o.kart(tur, id); for (let n = 0; n < kim.length; n++) ok(await o.karar(k.kimlik, kim[n]!, n === kim.length - 1 ? 'Onayla' : 'Onaya Gönder')); };
/** Kartın onay zincirini sırayla, her kademedeki rolün kadrodaki kullanıcısıyla yürütür. */
const zincirOnayla = async (k: { kimlik: string; zincir: string[] }) => {
  for (let n = 0; n < k.zincir.length; n++) {
    const rol = (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [k.zincir[n]])).rows[0].rol_adi as string;
    const kim = Object.entries(KADRO).find(([, v]) => v === rol)?.[0]; expect(kim, `zincirdeki rol kadroda yok: ${rol}`).toBeTruthy();
    ok(await o.karar(k.kimlik, kim!, n === k.zincir.length - 1 ? 'Onayla' : 'Onaya Gönder'));
  }
};
const statu = async (id: string) => (await o.sup.query(`SELECT statu, asama, kapanma_nedeni FROM dosya WHERE kimlik = $1`, [id])).rows[0];

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_uctan_uca', KADRO);
  await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'teklif_parasal_onay_esik_eur'`); // SDL-K12: bu dosya parasal onay zincirini yürütür; eşik 0 ile eski davranış korunur
  await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,'SG')`, [o.K.sc]);
  firmaC = await firmaGir();
  firma = ok(await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Uçtan Uca Tersane A.Ş.', rol: 'Çözüm Ortağı' })).kimlik;
  const fy = await o.gir('fym');
  ok(await o.ist('POST', `/api/firma/${firma}/statu`, fy, { asama: 'İncelemede', gerekce: 'Belge doğrulaması' }));
  ok(await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' })); // YG-3048: ağa kabul kart onayıyla (Firma Karar Önerisi)
  const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  ok(await o.ist('POST', `/api/firma/${firma}/kullanici`, fy, { kullanici: fk }));
}, 120_000);
afterAll(async () => { await pdfKapat(); await o.kapat(); });

/** Yat sahibine giden onay bağlantısını (ONY) SMS koduyla, ekrandaki tüm kutular işaretlenerek onaylar. */
const bagliOnay = async (sorgu: string, deger: string) => {
  const ony = (await o.sup.query(`SELECT kimlik FROM onay_talebi WHERE ${sorgu} ORDER BY olusturma_zamani DESC LIMIT 1`, [deger])).rows[0].kimlik;
  const bag = ((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`onay-bag:${ony}`])).rows[0].metin as string).match(/#onay=([\w-]+)/)![1];
  ok(await o.ist('POST', `/api/onay/${bag}/kod`, undefined, { kanal: 'SMS' })); const kod = o.sms.gidenler.at(-1)!.metin.match(/\d{6}/)![0];
  const kt = Object.fromEntries(((await o.ist('GET', `/api/onay/${bag}`)).json().kutular as { ad: string }[]).map((x) => [x.ad, true]));
  ok(await o.ist('POST', `/api/onay/${bag}/karar`, undefined, { kod, kutular: kt }));
};
let faturaSira = 0;

async function akis(tur: 'Sigorta' | 'Bireysel' | 'Kurumsal', sec: { kismi?: boolean; teklifteDur?: boolean; yurtDisi?: boolean } = {}): Promise<{ kimlik: string; dosyaNo: string; teklif?: string }> {
    const sigortali = tur === 'Sigorta';
    // 1. İhbar, mükerrerlik ve açılış; ekip
    const d = sigortali ? await o.dosyaAc({ sigortaci: 'SG', hasarNo: 'H-UU-1' }, { musteriTuru: 'Sigorta Şirketi' }) : await o.dosyaAc({}, tur === 'Kurumsal' ? { musteriTuru: 'Kurumsal Müşteri' } : {});
    expect((await statu(d.kimlik)).statu).toBe('Açılış Kontrolünde');
    await o.ekipKur(d.kimlik);
    ok(await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' }));
    if (sec.yurtDisi) { // Yurt dışı: CEO istisna onayı (YG-028), Hukuk ve Uyum uygunluk kontrolü (YG-1697), ulaşım planı (YG-1486)
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi`, await o.gir('ds')));
      await onayVer('Yurt Dışı Talep İstisnası', d.kimlik, 'gmy', 'cg'); // GMY görüşüyle CEO onayı (V-1085)
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi-uygunluk`, await o.gir('hud'), { liman: true, calisma: true, gumruk: true, sonuc: 'Uygun' }));
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/ulasim-plani`, await o.gir('ds'), { zaman: new Date(Date.now() + 86_400_000).toISOString() }));
    }
    await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);

    // 2. Keşif iş emri (ön onay kaydı yat sahibinin ONY-01 onayını temsil eder) ve kapsam cetveli
    await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `uu${Math.random()}`]);
    const kn = sec.yurtDisi ? null : ok(await o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Marmaris', kapsam: 'Keşif', bedel: 0 }));
    if (kn) expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [kn.kimlik])).rows[0].statu).toBe('Kabul Bekliyor'); // F2b: firmaya kendiliğinden gider
    const cv = ok(await o.ist('POST', `/api/dosya/${d.kimlik}/cetvel`, await o.gir('tu'), { satirlar: [{ aciklama: 'İnceleme', nitelik: 'Onarım', bedel: 'İşçilik', miktar: 10, birim: 'saat', kartela: 'KESIF-01.01.03-01', olcut: 'Ölçüt' }, ...(sec.kismi ? [{ aciklama: 'Ek İnceleme', nitelik: 'Onarım', bedel: 'İşçilik', miktar: 4, birim: 'saat', kartela: 'KESIF-01.01.03-01', olcut: 'Ölçüt' }] : [])] }));
    ok(await o.karar((await o.kart('Kapsam Cetveli', cv.kimlik)).kimlik, 'ty', 'Onayla'));
    const ks = ok(await o.ist('POST', `/api/dosya/${d.kimlik}/kesif`, await o.gir('tu'), { amac: 'Hasar tespiti', baslangic: '2026-11-20T09:00:00Z', bitis: '2026-11-20T12:00:00Z' }));
    ok(await o.ist('POST', `/api/kesif/${ks.kimlik}/plan-onay`, await o.gir('ty'), {}));
    for (const k of ['Genel – Baş', 'Genel – Kıç', 'Genel – Sancak', 'Genel – İskele', 'Genel – Güverte', 'Kimlik – Yat Adı']) ok(await o.ist('POST', `/api/dosya/${d.kimlik}/gorsel`, await o.gir('tu'), { asama: 'Keşif', kalem: k, belge: await o.belge(d.kimlik, 'tu', k, 'jpg') }));
    ok(await o.ist('POST', `/api/kesif/${ks.kimlik}/tamamla`, await o.gir('tu'), { tarih: '2026-11-20T10:00:00Z', incelenen: 'Gövde', cikis: 'Hazır', supheli: 'Hayır', kanitSayimi: true }));

    // 3. Firma fiyatı, fiyat teklifi ve iç onay zinciri
    if (sec.yurtDisi) { // V-1316: keşif iş emri yok; onaylı kapsam fiyat talebiyle firmaya gider
      expect((await o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Atina', kapsam: 'Keşif', bedel: 0 })).json().hata).toContain('LGM Teknik Uzmanınca');
      expect((await o.ist('GET', `/api/firma-portal/dosya/${d.kimlik}/kapsam`, firmaC)).statusCode).toBe(404);
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/fiyat-talebi`, await o.gir('ds'), { firma }));
    }
    const kap = (await o.ist('GET', `/api/firma-portal/dosya/${d.kimlik}/kapsam`, firmaC)).json();
    const ff = ok(await o.ist('POST', `/api/firma-portal/dosya/${d.kimlik}/fiyat`, firmaC, { kalemler: kap.map((k: { kimlik: string }) => ({ satir: k.kimlik, fiyat: 51 })) })).kimlik;
    // 3b. Keşif iş emri firmanın kabulü, başlangıç kontrolü, tamamlanma, teknik kabul ve kapanışla sonuçlanır
    if (kn) {
    await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = $1`, [FIRMA_EP]);
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${kn.kimlik}/yanit`, firmaC, { yanit: 'Kabul', kod: totpKodu(firmaGizli, suankiAdim()) }));
    ok(await o.ist('POST', `/api/is-emri/${kn.kimlik}/baslangic`, await o.gir('tu'), { sonuc: 'Başlanabilir', onKosul: ['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut'] }));
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${kn.kimlik}/tamamlandi`, firmaC));
    await o.sup.query(`INSERT INTO kontrol_listesi_kaydi (kayit_no, dosya_ref, kontrol_listesi, statu, hazirlayan_ref) SELECT $1, dosya_ref, 'KL-01', 'Tamamlandı', $3 FROM is_emri WHERE kimlik = $2`, [`KL-${Math.random()}`, kn.kimlik, o.K.tu]); // T3-224: teknik kabul kontrol listesi ister
    ok(await o.ist('POST', `/api/is-emri/${kn.kimlik}/teknik-kabul`, await o.gir('tu'), { sonuc: 'Kabul' }));
    expect(ok(await o.ist('POST', `/api/is-emri/${kn.kimlik}/kapat`, await o.gir('ds'), {})).statu).toBe('Kapalı');
    }
    const t = ok(await o.ist('POST', `/api/dosya/${d.kimlik}/teklif`, await o.gir('ts'), { firmaTeklifi: ff }));
    ok(await o.ist('POST', `/api/teklif/${t.kimlik}/onaya-gonder`, await o.gir('ts')));
    await zincirOnayla(await o.kart('Fiyat Teklifi', t.kimlik)); // zincir tutara ve yurt dışına göre sistemce kurulur
    if (sec.teklifteDur) return { kimlik: d.kimlik, dosyaNo: d.dosyaNo, teklif: t.kimlik };

    // 4. Sigortalıda ikili teyitle sigortaya gönderim ve sigorta kararı; bireyselde yat sahibinin bağlantıdan onayı (ONY-23, erken ifa dahil)
    const gn = ok(await o.ist('POST', `/api/teklif/${t.kimlik}/gonder`, await o.gir('ts'))).gonderim;
    if (sigortali) {
      ok(await o.ist('POST', `/api/sigorta-gonderim/${gn}/teyit`, await o.gir('ts'), { adim: 1 }));
      ok(await o.ist('POST', `/api/sigorta-gonderim/${gn}/teyit`, await o.gir('ts'), { adim: 2 }));
      ok(await o.ist('POST', `/api/teklif/${t.kimlik}/sigorta-karar`, await o.gir('ds'), { karar: sec.kismi ? 'Kısmi Onay' : 'Tam Onay', kanal: 'E-imza', belge: await o.belge(d.kimlik, 'ds', 'Sigorta Onayı'), yetkili: 'Hasar Yetkilisi', ...(sec.kismi ? { onaylananSiralar: [1] } : {}) }));
    } else {
      await bagliOnay(`nesne_kimligi = $1 AND ony_kod = 'ONY-23'`, t.kimlik);
      // 4b. Bireyselde iş başı avansı: ödeme talebi, iç onay, tahsilat (YG-906, YG-908)
      const av = ok(await o.ist('POST', `/api/teklif/${t.kimlik}/odeme-talebi`, await o.gir('ts'), { tur: 'Avans', sonTarih: '2099-01-01' }));
      await zincirOnayla(await o.kart('Ödeme Talebi', av.kimlik)); // R01: Muhasebe ve Finans Uzmanı hazırlar, zincir limit makamıyla başlar (eski Müdür ara kademesi kalktı)
      ok(await o.ist('POST', '/api/tahsilat', await o.gir('ts'), { odemeTalebi: av.kimlik, tarih: '2026-11-20', kanal: 'Havale', tutar: av.tutar }));
      expect((await o.sup.query(`SELECT durum FROM odeme_talebi WHERE kimlik = $1`, [av.kimlik])).rows[0].durum).toBe('Ödendi');
    }
    expect((await statu(d.kimlik)).asama).toBe('Uygulama');

    // 5. Onarım iş emri, iç onay, firma kabulü (kodla), başlangıç kontrolü
    const e = ok(await o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, await o.gir('ty'), { tur: 'ON', teknikSonuc: 'S', firma, yer: 'Marmaris', kapsam: 'Onarım', teklif: t.kimlik, bedel: 510, tehlikeliAtik: true, atikSorumlusu: 'Firma Çevre Sorumlusu' }));
    const ek = await o.kart('İş Emri', e.kimlik); // SDL-K4: teklif içindeki iş emri onaysız yayımlanır; kart yalnız tutar teklifi aşarsa açılır
    if (ek) { if (ek.zincir.length > 1) ok(await o.karar(ek.kimlik, 'opm', 'Onaya Gönder')); ok(await o.karar(ek.kimlik, 'tid', 'Onayla')); }
    await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = $1`, [FIRMA_EP]);
    expect(ok(await o.ist('POST', `/api/firma-portal/is-emri/${e.kimlik}/yanit`, firmaC, { yanit: 'Kabul', kod: totpKodu(firmaGizli, suankiAdim()) })).statu).toBe('Başlangıç Kontrolünde');
    await o.sup.query(`INSERT INTO kalite_plani (dosya_ref, surum, kabul_sinifi, ozet, durum, hazirlayan_ref) VALUES ($1,1,'C','Ö','Onaylı',$2)`, [d.kimlik, o.K.tu]);
    await o.sup.query(`INSERT INTO baslangic_toplantisi (is_emri_ref, tarih, katilimcilar, konusulanlar, kaydeden_ref) VALUES ($1,current_date,'K','K',$2)`, [e.kimlik, o.K.ds]);
    ok(await o.ist('POST', `/api/is-emri/${e.kimlik}/baslangic`, await o.gir('tu'), { sonuc: 'Başlanabilir', onKosul: ['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut'] }));

    // 6. İlerleme, tamamlanma, teknik kabul ve iş emri kapanışı
    const bel = await o.belge(d.kimlik, 'ds', 'İlerleme ve Atık Belgesi');
    const il = ok(await o.ist('POST', `/api/firma-portal/is-emri/${e.kimlik}/ilerleme`, firmaC, { kalem: 'İnceleme', miktar: 10, belge: bel }));
    expect((await (await import('../src/ilerleme_hesap.js')).ilerlemeGorunumu(o.db, { isEmri: e.kimlik })).durum).toBe('Firma Beyanı'); void il; // SDL-K13: teknik kabulde birlikte doğrulanır
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${e.kimlik}/tamamlandi`, firmaC));
    await o.sup.query(`INSERT INTO kontrol_listesi_kaydi (kayit_no, dosya_ref, kontrol_listesi, statu, hazirlayan_ref) SELECT $1, dosya_ref, 'KL-01', 'Tamamlandı', $3 FROM is_emri WHERE kimlik = $2`, [`KL-${Math.random()}`, e.kimlik, o.K.tu]); // T3-224: teknik kabul kontrol listesi ister
    ok(await o.ist('POST', `/api/is-emri/${e.kimlik}/teknik-kabul`, await o.gir('tu'), { sonuc: 'Kabul' }));
    expect(ok(await o.ist('POST', `/api/is-emri/${e.kimlik}/kapat`, await o.gir('ds'), { atikBelgesi: bel })).statu).toBe('Kapalı');

    // 7. Proforma, iç onay (bireyselde bakiye ödenmeden teslim yapılmaz, bu yüzden teslimden önce), muhasebeye iletim, fatura bilgisi (muhasebeci keser; LGM numara üretmez) ve tahsilat
    const ts = await o.gir('ts');
    const p = ok(await o.ist('POST', `/api/teklif/${t.kimlik}/proforma`, ts));
    expect(p.proformaNo).toBe(`${d.dosyaNo}-OT01`);
    // V-1309: bireyselde tahsil edilen avans faturaya mahsup edilir; sigortalıda (eşik altı) avans yoktur
    const avans = Number((await o.sup.query(`SELECT coalesce(sum(x.tutar_eur), 0) s FROM tahsilat x JOIN odeme_talebi y ON y.kimlik = x.odeme_talebi_ref WHERE y.teklif_ref = $1`, [t.kimlik])).rows[0].s);
    expect(avans > 0).toBe(!sigortali); expect(p.mahsup).toBeCloseTo(avans, 2); expect(p.kalan).toBeCloseTo(p.toplam - avans, 2);
    { const pk = await o.kart('Proforma', p.kimlik); if (pk) await zincirOnayla(pk); else expect(p.onay).toBe('Gerekmedi'); } // R01: eski Müdür ara kademesi kalktı; F4 (ADM-2 A): teklifle aynı tutardaki proforma onaysız
    ok(await o.ist('POST', `/api/fatura/${p.kimlik}/muhasebeye`, ts));
    const pdf = await o.belge(d.kimlik, 'ts', 'Fatura PDF'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [pdf, p.kimlik]);
    ok(await o.ist('POST', `/api/fatura/${p.kimlik}/bilgi`, ts, { no: `UUA20260000000${++faturaSira}0`, tarih: '2026-11-10', kur: 40.1234, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: '2026-11-09', pdf }));
    const kalan = Number((await o.sup.query(`SELECT toplam_eur - tahsil_edilen_eur k FROM musteri_faturasi WHERE kimlik = $1`, [p.kimlik])).rows[0].k); // bireyselde avans mahsup edilmiş olabilir
    expect(ok(await o.ist('POST', '/api/tahsilat', ts, { fatura: p.kimlik, tarih: '2026-11-20', kanal: 'Havale', tutar: kalan }))).toMatchObject({ durum: 'Tahsil Edildi', kalan: 0 });

    // 8. Kontrol ve Teslim aşaması; alıcı doğrulaması, Teslime Hazır bildirimi, teslim ve yat sahibinin bağlantıdan SMS koduyla onayı (ONY-27)
    const dsC = await o.gir('ds');
    // SDL-K5: riskli olmayan dosyada teknik kabul nihai kabuldür; dosya kendiliğinden Teslim aşamasındadır.
    if ((await statu(d.kimlik)).asama !== 'Teslim') {
      if ((await statu(d.kimlik)).asama !== 'Kontrol') ok(await o.ist('POST', `/api/dosya/${d.kimlik}/asama`, dsC, { asama: 'Kontrol', gerekce: 'İş tamamlandı' })); // F4: son teknik kabulle Kontrol aşaması kendiliğinden
      { // DNT-136: Teknik Uzman kontrol listesini doldurur (kanıt isteyen maddeye dosya belgesi), Dosya Sorumlusu onaylar; sonra Teslim aşamasına geçilir
        const tuC = await o.gir('tu');
        const kl = ok(await o.ist('POST', `/api/dosya/${d.kimlik}/kontrol-listesi`, tuC, { kod: 'KL-TEK-001' })) as { kimlik: string; maddeler: string[] };
        const kanit = await o.belge(d.kimlik, 'tu', 'Kontrol Kanıtı');
        for (const m of kl.maddeler) ok(await o.ist('POST', `/api/kontrol-listesi/${kl.kimlik}/madde`, tuC, { madde: m, sonuc: 'Evet', kanit }));
        ok(await o.ist('POST', `/api/kontrol-listesi/${kl.kimlik}/tamamla`, dsC, {}));
      }
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/asama`, dsC, { asama: 'Teslim', gerekce: 'İş tamamlandı' }));
    }
    // SDL-K15: teknik kabulden sonra teslim kendiliğinden başlar (yat sahibinin portal hesabı varsa); başlamadıysa Dosya Sorumlusu elle başlatır.
    if (!(await o.sup.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor'`, [d.kimlik])).rowCount) {
      const sahibi = (await o.sup.query(`SELECT kimlik FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [d.kimlik])).rows[0].kimlik;
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/teslim-alici-dogrula`, dsC, { alici: sahibi, yontem: 'Kayıtlı Telefonla Geri Arama' }));
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/teslime-hazir`, dsC));
      ok(await o.ist('POST', `/api/firma-portal/is-emri/${e.kimlik}/teslim-talebi`, firmaC)); // firma teslimi talep eder
      ok(await o.ist('POST', `/api/dosya/${d.kimlik}/teslim`, dsC));
      expect((await o.kart('Teslim Talebi', d.kimlik)).durum).toBe('Tamamlandı'); // DNT-139: teslim başlatılınca talep karşılanır
    }
    await bagliOnay(`dosya_ref = $1 AND ony_kod = 'ONY-27'`, d.kimlik);
    expect((await o.sup.query(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [d.kimlik])).rows[0].durum).toBe('Teslim Edildi');

    // 9. Bildirimlerden doğan görevler sahiplerince tamamlanır (açık doğan görevle dosya kapanmaz, YG-1465)
    const dg = (await o.sup.query(`SELECT k.kimlik, coalesce(k.sahip_kullanici_ref, (SELECT a.kullanici_ref FROM rol_atamasi a WHERE a.rol_ref = k.sahip_rol_ref AND a.atama_durumu = 'Aktif' LIMIT 1)) sahip FROM is_karti k WHERE k.tur = 'Doğan Görev' AND k.nesne_kimligi = $1 AND k.durum = 'Bekliyor'`, [d.kimlik])).rows;
    // SDL-K1, SDL-K9: şablon yazılar kendiliğinden gittiği ve izleme görevleri açılmadığı için açık doğan görev kalmayabilir.
    for (const g of dg) { const kim = Object.entries(o.K).find(([, v]) => v === g.sahip)?.[0]; expect(kim, `görev sahibi kadroda yok: ${g.kimlik}`).toBeTruthy(); ok(await o.karar(g.kimlik, kim!, 'Tamamlandı')); }

    // 10. Teknik Kapalı ve Kapalı; her biri Operasyon Müdürü onayıyla
    const ds = await o.gir('ds'); const kontrol = { yetkiKapsam: true, uygulama: true, testKabul: true, acikKonu: true, garanti: true, arsiv: true, yazismaBeyani: true };
    if ((await statu(d.kimlik)).statu !== 'Aktif') { // SDL-K15: yat sahibinin teslim onayıyla kontroller yeşil; Kapanış Özeti kendiliğinden işlendi, koşullar tamam olduğundan dosya Kapalı
      void ds; void kontrol;
      expect(await statu(d.kimlik)).toMatchObject({ statu: 'Kapalı', kapanma_nedeni: 'Tamamlandı' });
    } else {
    const tk1 = await o.ist('POST', `/api/dosya/${d.kimlik}/kapanis`, ds, { ...kontrol, cikis: 'Teknik Kapalı' });
    ok(tk1); ok(await o.karar((await o.kart('Dosya Kapanışı', tk1.json().kimlik)).kimlik, 'opm', 'Onayla'));
    expect((await statu(d.kimlik)).statu).toBe('Teknik Kapalı');
    expect((await o.kart('Mali Kapanış Hazır', d.kimlik))?.durum).toBe('Bekliyor'); // DNT-140: tahsilat tamam, ödenmemiş hakediş yok
    const tk2 = await o.ist('POST', `/api/dosya/${d.kimlik}/kapanis`, ds, { ...kontrol, cikis: 'Kapalı', neden: 'Tamamlandı' });
    ok(tk2); ok(await o.karar((await o.kart('Dosya Kapanışı', tk2.json().kimlik)).kimlik, 'opm', 'Onayla'));
    expect(await statu(d.kimlik)).toMatchObject({ statu: 'Kapalı', kapanma_nedeni: 'Tamamlandı' });
    expect((await o.kart('Mali Kapanış Hazır', d.kimlik)).durum).toBe('Tamamlandı');
    }

    // 11. Sonuç tutarlılığı: açık görev kalmaz, tahsilat tam, karne kaydı tek
    expect((await o.sup.query(`SELECT tahsil_edilen_eur::float8 t, toplam_eur::float8 top FROM musteri_faturasi WHERE kimlik = $1`, [p.kimlik])).rows[0]).toEqual({ t: p.toplam, top: p.toplam });
    expect((await o.sup.query(`SELECT count(*)::int n FROM performans_olay_kaydi WHERE is_emri_ref = $1`, [e.kimlik])).rows[0].n).toBe(1);
    // Müşteri toplamda teklif tutarından fazla ödemez: avans ve fatura tahsilatlarının toplamı faturanın toplamına eşittir (avans mahsubu)
    expect(Number((await o.sup.query(`SELECT sum(tutar_eur) s FROM tahsilat WHERE dosya_ref = $1`, [d.kimlik])).rows[0].s)).toBeCloseTo(p.toplam, 2);
    expect((await o.sup.query(`SELECT tur FROM is_karti WHERE nesne_kimligi IN ($1, $2, $3) AND durum = 'Bekliyor' AND tur IN ('İş Emri', 'Fiyat Teklifi', 'Proforma', 'Dosya Kapanışı')`, [e.kimlik, t.kimlik, p.kimlik])).rows).toEqual([]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Keşiften Teklife' AND tamamlanma IS NULL`, [d.kimlik])).rows[0].n).toBe(0); // DNT-16: teklif gönderilince keşif sayacı durur
    return { kimlik: d.kimlik, dosyaNo: d.dosyaNo };
}

describe('uçtan uca: onarım dosyası ihbardan kapanışa (TST-1)', () => {
  it('sigortalı: ihbar → keşif → teklif → sigorta onayı → iş emri → teknik kabul → fatura → tahsilat → teslim → Kapalı', () => akis('Sigorta').then(() => undefined), 180_000);
  it('sigortasız (bireysel): ihbar → keşif → teklif → yat sahibi onayı → iş emri → teknik kabul → fatura → tahsilat → teslim → Kapalı', () => akis('Bireysel').then(() => undefined), 180_000);
  it('garanti: kapanmış dosyada garanti bildirimi → alındı bildirimi → keşif görevi → kök neden → Teknik Müdür kararı → kayıt kapanır, dosya yeniden açılmaz', async () => {
    const d = await akis('Bireysel'); const ds = await o.gir('ds');
    const g = ok(await o.ist('POST', `/api/dosya/${d.kimlik}/garanti-sikayet`, ds, { turler: ['Garanti bildirimi'], kanal: 'Telefon', oncelik: 'Normal', belirti: 'Pervane şaftında titreşim' }));
    expect(g.kayitNo).toBe(`${d.dosyaNo}-GK01`);
    expect((await o.kart('Garanti Keşfi', g.kimlik)).durum).toBe('Bekliyor');
    expect((await o.sup.query(`SELECT 1 FROM gonderim WHERE olay_anahtari LIKE $1`, [`alindi:${g.kimlik}%`])).rowCount).toBeGreaterThan(0); // BLD-62
    expect((await o.ist('POST', `/api/garanti-sikayet/${g.kimlik}/karar`, await o.gir('ty'), { gerekce: 'Montaj kaynaklı', karar: 'Garanti', maliyet: 300, nedenArastirmasi: 'Şaft hizası', kapat: true })).statusCode).toBe(409); // kök neden olmadan kapanmaz
    ok(await o.ist('POST', `/api/garanti-sikayet/${g.kimlik}/kok-neden`, ds, { problem: 'Titreşim', dogrudan: 'Hiza kaçıklığı', kokNeden: 'Hiza kontrol talimatı eksik' }));
    ok(await o.ist('POST', `/api/garanti-sikayet/${g.kimlik}/karar`, await o.gir('ty'), { gerekce: 'Montaj kaynaklı', karar: 'Garanti', maliyet: 300, nedenArastirmasi: 'Şaft hizası', kapat: true }));
    expect((await o.sup.query(`SELECT statu FROM garanti_sikayet WHERE kimlik = $1`, [g.kimlik])).rows[0].statu).toBe('Kapalı');
    expect((await statu(d.kimlik)).statu).toBe('Kapalı'); // YG-081: garanti dosyayı yeniden açmaz
    expect((await o.sup.query(`SELECT count(*)::int n FROM musteri_faturasi WHERE dosya_ref = $1`, [d.kimlik])).rows[0].n).toBe(1); // garanti işi yat sahibine faturalanmaz
  }, 240_000);
  it('sigorta kısmi onay: onaylanmayan kalem iş emrine ve faturaya girmez, yeniden teklif görevi açılır; dosya kapanır', async () => {
    const d = await akis('Sigorta', { kismi: true });
    const t = (await o.sup.query(`SELECT kimlik FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu = 'Karar'`, [d.kimlik])).rows[0].kimlik;
    const k = (await o.sup.query(`SELECT onay_durumu, tutar_eur::float8 t FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [t])).rows;
    expect(k.map((x) => x.onay_durumu)).toEqual(['Onaylandı', 'Onaylanmadı']);
    expect(Number((await o.sup.query(`SELECT kdv_haric_eur FROM musteri_faturasi WHERE teklif_ref = $1`, [t])).rows[0].kdv_haric_eur)).toBeCloseTo(k[0].t, 2); // faturada yalnız onaylanan kalem
    expect((await o.sup.query(`SELECT aciklama FROM is_emri_kalemi i JOIN is_emri e ON e.kimlik = i.is_emri_ref WHERE e.dosya_ref = $1 AND e.is_emri_turu = 'ON'`, [d.kimlik])).rows.map((x) => x.aciklama)).toEqual(['İnceleme']);
    expect(await o.kart('Fiyat Teklifi Hazırla', t)).toBeDefined(); // onaylanmayan kalem için yeniden teklif görevi
  }, 180_000);
  it('cayma: bireysel yat sahibi erken başlama onayı vermezse iş emri yasal bekleme süresince açılmaz; cayma kaydedilince engel kalıcıdır', async () => {
    const d = await akis('Bireysel', { teklifteDur: true }); const t = d.teklif!;
    ok(await o.ist('POST', `/api/teklif/${t}/gonder`, await o.gir('ts')));
    const ony = (await o.sup.query(`SELECT kimlik FROM onay_talebi WHERE nesne_kimligi = $1 AND ony_kod = 'ONY-23' ORDER BY olusturma_zamani DESC LIMIT 1`, [t])).rows[0].kimlik;
    const bag = ((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`onay-bag:${ony}`])).rows[0].metin as string).match(/#onay=([\w-]+)/)![1];
    const kutular = (await o.ist('GET', `/api/onay/${bag}`)).json().kutular as { ad: string; zorunlu?: boolean }[];
    ok(await o.ist('POST', `/api/onay/${bag}/kod`, undefined, { kanal: 'SMS' })); const kod = o.sms.gidenler.at(-1)!.metin.match(/\d{6}/)![0];
    ok(await o.ist('POST', `/api/onay/${bag}/karar`, undefined, { kod, kutular: Object.fromEntries(kutular.filter((x) => x.zorunlu).map((x) => [x.ad, true])) })); // erken ifa kutusu işaretlenmedi
    const c = (await o.sup.query(`SELECT erken_ifa_onayi, (cayma_bitis - sozlesme_zamani) > interval '13 days' ondort FROM on_bilgilendirme_cayma_kaydi WHERE teklif_ref = $1`, [t])).rows[0];
    expect(c).toEqual({ erken_ifa_onayi: false, ondort: true });
    const ie = () => o.gir('ty').then((k) => o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, k, { tur: 'ON', teknikSonuc: 'S', firma, yer: 'Marmaris', kapsam: 'Onarım', teklif: t, bedel: 510 }));
    expect((await ie()).json().hata).toContain('yasal bekleme');
    ok(await o.ist('POST', `/api/teklif/${t}/cayma`, await o.gir('ds')));
    await o.sup.query(`UPDATE on_bilgilendirme_cayma_kaydi SET cayma_bitis = now() - interval '1 minute' WHERE teklif_ref = $1`, [t]); // süre dolsa da cayma kaydı engeller
    expect((await ie()).statusCode).toBe(409);
  }, 180_000);
  it('yurt dışı (bireysel): CEO istisnası → uygunluk kontrolü → ulaşım planı → LGM keşfi → fiyat talebi → teklif (GMY) → avans → iş emri → kapanış', () => akis('Bireysel', { yurtDisi: true }).then(() => undefined), 240_000);
  it('kurumsal: ihbar → keşif → teklif → onay → başta avans → iş emri → teknik kabul → fatura (avans mahsuplu) → tahsilat → teslim → Kapalı', () => akis('Kurumsal').then(() => undefined), 180_000);
  it('acil: çağrı → Kritik dosya → sıradaki sağlayıcı → firma kabulü → AC iş emri → teknik kabul → acil kapanış → esas onarıma devam', async () => {
    await o.sup.query(`UPDATE kurulus SET acil_hizmet_verir = true, acil_arama_sirasi = 1, acil_musaitlik = true WHERE kimlik = $1`, [firma]);
    const r = ok(await o.ist('POST', '/api/acil/cagri', await o.gir('ds'), { telefon: '+905550007777', yatAdi: 'Uçtan Uca Acil Yat', konum: 'Göcek', olay: 'Su alıyor', olayTuru: 'Su Alma veya Batma' }));
    expect(await statu(r.kimlik)).toMatchObject({ statu: 'Aktif' });
    expect((await o.sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0].oncelik).toBe('Kritik');
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003333',$2)`, [r.kimlik, o.K.ds]);
    if (!(await o.sup.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [r.kimlik])).rowCount) ok(await o.ata(r.kimlik, 'tu', 'Teknik Uzman', 'tm')); // nöbet çizelgesi yoksa Teknik Müdür atar
    // Sıralı aramada çağrı firmaya düşer; firma kabulü AC iş emrini açar
    const cg = (await o.ist('GET', '/api/firma-portal/acil-cagrilar', firmaC)).json().find((x: { dosya_no?: string; dosyaNo?: string }) => (x.dosya_no ?? x.dosyaNo) === r.dosyaNo) ?? (await o.ist('GET', '/api/firma-portal/acil-cagrilar', firmaC)).json()[0];
    const y = ok(await o.ist('POST', `/api/firma-portal/acil-cagri/${cg.kimlik}/yanit`, firmaC, { yanit: 'Kabul', tahmini: 1000 }));
    expect(y).toMatchObject({ durum: 'Kabul', isEmriNo: `${r.dosyaNo}-AC01`, sinirDurumu: 'Sınır Altında' });
    // AC iş emri: tamamlanma, teknik kabul ve kapanış
    const ac = y.isEmri as string;
    const st = (await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [ac])).rows[0].statu;
    if (st !== 'Aktif') ok(await o.ist('POST', `/api/is-emri/${ac}/baslangic`, await o.gir('tu'), { sonuc: 'Başlanabilir', onKosul: ['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut'] }));
    ok(await o.ist('POST', `/api/firma-portal/is-emri/${ac}/tamamlandi`, firmaC));
    await o.sup.query(`INSERT INTO kontrol_listesi_kaydi (kayit_no, dosya_ref, kontrol_listesi, statu, hazirlayan_ref) SELECT $1, dosya_ref, 'KL-01', 'Tamamlandı', $3 FROM is_emri WHERE kimlik = $2`, [`KL-${Math.random()}`, ac, o.K.tu]); // T3-224: teknik kabul kontrol listesi ister
    ok(await o.ist('POST', `/api/is-emri/${ac}/teknik-kabul`, await o.gir('tu'), { sonuc: 'Kabul' }));
    expect(ok(await o.ist('POST', `/api/is-emri/${ac}/kapat`, await o.gir('ds'), {})).statu).toBe('Kapalı');
    // Acil müdahale kapanışı; esas onarıma devam kararıyla dosya normal akışta kalır, yat sahibine BLD-55 gider (tutarsız)
    ok(await o.ist('POST', `/api/acil/${r.kimlik}/kapat`, await o.gir('ds'), { sonuc: 'Sızıntı kesildi', risk: 'Kontrol altında', devam: 'Esas Onarıma Devam' }));
    expect((await o.sup.query(`SELECT durum, devam_karari FROM acil_mudahale WHERE dosya_ref = $1`, [r.kimlik])).rows[0]).toEqual({ durum: 'Kapalı', devam_karari: 'Esas Onarıma Devam' });
    expect((await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 LIMIT 1`, [`bld55:${r.kimlik}`])).rows[0].metin).not.toContain('EUR');
    expect((await statu(r.kimlik)).statu).toBe('Aktif');
    expect((await o.sup.query(`SELECT count(*)::int n FROM acil_gorev_cagrisi WHERE dosya_ref = $1 AND durum = 'Gönderildi'`, [r.kimlik])).rows[0].n).toBe(0);
  }, 120_000);
});

// DNT-3: yetki taraması. Akışların ürettiği gerçek kayıtlar, kimlik alan her GET ucunda dış firma kullanıcısıyla denenir;
// firma portalına ait olmayan bir uç kayıt döndürürse (200) yetki açığıdır.
describe('yetki taraması (DNT-3)', () => {
  it('dış firma kullanıcısı iç kayıtları kimlikle okuyamaz', async () => {
    const { readdirSync, readFileSync } = await import('node:fs'); const { join } = await import('node:path');
    const KAYNAK = join(import.meta.dirname, '..', 'src');
    const rotalar = new Set<string>();
    for (const f of readdirSync(KAYNAK).filter((x) => x.endsWith('.ts'))) for (const m of readFileSync(join(KAYNAK, f), 'utf8').matchAll(/\bs\.get\('([^']*:[A-Za-z]+[^']*)'/g)) rotalar.add(m[1]!);
    const tablolar = (await o.sup.query(`SELECT c.table_name t FROM information_schema.columns c JOIN information_schema.tables x ON x.table_name = c.table_name AND x.table_schema = 'public' AND x.table_type = 'BASE TABLE' WHERE c.table_schema = 'public' AND c.column_name = 'kimlik' AND c.data_type = 'uuid'`)).rows.map((r) => r.t as string);
    const kimlikler = new Map<string, string[]>();
    for (const t of tablolar) kimlikler.set(t, (await o.sup.query(`SELECT kimlik::text k FROM ${t} ORDER BY random() LIMIT 3`)).rows.map((r) => r.k as string));
    const CEKIRDEK = ['dosya', 'teklif', 'is_emri', 'kurulus', 'belge', 'musteri_faturasi', 'odeme_talebi', 'yat', 'talep', 'is_karti', 'personel_karti', 'kapsam_cetveli'];
    const havuz = (yol: string) => {
      const ilk = (yol.split('/')[1] ?? '').replace(/-/g, '_');
      const es = tablolar.filter((t) => t === ilk || t.startsWith(ilk) || ilk.startsWith(t));
      return [...new Set((es.length ? es : CEKIRDEK).flatMap((t) => kimlikler.get(t) ?? []))];
    };
    const tara = async (c: string, dis: boolean) => { const acik: string[] = [];
    for (const r of rotalar) {
      if (/^\/(firma-portal|portal|kimlik|hesabim|onay|u|anket|randevu-teyit|numara-dogrula|ekip-karti|dogrula|acik|paylasim)\b/.test(r)) continue;
      if (r === '/dosya/:id/yazisma') continue; // iş emri olan firma dosya yazışmasına bilerek katılır (disDosyaBagi)
      if (!dis && ['/periyodik-is/:id/kontrol-listesi', '/is-kurali/is-turu/:tur'].includes(r)) continue; // şirket içi ortak kontrol soruları ve iş kuralı parametresi
      const ad = [...r.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1]!);
      if (ad.some((p) => ['kod', 'belirtec', 'jeton', 'b'].includes(p))) continue;
      for (const id of havuz(r)) {
        const u = '/api' + r.replace(/:([A-Za-z]+)/g, (_, p: string) => (p === ad[0] ? id : p === 'yil' ? '2026' : p === 'tur' ? 'dosya' : '1'));
        const x = await o.ist('GET', u, c);
        if (x.statusCode === 200 && x.body.length > 2 && x.body !== '[]' && x.body !== '{}') { acik.push(`${r} → ${x.body.slice(0, 120)}`); break; }
      }
    }
    console.log(`DNT-3 ${dis ? 'dış firma' : 'iç ilgisiz'}: ${rotalar.size} uç; açık aday: ${acik.length}\n${acik.join('\n')}`);
    return acik; };
    expect(await tara(firmaC, true)).toEqual([]);
    expect(await tara(await o.gir('idr'), false)).toEqual([]);
  }, 600_000);
});

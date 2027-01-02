import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aydinlatmaKodu } from '../src/adimlar.js';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { ON_KOSULLAR } from '../src/firma_ek.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

/**
 * F4 (CEO 26.12.2026, ADM-1 A, ADM-2 A, ADM-3 A; GNL-1): onarım, teslim ve kapanış sadeleşmesi. Tek paketli sigortalı dosya baştan sona yürür:
 * (a) parasal onay keşif paketinin ortak onay kartında üçüncü imza; onayla Dosya Sorumlusuna yalnız Dış Gönderim Teyidi kartı.
 * (b) onarım iş emri onaylı tekliften dolu ve doğrudan tek onay kartına (Operasyon Müdürünün kontrol adımı yok); ruhsat/kimlik eksikliği kartta uyarı.
 * (c) firma ön koşulları kabulde işaretler; tamamsa iş kendiliğinden başlar, eksikse Teknik Müdüre kart; başlangıç toplantısı isteğe bağlı.
 * (d) kontrol listesi ve nihai kabul teknik kabule katılır: iş emri kendiliğinden kapanır, Kontrol ve Teslim aşamaları kendiliğinden, garanti varsayılanla.
 * (e) Kapanış Özeti tek ekran ve tek onay; finansal koşullar tamamlanınca dosya kendiliğinden Kapalı. (f) performans kendiliğinden. (g) arşiv kendiliğinden.
 * (h) proforma teklifle aynı tutardaysa onaysız. (i) İlerleme Özeti sigortaya ve eksperine çift teyitle. (j) ödeme talimatı kendiliğinden, TİD yalnız onaylar.
 * (k) eski açık kartlar kurulum eşitlemesinde Yerine Geçti. (n) F3-K1 A eksik bilgi kartları açılmaz. (o) F3-K3 A sigorta e-postasını Operasyon Müdürü de girer.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', ts2: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı', hud: 'Hukuk, Risk ve Uyum Direktörü' };
const FIRMA_EP = 'firma@deneme.yatonet.local'; const EKSPER_EP = 'eksper.f4@deneme.yatonet.local'; const SIGORTA_EP = 'hasar.f4@sg-sigorta.com.tr';
const KARTELA = 'KESIF-01.01.03-01';
let o: Ortam; let firma: string; let firmaC: string; let firmaGizli: string;
const S: { dosya?: string; dosyaNo?: string; kn?: string; teklif?: string; on?: string; hakedis?: string; proforma?: string; talimat?: string } = {};

async function firmaGir() {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: PAROLA } }));
  firmaGizli = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli;
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(firmaGizli, suankiAdim()) }));
}
const firmaKodu = async () => { await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = $1`, [FIRMA_EP]); return totpKodu(firmaGizli, suankiAdim()); };
const satir = async (t: string, id: string) => (await o.sup.query(`SELECT * FROM ${t} WHERE kimlik = $1`, [id])).rows[0];
const dosya = async () => (await o.sup.query(`SELECT * FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0];
const kartlar = async (tur: string, nesne: string) => (await o.sup.query(`SELECT * FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 ORDER BY olusturma_zamani`, [tur, nesne])).rows;
// SDL-K1: şablon yazılar kendiliğinden gider; serbest metinli yazı için çift teyit yardımcısı korunur.
export const teyit = async (gonderim: string, kim: string) => { for (const adim of [1, 2]) { const r = await o.ist('POST', `/api/sigorta-gonderim/${gonderim}/teyit`, await o.gir(kim), { adim }); expect(r.statusCode, r.body).toBe(200); } };
/** Firma portalından iş emrine belge (kanıt, hakediş, fatura). */
const firmaBelge = async (isEmri: string, ad: string) => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent(ad)}&tur=Foto&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${isEmri}&kaynak=${encodeURIComponent('Sistem')}&dosya=k.pdf`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: firmaC }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_f4_onarim_kapanis', KADRO);
  await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
  await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,'SG')`, [o.K.sc]);
  firmaC = await firmaGir();
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'F4 Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  expect((await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: fk })).statusCode).toBe(200);
  // Ödeme talimatı kapısı (ağa kabulde tamamlanmış sicil): teyitli IBAN, SGK ve vergi borcu yoktur yazıları.
  await o.sup.query(`INSERT INTO banka_hesabi (kurulus_ref, iban, durum, giren_ref) VALUES ($1,'TR330006100519786457841326','Geçerli',$2)`, [firma, o.K.ts]);
  await o.sup.query(`INSERT INTO sicil_belgesi (kurulus_ref, tur, gecerlilik_bitis, kontrol_eden_ref) VALUES ($1,'SGK Borcu Yoktur Yazısı','2099-01-01',$2), ($1,'Vergi Borcu Yoktur Yazısı','2099-01-01',$2)`, [firma, o.K.ts]);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('F4: paketli sigortalı dosya onarımdan arşive', () => {
  it('(o) F3-K3 A: sigorta e-postasını dosyanın Operasyon Müdürü de girer; ekip dışı Teknik Uzman giremez', async () => {
    const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo: 'H-F4', yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' });
    S.dosya = d.kimlik; S.dosyaNo = d.dosyaNo;
    await o.ekipKur(d.kimlik);
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
    await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/sigorta-eposta`, await o.gir('tu'), { eposta: SIGORTA_EP })).statusCode).toBe(404);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/sigorta-eposta`, await o.gir('oy'), { eposta: SIGORTA_EP });
    expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('oy'))).json().yetki.sigortaAdresi).toBe(true);
    expect((await o.sup.query(`SELECT t.eposta FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [d.kimlik])).rows[0].eposta).toBe(SIGORTA_EP);
    // Eksper (İlerleme Özeti ve teklif ona da gider).
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/eksper`, await o.gir('ds'), { ad: 'F4 Eksper', eposta: EKSPER_EP, unvan: 'F4 Ekspertiz' })).statusCode).toBe(200);
    const h = (await o.sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = (SELECT parola_ozeti FROM kullanici_hesabi WHERE kimlik = $2), izin_adimi_zamani = now() WHERE e_posta = $1 RETURNING kimlik`, [EKSPER_EP, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [h, aydinlatmaKodu('Sigorta Şirketi / Eksper')]);
    await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [h]);
  });

  it('(a) parasal onay keşif paketinin ortak onay kartında üçüncü imza (SDL-K12: eşik altında kendiliğinden); onaylanınca Müşteriye Gönder yok, Dosya Sorumlusuna Dış Gönderim Teyidi', async () => {
    const kn = await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Göcek Marina', kapsam: 'İskele borda hasarının keşfi', bedel: 0 });
    expect(kn.statusCode, kn.body).toBe(200); S.kn = kn.json().kimlik;
    const zaman = new Date(Date.now() + 2 * 86_400_000); zaman.setUTCMinutes(0, 0, 0);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${S.kn}/yanit`, firmaC, { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: zaman.toISOString() })).statusCode).toBe(200);
    const p = await o.ist('POST', `/api/firma-portal/is-emri/${S.kn}/kesif-paketi`, firmaC, { tarih: '2026-12-20', bulgular: 'İskele bordada jelkot çatlağı', sure: 5, degerlendirme: 'Yerinde onarılabilir', kalemler: [{ kartela: KARTELA, miktar: 10, fiyat: 55 }, { aciklama: 'Pervane sökme ve takma', birim: 'set', miktar: 1, fiyat: 400 }] });
    expect(p.statusCode, p.body).toBe(200);
    const v = (await o.ist('GET', `/api/dosya/${S.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    for (const s of v.paket.satirlar) expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/satir`, await o.gir('ty'), { satir: s.kimlik, olcut: 'Yüzey düz, çatlak yok, renk uyumlu' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: 'B' })).statusCode).toBe(200);
    await o.belge(S.dosya!, 'ds', 'Vekaletname'); // ihbarı kaptan yaptığından Onay kapısı vekâletname arar; SDL-K12: eşik altı teklif paket onayında onaylanıp gittiğinden önce yüklenir (ruhsat ve kimlik aranmaz; RK2-A uyarısı için yüklenmez)
    const on = await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, await o.gir('ty'), {}); expect(on.statusCode, on.body).toBe(200);
    S.teklif = on.json().teklif.kimlik;
    if ((await satir('fiyat_teklifi', S.teklif!)).statu === 'Taslak') { // çerçeve sözleşmesiz sigorta dosyasında ödeme vadesi istenir ("Teklifi Tamamla" koşullu kartı kalır)
      expect((await kartlar('Teklifi Tamamla', S.teklif!)).at(-1)?.durum).toBe('Bekliyor');
      const ts = (await dosya()).ticari_sorumlu_ref === o.K.ts ? 'ts' : 'ts2';
      expect((await o.ist('POST', `/api/teklif/${S.teklif}/odeme-bilgisi`, await o.gir(ts), { odemeVadesi: '30 gün', faturaBilgisi: 'SG vergi bilgileri' })).statusCode).toBe(200);
      const g = await o.ist('POST', `/api/teklif/${S.teklif}/onaya-gonder`, await o.gir(ts), {}); expect(g.statusCode, g.body).toBe(200);
    }
    // SDL-K12: bant içi ve 5.000 EUR altı teklifte Ticari İşler Direktörü parasal onay kartı açılmaz; üçüncü imza 'Eşik Altı' olarak onaylı görünür.
    expect(await kartlar('Fiyat Teklifi', S.teklif!)).toEqual([]);
    const pv = (await o.ist('GET', `/api/dosya/${S.dosya}/kesif-paketi`, await o.gir('oy'))).json().paket;
    expect(pv.parasal).toMatchObject({ durum: 'Onayladı', makam: 'Parasal Onay · Eşik Altı', kart: null });
    expect(pv.ortak.makamlar.map((m: { makam: string }) => m.makam)).toEqual(['Teknik Müdür', 'Parasal Onay · Eşik Altı']); // SDL-K11: yalnız Teknik Müdür
    // SDL-K1: onaylanan teklif çift teyitsiz kendiliğinden sigortaya gider.
    expect((await satir('fiyat_teklifi', S.teklif!)).statu).toBe('Gönderildi');
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/kesif-paketi`, await o.gir('oy'))).json().paket.parasal.durum).toBe('Onayladı');
    expect(await kartlar('Müşteriye Gönder', S.teklif!)).toEqual([]);
    const sg = (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE tur = 'Fiyat Teklifi' AND nesne_kimligi = $1`, [S.teklif])).rows;
    expect(sg.length).toBe(1); expect(sg[0]).toMatchObject({ durum: 'Gönderildi', otomatik: true, sorumlu_ref: o.K.ds, alici: SIGORTA_EP });
    expect(await kartlar('Dış Gönderim Teyidi', sg[0].kimlik)).toEqual([]);
    expect((await satir('fiyat_teklifi', S.teklif!)).statu).toBe('Gönderildi');
    expect((await dosya()).asama).toBe('Onay');
  });

  it('(b) sigorta onayıyla onarım iş emri tekliften dolu ve doğrudan tek onay kartına gider; ruhsat ve kimlik eksikliği kartta uyarı; kontrol görevi yok', async () => {
    const sc = await o.gir('sc');
    const tk = (await o.ist('GET', `/api/sigorta/teklif/${S.teklif}`, sc)).json();
    const r = await o.ist('POST', `/api/sigorta/teklif/${S.teklif}/karar`, sc, { siralar: tk.kalemler.map((x: { sira_no: number }) => x.sira_no), surum: tk.surum_no });
    expect(r.statusCode, r.body).toBe(200);
    expect((await dosya()).asama).toBe('Uygulama');
    const e = (await o.sup.query(`SELECT * FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON'`, [S.dosya])).rows;
    expect(e.length).toBe(1); S.on = e[0].kimlik;
    expect(e[0]).toMatchObject({ statu: 'Kabul Bekliyor' /* SDL-K4 */, kurulus_ref: firma, teklif_ref: S.teklif, hazirlayan_ref: o.K.ty }) // İSE-1: onarım iş emrini Teknik Müdür hazırlar;
    expect(await kartlar('Onarım İş Emrini Kontrol Et', S.on!)).toEqual([]);
    // SDL-K4 (CEO 31.12.2026): firma bedeli onaylı teklifin firma maliyeti içinde; İş Emri onay kartı açılmaz, iş emri firmaya gider.
    expect(await kartlar('İş Emri', S.on!)).toEqual([]);
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'İş Emri Onaysız (Teklif İçinde)' AND nesne_kimligi = $1`, [S.on])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_emri_kalemi WHERE is_emri_ref = $1`, [S.on])).rows[0].n).toBe(2);
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Onarım İş Emri Kendiliğinden Onaya Gönderildi' AND nesne_kimligi = $1`, [S.on])).rowCount).toBe(1);
    expect((await satir('is_emri', S.on!)).statu).toBe('Kabul Bekliyor');
    expect((await (await import('../src/zorunlu_form.js')).zorunluFormlar(o.db, S.dosya!)).find((x) => x.kod === 'FR-ONR-002')).toBeUndefined(); // K4b-K1: firma kabul etmeden form aranmaz
  });

  it('(c) firma Tüm ön koşullar sağlandı diyerek kabul eder (ÖNK-1; ekran sağlanan ön koşulların tam listesini gönderir): başlangıç toplantısı olmadan iş kendiliğinden başlar; ayrı teslim tarihi gönderimi yok (ADM-4 A)', async () => {
    const a = (await o.ist('GET', `/api/firma-portal/is-emri/${S.on}`, firmaC)).json();
    expect(a.onKosullar).toEqual(ON_KOSULLAR);
    const r = await o.ist('POST', `/api/firma-portal/is-emri/${S.on}/yanit`, firmaC, { yanit: 'Kabul', kod: await firmaKodu(), onKosul: ON_KOSULLAR });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().statu).toBe('Aktif');
    const e = await satir('is_emri', S.on!);
    expect(e).toMatchObject({ statu: 'Aktif', baslangic_sonucu: 'Başlanabilir', firma_on_kosul: ON_KOSULLAR });
    expect((await o.sup.query(`SELECT count(*)::int n FROM baslangic_toplantisi WHERE is_emri_ref = $1`, [S.on])).rows[0].n).toBe(0);
    expect(await kartlar('İşe Başlama Kontrolü', S.on!)).toEqual([]);
    const tg = (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE tur = 'BLD-02' AND dosya_ref = $1`, [S.dosya])).rows;
    expect(tg).toEqual([]); // ADM-4 A (CEO 27.12.2026): teslim tarihi sigortaya ilk İlerleme Özetiyle gider
  });

  it('K4-K2: ön koşulları tamam paketli dosyada FR-ONR-002 eksik sayılmaz, Yapılacaklar listesinde Form Bekleniyor çıkmaz; başlangıç toplantısı kaydının olmaması hiçbir uyarı doğurmaz', async () => {
    expect((await o.sup.query(`SELECT count(*)::int n FROM baslangic_toplantisi t JOIN is_emri e ON e.kimlik = t.is_emri_ref WHERE e.dosya_ref = $1`, [S.dosya])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1`, [S.dosya])).rowCount).toBe(1);
    const d = await dosya(); expect(d.statu).toBe('Aktif');
    const { zorunluFormlar } = await import('../src/zorunlu_form.js');
    expect((await zorunluFormlar(o.db, S.dosya!)).find((x) => x.kod === 'FR-ONR-002')).toMatchObject({ var: true });
    const v = (await o.ist('GET', `/api/dosya/${S.dosya}`, await o.gir('ds'))).json();
    const isler = (v.yapilacaklar as { is: string }[]).map((x) => x.is);
    expect(isler.filter((x) => x.startsWith('Form Bekleniyor: Onarım Alanı Teslimi'))).toEqual([]);
    expect(isler.filter((x) => /toplant/i.test(x))).toEqual([]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE durum = 'Bekliyor' AND (baslik ILIKE '%aşlangıç toplantı%' OR ozet ILIKE '%aşlangıç toplantı%')`)).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE baslik ILIKE '%aşlangıç toplantı%' OR ozet ILIKE '%aşlangıç toplantı%'`)).rows[0].n).toBe(0);
  });

  it('(c) ön koşul eksikse iş başlamaz; yalnız o zaman Teknik Müdüre İşe Başlama Kontrolü kartı düşer; Teknik Müdür gerekçeyle başlatır', async () => {
    const e2 = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, teklif_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, hazirlayan_ref, teknik_sonuc, statu, yayim_zamani, yanit_son) VALUES ($1,'ON',$2,$3,$4,'Göcek','Ek deneme işi',0,$5,'Tamam','Kabul Bekliyor',now(),now() + interval '1 day') RETURNING kimlik`, [`${S.dosyaNo}-ON99`, S.dosya, S.teklif, firma, o.K.oy])).rows[0].kimlik;
    const r = await o.ist('POST', `/api/firma-portal/is-emri/${e2}/yanit`, firmaC, { yanit: 'Kabul', kod: await firmaKodu(), onKosul: ON_KOSULLAR.filter((x) => x !== 'Enerji Kesme') });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().statu).toBe('Başlangıç Kontrolünde');
    const k = (await kartlar('İşe Başlama Kontrolü', e2))[0];
    expect(k).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ty }); expect(k.ozet).toContain('Enerji Kesme');
    const ok = (await o.ist('GET', `/api/is-emri/${e2}/on-kosullar`, await o.gir('ty'))).json();
    expect(ok.eksik).toEqual(['Enerji Kesme']);
    const b = await o.ist('POST', `/api/is-emri/${e2}/baslangic`, await o.gir('ty'), { sonuc: 'Koşullu Başlanabilir', onKosul: ok.firma, gerekce: 'Enerji kesme gerekmiyor; iş elektriksiz bölgede' });
    expect(b.statusCode, b.body).toBe(200);
    expect((await satir('is_emri', e2)).statu).toBe('Aktif');
    expect((await kartlar('İşe Başlama Kontrolü', e2))[0].durum).toBe('Tamamlandı');
    await o.sup.query(`UPDATE is_emri SET statu = 'İptal' WHERE kimlik = $1`, [e2]); // deneme işi akıştan çıkar
  });

  it('(i) ADM-3 A: İlerleme Özeti taslağını program yazar; yat sahibine ek olarak sigortaya ve eksperine Dosya Sorumlusunun çift teyidiyle gider', async () => {
    const ds = await o.gir('ds');
    const t = (await o.ist('GET', `/api/dosya/${S.dosya}/ilerleme-ozeti/taslak`, ds)).json();
    expect(t.sonrakiAdim).toContain('Onarım sürüyor'); expect(t).toMatchObject({ sigortaya: true, eksper: true });
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/ilerleme-ozeti`, ds, { sonrakiAdim: t.sonrakiAdim });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().gonderim).toBeTruthy();
    const g = await satir('sigorta_gonderim', r.json().gonderim);
    expect(g).toMatchObject({ tur: 'İlerleme Özeti', alici: SIGORTA_EP, durum: 'Gönderildi', otomatik: true, sorumlu_ref: o.K.ds, nesne_kimligi: r.json().belgeSurumu }); // SDL-K1
    expect(g.veri).toMatchObject({ ekAlicilar: [EKSPER_EP], alicilar: ['Sigorta', 'Eksper'] });
    expect(g.metin).not.toContain('F4 Tersane'); // firma adı yazılmaz
    expect((await o.sup.query(`SELECT hedef FROM gonderim WHERE olay_anahtari LIKE $1 ORDER BY hedef`, [`ilerleme-sigorta:${g.kimlik}%`])).rows.map((x) => x.hedef)).toEqual([EKSPER_EP, SIGORTA_EP]);
  });

  it('(d) teknik kabul ekranında kontrol listesi doldurulur; iş emri kendiliğinden kapanır, Kontrol aşaması kendiliğinden; Teknik Müdürün tek onayıyla liste, garanti, nihai kabul ve Teslim', async () => {
    const tu = await o.gir('tu'); const ty = await o.gir('ty');
    const { ilerlemeGorunumu } = await import('../src/ilerleme_hesap.js');
    expect((await ilerlemeGorunumu(o.db, { isEmri: S.on! })).yuzde).toBeLessThan(100); // firma ilerleme girmeden İş Tamamlandı der (U1-059 durumu)
    const it0 = await o.ist('POST', `/api/firma-portal/is-emri/${S.on}/tamamlandi`, firmaC); expect(it0.statusCode).toBe(200);
    // İLR-1 (CEO 02.01.2027, karar 116): İş Tamamlandı ilerlemeyi %100 yapar; kalan miktarlar firma beyanıdır, iz düşer.
    expect(it0.json().tamamlananKalem).toBeGreaterThan(0);
    expect(await ilerlemeGorunumu(o.db, { isEmri: S.on! })).toMatchObject({ yuzde: 100, durum: 'Firma Beyanı' });
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'İş Tamamlandı Bildirildi'`, [S.on])).rowCount).toBe(1);
    const bedel = Number((await satir('is_emri', S.on!)).firma_bedeli_eur);
    const hk = await o.ist('POST', `/api/firma-portal/is-emri/${S.on}/hakedis`, firmaC, { brut: bedel, belge: await firmaBelge(S.on!, 'Hakediş Kanıtı') });
    expect(hk.statusCode, hk.body).toBe(200); S.hakedis = hk.json().kimlik;
    expect((await o.ist('POST', `/api/hakedis/${S.hakedis}/dogrula`, await o.gir('ds'), { karar: 'Doğrula' })).statusCode).toBe(200);
    expect(await ilerlemeGorunumu(o.db, { isEmri: S.on! })).toMatchObject({ yuzde: 100, durum: 'Doğrulandı' }); // İLR-1: hakedişle birlikte doğrulanır (SDL-K13)
    // Kalite planı gereklilikleri (paketle oluştu) kanıta bağlanır.
    for (const [n, x] of (await o.sup.query(`SELECT g.kimlik FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1`, [S.dosya])).rows.entries()) expect((await o.ist('POST', `/api/gereklilik/${x.kimlik}/kanit`, tu, { belge: await o.belge(S.dosya!, 'tu', `Gereklilik kanıtı ${n + 1}`), durum: 'Karşılandı' })).statusCode).toBe(200);
    // Teknik Kabul ekranı: kontrol listesi aynı ekranda doldurulur, ardından Teknik Kabul Ver.
    const kl = await o.ist('POST', `/api/dosya/${S.dosya}/kontrol-listesi`, tu, { kod: 'KL-TEK-001' }); expect(kl.statusCode, kl.body).toBe(200);
    const kanit = await o.belge(S.dosya!, 'tu', 'Kontrol kanıtı');
    for (const m of kl.json().maddeler) expect((await o.ist('POST', `/api/kontrol-listesi/${kl.json().kimlik}/madde`, tu, { madde: m, sonuc: 'Evet', kanit })).statusCode).toBe(200);
    const tk = await o.ist('POST', `/api/is-emri/${S.on}/teknik-kabul`, tu, { sonuc: 'Kabul' }); expect(tk.statusCode, tk.body).toBe(200);
    expect((await satir('is_emri', S.on!)).statu).toBe('Kapalı');
    // SDL-K5: öncelik Kritik değil ve iş emri toplamı eşiğin (10.000 EUR) altında; ikinci imza istenmez, Teknik Uzmanın teknik kabulü nihai kabuldür.
    const { teknikKabulRiskli } = await import('../src/teknik_kabul.js');
    expect(await teknikKabulRiskli(o.db, S.dosya!)).toBe(false);
    { const eski = (await dosya()).oncelik; // Kritik öncelikte ya da eşik üstü toplamda ikinci imza istenir (kart açılır)
      await o.sup.query(`UPDATE dosya SET oncelik = 'Kritik' WHERE kimlik = $1`, [S.dosya]); expect(await teknikKabulRiskli(o.db, S.dosya!)).toBe(true);
      await o.sup.query(`UPDATE dosya SET oncelik = $2 WHERE kimlik = $1`, [S.dosya, eski]);
      await o.sup.query(`UPDATE sistem_parametresi SET deger = 1 WHERE kod = 'teknik_kabul_ikinci_imza_esik_eur'`); expect(await teknikKabulRiskli(o.db, S.dosya!)).toBe(true);
      await o.sup.query(`UPDATE sistem_parametresi SET deger = 10000 WHERE kod = 'teknik_kabul_ikinci_imza_esik_eur'`); }
    expect(await kartlar('Teknik Kabul Onayı', S.dosya!)).toEqual([]);
    // SDL-K15: Teslim aşamasında teslim kendiliğinden başlar; teslim tutanağı ONY-27 ile yat sahibine gider (Teslimi Başlat görevi açılmaz).
    expect((await o.sup.query("SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1", [S.dosya])).rows.map((x) => x.durum)).toEqual(['Onay Bekliyor']);
    expect((await o.sup.query("SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27'", [S.dosya])).rowCount).toBe(1);
    expect(await kartlar('Teslimi Başlat', S.dosya!)).toEqual([]);
    expect((await satir('kontrol_listesi_kaydi', kl.json().kimlik))).toMatchObject({ statu: 'Tamamlandı', onaylayan_ref: o.K.tu });
    expect(await dosya()).toMatchObject({ garanti_tanimli: true, garanti_suresi_ay: 12, garanti_karar_veren_ref: null, asama: 'Teslim' });
    expect((await o.sup.query(`SELECT garanti_baslangic FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul'`, [S.dosya])).rows[0].garanti_baslangic).not.toBeNull();
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Teknik Kabul Nihai (İkinci İmzasız)'`, [S.dosya])).rowCount).toBe(1);
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/teknik-kabul`, ty)).json()).toMatchObject({ onaylar: false, onayBekliyor: false, nihaiKabul: true });
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/teknik-kabul-onayi`, ty, {})).statusCode).toBe(409); // nihai kabul kaydedildi
    expect(await kartlar('Garanti Kararı', S.dosya!)).toEqual([]);
  });

  it('(e)(f) Kapanış Özeti: tek ekran ve tek onay; Teknik Kapalı, özet onaylı, sigorta e-postası çift teyide hazır, performans kendiliğinden; tahsilat beklendiği için Kapalı değil', async () => {
    await o.sup.query(`INSERT INTO teslim_kaydi (dosya_ref, durum, teslim_eden_ref, teslim_alan, teslim_zamani) VALUES ($1,'Teslim Edildi',$2,'Yat Sahibi',now())`, [S.dosya, o.K.tu]); // teslim akışı değişmedi (kılavuz e2e)
    const ds = await o.gir('ds');
    const v = (await o.ist('GET', `/api/dosya/${S.dosya}/kapanis-ozeti`, ds)).json();
    expect(v).toMatchObject({ durum: 'Hazırlanacak', hazirlar: true }); expect(v.eksikler).toEqual([]);
    expect(v.oneri).toMatchObject({ uygulama: true, testKabul: true, garanti: true });
    expect(v.sigortaEpostasi.alici).toBe(SIGORTA_EP);
    const kontrol = Object.fromEntries(v.kontroller.map((k: { kod: string }) => [k.kod, true]));
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kapanis-ozeti`, ds, { ...kontrol })).statusCode).toBe(400); // üçüncü taraf bilgisi sorusu zorunlu
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/kapanis-ozeti`, ds, { ...kontrol, bilgiIadesi: 'Üçüncü Taraf Bilgisi Yok' });
    expect(r.statusCode, r.body).toBe(200);
    const k = (await kartlar('Dosya Kapanışı', r.json().kimlik))[0];
    expect(k.baslik).toContain('Kapanış Özeti Onayı');
    await o.zincirYurut(k.kimlik);
    expect((await dosya()).statu).toBe('Teknik Kapalı');
    expect((await o.sup.query(`SELECT eksiklik_isaretleri FROM kapanis_kontrolu WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya])).rows[0].eksiklik_isaretleri ?? []).not.toContain('FR-ONR-002'); // K4-K2: toplantı kaydı olmadan kapanış işareti yok
    expect((await o.sup.query(`SELECT durum FROM nihai_kapanis_ozeti WHERE dosya_ref = $1`, [S.dosya])).rows[0].durum).toBe('Onaylandı');
    const g = (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE tur = 'Kapanış E-postası' AND nesne_kimligi = $1`, [S.dosya])).rows;
    expect(g.length).toBe(1); expect(g[0]).toMatchObject({ durum: 'Gönderildi', otomatik: true, alici: SIGORTA_EP }); // SDL-K1: kapanış e-postası kendiliğinden gider
    expect((await o.sup.query(`SELECT durum, kendiliginden, degerlendiren_ref FROM dosya_performans WHERE dosya_ref = $1`, [S.dosya])).rows[0]).toEqual({ durum: 'Onaylandı', kendiliginden: true, degerlendiren_ref: null });
    await (await import('../src/kapanis_ek.js')).kapanisSonrasiIsle(o.db, 'http://x'); // zamanlanmış iş ikinci özet onayı ve performans görevi açmaz
    expect(await kartlar('Nihai Kapanış Özeti', S.dosya!)).toEqual([]);
    expect(await kartlar('Dosya Performans Değerlendirmesi', S.dosya!)).toEqual([]);
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/kapanis-ozeti`, ds)).json().maliBekleyen.length).toBeGreaterThan(0);
  });

  it('(h)(j)(g) proforma teklifle aynı tutarda kendiliğinden muhasebeciye (SDL H17); firma faturası girilince ödeme talimatı kendiliğinden, eşik altında TİD onayı yok (SDL-K16); ödemeyle dosya kendiliğinden Kapalı ve arşivde', async () => {
    const tsK = (await dosya()).ticari_sorumlu_ref as string; const ts = tsK === o.K.ts ? 'ts' : 'ts2'; const diger = ts === 'ts' ? 'ts2' : 'ts';
    // SDL H17: dosya teknik kapanınca proforma onaylı teklifle aynı tutarda olduğundan program hazırlayıp muhasebeciye gönderdi; ticari sorumluya yalnız bilgi.
    const pf = (await o.sup.query(`SELECT kimlik, durum, hazirlayan_ref, muhasebe_iletim_zamani FROM musteri_faturasi WHERE teklif_ref = $1`, [S.teklif])).rows;
    expect(pf).toHaveLength(1); expect(pf[0]).toMatchObject({ durum: 'Muhasebeye İletildi', hazirlayan_ref: tsK }); expect(pf[0].muhasebe_iletim_zamani).not.toBeNull(); S.proforma = pf[0].kimlik;
    expect(await kartlar('Proforma', S.proforma!)).toEqual([]);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Muhasebeciye Gönderildi'`, [tsK])).rowCount).toBe(1);
    expect((await o.ist('POST', `/api/teklif/${S.teklif}/proforma`, await o.gir(ts))).statusCode).toBe(409); // ikinci proforma yok
    const bugunT = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); const kur = 38.5;
    const pdf = await o.belge(S.dosya!, ts, 'Fatura PDF'); await o.sup.query(`UPDATE belge SET bag_turu = 'Müşteri Faturası', bag_kimligi = $2 WHERE kimlik = $1`, [pdf, S.proforma]);
    expect((await o.ist('POST', `/api/fatura/${S.proforma}/bilgi`, await o.gir(ts), { no: 'GIB2026000000041', tarih: bugunT, kur, kurGerekcesi: 'Deneme: TCMB yayını yok', kurTarihi: new Date(Date.parse(bugunT) - 86_400_000).toISOString().slice(0, 10), pdf })).statusCode).toBe(200);
    const kalan = Number((await o.sup.query(`SELECT toplam_eur - tahsil_edilen_eur k FROM musteri_faturasi WHERE kimlik = $1`, [S.proforma])).rows[0].k);
    expect((await o.ist('POST', '/api/tahsilat', await o.gir(ts), { fatura: S.proforma, tarih: bugunT, kanal: 'Havale', tutar: kalan })).json().durum).toBe('Tahsil Edildi');
    expect((await dosya()).statu).toBe('Teknik Kapalı'); // firma ödemesi bekleniyor
    const ff = await o.ist('POST', `/api/firma-portal/hakedis/${S.hakedis}/fatura`, firmaC, { no: 'FRM2026000000041', tarih: bugunT, belge: await o.belge(S.dosya!, ts, 'Firma Faturası PDF') }); // FTR-Ö1: PDF zorunlu
    expect(ff.statusCode, ff.body).toBe(200); expect(ff.json().talimat).toBeTruthy(); S.talimat = ff.json().talimat;
    // SDL-K16: 5.000,00 EUR'yu aşmayan talimat TİD kartı açılmadan Onaylandı olur; hazırlayan ile ödendi kaydını giren ayrı kişi kuralı aşağıda aynen sınanır.
    expect((await satir('odeme_talimati', S.talimat!))).toMatchObject({ hazirlayan_ref: tsK, durum: 'Onaylandı' });
    expect(await kartlar('Firma Ödeme Talimatı', S.talimat!)).toEqual([]);
    // Plan tarihi gelmediğinden acil ödeme istisnası (koşullu kalır): uzman ister, TİD ve GMY onaylar.
    expect((await o.ist('POST', `/api/odeme-talimati/${S.talimat}/acil`, await o.gir(diger), { gerekce: 'Firma nakit ihtiyacı; deneme' })).statusCode).toBe(200);
    await o.zincirYurut((await kartlar('Acil Ödeme İstisnası', S.talimat!))[0].kimlik);
    expect((await o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, await o.gir(ts), { referans: 'BNK-F4-0' })).statusCode).not.toBe(200); // hazırlayan ödeme kaydedemez
    const od = await o.ist('POST', `/api/firma-odemeleri/${S.talimat}/odendi`, await o.gir(diger), { referans: 'BNK-F4-1' });
    expect(od.statusCode, od.body).toBe(200);
    const d = await dosya();
    expect(d.statu).toBe('Kapalı'); expect(d.kapanma_nedeni).toBe('Tamamlandı'); expect(d.arsiv_zamani).not.toBeNull();
    expect((await o.sup.query(`SELECT bilgi_iadesi, saklama_grubu, devreden_ref FROM dosya_arsiv_devri WHERE dosya_ref = $1`, [S.dosya])).rows).toEqual([{ bilgi_iadesi: 'Üçüncü Taraf Bilgisi Yok', saklama_grubu: 'OPS-5', devreden_ref: o.K.ds }]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM kapanis_kontrolu WHERE dosya_ref = $1 AND cikis_statusu = 'Kapalı' AND tek_onay AND durum = 'Onaylandı'`, [S.dosya])).rows[0].n).toBe(1);
    expect(await kartlar('Mali Kapanış Hazır', S.dosya!)).toEqual([]);
  });
});

describe('F4: koşullu ve eski düzen', () => {
  it('(h) proforma tutarı onaylı tekliften farklıysa mevcut onay kademesi işler', async () => {
    const t = (await o.sup.query(`SELECT kimlik FROM fiyat_teklifi WHERE kimlik = $1`, [S.teklif])).rows[0].kimlik;
    await o.sup.query(`UPDATE musteri_faturasi SET durum = 'Reddedildi' WHERE kimlik = $1`, [S.proforma]); // aynı teklife ikinci proforma için
    await o.sup.query(`UPDATE fiyat_teklifi SET onay_limit_tutari_eur = onay_limit_tutari_eur + 10 WHERE kimlik = $1`, [t]); // teklif tutarı proformadan farklı
    const ts = (await dosya()).ticari_sorumlu_ref === o.K.ts ? 'ts' : 'ts2';
    { const c = await o.db.connect(); try { await c.query('BEGIN'); expect(await (await import('../src/ticari.js')).proformaKendiliginden(c, S.dosya!)).toEqual([]); /* SDL H17: tutar farklı, kendiliğinden proforma yok */ await c.query('ROLLBACK'); } finally { c.release(); } }
    const p = await o.ist('POST', `/api/teklif/${t}/proforma`, await o.gir(ts));
    expect(p.statusCode, p.body).toBe(200); expect(p.json().onay).toBe('Onaya Gönderildi');
    expect((await kartlar('Proforma', p.json().kimlik))[0].durum).toBe('Bekliyor');
  });

  it('(n) F3-K1 A: eksik yat, klas/kullanım ve dosya bilgisi kartları açılmaz; dosya sayfasında yönlendirme satırı görünür', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.sup.query(`UPDATE yat SET bayrak = NULL, tahrik_turu = NULL WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    const v = (await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).json();
    expect(v.eksikYat.length).toBeGreaterThan(0); expect(v.eksikKlas.length).toBeGreaterThan(0);
    expect(Array.isArray(v.eksikDosya)).toBe(true);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur IN ('Eksik Yat Bilgisi', 'Eksik Klas ve Kullanım Bilgisi', 'Eksik Dosya Bilgisi') AND (nesne_kimligi = $1 OR nesne_kimligi = $2)`, [d.kimlik, v.yat_ref])).rows[0].n).toBe(0);
  });

  it('(k) kurulum eşitlemesi: demodaki açık eski kartlar silinmeden Yerine Geçti ile kapanır; tekrar çalıştırılabilir', async () => {
    const { kartAc } = await import('../src/is_motoru.js');
    const kart = await kartAc(o.sup as never, { tur: 'Eksik Yat Bilgisi', kategori: 'gorev', baslik: `${S.dosyaNo} · Eksik Yat Bilgisi`, ozet: 'Eski kart', sahipKullanici: o.K.ds, nesneTuru: 'Yat', nesneKimligi: (await dosya()).yat_ref });
    const c = o.sup;
    await c.query('BEGIN');
    const r = await (await import('../src/kapanis_ozeti.js')).f4KartlariniEsitle(c as never);
    await c.query('COMMIT');
    expect(r.eksik).toBe(1);
    const ikinci = await (await import('../src/kapanis_ozeti.js')).f4KartlariniEsitle(c as never);
    expect(ikinci.eksik).toBe(0);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [kart])).rows[0].durum).toBe('Yerine Geçti');
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'İş Kartı Yerine Geçti' AND nesne_kimligi = $1`, [kart])).rowCount).toBe(1);
  });

  it('K4-K2: kurulum eşitlemesi başlangıç toplantısını isteyen bekleyen kartı Yerine Geçti ile kapatır, Toplantı Kararına dokunmaz; ikinci çalışmada 0', async () => {
    const { kartAc } = await import('../src/is_motoru.js'); const { k4k2KartlariniEsitle } = await import('../araclar/kurulum.js');
    const kart = await kartAc(o.sup as never, { tur: 'Doğan Görev', kategori: 'gorev', baslik: `${S.dosyaNo} · Başlangıç Toplantısı`, ozet: 'Başlangıç toplantısı kaydı bekleniyor', sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: S.dosya! });
    const karar = await kartAc(o.sup as never, { tur: 'Toplantı Kararı', kategori: 'gorev', baslik: `${S.dosyaNo} · Toplantı Kararı · Başlangıç toplantısı`, ozet: 'Kararı uygula', sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: S.dosya! });
    const c = o.sup;
    await c.query('BEGIN'); const n = await k4k2KartlariniEsitle(c as never); await c.query('COMMIT');
    expect(n).toBe(1);
    expect(await k4k2KartlariniEsitle(c as never)).toBe(0);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [kart])).rows[0].durum).toBe('Yerine Geçti');
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [karar])).rows[0].durum).toBe('Bekliyor');
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'İş Kartı Yerine Geçti' AND nesne_kimligi = $1`, [kart])).rowCount).toBe(1);
  });
});

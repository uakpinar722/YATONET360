import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aydinlatmaKodu } from '../src/adimlar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { R2 } from '../src/para.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

/**
 * F2b (CEO 26.12.2026): hasar omurgası, keşif başlangıcından onarım iş emrine.
 * 1. Keşif iş emri onaylanınca (mali limit 0 ise onaysız) Muhasebe ve Finans Uzmanı tek uzman kuralıyla kendiliğinden atanır ve iş emri firmaya kendiliğinden gider;
 *    firma kabul ederken keşif tarihini girer, plan Teknik Müdür onayı beklemeden kurulur; randevu sigorta yazısı iki teyit kuralıyla Dosya Sorumlusunda kalır.
 * 2. Teklif gönderimi sigortanın yanında eksperine gider, gönderimle dosya Onay aşamasına geçer; eksper veya sigorta şirketinden birinin onayı yeterlidir ve
 *    onaylayan taraf kayda geçer. Ruhsat ve kimlik eksikliği Onay aşamasını engellemez; Dosya Sorumlusuna görev açılır, belgeler yüklenince kapanır.
 * 3. Onay gelince onarım iş emri onaylı tekliften taslak gelir; Operasyon Müdürü kontrol edip onay zincirine gönderir. Paketsiz dosyada taslak hazırlanmaz.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı' };
const FIRMA_EP = 'firma@deneme.yatonet.local'; const EKSPER_EP = 'eksper.f2b@deneme.yatonet.local';
const KARTELA = 'KESIF-01.01.03-01'; // maliyet 51,00 → maliyet bandı 43,35–58,65
let o: Ortam; let firma: string; let firmaC: string; let firmaKullanici: string; let firmaGizli: string;
const S: { dosya?: string; dosyaNo?: string; kn?: string; teklif?: string; taslak?: string } = {};

async function firmaGir() {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: PAROLA } }));
  firmaGizli = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli;
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(firmaGizli, suankiAdim()) }));
}
const firmaKodu = async () => { await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = $1`, [FIRMA_EP]); return totpKodu(firmaGizli, suankiAdim()); };
async function eksperGir() {
  const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: EKSPER_EP, parola: PAROLA } }));
  const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
}
const statu = async (t: string, id: string) => (await o.sup.query(`SELECT * FROM ${t} WHERE kimlik = $1`, [id])).rows[0];
const asama = async () => (await o.sup.query(`SELECT asama FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0].asama as string;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_f2b_omurga', KADRO);
  await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
  await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,'SG')`, [o.K.sc]); // sigorta şirketi portal kullanıcısı (e-posta yoksa teklif portaldan görülür, YG-443)
  firmaC = await firmaGir();
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Omurga Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  firmaKullanici = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  expect((await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: firmaKullanici })).statusCode).toBe(200);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('F2b 1: keşif başlangıcı', () => {
  it('RK2-A: ruhsat ve kimlik eksikse Dosya Sorumlusu atanınca kart açılmaz; dosya sayfasında tek satır eksik belge görünür', async () => {
    const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo: 'H-F2B', yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' });
    S.dosya = d.kimlik; S.dosyaNo = d.dosyaNo;
    await o.ekipKur(d.kimlik);
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
    await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    expect(await o.kart('Ruhsat ve Kimlik Belgelerini Yükle', d.kimlik)).toBeUndefined();
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).json().eksikBelge).toEqual(['Ruhsat / Tonilato veya Tescil Belgesi', 'Kimlik']);
  });

  it('mali limiti 0 olan keşif iş emri: Muhasebe ve Finans Uzmanı kendiliğinden atanır, iş emri firmaya kendiliğinden gider, Firmaya Gönder görevi açılmaz', async () => {
    expect((await o.sup.query(`SELECT ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0].ticari_sorumlu_ref).toBeNull();
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Göcek Marina', kapsam: 'İskele borda hasarının keşfi', bedel: 0 });
    expect(r.statusCode, r.body).toBe(200); S.kn = r.json().kimlik;
    const e = await statu('is_emri', S.kn!);
    expect(e.statu).toBe('Kabul Bekliyor'); expect(e.yayim_zamani).not.toBeNull();
    expect((await o.sup.query(`SELECT ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [S.dosya])).rows[0].ticari_sorumlu_ref).toBe(o.K.ts);
    expect((await o.kart('Muhasebe ve Finans Uzmanı Ataması', S.dosya!)).durum).toBe('Tamamlandı');
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Firmaya Gönder' AND nesne_kimligi = $1`, [S.kn])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Muhasebe ve Finans Uzmanı Kendiliğinden Atandı' AND nesne_kimligi = $1`, [S.dosya])).rowCount).toBe(1);
  });

  it('firma kabul ederken keşif tarihini girer; plan Teknik Müdür onayı beklemeden kurulur; randevu sigortaya ve eksperine çift teyitle gider', async () => {
    const ds = await o.gir('ds');
    const re = await o.ist('POST', `/api/dosya/${S.dosya}/eksper`, ds, { ad: 'Omurga Eksper', eposta: EKSPER_EP, unvan: 'Omurga Ekspertiz' }); expect(re.statusCode, re.body).toBe(200);
    const h = (await o.sup.query(`UPDATE kullanici_hesabi SET parola_ozeti = (SELECT parola_ozeti FROM kullanici_hesabi WHERE kimlik = $2), izin_adimi_zamani = now() WHERE e_posta = $1 RETURNING kimlik`, [EKSPER_EP, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [h, aydinlatmaKodu('Sigorta Şirketi / Eksper')]);
    await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [h]);
    // Sigorta şirketinin e-posta adresi (randevu ve teklif yazısı iki teyitle bu adrese, eksperin adresine de gider).
    let st = (await o.sup.query(`SELECT sigorta_taraf_ref FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [S.dosya])).rows[0]?.sigorta_taraf_ref as string | null;
    if (!st) { st = (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kurulus_unvani, kisi_adi_soyadi, olusturan_ref) VALUES ($1,'Sigorta Şirketi','SG','Hasar Birimi',$2) RETURNING kimlik`, [S.dosya, o.K.ds])).rows[0].kimlik; await o.sup.query(`UPDATE dosya_sigorta_kaydi SET sigorta_taraf_ref = $2 WHERE dosya_ref = $1`, [S.dosya, st]); }
    await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'hasar.f2b@sg-sigorta.com.tr' WHERE kimlik = $1`, [st]);
    const a = (await o.ist('GET', `/api/firma-portal/is-emri/${S.kn}`, firmaC)).json();
    expect(a.kesifTarihiGerekir).toBe(true); expect(a.kesifZamani).toBeNull();
    const u = `/api/firma-portal/is-emri/${S.kn}/yanit`;
    expect((await o.ist('POST', u, firmaC, { yanit: 'Kabul', kod: await firmaKodu() })).json().hata).toContain('Keşif tarihini');
    expect((await o.ist('POST', u, firmaC, { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: new Date(Date.now() - 2 * 86_400_000).toISOString() })).json().hata).toContain('geçmiş');
    const zaman = new Date(Date.now() + 2 * 86_400_000); zaman.setUTCMinutes(0, 0, 0);
    const r = await o.ist('POST', u, firmaC, { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: zaman.toISOString() });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().statu).toBe('Başlangıç Kontrolünde');
    const k = (await o.sup.query(`SELECT * FROM kesif WHERE dosya_ref = $1`, [S.dosya])).rows;
    expect(k.length).toBe(1);
    expect(new Date(k[0].planlanan_baslangic).getTime()).toBe(zaman.getTime());
    expect(new Date(k[0].planlanan_bitis).getTime()).toBe(zaman.getTime() + 120 * 60_000);
    expect(k[0]).toMatchObject({ durum: 'Planlandı', sorumlu_ref: o.K.tu, olusturan_ref: firmaKullanici, bulusma_noktasi: 'Göcek Marina', izinli_islemler: [] });
    expect(k[0].plan_onay_zamani).not.toBeNull();
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = $1`, [k[0].kimlik])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM randevu_bildirimi WHERE dosya_ref = $1 AND tur = 'Keşif'`, [S.dosya])).rows[0].n).toBe(1);
    // Randevu (firmanın girdiği tarih) sigortaya ve eksperine tek çift teyitli gönderimle gider; Dosya Sorumlusu elle randevu yazmaz, kart başlığında alıcılar yazılır.
    const rg = (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE dosya_ref = $1 AND tur = 'Randevu Bildirimi'`, [S.dosya])).rows;
    expect(rg.length).toBe(1);
    expect(rg[0]).toMatchObject({ alici: 'hasar.f2b@sg-sigorta.com.tr', durum: 'Teyit Bekliyor' }); expect(rg[0].veri.ekAlicilar).toEqual([EKSPER_EP]); expect(rg[0].konu).not.toContain('Alıcı'); expect(rg[0].veri.alicilar).toEqual(['Sigorta', 'Eksper']); // KOD-4: e-posta konusu değişmez
    expect(rg[0].metin).toContain(zaman.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }));
    const kt = await o.kart('Dış Gönderim Teyidi', rg[0].kimlik); expect(kt).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ds }); expect(kt.baslik).toContain('Alıcı: Sigorta ve Eksper');
    const ekran = (await o.ist('GET', `/api/sigorta-gonderim?dosya=${S.dosya}`, ds)).json().find((x: { kimlik: string }) => x.kimlik === rg[0].kimlik);
    expect(ekran.alicilar).toEqual(['Sigorta', 'Eksper']); expect(ekran.alici).toContain(EKSPER_EP);
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE hedef = $1 AND olay_anahtari LIKE 'randevu%'`, [EKSPER_EP])).rows[0].n).toBe(0); // teyitten önce kimseye gitmez
    expect((await o.ist('POST', `/api/sigorta-gonderim/${rg[0].kimlik}/teyit`, ds, { adim: 1 })).json().durum).toBe('Birinci Teyit');
    expect((await o.ist('POST', `/api/sigorta-gonderim/${rg[0].kimlik}/teyit`, ds, { adim: 2 })).json().durum).toBe('Gönderildi');
    expect((await o.sup.query(`SELECT hedef FROM gonderim WHERE olay_anahtari LIKE $1 ORDER BY hedef`, [`randevu-sigorta:${rg[0].nesne_kimligi}%`])).rows.map((x) => x.hedef)).toEqual([EKSPER_EP, 'hasar.f2b@sg-sigorta.com.tr']);
    expect(kt && (await o.kart('Dış Gönderim Teyidi', rg[0].kimlik)).durum).toBe('Tamamlandı');
    const b = (await o.ist('GET', `/api/firma-portal/is-emri/${S.kn}`, firmaC)).json();
    expect(b.kesifTarihiGerekir).toBe(false); expect(new Date(b.kesifZamani).getTime()).toBe(zaman.getTime());
  });

  it('onay gerektiren keşif iş emrinde firma uygun değilse onaydan sonra eski "Firmaya Gönder" görevi engelle birlikte açılır', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `x${Math.random()}`]);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Marmaris', kapsam: 'Keşif', bedel: 150 });
    expect(r.statusCode, r.body).toBe(200);
    expect((await statu('is_emri', r.json().kimlik)).statu).toBe('İç Onayda');
    const kart = await o.kart('İş Emri', r.json().kimlik);
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Geçici Askıda' WHERE kimlik = $1`, [firma]);
    try {
      await o.zincirYurut(kart.kimlik);
      expect((await statu('is_emri', r.json().kimlik)).statu).toBe('Taslak');
      const g = await o.kart('Firmaya Gönder', r.json().kimlik);
      expect(g.durum).toBe('Bekliyor'); expect(g.ozet).toContain('Firma şu an uygun değil');
    } finally { await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Aktif' WHERE kimlik = $1`, [firma]); }
  });
});

describe('F2b 2: teklif gönderimi, eksper veya sigorta onayı', () => {
  it('paket ortak onaydan geçer; teklif onaylanır', async () => {
    const p = await o.ist('POST', `/api/firma-portal/is-emri/${S.kn}/kesif-paketi`, firmaC, { tarih: '2026-12-20', bulgular: 'İskele bordada jelkot çatlağı', sure: 5, degerlendirme: 'Yerinde onarılabilir', kalemler: [{ kartela: KARTELA, miktar: 10, fiyat: 55 }, { aciklama: 'Pervane sökme ve takma', birim: 'set', miktar: 1, fiyat: 400 }] });
    expect(p.statusCode, p.body).toBe(200);
    // Keşfi firma yaptı; paket gelince keşif süresi biter (Teknik Uzmanın keşif kaydı isteğe bağlıdır).
    expect((await o.sup.query(`SELECT tamamlanma FROM dosya_sure WHERE dosya_ref = $1 AND tur = 'Keşif'`, [S.dosya])).rows[0].tamamlanma).not.toBeNull();
    const v = (await o.ist('GET', `/api/dosya/${S.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    for (const s of v.paket.satirlar) expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/satir`, await o.gir('oy'), { satir: s.kimlik, olcut: 'Yüzey düz, çatlak yok, renk uyumlu' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: 'B' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, await o.gir('oy'), {})).statusCode).toBe(200);
    const on = await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, await o.gir('ty'), {}); expect(on.statusCode, on.body).toBe(200);
    expect((await statu('is_emri', S.kn!)).statu).toBe('Tamamlandı'); // KOD-2: ortak onayla keşif iş emri kendiliğinden tamamlanır
    S.teklif = on.json().teklif.kimlik;
    if ((await statu('fiyat_teklifi', S.teklif!)).statu === 'Taslak') { // çerçeve sözleşmesiz sigorta dosyasında ödeme vadesi istenir (YG-1552)
      expect((await o.ist('POST', `/api/teklif/${S.teklif}/odeme-bilgisi`, await o.gir('ts'), { odemeVadesi: '30 gün', faturaBilgisi: 'SG vergi bilgileri' })).statusCode).toBe(200);
      const g = await o.ist('POST', `/api/teklif/${S.teklif}/onaya-gonder`, await o.gir('ts'), {}); expect(g.statusCode, g.body).toBe(200);
    }
    await o.zincirYurut((await o.kart('Fiyat Teklifi', S.teklif!)).kimlik);
    expect((await statu('fiyat_teklifi', S.teklif!)).statu).toBe('Onaylı');
    expect(await asama()).toBe('Teklif');
  });

  it('teklif gönderimi (iki teyit aynı) eksperine de gider; gönderimle dosya kendiliğinden Onay aşamasına geçer; ruhsat eksikliği engellemez', async () => {
    const ds = await o.gir('ds');
    await o.belge(S.dosya!, 'ds', 'Vekaletname'); // ihbarı kaptan yaptığından Yata Özel belge (vekâletname) Onay kapısında aranmaya devam eder; ruhsat ve kimlik aranmaz
    const g = await o.ist('POST', `/api/teklif/${S.teklif}/gonder`, ds); expect(g.json().durum, g.body).toBe('Teyit Bekliyor');
    expect(await asama()).toBe('Teklif'); // ikinci teyide kadar gönderilmiş sayılmaz (K-241)
    expect((await o.ist('POST', `/api/sigorta-gonderim/${g.json().gonderim}/teyit`, ds, { adim: 1 })).statusCode).toBe(200);
    const t2 = await o.ist('POST', `/api/sigorta-gonderim/${g.json().gonderim}/teyit`, ds, { adim: 2 }); expect(t2.json().durum, t2.body).toBe('Gönderildi');
    expect((await statu('fiyat_teklifi', S.teklif!)).statu).toBe('Gönderildi');
    expect(await asama(), (await o.kart('Aşama Kapısı Eksiği', S.dosya!))?.ozet).toBe('Onay');
    expect((await o.ist('GET', `/api/dosya/${S.dosya}`, ds)).json().eksikBelge.length).toBe(2); // belge hâlâ eksik, aşama geçişi engellenmedi (RK2-A: kart yok)
    const bu = (await o.sup.query(`SELECT gonder FROM belge_uretim WHERE tur = 'Fiyat Teklifi' AND nesne = $1`, [S.teklif])).rows[0];
    expect(bu.gonder.eposta).toBe('hasar.f2b@sg-sigorta.com.tr'); expect(bu.gonder.ekAlicilar).toEqual([EKSPER_EP]); // teklif sigortanın yanında eksperine de gider
    const ek = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [EKSPER_EP])).rows[0].kimlik;
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Fiyat Teklifi Onayınızı Bekliyor'`, [ek])).rows[0].n).toBe(1);
  });

  it('eksper portalda teklifi görür ve onaylar; onaylayan Eksper olarak kaydedilir; sigortanın bekleyen işi kapanır; dosya Uygulama aşamasına geçer', async () => {
    const e = await eksperGir(); const sg = await o.gir('sc');
    const ea = (await o.ist('GET', '/api/sigorta/ana', e)).json();
    expect(ea.sirketli).toBe(false); expect(ea.bekleyen.map((x: { kimlik: string }) => x.kimlik)).toContain(S.teklif);
    expect((await o.ist('GET', '/api/sigorta/ana', sg)).json().bekleyen.map((x: { kimlik: string }) => x.kimlik)).toContain(S.teklif);
    const tk = (await o.ist('GET', `/api/sigorta/teklif/${S.teklif}`, e)).json();
    const siralar = tk.kalemler.map((k: { sira_no: number }) => k.sira_no);
    // F4: onarım iş emri onayla kendiliğinden onaya gider; bu dosyada engel yolunu (taslak + Operasyon Müdürü kontrol görevi) sınamak için firma geçici askıdadır.
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Geçici Askıda' WHERE kimlik = $1`, [firma]);
    const r = await o.ist('POST', `/api/sigorta/teklif/${S.teklif}/karar`, e, { siralar, surum: tk.surum_no });
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Aktif' WHERE kimlik = $1`, [firma]);
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ karar: 'Tam Onay', onaylayan: 'Eksper' });
    const so = (await o.sup.query(`SELECT onaylayan_taraf, onay_kanali, onaylayan_yetkili, kaydi_yapan_ref FROM sigorta_onayi WHERE teklif_ref = $1`, [S.teklif])).rows;
    expect(so).toEqual([{ onaylayan_taraf: 'Eksper', onay_kanali: 'YATONET 360', onaylayan_yetkili: 'Omurga Eksper', kaydi_yapan_ref: (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [EKSPER_EP])).rows[0].kimlik }]);
    expect((await o.ist('GET', '/api/sigorta/ana', sg)).json().bekleyen.map((x: { kimlik: string }) => x.kimlik)).not.toContain(S.teklif);
    expect((await o.ist('POST', `/api/sigorta/teklif/${S.teklif}/karar`, sg, { siralar })).statusCode).toBe(409); // biri onaylayınca diğerinin işi kapanmıştır
    expect(await asama()).toBe('Uygulama');
    const lt = (await o.ist('GET', `/api/dosya/${S.dosya}/teklifler`, await o.gir('ds'))).json().teklifler.find((x: { kimlik: string }) => x.kimlik === S.teklif);
    expect(lt.onaylayan).toMatchObject({ taraf: 'Eksper', yetkili: 'Omurga Eksper', kanal: 'YATONET 360' });
    expect((await o.ist('GET', `/api/sigorta/dosya/${S.dosya}`, sg)).json().teklifler.find((x: { kimlik: string }) => x.kimlik === S.teklif).onaylayan).toBe('Eksper');
    // Sigortalı ve 20.000,00 EUR altı: avans gerekmez, avans kartı açılmaz (DNT-124 eşiği aynı kalır).
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Avans Talebi Hazırla' AND nesne_kimligi = $1`, [S.teklif])).rows[0].n).toBe(0);
  });

  it('yazılı onay kaydında (Tam Onay Kaydet) onaylayan taraf seçilir; Eksper seçilince Ek-2 yetkili listesi aranmaz', async () => {
    const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo: 'H-F2B-2', yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' }); await o.ekipKur(d.kimlik);
    const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref, sigorta_karar_son, gonderim_zamani, gecerlilik_bitis_tarihi) VALUES ($1,$2,'Sigorta Şirketi',20,'Gönderildi',150,180,150,$3,now() + interval '5 days',now(),current_date + 30) RETURNING kimlik`, [`${d.dosyaNo}-TK99`, d.kimlik, o.K.ts])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur) VALUES ($1,1,'Boya','Onarım','İşçilik',1,'saat',115.38,150,150)`, [t]);
    const belge = await o.belge(d.kimlik, 'ds', 'Eksper Onay Yazısı');
    const u = `/api/teklif/${t}/sigorta-karar`; const ds = await o.gir('ds');
    expect((await o.ist('POST', u, ds, { taraf: 'Broker', karar: 'Tam Onay', kanal: 'KEP', yetkili: 'X', belge })).statusCode).toBe(400);
    const r = await o.ist('POST', u, ds, { taraf: 'Eksper', karar: 'Tam Onay', kanal: 'KEP', yetkili: 'Omurga Eksper', belge });
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ durum: 'Tam Onay', onaylayan: 'Eksper' });
    expect((await o.sup.query(`SELECT onaylayan_taraf, onaylayan_yetkili, onay_kanali FROM sigorta_onayi WHERE teklif_ref = $1`, [t])).rows).toEqual([{ onaylayan_taraf: 'Eksper', onaylayan_yetkili: 'Omurga Eksper', onay_kanali: 'KEP' }]);
    // Paketsiz dosya: onarım iş emri taslağı hazırlanmaz (eski akış).
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON'`, [d.kimlik])).rows[0].n).toBe(0);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/onarim-taslagi`, await o.gir('oy'))).json()).toEqual({ taslak: null });
  });
});

describe('F2b 3: onarım iş emri onaylı tekliften dolu gelir', () => {
  it('onayla taslak hazırlanır: firma paketi gönderen firma, kalemler onaylananlar, bedel firma birim fiyatı × miktar, teknik sonuç kabul ölçütlerinden; Teknik Müdüre görev (İSE-1)', async () => {
    const e = (await o.sup.query(`SELECT * FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON'`, [S.dosya])).rows;
    expect(e.length).toBe(1); S.taslak = e[0].kimlik;
    expect(e[0]).toMatchObject({ statu: 'Taslak', kurulus_ref: firma, teklif_ref: S.teklif, firma_bedeli_eur: String(R2(55 * 10 + 400).toFixed(2)), uygulama_yeri: 'Göcek Marina', hazirlayan_ref: o.K.ty, yayim_zamani: null });
    expect(e[0].kapsam).toContain('Pervane sökme ve takma: 1 set');
    expect(e[0].teknik_sonuc).toContain('Yüzey düz, çatlak yok, renk uyumlu');
    const k = await o.kart('Onarım İş Emrini Kontrol Et', S.taslak!); // F4: yalnız kendiliğinden onaya gönderim engelde kaldığında açılır; engel kartta yazılı
    expect(k.ozet).toContain('Kendiliğinden onaya gönderilemedi');
    expect(k).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ty }); // İSE-1: Teknik Müdür
    // Firma taslağı görmez (gönderilmemiş iş emri portala düşmez).
    expect((await o.ist('GET', '/api/firma-portal/ana', firmaC)).json().isEmirleri.map((x: { kimlik: string }) => x.kimlik)).not.toContain(S.taslak);
  });

  it('taslak ekranı kalemleri ve kabul ölçütlerini gösterir; ruhsat ve kimlik eksikken uyarı görünür (engel değil)', async () => {
    const v = (await o.ist('GET', `/api/dosya/${S.dosya}/onarim-taslagi`, await o.gir('ty'))).json();
    expect(v.kontrolEder).toBe(true); // İSE-1
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/onarim-taslagi`, await o.gir('oy'))).json().kontrolEder).toBe(false);
    expect(v.taslak).toMatchObject({ kimlik: S.taslak, firma: 'Omurga Tersane A.Ş.', bedel: 950 });
    expect(v.taslak.kalemler.map((x: { miktar: number; kabulOlcutu: string }) => [x.miktar, x.kabulOlcutu])).toEqual([[10, 'Yüzey düz, çatlak yok, renk uyumlu'], [1, 'Yüzey düz, çatlak yok, renk uyumlu']]);
    expect(v.belgeUyarisi).toContain('Ruhsat');
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/onarim-taslagi`, await o.gir('ds'))).json().kontrolEder).toBe(false);
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/onarim-taslagi`, firmaC)).statusCode).toBe(404);
  });

  it('taslak varken aynı teklife ikinci onarım iş emri açılmaz; Teknik Müdür kontrol edip onaya gönderir (İSE-1; aynı numara, kalemler, görev kapanır)', async () => {
    const oy = await o.gir('ty'); // İSE-1: Teknik Müdür
    const ikinci = await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, oy, { tur: 'ON', firma, yer: 'Göcek', kapsam: 'Onarım', teknikSonuc: 'Tamam', teklif: S.teklif, bedel: 950 });
    expect(ikinci.statusCode).toBe(409); expect(ikinci.json().hata).toContain('taslağı');
    const bas = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10); const bit = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, oy, { taslak: S.taslak, baslangic: bas, bitis: bit });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().kimlik).toBe(S.taslak);
    const e = await statu('is_emri', S.taslak!);
    expect(e.statu).toBe('İç Onayda'); expect(e.baslangic_tarihi).not.toBeNull();
    expect(r.json().isEmriNo).toBe(e.is_emri_no);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_emri_kalemi WHERE is_emri_ref = $1`, [S.taslak])).rows[0].n).toBe(2);
    expect((await o.kart('Onarım İş Emrini Kontrol Et', S.taslak!)).durum).toBe('Tamamlandı');
    expect((await o.kart('İş Emri', S.taslak!)).durum).toBe('Bekliyor');
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, oy, { taslak: S.taslak })).statusCode).toBe(409); // gönderilmiş taslak yeniden gönderilmez
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/onarim-taslagi`, oy)).json()).toEqual({ taslak: null });
  });

  it('RK2-A: ruhsat ve kimlik belgeleri yüklendikçe eksik belge satırı kısalır ve kalkar; kart hiç açılmaz', async () => {
    const ds = await o.gir('ds'); const eksik = async () => (await o.ist('GET', `/api/dosya/${S.dosya}`, ds)).json().eksikBelge;
    await o.belge(S.dosya!, 'ds', 'Ruhsat');
    expect(await eksik()).toEqual(['Kimlik']);
    await o.belge(S.dosya!, 'ds', 'Kimlik');
    expect(await eksik()).toEqual([]);
    expect(await o.kart('Ruhsat ve Kimlik Belgelerini Yükle', S.dosya!)).toBeUndefined();
  });
});

describe('T3-102: onarım zarfı genişleyince iş, ek teklif onayıyla kendiliğinden onaya giden ek iş emri onaylanmadan yeniden başlamaz', () => {
  it('ek teklif onaylanınca Ek İş iş emri onaylı kalemlerden Teknik Müdür adına onaya gider ve sapmaya bağlanır; onaylanınca yeniden başlatılır. T3-101: ikinci karar nedeniyle reddedilir', async () => {
    const tm = await o.gir('ty'); const sg = await o.gir('sc'); const u = `/api/is-emri/${S.taslak}/yeniden-baslat`;
    await o.sup.query(`UPDATE is_emri SET statu = 'Durduruldu', yayim_zamani = now(), firma_yaniti = 'Kabul' WHERE kimlik = $1`, [S.taslak]);
    const bg = (await o.sup.query(`INSERT INTO bulgu (bulgu_no, dosya_ref, konum_referansi, aciklama, bulgu_etiketi, bilgi_turu, hasar_onem_derecesi, yonlendirme, yonlendirme_sorumlu_ref, yonlendirme_hedef_tarihi, olusturan_ref) VALUES ($1,$2,'S1','Söküm sonrası gizli hasar','E','B','Orta','Y',$3,current_date,$3) RETURNING kimlik`, [`${S.dosyaNo}-B99`, S.dosya, o.K.tu])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO sapma_kaydi (is_emri_ref, dosya_ref, tur, aciklama, karar, giren_ref, zarf_genisledi, bulgu_ref) VALUES ($1,$2,'Kapsam','Gizli hasar','Değişiklik Talebi',$3,true,$4)`, [S.taslak, S.dosya, o.K.tu, bg]);
    const r0 = await o.ist('POST', u, tm, { gerekce: 'Ortam güvenli' }); expect(r0.statusCode).toBe(409); expect(r0.json().hata).toContain('ek keşif iş emri veriniz');
    // Ek Fiyat Teklifi: ana teklifin kopyası (ek paket akışı f6_ek_paket testinde); gönderilmiş, sigorta kararı bekliyor.
    const kol = (t: string) => o.sup.query(`SELECT string_agg(quote_ident(column_name), ',') l FROM information_schema.columns WHERE table_name = $1 AND column_name NOT IN ('kimlik', 'teklif_no', 'teklif_turu', 'ana_teklif_ref', 'statu', 'karar', 'karar_zamani', 'olusturma_zamani', 'teklif_ref', 'onay_durumu') AND is_generated = 'NEVER'`, [t]).then((x) => x.rows[0].l as string);
    const fk = await kol('fiyat_teklifi'); const kk = await kol('fiyat_teklifi_kalemi');
    const ek = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, teklif_turu, ana_teklif_ref, statu, ${fk}) SELECT teklif_no || '-EK', 'Ek Fiyat Teklifi', kimlik, 'Gönderildi', ${fk} FROM fiyat_teklifi WHERE kimlik = $1 RETURNING kimlik`, [S.teklif])).rows[0].kimlik as string;
    await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, ${kk}) SELECT $2, ${kk} FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [S.teklif, ek]);
    const tk = (await o.ist('GET', `/api/sigorta/teklif/${ek}`, sg)).json(); const siralar = tk.kalemler.map((k: { sira_no: number }) => k.sira_no);
    const r1 = await o.ist('POST', `/api/sigorta/teklif/${ek}/karar`, sg, { siralar, surum: tk.surum_no }); expect(r1.statusCode, r1.body).toBe(200);
    const ie = (await o.sup.query(`SELECT kimlik, statu, ana_is_emri_ref, kurulus_ref, hazirlayan_ref FROM is_emri WHERE teklif_ref = $1 AND is_emri_turu = 'EK'`, [ek])).rows;
    expect(ie).toHaveLength(1); expect(ie[0]).toMatchObject({ statu: 'İç Onayda', ana_is_emri_ref: S.taslak, kurulus_ref: firma, hazirlayan_ref: o.K.ty });
    expect((await o.sup.query(`SELECT ek_is_emri_ref FROM sapma_kaydi WHERE is_emri_ref = $1`, [S.taslak])).rows[0].ek_is_emri_ref).toBe(ie[0].kimlik);
    expect((await o.kart('İş Emri', ie[0].kimlik)).durum).toBe('Bekliyor');
    const r2 = await o.ist('POST', u, tm, { gerekce: 'Ortam güvenli' }); expect(r2.statusCode).toBe(409); expect(r2.json().hata).toContain('onay zincirinde');
    const r3 = await o.ist('POST', `/api/sigorta/teklif/${ek}/karar`, sg, { siralar }); expect(r3.statusCode).toBe(409); expect(r3.json().hata).toContain('karar daha önce verildi (Sigorta Şirketi · Tam Onay');
    await o.sup.query(`UPDATE is_emri SET statu = 'Kabul Bekliyor' WHERE kimlik = $1`, [ie[0].kimlik]); // iş emri onay zinciri ayrı testlerde
    const r4 = await o.ist('POST', u, tm, { gerekce: 'Ortam güvenli' }); expect(r4.statusCode, r4.body).toBe(200);
  });

  it('T3-112: firma birim maliyeti boş kalem 0 sayılmaz, iş emri reddedilir. T3-125: paket onaylı değilken onaylanan teklifte Teknik Müdüre "Onarım İş Emrini Elle Aç" görevi açılır, ON iş emri açılınca kapanır', async () => {
    const tm = await o.gir('ty');
    const sira = (await o.sup.query(`SELECT sira_no FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND onay_durumu = 'Onaylandı' AND bedel_turu <> 'Masraf' AND tedarikci_kalem_ref IS NULL ORDER BY sira_no LIMIT 1`, [S.teklif])).rows[0].sira_no;
    await o.sup.query(`UPDATE fiyat_teklifi_kalemi SET birim_maliyet_eur = NULL WHERE teklif_ref = $1 AND sira_no = $2`, [S.teklif, sira]);
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/is-emri`, tm, { tur: 'ON', teklif: S.teklif, firma, yer: 'Göcek Marina', kapsam: 'K', teknikSonuc: 'T' });
    expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('firma birim maliyeti boş kalem var');
    await o.sup.query(`UPDATE fiyat_teklifi_kalemi SET birim_maliyet_eur = 55 WHERE teklif_ref = $1 AND sira_no = $2`, [S.teklif, sira]);
    // T3-125: mevcut ON iş emri iptal ve paket yerine geçmiş sayılınca taslak hazırlanamaz; sessizce çıkılmaz.
    await o.sup.query(`UPDATE is_emri SET statu = 'İptal' WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK')`, [S.dosya]);
    await o.sup.query(`UPDATE kesif_paketi SET durum = 'Yerine Geçti' WHERE dosya_ref = $1`, [S.dosya]);
    const { onarimTaslagiHazirla, ONARIM_ELLE } = await import('../src/firma_onarim.js');
    expect(await onarimTaslagiHazirla(o.db, S.dosya!, null)).toBeNull();
    const k = await o.kart(ONARIM_ELLE, S.dosya!);
    expect(k).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ty }); expect(k.ozet).toContain('keşif paketi onaylı değil (Durum: Yerine Geçti)');
    await onarimTaslagiHazirla(o.db, S.dosya!, null); // ikinci çağrı ikinci görev açmaz
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor'`, [ONARIM_ELLE, S.dosya])).rows[0].n).toBe(1);
  });
});

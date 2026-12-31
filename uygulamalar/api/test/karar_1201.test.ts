import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

// CEO 01.12.2026 partisi: YG-1314 webhook, YG-524 test ortamı koruması, YG-905/YG-1322 banka ekstresi, YG-521 toplu ileti, YG-512 teknik bulgu süzgeci.
const KADRO = { ts: 'Muhasebe ve Finans Uzmanı', hud: 'Hukuk, Risk ve Uyum Direktörü', opm: 'Operasyon Müdürü', cg: 'CEO', mfm: 'Muhasebe ve Finans Uzmanı', bim: 'Bilgi İşlem Uzmanı', ds: 'Dosya Sorumlusu', tid: 'Ticari İşler Direktörü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_karar_1201', KADRO); });
afterAll(async () => { await o.kapat(); });

describe('YG-1314: webhook alıcısı', () => {
  it('imzasız/eski imza reddedilir; olay bir kez işlenir; tekrar iş üretmez; aynı nesnenin eski olayı sıra dışı kalır', async () => {
    const w = await import('../src/webhook.js');
    process.env.WEBHOOK_SIRRI_DENEME = 'deneme-sirri-yg1314';
    let islenen = 0; w.webhookIsleyicisiEkle('deneme', 'Durum', async () => { islenen++; });
    const gonder = async (govde: object | string, z = String(Math.floor(Date.now() / 1000)), imza?: string, kaynak = 'deneme') => {
      const g = typeof govde === 'string' ? govde : JSON.stringify(govde);
      return o.s.inject({ method: 'POST', url: `/api/webhook/${kaynak}`, headers: { 'content-type': 'application/json', 'x-yatonet-zaman': z, 'x-yatonet-imza': imza ?? w.webhookImzasi('deneme-sirri-yg1314', z, g) }, payload: g });
    };
    const ev = (id: string, zaman: string) => ({ olay_kimligi: id, olay_turu: 'Durum', nesne: 'N-1', olusma_zamani: zaman, veri: { x: 1 } });
    expect((await gonder(ev('a', '2026-12-01T10:00:00Z'), undefined, 'sha256=00')).statusCode).toBe(401);
    expect((await gonder(ev('a', '2026-12-01T10:00:00Z'), String(Math.floor(Date.now() / 1000) - 3600))).statusCode).toBe(401);
    expect((await gonder(ev('a', '2026-12-01T10:00:00Z'), undefined, undefined, 'bilinmeyen')).statusCode).toBe(404);
    expect((await o.sup.query(`SELECT count(*)::int n FROM entegrasyon_olayi_reddi WHERE kaynak = 'deneme'`)).rows[0].n).toBe(2);
    expect((await gonder({ olay_turu: 'Durum' })).statusCode).toBe(400);
    expect((await gonder(ev('b', '2026-12-01T11:00:00Z'))).json()).toMatchObject({ sonuc: 'İşlendi' });
    expect((await gonder(ev('b', '2026-12-01T11:00:00Z'))).json()).toMatchObject({ sonuc: 'Tekrar', ilkSonuc: 'İşlendi' });
    expect((await gonder(ev('c', '2026-12-01T09:00:00Z'))).json()).toMatchObject({ sonuc: 'Sıra Dışı' });
    expect((await gonder({ ...ev('d', '2026-12-01T12:00:00Z'), olay_turu: 'Bilinmeyen' })).json()).toMatchObject({ sonuc: 'İşleyici Yok' });
    expect(islenen).toBe(1);
    const r = (await o.sup.query(`SELECT olay_kimligi, tekrar_sayisi, sonuc, olusma_zamani < teslim_zamani ayri FROM entegrasyon_olayi WHERE kaynak = 'deneme' ORDER BY olay_kimligi`)).rows;
    expect(r).toMatchObject([{ olay_kimligi: 'b', tekrar_sayisi: 1, sonuc: 'İşlendi', ayri: true }, { olay_kimligi: 'c', sonuc: 'Sıra Dışı' }, { olay_kimligi: 'd', sonuc: 'İşleyici Yok' }]);
    expect((await o.ist('GET', '/api/webhook/olaylar', await o.gir('ds'))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/webhook/olaylar', await o.gir('bim'))).json().olaylar.length).toBe(3);
  });
});

describe('YG-524: test ortamında gerçek dış işlem engeli', () => {
  it('gerçek sağlayıcı üretim dışında yalnız test alıcısına gönderir; ödeme ve dış kayıt reddedilir', async () => {
    const k = await import('../src/dis_koruma.js');
    const eski = { ortam: process.env.YATONET_ORTAM, alici: process.env.YATONET_TEST_ALICILARI };
    try {
      process.env.YATONET_ORTAM = 'test'; process.env.YATONET_TEST_ALICILARI = '0532 000 00 01, test@deneme.yatonet.local';
      const gercek: string[] = []; const kutu: string[] = [];
      const g = { gercekSaglayici: true as const, gonder: async (t: string) => { gercek.push(t); } };
      const s = k.smsKoru(g, { gonder: async (t: string) => { kutu.push(t); } });
      await s.gonder('+90 532 000 00 01', 'a'); await s.gonder('05329999999', 'b');
      expect(gercek).toEqual(['+90 532 000 00 01']); expect(kutu).toEqual(['05329999999']);
      const deneme = { gonder: async () => {} }; expect(k.smsKoru(deneme)).toBe(deneme); // deneme kutusu olduğu gibi kalır
      expect(() => k.disIslemDenetle('Ödeme', 'musteri@ornek.com')).toThrow(/test ortamında gerçek ödeme yapılamaz/);
      expect(() => k.disIslemDenetle('Dış Sistem Kaydı', 'TEST@deneme.yatonet.local')).not.toThrow();
      process.env.YATONET_ORTAM = 'uretim';
      expect(k.smsKoru(g)).toBe(g); expect(() => k.disIslemDenetle('Ödeme', 'musteri@ornek.com')).not.toThrow();
    } finally { process.env.YATONET_ORTAM = eski.ortam; if (eski.alici === undefined) delete process.env.YATONET_TEST_ALICILARI; else process.env.YATONET_TEST_ALICILARI = eski.alici; }
  });
});

describe('YG-905, YG-1322: banka ekstresi ve tahsilat eşleştirmesi', () => {
  it('ekstre ayrıştırılır; açık fatura önerilir; Muhasebe ve Finans Uzmanı onaylayınca tahsilat yazılır; eşleşmeyen ay sonunda raporlanır', async () => {
    const b = await import('../src/banka.js');
    expect(b.tutarOku('1.234,56')).toBe(1234.56); expect(b.tutarOku('-15,50 TL')).toBe(-15.5); expect(b.tutarOku('1,234.56')).toBe(1234.56); expect(b.tarihOku('05.12.2026')).toBe('2026-12-05');
    expect(b.ekstreAyristir('Tarih,Borç,Alacak,Açıklama\n2026-12-01,,"1.000,00",X\n2026-12-02,25,,Y').satirlar.map((x) => x.tutar)).toEqual([1000, -25]);
    const d = await o.dosyaAc(); const no = `F-YG905-${Date.now()}`;
    const f = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, fatura_no, fatura_tarihi, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, hazirlayan_ref) VALUES ($1,$2,current_date,$3,'Yat Sahibi',1000,200,1200,'Faturalandı',$4) RETURNING kimlik`, [`PF-${no}`, no, d.kimlik, o.K.ds])).rows[0].kimlik;
    const icerik = `Tarih;Açıklama;Tutar;Referans\n05.12.2026;HAVALE ${no} ODEMESI;1.200,00;DK1\n06.12.2026;Hesap işletim ücreti;-15,50;DK2\n07.12.2026;Bilinmeyen gönderen;999,99;DK3`;
    const yukle = async (k: string) => o.ist('POST', '/api/banka/ekstre', await o.gir(k), { hesap: 'TR00 EUR Hesabı', paraBirimi: 'EUR', dosyaAdi: 'aralik.csv', icerik });
    expect((await yukle('ds')).statusCode).toBe(404);
    const r = await yukle('mfm'); expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ hareket: 3, onerilen: 1 });
    expect((await yukle('mfm')).statusCode).toBe(409); // aynı ekstre ikinci kez aktarılmaz
    const mfm = await o.gir('mfm'); const l = (await o.ist('GET', '/api/banka/hareketler', mfm)).json();
    const h = l.hareketler.find((x: { referans: string }) => x.referans === 'DK1'); expect(h).toMatchObject({ eslesme_durumu: 'Önerildi', fatura_no: no });
    expect(h.oneri_gerekcesi).toMatch(/tutar kalan bakiyeye eşit; açıklamada fatura/);
    expect((await o.ist('GET', '/api/banka/hareketler', await o.gir('tid'))).json().karar).toBe(false);
    expect((await o.ist('POST', `/api/banka/hareket/${h.kimlik}/karar`, await o.gir('tid'), { karar: 'Onayla' })).statusCode).toBe(404);
    const k = await o.ist('POST', `/api/banka/hareket/${h.kimlik}/karar`, mfm, { karar: 'Onayla' }); expect(k.statusCode, k.body).toBe(200); expect(k.json()).toMatchObject({ durum: 'Onaylandı', tahsilat: 1200 }) /* SDL-3 */;
    expect((await o.sup.query(`SELECT durum, tahsil_edilen_eur::float8 t FROM musteri_faturasi WHERE kimlik = $1`, [f])).rows[0]).toEqual({ durum: 'Tahsil Edildi', t: 1200 });
    expect((await o.ist('POST', `/api/banka/hareket/${h.kimlik}/karar`, mfm, { karar: 'Onayla' })).statusCode).toBe(409);
    const rapor = (await o.ist('GET', '/api/banka/eslesmeyen?donem=2026-12', mfm)).json(); expect(rapor).toMatchObject({ adet: 1, toplam: { EUR: 999.99 } });
    expect(await b.bankaAySonuIsle(o.db, new Date('2027-01-03T08:00:00Z'))).toBe(true);
    expect(await b.bankaAySonuIsle(o.db, new Date('2027-01-04T08:00:00Z'))).toBe(false); // ayda bir kez
    expect((await o.kart('Eşleşmeyen Banka Hareketleri', 'banka:2026-12')).baslik).toMatch(/\(1\)/);
    const x = l.hareketler.find((y: { referans: string }) => y.referans === 'DK3');
    expect((await o.ist('POST', `/api/banka/hareket/${x.kimlik}/karar`, mfm, { karar: 'Kapsam Dışı' })).statusCode).toBe(400); // gerekçe zorunlu
    expect((await o.ist('POST', `/api/banka/hareket/${x.kimlik}/karar`, mfm, { karar: 'Kapsam Dışı', not: 'Ortak hesabından virman' })).json().durum).toBe('Kapsam Dışı');
  });
});

describe('YG-521: mesai dışı iletiler sonraki iş günü 09:00 toplu', () => {
  it('aynı kişiye mesai dışında giden iki Normal bildirim tek toplu e-postada birleşir; Kritik hemen ve ayrı gider', async () => {
    const { bildir } = await import('../src/bildirim.js');
    const gece = new Date('2026-12-08T20:00:00Z'); // Salı 23:00 İstanbul
    await bildir(o.db, { olay: 'yg521-a', kullanicilar: [o.K.ds!], baslik: 'Birinci', ozet: 'bir', eposta: true }, gece);
    await bildir(o.db, { olay: 'yg521-b', kullanicilar: [o.K.ds!], baslik: 'İkinci', ozet: 'iki', eposta: true }, gece);
    await bildir(o.db, { olay: 'yg521-k', kullanicilar: [o.K.ds!], baslik: 'Kritik', oncelik: 'Kritik', eposta: true }, gece);
    const r = (await o.sup.query(`SELECT konu, metin, oncelik, to_char(plan_zamani AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD HH24:MI') plan FROM gonderim WHERE olay_anahtari LIKE 'yg521-%' ORDER BY olay_anahtari`)).rows;
    if (r.length !== 2) console.log('TST-2 teşhis', new Date().toISOString(), JSON.stringify({ gonderim: r, bildirim: (await o.sup.query(`SELECT olay_anahtari, baslik, zaman FROM bildirim WHERE kullanici_ref = $1 ORDER BY zaman`, [o.K.ds])).rows, hesap: (await o.sup.query(`SELECT hesap_durumu, kullanici_grubu, e_posta IS NOT NULL ep FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.ds])).rows, kural: (await o.sup.query(`SELECT k.* FROM bildirim_kurali k JOIN rol_atamasi a ON a.rol_ref = k.rol_ref WHERE a.kullanici_ref = $1`, [o.K.ds])).rows, tumGonderim: (await o.sup.query(`SELECT olay_anahtari, durum, plan_zamani FROM gonderim WHERE kullanici_ref = $1`, [o.K.ds])).rows })); // TST-2: aralıklı hatanın nedeni için
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ konu: 'Birinci (toplu)', plan: '2026-12-09 09:00' }); expect(r[0].metin).toMatch(/Birinci: bir\nİkinci: iki/);
    expect(r[1]).toMatchObject({ konu: 'Kritik', oncelik: 'Kritik', plan: '2026-12-08 23:00' });
  });
});

describe('YG-512: teknik bulgu serbest metinle dışarı gitmez', () => {
  it('bulgu numarası veya bulgu açıklaması içeren dış ileti durdurulur; sigortaya ikili teyitli şablon gönderimi etkilenmez', async () => {
    const { disMetinEngeli } = await import('../src/yetki_ek.js');
    const d = await o.dosyaAc(); const aciklama = 'İskele tarafı şaft yatağında belirgin boşluk ve aşınma izi';
    await o.sup.query(`INSERT INTO bulgu (bulgu_no, dosya_ref, konum_referansi, aciklama, bulgu_etiketi, bilgi_turu, hasar_onem_derecesi, yonlendirme, yonlendirme_sorumlu_ref, yonlendirme_hedef_tarihi, olusturan_ref)
      VALUES ($1,$2,'Makine dairesi',$3,'Hasar','Tespit','Yüksek','Teklif',$4,current_date,$4)`, [`${d.dosyaNo}-B001`, d.kimlik, aciklama, o.K.ds]);
    const m = (metin: string, sigortaTeyitli = false) => disMetinEngeli(o.db, { eposta: 'alici@ornek.com', konu: `${d.dosyaNo} Bilgi`, metin, sigortaTeyitli });
    expect(await m(`Bulgu ${d.dosyaNo}-B001 için bilgi`)).toMatch(/Teknik bulgu/);
    expect(await m(`Merhaba, ${aciklama.toLocaleUpperCase('tr-TR')} tespit edildi.`)).toMatch(/Teknik bulgu/);
    expect(await m('Randevunuz yarın 10:00 olarak planlanmıştır.')).toBeNull();
    expect(await m(`Ekteki teknik raporda ${aciklama}`, true)).toBeNull();
  });
});

describe('YG-274: sağlayıcının portaldan acil sonuç kaydı', () => {
  it('AC iş emrinin firması işlem, kaynak, risk, öncesi/sonrası fotoğraf ve tanıklı erişimi bir kez girer; Dosya Sorumlusuna kontrol görevi düşer; LGM dosyada görür', async () => {
    const disGir = async (ep: string) => {
      const c = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: ep, parola: PAROLA } }));
      const q = await o.ist('GET', '/api/kimlik/kurulum', c);
      return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
    };
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'firma@deneme.yatonet.local'`)).rows[0].kimlik;
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu) VALUES ($1, 'YG274 Servis', 'Çözüm Ortağı') RETURNING kimlik`, [`S-274-${Date.now()}`])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1,$2)`, [f, fk]);
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'AC',$2,$3,'Marina','Acil ilk tedbir','Aktif',$4) RETURNING kimlik`, [`${d.dosyaNo}-AC01`, d.kimlik, f, o.K.ds])).rows[0].kimlik;
    const foto = async (ad: string, bag = e) => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'Foto','Gizli','İş Emri',$2,'Sistem',current_date,$3) RETURNING kimlik`, [ad, bag, fk])).rows[0].kimlik;
    const once = await foto('öncesi'); const sonra = await foto('sonrası'); const baska = await foto('başka', d.kimlik);
    const fc = await disGir('firma@deneme.yatonet.local');
    const g = { yapilanIslem: 'Sintine pompası çalıştırıldı, su alımı durduruldu', kaynak: '2 teknisyen, seyyar pompa', risk: 'Su alımı durdu; geçici tedbir', oneri: 'Esas Onarıma Devam', once: [once], sonra: [sonra], erisimSekli: 'Marina Refakatinde', tanikAdi: 'Marina Görevlisi', tanikGorevi: 'Marina vardiya sorumlusu', giris: new Date(Date.now() - 7_200_000).toISOString(), cikis: new Date(Date.now() - 3_600_000).toISOString() };
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/acil-sonuc`, fc, { ...g, tanikAdi: '' })).json().hata).toMatch(/Tanık adı/);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/acil-sonuc`, fc, { ...g, sonra: [] })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/acil-sonuc`, fc, { ...g, sonra: [baska] })).json().hata).toMatch(/bu iş emrine/);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/acil-sonuc`, fc, { ...g, cikis: g.giris, giris: g.cikis })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/acil-sonuc`, await o.gir('ds'), g)).statusCode).toBe(404);
    const r = await o.ist('POST', `/api/firma-portal/is-emri/${e}/acil-sonuc`, fc, g); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/acil-sonuc`, fc, g)).statusCode).toBe(409);
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${e}/acil-sonuc`, fc)).json().kayit).toMatchObject({ erisim_sekli: 'Marina Refakatinde', once: 1, sonra: 1 });
    expect((await o.kart('Acil Sonuç Kaydı Kontrolü', d.kimlik)).sahip_kullanici_ref).toBe(o.K.ds);
    const l = (await o.ist('GET', `/api/acil/${d.kimlik}/saglayici-sonuc`, await o.gir('cg'))).json().kayitlar;
    expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ firma: 'YG274 Servis', devam_onerisi: 'Esas Onarıma Devam', tanik_adi: 'Marina Görevlisi' });
  });
});

describe('YG-1163: işi gerektirene açık maskeleme', () => {
  it('dosyadaki iletişim bilgisi ekibe ve işi gerektiren role açık, diğer LGM personeline maskeli; dış kullanıcı ve dosya dışı yanıt etkilenmez; aktarımda kayıt no ve maskeli telefon', async () => {
    const { alanSuz } = await import('../src/alan.js');
    const m = new Map((await o.sup.query(`SELECT alan, davranis, yasak_gruplar, yalniz_roller, kapsam, dosya_ekibine_acik FROM alan_erisim_kurali`)).rows.map((r) => [r.alan, r]));
    const v = { taraflar: [{ kisi_adi_soyadi: 'Ali Deniz', telefon: '05321234567', eposta: 'ali@ornek.com', vergi_no: '1234567890', tckn: '12345678901' }] };
    const gor = (b: { grup: string; roller: string[]; ekip?: boolean | null }) => (alanSuz(v, m as never, b) as typeof v).taraflar[0]!;
    const ic = 'LGM İç Rolü';
    expect(gor({ grup: ic, roller: ['Kalite Uzmanı'], ekip: false })).toMatchObject({ kisi_adi_soyadi: 'Ali Deniz', telefon: '*********67', eposta: '***********om', vergi_no: '********90' });
    expect(gor({ grup: ic, roller: ['Kalite Uzmanı'], ekip: true })).toMatchObject({ telefon: '05321234567', vergi_no: '1234567890', tckn: '*********01' }); // TC kimlik her yerde maskeli
    expect(gor({ grup: ic, roller: ['Operasyon Müdürü'], ekip: false })).toMatchObject({ telefon: '05321234567', vergi_no: '********90' });
    expect(gor({ grup: ic, roller: ['Muhasebe ve Finans Uzmanı'], ekip: false })).toMatchObject({ telefon: '05321234567', vergi_no: '1234567890' });
    expect(gor({ grup: ic, roller: ['Kalite Uzmanı'], ekip: null })).toMatchObject({ telefon: '05321234567', vergi_no: '********90' }); // dosya dışı yanıtta iletişim kuralı yok
    expect(gor({ grup: 'Bireysel Müşteri', roller: ['Müşteri Portal Kullanıcısı'], ekip: null })).toMatchObject({ telefon: '05321234567', vergi_no: '1234567890' });
    const d = await o.dosyaAc(); const cg = await o.gir('cg');
    const ds = (await o.ist('GET', `/api/dosya/${d.kimlik}`, cg)).json(); const ys = ds.taraflar.find((t: { taraf_rolu: string }) => t.taraf_rolu === 'Yat Sahibi');
    expect(ys.telefon).not.toMatch(/\*/); // CEO işi gerektiren rollerde
  });
});

describe('YG-991: yetki boyutları ve hak türleri', () => {
  it('her izin bir hak türüne bağlıdır; dosya izni bölge ve durumla sınırlanır; süresi biten izin yetki vermez', async () => {
    const t = (await o.sup.query(`SELECT hak_turu, count(*)::int n FROM izin_tanimi GROUP BY 1`)).rows.map((r) => r.hak_turu);
    expect(t).toEqual(expect.arrayContaining(['Görme', 'Düzenleme', 'Oluşturma', 'Onay', 'Teknik Kontrol']));
    expect((await o.sup.query(`SELECT count(*)::int n FROM rol_izni z WHERE NOT EXISTS (SELECT 1 FROM izin_tanimi x WHERE x.izin = z.izin)`)).rows[0].n).toBe(0);
    await expect(o.sup.query(`INSERT INTO rol_izni (rol_ref, izin) SELECT kimlik, 'tanimsiz.izin' FROM rol LIMIT 1`)).rejects.toThrow(); // görüntüleme ve değiştirme ayrı, tanımsız izin yazılamaz
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET secilen_bolge = 'Marmaris' WHERE kimlik = $1`, [d.kimlik]);
    const sinirla = (b: string[], bitis: string | null = null) => o.sup.query(`UPDATE rol_izni SET bolgeler = $1, gecerlilik_bitis = $2 WHERE izin = 'dosya.ata.operasyon' AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü')`, [b, bitis]);
    const dene = async () => o.ist('POST', `/api/dosya/${d.kimlik}/birlestir`, await o.gir('opm'), {});
    try {
      await sinirla(['Bodrum']); const r = await dene(); expect(r.statusCode).toBe(403); expect(r.json().hata).toMatch(/bölge veya durum kapsamı/);
      await sinirla(['Bodrum', 'Marmaris']); expect((await dene()).statusCode).not.toBe(403);
      await sinirla([], '2020-01-01'); expect((await dene()).json().hata).toMatch(/yetkiniz bulunmamaktadır/);
    } finally { await sinirla([]); }
  });
});

describe('YG-1294: otomatik yaptırım taraması', () => {
  it('yüklenen listeye karşı ana kayıtlar taranır; olası eşleşme İnceleme olur ve Hukuk, Risk ve Uyum Direktörüne görev düşer; elle Ret korunur', async () => {
    const y = await import('../src/yaptirim.js');
    expect(y.adEslesir('Deniz Yıldızı Denizcilik A.Ş.', 'DENIZ YILDIZI DENIZCILIK')).toBe('Tam');
    expect(y.adEslesir('Ahmet Kara Mehmet', 'Mehmet Kara')).toBe('Kısmi');
    expect(y.adEslesir('Ahmet Kara', 'Kara')).toBeNull(); // tek sözcükle eşleşme sayılmaz
    const ek = async (ad: string, sonuc: string | null = null) => (await o.sup.query(`INSERT INTO taraf (taraf_no, kisi_turu, unvan_ad_soyad, taraf_rolleri, tarama_sonucu) VALUES ($1,'Gerçek kişi',$2,'{Yat Sahibi}',$3) RETURNING kimlik`, [`TR-Y${Date.now()}${Math.floor(Math.random() * 1000)}`, ad, sonuc])).rows[0].kimlik;
    const a = await ek('Viktor Örnekov Yaptırımlı'); const b = await ek('Temiz Müşteri Adı'); const c = await ek('Elle Reddedilen Kişi', 'Ret');
    const icerik = ['Name;Country', 'Viktor Ornekov;XX', 'Elle Reddedilen Kisi;XX'].join(String.fromCharCode(10));
    expect((await o.ist('POST', '/api/yaptirim/liste', await o.gir('tid'), { liste: 'Deneme Listesi', icerik })).statusCode).toBe(404);
    const r = await o.ist('POST', '/api/yaptirim/liste', await o.gir('hud'), { liste: 'Deneme Listesi', dosyaAdi: 'liste.csv', icerik }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().kayit).toBe(2);
    const durum = async (k: string) => (await o.sup.query(`SELECT tarama_sonucu FROM taraf WHERE kimlik = $1`, [k])).rows[0].tarama_sonucu;
    expect(await durum(a)).toBe('İnceleme'); expect(await durum(b)).toBe('Temiz'); expect(await durum(c)).toBe('Ret');
    expect((await o.kart('Yaptırım Olası Eşleşme', a)).baslik).toMatch(/Viktor/);
    expect((await o.ist('POST', '/api/yaptirim/liste', await o.gir('hud'), { liste: 'Deneme Listesi', icerik })).statusCode).toBe(409);
    const v = (await o.ist('GET', '/api/yaptirim/durum', await o.gir('hud'))).json(); expect(v.eslesmeler.map((x: { unvan_ad_soyad: string }) => x.unvan_ad_soyad)).toEqual(expect.arrayContaining(['Viktor Örnekov Yaptırımlı']));
  });
});

describe('YG-825: EUR dışı tutarın onay limitinde TCMB satış kuruyla çevrimi', () => {
  it('USD ve TL tutar işlem tarihindeki satış kuruyla EUR karşılığına çevrilip limitle karşılaştırılır; kur yoksa tutar uydurulmaz', async () => {
    await o.sup.query(`INSERT INTO doviz_kuru (tarih, para_birimi, satis, kaynak) VALUES ('2026-11-30','EUR',40,'TCMB'), ('2026-11-30','USD',36,'TCMB') ON CONFLICT (tarih, para_birimi) DO UPDATE SET satis = EXCLUDED.satis`);
    const ds = await o.gir('ds');
    const d = async (x: object) => (await o.ist('POST', '/api/is-kurali/denetle', ds, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Onaylandı', ...x })).json();
    const r = await d({ tutar: 1000, paraBirimi: 'USD', tarih: '2026-12-01' });
    expect(r.cevrim).toEqual({ tutar: 1000, paraBirimi: 'USD', eur: 900, kurTarihi: '2026-11-30' }); expect(r.limit).toBeTruthy();
    expect((await d({ tutar: 4000, paraBirimi: 'TL', tarih: '2026-12-01' })).cevrim.eur).toBe(100);
    expect((await d({ tutar: 100, paraBirimi: 'EUR' })).cevrim).toBeNull();
    const yok = await o.ist('POST', '/api/is-kurali/denetle', ds, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Onaylandı', tutar: 10, paraBirimi: 'USD', tarih: '2020-01-01' });
    expect(yok.statusCode).toBe(409);
    expect((await o.ist('POST', '/api/is-kurali/denetle', ds, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Onaylandı', tutar: 10, paraBirimi: 'JPY' })).statusCode).toBe(400);
  });
});

describe('YG-1482: müşteri faturası doğmayan iş ve bireysel TL ödeme (CEO 01.12.2026 A, B, C1)', () => {
  it('garanti ve faturasız kapanan dosyada firma bildirimi teknik kabul tarihi ve önceki iş günü kuruyla bir kez gider; müşteri faturası olan dosyada gitmez', async () => {
    const { faturasizIsIsle } = await import('../src/faturasiz.js');
    await o.sup.query(`INSERT INTO doviz_kuru (tarih, para_birimi, satis, kaynak) VALUES ('2026-12-01','EUR',40.5,'TCMB') ON CONFLICT (tarih, para_birimi) DO UPDATE SET satis = EXCLUDED.satis`);
    const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'firma@deneme.yatonet.local'`)).rows[0].kimlik;
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu) VALUES ($1, 'YG1482 Servis', 'Çözüm Ortağı') RETURNING kimlik`, [`S-1482-${Date.now()}`])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [f, fk]);
    const ie = async (d: { kimlik: string; dosyaNo: string }, tur: string, ek: string) => (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, firma_bedeli_eur, teknik_kabul_sonucu, teknik_kabul_zamani, hazirlayan_ref)
      VALUES ($1,$2,$3,$4,'Marina','İş','Tamamlandı',500,'Kabul','2026-12-02T10:00:00+03:00',$5) RETURNING kimlik`, [`${d.dosyaNo}-${ek}`, tur, d.kimlik, f, o.K.ds])).rows[0].kimlik as string;
    const d1 = await o.dosyaAc(); const gr = await ie(d1, 'GR', 'GR01');
    const d2 = await o.dosyaAc(); const ip = await ie(d2, 'KN', 'KN01'); await o.sup.query(`UPDATE dosya SET statu = 'Kapalı', kapanma_nedeni = 'Müşteri Vazgeçti' WHERE kimlik = $1`, [d2.kimlik]);
    const d3 = await o.dosyaAc(); const fat = await ie(d3, 'KN', 'KN01'); await o.sup.query(`UPDATE dosya SET statu = 'Kapalı', kapanma_nedeni = 'Müşteri Vazgeçti' WHERE kimlik = $1`, [d3.kimlik]);
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',100,20,120,'Proforma',$3)`, [`PF-1482-${Date.now()}`, d3.kimlik, o.K.ds]);
    const d4 = await o.dosyaAc(); const acik = await ie(d4, 'KN', 'KN01'); // dosya açık, garanti değil: 7. güne kadar kapsam dışı
    const d5 = await o.dosyaAc(); const fatli = await ie(d5, 'KN', 'KN01');
    await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_no, fatura_tarihi, kur, kur_tarihi, vade, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',100,20,120,'Faturalandı',$3,'2026-12-04',40.5,'2026-12-03','2027-01-04',$4)`, [`PF-7G-${Date.now()}`, d5.kimlik, `F-7G-${Date.now()}`, o.K.ds]);
    const ONCE = new Date('2026-12-05T09:00:00+03:00'); // teknik kabulün 3. günü
    await faturasizIsIsle(o.db, {}, ONCE);
    const r = (await o.sup.query(`SELECT kaynak_ref, neden, esas_tarih::text, kur::float8, kur_tarihi::text FROM faturasiz_is_bildirimi WHERE kaynak_ref = ANY($1::uuid[]) ORDER BY neden`, [[gr, ip, fat, acik]])).rows;
    expect(r).toEqual([{ kaynak_ref: gr, neden: 'Garanti', esas_tarih: '2026-12-02', kur: 40.5, kur_tarihi: '2026-12-01' }, { kaynak_ref: ip, neden: 'İptal', esas_tarih: '2026-12-02', kur: 40.5, kur_tarihi: '2026-12-01' }]);
    const b = (await o.sup.query(`SELECT ozet FROM bildirim WHERE olay_anahtari = $1`, [`bld80:faturasiz:${gr}`])).rows[0];
    expect(b.ozet).toMatch(/20\.250,00/); // 500,00 EUR x 40,5
    expect(await faturasizIsIsle(o.db, {}, ONCE)).toBe(0); // her iş emri için bir kez
    // MC-6-H: müşteri faturası 7 gün içinde kesilmediyse firma 7. gün o günün kuruyla fatura keser; faturalı dosyada gitmez; müşteri faturası sonradan girilse de tarih değişmez
    await o.sup.query(`INSERT INTO doviz_kuru (tarih, para_birimi, satis, kaynak) VALUES ('2026-12-08','EUR',41.25,'TCMB') ON CONFLICT (tarih, para_birimi) DO UPDATE SET satis = EXCLUDED.satis`);
    await faturasizIsIsle(o.db, {}, new Date('2026-12-10T09:00:00+03:00'));
    const y7 = (await o.sup.query(`SELECT kaynak_ref, neden, esas_tarih::text, kur::float8, kur_tarihi::text FROM faturasiz_is_bildirimi WHERE kaynak_ref = ANY($1::uuid[]) AND neden = '7 Gün Kuralı' ORDER BY kaynak_ref`, [[acik, fat, fatli]])).rows;
    expect(y7).toEqual([acik, fat].sort().map((k) => ({ kaynak_ref: k, neden: '7 Gün Kuralı', esas_tarih: '2026-12-09', kur: 41.25, kur_tarihi: '2026-12-08' })));
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1`, [`bld80:yedigun:${acik}`])).rowCount).toBe(1);
    const tid = await o.gir('tid'); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/tedarik/siparis/${gr}/musteriye-yansitilmaz`, ds, { gerekce: 'x' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/tedarik/siparis/${gr}/musteriye-yansitilmaz`, tid, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/tedarik/siparis/${gr}/musteriye-yansitilmaz`, tid, { gerekce: 'İade edilemiyor' })).statusCode).toBe(409);
  });
  it('bireysel TL ödemede önceki iş günü kuru kullanılır; 1,00 EUR karşılığına kadar eksik istenmez; fazla ödeme reddedilir; bireysel olmayan dosyada TL tutar kullanılmaz', async () => {
    await o.sup.query(`INSERT INTO doviz_kuru (tarih, para_birimi, satis, kaynak) VALUES ('2026-12-01','EUR',40,'TCMB') ON CONFLICT (tarih, para_birimi) DO UPDATE SET satis = EXCLUDED.satis`);
    const d = await o.dosyaAc(); const ts = await o.gir('ts');
    const fatura = async (toplam: number) => (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, fatura_no, fatura_tarihi, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, hazirlayan_ref) VALUES ($1,$2,current_date,$3,'Yat Sahibi',$4,0,$4,'Faturalandı',$5) RETURNING kimlik`, [`PF-C1-${Date.now()}-${toplam}`, `F-C1-${Date.now()}-${toplam}`, d.kimlik, toplam, o.K.ds])).rows[0].kimlik as string;
    const pro = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',50,0,50,'Proforma',$3) RETURNING kimlik`, [`PF-C1P-${Date.now()}`, d.kimlik, o.K.ds])).rows[0].kimlik;
    const tahsil = (f: string, tl: number) => o.ist('POST', '/api/tahsilat', ts, { fatura: f, paraBirimi: 'TL', tutarTl: tl, tarih: '2026-12-02', kanal: 'Havale', referans: 'EFT' });
    const f1 = await fatura(1000);
    const r1 = await tahsil(f1, 39975); expect(r1.statusCode, r1.body).toBe(200); // kalan 40.000,00 TL; eksik 25,00 TL ≤ 40,00 TL
    expect(r1.json()).toMatchObject({ durum: 'Tahsil Edildi', odenenTl: 39975, kur: 40, kurTarihi: '2026-12-01', farkEur: 0.63 });
    expect((await o.sup.query(`SELECT tutar_eur::float8 t, odenen_tl::float8 tl, fark_eur::float8 fark FROM tahsilat WHERE fatura_ref = $1`, [f1])).rows[0]).toEqual({ t: 1000, tl: 39975, fark: 0.63 });
    expect((await o.sup.query(`SELECT kur::float8 kur, toplam_tl::float8 tl FROM musteri_faturasi WHERE kimlik = $1`, [pro])).rows[0]).toEqual({ kur: 40, tl: 2000 }); // proforma TL aynı kurla
    const f2 = await fatura(1000);
    expect((await tahsil(f2, 39900)).json()).toMatchObject({ durum: 'Kısmi Tahsil', farkEur: 0 }); // eksik 100,00 TL > 1,00 EUR karşılığı
    expect((await tahsil(f2, 200)).statusCode).toBe(409); // kalan 100,00 TL; fazla ödeme iade akışında
    await o.sup.query(`UPDATE dosya SET musteri_turu = 'Sigorta Şirketi' WHERE kimlik = $1`, [d.kimlik]);
    expect((await tahsil(f2, 100)).statusCode).toBe(400);
  });
});

describe('YG-960, YG-961: üçüncü parti karne göstergeleri', () => {
  it('tüm ölçüm sorguları çalışır; banka eşleştirme ve kalibrasyon güncelliği kayıtlardan hesaplanır', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    for (const [r, g] of [['Muhasebe ve Finans Uzmanı', 'Banka eşleştirme oranı'], ['Kalite Uzmanı', 'Kalibrasyon güncelliği'], ['CEO Asistanı', 'Tutanak kayıt süresi'], ['Risk Uzmanı', 'Aylık dosya örneklemi gerçekleşmesi'],
      ['Muhasebe ve Finans Uzmanı', 'Proforma süre uyumu'], ['Kalite Uzmanı', 'Kontrol zamanlılığı'], ['Genel Müdür Yardımcısı', 'Vadesi 30 günü geçen alacak oranı']] as const) expect(olculebilir(r, g), `${r} · ${g}`).toBe(true);
    for (const [rol, m] of Object.entries(E)) for (const [g, q] of Object.entries(m)) await expect(o.db.query(q.sql, [o.K.cg!, '2026-12']), `${rol} · ${g}`).resolves.toBeTruthy();
    const kal = async () => (await o.db.query(E['Kalite Uzmanı']!['Kalibrasyon güncelliği']!.sql, [o.K.cg!, '2026-12'])).rows[0];
    const once = await kal();
    await o.sup.query(`INSERT INTO olcum_cihazi (ad, seri_no, kalibrasyon_tarihi, aralik_ay, kabul, kaydeden_ref, durum) VALUES ('Kumpas', $1, current_date - 30, 12, true, $3, 'Kullanımda'), ('Mikrometre', $2, current_date - 400, 12, true, $3, 'Kullanımda')`, [`K-${Date.now()}`, `M-${Date.now()}`, o.K.cg]);
    const sonra = await kal(); expect([Number(sonra.payda) - Number(once.payda), Number(sonra.pay) - Number(once.pay)]).toEqual([2, 1]);
    const be = (await o.db.query(E['Muhasebe ve Finans Uzmanı']!['Banka eşleştirme oranı']!.sql, [o.K.cg!, '2026-12'])).rows[0];
    expect(Number(be.payda)).toBeGreaterThanOrEqual(Number(be.pay));
  });
});

describe('YG-960, YG-961: beşinci parti karne göstergeleri', () => {
  it('göstergeler katalogdaki adlarla ölçülür; direktörlük ortalaması ve ayrılışta erişim kapatma kayıtlardan hesaplanır', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    const yeni = [['CEO', 'Kritik dosya ilk yanıt uyumu'], ['Muhasebe ve Finans Uzmanı', 'Sigorta onayı kayıt süresi'], ['Bilgi İşlem Uzmanı', 'Ayrılışta erişim kapatma'],
      ['Genel Müdür Yardımcısı', 'Direktörlük karne ortalaması'], ['Kalite Uzmanı', 'Kalite planı tamlığı'], ['Hukuk, Risk ve Uyum Direktörü', 'Düzeltici faaliyet etkinliği'], ['Hukuk, Risk ve Uyum Direktörü', 'Majör uygunsuzluk plan süresi'],
      ['Müşteri ve Paydaş Gelişim Uzmanı', 'Geri bildirim talebi zamanlılığı'], ['Hukuk ve Uyum Uzmanı', 'İmha listesi zamanlılığı'], ['Tedarik Uzmanı', 'Talep dağıtım süresi'], ['Saha Koordinatörü', 'TPL-01 kayıt düzenliliği']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ }
    const D = '2031-01';
    await o.sup.query(`INSERT INTO personel_karne_donem (personel_ref, donem, rol_adi, nihai_puan) VALUES ($1,$3,'Ticari İşler Direktörü',70), ($2,$3,'Hukuk, Risk ve Uyum Direktörü',90), ($4,$3,'Kalite Uzmanı',10)`, [o.K.ts, o.K.cg, D, o.K.opm]);
    const dr = (await o.db.query(E['Genel Müdür Yardımcısı']!['Direktörlük karne ortalaması']!.sql, [o.K.cg!, D])).rows[0];
    expect([Number(dr.payda), Number(dr.pay)]).toEqual([2, 160]);
    const ay = '2031-02'; const er = E['Bilgi İşlem Uzmanı']!['Ayrılışta erişim kapatma']!.sql;
    await o.sup.query(`INSERT INTO personel_karti (kullanici_ref, ise_giris_tarihi, ayrilis_tarihi, guncelleyen_ref) VALUES ($1, '2026-01-01', '2031-02-10', $1) ON CONFLICT (kullanici_ref) DO UPDATE SET ayrilis_tarihi = '2031-02-10'`, [o.K.hud]);
    await o.sup.query(`UPDATE kullanici_hesabi SET kapanma_zamani = '2031-02-10 17:00+03' WHERE kimlik = $1`, [o.K.hud]);
    expect((await o.db.query(er, [o.K.cg!, ay])).rows[0]).toMatchObject({ payda: '1', pay: '1' });
    await o.sup.query(`UPDATE kullanici_hesabi SET kapanma_zamani = '2031-02-11 09:00+03' WHERE kimlik = $1`, [o.K.hud]);
    expect((await o.db.query(er, [o.K.cg!, ay])).rows[0]).toMatchObject({ payda: '1', pay: '0' });
    await o.sup.query(`UPDATE kullanici_hesabi SET kapanma_zamani = NULL WHERE kimlik = $1`, [o.K.hud]);
    // İmha listesi: dönem (Ocak/Temmuz) başlamadan oluşturulmuş liste; diğer aylarda ölçüm yok.
    const im = E['Hukuk ve Uyum Uzmanı']!['İmha listesi zamanlılığı']!.sql;
    expect((await o.db.query(im, [o.K.cg!, '2026-03'])).rows[0]).toMatchObject({ payda: 0 });
    await o.sup.query(`INSERT INTO imha_listesi (yil, imha_donemi, liste_olusturma_zamani) VALUES (2026, 'Temmuz', '2026-06-20 10:00+03'), (2026, 'Ocak', '2026-01-05 10:00+03')`);
    expect((await o.db.query(im, [o.K.cg!, '2026-07'])).rows[0]).toMatchObject({ payda: 1, pay: 1 });
    expect((await o.db.query(im, [o.K.cg!, '2026-01'])).rows[0]).toMatchObject({ payda: 1, pay: 0 }); await o.sup.query(`UPDATE personel_karti SET ayrilis_tarihi = NULL WHERE kullanici_ref = $1`, [o.K.hud]);
  });
});

describe('YG-960, YG-961: yedinci parti ve olay zamanları (0551)', () => {
  it('olay zamanları tetikleyiciyle yazılır; tedarikçi kabulü, aktivasyon ve erken kısıtlama ölçülür', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    const yeni = [['Tedarik Uzmanı', 'Tedarikçi sipariş kabul takibi'], ['Tedarik Uzmanı', 'Tedarikçi sipariş kabul süresi'], ['Saha Koordinatörü', 'Hakediş doğrulama süresi'],
      ['Paydaş Yönetimi Uzmanı', 'Aktivasyon süresi'], ['Paydaş Yönetimi Uzmanı', 'Erken statü değişikliği oranı'], ['Operasyon Müdürü', 'Teknik bitişten mali kapanışa süre'], ['Ticari İşler Direktörü', 'Mali kapanış süresi']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ }
    // Firma: ilk aktivasyon bir kez damgalanır; aktivasyondan sonraki ilk kısıtlama ayrıca damgalanır.
    const k = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, ag_statusu, olusturan_ref) VALUES ($1, 'Olay Zamanı A.Ş.', 'Çözüm Ortağı', 'Onaylı', 'Pasif', $2) RETURNING kimlik`, [`S-OZ${Date.now()}`, o.K.ts])).rows[0].kimlik;
    const z = async () => (await o.sup.query(`SELECT aktivasyon_zamani a, ilk_kisitlama_zamani k FROM kurulus WHERE kimlik = $1`, [k])).rows[0];
    expect(await z()).toEqual({ a: null, k: null });
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Aktif' WHERE kimlik = $1`, [k]); const a1 = (await z()).a; expect(a1).not.toBeNull();
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Kısıtlı' WHERE kimlik = $1`, [k]); expect((await z()).k).not.toBeNull();
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Aktif' WHERE kimlik = $1`, [k]); expect((await z()).a).toEqual(a1);
    // Erken statü değişikliği: 90 günlük süresi dönemde dolan ve bu sürede kısıtlanan firma oranlanır; süresi dolmayan sayılmaz.
    const es = E['Paydaş Yönetimi Uzmanı']!['Erken statü değişikliği oranı']!.sql;
    await o.sup.query(`UPDATE kurulus SET aktivasyon_zamani = '2031-01-10 10:00+03', ilk_kisitlama_zamani = '2031-02-01 10:00+03' WHERE kimlik = $1`, [k]);
    expect((await o.db.query(es, [o.K.cg!, '2031-04'])).rows[0]).toMatchObject({ payda: '0' });
    await o.sup.query(`UPDATE kurulus SET aktivasyon_zamani = '2026-01-10 10:00+03', ilk_kisitlama_zamani = '2026-02-01 10:00+03', kabul_karar_zamani = '2025-12-31 10:00+03' WHERE kimlik = $1`, [k]);
    const e2 = (await o.db.query(es, [o.K.cg!, '2026-04'])).rows[0]; expect(Number(e2.payda)).toBeGreaterThanOrEqual(1); expect(Number(e2.pay)).toBeGreaterThanOrEqual(1);
    const ak = (await o.db.query(E['Paydaş Yönetimi Uzmanı']!['Aktivasyon süresi']!.sql, [o.K.cg!, '2026-01'])).rows[0];
    expect(Number(ak.payda)).toBeGreaterThanOrEqual(1); expect(Number(ak.pay)).toBeGreaterThanOrEqual(1);
    // Tedarikçi yanıtı damgalanır ve kabul ölçülür.
    const d = await o.dosyaAc();
    const s = (await o.sup.query(`INSERT INTO tedarik_siparisi (siparis_no, dosya_ref, kurulus_ref, tedarikci_teklif_ref, nihai_kullanim_yeri, kdv_haric_eur, kdv_eur, toplam_eur, teslim_tarihi, teslim_yeri, kabul_olcutu, secim_gerekcesi, hazirlayan_ref, statu, verilme_zamani) VALUES ($1,$2,$3,'T','Y',10,2,12,'2099-01-01','Y','K','G',$4,'Verildi', now()) RETURNING kimlik`, [`${d.dosyaNo}-TS-OZ`, d.kimlik, k, o.K.ts])).rows[0].kimlik;
    await o.sup.query(`UPDATE tedarik_siparisi SET tedarikci_kabul = 'Kabul' WHERE kimlik = $1`, [s]);
    expect((await o.sup.query(`SELECT tedarikci_yanit_zamani IS NOT NULL v FROM tedarik_siparisi WHERE kimlik = $1`, [s])).rows[0].v).toBe(true);
    const buAy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date()).slice(0, 7);
    expect(Number((await o.db.query(E['Tedarik Uzmanı']!['Tedarikçi sipariş kabul takibi']!.sql, [o.K.ts!, buAy])).rows[0].pay)).toBeGreaterThanOrEqual(1);
  });
});

describe('YG-960, YG-961: sekizinci parti karne göstergeleri', () => {
  it('göstergeler katalogdaki adlarla ölçülür; yeniden iş ve ilave iş oranı kayıtlardan hesaplanır', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    const yeni = [['Ticari İşler Direktörü', 'RP-TIC-001 gönderim zamanlılığı'], ['Müşteri ve Paydaş Gelişim Uzmanı', 'Sigorta performans raporu zamanlılığı'], ['Strateji ve Paydaş İlişkileri Direktörü', 'Aylık sigorta performans raporu zamanlılığı'],
      ['Hukuk, Risk ve Uyum Direktörü', 'Yeniden iş oranı'], ['Teknik Uzman', 'Onay sonrası ilave iş oranı'], ['Kalite Uzmanı', 'Garanti dönüşü (kontrol ettiği işler)'],
      ['Muhasebe ve Finans Uzmanı', 'Teklif hazırlama süresi uyumu'], ['Risk Uzmanı', 'Çalışma izni uyumu'],
      ['Kalite Uzmanı', 'FR-KLT-011 onay süresi'], ['Teknik Müdür', 'Kalite planı zamanında onayı']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ }
    for (const [r, g] of yeni) await expect(o.db.query(E[r]![g]!.sql, [o.K.cg!, '2026-12']), `${r} · ${g}`).resolves.toBeTruthy();
    // İlave iş oranı (F6a-K1: Teknik Müdürle aynı tanım): onaylı ana teklif 1.000,00 EUR, onaylı Ek Fiyat Teklifi 80,00 EUR; reddedilen ek teklif ve Değişiklik Kaydı (çift sayım olmaz) sayılmaz.
    const d = await o.dosyaAc(); const D = '2031-03';
    await o.sup.query(`UPDATE dosya SET teslim_tarihi = '2031-03-15' WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Teknik Uzman',$2) ON CONFLICT DO NOTHING`, [d.kimlik, o.K.ts]);
    const ana = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, karar, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',20,'Karar','Tam Onay',1000,0,1000,1000,$3) RETURNING kimlik`, [`${d.dosyaNo}-TK31`, d.kimlik, o.K.ts])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, teklif_turu, ana_teklif_ref, dosya_ref, teklif_muhatabi, kdv_orani, statu, karar, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,'Ek Fiyat Teklifi',$3,$2,'Yat Sahibi',20,'Karar','Tam Onay',80,0,80,80,$5), ($4,'Ek Fiyat Teklifi',$3,$2,'Yat Sahibi',20,'Karar','Ret',500,0,500,500,$5)`, [`${d.dosyaNo}-TK32`, d.kimlik, ana, `${d.dosyaNo}-TK33`, o.K.ts]);
    await o.sup.query(`INSERT INTO degisiklik_protokolu (degisiklik_no, dosya_ref, tur, mevcut, onerilen, bedel_farki_eur, kanal, durum, hazirlayan_ref) VALUES ($1,$2,'İlave İş','M','O',80,'YATONET 360','Onaylandı',$4), ($3,$2,'İlave İş','M','O',500,'YATONET 360','Reddedildi',$4)`, [`${d.dosyaNo}-DG01`, d.kimlik, `${d.dosyaNo}-DG02`, o.K.ts]);
    const il = (await o.db.query(E['Teknik Uzman']!['Onay sonrası ilave iş oranı']!.sql, [o.K.ts!, D])).rows[0];
    expect([Number(il.payda), Number(il.pay)]).toEqual([1000, 80]);
    // 0552: kalite planı Onaylı olunca onay anı bir kez yazılır.
    const q = (await o.sup.query(`INSERT INTO kalite_plani (dosya_ref, surum, kabul_sinifi, ozet, hazirlayan_ref) VALUES ($1, 1, 'C', 'Ö', $2) RETURNING kimlik`, [d.kimlik, o.K.ts])).rows[0].kimlik;
    const oz = async () => (await o.sup.query(`SELECT onay_zamani FROM kalite_plani WHERE kimlik = $1`, [q])).rows[0].onay_zamani;
    expect(await oz()).toBeNull();
    await o.sup.query(`UPDATE kalite_plani SET durum = 'Onaylı' WHERE kimlik = $1`, [q]); const z1 = await oz(); expect(z1).not.toBeNull();
    await o.sup.query(`UPDATE kalite_plani SET ozet = 'Ö2' WHERE kimlik = $1`, [q]); expect(await oz()).toEqual(z1);
  });
});

describe('YG-960, YG-961: dokuzuncu parti karne göstergeleri', () => {
  it('göstergeler katalogdaki adlarla ölçülür; haftalık gözetim notu ve denetim planı kayıtlardan hesaplanır', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    const yeni = [['Paydaş Yönetimi Uzmanı', 'Denetim planı gerçekleşmesi'], ['Risk Uzmanı', 'Firma saha denetim kapsamı'], ['Operasyon Müdürü', 'Gözetim kaydı düzenliliği'], ['Bilgi İşlem Uzmanı', 'Yedek hatası çözüm süresi'],
      ['Paydaş Yönetimi Uzmanı', 'Firma ilk seferde kabul ortalaması'], ['Teknik Müdür', 'Periyodik teknik gözden geçirmeler'], ['Tedarik Uzmanı', 'Periyodik tedarik gözden geçirmeleri']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ }
    for (const [r, g] of yeni) await expect(o.db.query(E[r]![g]!.sql, [o.K.cg!, '2026-12']), `${r} · ${g}`).resolves.toBeTruthy();
    // Gözetim notu: Mart 2026'da başlayan beş hafta (Pazartesi 2, 9, 16, 23 ve 30 Mart) boyunca açık dosya; yalnız 2026-W11 notlu.
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET olusturma_zamani = '2026-02-20 10:00+03', kapanis_zamani = NULL WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Operasyon Müdürü',$2) ON CONFLICT DO NOTHING`, [d.kimlik, o.K.opm]);
    await o.sup.query(`INSERT INTO gozetim_notu (dosya_ref, rol, hafta, notu, yazan_ref) VALUES ($1, 'Operasyon Müdürü', '2026-W11', 'Not', $2)`, [d.kimlik, o.K.opm]);
    const g = (await o.db.query(E['Operasyon Müdürü']!['Gözetim kaydı düzenliliği']!.sql, [o.K.opm!, '2026-03'])).rows[0];
    expect([Number(g.payda), Number(g.pay)]).toEqual([5, 1]);
  });
});

describe('YG-961: onuncu parti karne göstergeleri', () => {
  it('göstergeler katalogdaki adlarla ölçülür; sorgular çalışır; gecikmiş görevde süresinde gerekçeli erteleme sayılır', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    const yeni = [['CEO', 'Yönetim kararı kapanış oranı'], ['Tedarik Uzmanı', 'Üçlü eşleştirme doğruluğu'], ['Tedarik Uzmanı', 'Üçlü eşleştirme doğruluğu'], ['Teknik Müdür', 'Teknik personel yetkinlik güncelliği'],
      ['Risk Uzmanı', 'İSG eğitim güncelliği'], ['İnsan Kaynakları Uzmanı', 'Ayrılışta erişim kapatma süresi'], ['İdari İşler Uzmanı', 'Sözleşme yenileme hazırlığı'], ['Muhasebe ve Finans Uzmanı', 'Firma ödeme takvimi uyumu'],
      ['Operasyon Müdürü', 'Gecikmiş görev çözüm hızı'], ['Operasyon Müdürü', 'Gecikme müdahale hızı'], ['Genel Müdür Yardımcısı', 'Eskalasyon kapanış süresi'],
      ['Teknik ve Operasyon Direktörü', 'Kendi kademesinde onay süresi uyumu'], ['Teknik Müdür', 'Keşif ve kapsam onay süresi'],
      ['Kalite Uzmanı', 'Kontrol kaydı tamlığı'], ['Kalite Uzmanı', 'Kalite kayıt tamlığı (ekip)'], ['Kalite Uzmanı', 'Kontrolör atama süresi'], ['Teknik Müdür', 'Saha Koordinatörü zorunlu atama uyumu']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ }
    for (const [r, g] of yeni) if (E[r]?.[g]) await expect(o.db.query(E[r]![g]!.sql, [o.K.cg!, '2026-12']), `${r} · ${g}`).resolves.toBeTruthy();
    const sql = E['Operasyon Müdürü']!['Gecikmiş görev çözüm hızı']!.sql; const D = '2031-05';
    const once = (await o.db.query(sql, [o.K.cg!, D])).rows[0];
    const k1 = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, son_zaman, durum, sahip_kullanici_ref) VALUES ('Deneme Görevi','gorev','G1','2031-05-05 18:00+03','Bekliyor',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const k2 = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, son_zaman, durum, sahip_kullanici_ref) VALUES ('Deneme Görevi','gorev','G2','2031-05-06 18:00+03','Bekliyor',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_karti_erteleme (is_ref, eski_son, yeni_son, gerekce, yapan_ref, zaman) VALUES ($1,'2031-05-05 18:00+03','2031-05-12 18:00+03','Malzeme gecikti',$3,'2031-05-06 10:00+03'), ($2,'2031-05-06 18:00+03','2031-05-20 18:00+03','Geç',$3,'2031-05-14 10:00+03')`, [k1, k2, o.K.ds]);
    await o.sup.query(`UPDATE is_karti SET son_zaman = '2031-05-12 18:00+03' WHERE kimlik = $1`, [k1]); await o.sup.query(`UPDATE is_karti SET son_zaman = '2031-05-20 18:00+03' WHERE kimlik = $1`, [k2]);
    const sonra = (await o.db.query(sql, [o.K.cg!, D])).rows[0];
    expect([Number(sonra.payda) - Number(once.payda), Number(sonra.pay) - Number(once.pay)]).toEqual([2, 1]);
  });
});

describe('YG-961: on birinci parti ve mutlak değerli gösterge puanı', () => {
  it('adet ve saat göstergesi hedefe göre puanlanır; göstergeler katalogdaki adlarla ölçülür', async () => {
    const { mutlakPuan, olculebilir } = await import('../src/personel_karne.js'); const E = (await import('../src/karne_olcumler.js')).EK_SORGU;
    expect([mutlakPuan(0, '%0'), mutlakPuan(1, '%0'), mutlakPuan(5, '%0')]).toEqual([100, 75, 0]);
    expect([mutlakPuan(10, '≤ 24 saat (veri kaybı ≤ 4 saat)'), mutlakPuan(48, '≤ 24 saat')]).toEqual([100, 50]);
    const yeni = [['Paydaş Yönetimi Uzmanı', 'Mükerrer sicil kaydı'], ['Bilgi İşlem Uzmanı', 'Onaysız değişiklik sayısı'], ['Bilgi İşlem Uzmanı', 'Kritik süreç kesinti süresi'], ['Muhasebe ve Finans Uzmanı', 'Tevkifat KDV iade dosyası zamanlılığı'],
      ['Muhasebe ve Finans Uzmanı', 'Açık avans yaşı'], ['Muhasebe ve Finans Uzmanı', 'Teklif iade oranı'], ['Muhasebe ve Finans Uzmanı', 'Teklif iade oranı']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ await expect(o.db.query(E[r]![g]!.sql, [o.K.cg!, '2026-11'])).resolves.toBeTruthy(); }
    const kdv = E['Muhasebe ve Finans Uzmanı']!['Tevkifat KDV iade dosyası zamanlılığı']!.sql;
    expect((await o.db.query(kdv, [o.K.cg!, '2026-10'])).rows[0]).toMatchObject({ payda: 1, pay: 0 });
    await o.sup.query(`INSERT INTO kdv_iade_dosyasi (donem, iade_tutari_tl, hazirlayan_ref) VALUES ('2026-10', 100, $1)`, [o.K.cg]).catch(async () => { await o.sup.query(`INSERT INTO kdv_iade_dosyasi (donem, iade_tutari_tl, fatura_refler, dayanak_belgeler, hazirlayan_ref) VALUES ('2026-10', 100, '{}', '{}', $1)`, [o.K.cg]); });
    expect((await o.db.query(kdv, [o.K.cg!, '2026-10'])).rows[0]).toMatchObject({ payda: 1, pay: 1 });
  });
});

describe('YG-961: on ikinci parti', () => {
  it('sekiz gösterge katalogdaki adlarla ölçülür; uygunsuzluk olay zamanları tetikleyiciyle yazılır', async () => {
    const { olculebilir } = await import('../src/personel_karne.js'); const E = (await import('../src/karne_olcumler.js')).EK_SORGU;
    const yeni = [['Risk Uzmanı', 'İş durdurma kapanış uyumu'], ['Hukuk, Risk ve Uyum Direktörü', 'İş durdurma kapanış uyumu'], ['Saha Koordinatörü', 'Güvenli yeniden başlatma'], ['Hukuk ve Uyum Uzmanı', 'KVKK başvuru hazırlık süresi'],
      ['Müşteri ve Paydaş Gelişim Uzmanı', 'Duyuru onay uyumu'], ['İdari İşler Uzmanı', 'İdari bütçe uyumu'], ['İdari İşler Uzmanı', 'Sipariş teslim takibi'], ['Kalite Uzmanı', 'Uygunsuzluk yeniden kontrol süresi']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ await expect(o.db.query(E[r]![g]!.sql, [o.K.cg!, '2026-11'])).resolves.toBeTruthy(); }
    const d = await o.dosyaAc();
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('K','K','Gizli','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    const n = (await o.sup.query(`INSERT INTO uygunsuzluk (uygunsuzluk_no, dosya_ref, tespit_kaynagi, yer_nitelik, dayanak_olcut, gercek_durum, kanit_belge_ref, sinif, acan_ref) VALUES ($1,$2,'K','Y','D','G',$3,'Majör',$4) RETURNING kimlik, duzeltme_bildirim_zamani b, yeniden_kontrol_zamani k`, [`NCR-Z${Date.now()}`, d.kimlik, be, o.K.ds])).rows[0];
    expect([n.b, n.k]).toEqual([null, null]);
    await o.sup.query(`UPDATE uygunsuzluk SET firma_yaniti = 'Düzeltildi', statu = 'İşlemde' WHERE kimlik = $1`, [n.kimlik]);
    await o.sup.query(`UPDATE uygunsuzluk SET yeniden_kontrol_sonucu = 'Ek düzeltme' WHERE kimlik = $1`, [n.kimlik]);
    const z = (await o.sup.query(`SELECT duzeltme_bildirim_zamani b, yeniden_kontrol_zamani k FROM uygunsuzluk WHERE kimlik = $1`, [n.kimlik])).rows[0];
    expect(z.b).toBeTruthy(); expect(z.k.getTime()).toBeGreaterThanOrEqual(z.b.getTime());
  });
});

describe('YG-961: on üçüncü parti', () => {
  it('yedi gösterge görev kartı süreleriyle ölçülür; süresinde kapanan kart uygun sayılır', async () => {
    const { olculebilir } = await import('../src/personel_karne.js'); const E = (await import('../src/karne_olcumler.js')).EK_SORGU;
    const yeni = [['Tedarik Uzmanı', 'Tedarikçi uygunsuzluk yanıt takibi'], ['Tedarik Uzmanı', 'Karantina ve iade kapanış süresi'], ['Paydaş Yönetimi Uzmanı', 'Sicil veri kalitesi'],
      ['Risk Uzmanı', 'Rapor zamanlılığı'], ['Hukuk, Risk ve Uyum Direktörü', 'Periyodik gözden geçirme zamanlılığı'], ['Paydaş Yönetimi Uzmanı', 'Başvuru değerlendirme süresi'], ['Paydaş Yönetimi Uzmanı', 'Periyodik sicil gözden geçirme zamanlılığı']] as const;
    const katalog = new Set((await o.sup.query(`SELECT rol_adi || ' · ' || gosterge k FROM karne_gosterge`)).rows.map((r) => r.k));
    for (const [r, g] of yeni) { expect(olculebilir(r, g), `${r} · ${g}`).toBe(true); expect(katalog.has(`${r} · ${g}`) || [...katalog].some((k) => k.endsWith(` · ${g}`)), `${r} · ${g}`).toBe(true); /* R01: R01 kart göstergeleri (en çok 6) yeni rol adıyla; diğerleri katalogda eski rol adıyla ağırlık 0 kalır */ await expect(o.db.query(E[r]![g]!.sql, [o.K.cg!, '2026-11'])).resolves.toBeTruthy(); }
    const kq = E['Tedarik Uzmanı']!['Karantina ve iade kapanış süresi']!.sql;
    const once = (await o.db.query(kq, [o.K.cg!, '2031-03'])).rows[0];
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, son_zaman, durum, kapanma_zamani, sahip_rol_ref) SELECT 'Karantina Kararı', 'gorev', x.b, x.s::timestamptz, 'Tamamlandı', x.k::timestamptz, (SELECT kimlik FROM rol WHERE rol_adi = 'Tedarik Uzmanı') FROM (VALUES ('T1', '2031-03-10T12:00:00Z', '2031-03-05T12:00:00Z'), ('T2', '2031-03-12T12:00:00Z', '2031-03-20T12:00:00Z')) x(b, s, k)`);
    const sonra = (await o.db.query(kq, [o.K.cg!, '2031-03'])).rows[0];
    expect([Number(sonra.payda) - Number(once.payda), Number(sonra.pay) - Number(once.pay)]).toEqual([2, 1]);
  });
});

describe('YG-1123: Alan Sözlüğü – şema eşlemesi', () => {
  it('sözlükteki her varlığın karşılığı kayıtlıdır; eşlenen tablolar şemada vardır; genel form kodları tanımlıdır; karşılanmayan sayısı artmaz', async () => {
    const { readFileSync } = await import('node:fs'); const { GENEL_FORMLAR } = await import('../src/genel_form.js');
    const kok = new URL('../../../veri/', import.meta.url);
    const sozluk = new Set((JSON.parse(readFileSync(new URL('sablon/alan_sozlugu.json', kok), 'utf-8')) as { varlik: string }[]).map((x) => x.varlik));
    const e = readFileSync(new URL('sozluk_sema_eslemesi.tsv', kok), 'utf-8').trim().split(/\r?\n/).slice(1).map((l) => { const [varlik, teknik, karsilik, tablo, not] = l.split('\t'); return { varlik, teknik, karsilik, tablo, not }; });
    expect(new Set(e.map((x) => x.varlik))).toEqual(sozluk);
    const tablolar = new Set((await o.sup.query(`SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`)).rows.map((r) => r.relname));
    for (const x of e) {
      if (x.karsilik === 'Aynı adlı tablo') expect(x.tablo, x.varlik).toBe(x.teknik);
      if (x.tablo) expect(tablolar.has(x.tablo), `${x.varlik} → ${x.tablo}`).toBe(true);
      if (x.karsilik === 'Genel form kaydı') expect(GENEL_FORMLAR, x.varlik).toContain(x.not);
    }
    // 02.12.2026: tüm sözlük varlıklarının karşılığı var (0553–0555 ile kalan kayıt türleri sözlükten üretildi).
    expect(e.filter((x) => x.karsilik === 'Karşılanmadı').map((x) => x.varlik)).toEqual([]);
    for (const x of e) expect(['Aynı adlı tablo', 'Farklı adlı tablo', 'Başka kayıtta alan olarak', 'Genel form kaydı', 'Üretilen rapor', 'Kullanım dışı form'], x.varlik).toContain(x.karsilik);
  });
});

describe('YG-628, YG-1397: rol kılavuzu ve hızlı başvuru kartı', () => {
  it('onaylı ekran verisi tam; kullanıcı kendi rolünün kartını alır; içerik yöneticisi tüm ekranları seçebilir; ekranı olmayan rol bildirilir', async () => {
    const { ekranYardimlari } = await import('../src/yardim.js');
    const e = ekranYardimlari(); expect(e.length).toBe(28); // EKS11-K2 (CEO 21.12.2026): R01 sonrası her rolün tek kartı vardır
    { const say = new Map<string, number>(); for (const x of e) for (const r of x.roller) say.set(r, (say.get(r) ?? 0) + 1); expect([...say].filter(([r, n]) => n > 1 && !['Müşteri Portal Kullanıcısı', 'Sigorta Şirketi Kullanıcısı'].includes(r))).toEqual([]); }
    const roller = new Set((await o.sup.query(`SELECT rol_adi FROM rol`)).rows.map((r) => r.rol_adi));
    for (const x of e) {
      for (const r of x.roller) expect(roller.has(r), `${x.ekran} → ${r}`).toBe(true);
      expect(x.sekmeler.length, x.ekran).toBeGreaterThan(0);
      for (const s of x.sekmeler) { expect(s.ad, `${x.ekran} ${s.kod}`).toBeTruthy(); expect(s.aciklama, `${x.ekran} ${s.kod}`).toMatch(/^Bu sayfada/); }
    }
    const ts = (await o.ist('GET', '/api/yardim/rol-karti', await o.gir('ts'))).json();
    expect(ts.kartlar.map((k: { ekran: string }) => k.ekran)).toEqual(['A22']); expect(ts.ekranlar).toEqual([]); // EKS11-K2: Muhasebe ve Finans Uzmanının tek kartı
    expect(Object.keys(ts.kartlar[0].dugmeler).length).toBeGreaterThan(0);
    const cg = (await o.ist('GET', '/api/yardim/rol-karti', await o.gir('cg'))).json();
    expect(cg.kartlar).toEqual([]); expect(cg.rolsuz).toContain('CEO');
    const bim = await o.gir('bim');
    expect((await o.ist('GET', '/api/yardim/rol-karti', bim)).json().ekranlar.length).toBe(28);
    expect((await o.ist('GET', '/api/yardim/rol-karti?ekran=A36', bim)).json().kartlar[0].ad).toBe('Paydaş Yönetimi Uzmanı');
  });
});

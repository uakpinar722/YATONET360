import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// K2 paketi (29.12.2026): İZL-5/YNT-2 Onarım Yöntem Raporu görevi ve öz onay; diğer maddeler aşağıdaki bloklarda.
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', tm: 'Teknik Müdür', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k2_paket', KADRO); });
afterAll(async () => { await o.kapat(); });

const ekip = async (id: string, l: [string, string][] = [['ds', 'Dosya Sorumlusu'], ['tu', 'Teknik Uzman'], ['tm', 'Teknik Müdür']]) => {
  for (const [kim, rol] of l) await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1, $2, $3, $4)`, [id, o.K[kim], rol, o.K.opm]); // atama akışı dosya_ekibi testlerinde
};
const rapor = async (id: string, kim = 'tu') => ({ kapsam: 'Laminasyon onarımı', malzeme: 'Reçine', sira: '1. Zımpara 2. Laminasyon', veriFoyleri: [{ malzeme: 'Reçine', bolge: 'Kıç', belge: await o.belge(id, kim, `Föy ${Math.random()}`) }] });

describe('İZL-5, YNT-2: Onarım Yöntem Raporu', () => {
  it('yöntem engelli taslakta Teknik Uzmana Hazırla görevi açılır, rapor gönderilince kapanır; onayda taslak yeniden denenir, kalan engel karta yazılır', async () => {
    const d = await o.dosyaAc(); await ekip(d.kimlik);
    await o.sup.query(`UPDATE dosya SET yontem_raporu_gerekli = true WHERE kimlik = $1`, [d.kimlik]); // YNT-3: Teknik Müdür kutuyu işaretledi
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-K2${Date.now()}`, `K2 Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'Marmaris','Kompozit onarım',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON-K2`, d.kimlik, f, o.K.tm])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, ozet, durum, nesne_turu, nesne_kimligi, sahip_kullanici_ref) VALUES ('Onarım İş Emrini Kontrol Et', 'islem', 'K2', 'ON hazırlandı. Kendiliğinden onaya gönderilemedi: Bu iş için Teknik Müdürün onayladığı Onarım Yöntem Raporu gereklidir. Eksiği giderip Kontrol Ettim, Onaya Gönder deyiniz.', 'Bekliyor', 'İş Emri', $1, $2)`, [e, o.K.tm]);
    const c = await o.db.connect();
    try { const { izl5Esitle } = await import('../src/yontem_raporu.js'); expect(await izl5Esitle(c)).toBe(1); expect(await izl5Esitle(c)).toBe(0); } finally { c.release(); }
    const hz = await o.kart('Onarım Yöntem Raporunu Hazırla', d.kimlik);
    expect(hz).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.tu }); expect(hz.ozet).toContain('Teknik Uzmanı hazırlar, Teknik Müdür onaylar');
    // ZOR-1: eksik alanlar adıyla döner
    const u = `/api/dosya/${d.kimlik}/yontem-raporu`; const tu = await o.gir('tu');
    const bos = await o.ist('POST', u, tu, { kapsam: 'K' }); expect(bos.statusCode).toBe(400); expect(bos.json().eksik).toEqual(['Uygulama Sırası', 'Malzeme Tablosu']);
    const r = await o.ist('POST', u, tu, await rapor(d.kimlik)); expect(r.statusCode, r.body).toBe(200);
    expect((await o.kart('Onarım Yöntem Raporunu Hazırla', d.kimlik)).durum).toBe('Tamamlandı');
    await o.karar((await o.kart('Onarım Yöntem Raporu', r.json().kimlik)).kimlik, 'tm', 'Onayla');
    // Taslak teklifsiz olduğu için onaya gidemez; kontrol kartı yöntem engeli yerine kalan engeli söyler (çıkmaz yok).
    const kk = await o.kart('Onarım İş Emrini Kontrol Et', e);
    expect(kk.durum).toBe('Bekliyor'); expect(kk.ozet).toContain('Onarım Yöntem Raporu onaylandı; kalan engel:'); expect(kk.ozet).not.toContain('Raporu gereklidir');
  });

  it('YNT-3: kutu işaretlenmemiş dosyada Hazırla görevi açılmaz; kalan eski görev Gerekmez (YNT-3) notuyla kapanır', async () => {
    const d = await o.dosyaAc(); await ekip(d.kimlik);
    const { yontemHazirlaKartiAc, ynt3BosKartlariKapat } = await import('../src/yontem_raporu.js');
    expect(await yontemHazirlaKartiAc(o.db, d.kimlik)).toBe(false);
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, ozet, durum, nesne_turu, nesne_kimligi, sahip_kullanici_ref) VALUES ('Onarım Yöntem Raporunu Hazırla', 'gorev', 'YNT3', 'Eski görev', 'Bekliyor', 'Dosya', $1, $2)`, [d.kimlik, o.K.tu]);
    expect(await ynt3BosKartlariKapat(o.db)).toBeGreaterThanOrEqual(1);
    const k = await o.kart('Onarım Yöntem Raporunu Hazırla', d.kimlik);
    expect(k.durum).toBe('Tamamlandı'); expect(k.ozet.startsWith('Gerekmez (YNT-3)')).toBe(true);
    expect(await ynt3BosKartlariKapat(o.db)).toBe(0);
  });

  it('öz onay: hazırlayan Teknik Müdürü de taşıyorsa diğer Teknik Müdür onaylar; tek sahibi kendisiyse kart üst makama çıkar', async () => {
    const tmRol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Teknik Müdür'`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1, $2)`, [o.K.tu, tmRol]);
    try {
      const d1 = await o.dosyaAc(); await ekip(d1.kimlik);
      const r1 = await o.ist('POST', `/api/dosya/${d1.kimlik}/yontem-raporu`, await o.gir('tu'), await rapor(d1.kimlik)); expect(r1.statusCode, r1.body).toBe(200);
      const k1 = await o.kart('Onarım Yöntem Raporu', r1.json().kimlik); expect(k1.zincir).toEqual([tmRol]);
      expect((await o.karar(k1.kimlik, 'tm', 'Onayla')).statusCode).toBe(200);
      // tm'nin Teknik Müdür ataması sona erdi: tek sahibi hazırlayan; makam bağlı Direktöre çıkar.
      await o.sup.query(`UPDATE rol_atamasi SET baslangic_tarihi = current_date - 2, bitis_tarihi = current_date - 1 WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.tm, tmRol]);
      const d2 = await o.dosyaAc(); await ekip(d2.kimlik, [['ds', 'Dosya Sorumlusu'], ['tu', 'Teknik Uzman']]);
      const r2 = await o.ist('POST', `/api/dosya/${d2.kimlik}/yontem-raporu`, await o.gir('tu'), await rapor(d2.kimlik)); expect(r2.statusCode, r2.body).toBe(200);
      const k2 = await o.kart('Onarım Yöntem Raporu', r2.json().kimlik); expect(k2.zincir).toHaveLength(1); expect(k2.zincir[0]).not.toBe(tmRol);
      await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1, $2)`, [o.K.gmy, k2.zincir[0]]);
      expect((await o.karar(k2.kimlik, 'gmy', 'Onayla')).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT durum FROM yontem_raporu WHERE kimlik = $1`, [r2.json().kimlik])).rows[0].durum).toBe('Onaylı');
    } finally { await o.sup.query(`UPDATE rol_atamasi SET bitis_tarihi = NULL WHERE kullanici_ref = $1`, [o.K.tm]); }
  });
});

describe('İZL-8: teklif onayından sonra kapsam cetveli revize edilmez; ret ve iade cetvele işlenir', () => {
  const SATIR = [{ aciklama: 'Laminasyon', nitelik: 'Onarım', bedel: 'İşçilik', miktar: 2, birim: 'saat', olcut: 'Kabarma yok' }];
  it('Reddet → Yerine Geçti, İade → Taslak, Yeniden Gönder → Onayda; karar sonrası 409 ve kurulum eşitlemesi', async () => {
    const d = await o.dosyaAc(); await ekip(d.kimlik); const tu = await o.gir('tu'); const u = `/api/dosya/${d.kimlik}/cetvel`;
    const durum = async (k: string) => (await o.sup.query(`SELECT durum FROM kapsam_cetveli WHERE kimlik = $1`, [k])).rows[0].durum;
    const c1 = await o.ist('POST', u, tu, { satirlar: SATIR }); expect(c1.statusCode, c1.body).toBe(200);
    expect((await o.karar((await o.kart('Kapsam Cetveli', c1.json().kimlik)).kimlik, 'tm', 'Reddet', 'Kapsam eksik')).statusCode).toBe(200);
    expect(await durum(c1.json().kimlik)).toBe('Yerine Geçti');
    const c2 = await o.ist('POST', u, tu, { satirlar: SATIR }); expect(c2.statusCode, c2.body).toBe(200);
    const k2 = (await o.kart('Kapsam Cetveli', c2.json().kimlik)).kimlik;
    expect((await o.karar(k2, 'tm', 'Gerekçeyle İade Et', 'Miktar düzeltilecek')).statusCode).toBe(200);
    expect(await durum(c2.json().kimlik)).toBe('Taslak');
    expect((await o.karar(k2, 'tu', 'Yeniden Gönder')).statusCode).toBe(200);
    expect(await durum(c2.json().kimlik)).toBe('Onayda');
    expect((await o.karar(k2, 'tm', 'Onayla')).statusCode).toBe(200);
    expect(await durum(c2.json().kimlik)).toBe('Onaylı');
    // Karar öncesi revize serbest (DMO-10); onaylı ana teklif olunca 409 ve yönlendirme.
    const c3 = await o.ist('POST', u, tu, { satirlar: SATIR }); expect(c3.statusCode, c3.body).toBe(200);
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, karar, karar_zamani, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref, sigorta_karar_son, gonderim_zamani, gecerlilik_bitis_tarihi, bildirilen_sure_gun) VALUES ($1,$2,'Sigorta Şirketi',20,'Karar','Tam Onay',now() - interval '1 hour',150,180,150,$3,now() + interval '5 days',now() - interval '2 hours',current_date + 30,10)`, [`${d.dosyaNo}-TK01`, d.kimlik, o.K.ds]);
    // F6a-K2: kilit yalnız onaylı keşif paketli dosyada; paketsiz dosyada elle cetvel açık kalır.
    const pf = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-I8${Date.now()}`, `İZL8 Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/teklifler`, tu)).json().cetvelKilidi).toBeNull();
    const pe = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'KN',$2,$3,'M','Keşif','Tamamlandı',$4) RETURNING kimlik`, [`${d.dosyaNo}-KN-I8`, d.kimlik, pf, o.K.tm])).rows[0].kimlik;
    const pr = (await o.sup.query(`INSERT INTO firma_teknik_raporu (rapor_no, dosya_ref, is_emri_ref, kurulus_ref, inceleme_tarihi, bulgular, onerilen_islemler, tahmini_sure_gun, firma_degerlendirmesi, giren_ref) VALUES ($1,$2,$3,$4,current_date,'B','Ö',3,'D',$5) RETURNING kimlik`, [`${d.dosyaNo}-FR-I8`, d.kimlik, pe, pf, o.K.ds])).rows[0].kimlik;
    const pt = (await o.sup.query(`INSERT INTO firma_fiyat_teklifi (teklif_no, dosya_ref, kurulus_ref, gecerlilik, giren_ref) VALUES ($1,$2,$3,current_date + 30,$4) RETURNING kimlik`, [`${d.dosyaNo}-FT-I8`, d.kimlik, pf, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kesif_paketi (dosya_ref, is_emri_ref, kurulus_ref, surum, durum, firma_raporu_ref, cetvel_ref, firma_teklifi_ref, giren_ref) VALUES ($1,$2,$3,1,'Onaylandı',$4,$5,$6,$7)`, [d.kimlik, pe, pf, pr, c2.json().kimlik, pt, o.K.ds]);
    const red = await o.ist('POST', u, tu, { satirlar: SATIR }); expect(red.statusCode).toBe(409); expect(red.json().hata).toContain('ek keşif');
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/teklifler`, tu)).json().cetvelKilidi).toContain('Ek Keşif İş Emri Ver');
    // Karardan sonra açılmış gibi bekleyen revizyon (c3) kurulumda Yerine Geçti olur, kartı kapanır; ikinci çalıştırmada 0.
    await o.sup.query(`UPDATE kapsam_cetveli SET olusturma_zamani = now() WHERE kimlik = $1`, [c3.json().kimlik]);
    const c = await o.db.connect();
    try { const { izl8CetvelEsitle } = await import('../src/teklif.js'); const r = await izl8CetvelEsitle(c); expect(r.kararSonrasi).toBeGreaterThanOrEqual(1); expect(await durum(c3.json().kimlik)).toBe('Yerine Geçti'); expect((await o.kart('Kapsam Cetveli', c3.json().kimlik)).durum).toBe('Yerine Geçti'); expect((await izl8CetvelEsitle(c)).kararSonrasi).toBe(0); } finally { c.release(); }
  });
});

describe('SDL-2 (0169 hatası): paketli dosyada elle kapsam cetveli sürümü açılmaz', () => {
  it('paket kontroldeyken ve onaylı paketin kararı yokken 409; yönlendirme paket ekranına', async () => {
    const d = await o.dosyaAc(); await ekip(d.kimlik); const tu = await o.gir('tu'); const u = `/api/dosya/${d.kimlik}/cetvel`;
    const SATIR = [{ aciklama: 'Laminasyon', nitelik: 'Onarım', bedel: 'İşçilik', miktar: 2, birim: 'saat', olcut: 'Kabarma yok' }];
    const c1 = await o.ist('POST', u, tu, { satirlar: SATIR }); expect(c1.statusCode, c1.body).toBe(200);
    const pf = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-SD${Date.now()}`, `SDL Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const pe = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'KN',$2,$3,'M','Keşif','Aktif',$4) RETURNING kimlik`, [`${d.dosyaNo}-KN-SD`, d.kimlik, pf, o.K.tm])).rows[0].kimlik;
    const pr = (await o.sup.query(`INSERT INTO firma_teknik_raporu (rapor_no, dosya_ref, is_emri_ref, kurulus_ref, inceleme_tarihi, bulgular, onerilen_islemler, tahmini_sure_gun, firma_degerlendirmesi, giren_ref) VALUES ($1,$2,$3,$4,current_date,'B','Ö',3,'D',$5) RETURNING kimlik`, [`${d.dosyaNo}-FR-SD`, d.kimlik, pe, pf, o.K.ds])).rows[0].kimlik;
    const pt = (await o.sup.query(`INSERT INTO firma_fiyat_teklifi (teklif_no, dosya_ref, kurulus_ref, gecerlilik, giren_ref) VALUES ($1,$2,$3,current_date + 30,$4) RETURNING kimlik`, [`${d.dosyaNo}-FT-SD`, d.kimlik, pf, o.K.ds])).rows[0].kimlik;
    const p = (await o.sup.query(`INSERT INTO kesif_paketi (dosya_ref, is_emri_ref, kurulus_ref, surum, durum, firma_raporu_ref, cetvel_ref, firma_teklifi_ref, giren_ref) VALUES ($1,$2,$3,1,'Kontrolde',$4,$5,$6,$7) RETURNING kimlik`, [d.kimlik, pe, pf, pr, c1.json().kimlik, pt, o.K.ds])).rows[0].kimlik;
    const r1 = await o.ist('POST', u, tu, { satirlar: SATIR }); expect(r1.statusCode).toBe(409); expect(r1.json().hata).toContain('Keşif Paketi bölümünde');
    await o.sup.query(`UPDATE kesif_paketi SET durum = 'Onaylandı' WHERE kimlik = $1`, [p]);
    const r2 = await o.ist('POST', u, tu, { satirlar: SATIR }); expect(r2.statusCode).toBe(409); expect(r2.json().hata).toContain('Firmadan Revize Teklif İste');
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/teklifler`, tu)).json().cetvelKilidi).toContain('Firmadan Revize Teklif İste');
  });
});

describe('HKD-1, HKD-2: firma hakediş ekranı; ara hakediş doğrulanmış ilerleme ve yarı tavanla sınırlı, nihai kalanın tamamı', () => {
  let firmaCerez = ''; let firmaKurulus = ''; // SDL-K13 testi aynı firma oturumunu kullanır (TOTP yeniden kurulmaz)
  it('ilerleme tavanı; yarı tavana avans ve Ek İş sayılır; nihai kalan tutarı öder, sonra form kapanır', async () => {
    const { ana } = await import('./yardimci.js'); const { COOKIE_ADI } = await import('../src/ayarlar.js'); const { totpKodu, suankiAdim } = await import('../src/kripto.js');
    const d = await o.dosyaAc(); await ekip(d.kimlik);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-HK${Date.now()}`, `HK Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'firma@deneme.yatonet.local'`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [f, fk]);
    const c0 = ana.ckr(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: 'firma@deneme.yatonet.local', parola: 'Sinama-Parolasi-2026!' } }));
    const q = await o.ist('GET', '/api/kimlik/kurulum', c0); const fc = ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c0, { kod: totpKodu(q.json().gizli, suankiAdim()) })); firmaCerez = fc; firmaKurulus = f;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, statu, hazirlayan_ref, baslangic_tarihi) VALUES ($1,'ON',$2,$3,'Y','K',10000,'Aktif',$4,current_date - 40) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.tm])).rows[0].kimlik as string;
    await o.sup.query(`INSERT INTO is_emri_kalemi (is_emri_ref, aciklama, miktar, birim) VALUES ($1, 'Laminasyon', 10, 'm²')`, [e]);
    const kanit = async () => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=K${Math.random()}.pdf&tur=${encodeURIComponent('İş Emri Kanıtı')}&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${e}&kaynak=Elden&dosya=k.pdf`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: fc }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };
    const u = `/api/firma-portal/is-emri/${e}/hakedis`; const durum = async () => (await o.ist('GET', `/api/firma-portal/is-emri/${e}`, fc)).json().hakedisDurumu;
    // ZOR-1: eksik alanlar adıyla
    expect((await o.ist('POST', u, fc, {})).json().eksik).toEqual(['Hakediş Kanıtı', 'Ara Hakediş Brüt (EUR)']);
    // 1. İlerleme tavanı: doğrulanmış ilerleme yoksa ara hakediş verilemez; %30'da en çok 3.000,00 EUR.
    const r0 = await o.ist('POST', u, fc, { brut: 1000, belge: await kanit() }); expect(r0.statusCode).toBe(409); expect(r0.json().hata).toContain('İlerleme %0 (Firma Beyanı'); expect(r0.json().hata).toContain('Şu an ara hakediş verilemez');
    await o.sup.query(`UPDATE is_emri_kalemi SET gerceklesen_miktar = 3 WHERE is_emri_ref = $1`, [e]);
    expect(await durum()).toMatchObject({ bedel: 10000, onceki: 0, kalan: 10000, ilerleme: 30, araEnCok: 3000, nihai: false });
    const r1 = await o.ist('POST', u, fc, { brut: 3500, belge: await kanit() }); expect(r1.statusCode).toBe(409); expect(r1.json().hata).toContain('En çok 3.000,00 EUR ara hakediş verebilirsiniz');
    const r2 = await o.ist('POST', u, fc, { brut: 3000, belge: await kanit() }); expect(r2.statusCode, r2.body).toBe(200); expect(r2.json().tur).toBe('Ara Hakediş');
    // 2. Yarı tavan: olası toplam = 10.000 + Ek İş 4.000; yarısı 7.000; ödenen ara 3.000 ve avans 1.000 düşülür → en çok 3.000,00 EUR (ilerleme %100 olsa da).
    await o.sup.query(`UPDATE is_emri_kalemi SET gerceklesen_miktar = 10 WHERE is_emri_ref = $1`, [e]);
    await o.sup.query(`INSERT INTO firma_malzeme_avansi (is_emri_ref, dosya_ref, kurulus_ref, tutar_eur, gerekce, durum, hazirlayan_ref) VALUES ($1,$2,$3,1000,'Malzeme','Ödendi',$4)`, [e, d.kimlik, f, o.K.ds]);
    expect((await durum()).araEnCok).toBe(1000); // Ek İş yokken: 5.000 − 3.000 − 1.000
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, ana_is_emri_ref, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, statu, hazirlayan_ref) VALUES ($1,'EK',$2,$3,$4,'Y','Ek',4000,'Aktif',$5)`, [`${d.dosyaNo}-EK01`, e, d.kimlik, f, o.K.tm]);
    expect(await durum()).toMatchObject({ olasiToplam: 14000, yarim: 7000, avans: 1000, araEnCok: 3000 });
    const r3 = await o.ist('POST', u, fc, { brut: 3000.01, belge: await kanit() }); expect(r3.statusCode).toBe(409); expect(r3.json().hata).toContain('yarısını (7.000,00 EUR)'); expect(r3.json().hata).toContain('En çok 3.000,00 EUR');
    // 3. Nihai: iş tamamlanınca brüt kalanın tamamı (7.000,00), firmanın yazdığı tutar yok sayılır; sonra hakediş formu kapanır.
    await o.sup.query(`UPDATE is_emri SET statu = 'Tamamlandı' WHERE kimlik = $1`, [e]);
    expect(await durum()).toMatchObject({ nihai: true, kalan: 7000, araEnCok: 0 });
    const nh = await o.ist('POST', u, fc, { brut: 1, belge: await kanit() }); expect(nh.statusCode, nh.body).toBe(200); expect(nh.json().tur).toBe('Nihai Hakediş');
    expect(Number((await o.sup.query(`SELECT bu_donem_brut FROM hakedis WHERE kimlik = $1`, [nh.json().kimlik])).rows[0].bu_donem_brut)).toBe(7000);
    expect(await durum()).toMatchObject({ nihaiVerildi: true, kalan: 0 });
    expect((await o.ist('POST', u, fc, { belge: await kanit() })).json().hata).toContain('nihai hakedişi verilmiştir');
    // LGM doğrulama ekranı: doğrulama bekleyen hakedişte ilerleme, yarı tavan ve kalan
    const m = (await o.ist('GET', `/api/dosya/${d.kimlik}/mali`, await o.gir('ds'))).json();
    expect(m.hakedisler.find((h: { kimlik: string }) => h.kimlik === r2.json().kimlik).limit).toMatchObject({ yarim: 7000, nihai: true });
  });
  it('SDL-K13: ayrı ilerleme doğrulaması yok; ara hakediş firma beyanıyla girilir, hakediş doğrulanırken ilerleme birlikte doğrulanır; doğrulanan ilerleme karşılamıyorsa doğrulanmaz', async () => {
    const { ana } = await import('./yardimci.js'); const { COOKIE_ADI } = await import('../src/ayarlar.js');
    const { ilerlemeGorunumu } = await import('../src/ilerleme_hesap.js');
    const d = await o.dosyaAc(); await ekip(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const f = firmaKurulus;
    const fc = firmaCerez;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, statu, hazirlayan_ref, baslangic_tarihi) VALUES ($1,'ON',$2,$3,'Y','K',10000,'Aktif',$4,current_date - 40) RETURNING kimlik`, [`${d.dosyaNo}-K13`, d.kimlik, f, o.K.tm])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_emri_kalemi (is_emri_ref, aciklama, miktar, birim) VALUES ($1, 'Laminasyon', 10, 'm²')`, [e]);
    const kanit = async () => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=K${Math.random()}.pdf&tur=${encodeURIComponent('İş Emri Kanıtı')}&bagTuru=${encodeURIComponent('İş Emri')}&bagKimligi=${e}&kaynak=Elden&dosya=k.pdf`, headers: { ...ana.H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: fc }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };
    // Firma 4 m² ilerleme beyan eder: ekranda Firma Beyanı %40; ayrı doğrulama ucu kapalı.
    const il = await o.ist('POST', `/api/firma-portal/is-emri/${e}/ilerleme`, fc, { kalem: 'Laminasyon', miktar: 4, belge: await kanit() }); expect(il.statusCode, il.body).toBe(200);
    expect(await ilerlemeGorunumu(o.db, { isEmri: e })).toEqual({ yuzde: 40, dogrulanmis: 0, durum: 'Firma Beyanı' });
    expect((await o.ist('POST', `/api/is-emri/${e}/ilerleme/${il.json().kimlik}/dogrula`, await o.gir('tu'))).statusCode).toBe(409);
    // Ara hakediş beyan tavanıyla (en çok 4.000) girilir; doğrulamayla ilerleme de doğrulanır.
    const h1 = await o.ist('POST', `/api/firma-portal/is-emri/${e}/hakedis`, fc, { brut: 4000, belge: await kanit() }); expect(h1.statusCode, h1.body).toBe(200);
    const dg = await o.ist('POST', `/api/hakedis/${h1.json().kimlik}/dogrula`, await o.gir('ds'), { karar: 'Doğrula' }); expect(dg.statusCode, dg.body).toBe(200);
    expect(await ilerlemeGorunumu(o.db, { isEmri: e })).toEqual({ yuzde: 40, dogrulanmis: 40, durum: 'Doğrulandı' });
    expect((await o.sup.query(`SELECT dogrulandi, dogrulayan_ref FROM is_emri_ilerleme WHERE kimlik = $1`, [il.json().kimlik])).rows[0]).toEqual({ dogrulandi: true, dogrulayan_ref: o.K.ds });
    // Beyan iade edilirse doğrulanan ilerleme hakedişi karşılamaz; hakediş doğrulanmaz (HKD-2 korunur).
    await o.sup.query(`UPDATE hakedis SET statu = 'Ödendi' WHERE kimlik = $1`, [h1.json().kimlik]);
    const il2 = await o.ist('POST', `/api/firma-portal/is-emri/${e}/ilerleme`, fc, { kalem: 'Laminasyon', miktar: 1, belge: await kanit() }); expect(il2.statusCode, il2.body).toBe(200);
    await o.sup.query(`UPDATE hakedis SET olusturma_zamani = now() - interval '40 days' WHERE kimlik = $1`, [h1.json().kimlik]);
    const h2 = await o.ist('POST', `/api/firma-portal/is-emri/${e}/hakedis`, fc, { brut: 1000, belge: await kanit() }); expect(h2.statusCode, h2.body).toBe(200);
    await o.sup.query(`UPDATE is_emri_ilerleme SET iade_zamani = now(), iade_gerekcesi = 'Deneme' WHERE kimlik = $1`, [il2.json().kimlik]);
    const dg2 = await o.ist('POST', `/api/hakedis/${h2.json().kimlik}/dogrula`, await o.gir('ds'), { karar: 'Doğrula' });
    expect(dg2.statusCode).toBe(409); expect(dg2.json().hata).toContain('karşılamıyor');
    expect((await o.sup.query(`SELECT statu FROM hakedis WHERE kimlik = $1`, [h2.json().kimlik])).rows[0].statu).toBe('Doğrulama Bekliyor');
  });
});

describe('ZOR-1: teknik kabul engeli gerekliliği adıyla söyler ve Kalite Planına götürür', () => {
  it('kanıta bağlanmamış gereklilik adı iletide; yön düğmesi Kalite Planı bölümü', async () => {
    const d = await o.dosyaAc();
    const p = (await o.sup.query(`INSERT INTO kalite_plani (dosya_ref, surum, kabul_sinifi, ozet, durum, hazirlayan_ref) VALUES ($1, 1, 'A', 'Plan', 'Onaylı', $2) RETURNING kimlik`, [d.kimlik, o.K.tu])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO gereklilik_satiri (plan_ref, gereklilik, dogrulama) VALUES ($1, 'Laminasyon kalınlığı 6 mm', 'Ölçüm')`, [p]);
    const { kabulEngeli, kabulEngeliYonu } = await import('../src/kalite.js');
    const h = await kabulEngeli(o.db, { kimlik: '00000000-0000-0000-0000-000000000000', dosya_ref: d.kimlik }, 'Kabul');
    expect(h).toContain('Laminasyon kalınlığı 6 mm'); expect(kabulEngeliYonu(h!)).toEqual({ islem: 'Kalite Planına Git', hedef: 'bolum-kalite-planı' });
  });
});

describe('BGN-2: Bugün eksiksizliği', () => {
  it('kişiye verilen kart vekilin Bugün ekranında Vekâleten görünür ve vekil kapatabilir', async () => {
    const { kartAc } = await import('../src/is_motoru.js');
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Teknik servis' WHERE kimlik = $1`, [d.kimlik]); // K32: genel Bugün davranışı; hasar dosyası kart izin listesi (HASAR_IZINLI) bu denemenin kart türünü süzerdi
    const id = await kartAc(o.db, { tur: 'BGN2 Deneme', kategori: 'gorev', baslik: 'BGN2 Kişisel Görev', sahipKullanici: o.K.tm, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    const bul = async (k: string) => ((await o.ist('GET', '/api/bugun', await o.gir(k))).json().gorev as { kimlik: string; vekaleten?: boolean }[]).find((x) => x.kimlik === id);
    expect(await bul('gmy')).toBeUndefined();
    await o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref) SELECT 'VKL-2026-99201', $1, $2, kimlik, 'İzin', 'Açık işler', current_date, current_date + 3, $1 FROM rol WHERE rol_adi = 'Teknik Müdür'`, [o.K.tm, o.K.gmy]);
    expect(await bul('gmy')).toMatchObject({ vekaleten: true });
    expect((await bul('tm'))?.vekaleten).toBe(false);
    expect((await o.karar(id, 'gmy', 'Tamamlandı')).statusCode).toBe(200);
    await o.sup.query(`UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE kimlik = 'VKL-2026-99201'`);
  });

  it('formlar yapılabilir olunca istenir; Bekleyen Formlar dosya başına tek satır; erken kışlık görevi açılmaz', async () => {
    const { zorunluFormlar } = await import('../src/zorunlu_form.js'); const { formBekleyenleri } = await import('../src/dosya.js');
    const d = await o.dosyaAc(); await ekip(d.kimlik);
    await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Uygulama' WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref, gonderim_zamani) VALUES ($1,$2,'Yat Sahibi',20,'Gönderildi',1,1,1,$3,now())`, [`${d.dosyaNo}-TK01`, d.kimlik, o.K.ds]);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-BG${Date.now()}`, `BG Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'Y','K','Kabul Bekliyor',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.tm])).rows[0].kimlik;
    const kodlar = async () => (await zorunluFormlar(o.db, d.kimlik)).map((x) => x.kod);
    expect(await kodlar()).not.toContain('RP-RAP-001'); expect(await kodlar()).not.toContain('FR-KLT-009');
    await o.sup.query(`UPDATE is_emri SET statu = 'Aktif' WHERE kimlik = $1`, [e]);
    expect(await kodlar()).toContain('RP-RAP-001'); expect(await kodlar()).not.toContain('FR-KLT-009');
    await o.sup.query(`UPDATE is_emri SET statu = 'Tamamlandı' WHERE kimlik = $1`, [e]);
    expect(await kodlar()).toContain('FR-KLT-009');
    const tu = (await formBekleyenleri(o.db, o.K.tu!)).filter((x) => x.dosya === d.kimlik);
    expect(tu).toHaveLength(1); expect(tu[0]!.formlar).toContain('Kabul Kaydı'); expect(tu[0]!.adet).toBe(tu[0]!.formlar.length);
    expect((await o.ist('GET', '/api/bugun/form-bekleyenler', await o.gir('tu'))).json().some((x: { dosya: string }) => x.dosya === d.kimlik)).toBe(true);
    // Kışlık: SDL-K9 (CEO 31.12.2026) ile kart hiçbir aşamada açılmaz; sorumlu dosya sayfasında seçilir.
    const { kislikIsle } = await import('../src/kislik.js');
    const d2 = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Keşif', dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d2.kimlik, o.K.ds]);
    await kislikIsle(o.db, new Date('2026-12-10T09:00:00Z')); expect(await o.kart('Kışlık Hazırlık Sorumlusu', d2.kimlik)).toBeUndefined();
    await o.sup.query(`UPDATE dosya SET asama = 'Uygulama' WHERE kimlik = $1`, [d2.kimlik]);
    await kislikIsle(o.db, new Date('2026-12-10T09:00:00Z')); expect(await o.kart('Kışlık Hazırlık Sorumlusu', d2.kimlik)).toBeUndefined();
  });
});

describe('İZL-4: ana veri değişikliği yalnız önceden açılmış açık teklif veya iş emrini etkiliyorsa kart açar', () => {
  it('aktörsüz (kurulum) değişiklik, etkisiz alan, keşif aşaması ve değişiklikten sonra açılan teklif kart açmaz; kurulum etkisiz kartı kapatır', async () => {
    const { anaVeriEtkiIsle, izl4Esitle } = await import('../src/ana_veri_etki.js');
    const say = async (d: string) => Number((await o.sup.query(`SELECT count(*) n FROM is_karti WHERE tur = 'Ana Veri Değişikliği Etkisi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d])).rows[0].n);
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Keşif', dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const yat = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    const teklif = (no: string) => o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',20,'Taslak',1,1,1,$3)`, [`${d.dosyaNo}-${no}`, d.kimlik, o.K.ds]);
    const degistir = (alan: string, deger: string, aktor = true) => o.sup.query(`${aktor ? `/*aktor=${o.K.ds}*/ ` : ''}UPDATE yat SET ${alan} = $2 WHERE kimlik = $1`, [yat, deger]);
    // Keşif aşamasında yat bilgisinin tamamlanması olağan akıştır.
    await teklif('TA'); await degistir('bayrak', 'Malta'); await anaVeriEtkiIsle(o.db); expect(await say(d.kimlik)).toBe(0);
    await o.sup.query(`UPDATE dosya SET asama = 'Teklif' WHERE kimlik = $1`, [d.kimlik]);
    await degistir('bayrak', 'Türk', false); await anaVeriEtkiIsle(o.db); expect(await say(d.kimlik)).toBe(0); // kurulum / sistem
    await degistir('gecici_kayit', 'false'); await anaVeriEtkiIsle(o.db); expect(await say(d.kimlik)).toBe(0); // etkisiz alan
    await degistir('bayrak', 'Malta'); await anaVeriEtkiIsle(o.db); expect(await say(d.kimlik)).toBe(1); // önceden açılmış teklif etkilenir
    // Teklif değişiklikten sonra açıldıysa etkilenmez.
    const d2 = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Teklif', dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d2.kimlik, o.K.ds]);
    const yat2 = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d2.kimlik])).rows[0].yat_ref;
    await o.sup.query(`/*aktor=${o.K.ds}*/ UPDATE yat SET bayrak = 'Malta' WHERE kimlik = $1`, [yat2]);
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',20,'Taslak',1,1,1,$3)`, [`${d2.dosyaNo}-TA`, d2.kimlik, o.K.ds]);
    await anaVeriEtkiIsle(o.db); expect(await say(d2.kimlik)).toBe(0);
    // Kurulum: dayanaksız eski kart kapanır, geçerli kart kalır.
    const { kartAc } = await import('../src/is_motoru.js');
    await kartAc(o.db, { tur: 'Ana Veri Değişikliği Etkisi', kategori: 'gorev', baslik: `${d2.dosyaNo} · Yat Kaydı Değişti`, sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: d2.kimlik });
    const c = await o.db.connect();
    try { const r = await izl4Esitle(c); expect(r.kapanan).toBeGreaterThanOrEqual(1); expect(await say(d2.kimlik)).toBe(0); expect(await say(d.kimlik)).toBe(1); expect((await izl4Esitle(c)).kapanan).toBe(0); } finally { c.release(); }
  });
});

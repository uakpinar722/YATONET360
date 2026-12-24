import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { usulsuzlukTara } from '../src/usulsuzluk.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { isg: 'Risk Uzmanı', ceoa: 'CEO Asistanı', ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', idm: 'Risk Uzmanı', sy: 'Bilgi İşlem Uzmanı', tid: 'Ticari İşler Direktörü', btd: 'Ticari İşler Direktörü', hud: 'Hukuk, Risk ve Uyum Direktörü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test87', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('veri göçü (YG-1288–YG-1291)', () => {
  it('kaynak sütun → hedef alan eşlemesi yükleyicinin okuduğu tüm sütunları kapsar, hedefler şemada vardır (T-YG1288-ESLEME)', async () => {
    const { ALAN_ESLEMESI } = await import('../src/ana_veri.js');
    const { readFileSync } = await import('node:fs');
    const kod = readFileSync(new URL('../src/ana_veri.ts', import.meta.url), 'utf8'); const yukle = kod.slice(kod.indexOf('export async function anaVeriYukle'), kod.indexOf('export function anaVeriYollari'));
    for (const [, d, sut] of yukle.matchAll(/\b([fn])\['([^']+)'\]/g)) expect(ALAN_ESLEMESI.some((x) => x.kaynak === (d === 'f' ? 'Firmalar' : 'Bağlama Noktaları') && x.sutun === sut), `${d}:${sut}`).toBe(true);
    for (const x of ALAN_ESLEMESI.filter((z) => z.hedef)) {
      const [tb, al] = x.hedef!.split('.');
      expect((await o.sup.query(`SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`, [tb, al])).rowCount, x.hedef!).toBe(1);
    }
    expect((await o.ist('GET', '/api/ana-veri/alan-eslemesi', await o.gir('ds'))).statusCode).toBe(404);
  });
  it('doğrulama sayı/kimlik/kritik değeri karşılaştırır; iki mutabık deneme olmadan gerçek göç yok; değişiklik GMY uygun görünce uygulanır', async () => {
    const g = await import('../src/goc.js'); const { anaVeriYukle } = await import('../src/ana_veri.js');
    const firmalar = [{ 'Sıra': '9001', 'Firma Adı': 'Göç Yat Ltd. Şti.', 'Kayıt Rolü': 'İB Firması adayı', 'Telefon': '0252 412 00 00' }, { 'Sıra': '9002', 'Firma Adı': 'Göç Yat Ltd Şti', 'Kayıt Rolü': 'İB Firması adayı', 'Telefon': '' }];
    const noktalar = [{ 'Nokta No': '9101', 'Tesis / Nitelik': 'Göç Marina', 'Tür': 'Marina / Yat Limanı', 'Enlem': '36,85', 'Boylam': '28,27' }];
    const c = await o.db.connect();
    try {
      await c.query('BEGIN'); await anaVeriYukle(c, { firmalar, noktalar });
      { // T-YG1288: kaynaktaki vergi numarası sicildeki kayıtla karşılaştırılır; aynı vergi numarasında farklı unvan tutarsız aday
        await c.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, vergi_no, olusturan_ref) VALUES ('LGM-SC-T1288','Başka Denizcilik','Çözüm Ortağı','1234500001',$1)`, [o.K.ds]);
        const fv = firmalar.map((f, n) => (n === 0 ? { ...f, 'Vergi No': '123 450 0001' } : f));
        const v = (await g.gocDogrula(c, { firmalar: fv, noktalar })).mukerrerAdaylari.find((x) => x.olcut.startsWith('Vergi No'));
        expect(v).toEqual({ olcut: 'Vergi No (unvan tutarsız)', kayitlar: expect.arrayContaining(['Göç Yat Ltd. Şti.', 'Başka Denizcilik']) });
      }
      const d = await g.gocDogrula(c, { firmalar, noktalar }); await c.query('ROLLBACK');
      expect(d.sayi).toEqual({ kaynakFirma: 2, hedefFirma: 2, kaynakNokta: 1, hedefNokta: 1 }); expect(d.mutabik).toBe(true); expect(d.mukerrerAdaylari.some((x) => x.olcut === 'Unvan')).toBe(true);
      expect(await g.gercekGocEngeli(c, 'x', new Date('2026-11-20'))).toContain('iki deneme');
      await g.gocKaydet(c, { tur: 'Deneme', ozet: 'x', sonuc: d }); await g.gocKaydet(c, { tur: 'Deneme', ozet: 'x', sonuc: { ...d, mutabik: false } });
      expect(await g.gercekGocEngeli(c, 'x', new Date('2026-11-20'))).toContain('mutabık değil');
      await g.gocKaydet(c, { tur: 'Deneme', ozet: 'x', sonuc: d }); expect(await g.gercekGocEngeli(c, 'x', new Date('2026-11-20'))).toBeNull();
      const k = await g.gocKaydet(c, { tur: 'Gerçek', ozet: 'x', sonuc: d }); expect((await o.kart('Ana Veri Göç Kabulü', k)).durum).toBe('Bekliyor');
    } finally { c.release(); }
    expect((await o.ist('POST', '/api/goc/degisiklik', await o.gir('ds'), { kaynak: 'firmalar.xlsx', kayit: '9001', alan: 'Telefon', yeni: '1', gerekce: 'G' })).statusCode).toBe(404);
  });
});

describe('firma haritası (YG-364, YG-365, YG-366)', () => {
  it('statü rengi, en yakın bağlama noktası mesafesi; ad yalnız yetkili rollere; çıkarılmış firma yok', async () => {
    const { firmaRengi, mesafeKm } = await import('../src/firma_haritasi.js');
    expect(firmaRengi({ kayit_asamasi: 'Onaylı', ag_statusu: 'Aktif', risk_derecesi: 'Tercihli' })!.etiket).toBe('Aktif–Tercihli');
    expect(firmaRengi({ kayit_asamasi: 'İncelemede', ag_statusu: 'Pasif', risk_derecesi: null })!.etiket).toBe('Sicil İncelemesindeki Aday');
    expect(firmaRengi({ kayit_asamasi: 'Onaylı', ag_statusu: 'Çıkarıldı', risk_derecesi: null })).toBeNull();
    expect(mesafeKm(36.85, 28.27, 36.85, 28.27)).toBe(0); expect(mesafeKm(36.85, 28.27, 37.03, 27.43)).toBeGreaterThan(70);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, ag_statusu, risk_derecesi, olusturan_ref) VALUES ('S-HR1','Harita Firma','Çözüm Ortağı','Onaylı','Aktif','Standart',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO firma_tesisi (kurulus_ref, sira, tesis_kodu, ad, il, enlem, boylam) VALUES ($1,1,'S-HR1-T01','Harita Tesis','Muğla',36.85,28.27)`, [f]);
    await o.sup.query(`INSERT INTO baglama_noktasi (nokta_no, tur, ad, il, enlem, boylam) VALUES (99901,'Marina / Yat Limanı','Marmaris Marina','Muğla',36.85,28.28),(99902,'Yerel Liman / Barınak','Bodrum Barınak','Muğla',37.03,27.43)`);
    const di = (await o.ist('GET', '/api/firma-haritasi', await o.gir('idm'))).json(); const h = di.firmalar.find((x: { il: string; etiket: string }) => x.il === 'Muğla');
    expect(h.ad).toBeNull(); expect(h.etiket).toBe('Aktif–Standart'); expect(h.yakin[0].ad).toBe('Marmaris Marina'); expect(h.yakin[0].km).toBeLessThan(2);
    const op = (await o.ist('GET', '/api/firma-haritasi', await o.gir('opm'))).json(); expect(op.firmalar.some((x: { ad: string }) => x.ad === 'Harita Firma')).toBe(true);
  });
});

describe('kesinti ve platform dışı işlem (YG-1368, YG-1284)', () => {
  it('geçici referans üretilir, sisteme geri girilir; normalleşme testi ve uzlaştırma olmadan kapanmaz', async () => {
    const sy = await o.gir('sy'); const d = await o.dosyaAc();
    const k = (await o.ist('POST', '/api/kesinti', sy, { tur: 'Kesinti', neden: 'Veri merkezi elektrik kesintisi', kapsam: 'Tüm sistem' })).json().kimlik as string;
    expect((await o.ist('POST', `/api/kesinti/${k}/referans`, sy, { sorumlu: o.K.ds, adet: 100 })).statusCode).toBe(400);
    const r = (await o.ist('POST', `/api/kesinti/${k}/referans`, sy, { sorumlu: o.K.ds, adet: 2 })).json().referanslar as string[]; expect(r[0]).toMatch(/^GR-[0-9]{4}-[0-9]{5}$/);
    const T = { temsiliIsAkisi: 'Başarılı', veriGuncelligi: 'Başarılı', yetki: 'Başarılı', belge: 'Başarılı', bildirim: 'Başarılı', entegrasyon: 'Başarılı' };
    expect((await o.ist('POST', `/api/kesinti/${k}/kapat`, sy, { normallesme: { ...T, bildirim: 'Yapılmadı' } })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/kesinti/${k}/kapat`, sy, { normallesme: T })).statusCode).toBe(409);
    const ds = await o.gir('ds'); const l = (await o.ist('GET', '/api/kesinti', ds)).json().referanslarim as { kimlik: string; referans: string }[]; expect(l.length).toBe(2);
    expect((await o.ist('POST', `/api/gecici-referans/${l[0]!.kimlik}/geri-giris`, ds, { kanal: 'WhatsApp' })).statusCode).toBe(400);
    { // YG177-8SAAT: sistem dışı onay 8 saatten geç girilirse gerekçe istenir ve Operasyon Müdürüne bildirilir
      const G0 = { kanal: 'Kurumsal E-posta', yetkili: 'Yat Sahibi', ozet: 'Teklif onayı', saklama: 'Kurumsal e-posta kutusu', dosya: d.kimlik, zaman: new Date(Date.now() - 9 * 3_600_000).toISOString(), tur: 'Onay' };
      expect((await o.ist('POST', `/api/gecici-referans/${l[1]!.kimlik}/geri-giris`, ds, G0)).statusCode).toBe(409);
      expect((await o.ist('POST', `/api/gecici-referans/${l[1]!.kimlik}/geri-giris`, ds, { ...G0, gecikmeGerekcesi: 'Kesinti gece sürdü' })).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = 'Sistem Dışı Onay 8 Saatten Geç Aktarıldı'`, [o.K.opm])).rows[0].n).toBe(1);
      expect((await o.ist('GET', '/api/kesinti', sy)).json().geriGirisler.find((x: { islem_turu: string }) => x.islem_turu === 'Onay').gecikme_saat).toBeGreaterThanOrEqual(9);
    }
    expect((await o.ist('POST', `/api/gecici-referans/${l[0]!.kimlik}/geri-giris`, ds, { kanal: 'Telefon Kaydı', yetkili: 'Kaptan', ozet: 'Hasar ihbarı', saklama: 'Ofis dolabı A', dosya: d.kimlik, zaman: new Date().toISOString() })).statusCode).toBe(200);
    // TZ-1: açık kesintide süre uyarıları çalışmaz; kapanışta bekleyen kartın son zamanı kesinti süresi kadar ileri alınır
    const { onayHatirlat } = await import('../src/bildirim.js');
    const kart = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, sahip_kullanici_ref, son_zaman) VALUES ('Deneme Görevi', 'gorev', 'TZ-1', $1, now() + interval '1 hour') RETURNING kimlik, son_zaman`, [o.K.ds])).rows[0];
    await o.sup.query(`UPDATE kesinti SET baslangic = now() - interval '3 hours' WHERE kimlik = $1`, [k]);
    expect(await onayHatirlat(o.db, new Date(Date.now() + 10 * 86_400_000))).toBe(0);
    expect((await o.ist('POST', `/api/kesinti/${k}/kapat`, sy, { normallesme: T })).statusCode).toBe(200);
    const yeni = (await o.sup.query(`SELECT son_zaman FROM is_karti WHERE kimlik = $1`, [kart.kimlik])).rows[0].son_zaman;
    expect((new Date(yeni).getTime() - new Date(kart.son_zaman).getTime()) / 3_600_000).toBeGreaterThan(2.9);
  });
});

describe('toplu veri düzeltme (YG-1247, YG-1248)', () => {
  it('yedek, betik özeti ve onay ister; sayı farkı açıklanır; etki uzlaşmadan kapanmaz', async () => {
    const sy = await o.gir('sy'); const yd = (await o.sup.query(`INSERT INTO yedek_kaydi (tur, bitis, durum) VALUES ('Gece Tam', now(), 'Başarılı') RETURNING kimlik`)).rows[0].kimlik;
    const G = { veriKumesi: 'Yat', kapsam: 'Bayrak alanı', gerekce: 'Yazım birliği', ornek: '10 kayıt kontrol edildi', yedek: yd, betikSurumu: 'v1', betikOzeti: 'a'.repeat(64), beklenen: 40 };
    expect((await o.ist('POST', '/api/toplu-duzeltme', sy, { ...G, betikOzeti: 'x' })).statusCode).toBe(400);
    const k = (await o.ist('POST', '/api/toplu-duzeltme', sy, G)).json().kimlik as string;
    expect((await o.ist('POST', `/api/toplu-duzeltme/${k}/uygulandi`, sy, { gerceklesen: 40, sonucKontrol: 'Tamam' })).statusCode).toBe(409);
    expect((await o.karar((await o.kart('Toplu Veri Düzeltme Onayı', k)).kimlik, 'btd', 'Onayla')).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/toplu-duzeltme/${k}/uygulandi`, sy, { gerceklesen: 38, sonucKontrol: 'Tamam' })).statusCode).toBe(409);
    for (const bos of [null, '', 2.5]) expect((await o.ist('POST', `/api/toplu-duzeltme/${k}/uygulandi`, sy, { gerceklesen: bos, sonucKontrol: 'Tamam', farkAciklamasi: 'x' })).statusCode).toBe(400); // DNT-88
    { // DNT-81: eşzamanlı iki uygulama kaydından yalnız biri işler
      const r2 = await Promise.all([1, 2].map(() => o.ist('POST', `/api/toplu-duzeltme/${k}/uygulandi`, sy, { gerceklesen: 38, sonucKontrol: 'Tamam', farkAciklamasi: '2 kayıt zaten doğruydu' })));
      expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]); }
    const E = { rapor: 'Etkilenmedi', bildirim: 'Etkilenmedi', onay: 'Etkilenmedi', fatura: 'Etkilenmedi' };
    expect((await o.ist('POST', `/api/toplu-duzeltme/${k}/kapat`, sy, { etkiler: E })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/toplu-duzeltme/${k}/kapat`, sy, { etkiler: { ...E, disSistem: 'Uzlaştırıldı' } })).statusCode).toBe(200);
  });
});

describe('kartela işçilik normu ve fire (YG-860)', () => {
  it('taslak sürümde TİD girer; yeni taslağa taşınır; personel göremez', async () => {
    const tid = await o.gir('tid'); const kod = (await o.sup.query(`SELECT kod FROM kartela_kalemi ORDER BY kod LIMIT 1`)).rows[0]?.kod as string | undefined; if (!kod) return;
    expect((await o.ist('POST', '/api/kartela/taslak/norm', tid, { kod, norm: 2, kaynak: 'Firma kayıtları' })).statusCode).toBe(409);
    expect((await o.ist('POST', '/api/kartela/taslak', tid, {})).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/kartela/taslak/norm', tid, { kod, fire: 120, kaynak: 'K' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kartela/taslak/norm', tid, { kod, norm: 2.5, fire: 5, kaynak: 'Firma kayıtları' })).statusCode).toBe(200);
    const k = (await o.ist('GET', `/api/kartela/norm?q=${kod}`, tid)).json().kalemler.find((x: { kod: string }) => x.kod === kod); expect([Number(k.iscilik_normu_saat), Number(k.fire_orani)]).toEqual([2.5, 5]);
    expect((await o.ist('GET', '/api/kartela/norm', await o.gir('ds'))).statusCode).toBe(404);
  });
});

describe('entegrasyon tanımı ve askı (YG-1296, YG-1306)', () => {
  it('onaysız üretime açılmaz; askı gerekçeli; ölçütle yeniden açılır', async () => {
    const { entegrasyonAcik } = await import('../src/entegrasyon.js'); const sy = await o.gir('sy');
    const G = { ad: 'e-Arşiv Fatura', gonderen: 'YATONET 360', alan: 'Muhasebe Yazılımı', kayitSahibi: 'Muhasebe ve Finans Uzmanı', tetikleyici: 'Proforma onayı', siklik: 'Anlık', bilgiSinifi: 'Gizli', hataSorumlusu: 'Bilgi İşlem Uzmanı', hizmetBeklentisi: '15 dakika', amac: 'Fatura düzenleme' };
    expect((await o.ist('POST', '/api/entegrasyon', await o.gir('ds'), G)).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/entegrasyon', sy, { ...G, amac: '' })).statusCode).toBe(400);
    const e = (await o.ist('POST', '/api/entegrasyon', sy, G)).json().kimlik as string; expect(await entegrasyonAcik(o.db, 'e-Arşiv Fatura')).toBe(false);
    const k = (await o.kart('Entegrasyon Üretime Açma Onayı', e)).kimlik; expect((await o.karar(k, 'btd', 'Onaya Gönder')).statusCode).toBe(200); expect((await o.karar(k, 'hud', 'Onayla')).statusCode).toBe(200);
    expect(await entegrasyonAcik(o.db, 'e-Arşiv Fatura')).toBe(true);
    const A = { neden: 'Güvenlik Olayı', aciklama: 'Anahtar sızıntısı şüphesi', etkilenen: 'Fatura gönderimi', geciciYontem: 'Elle yükleme', kullaniciBildirimi: 'Muhasebe bilgilendirildi', olcut: 'Anahtar yenilendi' };
    expect((await o.ist('POST', `/api/entegrasyon/${e}/askiya-al`, sy, { ...A, olcut: '' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/entegrasyon/${e}/askiya-al`, sy, A)).statusCode).toBe(200); expect(await entegrasyonAcik(o.db, 'e-Arşiv Fatura')).toBe(false);
    expect((await o.ist('POST', `/api/entegrasyon/${e}/yeniden-ac`, sy, { olcutKarsilandi: true, gerekce: 'G' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/entegrasyon/${e}/yeniden-ac`, await o.gir('btd'), { olcutKarsilandi: true, gerekce: 'Anahtar yenilendi, test edildi' })).statusCode).toBe(200);
    expect(await entegrasyonAcik(o.db, 'e-Arşiv Fatura')).toBe(true);
    const { entegrasyonSonucu, uzlastir } = await import('../src/entegrasyon_uzlastirma.js'); // YG-1311, YG-1312
    await entegrasyonSonucu(o.db, { entegrasyon: e, disKimlik: 'F-1', beklenen: 'Fatura no dosyaya yazılır', sonucRef: 'F-1' });
    const q = await entegrasyonSonucu(o.db, { entegrasyon: e, disKimlik: 'F-2', beklenen: 'Fatura no dosyaya yazılır', hata: 'Alıcı a@b.com reddetti, token=abc123' });
    expect((await o.sup.query(`SELECT hata, donduruldu, kaynak_sistem IS NOT NULL k FROM entegrasyon_kaydi WHERE kimlik = $1`, [q])).rows[0]).toEqual({ hata: 'Kısmi Başarı: Alıcı ***@*** reddetti, token=***', donduruldu: true, k: true }); // YG1308-HATA
    await entegrasyonSonucu(o.db, { entegrasyon: e, disKimlik: 'F-1', beklenen: 'Fatura no dosyaya yazılır', sonucRef: 'F-1' });
    expect(Number((await o.sup.query(`SELECT count(*) n FROM entegrasyon_kaydi WHERE entegrasyon_ref = $1 AND durum = 'Karantina'`, [e])).rows[0].n)).toBe(2);
    expect((await o.kart('Entegrasyon Uzlaştırma', q)).sahip_rol_ref).toBeTruthy();
    expect((await o.ist('POST', `/api/entegrasyon/kayit/${q}/uzlastir`, sy, { karar: 'Sistem Kaydı Doğru' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/entegrasyon/kayit/${q}/uzlastir`, sy, { karar: 'Elle Düzeltildi', gerekce: 'Fatura muhasebeden teyit edildi', sonucRef: 'F-2' })).statusCode).toBe(200);
    await o.sup.query(`UPDATE entegrasyon_kaydi SET donem = '2026-11', kritik_deger = 100 WHERE entegrasyon_ref = $1 AND durum <> 'Karantina'`, [e]);
    const u = await uzlastir(o.db, { entegrasyon: e, donem: '2026-11', karsi: [{ disKimlik: 'F-1', deger: 100, durum: 'Kesildi' }, { disKimlik: 'F-3', deger: 50, durum: 'Kesildi' }], yapan: o.K.sy! });
    expect(u.farklar.map((f) => f.tur).sort()).toEqual(['Dönem Toplamı', 'Kimlik', 'Kimlik']);
    expect(Number((await o.sup.query(`SELECT count(*) n FROM is_karti WHERE tur = 'Entegrasyon Farkı' AND durum = 'Bekliyor'`)).rows[0].n)).toBe(3);
  });
});

describe('kurumsal aylık filo ve cari hesap raporu (YG-765)', () => {
  it('ay başında kesilir, TİD onayıyla BLD-31 gider, itiraz süresi izlenir', async () => {
    const tr = (await o.sup.query(`INSERT INTO taraf (taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, taraf_rolleri, olusturan_ref) VALUES ('TR-KR1','Tüzel kişi','Kurumsal Müşteri','Filo Kurum A.Ş.','{Yat Sahibi}',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const k = (await o.sup.query(`INSERT INTO kurumsal_kurum (taraf_ref, unvan, ek2_onay_siniri, kaydeden_ref) VALUES ($1,'Filo Kurum A.Ş.',100,$2) RETURNING kimlik`, [tr, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurumsal_kullanici (kullanici_ref, kurum_ref, rol, onay_siniri, yetkili, ekleyen_ref) VALUES ($1,$2,'Onaylayan',100,true,$3)`, [o.K.idm, k, o.K.ds]);
    const { kurumsalRaporIsle } = await import('../src/kurumsal_rapor.js');
    expect(await kurumsalRaporIsle(o.db, new Date('2026-12-01T08:00:00'))).toBeGreaterThanOrEqual(1);
    const r = (await o.sup.query(`SELECT kimlik, durum, son_gonderim FROM kurumsal_rapor WHERE kurum_ref = $1 AND donem = '2026-11'`, [k])).rows[0]; expect(r.durum).toBe('TİD Onayında');
    expect((await o.karar((await o.kart('Kurumsal Aylık Rapor Onayı', r.kimlik)).kimlik, 'tid', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari LIKE $1`, [`bld31:${r.kimlik}:%`])).rows[0].n).toBeGreaterThanOrEqual(1);
    const km = await o.gir('idm'); const f = (await o.ist('GET', '/api/kurumsal/filo', km)).json(); expect(f.raporlar[0].durum).toBe('Gönderildi');
    expect((await o.sup.query(`SELECT cardinality(ek_surumler) n FROM gonderim WHERE olay_anahtari LIKE $1 AND kanal = 'E-posta' LIMIT 1`, [`bld31:${r.kimlik}:%`])).rows[0].n).toBe(1);
    const kd = await o.ist('GET', `/api/kurumsal/rapor/${r.kimlik}/belge?bicim=docx`, km); expect(kd.statusCode).toBe(200); expect(kd.rawPayload.subarray(0, 2).toString()).toBe('PK');
    expect((await o.ist('GET', '/api/kurumsal/filo', await o.gir('oy'))).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/kurumsal/rapor/${r.kimlik}/itiraz`, km, { itiraz: 'Fatura F1 tutarı' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/kurumsal/rapor/${r.kimlik}/itiraz`, km, { itiraz: 'Tekrar' })).statusCode).toBe(409);
  });
});

describe('rapor PDF ve Word, performans göstergeleri, gider planı (YG-761, YG-762, YG-765, YG-758)', () => {
  it('RP-TIC-002 ve CEO raporu PDF/Word iner; göstergeler hedefle trafik ışığı alır; gider planı nakit tahminine girer', async () => {
    const tid = await o.gir('tid');
    expect((await o.ist('GET', '/api/yonetim-raporu/belge?donem=2026-10', await o.gir('ds'))).statusCode).toBe(404);
    const w = await o.ist('GET', '/api/yonetim-raporu/belge?donem=2026-10&bicim=docx', tid); expect(w.statusCode).toBe(200); expect(w.rawPayload.subarray(0, 2).toString()).toBe('PK'); expect(w.rawPayload.includes(Buffer.from('word/document.xml'))).toBe(true);
    const pdf = await o.ist('GET', '/api/yonetim-raporu/belge?donem=2026-10', tid); expect(pdf.statusCode).toBe(200); expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
    const { ceoRaporuTanim } = await import('../src/rapor_belge.js'); const c = await ceoRaporuTanim(o.db, '2026-10'); expect(c.bolumler.map((x) => x.baslik)).toContain('Performans Göstergeleri');
    expect((await o.ist('GET', '/api/ceo-raporu/belge?donem=2026-10&bicim=docx', tid)).statusCode).toBe(200);
    const { gostergeleriHesapla, GOSTERGELER } = await import('../src/gosterge.js'); expect(GOSTERGELER.length).toBe(26); // YG-783: +2 tahsilat süresi
    const g0 = await gostergeleriHesapla(o.db, () => true); expect(g0.length).toBe(26);
    expect((await o.ist('POST', '/api/gosterge/hedef', tid, { kod: 'G-9.10-5', hedef: 10, gerekce: 'G' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/ramak-kala', await o.gir('ds'), { faaliyet: 'Sıcak iş', aciklama: 'Yangın söndürücü yoktu' })).statusCode).toBe(200);
    expect((await gostergeleriHesapla(o.db, () => true)).find((x) => x.kod === 'G-9.7-2')!.deger).toBe(1);
    // Ramak kala önlemi: Risk Uzmanı 120 saat içinde sorumlu ve hedef tarihle atar; görev kartı kapanır, karne ölçer.
    const isg = await o.gir('isg'); const rk = (await o.ist('GET', '/api/ramak-kala', isg)).json() as { bildirimler: { kimlik: string; onlem: string | null }[] };
    const rid = rk.bildirimler.find((x) => !x.onlem)!.kimlik; expect((await o.ist('GET', '/api/ramak-kala', tid)).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/ramak-kala/${rid}/onlem`, isg, { onlem: 'Söndürücü kontrol listesi', sorumlu: o.K.ds })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/ramak-kala/${rid}/onlem`, isg, { onlem: 'Söndürücü kontrol listesi', sorumlu: o.K.ds, hedefTarih: '2026-12-20' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/ramak-kala/${rid}/onlem`, isg, { onlem: 'x', sorumlu: o.K.ds, hedefTarih: '2026-12-20' })).statusCode).toBe(409);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE tur = 'Ramak Kala Önlemi' AND nesne_kimligi = $1`, [rid])).rows[0].durum).toBe('Tamamlandı');
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Ramak Kala Önlem Faaliyeti' AND nesne_kimligi = $1 AND sahip_kullanici_ref = $2`, [rid, o.K.ds])).rowCount).toBe(1);
    const ay = (await o.sup.query(`SELECT to_char(zaman AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM') d FROM ramak_kala WHERE kimlik = $1`, [rid])).rows[0].d;
    const kq = (await import('../src/karne_olcumler.js')).EK_SORGU['Risk Uzmanı']!['Ramak kala faaliyet süresi']!; const kr = (await o.db.query(kq.sql, [o.K.ds, ay])).rows[0];
    expect([Number(kr.pay), Number(kr.payda)]).toEqual([1, 1]);
    const t1 = (await o.ist('POST', '/api/nakit-gider-plani', tid, { kalem: 'Ofis kirası', tutar: 1000, tekrar: 'Aylık', ayinGunu: 5 })).statusCode; expect(t1).toBe(200);
    const { nakitTahmini } = await import('../src/nakit_karlilik.js'); const h = await nakitTahmini(o.db, new Date('2026-11-10T09:00:00Z'));
    expect(h.reduce((a, x) => a + x.gider, 0)).toBeGreaterThanOrEqual(2000);
  }, 120_000);
});

describe('yönetim panosu (YG-758, YG-759)', () => {
  it('Müdür kendi birimini, Direktör bağlı birimlerini görür; personel göremez', async () => {
    await o.dosyaAc();
    expect((await o.ist('GET', '/api/yonetim-panosu', await o.gir('ds'))).statusCode).toBe(404);
    const op = (await o.ist('GET', '/api/yonetim-panosu', await o.gir('opm'))).json(); expect(op.kapsam).toEqual(['Teknik ve Operasyon Direktörlüğü']); // ORG-B1: birim direktörlüktür
    expect(op.gostergeler.find((x: { kod: string }) => x.kod === 'acik').deger).toBeGreaterThan(0); expect(op.gostergeler.some((x: { kod: string }) => x.kod === 'tahsilat')).toBe(false);
    const ti = (await o.ist('GET', '/api/yonetim-panosu', await o.gir('tid'))).json(); expect(ti.gostergeler.map((x: { kod: string }) => x.kod)).toEqual(['tahsilat']);
    const ca = (await o.ist('GET', '/api/yonetim-panosu', await o.gir('ceoa'))).json(); expect(ca.kapsam).toBe('Tümü'); expect(ca.hedefGirer).toBe(false); // YG-1029
    // T-YG1358: sistemce üretilen ve elle yüklenen belge sayısı ile elle yükleme oranı panoda
    expect(['sistem_belge', 'elle_belge', 'elle_oran'].every((k) => ca.gostergeler.some((x: { kod: string }) => x.kod === k))).toBe(true);
  });
});

describe('RP-TIC-002 aylık yönetim raporu (YG-761)', () => {
  it('faturalanmamış iş, tahsil edilmemiş fatura ve firmaya ödenmemiş bakiye', async () => {
    const d = await o.dosyaAc();
    const tk = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, karar, karar_zamani, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',20,'Karar','Tam Onay','2026-10-05',1000,1200,1000,$3) RETURNING kimlik`, [`${d.dosyaNo}-TK01`, d.kimlik, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur, onay_durumu) VALUES ($1,1,'A','Onarım','İşçilik',1,'saat',700,1000,1000,'Onaylandı')`, [tk]);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-YR1','Rapor Firma','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const ie = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, olusturma_zamani) VALUES ($1,'ON',$2,$3,'Y','K','Aktif',$4,'2026-10-06') RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.oy])).rows[0].kimlik;
    const fa = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_no, fatura_tarihi, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Yat Sahibi',400,80,480,'Kısmi Tahsil','F-YR1','2026-10-10','2026-10-20',$4) RETURNING kimlik`, [`${d.dosyaNo}-PF01`, d.kimlik, tk, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO tahsilat (fatura_ref, dosya_ref, tutar_eur, tarih, kanal, giren_ref) VALUES ($1,$2,180,'2026-10-15','Havale',$3)`, [fa, d.kimlik, o.K.ds]);
    await o.sup.query(`INSERT INTO hakedis (hakedis_no, is_emri_ref, dosya_ref, sira_no, bu_donem_brut, kumulatif, net, statu, giren_ref, olusturma_zamani) VALUES ($1,$2,$3,1,300,300,250,'Doğrulandı',$4,'2026-10-12')`, [`${d.dosyaNo}-HK01`, ie, d.kimlik, o.K.oy]);
    expect((await o.ist('GET', '/api/yonetim-raporu?donem=2026-10', await o.gir('ds'))).statusCode).toBe(404);
    const r = (await o.ist('GET', '/api/yonetim-raporu?donem=2026-10', await o.gir('tid'))).json();
    expect(r.toplam).toEqual({ wip: 600, tahsil: 300, firma: 250 });
    expect(r.tahsil[0].gecikme).toBe(11);
    const { nakitTahmini, sigortaciKarlilik } = await import('../src/nakit_karlilik.js'); // YG-762
    const h = await nakitTahmini(o.db, new Date('2026-11-10T09:00:00Z')); expect(h.length).toBe(13);
    expect(h[0]).toMatchObject({ baslangic: '2026-11-09', giris: 480 }); expect(h[2]!.cikis).toBe(250); expect(h[12]!.kumulatif).toBe(Math.round((230 - h.reduce((a, x) => a + x.gider + x.tedarik, 0)) * 100) / 100);
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, olusturan_ref) VALUES ($1,'Anadolu Sigorta',$2)`, [d.kimlik, o.K.ds]);
    expect(await sigortaciKarlilik(o.db, new Date('2026-11-10T09:00:00Z'))).toEqual([{ sigortaci_adi: 'Anadolu Anonim Türk Sigorta Şirketi', dosya: 1, satis: '1000.00', maliyet: '700.00', katki: '300.00', oran: '30.0' }]);
  });
});

describe('gerçek geri yükleme (YG-564, YG-015)', () => {
  it('Bilgi İşlem Uzmanı kaydeder; LGM duyurusu ve yeniden giriş görevleri açılır', async () => {
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const yd = (await o.sup.query(`INSERT INTO yedek_kaydi (tur, bitis, durum) VALUES ('Gece Tam', now() - interval '3 hours', 'Başarılı') RETURNING kimlik`)).rows[0].kimlik as string;
    expect((await o.ist('POST', '/api/geri-yukleme/kayit', await o.gir('oy'), { yedek: yd, aciklama: 'Disk arızası' })).statusCode).toBe(404);
    const sy = await o.gir('sy'); expect((await o.ist('POST', '/api/geri-yukleme/kayit', sy, { yedek: yd })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/geri-yukleme/kayit', sy, { yedek: yd, aciklama: 'Disk arızası' }); expect(r.statusCode, r.body).toBe(200); expect(r.json().gorev).toBeGreaterThanOrEqual(2);
    expect((await o.sup.query(`SELECT zorunlu, kapsam FROM duyuru WHERE baslik LIKE 'Sistem Geri Yüklendi%'`)).rows).toEqual([{ zorunlu: true, kapsam: 'LGM' }]);
    expect(Number((await o.sup.query(`SELECT count(*) n FROM is_karti WHERE tur = 'Geri Yükleme Sonrası Yeniden Giriş' AND sahip_kullanici_ref = $1`, [o.K.ds])).rows[0].n)).toBeGreaterThanOrEqual(1);
  });
});

describe('iç usulsüzlük uyarıları (YG-768)', () => {
  it('personel–firma eşleşmesi ve limit altı tutarlar Risk Uzmanına bir kez düşer', async () => {
    const d = await o.dosyaAc();
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-US1','Eşleşme Firma','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    for (let i = 1; i <= 5; i++) await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'Y','K','Aktif',$4)`, [`${d.dosyaNo}-ON0${i}`, d.kimlik, f, o.K.oy]);
    for (let i = 0; i < 3; i++) await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, hazirlayan_ref, zincir, tutar_eur) VALUES ('Fiyat Teklifi','onay','T',$1,ARRAY[(SELECT kimlik FROM rol WHERE rol_adi = 'CEO')],$2)`, [o.K.ds, 4800 + i * 50]);
    const simdi = new Date(Date.now() + 60_000);
    expect(await usulsuzlukTara(o.db, simdi)).toBe(2); expect(await usulsuzlukTara(o.db, simdi)).toBe(0);
    const l = (await o.sup.query(`SELECT baslik, sahip_rol_ref FROM is_karti WHERE tur = 'İç Usulsüzlük Uyarısı' ORDER BY baslik`)).rows;
    expect(l.map((x) => x.baslik.split(':')[0])).toEqual(['Onay Limitinin Hemen Altında Tutarlar', 'Personel–Firma Eşleşmesi']);
    expect(new Set(l.map((x) => x.sahip_rol_ref)).size).toBe(1);
  });
});

describe('ya olursa analizi (YG-940)', () => {
  it('tahsilat gecikmesi ve oranı, hacim ve gider değişimi nakde; hacim kapasiteye yansır; kayıt değişmez (T-YG940)', async () => {
    const { nakitSenaryosu, kapasiteSenaryosu } = await import('../src/nakit_karlilik.js');
    const H = (g: number, f: number, gd: number) => ({ baslangic: '2030-01-07', giris: g, cikis: f + gd, firma: f, tedarik: 0, gider: gd, net: g - f - gd, kumulatif: 0 });
    const temel = [H(1000, 300, 100), H(1000, 300, 100), H(0, 0, 100)];
    const s = nakitSenaryosu(temel, { tahsilatGecikmeGun: 7, tahsilatOrani: 50, hacimDegisimi: 0, giderDegisimi: 100 });
    expect(s.haftalar.map((x) => x.giris)).toEqual([0, 500, 500]); expect(s.haftalar.map((x) => x.gider)).toEqual([200, 200, 200]);
    expect(s.haftalar.map((x) => x.kumulatif)).toEqual([-500, -500, -200]); expect(s.eksiHaftaSayisi).toBe(3); expect(s.enDusukKumulatif).toBe(-500);
    const k = kapasiteSenaryosu({ ufukGun: 14, personel: [{ ad: 'A', rol: 'Dosya Sorumlusu', doluluk: 80 } as never], firmalar: [{ firma: 'Firma 1', doluluk: 60 } as never] }, 50);
    expect(k.asanPersonel.map((x) => x.senaryoDoluluk)).toEqual([120]); expect(k.asanFirma).toEqual([]);
    expect((await o.ist('POST', '/api/ya-olursa', await o.gir('ds'), {})).statusCode).toBe(404);
    const tid = await o.gir('tid');
    expect((await o.ist('POST', '/api/ya-olursa', tid, { tahsilatOrani: 150 })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/ya-olursa', tid, { tahsilatGecikmeGun: 30, hacimDegisimi: 20 }); expect(r.statusCode, r.body).toBe(200);
    expect(r.json().nakit.haftalar).toHaveLength(13); expect(r.json().senaryo).toEqual({ tahsilatGecikmeGun: 30, tahsilatOrani: 100, hacimDegisimi: 20, giderDegisimi: 0 });
  });
});

describe('Operasyon haritası (YG-809, YG-1336)', () => {
  it('altlık sunucudan gelir; katmanlar role ve mesai saatine göre açılır; açık ve Beklemede dosya tesis konumuyla görünür', async () => {
    const { readFileSync } = await import('node:fs'); const { operasyonKatmanlari } = await import('../src/operasyon_haritasi.js');
    const ds = await o.gir('ds'); const a = await o.ist('GET', '/api/harita/altlik', ds);
    expect(a.statusCode).toBe(200); const al = a.json(); expect(al.halkalar.length).toBeGreaterThan(10); expect(al.halkalar.some((h: { tr: boolean }) => h.tr)).toBe(true);
    // Tarayıcı dış harita servisine bağlanmaz.
    const web = readFileSync(new URL('../../web/src/OperasyonHaritasi.tsx', import.meta.url), 'utf-8'); expect(web).not.toMatch(/https?:\/\//);
    const k = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, ag_statusu, kapasite_is, olusturan_ref) VALUES ($1,'Harita Marina','Çözüm Ortağı','Onaylı','Aktif',2,$2) RETURNING kimlik`, [`S-HR${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const t = (await o.sup.query(`INSERT INTO firma_tesisi (kurulus_ref, sira, tesis_kodu, ad, il, ilce, enlem, boylam) VALUES ($1, 1, $2, 'Harita Rıhtımı', 'Muğla', 'Bodrum', 37.03, 27.43) RETURNING kimlik`, [k, `T-HR${Date.now()}`])).rows[0].kimlik;
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET bulundugu_tesis_ref = $2, statu = 'Aktif' WHERE kimlik = $1`, [d.kimlik, t]);
    await o.sup.query(`INSERT INTO beklemede_isareti (dosya_ref, neden, sorumlu_ref, hedef_tarih, sayac_durur, olusturan_ref) VALUES ($1,'Bilgi',$2,current_date + 5,true,$2)`, [d.kimlik, o.K.ds]);
    const mesai = new Date('2026-12-02T08:00:00Z'), pazar = new Date('2026-12-06T08:00:00Z'); // İstanbul 11:00 Çarşamba / Pazar
    const op = await operasyonKatmanlari(o.db, o.K.opm!, mesai);
    expect(op.katmanlar.map((x) => x.katman)).toEqual(['Devam eden işler', 'İş Birliği Firmaları', 'Bağlama noktaları', 'Kapasite doluluğu', 'Süresi aşılan veya Beklemede dosyalar', 'Saha personeli']);
    expect(op.katmanlar.find((x) => x.katman === 'Saha personeli')!.acik).toBe(true);
    expect((await operasyonKatmanlari(o.db, o.K.opm!, pazar)).katmanlar.find((x) => x.katman === 'Saha personeli')!.neden).toMatch(/mesai/);
    expect((await operasyonKatmanlari(o.db, o.K.ds!, mesai)).katmanlar.find((x) => x.katman === 'Saha personeli')!.acik).toBe(false);
    const dev = op.veri['Devam eden işler'] as { il: string; toplam: number }[]; expect(dev.find((x) => x.il === 'Muğla')!.toplam).toBeGreaterThanOrEqual(1);
    const kap = op.veri['Kapasite doluluğu'] as { ad: string; renk: string }[]; expect(kap.find((x) => x.ad === 'Harita Marina')?.renk).toBe('Yeşil');
    expect((op.veri['Süresi aşılan veya Beklemede dosyalar'] as { dosya_no: string; beklemede: boolean }[]).find((x) => x.dosya_no === d.dosyaNo)?.beklemede).toBe(true);
    expect((op.veri['Devam eden işler'] as { il: string; beklemede: number }[]).find((x) => x.il === 'Muğla')!.beklemede).toBeGreaterThanOrEqual(1);
    expect((await o.ist('GET', '/api/operasyon-haritasi', ds)).statusCode).toBe(200);
  });
});

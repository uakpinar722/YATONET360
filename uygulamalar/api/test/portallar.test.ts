import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { parolaOzetle } from '../src/parola.js';
import { isProgramiTesisSatirlari } from '../src/portallar.js';
import { ortamKur, type Ortam } from './yardimci.js';
import { istanbulBugun } from '../src/yat.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Tedarik Uzmanı', tym: 'Tedarik Uzmanı', to: 'Teknik ve Operasyon Direktörü', tid: 'Ticari İşler Direktörü', sc: 'Paydaş Yönetimi Uzmanı', fym: 'Strateji ve Paydaş İlişkileri Direktörü' };
const P = 'Sinama-Parolasi-2026!'; const H = { 'x-yatonet': '1' };
let o: Ortam; let tesis: string; let tesis2: string; let ted: string; let tesisC: string; let tesis2C: string; let tedC: string; let tedGizli: string; let d: { kimlik: string; dosyaNo: string };
const disGir = async (ad: string, grup: string, rol: string, kurulus: string) => {
  const oz = await parolaOzetle(P); const ep = `${ad}@deneme.yatonet.local`;
  const k = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani) VALUES ('Dış Kullanıcı',$1,$2,$3,$3,$4,'Doğrulama uygulaması (6 haneli kod)',now()) RETURNING kimlik`, [grup, ad, ep, oz])).rows[0].kimlik;
  await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [k, rol]);
  await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Çalışan','KVKK-04',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-04')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [k]);
  await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [k]);
  await o.ist('POST', `/api/firma/${kurulus}/kullanici`, await o.gir('fym'), { kullanici: k });
  const ck = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
  const c = ck(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, payload: { kimlik: ep, parola: P } }));
  const g = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli as string;
  return { c: ck(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(g, suankiAdim()) })), gizli: g, k };
};
const yukle = async (kurulus: string, c: string) => { const r = await o.s.inject({ method: 'POST', url: `/api/belge/yukle?ad=K${Math.random()}.pdf&tur=${encodeURIComponent('Kuruluş Belgesi')}&bagTuru=${encodeURIComponent('Kuruluş')}&bagKimligi=${kurulus}&kaynak=Elden&dosya=k.pdf`, headers: { ...H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: c }, payload: Buffer.from(`%PDF-1.4 ${Math.random()}`) }); expect(r.statusCode, r.body).toBe(200); return r.json().belge as string; };

beforeAll(async () => {
  o = await ortamKur('yatonet360_test20', KADRO);
  const fir = async (u: string, r: string) => { const id = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: u, rol: r })).json().kimlik; await o.agaKabul(id); return id as string; };
  tesis = await fir('Marina A', 'Tesis'); tesis2 = await fir('Marina B', 'Tesis'); ted = await fir('Parça AŞ', 'Tedarikçi');
  tesisC = (await disGir('tesis1', 'Tesis Yetkilisi (Marina, Tersane, Çekek Sahası)', 'Tesis Yetkilisi', tesis)).c;
  tesis2C = (await disGir('tesis2', 'Tesis Yetkilisi (Marina, Tersane, Çekek Sahası)', 'Tesis Yetkilisi', tesis2)).c;
  const t = await disGir('ted1', 'Tedarikçi', 'Tedarikçi Kullanıcısı', ted); tedC = t.c; tedGizli = t.gizli;
  d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
  await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Tedarik Uzmanı',$3)`, [d.kimlik, o.K.ts, o.K.oy]);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('A8 Tesis (YG-297, YG-1575, YG-417, YG-554)', () => {
  it('talep, BLD-23, yanıt, takvim; gizlilik; başka tesis göremez; teslim onayı BLD-24', async () => {
    const c = await o.gir('ds'); const u = `/api/dosya/${d.kimlik}/tesis-talebi`; const T = { tesis, tur: 'Çekek Randevusu', hedef: '2026-12-01' };
    expect((await o.ist('POST', u, await o.gir('tu'), T)).statusCode).toBe(403);
    expect((await o.ist('POST', u, c, { ...T, tesis: ted })).statusCode).toBe(400);
    { // YG-1032: Saha Koordinatörü atanmışsa tesis işlemini o açar
      const ek = (await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Saha Koordinatörü',$3) RETURNING kimlik`, [d.kimlik, o.K.tu, o.K.ds])).rows[0].kimlik;
      expect((await o.ist('POST', u, c, T)).json().hata).toContain('Saha Koordinatörü');
      await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE kimlik = $1`, [ek]);
    }
    const r = await o.ist('POST', u, c, T); expect(r.statusCode, r.body).toBe(200);
    { // YG-1447: hedefi geçmiş yanıtsız işlem kırmızı; Dosya Sorumlusuna bir kez görev
      await o.sup.query(`UPDATE tesis_talebi SET hedef_tarih = current_date - 1 WHERE kimlik = $1`, [r.json().kimlik]);
      expect((await o.ist('GET', `/api/dosya/${d.kimlik}/tesis-talepleri`, c)).json().find((x: { kimlik: string }) => x.kimlik === r.json().kimlik).renk).toBe('Kırmızı');
      const { tesisTalepIsle } = await import('../src/portallar.js'); await tesisTalepIsle(o.db); await tesisTalepIsle(o.db);
      expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Tesis İşlemi Uyarısı' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(1);
      await o.sup.query(`UPDATE tesis_talebi SET hedef_tarih = '2026-12-01' WHERE kimlik = $1`, [r.json().kimlik]);
      expect(Array.isArray((await o.ist('GET', `/api/dosya/${d.kimlik}/firma-belge-uyarilari`, c)).json())).toBe(true); // YG-1447
      { // T-YG1447-YAZISMA: hızlı yazışma girişi; hedef tarih değişir, kayıt tutulur
        const yu = `/api/tesis-talebi/${r.json().kimlik}/yazisma`;
        expect((await o.ist('POST', yu, await o.gir('tu'), { kaynak: 'Firma', ozet: 'X' })).statusCode).not.toBe(200);
        expect((await o.ist('POST', yu, c, { kaynak: 'Firma' })).statusCode).toBe(400);
        // YG-1339: Çekek Randevusu yazışmasında izin numarası istenmez (Çalışma İzni kuralı aşağıdaki blokta).
        const w = await o.ist('POST', yu, c, { kaynak: 'Firma', ozet: 'Tesis randevuyu iki gün öteledi', yeniHedef: '2026-12-03' }); expect(w.statusCode, w.body).toBe(200);
        expect((await o.ist('GET', `/api/dosya/${d.kimlik}/tesis-talepleri`, c)).json().find((x: { kimlik: string }) => x.kimlik === r.json().kimlik).hedef_tarih).toBe('2026-12-03');
        const yl = (await o.ist('GET', `/api/tesis-talebi/${r.json().kimlik}/yazismalar`, c)).json(); expect(yl[0]).toMatchObject({ kaynak: 'Firma', eski_hedef: '2026-12-01', yeni_hedef: '2026-12-03', durum: 'Yanıt Bekliyor' });
        { const fs = await o.ist('GET', `/api/tesis-talebi/${r.json().kimlik}/firmaya-sor`, c); expect([200, 409]).toContain(fs.statusCode); if (fs.statusCode === 200) { expect(fs.json().metin).toContain('Çekek Randevusu'); expect(fs.json().metin).not.toContain('['); } } // MTN-8 BLD-107
        await o.sup.query(`UPDATE tesis_talebi SET hedef_tarih = '2026-12-01' WHERE kimlik = $1`, [r.json().kimlik]);
      }
    }
    const a = await o.ist('GET', '/api/tesis-portal/ana', tesisC);
    expect(a.statusCode, a.body).toBe(200); expect(a.json().bekleyen).toHaveLength(1);
    for (const y of ['firma_bedeli', 'genel_toplam', 'dosya_no', 'kisa_teknik']) expect(a.body).not.toContain(y);
    expect((await o.ist('GET', '/api/tesis-portal/ana', tesis2C)).json().bekleyen).toHaveLength(0);
    expect((await o.ist('POST', `/api/tesis-portal/talep/${r.json().kimlik}/yanit`, tesis2C, { izin: true, izinNo: 'X' })).json().hata).toBeDefined();
    { // YG-1339: izin numarası yalnız Çalışma İzni talebinde istenir; işletme izni tesisten beyan edilmez, LGM'nin tesis kaydından gelir.
      const ci = (await o.sup.query(`INSERT INTO tesis_talebi (dosya_ref, kurulus_ref, tur, hedef_tarih, olusturan_ref) VALUES ($1,$2,'Çalışma İzni','2026-12-20',$3) RETURNING kimlik`, [d.kimlik, tesis, o.K.ds])).rows[0].kimlik;
      expect((await o.ist('POST', `/api/tesis-portal/talep/${ci}/yanit`, tesisC, { izin: true })).statusCode).toBe(400);
      const ci2 = (await o.sup.query(`INSERT INTO tesis_talebi (dosya_ref, kurulus_ref, tur, hedef_tarih, olusturan_ref) VALUES ($1,$2,'Çalışma İzni','2026-12-21',$3) RETURNING kimlik`, [d.kimlik, tesis, o.K.ds])).rows[0].kimlik;
      expect((await o.ist('POST', `/api/tesis-talebi/${ci2}/yazisma`, await o.gir('ds'), { kaynak: 'Tesis', ozet: 'Tesis onayladı', durum: 'Onaylı' })).json().hata).toContain('izin numarasını');
      await o.sup.query(`UPDATE tesis_talebi SET durum = 'Geri Çekildi' WHERE kimlik = $1`, [ci2]);
      expect((await o.ist('POST', `/api/tesis-portal/talep/${ci}/yanit`, tesisC, { izin: true, izinNo: 'CI-7' })).json().durum).toBe('Onaylı');
      await o.sup.query(`INSERT INTO firma_tesisi (kurulus_ref, sira, tesis_kodu, ad, il, ilce, izin_turu, izin_no, izin_gecerlilik) VALUES ($1, 9, $2, 'Marina A Rıhtım', 'Muğla', 'Bodrum', 'Turizm İşletme Belgesi', 'TİB-1', '2027-12-31')`, [tesis, `T-${Date.now()}`]);
      const ds = await o.gir('ds'); const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/tesis-talepleri`, ds)).json() as { kimlik: string; isletme_izni: string }[];
      expect(l.find((x) => x.kimlik === ci)?.isletme_izni).toBe('Turizm İşletme Belgesi · TİB-1 · 31.12.2027');
    }
    expect((await o.ist('POST', `/api/tesis-portal/talep/${r.json().kimlik}/yanit`, tesisC, { izin: true, izinNo: 'M-1' })).json().durum).toBe('Onaylı');
    const b = (await o.ist('GET', '/api/tesis-portal/ana', tesisC)).json();
    expect(b.takvim[0]).toMatchObject({ tesis_izin_no: 'M-1' }); expect(b.yatlar[0].teslim).toBeNull();
    const m = (await o.sup.query(`SELECT ozet FROM bildirim WHERE olay_anahtari = $1 LIMIT 1`, [`bld23:${d.kimlik}:${tesis}`])).rows[0].ozet; expect(m).toContain('teslim edilmemesi'); expect(m).not.toContain('[');
    expect((await o.ist('POST', `/api/tesis-portal/dosya/${d.kimlik}/teslim-talebi`, tesis2C)).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/tesis-portal/dosya/${d.kimlik}/teslim-talebi`, tesisC)).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/tesis-portal/dosya/${d.kimlik}/teslim-talebi`, tesisC)).statusCode).toBe(409); // DNT-61: açık talep varken ikinci kart açılmaz
    const be = await yukle(tesis, tesisC);
    expect((await o.ist('POST', '/api/tesis-portal/fatura', tesisC, { talep: r.json().kimlik, no: 'F1', tarih: '2026-12-02', kalem: 'Bekleme ve Muhafaza', tutar: 100, belge: be })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/tesis-portal/fatura', tesisC, { talep: r.json().kimlik, no: 'F1', tarih: '2026-12-02', kalem: 'Bekleme ve Muhafaza', gun: 3, tutar: 100, belge: be })).statusCode).toBe(200);
    { const k = (await o.sup.query(`SELECT son_zaman FROM is_karti WHERE tur = 'Tesis Faturası Kontrolü' ORDER BY olusturma_zamani DESC LIMIT 1`)).rows[0]; const { gunSuresiBitis, tatilGunleri } = await import('../src/sure.js'); const bek = gunSuresiBitis(new Date(Date.now() + 8 * 86_400_000), new Date(), 'Normal', await tatilGunleri(o.db)).bitis; expect(Math.abs(new Date(k.son_zaman).getTime() - bek.getTime())).toBeLessThan(600_000); } // YG-887: 8 gün; hafta sonu/tatile denk gelirse iş gününe kayar
    expect((await o.ist('POST', '/api/tesis-portal/fatura', tesisC, { talep: r.json().kimlik, no: 'F1', tarih: '2026-12-02', kalem: 'Çekek', tutar: 100, belge: be })).statusCode).toBe(409);
    expect((await o.ist('POST', '/api/tesis-portal/kayit', tesisC, { tur: 'Tarife', baslik: 'T', belge: be })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/tedarikci-portal/ana', tesisC)).statusCode).toBe(404);
    const dg = await o.db.connect();
    try { await dg.query(`INSERT INTO teslim_kaydi (dosya_ref, teslim_eden_ref, durum) VALUES ($1,$2,'Teslim Edildi')`, [d.kimlik, o.K.ds]); const { tesisSerbestBirak } = await import('../src/portallar.js'); await tesisSerbestBirak(dg, d.kimlik, 'Sahip'); } finally { dg.release(); }
    const s = (await o.ist('GET', '/api/tesis-portal/ana', tesisC)).json().yatlar[0]; expect(s.teslim).toBe('Teslim Edildi'); expect(s.serbest_birakma_kodu).toMatch(/^\d{6}$/);
    expect((await o.sup.query(`SELECT ozet FROM bildirim WHERE olay_anahtari = $1 LIMIT 1`, [`bld24:${d.kimlik}`])).rows[0].ozet).toContain(s.serbest_birakma_kodu);
  });
});
describe('A9 Tedarikçi (YG-298, YG-1088, YG-1577)', () => {
  it('teklif talebi, yanıt, 30 gün; sipariş kod ile kabul; giriş kabulden sonra; sevk, fatura; müşteri görünmez', async () => {
    const ts = await o.gir('ts');
    const t = await o.ist('POST', `/api/dosya/${d.kimlik}/teklif-talebi`, ts, { tedarikci: ted, sonZaman: new Date(Date.now() + 86_400_000).toISOString(), kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 2, birim: 'adet' }] });
    expect(t.statusCode, t.body).toBe(200);
    { // T3-106: geçmiş veya geçersiz yanıt son zamanı reddedilir.
      const g0 = await o.ist('POST', `/api/dosya/${d.kimlik}/teklif-talebi`, ts, { tedarikci: ted, sonZaman: new Date(Date.now() - 3_600_000).toISOString(), kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 2, birim: 'adet' }] });
      expect(g0.statusCode).toBe(400); expect(g0.json().hata).toContain('şimdiden sonra');
      expect((await o.ist('POST', `/api/dosya/${d.kimlik}/teklif-talebi`, ts, { tedarikci: ted, sonZaman: 'yarın', kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 2, birim: 'adet' }] })).statusCode).toBe(400); }
    const a = await o.ist('GET', '/api/tedarikci-portal/ana', tedC);
    expect(a.statusCode, a.body).toBe(200); expect(a.body).not.toContain('Sahip'); expect(a.body).not.toContain('Yat ');
    const k = a.json().talepler[0].kalemler[0].kimlik;
    expect((await o.ist('POST', `/api/tedarikci-portal/talep/${t.json().kimlik}/yanit`, tedC, { kalemler: [] })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/tedarikci-portal/talep/${t.json().kimlik}/yanit`, tedC, { kalemler: [{ kimlik: k, fiyat: 100, sure: null }] })).statusCode).toBe(400); // DNT-89: boş teslim süresi kabul edilmez
    { // DNT-59: eşzamanlı iki yanıttan yalnız biri işler; ikinci yanıt fiyatın üzerine yazmaz.
      const r2 = await Promise.all([100, 1].map((fiyat) => o.ist('POST', `/api/tedarikci-portal/talep/${t.json().kimlik}/yanit`, tedC, { kalemler: [{ kimlik: k, fiyat, sure: 5 }] })));
      expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]); expect(r2.find((x) => x.statusCode === 200)!.json().gecerlilik).toBeDefined();
      const kazanan = r2[0]!.statusCode === 200 ? 100 : 1;
      expect(Number((await o.sup.query(`SELECT birim_fiyat_eur FROM tedarikci_teklif_kalemi WHERE kimlik = $1`, [k])).rows[0].birim_fiyat_eur)).toBe(kazanan);
      await o.sup.query(`UPDATE tedarikci_teklif_kalemi SET birim_fiyat_eur = 100 WHERE kimlik = $1`, [k]); }
    { // T3-107: sıfır fiyat reddedilir; yanıt son zamana kadar açıkça düzeltilir.
      const u = `/api/tedarikci-portal/talep/${t.json().kimlik}/yanit`;
      expect((await o.ist('POST', u, tedC, { kalemler: [{ kimlik: k, fiyat: 50, sure: 5 }] })).statusCode).toBe(409);
      const z = await o.ist('POST', u, tedC, { duzeltme: true, kalemler: [{ kimlik: k, fiyat: 0, sure: 5 }] }); expect(z.statusCode).toBe(400); expect(z.json().hata).toContain('sıfırdan büyük');
      const dz = await o.ist('POST', u, tedC, { duzeltme: true, kalemler: [{ kimlik: k, fiyat: 100, sure: 5 }] }); expect(dz.statusCode, dz.body).toBe(200); expect(dz.json().duzeltme).toBe(true); }
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/teklif-talepleri`, ts)).json()[0].kalemler[0].teslim_suresi_gun).toBe(5);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/teklif-karsilastirma`, ts)).json()[0]).toMatchObject({ kdvHaric: 200, teslimGun: 5, enDusuk: true, eksikFiyat: false, onayMakami: 'Ticari İşler Direktörü' }); // YG1590-KARSILASTIRMA
    { // T3-108: geçmiş ve biçimsiz sipariş teslim tarihi alan adıyla reddedilir.
      const S0 = (teslimTarihi: string) => o.ist('POST', `/api/dosya/${d.kimlik}/siparis`, ts, { tedarikci: ted, teklifRef: t.json().talepNo, kullanim: 'K', teslimTarihi, teslimYeri: 'Y', olcut: 'Ö', gerekce: 'G', kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 2, birim: 'adet', bedel: 100 }] });
      const g1 = await S0(istanbulBugun(new Date(Date.now() - 5 * 86_400_000))); expect(g1.statusCode).toBe(400); expect(g1.json().hata).toContain('Teslim Tarihi');
      expect((await S0('yarın')).json().hata).toContain('Teslim Tarihini'); }
    { // T3-154: seçilen tedarikçi teklifiyle sipariş: kalem tanımı, birim bedeli ve miktar teklifle tutmalı; başka tedarikçinin teklifi seçilemez.
      const S1 = (x: object) => o.ist('POST', `/api/dosya/${d.kimlik}/siparis`, ts, { talep: t.json().kimlik, kullanim: 'K', teslimTarihi: istanbulBugun(new Date(Date.now() + 7 * 86_400_000)), teslimYeri: 'Y', olcut: 'Ö', gerekce: 'G', kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 2, birim: 'adet', bedel: 100 }], ...x });
      expect((await S1({ kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 2, birim: 'adet', bedel: 90 }] })).json().hata).toContain('birim bedeli');
      expect((await S1({ kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 3, birim: 'adet', bedel: 100 }] })).json().hata).toContain('miktarı aşamaz');
      expect((await S1({ kalemler: [{ tanim: 'Vana', parcaNo: 'V1', miktar: 1, birim: 'adet', bedel: 100 }] })).json().hata).toContain('teklifte yoktur');
      expect((await S1({ tedarikci: tesis })).json().hata).toContain('başka tedarikçiye');
      const tl = (await o.ist('GET', `/api/dosya/${d.kimlik}/teklif-talepleri`, ts)).json()[0]; expect(tl).toMatchObject({ kurulus_ref: ted }); expect(tl.kalemler[0].uretici_parca_no).toBe('P1'); }
    const s = await o.ist('POST', `/api/dosya/${d.kimlik}/siparis`, ts, { talep: t.json().kimlik /* T3-154: tedarikçi ve teklif no tekliften */, kullanim: 'K', teslimTarihi: istanbulBugun(new Date(Date.now() + 7 * 86_400_000)) /* YG-868: kısa terminli */, teslimYeri: 'Y', olcut: 'Ö', gerekce: 'G', kalemler: [{ tanim: 'Pompa', parcaNo: 'P1', miktar: 2, birim: 'adet', bedel: 100 }] });
    expect(s.statusCode, s.body).toBe(200);
    const sid = s.json().kimlik; const kr = await o.kart('Tedarik Siparişi', sid);
    expect((await o.ist('GET', '/api/tedarikci-portal/ana', tedC)).json().siparisler).toHaveLength(0);
    await o.karar(kr.kimlik, 'tym', 'Onaya Gönder'); await o.karar(kr.kimlik, 'to', 'Onaya Gönder'); await o.karar(kr.kimlik, 'tid', 'Onayla');
    { const u = `/api/tedarik-siparisi/${sid}/islak-imza-kabul`; // YG-224, K-139: ıslak imzalı kabulü yalnız siparişi hazırlayan girer; teslim, gerekçe ve dosya belgesi zorunlu
      expect((await o.ist('POST', u, await o.gir('tid'), { teslim: istanbulBugun(new Date(Date.now() + 10 * 86_400_000)), gerekce: 'X' })).statusCode).toBe(404);
      expect((await o.ist('POST', u, ts, { gerekce: 'Erişim yok' })).statusCode).toBe(400); expect((await o.ist('POST', u, ts, { teslim: istanbulBugun(new Date(Date.now() + 10 * 86_400_000)), gerekce: 'Erişim yok' })).statusCode).toBe(400); }
    const G = { satir: 1, miktar: 2, lot: 'L1', irsaliye: 'İ1', bekletmeYeri: ted }; // T3-149: bekletme yeri dosyanın firması, tesisi veya sipariş tedarikçisi
    expect((await o.ist('POST', `/api/siparis/${sid}/giris`, ts, G)).json().hata).toContain('kabul');
    const be = await yukle(ted, tedC);
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/sevk`, tedC, { tarih: '2026-12-01', irsaliye: 'İ', tasiyici: 'T', lot: 'L', belge: be })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/yanit`, tedC, { kabul: true, kod: '000000', teslim: istanbulBugun(new Date(Date.now() + 10 * 86_400_000)) })).statusCode).toBe(401);
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/yanit`, tedC, { kabul: false })).statusCode).toBe(400);
    // T3-108: tedarikçinin geçmiş veya biçimsiz söz verilen teslim tarihi reddedilir.
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/yanit`, tedC, { kabul: true, kod: '000000', teslim: istanbulBugun(new Date(Date.now() - 2 * 86_400_000)) })).json().hata).toContain('bugün veya sonrası');
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/yanit`, tedC, { kabul: true, kod: '000000', teslim: 'yarın' })).json().hata).toContain('Teslim Tarihini');
    await o.sup.query(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = 'ted1@deneme.yatonet.local'`);
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/yanit`, tedC, { kabul: true, kod: totpKodu(tedGizli, suankiAdim()), teslim: istanbulBugun(new Date(Date.now() + 10 * 86_400_000)) })).json().yanit).toBe('Kabul');
    { // DNT-60: başka kayda bağlı belge sevke eklenemez.
      const yabanci = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Yabancı','Fatura','Gizli','Kuruluş',gen_random_uuid()::text,'Sistem',current_date,$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
      expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/sevk`, tedC, { tarih: '2026-12-01', irsaliye: 'İ', tasiyici: 'T', lot: 'L', belge: yabanci })).statusCode).toBe(400);
      expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/fatura`, tedC, { no: 'FX', tarih: '2026-12-05', tutar: 200, belge: yabanci })).statusCode).toBe(400); }
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/sevk`, tedC, { tarih: istanbulBugun(new Date(Date.now() + 3 * 86_400_000)), irsaliye: 'İ', tasiyici: 'T', lot: 'L', belge: be })).json().hata).toContain('bugün veya öncesi'); // T3-108
    { // T3-109: aynı anda iki sevk bildirimi tek kayıt oluşturur.
      const r2 = await Promise.all([1, 2].map(() => o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/sevk`, tedC, { tarih: '2026-12-01', irsaliye: 'İ', tasiyici: 'T', lot: 'L', belge: be })));
      expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]);
      expect(Number((await o.sup.query(`SELECT count(*) n FROM tedarik_sevki WHERE siparis_ref = $1`, [sid])).rows[0].n)).toBe(1); }
    expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid}/fatura`, tedC, { no: 'F1', tarih: '2026-12-05', tutar: 200, belge: be })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/siparis/${sid}/giris`, ts, G)).statusCode).toBe(200);
    { // T3-149: dosyayla ilgisi olmayan tesis bekletme yeri seçilemez; seçenekler dosyanın bekletme yerleridir.
      expect((await o.ist('POST', `/api/siparis/${sid}/giris`, ts, { ...G, irsaliye: 'İ9', bekletmeYeri: tesis2 })).json().hata).toContain('Bekletme yerini listeden');
      const by = (await o.ist('GET', `/api/dosya/${d.kimlik}/siparisler`, ts)).json().bekletmeYerleri; expect(by.map((x: any) => x.kimlik)).toContain(ted); expect(by.map((x: any) => x.kimlik)).not.toContain(tesis2); }
    { // T3-132: giriş satırı seçilir ve kalan miktar kararı bekleyen girişle düşer; tedarikçi reddinde Tedarik Uzmanına görev açılır, sipariş iptal edilir.
      const lv = (await o.ist('GET', `/api/dosya/${d.kimlik}/siparisler`, ts)).json();
      expect(lv.kalemler.find((k: any) => k.siparis_ref === sid && k.satir_no === 1)).toMatchObject({ urun_tanimi: 'Pompa' }); expect(Number(lv.kalemler.find((k: any) => k.siparis_ref === sid).kalan)).toBe(0);
      const s2 = await o.ist('POST', `/api/dosya/${d.kimlik}/siparis`, ts, { tedarikci: ted, teklifRef: t.json().talepNo, kullanim: 'K', teslimTarihi: istanbulBugun(new Date(Date.now() + 7 * 86_400_000)), teslimYeri: 'Y', olcut: 'Ö', gerekce: 'G', kalemler: [{ tanim: 'Conta', parcaNo: 'C1', miktar: 1, birim: 'adet', bedel: 10 }] });
      expect(s2.statusCode, s2.body).toBe(200); const sid2 = s2.json().kimlik;
      { const k2 = await o.kart('Tedarik Siparişi', sid2); await o.karar(k2.kimlik, 'tym', 'Onaya Gönder'); await o.karar(k2.kimlik, 'to', 'Onaya Gönder'); await o.karar(k2.kimlik, 'tid', 'Onayla'); }
      expect((await o.ist('POST', `/api/siparis/${sid2}/iptal`, ts)).statusCode).toBe(409); // kabul edilmemiş olsa da yanıtsız sipariş iptal edilmez
      { // Statik 15: doğrulama uygulaması tanımlı olmayan hesapta ileti yanlış kod değil eksik kurulumdur.
        const eski = (await o.sup.query(`SELECT totp_gizli_sifreli g FROM kullanici_hesabi WHERE e_posta = 'ted1@deneme.yatonet.local'`)).rows[0].g;
        await o.sup.query(`UPDATE kullanici_hesabi SET totp_gizli_sifreli = NULL WHERE e_posta = 'ted1@deneme.yatonet.local'`);
        const r = await o.ist('POST', `/api/tedarikci-portal/siparis/${sid2}/yanit`, tedC, { kabul: true, kod: '123456', teslim: istanbulBugun(new Date(Date.now() + 5 * 86_400_000)) });
        expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('doğrulama uygulaması tanımlı olmadığından');
        await o.sup.query(`UPDATE kullanici_hesabi SET totp_gizli_sifreli = $1 WHERE e_posta = 'ted1@deneme.yatonet.local'`, [eski]); }
      expect((await o.ist('POST', `/api/tedarikci-portal/siparis/${sid2}/yanit`, tedC, { kabul: false, gerekce: 'Stok yok' })).json().yanit).toBe('Ret');
      const rk = await o.kart('Sipariş Kabul Edilmedi', sid2); expect(rk).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ts }); expect(rk.ozet).toContain('Stok yok');
      expect((await o.ist('GET', `/api/dosya/${d.kimlik}/siparisler`, ts)).json().siparisler.find((x: any) => x.kimlik === sid2)).toMatchObject({ tedarikci_kabul: 'Ret', tedarikci_red_gerekcesi: 'Stok yok' });
      expect((await o.ist('POST', `/api/siparis/${sid2}/iptal`, await o.gir('tid'))).statusCode).toBe(403);
      expect((await o.ist('POST', `/api/siparis/${sid2}/iptal`, ts)).json()).toMatchObject({ tamam: true });
      expect((await o.sup.query(`SELECT statu FROM tedarik_siparisi WHERE kimlik = $1`, [sid2])).rows[0].statu).toBe('İptal');
      expect((await o.kart('Sipariş Kabul Edilmedi', sid2)).durum).not.toBe('Bekliyor');
      expect((await o.ist('POST', `/api/siparis/${sid2}/iptal`, ts)).statusCode).toBe(409); }
    // YG-1623, YG-1076: tedarikçi işin sigortasını, hasar dosya numarasını ve onarım firmasını görmez.
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, sigorta_hasar_dosya_no, olusturan_ref) VALUES ($1,'Gizli Sigorta AŞ','HSR-99117',$2) ON CONFLICT DO NOTHING`, [d.kimlik, o.K.ds]);
    const gf = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-GZL1','Gizli Onarım Ltd','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'Y','K',$4)`, [`${d.dosyaNo}-ON91`, d.kimlik, gf, o.K.ds]);
    const tb = (await o.ist('GET', '/api/tedarikci-portal/ana', tedC)).body;
    for (const x of ['HSR-99117', 'Gizli Sigorta AŞ', 'Gizli Onarım Ltd', d.dosyaNo]) expect(tb, x).not.toContain(x);
    expect((await o.ist('POST', `/api/tedarikci-portal/talep/${t.json().kimlik}/yanit`, tesisC, {})).statusCode).toBe(404);
  });
});

describe('iş programından tesis işlemleri (YG-1447)', () => {
  it('iş emri yayımında yatın bulunduğu tesise saha girişi ve gerekiyorsa çalışma izni satırı açılır; ikinci kez açılmaz; tesis yoksa açılmaz', async () => {
    const d2 = await o.dosyaAc();
    const firma = (await o.sup.query(`SELECT kimlik FROM kurulus WHERE kayit_rolu = 'Çözüm Ortağı' LIMIT 1`)).rows[0]?.kimlik ?? ted;
    const ie = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, baslangic_tarihi, calisma_izni_gerekli) VALUES ($1,'ON',$2,$3,'Y','K','İç Onayda',$4,'2026-12-10',true) RETURNING kimlik, is_emri_no, dosya_ref`, [`${d2.dosyaNo}-IE-ON01`, d2.kimlik, firma, o.K.ds])).rows[0];
    const c = await o.db.connect();
    try {
      expect(await isProgramiTesisSatirlari(c, ie)).toBe(0); // bulunduğu tesis kayıtlı değil
      const ft = (await o.sup.query(`SELECT kimlik FROM firma_tesisi WHERE kurulus_ref = $1 ORDER BY sira LIMIT 1`, [tesis])).rows[0]?.kimlik
        ?? (await o.sup.query(`INSERT INTO firma_tesisi (kurulus_ref, sira, tesis_kodu, ad) SELECT kimlik, 1, sicil_no || '-T01', ticari_unvan FROM kurulus WHERE kimlik = $1 RETURNING kimlik`, [tesis])).rows[0].kimlik;
      await o.sup.query(`UPDATE dosya SET bulundugu_tesis_ref = $2 WHERE kimlik = $1`, [d2.kimlik, ft]);
      expect(await isProgramiTesisSatirlari(c, ie)).toBe(2);
      expect(await isProgramiTesisSatirlari(c, ie)).toBe(0);
    } finally { c.release(); }
    const l = (await o.sup.query(`SELECT tur, hedef_tarih::text, durum FROM tesis_talebi WHERE dosya_ref = $1`, [d2.kimlik])).rows;
    expect(l.every((x: any) => x.durum === 'Yanıt Bekliyor')).toBe(true);
    expect(l.map((x: any) => `${x.tur} ${x.hedef_tarih}`).sort()).toEqual(['Saha Girişi 2026-12-10', 'Çalışma İzni 2026-12-10']);
  });
});

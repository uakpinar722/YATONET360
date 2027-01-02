import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kapsam6502, kosulEngeli, mutabakatIsle, otomatikKabulKontrolu, sigortaBildirimEngeli, yurtDisiAvans } from '../src/onay_ek.js';
import { mutabakatTanim } from '../src/belge_uret.js';
import { GMO_KALEMLERI, gmoCarpan, gmoMaliyet } from '../src/teklif.js';
import { ekTeklifSuresiUygula } from '../src/sure_uzatim.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', mfm: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', hud: 'Hukuk, Risk ve Uyum Direktörü' };
let o: Ortam; let say = 0;
const dosya = async () => { const d = await o.dosyaAc({}, {}); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE dosya_ref <> $1 AND bitis_zamani IS NULL`, [d.kimlik]); return d; };
const sigortali = async (ad = 'Sigorta A') => { const d = await dosya(); await o.sup.query(`UPDATE dosya SET dosya_niteligi = 'Sigorta bağlantılı', musteri_turu = 'Sigorta Şirketi' WHERE kimlik = $1`, [d.kimlik]); await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, olusturan_ref) VALUES ($1,$2,$3) ON CONFLICT (dosya_ref) DO UPDATE SET sigortaci_adi = EXCLUDED.sigortaci_adi`, [d.kimlik, ad, o.K.ds]); return d; };
const teklif = async (d: { kimlik: string; dosyaNo: string }, g: { muhatap?: string; karar?: string; statu?: string; kalem?: [string, number, string][] } = {}) => {
  const kl = g.kalem ?? [['Malzeme', 1000, 'Onaylandı']]; const top = kl.reduce((a, k) => a + k[1], 0);
  const c = (await o.sup.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, durum, hazirlayan_ref) VALUES ($1,$2,'Onaylı',$3) RETURNING kimlik`, [d.kimlik, ++say, o.K.tu])).rows[0].kimlik;
  const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, cetvel_ref, teklif_muhatabi, kdv_orani, statu, karar, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, hazirlayan_ref) VALUES ($1,$2,$3,$4,20,$5,$6,$7,0,$7,$8) RETURNING kimlik`, [`${d.dosyaNo}-T${say}`, d.kimlik, c, g.muhatap ?? 'Sigorta Şirketi', g.statu ?? 'Karar', g.karar ?? 'Kısmi Onay', top, o.K.ts])).rows[0].kimlik as string;
  let n = 0; for (const [bt, tu, du] of kl) await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_satis_fiyati_eur, tutar_eur, onay_durumu) VALUES ($1,$2,'K','Onarım',$3,1,'adet',$4,$4,$5)`, [t, ++n, bt, tu, du]);
  return t;
};
const belge = async (d: string) => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'K','Gizli','Dosya',$2,'Sistem',current_date,$3) RETURNING kimlik`, [`B-${Math.random()}`, d, o.K.ds])).rows[0].kimlik as string;

beforeAll(async () => { o = await ortamKur('yatonet360_test40', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('sigorta (YG-450, YG-449, YG-062, YG-454)', () => {
  it('hasar no sonradan girilir', async () => {
    const d = await sigortali(); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/hasar-no`, ds, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/hasar-no`, ds, { no: 'H-77' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT sigorta_hasar_dosya_no n FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [d.kimlik])).rows[0].n).toBe('H-77');
  });
  it('LGM kullanıcısı YATONET 360 kanalıyla belgesiz sigorta onayı giremez', async () => {
    const d = await sigortali(); const t = await teklif(d, { statu: 'Gönderildi', karar: undefined });
    const r = await o.ist('POST', `/api/teklif/${t}/sigorta-karar`, await o.gir('ds'), { karar: 'Tam Onay', kanal: 'YATONET 360', yetkili: 'Y' }); expect(r.statusCode).toBe(400); expect(r.json().hata).toContain('yazılı');
  });
  it('süre dolumuyla kabul geri alınır; iş emri varsa alınmaz; kontrol görevi açılır', async () => {
    const d = await sigortali(); const t = await teklif(d, { karar: 'Tam Onay' }); const u = `/api/teklif/${t}/otomatik-kabul-geri`;
    expect((await o.ist('POST', u, await o.gir('tid'), { gerekce: 'G' })).json().hata).toContain('süre dolumuyla');
    await o.sup.query(`INSERT INTO sigorta_onayi (dosya_ref, teklif_ref, karar, onaylanan_tutar_eur, onay_kanali, onay_tarihi, onaylayan_yetkili, kaydi_yapan_ref) VALUES ($1,$2,'Süre Dolumu Kabulü',1000,'Çerçeve Sözleşme Süresi',now(),'S',$3)`, [d.kimlik, t, o.K.ts]);
    await o.sup.query(`UPDATE fiyat_teklifi SET karar = 'Süre Dolumu Kabulü' WHERE kimlik = $1`, [t]);
    await otomatikKabulKontrolu(o.db, { kimlik: t, teklif_no: 'T', dosya_ref: d.kimlik }, o.K.ds!);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Otomatik Kabul Kontrolü' AND nesne_kimligi = $1`, [t])).rowCount).toBe(1);
    expect((await o.ist('POST', u, await o.gir('ds'), { gerekce: 'G' })).statusCode).toBe(403);
    expect((await o.ist('POST', u, await o.gir('tid'), { gerekce: 'Yanlış tarih' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu, karar FROM fiyat_teklifi WHERE kimlik = $1`, [t])).rows[0]).toEqual({ statu: 'Gönderildi', karar: null });
    // DNT-33: geri alındıktan sonra sigortanın verdiği gerçek karar ikinci istekle silinmez.
    await o.sup.query(`UPDATE fiyat_teklifi SET statu = 'Karar', karar = 'Tam Onay' WHERE kimlik = $1`, [t]);
    expect((await o.ist('POST', u, await o.gir('tid'), { gerekce: 'Tekrar' })).statusCode).toBe(409);
    expect((await o.sup.query(`SELECT karar FROM fiyat_teklifi WHERE kimlik = $1`, [t])).rows[0].karar).toBe('Tam Onay');
  });
  it('çelişen bulgu sigortaya bildirilmeden kapı kapalı', async () => {
    const d = await sigortali(); expect(await sigortaBildirimEngeli(o.db, d.kimlik)).toBeNull();
    const bu = (await o.sup.query(`INSERT INTO bulgu (bulgu_no, dosya_ref, konum_referansi, aciklama, bulgu_etiketi, bilgi_turu, hasar_onem_derecesi, yonlendirme, yonlendirme_sorumlu_ref, yonlendirme_hedef_tarihi, beyanla_celisen, olusturan_ref) VALUES ($1,$2,'K','A','Hasar','İlk Gözlem','Kritik','Onarım',$3,'2099-01-01',true,$3) RETURNING kimlik`, [`B-${d.dosyaNo}`, d.kimlik, o.K.tu])).rows[0].kimlik;
    expect(await sigortaBildirimEngeli(o.db, d.kimlik)).toContain('bildirim');
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, sahip_kullanici_ref, nesne_turu, nesne_kimligi) VALUES ('Sigorta Bildirimi','gorev','S',$1,'Bulgu',$2)`, [o.K.ds, bu]);
    expect((await o.ist('POST', `/api/bulgu/${bu}/sigorta-bildirimi`, await o.gir('ds'), {})).statusCode).toBe(200);
    expect((await o.kart('Sigorta Bildirimi', bu)).durum).toBe('Tamamlandı'); // DNT-142
    expect(await sigortaBildirimEngeli(o.db, d.kimlik)).toBeNull();
  });
});

describe('ret ve onaylanmayan kalemler (YG-150, YG-206)', () => {
  it('kısmi onayda yalnız onaylanmayan kalemlerden yat sahibine teklif; ikinci kez açılmaz', async () => {
    const d = await sigortali(); const t = await teklif(d, { kalem: [['Malzeme', 700, 'Onaylandı'], ['İşçilik', 300, 'Onaylanmadı']] }); const ts = await o.gir('ts');
    expect((await o.ist('POST', `/api/teklif/${t}/onaylanmayan-teklif`, await o.gir('ds'))).statusCode).toBe(403);
    const r = await o.ist('POST', `/api/teklif/${t}/onaylanmayan-teklif`, ts); expect(r.statusCode, r.body).toBe(200); expect(r.json().tutar).toBe(300);
    expect((await o.sup.query(`SELECT teklif_muhatabi, genel_toplam_eur FROM fiyat_teklifi WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ teklif_muhatabi: 'Yat Sahibi', genel_toplam_eur: '360.00' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [t])).rows[0].n).toBe(2);
    expect((await o.ist('POST', `/api/teklif/${t}/onaylanmayan-teklif`, ts)).statusCode).toBe(409);
  });
  it('DNT-33: aynı anda iki istek tek ayrı teklif açar', async () => {
    const d = await sigortali(); const t = await teklif(d, { kalem: [['Malzeme', 700, 'Onaylandı'], ['İşçilik', 300, 'Onaylanmadı']] }); const ts = await o.gir('ts');
    const r = await Promise.all([1, 2].map(() => o.ist('POST', `/api/teklif/${t}/onaylanmayan-teklif`, ts)));
    expect(r.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM fiyat_teklifi WHERE ana_teklif_ref = $1`, [t])).rows[0].n).toBe(1);
  });
  it('sigorta reddinde üç seçenek', async () => {
    const d = await sigortali(); const t = await teklif(d, { karar: 'Ret', kalem: [['Malzeme', 100, 'Onaylanmadı']] }); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/teklif/${t}/ret-secenegi`, ds, { secim: 'Bilmem' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/teklif/${t}/ret-secenegi`, ds, { secim: 'Kapanış' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Dosya Kapanışı' AND nesne_kimligi = $1`, [d.kimlik])).rowCount).toBe(1);
  });
});

describe('koşullu onay (YG-157)', () => {
  it('açık koşul iş emrini durdurur; kanıtla kapanır; GMY risk kabulü istisna', async () => {
    const d = await dosya(); const t = await teklif(d, { muhatap: 'Yat Sahibi', karar: 'Koşullu Onay' }); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/teklif/${t}/kosul`, ds, { eylem: 'E' })).statusCode).toBe(400);
    const P = { eylem: 'Klas onayı', sorumlu: o.K.ds, son: '2099-01-01', gerceklesmezse: 'İş başlamaz' };
    expect((await o.ist('POST', `/api/teklif/${t}/kosul`, ds, { ...P, son: '01.01.2099' })).statusCode).toBe(400); // DNT-33
    expect((await o.ist('POST', `/api/teklif/${t}/kosul`, ds, { ...P, sorumlu: 'yok-boyle-kisi' })).statusCode).toBe(400);
    const a = await o.ist('POST', `/api/teklif/${t}/kosul`, ds, P); expect(a.statusCode, a.body).toBe(200);
    expect(await kosulEngeli(o.db, d.kimlik, 'ON')).toContain('Koşullu'); expect(await kosulEngeli(o.db, d.kimlik, 'KN')).toBeNull();
    expect((await o.ist('POST', `/api/teklif-kosulu/${a.json().kimlik}/kapat`, ds, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/teklif-kosulu/${a.json().kimlik}/kapat`, ds, { belge: await belge(d.kimlik) })).statusCode).toBe(200);
    expect(await kosulEngeli(o.db, d.kimlik, 'ON')).toBeNull();
    const b = await o.ist('POST', `/api/teklif/${t}/kosul`, ds, P);
    expect((await o.ist('POST', `/api/teklif-kosulu/${b.json().kimlik}/risk-kabulu`, ds, { gerekce: 'Acil' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/teklif-kosulu/${b.json().kimlik}/risk-kabulu`, ds, { gerekce: 'Acil' })).statusCode).toBe(409); // DNT-33: ikinci onay kartı açılmaz
    expect((await o.ist('POST', `/api/teklif-kosulu/${a.json().kimlik}/risk-kabulu`, ds, { gerekce: 'Acil' })).statusCode).toBe(409); // kapanmış koşul
    const k = await o.kart('Koşul Risk Kabulü', b.json().kimlik); expect((await o.karar(k.kimlik, 'gmy', 'Onayla')).statusCode).toBe(200);
    expect(await kosulEngeli(o.db, d.kimlik, 'ON')).toBeNull();
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/kosullar`, ds)).json()).toHaveLength(2);
  });
});

describe('kesin teslim, protokol, yurt dışı, 6502', () => {
  it('YG-215: kesin tarih GMY onayına gider', async () => {
    const d = await dosya(); const ds = await o.gir('ds');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesin-teslim`, ds, { tarih: '2099-01-01' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesin-teslim`, ds, { tarih: '2099-13-45', gecikmeBedeli: 100 })).statusCode).toBe(400); // DNT-33
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesin-teslim`, ds, { tarih: '2099-01-01', gecikmeBedeli: 100 })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/kesin-teslim`, ds, { tarih: '2099-02-01', gecikmeBedeli: 100 })).statusCode).toBe(409); // DNT-33: onaydaki öneri ezilmez
    const k = await o.kart('Kesin Teslim Tarihi', d.kimlik); await o.karar(k.kimlik, 'gmy', 'Onayla');
    expect((await o.sup.query(`SELECT kesin_teslim_durumu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].kesin_teslim_durumu).toBe('Onaylandı');
  });
  it('YG-225: e-imzada belge zorunlu; sigorta alındı tarihli; YATONET kanalı ONY-05 açar', async () => {
    const d = await dosya(); const ds = await o.gir('ds'); await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'd@p.local' WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik]); const u = `/api/dosya/${d.kimlik}/degisiklik`; const P = { tur: 'İlave İş', mevcut: 'M', onerilen: 'Ö', bedelFarki: 200, yeniToplam: 1200 };
    expect((await o.ist('POST', u, ds, { ...P, kanal: 'E-imza' })).json().hata).toContain('İmzalı');
    expect((await o.ist('POST', u, ds, { ...P, kanal: 'YATONET 360', ekSure: -5 })).statusCode).toBe(400); // DNT-33
    expect((await o.ist('POST', u, ds, { ...P, kanal: 'YATONET 360', sigortaOnayi: 'Alındı' })).json().hata).toContain('tarihini');
    const e = await o.ist('POST', u, ds, { ...P, kanal: 'E-imza', belge: await belge(d.kimlik) }); expect(e.statusCode).toBe(200);
    const r = await o.ist('POST', u, ds, { ...P, kanal: 'YATONET 360', sigortaOnayi: 'Alındı', sigortaTarih: '2026-11-01' }); expect(r.statusCode, r.body).toBe(200);
    const on = (await o.sup.query(`SELECT t.ony_kod, t.metin FROM degisiklik_protokolu p JOIN onay_talebi t ON t.kimlik = p.onay_talebi_ref WHERE p.kimlik = $1`, [r.json().kimlik])).rows[0]; expect(on.ony_kod).toBe('ONY-05'); expect(on.metin).toContain('1.200,00');
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/degisiklikler`, ds)).json().map((x: { durum: string }) => x.durum)).toEqual(['Onaylandı', 'Onay Bekliyor']);
  });
  it('SÜ-1, SÜ-2: onaylı süre uzatımı ve ek süreli Ek Fiyat Teklifi kesin teslim tarihini bir kez kaydırır', async () => {
    const d = await dosya(); const ds = await o.gir('ds'); const kt = async () => (await o.sup.query(`SELECT kesin_teslim_tarihi::text t FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].t;
    await o.sup.query(`UPDATE dosya SET kesin_teslim_tarihi = '2099-01-01', kesin_teslim_durumu = 'Onaylandı' WHERE kimlik = $1`, [d.kimlik]);
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/degisiklik`, ds, { tur: 'Süre Uzatımı', mevcut: 'M', onerilen: 'Ö', ekSure: 10, kanal: 'E-imza', belge: await belge(d.kimlik) }); expect(r.statusCode, r.body).toBe(200);
    expect(await kt()).toBe('2099-01-11');
    expect((await o.sup.query(`SELECT kesin_teslim_durumu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].kesin_teslim_durumu).toBe('Onayda'); // onaylı tarih yeniden GMY onayına
    const k = await o.kart('Kesin Teslim Tarihi', d.kimlik); expect(k.ozet).toContain('01.01.2099 → 11.01.2099'); await o.karar(k.kimlik, 'gmy', 'Onayla');
    expect((await o.sup.query(`SELECT kesin_teslim_durumu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].kesin_teslim_durumu).toBe('Onaylandı');
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Süre Uzatımı Uygulandı' AND nesne_kimligi = $1`, [d.kimlik])).rowCount).toBe(1);
    const t = await teklif(d, { muhatap: 'Yat Sahibi', karar: 'Tam Onay' });
    await o.sup.query(`UPDATE fiyat_teklifi SET teklif_turu = 'Ek Fiyat Teklifi', ek_sure_gun = 5 WHERE kimlik = $1`, [t]);
    await ekTeklifSuresiUygula(o.db, t, null); await ekTeklifSuresiUygula(o.db, t, null);
    expect(await kt()).toBe('2099-01-16');
  });
  it('YG-1461: işaret Hukuk görevi açar; avans masraf + kalanın yarısı', async () => {
    const d = await dosya();
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi`, await o.gir('tu'), {})).statusCode).toBe(403); // DNT-128
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi`, await o.gir('ds'), {}); expect(r.json().uyari).toContain('Genel Müdür');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi`, await o.gir('ds'), {})).statusCode).toBe(409);
    expect((await o.kart('Ulaşım Planı', d.kimlik))?.durum).toBe('Bekliyor'); // DNT-128: aktif dosyada işaretlenince ulaşım planı görevi
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Yurt Dışı İzin Kontrolü' AND nesne_kimligi = $1`, [d.kimlik])).rowCount).toBe(1);
    { const ik = await o.kart('Yurt Dışı Talep İstisnası', d.kimlik); expect((await o.karar(ik.kimlik, 'gmy', 'Onaya Gönder')).statusCode).toBe(200); expect((await o.karar(ik.kimlik, 'ceo', 'Onayla')).statusCode).toBe(200); // YG-028
      expect((await o.sup.query(`SELECT yurt_disi_istisna FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yurt_disi_istisna).toBe('Onaylandı'); }
    const t = await teklif(d, { muhatap: 'Yat Sahibi', kalem: [['Masraf', 200, 'Onaylandı'], ['İşçilik', 800, 'Onaylandı']] }); expect(await yurtDisiAvans(o.db, t, 1000, 50)).toBe(600);
    { // T-YG1697-YURTDISI: uygunluk kontrolü
      const hud = await o.gir('hud'); expect((await o.ist('GET', '/api/yurt-disi-uygunluk/bekleyen', hud)).json().some((x: any) => x.kimlik === d.kimlik)).toBe(true);
      expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi-uygunluk`, hud, { sonuc: 'Uygun', liman: true })).statusCode).toBe(400);
      expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi-uygunluk`, await o.gir('ds'), { sonuc: 'Uygun', liman: true, calisma: true, gumruk: true })).statusCode).toBe(404);
      expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yurt-disi-uygunluk`, hud, { sonuc: 'Uygun', liman: true, calisma: true, gumruk: true })).statusCode).toBe(200);
      expect((await o.kart('Yurt Dışı İzin Kontrolü', d.kimlik)).durum).toBe('Tamamlandı');
    }
  });
  it('YG-027: 6502 yalnız ticari olmayan gerçek kişi', () => {
    expect(kapsam6502('Bireysel Müşteri', 'Gerçek kişi', 'Özel')).toBe(true);
    expect(kapsam6502('Bireysel Müşteri', 'Tüzel kişi', 'Özel')).toBe(false);
    expect(kapsam6502('Bireysel Müşteri', 'Gerçek kişi', 'Ticari')).toBe(false);
    expect(kapsam6502('Kurumsal Müşteri', 'Gerçek kişi', 'Özel')).toBe(false);
  });
});

describe('mutabakat (YG-456)', () => {
  it('ay sonu kesimi, tek rapor; itiraz edilmeyen mutabık', async () => {
    const d = await sigortali('Mutabık Sigorta'); const t = await teklif(d, { karar: 'Tam Onay' });
    const f = (await o.sup.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, durum, fatura_no, fatura_tarihi, kur, kur_tarihi, vade, hazirlayan_ref) VALUES ($1,$2,$3,'Sigorta Şirketi',1000,0,1000,'Faturalandı',$4,'2026-10-10',40,'2026-10-09','2026-11-10',$5) RETURNING kimlik`, [`P-${d.dosyaNo}`, d.kimlik, t, `F-${d.dosyaNo}`, o.K.ts])).rows[0].kimlik;
    const s = new Date('2026-11-02T08:00:00Z'); expect(await mutabakatIsle(o.db, s)).toBeGreaterThanOrEqual(1); await mutabakatIsle(o.db, s);
    const r = (await o.sup.query(`SELECT kimlik, kesim_tarihi::text, donem FROM sigorta_mutabakat_raporu WHERE sigortaci_adi = 'Mutabık Sigorta'`)).rows; expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ kesim_tarihi: '2026-10-31', donem: '2026-10' });
    const sat = (await o.sup.query(`SELECT kimlik, acik_bakiye FROM sigorta_mutabakat_satiri WHERE fatura_ref = $1`, [f])).rows[0]; expect(sat.acik_bakiye).toBe('1000.00');
    const tid = await o.gir('tid');
    expect((await o.ist('POST', `/api/mutabakat/${r[0].kimlik}/gonder`, await o.gir('ds'))).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/mutabakat/${r[0].kimlik}/gonder`, tid)).json().hata).toContain('e-posta');
    const st = (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, eposta, olusturan_ref) VALUES ($1,'Sigorta Şirketi','S','mt@sg.local',$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`UPDATE dosya_sigorta_kaydi SET sigorta_taraf_ref = $2 WHERE dosya_ref = $1`, [d.kimlik, st]);
    const gr = await o.ist('POST', `/api/mutabakat/${r[0].kimlik}/gonder`, tid); expect(gr.statusCode, gr.body).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM sigorta_mutabakat_raporu WHERE kimlik = $1`, [r[0].kimlik])).rows[0].durum).toBe('Hazır'); // ikili teyit bekler
    await o.ist('POST', `/api/sigorta-gonderim/${gr.json().gonderim}/teyit`, tid, { adim: 1 }); const g2 = await o.ist('POST', `/api/sigorta-gonderim/${gr.json().gonderim}/teyit`, tid, { adim: 2 }); expect(g2.statusCode, g2.body).toBe(200);
    expect((await o.sup.query(`SELECT durum, itiraz_son IS NOT NULL AS son FROM sigorta_mutabakat_raporu WHERE kimlik = $1`, [r[0].kimlik])).rows[0]).toEqual({ durum: 'Gönderildi', son: true });
    // RHB-2 (karar 128, K42): itiraz süresi gönderim gününden itibaren 10 iş günü (Pazar ve resmî tatil sayılmaz).
    expect((await o.sup.query(`SELECT itiraz_son = is_gunu_ekle((gonderim_zamani AT TIME ZONE 'Europe/Istanbul')::date, 10) AS dogru, (SELECT deger FROM sistem_parametresi WHERE kod = 'mutabakat_itiraz_gun')::int AS gun FROM sigorta_mutabakat_raporu WHERE kimlik = $1`, [r[0].kimlik])).rows[0]).toEqual({ dogru: true, gun: 10 });
    expect((await o.sup.query(`SELECT 1 FROM belge_uretim WHERE tur = 'Mutabakat Raporu' AND nesne = $1`, [r[0].kimlik])).rowCount).toBe(1);
    // YG-1571 (T-YG1571): sigorta kullanıcısı kendi raporunu görür ve satıra itiraz eder
    await o.sup.query(`INSERT INTO sigorta_kullanici (kullanici_ref, sigortaci_adi) VALUES ($1, 'Mutabık Sigorta') ON CONFLICT (kullanici_ref) DO UPDATE SET sigortaci_adi = EXCLUDED.sigortaci_adi`, [o.K.ds]);
    const sgc = await o.gir('ds');
    expect((await o.ist('GET', '/api/sigorta/mutabakat', sgc)).json()[0].satirlar[0].kimlik).toBe(sat.kimlik);
    expect((await o.ist('POST', `/api/mutabakat-satiri/${sat.kimlik}/itiraz`, sgc, { not: 'Ödeme yapıldı' })).statusCode).toBe(200);
    await o.sup.query(`UPDATE sigorta_mutabakat_satiri SET itiraz_edildi = false, itiraz_notu = NULL WHERE kimlik = $1`, [sat.kimlik]);
    await o.sup.query(`DELETE FROM sigorta_kullanici WHERE kullanici_ref = $1`, [o.K.ds]);
    expect(JSON.stringify((await mutabakatTanim(o.db, r[0].kimlik)).t.bolumler)).toContain('1.000,00');
    await o.sup.query(`UPDATE sigorta_mutabakat_raporu SET itiraz_son = '2026-01-01' WHERE kimlik = $1`, [r[0].kimlik]);
    await mutabakatIsle(o.db, new Date('2026-11-25T08:00:00Z'));
    expect((await o.sup.query(`SELECT mutabik FROM sigorta_mutabakat_satiri WHERE kimlik = $1`, [sat.kimlik])).rows[0].mutabik).toBe(true);
  });
});

describe('GMO tarifesi (YG-1707)', () => {
  it('referans yatta kartela tutarı aynen; boyutla orantılı; eksik ölçü ve 50 m engeli', async () => {
    expect(GMO_KALEMLERI).toHaveLength(3); expect(gmoCarpan(20, 5.5, 2.8)).toBeCloseTo(13080);
    const d = await dosya(); const yt = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref; const set = (l: number, g: number | null, de: number | null) => o.sup.query(`UPDATE yat SET tam_boy_m = $2, genislik_m = $3, derinlik_m = $4 WHERE kimlik = $1`, [yt, l, g, de]);
    await set(20, null, null); await expect(gmoMaliyet(o.db, d.kimlik, 2633)).rejects.toThrow('kalıp genişliği');
    await set(20, 5.5, 2.8); expect(await gmoMaliyet(o.db, d.kimlik, 2633)).toBe(2633);
    // 30 x 7 x 3,5: (900*7*3,5)/2 + 10000 = 21025; 2633 x 21025 / 13080 = 4232,33
    await set(30, 7, 3.5); expect(await gmoMaliyet(o.db, d.kimlik, 2633)).toBe(4232.33);
    await set(50, 9, 4); await expect(gmoMaliyet(o.db, d.kimlik, 2633)).rejects.toThrow('50 m');
  });
});

describe('kod ve onay kaydı (YG-222, YG-161)', () => {
  it('eşik üstü son onayda kod istenir; adımda kanal kalır', async () => {
    const d = await dosya(); await o.sup.query(`UPDATE sistem_parametresi SET deger = 5000 WHERE kod = 'onay_kod_esik_eur'`);
    try {
      const a = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, zincir, kademe, tutar_eur, hazirlayan_ref, nesne_turu, nesne_kimligi) SELECT 'Deneme','onay','D',ARRAY[kimlik],0,5000.01,$1,'Dosya',$2 FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı' RETURNING kimlik`, [o.K.ts, d.kimlik])).rows[0].kimlik;
      const r = await o.karar(a, 'gmy', 'Onayla'); expect(r.statusCode).toBe(401); expect(r.json().kodGerekli).toBe(true);
      // Eşik altı karar, o anki belge sürümüne ve oturuma bağlı kaydedilir.
      const k2 = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, zincir, kademe, tutar_eur, hazirlayan_ref, nesne_turu, nesne_kimligi, belge_surumu) SELECT 'Deneme','onay','D2',ARRAY[kimlik],0,100,$1,'Dosya',$2,'Rev.2' FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı' RETURNING kimlik`, [o.K.ts, d.kimlik])).rows[0].kimlik;
      expect((await o.karar(k2, 'gmy', 'Onayla')).statusCode).toBe(200);
      const ad = (await o.sup.query(`SELECT belge_surumu, oturum_ref IS NOT NULL oturumlu, kod_dogrulandi FROM is_karti_adim WHERE is_ref = $1`, [k2])).rows;
      expect(ad).toEqual([{ belge_surumu: 'Rev.2', oturumlu: true, kod_dogrulandi: false }]);
    } finally { await o.sup.query(`UPDATE sistem_parametresi SET deger = NULL WHERE kod = 'onay_kod_esik_eur'`); }
  });
  it('yetki her kararda yeniden doğrulanır: kart açıldıktan sonra rol ataması askıya alınan kişi karar veremez (T-YG1073)', async () => {
    const { kartAc } = await import('../src/is_motoru.js');
    const rol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0].kimlik;
    const kimlik = await kartAc(o.db, { tur: 'Yetki Deneme', baslik: 'Yetki Deneme', hazirlayan: o.K.ds!, zincir: [rol], nesneTuru: 'Deneme', nesneKimligi: 'T-YG1073' });
    const opm = await o.gir('opm');
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Askıda' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.opm, rol]);
    try {
      expect((await o.ist('POST', `/api/is/${kimlik}/karar`, opm, { karar: 'Onayla' })).statusCode).not.toBe(200);
      expect((await o.kart('Yetki Deneme', 'T-YG1073')).durum).toBe('Bekliyor');
    } finally { await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.opm, rol]); }
    const r = await o.ist('POST', `/api/is/${kimlik}/karar`, opm, { karar: 'Onayla' }); expect(r.statusCode, r.body).toBe(200);
  });
});

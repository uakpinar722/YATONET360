import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { bolgeKatsayisi } from '../src/bolge_katsayisi.js';
import { R2 } from '../src/para.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';

/**
 * F2a (CEO 25.12.2026): keşif paketi. Firma keşif raporunu ve fiyat teklifini birlikte gönderir (kartela kalemi veya "Diğer"); firma yalnız maliyet bandını görür,
 * LGM satış fiyatı hiçbir firma ucunda yer almaz. Operasyon Müdürü ve Teknik Müdür kontrol eder, ölçüt ve kabul sınıfı yazar, ayrı ayrı onaylar; ortak onayla
 * cetvel, LGM Teknik Raporu, kalite planı ve LGM fiyat teklifi (firma fiyatı × fiyat katsayısı × bölge katsayısı) kendiliğinden oluşur.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı' };
const FIRMA_EP = 'firma@deneme.yatonet.local';
const KARTELA = 'KESIF-01.01.03-01'; // maliyet 51,00 → maliyet bandı 43,35–58,65 (bant %15)
let o: Ortam; let firma: string; let firmaC: string;

async function firmaGir() {
  const g = await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: 'Sinama-Parolasi-2026!' } });
  const c = ana.ckr(g); const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
}
/** Dosya, ekip, yat bilgisi, ticari sorumlu ve firmaya gönderilmiş, firmaca kabul edilmiş keşif iş emri. */
async function hazir(kabul = true) {
  const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
  await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
  await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
  await o.sup.query(`UPDATE dosya SET ticari_sorumlu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ts]);
  await o.sup.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE dosya_ref = $1`, [d.kimlik]);
  await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `x${Math.random()}`]);
  const r = await o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Marmaris', kapsam: 'Keşif', bedel: 0 });
  expect(r.statusCode, r.body).toBe(200);
  // F2b: mali limit 0 olan keşif iş emri onaysız oluşur ve firmaya kendiliğinden gider (Dosya Sorumlusunun Firmaya Gönder adımı yoktur).
  expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [r.json().kimlik])).rows[0].statu).toBe('Kabul Bekliyor');
  if (kabul) await o.sup.query(`UPDATE is_emri SET statu = 'Başlangıç Kontrolünde', firma_yaniti = 'Kabul', firma_kabul_zamani = now() WHERE kimlik = $1`, [r.json().kimlik]); // kabul onay kodu akışı teklif.test.ts içinde
  return { dosya: d.kimlik, dosyaNo: d.dosyaNo as string, isEmri: r.json().kimlik as string };
}
const RAPOR = { tarih: '2026-12-20', bulgular: 'İskele baş bordada boya kabarması', sure: 5, degerlendirme: 'Onarım yerinde yapılabilir' };
const paketGonder = (isEmri: string, kalemler: object[], ek: object = {}) => o.ist('POST', `/api/firma-portal/is-emri/${isEmri}/kesif-paketi`, firmaC, { ...RAPOR, kalemler, ...ek });
const katsayi = async (dosya: string) => Number((await o.sup.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'fiyat_katsayisi'`)).rows[0].deger) * await bolgeKatsayisi(o.db, dosya);
/** Firmanın gördüğü yanıtta LGM satış fiyatı, katsayı veya teklif kalemi alanı yoktur; satış değerleri hiçbir sayıda geçmez. */
function satisYok(govde: unknown, satislar: number[]) {
  const metin = JSON.stringify(govde);
  expect(metin).not.toMatch(/satis|katsayi|maliyet_eur|bant_alt|bant_ust|birim_maliyet/i);
  const sayilar = new Set([...metin.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0])));
  for (const s of satislar) expect(sayilar.has(s), `satış değeri ${s} firma yanıtında`).toBe(false);
}
async function olcutVeSinif(dosya: string, sinif = 'C') {
  const v = (await o.ist('GET', `/api/dosya/${dosya}/kesif-paketi`, await o.gir('oy'))).json();
  for (const s of v.paket.satirlar) { const r = await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/satir`, await o.gir('ty'), { satir: s.kimlik, olcut: 'Yüzey düz, iki kat boya, kabarma ve akıntı yok' }); expect(r.statusCode, r.body).toBe(200); }
  const k = await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif }); expect(k.statusCode, k.body).toBe(200);
  return v;
}

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_kesif_paketi', KADRO);
  firmaC = await firmaGir();
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Keşif Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  const k = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  expect((await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: k })).statusCode).toBe(200);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('F2a firma paketi: kartela, maliyet bandı, Diğer kalemi', () => {
  it('firma kartela aramasında maliyet bandını görür; satış fiyatı ve katsayı yoktur; LGM kullanıcısı firma ucunu açamaz', async () => {
    const h = await hazir();
    const r = await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kartela?q=${encodeURIComponent('servis kayıtları incelemesi')}`, firmaC);
    expect(r.statusCode, r.body).toBe(200);
    const k = r.json().find((x: { kod: string }) => x.kod === KARTELA);
    expect(k).toMatchObject({ kod: KARTELA, bandAlt: 43.35, bandUst: 58.65 });
    // ISA-1 (CEO 29.12.2026): kelime sırası, kısaltma ve Türkçe harf farkı önemsiz; firmada kodla arama yoktur (FKL-K5)
    const fq = async (q: string) => (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kartela?q=${encodeURIComponent(q)}`, firmaC)).json().map((x: { kod: string }) => x.kod);
    expect(await fq('incelemesi gecmis servis')).toContain(KARTELA);
    expect(await fq('SERV KAYIT INCEL')).toContain(KARTELA);
    expect(await fq('KESIF-01.01.03')).not.toContain(KARTELA);
    expect(Object.keys(k).sort()).toEqual(['bandAlt', 'bandUst', 'birim', 'islem', 'kod']); // FKL-K5: branş firma yanıtına girmez; kod yalnız seçim kimliğidir
    const kat = await katsayi(h.dosya);
    satisYok(r.json(), [R2(51 * kat), R2(43.35 * kat), R2(58.65 * kat)]);
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kartela?q=KESIF`, await o.gir('oy'))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/firma-portal/kartela-branslar', firmaC)).json().length).toBeGreaterThan(0);
  });

  it('eksik veya hatalı paket reddedilir; kabul edilmemiş keşif iş emrinde paket gönderilmez', async () => {
    const yeni = await hazir(false);
    expect((await paketGonder(yeni.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: 50 }])).statusCode).toBe(409);
    const h = await hazir();
    expect((await paketGonder(h.isEmri, [])).json().hata).toContain('Fiyat Teklifine en az bir kalem') // TRF-1 iletisi;
    expect((await paketGonder(h.isEmri, [{ kartela: 'YOK-01', miktar: 1, fiyat: 50 }])).statusCode).toBe(400);
    expect((await paketGonder(h.isEmri, [{ aciklama: 'Özel kaplama', miktar: 1, fiyat: 50 }])).json().hata).toBe('1. kalemde birimi seçiniz.'); // DMO-3
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 0, fiyat: 50 }])).json().hata).toContain('miktar');
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: '' }])).json().hata).toContain('birim fiyat');
    expect((await paketGonder(h.isEmri, [{ aciklama: 'Genel gider payı', birim: 'adet', miktar: 1, fiyat: 50 }])).statusCode).toBe(400); // YG-182
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: 50 }], { bulgular: '' })).statusCode).toBe(400);
    expect((await o.sup.query(`SELECT count(*)::int n FROM kesif_paketi WHERE is_emri_ref = $1`, [h.isEmri])).rows[0].n).toBe(0);
  });

  it('Kalite işlevi olmayan firma kullanıcısı paketi gönderemez (rapor gönderimi kuralı)', async () => {
    const h = await hazir();
    await o.sup.query(`UPDATE kurulus_kullanici SET islevler = ARRAY['Teklif ve Mali'] WHERE kurulus_ref = $1`, [firma]);
    try { expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: 50 }])).statusCode).toBe(403); }
    finally { await o.sup.query(`UPDATE kurulus_kullanici SET islevler = ARRAY['Teklif ve Mali', 'Saha', 'Kalite', 'Yönetici'] WHERE kurulus_ref = $1`, [firma]); }
  });
});

describe('F2a paket, LGM kontrolü ve ortak onay', () => {
  let h: Awaited<ReturnType<typeof hazir>>;
  it('paket tek işlemde rapor, cetvel (Onayda), satırlar, firma teklifi ve aralık işaretini kurar; iki müdüre kontrol kartı açılır', async () => {
    h = await hazir();
    const r = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 10, fiyat: 60 }, { aciklama: 'Özel kaplama işi', birim: 'adet', miktar: 2, fiyat: 100 }]);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ surum: 1, toplam: 800 });
    const p = (await o.sup.query(`SELECT * FROM kesif_paketi WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(p.durum).toBe('Kontrolde');
    expect((await o.sup.query(`SELECT durum FROM kapsam_cetveli WHERE kimlik = $1`, [p.cetvel_ref])).rows[0].durum).toBe('Onayda');
    const s = (await o.sup.query(`SELECT s.kartela_kodu, s.kartela_disi, s.aciklama, s.birim, s.miktar, f.birim_fiyat_eur, f.aralik_disi FROM kapsam_satiri s JOIN firma_fiyat_kalemi f ON f.satir_ref = s.kimlik WHERE s.cetvel_ref = $1 ORDER BY s.satir_kodu`, [p.cetvel_ref])).rows;
    expect(s).toMatchObject([{ kartela_kodu: KARTELA, kartela_disi: false, birim_fiyat_eur: '60.00', aralik_disi: true }, { kartela_kodu: null, kartela_disi: true, aciklama: 'Özel kaplama işi', birim: 'adet', aralik_disi: false }]);
    expect((await o.sup.query(`SELECT toplam_eur FROM firma_fiyat_teklifi WHERE kimlik = $1`, [p.firma_teklifi_ref])).rows[0].toplam_eur).toBe('800.00');
    expect((await o.sup.query(`SELECT count(*)::int n FROM katalog_gelistirme_kaydi WHERE dosya_ref = $1`, [h.dosya])).rows[0].n).toBe(1); // YG-662
    const kartlar = (await o.sup.query(`SELECT sahip_kullanici_ref, baslik FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [p.kimlik])).rows;
    expect(kartlar.map((k) => k.sahip_kullanici_ref).sort()).toEqual([o.K.ty]) /* SDL-K11: Operasyon Müdürüne kart açılmaz */;
    expect(kartlar[0].baslik).toBe(`${h.dosyaNo} · Keşif Paketi · LGM Kontrolü ve Onay`);
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: 50 }])).statusCode).toBe(409); // kontrolde iken ikinci paket yok
    // Firma kendi paketini fiyat ve tutarla görür; satış fiyatı yoktur.
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kesif-paketi`, firmaC)).json();
    expect(fv).toMatchObject({ durum: 'Kontrolde', surum: 1, toplam: 800 });
    expect(fv.kalemler.map((k: { tutar: number }) => k.tutar)).toEqual([600, 200]);
    expect(fv.kalemler[0]).toMatchObject({ bandAlt: 43.35, bandUst: 58.65 });
    const kat = await katsayi(h.dosya); satisYok(fv, [R2(60 * kat), R2(100 * kat), R2(R2(60 * kat) * 10)]);
    // Firma bekleyenlerinde paket LGM kontrolündeyken iş yoktur.
    expect((await o.ist('GET', '/api/firma-portal/bekleyenler', firmaC)).json().some((x: { isEmri: string }) => x.isEmri === h.isEmri)).toBe(false);
  });

  it('LGM görünümü: müdürler firma birim fiyatını görür, Dosya Sorumlusu görmez; firma LGM ucunu açamaz', async () => {
    const oy = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(oy.paket.satirlar[0]).toMatchObject({ birim_fiyat_eur: 60, tutar: 600, aralik_disi: true });
    expect(oy.rollerim).toEqual(['Operasyon Müdürü']); expect(oy.paket.firmaToplam).toBe(800);
    expect(oy.paket.ortak.makamlar.map((m: { makam: string; durum: string }) => `${m.makam}:${m.durum}`)).toEqual(['Teknik Müdür:Bekliyor']);
    const ds = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('ds'))).json();
    expect(ds.paket.satirlar[0].birim_fiyat_eur).toBeUndefined(); expect(ds.paket.firmaToplam).toBeUndefined();
    expect((await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, firmaC)).statusCode).toBe(404);
  });

  it('kabul ölçütü ve kabul sınıfı olmadan onay yok; düzeltmeyi yalnız müdürler yapar ve iz kaydına eski/yeni değerle düşer; firma fiyatı değişmez', async () => {
    // K32 (tıklama azaltma): paket öneriyle gelir (ölçüt ve sınıf dolu); Teknik Müdür öneriyi silerse kural aynen işler. Deneme, öneriler silinmiş paketle yürür.
    { const v0 = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('ty'))).json();
      expect(v0.paket.kabulSinifi).toBeTruthy(); expect(v0.paket.satirlar.filter((x: { kalem_turu: string }) => !['Malzeme', 'Nakliye', 'Masraf'].includes(x.kalem_turu)).every((x: { kabul_olcutu: string | null }) => Boolean(x.kabul_olcutu))).toBe(true);
      await o.sup.query(`UPDATE kapsam_satiri SET kabul_olcutu = NULL WHERE cetvel_ref = (SELECT cetvel_ref FROM kesif_paketi WHERE kimlik = $1)`, [v0.paket.kimlik]);
      await o.sup.query(`UPDATE kesif_paketi SET kabul_sinifi = NULL WHERE kimlik = $1`, [v0.paket.kimlik]); }
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('ty'), {})).json().hata).toContain('Kabul Ölçütü eksik');
    const v = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    const s1 = v.paket.satirlar[0].kimlik as string;
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/satir`, await o.gir('ds'), { satir: s1, olcut: 'Yüzey düz' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/satir`, await o.gir('oy'), { satir: s1, olcut: 'Yüzey düz' })).json().hata).toContain('Teknik Müdür kontrol eder'); // SDL-K11: Operasyon Müdürü yalnız görür
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/satir`, await o.gir('ty'), { satir: s1, olcut: 'adet' })).json().hata).toContain('ölçü birimi'); // CÖL-1
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/satir`, await o.gir('ty'), { satir: s1, nitelik: 'Yanlış' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: 'E' })).statusCode).toBe(400);
    await olcutVeSinif(h.dosya);
    const d = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/satir`, await o.gir('ty'), { satir: s1, miktar: 12, bedel: 'Malzeme' });
    expect(d.json()).toMatchObject({ degisen: 3 }); // KTR-1: bedel türü Malzeme olunca kalem türü de Malzeme olur
    const iz = (await o.sup.query(`SELECT eski_deger, yeni_deger FROM denetim_izi WHERE eylem = 'Keşif Paketi Düzeltmesi' AND nesne_kimligi = $1 AND yeni_deger ? 'miktar'`, [v.paket.kimlik])).rows[0];
    expect(iz.eski_deger).toMatchObject({ satir: 'S001', miktar: '10.000', bedel_turu: 'İşçilik' }); expect(iz.yeni_deger).toMatchObject({ satir: 'S001', miktar: 12, bedel_turu: 'Malzeme', kalem_turu: 'Malzeme' });
    expect((await o.sup.query(`SELECT birim_fiyat_eur FROM firma_fiyat_kalemi WHERE satir_ref = $1`, [s1])).rows[0].birim_fiyat_eur).toBe('60.00');
    expect((await o.sup.query(`SELECT f.toplam_eur FROM firma_fiyat_teklifi f JOIN kesif_paketi p ON p.firma_teklifi_ref = f.kimlik WHERE p.kimlik = $1`, [v.paket.kimlik])).rows[0].toplam_eur).toBe('920.00');
  });

  it('SDL-K11: Operasyon Müdürü paketi görür ama onaylamaz ve düzeltmez; onayı yalnız Teknik Müdür verir', async () => {
    const om = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('oy'), {});
    expect(om.statusCode).toBe(403); expect(om.json().hata).toContain('Operasyon Müdürü paketi görür');
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/sinif`, await o.gir('oy'), { sinif: 'B' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/iade`, await o.gir('oy'), { gerekce: 'Miktarı ölçüme göre düzeltiniz' })).statusCode).toBe(403);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND sahip_kullanici_ref = $1 AND durum = 'Bekliyor'`, [o.K.oy])).rows[0].n).toBe(0);
    const v = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(v.paket.satirlar).toHaveLength(2); expect(v.paket.ortak.makamlar.map((m: { makam: string }) => m.makam)).toEqual(['Teknik Müdür']);
    // Bölüm 4.1: (SDL-K11 öncesinden kalmış) onaydan sonraki düzeltme onayı düşürür ama kart yeniden açılmaz; Teknik Müdür onayı aynı ekrandan verir.
    await o.sup.query(`UPDATE kesif_paketi SET om_onay_ref = $2, om_onay_zamani = now() WHERE kimlik = $1`, [v.paket.kimlik, o.K.oy]);
    const once = (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND nesne_kimligi = $1`, [v.paket.kimlik])).rows[0].n;
    const sinif = v.paket.kabulSinifi === 'B' ? 'A' : 'B';
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT om_onay_zamani FROM kesif_paketi WHERE kimlik = $1`, [v.paket.kimlik])).rows[0].om_onay_zamani).toBeNull();
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND nesne_kimligi = $1`, [v.paket.kimlik])).rows[0].n).toBe(once);
    await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: v.paket.kabulSinifi });
  });

  it('iki onay tamamlanınca cetvel, Teknik Rapor, kalite planı ve LGM teklifi oluşur; tutar = firma birim fiyatı × miktar × katsayı; bant dışı kalemde teklif taslakta kalır ve Teklifi Tamamla görevi açılır', async () => {
    const r = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('ty'), {});
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ durum: 'Onaylandı', teklif: { durum: 'Taslak' } });
    expect(r.json().teklifNotu).toContain('Bant dışı');
    const p = (await o.sup.query(`SELECT * FROM kesif_paketi WHERE dosya_ref = $1`, [h.dosya])).rows[0];
    expect(p.durum).toBe('Onaylandı');
    expect((await o.sup.query(`SELECT durum FROM kapsam_cetveli WHERE kimlik = $1`, [p.cetvel_ref])).rows[0].durum).toBe('Onaylı');
    const tr = (await o.sup.query(`SELECT durum, rapor_turu, oneriler, bulgular, dayanak_firma_raporu_ref FROM teknik_rapor WHERE kimlik = $1`, [p.teknik_rapor_ref])).rows[0];
    expect(tr).toMatchObject({ durum: 'Onaylı', rapor_turu: 'Ek Teknik Rapor', bulgular: RAPOR.bulgular, dayanak_firma_raporu_ref: p.firma_raporu_ref });
    expect(tr.oneriler).toContain('Kabul Ölçütü: Yüzey düz'); expect(tr.oneriler).not.toMatch(/Malzeme İhtiyacı|Tahmini Süre/);
    // FKL-K5: LGM Teknik Raporu ve Fiyat Teklifi kalemleri Ana / Alt / Tali Branş ve İşlem Kalemi bazında; dışa giden belgede kartela kodu ve firma yazılmaz.
    const kb = (await o.sup.query(`SELECT ana_brans, alt_brans, tali_brans FROM kartela_kalemi WHERE kod = $1 ORDER BY surum DESC LIMIT 1`, [KARTELA])).rows[0];
    expect(tr.oneriler).toContain(`${kb.ana_brans} / ${kb.alt_brans} / ${kb.tali_brans}`); expect(tr.oneriler).toContain('Kartela Dışı'); expect(tr.oneriler).not.toContain(KARTELA);
    const { raporTanim, teklifTanim } = await import('../src/belge_uret.js');
    const rb = JSON.stringify((await raporTanim(o.db, p.teknik_rapor_ref, 'K', 'http://x')).t);
    for (const x of ['Ana Branş', 'Alt Branş', 'Tali Branş', 'İşlem Kalemi', kb.tali_brans, 'Kartela Dışı']) expect(rb).toContain(x);
    expect(rb).not.toContain(KARTELA); expect(rb).not.toContain('60,00');
    const tb = JSON.stringify((await teklifTanim(o.db, p.fiyat_teklifi_ref, 'K', 'http://x')).t);
    for (const x of ['Ana Branş', 'Alt Branş', 'Tali Branş', 'İşlem Kalemi', kb.ana_brans, 'Kartela Dışı']) expect(tb).toContain(x);
    expect(tb).not.toContain(KARTELA); expect(tb).not.toMatch(/firma/i);
    const kp = (await o.sup.query(`SELECT durum, kabul_sinifi, (SELECT count(*)::int FROM gereklilik_satiri g WHERE g.plan_ref = k.kimlik) n FROM kalite_plani k WHERE kimlik = $1`, [p.kalite_plani_ref])).rows[0];
    // K32 (U1-039): malzeme, nakliye ve masraf kalemi kalite gerekliliği değildir; gereklilik yalnız iş kalemlerinden doğar.
    const isKalemi = (await o.sup.query(`SELECT count(*)::int n FROM kapsam_satiri WHERE cetvel_ref = $1 AND coalesce(kalem_turu, bedel_turu, '') NOT IN ('Malzeme', 'Nakliye', 'Masraf')`, [p.cetvel_ref])).rows[0].n as number;
    expect(kp).toEqual({ durum: 'Onaylı', kabul_sinifi: 'C', n: isKalemi });
    const t = (await o.sup.query(`SELECT statu, hazirlayan_ref, cetvel_ref FROM fiyat_teklifi WHERE kimlik = $1`, [p.fiyat_teklifi_ref])).rows[0];
    expect(t).toEqual({ statu: 'Taslak', hazirlayan_ref: o.K.ts, cetvel_ref: p.cetvel_ref });
    const kat = await katsayi(h.dosya);
    const kl = (await o.sup.query(`SELECT miktar, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur, bant_disi FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [p.fiyat_teklifi_ref])).rows;
    expect(kl.map((k) => Number(k.tutar_eur))).toEqual([R2(R2(60 * kat) * 12), R2(R2(100 * kat) * 2)]);
    expect(kl[0].bant_disi).toBe(true);
    expect((await o.sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE tur = 'Teklifi Tamamla' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [p.fiyat_teklifi_ref])).rows).toEqual([{ sahip_kullanici_ref: o.K.ts }]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [p.kimlik])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT asama FROM dosya WHERE kimlik = $1`, [h.dosya])).rows[0].asama).toBe('Teklif');
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE baslik LIKE '%Teknik Rapor ve Fiyat Teklifiniz Kabul Edildi%'`)).rowCount).toBeGreaterThan(0);
    // Firma onaylı paketi görür; satış fiyatı yine yoktur. Onaylı pakette ikinci gönderim yoktur.
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kesif-paketi`, firmaC)).json();
    expect(fv.durum).toBe('Onaylandı'); satisYok(fv, kl.flatMap((k) => [Number(k.birim_satis_fiyati_eur), Number(k.tutar_eur)]));
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: 50 }])).statusCode).toBe(409);
    // Muhasebe ve Finans Uzmanı eksik bilgiyi tamamlar; bant dışı onayı olmadan onaya gönderilmez (mevcut zincir).
    expect((await o.ist('POST', `/api/teklif/${p.fiyat_teklifi_ref}/odeme-bilgisi`, await o.gir('ts'), { odemeVadesi: '30 gün' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/teklif/${p.fiyat_teklifi_ref}/onaya-gonder`, await o.gir('ts'), {})).json().hata).toContain('Bant dışı');
  });

  it('bant içi ve eşik altı pakette ortak onayla teklif kendiliğinden onaylanır (SDL-K12: parasal onay kartı açılmaz) ve Teklifi Tamamla görevi açılmaz', async () => {
    const h2 = await hazir();
    expect((await paketGonder(h2.isEmri, [{ kartela: KARTELA, miktar: 10, fiyat: 55 }, { aciklama: 'Pervane sökme ve takma', birim: 'set', miktar: 1, fiyat: 400 }])).statusCode).toBe(200);
    await olcutVeSinif(h2.dosya, 'B');
    const r = await o.ist('POST', `/api/dosya/${h2.dosya}/kesif-paketi/onay`, await o.gir('ty'), {});
    expect(r.json()).toMatchObject({ durum: 'Onaylandı', teklif: { durum: 'Onaylı' } });
    const tk = r.json().teklif.kimlik as string;
    const kat = await katsayi(h2.dosya);
    const t = (await o.sup.query(`SELECT statu, hazirlayan_ref, ara_toplam_eur FROM fiyat_teklifi WHERE kimlik = $1`, [tk])).rows[0];
    expect(['Onaylı', 'Gönderildi']).toContain(t.statu); expect(t.hazirlayan_ref).toBe(o.K.ts);
    expect(Number(t.ara_toplam_eur)).toBe(R2(R2(R2(55 * kat) * 10) + R2(R2(400 * kat) * 1)));
    expect(await o.kart('Fiyat Teklifi', tk)).toBeUndefined(); // SDL-K12
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Teklifi Tamamla' AND nesne_kimligi = $1`, [tk])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT f.durum FROM firma_fiyat_teklifi f JOIN kesif_paketi p ON p.firma_teklifi_ref = f.kimlik WHERE p.dosya_ref = $1`, [h2.dosya])).rows[0].durum).toBe('Seçildi');
  });

  it('SDL-K11: aynı kişi Operasyon Müdürü ve Teknik Müdür olsa da paketi Teknik Müdür sıfatıyla tek başına onaylar (ortak onay kalktı)', async () => {
    const h3 = await hazir();
    expect((await paketGonder(h3.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: 50 }])).statusCode).toBe(200);
    await olcutVeSinif(h3.dosya);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Teknik Müdür',$2)`, [h3.dosya, o.K.oy]);
    const r = await o.ist('POST', `/api/dosya/${h3.dosya}/kesif-paketi/onay`, await o.gir('oy'), {}); expect(r.statusCode, r.body).toBe(200); expect(r.json().durum).toBe('Onaylandı');
  });
});

describe('F2a iade ve yeni sürüm', () => {
  it('müdür gerekçeyle iade eder; firma aynı ekranda düzeltip yeni sürümle gönderir; eski sürüm yerine geçer', async () => {
    const h = await hazir();
    const r1 = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 4, fiyat: 50 }]); expect(r1.statusCode, r1.body).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/iade`, await o.gir('ty'), { gerekce: ' ' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/iade`, await o.gir('ds'), { gerekce: 'X' })).statusCode).toBe(403);
    const ia = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/iade`, await o.gir('ty'), { gerekce: 'Miktar ölçüme göre 6 m² olmalıdır' }); expect(ia.statusCode, ia.body).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [r1.json().kimlik])).rows[0].n).toBe(0);
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kesif-paketi`, firmaC)).json();
    expect(fv).toMatchObject({ durum: 'İade Edildi', iadeGerekcesi: 'Miktar ölçüme göre 6 m² olmalıdır' });
    expect(fv.rapor.bulgular).toBe(RAPOR.bulgular);
    expect((await o.ist('GET', '/api/firma-portal/bekleyenler', firmaC)).json().find((x: { isEmri: string }) => x.isEmri === h.isEmri).tur).toBe('Teknik Rapor ve Fiyat Teklifi (Düzeltme)');
    const r2 = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 6, fiyat: 50 }], { bulgular: 'İskele baş bordada 6 m² boya kabarması' });
    expect(r2.statusCode, r2.body).toBe(200); expect(r2.json()).toMatchObject({ surum: 2, toplam: 300, raporNo: r1.json().raporNo });
    const l = (await o.sup.query(`SELECT p.surum, p.durum, c.durum cetvel, f.durum firma FROM kesif_paketi p JOIN kapsam_cetveli c ON c.kimlik = p.cetvel_ref JOIN firma_fiyat_teklifi f ON f.kimlik = p.firma_teklifi_ref WHERE p.is_emri_ref = $1 ORDER BY p.surum`, [h.isEmri])).rows;
    expect(l).toEqual([{ surum: 1, durum: 'Yerine Geçti', cetvel: 'Yerine Geçti', firma: 'Seçilmedi' }, { surum: 2, durum: 'Kontrolde', cetvel: 'Onayda', firma: 'Gönderildi' }]);
    expect((await o.sup.query(`SELECT count(*)::int n, max(bulgular) b FROM firma_teknik_raporu WHERE is_emri_ref = $1`, [h.isEmri])).rows[0]).toEqual({ n: 1, b: 'İskele baş bordada 6 m² boya kabarması' });
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Firma Raporu Yeniden Gönderildi' AND eski_deger->>'bulgular' = $1`, [RAPOR.bulgular])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [r2.json().kimlik])).rows[0].n).toBe(1) /* SDL-K11: yalnız Teknik Müdüre */;
    const lgm = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(lgm.paket.surum).toBe(2); expect(lgm.paket.gecmis).toMatchObject([{ surum: 1, iade_gerekcesi: 'Miktar ölçüme göre 6 m² olmalıdır' }]);
  });
});

describe('F2a eski akış ve rapor önerileri', () => {
  it('rapor önerilerinden "Malzeme İhtiyacı" ve "Tahmini Süre" satırları iş kalemi olarak aktarılmaz', async () => {
    const h = await hazir();
    await o.sup.query(`INSERT INTO teknik_rapor (rapor_no, rapor_turu, dosya_ref, kapsam, incelenen_alan, saha_kosullari, yontem_olcut, bulgular, acik_sorular, analiz_risk, oneriler, uzmanlik_siniri, durum, hazirlayan_ref, olusturma_zamani) VALUES ($1,'Ek Teknik Rapor',$2,'K','İ','S','Y','B','A','N',$3,'U','Onaylı',$4, now() + interval '1 minute')`, [`${h.dosyaNo}-RPZ`, h.dosya, 'Boya yenileme\nMalzeme İhtiyacı: 10 L boya\nTahmini Süre: 3 gün\nZımpara', o.K.tu]);
    expect((await o.ist('GET', `/api/dosya/${h.dosya}/rapor-onerileri`, await o.gir('tu'))).json().satirlar).toEqual(['Boya yenileme', 'Zımpara']);
  });
  it('paketsiz dosyada eski cetvel yolu görünür; paket gelince eski cetvel bloğu gizlenir', async () => {
    const h = await hazir();
    const v0 = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('tu'))).json();
    expect(v0).toMatchObject({ paket: null, knVar: true, eskiCetvel: false });
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); // keşif iş emri olmayan dosya: eski cetvel yolu
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/kesif-paketi`, await o.gir('tu'))).json()).toMatchObject({ paket: null, knVar: false, eskiCetvel: true });
  });
});

// FKL-K4 sonda: başka testlerdeki dosyaya bağlı olmayan kart sayımlarını etkilememesi için en son çalışır.
describe('FKL-K4 fiyat aralığı uyarısı yalnız üst sınırda', () => {
  it('FKL-K4: alt sınırın altındaki fiyat işaretlenmez, uyarı yoktur; üst sınırı aşan işaretlenir; Diğer kalemde açıklama, birim ve fiyat elle girilir', async () => {
    const h = await hazir();
    const r = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 1, fiyat: 43 }, { kartela: KARTELA, miktar: 1, fiyat: 58.65 }, { kartela: KARTELA, miktar: 1, fiyat: 58.66 }, { aciklama: 'Özel kaplama işi', birim: 'adet', miktar: 2, fiyat: 500 }]);
    expect(r.statusCode, r.body).toBe(200);
    const p = (await o.sup.query(`SELECT * FROM kesif_paketi WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    const s = (await o.sup.query(`SELECT s.kartela_kodu, s.kartela_disi, s.aciklama, s.birim, f.birim_fiyat_eur, f.aralik_disi FROM kapsam_satiri s JOIN firma_fiyat_kalemi f ON f.satir_ref = s.kimlik WHERE s.cetvel_ref = $1 ORDER BY s.satir_kodu`, [p.cetvel_ref])).rows;
    expect(s.map((x) => x.aralik_disi)).toEqual([false, false, true, false]);
    expect(s[3]).toMatchObject({ kartela_kodu: null, kartela_disi: true, aciklama: 'Özel kaplama işi', birim: 'adet', birim_fiyat_eur: '500.00' });
    const ozet = (await o.sup.query(`SELECT ozet FROM is_karti WHERE tur = 'Keşif Paketi Kontrolü' AND nesne_kimligi = $1 LIMIT 1`, [p.kimlik])).rows[0].ozet as string;
    expect(ozet).toContain('1 kalem fiyat aralığının üst sınırını aşıyor'); expect(ozet).not.toContain('dışında');
    const lgm = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(lgm.paket.satirlar.map((x: { aralik_disi: boolean | null }) => x.aralik_disi)).toEqual([false, false, true, false]);
  });
});

// FKL-K5 (CEO 28.12.2026): firma yalnız işlem kalemini seçer; LGM'ye ve iş emrine Ana / Alt / Tali Branş ve İşlem olarak iletilir.
describe('FKL-K5 firma işlem seçer, LGM ve iş emri branşla görür', () => {
  it('firma yanıtında branş yok; LGM paket görünümünde ve firmaya giden iş emrinde (ekran ve belge) ana, alt, tali branş ve işlem var', async () => {
    const h = await hazir();
    const ara = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kartela?q=${encodeURIComponent('servis kayıtları incelemesi')}`, firmaC)).json();
    expect(ara.length).toBeGreaterThan(0); expect(JSON.stringify(ara)).not.toMatch(/ana_brans|alt_brans|tali_brans|sik|maliyet/);
    const r = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }, { aciklama: 'Özel kaplama işi', birim: 'adet', miktar: 1, fiyat: 80 }]);
    expect(r.statusCode, r.body).toBe(200);
    const kb = (await o.sup.query(`SELECT ana_brans, alt_brans, tali_brans, islem FROM kartela_kalemi WHERE kod = $1 ORDER BY surum DESC LIMIT 1`, [KARTELA])).rows[0];
    const lgm = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(lgm.paket.satirlar[0]).toMatchObject({ ana_brans: kb.ana_brans, alt_brans: kb.alt_brans, tali_brans: kb.tali_brans, aciklama: kb.islem, kartela_disi: false });
    expect(lgm.paket.satirlar[1]).toMatchObject({ ana_brans: null, alt_brans: null, tali_brans: null, kartela_disi: true });
    // Firmanın kendi paketi: kod ve branş ekranda gösterilmez (yanıtta branş alanı yoktur).
    expect(JSON.stringify((await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kesif-paketi`, firmaC)).json())).not.toMatch(/ana_brans|alt_brans|tali_brans/);
    // İş emri kalemleri (kapsam satırına bağlı) firma portalında ve İş Emri belgesinde branşla iletilir; kartela kodu yazılmaz.
    const p = (await o.sup.query(`SELECT cetvel_ref FROM kesif_paketi WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    for (const s of (await o.sup.query(`SELECT kimlik, aciklama, miktar, birim FROM kapsam_satiri WHERE cetvel_ref = $1 ORDER BY satir_kodu`, [p.cetvel_ref])).rows)
      await o.sup.query(`INSERT INTO is_emri_kalemi (is_emri_ref, satir_ref, aciklama, miktar, birim) VALUES ($1,$2,$3,$4,$5)`, [h.isEmri, s.kimlik, s.aciklama, s.miktar, s.birim]);
    const fe = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}`, firmaC)).json();
    const kk = fe.kalemler.find((x: { aciklama: string }) => x.aciklama === kb.islem);
    expect(kk).toMatchObject({ ana_brans: kb.ana_brans, alt_brans: kb.alt_brans, tali_brans: kb.tali_brans });
    expect(fe.kalemler.find((x: { aciklama: string }) => x.aciklama === 'Özel kaplama işi')).toMatchObject({ ana_brans: null });
    expect(JSON.stringify(fe.kalemler)).not.toContain(KARTELA);
    const { isEmriTanim } = await import('../src/belge_uret.js');
    const ib = (await isEmriTanim(o.db, h.isEmri, 'K', 'http://x')).t.bolumler.find((b) => b.baslik === 'Yapılacak İşler') as { sutunlar: { ad: string }[]; satirlar: unknown[][] };
    expect(ib.sutunlar.map((x) => x.ad)).toEqual(['Paket', 'Ana Branş', 'Alt Branş', 'Tali Branş', 'İşlem Kalemi', 'Miktar']);
    expect(ib.satirlar[0]!.slice(1, 5)).toEqual([kb.ana_brans, kb.alt_brans, kb.tali_brans, kb.islem]);
    expect(ib.satirlar[1]!.slice(1, 5)).toEqual(['Kartela Dışı', '', '', 'Özel kaplama işi']);
    expect(JSON.stringify(ib)).not.toContain(KARTELA);
  });
});

// FKL-K6 (CEO 28.12.2026): Diğer kalemine program branş önerir; Operasyon Müdürü ve Teknik Müdür ortak onaylar; onaylanan kalem kartelaya işlenir ve firma aramasında görünür.
describe('FKL-K6 Diğer kalemi için branş önerisi ve ortak onay', () => {
  it('Diğer kalem kuyruğa düşer, öneri ve maliyet önerisi gelir; tek onayla kartelaya girmez, iki onayla girer ve firma aramasında maliyet bandıyla görünür; yürüyen dosya değişmez; ret gerekçe ister; eşitleme ikinci çalıştırmada 0', async () => {
    const ornek = (await o.sup.query(`SELECT k.islem, k.ana_brans, k.alt_brans, k.tali_brans FROM kartela_kalemi k WHERE k.surum = (SELECT surum FROM kartela_surumu ORDER BY durum = 'Yürürlükte' DESC, surum DESC LIMIT 1) AND length(k.islem) > 20 ORDER BY k.kod LIMIT 1`)).rows[0];
    const ad = `${ornek.islem} FKL6 özel uygulama`;
    const h = await hazir();
    const r = await paketGonder(h.isEmri, [{ aciklama: ad, birim: 'adet', miktar: 1, fiyat: 123.45 }]); expect(r.statusCode, r.body).toBe(200);
    const q = (await o.sup.query(`SELECT kimlik, durum, oneriler, maliyet_onerisi_eur, maliyet_kaynagi, kapsam_satiri_ref FROM katalog_gelistirme_kaydi WHERE dosya_ref = $1`, [h.dosya])).rows[0];
    expect(q).toMatchObject({ durum: 'Kuyrukta', maliyet_onerisi_eur: '123.45' }); expect(q.maliyet_kaynagi).toContain('FFT');
    expect(q.oneriler.length).toBeGreaterThan(0); expect(q.oneriler.length).toBeLessThanOrEqual(3);
    expect(q.oneriler.some((x: { ana: string; alt: string; tali: string }) => x.ana === ornek.ana_brans && x.alt === ornek.alt_brans && x.tali === ornek.tali_brans)).toBe(true);
    for (const x of q.oneriler) expect((await o.sup.query(`SELECT 1 FROM kartela_kalemi WHERE ana_brans = $1 AND alt_brans = $2 AND tali_brans = $3 LIMIT 1`, [x.ana, x.alt, x.tali])).rowCount).toBe(1); // YG-857
    const kartlar = (await o.sup.query(`SELECT r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.sahip_rol_ref WHERE k.tur = 'Kartela Önerileri' AND k.durum = 'Bekliyor'`)).rows.map((x) => x.rol_adi).sort();
    expect(kartlar).toEqual(['Operasyon Müdürü', 'Teknik Müdür']);
    const liste = (await o.ist('GET', '/api/kartela-onerileri', await o.gir('oy'))).json();
    expect(liste.oneriler.some((x: { kuyruk: string }) => x.kuyruk === q.kimlik)).toBe(true);
    expect((await o.ist('GET', '/api/kartela-onerileri', firmaC)).statusCode).toBe(403);
    const KO = { kuyruk: q.kimlik, ana: q.oneriler[0].ana, alt: q.oneriler[0].alt, tali: q.oneriler[0].tali, islem: ad, birim: 'adet', maliyet: 123.45 };
    const say = async () => (await o.sup.query(`SELECT count(*)::int n FROM kartela_kalemi WHERE islem = $1`, [ad])).rows[0].n;
    const a = await o.ist('POST', '/api/kartela-onerileri/onay', await o.gir('oy'), KO); expect(a.statusCode, a.body).toBe(200);
    expect(a.json()).toMatchObject({ makam: 'Operasyon Müdürü', durum: 'Onayda', bekleyen: 'Teknik Müdür' });
    expect(await say()).toBe(0); // tek onayla kartelaya girmez
    expect((await o.ist('POST', '/api/kartela-onerileri/onay', await o.gir('oy'), KO)).statusCode).toBe(409);
    const b = await o.ist('POST', '/api/kartela-onerileri/onay', await o.gir('ty'), KO); expect(b.statusCode, b.body).toBe(200);
    expect(b.json()).toMatchObject({ durum: 'Eklendi' }); expect(await say()).toBe(1);
    expect((await o.sup.query(`SELECT durum, kartela_kodu FROM katalog_gelistirme_kaydi WHERE kimlik = $1`, [q.kimlik])).rows[0]).toMatchObject({ durum: 'Kataloğa Eklendi', kartela_kodu: b.json().kod });
    // Program kendiliğinden güncellenir: firma aramasında maliyet bandıyla görünür.
    const h2 = await hazir();
    const ara = (await o.ist('GET', `/api/firma-portal/is-emri/${h2.isEmri}/kartela?q=${encodeURIComponent('FKL6 özel uygulama')}`, firmaC)).json();
    expect(ara.find((x: { kod: string }) => x.kod === b.json().kod)).toMatchObject({ islem: ad, bandAlt: 104.93, bandUst: 141.97 });
    // Yürüyen dosya geriye dönük değişmez: kalem Kartela Dışı kalır.
    expect((await o.sup.query(`SELECT kartela_kodu, kartela_disi FROM kapsam_satiri WHERE kimlik = $1`, [q.kapsam_satiri_ref])).rows[0]).toEqual({ kartela_kodu: null, kartela_disi: true });
    // Ret: gerekçe zorunlu; kalem kataloğa alınmaz.
    const r2 = await paketGonder(h2.isEmri, [{ aciklama: 'FKL6 tek seferlik özel iş', birim: 'adet', miktar: 1, fiyat: 50 }]); expect(r2.statusCode, r2.body).toBe(200);
    const q2 = (await o.sup.query(`SELECT kimlik FROM katalog_gelistirme_kaydi WHERE dosya_ref = $1`, [h2.dosya])).rows[0].kimlik;
    expect((await o.ist('POST', '/api/kartela-onerileri/ret', await o.gir('ty'), { kuyruk: q2 })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kartela-onerileri/ret', await o.gir('ty'), { kuyruk: q2, gerekce: 'Tek seferlik iş' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum, karar_gerekcesi FROM katalog_gelistirme_kaydi WHERE kimlik = $1`, [q2])).rows[0]).toEqual({ durum: 'Kataloğa Alınmadı', karar_gerekcesi: 'Tek seferlik iş' });
    // Eşitleme: eski düzende Ticari İşler Direktörüne açılmış bekleyen kart Yerine Geçti olur; ikinci çalıştırmada 0.
    const ko = (await o.sup.query(`INSERT INTO kart_onerisi (dosya_ref, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur, gerekce, hazirlayan_ref) VALUES ($1,$2,$3,$4,'FKL6 eski öneri','adet',10,'G',$5) RETURNING kimlik`, [h.dosya, ornek.ana_brans, ornek.alt_brans, ornek.tali_brans, o.K.ds])).rows[0].kimlik;
    await (await import('../src/is_motoru.js')).kartAc(o.db, { tur: 'Kart Önerisi', baslik: 'Kartela Önerisi · FKL6 eski öneri', ozet: 'G', hazirlayan: o.K.ds, zincir: [(await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`)).rows[0].kimlik], nesneTuru: 'Kart Önerisi', nesneKimligi: ko });
    const { fklK6KartlariniEsitle } = await import('../src/kartela_oneri.js');
    expect(await fklK6KartlariniEsitle(o.db)).toBe(1); expect(await fklK6KartlariniEsitle(o.db)).toBe(0);
    expect((await o.ist('GET', '/api/kartela-onerileri', await o.gir('ty'))).json().oneriler.some((x: { oneri: string }) => x.oneri === ko)).toBe(true);
    // Excel dışa aktarım: çözüm ortağı sürümünde satış fiyatı ve katsayı yok.
    const x = await o.ist('GET', '/api/kartela-disa-aktarim?tur=cozum&yeni=1', await o.gir('ty')); expect(x.statusCode).toBe(200); expect(x.headers['content-type']).toContain('spreadsheetml');
    expect((await o.ist('GET', '/api/kartela-disa-aktarim', firmaC)).statusCode).toBe(403);
  });
});

// DMO-5 (CEO 28.12.2026): kuyruğa yalnız gerçek kartela dışı kalem girer; aynı iş tek öneri; birim listeden.
describe('DMO-5 kartela önerisi kuyruğu ayıklanır', () => {
  it('metin satırları ayıklanır; deneme ve kartelada eşi olan kalem kuyruğa girmez; aynı iş farklı dosyalardan tek öneri; birim listeden; eşitleme ikinci çalıştırmada 0', async () => {
    const { kalemAdiAyikla, dmo5KuyruguEsitle } = await import('../src/kartela_oneri.js');
    expect(kalemAdiAyikla('S002 · Saildrive alt ünite (ayak) kontrolü: 1 adet · Kabul Ölçütü: sızdırmazlık')).toEqual({ ad: 'Saildrive alt ünite (ayak) kontrolü', kod: null });
    expect(kalemAdiAyikla('PROJE-01.02.01-01 · Onarım maliyet tahmini')).toEqual({ ad: 'Onarım maliyet tahmini', kod: 'PROJE-01.02.01-01' });
    for (const x of ['Tahmini Süre: 45 gün', 'Malzeme İhtiyacı: var', 'Deneme kaydı: ekran incelemesi için örnek metin.', 'Kartela Dışı', 'Gövde / Laminasyon / Cam elyafı']) expect(kalemAdiAyikla(x), x).toBeNull();
    const kart = (await o.sup.query(`SELECT islem FROM kartela_kalemi WHERE kod = $1 ORDER BY surum DESC LIMIT 1`, [KARTELA])).rows[0].islem as string;
    const ad = 'DMO5 özel kalıp çıkarma işi';
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); // önceki testlerin dosyaları kapasiteyi doldurmasın
    const h1 = await hazir(); const h2 = await hazir();
    expect((await paketGonder(h1.isEmri, [{ aciklama: ad, birim: 'adet', miktar: 1, fiyat: 70 }, { aciklama: 'Deneme kaydı: ekran incelemesi için örnek metin.', birim: 'adet', miktar: 1, fiyat: 10 }, { aciklama: kart, birim: 'adet', miktar: 1, fiyat: 20 }])).statusCode).toBe(200);
    expect((await paketGonder(h2.isEmri, [{ aciklama: ad.toLocaleUpperCase('tr'), birim: 'adet', miktar: 1, fiyat: 80 }])).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT aciklama FROM katalog_gelistirme_kaydi WHERE dosya_ref = $1`, [h1.dosya])).rows.map((x) => x.aciklama)).toEqual([ad]);
    const liste = (await o.ist('GET', '/api/kartela-onerileri', await o.gir('oy'))).json();
    const s = liste.oneriler.filter((x: { aciklama: string }) => x.aciklama.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'));
    expect(s).toHaveLength(1); expect(s[0].dosyalar.sort()).toEqual([h1.dosyaNo, h2.dosyaNo].sort());
    expect(liste.birimler).toContain('adet');
    const sec = s[0].oneriler[0] ?? liste.branslar[0];
    const KO = { kuyruk: s[0].kuyruk, ana: sec.ana, alt: sec.alt, tali: sec.tali, islem: ad, birim: 'adet', maliyet: 75 };
    expect((await o.ist('POST', '/api/kartela-onerileri/onay', await o.gir('oy'), { ...KO, birim: 'Uydurma' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kartela-onerileri/onay', await o.gir('oy'), { ...KO, islem: 'adet' })).json().hata).toBe('İşlem adı ile birim aynı olamaz.');
    expect((await o.ist('POST', '/api/kartela-onerileri/onay', await o.gir('oy'), KO)).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/kartela-onerileri/onay', await o.gir('ty'), KO)).json().durum).toBe('Eklendi');
    expect((await o.sup.query(`SELECT durum FROM katalog_gelistirme_kaydi WHERE dosya_ref = ANY($1)`, [[h1.dosya, h2.dosya]])).rows.map((x) => x.durum)).toEqual(['Kataloğa Eklendi', 'Kataloğa Eklendi']);
    // Eşitleme: eski veride kalmış bilgi satırı kalem gibi kuyrukta duruyorsa kapanır; ikinci çalıştırmada 0.
    const sr = (await o.sup.query(`SELECT s.kimlik FROM kapsam_satiri s JOIN kesif_paketi p ON p.cetvel_ref = s.cetvel_ref WHERE p.dosya_ref = $1 LIMIT 1`, [h2.dosya])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO katalog_gelistirme_kaydi (dosya_ref, kapsam_satiri_ref, anahtar, aciklama, birim) VALUES ($1,$2,'tahmini süre: 45 gün','Tahmini Süre: 45 gün','saat')`, [h2.dosya, sr]);
    expect((await dmo5KuyruguEsitle(o.db)).kuyruk).toBeGreaterThanOrEqual(1);
    expect((await o.sup.query(`SELECT durum, karar_gerekcesi FROM katalog_gelistirme_kaydi WHERE anahtar = 'tahmini süre: 45 gün'`)).rows[0]).toEqual({ durum: 'Kataloğa Alınmadı', karar_gerekcesi: 'Otomatik: kalem değil' });
    expect(await dmo5KuyruguEsitle(o.db)).toEqual({ kuyruk: 0, oneri: 0 });
  });
  it('TST-C: açık işi olmayan E2E deneme firması Pasif olur, eski hafta Eksik Kontrol kartı Yerine Geçti olur; silme yok, ikinci çalıştırmada 0', async () => {
    const { tstcEsitle } = await import('../src/firma_ek.js');
    const k = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref, ag_statusu) VALUES ($1,'E2E Firma TSTC','Çözüm Ortağı',$2,'Aktif') RETURNING kimlik`, [`S-TSTC${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, sahip_rol_ref) VALUES ('Eksik Kontrol Kayıtları', 'gorev', '2020-W01 · Eksik Kontrol Kayıtları (1)', 'Bekliyor', (SELECT kimlik FROM rol LIMIT 1))`);
    const r1 = await tstcEsitle(o.db);
    expect(r1.firma).toBeGreaterThanOrEqual(1); expect(r1.eksikKontrol).toBeGreaterThanOrEqual(1);
    expect((await o.sup.query(`SELECT ag_statusu FROM kurulus WHERE kimlik = $1`, [k])).rows[0].ag_statusu).toBe('Pasif');
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE baslik = '2020-W01 · Eksik Kontrol Kayıtları (1)'`)).rows[0].durum).toBe('Yerine Geçti');
    expect(await tstcEsitle(o.db)).toEqual({ firma: 0, eksikKontrol: 0, ileti: 0, tamamla: 0 });
  });
});

describe('DMO-10 firmadan revize teklif ve güncel kapsam cetveli', () => {
  it('onaylı paket sonrası Dosya Sorumlusu revize ister; firma yeniden gönderir; ortak onayla teklif güncel cetvelle revize olur ve onaya gönderilebilir; karar sonrası düğme yok', async () => {
    const { cetvelDegistiEngeli, dmo10CetvelEsitle } = await import('../src/teklif.js');
    const h = await hazir();
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 10, fiyat: 50 }])).statusCode).toBe(200);
    await olcutVeSinif(h.dosya);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('ty'), {})).statusCode).toBe(200);
    const t1 = (await o.sup.query(`SELECT kimlik, teklif_no, surum_no, cetvel_ref FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu <> 'Yerine Geçti'`, [h.dosya])).rows;
    expect(t1).toHaveLength(1);
    expect((await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('ds'))).json().revizeIstenebilir).toBe(true);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/revize-iste`, await o.gir('oy'), { gerekce: 'Miktar fazla görünüyor' })).statusCode).toBe(409); // yalnız Dosya Sorumlusu
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/revize-iste`, await o.gir('ds'), { gerekce: 'Miktar fazla görünüyor' })).statusCode).toBe(200);
    const fp = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kesif-paketi`, firmaC)).json();
    expect(fp.durum).toBe('İade Edildi'); expect(fp.iadeGerekcesi).toContain('LGM revize teklif istedi: Miktar fazla görünüyor'); expect(fp.kalemler).toHaveLength(1);
    const g2 = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 8, fiyat: 50 }]); expect(g2.statusCode, g2.body).toBe(200);
    await olcutVeSinif(h.dosya);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('ty'), {})).statusCode).toBe(200);
    const acik = (await o.sup.query(`SELECT f.kimlik, f.teklif_no, f.surum_no, f.statu, k.durum cetvel FROM fiyat_teklifi f JOIN kapsam_cetveli k ON k.kimlik = f.cetvel_ref WHERE f.dosya_ref = $1 AND f.statu <> 'Yerine Geçti'`, [h.dosya])).rows;
    expect(acik).toHaveLength(1); expect(acik[0]).toMatchObject({ teklif_no: t1[0].teklif_no, surum_no: t1[0].surum_no + 1, cetvel: 'Onaylı' });
    expect(await cetvelDegistiEngeli(o.db, acik[0].kimlik)).toBeNull(); // DMO-10: güncel cetvelle revize olan teklif onaya gönderilebilir
    expect((await o.sup.query(`SELECT statu FROM fiyat_teklifi WHERE kimlik = $1`, [t1[0].kimlik])).rows[0].statu).toBe('Yerine Geçti');
    expect(await dmo10CetvelEsitle(o.db)).toMatchObject({ tasinan: 0 }); // eşitleme: taşınacak taslak kalmadı
  });
});

describe('DMO-12 Teknik Rapor ve Fiyat Teklifi iki adım', () => {
  it('gönderimle keşif iş emri Aktif kalır, ortak onayla Tamamlandı olur (KOD-2); fiyatsız Çözüm Ortağı Teknik Raporu ve ayrı numaralı Çözüm Ortağı Fiyat Teklifi belgesi kuyruğa girer; paketli keşifte İş Tamamlandı yok; iade sonrası yeniden gönderim çalışır', async () => {
    const { coBelgeTanim } = await import('../src/belge_uret.js');
    const h = await hazir();
    await o.sup.query(`UPDATE is_emri SET statu = 'Aktif' WHERE kimlik = $1`, [h.isEmri]);
    const g = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 10, fiyat: 50 }]); expect(g.statusCode, g.body).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [h.isEmri])).rows[0].statu).toBe('Aktif');
    const p = (await o.sup.query(`SELECT kimlik FROM kesif_paketi WHERE is_emri_ref = $1`, [h.isEmri])).rows[0].kimlik;
    expect((await o.sup.query(`SELECT tur FROM belge_uretim WHERE nesne = $1 ORDER BY tur`, [p])).rows.map((x) => x.tur)).toEqual(['Çözüm Ortağı Fiyat Teklifi', 'Çözüm Ortağı Teknik Raporu']);
    const tr = await coBelgeTanim(o.db, p, false); const ft = await coBelgeTanim(o.db, p, true);
    expect(tr.t.ad).toBe('Çözüm Ortağı Teknik Raporu'); expect(ft.t.ad).toBe('Çözüm Ortağı Fiyat Teklifi'); expect(tr.t.no).not.toBe(ft.t.no);
    expect(JSON.stringify(tr.t.bolumler)).not.toContain('Birim Fiyat'); expect(JSON.stringify(ft.t.bolumler)).toContain('Birim Fiyat');
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${h.isEmri}/tamamlandi`, firmaC)).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/iade`, await o.gir('ty'), { gerekce: 'Miktarı düzeltiniz' })).statusCode).toBe(200);
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 9, fiyat: 50 }])).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [h.isEmri])).rows[0].statu).toBe('Aktif'); // iade sırasında Aktif kalır
    await olcutVeSinif(h.dosya);
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('ty'), {})).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [h.isEmri])).rows[0].statu).toBe('Tamamlandı'); // KOD-2: ortak onayla
  });
});

// TRF-1 (CEO 29.12.2026): Teknik Rapor kalemleri ile Fiyat Teklifi kalemleri bağımsız seçilir (ör. raporda 1, teklifte 5; raporda 8, teklifte 23).
describe('TRF-1 rapor ve teklif kalemleri bağımsız', () => {
  const diger = (n: number, fiyat = 10) => Array.from({ length: n }, (_, i) => ({ aciklama: `TRF ek işlem ${i + 1}`, birim: 'adet', miktar: 1 + i, fiyat }));
  it('raporda 1, teklifte 5 kalem: gönderilir; LGM 5 fiyatlı satır ve 1 rapor kalemi görür, fark notu; ortak onayla LGM teklifi 5 kalemden oluşur', async () => {
    const h = await hazir();
    const r = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }, ...diger(4)], { raporKalemleri: [{ kartela: KARTELA, miktar: 1 }] });
    expect(r.statusCode, r.body).toBe(200);
    const v = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(v.paket.satirlar).toHaveLength(5); expect(v.paket.satirlar.every((s: { birim_fiyat_eur: number }) => s.birim_fiyat_eur > 0)).toBe(true);
    expect(v.paket.raporKalemleri).toEqual([{ kartela: KARTELA, aciklama: expect.any(String), birim: expect.any(String), miktar: 1 }]); expect(v.paket.kalemFarki).toBe(true);
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kesif-paketi`, firmaC)).json();
    expect(fv.raporKalemleri).toHaveLength(1); expect(fv.kalemler).toHaveLength(5);
    await olcutVeSinif(h.dosya);
    const on = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('ty'), {}); expect(on.statusCode, on.body).toBe(200);
    const p = (await o.sup.query(`SELECT fiyat_teklifi_ref FROM kesif_paketi WHERE is_emri_ref = $1 ORDER BY surum DESC LIMIT 1`, [h.isEmri])).rows[0];
    expect((await o.sup.query(`SELECT count(*)::int n FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [p.fiyat_teklifi_ref])).rows[0].n).toBe(5);
    // İZL-6: ortak onayla tamamlanan keşif iş emrinde teknik kabul, sapma ve teşhisi belirsiz işareti yapılmaz (409, açıklamalı).
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [h.isEmri])).rows[0].statu).toBe('Tamamlandı');
    const tu = await o.gir('tu');
    expect((await o.ist('POST', `/api/is-emri/${h.isEmri}/teknik-kabul`, tu, { sonuc: 'Kabul' })).json().hata).toContain('teknik kabul gerekmez');
    expect((await o.ist('POST', `/api/is-emri/${h.isEmri}/sapma`, tu, { tur: 'Süre', karar: 'Kabul', aciklama: 'x' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/is-emri/${h.isEmri}/teshisi-belirsiz`, tu, { deger: true })).statusCode).toBe(409);
  });
  it('U1-036 (K33): teklifteki kartela işlem kalemi raporda yoksa nazik iletiyle reddedilir', async () => {
    const h = await hazir();
    const r = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }], { raporKalemleri: [{ aciklama: 'TRF başka iş', birim: 'adet', miktar: 1 }] });
    expect(r.statusCode).toBe(400); expect(r.json().hata).toContain('Teknik Raporda yok');
  });
  it('raporda 8, teklifte 23 kalem; iade ve yeniden gönderimde iki liste bağımsız kalır; rapor kalemi boşsa ret; eski istemci (raporKalemleri yok) teklif kalemlerini rapora yazar; 0693 taşıması', async () => {
    const h = await hazir();
    const tr8 = Array.from({ length: 8 }, (_, i) => ({ aciklama: `TRF rapor işi ${i + 1}`, birim: 'adet', miktar: 1 }));
    expect((await paketGonder(h.isEmri, diger(23), { raporKalemleri: [] })).json().hata).toContain('Teknik Rapora en az bir');
    const r = await paketGonder(h.isEmri, diger(23), { raporKalemleri: tr8 }); expect(r.statusCode, r.body).toBe(200);
    const v = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(v.paket.satirlar).toHaveLength(23); expect(v.paket.raporKalemleri).toHaveLength(8);
    expect(v.paket.firmaToplam).toBe(R2(diger(23).reduce((a, k) => a + k.miktar * k.fiyat, 0)));
    expect((await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/iade`, await o.gir('ty'), { gerekce: 'Teklif kalemlerini gözden geçiriniz' })).statusCode).toBe(200);
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}/kesif-paketi`, firmaC)).json();
    expect(fv.raporKalemleri).toHaveLength(8); expect(fv.kalemler).toHaveLength(23);
    const r2 = await paketGonder(h.isEmri, diger(22), { raporKalemleri: tr8 }); expect(r2.statusCode, r2.body).toBe(200);
    const v2 = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    expect(v2.paket.satirlar).toHaveLength(22); expect(v2.paket.raporKalemleri).toHaveLength(8);
    // 0693 taşıması: rapor kalemi olmayan paketin raporuna son paketin teklif kalemleri kopyalanır (tekrar çalıştırılabilir).
    const fr = (await o.sup.query(`SELECT firma_raporu_ref FROM kesif_paketi WHERE is_emri_ref = $1 ORDER BY surum DESC LIMIT 1`, [h.isEmri])).rows[0].firma_raporu_ref;
    await o.sup.query(`DELETE FROM firma_teknik_raporu_kalemi WHERE rapor_ref = $1`, [fr]);
    const { readFileSync } = await import('node:fs'); const { join } = await import('node:path');
    const sql = readFileSync(join(import.meta.dirname, '..', '..', '..', 'veritabani', 'gocler', '0693_trf1_teknik_rapor_kalemleri.sql'), 'utf8');
    const tasima = sql.slice(sql.indexOf('INSERT INTO firma_teknik_raporu_kalemi'), sql.indexOf('ON CONFLICT DO NOTHING;') + 'ON CONFLICT DO NOTHING'.length);
    await o.sup.query(tasima); await o.sup.query(tasima);
    expect((await o.sup.query(`SELECT count(*)::int n FROM firma_teknik_raporu_kalemi WHERE rapor_ref = $1`, [fr])).rows[0].n).toBe(22);
    // Eski istemci: raporKalemleri gönderilmezse rapor kalemleri teklif kalemleridir.
    const h3 = await hazir(); expect((await paketGonder(h3.isEmri, diger(3))).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/dosya/${h3.dosya}/kesif-paketi`, await o.gir('oy'))).json().paket).toMatchObject({ kalemFarki: false });
  });
  it('KTR-1, YNT-3: firma teklifinde altı kalem türü; Teknik Müdürün yöntem raporu kutusu onayla dosyaya yazılır; tür kapsam satırına, LGM teklifine ve PDF sütununa taşınır; malzeme, nakliye ve masraf kartela önerisine düşmez', async () => {
    const h4 = await hazir();
    const kl = [{ kartela: KARTELA, miktar: 10, fiyat: 55 }, { kartela: KARTELA, miktar: 2, fiyat: 55, tur: 'Yenileme' }, { aciklama: 'Epoksi reçine, Marka X', birim: 'kg', miktar: 4, fiyat: 30, tur: 'Malzeme' },
      { aciklama: 'Tekne taşıma', birim: 'adet', miktar: 1, fiyat: 200, tur: 'Nakliye' }, { aciklama: 'Lift kullanım bedeli', birim: 'adet', miktar: 1, fiyat: 150, tur: 'Masraf' }, { aciklama: 'Ek ustalık', birim: 'saat', miktar: 3, fiyat: 40, tur: 'İşçilik' }];
    expect((await paketGonder(h4.isEmri, [...kl.slice(0, 2), { ...kl[2], tur: 'Yanlış' }])).json().hata).toContain('kalem türünü');
    const g = await paketGonder(h4.isEmri, kl); expect(g.statusCode, g.body).toBe(200);
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${h4.isEmri}/kesif-paketi`, firmaC)).json();
    expect(fv.kalemler.map((k: { tur: string }) => k.tur)).toEqual(['Onarım', 'Yenileme', 'Malzeme', 'Nakliye', 'Masraf', 'İşçilik']);
    const ks = (await o.sup.query(`SELECT s.kalem_turu, s.isin_niteligi, s.bedel_turu FROM kapsam_satiri s JOIN kesif_paketi p ON p.cetvel_ref = s.cetvel_ref WHERE p.dosya_ref = $1 ORDER BY s.satir_kodu`, [h4.dosya])).rows;
    expect(ks[1]).toMatchObject({ kalem_turu: 'Yenileme', isin_niteligi: 'Yenileme (Değişim)', bedel_turu: 'İşçilik' }); expect(ks[2]).toMatchObject({ kalem_turu: 'Malzeme', isin_niteligi: 'Onarım', bedel_turu: 'Malzeme' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM katalog_gelistirme_kaydi WHERE dosya_ref = $2 AND aciklama = ANY($1)`, [['Epoksi reçine, Marka X', 'Tekne taşıma', 'Lift kullanım bedeli'], h4.dosya])).rows[0].n).toBe(0);
    await olcutVeSinif(h4.dosya, 'B');
    expect((await o.sup.query(`SELECT yontem_raporu_gerekli FROM dosya WHERE kimlik = $1`, [h4.dosya])).rows[0].yontem_raporu_gerekli).toBe(false); // YNT-3: varsayılan Gerekmez
    const r = await o.ist('POST', `/api/dosya/${h4.dosya}/kesif-paketi/onay`, await o.gir('ty'), { yontemRaporu: true }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT yontem_raporu_gerekli FROM dosya WHERE kimlik = $1`, [h4.dosya])).rows[0].yontem_raporu_gerekli).toBe(true); // YNT-3: tek kutu
    const tk = r.json().teklif.kimlik as string;
    const tl = (await o.sup.query(`SELECT kalem_turu FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [tk])).rows.map((x) => x.kalem_turu);
    expect(tl).toEqual(['Onarım', 'Yenileme', 'Malzeme', 'Nakliye', 'Masraf', 'İşçilik']);
    const { teklifTanim } = await import('../src/belge_uret.js');
    const tb = (await teklifTanim(o.db, tk, 'K', 'https://x')).t.bolumler.find((x) => x.tur === 'tablo')!;
    const sut = (tb as { sutunlar: { ad: string }[] }).sutunlar.map((x) => x.ad); expect(sut).toContain('Kalem Türü'); expect(sut).not.toContain('Bedel Türü');
    expect((tb as { toplamlar: { et: string }[] }).toplamlar.some((x) => x.et.includes('Malzeme'))).toBe(true);
  });
});

// U2-007, U2-008 (K37): keşifsiz teklif izninde firmaya yalnız Teknik Rapor ve Fiyat Teklifi adımı gider; keşif tarihi ve iş emri kabulü istenmez,
// Keşfi Planla işi izin anında kapanır, firmaya işlem bekleyen bildirim gider; gönderim iş emrinin kabulü sayılır.
describe('U2-008 keşifsiz teklif izni sonrası firma', () => {
  it('izinle Keşfi Planla kapanır, firmaya bildirim gider; Kabul Bekliyor keşif iş emrinde paket gönderilir ve iş emri kabul edilmiş olur', async () => {
    const h = await hazir(false);
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Hasar onarımı', statu = 'Aktif', oncelik = 'Normal', asama = 'Keşif' WHERE kimlik = $1`, [h.dosya]);
    const { kartAc } = await import('../src/is_motoru.js');
    await kartAc(o.db, { tur: 'Keşfi Planla', kategori: 'gorev', baslik: `${h.dosyaNo} · Keşfi Planla`, sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: h.dosya });
    // İzinden önce firma iş emrini kabul etmeden paket gönderemez.
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }])).statusCode).toBe(409);
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}`, firmaC)).json().kesifsizIzin).toBe(false);
    const iz = await o.ist('POST', `/api/dosya/${h.dosya}/kesifsiz-teklif-izni`, await o.gir('oy'), { gerekce: 'Yat yurt dışında; fotoğraflarla teklif hazırlanacak' });
    expect(iz.statusCode, iz.body).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE tur = 'Keşfi Planla' AND nesne_kimligi = $1`, [h.dosya])).rows.every((r) => r.durum !== 'Bekliyor')).toBe(true);
    const bl = (await o.sup.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`is-emri:${h.isEmri}:kesifsiz`])).rows;
    expect(bl.length).toBeGreaterThan(0); expect(bl[0].baslik).toContain('Keşif Yapılmadan Teknik Rapor ve Fiyat Teklifi');
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${h.isEmri}`, firmaC)).json();
    expect(fv.kesifsizIzin).toBe(true); expect(fv.kesifTarihiGerekir).toBe(false);
    const r = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }]);
    expect(r.statusCode, r.body).toBe(200);
    const e = (await o.sup.query(`SELECT statu, firma_yaniti, firma_kabul_zamani FROM is_emri WHERE kimlik = $1`, [h.isEmri])).rows[0];
    expect(e.statu).not.toBe('Kabul Bekliyor'); expect(e.firma_yaniti).toBe('Kabul'); expect(e.firma_kabul_zamani).not.toBeNull();
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'İş Emri Yanıtı: Kabul' AND gerekce LIKE 'Keşifsiz teklif izni%'`, [h.isEmri])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT durum FROM kesif_paketi WHERE is_emri_ref = $1 ORDER BY surum DESC LIMIT 1`, [h.isEmri])).rows[0].durum).toBe('Kontrolde');
  });
  it('KŞF-Z1 (CEO 02.01.2027): dosyada keşif firması yoksa izin firma seçilmeden verilmez; firma seçilince teklif isteği o firmaya gider, firma keşifsiz adımı görür', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
    await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Hasar onarımı', statu = 'Aktif', oncelik = 'Normal', asama = 'Keşif', ticari_sorumlu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ts]);
    await o.sup.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE dosya_ref = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `x${Math.random()}`]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN'`, [d.kimlik])).rows[0].n).toBe(0);
    const oy = await o.gir('oy');
    const g = (await o.ist('GET', `/api/dosya/${d.kimlik}`, oy)).json(); expect(g.kesifFirmasiGerekir).toBe(true); expect(g.yetki.kesifsizIzin).toBe(true);
    const ad = await o.ist('GET', `/api/dosya/${d.kimlik}/kesif-adaylari`, oy); expect(ad.statusCode, ad.body).toBe(200);
    expect(ad.json().firmalar.some((x: { kimlik: string }) => x.kimlik === firma)).toBe(true);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/kesif-adaylari`, await o.gir('ds'))).statusCode).toBe(403); // yalnız izin verebilen (karar 114)
    const u = `/api/dosya/${d.kimlik}/kesifsiz-teklif-izni`;
    const yok = await o.ist('POST', u, oy, { gerekce: 'Küçük boya hasarı; fotoğrafla net' });
    expect(yok.statusCode).toBe(400); expect(yok.json().hata).toContain('firmayı seçiniz');
    expect((await o.sup.query(`SELECT kesifsiz_teklif_izni FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].kesifsiz_teklif_izni).toBeNull();
    const r = await o.ist('POST', u, oy, { gerekce: 'Küçük boya hasarı; fotoğrafla net', firma });
    expect(r.statusCode, r.body).toBe(200);
    const kn = (await o.sup.query(`SELECT kimlik, statu, kurulus_ref, hazirlayan_ref FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN'`, [d.kimlik])).rows;
    expect(kn).toHaveLength(1); expect(kn[0]).toMatchObject({ statu: 'Kabul Bekliyor', kurulus_ref: firma, hazirlayan_ref: o.K.ty });
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Keşifsiz Teklif İsteği Firmaya Gönderildi'`, [d.kimlik])).rowCount).toBe(1);
    const bl = (await o.sup.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`is-emri:${kn[0].kimlik}`])).rows;
    expect(bl.length).toBeGreaterThan(0); expect(bl.every((x) => String(x.baslik).includes('Keşif Yapılmadan Teknik Rapor ve Fiyat Teklifi'))).toBe(true);
    const fv = (await o.ist('GET', `/api/firma-portal/is-emri/${kn[0].kimlik}`, firmaC)).json(); expect(fv.kesifsizIzin).toBe(true); expect(fv.kesifTarihiGerekir).toBe(false);
    expect((await paketGonder(kn[0].kimlik, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }])).statusCode).toBe(200);
  });
  it('U2-017: paket onayında firmaya tek kabul bildirimi gider (Teklif Sonucu: Seçildi ayrıca gitmez)', async () => {
    const h = await hazir();
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 2, fiyat: 50 }])).statusCode).toBe(200);
    await olcutVeSinif(h.dosya);
    const on = await o.ist('POST', `/api/dosya/${h.dosya}/kesif-paketi/onay`, await o.gir('ty'), {}); expect(on.statusCode, on.body).toBe(200);
    const fk = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
    const bl = (await o.sup.query(`SELECT baslik FROM bildirim WHERE kullanici_ref = $1 AND (baslik LIKE '%Teklif Sonucu: Seçildi%' OR baslik LIKE '%Teklif Sonucu%' OR baslik LIKE $2)`, [fk, `%${h.dosyaNo}%Kabul Edildi%`])).rows.map((r) => r.baslik as string);
    expect(bl.filter((x) => x.includes('Teklif Sonucu')).filter((x) => x.includes(h.dosyaNo))).toEqual([]);
    expect(bl.filter((x) => x.includes('Kabul Edildi')).length).toBe(1);
  });
  it('U2-001: rapor ve teklif miktarı farklıysa Teknik Müdür kalem adıyla görür (TRF-1 gereği gönderim durmaz)', async () => {
    const h = await hazir();
    const r = await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 10, fiyat: 50 }], { raporKalemleri: [{ kartela: KARTELA, miktar: 12 }] });
    expect(r.statusCode, r.body).toBe(200);
    const v = (await o.ist('GET', `/api/dosya/${h.dosya}/kesif-paketi`, await o.gir('ty'))).json();
    expect(v.paket.miktarFarki).toEqual([{ aciklama: expect.any(String), rapor: 12, teklif: 10 }]);
  });
});

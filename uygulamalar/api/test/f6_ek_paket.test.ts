import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';

/**
 * F6-K2 (CEO 28.12.2026, "olması gerektiği hale getir"): keşif paketli dosyada ek kapsamın Ek Teknik Raporu ve Ek Fiyat Teklifi firmanın ek keşif paketiyle
 * kendiliğinden oluşur. Ek bulgu iletisi (BLD-04) LGM'ye elle 1 iş günü (24 saat) süreli Ek Teknik Rapor görevi ve ek teklif görevi açmaz; paketsiz eski dosyada açar.
 * Bekleyen eski görevler kurulumda "Yerine Geçti" ile kapanır, tekrar çalıştırmada 0 sayar. Firmanın ek paket süresi keşif iş emrinin mevcut rapor süresidir.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı' };
const FIRMA_EP = 'firma@deneme.yatonet.local';
const KARTELA = 'KESIF-01.01.03-01'; // maliyet 51,00 → bant 43,35–58,65
const RAPOR = { tarih: '2026-12-20', bulgular: 'İskele baş bordada boya kabarması', sure: 5, degerlendirme: 'Onarım yerinde yapılabilir' };
let o: Ortam; let firma: string; let firmaC: string;

async function firmaGir() {
  const g = await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: 'Sinama-Parolasi-2026!' } });
  const c = ana.ckr(g); const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
}
/** Firmaya giden ve firmaca kabul edilmiş keşif iş emri (aynı dosyada ikinci kez çağrılınca ek kapsamın keşif iş emri). */
async function kesifIsEmri(dosya: string, kapsam = 'Keşif') {
  const r = await o.ist('POST', `/api/dosya/${dosya}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Marmaris', kapsam, bedel: 0 });
  expect(r.statusCode, r.body).toBe(200);
  expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [r.json().kimlik])).rows[0].statu).toBe('Kabul Bekliyor');
  await o.sup.query(`UPDATE is_emri SET statu = 'Başlangıç Kontrolünde', firma_yaniti = 'Kabul', firma_kabul_zamani = now() WHERE kimlik = $1`, [r.json().kimlik]);
  return r.json().kimlik as string;
}
async function hazir() {
  const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
  await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
  await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
  await o.sup.query(`UPDATE dosya SET ticari_sorumlu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ts]);
  await o.sup.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE dosya_ref = $1`, [d.kimlik]);
  await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `x${Math.random()}`]);
  return { dosya: d.kimlik as string, dosyaNo: d.dosyaNo as string, isEmri: await kesifIsEmri(d.kimlik) };
}
const paketGonder = (isEmri: string, kalemler: object[]) => o.ist('POST', `/api/firma-portal/is-emri/${isEmri}/kesif-paketi`, firmaC, { ...RAPOR, kalemler });
/** Ölçüt, kabul sınıfı ve iki müdürün ortak onayı; son onayın yanıtı döner. */
async function ortakOnay(dosya: string) {
  const v = (await o.ist('GET', `/api/dosya/${dosya}/kesif-paketi`, await o.gir('oy'))).json();
  for (const s of v.paket.satirlar) expect((await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/satir`, await o.gir('oy'), { satir: s.kimlik, olcut: 'Yüzey düz, iki kat boya, kabarma yok' })).statusCode).toBe(200);
  expect((await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: 'C' })).statusCode).toBe(200);
  expect((await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/onay`, await o.gir('oy'), {})).statusCode).toBe(200);
  const r = await o.ist('POST', `/api/dosya/${dosya}/kesif-paketi/onay`, await o.gir('ty'), {}); expect(r.statusCode, r.body).toBe(200);
  return r.json();
}
/** BLD-04 doğan görevleri (yeni ve tüm durumlar). */
const doganlar = async (dosya: string) => (await o.sup.query(`SELECT k.kimlik, k.ozet, k.durum, k.son_zaman, k.olusturma_zamani, r.rol_adi, k.sahip_kullanici_ref FROM is_karti k LEFT JOIN rol r ON r.kimlik = k.sahip_rol_ref WHERE k.tur = 'Doğan Görev' AND k.kaynak_kod = 'BLD-04' AND k.nesne_kimligi = $1 ORDER BY k.olusturma_zamani`, [dosya])).rows;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_f6_ek_paket', KADRO);
  firmaC = await firmaGir();
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Ek Paket Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  const k = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  expect((await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: k })).statusCode).toBe(200);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('F6-K2: paketli dosyada ek kapsam ek keşif paketiyle gelir; elle 24 saatlik ek rapor işi açılmaz', () => {
  let h: Awaited<ReturnType<typeof hazir>>; let anaTeklif: string;

  it('ek bulgu iletisi (BLD-04) paketli dosyada Teknik Uzmana ek rapor, Muhasebe ve Finans Uzmanına ek teklif görevi açmaz; paketsiz eski dosyada açar', async () => {
    const { doganGorevAc } = await import('../src/ihbar.js');
    h = await hazir();
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 10, fiyat: 50 }])).statusCode).toBe(200);
    expect(await doganGorevAc(o.db, 'BLD-04', h.dosyaNo, `f6k:${h.dosya}`)).toBe(1); // yalnız Dosya Sorumlusunun iletim görevi
    const p = await doganlar(h.dosya);
    expect(p).toHaveLength(1); expect(p[0].sahip_kullanici_ref).toBe(o.K.ds); expect(p[0].ozet).toMatch(/^İletimi yürütmek/);
    expect(p.some((k) => /Ek Teknik Raporu|Ek Fiyat Teklifini/.test(k.ozet))).toBe(false);
    // Paketsiz eski dosya: Teknik Uzmana 1 iş günü süreli Ek Teknik Rapor görevi ve ek teklif görevi katalogdaki gibi açılır.
    const e = await o.dosyaAc(); await o.ekipKur(e.kimlik);
    expect(await doganGorevAc(o.db, 'BLD-04', e.dosyaNo, `f6k:${e.kimlik}`)).toBe(3);
    const ek = (await doganlar(e.kimlik)).find((k) => /^Ek Teknik Raporu/.test(k.ozet))!;
    expect(ek.sahip_kullanici_ref).toBe(o.K.tu); expect(ek.son_zaman).not.toBeNull();
    expect(new Date(ek.son_zaman).getTime() - new Date(ek.olusturma_zamani).getTime()).toBeGreaterThanOrEqual(24 * 3_600_000 - 60_000);
  });

  it('kurulum eşitlemesi paketli dosyadaki bekleyen elle ek rapor ve ek teklif görevlerini Yerine Geçti ile kapatır; tekrar çalışınca 0; eski dosyanınkine dokunmaz', async () => {
    const { kartAc } = await import('../src/is_motoru.js'); const { f6kKartlariniEsitle } = await import('../araclar/kurulum.js');
    const rol = async (r: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [r])).rows[0].kimlik as string;
    // F6-K2 öncesi açılmış görevlerin benzeri (katalogdaki metinle).
    await kartAc(o.db, { tur: 'Doğan Görev', kategori: 'gorev', baslik: `${h.dosyaNo} · Ek Teknik Raporu Hazırlamak`, kaynakKod: 'BLD-04', ozet: 'Ek Teknik Raporu firma girdisinden itibaren 1 iş günü içinde hazırlamak', sahipKullanici: o.K.tu, sonZaman: new Date(Date.now() + 24 * 3_600_000), nesneTuru: 'Dosya', nesneKimligi: h.dosya });
    await kartAc(o.db, { tur: 'Doğan Görev', kategori: 'gorev', baslik: `${h.dosyaNo} · Ek Fiyat Teklifini Hazırlamak`, kaynakKod: 'BLD-04', ozet: 'Ek Fiyat Teklifini en kısa sürede hazırlamak', sahipRol: await rol('Muhasebe ve Finans Uzmanı'), nesneTuru: 'Dosya', nesneKimligi: h.dosya });
    const c = await o.db.connect();
    try {
      expect(await f6kKartlariniEsitle(c)).toBe(2);
      expect(await f6kKartlariniEsitle(c)).toBe(0);
    } finally { c.release(); }
    const p = await doganlar(h.dosya);
    expect(p.filter((k) => /^Ek (Teknik Raporu|Fiyat Teklifini)/.test(k.ozet)).map((k) => k.durum)).toEqual(['Yerine Geçti', 'Yerine Geçti']);
    expect(p.find((k) => /^İletimi/.test(k.ozet))!.durum).toBe('Bekliyor');
    // Eski dosyanın görevi açık kalır.
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Doğan Görev' AND kaynak_kod = 'BLD-04' AND durum = 'Bekliyor' AND ozet LIKE 'Ek Teknik Raporu%'`)).rows[0].n).toBe(1);
  });

  it('onaylı ana teklifi olan dosyada ek kapsamın keşif iş emrine firmanın mevcut rapor süresi işler; gecikmede görev Dosya Sorumlusuna, Teknik Uzmana değil', async () => {
    const r = await ortakOnay(h.dosya);
    anaTeklif = r.teklif.kimlik;
    expect((await o.sup.query(`SELECT teklif_turu, ana_teklif_ref FROM fiyat_teklifi WHERE kimlik = $1`, [anaTeklif])).rows[0]).toEqual({ teklif_turu: 'Fiyat Teklifi', ana_teklif_ref: null });
    await o.sup.query(`UPDATE fiyat_teklifi SET statu = 'Karar', karar = 'Tam Onay', karar_zamani = now() WHERE kimlik = $1`, [anaTeklif]); // onay akışı teklif testlerinde
    h.isEmri = await kesifIsEmri(h.dosya, 'Ek kapsam: söküm sonrası gizli hasar');
    const { firmaRaporSureIsle } = await import('../src/firma_rapor_sure.js');
    const oncelik = (await o.sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [h.dosya])).rows[0].oncelik as string;
    const saat = Number((await o.sup.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [{ Kritik: 'rapor_sure_saat_kritik', Yüksek: 'rapor_sure_saat_yuksek', Normal: 'rapor_sure_saat_normal', Planlı: 'rapor_sure_saat_planli' }[oncelik]])).rows[0].deger);
    expect(await firmaRaporSureIsle(o.db, new Date(Date.now() + (saat + 1) * 3_600_000))).toBeGreaterThanOrEqual(1);
    const k = (await o.sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE tur = 'Firma Raporu Gecikti' AND nesne_kimligi = $1`, [h.isEmri])).rows;
    expect(k).toHaveLength(1); expect(k[0].sahip_kullanici_ref).toBe(o.K.ds);
  });

  it('ek keşif paketinin ortak onayıyla Ek Teknik Rapor ve ana teklife bağlı Ek Fiyat Teklifi kendiliğinden oluşur; LGM rapor veya cetvel kartı açılmaz', async () => {
    expect((await paketGonder(h.isEmri, [{ kartela: KARTELA, miktar: 4, fiyat: 52 }, { aciklama: 'Makine yatağı çatlak onarımı', birim: 'adet', miktar: 1, fiyat: 900 }])).statusCode).toBe(200);
    const r = await ortakOnay(h.dosya);
    expect(r.durum).toBe('Onaylandı'); expect(r.teklif?.kimlik).toBeTruthy();
    expect((await o.sup.query(`SELECT teklif_turu, ana_teklif_ref FROM fiyat_teklifi WHERE kimlik = $1`, [r.teklif.kimlik])).rows[0]).toEqual({ teklif_turu: 'Ek Fiyat Teklifi', ana_teklif_ref: anaTeklif });
    { // T3-144: ek paketin Ek Fiyat Teklifi de paketlidir; parasal onay kartı "Ek Keşif Paketi" yazar, onayında Müşteriye Gönder yerine doğrudan Dış Gönderim Teyidi hazırlanır.
      const tk = await import('../src/teklif.js');
      expect(await tk.paketliTeklifMi(o.db, (await tk.teklifSatiri(o.db, r.teklif.kimlik))!)).toBe(true);
      if (r.teklif.durum === 'İç Onayda') expect((await o.kart('Fiyat Teklifi', r.teklif.kimlik)).baslik).toContain('Ek Keşif Paketi · Parasal Onay'); }
    const p = (await o.sup.query(`SELECT teknik_rapor_ref FROM kesif_paketi WHERE is_emri_ref = $1 AND durum = 'Onaylandı'`, [h.isEmri])).rows[0];
    expect((await o.sup.query(`SELECT rapor_turu, durum FROM teknik_rapor WHERE kimlik = $1`, [p.teknik_rapor_ref])).rows[0]).toEqual({ rapor_turu: 'Ek Teknik Rapor', durum: 'Onaylı' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur IN ('Teknik Rapor', 'Kapsam Cetveli') AND nesne_kimligi IN (SELECT kimlik::text FROM teknik_rapor WHERE dosya_ref = $1 UNION ALL SELECT kimlik::text FROM kapsam_cetveli WHERE dosya_ref = $1)`, [h.dosya])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Doğan Görev' AND kaynak_kod = 'BLD-04' AND nesne_kimligi = $1 AND durum = 'Bekliyor' AND sahip_kullanici_ref = $2`, [h.dosya, o.K.tu])).rows[0].n).toBe(0);
  });
});

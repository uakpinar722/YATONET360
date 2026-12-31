import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { kapanisEksikleri } from '../src/saha.js';
import { kartAc } from '../src/is_motoru.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';

/**
 * F2 son düzeltme partisi (CEO 26.12.2026: RK2-A ve KOD-1…5 A).
 * KOD-1: dosya kapanışında keşif, Teknik Uzmanın keşif kaydı VEYA ortak onaylı keşif paketiyle tamamlanmış sayılır.
 * KOD-2: ortak onayla keşif iş emri kendiliğinden Tamamlandı olur; iş emrine bağlı açık görev ve işlem kartları kapanır; iz kaydı düşer.
 * KOD-3: paketli dosyada Kapsam Hazırlık Toplantısı akıştan kalkar; paketsiz dosyada mevcut davranış sürer.
 * KOD-5: izin yazısı gerektiren kapsam Keşif Paketi ekranında bilgi uyarısıdır (engel değil).
 * (RK2-A f2b_omurga ve f2_ek içinde, KOD-4 f2b_omurga içinde sınanır.)
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı' };
const FIRMA_EP = 'firma@deneme.yatonet.local';
const KARTELA = 'KESIF-01.01.03-01';
const RAPOR = { tarih: '2026-12-20', bulgular: 'İskele baş bordada boya kabarması', sure: 5, degerlendirme: 'Onarım yerinde yapılabilir' };
let o: Ortam; let firma: string; let firmaC: string;
const S: { dosya?: string; isEmri?: string; paketsiz?: string } = {};

async function firmaGir() {
  const g = await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: FIRMA_EP, parola: 'Sinama-Parolasi-2026!' } });
  const c = ana.ckr(g); const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  return ana.ckr(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()) }));
}
/** Dosya, ekip, yat bilgisi, ticari sorumlu ve firmaca kabul edilmiş keşif iş emri. */
async function hazir() {
  const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
  await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, await o.gir('ds'), { tahrik: 'Dizel' });
  await o.sup.query(`UPDATE yat SET gecici_kayit = false WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
  await o.sup.query(`UPDATE dosya SET ticari_sorumlu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ts]);
  await o.sup.query(`UPDATE onay_talebi SET durum = 'Onaylandı' WHERE dosya_ref = $1`, [d.kimlik]);
  await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-01','k','m','d','a','+905550002222',$2,'Onaylandı',now())`, [d.kimlik, `x${Math.random()}`]);
  const r = await o.ist('POST', `/api/dosya/${d.kimlik}/is-emri`, await o.gir('ty'), { tur: 'KN', firma, yer: 'Marmaris', kapsam: 'Keşif', bedel: 0 });
  expect(r.statusCode, r.body).toBe(200);
  await o.sup.query(`UPDATE is_emri SET statu = 'Aktif', firma_yaniti = 'Kabul', firma_kabul_zamani = now() WHERE kimlik = $1`, [r.json().kimlik]);
  return { dosya: d.kimlik, isEmri: r.json().kimlik as string };
}

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_f2_son', KADRO);
  firmaC = await firmaGir();
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Son Parti Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
  const k = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [FIRMA_EP])).rows[0].kimlik;
  expect((await o.ist('POST', `/api/firma/${firma}/kullanici`, await o.gir('fym'), { kullanici: k })).statusCode).toBe(200);
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('KOD-3: Kapsam Hazırlık Toplantısı paketli dosyada akıştan kalkar', () => {
  it('keşif iş emri verilmiş (paket bekleyen) dosyada bölüm görünmez ve toplantı planlanamaz; keşif iş emri olmayan dosyada mevcut davranış sürer', async () => {
    const h = await hazir(); S.dosya = h.dosya; S.isEmri = h.isEmri;
    const ds = await o.gir('ds');
    expect((await o.ist('GET', `/api/dosya/${h.dosya}/kapsam-toplantisi`, ds)).json()).toMatchObject({ paketli: true });
    const p = await o.ist('POST', `/api/dosya/${h.dosya}/kapsam-toplantisi`, ds, {});
    expect(p.statusCode).toBe(409); expect(p.json().hata).toContain('Keşif paketli dosyada');
    const d2 = await o.dosyaAc(); await o.ekipKur(d2.kimlik); S.paketsiz = d2.kimlik;
    const v = (await o.ist('GET', `/api/dosya/${d2.kimlik}/kapsam-toplantisi`, ds)).json();
    expect(v.paketli).toBeUndefined(); expect(Array.isArray(v.onKosul)).toBe(true); expect(v.onKosul.length).toBeGreaterThan(0);
    expect((await o.ist('POST', `/api/dosya/${d2.kimlik}/kapsam-toplantisi`, ds, {})).json().hata).toContain('ön koşullar');
  });
});

describe('KOD-5: izin yazısı gerektiren kapsam Keşif Paketi ekranında bilgi uyarısıdır', () => {
  it('sualtı ve kaynak işi satırı uyarı verir (hangi satır, hangi izin); uyarı onayı engellemez', async () => {
    const r = await o.ist('POST', `/api/firma-portal/is-emri/${S.isEmri}/kesif-paketi`, firmaC, { ...RAPOR, kalemler: [{ kartela: KARTELA, miktar: 4, fiyat: 50 }, { aciklama: 'Sualtı şaft ve pervane kontrolü', birim: 'adet', miktar: 1, fiyat: 100 }, { aciklama: 'Paslanmaz korkuluk kaynak onarımı', birim: 'adet', miktar: 1, fiyat: 80 }] });
    expect(r.statusCode, r.body).toBe(200);
    const v = (await o.ist('GET', `/api/dosya/${S.dosya}/kesif-paketi`, await o.gir('oy'))).json();
    const u = v.izinUyarilari as { satir: string; kalem: string; izin: string; yukumluluk: string }[];
    expect(u.some((x) => x.satir === 'S002' && /Dalıcı belgeleri/.test(x.izin))).toBe(true);
    expect(u.some((x) => x.satir === 'S003' && x.izin === 'İzin yazısı' && /Liman başkanlığı/i.test(x.yukumluluk))).toBe(true);
    expect(u.some((x) => x.satir === 'S001')).toBe(false); // kartela kalemi (boya) izin gerektirmez
    for (const s of v.paket.satirlar) expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/satir`, await o.gir('oy'), { satir: s.kimlik, olcut: 'Kabul ölçütü sağlandı, kontrol kaydı tam' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/sinif`, await o.gir('ty'), { sinif: 'B' })).statusCode).toBe(200);
  });
});

describe('KOD-2 ve KOD-1: ortak onay keşif iş emrini kapatır; kapanış kapısı onaylı paketi kabul eder', () => {
  it('ortak onayla keşif iş emri Tamamlandı olur, bağlı açık kartlar kapanır, iz kaydı düşer; Kontrol kapısı keşif iş emrini beklemez', async () => {
    const gec = await kartAc(o.db, { tur: 'Firma Raporu Gecikti', kategori: 'gorev', baslik: 'Rapor Gecikti', sahipKullanici: o.K.ds, nesneTuru: 'İş Emri', nesneKimligi: S.isEmri! });
    expect((await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, await o.gir('oy'), {})).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [S.isEmri])).rows[0].statu).toBe('Aktif'); // tek onayla kapanmaz
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/kesif-paketi/onay`, await o.gir('ty'), {});
    expect(r.statusCode, r.body).toBe(200); expect(r.json().durum).toBe('Onaylandı'); // izin uyarısı engel değildir
    const e = (await o.sup.query(`SELECT statu, firma_tamamlama_zamani FROM is_emri WHERE kimlik = $1`, [S.isEmri])).rows[0];
    expect(e.statu).toBe('Tamamlandı'); expect(e.firma_tamamlama_zamani).not.toBeNull();
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [gec])).rows[0].durum).toBe('Tamamlandı');
    const iz = (await o.sup.query(`SELECT gerekce, yeni_deger FROM denetim_izi WHERE eylem = 'Keşif İş Emri Kendiliğinden Tamamlandı' AND nesne_kimligi = $1`, [S.isEmri])).rows[0];
    expect(iz.gerekce).toContain('KOD-2'); expect(iz.yeni_deger).toMatchObject({ statu: 'Tamamlandı' });
    const n = (await o.sup.query(`SELECT count(*) FILTER (WHERE statu IN ('İç Onayda', 'Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu'))::int acik FROM is_emri WHERE dosya_ref = $1`, [S.dosya])).rows[0];
    expect(n.acik).toBe(0);
  });

  it('KOD-1: Teknik Uzmanın keşif kaydı tamamlanmamış olsa da onaylı keşif paketi varken kapanışta Teknik Eksik çıkmaz; paketsiz dosyada çıkar', async () => {
    expect((await o.sup.query(`SELECT count(*)::int n FROM kesif WHERE dosya_ref = $1 AND durum = 'Tamamlandı'`, [S.dosya])).rows[0].n).toBe(0);
    expect(await kapanisEksikleri(o.db, { kimlik: S.dosya! }, 'Tamamlandı')).not.toContain('Teknik Eksik');
    expect(await kapanisEksikleri(o.db, { kimlik: S.paketsiz! }, 'Tamamlandı')).toContain('Teknik Eksik');
  });

  it('KOD-3: paket onaylandıktan sonra da toplantı bölümü görünmez', async () => {
    expect((await o.ist('GET', `/api/dosya/${S.dosya}/kapsam-toplantisi`, await o.gir('ds'))).json()).toMatchObject({ paketli: true });
  });
});

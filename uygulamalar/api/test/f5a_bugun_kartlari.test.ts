import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { f5aKartlariniEsitle, f5aSatiri } from '../araclar/kurulum.js';
import { ilerlemeOzetiIsle } from '../src/hatirlatma_ek.js';
import { ihbarAlindiGonder, IHBAR_ILETISIM_EKSIK } from '../src/ihbar.js';
import { anaVeriEtkiIsle } from '../src/ana_veri_etki.js';
import { zamanlanmisIsDenetimi } from '../src/zamanlayici.js';
import { sistemBulgusuIsle } from '../src/oz_denetim.js';
import { sigortaPerformansIsle } from '../src/sigorta_performans.js';
import { icIlerlemeGorevi } from '../src/ic_ilerleme.js';
import { teslimSureIsle } from '../src/teslim_sure.js';
import { kaliteSureIsle } from '../src/kalite.js';
import { F5A_PASIF_PERIYODIK, periyodikIsle } from '../src/toplanti.js';
import { isEmriIzinOlaylari } from '../src/uyum.js';
import { GRUP_YAT } from '../src/portal.js';
import type pg from 'pg';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * F5a (CEO 27.12.2026, B1–B10 ve K11 A): Bugün ekranına yalnız gerçek iş kart olarak düşer.
 * B1 ilerleme özeti tek kart · B2 liste dışı sigorta şirketi açılışta, aynı ada bir kart · B3 ana veri etkisi yalnız açık teklif/iş emri varsa · B4 zamanlanmış iş uyarısı
 * tek kart ve kendiliğinden kapanır · B5 aynı senaryoda tek bulgu kartı · B6 performans verisi ve iç ilerleme raporunu program yazar · B7 gecikme ikinci kartı yerine
 * işaret ve bildirim · B8 eksik bilgi dosya sayfasında satır · B9 bildirim · B10 pasif periyodik tanım · K11 izin engeli kartela işaretine bağlı · kurulum eşitlemesi.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', mpm: 'Müşteri ve Paydaş Gelişim Uzmanı', bi: 'Bilgi İşlem Uzmanı', hr: 'Hukuk, Risk ve Uyum Direktörü', ts: 'Muhasebe ve Finans Uzmanı', ys: 'Dosya Sorumlusu' };
let o: Ortam;
const kartlar = async (tur: string, nesne?: string) => (await o.sup.query(`SELECT * FROM is_karti WHERE tur = $1 AND ($2::text IS NULL OR nesne_kimligi = $2) ORDER BY olusturma_zamani`, [tur, nesne ?? null])).rows;
const acik = async (tur: string, nesne?: string) => (await kartlar(tur, nesne)).filter((k) => k.durum === 'Bekliyor');
const bildirimler = async (kullanici: string, baslik: string) => (await o.sup.query(`SELECT * FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE $2`, [kullanici, baslik])).rows;
const aktifDosya = async (x: Record<string, unknown> = {}) => { const d = await o.dosyaAc(x); await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Uygulama' WHERE kimlik = $1`, [d.kimlik]); return d; }; // TST2-04: ilerleme özeti Uygulama aşamasında

beforeAll(async () => { o = await ortamKur('yatonet360_test_f5a', KADRO); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('F5a-B1: İlerleme Özetini Gönder tek kart', () => {
  it('bekleyen kart varken sonraki özet gününde yenisi açılmaz; bekleyen doğan görev varsa süresi o günün 12:00sine çekilir', async () => {
    const d = await aktifDosya(); await o.sup.query(`UPDATE dosya SET oncelik = 'Normal' WHERE kimlik = $1`, [d.kimlik]);
    { const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'F5a Özet Firma','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-F5${Date.now()}`, o.K.ds])).rows[0].kimlik; // T3-146: kart onarım işi başlayınca açılır
      await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4)`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.ds]); }
    await ilerlemeOzetiIsle(o.db, new Date('2026-12-01T06:00:00Z')); // Salı
    await ilerlemeOzetiIsle(o.db, new Date('2026-12-08T06:00:00Z')); // sonraki Salı
    expect((await acik('İlerleme Özetini Gönder', d.kimlik)).length).toBe(1);
    // Bekleyen doğan görev (BLD-93) varken periyodik kart açılmaz; doğan görevin süresi güne çekilir.
    await o.sup.query(`UPDATE is_karti SET durum = 'Tamamlandı' WHERE tur = 'İlerleme Özetini Gönder' AND nesne_kimligi = $1`, [d.kimlik]);
    const dg = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, oncelik, sahip_kullanici_ref, nesne_turu, nesne_kimligi, kaynak_kod) VALUES ('Doğan Görev','gorev',$2,'Normal',$3,'Dosya',$1,'BLD-93') RETURNING kimlik`, [d.kimlik, `${d.dosyaNo} · Müşteri İlerleme Özetini Gönder`, o.K.ds])).rows[0].kimlik;
    await ilerlemeOzetiIsle(o.db, new Date('2026-12-15T06:00:00Z'));
    expect((await acik('İlerleme Özetini Gönder', d.kimlik)).length).toBe(0);
    expect(new Date((await o.sup.query(`SELECT son_zaman FROM is_karti WHERE kimlik = $1`, [dg])).rows[0].son_zaman).toISOString()).toBe('2026-12-15T09:00:00.000Z');
  });
});

describe('F5a-B2: liste dışı sigorta şirketi', () => {
  it('ihbarda ana veri kartı açılmaz; açılışta aynı ad için tek Listeye Ekle kartı; listeye eklenince kart kapanır ve ad eşlenir', async () => {
    const ad = 'F5a Mavi Deniz Sigorta';
    const d1 = await o.dosyaAc({ sigortaci: ad, hasarNo: 'H-F5A-1' }, { musteriTuru: 'Sigorta Şirketi' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Ana Veri Güncelleme' AND nesne_kimligi = $1`, [d1.talep.kimlik])).rows[0].n).toBe(0);
    const d2 = await o.dosyaAc({ sigortaci: ad.toUpperCase(), hasarNo: 'H-F5A-2' }, { musteriTuru: 'Sigorta Şirketi' });
    const k = await acik('Sigorta Şirketini Listeye Ekle');
    expect(k.length).toBe(1);
    expect(k[0].ozet).toContain(d1.dosyaNo); expect(k[0].ozet).toContain(d2.dosyaNo);
    const r = await o.ist('POST', '/api/sigorta-sirketi', await o.gir('mpm'), { tsbKodu: '9911', kisaAd: ad, tamUnvan: 'F5a Mavi Deniz Sigorta Anonim Şirketi', mersisUnvani: 'F5A MAVİ DENİZ SİGORTA A.Ş.', teyitTarihi: '2026-12-27' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ kapananKart: 1, eslenenDosya: 2 });
    expect((await kartlar('Sigorta Şirketini Listeye Ekle'))[0].durum).toBe('Tamamlandı');
    expect((await o.sup.query(`SELECT sigortaci_adi FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [d1.kimlik])).rows[0].sigortaci_adi).toBe('F5a Mavi Deniz Sigorta Anonim Şirketi');
    // Listedeki kısa adla açılan dosyada kart açılmaz, tam unvan yazılır.
    const d3 = await o.dosyaAc({ sigortaci: ad, hasarNo: 'H-F5A-3' }, { musteriTuru: 'Sigorta Şirketi' });
    expect((await acik('Sigorta Şirketini Listeye Ekle')).length).toBe(0);
    expect((await o.sup.query(`SELECT sigortaci_adi FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [d3.kimlik])).rows[0].sigortaci_adi).toBe('F5a Mavi Deniz Sigorta Anonim Şirketi');
  });
});

describe('F5a-B3: Ana Veri Değişikliği Etkisi', () => {
  it('dosyada açık teklif veya iş emri yoksa yat kaydı değişse de kart açılmaz', async () => {
    const d = await aktifDosya();
    const yat = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    await o.sup.query(`INSERT INTO kayit_degisikligi (tablo, nesne, islem, degisen) VALUES ('yat', $1, 'UPDATE', '{"bayrak": "Malta"}')`, [yat]);
    await anaVeriEtkiIsle(o.db);
    expect((await kartlar('Ana Veri Değişikliği Etkisi', d.kimlik)).length).toBe(0);
  });
});

describe('F5a-B4: Zamanlanmış İş Uyarısı', () => {
  it('aynı iş için tek kart; iş zamanında ve hatasız tamamlanınca kart kendiliğinden kapanır', async () => {
    await o.sup.query(`INSERT INTO zamanlanmis_is_durumu (ad, etki, periyot_sn, son_baslangic, son_bitis) VALUES ('F5a Deneme İşi', 'deneme çıktısı', 60, now() - interval '2 hours', now() - interval '2 hours') ON CONFLICT (ad) DO UPDATE SET son_baslangic = EXCLUDED.son_baslangic, son_bitis = EXCLUDED.son_bitis`);
    await zamanlanmisIsDenetimi(o.db); await zamanlanmisIsDenetimi(o.db, new Date(Date.now() + 3_700_000));
    const k = await kartlar('Zamanlanmış İş Uyarısı', 'F5a Deneme İşi');
    expect(k.length).toBe(1); expect(k[0].ozet).toContain('kendiliğinden kapanır'); expect(k[0].ozet).not.toContain('Tamamlandı olarak kapatınız');
    await o.sup.query(`UPDATE zamanlanmis_is_durumu SET son_baslangic = now(), son_bitis = now(), son_hata = NULL WHERE ad = 'F5a Deneme İşi'`);
    await zamanlanmisIsDenetimi(o.db);
    const s = (await kartlar('Zamanlanmış İş Uyarısı', 'F5a Deneme İşi'))[0];
    expect(s.durum).toBe('Tamamlandı'); expect(s.ozet).toContain('Kendiliğinden kapandı');
  });
});

describe('F5a-B5: Sistem Bulgusu', () => {
  it('aynı senaryo yeniden başarısız olunca yeni bulgu ve kart açılmaz; kartın özetine Tekrarladı yazılır', async () => {
    const x = { kod: 'F5A-S1', ad: 'F5a senaryosu', gerceklesen: 'Beklenmeyen sonuç', beklenen: 'Beklenen sonuç', bulgu: 'İşlev', surec: 'Dosya' };
    const hedef = new Date(Date.now() + 10 * 86_400_000);
    const b1 = await sistemBulgusuIsle(o.db, x, { calisma_no: 'ODN-F5A-1' }, o.K.bi, hedef);
    const b2 = await sistemBulgusuIsle(o.db, { ...x, gerceklesen: 'Yine beklenmeyen' }, { calisma_no: 'ODN-F5A-2' }, o.K.bi, hedef);
    expect(b2).toBe(b1);
    const k = (await o.sup.query(`SELECT * FROM is_karti WHERE tur = 'Sistem Bulgusu' AND baslik LIKE '% · F5A-S1'`)).rows;
    expect(k.length).toBe(1); expect(k[0].ozet).toMatch(/^Tekrarladı: .*ODN-F5A-2/);
    expect((await o.sup.query(`SELECT count(*)::int n FROM sistem_bulgusu WHERE kanit LIKE '% · F5A-S1'`)).rows[0].n).toBe(1);
  });
});

describe('F5a-B6: program hesaplar', () => {
  it('sigorta performans verisi kart açmadan rapora yazılır, değerlendirme kartı açılır', async () => {
    const d = await o.dosyaAc({ sigortaci: 'F5a Performans Sigorta', hasarNo: 'H-F5A-P' }, { musteriTuru: 'Sigorta Şirketi' });
    await o.sup.query(`UPDATE dosya SET acilis_tarihi = '2026-11-10' WHERE kimlik = $1`, [d.kimlik]);
    await sigortaPerformansIsle(o.db, new Date('2026-12-02T09:00:00Z'));
    const r = (await o.sup.query(`SELECT * FROM sigorta_performans_raporu WHERE sigortaci_adi = 'F5a Performans Sigorta' AND donem = '2026-11'`)).rows[0];
    expect(r).toMatchObject({ durum: 'Hazırlanıyor', veri_giren_ref: null }); expect(r.veri.dosyaSayisi).toBeGreaterThanOrEqual(1);
    expect((await kartlar('Sigorta Performans Verisi', r.kimlik)).length).toBe(0);
    expect((await acik('Sigorta Performans Raporu', r.kimlik)).length).toBe(1);
  });
  it('iç ilerleme raporunu program yazar; kart açılmaz; listede hazırlayan Program görünür', async () => {
    const d = await aktifDosya(); await o.sup.query(`UPDATE dosya SET asama = 'Uygulama', oncelik = 'Yüksek' WHERE kimlik = $1`, [d.kimlik]);
    expect(await icIlerlemeGorevi(o.db, new Date('2026-12-14T08:00:00Z'))).toBeGreaterThanOrEqual(1); // Pazartesi
    const r = (await o.sup.query(`SELECT * FROM ic_ilerleme_raporu WHERE dosya_ref = $1 AND tarih = '2026-12-14'`, [d.kimlik])).rows[0];
    expect(r).toMatchObject({ hazirlayan_ref: null }); expect(r.degerlendirme).toContain('Program hesapladı');
    expect((await kartlar('İç İlerleme Raporu')).filter((k) => k.nesne_kimligi.startsWith(d.kimlik)).length).toBe(0);
    const g = (await o.ist('GET', `/api/dosya/${d.kimlik}/ic-ilerleme`, await o.gir('ds'))).json();
    expect(g.raporlar.find((x: { tarih: string }) => x.tarih === '2026-12-14').ad_soyad).toBe('Program');
  });
});

describe('F5a-B7: gecikme ikinci kartı yok', () => {
  it('teslim değerlendirmesi 3 iş günü kala yapılmadıysa Operasyon Müdürüne kart değil bildirim; asıl kartta Süre aşıldı', async () => {
    const d = await aktifDosya();
    await o.sup.query(`UPDATE dosya SET tahmini_teslim_tarihi = (now() AT TIME ZONE 'Europe/Istanbul')::date + 3 WHERE kimlik = $1`, [d.kimlik]);
    await teslimSureIsle(o.db); await teslimSureIsle(o.db);
    expect((await kartlar('Teslim Süresi Değerlendirmesi Gecikti', d.kimlik)).length).toBe(0);
    const a = await acik('Teslim Süresi Değerlendirmesi', d.kimlik);
    expect(a.length).toBe(1); expect(a[0].oncelik).toBe('Yüksek'); expect(a[0].ozet).toContain('Süre aşıldı');
    expect((await bildirimler(o.K.oy!, `${d.dosyaNo} · Teslim Süresi Değerlendirilmedi`)).length).toBe(1);
  });
  it('süresi geçen uygunsuzlukta Direktöre kart değil bir kez bildirim gider', async () => {
    const d = await aktifDosya(); const belge = await o.belge(d.kimlik, 'ds');
    const u = (await o.sup.query(`INSERT INTO uygunsuzluk (uygunsuzluk_no, dosya_ref, tespit_kaynagi, yer_nitelik, dayanak_olcut, gercek_durum, kanit_belge_ref, sinif, hedef_zamani, acan_ref) VALUES ('UYG-F5A-1', $1, 'Saha', 'Gövde', 'Ölçüt', 'Durum', $2, 'Majör', now() - interval '1 day', $3) RETURNING kimlik`, [d.kimlik, belge, o.K.ds])).rows[0].kimlik;
    await kaliteSureIsle(o.db); await kaliteSureIsle(o.db);
    expect((await kartlar('Uygunsuzluk Süre Aşımı', u)).length).toBe(0);
    expect((await bildirimler(o.K.hr!, 'UYG-F5A-1 · Süre Aşıldı')).length).toBe(1);
  });
});

describe('F5a-B8: eksik bilgi kart değil, dosya sayfasında satır', () => {
  it('boy ve gövde eksik açılışta Eksik Bilgi kartı açılmaz; eksik yat bilgisi satırında görünür', async () => {
    const d = await o.dosyaAc({ yat: { adi: 'F5a Boysuz Yat', markaDiger: 'M', modelDiger: 'N', tur: 'Motor Yat', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    expect((await o.ata(d.kimlik, 'ds', 'Dosya Sorumlusu', 'opm')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Eksik Bilgi' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(0);
    const g = (await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).json();
    expect(g.eksikYat).toEqual(expect.arrayContaining(['boy']));
  });
  it('acil açılış eksikleri ve paylı yatta yetkili malik eksiği dosya sayfasında satırdır', async () => {
    const d = await aktifDosya();
    await o.sup.query(`UPDATE dosya SET acil_gecici_acilis = true, eksik_alan_gerekcesi = 'Yat sahibi kaydı sonra', tamamlama_hedef_tarihi = (now() AT TIME ZONE 'Europe/Istanbul')::date - 1 WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`UPDATE yat SET mulkiyet_turu = 'Paylı', yetkili_malik_ref = NULL WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik]);
    const g = (await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).json();
    expect(g.acilAcilis).toMatchObject({ gerekce: 'Yat sahibi kaydı sonra', asildi: true });
    expect(g.eksikMalik).toEqual([expect.stringContaining('Paylı yatta yetkili malik seçilmedi')]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur IN ('Acil Açılış Eksikleri', 'Eksik Bilgi') AND nesne_kimligi = $1`, [d.kimlik])).rows[0].n).toBe(0);
  });
  it('ihbar alındı bilgisi gönderilemezse kart açılmaz; eksik ihbarın eksik listesine yazılır', async () => {
    const c = await o.gir('ds');
    const t = await o.ist('POST', '/api/ihbar', c, { kanal: 'Telefon', sahibiAdi: 'Kaptan', sahibiTuru: 'Yatın Kaptanı', yetkiDurumu: 'Doğrulandı', telefon: '+905550001199', konum: 'Bodrum', yatDurumu: 'Bağlı', ihtiyac: 'Hasar', yat: { adi: 'F5a İletişimsiz Yat', markaDiger: 'M', modelDiger: 'N', boy: 12, govde: 'Fiber', tur: 'Motor Yat', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır' } });
    expect(t.statusCode, t.body).toBe(200); const id = t.json().kimlik;
    await o.sup.query(`UPDATE talep SET talep_sahibi_turu = 'Marina / Tesis' WHERE kimlik = $1`, [id]); // marina muhatap sayılmaz; yatın sahibi kaydı yok
    expect(await ihbarAlindiGonder(o.db, id, 'http://x')).toBe(false);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Eksik Bilgi' AND nesne_kimligi = $1`, [id])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT eksik_bilgiler FROM talep WHERE kimlik = $1`, [id])).rows[0].eksik_bilgiler).toContain(IHBAR_ILETISIM_EKSIK);
  });
});

describe('F5a-B9: kart değil bildirim', () => {
  it('müşteri portal hesabını kapatınca Dosya Sorumlusuna kart değil bildirim gider', async () => {
    const d = await aktifDosya();
    await o.sup.query(`UPDATE kullanici_hesabi SET kullanici_grubu = $2, hesap_turu = 'Müşteri/Kurum' WHERE kimlik = $1`, [o.K.ys, GRUP_YAT]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT $1, 'Müşteri', 'KVKK-01', (SELECT max(surum) FROM hukuki_metin WHERE kod = 'KVKK-01' AND durum = 'Yürürlükte'), 'Türkçe', 'Web'`, [o.K.ys]);
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, kullanici_ref) VALUES ($1, 'Yetkili Temsilci', 'F5a Temsilci', $2)`, [d.kimlik, o.K.ys]);
    const r = await o.ist('POST', '/api/hesabim/kapatma-talebi', await o.gir('ys'), { onay: true });
    expect(r.statusCode, r.body).toBe(200);
    expect((await kartlar('Portal Hesabı Kapatıldı', d.kimlik)).length).toBe(0);
    expect((await bildirimler(o.K.ds!, `${d.dosyaNo} · Müşteri Portal Hesabını Kapattı`)).length).toBe(1);
  });
});

describe('F5a-B10: periyodik tanımlar', () => {
  it('program izleyebilen tanımlar pasifleşir, gerekçesi yazılır ve kart açmaz; gerçek iş tanımı sürer', async () => {
    const ad = F5A_PASIF_PERIYODIK[0]!.ad;
    await o.sup.query(`UPDATE periyodik_is SET sonraki_tarih = current_date - 1 WHERE ad = ANY($1)`, [[ad, 'Haftalık Ödeme Planı']]);
    const c = await o.db.connect(); let s: Awaited<ReturnType<typeof f5aKartlariniEsitle>>;
    try { s = await f5aKartlariniEsitle(o.sup as unknown as pg.PoolClient); } finally { c.release(); }
    expect(s.periyodikTanim).toEqual(expect.arrayContaining([ad]));
    const p = (await o.sup.query(`SELECT aktif, pasif_gerekcesi FROM periyodik_is WHERE ad = $1`, [ad])).rows[0];
    expect(p.aktif).toBe(false); expect(p.pasif_gerekcesi).toMatch(/^F5a-B10/);
    await periyodikIsle(o.db);
    const k = (await o.sup.query(`SELECT p.ad FROM is_karti k JOIN periyodik_is p ON p.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Periyodik İş' AND k.durum = 'Bekliyor'`)).rows.map((x) => x.ad);
    expect(k).not.toContain(ad); expect(k).toContain('Haftalık Ödeme Planı');
  });
});

describe('F5a-K11: izin engeli kartela işaretine bağlı', () => {
  it('kartela kalemi işaretsizse kelime geçse de olay yok; serbest satırda ve kalemsiz iş emrinde kelime kuralı yedek', async () => {
    const d = await aktifDosya();
    const k = (await o.sup.query(`SELECT kod, islem FROM kartela_kalemi WHERE NOT izin_gerektirir ORDER BY kod LIMIT 1`)).rows[0];
    const cet = (await o.sup.query(`INSERT INTO kapsam_cetveli (dosya_ref, surum, durum, hazirlayan_ref) VALUES ($1, 1, 'Taslak', $2) RETURNING kimlik`, [d.kimlik, o.K.tu])).rows[0]?.kimlik;
    const satir = async (kod: string | null, aciklama: string, no: string) => (await o.sup.query(`INSERT INTO kapsam_satiri (cetvel_ref, satir_kodu, kartela_kodu, kartela_disi, aciklama, isin_niteligi, bedel_turu, miktar, birim) VALUES ($1, $2, $3, $4, $5, 'Onarım', 'Sabit', 1, 'Adet') RETURNING kimlik`, [cet, no, kod, kod === null, aciklama])).rows[0].kimlik as string;
    const s1 = await satir(k.kod, `${k.islem} (kaynak yeri)`, 'S1'); const s2 = await satir(null, 'Paslanmaz kaynak işi', 'S2');
    expect(await isEmriIzinOlaylari(o.db, [{ aciklama: `${k.islem} (kaynak yeri)`, satir_ref: s1 }], 'kaynak işi')).toEqual([]);
    expect(await isEmriIzinOlaylari(o.db, [{ aciklama: 'Paslanmaz kaynak işi', satir_ref: s2 }], '')).toEqual(['is_emri_sicak']);
    expect(await isEmriIzinOlaylari(o.db, [], 'Sualtı kontrol dalış')).toEqual(['is_emri_dalis']);
    await o.sup.query(`UPDATE kartela_kalemi SET izin_gerektirir = true WHERE kod = $1`, [k.kod]);
    expect(await isEmriIzinOlaylari(o.db, [{ aciklama: `${k.islem} (kaynak yeri)`, satir_ref: s1 }], '')).toEqual(['is_emri_sicak']);
    await o.sup.query(`UPDATE kartela_kalemi SET izin_gerektirir = false WHERE kod = $1`, [k.kod]);
  });
});

describe('F5a: kurulum eşitlemesi', () => {
  it('bekleyen eski kartlar silinmeden Yerine Geçti olur; çıktı satırı tür başına sayı yazar; tekrar çalıştırılınca 0 sayar', async () => {
    const d = await aktifDosya();
    const ac = async (tur: string, baslik: string, nesne = d.kimlik, ek: Record<string, string> = {}) => (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, sahip_kullanici_ref, nesne_turu, nesne_kimligi, kaynak_kod) VALUES ($1,'gorev',$2,$3,'Dosya',$4,$5) RETURNING kimlik`, [tur, baslik, o.K.ds, nesne, ek.kaynak ?? null])).rows[0].kimlik as string;
    const eski = await ac('İlerleme Özetini Gönder', `${d.dosyaNo} · İlerleme Özetini Gönder`);
    const yeni = await ac('Doğan Görev', `${d.dosyaNo} · Müşteri İlerleme Özetini Gönder`, d.kimlik, { kaynak: 'BLD-93' });
    const ids = [eski,
      await ac('Ana Veri Güncelleme', 'T-1 · Liste Dışı Yer', d.talep.kimlik), await ac('Ana Veri Değişikliği Etkisi', `${d.dosyaNo} · Yat Kaydı Değişti`),
      await ac('Eksik Bilgi', `${d.dosyaNo} · Boy ve Gövde Malzemesini Tamamla`), await ac('Acil Açılış Eksikleri', `${d.dosyaNo} · Acil Açılış Eksiklerini Tamamla`),
      await ac('Portal Hesabı Kapatıldı', `${d.dosyaNo} · Müşteri Portal Hesabını Kapattı`), await ac('Yeniden Değerlendirme Yanıtı', 'YD', crypto.randomUUID()),
      await ac('Uygunsuzluk Süre Aşımı', 'UYG · Süre Aşımı', crypto.randomUUID())];
    const zz = [await ac('Zamanlanmış İş Uyarısı', 'Z · Gecikti', 'F5a Z İşi'), await ac('Zamanlanmış İş Uyarısı', 'Z · Gecikti', 'F5a Z İşi')];
    const c = o.sup as unknown as pg.PoolClient;
    {
      const s = await f5aKartlariniEsitle(c);
      expect(s).toMatchObject({ ilerlemeOzeti: 1, listeDisi: 1, anaVeriEtkisi: 1, eksikBilgi: 1, acilAcilis: 1, portalHesabi: 1, yenidenDegerlendirme: 1, uygunsuzlukSureAsimi: 1, zamanlanmisIs: 1 });
      const durum = async (k: string) => (await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k])).rows[0].durum;
      for (const k of ids) expect(await durum(k), k).toBe('Yerine Geçti');
      expect(await durum(yeni)).toBe('Bekliyor'); expect(await durum(zz[0]!)).toBe('Yerine Geçti'); expect(await durum(zz[1]!)).toBe('Bekliyor');
      expect(f5aSatiri(s)).toMatch(/^F5a: Yerine Geçti ile kapanan kartlar: 1 fazla İlerleme Özeti, 1 Liste Dışı/);
      expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'İş Kartı Yerine Geçti' AND nesne_kimligi = $1`, [eski])).rows[0].n).toBe(1);
      const t = await f5aKartlariniEsitle(c);
      expect(Object.entries(t).filter(([k, v]) => k !== 'periyodikTanim' && v !== 0)).toEqual([]); expect(t.periyodikTanim).toEqual([]);
    }
  });
});

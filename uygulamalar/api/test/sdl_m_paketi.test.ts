import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kartAc } from '../src/is_motoru.js';
import { izlemeOzetiGonder, gorevSureIsle } from '../src/onay_sure.js';
import { rolId } from '../src/ihbar.js';
import { yapilacaklar } from '../src/dosya.js';
import { ortamKur, type Ortam } from './yardimci.js';

/** SDL-M1…M10 (CEO 31.12.2026, karar 105): diğer modüllerde sadeleştirme. Yeni onay, kart ya da kontrol eklenmez; yalnız kaldırılır, birleştirilir, otomatikleşir. */
const KADRO = { pyu: 'Paydaş Yönetimi Uzmanı', spi: 'Strateji ve Paydaş İlişkileri Direktörü', ds: 'Dosya Sorumlusu', hr: 'Hukuk, Risk ve Uyum Direktörü', oy: 'Operasyon Müdürü', tm: 'Teknik Müdür', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', idr: 'İdari İşler Uzmanı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_sdl_m', KADRO); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('SDL-M5: karar istemeyen izleme kartları Bugün\'e düşmez', () => {
  it('izleme kartı Bugün listesinde görünmez, açılışta bildirim gitmez, süresi geçince görev uyarısı gitmez; pazartesi tek özet bildirimi gider', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Teknik servis' WHERE kimlik = $1`, [d.kimlik]); // K32: genel Bugün davranışı; hasar dosyası kart izin listesi (HASAR_IZINLI) bu denemenin kart türünü süzerdi
    const izleme = await kartAc(o.db, { tur: 'Ana Veri Değişikliği Etkisi', kategori: 'gorev', baslik: `${d.dosyaNo} · Yat Kaydı Değişti`, sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik, sonZaman: new Date(Date.now() - 3 * 86_400_000) });
    const uyum = await kartAc(o.db, { tur: 'Uyum Görevi', kategori: 'islem', baslik: 'Uyum Görevi · SDL-M5', sahipRol: await rolId(o.db, 'Hukuk, Risk ve Uyum Direktörü'), nesneTuru: 'Uyum Görevi', nesneKimligi: crypto.randomUUID() });
    const karar = await kartAc(o.db, { tur: 'Eksik Dosya Bilgisi', kategori: 'gorev', baslik: `${d.dosyaNo} · Eksik Bilgi`, sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    const bugun = (await o.ist('GET', '/api/bugun', await o.gir('ds'))).json();
    const turler = [...bugun.islem, ...bugun.gorev].map((k: { kimlik: string }) => k.kimlik);
    expect(turler).not.toContain(izleme); expect(turler).toContain(karar);
    const hr = (await o.ist('GET', '/api/bugun', await o.gir('hr'))).json();
    expect([...hr.islem, ...hr.gorev].map((k: { kimlik: string }) => k.kimlik)).not.toContain(uyum);
    const bil = async (k: string, olay: string) => Number((await o.sup.query(`SELECT count(*) n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [k, olay])).rows[0].n);
    expect(await bil(o.K.ds!, `kart-ac:${izleme}%`)).toBe(0); expect(await bil(o.K.ds!, `kart-ac:${karar}%`)).toBe(1);
    await gorevSureIsle(o.db);
    expect(await bil(o.K.ds!, `gorev-sure:${izleme}%`)).toBe(0);
    // Dosyanın sıradaki işlerinde satır olarak görünür ve satırdan kapanır.
    const ds = await o.gir('ds');
    const dr = (await o.sup.query(`SELECT * FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0];
    const satir = (await yapilacaklar(o.db, dr)).find((x: { kart?: string }) => x.kart === izleme);
    expect(satir).toMatchObject({ bitir: true });
    expect(await izlemeOzetiGonder(o.db, new Date('2027-01-05T07:00:00Z'))).toBe(0); // salı
    expect(await izlemeOzetiGonder(o.db, new Date('2027-01-04T07:00:00Z'))).toBeGreaterThanOrEqual(2); // pazartesi
    expect(await izlemeOzetiGonder(o.db, new Date('2027-01-04T08:00:00Z'))).toBe(0); // haftada bir kez
    const oz = (await o.sup.query(`SELECT ozet FROM bildirim WHERE kullanici_ref = $1 AND baslik = 'Haftalık İzleme Özeti'`, [o.K.ds!])).rows;
    expect(oz).toHaveLength(1); expect(oz[0].ozet).toMatch(/Ana Veri Değişikliği Etkisi: 1 \(1 süresi geçti\)/);
    expect((await o.ist('POST', `/api/is/${izleme}/karar`, ds, { karar: 'Tamamlandı' })).statusCode).toBe(200);
  });
});

describe('SDL-M1: başvuru tek "Başvuruyu Karara Bağla" ekranında, tek onayla', () => {
  it('branşlar karar önerisiyle işaretlenir; branş başına kart açılmaz; kart onayı branşları ölçüt seviyesiyle yazar; başvurudaki firmada ayrı branş önerisi 409', async () => {
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, ag_statusu, olusturan_ref) VALUES ('S-SDLM1','SDL M1 Firma','Çözüm Ortağı','İncelemede','Pasif',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik as string;
    const pyu = await o.gir('pyu'); const U = `/api/firma/${f}/karar-onerisi`;
    const g = (await o.ist('GET', U, pyu)).json(); expect(g.branslar).toContain('HASAR-01');
    expect((await o.ist('POST', `/api/firma/${f}/brans-onerisi`, pyu, { brans: 'HASAR-01' })).statusCode).toBe(409);
    const temel = { oneri: 'Onaylı', kapsama: 'Bölge', gerekce: 'Belgeler tam', puanlar: [{ baslik: 'Teknik Yetkinlik', puan: 4, kanit: 'Saha incelemesi' }] };
    expect((await o.ist('POST', U, pyu, temel)).json().hata).toContain('branş');
    const r = await o.ist('POST', U, pyu, { ...temel, branslar: ['HASAR-01', 'KESIF-01'] }); expect(r.statusCode, r.body).toBe(200);
    expect(Number((await o.sup.query(`SELECT count(*) n FROM is_karti WHERE tur = 'Branş Yetkinliği Onayı'`)).rows[0].n)).toBe(0);
    const k = await o.kart('Firma Karar Önerisi', r.json().kimlik); expect(k.ozet).toContain('Branşlar: HASAR-01 (Y1), KESIF-01 (Y1)');
    expect((await o.karar(k.kimlik, 'spi', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT ana_brans, yetkinlik_seviyesi FROM brans_yetkinligi WHERE kurulus_ref = $1 AND yetkinlik_seviyesi IS NOT NULL ORDER BY 1`, [f])).rows).toEqual([{ ana_brans: 'HASAR-01', yetkinlik_seviyesi: 'Y1' }, { ana_brans: 'KESIF-01', yetkinlik_seviyesi: 'Y1' }]);
    expect((await o.sup.query(`SELECT DISTINCT durum FROM brans_yetkinlik_onerisi WHERE kurulus_ref = $1`, [f])).rows).toEqual([{ durum: 'Onaylandı' }]);
  });
});

describe('SDL-M8: idari talep ve sipariş tek form; bütçe içinde eşiğe kadar kendiliğinden onay; banka teyidi tedarikçide bir kez', () => {
  it('tahmini tutar bütçe ve eşik içindeyse ihtiyaç onayı kartı açılmaz; tek formda sipariş kendiliğinden onaylanır; bölünme, teyitsiz IBAN ve eşik üstü zincire gider', async () => {
    const ds = await o.gir('ds'); const idr = await o.gir('idr');
    const talep = async (konu: string, tahminiTutar?: number) => { const r = await o.ist('POST', '/api/idari-talep', ds, { konu, gerekce: 'SDL-M8', tahminiTutar }); expect(r.statusCode, r.body).toBe(200); return r.json() as { kimlik: string; durum: string; kendiliginden: boolean }; };
    const say = async (tur: string, nesne: string) => Number((await o.sup.query(`SELECT count(*) n FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2`, [tur, nesne])).rows[0].n);
    // Onaylı bütçe yokken kendiliğinden onay yoktur.
    expect(await talep('Toner (bütçesiz)', 300)).toMatchObject({ durum: 'İhtiyaç Onayında', kendiliginden: false });
    await o.sup.query(`INSERT INTO idari_butce (yil, kalem, tutar_eur, durum, giren_ref) VALUES (extract(year FROM now() AT TIME ZONE 'Europe/Istanbul')::int, 'SDL-M8 Kırtasiye', 5000, 'Onaylandı', $1)`, [o.K.idr]);
    const t1 = await talep('Toner', 300); expect(t1).toMatchObject({ durum: 'İdari İşlerde', kendiliginden: true });
    expect(await say('İdari Talep', t1.kimlik)).toBe(0); expect(await say('İdari Talep Hazırlığı', t1.kimlik)).toBe(1);
    expect((await talep('Masa', 1500)).durum).toBe('İhtiyaç Onayında'); expect((await talep('Sandalye')).durum).toBe('İhtiyaç Onayında');
    // Banka teyidi tedarikçi kaydında bir kez.
    const td = (await o.ist('POST', '/api/idari-tedarikci', idr, { ad: 'SDL-M8 Kırtasiye', iban: 'TR000000000000000000000081' })).json().kimlik as string;
    const teyit = () => say('Tedarikçi Banka Hesabı Teyidi', td);
    expect(await teyit()).toBe(1);
    // Teyitsiz IBAN: tek formda sipariş sunulur ama kendiliğinden onaylanmaz; ayrı sipariş hazırlama kartı açılmaz.
    const form = (t: string, tutar: number) => o.ist('POST', `/api/idari-talep/${t}/satin-alma`, idr, { teknikSart: 'Siyah', miktar: 1, kartlar: [{ tedarikci: td, tutar, gecerlilik: '2099-01-01' }], secilen: 1, teslimPlan: '2099-01-01' });
    const r0 = await form(t1.kimlik, 300); expect(r0.statusCode, r0.body).toBe(200); expect(r0.json()).toMatchObject({ durum: 'Sipariş Onayında', kendiliginden: false });
    expect(await say('İdari Sipariş Hazırlama', t1.kimlik)).toBe(0); expect(await say('İdari Sipariş', t1.kimlik)).toBe(1);
    expect((await o.ist('POST', `/api/idari-tedarikci/${td}/iban-onay`, await o.gir('tid'))).statusCode).toBe(200);
    // r0 siparişi reddedilir ki bölünme toplamına girmesin.
    await o.sup.query(`UPDATE idari_talep SET durum = 'Reddedildi' WHERE kimlik = $1`, [t1.kimlik]);
    const t2 = await talep('Kâğıt', 200); const r1 = await form(t2.kimlik, 200);
    expect(r1.json(), r1.body).toMatchObject({ durum: 'Sipariş Onaylandı', kendiliginden: true }); expect(await say('İdari Sipariş', t2.kimlik)).toBe(0);
    expect(await teyit()).toBe(1); // her siparişte yeniden teyit istenmez
    expect(Number((await o.sup.query(`SELECT count(*) n FROM bildirim WHERE olay_anahtari LIKE $1`, [`idari-oto-siparis:${t2.kimlik}%`])).rows[0].n)).toBeGreaterThan(0);
    // Bölünme: aynı tedarikçiye son 30 gün toplamı eşiği aşarsa zincire gider.
    const t3 = await talep('Dosya', 900); const r2 = await form(t3.kimlik, 900); expect(r2.json()).toMatchObject({ durum: 'Sipariş Onayında', kendiliginden: false, bolunme: true });
    // Teyitli IBAN değişirse teyit yeniden istenir.
    await o.ist('POST', '/api/idari-tedarikci', idr, { kimlik: td, ad: 'SDL-M8 Kırtasiye', iban: 'TR000000000000000000000082' });
    expect((await o.sup.query(`SELECT iban_onayli FROM idari_tedarikci WHERE kimlik = $1`, [td])).rows[0].iban_onayli).toBe(false); expect(await teyit()).toBe(2);
  });
});

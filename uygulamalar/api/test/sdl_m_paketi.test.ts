import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kartAc } from '../src/is_motoru.js';
import { izlemeOzetiGonder, gorevSureIsle } from '../src/onay_sure.js';
import { rolId } from '../src/ihbar.js';
import { yapilacaklar } from '../src/dosya.js';
import { ortamKur, type Ortam } from './yardimci.js';

/** SDL-M1…M10 (CEO 31.12.2026, karar 105): diğer modüllerde sadeleştirme. Yeni onay, kart ya da kontrol eklenmez; yalnız kaldırılır, birleştirilir, otomatikleşir. */
const KADRO = { pyu: 'Paydaş Yönetimi Uzmanı', spi: 'Strateji ve Paydaş İlişkileri Direktörü', ds: 'Dosya Sorumlusu', hr: 'Hukuk, Risk ve Uyum Direktörü', oy: 'Operasyon Müdürü', tm: 'Teknik Müdür', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_sdl_m', KADRO); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('SDL-M5: karar istemeyen izleme kartları Bugün\'e düşmez', () => {
  it('izleme kartı Bugün listesinde görünmez, açılışta bildirim gitmez, süresi geçince görev uyarısı gitmez; pazartesi tek özet bildirimi gider', async () => {
    const d = await o.dosyaAc();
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

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ack5KartelaIzinIsareti } from '../araclar/kurulum.js';
import { isEmriUyumOlaylari, kapsamIzinUyarilari, kelimeIzinGerektirir } from '../src/uyum.js';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * F5/AÇ-K5 (CEO 27.12.2026, AÇ-K5 A): izin yazısı gerektiren iş kartela kaleminde kod bazlı "İzin Gerektirir" işaretiyle tanınır.
 * - Kurulum mevcut kalemleri bugünkü kelime listesiyle bir kez işaretler; tekrar çalıştırılınca değiştirmez.
 * - KOD-5 tespiti kartela kaleminde işarete bakar; kartela dışı serbest satırda kelime kuralı yedek kalır.
 * - İşareti Kartela Maliyetleri ekranında kartela yetkilisi (Ticari İşler Direktörü, CEO) değiştirir; dış kullanıcıya ve diğer iç rollere alan gösterilmez.
 */
const KADRO = { tid: 'Ticari İşler Direktörü', tu: 'Teknik Uzman', ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', tm: 'Teknik Müdür' };
let o: Ortam;
const kalem = async (kod: string) => (await o.sup.query(`SELECT bool_and(izin_gerektirir) hepsi, bool_or(izin_gerektirir) biri, count(*)::int n FROM kartela_kalemi WHERE kod = $1`, [kod])).rows[0];

beforeAll(async () => { o = await ortamKur('yatonet360_test_f5_izin', KADRO); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('AÇ-K5: kurulumda bir kezlik işaretleme', () => {
  it('İZN-1: onaylı listedeki (veri/kartela_izin_gerektirir.tsv) kalemler işaretli, diğerleri işaretsiz; işaretleme kaydı düşer', async () => {
    const { readFileSync } = await import('node:fs'); const { join } = await import('node:path');
    const liste = new Set(readFileSync(join(import.meta.dirname, '..', '..', '..', 'veri', 'kartela_izin_gerektirir.tsv'), 'utf8').split(/\r?\n/).slice(1).map((s) => s.split('\t')[0]!.trim()).filter(Boolean));
    const l = (await o.sup.query(`SELECT kod, islem, izin_gerektirir FROM kartela_kalemi`)).rows as { kod: string; islem: string; izin_gerektirir: boolean }[];
    const isaretli = l.filter((x) => x.izin_gerektirir);
    expect(isaretli.length).toBeGreaterThan(0);
    for (const x of l) expect(x.izin_gerektirir, x.kod).toBe(liste.has(x.kod));
    expect(kelimeIzinGerektirir('Son kat boyada zımpara ve polisaj (pasta-cila)')).toBe(false); // İZN-1: zımpara sıcak iş değildir
    expect(kelimeIzinGerektirir('Enerji yönetim sistemi kaynak geçiş ve arıza testi')).toBe(false); // enerji kaynağı
    expect(kelimeIzinGerektirir('Çelik gövde kaynağı')).toBe(true);
    expect((await o.sup.query(`SELECT 1 FROM sema_gocu WHERE dosya = 'ack5_kartela_izin_isareti'`)).rowCount).toBe(1);
  });
  it('tekrar çalıştırılınca hiçbir kaleme dokunmaz (elle kaldırılan işaret geri gelmez)', async () => {
    const k = (await o.sup.query(`SELECT kod FROM kartela_kalemi WHERE izin_gerektirir ORDER BY kod LIMIT 1`)).rows[0].kod as string;
    await o.sup.query(`UPDATE kartela_kalemi SET izin_gerektirir = false WHERE kod = $1`, [k]);
    expect(await ack5KartelaIzinIsareti(o.sup)).toBeNull();
    expect((await kalem(k)).biri).toBe(false);
    await o.sup.query(`UPDATE kartela_kalemi SET izin_gerektirir = true WHERE kod = $1`, [k]);
  });
});

describe('AÇ-K5: KOD-5 tespiti önce kartela işaretine bakar', () => {
  it('işaretli kartela kalemi uyarı verir, işaretsiz kalem (açıklamasında kelime geçse de) vermez; serbest satırda kelime kuralı sürer', async () => {
    const d = await o.dosyaAc();
    const isaretli = (await o.sup.query(`SELECT kod, islem FROM kartela_kalemi WHERE izin_gerektirir ORDER BY kod LIMIT 1`)).rows[0];
    const sade = (await o.sup.query(`SELECT kod, islem FROM kartela_kalemi WHERE NOT izin_gerektirir ORDER BY kod LIMIT 1`)).rows[0];
    const u = await kapsamIzinUyarilari(o.db, d.kimlik, [
      { satir_kodu: 'S001', aciklama: isaretli.islem, kartela_kodu: isaretli.kod, kartela_disi: false },
      { satir_kodu: 'S002', aciklama: `${sade.islem} (sualtı kontrol)`, kartela_kodu: sade.kod, kartela_disi: false },
      { satir_kodu: 'S003', aciklama: 'Sualtı şaft ve pervane kontrolü', kartela_kodu: null, kartela_disi: true },
      { satir_kodu: 'S004', aciklama: 'Laminasyon onarımı', kartela_kodu: null, kartela_disi: true },
    ]);
    expect(u.some((x) => x.satir === 'S001')).toBe(true);
    expect(u.some((x) => x.satir === 'S002')).toBe(false);
    expect(u.some((x) => x.satir === 'S003' && /Dalıcı belgeleri/.test(x.izin))).toBe(true);
    expect(u.some((x) => x.satir === 'S004')).toBe(false);
  });
  it('kelimeden izin türü çıkmayan işaretli kalem genel izin yazısı uyarısı verir; acil dosyada uyarı yoktur', async () => {
    const d = await o.dosyaAc();
    const k = (await o.sup.query(`SELECT kod, islem FROM kartela_kalemi WHERE NOT izin_gerektirir ORDER BY kod LIMIT 1`)).rows[0];
    expect(isEmriUyumOlaylari(k.islem)).toEqual([]);
    await o.sup.query(`UPDATE kartela_kalemi SET izin_gerektirir = true WHERE kod = $1`, [k.kod]);
    const satir = [{ satir_kodu: 'S001', aciklama: k.islem, kartela_kodu: k.kod, kartela_disi: false }];
    const u = await kapsamIzinUyarilari(o.db, d.kimlik, satir);
    expect(u).toEqual([{ satir: 'S001', kalem: k.islem, izin: 'İzin yazısı', yukumluluk: expect.stringContaining('Kartelada izin gerektiren') }]);
    expect(await kapsamIzinUyarilari(o.db, d.kimlik, satir, true)).toEqual([]);
    await o.sup.query(`UPDATE kartela_kalemi SET izin_gerektirir = false WHERE kod = $1`, [k.kod]);
  });
});

describe('AÇ-K5: İzin Gerektirir onay kutusu yalnız kartela yetkilisinde', () => {
  it('Ticari İşler Direktörü işareti koyar ve kaldırır; tüm sürümlerde birlikte değişir, iz kaydı düşer; ekran alanı döner', async () => {
    const tid = await o.gir('tid');
    const k = (await o.sup.query(`SELECT kod FROM kartela_kalemi WHERE NOT izin_gerektirir ORDER BY kod LIMIT 1`)).rows[0].kod as string;
    expect((await o.ist('POST', '/api/kartela/taslak', tid, {})).statusCode).toBe(200); // ikinci sürüm: işaret iki sürümde birlikte değişmeli
    expect((await kalem(k)).n).toBe(2);
    const r = await o.ist('POST', `/api/kartela/${encodeURIComponent(k)}/izin`, tid, { izin: true });
    expect(r.statusCode, r.body).toBe(200);
    expect(await kalem(k)).toMatchObject({ hepsi: true, n: 2 });
    const v = (await o.ist('GET', `/api/kartela/maliyet?q=${encodeURIComponent(k)}`, tid)).json();
    expect(v.kalemler.find((x: { kod: string }) => x.kod === k).izin_gerektirir).toBe(true);
    expect((await o.sup.query(`SELECT yeni_deger FROM denetim_izi WHERE eylem = 'Kartela İzin Gerektirir İşareti' AND nesne_kimligi = $1`, [k])).rows[0].yeni_deger).toEqual({ izin: true });
    expect((await o.ist('POST', `/api/kartela/${encodeURIComponent(k)}/izin`, tid, { izin: false })).statusCode).toBe(200);
    expect((await kalem(k)).biri).toBe(false);
    expect((await o.ist('POST', `/api/kartela/${encodeURIComponent(k)}/izin`, tid, { izin: 'evet' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kartela/YOK-KOD/izin', tid, { izin: true })).statusCode).toBe(404);
  });
  it('yetkisiz iç rol işareti değiştiremez; kartela araması (dış kullanıcının da kullandığı) işareti göstermez', async () => {
    const tu = await o.gir('tu');
    const k = (await o.sup.query(`SELECT kod, islem FROM kartela_kalemi WHERE izin_gerektirir ORDER BY kod LIMIT 1`)).rows[0];
    expect((await o.ist('POST', `/api/kartela/${encodeURIComponent(k.kod)}/izin`, tu, { izin: false })).statusCode).toBe(404);
    expect((await kalem(k.kod)).hepsi).toBe(true);
    const a = (await o.ist('GET', `/api/kartela/ara?q=${encodeURIComponent(k.kod)}`, tu)).json() as Record<string, unknown>[];
    expect(a.length).toBeGreaterThan(0);
    for (const x of a) expect(x).not.toHaveProperty('izin_gerektirir');
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KOK } from '../src/ayarlar.js';
import { karneHesapla, olculebilir } from '../src/personel_karne.js';
import { ortamKur, type Ortam } from './yardimci.js';

/** NBT-K2 A (CEO 24.12.2026): "Yönetici nöbeti yanıt süresi" Operasyon Müdürü ve Teknik Müdür karnelerinden kalkar; ağırlık oranlı dağıtılır, toplam korunur, kayıt pasife alınır. */
const KADRO = { opm: 'Operasyon Müdürü', tm: 'Teknik Müdür' };
const G = 'Yönetici nöbeti yanıt süresi';
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_nbt_k2', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });
const satirlar = async (rol: string) => (await o.sup.query(`SELECT kimlik, gosterge, agirlik::float a, aktif FROM karne_gosterge WHERE rol_adi = $1 ORDER BY sira`, [rol])).rows as { kimlik: string; gosterge: string; a: number; aktif: boolean }[];
const toplam = (l: { a: number; aktif: boolean }[]) => Math.round(l.filter((x) => x.aktif).reduce((t, x) => t + x.a, 0) * 100) / 100;

describe('NBT-K2 yönetici nöbeti göstergesi', () => {
  it('Müdür karnelerinde etkin gösterge yok; ölçüm tanımı kaldırıldı; eski rol satırları pasif, toplam 100', async () => {
    for (const r of ['Operasyon Müdürü', 'Teknik Müdür']) { expect((await satirlar(r)).some((x) => x.gosterge === G && x.aktif)).toBe(false); expect(olculebilir(r, G)).toBe(false); }
    const eski = (await o.sup.query(`SELECT rol_adi, agirlik::float a, aktif FROM karne_gosterge WHERE gosterge = $1`, [G])).rows;
    expect(eski.length).toBeGreaterThan(0); expect(eski.every((x) => !x.aktif)).toBe(true);
    for (const r of new Set(eski.map((x) => x.rol_adi as string))) expect(toplam(await satirlar(r))).toBe(100);
  });

  it('göç ağırlığı aynı karnedeki diğer göstergelere oranlı dağıtır, toplamı korur, kaydı silmez; karne hesabına girmez', async () => {
    const once = await satirlar('Operasyon Müdürü'); const t0 = toplam(once);
    await o.sup.query(`INSERT INTO karne_gosterge (rol_adi, gosterge, hesap, veri_kaynagi, hedef, agirlik, sira) VALUES ('Operasyon Müdürü', $1, '15 dakika içinde dönülen çağrılar', 'Nöbet çağrısı', '≥ %95', 10, 9999)`, [G]);
    await o.sup.query('BEGIN'); await o.sup.query(readFileSync(join(KOK, 'veritabani', 'gocler', '0668_karne_nobet_gostergesi_pasif.sql'), 'utf8')); await o.sup.query('COMMIT');
    const sonra = await satirlar('Operasyon Müdürü');
    const n = sonra.find((x) => x.gosterge === G)!; expect(n).toMatchObject({ a: 0, aktif: false });
    expect(toplam(sonra)).toBe(Math.round((t0 + 10) * 100) / 100);
    const agirlikli = once.filter((x) => x.aktif && x.a > 0); const s = agirlikli.reduce((t, x) => t + x.a, 0);
    for (const x of agirlikli) expect(Math.abs(sonra.find((y) => y.kimlik === x.kimlik)!.a - (x.a + (10 * x.a) / s))).toBeLessThanOrEqual(0.02);
    expect((await o.sup.query(`SELECT agirlik::float a FROM karne_gocu_0668 WHERE kimlik = $1`, [n.kimlik])).rows[0].a).toBe(10);
    const rol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0].kimlik;
    const k = await karneHesapla(o.db, o.K.opm!, { ad: 'Operasyon Müdürü', kimlik: rol }, '2026-11');
    expect(k.satirlar.some((x) => x.gosterge === G)).toBe(false);
  });
});

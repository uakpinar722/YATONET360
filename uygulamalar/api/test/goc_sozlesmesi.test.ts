import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { geriAl } from '../araclar/geri_al.js';
import { gocDogrula } from '../araclar/kurulum.js';
import { KOK, ortamOku } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// YG-1123: şema değişikliği sürümlü betik, geri dönüş ve doğrulama sorgusuyla dağıtılır.
const VT = 'yatonet360_test_goc_sozlesmesi';
const K = join(KOK, 'veritabani', 'gocler');
let o: Ortam; let c: pg.Client;
beforeAll(async () => { o = await ortamKur(VT, { ds: 'Dosya Sorumlusu' }); c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: ortamOku().POSTGRES_SUPER_PAROLA, database: VT }); await c.connect(); });
afterAll(async () => { await c.end(); await o.kapat(); });

describe('göç sözleşmesi (YG-1123)', () => {
  it('0512 ve sonraki her göçün geri dönüş ve doğrulama betiği vardır', () => {
    const eksik = readdirSync(K).filter((f) => f.endsWith('.sql') && f >= '0512').filter((f) => !existsSync(join(K, 'geri', f)) || !existsSync(join(K, 'dogrula', f)));
    expect(eksik).toEqual([]);
  });
  it('son göç geri alınır, doğrulama düşer; yeniden uygulanınca doğrulama geçer; eski göç geri alınamaz', async () => {
    const son = readdirSync(K).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort().at(-1)!;
    await expect(geriAl(c, K, '0512_saha_dogrulama.sql')).rejects.toThrow('Yalnız son uygulanan göç');
    await geriAl(c, K, son);
    expect((await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = $1`, [son])).rowCount).toBe(0);
    await expect(gocDogrula(c, K, son)).rejects.toThrow('Göç doğrulaması başarısız');
    await c.query('BEGIN'); await c.query(readFileSync(join(K, son), 'utf8')); await gocDogrula(c, K, son); await c.query(`INSERT INTO sema_gocu (dosya) VALUES ($1)`, [son]); await c.query('COMMIT');
    expect((await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = $1`, [son])).rowCount).toBe(1);
  });
  // R01D-K2 (CEO 23.12.2026, A): 0646 geri dönüşü kapalıdır (yalnız göç öncesi yedekten geri yükleme). Zincir 0646'dan sonraki göçlerle sınanır;
  // 0646 geri dönüşü reddedilir ve göç kaydı yerinde kalır. 0512–0645 geri dönüş betikleri R01 verisi üzerinde çalıştırılamaz (betiklerin varlığı ilk testte denetlenir).
  it('0646 sonrası geri dönüş betikleri sondan başa uygulanır, 0646 geri dönüşü reddedilir; ardından göçler doğrulamayla yeniden kurulur', async () => {
    const R01 = '0646_org_r01.sql';
    const l = readdirSync(K).filter((f) => /^\d{4}_.*\.sql$/.test(f) && f > R01).sort();
    expect(l.length).toBeGreaterThan(5);
    for (const f of [...l].reverse()) await geriAl(c, K, f);
    expect((await c.query(`SELECT count(*)::int n FROM sema_gocu WHERE dosya = ANY($1)`, [l])).rows[0].n).toBe(0);
    await expect(geriAl(c, K, R01)).rejects.toThrow('R01 (0646) geri dönüşü desteklenmez; göç öncesi yedekten geri yükleyiniz');
    expect((await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = $1`, [R01])).rowCount).toBe(1);
    for (const f of l) { await c.query('BEGIN'); await c.query(readFileSync(join(K, f), 'utf8')); await gocDogrula(c, K, f); await c.query(`INSERT INTO sema_gocu (dosya) VALUES ($1)`, [f]); await c.query('COMMIT'); }
    expect((await c.query(`SELECT count(*)::int n FROM sema_gocu WHERE dosya = ANY($1)`, [l])).rows[0].n).toBe(l.length);
  });
});

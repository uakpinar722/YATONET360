// K40 TKY-Ö1 (CEO 02.01.2027, karar 123): demo verisinde (eski başlıklı R00) 0729 göçü yeni sürüm yazar, eski sürümü arşive alır (Yerine Geçti); metin aynı kalır.
// Verilmiş onay eski başlığıyla kalır: onay_talebi başlığı açıldığı anda kopyalar (onay.ts onayTalebiAc).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gocDogrula } from '../araclar/kurulum.js';
import { KOK, ortamOku } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

const VT = 'yatonet360_test_k40_tky_o1'; const K = join(KOK, 'veritabani', 'gocler'); const G = '0729_tky_o1_mulkiyet_basligi.sql';
const ESKI = 'Mülkiyet ve Takyidat Beyanı'; const YENI = 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı';
let o: Ortam; let c: pg.Client;
beforeAll(async () => { o = await ortamKur(VT, { ds: 'Dosya Sorumlusu' }); c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: ortamOku().POSTGRES_SUPER_PAROLA, database: VT }); await c.connect(); }, 240_000);
afterAll(async () => { await c?.end(); await o?.kapat(); });
const surumler = async () => (await c.query(`SELECT surum, durum, baslik, metin FROM sablon_metni WHERE kod = 'ONY-11' AND dil = 'tr' ORDER BY surum`)).rows as { surum: string; durum: string; baslik: string; metin: string }[];

describe('TKY-Ö1 ONY-11 başlığı (0729)', () => {
  it('eski başlıklı sürüm arşive alınır, yeni başlıklı sürüm yürürlüğe girer; metin aynı; onay talebi kendi başlığını korur', async () => {
    // Demo durumu: kurulumdan gelen tek sürüm eski başlıkla yürürlükte; ondan açılmış bir onay talebi var.
    await c.query(`UPDATE sablon_metni SET baslik = $1 WHERE kod = 'ONY-11' AND dil = 'tr'`, [ESKI]);
    const once = await surumler(); expect(once).toHaveLength(1); expect(once[0]!.durum).toBe('Yürürlükte');
    const verilmis = (await c.query(`SELECT baslik FROM onay_talebi WHERE ony_kod = 'ONY-11' LIMIT 1`)).rows[0]?.baslik as string | undefined;
    await c.query('BEGIN'); await c.query(readFileSync(join(K, G), 'utf8')); await gocDogrula(c, K, G); await c.query('COMMIT');
    const s = await surumler();
    expect(s.map((x) => [x.surum, x.durum, x.baslik])).toEqual([[once[0]!.surum, 'Yerine Geçti', ESKI], ['R01', 'Yürürlükte', YENI]]);
    expect(s[1]!.metin).toBe(once[0]!.metin);
    if (verilmis) expect((await c.query(`SELECT baslik FROM onay_talebi WHERE ony_kod = 'ONY-11' LIMIT 1`)).rows[0].baslik).toBe(verilmis);
    // Yeni açılan onay yeni başlığı kullanır (yürürlükteki sürüm).
    expect((await c.query(`SELECT baslik FROM sablon_metni WHERE kod = 'ONY-11' AND dil = 'tr' AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`)).rows[0].baslik).toBe(YENI);
    // İkinci çalıştırma yeni sürüm yazmaz.
    await c.query(readFileSync(join(K, G), 'utf8')); expect(await surumler()).toHaveLength(2);
  });
  it('müşteri onay ekranı metin kaynağında ve kurulum dosyasında yeni başlık', () => {
    const t = readFileSync(join(KOK, 'veri', 'sablon', 'onay_ekran_metinleri.tsv'), 'utf8');
    expect(t).toContain(`ONY-11\t${YENI}\tBeyan\t${YENI}\t`); expect(t).not.toContain(`\t${ESKI}\t`);
  });
});

// YG-1123: son uygulanan göçü geri dönüş betiğiyle (veritabani/gocler/geri/<göç>) geri alır. Yalnız en son göç geri alınabilir.
// Kullanım: npm run geri-al -- <göç dosyası> [--egitim]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { KOK, ortamOku } from '../src/ayarlar.js';
import { dogrudanCalisiyor } from './dogrudan.js';

export async function geriAl(c: pg.Client, klasor: string, f: string) {
  const son = (await c.query(`SELECT dosya FROM sema_gocu WHERE dosya ~ '^[0-9]{4}_.*\.sql$' ORDER BY dosya DESC LIMIT 1`)).rows[0]?.dosya as string | undefined;
  if (son !== f) throw new Error(`Yalnız son uygulanan göç geri alınabilir (son: ${son ?? 'yok'}).`);
  const g = join(klasor, 'geri', f); if (!existsSync(g)) throw new Error(`Geri dönüş betiği yok: ${f}`);
  await c.query('BEGIN');
  try { await c.query(readFileSync(g, 'utf8')); await c.query(`DELETE FROM sema_gocu WHERE dosya = $1`, [f]); await c.query('COMMIT'); }
  catch (e) { await c.query('ROLLBACK'); throw e; }
}

if (dogrudanCalisiyor(import.meta.url)) {
  const f = process.argv.slice(2).find((x) => x.endsWith('.sql')); if (!f) throw new Error('Geri alınacak göç dosyasını yazınız.');
  const e = ortamOku();
  const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: process.argv.includes('--egitim') ? 'yatonet360_egitim' : 'yatonet360' }); await c.connect();
  await geriAl(c, join(KOK, 'veritabani', 'gocler'), f); console.log('göç geri alındı:', f); await c.end();
}

/**
 * CEO 16.12.2026: Türkçe karaktersiz kaydedilmiş firma unvanlarını düzeltir (src/unvan.ts sözlüğüyle). Varsayılan kuru çalışmadır: değişecekleri listeler.
 * --uygula ile yazar; her değişiklik kayıt izine (kayit_iz tetikleyicisi) düşer.
 * Kullanım: npx tsx araclar/unvan_turkce.ts [--uygula] [--vt yatonet360]
 */
import pg from 'pg';
import { ortamOku } from '../src/ayarlar.js';
import { unvanTurkce } from '../src/unvan.js';

const e = ortamOku();
const vt = process.argv.includes('--vt') ? process.argv[process.argv.indexOf('--vt') + 1]! : 'yatonet360';
const uygula = process.argv.includes('--uygula');
const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: vt });
await c.connect();
const l = (await c.query(`SELECT kimlik, ticari_unvan FROM kurulus ORDER BY ticari_unvan`)).rows as { kimlik: string; ticari_unvan: string }[];
let n = 0;
for (const k of l) {
  const y = unvanTurkce(k.ticari_unvan); if (y === k.ticari_unvan) continue;
  n++; if (!uygula) { console.log(`${k.ticari_unvan}  →  ${y}`); continue; }
  await c.query(`UPDATE kurulus SET ticari_unvan = $2, guncelleme_zamani = now() WHERE kimlik = $1 AND ticari_unvan = $3`, [k.kimlik, y, k.ticari_unvan]);
}
console.log(`${uygula ? 'Düzeltilen' : 'Düzeltilecek'} unvan: ${n} / ${l.length}`);
await c.end();

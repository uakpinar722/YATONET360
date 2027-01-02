// ALTIN YOL: her yayından önce tek komutla çalışan tarayıcı regresyon takımı.
//   npm run altin-yol                      → veri tabanını kur + tohumla, API ve web'i başlat, yolları sırayla yürüt, süreçleri kapat, raporu yaz
//   npm run altin-yol -- --yol=Y1,Y5        → yalnız seçilen yollar
//   npm run altin-yol -- --tohum=atla       → var olan takım veri tabanıyla (geliştirme için)
//   npm run altin-yol -- --sunucu=acik      → sonda API ve web açık kalır (geliştirme için); --sunucu=var → zaten açık olanları kullan
// Rapor: test-sonuc/altin_yol_<tarih>.md, ekran görüntüleri: test-sonuc/ekran/<tarih>/
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API_PORT, CALISMA, KOK_DIZIN, TAKIM, WEB, WEB_PORT } from './ortam.mjs';
import { raporYaz, takimBaslat, takimKapat } from './cerceve.mjs';

const arg = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const SECILEN = arg.yol ? String(arg.yol).toUpperCase().split(',') : null;
const NODE = process.execPath;
const TSX = join(KOK_DIZIN, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const VITE = join(KOK_DIZIN, 'node_modules', 'vite', 'bin', 'vite.js');
mkdirSync(CALISMA, { recursive: true });
const t0 = Date.now();
const sure = () => `${Math.round((Date.now() - t0) / 1000)} sn`;
const surecler = [];

function baslat(ad, argv) {
  // Çıktı doğrudan dosyaya yazılır; --sunucu=acik ile bu betik bitince süreçler açık kalabilsin diye ayrık başlatılır.
  const fd = openSync(join(CALISMA, `${ad}.log`), 'w');
  const c = spawn(NODE, argv, { cwd: KOK_DIZIN, stdio: ['ignore', fd, fd], windowsHide: true, detached: arg.sunucu === 'acik' });
  if (arg.sunucu === 'acik') { c.unref(); writeFileSync(join(CALISMA, `${ad}.pid`), String(c.pid)); }
  surecler.push({ ad, c });
  return c;
}
async function portBekle(url, sn = 90) {
  for (let i = 0; i < sn * 2; i++) { try { const r = await fetch(url, { headers: { 'x-yatonet': '1' } }); if (r.status < 500) return true; } catch { /* henüz açılmadı */ } await new Promise((r) => setTimeout(r, 500)); }
  return false;
}
async function portAcikMi(port) { try { await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) }); return true; } catch { return false; } }
function kapat() {
  // Yalnız bu betiğin başlattığı süreç ağaçları kapatılır.
  for (const { c } of surecler) if (c.pid && c.exitCode === null) spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
}
process.on('SIGINT', () => { kapat(); process.exit(130); });

let kod = 1;
try {
  const disari = arg.sunucu === 'var';
  if (!disari && ((await portAcikMi(API_PORT)) || (await portAcikMi(WEB_PORT)))) throw new Error(`${API_PORT} ya da ${WEB_PORT} portu kullanımda; önceki çalıştırma açık kalmış olabilir (--sunucu=var ile kullanılabilir)`);
  if (arg.tohum !== 'atla') {
    console.log('1/4 Veri tabanı kuruluyor ve tohumlanıyor…');
    const fd = openSync(join(CALISMA, 'tohum.log'), 'w');
    const r = spawnSync(NODE, [TSX, join(TAKIM, 'tohum.mts')], { cwd: KOK_DIZIN, stdio: ['ignore', fd, fd], windowsHide: true });
    for (const s of readFileSync(join(CALISMA, 'tohum.log'), 'utf8').split(String.fromCharCode(10))) if (s.startsWith('[tohum') || (/Error|hata/i.test(s) && !s.startsWith('{'))) console.log('   ' + s.trim().slice(0, 300));
    if (r.status !== 0) throw new Error('tohum başarısız (takım/ortam hatası); ayrıntı .calisma/tohum.log');
  } else console.log('1/4 Tohum atlandı (var olan takım veri tabanı kullanılıyor)');
  if (!disari) {
    console.log('2/4 API ve web başlatılıyor…');
    baslat('api', [TSX, join(TAKIM, 'sunucu.mts')]);
    baslat('web', [VITE, '--config', join(TAKIM, 'vite.altin.mjs'), '--configLoader', 'native']);
  }
  if (!(await portBekle(`http://127.0.0.1:${API_PORT}/api/deneme/giris`))) throw new Error(`API ${API_PORT} açılmadı (.calisma/api.log)`);
  if (!(await portBekle(`${WEB}/api/deneme/giris`))) throw new Error(`web ${WEB_PORT} açılmadı (.calisma/web.log)`);
  console.log(`   hazır (${sure()})`);
  console.log('3/4 Yollar yürütülüyor (tek tarayıcı, sırayla)…');
  const { YOLLAR } = await import('./yollar/index.mjs');
  const T = await takimBaslat();
  try {
    for (const y of YOLLAR) {
      if (SECILEN && !SECILEN.includes(y.kod)) continue;
      await T.yolYurut(y);
    }
  } finally { await takimKapat(T); }
  console.log('4/4 Rapor yazılıyor…');
  const { dosya, kaldi } = await raporYaz(T, { sure: sure(), secilen: SECILEN });
  console.log(`Rapor: ${dosya}`);
  kod = kaldi ? 1 : 0;
} catch (h) {
  console.error('ALTIN YOL durdu:', h.message);
  kod = 2;
} finally {
  if (arg.sunucu !== 'acik') kapat(); else console.log('API ve web açık bırakıldı (--sunucu=acik).');
}
console.log(`Toplam süre: ${sure()}`);
process.exit(kod);

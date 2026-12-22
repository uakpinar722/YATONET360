import pg from 'pg';
import { SABLON_ONEK, sablonGecerliOnek } from '../araclar/kurulum.js';
import { ortamOku } from '../src/ayarlar.js';

/**
 * TT-1 (CEO 01.12.2026): her test dosyası kendi veri tabanını başta silip yeniden kurar; çalıştırma bitince bu veri tabanlarının işlevi kalmaz.
 * Vitest genel kapanışında yalnız yatonet360_test ile başlayan veri tabanları kaldırılır; geliştirme veri tabanı (yatonet360) ve postgres korunur.
 * Testler sırayla çalıştırılır (paralel vitest süreci yoktur), bu yüzden başka bir çalıştırmanın veri tabanı silinmez.
 */
export const TEST_VT = /^yatonet360_test[a-z0-9_]*$/;
/** HZ test şablonu (CEO 22.12.2026): araclar/kurulum.ts içindeki şablon veri tabanları; yalnız içerik özeti veya günü eskiyenler kaldırılır. */
export const TEST_SABLON = /^yatonet360_sablon_[0-9a-f]{16}_\d{8}_[a-z]+$/;

const baglan = async () => { const a = new pg.Client({ host: 'localhost', user: 'postgres', password: ortamOku().POSTGRES_SUPER_PAROLA, database: 'postgres' }); await a.connect(); return a; };

export async function testVeritabanlariniKaldir(): Promise<string[]> {
  const a = await baglan();
  try {
    const adlar = (await a.query(`SELECT datname FROM pg_database WHERE NOT datistemplate AND datname LIKE 'yatonet360\_test%'`)).rows.map((r) => r.datname as string).filter((x) => TEST_VT.test(x));
    for (const ad of adlar) await a.query(`DROP DATABASE IF EXISTS ${ad} WITH (FORCE)`);
    return adlar;
  } finally { await a.end(); }
}

/** Geçerli içerik ve güne ait olmayan (eski) test şablonlarını kaldırır; geçerli şablon sonraki çalıştırma için kalır. */
export async function eskiSablonlariKaldir(): Promise<string[]> {
  const a = await baglan();
  try {
    const gecerli = await sablonGecerliOnek(a);
    const adlar = (await a.query(`SELECT datname FROM pg_database WHERE NOT datistemplate AND datname LIKE $1`, [SABLON_ONEK.replace(/_/g, '\\_') + '%'])).rows.map((r) => r.datname as string).filter((x) => TEST_SABLON.test(x) && !x.startsWith(gecerli));
    for (const ad of adlar) await a.query(`DROP DATABASE IF EXISTS ${ad} WITH (FORCE)`);
    return adlar;
  } finally { await a.end(); }
}

/** Vitest globalSetup: kurulumda bir şey yapmaz, kapanışta test veri tabanlarını ve eski şablonları kaldırır. TEST_VT_KORU=1 ile (hata incelemesi için) test veri tabanları korunur. */
export default function () {
  return async () => { if (process.env.TEST_VT_KORU !== '1') await testVeritabanlariniKaldir(); await eskiSablonlariKaldir(); };
}

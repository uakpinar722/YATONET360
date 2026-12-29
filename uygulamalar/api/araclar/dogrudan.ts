import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Araç betiği doğrudan mı çalıştırılıyor (içe aktarılmadı mı)? Dosya adının sonuna bakmak yetmez: "tst2_kurulum.ts" gibi başka bir betik de "kurulum.ts" ile biter
 * (TST-2'de kurulum yanlışlıkla demo veritabanında çalıştı). Tam yol karşılaştırılır; Windows'ta büyük/küçük harf ve ters bölü farkı gözetilmez.
 */
export function dogrudanCalisiyor(metaUrl: string): boolean {
  const arg = process.argv[1]; if (!arg) return false;
  const norm = (p: string) => { const r = resolve(p).replace(/\\/g, '/'); return process.platform === 'win32' ? r.toLowerCase() : r; };
  const bu = norm(fileURLToPath(metaUrl));
  return norm(arg) === bu || norm(`${arg}.ts`) === bu;
}

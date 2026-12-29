import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dogrudanCalisiyor } from './dogrudan.js';

/**
 * CEO 15.12.2026: Görev Türü Eşikleri türü serbest metinle değil listeden seçilir. Liste, kodda kartAc ile açılan onay ve görev kartı türlerinden çıkarılır
 * (veri/sablon/gorev_turleri.json). --yaz ile dosya güncellenir; yazmadan çalıştırılınca eksik türleri listeler (gorev_turleri.test.ts aynı denetimi yapar).
 */
const KOK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export function koddakiGorevTurleri(): string[] {
  const src = join(KOK, 'uygulamalar', 'api', 'src'); const t = new Set<string>();
  for (const f of readdirSync(src).filter((x) => x.endsWith('.ts'))) {
    for (const m of readFileSync(join(src, f), 'utf8').matchAll(/kartAc\(\w+,\s*\{([^;]*?)\}\s*[,)]/gs)) {
      const tur = /tur:\s*'([^']+)'/.exec(m[1]!); const kat = /kategori:\s*'(onay|gorev|islem)'/.exec(m[1]!);
      if (tur && kat && kat[1] !== 'islem') t.add(tur[1]!);
    }
  }
  return [...t].sort((a, b) => a.localeCompare(b, 'tr'));
}
if (dogrudanCalisiyor(import.meta.url)) {
  const yol = join(KOK, 'veri', 'sablon', 'gorev_turleri.json'); const l = koddakiGorevTurleri();
  if (process.argv.includes('--yaz')) { writeFileSync(yol, JSON.stringify(l, null, 1) + '\n'); console.log(`${l.length} görev türü yazıldı.`); }
  else { const var_ = new Set(JSON.parse(readFileSync(yol, 'utf8')) as string[]); console.log(l.filter((x) => !var_.has(x))); }
}

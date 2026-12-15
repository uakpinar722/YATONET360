import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * CEO 15.12.2026: programın hiçbir yerinde ciltlere (proje belgelerinin bölümlerine) atıf yapılmaz.
 * Parantez yalnız atıftan oluşuyorsa kaldırılır; açıklama da içeriyorsa yalnız cilt atfı çıkarılır; cümle içindeki "; Cilt …" parçaları silinir.
 * Kullanım: npx tsx araclar/cilt_temizle.ts [--yaz]  (yazmadan çalıştırılınca değişecek metin sayısını ve örnekleri gösterir).
 */
const ATIF = /^(?:Cilt [IVX]+\b.*|[§¶]\s?[\d.–-]+.*|Tablo [\d.]+.*)$/;
const CILT = /Cilt [IVX]+(?:'[a-zçğıöşü]+)?(?:\s*(?:[§¶]\s?[\d.]+(?:[–-][\d.]+)*|Tablo [\d.]+|madde [\d.]+))*(?:\s*,\s*(?:[§¶]\s?[\d.]+(?:[–-][\d.]+)*|Tablo [\d.]+))*/g;
export function ciltTemizle(s: string): string {
  if (!/Cilt [IVX]/.test(s)) return s;
  let t = s.replace(/\s*\(([^()]*?\bCilt [IVX]+[^()]*)\)/g, (_m, ic: string) => {
    const kalan = ic.split(/\s*[;,]\s*/).filter((p) => p && !ATIF.test(p));
    return kalan.length ? ` (${kalan.join('; ')})` : '';
  });
  t = t.replace(CILT, '');
  // Silinen atıftan kalan ayraçlar: "; ;", ": ;", baştaki/sondaki ayraç, boş parantez, çift boşluk.
  t = t.replace(/\(\s*[;,]?\s*\)/g, '').replace(/([;,]\s*){2,}/g, '; ').replace(/:\s*[;,]\s*/g, ': ').replace(/\s+([;,.])/g, '$1').replace(/^\s*[;,]\s*/, '').replace(/[;,]\s*$/, '').replace(/\s{2,}/g, ' ').replace(/\(\s+/g, '(').trim();
  return t;
}

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const CILT_DOSYALARI = ['veri/deger_listeleri.tsv', 'veri/form_katalogu.tsv', 'veri/uyum_kurallari.tsv', 'veri/sablon/rol_gorev_tanimlari.json', 'veri/sablon/egitim_senaryolari.json', 'veri/sablon/akademi_dersleri.json', 'veri/sablon/alan_sozlugu.json', 'veri/sablon/alan_sozlugu_ek.json', 'veri/sablon/bildirim_katalog.tsv'];
function dosyaTemizle(yol: string, yaz: boolean): { degisen: number; ornek: [string, string][] } {
  const ham = readFileSync(join(KOK, yol), 'utf8'); const ornek: [string, string][] = []; let degisen = 0;
  const isle = (x: string) => { const y = ciltTemizle(x); if (y !== x) { degisen++; if (ornek.length < 6) ornek.push([x, y]); } return y; };
  let yeni: string;
  if (yol.endsWith('.json')) {
    const gez = (o: unknown): unknown => typeof o === 'string' ? isle(o) : Array.isArray(o) ? o.map(gez) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, gez(v)])) : o;
    const girinti = /^\[\n {2}\{|^\{\n {2}"/.test(ham) ? 2 : /^\[\n \{|^\{\n "/.test(ham) ? 1 : /^\[\n\{|^\{\n"/.test(ham) ? 0 : 2;
    const d = gez(JSON.parse(ham));
    if (!ham.trimEnd().includes('\n')) { yeni = JSON.stringify(d) + (ham.endsWith('\n') ? '\n' : ''); if (yaz && degisen) writeFileSync(join(KOK, yol), yeni); return { degisen, ornek }; }
    yeni = girinti === 0 ? JSON.stringify(d, null, 0).replace(/^\[/, '[\n') : JSON.stringify(d, null, girinti);
    if (girinti === 0) yeni = ham.split('\n').map((l) => l.replace(/"((?:[^"\\]|\\.)*)"/g, (m, ic: string) => { try { const v = JSON.parse(`"${ic}"`) as string; const y = isle(v); return y === v ? m : JSON.stringify(y); } catch { return m; } })).join('\n');
    else yeni += ham.endsWith('\n') ? '\n' : '';
  } else yeni = ham.split('\n').map((l) => l.split('\t').map(isle).join('\t')).join('\n');
  if (yaz && degisen) writeFileSync(join(KOK, yol), yeni);
  return { degisen, ornek };
}
if (process.argv[1]?.endsWith('cilt_temizle.ts')) {
  const yaz = process.argv.includes('--yaz');
  for (const f of CILT_DOSYALARI) { const r = dosyaTemizle(f, yaz); console.log(`${f}: ${r.degisen}`); if (!yaz) for (const [a, b] of r.ornek.slice(0, 3)) console.log(`  - ${a.slice(0, 180)}\n  + ${b.slice(0, 180)}`); }
}

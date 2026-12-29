import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dogrudanCalisiyor } from './dogrudan.js';

/**
 * CEO 15.12.2026: programın hiçbir yerinde ciltlere (proje belgelerinin bölümlerine) atıf yapılmaz.
 * Parantez yalnız atıftan oluşuyorsa kaldırılır; açıklama da içeriyorsa yalnız cilt atfı çıkarılır; cümle içindeki "; Cilt …" parçaları silinir.
 * Kullanım: npx tsx araclar/cilt_temizle.ts [--yaz]  (yazmadan çalıştırılınca değişecek metin sayısını ve örnekleri gösterir).
 */
const ATIF = /^(?:Cilt [IVX]+\b.*|[§¶]\s?[\d.–-]+.*|Tablo [\d.]+.*|(?:K|YG|V)-\d+[a-z]?(?:\s*[–-]\s*\d+)?\.?|CEO kararı.*|CEO karar kaydı.*|CEO onayı \d.*|Ek [IVX]+ [¶§].*|A\d+-S\d+.*)$/;
/** REF-1A (CEO 15.12.2026): ekranda iç karar (K-…), gereksinim (YG-…), varsayım (V-…), ekran kartı (A38-S1) ve "CEO kararı tarih" atıfları gösterilmez. */
const REF = /(?:^|(?<=[\s(;,]))(?:(?:K|YG|V)-\d+[a-z]?(?:\s*[–-]\s*\d+)?|A\d+-S\d+|CEO kararı(?: \d{2}\.\d{2}\.\d{4})?(?:; K-\d+)?|CEO karar kaydı|Ek [IVX]+ [¶§]\s?[\d.–-]+(?:,\s*[¶§]\s?[\d.–-]+)*)(?=$|[\s).;,])/g;
/** Form ve rapor kodu: yanında adı varsa kod silinir; yoksa katalogdaki adıyla değişir; katalogda olmayan kod olduğu gibi kalır. */
let ADLAR: Map<string, string> | null = null;
function adlar(): Map<string, string> {
  if (ADLAR) return ADLAR;
  const kok = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const m = new Map<string, string>();
  for (const l of readFileSync(join(kok, 'veri', 'form_katalogu.tsv'), 'utf8').split(/\r?\n/).slice(1)) { const [k, a] = l.split('\t'); if (k && a) m.set(k.trim(), a.trim()); }
  for (const x of readFileSync(join(kok, 'uygulamalar', 'api', 'src', 'form_katalogu.ts'), 'utf8').matchAll(/'((?:FR|RP)-[A-Z]+-\d+)': '([^']+)'/g)) if (!m.has(x[1]!)) m.set(x[1]!, x[2]!);
  return (ADLAR = m);
}
export function kodTemizle(s: string): string {
  if (!/\b(?:FR|RP|TPL)-/.test(s)) return s;
  const k = (x: string) => x.toLocaleLowerCase('tr');
  return s.replace(/(?:(\p{L}+)\s+)?\b((?:FR|RP)-[A-Z]{2,4}-\d{3})\b(?!-\d)(\s*(?:·|–|-|:)?\s*)/gu, (m, onceki: string | undefined, kod: string, _ara: string, i: number, tum: string) => {
    const tam = adlar().get(kod); const sonra = tum.slice(i + m.length); let on = onceki ? `${onceki} ` : '';
    if (/^[A-ZÇĞİÖŞÜ]/.test(sonra)) return on; // yanında büyük harfle ad yazılı: yalnız kod silinir
    if (!tam) return m; // katalogda yoksa olduğu gibi kalır (ad uydurulmaz)
    const ad = tam.replace(/\s*\([^()]*\)\s*$/, ''); // katalog adındaki parantez açıklaması atılır
    const ilk = sonra.split(/[\s,;.)]/)[0] ?? '';
    if (k(sonra).startsWith(k(ad).slice(0, Math.min(ad.length, 5)))) return on; // yanında adı zaten yazılı
    if (onceki && onceki.length >= 4 && k(ad).includes(k(onceki).slice(0, 5))) on = ''; // "Masraf FR-TIC-011" → "Personel Masrafı"
    const son = ad.split(' ').at(-1)!; // "FR-OPS-016 bilgilendirmesinin" → "İhbar Alındı Bilgilendirmesinin"
    if (ilk && son.length >= 4 && k(ilk).startsWith(k(son).slice(0, Math.max(4, son.length - 2)))) return on + ad.slice(0, ad.length - son.length) + ilk.charAt(0).toLocaleUpperCase('tr') + ilk.slice(1) + '\u0000';
    return `${on}${ad}${/^[\s,;.)]/.test(sonra) || sonra === '' ? '' : ' '}`;
  }).replace(/\u0000\S*/g, '').replace(/\bTPL-\d+\s+(?=[A-ZÇĞİÖŞÜ])/g, '');
}
/** Atıf temizliği: cilt, karar, gereksinim, varsayım, CEO kararı atıfları ve form/rapor kodları. */
export function atifTemizle(s: string): string { return refTemizle(kodTemizle(ciltTemizle(s))); }
export function refTemizle(s: string): string {
  if (!/\b(?:K|YG|V)-\d|A\d+-S\d|CEO karar|Ek [IVX]+ [¶§]/.test(s)) return s;
  // "(K-212: açıklama)" → "(açıklama)": atıf numarası açıklamanın önündeyse yalnız numara silinir.
  let t = s.replace(/\b(?:K|YG|V)-\d+[a-z]?:\s*/g, '').replace(/\s*\(([^()]*)\)/g, (m, ic: string) => {
    if (!/\b(?:K|YG|V)-\d|A\d+-S\d|CEO karar|Ek [IVX]+ [¶§]/.test(ic)) return m;
    const kalan = ic.split(/\s*[;,]\s*/).filter((x) => x && !ATIF.test(x));
    return kalan.length ? ` (${kalan.join('; ')})` : '';
  });
  t = t.replace(REF, '');
  t = t.replace(/\(\s*[;,]?\s*\)/g, '').replace(/([;,]\s*){2,}/g, '; ').replace(/:\s*[;,]\s*/g, ': ').replace(/\s+([;,.])/g, '$1').replace(/^\s*[;,]\s*/, '').replace(/[;,]\s*$/, '').replace(/\s{2,}/g, ' ').replace(/\(\s+/g, '(').trim();
  return t;
}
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
/** Ekranda gösterilmeyen iz alanları (kod, kaynak, kaynaklar) korunur; yalnız koddan oluşan TSV hücresi kimliktir, dokunulmaz. */
const KORU = new Set(['kod', 'kaynak', 'kaynaklar', 'varlik', 'alan', 'teknik', 'liste']);
const KIMLIK = /^(?:(?:FR|RP)-[A-Z]+-\d+(?:-\d+)*|(?:K|YG|V)-\d+[a-z]?|TPL-\d+)$/;
export const CILT_DOSYALARI = ['veri/deger_listeleri.tsv', 'veri/form_katalogu.tsv', 'veri/uyum_kurallari.tsv', 'veri/sablon/rol_gorev_tanimlari.json', 'veri/sablon/egitim_senaryolari.json', 'veri/sablon/akademi_dersleri.json', 'veri/sablon/alan_sozlugu.json', 'veri/sablon/alan_sozlugu_ek.json', 'veri/sablon/bildirim_katalog.tsv'];
function dosyaTemizle(yol: string, yaz: boolean): { degisen: number; ornek: [string, string][] } {
  const ham = readFileSync(join(KOK, yol), 'utf8'); const ornek: [string, string][] = []; let degisen = 0;
  const isle = (x: string) => { const y = atifTemizle(x); if (y !== x) { degisen++; if (ornek.length < 6) ornek.push([x, y]); } return y; };
  let yeni: string;
  if (yol.endsWith('.json')) {
    const gez = (o: unknown): unknown => typeof o === 'string' ? isle(o) : Array.isArray(o) ? o.map(gez) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, KORU.has(k) ? v : gez(v)])) : o;
    const girinti = /^\[\n {2}\{|^\{\n {2}"/.test(ham) ? 2 : /^\[\n \{|^\{\n "/.test(ham) ? 1 : /^\[\n\{|^\{\n"/.test(ham) ? 0 : 2;
    const d = gez(JSON.parse(ham));
    if (!ham.trimEnd().includes('\n')) { yeni = JSON.stringify(d) + (ham.endsWith('\n') ? '\n' : ''); if (yaz && degisen) writeFileSync(join(KOK, yol), yeni); return { degisen, ornek }; }
    yeni = girinti === 0 ? JSON.stringify(d, null, 0).replace(/^\[/, '[\n') : JSON.stringify(d, null, girinti);
    if (girinti === 0) yeni = ham.split('\n').map((l) => l.replace(/"((?:[^"\\]|\\.)*)"/g, (m, ic: string) => { try { const v = JSON.parse(`"${ic}"`) as string; const y = isle(v); return y === v ? m : JSON.stringify(y); } catch { return m; } })).join('\n');
    else yeni += ham.endsWith('\n') ? '\n' : '';
  } else yeni = ham.split('\n').map((l) => l.split('\t').map((h) => (KIMLIK.test(h.trim()) ? h : isle(h))).join('\t')).join('\n');
  if (yaz && degisen) writeFileSync(join(KOK, yol), yeni);
  return { degisen, ornek };
}
if (dogrudanCalisiyor(import.meta.url)) {
  const yaz = process.argv.includes('--yaz');
  for (const f of CILT_DOSYALARI) { const r = dosyaTemizle(f, yaz); console.log(`${f}: ${r.degisen}`); if (!yaz) for (const [a, b] of r.ornek.slice(0, 3)) console.log(`  - ${a.slice(0, 180)}\n  + ${b.slice(0, 180)}`); }
}

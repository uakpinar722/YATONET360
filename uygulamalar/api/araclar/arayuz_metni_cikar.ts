// YG-1390: iç ve dış tüm ekranların sabit Türkçe metinleri çeviri kütüphanesine (veri/sablon/arayuz_metinleri.tsv) eklenir.
// Kaynak: uygulamalar/web/src/*.tsx içindeki JSX metinleri ile etiket, yer tutucu, aria-label ve title değerleri. Şablon metinlerdeki ${…} alanları
// "{}" yer tutucusu olur (değişken içeren metin; ceviri.ts kalıpla çevirir). Var olan satıra dokunulmaz; yeni satırın İngilizcesi boş kalır ve
// Ticari İşler Direktörlüğünün önerisi, Direktörün (hukuki metinde CEO'nun) onayıyla kullanılır.
// Kullanım: npx tsx araclar/arayuz_metni_cikar.ts [--yaz]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dogrudanCalisiyor } from './dogrudan.js';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WEB = join(KOK, 'uygulamalar', 'web', 'src'); const TSV = join(KOK, 'veri', 'sablon', 'arayuz_metinleri.tsv');

/**
 * DNT-19d: cümle içindeki noktalı virgül ("…dolmuştur; yenileyiniz") metindir. Önceden ";" kod işareti sayıldığından bu metinler kütüphaneye hiç girmiyor,
 * İngilizce ekranda Türkçe kalıyordu. Harf, rakam, tırnak ya da yer tutucudan sonra gelip boşlukla harf, tırnak, yer tutucu veya parantezle süren ";" metin
 * içi sayılır; kod parçası (")); setAc(", "5; return", "x; const") kod olarak kalır.
 */
const METIN_ICI_NOKTALI_VIRGUL = /(?<=[\p{L}\d}'"])\s*;\s+(?!(?:return|const|let|var|await|if|for|while|else|break|continue)\b|set[A-Z]|[a-z]\w*\()(?=[\p{L}"'{(])/gu;

/** Ekranda görünen metin mi: harf içerir, kod/biçim değildir. */
export function metinMi(s: string): boolean {
  const t = s.trim().replace(METIN_ICI_NOKTALI_VIRGUL, ', ');
  if (t.length < 2 || t.length > 200 || !/[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(t)) return false;
  if (/[$`]|\{(?!\})/.test(t)) return false; // çözülmemiş şablon alanı
  if (/^[:;,!}]|^\(\/|^\[k,/.test(t) || /[{}]/.test(t.replace(/\{\}/g, '')) || /\w\.\w+\(|=>|\bRecord\b|\.test\(|\bString\(|\)\s*\?|\?\?|\?\s*:/.test(t)) return false; // kod parçası
  if (/^[a-z]\w*\(|^(void|Promise)\b|^x\.|\\[sSdw]|^Promise$|\.com\.tr$|^M\{\}|^[a-z0-9]+ [a-z0-9-]*\{\}$|^[a-z0-9]+ [a-z]+-\{\}$|\.\w+ \?$|^\w+\.\w+ \?$/.test(t)) return false; // çağrı, sınıf adı şablonu, düzenli ifade, SVG yolu
  if (/^[a-z][A-Za-z0-9]*$/.test(t) || /[<>=&|;]|=>|\(\)|^\.|\/[a-z]|^https?:/.test(t) || /^[A-Z0-9_-]+$/.test(t)) return false; // tanımlayıcı, kod, yol, kod adı
  return true;
}
/** ${…} alanlarını {} yer tutucusuna çevirir. */
export const kalip = (s: string) => s.replace(/\$\{[^}]*\}/g, '{}').replace(/\s+/g, ' ').trim();

export function cikar(kaynak: string): string[] {
  const l = new Set<string>();
  for (const [, m] of kaynak.matchAll(/>([^<>{}\n]+)</g)) if (metinMi(m!)) l.add(m!.replace(/\s+/g, ' ').trim());
  for (const [, , m] of kaynak.matchAll(/\b(placeholder|aria-label|title|baslik|m|adim|metin|dugme)="([^"]+)"/g)) if (metinMi(m!)) l.add(m!.trim()); // EKS-7: Sıradaki Adım kartının metin ve düğme yazısı da kütüphaneye girer
  for (const [, m] of kaynak.matchAll(/`([^`]*\$\{[^`]*)`/g)) { const k = kalip(m!); if (metinMi(k.replace(/\{\}/g, '')) && metinMi(k) && /\s/.test(k) && !/[\\/]/.test(k)) l.add(k); }
  return [...l];
}

if (dogrudanCalisiyor(import.meta.url)) {
  const satirlar = readFileSync(TSV, 'utf8').split(/\r?\n/).filter(Boolean);
  const var_ = new Set(satirlar.slice(1).map((s) => s.split('\t')[0]));
  // K32: kod kırıntıları (CSS sınıfı, ifade parçası) ayrı listede "kod, çevrilmez" olarak tutulur; yeni metin sayılmaz.
  const kodYol = join(KOK, 'veri', 'sablon', 'arayuz_kod_kirintilari.tsv');
  if (existsSync(kodYol)) for (const s of readFileSync(kodYol, 'utf8').split(/\r?\n/)) if (s && !s.startsWith('#') && s !== 'TR') var_.add(s);
  const yeni = new Set<string>();
  for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx')).sort()) for (const m of cikar(readFileSync(join(WEB, f), 'utf8'))) if (!var_.has(m)) yeni.add(m);
  console.log(`Kütüphanede ${var_.size} metin; eklenecek ${yeni.size} metin.`);
  if (process.argv.includes('--yaz')) writeFileSync(TSV, [...satirlar, ...[...yeni].sort((a, b) => a.localeCompare(b, 'tr')).map((m) => `${m}\t\t`)].join('\n') + '\n');
}

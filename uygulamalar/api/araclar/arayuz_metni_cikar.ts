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

/**
 * K45: İngilizce ekran için koda yazılmış dal (dil === 'en' ? `Deadline passed on ${…}` : …, 'en' ? <p>In an emergency…</p> : …) Türkçe metin değildir; kütüphaneye alınmaz.
 */
export const ingilizceDal = (kaynak: string, i: number) => /'en'\s*\?\s*\(?\s*(<\w+[^<>]*)?$/.test(kaynak.slice(Math.max(0, i - 120), i));

/** jsx = false: yalnız şablon metinleri (K45: .ts dosyası ve sunucu kodu; tür parametresi "<T>" ve SQL "<>" JSX metni sanılmaz). */
export function cikar(kaynak: string, jsx = true): string[] {
  const l = new Set<string>();
  if (jsx) for (const x of kaynak.matchAll(/>([^<>{}\n]+)</g)) { const m = x[1]; if (metinMi(m!) && !ingilizceDal(kaynak, x.index + 1)) l.add(m!.replace(/\s+/g, ' ').trim()); }
  if (jsx) for (const [, , m] of kaynak.matchAll(/\b(placeholder|aria-label|title|baslik|m|adim|metin|dugme)="([^"]+)"/g)) if (metinMi(m!)) l.add(m!.trim()); // EKS-7: Sıradaki Adım kartının metin ve düğme yazısı da kütüphaneye girer
  for (const x of kaynak.matchAll(/`([^`]*\$\{[^`]*)`/g)) { const m = x[1]; if (ingilizceDal(kaynak, x.index)) continue; const k = kalip(m!); if (metinMi(k.replace(/\{\}/g, '')) && metinMi(k) && /\s/.test(k) && !/[\\/]/.test(k)) l.add(k); }
  return [...l];
}

/**
 * ÇEV-K44-Ö1 A (K45, karar 130 tamamlayıcısı): cikar() yalnız JSX metnini, birkaç nitelik değerini ve şablon metni görür. Bileşene parametre ya da nesne
 * alanı olarak verilen metin ('Yeni Talep veya Hasar Bildir', DestekBolumu yardim="…") ve sunucunun hazır cümleleri (durum adı, sonraki adım) görünmüyordu;
 * İngilizce ekranda Türkçe kalıyordu. Dış kullanıcı ana sayfalarının işlev gövdesindeki ve ana sayfa uç noktalarının işleyicisindeki bütün tırnaklı metinler de alınır.
 * Bölge çapa satırından başlar, aynı girintide yeni bir bildirim satırına kadar sürer (kapanan "}" ve ")" satırı bölgeye dahildir).
 */
export const ANA_SAYFA_BOLGELERI: { yer: 'web' | 'api'; dosya: string; capa: string }[] = [
  // Ana sayfa bileşenlerinin ortak kütüphanesi (Sizden beklenen, Sıradaki Diğer İşleriniz, izleyen tarafın durum cümleleri)
  { yer: 'web', dosya: 'DisAna.tsx', capa: '' },
  // ÇEV-K44-Ö3 A (K45): dosya sayfasındaki Tamamlanacak Bilgiler paneli (grup adları, neden cümleleri, başlık, düğmeler) ve panele gelen malik cümleleri
  { yer: 'web', dosya: 'tamamlanacak.ts', capa: '' }, { yer: 'web', dosya: 'TamamlanacakBilgiler.tsx', capa: '' },
  { yer: 'api', dosya: 'yetkili_malik.ts', capa: 'export async function malikYonlendirmeleri(' },
  { yer: 'web', dosya: 'Portal.tsx', capa: 'export function YatSahibiAna(' }, // yat sahibi, temsilci, kurumsal müşteri
  { yer: 'web', dosya: 'Ticari.tsx', capa: 'const firmaIeDurumu =' }, // K45 yürüyüşü: İşlerim durum rozeti ("Keşif Sürüyor")
  { yer: 'web', dosya: 'Ticari.tsx', capa: 'export function firmaBekleyenCumlesi(' }, { yer: 'web', dosya: 'Ticari.tsx', capa: 'export function FirmaAna(' }, // çözüm ortağı (firma)
  { yer: 'web', dosya: 'Ticari.tsx', capa: 'export function SigortaAna(' }, { yer: 'web', dosya: 'Ticari.tsx', capa: 'export function MuhasebeAna(' },
  { yer: 'web', dosya: 'Eksper.tsx', capa: 'export function EksperAna(' }, { yer: 'web', dosya: 'Portallar.tsx', capa: 'export function TesisAna(' },
  { yer: 'web', dosya: 'Portallar.tsx', capa: 'export function TedarikciAna(' }, { yer: 'web', dosya: 'Broker.tsx', capa: 'export function BrokerAna(' },
  // Sunucunun ana sayfaya yazdığı cümleler: yat sahibi durum adı ve sonraki adım, çözüm ortağı, sigorta, eksper, tesis, tedarikçi, acente ve muhasebe uçları
  { yer: 'api', dosya: 'portal.ts', capa: 'export function musteriDurumu(' }, { yer: 'api', dosya: 'portal.ts', capa: 'const kart = async' }, { yer: 'api', dosya: 'portal.ts', capa: "s.get('/portal/ana'" },
  { yer: 'api', dosya: 'firma.ts', capa: "s.get('/firma-portal/ana'" }, { yer: 'api', dosya: 'firma.ts', capa: "s.get('/firma-portal/bekleyenler'" },
  { yer: 'api', dosya: 'acil.ts', capa: "s.get('/firma-portal/acil-cagrilar'" }, { yer: 'api', dosya: 'sigorta.ts', capa: "s.get('/sigorta/ana'" },
  { yer: 'api', dosya: 'eksper.ts', capa: "s.get('/eksper/ana'" }, { yer: 'api', dosya: 'portallar.ts', capa: "s.get('/tesis-portal/ana'" },
  { yer: 'api', dosya: 'portallar.ts', capa: "s.get('/tedarikci-portal/ana'" }, { yer: 'api', dosya: 'broker.ts', capa: "s.get('/broker/ana'" },
  { yer: 'api', dosya: 'ticari.ts', capa: "s.get('/muhasebe/proformalar'" },
];

/** Çapadan başlayan bölge (boş çapa: dosyanın tamamı). Çapa bulunamazsa hata verir; ana sayfa yeniden adlandırılırsa tarama sessizce boşalmaz. */
export function bolge(kaynak: string, capa: string): string {
  if (!capa) return kaynak;
  const i = kaynak.indexOf(capa); if (i < 0) throw new Error(`Ana sayfa bölgesi bulunamadı: ${capa}`);
  const bas = kaynak.lastIndexOf('\n', i) + 1; const satirlar = kaynak.slice(bas).split('\n'); const girinti = /^ */.exec(satirlar[0]!)![0].length;
  const l = [satirlar[0]!];
  for (const s of satirlar.slice(1)) {
    const g = /^ */.exec(s)![0].length;
    if (s.trim() && g <= girinti && !/^[})\]]/.test(s.trim())) break;
    l.push(s);
  }
  return l.join('\n');
}

/** Kayıt, iz ve kod alanlarının değeri ekranda görünmez (izYaz eylem adı, nesne türü, kanal); bölge taramasında alınmaz. */
const GORUNMEZ_ALAN = /\b(eylem|nesneTuru|sonuc|kanal|adres|className|key|kod|ony_kod|bag_turu|bagTuru|durum_kodu|liste|anahtar|sinif|renk)\s*[:=]\s*$/;

/** Bölgedeki tırnaklı metinler (tek ve çift tırnak; satır aşmaz). Yorum ve şablon metni atlanır; şablondaki ${…} içi yeniden taranır. */
export function tirnakliMetinler(kaynak: string, sablonlar?: string[]): string[] {
  const l: string[] = []; let i = 0; const n = kaynak.length;
  const tara = (bitis: string | null) => {
    while (i < n) {
      const c = kaynak[i]!; const s = kaynak[i + 1];
      if (bitis && c === bitis) { i++; return; }
      if (c === '/' && s === '/') { const j = kaynak.indexOf('\n', i); i = j < 0 ? n : j; continue; }
      if (c === '/' && s === '*') { const j = kaynak.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; continue; }
      if (c === '{' && bitis === '}') { i++; tara('}'); continue; }
      // K45 (ÇEV-K44-Ö3): şablon metni de sırasıyla okunur (sablonlar verilirse ${…} yerine {} ile). Düzenli ifadeyle eşleme, değişkensiz SQL şablonundan sonra
      // ters tırnakları yanlış eşliyordu (yetkili_malik.ts "Yat belgesindeki malik ({}) …" cümlesi bu yüzden alınmıyordu).
      if (c === '`') {
        const bas = i; let m = ''; i++;
        while (i < n && kaynak[i] !== '`') { if (kaynak[i] === '\\') { m += kaynak[i + 1]; i += 2; } else if (kaynak[i] === '$' && kaynak[i + 1] === '{') { i += 2; tara('}'); m += '{}'; } else m += kaynak[i++]; }
        i++; if (sablonlar && m.includes('{}') && !ingilizceDal(kaynak, bas)) sablonlar.push(m);
        continue;
      }
      if (c === "'" || c === '"') {
        let j = i + 1; let m = '';
        while (j < n && kaynak[j] !== c && kaynak[j] !== '\n') { if (kaynak[j] === '\\') { m += kaynak[j + 1]; j += 2; } else m += kaynak[j++]; }
        // Karşılaştırma argümanı (x.startsWith('Yat belgesindeki')) tek başına ekranda görünmez.
        if (kaynak[j] === c) { const once = kaynak.slice(Math.max(0, i - 40), i); if (!GORUNMEZ_ALAN.test(once) && !ingilizceDal(kaynak, i) && !/\.(startsWith|endsWith|includes)\(\s*$/.test(once)) l.push(m); i = j + 1; } else i++;
        continue;
      }
      i++;
    }
  };
  tara(null);
  return l;
}

/** Ekran metni sayılan tırnaklı değer: metinMi ve harfle başlayan okunur metin; CSS sınıfı, tek küçük kelime (kod değeri), SQL ve yol alınmaz. */
export function gorunurMetinMi(s: string): boolean {
  const t = s.replace(/\s+/g, ' ').trim();
  if (!metinMi(t) || !/^[\p{L}0-9(]/u.test(t)) return false;
  if (/^\p{Ll}+$/u.test(t) || /^[a-z0-9_:-]+( [a-z0-9_-]+)*$/.test(t) || /^[a-z]+[A-Z]\w*$/.test(t) || /^[a-z]{2}-[A-Z]{2}$/.test(t)) return false; // kod değeri, CSS sınıfı, öğe kimliği, tanımlayıcı, yerel ayar
  if (/\b(SELECT|FROM|WHERE|INSERT|UPDATE|JOIN)\b|^[\w-]+\/[\w-]+$|^(tr|en)-[A-Z]{2}$|^Europe\//.test(t)) return false;
  return true;
}

/**
 * K45: ifadeye bitişik JSX metni ("Tamamlanan Dosyalarım ({n})", "Garanti: {x}") ekranda ayrı metin düğümüdür; cikar() yalnız iki etiket arasındaki metni
 * gördüğünden bunlar kütüphaneye girmiyordu. Ana sayfa bölgelerinde ifadeden önceki ve sonraki metin de alınır.
 */
export function ifadeKomsusuMetinler(kaynak: string): string[] {
  const l = new Set<string>();
  for (const x of kaynak.matchAll(/>([^<>{}\n]+)\{|\}([^<>{}\n]+)</g)) { const m = (x[1] ?? x[2])!.replace(/\s+/g, ' ').trim(); if (metinMi(m) && /\p{L}{3}/u.test(m) && !ingilizceDal(kaynak, x.index)) l.add(m); }
  return [...l];
}

/** Bütün ana sayfa bölgelerinin ekran metinleri (tırnaklı değer ve değişkenli şablon). */
export function anaSayfaMetinleri(): string[] {
  const l = new Set<string>();
  for (const b of ANA_SAYFA_BOLGELERI) {
    const kaynak = readFileSync(join(KOK, 'uygulamalar', b.yer, 'src', b.dosya), 'utf8'); const k = bolge(kaynak, b.capa);
    const sablonlar: string[] = [];
    for (const m of tirnakliMetinler(k, sablonlar)) if (gorunurMetinMi(m)) l.add(m.replace(/\s+/g, ' ').trim());
    if (b.yer === 'web') for (const m of ifadeKomsusuMetinler(k)) l.add(m);
    // Sunucu bölgesinde değişkenli şablonlar (web bölgesinin JSX ve şablon metinleri dosya taramasında zaten alınır); cikar() ile aynı süzgeç
    if (b.yer === 'api') for (const s of sablonlar) { const x = s.replace(/\s+/g, ' ').trim(); if (metinMi(x.replace(/\{\}/g, '…')) /* "malik ({})" boş parantez kod sanılmaz */ && metinMi(x) && /\s/.test(x) && !/[\\/]/.test(x)) l.add(x); }
  }
  return [...l];
}

/** ÇEV-K44-Ö3 A (K45): çıkarıcı web/src altındaki .ts dosyalarını da okur (ör. tamamlanacak.ts); .ts dosyasında yalnız şablon metinleri alınır (tür parametresi JSX sanılmaz). */
export const webKaynaklari = () => readdirSync(WEB).filter((x) => x.endsWith('.tsx') || (x.endsWith('.ts') && !x.endsWith('.d.ts'))).sort();

/** Kütüphanede bulunması gereken bütün ekran metinleri (çıkarıcı ve çeviri testi aynı listeyi kullanır). */
export const tumEkranMetinleri = () => [...new Set([...webKaynaklari().flatMap((f) => cikar(readFileSync(join(WEB, f), 'utf8'), f.endsWith('.tsx'))), ...anaSayfaMetinleri()])];

if (dogrudanCalisiyor(import.meta.url)) {
  const satirlar = readFileSync(TSV, 'utf8').split(/\r?\n/).filter(Boolean);
  const var_ = new Set(satirlar.slice(1).map((s) => s.split('\t')[0]));
  // K32: kod kırıntıları (CSS sınıfı, ifade parçası) ayrı listede "kod, çevrilmez" olarak tutulur; yeni metin sayılmaz.
  const kodYol = join(KOK, 'veri', 'sablon', 'arayuz_kod_kirintilari.tsv');
  if (existsSync(kodYol)) for (const s of readFileSync(kodYol, 'utf8').split(/\r?\n/)) if (s && !s.startsWith('#') && s !== 'TR') var_.add(s);
  const yeni = new Set<string>();
  for (const m of tumEkranMetinleri()) if (!var_.has(m)) yeni.add(m); // K45: .ts dosyaları ve ana sayfa bölgeleri dahil
  console.log(`Kütüphanede ${var_.size} metin; eklenecek ${yeni.size} metin.`);
  if (process.argv.includes('--yaz')) writeFileSync(TSV, [...satirlar, ...[...yeni].sort((a, b) => a.localeCompare(b, 'tr')).map((m) => `${m}\t\t`)].join('\n') + '\n');
}

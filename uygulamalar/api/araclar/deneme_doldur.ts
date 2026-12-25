import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import pg from 'pg';
import { ortamOku } from '../src/ayarlar.js';

/**
 * CEO 15.12.2026: deneme ortamında ekran incelemesi için boş tablo ve kutu kalmaz. Boş tablolara şemadan okunan kurallarla (izinli değer listesi,
 * yabancı anahtar, zorunluluk, biçim deseni, dolu dizi, farklı kişi, tarih sırası, sayı aralığı) açıkça "Deneme" etiketli örnek kayıtlar eklenir.
 * Yalnız deneme veritabanında çalışır; üretimde reddeder. Kullanıcıya bağlanan kayıtlar deneme hesaplarına dağıtılır.
 * Eklenen kayıtların birincil anahtarları geri alma için dosyaya yazılır.
 * Kullanım: npx tsx araclar/deneme_doldur.ts --deneme [--adet 3] [--kayit <dosya.json>]
 */
const e = ortamOku();
if (!process.argv.includes('--deneme') || e.YATONET_ORTAM === 'uretim' || process.env.YATONET_ORTAM === 'uretim') { console.error('Yalnız deneme ortamında --deneme ile çalışır.'); process.exit(1); }
// DNT-105: ortam değişkenine ek güvence — veritabanında deneme hesapları yoksa (üretim) çalışmaz; aşağıda bağlantıdan sonra denetlenir.
const ADET = Number(process.argv[process.argv.indexOf('--adet') + 1]) || 3;
const KAYIT = process.argv.includes('--kayit') ? process.argv[process.argv.indexOf('--kayit') + 1]! : 'deneme_doldur_kayit.json';
const HARIC = new Set(['sema_gocu', 'denetim_izi', 'denetim_izi_ayiklama', 'goruntuleme_izi', 'kayit_izi', 'istek_olcumu', 'oturum', 'sms_kodu', 'goc_degisiklik']);
/**
 * Sistemin davranışını veya hesabını belirleyen tanım, kural, kur, oran, tarife, eşik, hedef, bant ve şablon tablolarına deneme değeri YAZILMAZ
 * (CEO 15.12.2026: piyasa kurunda anlamsız değer görüldü). Bunlar yetkili rolün ekranından gerçek kaynaktan girilir.
 */
const TANIM_DESENI = /(kur|faiz|oran|esigi|esik|kural|parametre|tarife|ucret|fiyat|limit|hedef|katsayi|bandi|bant|sablon|alarm|takvim|tatil|tanimi?$|ayar|matris|plan$)/;

type Kol = { k: string; tip: string; bos: boolean; vars: boolean; dizi: boolean };
const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: process.env.DENEME_VT ?? 'yatonet360' });
await c.connect();
const tablolar = (await c.query(`SELECT c.relname::text t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1`)).rows.map((r) => r.t as string);
const kolonlar = async (t: string): Promise<Kol[]> => (await c.query(`SELECT a.attname::text k, format_type(a.atttypid, a.atttypmod) tip, NOT a.attnotnull bos, a.atthasdef vars, format_type(a.atttypid, a.atttypmod) LIKE '%[]' dizi
  FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = '' ORDER BY a.attnum`, [t])).rows;
const fkler = async (t: string) => new Map((await c.query(`SELECT a.attname::text k, k.confrelid::regclass::text hedef, fa.attname::text hk FROM pg_constraint k JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
  JOIN pg_attribute fa ON fa.attrelid = k.confrelid AND fa.attnum = k.confkey[1] WHERE k.conrelid = $1::regclass AND k.contype = 'f' AND array_length(k.conkey, 1) = 1`, [t])).rows.map((r) => [r.k as string, { hedef: r.hedef as string, hk: r.hk as string }]));
type Kural = { liste: Map<string, string[]>; desen: Map<string, string>; doluDizi: Set<string>; farkli: [string, string][]; sonra: [string, string][]; aralik: Map<string, [number, number]> };
async function kurallar(t: string): Promise<Kural> {
  const K: Kural = { liste: new Map(), desen: new Map(), doluDizi: new Set(), farkli: [], sonra: [], aralik: new Map() };
  for (const { d } of (await c.query(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'c'`, [t])).rows as { d: string }[]) {
    for (const x of d.matchAll(/\(?\(?(\w+)\)?(?:::text)?\s*(?:=\s*ANY\s*\(\(?ARRAY\[([^\]]+)\]|IN\s*\(([^)]+)\)|<@\s*ARRAY\[([^\]]+)\])/g)) {
      const l = [...(x[2] ?? x[3] ?? x[4] ?? '').matchAll(/'((?:[^']|'')*)'/g)].map((y) => y[1]!.replace(/''/g, "'"));
      if (l.length && !K.liste.has(x[1]!)) K.liste.set(x[1]!, l);
    }
    for (const x of d.matchAll(/\((\w+) = '((?:[^']|'')*)'::text\)/g)) if (!K.liste.has(x[1]!)) K.liste.set(x[1]!, [x[2]!.replace(/''/g, "'")]);
    for (const x of d.matchAll(/\((\w+) ~ '((?:[^']|'')*)'::text\)/g)) K.desen.set(x[1]!, x[2]!);
    for (const x of d.matchAll(/cardinality\((\w+)\) > 0/g)) K.doluDizi.add(x[1]!);
    for (const x of d.matchAll(/\((\w+) <> (\w+)\)/g)) K.farkli.push([x[1]!, x[2]!]);
    for (const x of d.matchAll(/\((\w+) > (\w+)\)/g)) K.sonra.push([x[1]!, x[2]!]);
    for (const x of d.matchAll(/\(\((\w+) >= ([\d.]+)\) AND \(\1 <= ([\d.]+)\)\)/g)) K.aralik.set(x[1]!, [Number(x[2]), Number(x[3])]);
  }
  return K;
}
/** Basit düzenli ifadeye (sabit karakter, [aralık]{n}, {n,}, {n,m}, +, *) uyan örnek; n benzersizlik için sayılara katılır. */
function desenOrnek(d: string, n: number): string | null {
  const s = d.replace(/^\^/, '').replace(/\$$/, ''); let o = ''; let i = 0; let sayac = n + 1;
  while (i < s.length) {
    let parca = ''; let sinif: string | null = null;
    if (s[i] === '[') { const j = s.indexOf(']', i); sinif = s.slice(i + 1, j); i = j + 1; }
    else if (s[i] === '\\') { parca = s[i + 1]!; i += 2; } else if ('()|.?'.includes(s[i]!)) return null; else { parca = s[i]!; i++; }
    let adet = 1; const q = /^\{(\d+)(?:,(\d*))?\}|^[+*]/.exec(s.slice(i));
    if (q) { i += q[0].length; adet = q[0] === '+' ? 1 : q[0] === '*' ? 0 : Number(q[1]); }
    if (sinif !== null) {
      const rakam = /0-9/.test(sinif); const harf = /a-[fz]/.test(sinif);
      if (rakam && !harf) { o += String(sayac).padStart(adet, '0').slice(-Math.max(adet, 1)); sayac = 0; }
      else o += (harf && sinif.includes('a-f') ? 'a' : harf ? 'd' : sinif[0]!).repeat(Math.max(adet, 1));
    } else o += parca.repeat(adet);
  }
  return o;
}
const deneme = (await c.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta LIKE '%@deneme.yatonet.local' AND kullanici_grubu = 'LGM İç Rolü' ORDER BY e_posta`)).rows.map((r) => r.kimlik as string);
if (!deneme.length) { console.error('Veritabanında deneme hesabı yok; bu bir deneme veritabanı değil. Çalışma durduruldu.'); await c.end(); process.exit(1); }
const ornekRef = async (hedef: string, hk: string, n: number, sira: number): Promise<unknown> => {
  if (hedef === 'kullanici_hesabi' && hk === 'kimlik' && deneme.length) return deneme[(n + sira * 3) % deneme.length];
  const r = (await c.query(`SELECT "${hk}" v FROM ${hedef} ORDER BY random() LIMIT 1`)).rows[0]; return r ? r.v : undefined;
};
const BASLIK = (t: string) => t.split('_').map((w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1)).join(' ');
const ileri = (k: string) => /bitis|son|vade|gecerlilik|hedef|planlanan_bitis/.test(k);
function deger(t: string, k: Kol, n: number, K: Kural): unknown {
  const ad = k.k; const tip = k.tip;
  if (K.liste.has(ad) && !k.dizi) return K.liste.get(ad)![n % K.liste.get(ad)!.length];
  // CEO 18.12.2026: yıl-ay alanına (YYYY-AA) geçerli bir ay yazılır; desenden üretilen 0003-00 gibi değer ekranda anlamsızdı
  if (K.desen.get(ad) === '^[0-9]{4}-[0-9]{2}$') { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); }
  if (K.desen.has(ad)) { const v = desenOrnek(K.desen.get(ad)!, n); if (v !== null) return v; }
  if (k.dizi) return K.doluDizi.has(ad) || K.liste.has(ad) ? [K.liste.get(ad)?.[0] ?? `Deneme ${BASLIK(ad)}`] : [];
  if (/^(json|jsonb)$/.test(tip)) return /liste|kalem|satir|adim|cevap|dizi|ler$|lar$/.test(ad) ? '[]' : '{}';
  if (tip === 'boolean') return n % 2 === 0;
  if (tip === 'uuid') return null;
  if (tip === 'date') return new Date(Date.now() + (ileri(ad) ? 30 + n * 7 : (n - 1) * 7) * 86400_000).toISOString().slice(0, 10);
  if (tip.startsWith('timestamp')) return new Date(Date.now() + (ileri(ad) ? (30 + n) * 86400_000 : -(n + 1) * 26 * 3600_000)).toISOString();
  if (tip.startsWith('time')) return '10:00';
  if (tip === 'interval') return '1 day';
  if (tip === 'inet') return '10.0.0.' + (n + 1);
  if (tip === 'bytea') return Buffer.from('deneme');
  const ar = K.aralik.get(ad); if (ar) return Math.round((ar[0] + (ar[1] - ar[0]) * (0.25 + 0.25 * (n % 3))) * 100) / 100;
  if (/^(integer|bigint|smallint)/.test(tip)) return /yil$/.test(ad) ? 2026 : /ay$/.test(ad) ? 11 : /sira|seviye|adim|surum/.test(ad) ? n + 1 : (n + 1) * 3;
  const pr = /^numeric\((\d+),(\d+)\)/.exec(tip); const ust = pr ? 10 ** (Number(pr[1]) - Number(pr[2])) - 1 : Infinity;
  if (/^(numeric|real|double)/.test(tip)) return Math.min(ust, /enlem/.test(ad) ? 36.8 + n * 0.1 : /boylam/.test(ad) ? 28.2 + n * 0.1 : /oran|katsayi|yuzde|puan/.test(ad) ? Math.min(ust, 1 + 0.1 * n) : (n + 1) * 1250);
  if (/e_?posta/.test(ad)) return `deneme.${t}.${n + 1}@deneme.yatonet.local`;
  if (/telefon|gsm/.test(ad)) return `+90 555 000 00 ${String(n + 10)}`;
  if (/iban/.test(ad)) return 'TR000000000000000000000000';
  if (/(^|_)ay$/.test(ad)) return `2026-${String(9 + n).padStart(2, '0')}`;
  if (/donem$|^donem/.test(ad)) return `2026-${String(9 + n).padStart(2, '0')}`;
  // EKSD-25 (CEO 22.12.2026): numara alanı okunur numara biçiminde (Deneme · yıl · sıra); tablo adı parçası (DNM-OLAY_KAY-1 gibi sistem kodu) ekrana çıkmaz.
  if (/(_no|^no)$/.test(ad)) return `DNM-2026-${String(n + 1).padStart(4, '0')}`;
  if (/kod$/.test(ad)) return `DNM-${t.slice(0, 8).toUpperCase()}-${n + 1}`;
  if (/(ad|adi|baslik|konu|unvan|ad_soyad)$/.test(ad)) return `Deneme ${BASLIK(t)} ${n + 1}`;
  // NM-1 (CEO 25.12.2026): iş türü alanına serbest örnek metin değil gerçek bir onay işi türü yazılır.
  if (/kart_turu$/.test(ad)) return ['Fiyat Teklifi', 'İş Emri', 'Firma Ödeme Talimatı', 'İndirim Talebi'][n % 4];
  if (/il$/.test(ad)) return ['Muğla', 'Antalya', 'İstanbul'][n % 3];
  if (/ilce$/.test(ad)) return ['Bodrum', 'Kaş', 'Tuzla'][n % 3];
  return `Deneme kaydı: ekran incelemesi için örnek metin.`;
}

const eklenen: { tablo: string; anahtar: Record<string, unknown> }[] = [];
const pkler = async (t: string) => (await c.query(`SELECT a.attname::text k FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey) WHERE i.indrelid = $1::regclass AND i.indisprimary`, [t])).rows.map((r) => r.k as string);
let bos = [] as string[];
for (const t of tablolar) if (!HARIC.has(t) && !TANIM_DESENI.test(t) && !(await c.query(`SELECT EXISTS (SELECT 1 FROM "${t}") v`)).rows[0].v) bos.push(t);
console.log(`Boş tablo: ${bos.length}`);
const hatalar = new Map<string, string>();
for (let tur = 1; tur <= 6 && bos.length; tur++) {
  const kalan: string[] = [];
  for (const t of bos) {
    const kol = await kolonlar(t); const fk = await fkler(t); const K = await kurallar(t); const pk = await pkler(t);
    let basarili = 0;
    for (let n = 0; n < ADET; n++) {
      // 0: tüm alanlar; 1: boş bırakılabilen düz alanlar boş; 2: ayrıca ilki dışındaki boş bırakılabilen bağlar boş
      for (const kip of [0, 1, 2]) {
        const deg = new Map<string, unknown>(); let eksikRef = false; let bagSira = 0; let bosBag = 0;
        for (const k of kol) {
          const f = fk.get(k.k);
          if (f) {
            if (kip === 2 && k.bos && bosBag++ > 0) continue;
            const v = await ornekRef(f.hedef, f.hk, n, bagSira++); if (v === undefined) { if (k.bos) continue; eksikRef = true; break; } deg.set(k.k, v); continue;
          }
          if (k.vars && (k.tip === 'uuid' || /^(kimlik|olusturma_zamani|guncelleme_zamani|surum)$/.test(k.k)) && !K.desen.has(k.k)) continue;
          if (kip >= 1 && k.bos && !K.liste.has(k.k) && !K.doluDizi.has(k.k)) continue;
          let v = deger(t, k, n, K);
          if (v === null && k.tip === 'uuid' && !k.bos && !k.vars) v = (await c.query(`SELECT kimlik FROM dosya ORDER BY random() LIMIT 1`)).rows[0]?.kimlik ?? randomUUID(); // bağ kısıtı olmayan zorunlu referans
          if (v === null) continue;
          deg.set(k.k, v);
        }
        if (eksikRef) { hatalar.set(t, 'bağlı tablo boş'); break; }
        for (const [a, b] of K.farkli) if (deg.has(a) && deg.has(b) && deg.get(a) === deg.get(b)) { const alt = deneme.find((x) => x !== deg.get(b)); if (alt) deg.set(a, alt); }
        const al = [...deg.keys()];
        try {
          const r = (await c.query(`INSERT INTO "${t}" (${al.map((x) => `"${x}"`).join(', ')}) VALUES (${al.map((_, i) => `$${i + 1}`).join(', ')})${pk.length ? ` RETURNING ${pk.map((x) => `"${x}"`).join(', ')}` : ''}`, al.map((x) => deg.get(x)))).rows[0];
          basarili++; eklenen.push({ tablo: t, anahtar: r ?? {} }); hatalar.delete(t); break;
        } catch (h) { hatalar.set(t, (h as Error).message.slice(0, 160)); }
      }
    }
    if (!basarili) kalan.push(t);
  }
  console.log(`Tur ${tur}: ${bos.length - kalan.length} tablo dolduruldu, ${kalan.length} kaldı`);
  if (kalan.length === bos.length) break; bos = kalan;
}
writeFileSync(KAYIT, JSON.stringify(eklenen, null, 1));
console.log(`Eklenen kayıt: ${eklenen.length}. Doldurulamayan: ${bos.length}`);
for (const t of bos) console.log(`  ${t}: ${hatalar.get(t) ?? ''}`);
await c.end();

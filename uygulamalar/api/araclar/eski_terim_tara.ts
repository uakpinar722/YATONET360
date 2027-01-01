// T10 (CEO 01.01.2027): değişikliklerin tüm modüllere yayılması. Eski ad ve eski akış terimleri bütün içerik kaynaklarında aranır:
// veri/sablon (ders, senaryo, deneme, ekran yardımı ve ilk kullanım turu, rol görev tanımları, bildirim ve form katalogları), veri/*.tsv katalogları,
// kilavuz/ (TR/EN kılavuz, hızlı başvuru kartları), ekranda görünen web metinleri (? talimatları dahil) ve veritabanındaki etkin metinler.
// Arşivdeki kayıt sayılmaz: JSON girdisinde "arsiv" alanı (tarih, yerine geçen, gerekçe) olan kayıt ve arayüz metin kütüphanesinde ekranda artık
// kullanılmayan satır. Pasif ama arşivlenmemiş kayıt sayılır (arşive alınması gerekir).
// Kullanım: npx tsx araclar/eski_terim_tara.ts [--ayrinti]      (dosya kaynakları)
//           npx tsx araclar/eski_terim_tara.ts --sql             (veritabanı için salt okunur SELECT yazar; sonucu terim başına sayıdır)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cikar } from './arayuz_metni_cikar.js';
import { dogrudanCalisiyor } from './dogrudan.js';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Eski terimler: ad, düzenli ifade ve (varsa) aynı cümlede aranacak bağlam. */
export const ESKI_TERIMLER: { ad: string; ra: RegExp; baglam?: RegExp; yeni: string }[] = [
  { ad: 'Onayınızı Bekleyenler', ra: /Onayınızı Bekleyenler/, yeni: 'Sıradaki İşlerim (SDE-1)' },
  { ad: 'İşleminizi Bekleyenler', ra: /İşleminizi Bekleyenler/, yeni: 'Sıradaki İşlerim (SDE-1)' },
  { ad: 'İdari Talebim', ra: /İdari Talebim/, yeni: 'Kurumsal Hizmetler / İdari Hizmet Talepleri (SDE-4)' },
  { ad: 'Diğer Sayfalarım', ra: /Diğer Sayfalarım/, yeni: 'Kurumsal Hizmetler (SDE-4)' },
  { ad: 'Ödeme Listesi Oluştur', ra: /Ödeme Listesi Oluştur/, yeni: 'ödeme talimatı onayı listeyi kapsar (SDL-M3)' },
  { ad: 'Listeye Al', ra: /Listeye Al(?![a-zçğıöşü])/, yeni: 'ödeme talimatı onayı listeyi kapsar (SDL-M3)' },
  { ad: 'ortak onay (keşif paketi)', ra: /[Oo]rtak [Oo]nay/, baglam: /[Kk]eşif [Pp]aket|[Ss]urvey [Pp]ackage/, yeni: 'keşif paketinde yalnız Teknik Müdür onayı (SDL-K11)' },
  { ad: 'Dosya Ekibi Onayı', ra: /Dosya Ekibi Onayı/, yeni: 'OM dosyayı açarken ekibi atar (SDL-K17)' },
  { ad: 'Bedel Türü', ra: /Nitelik\/Bedel Türü|[Bb]edel [Tt]ürü/, yeni: 'Kalem Türü (karar 107)' },
  { ad: 'Saha Koordinatörünü Ata (Zorunlu)', ra: /Saha Koordinatörünü Ata \((?:Zorunlu|zorunlu)|Saha Koordinatörü(?:nün)? atanması zorunlu/i, yeni: 'atanmazsa görevi Dosya Sorumlusu yürütür (SK-1)' },
  { ad: 'Zorluk Katsayısı kartı', ra: /Zorluk Katsayısı (?:Girişi|kartı|Kartı)|zorluk katsayısını (?:girer|giriniz|girin|girmek)|zorluk katsayısı disiplini/i, yeni: 'zorluk katsayısını program yazar (ZK-1)' },
  { ad: 'Haftalık kalite kartı', ra: /[Hh]aftalık [Kk]alite/, yeni: 'aylık tek Kalite Kontrol Listesi (SDL-M9)' },
];

type Bulgu = { kaynak: string; yer: string; terim: string; metin: string };

/** Metni cümlelere böler; bağlamlı terim aynı cümlede bağlamla birlikte geçerse sayılır. */
export function terimBul(metin: string): string[] {
  const l: string[] = [];
  for (const t of ESKI_TERIMLER) {
    if (!t.ra.test(metin)) continue;
    if (!t.baglam) { l.push(t.ad); continue; }
    if (metin.split(/(?<=[.!?])\s+|\n/).some((c) => t.ra.test(c) && t.baglam!.test(c))) l.push(t.ad);
  }
  return l;
}

const json = (f: string) => JSON.parse(readFileSync(join(KOK, f), 'utf8'));
const arsivde = (x: unknown) => Boolean(x && typeof x === 'object' && (x as { arsiv?: unknown }).arsiv);
/** JSON kaydının bütün metin yaprakları (cümle bölmesi yaprak içinde yapılır). */
const yapraklar = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(yapraklar) : []);

export function dosyaTara(): Bulgu[] {
  const b: Bulgu[] = [];
  const ekle = (kaynak: string, yer: string, metin: string) => { for (const t of terimBul(metin)) b.push({ kaynak, yer, terim: t, metin: metin.replace(/\s+/g, ' ').slice(0, 160) }); };
  // Kayıt listeleri: arşivdeki kayıt atlanır.
  for (const f of ['akademi_dersleri', 'egitim_senaryolari']) for (const x of json(`veri/sablon/${f}.json`) as { kod: string }[]) if (!arsivde(x)) for (const m of yapraklar(x)) ekle(f, x.kod, m);
  for (const g of json('veri/sablon/deneme_senaryolari.json') as { kisiler: { senaryolar: { kod: string }[] }[] }[]) for (const k of g.kisiler) for (const s of k.senaryolar) if (!arsivde(s)) for (const m of yapraklar(s)) ekle('deneme_senaryolari', s.kod, m);
  for (const x of json('veri/sablon/ekran_yardim.json') as { ekran?: string; kod?: string }[]) if (!arsivde(x)) for (const m of yapraklar(x)) ekle('ekran_yardim', String(x.ekran ?? x.kod ?? ''), m);
  { // İngilizce karşılık sözlüğü Türkçe metinle anahtarlanır; Türkçe kaynakta artık geçmeyen anahtar ekranda kullanılmaz (etkin değildir).
    const tr = readFileSync(join(KOK, 'veri', 'sablon', 'ekran_yardim.json'), 'utf8'); const en = json('veri/sablon/ekran_yardim_en.json') as Record<string, string>;
    for (const [k, v] of Object.entries(en)) if (tr.includes(JSON.stringify(k).slice(1, -1))) ekle('ekran_yardim_en', k.slice(0, 40), `${k}\n${v}`); }
  { const g = json('veri/sablon/rol_gorev_tanimlari.json') as Record<string, unknown>; for (const [rol, v] of Object.entries(g)) for (const m of yapraklar(v)) ekle('rol_gorev_tanimlari', rol, m); }
  // gorev_turleri.json kodla aynı adlı kart türü kimlikleri listesidir (metin değildir); kartHedefleri.ts de aynı nedenle taranmaz.
  for (const m of yapraklar(json('veri/sablon/kurulum_rehberi.json'))) ekle('kurulum_rehberi', 'kurulum_rehberi', m);
  // Satır tabanlı kataloglar.
  for (const f of ['veri/sablon/bildirim_katalog.tsv', 'veri/sablon/onay_ekran_metinleri.tsv', 'veri/sablon/periyodik_isler.tsv', 'veri/sablon/matbu_M1_M10.tsv', 'veri/form_katalogu.tsv', 'veri/islem_katalogu.tsv', 'veri/uyum_kurallari.tsv', 'veri/deger_listeleri.tsv'])
    readFileSync(join(KOK, f), 'utf8').split(/\r?\n/).forEach((s, i) => { if (!/\tArşiv\t|\tArşiv$/.test(s)) ekle(f, `satır ${i + 1}`, s); });
  // Kılavuzlar ve hızlı başvuru kartları.
  for (const f of readdirSync(join(KOK, 'kilavuz')).filter((x) => /^(KULLANICI_KILAVUZU_(TR|EN)|HIZLI_BASVURU_KARTLARI_TR)\.md$/.test(x)))
    readFileSync(join(KOK, 'kilavuz', f), 'utf8').split(/\r?\n/).forEach((s, i) => ekle(`kilavuz/${f}`, `satır ${i + 1}`, s));
  // Ekranda görünen web metinleri (? talimatları, düğme ve etiketler); arayüz metin kütüphanesinde yalnız ekranda kullanılan satırlar etkindir.
  const web = join(KOK, 'uygulamalar', 'web', 'src'); const etkin = new Set<string>();
  for (const f of readdirSync(web).filter((x) => /\.tsx?$/.test(x) && x !== 'kartHedefleri.ts')) {
    const k = readFileSync(join(web, f), 'utf8'); for (const m of cikar(k)) etkin.add(m);
    // Yorumlar dışındaki bütün kod (dizgi, JSX, talimat sözlüğü): yorum satırı ve blok yorum çıkarılır; satır satır aranır.
    k.replace(/\/\*[\s\S]*?\*\//g, (y) => y.replace(/[^\n]/g, ' ')).split(/\r?\n/).forEach((s, i) => ekle('web ekran metni', `${f}:${i + 1}`, s.replace(/(^|[^:'"`])\/\/.*$/, '$1')));
  }
  for (const s of readFileSync(join(KOK, 'veri', 'sablon', 'arayuz_metinleri.tsv'), 'utf8').split(/\r?\n/).slice(1)) { const tr = s.split('\t')[0] ?? ''; if (etkin.has(tr)) ekle('arayuz_metinleri (etkin)', tr.slice(0, 40), s); }
  return b;
}

/** Veritabanındaki etkin metinler için salt okunur sorgu (terim başına kaynak ve sayı). */
export function vtSorgusu(arsivSutunu = true): string {
  const ak = arsivSutunu ? 'aktif OR arsiv_tarihi IS NULL' : 'true'; // 0728 öncesi veritabanında arşiv sütunu yoktur; pasif kayıt da sayılır
  const kaynaklar = [
    `SELECT 'akademi_ders' k, coalesce(ad,'') || ' ' || coalesce(icerik,'') m FROM akademi_ders WHERE ${ak}`,
    `SELECT 'egitim_senaryosu', ad || ' ' || ozet || ' ' || adimlar::text FROM egitim_senaryosu WHERE ${ak}`,
    `SELECT 'sablon_metni', coalesce(baslik,'') || ' ' || coalesce(metin,'') || ' ' || coalesce(dugme,'') FROM sablon_metni WHERE durum = 'Yürürlükte'`,
    `SELECT 'yardim_icerigi', coalesce(baslik,'') || ' ' || coalesce(metin,'') FROM yardim_icerigi WHERE durum = 'Aktif'`,
    `SELECT 'form_katalogu', concat_ws(' ', ad, sistem_karsiligi, ek2_notu) FROM form_katalogu WHERE durum = 'Yürürlükte'`,
    `SELECT 'gozden_gecirme_sorusu', soru FROM gozden_gecirme_sorusu WHERE aktif`,
  ];
  const pg = (r: RegExp) => r.source.replace(/\(\?<=[^)]*\)|\(\?![^)]*\)/g, '').replace(/\(\?:/g, '(');
  const terimler = ESKI_TERIMLER.map((t) => `('${t.ad.replace(/'/g, "''")}', '${pg(t.ra).replace(/'/g, "''")}', ${t.baglam ? `'${pg(t.baglam)}'` : 'NULL'}, ${t.ra.flags.includes('i')})`).join(', ');
  return `WITH m(k, m) AS (${kaynaklar.join(' UNION ALL ')}), t(ad, ra, bg, ci) AS (VALUES ${terimler}) SELECT t.ad terim, m.k kaynak, count(DISTINCT m.n)::int sayi FROM (SELECT k, m, row_number() OVER () n FROM m) m CROSS JOIN LATERAL regexp_split_to_table(m.m, '[.!?]"?\\s+|\\n|\\\\n|",\\s*"') c(c) JOIN t ON (CASE WHEN t.ci THEN c.c ~* t.ra ELSE c.c ~ t.ra END) AND (t.bg IS NULL OR c.c ~ t.bg) GROUP BY 1, 2 ORDER BY 1, 2`;
}

if (dogrudanCalisiyor(import.meta.url)) {
  if (process.argv.includes('--sql')) { console.log(vtSorgusu(!process.argv.includes('--arsivsiz'))); process.exit(0); }
  const b = dosyaTara(); const say = new Map<string, number>();
  for (const x of b) say.set(`${x.terim}\t${x.kaynak}`, (say.get(`${x.terim}\t${x.kaynak}`) ?? 0) + 1);
  console.log(`Toplam ${b.length} bulgu (arşiv hariç).`);
  for (const [k, n] of [...say].sort()) console.log(`${n}\t${k}`);
  if (process.argv.includes('--ayrinti')) for (const x of b) console.log(`${x.kaynak}\t${x.yer}\t${x.terim}\t${x.metin}`);
}

// YG-628: kullanıcı kılavuzu ve rol bazlı hızlı başvuru kartları onaylı ana ekranların sekme listesinden üretilir (veri/sablon/ekran_yardim.json; metinler aynen).
// Türkçe kılavuz tamdır. İngilizce kılavuz, metnin onaylı İngilizce karşılığı varsa (veri/sablon/ekran_yardim_en.json) üretilir; karşılığı olmayan metinler listelenir.
// Kullanım: npm run kilavuz   (çıktı: ../../kilavuz/)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EkranYardimi } from '../src/yardim.js';
import { lgmMenusu } from '../../web/src/menuKurgusu.js';
import { IZINLER, kademeBul } from './kurulum.js';
import { dogrudanCalisiyor } from './dogrudan.js';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ekranlar = JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'ekran_yardim.json'), 'utf8')) as EkranYardimi[];
const enYol = join(KOK, 'veri', 'sablon', 'ekran_yardim_en.json');
const en: Record<string, string> = existsSync(enYol) ? JSON.parse(readFileSync(enYol, 'utf8')) : {};
// V-1308: yardım çevirisi olmayan metin, hukuki işaretli olmayan arayüz metni karşılığıyla doldurulur.
for (const l of readFileSync(join(KOK, 'veri', 'sablon', 'arayuz_metinleri.tsv'), 'utf8').split(/\r?\n/).slice(1)) { const [tr, e, h] = l.split('\t'); if (tr && e && h !== 'E' && !(tr in en)) en[tr] = e; }
const CIKTI = join(KOK, 'kilavuz'); mkdirSync(CIKTI, { recursive: true });

const dugme = (d: string | { g: string; d: string }) => (typeof d === 'string' ? d : `${d.g} → ${d.d}`);

/** Kılavuz: her ana ekran için sekmeler (ne işe yarar), düğmeler (basınca ne olur) ve ilk kullanım turu. */
export function kilavuzUret(dil: 'tr' | 'en'): { metin: string; eksik: string[] } {
  const eksik: string[] = [];
  const c = (t: string) => { if (dil === 'tr') return t; const k = en[t]; if (!k) eksik.push(t); return k ?? `[${t}]`; };
  const s: string[] = [dil === 'tr' ? '# YATONET 360 Kullanıcı Kılavuzu' : '# YATONET 360 User Guide', ''];
  // EKS-11: LGM rollerinin sol menüsü ve Kurumsal Hizmetler (SDE-4; eski İdari Talebim) altındaki sayfaları koddan (menuKurgusu.ts) üretilir.
  s.push(`## ${c('Rollere Göre Menüler')}`, '', c('Sol menüde yalnız rolün asıl işi vardır; erişiminiz olan diğer sayfalar üst çubuktaki Kurumsal Hizmetler sayfasının Görev Alanı Sayfaları kutusundadır. Birden çok rolünüz, ikiz göreviniz veya vekâletiniz varsa menü bu rollerin birleşimidir.'), '');
  for (const r of IC_ROLLER) {
    const m = rolMenusu(r);
    s.push(`### ${c(r)}`, '', `- **${c('Sol Menü')}**: ${m.ana.map(c).join(' · ')}`, `- **${c('Kurumsal Hizmetler · Görev Alanı Sayfaları')}**: ${m.idari.map(c).join(' · ')}`, '');
  }
  for (const e of ekranlar) {
    s.push(`## ${e.ekran} ${c(e.ad)}`, '', `${dil === 'tr' ? 'Roller' : 'Roles'}: ${e.roller.map(c).join(', ')}`, '');
    for (const x of e.sekmeler) s.push(`### ${c(x.ad)}`, '', c(x.aciklama), '');
    const d = Object.entries(e.dugmeler);
    if (d.length) { s.push(`### ${dil === 'tr' ? 'Düğmeler' : 'Buttons'}`, ''); for (const [ad, ne] of d) s.push(`- **${c(ad.replace(/^[^|]+\|/, ''))}**: ${c(dugme(ne))}`); s.push(''); }
    if (e.tur.length) { s.push(`### ${dil === 'tr' ? 'İlk Kullanım' : 'First Use'}`, ''); e.tur.forEach((t, i) => s.push(`${i + 1}. **${c(t.baslik)}**: ${c(t.metin)}`)); s.push(''); }
  }
  return { metin: s.join('\n'), eksik: [...new Set(eksik)] };
}
/** LGM iç rolleri (veri/roller.tsv, R01 22 rol). */
export const IC_ROLLER = readFileSync(join(KOK, 'veri', 'roller.tsv'), 'utf8').split(/\r?\n/).map((l) => l.split('\t')[0]!.trim()).filter(Boolean);
/**
 * EKS-11 (CEO 19.12.2026): rolün menüsü koddan türetilir (web menuKurgusu.ts lgmMenusu); izinler başlangıç yetki matrisinden (kurulum.ts IZINLER),
 * kademe kurulumdaki kademe kuralından. Sunucudaki gerçek izinlerle aynı olduğu eks11_tutarlilik testinde denetlenir.
 */
export function rolMenusu(rol: string): { ana: string[]; idari: string[] } {
  const m = lgmMenusu({ roller: [{ rol_adi: rol, kademe: kademeBul(rol), atama_turu: 'Asıl' }], izinler: IZINLER.filter(([r]) => r === rol).map(([, i]) => i) });
  // Sol menüde Bugün başta, diğerleri harf sırasıyla (Panel.tsx, CEO 11.12.2026); İdari Talebim altındaki sıra lgmMenusu'nundur.
  const ana = [...m.ana].sort((x, z) => (x.s === 'ana' ? -1 : z.s === 'ana' ? 1 : x.ad.localeCompare(z.ad, 'tr')));
  return { ana: ana.map((x) => x.ad), idari: m.idari.map((x) => x.ad) };
}
/** Hızlı başvuru kartı: rol başına menü (LGM rolleri) ve rolün ekranlarındaki sekmeler tek satırda. */
export function hizliKartlar(): string {
  const roller = [...new Set([...IC_ROLLER, ...ekranlar.flatMap((e) => e.roller)])].sort((a, b) => a.localeCompare(b, 'tr'));
  const s = ['# YATONET 360 Hızlı Başvuru Kartları', ''];
  for (const r of roller) {
    s.push(`## ${r}`, '');
    if (IC_ROLLER.includes(r)) {
      const m = rolMenusu(r);
      s.push(`- **Sol Menü**: ${m.ana.join(' · ')}`, `- **Kurumsal Hizmetler · Görev Alanı Sayfaları**: ${m.idari.join(' · ')}`);
    }
    for (const e of ekranlar.filter((x) => x.roller.includes(r))) s.push(`- **${e.ekran} ${e.ad}**: ${e.sekmeler.map((x) => x.ad).join(' · ')}`);
    s.push('');
  }
  return s.join('\n');
}

if (dogrudanCalisiyor(import.meta.url)) {
  writeFileSync(join(CIKTI, 'KULLANICI_KILAVUZU_TR.md'), kilavuzUret('tr').metin);
  writeFileSync(join(CIKTI, 'HIZLI_BASVURU_KARTLARI_TR.md'), hizliKartlar());
  const e = kilavuzUret('en'); // İngilizce kılavuz yalnız tüm metinlerin onaylı karşılığı varsa yazılır; eksikler listelenir
  if (!e.eksik.length) writeFileSync(join(CIKTI, 'KULLANICI_KILAVUZU_EN.md'), e.metin);
  writeFileSync(join(CIKTI, 'INGILIZCE_KARSILIK_BEKLEYEN.txt'), e.eksik.length ? `${e.eksik.join('\n')}\n` : 'İngilizce karşılığı bekleyen metin yoktur.\n');
  console.log(`Kılavuz üretildi: ${ekranlar.length} ekran. İngilizce karşılığı bekleyen metin: ${e.eksik.length}.`);
}

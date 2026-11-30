import type { Pool, PoolClient } from 'pg';
import type { Bolum } from './pdf.js';

type Db = Pool | PoolClient;
const G = 400; const Y = 130;
/** Genel tekne altlığı (ölçeksiz); web HasarBolgesi.tsx ile aynı çizgiler. Çizim noktaları 0–100 yüzde koordinatıdır. */
const ALTLIK: Record<string, string> = {
  Profil: 'M 20 55 L 360 55 L 385 40 L 380 70 Q 300 105 120 100 L 30 90 Z',
  Plan: 'M 20 40 L 300 30 Q 385 45 390 65 Q 385 85 300 100 L 20 90 Z',
};
const kac = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
type Satir = { bolge_kodu: string; gorunus: string[]; cizim_isaret: { n?: [number, number][] } | null; referans_hat: string; boyuna_konum_m: string; enine_konum_cm: string | null; alan_miktar: string | null; birim: string | null; incelenmedi: boolean; surum: number };

/** Tipe göre altlık eki: yelkenli tiplerde profilde direk, katamaranda planda iki gövde. */
const ek = (tur: string | null, g: string) => /yelkenli|gulet/i.test(tur ?? '') && g === 'Profil' ? '<line x1="170" y1="55" x2="170" y2="2" stroke="#162442" stroke-width="1.5"/>'
  : /katamaran/i.test(tur ?? '') && g === 'Plan' ? '<path d="M 20 40 L 300 40 L 380 50 L 300 58 L 20 58 Z M 20 72 L 300 72 L 380 80 L 300 90 L 20 90 Z" fill="none" stroke="#162442" stroke-width="1"/>' : '';
/** Tam boya göre ölçek: altlığın kıçtan (x=20) başa (x=390) uzunluğu tam boydur; 1 m (30 m üstünde 5 m) aralıklı çizgi. */
function olcek(boy: number | null, en: boolean): string {
  if (!boy || !(boy > 0)) return `<text x="20" y="${Y + 12}" font-size="9" font-family="sans-serif" fill="#6B6B6B">${en ? 'Length unknown — not to scale' : 'Boy bilinmiyor — ölçeksiz'}</text>`;
  const adim = boy > 30 ? 5 : 1; const px = (m: number) => 20 + (m / boy) * 370; let s = `<line x1="20" y1="${Y + 4}" x2="390" y2="${Y + 4}" stroke="#262626" stroke-width="1"/>`;
  for (let m = 0; m <= boy + 1e-9; m += adim) s += `<line x1="${px(m)}" y1="${Y}" x2="${px(m)}" y2="${Y + (m % 5 === 0 ? 8 : 6)}" stroke="#262626" stroke-width="0.8"/>${m % 5 === 0 ? `<text x="${px(m)}" y="${Y + 16}" font-size="8" font-family="sans-serif" text-anchor="middle">${m}</text>` : ''}`;
  return s + `<text x="390" y="${Y + 16}" font-size="8" font-family="sans-serif" text-anchor="end">${en ? 'LOA' : 'Tam boy'} ${boy.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m</text>`;
}

/** Görünüş başına taralı bölge çizimi (SVG). İncelenen bölge kırmızı tarama, incelenmemiş bölge sarı kesik çizgiyle gösterilir. Altlık yat tipi ve tam boyuna göre çizilir. */
export function semaSvg(bolgeler: Satir[], en: boolean, yat: { tur: string | null; boy: number | null } = { tur: null, boy: null }): string {
  const gorunusler = ['Profil', 'Plan'].filter((g) => bolgeler.some((b) => b.gorunus.includes(g) && b.cizim_isaret?.n?.length));
  const h = gorunusler.length * (Y + 40);
  const ad = (g: string) => (en ? (g === 'Profil' ? 'Profile' : 'Plan') : g);
  const parca = gorunusler.map((g, i) => `<g transform="translate(0 ${i * (Y + 40) + 16})"><text x="4" y="-4" font-size="11" font-family="sans-serif" fill="#162442">${ad(g)}</text>
    <path d="${ALTLIK[g]}" fill="none" stroke="#162442" stroke-width="1.5"/>${ek(yat.tur, g)}${olcek(yat.boy, en)}
    ${bolgeler.filter((b) => b.gorunus.includes(g) && b.cizim_isaret?.n?.length).map((b) => { const n = b.cizim_isaret!.n!; const p = n.map(([x, y]) => `${(x / 100) * G},${(y / 100) * Y}`).join(' ');
      return `<polygon points="${p}" fill="${b.incelenmedi ? 'none' : 'url(#tara)'}" stroke="${b.incelenmedi ? '#8A6200' : '#B3261E'}" stroke-width="1.5"${b.incelenmedi ? ' stroke-dasharray="4 3"' : ''}/><text x="${(n[0]![0] / 100) * G}" y="${(n[0]![1] / 100) * Y - 3}" font-size="10" font-family="sans-serif" fill="#262626">${kac(b.bolge_kodu)}</text>`; }).join('')}</g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${G} ${h}" width="${G * 2}" height="${h * 2}"><defs><pattern id="tara" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#B3261E" stroke-width="1.5"/></pattern></defs><rect width="100%" height="100%" fill="#fff"/>${parca}</svg>`;
}

/**
 * YG-704, YG-132: Teknik Raporda Hasar Konum Şeması — yat profil/plan altlığı üzerinde taralı hasar bölgeleri, referans hatta göre konum,
 * bölge bazında alan/miktar ve bölge–bulgu–teklif kalemi eşlemesi. Her bölgenin son sürümü kullanılır; bölge kaydı yoksa bölüm üretilmez.
 */
export async function hasarKonumSemasi(db: Db, dosya: string, dil: 'tr' | 'en'): Promise<Bolum[]> {
  const en = dil === 'en';
  const bolgeler = (await db.query(`SELECT DISTINCT ON (bolge_kodu) bolge_kodu, gorunus, cizim_isaret, referans_hat, boyuna_konum_m, enine_konum_cm, alan_miktar::text, birim, incelenmedi, surum
    FROM hasar_bolgesi WHERE dosya_ref = $1 ORDER BY bolge_kodu, surum DESC`, [dosya])).rows as Satir[];
  if (!bolgeler.length) return [];
  const y = (await db.query(`SELECT y.tur, y.tam_boy_m::float boy FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0] ?? { tur: null, boy: null };
  const bulgu = (await db.query(`SELECT bolge_kodu, string_agg(bulgu_no, ', ' ORDER BY bulgu_no) l FROM bulgu WHERE dosya_ref = $1 AND bolge_kodu IS NOT NULL GROUP BY 1`, [dosya])).rows;
  const kalem = (await db.query(`SELECT s.bolge_kodu, string_agg(s.satir_kodu, ', ' ORDER BY s.satir_kodu) l FROM kapsam_satiri s
    WHERE s.cetvel_ref = (SELECT kimlik FROM kapsam_cetveli WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1) AND s.bolge_kodu IS NOT NULL GROUP BY 1`, [dosya])).rows;
  const bul = (l: { bolge_kodu: string; l: string }[], k: string) => l.find((x) => x.bolge_kodu === k)?.l ?? '—';
  const B: Bolum[] = [];
  if (bolgeler.some((b) => b.cizim_isaret?.n?.length)) B.push({ baslik: en ? 'Damage Location Diagram' : 'Hasar Konum Şeması', tur: 'gorsel', src: `data:image/svg+xml;base64,${Buffer.from(semaSvg(bolgeler, en, y)).toString('base64')}`,
    altyazi: en ? 'YATONET outline by yacht type and length overall. Hatched: inspected damage area · Dashed: area not inspected.' : 'Yat tipi ve tam boya göre YATONET altlığı. Taralı: incelenen hasar bölgesi · Kesik çizgi: incelenemeyen bölge.' });
  B.push({ baslik: en ? 'Damage Areas' : 'Hasar Bölgeleri', tur: 'tablo',
    sutunlar: [{ ad: en ? 'Area' : 'Bölge' }, { ad: en ? 'Reference Line · Longitudinal' : 'Referans Hat · Boyuna' }, { ad: en ? 'Extent' : 'Alan / Miktar', hiza: 'sag' }, { ad: en ? 'Findings' : 'Bulgular' }, { ad: en ? 'Scope Lines' : 'Teklif Kalemleri' }],
    satirlar: bolgeler.map((b) => [`${b.bolge_kodu} · Rev.${b.surum}${b.incelenmedi ? (en ? ' (not inspected)' : ' (incelenmedi)') : ''}`, `${b.referans_hat} · ${b.boyuna_konum_m} m${b.enine_konum_cm ? ` · ${b.enine_konum_cm} cm` : ''}`,
      b.alan_miktar ? `${Number(b.alan_miktar).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${b.birim ?? ''}`.trim() : '—', bul(bulgu, b.bolge_kodu), bul(kalem, b.bolge_kodu)]) });
  return B;
}

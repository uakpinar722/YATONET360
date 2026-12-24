/**
 * BLG-1 (CEO 24.12.2026, BLG-K1 A, BLG-K2 A): Üyelik ve Belge Şeridi.
 * Solda ABYC Member, sağda SCMS Member logosu; ortada "Belgeli Yönetim Sistemleri" başlığı ve tek satırda altı ISO madalyonu.
 * Logolar özgün oran ve renginde, açık zeminde, gölgesiz kullanılır; SCMS kurum logosu ve damgası, ISO logosu kullanılmaz.
 * Belgelerin geçerliliği BELGE_GECERLILIK tarihine kadardır; tarih geçince madalyonlar kendiliğinden gizlenir, üyelik logoları kalır.
 * Web karşılığı: uygulamalar/web/src/UyelikSeridi.tsx (aynı tarih ve madalyon çizimi).
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** ISO belgelerinin son geçerlilik günü (bu gün dahil gösterilir). */
export const BELGE_GECERLILIK = '2027-12-04';
export const ISO_BELGELERI: readonly { no: string; yil: string; ad: string }[] = [
  { no: '9001', yil: '2026', ad: 'Kalite' }, { no: '14001', yil: '2026', ad: 'Çevre' }, { no: '45001', yil: '2018', ad: 'İSG' },
  { no: '27001', yil: 'ISO/IEC', ad: 'Bilgi Güvenliği' }, { no: '22301', yil: '2019', ad: 'İş Sürekliliği' }, { no: '10002', yil: '2018', ad: 'Müşteri Memnuniyeti' },
];
export const SERIT_BASLIK = 'Belgeli Yönetim Sistemleri';

/** İstanbul takvim günüyle karşılaştırır; geçerlilik günü dahil. */
export function isoGecerli(an: Date = new Date()): boolean {
  const gun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(an);
  return gun <= BELGE_GECERLILIK;
}

const YAZI = "'Source Sans 3', 'Segoe UI', Calibri, Carlito, Arial, sans-serif";
/** Tırtıklı rozet, iç beyaz daire, bronz kurdele uçları (onaylı madalyon çizimi, viewBox 0 0 100 112). Yalnız iç öğeleri döner. */
export function madalyonIci(m: { no: string; yil: string }, id: string): string {
  const n = 28, R = 40, r = 35.5, cx = 50, cy = 44; let p = '';
  for (let k = 0; k < n * 2; k++) { const a = (Math.PI * k) / n - Math.PI / 2, q = k % 2 ? r : R; p += `${(cx + q * Math.cos(a)).toFixed(2)},${(cy + q * Math.sin(a)).toFixed(2)} `; }
  const iec = m.yil === 'ISO/IEC';
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22386A"/><stop offset="1" stop-color="#121F3D"/></linearGradient>`
    + `<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8C5E2E"/><stop offset=".5" stop-color="#C79A5E"/><stop offset="1" stop-color="#8C5E2E"/></linearGradient></defs>`
    + `<path d="M33 70 L24 108 L33 101 L41 109 L47 74 Z" fill="url(#${id}b)"/><path d="M67 70 L76 108 L67 101 L59 109 L53 74 Z" fill="url(#${id}b)"/>`
    + `<polygon points="${p.trim()}" fill="url(#${id})"/>`
    + `<circle cx="${cx}" cy="${cy}" r="29" fill="none" stroke="#C79A5E" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="26.5" fill="#FFFFFF"/>`
    + `<text x="50" y="${iec ? 34.5 : 35}" text-anchor="middle" font-family="${YAZI}" font-size="${iec ? 7.2 : 8.5}" font-weight="800" letter-spacing=".8" fill="#A5743F">${iec ? 'ISO/IEC' : 'ISO'}</text>`
    + `<text x="50" y="50" text-anchor="middle" font-family="${YAZI}" font-size="16" font-weight="800" fill="#16264A">${m.no}</text>`
    + (iec ? '' : `<text x="50" y="60" text-anchor="middle" font-family="${YAZI}" font-size="7.5" font-weight="700" fill="#5B6573">${m.yil}</text>`);
}

const onbellek = new Map<string, { uri: string; en: number; boy: number }>();
function logo(ad: 'ABYC_ABYC-member_Logo.png' | 'SCMS-member-logo-RGB.png') {
  if (!onbellek.has(ad)) {
    const b = readFileSync(join(KOK, 'veri', 'sablon', 'uyelik', ad));
    onbellek.set(ad, { uri: `data:image/png;base64,${b.toString('base64')}`, en: b.readUInt32BE(16), boy: b.readUInt32BE(20) });
  }
  return onbellek.get(ad)!;
}

/**
 * PDF alt bilgisi için şerit; teklif örneğindeki küçük ölçek (madalyon 30 px, ABYC 22 px, SCMS 34 px yükseklik; 1 px = 0,2646 mm).
 * Sayfa kenar kutuları yan yana dizildiğinden şerit iki görsele bölünür: sol (ABYC + ortadaki madalyonlar) alt bilginin sol kutusuna,
 * sağ (SCMS) sağ kutusuna girer. Madalyonlar tüm sayfa genişliğine göre ortalanır; iki parçanın üst bronz çizgisi kesintisizdir.
 */
export function pdfSeritParcalari(genislikMm: number, solOran: number, an: Date = new Date()): { sol: string; sag: string; boyMm: number } {
  const px = 0.26458;
  const solMm = genislikMm * solOran, sagMm = genislikMm - solMm;
  const ust = 0.8, bosUst = 1.6, bosAlt = 1.2;
  const iso = isoGecerli(an);
  const mGen = 30 * px, mBoy = mGen * 1.12, ara = 4 * px, baslikBoy = 6 * px, baslikAra = 3 * px;
  const icerik = Math.max(iso ? baslikBoy + baslikAra + mBoy : 0, 34 * px, 22 * px);
  const boy = ust + bosUst + icerik + bosAlt;
  const orta = ust + bosUst + icerik / 2;
  const a = logo('ABYC_ABYC-member_Logo.png'), s = logo('SCMS-member-logo-RGB.png');
  const aBoy = 22 * px, aGen = (aBoy * a.en) / a.boy, sBoy = 34 * px, sGen = (sBoy * s.en) / s.boy;
  const cizgi = (en: number) => `<rect x="0" y="0" width="${en.toFixed(2)}" height="${ust}" fill="#A5743F"/>`;
  let ortaSvg = '';
  if (iso) {
    const satir = ISO_BELGELERI.length * mGen + (ISO_BELGELERI.length - 1) * ara;
    const x0 = genislikMm / 2 - satir / 2, y0 = orta - (baslikBoy + baslikAra + mBoy) / 2;
    ortaSvg = `<text x="${(genislikMm / 2).toFixed(2)}" y="${(y0 + baslikBoy * 0.85).toFixed(2)}" text-anchor="middle" font-family="${YAZI}" font-size="${baslikBoy.toFixed(2)}" font-weight="800" letter-spacing="${(0.1 * baslikBoy).toFixed(2)}" fill="#8A6A43">${SERIT_BASLIK.toLocaleUpperCase('tr-TR')}</text>`
      + ISO_BELGELERI.map((m, i) => `<svg x="${(x0 + i * (mGen + ara)).toFixed(2)}" y="${(y0 + baslikBoy + baslikAra).toFixed(2)}" width="${mGen.toFixed(2)}" height="${mBoy.toFixed(2)}" viewBox="0 0 100 112">${madalyonIci(m, `pm${i}`)}</svg>`).join('');
  }
  const svg = (en: number, ic: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${en.toFixed(2)}mm" height="${boy.toFixed(2)}mm" viewBox="0 0 ${en.toFixed(2)} ${boy.toFixed(2)}">${cizgi(en)}${ic}</svg>`;
  const sol = svg(solMm, `<image href="${a.uri}" x="0" y="${(orta - aBoy / 2).toFixed(2)}" width="${aGen.toFixed(2)}" height="${aBoy.toFixed(2)}"/>${ortaSvg}`);
  const sag = svg(sagMm, `<image href="${s.uri}" x="${(sagMm - sGen).toFixed(2)}" y="${(orta - sBoy / 2).toFixed(2)}" width="${sGen.toFixed(2)}" height="${sBoy.toFixed(2)}"/>`);
  const uri = (x: string) => `data:image/svg+xml;base64,${Buffer.from(x).toString('base64')}`;
  return { sol: uri(sol), sag: uri(sag), boyMm: boy };
}

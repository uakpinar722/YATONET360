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
 * PDF alt bilgisinin üst katmanı (ABK-1, CEO 31.12.2026): en üstte tam genişlikte ince bronz çizgi; altında ortada "Belgeli Yönetim Sistemleri" başlığı ve
 * madalyon sırası, solda ABYC, sağda SCMS. Üç öğe aynı yükseklikte (madalyon yüksekliği) ve madalyon sırasının ortasına göre dikey ortalı. 1 px = 0,2646 mm.
 * Sayfa kenar kutuları yan yana dizildiğinden tek kompozisyon iki görsele bölünür: sol parça (ABYC + ortadaki madalyonlar) sol alt kutuya, sağ parça (SCMS)
 * sağ alt kutuya girer; ikisi aynı koordinat sisteminden kesildiği için çizgi kesintisiz, madalyonlar tam sayfa ortasında, logolar aynı hizadadır.
 */
export function pdfSeritParcalari(genislikMm: number, solOran: number, an: Date = new Date(), cizgiCiz = true): { sol: string; sag: string; boyMm: number } {
  const px = 0.26458;
  const solMm = genislikMm * solOran, sagMm = genislikMm - solMm;
  const cizgi = 0.25, bosUst = 1.8, bosAlt = 1.0;
  const iso = isoGecerli(an);
  const mGen = 28 * px, mBoy = mGen * 1.12, ara = 4 * px, baslikBoy = 6 * px, baslikAra = 0.9;
  const satirUst = cizgi + bosUst + baslikBoy + baslikAra; // madalyon sırasının üstü (başlık yokken de aynı; şerit yüksekliği sabit kalır)
  const boy = satirUst + mBoy + bosAlt;
  const orta = satirUst + mBoy / 2;
  const a = logo('ABYC_ABYC-member_Logo.png'), s = logo('SCMS-member-logo-RGB.png');
  // Logoların PNG içindeki şeffaf/beyaz kenar payı ölçülüp atılır: görünen işaret madalyon yüksekliğinde, sol kenarı ızgaranın sol çizgisinde, SCMS sağ çizgide.
  // ABYC görünen alan x 138–1280, y 56–386 (1418 × 459); SCMS x 0–998, y 0–676 (1000 × 758).
  const lBoy = mBoy;
  const aH = (lBoy * a.boy) / 330, aGen = (aH * a.en) / a.boy, aX = -138 * (aGen / a.en), aY = orta - (56 + 165) * (aH / a.boy);
  const sH = (lBoy * s.boy) / 676, sGen = (sH * s.en) / s.boy, sY = orta - 338 * (sH / s.boy);
  const cizgiSvg = (en: number) => `<rect x="0" y="0" width="${en.toFixed(2)}" height="${cizgi}" fill="#A6743E"/>`;
  let ortaSvg = '';
  if (iso) {
    const satir = ISO_BELGELERI.length * mGen + (ISO_BELGELERI.length - 1) * ara;
    const x0 = genislikMm / 2 - satir / 2;
    ortaSvg = `<text x="${(genislikMm / 2).toFixed(2)}" y="${(cizgi + bosUst + baslikBoy * 0.82).toFixed(2)}" text-anchor="middle" font-family="${YAZI}" font-size="${baslikBoy.toFixed(2)}" font-weight="700" letter-spacing="${(0.14 * baslikBoy).toFixed(2)}" fill="#8A6A43">${SERIT_BASLIK.toLocaleUpperCase('tr-TR')}</text>`
      + ISO_BELGELERI.map((m, i) => `<svg x="${(x0 + i * (mGen + ara)).toFixed(2)}" y="${satirUst.toFixed(2)}" width="${mGen.toFixed(2)}" height="${mBoy.toFixed(2)}" viewBox="0 0 100 112">${madalyonIci(m, `pm${i}`)}</svg>`).join('');
  }
  // Bronz çizgi isteğe bağlı: PDF alt bilgisi çizgiyi kenar kutularının üst kenarı olarak çizer (iki görselin birleşiminde kıl payı boşluk kalmasın diye).
  const svg = (en: number, ic: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${en.toFixed(2)}mm" height="${boy.toFixed(2)}mm" viewBox="0 0 ${en.toFixed(2)} ${boy.toFixed(2)}">${cizgiCiz ? cizgiSvg(en) : ''}${ic}</svg>`;
  const sol = svg(solMm, `<image href="${a.uri}" x="${aX.toFixed(2)}" y="${aY.toFixed(2)}" width="${aGen.toFixed(2)}" height="${aH.toFixed(2)}"/>${ortaSvg}`);
  const sag = svg(sagMm, `<image href="${s.uri}" x="${(sagMm - sGen * 0.998).toFixed(2)}" y="${sY.toFixed(2)}" width="${sGen.toFixed(2)}" height="${sH.toFixed(2)}"/>`);
  const uri = (x: string) => `data:image/svg+xml;base64,${Buffer.from(x).toString('base64')}`;
  return { sol: uri(sol), sag: uri(sag), boyMm: boy };
}

/** ABK-1 (CEO 31.12.2026): üst bilginin sağındaki küçük ve soluk "YATONET 360 ile üretilmiştir" damgası (logo + yazı, tek görsel). */
export function pdfUretimDamgasi(yatonetPngUri: string, dil: 'tr' | 'en'): string {
  const boy = 3.2, logoBoy = 2.6, logoGen = (logoBoy * 600) / 159; // yatonet.png 600 × 159
  const yazi = dil === 'en' ? 'generated with' : 'ile üretilmiştir';
  const yGen = yazi.length * 0.92, en = logoGen + 1.2 + yGen;
  const ic = dil === 'en'
    ? `<text x="0" y="2.35" font-family="${YAZI}" font-size="2.15" fill="#8B929C">${yazi}</text><image href="${yatonetPngUri}" x="${(yGen + 1.2).toFixed(2)}" y="${((boy - logoBoy) / 2).toFixed(2)}" width="${logoGen.toFixed(2)}" height="${logoBoy}" opacity=".55"/>`
    : `<image href="${yatonetPngUri}" x="0" y="${((boy - logoBoy) / 2).toFixed(2)}" width="${logoGen.toFixed(2)}" height="${logoBoy}" opacity=".55"/><text x="${(logoGen + 1.2).toFixed(2)}" y="2.35" font-family="${YAZI}" font-size="2.15" fill="#8B929C">${yazi}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${en.toFixed(2)}mm" height="${boy}mm" viewBox="0 0 ${en.toFixed(2)} ${boy}">${ic}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

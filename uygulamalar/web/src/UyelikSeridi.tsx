/**
 * BLG-1 (CEO 24.12.2026, BLG-K1 A, BLG-K2 A): giriş ekranının altındaki Üyelik ve Belge Şeridi.
 * Solda ABYC Member, sağda SCMS Member logosu (özgün oran ve renk, açık zemin, gölgesiz); ortada "Belgeli Yönetim Sistemleri"
 * başlığı ve tek satırda altı ISO madalyonu. Madalyon altında açıklama yoktur; ISO logosu, SCMS kurum logosu ve damgası kullanılmaz.
 * Belgelerin geçerliliği BELGE_GECERLILIK gününe kadardır; tarih geçince madalyonlar kendiliğinden gizlenir.
 * Sunucu karşılığı (PDF alt bilgisi): uygulamalar/api/src/uyelik_seridi.ts — tarih ve madalyon çizimi aynıdır.
 */
export const BELGE_GECERLILIK = '2027-12-04';
const ISO_BELGELERI: readonly { no: string; yil: string; ad: string }[] = [
  { no: '9001', yil: '2026', ad: 'Kalite' }, { no: '14001', yil: '2026', ad: 'Çevre' }, { no: '45001', yil: '2018', ad: 'İSG' },
  { no: '27001', yil: 'ISO/IEC', ad: 'Bilgi Güvenliği' }, { no: '22301', yil: '2019', ad: 'İş Sürekliliği' }, { no: '10002', yil: '2018', ad: 'Müşteri Memnuniyeti' },
];

/** İstanbul takvim günüyle karşılaştırır; geçerlilik günü dahil. */
export function isoGecerli(an: Date = new Date()): boolean {
  const gun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(an);
  return gun <= BELGE_GECERLILIK;
}

const YAZI = "'Source Sans 3', 'Segoe UI', Arial, sans-serif";
function madalyonIci(m: { no: string; yil: string }, id: string): string {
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

export function UyelikSeridi({ an }: { an?: Date }) {
  const iso = isoGecerli(an);
  return (
    <div className="uyelik-serit">
      <div className="us-uc us-sol"><img src="/uyelik/ABYC_ABYC-member_Logo.png" alt="ABYC Member" /></div>
      <div className="us-orta">
        {iso && <>
          <span className="us-baslik">Belgeli Yönetim Sistemleri</span>
          <div className="us-madalyonlar">
            {ISO_BELGELERI.map((m, i) => (
              <svg key={m.no} className="us-madalyon" viewBox="0 0 100 112" role="img" aria-label={`${m.yil === 'ISO/IEC' ? 'ISO/IEC' : 'ISO'} ${m.no}${m.yil === 'ISO/IEC' ? '' : `:${m.yil}`} ${m.ad}`} dangerouslySetInnerHTML={{ __html: madalyonIci(m, `usm${i}`) }} />
            ))}
          </div>
        </>}
      </div>
      <div className="us-uc us-sag"><img className="us-scms" src="/uyelik/SCMS-member-logo-RGB.png" alt="SCMS Member" /></div>
    </div>
  );
}

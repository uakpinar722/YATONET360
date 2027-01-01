import type { ReactNode } from 'react';
import { dosyaEt } from './bicim';

/**
 * K33/K34 (CEO 11.12.2026 tireyle bölme yok): düz metindeki dosya, iş emri, hakediş, sicil ve sipariş numarası (LGM-2027-01-0003-ON01, LGM-SC-01278,
 * SP-2026-00001), kartela kodu (BOYA-01.01.03-03), hafta (2026-W52) ve tarih (01.01.2027) satır sonunda tireden ya da noktadan bölünmez; numara bütün olarak alt satıra iner.
 */
const NO_RE = /(\(?(?:LGM-\d{4}-\d{2}-\d{4}(?:-[A-ZÇĞİÖŞÜ]{1,4}\d{1,3})*|[A-ZÇĞİÖŞÜ]{2,4}-(?:[A-Z]{2,3}-)?\d{4,6}(?:-[A-Z0-9]{2,8})*)\)?|[A-ZÇĞİÖŞÜ]{3,}-\d{2}(?:\.\d{2})*(?:-\d{2})?|\d{4}-W\d{2}|\d{2}\.\d{2}\.\d{4})/u;
export function noBolme(t: ReactNode): ReactNode {
  if (typeof t !== 'string' || !t) return t;
  const p = t.split(NO_RE); if (p.length === 1) return t;
  return p.map((x, n) => (n % 2 ? <span key={n} className="dno">{x}</span> : x));
}

/** DNY-1: dosya numarası + yat adı (yat adı ikincil renkte). Yat adı yoksa yalnız numara. */
export function DosyaNo({ no, yat, kalin }: { no: string | null | undefined; yat?: string | null; kalin?: boolean }) {
  const y = (yat ?? '').trim(); const n = (no ?? '').trim();
  if (!y || !n) { const m = dosyaEt(n, y); return kalin ? <b className="dno">{m}</b> : <span className="dno">{m}</span>; }
  return <span className="dosya-et">{kalin ? <b className="dno">{n}</b> : <span className="dno">{n}</span>} <span className="dosya-yat">({y})</span></span>; // K33: numara satır sonunda tireden bölünmez
}

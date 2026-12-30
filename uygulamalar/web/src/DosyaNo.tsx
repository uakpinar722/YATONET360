import { dosyaEt } from './bicim';

/** DNY-1: dosya numarası + yat adı (yat adı ikincil renkte). Yat adı yoksa yalnız numara. */
export function DosyaNo({ no, yat, kalin }: { no: string | null | undefined; yat?: string | null; kalin?: boolean }) {
  const y = (yat ?? '').trim(); const n = (no ?? '').trim();
  if (!y || !n) { const m = dosyaEt(n, y); return kalin ? <b>{m}</b> : <>{m}</>; }
  return <span className="dosya-et">{kalin ? <b>{n}</b> : n} <span className="dosya-yat">({y})</span></span>;
}

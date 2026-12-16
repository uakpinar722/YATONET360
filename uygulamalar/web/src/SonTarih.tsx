import { useEffect, useState } from 'react';
import { tarihSaat } from './bicim';

/** CEO 16.12.2026: kalan süre yazısı (2 gün 3 sa, 1 sa 15 dk, 12 dk); geçmişse geçen süre. */
export function kalanYazi(ms: number): string {
  const dk = Math.round(Math.abs(ms) / 60_000);
  const g = Math.floor(dk / 1440), s = Math.floor((dk % 1440) / 60), d = dk % 60;
  const y = g ? `${g} gün${s ? ` ${s} sa` : ''}` : s ? `${s} sa${d ? ` ${d} dk` : ''}` : `${d} dk`;
  return ms >= 0 ? `${y} kaldı` : `${y} geçti`;
}

/** Ekrandaki kalan süreler yarım dakikada bir yenilenir. */
export function useSaat(ms = 30_000) {
  const [, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}

/**
 * CEO 11.12.2026: son tarih bir uyarıdır, dikkat çekici gösterilir. Geçmiş veya 24 saatten az: kırmızı; 5 günden az: sarı-turuncu; daha uzun: lacivert ton.
 * CEO 16.12.2026: tarih ile saat arasında ayraç; kalan süre canlı yazılır; 2 saatten az kalınca yavaş, 30 dakikadan az kalınca hızlı yanıp söner.
 * Toplantı gibi başlangıç zamanlarında etiket "Başlangıç" olur.
 */
export function SonTarih({ zaman, not, gecikmis, kucuk, etiket = 'Son Tarih' }: { zaman: string | Date; not?: string | null; gecikmis?: boolean; kucuk?: boolean; etiket?: string }) {
  useSaat();
  const gunluk = typeof zaman === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(zaman);
  const t = gunluk ? new Date(`${zaman}T23:59:00+03:00`) : new Date(zaman);
  if (Number.isNaN(t.getTime())) return null;
  const kalan = t.getTime() - Date.now(); const saat = kalan / 3_600_000;
  const sinif = gecikmis || saat <= 24 ? 'st-acil' : saat <= 120 ? 'st-yakin' : 'st-normal';
  const yanip = kalan > 0 && !gecikmis ? (kalan <= 30 * 60_000 ? ' st-hizli' : kalan <= 2 * 3_600_000 ? ' st-yavas' : '') : '';
  const yazi = gunluk ? (zaman as string).split('-').reverse().join('.') : tarihSaat(t);
  return <span className={`son-tarih ${sinif}${yanip}${kucuk ? ' st-kucuk' : ''}`}>
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z" /></svg>
    {etiket && <span className="st-et">{etiket}</span>}<b className="st-deger">{yazi}</b><span className="st-kalan">{kalanYazi(kalan)}</span>{not && <span className="st-not">{not}</span>}
  </span>;
}

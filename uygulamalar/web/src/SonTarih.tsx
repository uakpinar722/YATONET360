/**
 * CEO 11.12.2026: son tarih bir uyarıdır, dikkat çekici gösterilir. Geçmiş veya 24 saatten az: kırmızı; 5 günden az: sarı-turuncu; daha uzun: lacivert ton.
 * Saat simgesi, "Son Tarih" etiketi ve kalın tarih; varsa süre notu ayrıca.
 */
export function SonTarih({ zaman, not, gecikmis, kucuk }: { zaman: string | Date; not?: string | null; gecikmis?: boolean; kucuk?: boolean }) {
  const t = typeof zaman === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(zaman) ? new Date(`${zaman}T23:59:00+03:00`) : new Date(zaman);
  if (Number.isNaN(t.getTime())) return null;
  const saat = (t.getTime() - Date.now()) / 3_600_000;
  const sinif = gecikmis || saat <= 24 ? 'st-acil' : saat <= 120 ? 'st-yakin' : 'st-normal';
  const yazi = typeof zaman === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(zaman)
    ? zaman.split('-').reverse().join('.')
    : t.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  return <span className={`son-tarih ${sinif}${kucuk ? ' st-kucuk' : ''}`}>
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z" /></svg>
    <span className="st-et">Son Tarih</span><b className="st-deger">{yazi}</b>{not && <span className="st-not">{not}</span>}
  </span>;
}

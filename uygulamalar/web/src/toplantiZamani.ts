/**
 * RHB-1, RHB-3 (CEO 02.01.2027, karar 128): Haftalık Operasyon (TPL-02) her Pazartesi 10:00; Yıllık Gözden Geçirme (TPL-05) Mart ayında (olağan genel kurul
 * hesap dönemi sonundan itibaren 3 ay içinde). Tarih alanı boşsa bu türlerde önerilen zaman doldurulur; kullanıcı değiştirebilir, ayrıca kontrol konmaz.
 */
const iki = (n: number) => String(n).padStart(2, '0');
const yerel = (d: Date) => [d.getFullYear(), iki(d.getMonth() + 1), iki(d.getDate())].join('-') + 'T10:00';
export function onerilenZaman(kod: string, simdi = new Date()): string {
  if (kod === 'TPL-02') { const d = new Date(simdi); d.setHours(10, 0, 0, 0); let g = (8 - d.getDay()) % 7; if (g === 0 && simdi >= d) g = 7; d.setDate(d.getDate() + g); return yerel(d); }
  if (kod === 'TPL-05') { const y = simdi.getMonth() > 2 ? simdi.getFullYear() + 1 : simdi.getFullYear(); const d = new Date(y, 2, 1, 10); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); while (d < simdi && d.getMonth() === 2) d.setDate(d.getDate() + 7); return yerel(d.getMonth() === 2 ? d : new Date(y, 2, 31, 10)); }
  return '';
}
export const ZAMAN_NOTU: Record<string, string> = { 'TPL-02': 'Haftalık Operasyon Toplantısı her Pazartesi saat 10:00’da yapılır; önerilen tarih bir sonraki Pazartesidir.', 'TPL-05': 'Yıllık Gözden Geçirme Mart ayında yapılır; olağan genel kurul hesap dönemi sonundan itibaren 3 ay içinde (31 Mart’a kadar) yapılır.' };

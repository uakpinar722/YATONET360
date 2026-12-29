/**
 * Bugün kartlarının aciliyet sırası (Bugün, Muhasebe ve Finans sekmeleri): süresi geçen önce, sonra öncelik (Kritik, Yüksek, Normal, Planlı), sonra en yakın son zaman
 * (son zamansız en sonda). BGN-1 (CEO 29.12.2026): bunlar eşitse (ikisi de süresiz dahil) yeni kart önce gelir; yeni ihbar eski kartların altında kalmaz.
 */
export type SiraliKart = { gecikmis?: boolean | null; oncelik?: string | null; son_zaman?: string | null; olusturma_zamani?: string | null };
const ONCELIK_SIRA: Record<string, number> = { Kritik: 0, Yüksek: 1, Normal: 2, Planlı: 3 };
const zaman = (x: string | null | undefined, yok: number) => (x ? Date.parse(x) : yok);
export const kartKarsilastir = (a: SiraliKart, b: SiraliKart): number =>
  Number(Boolean(b.gecikmis)) - Number(Boolean(a.gecikmis))
  || (ONCELIK_SIRA[a.oncelik ?? ''] ?? 2) - (ONCELIK_SIRA[b.oncelik ?? ''] ?? 2)
  || zaman(a.son_zaman, Infinity) - zaman(b.son_zaman, Infinity)
  || zaman(b.olusturma_zamani, 0) - zaman(a.olusturma_zamani, 0);

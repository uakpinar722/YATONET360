/**
 * Bugün kartlarının aciliyet sırası (Bugün, Muhasebe ve Finans sekmeleri): süresi geçen önce, sonra öncelik (Kritik, Yüksek, Normal, Planlı), sonra en yakın son zaman
 * (son zamansız en sonda). BGN-1 (CEO 29.12.2026): bunlar eşitse (ikisi de süresiz dahil) yeni kart önce gelir; yeni ihbar eski kartların altında kalmaz.
 * K33 (uygulayıcı bildirimi 01.01.2027): açılış bekleyen ihbarın kartı (İhbar Açılış Kontrolü) her zaman en üstte durur; ihbarlar kendi aralarında aynı aciliyet sırasıyla dizilir.
 */
export type SiraliKart = { tur?: string | null; gecikmis?: boolean | null; oncelik?: string | null; son_zaman?: string | null; olusturma_zamani?: string | null };
const ONCELIK_SIRA: Record<string, number> = { Kritik: 0, Yüksek: 1, Normal: 2, Planlı: 3 };
const zaman = (x: string | null | undefined, yok: number) => (x ? Date.parse(x) : yok);
export const ihbarKartiMi = (k: SiraliKart) => k.tur === 'İhbar Açılış Kontrolü';
/**
 * U2-004, U2-010 (K37, CEO sadelik kuralı): iş katmanı. Açılış bekleyen ihbardan sonra önce para onayları (parasal teklif onayı, ödeme talimatı, acil ödeme, bant dışı),
 * sonra hasar dosyasının altı ana adım kartı, sonra diğer işler; program kendi işleri (Otomatik Çalışma Gecikti), erişim incelemeleri ve dönemsel (aylık, haftalık,
 * periyodik) işler en sonda. Katman içinde aciliyet sırası (süresi geçen, öncelik, son zaman, yeni) aynen uygulanır.
 */
export const PARA_ONAYI = new Set(['Fiyat Teklifi', 'Firma Ödeme Talimatı', 'Acil Ödeme İstisnası', 'Bant Dışı Onayı', 'Malzeme Avansı']);
export const ANA_ADIM = new Set(['Keşif Paketi Kontrolü', 'Hakediş Doğrulama', 'Teknik Kabul', 'Fatura ve Tahsilat', 'Firma Ödemesi']);
const SONA = new Set(['Zamanlanmış İş Uyarısı', 'Erişim İncelemesi', 'Erişim İnceleme Paketi', 'Ayrıcalıklı Erişim İncelemesi Sonucu', 'Hassas Görsel Erişim Gözden Geçirmesi', 'Periyodik Gözden Geçirme', 'Periyodik İş', 'Örnek Geri Yükleme Testi Sonucu', 'Firma Kapsama Raporu']);
export const isKatmani = (k: SiraliKart): number => { const t = k.tur ?? '';
  if (ihbarKartiMi(k)) return 0; if (PARA_ONAYI.has(t)) return 1; if (ANA_ADIM.has(t)) return 2;
  if (SONA.has(t) || /^(Aylık|Haftalık|Üç Aylık|Yıllık|Periyodik) /u.test(t) || /Erişim İncelemesi|Gözden Geçirme/u.test(t)) return 4; return 3; };
export const kartKarsilastir = (a: SiraliKart, b: SiraliKart): number =>
  isKatmani(a) - isKatmani(b)
  || Number(Boolean(b.gecikmis)) - Number(Boolean(a.gecikmis))
  || (ONCELIK_SIRA[a.oncelik ?? ''] ?? 2) - (ONCELIK_SIRA[b.oncelik ?? ''] ?? 2)
  || zaman(a.son_zaman, Infinity) - zaman(b.son_zaman, Infinity)
  || zaman(b.olusturma_zamani, 0) - zaman(a.olusturma_zamani, 0);

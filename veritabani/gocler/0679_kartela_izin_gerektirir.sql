-- F5/AÇ-K5 (CEO 27.12.2026, AÇ-K5 A): izin yazısı (Liman Başkanlığı vb.) gerektiren iş kartela kaleminde kod bazlı işaretle tanınır (KOD-5 uyarısı önce bu işarete bakar;
-- kartela dışı serbest satırlarda kelime kuralı yedek kalır). İşaret işin niteliğidir, fiyat değildir: aynı kodun tüm kartela sürümlerinde birlikte güncellenir.
-- Mevcut kalemler kurulumda bugünkü kelime listesiyle bir kez işaretlenir (sema_gocu 'ack5_kartela_izin_isareti'); sonrasını kartela yetkilisi yönetir.
ALTER TABLE kartela_kalemi ADD COLUMN IF NOT EXISTS izin_gerektirir boolean NOT NULL DEFAULT false;

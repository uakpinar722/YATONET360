-- 0679 geri dönüş: kartela kalemindeki izin gerektirir işareti kaldırılır; KOD-5 uyarısı yeniden yalnız kelime kuralıyla çalışır. Kalem kaydı silinmez.
-- Kurulumdaki bir kezlik işaretleme kaydı (sema_gocu 'ack5_kartela_izin_isareti') yerinde kalır.
ALTER TABLE kartela_kalemi DROP COLUMN IF EXISTS izin_gerektirir;

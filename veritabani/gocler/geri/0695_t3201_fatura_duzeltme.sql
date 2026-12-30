-- 0695 geri dönüş: parametre ve sütunlar kaldırılır; program varsayılan %5 ile çalışır, düzeltme yolu kullanılamaz.
DELETE FROM sistem_parametresi WHERE kod = 'elle_kur_sapma_yuzde';
ALTER TABLE musteri_faturasi DROP COLUMN IF EXISTS duzeltme_sayisi, DROP COLUMN IF EXISTS kur_gerekcesi;

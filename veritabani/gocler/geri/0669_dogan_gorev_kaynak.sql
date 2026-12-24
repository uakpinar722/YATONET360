-- 0669 geri dönüş: kaynak kod sütunu kaldırılır (kart başlıkları kurulum eşitlemesinde kısa ada geçmişse öyle kalır).
ALTER TABLE is_karti DROP COLUMN IF EXISTS kaynak_kod;

-- 0705 geri dönüş: ihbardaki mülkiyet beyanı sütunu kaldırılır (dosyaya uygulanmış beyanlar yat kaydında kalır).
ALTER TABLE talep DROP COLUMN IF EXISTS mulkiyet_beyani;

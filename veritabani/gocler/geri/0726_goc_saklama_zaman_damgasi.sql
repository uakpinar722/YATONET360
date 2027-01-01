-- 0726 geri dönüş: saklama tablolarındaki kayıt zamanı sütunları kaldırılır (saklanan önceki değerler yerinde kalır).
ALTER TABLE karne_gocu_0720 DROP COLUMN IF EXISTS kayit_zamani;
ALTER TABLE goc_0721_izin DROP COLUMN IF EXISTS kayit_zamani;
ALTER TABLE karne_gocu_0722 DROP COLUMN IF EXISTS kayit_zamani;

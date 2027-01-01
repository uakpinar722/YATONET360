-- 0718 geri dönüş: genel e-posta sütunu kaldırılır (dosyada adres yoksa eski çift teyitli yol programın eski sürümüyle döner).
ALTER TABLE sigorta_sirketi DROP COLUMN IF EXISTS kurumsal_posta;

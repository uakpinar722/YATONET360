-- 0601 geri dönüş: .doc kabulü kaldırılır.
UPDATE dosya_siniri SET uzantilar = array_remove(uzantilar, 'doc');

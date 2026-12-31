-- 0710 geri dönüş: kurum bilgi talebi alanları eski dört alana döner (vergi alanındaki talepler önce kapatılmalıdır); durum sözlüğü metinleri değişmeden kalır.
ALTER TABLE kurum_bilgi_talebi DROP CONSTRAINT IF EXISTS kurum_bilgi_talebi_alan_check;
ALTER TABLE kurum_bilgi_talebi ADD CONSTRAINT kurum_bilgi_talebi_alan_check CHECK (alan IN ('kurumsal_eposta', 'kurumsal_telefon', 'il', 'ilce')) NOT VALID;

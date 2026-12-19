-- 0647 geri dönüş. Kayıt silinmez: "İkiz Planı Dışı" nedenli devir kayıtları kalır; eski kısıt yalnız yeni kayıtlara uygulanır (NOT VALID).
ALTER TABLE rol_devri DROP CONSTRAINT IF EXISTS rol_devri_neden_check;
ALTER TABLE rol_devri ADD CONSTRAINT rol_devri_neden_check CHECK (neden IN ('Rol Sahibine Geçti', 'Bağlı Görev Sona Erdi')) NOT VALID;

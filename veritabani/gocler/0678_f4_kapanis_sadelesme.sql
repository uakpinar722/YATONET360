-- F4 (CEO 26.12.2026, ADM-1 A, ADM-2 A, ADM-3 A; GNL-1): onarım, teslim ve kapanış sadeleşmesi.
-- 1) Firma onarım iş emrini kabul ederken işe başlama ön koşullarını işaretler (firma_on_kosul); hepsi tamamsa iş kendiliğinden başlar, eksikse Teknik Müdüre kart düşer.
-- 2) Kapanış Özeti: teknik kapanış, sigortaya kapanış e-postası ve dosyayı kapatma tek ekranda ve tek onayla (kapanis_kontrolu.tek_onay). Dosya Sorumlusunun
--    "üçüncü taraftan alınan bilgi" cevabı (eski arşive devir ekranındaki soru) kapanış kaydına yazılır; dosya Kapalı olunca arşive devir bu cevapla kendiliğinden yapılır.
-- 3) Dosya performans değerlendirmesi program tarafından doldurulup onaylanabilir (kendiliginden); bu kayıtta değerlendiren kişi yoktur.
-- Eski akışın verileri ve uçları aynen çalışır; yeni sütunlar boş/yanlış değerle başlar.
ALTER TABLE is_emri ADD COLUMN IF NOT EXISTS firma_on_kosul text[];
ALTER TABLE kapanis_kontrolu ADD COLUMN IF NOT EXISTS tek_onay boolean NOT NULL DEFAULT false;
ALTER TABLE kapanis_kontrolu ADD COLUMN IF NOT EXISTS bilgi_iadesi text;
ALTER TABLE kapanis_kontrolu ADD COLUMN IF NOT EXISTS bilgi_iadesi_aciklama text;
ALTER TABLE dosya_performans ADD COLUMN IF NOT EXISTS kendiliginden boolean NOT NULL DEFAULT false;
ALTER TABLE dosya_performans ALTER COLUMN degerlendiren_ref DROP NOT NULL;
ALTER TABLE dosya_performans DROP CONSTRAINT IF EXISTS dosya_performans_degerlendiren_check;
ALTER TABLE dosya_performans ADD CONSTRAINT dosya_performans_degerlendiren_check CHECK (kendiliginden OR degerlendiren_ref IS NOT NULL);

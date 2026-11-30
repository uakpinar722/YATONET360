-- 0537 geri dönüş: onay yetkisi ve gümrük müşaviri talimatı kaldırılır; tür kısıtı, karne parametresi ve ETBİS olayı eski hâline döner.
DELETE FROM durum_sozlugu WHERE kayit_turu = 'onay_yetkisi';
DROP TABLE onay_yetkisi;
DROP TABLE gumruk_musaviri_talimati;
DELETE FROM sablon_metni WHERE tur = 'Aydınlatma';
ALTER TABLE sablon_metni DROP CONSTRAINT sablon_metni_tur_check, ADD CONSTRAINT sablon_metni_tur_check CHECK (tur IN ('Matbu', 'Bildirim', 'Onay'));
DELETE FROM karne_parametresi WHERE gerekce LIKE 'KS-1 (CEO 30.11.2026)%';
UPDATE uyum_kurali SET olay_kodu = NULL WHERE mum_no = 'MUM-031' AND olay_kodu = 'yayin';

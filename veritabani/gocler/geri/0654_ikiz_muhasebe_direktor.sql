-- 0654 geri dönüş: plan satırı yeniden etkin (R01 0646 durumu). Kapanan atama kayıtları ve devir kayıtları geçmiş olarak kalır;
-- atama, CEO'nun İkiz Görev Planını Uygula düğmesiyle yeniden açılır.
UPDATE ikiz_gorev_plani SET aktif = true WHERE asil_rol_adi = 'Hukuk, Risk ve Uyum Direktörü' AND rol_adi = 'Muhasebe ve Finans Uzmanı';

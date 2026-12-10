-- DNT-9: oturumsuz kod uçlarında kötüye kullanım sınırları.
-- Onay bağlantısında yeni kod istemek deneme sayacını sıfırlar; toplam hatalı deneme ayrıca sayılır ve sınırda onay kodla açılmaz.
ALTER TABLE onay_talebi ADD COLUMN toplam_hatali_deneme integer NOT NULL DEFAULT 0 CHECK (toplam_hatali_deneme >= 0);
-- SMS kodu isteği (portal kaydı ve portal telefon girişi) denetim izine yazılır; numara ve adres başına saatlik sınır bu kayıtlardan sayılır.
CREATE INDEX denetim_izi_sms_istegi_nesne ON denetim_izi (nesne_kimligi, olay_zamani DESC) WHERE eylem = 'SMS Kodu İsteği';
CREATE INDEX denetim_izi_sms_istegi_adres ON denetim_izi (kaynak_adres, olay_zamani DESC) WHERE eylem = 'SMS Kodu İsteği';
-- Görüşme ve mağaza bağlantısı ekranda tıklanır; yalnız https adresi kabul edilir (javascript: gibi adresler çalıştırılamaz).
ALTER TABLE toplanti ADD CONSTRAINT toplanti_gorusme_baglantisi_https CHECK (gorusme_baglantisi IS NULL OR gorusme_baglantisi ~* '^https://');
ALTER TABLE mobil_surum ADD CONSTRAINT mobil_surum_magaza_https CHECK (magaza_baglantisi IS NULL OR magaza_baglantisi ~* '^https://');

-- DNT-165: onay kodunun gönderildiği kanal (SMS / e-posta) onay kaydına doğru yazılır; SMS ulaşmayıp kod e-postayla alındığında kayıt "SMS Kodu" görünüyordu.
ALTER TABLE onay_talebi ADD COLUMN kod_kanali text CHECK (kod_kanali IN ('SMS Kodu', 'E-posta Kodu'));
-- DNT-165: portal kayıt kodunda numara başına toplam hatalı deneme sayacı; yeni kod istemek sıfırlamaz (24 saatte 20 hatada kilit).
ALTER TABLE kayit_kodu ADD COLUMN toplam_hatali integer NOT NULL DEFAULT 0, ADD COLUMN son_hata timestamptz;

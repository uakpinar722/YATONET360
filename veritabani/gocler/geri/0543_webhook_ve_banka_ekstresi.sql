-- 0543 geri dönüş: webhook olay kaydı ve banka ekstresi tabloları kaldırılır (aktarılmış hareketler de silinir; yazılan tahsilatlar kalır).
DELETE FROM durum_sozlugu WHERE kayit_turu = 'banka_hareketi';
DROP TABLE banka_hareketi;
DROP TABLE banka_ekstresi;
DROP TABLE entegrasyon_olayi_reddi;
DROP TABLE entegrasyon_olayi;

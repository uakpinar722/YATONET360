-- 0548 geri dönüş: önceki anlamlar
UPDATE durum_sozlugu SET is_anlami = 'Hareket faturaya eşleşti; tahsilat yazıldı.', giris_kosulu = 'Muhasebe ve Finans Müdürü eşleşmeyi onaylayınca' WHERE kayit_turu = 'banka_hareketi' AND durum = 'Onaylandı';
UPDATE durum_sozlugu SET is_anlami = 'Sistem önerisi kabul edilmedi; hareket eşleşmeyi bekliyor.', giris_kosulu = 'Muhasebe ve Finans Müdürü öneriyi gerekçeyle reddedince' WHERE kayit_turu = 'banka_hareketi' AND durum = 'Reddedildi';

-- F5a (CEO 27.12.2026, B1–B10 ve K11 A): Bugün kartları sadeleşir. İş olmayan şey kart olmaz; açık eski kartlar silinmez, kurulumda "Yerine Geçti" ile kapanır.
-- B6: iç ilerleme raporunu program hesaplayıp kendisi yazar; hazırlayanı boş olan rapor programındır (Dosya Sorumlusu isterse değerlendirmesini ekler).
ALTER TABLE ic_ilerleme_raporu ALTER COLUMN hazirlayan_ref DROP NOT NULL;
-- B6: sigorta performans verisini program hesaplar; durum sözlüğündeki giriş/çıkış açıklaması yeni akışa göre yazılır.
UPDATE durum_sozlugu SET cikis_kosulu = 'Program veriyi hesaplayıp yazınca Hazırlanıyor', otomatik_bildirim = NULL WHERE kayit_turu = 'sigorta_performans_raporu' AND durum = 'Veri Bekleniyor';
UPDATE durum_sozlugu SET giris_kosulu = 'Program veriyi yazınca veya onaydan iade edilince' WHERE kayit_turu = 'sigorta_performans_raporu' AND durum = 'Hazırlanıyor';
-- B10: programın kendisinin izleyebildiği veya yapılacak somut işi olmayan periyodik tanımlar silinmez, pasifleşir; nedeni tanımın üstünde yazılı kalır.
ALTER TABLE periyodik_is ADD COLUMN IF NOT EXISTS pasif_gerekcesi text;

-- DNT-Ö3 (CEO 17.12.2026): firmanın çekincesini Dosya Sorumlusu gerekçesiyle kabul ederse iş emri Başlangıç Kontrolüne geçer; reddederse İptal olur ve firma değiştirilir.
UPDATE durum_sozlugu SET izinli_gecisler = ARRAY['Başlangıç Kontrolünde', 'İptal']::text[],
  cikis_kosulu = 'Dosya Sorumlusu çekinceyi gerekçesiyle kabul ederse Başlangıç Kontrolünde; reddederse veya firmanın işi bıraktığını kaydederse İptal'
 WHERE kayit_turu = 'is_emri' AND durum = 'Çekinceli';

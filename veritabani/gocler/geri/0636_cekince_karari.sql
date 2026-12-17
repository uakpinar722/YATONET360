-- 0636 geri dönüş.
UPDATE durum_sozlugu SET izinli_gecisler = ARRAY['İptal']::text[], cikis_kosulu = 'Dosya Sorumlusu firmanın işi bıraktığını kaydederse İptal'
 WHERE kayit_turu = 'is_emri' AND durum = 'Çekinceli';

-- 0648 geri dönüş. Kayıt silinmez: hâlâ bekleyen aktarılmış kartların zinciri ve kademesi denetim izindeki eski değere döner; geri dönüş de denetim izine yazılır.
WITH iz AS (
  SELECT DISTINCT ON (d.nesne_kimligi) d.nesne_kimligi, d.eski_deger FROM denetim_izi d WHERE d.eylem = 'Uzman Son Makam Direktöre Aktarıldı' ORDER BY d.nesne_kimligi, d.kimlik DESC
), geri AS (
  UPDATE is_karti k SET zincir = ARRAY(SELECT jsonb_array_elements_text(i.eski_deger->'zincir')), kademe = (i.eski_deger->>'kademe')::int
  FROM iz i WHERE k.kimlik::text = i.nesne_kimligi AND k.durum IN ('Bekliyor', 'İade Edildi')
  RETURNING k.kimlik, k.tur
)
INSERT INTO denetim_izi (aktor_ref, eylem, nesne_turu, nesne_kimligi, kaynak_kanal, sonuc, gerekce, butunluk_degeri)
SELECT NULL, 'Uzman Son Makam Aktarımı Geri Alındı', g.tur, g.kimlik::text, 'Sistem', 'Başarılı', '0648 geri dönüş', '' FROM geri g;
COMMENT ON COLUMN is_karti.zincir IS NULL;

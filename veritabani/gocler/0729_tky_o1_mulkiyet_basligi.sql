-- K40 TKY-Ö1 (CEO 02.01.2027, karar 123): ONY-11 onay ekranının müşteriye görünen başlığı "Mülkiyet ve Takyidat Beyanı" yerine
-- "Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı" olur. Yeni sürüm yazılır, eski sürüm arşive alınır (Yerine Geçti; silinmez).
-- Verilmiş onaylar eski sürüme bağlı kalır: onay_talebi başlık ve metni açıldığı anda kopyalar, eski kayıtlar değişmez.
-- Kurulum yalnız başlık değişikliğinde sürüm yükseltmediği için sürüm bu göçle yazılır (veri/sablon/onay_ekran_metinleri.tsv de aynı başlıkla güncellendi).
-- Boş kurulumda metin kütüphanesi göçlerden sonra yüklenir; o durumda göç bir şey yapmaz, kurulum yeni başlığı doğrudan yazar.
-- Uygulama içinden düzenlenmiş (hazirlayan_ref dolu) metne dokunulmaz.
WITH son AS (
  SELECT * FROM sablon_metni s WHERE s.kod = 'ONY-11' AND s.dil = 'tr' AND s.durum = 'Yürürlükte' AND s.hazirlayan_ref IS NULL
    AND coalesce(s.degisiklik_gerekcesi, '') NOT LIKE 'TKY-Ö1:%'
  ORDER BY s.surum DESC LIMIT 1
), arsiv AS (
  UPDATE sablon_metni m SET durum = 'Yerine Geçti' FROM son WHERE m.kod = son.kod AND m.dil = son.dil AND m.surum = son.surum RETURNING m.*
)
INSERT INTO sablon_metni (kod, dil, surum, tur, baslik, metin, durum, dugme, dogan_gorev, sahip_rol, onay_dayanagi, degisiklik_gerekcesi, yayim_zamani, hukuki, yerlesim)
SELECT a.kod, a.dil,
  'R' || lpad(((SELECT max(coalesce(nullif(regexp_replace(x.surum, '\D', '', 'g'), ''), '0')::int) FROM sablon_metni x WHERE x.kod = a.kod AND x.dil = a.dil) + 1)::text, 2, '0'),
  a.tur, 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı', a.metin, 'Yürürlükte', a.dugme, a.dogan_gorev, a.sahip_rol,
  'CEO kararı 02.01.2027 (123), TKY-Ö1', 'TKY-Ö1: müşteriye görünen başlıkta "Takyidat" yerine sade karşılık; metin aynı', now(), a.hukuki, a.yerlesim
FROM arsiv a;

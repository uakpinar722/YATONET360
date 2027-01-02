-- K41 TKY-Ö2 (CEO 02.01.2027, karar 125): ONY-11 beyan metnindeki "haciz veya takyidat" (tr) ile İngilizce başlık ve metindeki "encumbrance" sade karşılıkla değişir:
-- tr metin "ve varsa yat üzerindeki kısıtlamaları (rehin, haciz vb.) ve lehtar bilgisini"; en başlık "Declaration of Ownership and Restrictions on the Yacht",
-- en metin "any restrictions on the yacht (mortgage, attachment etc.)". ONY-12/13 metinlerinde bu sözcük yoktur; onlara dokunulmaz.
-- Yeni sürüm yazılır, eski sürüm arşive alınır (Yerine Geçti; silinmez). Verilmiş onaylar eski sürüme bağlı kalır: onay_talebi başlık ve metni açıldığı anda kopyalar.
-- veri/sablon/onay_ekran_metinleri.tsv aynı metinle güncellendi; kurulum metni aynı bulduğundan ayrıca sürüm yazmaz. Boş kurulumda kütüphane göçlerden sonra yüklenir, göç bir şey yapmaz.
-- Uygulama içinden düzenlenmiş (hazirlayan_ref dolu) metne dokunulmaz. Tekrar çalıştırmada yeni sürüm yazılmaz (yürürlükteki sürüm zaten TKY-Ö2 sürümüdür).
WITH son AS (
  SELECT DISTINCT ON (s.dil) s.* FROM sablon_metni s
  WHERE s.kod = 'ONY-11' AND s.dil IN ('tr', 'en') AND s.durum = 'Yürürlükte' AND s.hazirlayan_ref IS NULL AND coalesce(s.degisiklik_gerekcesi, '') NOT LIKE 'TKY-Ö2:%'
  ORDER BY s.dil, s.surum DESC
), arsiv AS (
  UPDATE sablon_metni m SET durum = 'Yerine Geçti' FROM son WHERE m.kod = son.kod AND m.dil = son.dil AND m.surum = son.surum RETURNING m.*
)
INSERT INTO sablon_metni (kod, dil, surum, tur, baslik, metin, durum, dugme, dogan_gorev, sahip_rol, onay_dayanagi, degisiklik_gerekcesi, yayim_zamani, hukuki, yerlesim)
SELECT a.kod, a.dil,
  'R' || lpad(((SELECT max(coalesce(nullif(regexp_replace(x.surum, '\D', '', 'g'), ''), '0')::int) FROM sablon_metni x WHERE x.kod = a.kod AND x.dil = a.dil) + 1)::text, 2, '0'),
  a.tur,
  CASE a.dil WHEN 'en' THEN 'Declaration of Ownership and Restrictions on the Yacht' ELSE a.baslik END,
  CASE a.dil
    WHEN 'en' THEN replace(a.metin, 'any attachment or encumbrance and the loss payee', 'any restrictions on the yacht (mortgage, attachment etc.) and the loss payee')
    ELSE replace(a.metin, 've varsa haciz veya takyidat ile lehtar bilgisini', 've varsa yat üzerindeki kısıtlamaları (rehin, haciz vb.) ve lehtar bilgisini') END,
  'Yürürlükte', a.dugme, a.dogan_gorev, a.sahip_rol,
  'CEO kararı 02.01.2027 (125), TKY-Ö2', 'TKY-Ö2: müşteriye görünen metinde "takyidat/encumbrance" yerine sade karşılık', now(), a.hukuki, a.yerlesim
FROM arsiv a;

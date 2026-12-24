-- 0666 geri dönüş: birim_gocu_0666'daki eski değerler yazılır; saklama tablosu kaldırılır.
UPDATE rol r SET rol_sahibi_birim = g.eski FROM birim_gocu_0666 g WHERE g.tablo = 'rol' AND g.kimlik = r.kimlik;
UPDATE butce_talebi t SET birim = g.eski FROM birim_gocu_0666 g WHERE g.tablo = 'butce_talebi' AND g.kimlik = t.kimlik::text;
UPDATE eposta_kutusu k SET birimler = string_to_array(split_part(g.eski, '#', 1), '|'), ek_roller = coalesce(string_to_array(nullif(split_part(g.eski, '#', 2), ''), '|'), '{}') FROM birim_gocu_0666 g WHERE g.tablo = 'eposta_kutusu' AND g.kimlik = k.kod;
UPDATE uygunsuzluk u SET direktor_sorumlu_birim = g.eski FROM birim_gocu_0666 g WHERE g.tablo = 'uygunsuzluk' AND g.kimlik = u.kimlik::text;
UPDATE kapsamli_kok_neden u SET sorumlu_birim = g.eski FROM birim_gocu_0666 g WHERE g.tablo = 'kapsamli_kok_neden' AND g.kimlik = u.kimlik::text;
UPDATE duyuru u SET hedef_birimler = string_to_array(g.eski, '|') FROM birim_gocu_0666 g WHERE g.tablo = 'duyuru' AND g.kimlik = u.kimlik::text;
UPDATE harita_katmani u SET firma_adi_gorunur = g.eski FROM birim_gocu_0666 g WHERE g.tablo = 'harita_katmani' AND g.kimlik = u.katman;
DROP TABLE birim_gocu_0666;

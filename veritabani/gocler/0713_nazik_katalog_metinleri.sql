-- SDE-5 (CEO 01.01.2027, karar 106 A): emir kipli üç onaylı katalog metni nazik dile geçer. Var olan sürümleme düzeniyle yeni sürüm (R01) yürürlüğe girer,
-- önceki sürüm "Yerine Geçti" olur; metin sahibi ve türü önceki sürümden taşınır. Metin kayıtlı değilse (yeni kurulum) hiçbir şey yapılmaz.
INSERT INTO sablon_metni (kod, dil, surum, tur, baslik, metin, durum, sahip_rol, degisiklik_gerekcesi, onay_dayanagi, yayim_zamani, hukuki, dugme, dogan_gorev, yerlesim)
SELECT m.kod, m.dil, 'R' || lpad((substring(m.surum from 2)::int + 1)::text, 2, '0'), m.tur, m.baslik, replace(m.metin, s.eski, s.yeni), 'Yürürlükte', m.sahip_rol,
  'SDE-5: dış kullanıcıya giden metin emir kipinden nazik dile geçti', 'CEO kararı (106) SDE-5, 01.01.2027', now(), m.hukuki, m.dugme, m.dogan_gorev, m.yerlesim
FROM sablon_metni m JOIN (VALUES ('FR-KLT-017-1', 'tr', 'lütfen bize [e-posta] adresinden veya [telefon] numarasından ulaşınız.', 'bize [e-posta] adresinden veya [telefon] numarasından ulaşmanızı rica ederiz.'), ('BLD-98', 'tr', 'Can tehlikesinde 112''yi arayınız.', 'Acil durumlarda lütfen 112''yi arayınız.'), ('BLD-110', 'tr', 'bu mesajı dikkate almayınız.', 'bu mesajı dikkate almamanızı rica ederiz.')) AS s(kod, dil, eski, yeni) ON s.kod = m.kod AND s.dil = m.dil
WHERE m.durum = 'Yürürlükte' AND m.surum ~ '^R\d+$' AND position(s.eski in m.metin) > 0
  AND m.surum = (SELECT max(x.surum) FROM sablon_metni x WHERE x.kod = m.kod AND x.dil = m.dil);
UPDATE sablon_metni m SET durum = 'Yerine Geçti' FROM (VALUES ('FR-KLT-017-1', 'tr', 'lütfen bize [e-posta] adresinden veya [telefon] numarasından ulaşınız.', 'bize [e-posta] adresinden veya [telefon] numarasından ulaşmanızı rica ederiz.'), ('BLD-98', 'tr', 'Can tehlikesinde 112''yi arayınız.', 'Acil durumlarda lütfen 112''yi arayınız.'), ('BLD-110', 'tr', 'bu mesajı dikkate almayınız.', 'bu mesajı dikkate almamanızı rica ederiz.')) AS s(kod, dil, eski, yeni)
WHERE s.kod = m.kod AND s.dil = m.dil AND m.durum = 'Yürürlükte' AND position(s.eski in m.metin) > 0
  AND EXISTS (SELECT 1 FROM sablon_metni y WHERE y.kod = m.kod AND y.dil = m.dil AND y.surum > m.surum AND y.durum = 'Yürürlükte');

-- YG-676, YG-722, YG-1581: şirket iletişim bilgileri; değerler CEO onaylı kurumsal kimlik belgelerindendir (KURUMSAL KİMLİK 05 e-posta imzası, 06 kartvizit; portal@ K-228 B1).
INSERT INTO sirket_bilgisi (anahtar, deger) VALUES
  ('web_adresi', 'www.limitglobalmarine.com.tr'),
  ('mersis_no', '0609148305300001'),
  ('ticaret_sicil_no', '1165621'),
  ('portal_eposta', 'portal@limitglobalmarine.com.tr')
ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger;

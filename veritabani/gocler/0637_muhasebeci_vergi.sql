-- MC-1, MC-8, MC-9 (muhasebeci görüşü, CEO 17.12.2026): sigortaya doğrudan onarım faturasında varsayılan 7/10 KDV tevkifatı (KDV GUT I/C-2.1.3.2.3),
-- kısmi tevkifat fatura düzenleme sınırı (VUK; KDV dahil TL, yıllık; 0 = girilmedi), bedelli belge damga vergisi ve serbest meslek stopaj oranları.
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('sigorta_tevkifat_pay', 7, 'Sigorta şirketine doğrudan kesilen onarım faturasında KDV tevkifatı payı (sigortacı profili yoksa); MC-1'),
  ('sigorta_tevkifat_payda', 10, 'Sigorta şirketine doğrudan kesilen onarım faturasında KDV tevkifatı paydası; MC-1'),
  ('tevkifat_fatura_siniri_tl', 0, 'Kısmi KDV tevkifatı fatura düzenleme sınırı (KDV dahil TL, VUK, yıllık); bu tutarı aşmayan işlemde tevkifat uygulanmaz. 0 = girilmedi; MC-1'),
  ('sozlesme_damga_binde', 9.48, 'Islak veya e-imzalı bedelli sözleşme, teklif kabulü ve iş emri damga vergisi oranı (binde, KDV hariç tutar üzerinden); MC-8'),
  ('stopaj_serbest_meslek_yuzde', 20, 'Gerçek kişi serbest meslek ödemelerinde gelir vergisi stopajı (brüt üzerinden, %); MC-9')
ON CONFLICT (kod) DO NOTHING;

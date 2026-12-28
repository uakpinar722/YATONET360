-- FKL-K4 (0684) doğrulaması: sütun açıklaması yeni anlamı yazar; üst sınırı aşmayan (fiyat aralığı içinde veya alt sınırın altında) kartelalı firma kalemi işaretli kalmaz.
WITH p AS (SELECT (SELECT deger FROM sistem_parametresi WHERE kod = 'bant_orani') bant, (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_sabit') sabit,
    (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_ref_boy') rb, (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_ref_genislik') rg, (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_ref_derinlik') rd,
    (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_azami_boy') azami, (SELECT surum FROM kartela_surumu ORDER BY durum = 'Yürürlükte' DESC, surum DESC LIMIT 1) sur),
h AS (SELECT x.kimlik, x.birim_fiyat_eur f, p.bant,
    CASE WHEN s.kartela_kodu NOT IN ('STABILITE-01.05.01-01', 'YENILEME-01.03.01-01', 'ATIK-01.04.01-02') THEN m.maliyet_eur
      WHEN y.tam_boy_m > 0 AND y.genislik_m > 0 AND y.derinlik_m > 0 AND y.tam_boy_m < p.azami
        THEN round(m.maliyet_eur * ((y.tam_boy_m * y.tam_boy_m * y.genislik_m * y.derinlik_m) / 2 + p.sabit) / ((p.rb * p.rb * p.rg * p.rd) / 2 + p.sabit), 2) END mal
  FROM firma_fiyat_kalemi x JOIN firma_fiyat_teklifi t ON t.kimlik = x.teklif_ref JOIN kapsam_satiri s ON s.kimlik = x.satir_ref CROSS JOIN p
  JOIN kartela_kalemi m ON m.kod = s.kartela_kodu AND m.surum = p.sur JOIN dosya d ON d.kimlik = t.dosya_ref LEFT JOIN yat y ON y.kimlik = d.yat_ref)
SELECT NOT EXISTS (SELECT 1 FROM h JOIN firma_fiyat_kalemi x ON x.kimlik = h.kimlik WHERE x.aralik_disi AND h.mal IS NOT NULL AND h.f <= round(h.mal * (1 + h.bant), 2))
   AND coalesce(col_description('firma_fiyat_kalemi'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'firma_fiyat_kalemi'::regclass AND attname = 'aralik_disi')), '') LIKE 'FKL-K4:%' AS tamam,
  'FKL-K4: fiyat aralığı işareti yalnız üst sınır aşımında' AS ad;

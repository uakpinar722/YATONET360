-- FKL-K4 (CEO 28.12.2026): Çözüm Ortağının teklif kaleminde fiyat aralığı (kartela maliyeti ± bant oranı) uyarısı yalnız ÜST SINIR aşıldığında verilir; alt sınırın
-- altındaki fiyat için uyarı ve işaret yoktur. firma_fiyat_kalemi.aralik_disi bundan sonra "üst sınırı aşan" anlamındadır (teklif.ts firmaAralikIsaretle).
-- Önceki kuralla yalnız alt sınırın altında kaldığı için işaretlenmiş kalemlerin işareti kaldırılır. Hesap uygulamayla aynıdır: yürürlükteki kartela sürümü,
-- GMO tarifeli kalemde yatın boyutlarından hesaplanan maliyet; boyut yoksa kalem değişmez. Kayıt silinmez.
WITH p AS (SELECT (SELECT deger FROM sistem_parametresi WHERE kod = 'bant_orani') bant, (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_sabit') sabit,
    (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_ref_boy') rb, (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_ref_genislik') rg, (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_ref_derinlik') rd,
    (SELECT deger FROM sistem_parametresi WHERE kod = 'gmo_azami_boy') azami, (SELECT surum FROM kartela_surumu ORDER BY durum = 'Yürürlükte' DESC, surum DESC LIMIT 1) sur),
h AS (SELECT x.kimlik, x.birim_fiyat_eur f, p.bant,
    CASE WHEN s.kartela_kodu NOT IN ('STABILITE-01.05.01-01', 'YENILEME-01.03.01-01', 'ATIK-01.04.01-02') THEN m.maliyet_eur
      WHEN y.tam_boy_m > 0 AND y.genislik_m > 0 AND y.derinlik_m > 0 AND y.tam_boy_m < p.azami
        THEN round(m.maliyet_eur * ((y.tam_boy_m * y.tam_boy_m * y.genislik_m * y.derinlik_m) / 2 + p.sabit) / ((p.rb * p.rb * p.rg * p.rd) / 2 + p.sabit), 2) END mal
  FROM firma_fiyat_kalemi x JOIN firma_fiyat_teklifi t ON t.kimlik = x.teklif_ref JOIN kapsam_satiri s ON s.kimlik = x.satir_ref CROSS JOIN p
  JOIN kartela_kalemi m ON m.kod = s.kartela_kodu AND m.surum = p.sur JOIN dosya d ON d.kimlik = t.dosya_ref LEFT JOIN yat y ON y.kimlik = d.yat_ref)
UPDATE firma_fiyat_kalemi x SET aralik_disi = false FROM h WHERE x.kimlik = h.kimlik AND x.aralik_disi AND h.mal IS NOT NULL AND h.f <= round(h.mal * (1 + h.bant), 2);
COMMENT ON COLUMN firma_fiyat_kalemi.aralik_disi IS 'FKL-K4: kartelalı kalemde firma birim fiyatı fiyat aralığının (kartela maliyeti × (1 + bant oranı)) üst sınırını aşıyor; alt sınırın altı işaretlenmez';

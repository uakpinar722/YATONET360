-- 0731 geri dönüş: hâlâ bekleyen (yanıtlanmamış) yenilenmiş taleplerin başlık, metin ve belge adı arşivdeki en son eski metinle geri yazılır; bildirim başlığı eski adına döner.
-- Kayıt silinmez: arşiv satırları ve denetim izi yerinde kalır, geri dönüş ayrıca denetim izine yazılır. Tablo açıklaması "geri alındı" olur (doğrulama düşer).
WITH son AS (
  SELECT DISTINCT ON (a.onay_talebi_ref) a.onay_talebi_ref, a.baslik, a.metin, a.belge_adi FROM onay_talebi_metin_arsivi a
  WHERE a.gerekce LIKE 'TKY-Ö3%' ORDER BY a.onay_talebi_ref, a.arsiv_zamani DESC
), geri AS (
  UPDATE onay_talebi t SET baslik = s.baslik, metin = s.metin, belge_adi = s.belge_adi
  FROM son s WHERE t.kimlik = s.onay_talebi_ref AND t.durum = 'Bekliyor'
  RETURNING t.kimlik, s.belge_adi eski_ad, s.baslik eski_baslik
), bildirim_adi AS (
  UPDATE bildirim b SET baslik = 'Onayınızı Bekliyor: ' || coalesce(g.eski_ad, g.eski_baslik)
  FROM geri g WHERE b.olay_anahtari = 'onay-bag:' || g.kimlik::text AND b.baslik LIKE 'Onayınızı Bekliyor: %'
  RETURNING b.kimlik
)
INSERT INTO denetim_izi (aktor_ref, eylem, nesne_turu, nesne_kimligi, eski_deger, yeni_deger, kaynak_kanal, sonuc, gerekce, butunluk_degeri)
SELECT NULL, 'Onay Metni Yenilendi', 'Onay Talebi', g.kimlik::text, NULL, jsonb_build_object('baslik', g.eski_baslik, 'belge_adi', g.eski_ad), 'Sistem', 'Başarılı', '0731 geri dönüşü: TKY-Ö3 yenilemesi geri alındı; eski metin arşivden geri yazıldı.', ''
FROM geri g;
COMMENT ON TABLE onay_talebi_metin_arsivi IS '0731 geri alındı; arşiv satırları korunur';

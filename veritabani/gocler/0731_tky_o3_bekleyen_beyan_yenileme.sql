-- K42 TKY-Ö3 (CEO 02.01.2027, karar 127): eski ONY-11 metniyle açılmış ve henüz yanıtlanmamış (Bekliyor) mülkiyet beyanı talepleri yeni metinle yenilenir.
-- Talebin kendisi aynı kalır: aynı kayıt, aynı bağlantı (belirteç), aynı son geçerlilik ve aynı yerde görünür; yat sahibine yeni bildirim, e-posta ya da SMS gitmez.
-- Eski metin silinmez: talebin eski başlığı, metni ve belge adı onay_talebi_metin_arsivi tablosuna yazılır; her yenileme denetim izine "Onay Metni Yenilendi" olarak düşer.
-- Aynı talebe bağlı "Onayınızı Bekliyor: …" bildiriminin başlığı yeni belge adıyla yazılır (okunma ve gizlenme durumu değişmez, yeni bildirim açılmaz).
-- Yeni metin 0730 ile yürürlüğe giren TKY-Ö2 metnidir: tr "ve varsa yat üzerindeki kısıtlamaları (rehin, haciz vb.) ve lehtar bilgisini", başlık
-- "Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı"; en "any restrictions on the yacht (mortgage, attachment etc.) and the loss payee", başlık
-- "Declaration of Ownership and Restrictions on the Yacht". Verilmiş (Onaylandı, Reddedildi) ve kapanmış talepler eski sürüme bağlı kalır; onlara dokunulmaz.
-- Tekrar çalıştırmada eski metinli bekleyen talep kalmadığından bir şey yapmaz. Geri dönüş arşivden eski metni geri yazar (kayıt silinmez).
CREATE TABLE IF NOT EXISTS onay_talebi_metin_arsivi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  onay_talebi_ref uuid NOT NULL REFERENCES onay_talebi (kimlik),
  baslik text NOT NULL, metin text NOT NULL, belge_adi text,
  gerekce text NOT NULL,
  arsiv_zamani timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS onay_talebi_metin_arsivi_talep ON onay_talebi_metin_arsivi (onay_talebi_ref);
COMMENT ON TABLE onay_talebi_metin_arsivi IS 'TKY-Ö3: yenilenen bekleyen onay taleplerinin eski metni (silinmez)';
GRANT SELECT, INSERT ON onay_talebi_metin_arsivi TO yatonet_uygulama;

WITH eski AS (
  SELECT t.kimlik, t.dil, t.baslik, t.metin, t.belge_adi FROM onay_talebi t
  WHERE t.ony_kod = 'ONY-11' AND t.durum = 'Bekliyor'
    AND (t.metin LIKE '%ve varsa haciz veya takyidat ile lehtar bilgisini%' OR t.metin LIKE '%any attachment or encumbrance and the loss payee%'
      OR t.baslik IN ('Mülkiyet ve Takyidat Beyanı', 'Ownership and Encumbrance Declaration') OR t.belge_adi IN ('Mülkiyet ve Takyidat Beyanı', 'Ownership and Encumbrance Declaration'))
  FOR UPDATE
), arsiv AS (
  INSERT INTO onay_talebi_metin_arsivi (onay_talebi_ref, baslik, metin, belge_adi, gerekce)
  SELECT kimlik, baslik, metin, belge_adi, 'TKY-Ö3 (karar 127): eski ONY-11 metni; bekleyen talep yeni metinle yenilendi' FROM eski RETURNING onay_talebi_ref
), yeni AS (
  UPDATE onay_talebi t SET
    baslik = CASE e.dil WHEN 'en' THEN 'Declaration of Ownership and Restrictions on the Yacht' ELSE 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı' END,
    metin = CASE e.dil WHEN 'en' THEN replace(e.metin, 'any attachment or encumbrance and the loss payee', 'any restrictions on the yacht (mortgage, attachment etc.) and the loss payee')
      ELSE replace(e.metin, 've varsa haciz veya takyidat ile lehtar bilgisini', 've varsa yat üzerindeki kısıtlamaları (rehin, haciz vb.) ve lehtar bilgisini') END,
    belge_adi = CASE WHEN e.belge_adi IS NULL OR e.belge_adi IN ('Mülkiyet ve Takyidat Beyanı', 'Ownership and Encumbrance Declaration', e.baslik)
      THEN CASE e.dil WHEN 'en' THEN 'Declaration of Ownership and Restrictions on the Yacht' ELSE 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı' END ELSE e.belge_adi END
  FROM eski e WHERE t.kimlik = e.kimlik AND e.kimlik IN (SELECT onay_talebi_ref FROM arsiv)
  RETURNING t.kimlik, e.belge_adi eski_ad, t.belge_adi yeni_ad, e.baslik eski_baslik, t.baslik yeni_baslik
), bildirim_adi AS (
  UPDATE bildirim b SET baslik = 'Onayınızı Bekliyor: ' || y.yeni_ad
  FROM yeni y WHERE b.olay_anahtari = 'onay-bag:' || y.kimlik::text AND b.baslik = 'Onayınızı Bekliyor: ' || coalesce(y.eski_ad, y.eski_baslik)
  RETURNING b.kimlik
)
INSERT INTO denetim_izi (aktor_ref, eylem, nesne_turu, nesne_kimligi, eski_deger, yeni_deger, kaynak_kanal, sonuc, gerekce, butunluk_degeri)
SELECT NULL, 'Onay Metni Yenilendi', 'Onay Talebi', y.kimlik::text, jsonb_build_object('baslik', y.eski_baslik, 'belge_adi', y.eski_ad), jsonb_build_object('baslik', y.yeni_baslik, 'belge_adi', y.yeni_ad),
  'Sistem', 'Başarılı', 'TKY-Ö3 (karar 127): bekleyen mülkiyet beyanı talebi ONY-11 yeni metniyle yenilendi; eski metin onay_talebi_metin_arsivi tablosunda, bağlantı ve süre aynen, yeni bildirim gönderilmedi.', ''
FROM yeni y;

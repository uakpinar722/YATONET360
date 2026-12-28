-- FKL-K6 (CEO 28.12.2026): Diğer (Kartelada Yok) kalemine program ana, alt ve tali branş önerisi getirir; öneri Operasyon Müdürü ve Teknik Müdürün ortak onayıyla
-- kartelaya işlenir (YG-188 Ticari İşler Direktörü onayının yerine geçer). Kuyruk kaydına program önerisi ve maliyet önerisi, kart önerisine iki makamın onayı yazılır.
-- Yeni durum değeri eklenmez (kart önerisi Onayda / Eklendi / Reddedildi; kuyruk Kuyrukta / Öneri Hazırlandı / Kataloğa Eklendi / Kataloğa Alınmadı).
ALTER TABLE katalog_gelistirme_kaydi ADD COLUMN IF NOT EXISTS oneriler jsonb, ADD COLUMN IF NOT EXISTS maliyet_onerisi_eur numeric(12,2) CHECK (maliyet_onerisi_eur > 0), ADD COLUMN IF NOT EXISTS maliyet_kaynagi text;
ALTER TABLE kart_onerisi ADD COLUMN IF NOT EXISTS om_onay_ref text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN IF NOT EXISTS om_onay_zamani timestamptz,
  ADD COLUMN IF NOT EXISTS tm_onay_ref text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN IF NOT EXISTS tm_onay_zamani timestamptz,
  ADD COLUMN IF NOT EXISTS red_gerekcesi text, ADD COLUMN IF NOT EXISTS reddeden_rol text, ADD COLUMN IF NOT EXISTS maliyet_kaynagi text;
COMMENT ON COLUMN kart_onerisi.om_onay_zamani IS 'FKL-K6: Operasyon Müdürü ortak onayı; Teknik Müdür onayıyla birlikte kalem kartelaya eklenir';
UPDATE durum_sozlugu SET giris_kosulu = 'Teknik Uzman öneri hazırlayınca veya Diğer kalem için Operasyon Müdürü ya da Teknik Müdür program önerisini onaylayınca (FKL-K6)',
  cikis_kosulu = 'Operasyon Müdürü ve Teknik Müdür ikisi de onaylayınca Eklendi; biri gerekçeyle reddederse Reddedildi', yetkili_rol = 'Operasyon Müdürü',
  otomatik_bildirim = 'Kartela Önerileri kartı Operasyon Müdürü ve Teknik Müdür rollerine'
  WHERE kayit_turu = 'kart_onerisi' AND durum = 'Onayda';

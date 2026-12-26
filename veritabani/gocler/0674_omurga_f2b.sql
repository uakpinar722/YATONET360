-- F2b (CEO 26.12.2026, OMG-3 A): eksper VEYA sigorta şirketinden birinin teklif onayı yeterlidir. Onayı kimin verdiği (Sigorta Şirketi / Eksper) onay kaydında tutulur;
-- kişi (onaylayan_yetkili), zaman (onay_tarihi) ve kanal (onay_kanali) zaten kayıtlıdır. Süre dolumu kabulünde onaylayan yoktur (boş kalır).
-- Mevcut kayıtlar: portal onayını veren hesap sigorta şirketi kullanıcısı değil de dosyanın eksperiyse Eksper, diğer onaylar Sigorta Şirketi sayılır.
ALTER TABLE sigorta_onayi ADD COLUMN IF NOT EXISTS onaylayan_taraf text CHECK (onaylayan_taraf IN ('Sigorta Şirketi', 'Eksper'));
UPDATE sigorta_onayi so SET onaylayan_taraf = CASE
    WHEN so.onay_kanali = 'YATONET 360' AND NOT EXISTS (SELECT 1 FROM sigorta_kullanici k WHERE k.kullanici_ref = so.kaydi_yapan_ref)
      AND EXISTS (SELECT 1 FROM dosya_tarafi e WHERE e.dosya_ref = so.dosya_ref AND e.taraf_rolu = 'Eksper' AND e.kullanici_ref = so.kaydi_yapan_ref) THEN 'Eksper'
    ELSE 'Sigorta Şirketi' END
  WHERE so.onaylayan_taraf IS NULL AND so.onay_kanali <> 'Çerçeve Sözleşme Süresi';
COMMENT ON COLUMN sigorta_onayi.onaylayan_taraf IS 'F2b OMG-3 A: teklifi onaylayan taraf (Sigorta Şirketi veya Eksper); süre dolumunda boş';

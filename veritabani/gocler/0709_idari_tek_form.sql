-- SDL-M8 (CEO 31.12.2026, karar 105): idari talep ve sipariş tek form. Bütçe içinde ve eşiğe kadar talep kendiliğinden onaylanır; eşik sistem parametresidir
-- (program parametre yoksa aynı varsayılanla çalışır). Talep eden tahmini tutarı isteğe bağlı yazar; yazılmazsa ihtiyaç onayı silsilede aynen yürür.
ALTER TABLE idari_talep ADD COLUMN IF NOT EXISTS tahmini_tutar_eur numeric(14,2) CHECK (tahmini_tutar_eur > 0);
COMMENT ON COLUMN idari_talep.tahmini_tutar_eur IS 'SDL-M8 (0709): talep edenin yazdığı tahmini tutar (EUR); eşik ve bütçe içindeyse ihtiyaç onayı kendiliğinden verilir';
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('idari_talep_otomatik_onay_esik_eur', 1000, 'SDL-M8: bu tutara (EUR, KDV hariç) kadar ve onaylı idari bütçe içinde kalan idari talep ve sipariş kendiliğinden onaylanır; siparişte aynı tedarikçiye son 30 gün toplamı sayılır, tedarikçinin banka hesabı teyitli olmalı ve siparişi hazırlayan talep eden olmamalıdır')
ON CONFLICT (kod) DO NOTHING;

-- SDL-2 (CEO 31.12.2026, "Hepsi A"; SDL-K10…K16 ek kararları): hedef akışın eşikleri sistem parametresidir; program parametre yoksa aynı varsayılanla çalışır.
-- SDL-K1: programın ürettiği şablon dış yazı (sigortaya, eksperine, yat sahibine) çift teyitsiz kendiliğinden gider; gönderen ilk süre içinde "Geri Çek" der.
--         Geri çekilen gönderim "Geri Çekildi" durumuna geçer; alıcıya geri çekme yazısı gider.
-- SDL-K5: teknik kabulde ikinci imza yalnız riskli dosyada (öncelik Kritik ya da iş emri toplamı eşiğin üstü) istenir.
-- SDL-K12: Ticari İşler Direktörünün parasal onayı yalnız bant dışı kalemde veya toplam eşiği aşınca istenir.
-- SDL-K16: ödeme talimatında Ticari İşler Direktörü onayı yalnız eşik üstü ödemede istenir.
ALTER TABLE sigorta_gonderim DROP CONSTRAINT IF EXISTS sigorta_gonderim_durum_check;
ALTER TABLE sigorta_gonderim ADD CONSTRAINT sigorta_gonderim_durum_check CHECK (durum IN ('Teyit Bekliyor', 'Birinci Teyit', 'Gönderildi', 'İptal', 'Geri Çekildi'));
ALTER TABLE sigorta_gonderim ADD COLUMN IF NOT EXISTS otomatik boolean NOT NULL DEFAULT false;
ALTER TABLE sigorta_gonderim ADD COLUMN IF NOT EXISTS geri_cekme_zamani timestamptz;
COMMENT ON COLUMN sigorta_gonderim.otomatik IS 'SDL-K1 (0703): şablon yazı çift teyitsiz kendiliğinden gönderildi';
COMMENT ON COLUMN sigorta_gonderim.geri_cekme_zamani IS 'SDL-K1 (0703): gönderenin Geri Çek dediği an';
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
VALUES ('sigorta_gonderim', 'Geri Çekildi', 'Kayıt sahibi tarafından sonuçlanmadan geri alındı.', 'Kendiliğinden gönderilen şablon yazıda Dosya Sorumlusu geri çekme süresi içinde gerekçeyle Geri Çek der (SDL-K1)', 'Son durum; değişmez', 'Dosya Sorumlusu', '{}'::text[], true, false, NULL, NULL)
ON CONFLICT (kayit_turu, durum) DO NOTHING;
UPDATE durum_sozlugu SET izinli_gecisler = array_append(izinli_gecisler, 'Geri Çekildi') WHERE kayit_turu = 'sigorta_gonderim' AND durum = 'Gönderildi' AND NOT 'Geri Çekildi' = ANY (izinli_gecisler);
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('dis_gonderim_geri_cekme_dk', 60, 'SDL-K1: kendiliğinden giden şablon dış yazıyı gönderenin geri çekebileceği süre (dakika)'),
  ('teknik_kabul_ikinci_imza_esik_eur', 10000, 'SDL-K5: teknik kabulde ikinci imzanın istendiği iş emri toplamı eşiği (EUR, KDV hariç); Kritik öncelikte her tutarda istenir'),
  ('teklif_parasal_onay_esik_eur', 5000, 'SDL-K12: bant içi teklifte Ticari İşler Direktörü parasal onayının istendiği toplam eşiği (EUR, KDV hariç); bant dışı kalemde her tutarda istenir'),
  ('odeme_talimati_tid_esik_eur', 5000, 'SDL-K16: ödeme talimatında Ticari İşler Direktörü onayının istendiği tutar eşiği (EUR)')
ON CONFLICT (kod) DO NOTHING;

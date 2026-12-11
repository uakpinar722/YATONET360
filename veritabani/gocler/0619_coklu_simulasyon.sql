-- SIM-2 (CEO 11.12.2026): çoklu simülasyon eğitimi. Eğitmen senaryo seçer, senaryodaki her rolü bir personele atar; her adımı yalnız o rolün kişisi yanıtlar, diğerleri izler.
CREATE TABLE egitim_oturumu (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  senaryo_kod text NOT NULL REFERENCES egitim_senaryosu (kod),
  kuran_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  durum text NOT NULL DEFAULT 'Sürüyor' CHECK (durum IN ('Sürüyor', 'Tamamlandı', 'İptal')),
  adim integer NOT NULL DEFAULT 0,
  cevaplar jsonb NOT NULL DEFAULT '[]',
  baslangic timestamptz NOT NULL DEFAULT now(),
  bitis timestamptz
);
CREATE TABLE egitim_oturum_katilimci (
  oturum_ref uuid NOT NULL REFERENCES egitim_oturumu (kimlik),
  rol text NOT NULL,
  kullanici_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  puan integer NOT NULL DEFAULT 0,
  azami integer NOT NULL DEFAULT 0,
  PRIMARY KEY (oturum_ref, rol)
);
CREATE INDEX egitim_oturum_katilimci_kisi ON egitim_oturum_katilimci (kullanici_ref);
CREATE TRIGGER egitim_oturumu_iz AFTER UPDATE OR DELETE ON egitim_oturumu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER egitim_oturum_katilimci_iz AFTER UPDATE OR DELETE ON egitim_oturum_katilimci FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON egitim_oturumu, egitim_oturum_katilimci TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'egitim_oturumu', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'Sistem', d.gecis, false, false, NULL, NULL
FROM (VALUES ('Sürüyor', 'Çoklu simülasyon oturumu sürüyor.', 'Eğitmen oturumu kurunca', 'Son adım yanıtlanınca Tamamlandı; eğitmen iptal ederse İptal', ARRAY['Tamamlandı', 'İptal']::text[]),
             ('Tamamlandı', 'Oturum tamamlandı; katılımcı sonuçları kaydedildi.', 'Son adım yanıtlanınca', 'Yok', '{}'::text[]),
             ('İptal', 'Kayıt sonuçlanmadan geçersiz kılındı; sonuç doğurmaz.', 'Eğitmen oturumu iptal edince', 'Yok', '{}'::text[])) d(durum, anlam, giris, cikis, gecis)
ON CONFLICT DO NOTHING;

-- YG-1109: değişiklik izi (kayit_iz) tüm iş tablolarına genişletilir; yalnız izin kendisi, oturum ve güvenlik kodları ile yüksek hacimli teknik kayıtlar (nabız, sayaç, ölçüm, konum, göç) dışarıda kalır.
CREATE TABLE degisiklik_izi_disi (tablo text PRIMARY KEY, neden text NOT NULL);
INSERT INTO degisiklik_izi_disi (tablo, neden) VALUES
  ('kayit_degisikligi', 'İzin kendisi'), ('denetim_izi', 'Zincirli işlem izi'), ('denetim_izi_ayiklama', 'İz yönetimi'), ('sema_gocu', 'Göç kaydı'),
  ('oturum', 'Oturum; giriş ve çıkış denetim izinde'), ('sms_kodu', 'Tek kullanımlık kod'), ('parola_sifirlama', 'Tek kullanımlık belirteç'), ('islem_anahtari', 'Tekrar koruması'),
  ('sistem_nabzi', 'Teknik ölçüm'), ('calisma_nabzi', 'Teknik ölçüm'), ('istek_olcumu', 'Teknik ölçüm'), ('kayit_sayaci', 'Sayaç'), ('numara_sayaci', 'Sayaç'),
  ('zamanlanmis_is', 'Zamanlayıcı tekrar koruması'), ('zamanlanmis_is_durumu', 'Zamanlayıcı durumu'), ('arka_plan_isi', 'Kuyruk'), ('konum_kaydi', 'Yüksek hacimli konum akışı'), ('acil_konum', 'Yüksek hacimli konum akışı');
GRANT SELECT ON degisiklik_izi_disi TO yatonet_uygulama;
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname NOT IN (SELECT tablo FROM degisiklik_izi_disi) AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid = c.oid AND g.tgname = c.relname || '_iz') LOOP
    EXECUTE format('CREATE TRIGGER %I AFTER UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION kayit_iz()', t || '_iz', t);
  END LOOP;
END $$;

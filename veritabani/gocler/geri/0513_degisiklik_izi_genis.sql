-- 0513 geri dönüş: 0051'deki 25 tablo dışındaki değişiklik izi tetikleyicileri kaldırılır.
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT g.tgname, c.relname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid JOIN pg_proc p ON p.oid = g.tgfoid
      WHERE p.proname = 'kayit_iz' AND g.tgname = c.relname || '_iz' AND c.relname <> ALL (ARRAY['dosya','dosya_tarafi','yat','taraf','fiyat_teklifi','fiyat_teklifi_kalemi','is_emri','hakedis','hakedis_mahsubu','odeme_talimati','musteri_faturasi','tahsilat','banka_hesabi','kurulus','rol_atamasi','kullanici_hesabi','sozlesme_kaydi','personel_karti','izin_talebi','disiplin_kaydi','yat_yetkilisi_kaydi','veri_ihlali','ilgili_kisi_basvurusu','imha_listesi','hukuki_koruma']) LOOP
    EXECUTE format('DROP TRIGGER %I ON %I', r.tgname, r.relname);
  END LOOP;
END $$;
DROP TABLE degisiklik_izi_disi;

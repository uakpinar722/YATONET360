-- KR-16 (CEO 08.12.2026): 0555 ile Alan Sözlüğünden üretilen, ekranı ve kullanımı olmayan, boş 8 tablo kaldırılır; ihtiyaçları başka kayıtlarla karşılanır
-- (sozluk_sema_eslemesi.tsv). Tablo boş değilse göç durur.
DO $$ DECLARE t text; n bigint; BEGIN
  FOREACH t IN ARRAY ARRAY['aday_basvurusu', 'butce_satiri', 'erken_uyari', 'iliskili_taraf', 'musteri_kredi_profili', 'tedarikci_kategori_onayi', 'musteri_faturasi_kalemi', 'muadil_ilan'] LOOP
    EXECUTE format('SELECT count(*) FROM %I', t) INTO n;
    IF n > 0 THEN RAISE EXCEPTION '% boş değil (% kayıt); kaldırılmadı', t, n; END IF;
    EXECUTE format('DROP TABLE %I', t);
  END LOOP;
END $$;

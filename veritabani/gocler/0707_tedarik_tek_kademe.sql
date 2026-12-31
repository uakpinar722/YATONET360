-- SDL-M4 (CEO 31.12.2026, karar 105): tedarik siparişi eşiğin altında tek kademedir (Ticari İşler Direktörü). Eşik sistem parametresidir; program parametre
-- yoksa aynı varsayılanla çalışır. Aynı dosyada aynı tedarikçiye bölünmüş siparişler kümülatif tutarla değerlendirilir (YG-824 aynen).
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('tedarik_siparisi_tek_kademe_esik_eur', 5000, 'SDL-M4: bu tutarın (EUR, KDV hariç, aynı dosya ve tedarikçide kümülatif) altındaki tedarik siparişi tek kademede Ticari İşler Direktörü onayıyla verilir')
ON CONFLICT (kod) DO NOTHING;

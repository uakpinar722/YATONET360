-- SDL-M7 (CEO 31.12.2026, karar 105): eşiği aşmayan izin tek kademedir; bağlı yönetici onaylar, Genel Müdür Yardımcısına bilgi gider. Eşik sistem parametresidir;
-- program parametre yoksa aynı varsayılanla çalışır.
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('izin_tek_kademe_gun', 5, 'SDL-M7: bu iş günü sayısını aşmayan izin tek kademede bağlı yöneticinin onayıyla kesinleşir; Genel Müdür Yardımcısına ve İnsan Kaynaklarına bilgi gider')
ON CONFLICT (kod) DO NOTHING;

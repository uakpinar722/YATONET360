-- SNR-K3 (CEO 21.12.2026): tedarik@ birim e-posta kutusunu Tedarik Uzmanı izler ve kutunun sorumlusudur (cevapsız e-posta görünümü,
-- aktarılmamış e-posta uyarısı); Teknik ve Operasyon Direktörü kutuyu salt okunur görmeye devam eder. R01 göçünde (0646) sorumlu Direktör yazılmıştı.
UPDATE eposta_kutusu SET yonetici_rolleri = ARRAY['Tedarik Uzmanı'], ek_roller = ARRAY['Tedarik Uzmanı'], salt_okunur_roller = ARRAY['Teknik ve Operasyon Direktörü'] WHERE kod = 'tedarik';

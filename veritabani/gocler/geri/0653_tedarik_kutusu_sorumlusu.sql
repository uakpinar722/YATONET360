-- 0653 geri dönüş: R01 göçündeki (0646) sorumlu yeniden Teknik ve Operasyon Direktörü.
UPDATE eposta_kutusu SET yonetici_rolleri = ARRAY['Teknik ve Operasyon Direktörü'] WHERE kod = 'tedarik';

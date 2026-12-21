SELECT EXISTS (SELECT 1 FROM eposta_kutusu WHERE kod = 'tedarik' AND yonetici_rolleri = ARRAY['Tedarik Uzmanı'] AND 'Tedarik Uzmanı' = ANY (ek_roller) AND 'Teknik ve Operasyon Direktörü' = ANY (salt_okunur_roller)) AS tamam,
  'SNR-K3: tedarik@ kutusunun sorumlusu Tedarik Uzmanı, Teknik ve Operasyon Direktörü salt okunur' AS ad;

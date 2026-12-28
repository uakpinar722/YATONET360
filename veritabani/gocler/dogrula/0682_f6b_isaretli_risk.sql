-- F6a-K1 (0682) doğrulaması: keşif paketinde işaretli risk bağı sütunları yerinde; Teknik Uzman göstergesinin tanımı Ek Fiyat Teklifi ve hariç tutmayla yazılı.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kesif_paketi' AND column_name = 'risk_kesif_ref')
   AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kesif_paketi' AND column_name = 'risk_rapor_ref')
   AND NOT EXISTS (SELECT 1 FROM karne_gosterge WHERE rol_adi = 'Teknik Uzman' AND gosterge = 'Onay sonrası ilave iş oranı' AND hesap NOT LIKE '%Ek Fiyat Teklifi%') AS tamam,
  'F6a-K1: Teknik Uzman ilave iş oranında işaretli gizli hasar riski hariç' AS ad;

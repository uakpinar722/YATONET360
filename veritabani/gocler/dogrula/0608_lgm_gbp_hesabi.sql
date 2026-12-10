SELECT EXISTS (SELECT 1 FROM sirket_bilgisi WHERE anahtar = 'lgm_hesap_gbp' AND deger LIKE '%TR50 0006 7010 0000 0105 2630 16%') AS tamam, 'LGM GBP hesabı' AS ad;

SELECT count(*) = 4 AS tamam, 'şirket iletişim bilgileri' AS ad FROM sirket_bilgisi WHERE anahtar IN ('web_adresi', 'mersis_no', 'ticaret_sicil_no', 'portal_eposta');

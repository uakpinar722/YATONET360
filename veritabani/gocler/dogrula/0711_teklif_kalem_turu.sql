-- KTR-1 (0711) doğrulaması: kapsam satırı ve teklif kaleminde kalem türü sütunu vardır.
SELECT (SELECT count(*) FROM information_schema.columns WHERE column_name = 'kalem_turu' AND table_name IN ('kapsam_satiri', 'fiyat_teklifi_kalemi')) = 2 AS tamam, 'KTR-1: kalem_turu sütunları' AS ad;

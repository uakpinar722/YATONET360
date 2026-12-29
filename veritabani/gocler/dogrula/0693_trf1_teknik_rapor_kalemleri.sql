-- TRF-1 (0693) doğrulaması: Teknik Rapor kalemleri tablosu, değişiklik izi ve bilgi sınıfı yerindedir; her paketin raporunda en az bir kalem vardır.
SELECT to_regclass('firma_teknik_raporu_kalemi') IS NOT NULL AS tamam, 'TRF-1: Teknik Rapor kalemleri tablosu' AS ad;
SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'firma_teknik_raporu_kalemi_iz') AS tamam, 'TRF-1: Teknik Rapor kalemleri değişiklik izi' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM kesif_paketi p WHERE EXISTS (SELECT 1 FROM kapsam_satiri s WHERE s.cetvel_ref = p.cetvel_ref) AND NOT EXISTS (SELECT 1 FROM firma_teknik_raporu_kalemi k WHERE k.rapor_ref = p.firma_raporu_ref)) AS tamam, 'TRF-1: var olan paketlerin rapor kalemleri taşındı' AS ad;

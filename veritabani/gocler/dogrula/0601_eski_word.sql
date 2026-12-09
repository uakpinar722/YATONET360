SELECT EXISTS (SELECT 1 FROM dosya_siniri WHERE 'doc' = ANY(uzantilar) AND 'docx' = ANY(uzantilar)) AS tamam, 'Eski Word (.doc) kabul ediliyor' AS ad;

SELECT pg_get_constraintdef(oid) LIKE '%Seçimli%' AS tamam, 'Akademi seçimli eğitim türü' AS ad FROM pg_constraint WHERE conname = 'akademi_ders_tur_check';

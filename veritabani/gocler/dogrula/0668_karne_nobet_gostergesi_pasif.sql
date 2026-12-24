-- NBT-K2 (0668) doğrulaması: aktif sütunu yerinde; Operasyon Müdürü ve Teknik Müdür karnesinde etkin "Yönetici nöbeti yanıt süresi" yoktur.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'karne_gosterge' AND column_name = 'aktif') AND to_regclass('karne_gocu_0668') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM karne_gosterge WHERE aktif AND gosterge = 'Yönetici nöbeti yanıt süresi' AND rol_adi IN ('Operasyon Müdürü', 'Teknik Müdür')) AS tamam,
  'NBT-K2: Müdür karnelerinde yönetici nöbeti göstergesi pasif' AS ad;

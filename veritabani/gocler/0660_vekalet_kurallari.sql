-- VKL-K1 (CEO 23.12.2026, A; K9C-K4R istisnası): iç denetim kaydına "Kalite süreci" işareti. Risk Uzmanına vekâlet eden Kalite Uzmanı işaretli kayıtta işlem yapamaz;
-- kaydı CEO'nun görevlendirdiği kişi yürütür (etik_denetim.ts, ic_denetci.ts, ic_denetim_ek.ts). Mevcut kayıtlar false (işaretsiz) başlar.
-- Saklama kapsamı (saklama_kapsami.ts, ic_denetim tablosu) ve değişiklik izi (kayit_iz tetikleyicisi, 0513) tablo düzeyindedir; yeni sütunu kendiliğinden kapsar.
ALTER TABLE ic_denetim ADD COLUMN kalite_sureci boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN ic_denetim.kalite_sureci IS 'VKL-K1 (0660): denetlenen süreç kalite sürecidir; Risk Uzmanına vekâlet eden Kalite Uzmanı işlem yapamaz, CEO görevlendirir.';

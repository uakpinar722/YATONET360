-- 0728 geri dönüş: arşiv işaretleri kaldırılır, üç senaryo yeniden etkin olur. Sütunlar silinmez (boş kalır; program okumazsa etkisizdir).
UPDATE egitim_senaryosu SET aktif = true, arsiv_tarihi = NULL, yerine_gecen = NULL, arsiv_gerekcesi = NULL WHERE kod IN ('EGT-TK-02', 'EGT-TK-03', 'EGT-TK-21') AND arsiv_tarihi = DATE '2027-01-02';
UPDATE akademi_ders SET arsiv_tarihi = NULL, yerine_gecen = NULL, arsiv_gerekcesi = NULL WHERE arsiv_tarihi = DATE '2027-01-02';

-- T3-104 (TST-3 bölüm 2): firmanın girdiği ilerleme kaydını teknik ekip doğrulamak yerine gerekçeyle iade edebilir (yanlış miktar, yanlış kanıt). İade edilen
-- kayıt doğrulama beklemez, gerçekleşen miktara girmez ve teknik kabulü engellemez; firma gerekçeyi görür ve doğru kaydı yeniden girer. Kayıt silinmez.
ALTER TABLE is_emri_ilerleme ADD COLUMN IF NOT EXISTS iade_gerekcesi text, ADD COLUMN IF NOT EXISTS iade_eden_ref text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN IF NOT EXISTS iade_zamani timestamptz;
COMMENT ON COLUMN is_emri_ilerleme.iade_gerekcesi IS 'T3-104 (0698): teknik ekibin iade gerekçesi';
COMMENT ON COLUMN is_emri_ilerleme.iade_eden_ref IS 'T3-104 (0698): kaydı iade eden kullanıcı';
COMMENT ON COLUMN is_emri_ilerleme.iade_zamani IS 'T3-104 (0698): iade zamanı; doluysa kayıt doğrulama beklemez';

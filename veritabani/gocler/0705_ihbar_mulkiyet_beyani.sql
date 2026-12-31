-- SDL-K7 (CEO 31.12.2026): mülkiyet ve takyidat beyanı ihbar formunda (yat sahibi portalı ve LGM ihbar formu) alınır. Beyan dosya açılınca yata uygulanır;
-- ayrı "Onayınızı Bekleyenler" (ONY-11) adımı açılmaz. İhbar eden yat sahibi değilse beyan bugünkü gibi açılışta ayrı istenir.
ALTER TABLE talep ADD COLUMN IF NOT EXISTS mulkiyet_beyani jsonb;
COMMENT ON COLUMN talep.mulkiyet_beyani IS 'SDL-K7 (0705): ihbar formunda verilen mülkiyet beyanı (form, zaman, beyan eden, kaydı alan, kanal)';

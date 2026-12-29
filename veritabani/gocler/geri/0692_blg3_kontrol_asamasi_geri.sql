-- 0692 geri dönüş: geri alınan dosyalar, durum geçmişindeki BLG-3 satırına göre önceki aşamalarına (Kontrol veya Teslim) döner; BLG-3 kayıtları silinmez,
-- dönüş ayrı bir durum geçmişi satırıyla yazılır. Bu sırada dosya başka aşamaya geçmişse dokunulmaz.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT ON (g.dosya_ref) g.dosya_ref, g.onceki_asama, g.yeni_statu FROM dosya_statu_gecmisi g JOIN dosya d ON d.kimlik = g.dosya_ref
            WHERE g.gerekce LIKE 'BLG-3:%' AND d.asama = 'Uygulama' AND d.statu = 'Aktif' ORDER BY g.dosya_ref, g.kimlik DESC LOOP
    UPDATE dosya SET asama = r.onceki_asama, guncelleme_zamani = now() WHERE kimlik = r.dosya_ref;
    INSERT INTO dosya_statu_gecmisi (dosya_ref, onceki_statu, onceki_asama, yeni_statu, yeni_asama, gerekce, sonraki_sorumlu_rol, olusturan_ref)
    VALUES (r.dosya_ref, r.yeni_statu, 'Uygulama', r.yeni_statu, r.onceki_asama, '0692 geri dönüş: BLG-3 öncesi aşamaya dönüldü.', NULL, NULL);
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS onarim_is_emri_var(uuid);

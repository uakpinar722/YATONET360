-- 0725 geri dönüş: DRS-1 ile geçerli sayılan (sabit zamanla işaretli) beyanlar kaldırılır; personelin kendi verdiği beyanlara dokunulmaz.
DELETE FROM akademi_beyan b USING akademi_ders d WHERE d.kimlik = b.ders_ref AND b.beyan_zamani = TIMESTAMPTZ '2027-01-01 23:59:59+03'
  AND d.kod IN ('AKD-ORY-R01-01','AKD-ORY-R01-02','AKD-ORY-R01-06','AKD-ORY-R01-07','AKD-ORY-R01-08','AKD-ORY-R01-09','AKD-ORY-R01-10','AKD-ORY-R01-11','AKD-ORY-R01-12','AKD-ORY-R01-13','AKD-ORY-R01-14','AKD-ORY-R01-15','AKD-ORY-R01-16','AKD-ORY-R01-18','AKD-ORY-R01-22');
COMMENT ON COLUMN akademi_beyan.beyan_zamani IS NULL;

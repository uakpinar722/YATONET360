-- 0520 geri dönüş: BT nöbet katmanı kaldırılır.
DELETE FROM nobet_vardiyasi WHERE katman = 'BT';
ALTER TABLE nobet_vardiyasi DROP CONSTRAINT nobet_vardiyasi_katman_check;
ALTER TABLE nobet_vardiyasi ADD CONSTRAINT nobet_vardiyasi_katman_check CHECK (katman IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Yönetici'));

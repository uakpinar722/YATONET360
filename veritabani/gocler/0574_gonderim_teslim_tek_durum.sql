-- YG-513: teslim raporu gönderimin mevcut durum yaşam döngüsüne yazılır (Gönderildi → Teslim Edildi → Okundu; Başarısız); 0571'deki ayrı teslim_durumu sütunu ve kurulumun eklediği geçiş tetikleyicisi kaldırılır.
DROP TRIGGER IF EXISTS durum_gecis_teslim_durumu ON gonderim;
ALTER TABLE gonderim DROP COLUMN teslim_durumu;

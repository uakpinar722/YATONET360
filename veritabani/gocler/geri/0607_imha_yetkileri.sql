-- 0607 geri dönüş.
REVOKE DELETE ON erisim_inceleme_kalemi, nobet_vardiyasi FROM yatonet_uygulama;
DROP FUNCTION IF EXISTS destek_mesaji_imha(uuid, text);
DROP FUNCTION IF EXISTS toplanti_karar_imha(uuid, text);

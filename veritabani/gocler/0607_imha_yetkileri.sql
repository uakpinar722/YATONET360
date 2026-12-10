-- DNT-22: DST-5 ve ERS-2 imhası (destek talebi, toplantı, erişim incelemesi, nöbet çizelgesi) uygulama rolüyle yapılır.
-- Toplantı kararı ve destek mesajı uygulama rolü için değiştirilemezdir; metinleri yalnız bu imha işlevleriyle "İmha Edildi" olur.
CREATE FUNCTION toplanti_karar_imha(p_toplanti uuid, p_metin text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS
  $$ UPDATE toplanti_karar SET metin = p_metin, basari_olcutu = NULL WHERE toplanti_ref = p_toplanti $$;
CREATE FUNCTION destek_mesaji_imha(p_talep uuid, p_metin text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS
  $$ UPDATE destek_mesaji SET metin = p_metin WHERE talep_ref = p_talep $$;
REVOKE ALL ON FUNCTION toplanti_karar_imha(uuid, text), destek_mesaji_imha(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION toplanti_karar_imha(uuid, text), destek_mesaji_imha(uuid, text) TO yatonet_uygulama;
-- Kişi bazlı ayrıntı satırları (vardiya, erişim inceleme kalemi) imhada silinir.
GRANT DELETE ON erisim_inceleme_kalemi, nobet_vardiyasi TO yatonet_uygulama;

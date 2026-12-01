-- 0545 geri dönüş
DELETE FROM alan_erisim_kurali WHERE alan IN ('vergi_no', 'telefon', 'cep_telefonu', 'eposta', 'e_posta', 'adres');
ALTER TABLE alan_erisim_kurali DROP COLUMN kapsam, DROP COLUMN dosya_ekibine_acik;

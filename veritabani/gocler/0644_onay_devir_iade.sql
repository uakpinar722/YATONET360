-- DNT-166: yat yetkilisine devredilen onayda önceki alıcı saklanır; yetki süresi dolar ya da kapsamı daralırsa bekleyen onay yat sahibine iade edilir.
ALTER TABLE onay_talebi ADD COLUMN devreden_kullanici_ref text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN devreden_telefon text;

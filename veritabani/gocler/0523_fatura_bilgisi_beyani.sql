-- YG-476: fatura bilgileri Mülkiyet ve Takyidat Beyanı ekranında (ONY-11) alınır; fiyat teklifinde fatura bilgisi girilmezse bu beyan kullanılır.
ALTER TABLE yat ADD COLUMN fatura_bilgisi_beyani text CHECK (fatura_bilgisi_beyani IS NULL OR length(fatura_bilgisi_beyani) <= 500);

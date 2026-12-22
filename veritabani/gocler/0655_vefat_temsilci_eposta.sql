-- DNT-Ö12 (CEO 22.12.2026): vefat işaretli dosyada Operasyon Sonuç Bilgilendirmesi mirasçı veya temsilcinin e-posta adresine gider; adres temsilci kaydıyla
-- (Hukuk, Risk ve Uyum Direktörü) birlikte saklanır. Kişisel veri (Gizli, OPS-5; dosya saklama grubu); kayıt izinde ad örüntüsüyle (eposta) gizlenir.
ALTER TABLE dosya ADD COLUMN vefat_temsilci_eposta text;

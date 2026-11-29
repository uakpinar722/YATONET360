-- YG-645 (FR-RAP-003): arşiv devrinde üçüncü taraftan alınan bilginin iadesi veya imhası kaydedilir.
ALTER TABLE dosya_arsiv_devri ADD COLUMN bilgi_iadesi text CHECK (bilgi_iadesi IN ('Üçüncü Taraf Bilgisi Yok', 'İade Edildi', 'İmha Edildi', 'Saklama Süresince Tutulacak')), ADD COLUMN bilgi_iadesi_aciklama text;

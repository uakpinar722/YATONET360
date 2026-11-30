-- YG-1161: dosya içi erişim düzeyi bilgi sınıfına bağlanır: Gizli (dosya ekibi) varsayılan; Kritik (erişim grubu) dosyayı tüm dosya yetkisi olanlar da göremez.
ALTER TABLE dosya ADD CONSTRAINT dosya_erisim_seviyesi_sinif CHECK (erisim_seviyesi IN ('Gizli (dosya ekibi)', 'Kritik (erişim grubu)'));

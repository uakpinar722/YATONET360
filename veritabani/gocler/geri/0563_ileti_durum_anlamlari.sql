-- 0563 geri dönüş: 0561 ve 0562'deki anlam metinleri geri yüklenir.
UPDATE durum_sozlugu SET is_anlami = 'E-posta dosya işi değildir; gerekçesiyle kapatıldı.' WHERE kayit_turu = 'gelen_eposta' AND durum = 'Kapatıldı';
UPDATE durum_sozlugu SET is_anlami = 'E-posta ve ekleri dosyaya bağlandı; alınma ve aktarım zamanı ayrı tutulur.' WHERE kayit_turu = 'gelen_eposta' AND durum = 'Dosyaya Aktarıldı';
UPDATE durum_sozlugu SET is_anlami = 'İleti dosyaya bağlandı; alınma ve aktarım zamanı ayrı tutulur.' WHERE kayit_turu = 'gelen_ileti' AND durum = 'Dosyaya Aktarıldı';
UPDATE durum_sozlugu SET is_anlami = 'Kayıtsız adresin e-postası Gelen Talep kaydına bağlandı; yönlendirme Müşteri ve Paydaş İlişkileri Müdürlüğünde.' WHERE kayit_turu = 'gelen_eposta' AND durum = 'Gelen Talep';
UPDATE durum_sozlugu SET is_anlami = 'Kayıtsız numaranın iletisi Gelen Talep kaydına bağlandı; yönlendirme Müşteri ve Paydaş İlişkileri Müdürlüğünde.' WHERE kayit_turu = 'gelen_ileti' AND durum = 'Gelen Talep';

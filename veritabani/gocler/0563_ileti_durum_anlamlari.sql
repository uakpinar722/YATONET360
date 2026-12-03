-- YG-1365: ortak durum adı tek anlamlıdır; gelen ileti ve gelen e-posta durumlarının anlamı eşitlenir.
UPDATE durum_sozlugu SET is_anlami = 'Kayıt yetkili kişi tarafından kapatıldı; yeni işlem yapılmaz.' WHERE kayit_turu = 'gelen_eposta' AND durum = 'Kapatıldı';
UPDATE durum_sozlugu SET is_anlami = 'İleti dosyaya bağlandı; alınma ve aktarım zamanı ayrı tutulur.' WHERE kayit_turu IN ('gelen_ileti', 'gelen_eposta') AND durum = 'Dosyaya Aktarıldı';
UPDATE durum_sozlugu SET is_anlami = 'Kayıtsız gönderenin iletisi Gelen Talep kaydına bağlandı; yönlendirme Müşteri ve Paydaş İlişkileri Müdürlüğünde.' WHERE kayit_turu IN ('gelen_ileti', 'gelen_eposta') AND durum = 'Gelen Talep';

-- 0627 geri dönüş: kapı yeniden tek sayıya (3) döner.
UPDATE sistem_parametresi SET deger = CASE WHEN deger > 0 THEN 3 ELSE 0 END, aciklama = 'Yeni personelin ilk gerçek dosyasından önce başarıyla tamamlaması gereken farklı eğitim senaryosu sayısı; geçerlilik tarihinden sonra işe girenlere uygulanır (YG-1399, V-1109).' WHERE kod = 'egitim_kapisi_senaryo';

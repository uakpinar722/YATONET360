-- SNR-K5 (CEO 22.12.2026): Hukuk, Risk ve Uyum Direktörüne Muhasebe ve Finans Uzmanı ikiz görevi (ROL-4, 0635; R01 0646) kaldırılır.
-- Görev ayrılığıyla çelişir: Direktör ödemeyi "Ödendi" olarak kaydedebiliyordu. Plan satırı pasifleşir (silinmez); Direktör kademesinde
-- asıl rolü olan kişideki etkin Muhasebe ve Finans Uzmanı ikiz görev / geçici vekil ataması kapanır (kayıt kalır), bağlı vekâlet kapanır
-- ve "İkiz Planı Dışı" devir kaydı açılır; açık kalemler saatlik rol devri işinde (rolDevriIsle) rolün diğer sahibine aktarılır.
UPDATE ikiz_gorev_plani SET aktif = false WHERE asil_rol_adi = 'Hukuk, Risk ve Uyum Direktörü' AND rol_adi = 'Muhasebe ve Finans Uzmanı';
WITH k AS (
  UPDATE rol_atamasi a SET atama_durumu = 'Kapalı', bitis_tarihi = greatest(a.baslangic_tarihi, current_date)
    FROM rol m
   WHERE m.kimlik = a.rol_ref AND m.rol_adi = 'Muhasebe ve Finans Uzmanı' AND a.atama_turu IN ('İkiz Görev', 'Geçici Vekil') AND a.atama_durumu = 'Aktif'
     AND EXISTS (SELECT 1 FROM rol_atamasi d JOIN rol r ON r.kimlik = d.rol_ref
                  WHERE d.kullanici_ref = a.kullanici_ref AND d.atama_durumu = 'Aktif' AND d.atama_turu IN ('Olağan', 'Asıl') AND r.kademe = 'Direktör')
  RETURNING a.kimlik, a.kullanici_ref, a.rol_ref
), v AS (
  UPDATE vekalet x SET durum = 'Kapalı', kapanis_zamani = now() FROM k WHERE x.asil_ref = k.kullanici_ref AND x.rol_ref = k.rol_ref AND x.durum = 'Aktif' RETURNING x.kimlik
)
INSERT INTO rol_devri (rol_ref, eski_ref, yeni_ref, kapanan_atama_ref, neden)
SELECT k.rol_ref, k.kullanici_ref,
       (SELECT y.kullanici_ref FROM rol_atamasi y JOIN kullanici_hesabi h ON h.kimlik = y.kullanici_ref
         WHERE y.rol_ref = k.rol_ref AND y.atama_durumu = 'Aktif' AND y.kullanici_ref <> k.kullanici_ref AND h.hesap_durumu = 'Aktif' AND h.kullanici_grubu = 'LGM İç Rolü'
           AND (y.atama_turu IN ('Olağan', 'Asıl') OR EXISTS (SELECT 1 FROM rol_atamasi p JOIN rol pr ON pr.kimlik = p.rol_ref JOIN ikiz_gorev_plani g ON g.asil_rol_adi = pr.rol_adi AND g.aktif
                                                              WHERE p.kullanici_ref = y.kullanici_ref AND p.atama_durumu = 'Aktif' AND p.atama_turu = 'Asıl'))
         ORDER BY (y.atama_turu IN ('Olağan', 'Asıl')) DESC, y.olusturma_zamani LIMIT 1),
       k.kimlik, 'İkiz Planı Dışı'
  FROM k;

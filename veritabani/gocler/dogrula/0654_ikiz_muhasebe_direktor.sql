SELECT NOT EXISTS (SELECT 1 FROM ikiz_gorev_plani WHERE asil_rol_adi = 'Hukuk, Risk ve Uyum Direktörü' AND rol_adi = 'Muhasebe ve Finans Uzmanı' AND aktif)
   AND NOT EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol m ON m.kimlik = a.rol_ref
                    WHERE m.rol_adi = 'Muhasebe ve Finans Uzmanı' AND a.atama_turu IN ('İkiz Görev', 'Geçici Vekil') AND a.atama_durumu = 'Aktif'
                      AND EXISTS (SELECT 1 FROM rol_atamasi d JOIN rol r ON r.kimlik = d.rol_ref WHERE d.kullanici_ref = a.kullanici_ref AND d.atama_durumu = 'Aktif' AND d.atama_turu IN ('Olağan', 'Asıl') AND r.kademe = 'Direktör')) AS tamam,
  'SNR-K5: Direktörde Muhasebe ve Finans Uzmanı ikiz görevi yok (plan satırı pasif, etkin atama yok)' AS ad;

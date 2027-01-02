-- K40 (0729) doğrulaması: ONY-11 (tr) için en çok bir yürürlükte sürüm vardır; metin kütüphanesi yüklüyse yürürlükteki sürüm TKY-Ö1 sürümüdür
-- (uygulama içinden düzenlenmiş metin hariç). Boş kurulumda kütüphane göçlerden sonra yüklendiğinden ONY-11 satırı hiç olmayabilir.
SELECT (SELECT count(*) FROM sablon_metni WHERE kod = 'ONY-11' AND dil = 'tr' AND durum = 'Yürürlükte') <= 1
  AND (NOT EXISTS (SELECT 1 FROM sablon_metni WHERE kod = 'ONY-11' AND dil = 'tr')
    OR EXISTS (SELECT 1 FROM sablon_metni WHERE kod = 'ONY-11' AND dil = 'tr' AND durum = 'Yürürlükte'
      AND ((degisiklik_gerekcesi LIKE 'TKY-Ö1:%' AND baslik = 'Mülkiyet ve Yat Üzerindeki Kısıtlamalar Beyanı') OR hazirlayan_ref IS NOT NULL))) AS tamam, 'K40: TKY-Ö1 ONY-11 başlığı' AS ad;

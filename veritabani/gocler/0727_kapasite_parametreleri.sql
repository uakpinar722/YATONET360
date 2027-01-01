-- K35 KPS-1: dosya ekibi kapasite sınırları (YG-146, YG-958) sistem parametresi olarak yazılır; değerler bugünkü sabitlerle aynıdır, davranış değişmez.
-- Satır silinirse program yine aynı değerleri kullanır. Parametreler ekranda listelenmez ve ekrandan değiştirilmez.
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('kapasite_ds', 25, 'KPS-1: Dosya Sorumlusu kapasite sınırı (açık dosyaların zorluk katsayıları toplamı)'),
  ('kapasite_tu', 15, 'KPS-1: Teknik Uzman ve Sorumlu Teknik Uzman (Koordinatör) kapasite sınırı (açık dosyaların zorluk katsayıları toplamı)'),
  ('kapasite_saha', 3, 'KPS-1: Saha Koordinatörü kapasite sınırı (açık dosya sayısı)')
ON CONFLICT (kod) DO NOTHING;

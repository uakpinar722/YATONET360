-- YG-493 (V-1302): saha günlük kaydına cihaz konumu eklenir (mobil uygulama veya tarayıcı konum izniyle; izin yoksa boş).
ALTER TABLE firma_gunluk_kaydi ADD COLUMN konum_enlem numeric(9,6) CHECK (konum_enlem BETWEEN -90 AND 90), ADD COLUMN konum_boylam numeric(9,6) CHECK (konum_boylam BETWEEN -180 AND 180),
  ADD CONSTRAINT firma_gunluk_kaydi_konum CHECK ((konum_enlem IS NULL) = (konum_boylam IS NULL));

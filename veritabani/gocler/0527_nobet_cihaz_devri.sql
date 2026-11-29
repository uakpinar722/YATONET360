-- YG-245, YG-1481: nöbet devrinde kurumsal telefon ve dizüstü bilgisayar (varlık kaydı) fiziken el değiştirir; devralan onaylayınca zimmet devralana geçer.
ALTER TABLE nobet_devri ADD COLUMN cihazlar uuid[] NOT NULL DEFAULT '{}';

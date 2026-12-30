-- T3-201, T3-202, T3-205, T3-208 (TST-3 bölüm 3): müşteri faturası tarih ve kur güvenliği. Elle girilen kurun gerekçesi saklanır; fatura bilgisi
-- Ticari İşler Direktörü onayıyla düzeltilebilir ve kaç kez düzeltildiği tutulur (bildirimler yeni anahtarla yeniden gider). Elle kurun TCMB'ye göre
-- kabul edilen en çok farkı parametredir (varsayılan %5). Vergi hesabı değişmez.
ALTER TABLE musteri_faturasi ADD COLUMN IF NOT EXISTS kur_gerekcesi text, ADD COLUMN IF NOT EXISTS duzeltme_sayisi integer NOT NULL DEFAULT 0 CHECK (duzeltme_sayisi >= 0);
COMMENT ON COLUMN musteri_faturasi.kur_gerekcesi IS 'T3-201 (0695): kur elle girildiyse gerekçesi (TCMB yayını yok)';
COMMENT ON COLUMN musteri_faturasi.duzeltme_sayisi IS 'T3-201 (0695): onaylı fatura bilgisi düzeltme sayısı';
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('elle_kur_sapma_yuzde', 5, 'Elle girilen fatura kurunun en yakın TCMB satış kurundan en çok farkı (yüzde)')
ON CONFLICT (kod) DO NOTHING;

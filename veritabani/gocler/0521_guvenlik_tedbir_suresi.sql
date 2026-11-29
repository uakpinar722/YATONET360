-- YG-1193: bağlantı sınırlaması süreli uygulanır; süre sonunda adres kendiliğinden serbest kalır.
ALTER TABLE guvenlik_tedbiri ADD COLUMN bitis timestamptz;
CREATE INDEX guvenlik_tedbiri_adres ON guvenlik_tedbiri (hedef, bitis) WHERE tur = 'Bağlantı Sınırlama';

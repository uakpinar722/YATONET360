-- NKT-K1 A (CEO 24.12.2026): nakit tahmini ve "ya olursa" analizi süresi sistem parametresidir; varsayılan 13 hafta, alt sınır 4, üst sınır 52 (sınır öneri ucunda denetlenir).
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('nakit_tahmin_hafta', 13, 'Nakit tahmini ve senaryo analizi süresi (hafta; 4–52)')
ON CONFLICT (kod) DO NOTHING;

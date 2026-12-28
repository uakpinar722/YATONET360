-- K4-K2 (CEO 28.12.2026, A): başlangıç toplantısı (TPL-07) rutin değildir; yalnız gerekli olması durumunda yapılır. Toplantı kataloğundaki sıklık metni
-- "Her mobilizasyonda" yerine bu kuralı yazar. Onarım Alanı Teslimi ve İşe Başlama (FR-ONR-002) zorunlu formu iş emrinin işe başlama kaydına bağlandı (zorunlu_form.ts).
-- Kayıt silinmez; önceki metin yalnız beklenen değerdeyse değişir (geri dönüş betiği eski metni yazar).
UPDATE toplanti_katalogu SET siklik = 'Yalnız gerekli olması durumunda; basit işte kısa form' WHERE kod = 'TPL-07' AND siklik = 'Her mobilizasyonda; basit işte kısa form';

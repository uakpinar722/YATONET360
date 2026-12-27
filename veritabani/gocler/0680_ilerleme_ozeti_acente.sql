-- ADM45-K2 (CEO 27.12.2026, ADM45-K2 A): dosyadaki Sigorta Brokeri / Acentesi tarafı, istemesi halinde Müşteri İlerleme Özetini e-postayla alır.
-- İşareti Dosya Sorumlusu veya dosyanın Operasyon Müdürü Dosya sayfasındaki Taraflar bölümünde koyar (iz kaydı yazılır); işaretli ve e-postası olan taraf,
-- sigorta/eksper gönderimiyle aynı Dış Gönderim Teyidinde (çift teyit) alıcılara eklenir. Varsayılan: işaretsiz.
ALTER TABLE dosya_tarafi ADD COLUMN IF NOT EXISTS ilerleme_ozeti_ister boolean NOT NULL DEFAULT false;

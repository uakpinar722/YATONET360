-- 0542 (YG-1143 ile bulunan): bekleyen iş kartı, içeriği değişen kayıtta (teklif revizyonu, belge yeni sürümü) ve ayrılan personelin devir kabulünde
-- sonuçlanmadan geri çekilir. Kod bu geçişi zaten yapıyordu; sözlükte izinli geçişe eklenir, geçiş ihlali kaydı düşmez.
UPDATE durum_sozlugu SET izinli_gecisler = array_append(izinli_gecisler, 'Geri Çekildi') WHERE kayit_turu = 'is_karti' AND durum = 'Bekliyor' AND NOT 'Geri Çekildi' = ANY (izinli_gecisler);

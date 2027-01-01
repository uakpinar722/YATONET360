-- K32 (U1-048; SDL-K1, SDL-4): sigorta şirketi kaydında genel (hasar) e-posta adresi. Dosyada sigorta adresi girilmemişse program bu adresi kullanır; o da yoksa
-- şirketin kayıtlı portal kullanıcısının adresi kullanılır; hiçbiri yoksa Dosyayı Aç formunda bir kez sorulur. Böylece şablon yazılar çift teyitsiz gider.
-- Sütun adı kurumsal adrestir (kişisel veri değildir); bu yüzden kişisel veri sütun adlarına (eposta, adres) benzemez.
ALTER TABLE sigorta_sirketi ADD COLUMN IF NOT EXISTS kurumsal_posta text;
COMMENT ON COLUMN sigorta_sirketi.kurumsal_posta IS 'K32 (0718): sigorta şirketinin genel/hasar e-posta adresi; dosyada adres yoksa şablon yazılar bu adrese kendiliğinden gider (SDL-K1)';

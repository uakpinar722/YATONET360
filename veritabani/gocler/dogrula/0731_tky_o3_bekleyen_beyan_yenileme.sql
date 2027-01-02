-- K42 (0731) doğrulaması: arşiv tablosu TKY-Ö3 işaretiyle yerindedir ve eski ONY-11 metniyle (takyidat/encumbrance) bekleyen talep kalmamıştır.
SELECT coalesce(obj_description('onay_talebi_metin_arsivi'::regclass, 'pg_class'), '') LIKE 'TKY-Ö3:%'
  AND NOT EXISTS (SELECT 1 FROM onay_talebi WHERE ony_kod = 'ONY-11' AND durum = 'Bekliyor'
    AND (metin ILIKE '%takyidat%' OR metin ILIKE '%encumbrance%' OR baslik ILIKE '%takyidat%' OR baslik ILIKE '%encumbrance%' OR coalesce(belge_adi, '') ILIKE '%takyidat%' OR coalesce(belge_adi, '') ILIKE '%encumbrance%')) AS tamam,
  'K42: TKY-Ö3 bekleyen ONY-11 talepleri yeni metinde' AS ad;

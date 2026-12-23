-- DNT14-3 (0659) doğrulaması: göç işareti yerindedir; basılmamış ve gönderilmemiş eski biçimli (LGM-...-SPnn) tedarik siparişi kalmaz.
SELECT coalesce(col_description('tedarik_siparisi'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'tedarik_siparisi'::regclass AND attname = 'siparis_no')), '') LIKE '%0659%'
   AND NOT EXISTS (SELECT 1 FROM tedarik_siparisi t WHERE t.siparis_no ~ '^LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}-SP[0-9]{2,}$'
                     AND NOT EXISTS (SELECT 1 FROM belge_uretim u WHERE u.nesne = t.kimlik::text)
                     AND NOT EXISTS (SELECT 1 FROM belge b WHERE b.ad LIKE t.siparis_no || '%')
                     AND NOT EXISTS (SELECT 1 FROM gonderim g WHERE strpos(coalesce(g.konu, '') || ' ' || coalesce(g.metin, ''), t.siparis_no) > 0)) AS tamam,
  'DNT14-3: tedarik sipariş numarası tek biçimde (SP-YYYY-NNNNN)' AS ad;

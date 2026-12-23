-- DNT14-3 (DNT12 izleme riski): tedarik sipariş numarası tek biçimdedir: SP-YYYY-NNNNN (YG-298, sure.ts disNumara; tedarikçiye dosya numarası görünmez).
-- 06.11.2026'dan önceki kod dosya numarasına bağlı LGM-YYYY-AA-NNNN-SPnn üretiyordu. Geliştirme veri tabanındaki bu biçimdeki satırların tamamı
-- tarayıcı uçtan uca testinin (web/tarayici_akis.mjs) doğrudan yazdığı deneme satırlarıdır (deneme hesapları; PDF üretilmemiş, e-posta/SMS gönderilmemiş).
-- Eski biçimdeki satıra yıl sırasıyla yeni numara verilir (sayaç dis:SP:YYYY, kodla aynı); bildirim ve iş kartı başlıklarındaki eski numara da yenilenir.
-- Basılmış veya gönderilmiş numara değiştirilmez: siparişin PDF'i üretilmişse (belge_uretim, numarayla adlanan belge) ya da numara bir gönderimde
-- (e-posta, SMS) geçiyorsa satır olduğu gibi kalır. Eski ve yeni numara kayıt izine (kayit_degisikligi) yazılır. Yeniden çalıştırmada eski biçimli
-- uygun satır kalmadığından hiçbir şey değişmez (idempotent).
DO $$
DECLARE s record; n integer; yeni text;
BEGIN
  FOR s IN
    SELECT t.kimlik, t.siparis_no, to_char(t.olusturma_zamani AT TIME ZONE 'Europe/Istanbul', 'YYYY') yil
      FROM tedarik_siparisi t
     WHERE t.siparis_no ~ '^LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}-SP[0-9]{2,}$'
       AND NOT EXISTS (SELECT 1 FROM belge_uretim u WHERE u.nesne = t.kimlik::text)
       AND NOT EXISTS (SELECT 1 FROM belge b WHERE b.ad LIKE t.siparis_no || '%')
       AND NOT EXISTS (SELECT 1 FROM gonderim g WHERE strpos(coalesce(g.konu, '') || ' ' || coalesce(g.metin, ''), t.siparis_no) > 0)
     ORDER BY t.olusturma_zamani, t.kimlik
  LOOP
    LOOP
      INSERT INTO numara_sayaci VALUES ('dis:SP:' || s.yil, 1) ON CONFLICT (anahtar) DO UPDATE SET son = numara_sayaci.son + 1 RETURNING son INTO n;
      yeni := 'SP-' || s.yil || '-' || lpad(n::text, 5, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM tedarik_siparisi WHERE siparis_no = yeni);
    END LOOP;
    UPDATE tedarik_siparisi SET siparis_no = yeni WHERE kimlik = s.kimlik;
    UPDATE bildirim SET baslik = replace(baslik, s.siparis_no, yeni), ozet = replace(ozet, s.siparis_no, yeni)
     WHERE olay_anahtari LIKE '%' || s.kimlik::text || '%' AND (strpos(baslik, s.siparis_no) > 0 OR strpos(coalesce(ozet, ''), s.siparis_no) > 0);
    UPDATE is_karti SET baslik = replace(baslik, s.siparis_no, yeni)
     WHERE nesne_kimligi = s.kimlik::text AND strpos(baslik, s.siparis_no) > 0;
    INSERT INTO kayit_degisikligi (tablo, nesne, islem, aktor, degisen)
    VALUES ('tedarik_siparisi', s.kimlik::text, 'UPDATE', 'göç 0659', jsonb_build_object('siparis_no', jsonb_build_object('eski', s.siparis_no, 'yeni', yeni)));
  END LOOP;
END $$;

-- Göç sözleşmesi (YG-1123): uygulandığını gösteren kalıcı işaret; geri dönüşte kaldırılır.
COMMENT ON COLUMN tedarik_siparisi.siparis_no IS 'Tedarik sipariş numarası SP-YYYY-NNNNN (YG-298). DNT14-3 (0659): eski LGM-...-SPnn biçimli deneme satırları bu biçime getirildi.';

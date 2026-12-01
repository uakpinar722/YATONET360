-- YG-1241: dosya tarafı, teklif ve fatura muhatabı tek müşteri ana kaydına (taraf) bağlanır. Taraf eklenirken ana kayıt kendiliğinden bulunur
-- (kullanıcı hesabı; yoksa aynı ad ile e-posta veya telefon; sigorta şirketinde unvan, unvan yoksa kayıttaki sigortacı adı), bulunamazsa açılır. Kişinin dosyadaki iletişim alanları
-- dosya bağlamında kalır; kimlik ana kayıttadır.
CREATE OR REPLACE FUNCTION taraf_ana_kayit(p_rol text, p_unvan text, p_ad text, p_telefon text, p_eposta text, p_kullanici text, p_olusturan text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v uuid; tel text := right(regexp_replace(coalesce(p_telefon, ''), '\D', '', 'g'), 10); kurum boolean := p_rol = 'Sigorta Şirketi';
  ad text := CASE WHEN kurum THEN trim(coalesce(nullif(trim(p_unvan), ''), p_ad)) ELSE trim(coalesce(nullif(trim(p_ad), ''), p_unvan)) END; no integer;
BEGIN
  IF length(coalesce(ad, '')) = 0 THEN RETURN NULL; END IF;
  IF kurum THEN
    SELECT coalesce(t.birlestirilen_ana_ref, t.kimlik) INTO v FROM taraf t WHERE t.musteri_turu = 'Sigorta Şirketi' AND tr_norm(t.unvan_ad_soyad) = tr_norm(ad) ORDER BY t.olusturma_zamani LIMIT 1;
  ELSE
    IF p_kullanici IS NOT NULL THEN SELECT coalesce(t.birlestirilen_ana_ref, t.kimlik) INTO v FROM taraf t WHERE t.kullanici_ref = p_kullanici ORDER BY t.olusturma_zamani LIMIT 1; END IF;
    IF v IS NULL AND length(trim(coalesce(p_eposta, ''))) > 0 THEN
      SELECT coalesce(t.birlestirilen_ana_ref, t.kimlik) INTO v FROM taraf t WHERE lower(trim(t.eposta)) = lower(trim(p_eposta)) AND tr_norm(trim(t.unvan_ad_soyad)) = tr_norm(ad) ORDER BY t.olusturma_zamani LIMIT 1;
    END IF;
    IF v IS NULL AND length(tel) = 10 THEN
      SELECT coalesce(t.birlestirilen_ana_ref, t.kimlik) INTO v FROM taraf t WHERE right(regexp_replace(coalesce(t.telefon, ''), '\D', '', 'g'), 10) = tel AND tr_norm(trim(t.unvan_ad_soyad)) = tr_norm(ad) ORDER BY t.olusturma_zamani LIMIT 1;
    END IF;
  END IF;
  IF v IS NULL THEN
    INSERT INTO numara_sayaci VALUES ('taraf', 1) ON CONFLICT (anahtar) DO UPDATE SET son = numara_sayaci.son + 1 RETURNING son INTO no;
    INSERT INTO taraf (taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, telefon, eposta, taraf_rolleri, kullanici_ref, olusturan_ref)
      VALUES ('TR-' || lpad(no::text, 6, '0'), CASE WHEN kurum THEN 'Tüzel kişi' ELSE 'Gerçek kişi' END, CASE WHEN kurum THEN 'Sigorta Şirketi' END, ad,
        CASE WHEN kurum THEN NULL ELSE nullif(trim(p_telefon), '') END, CASE WHEN kurum THEN NULL ELSE nullif(trim(p_eposta), '') END, ARRAY[p_rol], CASE WHEN kurum THEN NULL ELSE p_kullanici END, p_olusturan)
      RETURNING kimlik INTO v;
  ELSE
    UPDATE taraf SET taraf_rolleri = array_append(taraf_rolleri, p_rol), guncelleme_zamani = now() WHERE kimlik = v AND NOT (p_rol = ANY (taraf_rolleri));
  END IF;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION dosya_tarafi_ana_kayit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.taraf_ref IS NULL THEN NEW.taraf_ref := taraf_ana_kayit(NEW.taraf_rolu, NEW.kurulus_unvani, NEW.kisi_adi_soyadi, NEW.telefon, NEW.eposta, NEW.kullanici_ref, NEW.olusturan_ref); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER dosya_tarafi_ana_kayit BEFORE INSERT ON dosya_tarafi FOR EACH ROW EXECUTE FUNCTION dosya_tarafi_ana_kayit();

UPDATE dosya_tarafi SET taraf_ref = taraf_ana_kayit(taraf_rolu, kurulus_unvani, kisi_adi_soyadi, telefon, eposta, kullanici_ref, olusturan_ref) WHERE taraf_ref IS NULL;
ALTER TABLE dosya_tarafi ALTER COLUMN taraf_ref SET NOT NULL;

-- Teklif ve fatura muhatabı: Yat Sahibi ve Kurumsal Müşteri yatın sahibine, Sigorta Şirketi dosyanın sigorta tarafına bağlanır; taraf yoksa boş kalır.
CREATE OR REPLACE FUNCTION muhatap_taraf(p_dosya uuid, p_muhatap text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    (SELECT t.taraf_ref FROM dosya_tarafi t WHERE t.dosya_ref = p_dosya AND t.taraf_rolu = CASE WHEN p_muhatap = 'Kurumsal Müşteri' THEN 'Yat Sahibi' ELSE p_muhatap END AND t.aktif ORDER BY t.talep_sahibi_mi DESC, t.olusturma_zamani LIMIT 1),
    CASE WHEN p_muhatap IN ('Yat Sahibi', 'Kurumsal Müşteri') THEN (SELECT y.yat_sahibi_ref FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = p_dosya) END)
$$;
ALTER TABLE fiyat_teklifi ADD COLUMN muhatap_taraf_ref uuid REFERENCES taraf (kimlik);
ALTER TABLE musteri_faturasi ADD COLUMN muhatap_taraf_ref uuid REFERENCES taraf (kimlik);
CREATE OR REPLACE FUNCTION teklif_muhatap_taraf() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.teklif_muhatabi IS DISTINCT FROM OLD.teklif_muhatabi OR NEW.muhatap_taraf_ref IS NULL THEN NEW.muhatap_taraf_ref := coalesce(muhatap_taraf(NEW.dosya_ref, NEW.teklif_muhatabi), NEW.muhatap_taraf_ref); END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION fatura_muhatap_taraf() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.muhatap IS DISTINCT FROM OLD.muhatap OR NEW.muhatap_taraf_ref IS NULL THEN NEW.muhatap_taraf_ref := coalesce(muhatap_taraf(NEW.dosya_ref, NEW.muhatap), NEW.muhatap_taraf_ref); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fiyat_teklifi_muhatap_taraf BEFORE INSERT OR UPDATE ON fiyat_teklifi FOR EACH ROW EXECUTE FUNCTION teklif_muhatap_taraf();
CREATE TRIGGER musteri_faturasi_muhatap_taraf BEFORE INSERT OR UPDATE ON musteri_faturasi FOR EACH ROW EXECUTE FUNCTION fatura_muhatap_taraf();
UPDATE fiyat_teklifi SET muhatap_taraf_ref = muhatap_taraf(dosya_ref, teklif_muhatabi) WHERE muhatap_taraf_ref IS NULL;
UPDATE musteri_faturasi SET muhatap_taraf_ref = muhatap_taraf(dosya_ref, muhatap) WHERE muhatap_taraf_ref IS NULL;

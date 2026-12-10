-- ROL-1, ROL-2 (CEO 10.12.2026): fiilen mevcut beş kişiye ikiz görev dağıtımı. Her kişi tek hesapla çalışır; roller atama türüyle ayrılır:
-- Asıl (kişinin kendi rolü), Geçici Vekil (birim yöneticisi rolü, kişi bekleniyor), İkiz Görev (diğer roller), Olağan (gerçek rol sahibi; öntanımlı).
-- Bir role Olağan veya Asıl sahip geldiğinde o roldeki Geçici Vekil ve İkiz Görev atamaları kendiliğinden kapanır (hangi yoldan atandığı fark etmez);
-- bağlı görevi kalmayan "ikinci sahip" atamaları da kapanır. Kapanan her atama için devir kaydı açılır; açık dosya işleri devir göreviyle yeni sahibine aktarılır.
ALTER TABLE rol_atamasi ADD COLUMN atama_turu text NOT NULL DEFAULT 'Olağan' CHECK (atama_turu IN ('Olağan', 'Asıl', 'Geçici Vekil', 'İkiz Görev'));
ALTER TABLE rol_atamasi ADD COLUMN bagli_roller text[] NOT NULL DEFAULT '{}';

CREATE TABLE ikiz_gorev_plani (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asil_rol_adi text NOT NULL, -- rol adları; roller kurulumda göçlerden sonra yüklendiği için kimlikle değil adla bağlanır
  rol_adi text NOT NULL,
  atama_turu text NOT NULL CHECK (atama_turu IN ('Geçici Vekil', 'İkiz Görev')),
  bagli_rol_adlari text[] NOT NULL DEFAULT '{}',
  aciklama text,
  sira integer NOT NULL,
  bilgi_sinifi text NOT NULL DEFAULT 'Kurumsal' CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik')),
  UNIQUE (asil_rol_adi, rol_adi)
);
GRANT SELECT ON ikiz_gorev_plani TO yatonet_uygulama;
CREATE TRIGGER ikiz_gorev_plani_iz AFTER UPDATE OR DELETE ON ikiz_gorev_plani FOR EACH ROW EXECUTE FUNCTION kayit_iz();

INSERT INTO ikiz_gorev_plani (asil_rol_adi, rol_adi, atama_turu, bagli_rol_adlari, aciklama, sira)
SELECT p.asil, p.rol, p.tur, p.bagli, p.aciklama, p.sira
  FROM (VALUES
    ('CEO', 'Strateji ve Kurumsal Gelişim Direktörü', 'Geçici Vekil', '{}'::text[], NULL::text, 10),
    ('CEO', 'İç Denetim Müdürü', 'Geçici Vekil', '{}', NULL, 20),
    ('CEO', 'İç Denetçi', 'İkiz Görev', '{}', NULL, 30),
    ('CEO', 'Operasyon Müdürü', 'Geçici Vekil', '{Dosya Sorumlusu}', 'İkinci sahip; yalnız atama ve onay', 40),
    ('Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Geçici Vekil', '{}', NULL, 10),
    ('Genel Müdür Yardımcısı', 'Teknik ve Operasyon Direktörü', 'Geçici Vekil', '{}', NULL, 20),
    ('Genel Müdür Yardımcısı', 'Muhasebe ve Finans Müdürü', 'Geçici Vekil', '{}', NULL, 30),
    ('Genel Müdür Yardımcısı', 'Muhasebe ve Finans Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 40),
    ('Genel Müdür Yardımcısı', 'Muhasebe ve Finans Yöneticisi', 'İkiz Görev', '{}', NULL, 50),
    ('Genel Müdür Yardımcısı', 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', 'İkiz Görev', '{}', NULL, 60),
    ('Genel Müdür Yardımcısı', 'Operasyon Müdürü', 'Geçici Vekil', '{}', NULL, 70),
    ('Genel Müdür Yardımcısı', 'Operasyon Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 80),
    ('Genel Müdür Yardımcısı', 'Operasyon Yöneticisi', 'İkiz Görev', '{}', NULL, 90),
    ('Genel Müdür Yardımcısı', 'Dosya Sorumlusu', 'İkiz Görev', '{}', NULL, 100),
    ('Genel Müdür Yardımcısı', 'Teknik Müdür', 'Geçici Vekil', '{Teknik Uzman,Teknik Yönetici,Saha Sorumlusu}', 'İkinci sahip; Teknik Müdürün kendi dosya atamasını yapmak ve hazırladığını onaylamak için', 110),
    ('Genel Müdür Yardımcısı', 'Müşteri ve Paydaş İlişkileri Müdürü', 'Geçici Vekil', '{}', NULL, 120),
    ('Genel Müdür Yardımcısı', 'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 130),
    ('Teknik Müdür', 'Teknik Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 10),
    ('Teknik Müdür', 'Teknik Yönetici', 'İkiz Görev', '{}', NULL, 20),
    ('Teknik Müdür', 'Teknik Uzman', 'İkiz Görev', '{}', NULL, 30),
    ('Teknik Müdür', 'Saha Sorumlusu', 'İkiz Görev', '{}', NULL, 40),
    ('Teknik Müdür', 'Tedarik Yönetimi Müdürü', 'Geçici Vekil', '{}', NULL, 50),
    ('Teknik Müdür', 'Firma Yönetimi Müdürü', 'Geçici Vekil', '{}', NULL, 60),
    ('Teknik Müdür', 'Firma Yönetimi Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 70),
    ('Teknik Müdür', 'Firma Yönetimi Yöneticisi', 'İkiz Görev', '{}', NULL, 80),
    ('Teknik Müdür', 'Sicil Sorumlusu', 'İkiz Görev', '{}', NULL, 90),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Bilgi İşlem Müdürü', 'Geçici Vekil', '{}', NULL, 10),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Bilgi İşlem Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 20),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Bilgi İşlem Destek Sorumlusu', 'İkiz Görev', '{}', NULL, 30),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Sistem Yöneticisi', 'İkiz Görev', '{}', NULL, 40),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Tedarik Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 50),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Tedarik Yöneticisi', 'İkiz Görev', '{}', NULL, 60),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Tedarik Sorumlusu', 'İkiz Görev', '{}', NULL, 70),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'İdari İşler Müdürü', 'Geçici Vekil', '{}', NULL, 80),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'İdari İşler Sorumlusu', 'İkiz Görev', '{}', NULL, 90),
    ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Kalite Uzmanı (Kalite Kontrolör)', 'İkiz Görev', '{}', NULL, 100),
    ('Hukuk ve Uyum Direktörü', 'Hukuk ve Uyum Uzmanı', 'İkiz Görev', '{}', NULL, 10),
    ('Hukuk ve Uyum Direktörü', 'Risk ve Kalite Direktörü', 'Geçici Vekil', '{}', NULL, 20),
    ('Hukuk ve Uyum Direktörü', 'Kalite Müdürü', 'Geçici Vekil', '{}', NULL, 30),
    ('Hukuk ve Uyum Direktörü', 'Kalite Müdür Yardımcısı', 'İkiz Görev', '{}', NULL, 40),
    ('Hukuk ve Uyum Direktörü', 'Kalite Yöneticisi', 'İkiz Görev', '{}', NULL, 50),
    ('Hukuk ve Uyum Direktörü', 'İSG Sorumlusu', 'İkiz Görev', '{}', NULL, 60),
    ('Hukuk ve Uyum Direktörü', 'İnsan Kaynakları Müdürü', 'Geçici Vekil', '{}', NULL, 70),
    ('Hukuk ve Uyum Direktörü', 'İnsan Kaynakları Sorumlusu', 'İkiz Görev', '{}', NULL, 80),
    ('Hukuk ve Uyum Direktörü', 'CEO Asistanı', 'İkiz Görev', '{}', NULL, 90),
    ('Hukuk ve Uyum Direktörü', 'Dosya Sorumlusu', 'İkiz Görev', '{}', 'Yalnız yedek', 100)
  ) AS p(asil, rol, tur, bagli, aciklama, sira);

-- ROL-2: rol devri kaydı; kapanan her ikiz/vekil ataması için bir satır. Açık işler devir göreviyle aktarılır (rolDevriIsle).
CREATE TABLE rol_devri (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rol_ref text NOT NULL REFERENCES rol (kimlik),
  eski_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  yeni_ref text REFERENCES kullanici_hesabi (kimlik),
  kapanan_atama_ref uuid NOT NULL REFERENCES rol_atamasi (kimlik),
  neden text NOT NULL CHECK (neden IN ('Rol Sahibine Geçti', 'Bağlı Görev Sona Erdi')),
  durum text NOT NULL DEFAULT 'Bekliyor' CHECK (durum IN ('Bekliyor', 'Devir Görevinde', 'Tamamlandı')),
  kalemler jsonb NOT NULL DEFAULT '[]',
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  tamamlanma_zamani timestamptz,
  bilgi_sinifi text NOT NULL DEFAULT 'Kurumsal' CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'))
);
CREATE INDEX rol_devri_durum ON rol_devri (durum) WHERE durum <> 'Tamamlandı';
GRANT SELECT, INSERT, UPDATE ON rol_devri TO yatonet_uygulama;
CREATE TRIGGER rol_devri_iz AFTER UPDATE OR DELETE ON rol_devri FOR EACH ROW EXECUTE FUNCTION kayit_iz();

CREATE FUNCTION rol_ikiz_devri() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k record;
BEGIN
  IF NEW.atama_turu NOT IN ('Olağan', 'Asıl') OR NEW.atama_durumu <> 'Aktif' THEN RETURN NULL; END IF;
  -- Yalnız yeni etkinleşen atama devri başlatır; var olan etkin atamanın güncellenmesi (ör. Asıl işaretlenmesi) başlatmaz.
  IF TG_OP = 'UPDATE' AND OLD.atama_durumu = 'Aktif' AND OLD.rol_ref = NEW.rol_ref THEN RETURN NULL; END IF;
  FOR k IN UPDATE rol_atamasi SET atama_durumu = 'Kapalı', bitis_tarihi = greatest(baslangic_tarihi, current_date)
             WHERE rol_ref = NEW.rol_ref AND kimlik <> NEW.kimlik AND atama_turu IN ('Geçici Vekil', 'İkiz Görev') AND atama_durumu = 'Aktif'
           RETURNING kimlik, kullanici_ref, rol_ref LOOP
    UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE asil_ref = k.kullanici_ref AND rol_ref = k.rol_ref AND durum = 'Aktif';
    IF k.kullanici_ref <> NEW.kullanici_ref THEN
      INSERT INTO rol_devri (rol_ref, eski_ref, yeni_ref, kapanan_atama_ref, neden) VALUES (k.rol_ref, k.kullanici_ref, NEW.kullanici_ref, k.kimlik, 'Rol Sahibine Geçti');
    END IF;
  END LOOP;
  -- Bağlı görevi kalmayan ikinci sahip ataması (ör. Teknik Müdürün kendi atamasını yapabilmesi için GMY'deki Teknik Müdür) kapanır.
  FOR k IN UPDATE rol_atamasi a SET atama_durumu = 'Kapalı', bitis_tarihi = greatest(a.baslangic_tarihi, current_date)
             WHERE a.atama_turu IN ('Geçici Vekil', 'İkiz Görev') AND a.atama_durumu = 'Aktif' AND cardinality(a.bagli_roller) > 0
               AND NOT EXISTS (SELECT 1 FROM rol_atamasi x WHERE x.rol_ref = ANY(a.bagli_roller) AND x.atama_turu IN ('Geçici Vekil', 'İkiz Görev') AND x.atama_durumu = 'Aktif')
           RETURNING a.kimlik, a.kullanici_ref, a.rol_ref LOOP
    UPDATE vekalet SET durum = 'Kapalı', kapanis_zamani = now() WHERE asil_ref = k.kullanici_ref AND rol_ref = k.rol_ref AND durum = 'Aktif';
    INSERT INTO rol_devri (rol_ref, eski_ref, yeni_ref, kapanan_atama_ref, neden) VALUES (k.rol_ref, k.kullanici_ref, NULL, k.kimlik, 'Bağlı Görev Sona Erdi');
  END LOOP;
  RETURN NULL;
END $$;
CREATE TRIGGER rol_atamasi_ikiz_devri AFTER INSERT OR UPDATE OF atama_durumu, atama_turu, rol_ref ON rol_atamasi FOR EACH ROW EXECUTE FUNCTION rol_ikiz_devri();

INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'rol_devri', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'Sistem', d.gecis, false, false, NULL, NULL
FROM (VALUES
  ('Bekliyor', 'İkiz görev veya geçici vekil ataması kapandı; açık işler henüz taranmadı.', 'Rolün asıl sahibi atanınca veya bağlı görev sona erince', 'Açık iş varsa Devir Görevinde, yoksa Tamamlandı', ARRAY['Devir Görevinde', 'Tamamlandı']::text[]),
  ('Devir Görevinde', 'Eski sahibin açık işleri için atayan makama Rol Devri görevi açıldı.', 'Açık iş bulununca', 'Tüm işler yeni sorumluya atanınca Tamamlandı', ARRAY['Tamamlandı']::text[]),
  ('Tamamlandı', 'Rol devri bitti; devredilecek açık iş kalmadı.', 'Açık iş yoksa veya tümü devredilince', 'Son durum', ARRAY[]::text[])
) d(durum, anlam, giris, cikis, gecis)
ON CONFLICT DO NOTHING;

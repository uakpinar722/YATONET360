-- YG-013 (V-1297): sigorta şirketine ait olduğu bilinen alan adlarından (Ek-2 adresleri, sigorta kullanıcıları, dosyadaki sigorta tarafı) gelen
-- e-postalar için genel ("*") ayrıştırma kuralları. Alan adına özgü kural aynı alan için genel kuralın yerine geçer; Operasyon Müdürü revize eder.
ALTER TABLE eposta_sablon_kurali DROP CONSTRAINT eposta_sablon_kurali_gonderen_alan_adi_check;
ALTER TABLE eposta_sablon_kurali ADD CONSTRAINT eposta_sablon_kurali_gonderen_alan_adi_check CHECK (gonderen_alan_adi = '*' OR gonderen_alan_adi ~ '^[a-z0-9.-]+\.[a-z]{2,}$');
ALTER TABLE eposta_sablon_kurali ALTER COLUMN tanimlayan_ref DROP NOT NULL;
ALTER TABLE eposta_sablon_kurali ADD CONSTRAINT eposta_sablon_kurali_tanimlayan CHECK (tanimlayan_ref IS NOT NULL OR gonderen_alan_adi = '*');
INSERT INTO eposta_sablon_kurali (gonderen_alan_adi, alan, desen) VALUES
  ('*', 'Hasar Dosya No', '(?:Hasar\s*(?:Dosya(?:sı)?)?\s*(?:No|Numarası)|Dosya\s*(?:No|Numarası)|Claim\s*(?:No|Number|Ref(?:erence)?))\s*[:.]?\s*([A-Z0-9][A-Z0-9/._-]{2,30})'),
  ('*', 'Poliçe No', '(?:Poli[çc]e|Policy)\s*(?:No|Numarası|Number)\s*[:.]?\s*([A-Z0-9][A-Z0-9/._-]{2,30})'),
  ('*', 'Yat Adı', '(?:Yat(?:ın)?|Tekne(?:nin)?|Vessel|Yacht)\s*(?:Adı|İsmi|Name)?\s*:\s*([^\n\r]{2,60})'),
  ('*', 'Olay Tarihi', '(?:(?:Olay|Hasar|Kaza)\s*Tarihi|Date\s*of\s*(?:Loss|Incident))\s*:?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})'),
  ('*', 'Olay Yeri', '(?:(?:Olay|Hasar|Kaza)\s*Yeri|Place\s*of\s*(?:Loss|Incident)|Location)\s*:\s*([^\n\r]{2,80})'),
  ('*', 'Sigortalı', '(?:Sigortal[ıi](?:nın)?(?:\s*Adı)?|Insured)\s*:\s*([^\n\r]{2,80})'),
  ('*', 'Telefon', '(?:Telefon|Tel|GSM|Cep|Phone)\s*(?:No)?\s*:\s*(\+?[\d\s()-]{10,20})'),
  ('*', 'E-posta', '(?:E-?posta|E-?mail)\s*:\s*([\w.+-]+@[\w-]+\.[\w.]+)'),
  ('*', 'Olay Açıklaması', '(?:(?:Olay|Hasar)\s*(?:Açıklaması|Özeti)|Description)\s*:\s*([^\n\r]{5,500})');

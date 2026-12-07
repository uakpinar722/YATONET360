-- YG-1664, YG-516: dosya yazışmasında fotoğraf, video, ses ve belge eki (dosyaya kayıtlı belge), konum ve geldiği kanal (e-posta veya WhatsApp yanıtı aynı yazışmaya düşer).
ALTER TABLE dosya_yazismasi ADD COLUMN ek_belge_ref uuid REFERENCES belge (kimlik), ADD COLUMN konum text CHECK (konum IS NULL OR konum ~ '^-?[0-9]{1,2}(\.[0-9]{1,8})?,-?[0-9]{1,3}(\.[0-9]{1,8})?$'),
  ADD COLUMN kanal text NOT NULL DEFAULT 'Program' CHECK (kanal IN ('Program', 'E-posta', 'WhatsApp'));

-- YG-1466: platform bildirim e-postasından açılan sosyal medya kaydını sistem girer; diğer kaynaklarda giren zorunlu kalır.
ALTER TABLE sosyal_medya_kaydi ALTER COLUMN giren_ref DROP NOT NULL;
ALTER TABLE sosyal_medya_kaydi ADD CONSTRAINT sosyal_medya_kaydi_giren_check CHECK (giren_ref IS NOT NULL OR kaynak = 'Platform Bildirimi');

-- YG-222: her karar adımı, kararın verildiği andaki belge sürümüne (sürüm etiketi ve içerik özeti) ve oturuma bağlanır; limit üstü onayda kodun yeniden doğrulandığı işaretlenir.
ALTER TABLE is_karti_adim ADD COLUMN belge_surumu text, ADD COLUMN belge_ozeti text, ADD COLUMN oturum_ref uuid;

-- MC-6-H (CEO 17.12.2026): müşteri faturası teknik kabulden (tedarikte teslimden) sonraki 7 gün içinde kesilmezse firma ve tedarikçi faturası
-- 7. gün o günün kuruyla kesilir (VUK 231/5); sistem fatura düzenleme bildirimini o gün gönderir ve kaydı bu tabloya yazar.
ALTER TABLE faturasiz_is_bildirimi DROP CONSTRAINT faturasiz_is_bildirimi_neden_check;
ALTER TABLE faturasiz_is_bildirimi ADD CONSTRAINT faturasiz_is_bildirimi_neden_check CHECK (neden IN ('Garanti', 'İptal', 'İadesiz Parça', '7 Gün Kuralı'));
-- Keşif bedeli (CEO 17.12.2026, Claude cevabı): sigortaya ayrı faturalanan hasar keşif ve tespit hizmeti etüt, danışmanlık, denetim ve benzeri hizmet sayılır.
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('kesif_tevkifat_pay', 9, 'Sigorta şirketine ayrı faturalanan hasar keşif ve tespit bedelinde KDV tevkifatı payı (KDV GUT I/C-2.1.3.2.2; sigortacı profili yoksa)'),
  ('kesif_tevkifat_payda', 10, 'Sigorta şirketine ayrı faturalanan hasar keşif ve tespit bedelinde KDV tevkifatı paydası')
ON CONFLICT (kod) DO NOTHING;

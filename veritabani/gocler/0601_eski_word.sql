-- BLG-1 (CEO 09.12.2026, V-1310): eski Word biçimi (.doc) de kabul edilir; PDF, Word ve Excel ile aynı boyut sınırı.
UPDATE dosya_siniri SET uzantilar = array_append(uzantilar, 'doc') WHERE 'docx' = ANY(uzantilar) AND NOT ('doc' = ANY(uzantilar));

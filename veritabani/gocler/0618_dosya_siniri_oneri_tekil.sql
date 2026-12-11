-- DNT-46: aynı grup için onaydaki dosya sınırı önerisi tektir (eşzamanlı iki öneri açılmasın).
CREATE UNIQUE INDEX dosya_siniri_onerisi_acik ON dosya_siniri_onerisi (grup) WHERE durum = 'Onayda';

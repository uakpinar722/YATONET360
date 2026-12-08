#!/usr/bin/env bash
# YG-367: firmalar ve bağlama noktaları ana verisi canlı veritabanına kalıcı yüklenir (deneme yüklemesi geliştirme ortamında başarılı).
# Kaynak: LGM_Ana_Veri_Firmalar_ve_Baglama_Noktalari.xlsx; araclar/ana_veri_tsv.py ile üretilen firmalar.tsv ve noktalar.tsv (veri dosyaları depoya konmaz).
# YG-1289, YG-1290: gerçek yükleme iki mutabık denemeden sonra yapılır; her çalışma göç kaydı olarak doğrulanır.
# Kullanım: sudo -u yatonet ANA_VERI_DIZINI=/srv/yatonet/ana_veri ./06_ana_veri_yukle.sh
set -euo pipefail
cd "$(dirname "$0")"; . ./ortak.sh
: "${ANA_VERI_DIZINI:?ANA_VERI_DIZINI (firmalar.tsv ve noktalar.tsv) tanımlı değil}"
for f in firmalar.tsv noktalar.tsv; do [ -r "$ANA_VERI_DIZINI/$f" ] || hata "$ANA_VERI_DIZINI/$f okunamadı."; done
UYGULAMA_KOKU="${UYGULAMA_KOKU:-/opt/yatonet360}"
cd "$UYGULAMA_KOKU/uygulamalar/api"
for n in 1 2; do bilgi "Deneme $n"; npx tsx araclar/ana_veri_aktar.ts "$ANA_VERI_DIZINI"; done
npx tsx araclar/ana_veri_aktar.ts "$ANA_VERI_DIZINI" --uygula
bilgi "Ana veri canlı veritabanına yüklendi."

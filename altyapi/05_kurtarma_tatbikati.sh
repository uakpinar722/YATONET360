#!/usr/bin/env bash
# YG-1273, YG-1279: kurtarma tatbikatı. En son başarılı yedek ayrı veritabanına geri yüklenir; kurtarma süresi, veri kaybı (yedeğin yaşı),
# kayıt sayısı, ilişki ve bütünlük denetlenir; sonuç süreç sınıfı hedefiyle karşılaştırılmak üzere YATONET 360'a bildirilir.
# Kullanım: sudo -u yatonet-yedek ./05_kurtarma_tatbikati.sh [Kritik|Önemli|Destek]
set -euo pipefail
cd "$(dirname "$0")"; . ./ortak.sh
SINIF="${1:-Kritik}"
case "$SINIF" in Kritik|Önemli|Destek) ;; *) hata "Süreç sınıfı Kritik, Önemli veya Destek olmalıdır." ;; esac
UYGULAMA_KOKU="${UYGULAMA_KOKU:-/opt/yatonet360}"
export POSTGRES_SUPER_PAROLA; POSTGRES_SUPER_PAROLA="$(kasa_oku postgres-super-parola)"
export YATONET_SIFRELEME_ANAHTARI; YATONET_SIFRELEME_ANAHTARI="$(kasa_oku sifreleme-anahtari)"
sonuc="$(cd "$UYGULAMA_KOKU/uygulamalar/api" && npx tsx araclar/kurtarma_tatbikati.ts "${YEDEK_ARSIV:-/srv/yedek/arsiv}")"
api POST /altyapi/kurtarma-tatbikati "$(jq -c --arg s "$SINIF" '. + {surecSinifi: $s}' <<<"$sonuc")"
bilgi "Tatbikat sonucu bildirildi: $sonuc"

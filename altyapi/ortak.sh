#!/usr/bin/env bash
# Ortak işlevler: Kasa'dan gizli değer okuma ve YATONET 360'a hizmet hesabıyla istek.
set -euo pipefail

: "${KASA_ADRESI:?KASA_ADRESI tanımlı değil}"
: "${KASA_YOLU:=yatonet360}"
YATONET_ADRES="${YATONET_ADRES:-https://127.0.0.1}"

hata() { echo "HATA: $*" >&2; exit 1; }
bilgi() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }

# Kasa'dan (HashiCorp Vault uyumlu KV v2) değer okur; değer ekrana ve kayda yazılmaz.
kasa_oku() {
  local ad="$1"
  : "${KASA_BELIRTECI:?KASA_BELIRTECI tanımlı değil}"
  curl -fsS -H "X-Vault-Token: ${KASA_BELIRTECI}" "${KASA_ADRESI}/v1/${KASA_YOLU}/data/${ad}" | jq -er '.data.data.deger'
}

# YATONET 360 API isteği: yöntem, yol, isteğe bağlı JSON gövde.
api() {
  local yontem="$1" yol="$2" govde="${3:-}"
  local anahtar; anahtar="$(kasa_oku sunucu-ajani)"
  if [ -n "$govde" ]; then
    curl -fsS -X "$yontem" -H "X-Yatonet-Anahtar: ${anahtar}" -H 'x-yatonet: 1' -H 'content-type: application/json' --data "$govde" "${YATONET_ADRES}/api${yol}"
  else
    curl -fsS -X "$yontem" -H "X-Yatonet-Anahtar: ${anahtar}" "${YATONET_ADRES}/api${yol}"
  fi
}

kok_gerekli() { [ "$(id -u)" -eq 0 ] || hata "Bu betik sudo ile çalıştırılır."; }

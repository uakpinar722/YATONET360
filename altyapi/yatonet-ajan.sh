#!/usr/bin/env bash
# YATONET 360 sunucu ajanı. Alt komutlar:
#   kir-cam      YG-1190: onaylı (Aktif) acil erişimi süreli sudo yetkisi olarak açar; kapatılan erişimin yetkisini kaldırır ve oturumlarını sonlandırır.
#   envanter     YG-1042, YG-1197: işletim sistemi hesapları, gruplar ve sudo yetkileri YATONET 360'a bildirilir; onay kayıtlarıyla karşılaştırma orada yapılır.
#   yedek-islem  YG-1277: Bilgi İşlem Uzmanının açtığı, Ticari İşler Direktörü onaylı yedek işlemleri (indirme, silme, saklama süresi, geri yükleme) yedek hesabıyla uygulanır.
set -euo pipefail
. /etc/yatonet/ajan.env; . /usr/local/lib/yatonet-ortak.sh
ACIL_GRUP=yatonet-acil; SUDO_DIZINI=/etc/sudoers.d

kir_cam() {
  local aktif; aktif="$(api GET /altyapi/kir-cam)"
  # Açılacaklar: Aktif erişimin hesabı sistemde ve acil grubundaysa süreli sudo dosyası yazılır.
  while IFS=$'\t' read -r kimlik hesap; do
    [ -n "$kimlik" ] || continue
    [[ "$hesap" =~ ^[a-z][a-z0-9._-]{1,31}$ ]] || { api POST "/altyapi/kir-cam/$kimlik/uygulandi" '{"durum":"Hata","not":"Geçersiz hesap adı"}' >/dev/null; continue; }
    local dosya="$SUDO_DIZINI/90-acil-$kimlik"
    [ -f "$dosya" ] && continue
    if ! id -nG "$hesap" 2>/dev/null | tr ' ' '\n' | grep -qx "$ACIL_GRUP"; then
      api POST "/altyapi/kir-cam/$kimlik/uygulandi" '{"durum":"Hata","not":"Hesap sunucuda acil erişim grubunda değil"}' >/dev/null; continue
    fi
    printf 'Defaults:%s logfile=/var/log/sudo-acil.log, log_input, log_output\n%s ALL=(ALL:ALL) ALL\n' "$hesap" "$hesap" > "$dosya.tmp"
    chmod 0440 "$dosya.tmp"; visudo -cqf "$dosya.tmp" && mv "$dosya.tmp" "$dosya"
    bilgi "Acil erişim açıldı: $hesap ($kimlik)"
    api POST "/altyapi/kir-cam/$kimlik/uygulandi" '{"durum":"Açıldı"}' >/dev/null
  done < <(jq -r '.acik[] | [.kimlik, .hesap] | @tsv' <<<"$aktif")
  # Kapatılacaklar: listede Aktif olmayan her acil sudo dosyası kaldırılır, kişinin oturumları sonlandırılır.
  for dosya in "$SUDO_DIZINI"/90-acil-*; do
    [ -e "$dosya" ] || continue
    local kimlik="${dosya##*/90-acil-}"
    jq -e --arg k "$kimlik" '.acik[] | select(.kimlik == $k)' <<<"$aktif" >/dev/null && continue
    local hesap; hesap="$(awk '/ALL=\(ALL:ALL\)/ {print $1; exit}' "$dosya")"
    rm -f "$dosya"; [ -n "$hesap" ] && pkill -KILL -u "$hesap" 2>/dev/null || true
    bilgi "Acil erişim kapatıldı: ${hesap:-?} ($kimlik)"
    api POST "/altyapi/kir-cam/$kimlik/uygulandi" '{"durum":"Kapatıldı"}' >/dev/null || true
  done
}

envanter() {
  local hesaplar; hesaplar="$(getent passwd | awk -F: '$3 == 0 || $3 >= 1000 {print $1}' | while read -r h; do
    local kilitli=false; passwd -S "$h" 2>/dev/null | awk '{print $2}' | grep -q '^L' && kilitli=true
    local anahtar=false; [ -s "$(getent passwd "$h" | cut -d: -f6)/.ssh/authorized_keys" ] && anahtar=true
    jq -cn --arg ad "$h" --arg gruplar "$(id -nG "$h" 2>/dev/null)" --argjson kilitli "$kilitli" --argjson anahtar "$anahtar" '{ad: $ad, gruplar: ($gruplar | split(" ")), parolaKilitli: $kilitli, sshAnahtari: $anahtar}'
  done | jq -cs .)"
  local sudo_hesap; sudo_hesap="$(grep -hE '^[a-z%][^#]*ALL=' "$SUDO_DIZINI"/* /etc/sudoers 2>/dev/null | awk '{print $1}' | sort -u | jq -R . | jq -cs .)"
  local root_ssh=false; sshd -T 2>/dev/null | grep -qi '^permitrootlogin yes' && root_ssh=true
  local parola_ssh=false; sshd -T 2>/dev/null | grep -qi '^passwordauthentication yes' && parola_ssh=true
  api POST /altyapi/izin-envanteri "$(jq -cn --arg sunucu "$(hostname -f)" --argjson hesaplar "$hesaplar" --argjson sudo "$sudo_hesap" --argjson rootSsh "$root_ssh" --argjson parolaSsh "$parola_ssh" '{sunucu: $sunucu, hesaplar: $hesaplar, sudo: $sudo, rootSsh: $rootSsh, parolaSsh: $parolaSsh}')" >/dev/null
  bilgi "İzin envanteri bildirildi."
}

yedek_islem() {
  : "${YEDEK_ARSIV:=/srv/yedek/arsiv}"; : "${YEDEK_INDIRME:=/srv/yedek/indirme}"
  local l; l="$(api GET /altyapi/yedek-islemleri)"
  while IFS=$'\t' read -r kimlik islem dosya gun; do
    [ -n "$kimlik" ] || continue
    local ad; ad="$(basename "$dosya")"; local sonuc=Uygulandı not=""
    case "$islem" in
      'İndirme') install -d -m 0750 -o yatonet-yedek -g yatonet-yonetici "$YEDEK_INDIRME"; cp "$YEDEK_ARSIV/$ad" "$YEDEK_INDIRME/$ad" && chmod 0640 "$YEDEK_INDIRME/$ad" && not="Şifreli dosya $YEDEK_INDIRME/$ad" || sonuc=Hata ;;
      'Silme') rm -f "$YEDEK_ARSIV/$ad" && not="Arşivden silindi; silinemez kovadaki kopya kilit süresi dolunca düşer" || sonuc=Hata ;;
      'Saklama Süresi Değişikliği') install -d /etc/yatonet/yedek_saklama.d; echo "$gun" > "/etc/yatonet/yedek_saklama.d/$ad" && not="$gun gün" || sonuc=Hata ;;
      'Geri Yükleme') sonuc=Hata; not="Geri yükleme yalnız Bilgi İşlem Uzmanı gözetiminde 05_kurtarma_tatbikati.sh --hedef ile yapılır" ;;
      *) sonuc=Hata; not="Bilinmeyen işlem" ;;
    esac
    api POST "/altyapi/yedek-islemi/$kimlik/uygulandi" "$(jq -cn --arg s "$sonuc" --arg n "$not" '{sonuc: $s, not: $n}')" >/dev/null
    bilgi "Yedek işlemi $islem: $sonuc"
  done < <(jq -r '.islemler[] | [.kimlik, .islem, .dosya, (.yeni_saklama_gun // "" | tostring)] | @tsv' <<<"$l")
}

case "${1:-}" in
  kir-cam) kir_cam ;;
  envanter) envanter ;;
  yedek-islem) yedek_islem ;;
  *) echo "Kullanım: yatonet-ajan kir-cam|envanter|yedek-islem" >&2; exit 2 ;;
esac

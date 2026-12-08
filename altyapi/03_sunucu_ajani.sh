#!/usr/bin/env bash
# YG-1190, YG-1042, YG-1277: sunucu ajanını kurar. Ajan hizmet hesabı anahtarıyla YATONET 360'a bağlanır (Kasa: sunucu-ajani).
# kir-cam her dakika, yedek-islem 5 dakikada bir, envanter her gün 03:30'da çalışır.
# acil_kullanicilar.txt: acil erişimde yetki açılabilecek kişiler (<YATONET 360 kullanıcı adı> <ssh-ed25519 ...>); kalıcı sudo almazlar.
# Kullanım: sudo YATONET_ADRES=https://... KASA_ADRESI=https://... KASA_BELIRTECI=... ./03_sunucu_ajani.sh acil_kullanicilar.txt
set -euo pipefail
cd "$(dirname "$0")"; . ./ortak.sh
kok_gerekli
LISTE="${1:?acil_kullanicilar.txt yolunu veriniz}"; [ -r "$LISTE" ] || hata "$LISTE okunamadı."
apt-get install -y -qq jq curl >/dev/null

install -d -m 0700 /etc/yatonet
umask 077
cat > /etc/yatonet/ajan.env <<EOF
YATONET_ADRES=${YATONET_ADRES}
KASA_ADRESI=${KASA_ADRESI}
KASA_YOLU=${KASA_YOLU}
KASA_BELIRTECI=${KASA_BELIRTECI:?KASA_BELIRTECI tanımlı değil}
EOF
umask 022
install -m 0755 ./ortak.sh /usr/local/lib/yatonet-ortak.sh
install -m 0750 ./yatonet-ajan.sh /usr/local/sbin/yatonet-ajan

getent group yatonet-acil >/dev/null || groupadd yatonet-acil
while read -r ad anahtar; do
  [ -z "${ad:-}" ] || [ "${ad:0:1}" = '#' ] && continue
  [[ "$ad" =~ ^[a-z][a-z0-9._-]{1,31}$ ]] || hata "Geçersiz kullanıcı adı: $ad"
  id "$ad" >/dev/null 2>&1 || useradd -m -s /bin/bash "$ad"
  passwd -l "$ad" >/dev/null; usermod -aG yatonet-acil "$ad"
  install -d -m 0700 -o "$ad" -g "$ad" "/home/$ad/.ssh"
  printf '%s\n' "$anahtar" > "/home/$ad/.ssh/authorized_keys"; chown "$ad:$ad" "/home/$ad/.ssh/authorized_keys"; chmod 0600 "/home/$ad/.ssh/authorized_keys"
done < "$LISTE"

zamanla() { # ad, takvim
  cat > "/etc/systemd/system/yatonet-ajan-$1.service" <<EOF
[Unit]
Description=YATONET 360 sunucu ajanı: $1
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/yatonet-ajan $1
EOF
  cat > "/etc/systemd/system/yatonet-ajan-$1.timer" <<EOF
[Unit]
Description=YATONET 360 sunucu ajanı zamanlayıcısı: $1
[Timer]
OnCalendar=$2
Persistent=true
[Install]
WantedBy=timers.target
EOF
}
zamanla kir-cam '*-*-* *:*:00'
zamanla yedek-islem '*-*-* *:0/5:00'
zamanla envanter '*-*-* 03:30:00'
systemctl daemon-reload
for z in kir-cam yedek-islem envanter; do systemctl enable --now "yatonet-ajan-$z.timer" >/dev/null; done
/usr/local/sbin/yatonet-ajan envanter
bilgi "Sunucu ajanı kuruldu."

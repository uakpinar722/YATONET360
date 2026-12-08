#!/usr/bin/env bash
# YG-1180, YG-1196: veri diski LUKS2 ile şifrelenir; veritabanı ve belge deposu yalnız bu diskte durur.
# Anahtar Kasa'da (disk-anahtari) tutulur, sunucuya yazılmaz; açılışta yatonet-disk-ac hizmeti Kasa'dan okuyup diski açar.
# Kullanım: sudo VERI_DISKI=/dev/sdb ./01_disk_sifreleme.sh
set -euo pipefail
cd "$(dirname "$0")"; . ./ortak.sh
kok_gerekli
: "${VERI_DISKI:?VERI_DISKI (ör. /dev/sdb) tanımlı değil}"
AD=yatonet-veri; BAGLAMA=/srv/yatonet

apt-get install -y -qq cryptsetup jq curl >/dev/null
anahtar_dosyasi="$(mktemp -p /dev/shm)"; trap 'shred -u "$anahtar_dosyasi" 2>/dev/null || true' EXIT
kasa_oku disk-anahtari > "$anahtar_dosyasi"
[ "$(wc -c < "$anahtar_dosyasi")" -ge 32 ] || hata "Kasa'daki disk anahtarı en az 32 bayt olmalıdır."

if ! cryptsetup isLuks "$VERI_DISKI"; then
  [ -z "$(lsblk -no FSTYPE "$VERI_DISKI" | tr -d '[:space:]')" ] || hata "$VERI_DISKI üzerinde dosya sistemi var; boş disk gerekir."
  bilgi "LUKS2 biçimlendiriliyor: $VERI_DISKI"
  cryptsetup luksFormat --type luks2 --cipher aes-xts-plain64 --key-size 512 --pbkdf argon2id --batch-mode "$VERI_DISKI" "$anahtar_dosyasi"
  cryptsetup open --key-file "$anahtar_dosyasi" "$VERI_DISKI" "$AD"
  mkfs.ext4 -q -L yatonet-veri "/dev/mapper/$AD"
else
  [ -e "/dev/mapper/$AD" ] || cryptsetup open --key-file "$anahtar_dosyasi" "$VERI_DISKI" "$AD"
fi
mkdir -p "$BAGLAMA"; mountpoint -q "$BAGLAMA" || mount "/dev/mapper/$AD" "$BAGLAMA"
mkdir -p "$BAGLAMA/postgresql" "$BAGLAMA/belgeler"

# Açılışta anahtar Kasa'dan okunur; disk açılmadan veritabanı ve uygulama başlamaz.
install -m 0755 ./ortak.sh /usr/local/lib/yatonet-ortak.sh
cat > /usr/local/sbin/yatonet-disk-ac <<EOF
#!/usr/bin/env bash
set -euo pipefail
. /etc/yatonet/ajan.env; . /usr/local/lib/yatonet-ortak.sh
[ -e /dev/mapper/$AD ] || kasa_oku disk-anahtari | cryptsetup open --key-file - "$VERI_DISKI" $AD
mountpoint -q $BAGLAMA || mount /dev/mapper/$AD $BAGLAMA
EOF
chmod 0750 /usr/local/sbin/yatonet-disk-ac
cat > /etc/systemd/system/yatonet-disk-ac.service <<'EOF'
[Unit]
Description=YATONET 360 şifreli veri diskini aç
After=network-online.target
Wants=network-online.target
Before=postgresql.service yatonet360.service
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/yatonet-disk-ac
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload; systemctl enable yatonet-disk-ac.service >/dev/null
bilgi "Veri diski şifreli ve bağlı: $BAGLAMA (PostgreSQL veri dizini ve YATONET_DEPO bu diske ayarlanır)."

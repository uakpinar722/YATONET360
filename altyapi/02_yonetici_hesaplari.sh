#!/usr/bin/env bash
# YG-1197, YG-1190: ortak yönetici hesabı kullanılmaz. Her yönetici kendi hesabı ve SSH anahtarıyla girer; root SSH girişi,
# parola ile giriş ve dağıtımın hazır hesapları kapanır. Kalıcı sudo yalnız yoneticiler.txt'deki kişilere (Ticari İşler Direktörü onaylı liste) verilir;
# diğer kişiler acil erişimde sunucu ajanının açtığı süreli yetkiyi kullanır.
# yoneticiler.txt biçimi: <YATONET 360 kullanıcı adı> <ssh-ed25519 ...>
# Kullanım: sudo ./02_yonetici_hesaplari.sh yoneticiler.txt
set -euo pipefail
cd "$(dirname "$0")"; . ./ortak.sh
kok_gerekli
LISTE="${1:?yoneticiler.txt yolunu veriniz}"; [ -r "$LISTE" ] || hata "$LISTE okunamadı."
GRUP=yatonet-yonetici
getent group "$GRUP" >/dev/null || groupadd "$GRUP"

while read -r ad anahtar; do
  [ -z "${ad:-}" ] || [ "${ad:0:1}" = '#' ] && continue
  [[ "$ad" =~ ^[a-z][a-z0-9._-]{1,31}$ ]] || hata "Geçersiz kullanıcı adı: $ad"
  case "$ad" in root|admin|administrator|ubuntu|yonetici|destek|ortak) hata "Ortak hesap adı kullanılamaz: $ad";; esac
  id "$ad" >/dev/null 2>&1 || useradd -m -s /bin/bash "$ad"
  passwd -l "$ad" >/dev/null   # parola ile giriş yok; yalnız SSH anahtarı
  usermod -aG "$GRUP" "$ad"
  install -d -m 0700 -o "$ad" -g "$ad" "/home/$ad/.ssh"
  printf '%s\n' "$anahtar" > "/home/$ad/.ssh/authorized_keys"; chown "$ad:$ad" "/home/$ad/.ssh/authorized_keys"; chmod 0600 "/home/$ad/.ssh/authorized_keys"
  bilgi "Kişisel yönetici hesabı: $ad"
done < "$LISTE"

# Listede olmayan grup üyeleri çıkarılır (yetki onay kaydıyla sınırlı kalır).
for uye in $(getent group "$GRUP" | cut -d: -f4 | tr ',' ' '); do
  grep -qE "^${uye}[[:space:]]" "$LISTE" || { gpasswd -d "$uye" "$GRUP" >/dev/null; bilgi "Yetki kaldırıldı: $uye"; }
done

# sudo yalnız kişisel hesapla ve kayıtlı olarak; her komut kişi adıyla günlüğe düşer.
cat > /etc/sudoers.d/10-yatonet-yonetici <<EOF
Defaults logfile=/var/log/sudo.log, log_input, log_output
%$GRUP ALL=(ALL:ALL) ALL
EOF
chmod 0440 /etc/sudoers.d/10-yatonet-yonetici; visudo -cq

# Dağıtımın hazır hesapları ve root kilitlenir.
passwd -l root >/dev/null
for h in ubuntu debian admin; do id "$h" >/dev/null 2>&1 && { usermod -L -s /usr/sbin/nologin "$h"; bilgi "Hazır hesap kilitlendi: $h"; }; done

cat > /etc/ssh/sshd_config.d/10-yatonet.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowGroups yatonet-yonetici yatonet-acil
MaxAuthTries 3
LoginGraceTime 30
EOF
sshd -t && systemctl reload ssh
bilgi "Ortak yönetici hesabı engellendi; giriş yalnız kişisel hesap ve SSH anahtarıyla."

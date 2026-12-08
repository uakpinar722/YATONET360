#!/usr/bin/env bash
# YG-1277: yedek ortamı üretim kimliğinden ayrıdır. Uygulama hesabı (yatonet) yedeği yalnız bırakma klasörüne yazabilir; okuyamaz, silemez.
# Arşiv ve silinemez kova yalnız yatonet-yedek hesabına açıktır; kova anahtarları yalnız bu hesabın ortamındadır (Kasa: yedek-kova-*).
# YG-1273: WAL arşivi en geç 15 dakikada bir kapanır; 4 saatlik veri kaybı hedefi (Kritik) bu aralıkla karşılanır.
# Kullanım: sudo ./04_yedek_ortami.sh
set -euo pipefail
cd "$(dirname "$0")"; . ./ortak.sh
kok_gerekli
YEDEK=/srv/yedek; UYGULAMA=yatonet
id yatonet-yedek >/dev/null 2>&1 || useradd -r -m -d /var/lib/yatonet-yedek -s /usr/sbin/nologin yatonet-yedek
id "$UYGULAMA" >/dev/null 2>&1 || hata "Uygulama hesabı ($UYGULAMA) yok; önce uygulamayı kurunuz."

install -d -m 0711 -o yatonet-yedek -g yatonet-yedek "$YEDEK"
install -d -m 1733 -o yatonet-yedek -g "$UYGULAMA" "$YEDEK/gelen"     # bırakma: yazılır, listelenmez, başkasınınki silinmez
install -d -m 0700 -o yatonet-yedek -g yatonet-yedek "$YEDEK/arsiv"
install -d -m 0770 -o yatonet-yedek -g postgres "$YEDEK/wal"
chmod g+s "$YEDEK/wal"

# Bırakılan yedek arşive alınır ve sahibi yedek hesabı olur (uygulama hesabı artık erişemez).
cat > /usr/local/sbin/yatonet-yedek-al <<EOF
#!/usr/bin/env bash
set -euo pipefail
for f in $YEDEK/gelen/*; do [ -f "\$f" ] || continue; mv "\$f" $YEDEK/arsiv/ && chown yatonet-yedek:yatonet-yedek "$YEDEK/arsiv/\$(basename "\$f")" && chmod 0600 "$YEDEK/arsiv/\$(basename "\$f")"; done
EOF
chmod 0750 /usr/local/sbin/yatonet-yedek-al
cat > /etc/systemd/system/yatonet-yedek-al.service <<'EOF'
[Unit]
Description=YATONET 360 yedeklerini arşive al
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/yatonet-yedek-al
EOF
cat > /etc/systemd/system/yatonet-yedek-al.path <<EOF
[Unit]
Description=YATONET 360 yedek bırakma klasörünü izle
[Path]
DirectoryNotEmpty=$YEDEK/gelen
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload; systemctl enable --now yatonet-yedek-al.path >/dev/null

# PostgreSQL WAL arşivi (sürekli arşiv; en geç 15 dakikada bir).
PGCONF="$(ls -d /etc/postgresql/*/main 2>/dev/null | tail -1)"; [ -n "$PGCONF" ] || hata "PostgreSQL yapılandırması bulunamadı."
cat > "$PGCONF/conf.d/90-yatonet-arsiv.conf" <<EOF
wal_level = replica
archive_mode = on
archive_timeout = 900
archive_command = 'test ! -f $YEDEK/wal/%f && cp %p $YEDEK/wal/%f'
EOF
systemctl restart postgresql

# Uygulamanın ortam dosyasında yedek klasörü bırakma klasörüdür; ikinci konum ve kova bilgisi uygulamada tutulmaz.
bilgi "Yedek ortamı ayrıldı. Uygulama ortamında YATONET_YEDEK_KLASORU=$YEDEK/gelen olmalıdır."

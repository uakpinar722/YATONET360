# YATONET 360 üretim sunucusu kurulumu

Bu klasör üretim sunucusunun kurulum ve işletim betiklerini içerir. Sunucu sağlayıcısı seçilince (Ubuntu 24.04 LTS varsayılır) betikler sırayla, kişisel yönetici hesabıyla ve `sudo` ile çalıştırılır. Betikler tekrar çalıştırılabilir; var olan ayarı bozmaz.

Gizli değerler (disk anahtarı, yedek kovası anahtarı, sunucu ajanı anahtarı) betiklerde ve depoda durmaz; Güvenli Kasa'dan (`KASA_ADRESI`, `KASA_BELIRTECI`, `KASA_YOLU`) okunur.

| Sıra | Betik | Gereksinim | Ne yapar |
|---|---|---|---|
| 1 | `01_disk_sifreleme.sh` | YG-1180, YG-1196 | Veri diskini LUKS2 (AES-256-XTS) ile şifreler; veritabanı ve belge deposu yalnız bu diske yazar. Disk anahtarı Kasa'dadır, sunucuda tutulmaz. Kritik belgeler ayrıca uygulama içinde AES-256-GCM ile şifrelidir (DEP-1a). |
| 2 | `02_yonetici_hesaplari.sh` | YG-1197, YG-1190 | Ortak yönetici hesabını engeller: root ile SSH girişi ve parola girişi kapanır, her yönetici kendi hesabı ve SSH anahtarıyla girer, dağıtımın hazır hesapları kilitlenir. |
| 3 | `03_sunucu_ajani.sh` | YG-1190, YG-1042, YG-1277 | Sunucu ajanını kurar: onaylı acil (kır-cam) erişimi süreli `sudo` yetkisi olarak açar ve süresinde kapatır; işletim sistemi ve veritabanı hesaplarını her gün YATONET 360'a bildirir (onay kayıtlarıyla karşılaştırılır); onaylı yedek işlemlerini uygular. |
| 4 | `04_yedek_ortami.sh` | YG-1277, YG-1273 | Yedeği üretim kimliğinden ayrı hesap ve kovada tutar (pgBackRest); WAL arşivi en geç 15 dakikada bir kapanır (4 saatlik veri kaybı hedefinin altında). |
| 5 | `05_kurtarma_tatbikati.sh` | YG-1273, YG-1279 | Son yedeği ayrı örneğe geri yükler, kurtarma süresini ve veri kaybını ölçer, sonucu süreç sınıfı hedefleriyle (Kritik 24 saat / 4 saat, Önemli 48 / 24, Destek 120 / 24) karşılaştırılmak üzere bildirir. |
| 6 | `06_ana_veri_yukle.sh` | YG-367 | Firmalar ve bağlama noktaları ana verisini canlı veritabanına kalıcı yükler (araclar/ana_veri_aktar.ts). |

Sunucu ajanı YATONET 360'a hizmet hesabı anahtarıyla bağlanır (Entegrasyon > Anahtarlar, izin: `altyapi`). Anahtar Kasa'da `sunucu-ajani` adıyla durur.

Betiklerin sözdizimi her derlemede denetlenir (`uygulamalar/api/test/altyapi.test.ts`). Gerçek sunucuda ilk çalıştırma sunucu sağlayıcısı seçilince yapılır (VAR-244).

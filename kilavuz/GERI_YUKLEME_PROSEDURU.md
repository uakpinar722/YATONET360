# YATONET 360 Geri Yükleme Prosedürü

Uygulayan ve gözetim: Bilgi İşlem Uzmanı. Geri yükleme talebinin onayı: Ticari İşler Direktörü (Yedek İşlemi Talebi kartı).

## A. Karar ve kayıt

1. Olay kaydı açılır (Bilgi Güvenliği ve BT sayfasında Güvenlik Alarmları veya Sistem İzleme bölümü); geri yüklenecek yedek seçilir (KVKK ve Uyum sayfasındaki Yedekler bölümü: tür, başlangıç, satır ve belge sayısı, ikinci konum).
2. Bilgi Güvenliği ve BT sayfasındaki Yedek İşlemi Talebi bölümünden **Geri Yükleme** talebi gerekçesiyle Bilgi İşlem Uzmanı açar; Ticari İşler Direktörü onaylar. Onaysız geri yükleme yapılmaz.
3. Uygulama yazmaya kapatılır (hizmet durdurulur). Program geri yükleme öncesinde ayrı bir bakım duyurusu çıkarmaz; kullanıcılar adım 12'deki Gerçek Geri Yükleme Kaydı ile yayımlanan zorunlu duyurudan bilgilenir.

## B. Ön denetim (ayrı veritabanında)

4. Yedek hesabıyla tatbikat çalıştırılır: `sudo -u yatonet-yedek altyapi/05_kurtarma_tatbikati.sh Kritik`. Yedek ayrı veritabanına (`yatonet360_tatbikat`) yüklenir; kayıt sayısı, dosya özeti, yabancı anahtar ilişkileri, örnek belgeler, roller, entegrasyon tanımları ve örnek iş akışı denetlenir.
5. Sonuç KVKK ve Uyum sayfasındaki Geri Yükleme Testleri bölümünde görülür. Bir denetim başarısızsa bir önceki yedek seçilir ve adım 4 tekrarlanır.

## C. Geri yükleme

6. Canlı veritabanının o anki hâli ayrıca yedeklenir (son durum kaybolmasın).
7. Yedek canlı veritabanına yüklenir (`yedekGeriYukle`: tablolar boşaltılır, yedekteki satırlar ve sıra değerleri yazılır; tek işlem içinde, hata olursa geri alınır).
8. Belge deposu yedekteki içerik adresli klasörden eşitlenir; Kritik belgeler şifreli hâliyle taşınır.
9. Göç durumu denetlenir (`npm run kurulum` yalnız eksik göçü uygular).

## D. Doğrulama ve açılış

10. Örnek akış: bir dosya açılır, belgesi görüntülenir, bir onay kartı görülür; rol atamaları ve oturum açma denenir.
11. Veri kaybı süresi (yedek zamanı ile olay zamanı arası) kurtarma hedefiyle karşılaştırılır ve olay kaydına yazılır.
12. Hizmet açılır. Bilgi İşlem Uzmanı, Bilgi Güvenliği ve BT sayfasındaki Gerçek Geri Yükleme Kaydı bölümünde geri yüklenen yedeği ve olay açıklamasını girip **Kaydet ve Duyur** der. Program LGM kullanıcılarına ve dış kullanıcılara 7 gün yayında kalan zorunlu duyuru çıkarır; kapalı olmayan her dosyanın Dosya Sorumlusuna yedek zamanından sonra gelen ihbar ve onayları yeniden girme görevi, Operasyon Müdürüne yeni ihbarları yeniden kaydetme görevi açar (1 iş günü süreli). Kayıplar olay kaydında listelenir.
13. Geri yükleme, Gerçek Geri Yükleme Kaydı ile kapanır; programda ayrıca kapanış onayı adımı yoktur. Kayıt, kaydeden rolle birlikte işlem izine yazılır.

## Değişiklik notu (YG-2100, 21.12.2026)

Prosedür metni programın yaptığı işe uyduruldu; yeni onay kuralı eklenmedi. Değişen cümleler:

- Başlık satırı: "Onay: Ticari İşler Direktörü." yerine "Geri yükleme talebinin onayı: Ticari İşler Direktörü (Yedek İşlemi Talebi kartı)." Onay yalnız adım 2'deki taleptedir.
- Adım 3: "Kullanıcılara bakım bildirimi (Duyuru) yayımlanır" kaldırıldı. Program geri yükleme öncesinde bakım duyurusu çıkarmaz (Duyuru Yayımla yalnız Müdür ve üstündedir, EKS-1); kullanıcılar adım 12'deki zorunlu duyurudan bilgilenir.
- Adım 12: "bakım duyurusu kaldırılır" kaldırıldı; yerine Gerçek Geri Yükleme Kaydı (Kaydet ve Duyur), 7 gün yayında kalan zorunlu duyuru ve yeniden giriş görevleri yazıldı.
- Adım 13: "Bilgi İşlem Uzmanı sonucu onay zincirine gönderir; Ticari İşler Direktörü kapanışı onaylar." yerine "Geri yükleme, Gerçek Geri Yükleme Kaydı ile kapanır; programda ayrıca kapanış onayı adımı yoktur."

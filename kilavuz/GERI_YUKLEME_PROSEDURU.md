# YATONET 360 Geri Yükleme Prosedürü

Uygulayan: Sistem Yöneticisi. Onay: Bilgi İşlem Müdürü ve Bilgi Teknolojileri ve Firma Yönetimi Direktörü. Gözetim: Bilgi İşlem Müdürü.

## A. Karar ve kayıt

1. Olay kaydı açılır (Bilgi Güvenliği ve BT sayfasında Güvenlik Alarmları veya Sistem İzleme bölümü); geri yüklenecek yedek seçilir (KVKK ve Uyum sayfasındaki Yedekler bölümü: tür, başlangıç, satır ve belge sayısı, ikinci konum).
2. Bilgi Güvenliği ve BT sayfasındaki Yedek İşlemi Talebi bölümünden **Geri Yükleme** talebi gerekçesiyle açılır; Bilgi İşlem Müdürü ve Direktör onaylar. Onaysız geri yükleme yapılmaz.
3. Kullanıcılara bakım bildirimi (Duyuru) yayımlanır; uygulama yazmaya kapatılır (hizmet durdurulur).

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
12. Hizmet açılır; bakım duyurusu kaldırılır. Yedek tarihinden sonra yapılan işlemler için kullanıcılara bilgi verilir ve kayıplar olay kaydında listelenir.
13. Bilgi İşlem Müdürü sonucu onay zincirine gönderir; Direktör kapanışı onaylar.

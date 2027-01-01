# YATONET 360 Yönetici ve İşletim El Kitabı

Kapsam: Ticari İşler Direktörü ve Bilgi İşlem Uzmanı (R01 rol yapısı; sistem yöneticisi işleri Bilgi İşlem Uzmanı rolündedir). Kişi adı değil rol yazılır.

## 1. Bileşenler

- **API**: Node.js (Fastify), `uygulamalar/api`. Tüm uçlar `/api` altında; sürüm `/api/v1`.
- **Web**: React, `uygulamalar/web`; mobil uygulama aynı ekranı açar (`mobil/`).
- **Veritabanı**: PostgreSQL. Uygulama `yatonet_uygulama` hesabıyla bağlanır; tablo sahibi ve göçler süper kullanıcıyla.
- **Belge deposu**: içerik adresli klasör (`YATONET_DEPO`); Kritik belgeler uygulama içinde AES-256-GCM ile şifreli; tüm veri diski LUKS2 ile şifreli (`altyapi/01_disk_sifreleme.sh`).
- **Sunucu ajanı**: acil erişim, izin envanteri ve onaylı yedek işlemleri (`altyapi/yatonet-ajan.sh`).

## 2. Ortam dosyası ve gizli değerler

Gizli değerler yalnız sunucudaki ortam dosyasında (`.env.local`) veya Güvenli Kasa'da durur; kaynak koda yazılmaz. Bilgi Güvenliği ve BT sayfasındaki Sağlayıcı Bağlantıları bölümü hangi bağlantının tanımlı olduğunu gösterir (değer göstermez). Gizli değer ve sertifikaların sahibi ve yenileme tarihi Uyum > BT Varlıkları'nda tutulur; süresi 30 gün içinde dolacak olan için görev düşer.

## 3. Kurulum ve güncelleme

1. Sunucu kurulumu: `altyapi/README.md` sırası (disk şifreleme, kişisel yönetici hesapları, sunucu ajanı, yedek ortamı).
2. Uygulama: `npm ci`, ardından `uygulamalar/api` içinde `npm run kurulum` (göçleri sırayla uygular, değer listelerini ve rolleri yükler).
3. Göç geri alma: `npm run geri-al` (her göçün `veritabani/gocler/geri` karşılığı vardır).
4. Üretime yayın yalnız onaylı ortam kapısından (GitHub Actions `uretim` ortamı) yapılır; her değişiklik derleme ve testten geçer.

## 4. Erişim yönetimi

- Rol atamaları Kurumsal Hizmetler sayfasının Görev Alanı Sayfaları kutusundaki Erişim Talebi sayfasından talep edilir, onaydan sonra Erişim ve Rol sayfasında uygulanır; uygulama sonrası gerçek izinler onay kaydıyla karşılaştırılır.
- Dönemsel erişim incelemesi: ayrıcalıklı hesaplar üç ayda bir, diğerleri altı ayda bir. İnceleme paketini Bilgi İşlem Uzmanı hazırlar ve Ticari İşler Direktörünün onayına gönderir. Ortak erişim envanteri (roller, gruplar, entegrasyon anahtarları, veritabanı hesapları, acil erişimler) üç ayda bir Bilgi İşlem Uzmanına görev olarak düşer.
- Sunucuda ortak yönetici hesabı yoktur; kalıcı yönetici yetkisi yalnız `altyapi/yoneticiler.txt` listesindekilere verilir. Sunucu hesapları ve sudo yetkileri her gün ajan tarafından bildirilir; onaylı listede olmayan yetki Bilgi İşlem Uzmanına görev açar.
- Acil (kır-cam) erişim: talep Bilgi Güvenliği ve BT sayfasının Güvenlik Alarmları bölümündeki Acil Erişim kısmından açılır, Ticari İşler Direktörü onaylar (Ticari İşler Direktörünün kendi talebini Genel Müdür Yardımcısı onaylar); kişisel veriye dokunuyorsa veri sahibinin onayı kaydedilir. Onayla birlikte ajan, kişinin sunucu hesabına süreli yetki açar; erişim kapatılınca yetki kaldırılır ve oturumlar sonlandırılır. Kapanışta paylaşılan sırrın yenilendiği teyit edilir ve kullanan ile onaylayan dışındaki biri bağımsız inceleme yazar.

## 5. Yedekleme

- Dört saatlik yedek 48 saat; gece tam yedek 30 gün, Pazar yedekleri 12 hafta, ayın 1'i yedekleri 6 ay saklanır. Gece tam yedek ikinci konuma ve silinemez kovaya da yazılır; ikinci konum yoksa set "Eksik" sayılır ve görev açılır.
- Yedek dosyaları şifrelidir. Uygulama hesabı yedeği yalnız bırakma klasörüne yazar; arşiv ve kova yalnız yedek hesabına açıktır.
- Yedek indirme, silme, saklama süresi değişikliği ve geri yükleme yalnız Bilgi İşlem Uzmanının açtığı talep ve Ticari İşler Direktörünün onayıyla yapılır; onaylı işlemi sunucu ajanı uygular ve sonucu kayda yazar.

## 6. Kurtarma hedefleri

| Süreç sınıfı | En çok kesinti | En çok veri kaybı |
|---|---|---|
| Kritik (ihbar, acil görevlendirme, saha güvenliği kaydı, onaylar) | 24 saat | 4 saat |
| Önemli (teklif, iş emri, belge yükleme, fatura bilgisi) | 48 saat | 24 saat |
| Destek (raporlar, Akademi, duyuru, harita) | 120 saat | 24 saat |

Her ay örnek geri yükleme testi, düzenli aralıklarla tam tatbikat yapılır (`altyapi/05_kurtarma_tatbikati.sh`); sonuç hedefle karşılaştırılır. Örnek test sonucu Ticari İşler Direktörüne İncelendi Olarak Kaydet kartıyla bilgi olarak gider (onay sayılmaz); tam sistem testi ve felaket tatbikatı sonucu Ticari İşler Direktörünün onayına gider.

## 7. İzleme ve olaylar

- Sistem sağlığı: disk doluluğu, saat sapması ve zamanlayıcı nabzı izlenir; eşik aşılınca görev açılır.
- Güvenlik alarmları Bilgi Güvenliği ve BT sayfasının Güvenlik Alarmları bölümünde kabul, inceleme, sınırlama ve kapanış adımlarıyla yürütülür.
- Dış bağlantılar (webhook) imzalıdır; reddedilen teslimler ve son olaylar `/api/webhook/olaylar` ucundan izlenir (ekranda ayrı bölüm yoktur). Bağlantı güvenlik olayı veya ciddi veri uyuşmazlığında askıya alınır.

## 8. Geri yükleme

Ayrıntılı adımlar: `GERI_YUKLEME_PROSEDURU.md`.

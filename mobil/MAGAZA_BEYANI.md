# Mağaza beyanları (YATONET 360 mobil)

Durum: taslak, CEO onayında (VAR-243). Hesap açılışında (YG-501) Play Console ve App Store Connect'e girilir. Metinler V-1302'de kabul edilen izin metinlerine dayanır.

## Google Play: konum izni beyanı (arka plan konumu)

**Özellik:** Acil durum bildirimi sırasında konumun ekran kapalıyken de iletilmesi.

**Neden arka plan konumu gerekir:** Yat sahibi veya yetkilisi acil durum bildirdiğinde nöbetçi ekip, yardım yata ulaşana kadar yatın konumunu izler. Kullanıcı bu sırada telefonu kapatabilir veya başka uygulamaya geçebilir; ön plan konumu bu süreyi kapsamaz.

**Ne zaman ve ne sıklıkla:** Yalnız kullanıcı acil durum bildirimini başlattığında, 10 dakikada bir. Nöbetçi, kullanıcı veya sahaya varış kaydıyla durur. İzin belirteci en çok 48 saat geçerlidir. Bunun dışında arka planda konum alınmaz.

**Kullanıcıya gösterilen izin metni:** "Acil durum bildiriminizde, yardım yatınıza ulaşana kadar konumunuzu ekran kapalıyken de iletmek için; gönderimi istediğiniz an durdurabilirsiniz. Ayrıntılar uygulamadaki Konum İzni bilgilendirmesindedir."

**Sürekli bildirim (ön plan hizmeti):** "Acil durum konumunuz iletiliyor."

**Ön plan hizmeti türü:** location (FOREGROUND_SERVICE_LOCATION).

**Video (Play Console ister):** Uygulamada acil durum bildirimi başlatma, izin isteminin görünmesi, ekran kapalıyken bildirimin görünmesi ve gönderimin durdurulması; ekran kaydı. Kayıt, deneme hesabıyla iç dağıtım derlemesinde (eas.json "ic-dagitim") alınır.

## App Store: konum kullanım açıklaması

Konum kullanım açıklamasında (app.json, NSLocationAlwaysAndWhenInUseUsageDescription) aynı izin metni kullanılır. App Review notuna yukarıdaki "Neden" ve "Ne zaman" paragrafları yazılır.

## Veri güvenliği formu (Google Play) ve gizlilik etiketleri (App Store)

- Konum (kesin): yalnız acil durum ve saha günlüğünde; hizmetin işleyişi için; üçüncü kişiye satılmaz; aktarım şifreli.
- Fotoğraf: saha günlüğü ve hasar bildirimi; kullanıcı seçer veya çeker.
- Cihaz kimliği (anlık bildirim belirteci): bildirim gönderimi için.
- Kayıp veya iptal edilen cihazda ve çıkışta cihazdaki veriler silinir.

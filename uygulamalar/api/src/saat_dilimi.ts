// DNT-94: Kod UTC süreç varsayar (İstanbul için +3 saat ve timeZone: 'Europe/Istanbul' açıkça verilir).
// Süreç yerel saat diliminde (ör. Europe/Istanbul) çalışırsa pg DATE değerleri yerel gece yarısına çevrilir ve
// toISOString() bir önceki günü verir. Bu modül sunucu ve çalıştırıcıda ilk içe aktarılır.
process.env.TZ = 'UTC';
// Veritabanı oturumu İstanbul açılır: SQL'deki current_date ve zaman damgasının ::date dönüşümü İstanbul gününü verir.
// JS Date parametresi DATE sütununa kaymadan yazılır (tarih kısmı alınır); JS tarafında 'bugün' için istanbulBugun() kullanılır.
if (!/TimeZone=/i.test(process.env.PGOPTIONS ?? '')) process.env.PGOPTIONS = `${process.env.PGOPTIONS ?? ''} -c TimeZone=Europe/Istanbul`.trim();

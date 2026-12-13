// DNT-94: Kod UTC süreç varsayar (İstanbul için +3 saat ve timeZone: 'Europe/Istanbul' açıkça verilir); CI da UTC çalışır.
// Süreç yerel saat diliminde (ör. Europe/Istanbul) çalışırsa pg DATE değerleri yerel gece yarısına çevrilir ve
// toISOString() bir önceki günü verir. Bu modül sunucu ve çalıştırıcıda ilk içe aktarılır.
process.env.TZ = 'UTC';
// Veritabanı oturumu da UTC açılır (CI ile aynı); SQL'de İstanbul günü AT TIME ZONE 'Europe/Istanbul' ile açıkça alınır.
// Süreç UTC, oturum İstanbul olursa JS Date parametresi ('…T21:00+00:00') DATE'e bir gün geri yazılır.
if (!/TimeZone=/i.test(process.env.PGOPTIONS ?? '')) process.env.PGOPTIONS = `${process.env.PGOPTIONS ?? ''} -c TimeZone=UTC`.trim();

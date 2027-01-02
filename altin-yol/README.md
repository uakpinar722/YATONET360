# ALTIN YOL · Tarayıcı Regresyon Takımı (KLC-1)

Her yayından önce tek komutla çalışır. Ekranları gerçek kullanıcı gibi, her rol kendi girişiyle ve yalnız ekran düğmeleriyle yürür.

## Çalıştırma

```
npm run altin-yol                    # hepsi: veri tabanı kur + tohumla, API ve web'i başlat, yolları sırayla yürüt, kapat, raporu yaz
npm run altin-yol -- --yol=Y1,Y4     # yalnız seçilen yollar
npm run altin-yol -- --tohum=atla    # var olan takım veri tabanıyla (geliştirme)
npm run altin-yol -- --sunucu=acik   # sonda API ve web açık kalır (geliştirme); --sunucu=var → açık olanları kullan
ALTIN_BAS=7 npm run altin-yol -- --tohum=atla --sunucu=var --yol=Y1   # geliştirme: yolu 7. adımdan başlat (önceki durum .calisma/durum_Y1.json)
ALTIN_GORUNUR=1 …                    # tarayıcıyı görünür aç
```

- **Rapor:** `test-sonuc/altin_yol_<tarih>.md` (yol bazında GEÇTİ/KALDI, adım, kişi, ayrıntı, ekran görüntüsü yolu).
- **Ekran görüntüleri:** `test-sonuc/ekran/<tarih>/` (kalan adımlarda ve telefon genişliği denetiminde).
- **Günlükler:** `altin-yol/.calisma/` (api.log, web.log, tohum.log, yuruyus_<tarih>.log). İkisi de git dışıdır.
- **Çıkış kodu:** 0 bütün yollar geçti, 1 yol kaldı, 2 takım/ortam durdu.

## Ortam

- API `127.0.0.1:3012`, web `127.0.0.1:5175`, veri tabanı `yatonet360_altinyol`. Demo (3001, 5173, `yatonet360`) hiç kullanılmaz.
- Takım yalnız kendi adlı veri tabanını kurar; önceki çalıştırmadan kalmışsa yalnız onu kaldırıp yeniden kurar. Ad, test kapanış temizliğinin (`yatonet360_test*`) ve şablonların (`yatonet360_sablon_*`) desenine uymaz; şablon yalnız kopya kaynağı olarak okunur.
- İletiler gerçek kişiye gitmez (deneme kutusu). TCMB kuru tohumda deneme değeriyle girilir (test ortamı internete çıkmaz).
- Bellek için tek tarayıcı (Edge, başsız) ve yollar sırayla.

## Yapı

| Dosya | Görev |
|---|---|
| `calistir.mjs` | Tek komut: tohum, süreçler, yollar, rapor |
| `tohum.mts` | **Bütün tohum verisi tek dosyada** (`TOHUM` tanımı başta). API ve veri tabanı yalnız burada serbesttir |
| `sunucu.mts`, `vite.altin.mjs` | Takımın API ve web sunucusu |
| `cerceve.mjs` | Yol/adım kaydı, sayfa olayları (pageerror, beklenmeyen 4xx/5xx), ekrandan giriş/çıkış, rapor |
| `ui.mjs` | Düğme, alan, bölüm, kart bulucular (rol ve adla) |
| `davranis.mjs` | Kullanıcı davranışı denetimleri: F5, geri tuşu, çift tıklama, boş form, telefon genişliği (390×844), iş emri geçişi |
| `yollar/` | Yollar (Y1–Y6) ve ortak hasar adımları (`hasar_adimlari.mjs`) |

Aynı sekmede çıkış yapıp başka rolle giriş (SCK-1 türü) her rol değişiminde `Y.gir` içinde kendiliğinden denetlenir.

## Yeni yol ekleme

1. `yollar/y7_ornek.mjs` yazın:

```js
import * as ui from '../ui.mjs';
export default {
  kod: 'Y7', ad: 'Kısa yol adı',
  async calistir(Y, T) {
    await Y.adim('Yat sahibi ana sayfayı açar', async () => {
      const p = await Y.gir('ys');                 // kişi anahtarları cerceve.mjs KISI
      await ui.anaSayfa(p);
      await ui.tikla(p, 'Yeni Talep veya Hasar Bildir', { istekBekle: false });
      await ui.doldur(p, 'Olay Özeti', 'Deneme');  // alan etiketiyle
      if (!(await p.getByText('…').count())) Y.bulgu('… görünmüyor', 'beklenen davranış');
    });
  },
};
```

2. `yollar/index.mjs` içindeki `YOLLAR` listesine ekleyin.
3. Gereken veri varsa yalnız `tohum.mts` içine ekleyin (`TOHUM` tanımı ve ilgili bölüm).

Kurallar:

- Düğmeyi ve alanı **rol ve adla** bulun (`ui.tikla(k, 'Ad')`, `ui.doldur(k, 'Etiket', değer)`, `getByRole`). CSS sınıfına yalnız başka yol yoksa başvurun.
- Adımın işlevi tamamlanamazsa `Kaldi` fırlatın (sonraki bağımlı adımlar atlanır). Program beklenen davranışı göstermiyorsa ama yol sürebiliyorsa `Y.bulgu(metin, beklenen)` yazın.
- Beklenen 4xx (ör. boş form → 400) `Y.beklenenHata([400], async () => …)` içinde yapılır; dışındaki her 4xx/5xx ve pageerror adımı KALDI yapar.
- Veri tabanını yolda yalnız **okuyarak** doğrulama için kullanın (`T.q1`). Yolda kayıt yazmak ve API kısayolu yoktur.
- Bağımsız denetimlerde `Y.adim(ad, fn, { bagimsiz: true })` kullanın (önceki adım kalsa da yürür).

import type { FastifyInstance, RouteOptions } from 'fastify';

/**
 * YG-1162: arama ve otomatik tamamlama yolları ile her birinin kaynak erişim süzgeci. Yetkisiz kayıt başlık, etiket, özet
 * veya öneri olarak dönmez. Bu listede olmayan bir arama yolu eklenirse sunucu açılmaz.
 */
export const ARAMA_SUZGECI: Record<string, string> = {
  '/ara': 'LGM personeli; her dosya dosyaErisimi ile süzülür, firma sonuçları firma.kayit izniyle',
  '/yat/ara': 'ihbar.kaydet izni',
  '/taraf/ara': 'ihbar.kaydet izni; TCKN maskeli',
  '/yat/marka': 'Genel marka kataloğu; kayıt bilgisi içermez',
  '/yat/model': 'Genel model kataloğu; teknik ayrıntı yalnız LGM personeline',
  '/birlestirme/ara': 'Mükerrer kayıt birleştirme yetkisi',
  '/portal/ara': 'Yalnız kullanıcının taraf olduğu dosyalar',
  '/sigorta/ara': 'Yalnız kullanıcının şirketinin veya kendisinin dosyaları',
  '/kartela/ara': 'İşlem kataloğu; fiyat içermez',
  '/yer/ara': 'Yalnız LGM personeli; genel yer adı sözlüğü (il, ilçe, yerleşim, liman), kişisel veri içermez',
  '/firma-portal/ara': 'Yalnız kullanıcının kurumuna verilen iş emirleri',
  '/tedarikci-portal/ara': 'Yalnız kullanıcının kurumuna verilen siparişler',
  '/denetim/arama': 'denetim_izi.goruntule izni',
  '/kvkk-basvuru/:id/arama': 'KVKK başvurusunu yürüten yetkili',
  // EKS4-T3 (CEO 21.12.2026): seçim kutusu aramaları; her biri formun kayıt ucuyla aynı yetki denetimini uygular, yetkisiz kullanıcıya 404 döner.
  '/kurum-talebi/taraf/ara': 'Müşteri ve Paydaş Gelişim Uzmanı; yalnız kurumu tanımlanmamış kurumsal müşteriler; TCKN ve vergi no dönmez',
  '/kurumsal-kurum/ara': 'Müşteri ve Paydaş Gelişim Uzmanı; yalnız kurumu tanımlanmamış kurumsal müşteriler; TCKN ve vergi no dönmez',
  '/dosya/:id/malik/taraf/ara': 'LGM personeli ve dosyaya erişim (dosyaErisimi); TCKN ve vergi no dönmez',
  '/yat/:id/sahip-devri/taraf/ara': 'yat.duzelt izni; yalnız aktif taraflar, yatın mevcut sahibi hariç; TCKN ve vergi no dönmez',
  '/firma/:id/cikar-taraf/ara': 'Firma sicil rolleri; TCKN ve vergi no dönmez',
  '/taraf-risk-olayi/ara': 'Hukuk, Risk ve Uyum Direktörü, Ticari İşler Direktörü, Muhasebe ve Finans Uzmanı; TCKN ve vergi no dönmez',
  '/taraf-kdv-istisna/ara': 'Ticari İşler Direktörü; TCKN ve vergi no dönmez',
  '/dosya/:id/birlestir/ara': 'dosya.ata.operasyon izni ve dosyanın yetki kapsamı; adaylar dosyaErisimi ile süzülür, kapalı dosyalar listelenmez',
};

export const aramaYoluMu = (url: string) => /\/(ara|arama)$/.test(url) || /^\/yat\/(marka|model)$/.test(url);

export function aramaSuzgeciKancasi(s: FastifyInstance) {
  s.addHook('onRoute', (r: RouteOptions) => {
    const u = (r.url ?? '').replace(/^\/api/, '');
    if (aramaYoluMu(u) && !ARAMA_SUZGECI[u]) throw new Error(`Arama yolu erişim süzgeci tanımlanmadan eklenemez: ${u}`);
  });
}

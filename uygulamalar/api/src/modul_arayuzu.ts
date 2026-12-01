/**
 * YG-1143, YAP-1 (CEO 30.11.2026, öneri kabul): modüller arası sürümlü arayüz sözleşmesi. Bir modül başka modülün tablosuna doğrudan yazmaz; tablonun sahibi
 * modülün burada ilan ettiği işlevi kullanır. Sözleşme sürümlüdür: işlev imzası değişirse sürüm artar ve eski imza bir sürüm boyunca korunur.
 * test/modul_arayuzu.test.ts her işlevin sahibi modülden gerçekten dışa açıldığını, test/modul_siniri.test.ts dondurulmuş çapraz yazmaların yalnız azalabildiğini denetler.
 */
export const ARAYUZ_SURUMU = '1.0';

export interface ArayuzIslevi { tablo: string; sahibi: string; dosya: string; islevler: string[]; aciklama: string }

export const MODUL_ARAYUZU: ArayuzIslevi[] = [
  { tablo: 'is_karti', sahibi: 'is', dosya: 'is_motoru.ts', islevler: ['kartAc', 'kartKapat', 'kartDevret'], aciklama: 'İş kartı açma ve bekleyen kartı tür ve nesneyle kapatma.' },
  { tablo: 'denetim_izi', sahibi: 'denetim', dosya: 'denetim.ts', islevler: ['izYaz'], aciklama: 'Değiştirilemez işlem izi.' },
  { tablo: 'bildirim', sahibi: 'bildirim', dosya: 'bildirim.ts', islevler: ['bildir', 'birKez', 'disGonder', 'bildirimGizle', 'tumBildirimOkundu', 'eskiBildirimSil'], aciklama: 'Sistem bildirimi, tek seferlik olay anahtarı, dış ileti (SMS, e-posta), okuma, gizleme ve saklama süresi sonunda silme.' },
  { tablo: 'uyum_gorevi', sahibi: 'uyum', dosya: 'uyum.ts', islevler: ['uyumOlay', 'uyumEngeli'], aciklama: 'Mevzuat uyum görevi açma ve engelleyici kural denetimi.' },
  { tablo: 'onay_yetkisi', sahibi: 'onay', dosya: 'onay_yetkisi.ts', islevler: ['kullaniciNiteligi', 'makamLimiti'], aciklama: 'Onay makamının kullanıcı niteliği ve parasal limiti (YAP-2).' },
  { tablo: 'sablon_metni', sahibi: 'metin', dosya: 'metin.ts', islevler: ['metinGetir', 'epostaKapanisi'], aciklama: 'Onaylı metin kütüphanesinden okuma; yazma yalnız şablon sürüm modülünde.' },
];

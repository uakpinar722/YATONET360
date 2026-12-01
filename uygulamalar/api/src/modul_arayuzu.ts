/**
 * YG-1143, YAP-1 (CEO 30.11.2026, öneri kabul): modüller arası sürümlü arayüz sözleşmesi. Bir modül başka modülün tablosuna doğrudan yazmaz; tablonun sahibi
 * modülün burada ilan ettiği işlevi kullanır. Sözleşme sürümlüdür: işlev imzası değişirse sürüm artar ve eski imza bir sürüm boyunca korunur.
 * test/modul_arayuzu.test.ts her işlevin sahibi modülden gerçekten dışa açıldığını, test/modul_siniri.test.ts dondurulmuş çapraz yazmaların yalnız azalabildiğini denetler.
 */
export const ARAYUZ_SURUMU = '1.1'; // 1.1: iş kartı seçimli kapatma/güncelleme, dosya ve alt tablo yazma işlevleri, kuruluş, belge, onay talebi, hesap, oturum, iş emri, paylaşım, ana kayıt ve rol ataması yazma işlevleri, süre birleştirme (eklemeli; 1.0 imzaları korunur)

export interface ArayuzIslevi { tablo: string; sahibi: string; dosya: string; islevler: string[]; aciklama: string }

export const MODUL_ARAYUZU: ArayuzIslevi[] = [
  { tablo: 'is_karti', sahibi: 'is', dosya: 'is_motoru.ts', islevler: ['kartAc', 'kartKapat', 'kartDevret', 'kartlariKapat', 'kartGuncelle', 'kartKademeIlerlet', 'kartRolDevri'], aciklama: 'İş kartı açma, bekleyen kartı tür ve nesneyle veya seçimle kapatma, süre/öncelik/özet güncelleme, onay kademesi ilerletme ve rol devri.' },
  { tablo: 'dosya', sahibi: 'dosya', dosya: 'dosya_arayuz.ts', islevler: ['dosyaAlanYaz', 'dosyaOlustur', 'dosyaTeslimTarihiYaz', 'dosyaYenidenAcildi'], aciklama: 'Dosya kaydı açma ve dosya alanlarını yazma; statü geçişi dosya.ts statuYaz ile iş kuralından geçer.' },
  { tablo: 'dosya_tarafi', sahibi: 'dosya', dosya: 'dosya_arayuz.ts', islevler: ['dosyaTarafiEkle', 'dosyaTarafiGuncelle', 'dosyaTaraflariniKopyala'], aciklama: 'Dosya tarafı ekleme, güncelleme ve alt dosyaya kopyalama (tek ana kayıt tetikleyiciyle bağlanır).' },
  { tablo: 'dosya_ekibi_atamasi', sahibi: 'dosya', dosya: 'dosya_arayuz.ts', islevler: ['ekipAtamasiEkle', 'ekipAtamasiGuncelle'], aciklama: 'Dosya ekibine atama ve atamayı bitirme/devretme.' },
  { tablo: 'dosya_statu_gecmisi', sahibi: 'dosya', dosya: 'dosya_arayuz.ts', islevler: ['statuGecmisiEkle'], aciklama: 'Statü geçmişine satır ekleme.' },
  { tablo: 'dosya_sigorta_kaydi', sahibi: 'dosya', dosya: 'dosya_arayuz.ts', islevler: ['sigortaKaydiEkle', 'sigortaKaydiGuncelle'], aciklama: 'Dosyanın sigorta kaydı.' },
  { tablo: 'kurulus', sahibi: 'firma', dosya: 'firma_arayuz.ts', islevler: ['kurulusGuncelle', 'kurulusOlustur', 'kurulusTemasKaydet', 'gozdenGecirmeTarihleriniKur'], aciklama: 'Kuruluş kaydı açma, alan yazma (boş değerde mevcut alan korunabilir), temas kaydı ve gözden geçirme tarihi.' },
  { tablo: 'belge', sahibi: 'belge', dosya: 'belge_arayuz.ts', islevler: ['belgeGuncelle', 'sistemBelgesiKaydet', 'belgeIncelemeYaz', 'belgeHassasIsaretle', 'belgeleriImhaEt'], aciklama: 'Belge alanları, sistem belgesi ve ilk sürümü, inceleme sonucu, hassas içerik işareti ve KVKK imhası.' },
  { tablo: 'onay_talebi', sahibi: 'onay', dosya: 'onay_arayuz.ts', islevler: ['onayTalebiGuncelle', 'onayAlicisiniDevret'], aciklama: 'Dış onay talebinin durum, alıcı ve dosya bağı; vekile devirde asıl alıcı korunur.' },
  { tablo: 'kullanici_hesabi', sahibi: 'kimlik', dosya: 'kimlik_arayuz.ts', islevler: ['hesapOlustur', 'hesapGuncelle', 'parolaYaz', 'hesapGuvenlikSifirla', 'hesapDurumuYaz', 'hesapImhaEt', 'disHesaplariPasifYap'], aciklama: 'Hesap açma ve alan yazma; parola ve sürüm yalnız parolaYaz ile, kurtarma sıfırlaması, yönetici durum kararı, KVKK imhası ve kullanılmayan dış hesap.' },
  { tablo: 'oturum', sahibi: 'kimlik', dosya: 'kimlik_arayuz.ts', islevler: ['oturumAc', 'oturumlariSonlandir'], aciklama: 'Oturum açma ve kullanıcı veya adres bazında oturumları tanımlı nedenle sonlandırma.' },
  { tablo: 'is_emri', sahibi: 'firma', dosya: 'firma_arayuz.ts', islevler: ['isEmriGuncelle', 'acilIsEmriAc', 'acilFirmaBedeliYaz'], aciklama: 'İş emri durdurma, yeniden başlatma, kabul ve alan yazma; acil müdahalede AC iş emri ve firma bedeli.' },
  { tablo: 'paylasim_baglantisi', sahibi: 'belge', dosya: 'belge_arayuz.ts', islevler: ['dosyaPaylasimlariniIptalEt', 'belgePaylasimlariniIptalEt', 'paylasimIptalEt'], aciklama: 'Dosya, belge veya tek bağlantı bazında paylaşım bağlantısı iptali.' },
  { tablo: 'taraf', sahibi: 'yat', dosya: 'yat_arayuz.ts', islevler: ['tarafGuncelle', 'tarafOlustur', 'dosyaTaraflariniImhaEt'], aciklama: 'Müşteri ana kaydı açma, alan yazma ve KVKK imhası.' },
  { tablo: 'rol_atamasi', sahibi: 'erisim', dosya: 'erisim_arayuz.ts', islevler: ['rolAta', 'rolAtaAdla', 'rolAtamasiGuncelle', 'kilitRolAta', 'rolAtamasiOnayla'], aciklama: 'Rol atama, kapatma, askıya alma, süre uzatma ve kilit rol ataması (görev ayrılığıyla onay).' },
  { tablo: 'dosya_sure', sahibi: 'sure', dosya: 'sure.ts', islevler: ['sureBaslat', 'sureKur', 'sureBitir', 'sureleriBirlestir'], aciklama: 'Dosya süre sayaçları; birleştirmede ana dosyaya taşıma.' },
  { tablo: 'denetim_izi', sahibi: 'denetim', dosya: 'denetim.ts', islevler: ['izYaz'], aciklama: 'Değiştirilemez işlem izi.' },
  { tablo: 'bildirim', sahibi: 'bildirim', dosya: 'bildirim.ts', islevler: ['bildir', 'birKez', 'disGonder', 'bildirimGizle', 'tumBildirimOkundu', 'eskiBildirimSil'], aciklama: 'Sistem bildirimi, tek seferlik olay anahtarı, dış ileti (SMS, e-posta), okuma, gizleme ve saklama süresi sonunda silme.' },
  { tablo: 'uyum_gorevi', sahibi: 'uyum', dosya: 'uyum.ts', islevler: ['uyumOlay', 'uyumEngeli'], aciklama: 'Mevzuat uyum görevi açma ve engelleyici kural denetimi.' },
  { tablo: 'onay_yetkisi', sahibi: 'onay', dosya: 'onay_yetkisi.ts', islevler: ['kullaniciNiteligi', 'makamLimiti'], aciklama: 'Onay makamının kullanıcı niteliği ve parasal limiti (YAP-2).' },
  { tablo: 'sablon_metni', sahibi: 'metin', dosya: 'metin.ts', islevler: ['metinGetir', 'epostaKapanisi'], aciklama: 'Onaylı metin kütüphanesinden okuma; yazma yalnız şablon sürüm modülünde.' },
];

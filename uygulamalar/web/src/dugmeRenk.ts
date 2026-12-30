/**
 * CEO 16.12.2026: renksiz düğme kalmaz. Yazısı değişken olan düğmenin rengi yazısının anlamından bulunur:
 * olumsuz (Ret, İptal, Kaldır, Durdur…) kırmızı, uyarı (Kısmi, İade, Ertele, İtiraz, Bildir…) turuncu, olumlu (Kabul, Onayla, Doğrula…) yeşil,
 * diğer işlemler lacivert; Vazgeç, Geri, Kapat gibi gezinme düğmeleri temel açık lacivert tonda kalır.
 * BTN-2 (CEO 30.12.2026): Kaydet, Gönder, Onaya Gönder, Oluştur birincil; Onayla, Kabul Et, Teyit evet; Reddet, İptal Et hayir; Ertele, Geri Gönder, Düzenlemeye Dön ertele.
 */
const K = (s: string) => `(?<!\\p{L})(?:${s})(?!\\p{L})`;
const NOTR = /^(Vazgeç|Geri|Önceki|Atla|Kapat|Temizle|Seçimi Temizle|Ayrıntı|Ayrıntıyı Gör|Devam|Giriş|Çıkış|Sıfırla)$/u;
const OZEL: Record<string, string> = { 'Mükerrer Değil': 'evet', 'Değişiklik Yok': 'evet', 'Uygunsuzluk Aç': 'ertele', 'İtirazı Kabul Et': 'evet', 'İade Alındı': 'evet' };
const OLUMSUZ = new RegExp(K('Ret|Reddet|Red|İptal|İptal Et|Sil|Hayır|Unut') + '|Kaldır|Geri Çek|Geri Al|Durdur|Sonlandır|Engelle|İzin Verme|Edilmedi|Değil|^Kaldı$|Çekilemedi|Ulaşılamadı|Arızalı|Bıraktı|Fesih|Katılmayacağım|Bildirilmesin|Alınmadı|Doğrulanmadı|Listeden Çıkar|Sorun Sürüyor|Şüpheli|Kabul Etme|Onaylama', 'u');
const UYARI = /(Düzenlemeye Dön|Kısmi|Çekince|Ertele|İade|Geri Gönder|Revizyon|Düzeltme İste|Askıya|Beklet|Uzat|İtiraz|Ara Ver|Tamamlatma|Hatırlat|Gecikme|Eksik|Bildir$|Bildir \(|Uyar|Risk Kabulü|İstisna|Bant Dışı)/u;
const OLUMLU = /(Kabul|Onay|Uygun|Tamam|Doğrula|Teyit|^Evet|Başlat|Yayımla|Uygula|Okudum|Beyan|Çözüldü|Giderildi|Karşılandı|^Geçti$|Edildi|Düzeltildi|Yapıldı|Verildi|Alındı|Başlanabilir|Etkinleştir|^Etkin$|Aktif|Yürürlüğe|Ödendi|Yayımlandı|Nihai|Kapat$|Bildirildi)/u;
export function dugmeRenk(metin: string): string {
  const y = metin.trim();
  if (y in OZEL) return OZEL[y]!;
  if (NOTR.test(y)) return '';
  if (/Onaya Gönder|Onaya Sun/u.test(y)) return 'birincil'; // BTN-2: formu onaya göndermek ana eylemdir (onaylamak değil)
  return OLUMSUZ.test(y) ? 'hayir' : UYARI.test(y) ? 'ertele' : OLUMLU.test(y) ? 'evet' : 'birincil';
}

/**
 * BTN-3 (CEO 30.12.2026): iki düğme katmanı. Kart/bölüm/formdaki tek ana işlem dolu; ikincil işlemler aynı renkte çerçeveli (.cerceve).
 * Bu yazılar her zaman ikincildir; dolu renk taşıyorlarsa çerçeveli olurlar. Gezinme düğmeleri (Vazgeç, Geri, Kapat) renksiz temel tondadır.
 */
export const IKINCIL_DUGME = /^(?:Tamamlandı|Ertele|.*Hatırlat|Listeye Dön|Raporu Gör|.*Göster|Gizle|Daralt|Düzenle|Değiştir|Yenile|Yazdır|İndir|.* İndir|Önizle|Kopyala|Geri Al|Kaldır|Sil|Çıkar)$/u;
export function dugmeKatman(metin: string): string { return IKINCIL_DUGME.test(metin.trim()) ? ' cerceve' : ''; }

/**
 * CEO 16.12.2026: renksiz düğme kalmaz. Yazısı değişken olan düğmenin rengi yazısının anlamından bulunur:
 * olumsuz (Ret, İptal, Kaldır, Durdur…) kırmızı, uyarı (Kısmi, İade, Ertele, İtiraz, Bildir…) turuncu, olumlu (Kabul, Onayla, Doğrula…) yeşil,
 * diğer işlemler lacivert; Vazgeç, Geri, Kapat gibi gezinme düğmeleri temel açık lacivert tonda kalır.
 */
const K = (s: string) => `(?<!\\p{L})(?:${s})(?!\\p{L})`;
const NOTR = /^(Vazgeç|Geri|Önceki|Atla|Kapat|Temizle|Seçimi Temizle|Ayrıntı|Ayrıntıyı Gör|Devam|Giriş|Çıkış|Sıfırla)$/u;
const OZEL: Record<string, string> = { 'Mükerrer Değil': 'evet', 'Değişiklik Yok': 'evet', 'Uygunsuzluk Aç': 'ertele', 'İtirazı Kabul Et': 'evet', 'İade Alındı': 'evet' };
const OLUMSUZ = new RegExp(K('Ret|Reddet|Red|İptal|İptal Et|Sil|Hayır|Unut') + '|Kaldır|Geri Çek|Geri Al|Durdur|Sonlandır|Engelle|İzin Verme|Edilmedi|Değil|^Kaldı$|Çekilemedi|Ulaşılamadı|Arızalı|Bıraktı|Fesih|Katılmayacağım|Bildirilmesin|Alınmadı|Doğrulanmadı|Listeden Çıkar|Sorun Sürüyor|Şüpheli|Kabul Etme|Onaylama', 'u');
const UYARI = /(Kısmi|Çekince|Ertele|İade|Geri Gönder|Revizyon|Düzeltme İste|Askıya|Beklet|Uzat|İtiraz|Ara Ver|Tamamlatma|Hatırlat|Gecikme|Eksik|Bildir$|Bildir \(|Uyar|Risk Kabulü|İstisna|Bant Dışı)/u;
const OLUMLU = /(Kabul|Onay|Uygun|Tamam|Doğrula|Teyit|^Evet|Başlat|Yayımla|Uygula|Okudum|Beyan|Çözüldü|Giderildi|Karşılandı|^Geçti$|Edildi|Düzeltildi|Yapıldı|Verildi|Alındı|Başlanabilir|Etkinleştir|^Etkin$|Aktif|Yürürlüğe|Ödendi|Yayımlandı|Nihai|Kapat$|Bildirildi)/u;
export function dugmeRenk(metin: string): string {
  const y = metin.trim();
  if (y in OZEL) return OZEL[y]!;
  if (NOTR.test(y)) return '';
  return OLUMSUZ.test(y) ? 'hayir' : UYARI.test(y) ? 'ertele' : OLUMLU.test(y) ? 'evet' : 'birincil';
}

/**
 * BAY-1 ve SAD-1 (CEO 30.12.2026): Dosya sayfası "Bu Aşamada Yapılacaklar" listesinin saf kuralları. Teknik satır adı düz bir cümleye çevrilir
 * ("Form Bekleniyor: X" → "X formunu doldurunuz."), iş türüne uygun düğme yazısı seçilir ve sıra kurulur (gecikmiş, sizin işleriniz, diğerleri).
 */
export type IsSatiri = { is: string; sorumlu: string; kisi?: string | null; engel?: boolean; hedef?: string | null; form?: { hedef: string; rol?: string }; git?: { bolum?: string; dis?: string; yer?: string; not?: string }; /** BAY-1: görev kartından gelen satır */ kart?: string; ustRol?: string | null; hatirlatma?: string | null; /** SDL-M5: izleme kartı satırdan kapanır */ bitir?: boolean };

const FIIL: [RegExp, string][] = [
  [/ Ata$/u, ' atayınız.'], [/ Tamamla$/u, ' tamamlayınız.'], [/ Gir$/u, ' giriniz.'], [/ Yükle$/u, ' yükleyiniz.'], [/ Gönder$/u, ' gönderiniz.'],
  [/ Hazırla$/u, ' hazırlayınız.'], [/ Onayla$/u, ' onaylayınız.'], [/ Seç$/u, ' seçiniz.'], [/ Yap$/u, ' yapınız.'], [/ Ekle$/u, ' ekleyiniz.'],
  [/ Kaydet$/u, ' kaydediniz.'], [/ Planla$/u, ' planlayınız.'], [/ Belirle$/u, ' belirleyiniz.'], [/ Kontrol Et$/u, ' kontrol ediniz.'], [/ Teyit Et$/u, ' teyit ediniz.'],
];
const KRITIK = / \(Zorunlu: Kritik Öncelik\)$/u;

/** Satır adını düz bir cümleye çevirir; alt: varsa gri açıklama satırı. */
export function isCumlesi(is: string, benim: boolean): { cumle: string; alt?: string } {
  const kritik = KRITIK.test(is); const y = is.replace(KRITIK, '').trim();
  const alt = kritik ? 'Kritik öncelikli dosyada zorunludur.' : undefined;
  let m = /^Form Bekleniyor: (.+)$/u.exec(y);
  if (m) return { cumle: `${m[1]} formunu doldurunuz.`, alt };
  m = /^Onay Bekliyor: (.+)$/u.exec(y);
  if (m) return { cumle: benim ? `${m[1]} onayınızı bekliyor.` : `${m[1]} onay bekliyor.`, alt };
  for (const [rx, ek] of FIIL) if (rx.test(y)) return { cumle: y.replace(rx, ek), alt };
  return { cumle: /[.!?]$/.test(y) ? y : `${y}.`, alt };
}

/** İşin türüne uygun düğme yazısı; dış tarafın işi veya bu sayfada olmayan hedefte düğme yok (açıklama bolumeGit ile yazılır). */
export function isDugmesi(y: IsSatiri): string | null {
  if (y.form) return y.form.rol || y.form.hedef === 'et-ata' || / Ata( \(|$)/u.test(y.is) ? 'Ata' : 'Formu Aç';
  if (y.git?.dis) return null;
  if (/^Onay Bekliyor: /u.test(y.is)) return 'Onaya Git';
  if (y.git?.bolum === 'Keşif') return 'Keşfe Git';
  return 'Bölüme Git';
}

/** Sıra: gecikmiş işler, sonra kullanıcının rolündeki işler, sonra diğerleri (her grup içinde sunucu sırası korunur). */
export function isSirala<T extends IsSatiri>(l: readonly T[], roller: ReadonlySet<string>, simdi = Date.now()): T[] {
  const grup = (y: T) => (y.hedef && new Date(y.hedef).getTime() < simdi ? 0 : roller.has(y.sorumlu) ? 1 : 2);
  return l.map((y, n) => ({ y, n })).sort((a, b) => grup(a.y) - grup(b.y) || a.n - b.n).map((x) => x.y);
}

/** Kısayol şeridindeki bölüm simgeleri (yalnız görsel; anlam yazıdadır). */
export const BOLUM_SIMGE: Record<string, string> = {
  'Keşif': '🔍', 'Bulgular': '📋', 'Yönlendirmeli Fotoğraf': '📷', 'Yat': '⛵', 'Süreler': '⏱', 'Taraflar': '👥', 'Belgeler': '📄', 'Fiyat Teklifleri': '💶',
  'İş Emirleri': '🛠', 'Teknik Rapor': '📝', 'Teknik Kabul': '✅', 'Ödeme ve Fatura': '💳', 'Kontrol Listeleri': '☑', 'Testler': '🧪', 'Tedarik': '📦',
};

/**
 * CEO 31.12.2026: kısayol kutucuğunun renk tonu bölüm adına göre sabittir (açık zemin ve aynı tonda sol şerit; stil_kabuk.css ks-ton-*).
 * Aynı bölüm her dosyada aynı renkte görünür; listede olmayan bölüm nötr kalır.
 */
export const BOLUM_TONU: Record<string, 'mavi' | 'mor' | 'deniz' | 'lac' | 'turuncu'> = {
  'Keşif': 'mavi', 'Bulgular': 'mor', 'Yönlendirmeli Fotoğraf': 'deniz', 'Yat': 'lac', 'Süreler': 'turuncu',
  'Teklif Adımları': 'mavi', 'Kapsam ve Metraj Cetveli': 'mor', 'Fiyat Teklifleri': 'turuncu', 'İş Emirleri': 'mavi', 'Teknik Kabul': 'deniz',
  'İç İlerleme Raporu': 'mor', 'Kontrol Listeleri': 'deniz', 'Ödeme ve Fatura': 'turuncu', 'Teslim': 'lac', 'Dosya Ekibi': 'mor',
};

/** BAY-1 (CEO 30.12.2026): başkasının gecikmiş görev kartına "Sorumluya Hatırlat" yalnız kartın üst rolündeki kişiye ve süresi geçmişse; 24 saatte bir (API kuralıyla aynı). */
export function hatirlatilabilir(y: IsSatiri, roller: ReadonlySet<string>, simdi = Date.now()): 'dugme' | 'hatirlatildi' | null {
  if (!y.kart || !y.ustRol || !roller.has(y.ustRol) || roller.has(y.sorumlu) || !y.hedef || new Date(y.hedef).getTime() >= simdi) return null;
  return y.hatirlatma && simdi - new Date(y.hatirlatma).getTime() < 24 * 3_600_000 ? 'hatirlatildi' : 'dugme';
}

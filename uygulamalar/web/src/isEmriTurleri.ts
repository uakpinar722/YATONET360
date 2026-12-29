/**
 * İZL-2 (29.12.2026): iş emri formunda türler kullanıcının dosyadaki rolüne göre listelenir (DNT-134: Garanti ve Düzeltme Teknik Müdürde, diğerleri Operasyon
 * Müdüründe). GRD-1 A: Ek İş ve Garanti ve Düzeltme bağlanacak iş emri yoksa listelenmez. Saf işlevler; form ve test aynı kuralı kullanır.
 */
export const IS_EMRI_TURLERI: readonly (readonly [string, string])[] = [['KN', 'Keşif'], ['ON', 'Onarım'], ['EK', 'Ek İş'], ['GR', 'Garanti ve Düzeltme'], ['PH', 'Planlı Hizmet']];

export function izinliIsEmriTurleri(rollerim: readonly string[], isEmriVar: boolean): (readonly [string, string])[] {
  return IS_EMRI_TURLERI.filter(([a]) => (a === 'GR' ? rollerim.includes('Teknik Müdür') : rollerim.includes('Operasyon Müdürü')) && (isEmriVar || (a !== 'EK' && a !== 'GR')));
}

/**
 * Seçim kutusunun değeri seçeneklerinden biri değilse düzeltilir: tarayıcı listede olmayan değeri ilk seçenek gibi gösterir, form ise eski değerle çalışır.
 * zorunlu: değer geçersizse ilk seçenek alınır (iş emri türü gibi boş seçeneği olmayan kutular); değilse boşa ("Seçiniz") döner.
 */
export function gecerliSecim(deger: string, secenekler: readonly string[], zorunlu = false): string {
  if (deger && secenekler.includes(deger)) return deger;
  return zorunlu ? (secenekler[0] ?? '') : '';
}

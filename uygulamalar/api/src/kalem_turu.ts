/**
 * KTR-1 (CEO 01.01.2027, karar 54): teklif kalem türleri altı değerdir ve her ekranda bu adla görünür. İşin niteliği ve bedel türü iç sınıflandırmadır
 * (kurallar ona bakar); kalem türü seçilince ikisi bu eşlemeyle yazılır. Eski kayıtta kalem türü boşsa nitelik ve bedel türünden türetilir.
 */
export const KALEM_TURU = ['Onarım', 'Yenileme', 'Malzeme', 'İşçilik', 'Nakliye', 'Masraf'] as const;
export type KalemTuru = (typeof KALEM_TURU)[number];
export function kalemTuruEsle(t: KalemTuru): { nitelik: string; bedel: string } {
  return { nitelik: t === 'Yenileme' ? 'Yenileme (Değişim)' : 'Onarım', bedel: t === 'Malzeme' || t === 'Nakliye' || t === 'Masraf' ? t : 'İşçilik' };
}
/** KTR-1: nitelik ve bedel türünden kalem türü (nitelik/bedel LGM'de değişince yeniden türetilir; Onarım ile İşçilik ayrımı mevcut türle korunur). */
export function kalemTuruTuret(nitelik: string | null | undefined, bedel: string | null | undefined, mevcut?: string | null): KalemTuru | null {
  if (bedel === 'Malzeme' || bedel === 'Nakliye' || bedel === 'Masraf') return bedel;
  if ((nitelik ?? '').startsWith('Yenileme')) return 'Yenileme';
  if (bedel === 'İşçilik') return mevcut === 'İşçilik' ? 'İşçilik' : 'Onarım';
  return null;
}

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
  // KTR-2: masraf alt türleri Masraf, kurtarma bedelleri İşçilik sayılır (0716 ile eski kayıtlar da bu eşlemeyle doldu).
  if (['Ulaşım', 'Konaklama', 'Harcırah', 'Gümrük ve İzin Giderleri'].includes(bedel ?? '')) return 'Masraf';
  if (['Kurtarma', 'Çekme / Refakat', 'Dalgıçlık'].includes(bedel ?? '')) return 'İşçilik';
  return null;
}

/**
 * KTR-2 (CEO 01.01.2027, iş 10): LGM elle kapsam cetvelinde kullanıcı yalnız Kalem Türü seçer; iç nitelik ve bedel türünü sistem belirler (sistem-halletsin).
 * Kurallarda kullanılan nitelik değerleri korunur:
 * - Yat Sahibi Talebi (teklif muhatabı kuralı, YG-180): kalem bazında gerçek bir seçimdir; yalnız sigorta bağlantılı dosyada "Özel Nitelik" olarak seçilir.
 * - Kurtarma Hizmeti (kurtarma mahsubu, KURTARMA_BEDEL): yalnız kurtarma operasyonu olan dosyada "Özel Nitelik"; bedel operasyonun hizmet türüdür.
 * - Geçici / Acil Önlem (kabul belgesinde geçici iş): satırın geçici onarım işaretinden gelir.
 * - Keşif ve Test: kartela kodu KESIF- ile başlayan kalemden; Bakım: dosyanın hizmet türünden (Bakım kuralı yoktur, yalnız sınıflandırma).
 * Bedel türü Kalem Türünden türetilir (kalemTuruEsle); masraf alt türleri ve kurtarma bedelleri eski kayıtta kalır.
 */
export const OZEL_NITELIK = ['Yat Sahibi Talebi', 'Kurtarma Hizmeti'] as const;
export type OzelNitelik = (typeof OZEL_NITELIK)[number];
export function cetvelSiniflandir(g: { tur: KalemTuru; ozel?: OzelNitelik | null; gecici?: boolean; kartela?: string | null; hizmetTuru?: string | null; kurtarmaHizmeti?: string | null }): { nitelik: string; bedel: string } {
  const e = kalemTuruEsle(g.tur);
  const nitelik = g.ozel === 'Yat Sahibi Talebi' ? 'Yat Sahibi Talebi'
    : g.gecici ? 'Geçici / Acil Önlem'
    : e.nitelik !== 'Onarım' ? e.nitelik
    : (g.kartela ?? '').startsWith('KESIF-') ? 'Keşif ve Test'
    : /bakım/i.test(g.hizmetTuru ?? '') ? 'Bakım' : e.nitelik;
  const bedel = g.ozel === 'Kurtarma Hizmeti' && e.bedel === 'İşçilik' ? (['Kurtarma', 'Çekme / Refakat', 'Dalgıçlık'].includes(g.kurtarmaHizmeti ?? '') ? g.kurtarmaHizmeti! : 'Kurtarma') : e.bedel;
  return { nitelik, bedel };
}
/** KTR-2: dosyada seçilebilen özel nitelikler (yoksa seçim hiç görünmez). */
export async function ozelNitelikler(db: { query: (s: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }, dosya: string): Promise<{ l: OzelNitelik[]; hizmetTuru: string | null; kurtarmaHizmeti: string | null }> {
  const r = (await db.query(`SELECT d.dosya_niteligi, d.hizmet_turu, (SELECT k.hizmet_turu FROM kurtarma_operasyonu k WHERE k.dosya_ref = d.kimlik ORDER BY k.kimlik LIMIT 1) kurtarma FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!r) return { l: [], hizmetTuru: null, kurtarmaHizmeti: null };
  return { l: [...(r.dosya_niteligi === 'Sigorta bağlantılı' ? ['Yat Sahibi Talebi' as const] : []), ...(r.kurtarma ? ['Kurtarma Hizmeti' as const] : [])], hizmetTuru: (r.hizmet_turu as string | null) ?? null, kurtarmaHizmeti: (r.kurtarma as string | null) ?? null };
}

import type { Pool, PoolClient } from 'pg';

/**
 * FKL-K5 (CEO 28.12.2026): Çözüm Ortağı yalnız işlem kalemini seçer (kod ve branş firma ekranında görünmez). Program seçilen kalemi LGM'ye ve
 * LGM'nin firmaya gönderdiği iş emrine Ana Branş / Alt Branş / Tali Branş / İşlem Kalemi olarak iletir. Kartelada olmayan (Diğer) kalemde
 * branş alanları boştur ve "Kartela Dışı" yazılır. Branş bilgisi yürürlükteki kartela sürümünden, kalem o sürümde yoksa son sürümünden okunur.
 */
type Db = Pool | PoolClient;
export type KalemBrans = { ana_brans: string; alt_brans: string; tali_brans: string; islem: string };
export const KARTELA_DISI = 'Kartela Dışı';

export async function kartelaBranslari(db: Db, kodlar: (string | null | undefined)[]): Promise<Map<string, KalemBrans>> {
  const l = [...new Set(kodlar.filter((k): k is string => Boolean(k)))];
  if (!l.length) return new Map();
  const r = await db.query(`SELECT DISTINCT ON (k.kod) k.kod, k.ana_brans, k.alt_brans, k.tali_brans, k.islem FROM kartela_kalemi k
    WHERE k.kod = ANY($1) ORDER BY k.kod, (k.surum = (SELECT surum FROM kartela_surumu ORDER BY durum = 'Yürürlükte' DESC, surum DESC LIMIT 1)) DESC, k.surum DESC`, [l]);
  return new Map(r.rows.map((x) => [x.kod as string, { ana_brans: x.ana_brans, alt_brans: x.alt_brans, tali_brans: x.tali_brans, islem: x.islem }]));
}

/** Satıra branş alanlarını ekler (kartela dışı kalemde boş, kartela_disi işaretli). */
export async function bransEkle<T extends { kartela_kodu?: string | null }>(db: Db, satirlar: T[]): Promise<(T & { ana_brans: string | null; alt_brans: string | null; tali_brans: string | null })[]> {
  const m = await kartelaBranslari(db, satirlar.map((s) => s.kartela_kodu));
  return satirlar.map((s) => { const b = s.kartela_kodu ? m.get(s.kartela_kodu) : undefined; return { ...s, ana_brans: b?.ana_brans ?? null, alt_brans: b?.alt_brans ?? null, tali_brans: b?.tali_brans ?? null }; });
}

/**
 * Belge tablosu için branş hücreleri: aynı ana / alt / tali grubunda art arda gelen satırda tekrar yazılmaz (kalabalık olmasın). Satır sırası değişmez.
 * Kartela dışı kalemde Ana Branş hücresine "Kartela Dışı" yazılır.
 */
export function bransHucreleri(satirlar: { ana_brans: string | null; alt_brans: string | null; tali_brans: string | null }[], disi = KARTELA_DISI): [string, string, string][] {
  let once = '';
  return satirlar.map((s) => {
    const anahtar = s.ana_brans ? `${s.ana_brans}|${s.alt_brans}|${s.tali_brans}` : '';
    if (!s.ana_brans) { once = ''; return [disi, '', '']; }
    if (anahtar === once) return ['', '', ''];
    once = anahtar; return [s.ana_brans, s.alt_brans ?? '', s.tali_brans ?? ''];
  });
}

import type { Pool, PoolClient } from 'pg';
import { doldur } from './metin.js';

type Db = Pool | PoolClient;
export type MatbuGrup = 'Rapor' | 'Teklif' | 'Bildirim' | 'Tutanak' | 'Fatura Eki' | 'Firma' | 'İç Kayıt';

/**
 * YG-692, YG-1443 (K-163, CEO 20.10.2026): matbu ifadelerin belge grubuna göre yerleşimi. Raporlar M1, M2 / M4, M5, M7, M8, M9; teklif M1 / M3, M4, M5, M7, M8, M9;
 * bildirimler M1 / M6, M8, M9; tutanaklar başta yok / M4, M7, M9; fatura eki M1 / M3, M8, M9; firmaya gidenler M5, M10, M9 (firma metni M9F); iç kayıtlarda yalnız "İç kayıttır".
 */
export const YERLESIM: Record<MatbuGrup, { bas: string[]; son: string[] }> = {
  Rapor: { bas: ['M1', 'M2'], son: ['M4', 'M5', 'M7', 'M8', 'M9'] },
  Teklif: { bas: ['M1'], son: ['M3', 'M4', 'M5', 'M7', 'M8', 'M9'] },
  Bildirim: { bas: ['M1'], son: ['M6', 'M8', 'M9'] },
  Tutanak: { bas: [], son: ['M4', 'M7', 'M9'] },
  'Fatura Eki': { bas: ['M1'], son: ['M3', 'M8', 'M9'] },
  Firma: { bas: [], son: ['M5', 'M10', 'M9F'] },
  'İç Kayıt': { bas: [], son: [] },
};

/** Belge kodunun matbu grubu (PDF türleri). */
export const BELGE_GRUBU: Record<string, MatbuGrup> = {
  'RP-RAP-002': 'Rapor', 'FR-TIC-008': 'Teklif', 'FR-TIC-010': 'Fatura Eki', 'FR-TIC-013': 'Fatura Eki', 'FR-OPS-008': 'Firma', 'FR-OPS-010': 'Tutanak', 'FR-OPS-017': 'Bildirim', 'FR-OPS-016': 'Bildirim',
};

const onbellek = new Map<string, string>();
/** Onaylı metin kütüphanesinden matbu blokların yürürlükteki son sürümleri (TR ve EN) belleğe alınır; üretimden önce çağrılır. */
export async function matbuYukle(db: Db): Promise<void> {
  const { rows } = await db.query(`SELECT DISTINCT ON (kod, dil) kod, dil, metin FROM sablon_metni WHERE kod ~ '^M[0-9]+[A-Z]*$' AND durum = 'Yürürlükte' ORDER BY kod, dil, surum DESC`);
  onbellek.clear(); for (const r of rows) onbellek.set(`${r.kod}|${r.dil}`, r.metin);
}

/** Matbu blok metni; metin yoksa üretim durur (metin uydurulmaz). Alanlar köşeli parantezli yer tutuculardır. */
export function matbu(kod: string, dil: 'tr' | 'en', alanlar: Record<string, string> = {}): string {
  const m = onbellek.get(`${kod}|${dil}`);
  if (m === undefined) throw new Error(`Onaylı matbu metin bulunamadı: ${kod} (${dil})`);
  return doldur(m, alanlar);
}

/** Belgedeki matbu dizisinin grubun yerleşimine uygunluğu: bloklar sırayla bulunmalı; bekleyen bloklar (ör. Destek Hattı numarası gelmemiş M8) ayrıca bildirilir. */
export function yerlesimFarki(grup: MatbuGrup, kullanilan: { bas: string[]; son: string[] }, bekleyen: string[] = []): string[] {
  const f: string[] = [];
  for (const yer of ['bas', 'son'] as const) {
    const beklenen = YERLESIM[grup][yer].filter((k) => !bekleyen.includes(k));
    const k = kullanilan[yer].filter((x) => beklenen.includes(x));
    if (k.join(',') !== beklenen.join(',')) f.push(`${grup} ${yer === 'bas' ? 'başta' : 'sonda'}: beklenen ${beklenen.join(', ') || '—'}, kullanılan ${kullanilan[yer].join(', ') || '—'}`);
  }
  return f;
}

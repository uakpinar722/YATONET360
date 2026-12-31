import type { Pool, PoolClient } from 'pg';

export type Dil = 'tr' | 'en';

/** YG-680, YG-681: 4.000.000,00 (Türkçe), 4,000,000.00 (İngilizce). Para birimi çağıran tarafta sütun başlığına ya da sona yazılır. */
export function tutar(x: number, dil: Dil = 'tr'): string {
  return x.toLocaleString(dil === 'en' ? 'en-US' : 'tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** EKSD-12 (CEO 22.12.2026): miktar tam sayıysa ondalıksız ("2 adet"), ondalıklıysa virgülle ("2,5 kg"; İngilizcede "2.5 kg"); binlik ayırıcı tutardaki gibidir.
 *  Tutar (para) tutar() ile iki ondalıklı kalır. Sayıya çevrilemeyen değer olduğu gibi yazılır. */
export function miktarBicim(x: number | string, dil: Dil = 'tr'): string {
  const n = Number(x);
  return Number.isFinite(n) ? n.toLocaleString(dil === 'en' ? 'en-US' : 'tr-TR', { maximumFractionDigits: 3 }) : String(x);
}

/** T3-108: yyyy-aa-gg biçiminde ve takvimde var olan gün mü ("yarın", 31.02 gibi değerler geçersiz). */
export function isoGunMu(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function gunAy(d: Date | string): string {
  const t = typeof d === 'string' ? new Date(d) : d;
  return new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(t);
}

/** Köşeli alanları doldurur. Eksik alan sessizce boş bırakılmaz; yanlış belge üretilmesin diye hata verir. */
export function doldur(metin: string, alanlar: Record<string, string | string[]>): string {
  // Aynı alan metinde birden çok geçiyorsa (BLD-02: [tarih] iki kez) dizi sırayla yazılır.
  const sayac = new Map<string, number>();
  return metin.replace(/\[([^\]]+)\]/g, (t, ad: string) => {
    const v = alanlar[ad];
    if (v === undefined) throw new Error(`Şablon alanı eksik: ${t}`);
    if (typeof v === 'string') return v;
    const n = sayac.get(ad) ?? 0; sayac.set(ad, n + 1);
    return v[Math.min(n, v.length - 1)]!;
  });
}

/**
 * YG-692, YG-1443, YG-1446: e-postada kapanış matbu blokları katalogdaki yerleşime göre ("sonda M6, M8, M9I") eklenir; M9 türevi (M9, M9I, M9A, M9F) duruma göre
 * katalogdan gelir (D-070), "gövdede" yazan blok ve gövdede zaten teşekkür cümlesi varsa M9 tekrarlanmaz (B-073). Alanı doldurulamayan blok eksik gönderilmez, atlanır.
 */
export async function epostaKapanisi(db: Pool | PoolClient, kod: string, dil: Dil, govde: string, alanlar: Record<string, string>, haric: string[] = []): Promise<string> {
  const y = (await db.query(`SELECT yerlesim FROM sablon_metni WHERE kod = $1 AND yerlesim IS NOT NULL ORDER BY surum DESC LIMIT 1`, [kod])).rows[0]?.yerlesim as string | undefined;
  const son = y?.match(/sonda\s+([^.(;]*)/)?.[1] ?? '';
  if (!son || /gövdede/.test(son)) return '';
  const tesekkur = /teşekkür ederiz|thank you/i.test(govde);
  const bloklar: string[] = [];
  for (const m of son.match(/M\d+[A-Z]*/g) ?? []) {
    if (haric.includes(m) || (m.startsWith('M9') && tesekkur)) continue;
    try { bloklar.push(await metinGetir(db, m, dil, alanlar)); } catch { /* alanı eksik veya metni olmayan blok atlanır */ }
  }
  return bloklar.length ? `\n\n${bloklar.join('\n')}` : '';
}

/** YG-626: sabit metin onaylı kütüphaneden gelir; en güncel yürürlükteki sürüm kullanılır. */
export async function metinGetir(db: Pool | PoolClient, kod: string, dil: Dil, alanlar: Record<string, string | string[]> = {}): Promise<string> {
  const { rows } = await db.query(`SELECT metin FROM sablon_metni WHERE kod = $1 AND dil = $2 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [kod, dil]);
  if (!rows[0]) throw new Error(`Onaylı metin bulunamadı: ${kod} (${dil})`);
  return doldur(rows[0].metin, alanlar);
}

/** DNY-1 (CEO 30.12.2026, kalıcı kural): bildirim, e-posta, SMS, belge ve rapor metninde dosya numarasının yanında parantez içinde yat adı.
 *  Yat adı bilinmiyorsa yalnız numara; boş parantez yazılmaz. Saklanan kimlik ve dosya adları değişmez. */
export function dosyaEtiketi(no: string | null | undefined, yat?: string | null): string {
  const n = (no ?? '').trim(); const y = (yat ?? '').trim();
  if (!n) return y; return y && !n.includes(`(${y})`) ? `${n} (${y})` : n;
}

/**
 * DGR-1 (CEO 30.12.2026, #3b): açılır listede "Diğer" seçilince açıklama zorunludur (3–60 karakter) ve <sütun>_diger alanında saklanır.
 * Diğer dışındaki seçimde açıklama yok sayılır (null). Hata iletisi alan adını verir (ZOR-1).
 */
export function digerDenetle(secim: unknown, metin: unknown, ad: string): { deger: string | null; hata?: string } {
  if (secim !== 'Diğer') return { deger: null };
  const t = typeof metin === 'string' ? metin.trim() : '';
  return t.length >= 3 && t.length <= 60 ? { deger: t } : { deger: null, hata: `${ad} "Diğer" seçildiğinde açıklama yazılmalıdır (3–60 karakter).` };
}
/** DGR-1: görünür ad; Diğer ve açıklama varsa "Diğer: açıklama". */
export const digerAd = (secim: string | null | undefined, metin?: string | null): string => (secim === 'Diğer' && metin?.trim() ? `Diğer: ${metin.trim()}` : (secim ?? ''));

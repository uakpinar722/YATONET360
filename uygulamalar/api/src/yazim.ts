/**
 * YG-1143: tablo sahibi modüllerin arayüz dosyalarında (*_arayuz.ts) kullandığı ortak yazım kurucusu. Sorguyu çalıştırmaz, yalnız kurar;
 * başka modül bunu doğrudan kullanamaz (test/modul_siniri.test.ts denetler). Alan adları kod içinden gelir; yine de biçim ve korunan alan denetlenir.
 */
export const SIMDI = Symbol('simdi');
/** BUGUN değeri sunucu tarihini (current_date) yazar. */
export const BUGUN = Symbol('bugun');
/** koru(v): değer boşsa mevcut alan korunur (coalesce). */
export class Koru { constructor(readonly deger: unknown) {} }
export const koru = (v: unknown) => new Koru(v);

export type Alanlar = Record<string, unknown>;

export function alanAdi(a: string, korunan: ReadonlySet<string> = new Set()): string {
  if (!/^[a-z_]+$/.test(a) || korunan.has(a)) throw new Error(`Alan yazılamaz: ${a}`);
  return a;
}

function setParcasi(alanlar: Alanlar, p: unknown[], korunan: ReadonlySet<string>): string {
  const set: string[] = [];
  for (const [a, v] of Object.entries(alanlar)) {
    const ad = alanAdi(a, korunan);
    if (v === SIMDI) set.push(`${ad} = now()`);
    else if (v === BUGUN) set.push(`${ad} = current_date`);
    else if (v instanceof Koru) { p.push(v.deger); set.push(`${ad} = coalesce($${p.length}, ${ad})`); }
    else { p.push(v); set.push(`${ad} = $${p.length}`); }
  }
  if (!set.length) throw new Error('Yazılacak alan yok.');
  return set.join(', ');
}

/** Koşul: null değer IS NULL, dizi değer = ANY anlamındadır; koşulsuz güncelleme kurulmaz. */
function kosulParcasi(kosul: Alanlar, p: unknown[]): string {
  const k: string[] = [];
  for (const [a, v] of Object.entries(kosul)) {
    const ad = alanAdi(a);
    if (v === null) { k.push(`${ad} IS NULL`); continue; }
    p.push(v); k.push(Array.isArray(v) ? `${ad} = ANY($${p.length})` : `${ad} = $${p.length}`);
  }
  if (!k.length) throw new Error('Güncelleme koşulu zorunludur.');
  return k.join(' AND ');
}

export function guncelleSorgusu(tablo: string, kosul: Alanlar, alanlar: Alanlar, s: { donus?: string[]; korunan?: ReadonlySet<string> } = {}): { sql: string; p: unknown[] } {
  const p: unknown[] = []; const set = setParcasi(alanlar, p, s.korunan ?? new Set(['kimlik', 'olusturma_zamani'])); const k = kosulParcasi(kosul, p);
  return { sql: `UPDATE ${alanAdi(tablo)} SET ${set} WHERE ${k}${s.donus?.length ? ` RETURNING ${s.donus.map((x) => alanAdi(x)).join(', ')}` : ''}`, p };
}

export function ekleSorgusu(tablo: string, alanlar: Alanlar, donus: string[] = ['kimlik']): { sql: string; p: unknown[] } {
  const adlar = Object.keys(alanlar).map((a) => alanAdi(a, new Set(['kimlik']))); const p = Object.values(alanlar);
  if (!adlar.length) throw new Error('Eklenecek alan yok.');
  return { sql: `INSERT INTO ${alanAdi(tablo)} (${adlar.join(', ')}) VALUES (${p.map((_, i) => `$${i + 1}`).join(',')})${donus.length ? ` RETURNING ${donus.map((x) => alanAdi(x)).join(', ')}` : ''}`, p };
}

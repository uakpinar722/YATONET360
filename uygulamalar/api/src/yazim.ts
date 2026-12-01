/**
 * YG-1143: tablo sahibi modüllerin arayüz dosyalarında (*_arayuz.ts) kullandığı ortak yazım kurucusu. Sorguyu çalıştırmaz, yalnız kurar;
 * başka modül bunu doğrudan kullanamaz (test/modul_siniri.test.ts denetler). Alan adları kod içinden gelir; yine de biçim ve korunan alan denetlenir.
 */
export const SIMDI = Symbol('simdi');
/** BUGUN değeri sunucu tarihini (current_date) yazar. */
export const BUGUN = Symbol('bugun');
/** esit(v): koşulda değer null olsa da "alan = değer" yazılır (IS NULL'a dönüşmez; null ile hiçbir satır eşleşmez). */
export class Esit { constructor(readonly deger: unknown) {} }
export const esit = (v: unknown) => new Esit(v);
/** koru(v): değer boşsa mevcut alan korunur (coalesce). */
export class Koru { constructor(readonly deger: unknown) {} }
export const koru = (v: unknown) => new Koru(v);

export type Alanlar = Record<string, unknown>;

export function alanAdi(a: string, korunan: ReadonlySet<string> = new Set()): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(a) || korunan.has(a)) throw new Error(`Alan yazılamaz: ${a}`);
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
    const d = v instanceof Esit ? v.deger : v;
    p.push(d); k.push(Array.isArray(d) ? `${ad} = ANY($${p.length})` : `${ad} = $${p.length}`);
  }
  if (!k.length) throw new Error('Güncelleme koşulu zorunludur.');
  return k.join(' AND ');
}

export function guncelleSorgusu(tablo: string, kosul: Alanlar, alanlar: Alanlar, s: { donus?: string[]; korunan?: ReadonlySet<string> } = {}): { sql: string; p: unknown[] } {
  const p: unknown[] = []; const set = setParcasi(alanlar, p, s.korunan ?? new Set(['kimlik', 'olusturma_zamani'])); const k = kosulParcasi(kosul, p);
  return { sql: `UPDATE ${alanAdi(tablo)} SET ${set} WHERE ${k}${s.donus?.length ? ` RETURNING ${s.donus.map((x) => alanAdi(x)).join(', ')}` : ''}`, p };
}

export function ekleSorgusu(tablo: string, alanlar: Alanlar, donus: string[] = ['kimlik'], s: { catismadaGec?: boolean; kimlikVerilebilir?: boolean } = {}): { sql: string; p: unknown[] } {
  const adlar = Object.keys(alanlar).map((a) => alanAdi(a, s.kimlikVerilebilir ? new Set() : new Set(['kimlik']))); const p: unknown[] = []; const d: string[] = [];
  for (const v of Object.values(alanlar)) { if (v === SIMDI) d.push('now()'); else if (v === BUGUN) d.push('current_date'); else { p.push(v); d.push(`$${p.length}`); } }
  if (!adlar.length) throw new Error('Eklenecek alan yok.');
  return { sql: `INSERT INTO ${alanAdi(tablo)} (${adlar.join(', ')}) VALUES (${d.join(',')})${s.catismadaGec ? ' ON CONFLICT DO NOTHING' : ''}${donus.length ? ` RETURNING ${donus.map((x) => alanAdi(x)).join(', ')}` : ''}`, p };
}

export function silSorgusu(tablo: string, kosul: Alanlar, donus: string[] = []): { sql: string; p: unknown[] } {
  const p: unknown[] = []; const k = kosulParcasi(kosul, p);
  return { sql: `DELETE FROM ${alanAdi(tablo)} WHERE ${k}${donus.length ? ` RETURNING ${donus.map((x) => alanAdi(x)).join(', ')}` : ''}`, p };
}

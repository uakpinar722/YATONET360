import { useEffect, useState } from 'react';
import { istek } from './api';
import { eslesmeSirasi } from './SigortaListesi';

export const DIGER_YER = 'Diğer (Listede Yok)';
/** YG-1558: yer listesi ana veriden; yazdıkça süzülür (baştan, kelime başı, içeren); "Diğer (Listede Yok)" her zaman en altta. */
/**
 * TST-17: konum önerisi kelime bazlı ve yazım hatasına toleranslıdır ("Viaport Marina" → "Viaport Tuzla Marina", "Viaprt Marna" de bulunur). Genel kelimeler
 * (marina, liman, port…) tek başına aranmaz. Listedeki ad ";" sonrasındaki ana veri notlarını göstermez.
 */
const GENEL = new Set(['marina', 'marinası', 'marin', 'port', 'liman', 'limanı', 'yat', 'yatı', 've']);
const norm = (x: string) => x.toLocaleLowerCase('tr').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
const kelime = (x: string) => norm(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** İki kelime en çok bir harf farkıyla (ekleme, silme, değiştirme) aynıysa yakın sayılır; kısa kelimede tam eşleşme ya da önek. */
function yakin(a: string, b: string): boolean {
  if (b.startsWith(a) || a === b) return true; if (a.length < 4) return false;
  const k = b.slice(0, a.length + 1); let i = 0, j = 0, fark = 0;
  while (i < a.length && j < k.length) { if (a[i] === k[j]) { i++; j++; continue; } if (++fark > 1) return false; if (a.length - i > k.length - j) i++; else if (a.length - i < k.length - j) j++; else { i++; j++; } }
  return fark + (a.length - i) <= 1;
}
export const yerAdi = (x: string) => x.split(';')[0]!.trim();
export function yerEslesme(ad: string, ara: string): number {
  const e = eslesmeSirasi(ad, ara); if (e < 3) return e;
  const q = kelime(ara).filter((k) => !GENEL.has(k)); if (!q.length) return 9;
  const ak = kelime(ad);
  return q.every((k) => ak.some((w) => yakin(k, w))) ? 3 : 9;
}
export function YerListesi({ ara = '' }: { ara?: string }) {
  const [l, setL] = useState<string[]>([]);
  useEffect(() => { void istek<string[]>('/yer-listesi').then((x) => setL([...new Set(x.map(yerAdi))])).catch(() => setL([])); }, []);
  const s = l.filter((x) => yerEslesme(x, ara) < 9).sort((x, z) => yerEslesme(x, ara) - yerEslesme(z, ara) || x.localeCompare(z, 'tr')).slice(0, 50);
  return <datalist id="yer-listesi">{s.map((x) => <option key={x} value={x} />)}<option value={DIGER_YER} /></datalist>;
}

/** ARM-1: yer adları (ana veri) ortak liste kutusu için; bir kez yüklenir. */
let YERLER: Promise<string[]> | null = null;
export function useYerAdlari() {
  const [l, setL] = useState<string[]>([]);
  useEffect(() => { void (YERLER ??= istek<string[]>('/yer-listesi').then((x) => [...new Set(x.map(yerAdi))]).catch(() => [])).then(setL); }, []);
  return l;
}

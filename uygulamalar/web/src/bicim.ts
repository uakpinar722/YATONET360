/** YG-1384, YG-1383: tutar 1.234,56 EUR / TL; tarih gg.aa.yyyy, saat ss:dd (TSİ). Boş değer "---". */
export const eur = (x: string | number | null | undefined) => (x === null || x === undefined || x === '' ? '---' : `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`);
export const tl = (x: string | number | null | undefined) => (x === null || x === undefined || x === '' ? '---' : `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`);
export const tarih = (x: string | Date | null | undefined) => (x ? new Date(x).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Istanbul' }) : '---');
/** CEO 16.12.2026: tarih ile saat arasında ayraç (16.12.2026 · 16:00). */
const ayrac = (s: string) => s.replace(/^(\d{2}\.\d{2}\.\d{4})[\s,  ]+/u, '$1 · '); // tarayıcı tarih ile saat arasına bölünmez boşluk koyabilir
export const tarihSaat = (x: string | Date | null | undefined) => (x ? ayrac(new Date(x).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })) : '---');
/** YG-1383: sistem damgası saniyeli ve TSİ (GG.AA.YYYY SS:DD:SS). */
export const damga = (x: string | Date | null | undefined) => (x ? ayrac(new Date(x).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Istanbul' })) : '---');
/** DNT-10: veriden gelen bağlantı yalnız http(s) ise tıklanır; javascript: gibi adresler bağlantıya dönüşmez. */
export const guvenliAdres = (x: string | null | undefined) => (x && /^https?:\/\//i.test(x.trim()) ? x.trim() : undefined);
/**
 * DNT-13: elle girilen sayı. Virgül varsa Türkçe biçim (1.234,56 → 1234.56); virgül yoksa üçlü gruplanmış noktalar binlik ayıracıdır
 * (4.000 → 4000); diğer durumda nokta ondalıktır (12.5 → 12.5). Kur, miktar ve oran gibi alanlarda binlik yorumu kapatılır (binlik: false).
 */
export const sayiOku = (x: string | number | null | undefined, binlik = true): number => {
  if (typeof x === 'number') return x;
  let s = String(x ?? '').replace(/\s/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (binlik && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 0 ile başlayan (0.125) ondalıktır
  return Number(s);
};

/** DNT-84: tarih alanı boş veya geçersizse undefined döner; tarayıcıda "Invalid time value" hatası yerine sunucunun Türkçe zorunlu alan uyarısı görünür. */
export const isoZaman = (x: string | null | undefined): string | undefined => { if (!x) return undefined; const d = new Date(x); return Number.isNaN(d.getTime()) ? undefined : d.toISOString(); };
/**
 * EKSD-12 (CEO 22.12.2026): miktar yazımı tek kuraldan. Tam sayı ondalıksız ("2 adet"), ondalıklı virgülle ("2,5 kg"); sunucudan gelen "2.000" (numeric) iki bin okunmaz.
 * Sayıya çevrilemeyen değer olduğu gibi yazılır; boş değer tire.
 */
export const miktar = (x: string | number | null | undefined) => (x === null || x === undefined || x === '' ? '—' : Number.isFinite(Number(x)) ? Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 3 }) : String(x));

/** COS-5 A (CEO 30.12.2026): firmanın vergi numarası 10 haneli VKN (kontrol hanesi) veya şahıs işletmesinde 11 haneli TC Kimlik No (resmî algoritma); sunucu (api/src/yat.ts firmaVergiNoGecerli) aynı kuralla denetler. */
export const firmaVergiNoGecerli = (v: string): boolean => {
  if (/^[0-9]{10}$/.test(v)) {
    let top = 0;
    for (let i = 0; i < 9; i++) { const x = (Number(v[i]) + 9 - i) % 10; const k = x === 9 ? 9 : (x * 2 ** (9 - i)) % 9; top += x === 0 ? 0 : k === 0 ? 9 : k; }
    return (10 - (top % 10)) % 10 === Number(v[9]);
  }
  if (!/^[1-9][0-9]{10}$/.test(v)) return false;
  const h = [...v].map(Number);
  const tek = h[0]! + h[2]! + h[4]! + h[6]! + h[8]!; const cift = h[1]! + h[3]! + h[5]! + h[7]!;
  return ((tek * 7 - cift) % 10 + 10) % 10 === h[9] && h.slice(0, 10).reduce((a, x) => a + x, 0) % 10 === h[10];
};

/** T3-220: "2026-11" dönemi ekranda "Kasım 2026" (ham yıl-ay yazılmaz); biçim dışı değer olduğu gibi döner. */
const AY_ADI = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const donemAdi = (x: string | null | undefined): string => { const m = /^(\d{4})-(\d{2})$/.exec(x ?? ''); return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${AY_ADI[Number(m[2]) - 1]} ${m[1]}` : (x ?? ''); };
/** DNY-1 (CEO 30.12.2026, kalıcı kural): dosya numarasının yanında parantez içinde yat adı gösterilir ("LGM-2026-11-0002 (M/Y Enderin)").
 *  Yat adı bilinmiyorsa yalnız numara yazılır; boş parantez yazılmaz. Yalnız gösterim içindir; saklanan kimlik, dosya adı ve anahtar değişmez. */
export const dosyaEt = (no: string | null | undefined, yat?: string | null): string => {
  const n = (no ?? '').trim(); const y = (yat ?? '').trim();
  if (!n) return y; return y && !n.includes(`(${y})`) ? `${n} (${y})` : n;
};
/** DGR-1 (CEO 30.12.2026): "Diğer" seçiminde yazılan açıklama görünür ad olur ("Diğer: açıklama"). */
export const digerAd = (secim: string | null | undefined, metin?: string | null): string => (secim === 'Diğer' && metin?.trim() ? `Diğer: ${metin.trim()}` : (secim ?? ''));
/** DGR-1: Diğer seçiliyken açıklama 3–60 karakter değilse eksik sayılır. */
export const digerEksik = (secim: string | null | undefined, metin: string | null | undefined): boolean => secim === 'Diğer' && ((metin ?? '').trim().length < 3 || (metin ?? '').trim().length > 60);

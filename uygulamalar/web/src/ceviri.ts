/**
 * YG-1390, YG-1391: tercih dili İngilizce olan kullanıcıda ekran sabit metinleri onaylı çeviri kütüphanesinden gösterilir (/arayuz-metinleri).
 * Yalnız birebir eşleşen sabit metin çevrilir; onaylı karşılığı olmayan metin Türkçe kalır. Giriş alanları ve data-cevirme işaretli bölümler
 * değiştirilmez (gönderilen değerler Türkçe kalır). P-4 (KLC-1): seçim kutusunda yalnız value niteliği olan seçeneğin görünen metni çevrilir
 * (gönderilen değer value'dan okunur, Türkçe kalır); value niteliği olmayan seçenek (değeri metninin kendisi) çevrilmez.
 */
const NITELIK = ['placeholder', 'aria-label', 'title'];
let sozluk: Record<string, string> = {};
// YG-1390: değişken içeren metin "{}" yer tutucusuyla kütüphanededir (ör. "{} gün kaldı" → "{} days left"); yakalanan değerler aynen taşınır.
let kaliplar: { r: RegExp; en: string }[] = [];
/** ÇEV-2 A (K44, karar 130): etkin ekran dili. Cümleye giren değerleri (tarih ifadesi, eksik alan listesi) üreten yardımcılar bu dile göre yazar. */
export type Dil = 'tr' | 'en';
let etkin: Dil = 'tr';
export const etkinDil = (): Dil => etkin;
/** Değeri dile göre yazar: İngilizcede kütüphanedeki birebir karşılığı (kalıp uygulanmaz, özel ad bozulmaz; yoksa Türkçesi), Türkçede aynen. */
export const yerel = (tr: string, dil: Dil = etkin) => (dil === 'en' ? sozluk[tr] || tr : tr);
/** ÇEV-2 A: eksik alan listesi virgülle; İngilizcede alan adları kütüphanedeki karşılığıyla. */
export const virgulle = (l: string[], dil: Dil = etkin) => l.map((x) => yerel(x, dil)).join(', ');
const kacir = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function karsilik(k: string): string | undefined {
  const e = sozluk[k]; if (e) return e;
  for (const x of kaliplar) { const m = x.r.exec(k); if (m) { let i = 1; return x.en.replace(/\{\}/g, () => m[i++] ?? ''); } }
  return undefined;
}
let gozcu: MutationObserver | null = null;

const atla = (e: Element | null) => { if (!e || e.closest('textarea, [contenteditable], [data-cevirme]')) return true; const o = e.closest('option'); return o ? !o.hasAttribute('value') : false; };

function cevir(n: Node) {
  if (n.nodeType === Node.TEXT_NODE) {
    const v = n.nodeValue ?? ''; const k = v.trim(); const e = k && karsilik(k);
    if (e && e !== k && !atla(n.parentElement)) n.nodeValue = v.replace(k, e);
    return;
  }
  if (n.nodeType !== Node.ELEMENT_NODE) return;
  const el = n as Element; if (atla(el)) return;
  for (const a of NITELIK) { const v = el.getAttribute(a)?.trim(); const e = v && karsilik(v); if (v && e && e !== v) el.setAttribute(a, e); }
  for (const c of Array.from(el.childNodes)) cevir(c);
}

/** Sözlüğü ve kalıpları yükler (ekrana dokunmaz). ÇEV-2 A: sözlük doluysa etkin dil İngilizcedir. */
export function sozlukYukle(s: Record<string, string>) {
  sozluk = s; etkin = Object.keys(s).length ? 'en' : 'tr';
  // DNT-19d: en uzun sabit kısmı olan kalıp önce denenir; kısa genel kalıp (ör. "{} gönderilmiştir.") uzun cümleyi yarım çevirmez.
  kaliplar = Object.entries(s).filter(([k]) => k.includes('{}')).sort(([a], [b]) => b.replace(/\{\}/g, '').length - a.replace(/\{\}/g, '').length).map(([k, en]) => ({ r: new RegExp(`^${k.split('{}').map(kacir).join('(.+?)')}$`), en }));
}

export function ceviriBaslat(s: Record<string, string>) {
  sozlukYukle(s); document.documentElement.lang = 'en';
  if (!Object.keys(s).length) return;
  cevir(document.body);
  gozcu?.disconnect();
  gozcu = new MutationObserver((l) => { for (const m of l) { if (m.type === 'childList') m.addedNodes.forEach(cevir); else cevir(m.target); } });
  gozcu.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NITELIK });
}

export function ceviriDurdur() { gozcu?.disconnect(); gozcu = null; sozluk = {}; kaliplar = []; etkin = 'tr'; document.documentElement.lang = 'tr'; }

/**
 * YG-1390, YG-1391: tercih dili İngilizce olan kullanıcıda ekran sabit metinleri onaylı çeviri kütüphanesinden gösterilir (/arayuz-metinleri).
 * Yalnız birebir eşleşen sabit metin çevrilir; onaylı karşılığı olmayan metin Türkçe kalır. Seçim kutusu seçenekleri, giriş alanları ve
 * data-cevirme işaretli bölümler değiştirilmez (gönderilen değerler Türkçe kalır).
 */
const NITELIK = ['placeholder', 'aria-label', 'title'];
let sozluk: Record<string, string> = {};
// YG-1390: değişken içeren metin "{}" yer tutucusuyla kütüphanededir (ör. "{} gün kaldı" → "{} days left"); yakalanan değerler aynen taşınır.
let kaliplar: { r: RegExp; en: string }[] = [];
const kacir = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function karsilik(k: string): string | undefined {
  const e = sozluk[k]; if (e) return e;
  for (const x of kaliplar) { const m = x.r.exec(k); if (m) { let i = 1; return x.en.replace(/\{\}/g, () => m[i++] ?? ''); } }
  return undefined;
}
let gozcu: MutationObserver | null = null;

const atla = (e: Element | null) => !e || Boolean(e.closest('select, option, textarea, [contenteditable], [data-cevirme]'));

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

export function ceviriBaslat(s: Record<string, string>) {
  sozluk = s; document.documentElement.lang = 'en';
  // DNT-19d: en uzun sabit kısmı olan kalıp önce denenir; kısa genel kalıp (ör. "{} gönderilmiştir.") uzun cümleyi yarım çevirmez.
  kaliplar = Object.entries(s).filter(([k]) => k.includes('{}')).sort(([a], [b]) => b.replace(/\{\}/g, '').length - a.replace(/\{\}/g, '').length).map(([k, en]) => ({ r: new RegExp(`^${k.split('{}').map(kacir).join('(.+?)')}$`), en }));
  if (!Object.keys(s).length) return;
  cevir(document.body);
  gozcu?.disconnect();
  gozcu = new MutationObserver((l) => { for (const m of l) { if (m.type === 'childList') m.addedNodes.forEach(cevir); else cevir(m.target); } });
  gozcu.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NITELIK });
}

export function ceviriDurdur() { gozcu?.disconnect(); gozcu = null; sozluk = {}; kaliplar = []; document.documentElement.lang = 'tr'; }

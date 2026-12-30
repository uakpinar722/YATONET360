import { useState, type FocusEvent, type KeyboardEvent } from 'react';

/**
 * ARM-1 (CEO 30.12.2026): listeden seçilen arama kutularının ortak davranışı (Marka, Model, firma, sigorta şirketi, yer/marina/tesis, işlem araması,
 * kişi seçimi, hasar bölgesi). Kutudan geçerli bir seçim yapılmadan çıkılırsa (odak kaybı veya Esc) yazılan metin kalmaz: önceki geçerli değer geri gelir
 * ya da kutu boşalır. Yalnız tek bir tam eşleşme varsa (büyük-küçük harf ve Türkçe harf farkı gözetilmeden) çıkışta o seçenek kendiliğinden seçilir.
 * Serbest metin yalnız açık yollarla girilir ("Listede yok", "Diğer (Kartelada Yok)").
 */

/** Karşılaştırma biçimi: boşluklar sadeleşir, harfler küçülür, Türkçe harfler ve aksanlar düzleşir (İ/ı/i, ş/s, ğ/g, ü/u, ö/o, ç/c). */
export const esitlikAnahtari = (x: string) => x.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');

export type BlurSonucu<T> = { metin: string; secim: T | null; degisti: boolean };

/**
 * Kutudan çıkışta ne olacağını belirler (saf işlev).
 * - Metin boşsa: seçim temizlenir.
 * - Metin önceki geçerli değerle aynıysa: değer korunur.
 * - Seçenekler içinde tam bir eşleşme varsa: o seçilir (metin seçeneğin yazımına döner).
 * - Diğer her durumda: önceki geçerli değer geri gelir (yoksa kutu boşalır).
 */
export function blurCozumle<T>(metin: string, secenekler: readonly T[], ad: (t: T) => string, onceki: string): BlurSonucu<T> {
  const a = esitlikAnahtari(metin);
  if (!a) return { metin: '', secim: null, degisti: onceki !== '' };
  if (onceki && a === esitlikAnahtari(onceki)) return { metin: onceki, secim: null, degisti: false };
  const es = secenekler.filter((s) => esitlikAnahtari(ad(s)) === a);
  const tek = es.length === 1 ? es[0]! : es.length > 1 && new Set(es.map(ad)).size === 1 ? es[0]! : null;
  if (tek) return { metin: ad(tek), secim: tek, degisti: ad(tek) !== onceki };
  return { metin: onceki, secim: null, degisti: false };
}

/**
 * Ortak seçim kutusu kancası: öneri listesinin açık/kapalı durumu, ok tuşları, Enter, Esc ve odak kaybında blurCozumle.
 * Üst bileşen metni ve geçerli değeri tutar; kanca yalnız davranışı verir. kok, kutu ile listeyi saran öğeye verilir.
 */
export function useSecimKutusu<T>(p: {
  secenekler: readonly T[]; ad: (t: T) => string; metin: string; gecerli: string;
  metinDegis: (m: string) => void; sec: (t: T) => void; temizle?: () => void; serbest?: boolean;
}) {
  const [acik, setAcik] = useState(false); const [etkin, setEtkin] = useState(-1);
  const kapat = () => { setAcik(false); setEtkin(-1); };
  const sec = (t: T) => { p.metinDegis(p.ad(t)); p.sec(t); kapat(); };
  const coz = () => {
    if (p.serbest) return;
    const r = blurCozumle(p.metin, p.secenekler, p.ad, p.gecerli);
    if (r.secim) { if (r.degisti || r.metin !== p.metin) { p.metinDegis(r.metin); p.sec(r.secim); } return; }
    if (r.metin !== p.metin) p.metinDegis(r.metin);
    if (!r.metin && p.gecerli) p.temizle?.();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = p.secenekler.length;
    if (e.key === 'Escape') { kapat(); coz(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setAcik(true); if (n) setEtkin((i) => (i + 1) % n); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAcik(true); if (n) setEtkin((i) => (i <= 0 ? n - 1 : i - 1)); }
    else if (e.key === 'Enter' && acik && etkin >= 0 && p.secenekler[etkin]) { e.preventDefault(); sec(p.secenekler[etkin]!); }
  };
  /** Kutu ve listeyi saran öğenin onBlur'u: odak sarmalayıcının dışına çıkınca liste kapanır ve metin çözülür. */
  const kokBlur = (e: FocusEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    kapat(); coz();
  };
  return { acik, setAcik, etkin, setEtkin, sec, onKeyDown, kokBlur, kapat };
}

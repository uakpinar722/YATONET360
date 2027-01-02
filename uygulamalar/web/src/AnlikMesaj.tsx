import { useEffect, useState } from 'react';

/**
 * TPK-1 (CEO 25.12.2026): düğmeye basıldıktan sonra çıkan sonuç ya da hata mesajı ekranın görünmeyen bir yerindeyse
 * (bölümün üstü gibi) aynı mesaj ekranın altında kısa süre gösterilir; kullanıcı işlemin sonucunu hemen görür.
 * Yalnız kullanıcının bir düğmeye basmasından sonraki birkaç saniyede çıkan role="status" / role="alert" mesajları izlenir.
 */
const SURE_MS = 6000;
const PENCERE_MS = 15000;

export function AnlikMesaj() {
  const [m, setM] = useState<{ metin: string; hata: boolean; uyari?: boolean; n: number } | null>(null);
  useEffect(() => {
    let sonTik = 0;
    // TST2-21: gezinme düğmeleri (… Git, bağlantı görünümlü) işlem yapmaz; açılan bölümdeki durum yazıları anlık mesaj olarak gösterilmez.
    const tik = (e: Event) => { const b = e.target instanceof Element ? e.target.closest('button, [role="button"], input[type="submit"]') : null; if (!b) return; if (b.matches('.git, .lnk') || /Git$/.test((b.textContent ?? '').trim())) { sonTik = 0; return; } sonTik = Date.now(); };
    const gorunur = (el: Element) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight; };
    const incele = (el: Element) => {
      if (Date.now() - sonTik > PENCERE_MS || el.closest('.anlik-mesaj, .is-gitti, .is-bildirim')) return;
      // U1-002 (K35): metin innerText ile alınır (kalın başlık ile açıklama arasında boşluk kalır); DurumSatiri dikkat ve bilgi satırları başarı (yeşil ✔) gibi gösterilmez.
      const metin = ((el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim(); if (!metin || gorunur(el)) return;
      setM({ metin, hata: el.getAttribute('role') === 'alert' || el.classList.contains('hata') || el.classList.contains('ds-engel'), uyari: el.classList.contains('uyari') || el.classList.contains('ds-dikkat') || el.classList.contains('ds-bilgi'), n: Date.now() }); // TST-39: eksik/uyarı mesajı başarı (yeşil ✔) gibi gösterilmez
    };
    const g = new MutationObserver((l) => {
      for (const k of l) {
        const hedef = k.type === 'characterData' ? k.target.parentElement : k.target instanceof Element ? k.target : null;
        const ad = hedef?.closest('[role="status"], [role="alert"]'); if (ad) { incele(ad); continue; }
        // U2-034 (K37): düğmeyle yeni bir ekran ya da form açıldığında (başlık veya form içeren kap) içindeki sabit dikkat kutusu (ör. "Bu form acil durumlar için değildir") anlık ileti olarak tekrarlanmaz.
        for (const d of k.addedNodes) if (d instanceof Element) { if (!d.matches('[role="status"], [role="alert"]') && (d.matches('form') || d.querySelector('form, h1, h2'))) continue; const e = d.matches('[role="status"], [role="alert"]') ? d : d.querySelector('[role="status"], [role="alert"]'); if (e) incele(e); }
      }
    });
    g.observe(document.body, { childList: true, subtree: true, characterData: true });
    // K33 (U1-082): kartı kaybolan işlemin (onay kartında karar) sonucu doğrudan bildirilir; kart ekrandan kalktığı için izlenecek durum yazısı kalmaz.
    const ileti = (e: Event) => { const d = (e as CustomEvent<{ metin: string; hata?: boolean }>).detail; if (d?.metin) setM({ metin: d.metin, hata: Boolean(d.hata), n: Date.now() }); };
    window.addEventListener('anlik-ileti', ileti);
    document.addEventListener('click', tik, true);
    return () => { g.disconnect(); document.removeEventListener('click', tik, true); window.removeEventListener('anlik-ileti', ileti); };
  }, []);
  useEffect(() => { if (!m) return undefined; const z = setTimeout(() => setM(null), SURE_MS); return () => clearTimeout(z); }, [m]);
  if (!m) return null;
  return <div className={`anlik-mesaj${m.hata ? ' hata-tur' : m.uyari ? ' uyari-tur' : ''}`} role="presentation" onClick={() => setM(null)}><span className="anlik-ik" aria-hidden="true">{m.hata || m.uyari ? '!' : '✔'}</span><span>{m.metin}</span></div>;
}

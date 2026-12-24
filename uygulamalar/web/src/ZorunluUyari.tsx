import { useEffect, useState } from 'react';

/**
 * CEO 16.12.2026: zorunlu alan doldurulmadan kapalı (soluk) bir düğmeye basılırsa uyarı verilir: hangi alanların eksik olduğu yazılır,
 * ilk eksik alana gidilir ve alan kısa süre vurgulanır. Tüm programda geçerlidir; kapalı düğmeler tıklamayı üst öğeye bıraktığından
 * tıklanan noktadaki kapalı düğme bulunur ve aynı kutudaki boş zorunlu (required) alanlara bakılır.
 */
const ALANLAR = 'input[required], textarea[required], select[required]';
const bos = (e: Element) => {
  if (e instanceof HTMLInputElement && (e.type === 'checkbox' || e.type === 'radio')) return !e.checked;
  return !String((e as HTMLInputElement).value ?? '').trim();
};
const etiket = (e: Element) => {
  const id = e.getAttribute('id'); const l = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : e.closest('label');
  return (l?.textContent ?? e.getAttribute('aria-label') ?? e.getAttribute('placeholder') ?? 'Zorunlu alan').replace(/\*/g, '').trim();
};

export function ZorunluUyari() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => {
    const f = (ev: MouseEvent) => {
      // UYR-1 (CEO 24.12.2026): yalnız imlecin gerçekten üstünde olduğu kapalı düğme alınır; kaydırma kutusunda gizli kalan başka bir düğme yanlış uyarı vermez.
      const d = document.elementsFromPoint(ev.clientX, ev.clientY).map((e) => e.closest('button')).find((b): b is HTMLButtonElement => Boolean(b && b.disabled));
      if (!d) return;
      // Düğmenin kutusu: zorunlu alan içeren en yakın üst öğe (en fazla 6 kat).
      let k: Element | null = d.parentElement; let n = 0;
      while (k && n < 6 && !k.querySelector(ALANLAR)) { k = k.parentElement; n++; }
      const eksik = k ? [...k.querySelectorAll(ALANLAR)].filter(bos) : [];
      if (!eksik.length) return;
      const adlar = [...new Set(eksik.map(etiket))];
      setM(`${d.textContent?.trim() || 'Bu işlem'} için önce ${adlar.length > 1 ? 'şu alanları' : 'şu alanı'} doldurunuz: ${adlar.join(', ')}.`);
      const ilk = eksik[0] as HTMLElement; ilk.focus({ preventScroll: false }); ilk.scrollIntoView({ behavior: 'smooth', block: 'center' });
      for (const e of eksik) { e.classList.add('eksik-alan'); setTimeout(() => e.classList.remove('eksik-alan'), 2600); }
    };
    document.addEventListener('click', f, true);
    return () => document.removeEventListener('click', f, true);
  }, []);
  useEffect(() => { if (!m) return; const t = setTimeout(() => setM(null), 4500); return () => clearTimeout(t); }, [m]);
  return m ? <div className="zorunlu-uyari" role="alert" onClick={() => setM(null)}>{m}</div> : null;
}

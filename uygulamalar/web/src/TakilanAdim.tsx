import { useEffect, useState } from 'react';
import { dugmeRenk } from './dugmeRenk';

type T = { hata: string; islem: string; hedef: string; yedekHedef?: string; oto?: boolean };

/**
 * YG-1386: takılan adımda tek cümlelik açıklama ve yapılacak işin düğmesi; düğme ilgili alanı açar ve odaklar.
 * YON-1 (CEO 31.12.2026): sunucunun engel iletisiyle gelen hedefe (oto) kendiliğinden gidilir: hedef gizli bölümdeyse tüm bölümler açılır, içinde bulunduğu
 * kapalı kutular açılır, alana kaydırılır ve alan kısa süre vurgulanır. Alan yoksa (ör. kullanıcının yetkisi dışında) bölüm kimliğine (yedekHedef) gidilir.
 * İleti ve "… Git" düğmesi ekranda kalır; düğmeyle yeniden gidilebilir.
 */
export function hedefeGit(hedef: string, yedek?: string, deneme = 0): void {
  const el = document.getElementById(hedef) ?? (yedek ? document.getElementById(yedek) : null);
  if (!el) {
    const tum = document.querySelector<HTMLElement>('[data-tumu-bolum][aria-pressed="false"]'); // GOR-2: gizli bölümdeyse tüm bölümler açılır
    if (tum && deneme === 0) { tum.dataset.otomatik = '1'; tum.click(); }
    if (deneme < 10) window.setTimeout(() => hedefeGit(hedef, yedek, deneme + 1), 200);
    return;
  }
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  if (el.tagName === 'DETAILS') (el as HTMLDetailsElement).open = true;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const odak = el.matches('input, select, textarea, button, summary') ? el : el.querySelector<HTMLElement>('input, select, textarea, button') ?? el;
  window.setTimeout(() => odak.focus({ preventScroll: true }), 350);
  const vurgu = el.matches('input, select, textarea') ? (el.closest('div') ?? el) : el;
  vurgu.classList.add('hedef-vurgu'); window.setTimeout(() => vurgu.classList.remove('hedef-vurgu'), 2600);
}

export function TakilanAdim() {
  const [t, setT] = useState<T | null>(null);
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<T>).detail; setT(d); if (d.oto && d.hedef) window.setTimeout(() => hedefeGit(d.hedef, d.yedekHedef), 50); };
    window.addEventListener('takilan-adim', f); return () => window.removeEventListener('takilan-adim', f);
  }, []);
  if (!t) return null;
  const git = () => { hedefeGit(t.hedef, t.yedekHedef); if (!t.oto) setT(null); };
  return <div className="uyari takilan-adim" role="alert" data-t="takilan">{t.hata && <span className="ta-metin">{t.hata}</span>} <button type="button" className={`btn2 kucuk ${dugmeRenk(String(t.islem))}`} onClick={git}>{t.islem}</button>{t.oto && <button type="button" className="ta-kapat" aria-label="İletiyi kapat" onClick={() => setT(null)}>×</button>}</div>;
}

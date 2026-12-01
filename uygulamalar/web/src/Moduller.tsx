import { useEffect, useState } from 'react';
import { istek } from './api';

interface Hedef { sayfa: string; ad: string; bolum: string | null }
interface Modul { kod: string; ad: string; aciklama: string; hedefler: Hedef[]; dosyaIci: string[]; mobil: boolean; erisim: boolean }

/** Sayfa açıldıktan sonra başlığı verilen bölümü (bölüm satırı veya açılır başlık) bulur, açar ve odaklar; bölüm rolde yoksa false döner. */
export function bolumeGit(bolum: string, sure = 3000): Promise<boolean> {
  const bas = Date.now();
  return new Promise((coz) => {
    const dene = () => {
      const el = [...document.querySelectorAll<HTMLElement>('main .bolum, main summary')].find((x) => (x.textContent ?? '').trim().startsWith(bolum));
      if (el) {
        const d = el.closest('details'); if (d && el.tagName === 'SUMMARY') d.open = true;
        if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
        el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); coz(true); return;
      }
      if (Date.now() - bas > sure) { coz(false); return; }
      setTimeout(dene, 150);
    };
    setTimeout(dene, 100);
  });
}

/** YG-1349: Cilt VIII §2.8 modül kataloğu; her modülün hangi sayfada ve bölümde olduğunu gösterir, tek tıkla oraya götürür. */
export function Moduller() {
  const [l, setL] = useState<Modul[] | null>(null); const [h, setH] = useState('');
  useEffect(() => { istek<{ moduller: Modul[] }>('/modul-katalogu').then((r) => setL(r.moduller)).catch((e: Error) => setH(e.message)); }, []);
  const ac = (x: Hedef) => {
    window.dispatchEvent(new CustomEvent('sayfa-git', { detail: x.sayfa }));
    if (x.bolum) void bolumeGit(x.bolum); // bölüm rolde yoksa sayfa başında kalır
  };
  if (h) return <div className="hata" role="alert">{h}</div>;
  if (!l) return null;
  const acik = l.filter((x) => x.erisim); const kapali = l.filter((x) => !x.erisim);
  return <>
    <h1>Modüller</h1>
    <p className="not">Modüller ayrı menü girişi değil, aşağıdaki sayfaların içindeki bölümlerdir. Dosyaya bağlı modüller dosya açıldığında dosya ekranında yer alır.</p>
    {acik.map((x) => <div key={x.kod} className="ozet">
      <div className="soru"><span><b>{x.ad}</b> · {x.aciklama}</span>
        <span>{x.hedefler.map((g) => <button key={`${g.sayfa}-${g.bolum ?? ''}`} className="btn2 kucuk" onClick={() => ac(g)}>{g.bolum ?? g.ad}</button>)}</span></div>
      {x.dosyaIci.length > 0 && <div className="not">Dosya ekranında: {x.dosyaIci.join(', ')}</div>}
      {x.mobil && <div className="not">YATONET 360 mobil uygulamasından kullanılır.</div>}
    </div>)}
    {kapali.length > 0 && <details><summary>Rolünüzde Açık Olmayan Modüller ({kapali.length})</summary>{kapali.map((x) => <div key={x.kod} className="ozet bos">{x.ad} · {x.aciklama}</div>)}</details>}
  </>;
}

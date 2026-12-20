import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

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
      // EKS-10: İdari Talebim'de form yalnız türü seçilince açılır; bölüm henüz yoksa türün seçim düğmesine basılır.
      [...document.querySelectorAll<HTMLElement>('main [data-secim]')].find((x) => x.dataset.secim === bolum && x.getAttribute('aria-pressed') !== 'true')?.click();
      if (Date.now() - bas > sure) { coz(false); return; }
      setTimeout(dene, 150);
    };
    setTimeout(dene, 100);
  });
}

/** YG-1349: Cilt VIII §2.8 modül kataloğu; her modülün hangi sayfada ve bölümde olduğunu gösterir, tek tıkla oraya götürür. */
export function Moduller({ gomulu = false }: { gomulu?: boolean }) { // MOD-1 (CEO 11.12.2026): menüde değil, Yardım sayfasında Modül Haritası
  const [l, setL] = useState<Modul[] | null>(null); const [h, setH] = useState('');
  useEffect(() => { istek<{ moduller: Modul[] }>('/modul-katalogu').then((r) => setL(r.moduller)).catch((e: Error) => setH(e.message)); }, []);
  const ac = (x: Hedef) => {
    window.dispatchEvent(new CustomEvent('sayfa-git', { detail: x.sayfa }));
    if (x.bolum) void bolumeGit(x.bolum); // bölüm rolde yoksa sayfa başında kalır
  };
  if (h) return <div className="hata" role="alert">{h}</div>;
  if (!l) return null;
  const acik = l.filter((x) => x.erisim); const kapali = l.filter((x) => !x.erisim);
  const icerik = <>
    <p className="not mh-giris">Modüller ayrı menü girişi değil, aşağıdaki sayfaların içindeki bölümlerdir. Dosyaya bağlı modüller dosya açıldığında dosya ekranında yer alır.</p>
    <div className="modul-kartlari">{acik.map((x) => <div key={x.kod} className="modul-kart">
      <div className="mk-ad">{x.ad}</div><div className="mk-aciklama">{x.aciklama}</div>
      {x.dosyaIci.length > 0 && <div className="mk-not">Dosya Ekranında: {x.dosyaIci.join(', ')}</div>}
      {x.mobil && <div className="mk-not">YATONET 360 mobil uygulamasından kullanılır.</div>}
      {x.hedefler.length > 0 && <div className="mk-dugmeler">{x.hedefler.map((g) => <button key={`${g.sayfa}-${g.bolum ?? ''}`} className="btn2 kucuk" onClick={() => ac(g)}>{g.bolum ?? g.ad}</button>)}</div>}
    </div>)}</div>
    {kapali.length > 0 && <details><summary>Rolünüzde Açık Olmayan Modüller ({kapali.length})</summary><Talimat b="Rolünüzde Açık Olmayan Modüller" /><div className="tablo"><STablo className="kartli"><thead><tr><th>Modül</th><th>Açıklama</th></tr></thead>
      <tbody>{kapali.map((x) => <tr key={x.kod}><td data-ad="Modül"><b>{x.ad}</b></td><td data-ad="Açıklama">{x.aciklama}</td></tr>)}</tbody></STablo></div></details>}
  </>;
  return gomulu ? <details><summary><span className="oz-bas">Modül Haritası</span><span className="oz-ek">{acik.length} Modül</span></summary><Talimat b="Modül Haritası" />{icerik}</details> : <><h1>Modüller</h1>{icerik}</>;
}

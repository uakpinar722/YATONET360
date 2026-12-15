import { useEffect, useRef, useState } from 'react';
import { Bos } from './Bos';

export type ZsOge = { deger: string; ad: string; etiketler?: string[] };

/**
 * CEO 15.12.2026: seçenek adı ile ek bilgisi (ör. senaryo adı ve rolleri) aynı satırda aynı yazıyla gösterilmez.
 * Tarayıcının açılır listesi satır içinde iki ayrı yazı biçimine izin vermediği için ad kalın, ek bilgiler alt satırda rozet olarak gösterilir; yazdıkça süzülür.
 */
export function ZenginSecim({ id, deger, secenekler, sec, bosYazi = 'Seçiniz' }: { id: string; deger: string; secenekler: ZsOge[]; sec: (d: string) => void; bosYazi?: string }) {
  const [acik, setAcik] = useState(false); const [q, setQ] = useState(''); const kok = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!acik) return;
    const kapat = (e: MouseEvent) => { if (kok.current && !kok.current.contains(e.target as Node)) setAcik(false); };
    document.addEventListener('mousedown', kapat); return () => document.removeEventListener('mousedown', kapat);
  }, [acik]);
  const secili = secenekler.find((x) => x.deger === deger);
  const k = q.trim().toLocaleLowerCase('tr');
  const l = k ? secenekler.filter((x) => `${x.ad} ${(x.etiketler ?? []).join(' ')}`.toLocaleLowerCase('tr').includes(k)) : secenekler;
  const oge = (x: ZsOge) => <><span className="zs-ad">{x.ad}</span>{x.etiketler?.length ? <span className="zs-etiketler">{x.etiketler.map((e) => <span key={e} className="rozet gri">{e}</span>)}</span> : null}</>;
  return <div className="zs" ref={kok} onKeyDown={(e) => { if (e.key === 'Escape') setAcik(false); }}>
    <button type="button" id={id} className="zs-dugme" aria-haspopup="listbox" aria-expanded={acik} onClick={() => setAcik(!acik)}>
      {secili ? <span className="zs-secili">{oge(secili)}</span> : <span className="zs-bos">{bosYazi}</span>}<span className="zs-ok" aria-hidden="true">▾</span>
    </button>
    {acik && <div className="zs-panel">
      <input type="search" className="zs-ara" placeholder="Ara" aria-label="Ara" value={q} autoFocus onChange={(e) => setQ(e.target.value)} />
      <div role="listbox" aria-labelledby={id} className="zs-liste">
        {l.length === 0 && <Bos m="Aramaya uyan seçenek bulunmamaktadır." adim="Aramayı kısaltınız veya farklı bir kelime yazınız." />}
        {l.map((x) => <button type="button" role="option" aria-selected={x.deger === deger} key={x.deger} className={x.deger === deger ? 'zs-oge secili' : 'zs-oge'} onClick={() => { sec(x.deger); setAcik(false); setQ(''); }}>{oge(x)}</button>)}
      </div>
    </div>}
  </div>;
}

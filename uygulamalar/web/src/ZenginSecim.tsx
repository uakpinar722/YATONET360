import { useEffect, useRef, useState } from 'react';
import { Bos } from './Bos';

export type ZsOge = { deger: string; ad: string; etiketler?: string[] };

/**
 * CEO 15.12.2026: seçenek adı ile ek bilgisi (ör. senaryo adı ve rolleri) aynı satırda aynı yazıyla gösterilmez.
 * Tarayıcının açılır listesi satır içinde iki ayrı yazı biçimine izin vermediği için ad kalın, ek bilgiler alt satırda rozet olarak gösterilir; yazdıkça süzülür.
 * EKS4-T3 (CEO 20.12.2026): ara verilirse liste yazdıkça sunucudan gelir (uzun listeler); seçilen öğe liste değişse de kutuda adıyla kalır.
 */
export function ZenginSecim({ id, deger, secenekler, sec, bosYazi = 'Seçiniz', ara, ipucu = 'Ara', bosBilgi }: { id: string; deger: string; secenekler: ZsOge[]; sec: (d: string) => void; bosYazi?: string; ara?: (q: string) => Promise<ZsOge[]>; ipucu?: string; bosBilgi?: { m: string; adim: string } }) {
  const [acik, setAcik] = useState(false); const [q, setQ] = useState(''); const kok = useRef<HTMLDivElement>(null);
  const [uzak, setUzak] = useState<ZsOge[] | null>(null); const hatirla = useRef<ZsOge | null>(null); const araRef = useRef(ara); araRef.current = ara;
  useEffect(() => {
    if (!acik) return;
    const kapat = (e: MouseEvent) => { if (kok.current && !kok.current.contains(e.target as Node)) setAcik(false); };
    document.addEventListener('mousedown', kapat); return () => document.removeEventListener('mousedown', kapat);
  }, [acik]);
  useEffect(() => {
    const f = araRef.current; if (!f || !acik) return;
    let gecerli = true; const t = setTimeout(() => { void f(q.trim()).then((l) => { if (gecerli) setUzak(l); }).catch(() => { if (gecerli) setUzak([]); }); }, 250);
    return () => { gecerli = false; clearTimeout(t); };
  }, [acik, q]);
  const kaynak = ara ? uzak ?? [] : secenekler;
  const secili = kaynak.find((x) => x.deger === deger) ?? secenekler.find((x) => x.deger === deger) ?? (hatirla.current?.deger === deger ? hatirla.current : undefined);
  const k = q.trim().toLocaleLowerCase('tr');
  const l = k && !ara ? kaynak.filter((x) => `${x.ad} ${(x.etiketler ?? []).join(' ')}`.toLocaleLowerCase('tr').includes(k)) : kaynak;
  const oge = (x: ZsOge) => <><span className="zs-ad">{x.ad}</span>{x.etiketler?.length ? <span className="zs-etiketler">{x.etiketler.map((e) => <span key={e} className="rozet gri">{e}</span>)}</span> : null}</>;
  return <div className="zs" ref={kok} onKeyDown={(e) => { if (e.key === 'Escape') setAcik(false); }}>
    <button type="button" id={id} className="zs-dugme" aria-haspopup="listbox" aria-expanded={acik} onClick={() => setAcik(!acik)}>
      {secili ? <span className="zs-secili">{oge(secili)}</span> : <span className="zs-bos">{bosYazi}</span>}<span className="zs-ok" aria-hidden="true">▾</span>
    </button>
    {acik && <div className="zs-panel">
      <input type="search" className="zs-ara" placeholder={ipucu} aria-label={ipucu} value={q} autoFocus onChange={(e) => setQ(e.target.value)} />
      <div role="listbox" aria-labelledby={id} className="zs-liste">
        {ara && uzak === null ? <div className="not">Liste yükleniyor.</div> : l.length === 0 && (!q.trim() && bosBilgi ? <Bos m={bosBilgi.m} adim={bosBilgi.adim} /> : <Bos m="Aramaya uyan seçenek bulunmamaktadır." adim="Aramayı kısaltınız veya farklı bir kelime yazınız." />)}
        {l.map((x) => <button type="button" role="option" aria-selected={x.deger === deger} key={x.deger} className={x.deger === deger ? 'zs-oge secili' : 'zs-oge'} onClick={() => { hatirla.current = x; sec(x.deger); setAcik(false); setQ(''); }}>{oge(x)}</button>)}
      </div>
    </div>}
  </div>;
}

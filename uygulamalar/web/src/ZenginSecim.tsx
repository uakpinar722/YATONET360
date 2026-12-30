import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Bos } from './Bos';
import { esitlikAnahtari } from './secimKutusu';

export type ZsOge = { deger: string; ad: string; etiketler?: string[] };

/**
 * CEO 15.12.2026: seçenek adı ile ek bilgisi (ör. senaryo adı ve rolleri) aynı satırda aynı yazıyla gösterilmez.
 * Tarayıcının açılır listesi satır içinde iki ayrı yazı biçimine izin vermediği için ad kalın, ek bilgiler alt satırda rozet olarak gösterilir; yazdıkça süzülür.
 * EKS4-T3 (CEO 20.12.2026): ara verilirse liste yazdıkça sunucudan gelir (uzun listeler); seçilen öğe liste değişse de kutuda adıyla kalır.
 * ARM-1 (CEO 30.12.2026): firma ve kişi seçicileri ortak seçim kutusu davranışında: liste seçilmeden kapanırsa (dışarı tıklama, Esc, Tab) arama metni kalmaz;
 * yalnız adı arama metniyle tam eşleşen tek seçenek varsa o kendiliğinden seçilir. Ok tuşları listede gezinir, Enter seçer, Esc kapatıp düğmeye döner; liste sola yaslı.
 */
export function ZenginSecim({ id, deger, secenekler, sec, bosYazi = 'Seçiniz', ara, ipucu = 'Ara', bosBilgi }: { id: string; deger: string; secenekler: ZsOge[]; sec: (d: string) => void; bosYazi?: string; ara?: (q: string) => Promise<ZsOge[]>; ipucu?: string; bosBilgi?: { m: string; adim: string } }) {
  const [acik, setAcik] = useState(false); const [q, setQ] = useState(''); const [etkin, setEtkin] = useState(-1); const kok = useRef<HTMLDivElement>(null); const dugme = useRef<HTMLButtonElement>(null);
  const [uzak, setUzak] = useState<ZsOge[] | null>(null); const hatirla = useRef<ZsOge | null>(null); const araRef = useRef(ara); araRef.current = ara;
  useEffect(() => {
    if (!acik) return;
    const kapat = (e: MouseEvent) => { if (kok.current && !kok.current.contains(e.target as Node)) kapanRef.current(); };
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
  /** ARM-1: seçimsiz kapanışta tek tam eşleşme seçilir; arama metni her durumda temizlenir. */
  const sec2 = (x: ZsOge) => { hatirla.current = x; sec(x.deger); setAcik(false); setQ(''); setEtkin(-1); };
  const kapan = (odak = false) => {
    const a = esitlikAnahtari(q); const es = a ? l.filter((x) => esitlikAnahtari(x.ad) === a) : [];
    if (es.length === 1 && es[0]!.deger !== deger) sec2(es[0]!); else { setAcik(false); setQ(''); setEtkin(-1); }
    if (odak) dugme.current?.focus();
  };
  const kapanRef = useRef(kapan); kapanRef.current = kapan;
  const tus = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (l.length) setEtkin((i) => (i + 1) % l.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (l.length) setEtkin((i) => (i <= 0 ? l.length - 1 : i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); const x = l[etkin] ?? (l.length === 1 ? l[0] : undefined); if (x) { sec2(x); dugme.current?.focus(); } }
    else if (e.key === 'Tab') kapan();
  };
  const lid = `${id}-liste`;
  const oge = (x: ZsOge) => <><span className="zs-ad">{x.ad}</span>{x.etiketler?.length ? <span className="zs-etiketler">{x.etiketler.map((e) => <span key={e} className="rozet gri">{e}</span>)}</span> : null}</>;
  return <div className="zs" ref={kok} onKeyDown={(e) => { if (e.key === 'Escape' && acik) { e.stopPropagation(); kapan(true); } }}>
    <button type="button" ref={dugme} id={id} className="zs-dugme" aria-haspopup="listbox" aria-expanded={acik} onClick={() => (acik ? kapan() : setAcik(true))}>
      {secili ? <span className="zs-secili">{oge(secili)}</span> : <span className="zs-bos">{bosYazi}</span>}<span className="zs-ok" aria-hidden="true">▾</span>
    </button>
    {acik && <div className="zs-panel">
      <input type="search" className="zs-ara" placeholder={ipucu} aria-label={ipucu} value={q} autoFocus autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded aria-controls={lid}
        aria-activedescendant={etkin >= 0 && l[etkin] ? `${lid}-${etkin}` : undefined} onKeyDown={tus} onChange={(e) => { setQ(e.target.value); setEtkin(-1); }} />
      <div role="listbox" id={lid} aria-labelledby={id} className="zs-liste">
        {ara && uzak === null ? <div className="not">Liste yükleniyor.</div> : l.length === 0 && (!q.trim() && bosBilgi ? <Bos m={bosBilgi.m} adim={bosBilgi.adim} /> : <Bos m="Aramaya uyan seçenek bulunmamaktadır." adim="Aramayı kısaltınız veya farklı bir kelime yazınız." />)}
        {l.map((x, n) => <button type="button" role="option" tabIndex={-1} id={`${lid}-${n}`} aria-selected={x.deger === deger} key={x.deger} className={`zs-oge${x.deger === deger ? ' secili' : ''}${n === etkin ? ' etkin' : ''}`} onMouseEnter={() => setEtkin(n)} onClick={() => { sec2(x); dugme.current?.focus(); }}>{oge(x)}</button>)}
      </div>
    </div>}
  </div>;
}

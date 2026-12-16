import { useEffect, useRef, useState } from 'react';
import { istek } from './api';

type Yer = { etiket: string; tur: string };

/**
 * CEO 15.12.2026: çıkış, varış ve ara durak yer adı sözlüğünden seçilir (il, ilçe, yerleşim, liman, marina); yazdıkça öneriler gelir.
 * Yurt dışı yolculukta sözlük Türkiye'yi kapsadığından yer serbest yazılabilir (serbest).
 */
export function YerSecimi({ id, et, deger, sec, serbest = false, zorunlu = false }: { id: string; et: string; deger: string; sec: (x: string) => void; serbest?: boolean; zorunlu?: boolean }) {
  const [q, setQ] = useState(deger); const [l, setL] = useState<Yer[]>([]); const [acik, setAcik] = useState(false); const kok = useRef<HTMLDivElement>(null);
  useEffect(() => { setQ(deger); }, [deger]);
  useEffect(() => {
    if (!acik) { setL([]); return; }
    const ara = q !== deger ? q.trim() : ''; // CEO 16.12.2026: ilk harften itibaren süzülür; boşken veya seçili değerdeyken il merkezleri listelenir
    const t = setTimeout(() => { void istek<Yer[]>(`/yer/ara?q=${encodeURIComponent(ara)}`).then(setL).catch(() => setL([])); }, 200);
    return () => clearTimeout(t);
  }, [q, acik, deger]);
  useEffect(() => { const k = (e: MouseEvent) => { if (kok.current && !kok.current.contains(e.target as Node)) { setAcik(false); if (!serbest && q !== deger) setQ(deger); } }; document.addEventListener('mousedown', k); return () => document.removeEventListener('mousedown', k); }, [q, deger, serbest]);
  return <div className="yer-secimi" ref={kok}>
    <label htmlFor={id}>{et}{zorunlu && <span className="zorunlu"> *</span>}</label>
    <input id={id} value={q} autoComplete="off" placeholder={serbest ? 'Yer adını yazınız' : 'Yazıp listeden seçiniz'} onFocus={() => setAcik(true)} onChange={(e) => { setQ(e.target.value); setAcik(true); if (serbest) sec(e.target.value); else if (deger) sec(''); }} />
    {acik && l.length > 0 && <div className="yer-liste" role="listbox" aria-label={`${et} önerileri`}>{l.map((x) => <button type="button" role="option" aria-selected={x.etiket === deger} key={`${x.etiket}${x.tur}`} className="yer-oge" onClick={() => { sec(x.etiket); setQ(x.etiket); setAcik(false); }}><b>{x.etiket}</b><em className="rozet gri">{x.tur}</em></button>)}</div>}
  </div>;
}

/** Ara duraklar: "Durak Ekle" ile satır eklenir, her satır yer seçimiyle doldurulur, "Kaldır" ile silinir (en çok 8). */
export function AraDuraklar({ on, l, setL, serbest = false }: { on: string; l: string[]; setL: (x: string[]) => void; serbest?: boolean }) {
  return <div className="ara-duraklar">
    {l.map((d, n) => <div key={n} className="ara-durak"><YerSecimi id={`${on}-d${n}`} et={`${n + 1}. Ara Durak`} deger={d} serbest={serbest} sec={(x) => setL(l.map((y, i) => (i === n ? x : y)))} /><button type="button" className="btn2 kucuk hayir" onClick={() => setL(l.filter((_, i) => i !== n))}>Kaldır</button></div>)}
    {l.length < 8 && <button type="button" className="btn2 kucuk birincil" onClick={() => setL([...l, ''])}>+ Ara Durak Ekle</button>}
  </div>;
}

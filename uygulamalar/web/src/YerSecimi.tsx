import { useEffect, useState } from 'react';
import { istek } from './api';
import { useSecimKutusu } from './secimKutusu';

type Yer = { etiket: string; tur: string };

/**
 * CEO 15.12.2026: çıkış, varış ve ara durak yer adı sözlüğünden seçilir (il, ilçe, yerleşim, liman, marina); yazdıkça öneriler gelir.
 * Yurt dışı yolculukta sözlük Türkiye'yi kapsadığından yer serbest yazılabilir (serbest).
 */
export function YerSecimi({ id, et, deger, sec, serbest = false, zorunlu = false }: { id: string; et: string; deger: string; sec: (x: string) => void; serbest?: boolean; zorunlu?: boolean }) {
  const [q, setQ] = useState(deger); const [l, setL] = useState<Yer[]>([]);
  // ARM-1 (CEO 30.12.2026): listeden seçilmeden çıkılırsa (odak kaybı, Esc) yazılan metin kalmaz; önceki yer geri gelir veya boşalır; tek tam eşleşme kendiliğinden seçilir.
  const k = useSecimKutusu({ secenekler: l, ad: (x) => x.etiket, metin: q, gecerli: deger, metinDegis: setQ, sec: (x) => sec(x.etiket), temizle: () => sec(''), serbest });
  useEffect(() => { setQ(deger); }, [deger]);
  useEffect(() => {
    if (!k.acik) { setL([]); return; }
    const ara = q !== deger ? q.trim() : ''; // CEO 16.12.2026: ilk harften itibaren süzülür; boşken veya seçili değerdeyken il merkezleri listelenir
    const t = setTimeout(() => { void istek<Yer[]>(`/yer/ara?q=${encodeURIComponent(ara)}`).then(setL).catch(() => setL([])); }, 200);
    return () => clearTimeout(t);
  }, [q, k.acik, deger]);
  const liste = `${id}-liste`;
  return <div className="yer-secimi" onBlur={k.kokBlur}>
    <label htmlFor={id}>{et}{zorunlu && <span className="zorunlu"> *</span>}</label>
    <input id={id} value={q} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={k.acik && l.length > 0} aria-controls={liste} aria-activedescendant={k.acik && k.etkin >= 0 ? `${liste}-${k.etkin}` : undefined}
      placeholder={serbest ? 'Yer adını yazınız' : 'Yazıp listeden seçiniz'} onFocus={() => k.setAcik(true)} onKeyDown={k.onKeyDown} onChange={(e) => { setQ(e.target.value); k.setAcik(true); k.setEtkin(-1); if (serbest) sec(e.target.value); }} />
    {k.acik && l.length > 0 && <div id={liste} className="yer-liste" role="listbox" aria-label={`${et} önerileri`}>{l.map((x, n) => <button type="button" tabIndex={-1} id={`${liste}-${n}`} role="option" aria-selected={x.etiket === deger} key={`${x.etiket}${x.tur}`} className={`yer-oge${n === k.etkin ? ' etkin' : ''}`} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => k.setEtkin(n)} onClick={() => k.sec(x)}><b>{x.etiket}</b><em className="rozet gri">{x.tur}</em></button>)}</div>}
  </div>;
}

/** Ara duraklar: "Durak Ekle" ile satır eklenir, her satır yer seçimiyle doldurulur, "Kaldır" ile silinir (en çok 8). */
export function AraDuraklar({ on, l, setL, serbest = false }: { on: string; l: string[]; setL: (x: string[]) => void; serbest?: boolean }) {
  return <div className="ara-duraklar">
    {l.map((d, n) => <div key={n} className="ara-durak"><YerSecimi id={`${on}-d${n}`} et={`${n + 1}. Ara Durak`} deger={d} serbest={serbest} sec={(x) => setL(l.map((y, i) => (i === n ? x : y)))} /><button type="button" className="btn2 kucuk hayir cerceve" onClick={() => setL(l.filter((_, i) => i !== n))}>Kaldır</button></div>)}
    {l.length < 8 && <button type="button" className="btn2 kucuk birincil" onClick={() => setL([...l, ''])}>+ Ara Durak Ekle</button>}
  </div>;
}

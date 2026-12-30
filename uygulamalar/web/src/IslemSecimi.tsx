import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';

type Kod = { kod: string; ad: string };
export type Islem = { kod: string; ad: string; tali_kod: string; tali_ad: string; alt_kod: string; alt_ad: string; ana_kod: string; ana_ad: string };

/**
 * YG-1340, YG-1371, K-153: 5.018 işlem içinde yazdıkça yönlendiren arama. Ana, alt ve tali branş kutuları isteğe bağlıdır ve aramayı daraltır;
 * işlem doğrudan seçilince üst branş kutuları kendiliğinden dolar.
 */
export function IslemSecimi({ id, sec }: { id: string; sec: (i: Islem) => void }) {
  const [ana, setAna] = useState(''); const [alt, setAlt] = useState(''); const [tali, setTali] = useState('');
  const [anaL, setAnaL] = useState<Kod[]>([]); const [altL, setAltL] = useState<Kod[]>([]); const [taliL, setTaliL] = useState<Kod[]>([]);
  const [q, setQ] = useState(''); const [l, setL] = useState<Islem[]>([]); const [secili, setSecili] = useState<Islem | null>(null);
  const cocuk = (ust: string) => istek<Kod[]>(`/islem-katalogu/cocuk?ust=${encodeURIComponent(ust)}`).catch(() => []);
  useEffect(() => { void cocuk('').then(setAnaL); }, []);
  useEffect(() => { setAltL([]); if (ana) void cocuk(ana).then(setAltL); }, [ana]);
  useEffect(() => { setTaliL([]); if (alt) void cocuk(alt).then(setTaliL); }, [alt]);
  const ust = tali || alt || ana;
  useEffect(() => {
    if (q.trim().length < 2 && !tali) { setL([]); return; }
    const t = setTimeout(() => { void istek<Islem[]>(`/islem-katalogu/secim?q=${encodeURIComponent(q.trim())}&ust=${encodeURIComponent(ust)}`).then(setL).catch(() => setL([])); }, 250);
    return () => clearTimeout(t);
  }, [q, ust, tali]);
  const isle = (x: Islem) => { setSecili(x); setAna(x.ana_kod); setAlt(x.alt_kod); setTali(x.tali_kod); setQ(x.kod); setL([]); sec(x); };
  return <div className="islem-secimi">
    <label htmlFor={`${id}-ana`}>Ana Branş <span className="istege-bagli">(İsteğe Bağlı)</span></label><select id={`${id}-ana`} value={ana} onChange={(e) => { setAna(e.target.value); setAlt(''); setTali(''); setSecili(null); }}><option value="">Tümü</option>{anaL.map((x) => <option key={x.kod} value={x.kod}>{x.kod} · {x.ad}</option>)}</select>
    <label htmlFor={`${id}-alt`}>Alt Branş <span className="istege-bagli">(İsteğe Bağlı)</span></label><select id={`${id}-alt`} value={alt} disabled={!ana} onChange={(e) => { setAlt(e.target.value); setTali(''); setSecili(null); }}><option value="">Tümü</option>{(secili && !altL.length ? [{ kod: secili.alt_kod, ad: secili.alt_ad }] : altL).map((x) => <option key={x.kod} value={x.kod}>{x.kod} · {x.ad}</option>)}</select>
    <label htmlFor={`${id}-tali`}>Tali Branş <span className="istege-bagli">(İsteğe Bağlı)</span></label><select id={`${id}-tali`} value={tali} disabled={!alt} onChange={(e) => { setTali(e.target.value); setSecili(null); }}><option value="">Tümü</option>{(secili && !taliL.length ? [{ kod: secili.tali_kod, ad: secili.tali_ad }] : taliL).map((x) => <option key={x.kod} value={x.kod}>{x.kod} · {x.ad}</option>)}</select>
    <label htmlFor={id}>İşlem (Kod veya Ad Yazınız)</label><input id={id} value={q} autoComplete="off" onChange={(e) => { setQ(e.target.value); setSecili(null); }} />
    {l.length > 0 && <div className="oneri-listesi" role="listbox" aria-label="İşlem önerileri">{l.map((x) => <button type="button" role="option" aria-selected={false} key={x.kod} className="oneri" onClick={() => isle(x)}><b>{x.kod}</b> {x.ad}<span className="not"> · {x.ana_ad} › {x.alt_ad} › {x.tali_ad}</span></button>)}</div>}
    {secili && <Aciklama>{`${ay(secili.ana_ad)} › ${ay(secili.alt_ad)} › ${ay(secili.tali_ad)} · ${ay(secili.ad)}`}</Aciklama>}
  </div>;
}

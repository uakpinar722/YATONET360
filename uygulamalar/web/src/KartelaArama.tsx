import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { IslemSecimi } from './IslemSecimi';
import { useSecimKutusu } from './secimKutusu';

/** YG-1372: kartela işlem araması; eş anlamlılar tanınır, kullanıcının sık seçtiği işlemler önde gelir.
 *  YG-1371: ana/alt branş kutuları isteğe bağlıdır; işlem doğrudan seçilince üst branşlar kendiliğinden dolar.
 *  ARM-1 (CEO 30.12.2026): tarayıcı öneri kutusu (datalist) yerine ortak seçim kutusu: yazdıkça sunucudan süzülen sola yaslı liste, ok tuşları, Enter ve Esc;
 *  listeden seçilmeden çıkılırsa yazılan metin kalmaz (önceki kod geri gelir), yalnız kodu tam eşleşen tek kalem kendiliğinden seçilir. */
type Brans = { ana_brans: string; alt_brans: string };
type Kalem = { kod: string; ana_brans: string; alt_brans: string; tali_brans: string; islem: string; birim: string; sik: number };
let BRANS: Promise<Brans[]> | null = null;
export function KartelaArama({ id, deger, sec }: { id: string; deger: string; sec: (kod: string) => void }) {
  const [l, setL] = useState<Kalem[]>([]); const [q, setQ] = useState(deger); const [secili, setSecili] = useState<Kalem | null>(null);
  const [br, setBr] = useState<Brans[]>([]); const [ana, setAna] = useState(''); const [alt, setAlt] = useState(''); const [islemden, setIslemden] = useState(false);
  useEffect(() => { void (BRANS ??= istek<Brans[]>('/kartela/branslar').catch(() => [])).then(setBr); }, []);
  useEffect(() => { setQ(deger); if (!deger) setSecili(null); }, [deger]);
  useEffect(() => { const x = q.trim(); if (x.length < 2 || x === deger) { setL([]); return; } const t = setTimeout(() => { void istek<Kalem[]>(`/kartela/ara?q=${encodeURIComponent(x)}${ana ? `&ana=${encodeURIComponent(ana)}` : ''}${alt ? `&alt=${encodeURIComponent(alt)}` : ''}`).then(setL).catch(() => setL([])); }, 250); return () => clearTimeout(t); }, [q, ana, alt, deger]);
  const k = useSecimKutusu<Kalem>({ secenekler: l, ad: (x) => x.kod, metin: q, gecerli: deger, metinDegis: setQ, sec: (x) => { setSecili(x); sec(x.kod); }, temizle: () => { setSecili(null); sec(''); } });
  const a = secili?.ana_brans ?? ana; const lid = `${id}-liste`;
  // YG-1340, YG-1371: işlem kataloğundan (5.018 işlem) seçilen işlemin tali branşındaki kartela kalemleri listelenir.
  if (islemden) return <><IslemSecimi id={`${id}-is`} sec={(x) => { sec(x.tali_kod); setIslemden(false); }} /><button type="button" className="btn2 kucuk birincil cerceve" onClick={() => setIslemden(false)}>Kartela Araması</button></>;
  return <><button type="button" className="btn2 kucuk birincil cerceve" onClick={() => setIslemden(true)}>İşlemden Bul</button><select aria-label="Ana Branş (isteğe bağlı)" value={a} onChange={(e) => { setAna(e.target.value); setAlt(''); }}><option value="">Ana Branş (tümü)</option>{[...new Set(br.map((x) => x.ana_brans))].map((x) => <option key={x}>{x}</option>)}</select>
    <select aria-label="Alt Branş (isteğe bağlı)" value={secili?.alt_brans ?? alt} onChange={(e) => setAlt(e.target.value)}><option value="">Alt Branş (tümü)</option>{br.filter((x) => !a || x.ana_brans === a).map((x) => <option key={`${x.ana_brans}-${x.alt_brans}`} value={x.alt_brans}>{x.alt_brans}</option>)}</select>
    <div className="liste-kutusu" onBlur={k.kokBlur}>
      <input id={id} value={q} autoComplete="off" placeholder="Kartela kodu veya işlem adı yazıp listeden seçiniz" role="combobox" aria-autocomplete="list" aria-expanded={k.acik && l.length > 0} aria-controls={lid}
        aria-activedescendant={k.acik && k.etkin >= 0 ? `${lid}-${k.etkin}` : undefined} onFocus={() => k.setAcik(true)} onKeyDown={k.onKeyDown} onChange={(e) => { setQ(e.target.value); k.setAcik(true); k.setEtkin(-1); }} />
      {k.acik && l.length > 0 && <div id={lid} className="oneri-listesi lk-liste" role="listbox">{l.map((x, n) => <button type="button" tabIndex={-1} key={x.kod} id={`${lid}-${n}`} role="option" aria-selected={x.kod === deger}
        className={`oneri${n === k.etkin ? ' etkin' : ''}`} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => k.setEtkin(n)} onClick={() => k.sec(x)}><b>{x.kod}</b> {x.islem} ({x.birim}){x.sik ? ' · Sık kullanılan' : ''}</button>)}</div>}
    </div>
    {secili && <Aciklama>{`${ay(secili.ana_brans)} › ${ay(secili.alt_brans)} › ${ay(secili.tali_brans)} · ${ay(secili.islem)}`}</Aciklama>}</>;
}

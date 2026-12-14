import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

type Oneri = { kimlik: string; oneri_icerigi: string; karar: string | null; olusturma_zamani: string };

/** YG-1108: İnsan Kaynakları Müdürü yapay zekâdan kurgusal eğitim senaryosu ister; kabul edilen öneri pasif senaryo taslağı olarak eklenir. */
export function YzSenaryo() {
  const [l, setL] = useState<Oneri[] | null>(null); const [konu, setKonu] = useState(''); const [rol, setRol] = useState(''); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => void istek<Oneri[]>('/egitim/yz/senaryolar').then(setL).catch(() => setL(null));
  useEffect(yk, []);
  if (!l) return null;
  const yap = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); yk(); }).catch((e) => setM((e as Error).message));
  return (
    <details><summary><span className="oz-bas">Yapay Zekâ ile Senaryo Taslağı</span><span className="oz-ek">{l.length}</span></summary><Talimat b="Yapay Zekâ ile Senaryo Taslağı" />
      {m && <div className="not" role="status">{m}</div>}
      <label htmlFor="yzs-k">Senaryo Konusu</label><input id="yzs-k" value={konu} onChange={(e) => setKonu(e.target.value)} />
      <label htmlFor="yzs-r">Personel Rolü</label><input id="yzs-r" value={rol} onChange={(e) => setRol(e.target.value)} placeholder="Ör. Dosya Sorumlusu" />
      <button type="button" className="btn2 kucuk" disabled={!konu.trim() || !rol.trim()} onClick={() => yap(istek('/egitim/yz/senaryo', { konu, rol }), 'Senaryo önerisi hazırlandı; inceleyip karar veriniz.')}>Senaryo Öner</button>
      {l.map((x) => (
        <div key={x.kimlik} className="kart">
          <div className="not">{new Date(x.olusturma_zamani).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })} · {x.karar ?? 'Karar Bekliyor'}</div>
          {x.oneri_icerigi ? <pre className="ozet">{x.oneri_icerigi}</pre> : <div className="uyari">Öneri senaryo biçimine uymadı; kabul edilemez.</div>}
          {!x.karar && <><label htmlFor={`yzs-g-${x.kimlik}`}>Karar Gerekçesi</label><input id={`yzs-g-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
            <div className="dugmeler"><button type="button" className="btn2 kucuk evet" disabled={!g[x.kimlik]?.trim() || !x.oneri_icerigi} onClick={() => yap(istek(`/egitim/yz/senaryo/${x.kimlik}/karar`, { karar: 'Kabul', gerekce: g[x.kimlik] }), 'Senaryo pasif taslak olarak eklendi.')}>Kabul Et</button>
              <button type="button" className="btn2 kucuk hayir" disabled={!g[x.kimlik]?.trim()} onClick={() => yap(istek(`/egitim/yz/senaryo/${x.kimlik}/karar`, { karar: 'Ret', gerekce: g[x.kimlik] }), 'Öneri reddedildi.')}>Reddet</button></div></>}
        </div>
      ))}
    </details>
  );
}

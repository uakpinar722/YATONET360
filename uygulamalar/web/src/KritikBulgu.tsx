import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type K = { kimlik: string; bulgu_no: string; bilgi: string; karar: string | null };
/** YG-545: kritik bulgu kararı saha raporu beklenmeden kaydedilir. */
export function KritikBulgular({ dosya }: { dosya: string }) {
  const [l, setL] = useState<K[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<K[]>(`/dosya/${dosya}/kritik-bulgular`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [dosya]);
  if (!l.length) return null;
  return <><Bolum b="Kritik Bulgular" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Bulgu</th><th>Karar</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Bulgu"><b>{x.bilgi}</b></td><td data-ad="Karar">{x.karar ? x.karar : <em className="rozet kirmizi">Karar Bekliyor</em>}{!x.karar && <div className="tam"><label htmlFor={`kb-${x.kimlik}`}>Karar</label><input required id={`kb-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk birincil" disabled={!g[x.kimlik]?.trim()} onClick={() => void istek(`/bulgu/${x.kimlik}/kritik-karar`, { karar: g[x.kimlik] }).then(() => { setM('Karar kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kararı Kaydet</button></div>}</td></tr>)}</tbody></STablo></div>}</>;
}

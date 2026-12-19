import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type K = { sira: number; belge: string; islev: string; kayitlar: string[] };
type V = { kural: string; musteri: K[]; firma: K[]; celiski: string };
/** YG-617: sözleşme türüne göre belge öncelik sırası; çelişkide Hukuk ve Uyum incelemesi. */
export function BelgeOnceligi({ dosya }: { dosya: string }) {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState({ belgeler: '', konu: '' }); const [m, setM] = useState('');
  useEffect(() => { void istek<V>(`/dosya/${dosya}/belge-onceligi`).then(setV).catch(() => setV(null)); }, [dosya]);
  if (!v) return null;
  const liste = (b: string, l: K[]) => <><Bolum b={`Belge Önceliği · ${b}`} ad={b} />{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sıra</th><th>Belge</th><th>İşlev</th><th>Kayıtlar</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.sira}><td data-ad="Sıra" className="sut-dar">{x.sira}</td><td data-ad="Belge"><b>{x.belge}</b></td><td data-ad="İşlev">{x.islev}</td><td data-ad="Kayıtlar">{x.kayitlar.length ? x.kayitlar.join(', ') : '—'}</td></tr>)}</tbody></STablo></div>}</>;
  return <details><summary><span className="oz-bas">Belge Önceliği</span><span className="oz-ek">{v.kural}</span></summary><Talimat b="Belge Önceliği" />{m && <div className="not" role="status">{m}</div>}
    {liste('Müşteri tarafı', v.musteri)}{liste('Çözüm Ortağı tarafı', v.firma)}
    <div className="not">{v.celiski}</div>
    <label htmlFor="bo-b">Çelişen Belgeler</label><input id="bo-b" value={g.belgeler} onChange={(e) => setG({ ...g, belgeler: e.target.value })} />
    <label htmlFor="bo-k">Konu</label><textarea id="bo-k" value={g.konu} onChange={(e) => setG({ ...g, konu: e.target.value })} />
    <button className="btn2 kucuk ertele" onClick={() => void istek(`/dosya/${dosya}/belge-celiskisi`, g).then(() => { setM('Hukuk, Risk ve Uyum Direktörüne inceleme görevi açıldı.'); setG({ belgeler: '', konu: '' }); }).catch((e) => setM(e.message))}>Çelişki Bildir</button></details>;
}

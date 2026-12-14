import { useEffect, useState } from 'react';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type K = { kod: string; islem: string; birim: string; iscilik_normu_saat: string | null; fire_orani: string | null };
/** YG-860: işçilik normu ve fire oranı yalnız kartela verisindedir; belgelere yazılmaz. */
export function KartelaNorm() {
  const [q, setQ] = useState(''); const [v, setV] = useState<{ surum: string; taslak: boolean; kalemler: K[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/kartela/norm?q=${encodeURIComponent(q)}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [q]);
  if (!v) return null;
  const sayi = (x: string | undefined) => (x ? sayiOku(x) : null);
  return <details><summary><span className="oz-bas">Kartela İşçilik Normu ve Fire Oranı</span><span className="oz-ek">{v.surum}{v.taslak ? ' (Taslak)' : ''}</span></summary><Talimat b="Kartela İşçilik Normu ve Fire Oranı" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="kn-q">Ara</label><input id="kn-q" value={q} onChange={(e) => setQ(e.target.value)} />
    {v.kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>İşlem</th><th className="sut-dar">Birim</th><th className="tutar">Norm (Saat)</th><th className="tutar">Fire</th>{v.taslak && <th>Taslak</th>}</tr></thead>
    <tbody>{v.kalemler.map((x) => <tr key={x.kod}><td data-ad="Kod" className="sut-dar"><b>{x.kod}</b></td><td data-ad="İşlem">{x.islem}</td><td data-ad="Birim" className="sut-dar">{x.birim}</td><td data-ad="Norm (Saat)" className="tutar">{x.iscilik_normu_saat ?? '—'}</td><td data-ad="Fire" className="tutar">{x.fire_orani ? `%${x.fire_orani}` : '—'}</td>
      {v.taslak && <td data-ad="Taslak"><div className="tam"><input aria-label="İşçilik Normu (saat)" placeholder="Saat" value={g[`n${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`n${x.kod}`]: e.target.value })} /><input aria-label="Fire Oranı (%)" placeholder="%" value={g[`f${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`f${x.kod}`]: e.target.value })} /><input aria-label="Kaynak" placeholder="Kaynak" value={g[`k${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`k${x.kod}`]: e.target.value })} /><button className="btn2 kucuk" onClick={() => void istek('/kartela/taslak/norm', { kod: x.kod, norm: sayi(g[`n${x.kod}`]), fire: sayi(g[`f${x.kod}`]), kaynak: g[`k${x.kod}`] }).then(() => { setM('Kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></div></td>}</tr>)}</tbody></STablo></div>}</details>;
}

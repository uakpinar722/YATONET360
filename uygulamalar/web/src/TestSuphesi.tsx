import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type K = { kimlik: string; tur: 'Firma' | 'Tesis'; no: string; ad: string; telefon: string | null };

/** YG-1259, TZ-4: aktarımda test kaydı şüphesi taşıyan firma ve tesis kayıtları; "Ayıklandı" listelerden çıkarır, kayıt silinmez. */
export function TestSuphesi() {
  const [l, setL] = useState<K[] | null>(null); const [m, setM] = useState('');
  const yk = () => istek<K[]>('/ana-veri/test-suphesi').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l || !l.length) return null;
  const karar = (x: K, k: string) => void istek(`/ana-veri/test-suphesi/${x.tur}/${x.kimlik}`, { karar: k }).then(() => { setM(`${x.ad}: ${k}.`); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Şüpheli Test Kayıtları" />
    <div className="not">Aktarılan listede test veya örnek kayıt olabileceği değerlendirilen kayıtlardır. "Ayıklandı" kaydı listelerden çıkarır, kayıt silinmez.</div>
    {m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th className="sut-dar">No</th><th>Ad</th><th className="sut-dar">Telefon</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Tür" className="sut-dar"><em className="rozet lac">{x.tur}</em></td><td data-ad="No" className="sut-dar">{x.no}</td><td data-ad="Ad"><b>{x.ad}</b></td><td data-ad="Telefon" className="sut-dar">{x.telefon || '—'}</td><td className="sut-dar">
      <div className="dugmeler"><button className="btn2 kucuk hayir" onClick={() => karar(x, 'Ayıklandı')}>Ayıklandı</button><button className="btn2 kucuk" onClick={() => karar(x, 'Gerçek Kayıt')}>Gerçek Kayıt</button></div></td></tr>)}</tbody></STablo></div>}
  </>;
}

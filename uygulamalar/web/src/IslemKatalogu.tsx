import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

/** YG-1385, YG-858, YG-660: branş ve işlem kodu kataloğu araması ve kartela bağı. */
export function IslemKatalogu() {
  const [q, setQ] = useState(''); const [v, setV] = useState<{ ozet: { duzey: string; n: number }[]; kartelaBaglanmayan: string[]; sonuc: { kod: string; duzey: string; ad: string; durum: string }[] } | null>(null);
  const [k, setK] = useState(''); const [ki, setKi] = useState<{ tali: { kod: string; ad: string; alt_ad: string; ana_ad: string }; islemler: { kod: string; ad: string; durum: string }[] } | null>(null); const [h, setH] = useState('');
  useEffect(() => { const t = setTimeout(() => { void istek<NonNullable<typeof v>>(`/islem-katalogu?q=${encodeURIComponent(q)}`).then(setV).catch(() => setV(null)); }, 250); return () => clearTimeout(t); }, [q]);
  if (!v) return null;
  return <details><summary><span className="oz-bas">Branş ve İşlem Kataloğu</span><span className="oz-ek">{v.ozet.map((x) => `${x.duzey} ${x.n}`).join(' · ')}</span></summary><Talimat b="Branş ve İşlem Kataloğu" />
    {v.kartelaBaglanmayan.length > 0 && <div className="soru hata"><span>Kataloğa bağlanamayan kartela kalemleri: {v.kartelaBaglanmayan.join(', ')}</span></div>}
    <label htmlFor="ik-q">Kod veya İşlem Ara</label><input id="ik-q" value={q} onChange={(e) => setQ(e.target.value)} />
    {v.sonuc.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th className="sut-dar">Düzey</th><th>Ad</th><th className="sut-dar">Durum</th></tr></thead>
    <tbody>{v.sonuc.map((x) => <tr key={x.kod}><td data-ad="Kod" className="sut-dar"><b>{x.kod}</b></td><td data-ad="Düzey" className="sut-dar">{x.duzey}</td><td data-ad="Ad">{x.ad}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Yürürlükte' ? 'yesil' : 'gri'}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div>}
    <label htmlFor="ik-k">Kartela Kaleminin Kapsadığı İşlemler</label><input id="ik-k" placeholder="ör. TAHRIK-01.03.02-01" value={k} onChange={(e) => setK(e.target.value)} />
    <button className="btn2 kucuk" onClick={() => { setH(''); void istek<NonNullable<typeof ki>>(`/kartela/${encodeURIComponent(k.trim())}/islemler`).then(setKi).catch((e) => { setKi(null); setH(e.message); }); }}>Göster</button>
    {h && <div className="hata" role="alert">{h}</div>}
    {ki && <><Aciklama>{`${ay(ki.tali.ana_ad)} › ${ay(ki.tali.alt_ad)} › ${ay(ki.tali.ad)} (${ay(ki.tali.kod)})`}</Aciklama>{ki.islemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>Ad</th></tr></thead>
      <tbody>{ki.islemler.map((x) => <tr key={x.kod}><td data-ad="Kod" className="sut-dar"><b>{x.kod}</b></td><td data-ad="Ad">{x.ad}</td></tr>)}</tbody></STablo></div>}</>}</details>;
}

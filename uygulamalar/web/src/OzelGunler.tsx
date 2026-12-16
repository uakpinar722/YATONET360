import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const gunYaz = (g: string) => `${Number(g.slice(3))} ${AY[Number(g.slice(0, 2)) - 1]}`;
/** YG-1633: Özel Günler kutusu; yalnız rıza veren personel, yaş ve yıl yok. */
export function OzelGunler() {
  const [v, setV] = useState<{ liste: { ad: string; gun: string; tur: string }[]; dogumGunuGirebilir: boolean; dogumGunu: string | null } | null>(null); const [g, setG] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/ozel-gunler').then((x) => { setV(x); setG(x.dogumGunu ?? ''); }).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v || (!v.liste.length && !v.dogumGunuGirebilir)) return null;
  return <><Bolum b="Özel Günler" />
    {v.liste.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Gün</th><th>Ad</th><th className="sut-dar">Tür</th></tr></thead>
      <tbody>{v.liste.map((x, i) => <tr key={i}><td data-ad="Gün" className="sut-dar">{gunYaz(x.gun)}</td><td data-ad="Ad"><b>{x.ad}</b></td><td data-ad="Tür" className="sut-dar"><em className="rozet lac">{x.tur}</em></td></tr>)}</tbody></STablo></div> : <Bos m="Önümüzdeki 7 günde özel gün bulunmamaktadır." adim="Özel gün kaydı eklendiğinde yaklaşan günler burada görünür." />}
    {v.dogumGunuGirebilir && <details><summary>Doğum Günüm</summary><Talimat b="Doğum Günüm" />{m && <div className="not" role="status">{m}</div>}
      <div className="yan"><label htmlFor="og-ay">Ay</label><select id="og-ay" value={g.slice(0, 2)} onChange={(e) => setG(`${e.target.value}-${g.slice(3) || '01'}`)}><option value="">Seçiniz</option>{AY.map((a, i) => <option key={a} value={String(i + 1).padStart(2, '0')}>{a}</option>)}</select>
      <label htmlFor="og-gun">Gün</label><select id="og-gun" value={g.slice(3)} onChange={(e) => setG(`${g.slice(0, 2) || '01'}-${e.target.value}`)}><option value="">Seçiniz</option>{Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => <option key={d} value={d}>{Number(d)}</option>)}</select></div>
      <button className="btn2 kucuk birincil" onClick={() => void istek('/ozel-gunler/dogum-gunu', { gun: g }).then(() => { setM('Kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></details>}</>;
}

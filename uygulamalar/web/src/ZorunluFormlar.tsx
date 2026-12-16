import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type F = { kod: string; ad: string; var: boolean; istisna?: string; istisnaGirer?: boolean };
/** YG-635, YG-636: dosyanın zorunlu ve koşula bağlı formları; kullanılmayan form için gerekçeli istisna ve eşdeğer kontrol (Ek II). */
export function ZorunluFormlar({ dosya }: { dosya: string }) {
  const [l, setL] = useState<F[]>([]); const [g, setG] = useState<Record<string, { gerekce: string; esdeger: string }>>({}); const [m, setM] = useState('');
  const yk = () => void istek<F[]>(`/dosya/${dosya}/zorunlu-formlar`).then(setL).catch(() => setL([]));
  useEffect(yk, [dosya]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l.length) return null;
  const eksik = l.filter((x) => !x.var).length;
  return <details><summary><span className="oz-bas">Zorunlu Formlar</span><span className="oz-ek">{eksik ? `${eksik} eksik` : 'tamam'}</span></summary><Talimat b="Zorunlu Formlar" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>Form</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{l.map((x) => { const v = g[x.kod] ?? { gerekce: '', esdeger: '' }; return <tr key={x.kod}><td data-ad="Kod" className="sut-dar"><b>{x.kod}</b></td><td data-ad="Form">{x.ad}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.var ? 'yesil' : x.istisna ? 'sari' : 'kirmizi'}`}>{x.istisna ? `İstisna: ${x.istisna}` : x.var ? 'Var' : 'Eksik'}</em></td><td data-ad="İşlem">
      {!x.var && x.istisnaGirer && <div className="tam"><label htmlFor={`zf-g-${x.kod}`}>İstisna Gerekçesi</label><input id={`zf-g-${x.kod}`} value={v.gerekce} onChange={(e) => setG({ ...g, [x.kod]: { ...v, gerekce: e.target.value } })} />
        <label htmlFor={`zf-e-${x.kod}`}>Eşdeğer Kontrol</label><input id={`zf-e-${x.kod}`} value={v.esdeger} onChange={(e) => setG({ ...g, [x.kod]: { ...v, esdeger: e.target.value } })} />
        <button className="btn2 kucuk ertele" onClick={() => void istek(`/dosya/${dosya}/zorunlu-form-istisnasi`, { kod: x.kod, gerekce: v.gerekce, esdegerKontrol: v.esdeger }).then(() => { setM('İstisna kaydedildi.'); yk(); }).catch((e) => setM(e.message))}>İstisna Kaydet</button></div>}</td></tr>; })}</tbody></STablo></div>}</details>;
}

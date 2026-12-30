import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { dosyaEt } from './bicim';

type V = { bekleyenler: { kimlik: string; dosya_no: string; yat_adi: string }[]; adaylar: { kimlik: string; ad_soyad: string; acik_dosya?: number; personel_durumu?: string | null }[] };

/** YG-1600: Muhasebe ve Finans Uzmanı keşif iş emri açılan dosyalara Muhasebe ve Finans Uzmanı atar. */
export function TicariAtamaBekleyenler() {
  const [v, setV] = useState<V | null>(null); const [sec, setSec] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/ticari-atama').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const onayla = (d: string) => void istek(`/dosya/${d}/ticari-sorumlu`, { kullanici: sec[d] }).then(() => { setM('Muhasebe ve Finans Uzmanı atandı.'); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Atama Bekleyenler" />{m && <div className="not" role="status">{m}</div>}
    {v.bekleyenler.length === 0 && <div className="not">Atama bekleyen dosya bulunmamaktadır.<div className="ilk-adim">İlk adım: Yeni dosya açıldığında ticari atama bekleyen dosya burada görünür.</div></div>}
    {v.bekleyenler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Muhasebe ve Finans Uzmanı</th></tr></thead>
    <tbody>{v.bekleyenler.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Muhasebe ve Finans Uzmanı">
      <label htmlFor={`ta-${x.kimlik}`}>Muhasebe ve Finans Uzmanı</label><select required id={`ta-${x.kimlik}`} value={sec[x.kimlik] ?? ''} onChange={(e) => setSec({ ...sec, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{v.adaylar.map((a) => <option key={a.kimlik} value={a.kimlik}>{`${a.ad_soyad} · Açık Dosya: ${a.acik_dosya ?? 0}${a.personel_durumu && a.personel_durumu !== 'Görevde' ? ` · ${a.personel_durumu}` : ''}`}</option>)}</select>
      <button className="btn2 kucuk evet" disabled={!sec[x.kimlik]} onClick={() => onayla(x.kimlik)}>Onayla</button></td></tr>)}</tbody></STablo></div>}</>;
}

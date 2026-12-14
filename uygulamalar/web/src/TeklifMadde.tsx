import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type V = { katalog: { kod: string; grup: string; metin: string }[]; turler: string[]; secili: { madde: string; tur: string }[] };
/** YG-709: 013 ön koşulları ve mühendislik durdurma noktaları teklifte Hariç / Ayrıca Fiyatlandırılır maddesi olarak. */
export function TeklifMadde({ teklif }: { teklif: string }) {
  const [v, setV] = useState<V | null>(null); const [m, setM] = useState('');
  const yk = () => void istek<V>(`/teklif/${teklif}/madde`).then(setV).catch(() => setV(null));
  useEffect(yk, [teklif]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return null;
  const sec = (madde: string, tur: string) => void istek(`/teklif/${teklif}/madde`, tur ? { madde, tur } : { madde, kaldir: true }).then(() => { setM(''); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Hariç ve Ayrıca Fiyatlandırılacak Hususlar</span><span className="oz-ek">{v.secili.length} seçili</span></summary><Talimat b="Hariç ve Ayrıca Fiyatlandırılacak Hususlar" />{m && <div className="hata" role="alert">{m}</div>}
    {v.katalog.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Grup</th><th>Madde</th><th>Teklifte</th></tr></thead>
    <tbody>{v.katalog.map((k) => { const s = v.secili.find((x) => x.madde === k.kod); return <tr key={k.kod}><td data-ad="Grup" className="sut-dar"><em className="rozet lac">{k.grup}</em></td><td data-ad="Madde">{k.metin}</td><td data-ad="Teklifte">
      <label htmlFor={`tm-${teklif}-${k.kod}`}>Teklifte</label><select id={`tm-${teklif}-${k.kod}`} value={s?.tur ?? ''} onChange={(e) => sec(k.kod, e.target.value)}><option value="">Yer almaz</option>{v.turler.map((t) => <option key={t}>{t}</option>)}</select></td></tr>; })}</tbody></STablo></div>}</details>;
}

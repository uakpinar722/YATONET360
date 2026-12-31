import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type O = { fiziksel: number | null; hakedis: number | null; faturalama: number | null };
type V = { ozet: O; raporlar: (O & { tarih: string; degerlendirme: string; ad_soyad: string })[] };
const y = (x: number | null) => (x === null ? '—' : `%${String(x).replace('.', ',')}`);
/** YG-787: iç ilerleme raporu; fiziksel ve finansal ilerleme ayrı. Firma kimliği yer almaz. */
export function IcIlerleme({ dosya }: { dosya: string }) {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<V>(`/dosya/${dosya}/ic-ilerleme`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v) return null;
  return <details><summary><span className="oz-bas">İç İlerleme Raporu</span><span className="oz-ek">Fiziksel {y(v.ozet.fiziksel)} · Hakediş {y(v.ozet.hakedis)} · Faturalama {y(v.ozet.faturalama)}</span></summary><Talimat b="İç İlerleme Raporu" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="ii-d">Değerlendirme</label><textarea required id="ii-d" rows={2} value={g} onChange={(e) => setG(e.target.value)} />
    <button className="btn2 kucuk birincil" disabled={!g.trim()} onClick={() => void istek(`/dosya/${dosya}/ic-ilerleme`, { degerlendirme: g }).then(() => { setM('Rapor kaydedildi.'); setG(''); return yk(); }).catch((e) => setM(e.message))}>Raporu Kaydet</button>
    {v.raporlar.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th className="sut-dar">Tarih</th><th className="tutar">Fiziksel</th><th className="tutar">Hakediş</th><th className="tutar">Faturalama</th><th>Değerlendirme</th><th>Hazırlayan</th></tr></thead>
    <tbody>{v.raporlar.map((r) => <tr key={r.tarih}><td data-ad="Tarih" className="sut-dar"><b>{r.tarih.split('-').reverse().join('.')}</b></td><td data-ad="Fiziksel" className="tutar">{y(r.fiziksel)}</td><td data-ad="Hakediş" className="tutar">{y(r.hakedis)}</td><td data-ad="Faturalama" className="tutar">{y(r.faturalama)}</td><td data-ad="Değerlendirme">{r.degerlendirme}</td><td data-ad="Hazırlayan">{r.ad_soyad}</td></tr>)}</tbody></STablo></div>}</details>;
}

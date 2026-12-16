import { AD } from './AlanDeger';
import { STablo } from './SiraliTablo';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';

/** YG-1229: aday firma teması ve ilk temas aydınlatması. */
export function AdayTemas({ id }: { id: string }) {
  const [v, setV] = useState<{ aday: boolean; sonTemas: string | null; aydinlatma: boolean } | null>(null); const [a, setA] = useState(false); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/firma/${id}/aday-durum`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [id]);
  if (!v?.aday) return null;
  return <div className="blok"><Bolum b="Aday Firma Teması" />{m && <div className="not" role="status">{m}</div>}<AD et="Son Temas">{v.sonTemas ? v.sonTemas.split('-').reverse().join('.') : '—'}</AD>
    {!v.aydinlatma && <label><input type="checkbox" checked={a} onChange={(e) => setA(e.target.checked)} /> Aydınlatma Yapıldı</label>}
    <button className="btn2 kucuk birincil" disabled={!v.aydinlatma && !a} onClick={() => void istek(`/firma/${id}/aday-temas`, { aydinlatma: a }).then(() => { setM('Temas kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Temas Kaydet</button></div>;
}

/** YG-1235: arşivdeki dosyalar olağan listeden ayrıdır; yalnız erişilebilen dosyalar görünür. */
export function ArsivListesi() {
  const [l, setL] = useState<{ kimlik: string; dosya_no: string; yat_adi: string }[]>([]);
  useEffect(() => { void istek<typeof l>('/dosya?arsiv=1').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <details><summary><span className="oz-bas">Arşivdeki Dosyalar</span><span className="oz-ek">{l.length}</span></summary><Talimat b="Arşivdeki Dosyalar" /><div className="ozet">{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya No</th><th>Yat Adı</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya No" className="sut-dar"><b>{x.dosya_no}</b></td><td data-ad="Yat Adı">{x.yat_adi}</td></tr>)}</tbody></STablo></div>}</div></details>;
}

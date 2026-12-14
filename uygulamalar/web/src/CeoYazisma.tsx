import { useEffect, useState } from 'react';
import { istek } from './api';
import { tarih, isoZaman } from './bicim';
import { Talimat } from './BolumAciklama';

type Y = { kimlik: string; gelis_zamani: string; kayit_zamani: string; kanal: string; gonderen: string; konu: string; dosya_no: string | null; zamaninda: boolean };
/** YG-961: CEO'ya gelen yazışmanın geliş zamanıyla kayda aktarılması (CEO Asistanı); 24 saat içinde aktarılanlar göstergede sayılır. */
export function CeoYazisma() {
  const [l, setL] = useState<Y[] | null>(null); const [f, setF] = useState({ gelisZamani: '', kanal: 'E-posta', gonderen: '', konu: '', dosyaNo: '' }); const [m, setM] = useState('');
  const yk = () => istek<Y[]>('/ceo-yazisma').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  return <details><summary>CEO Yazışmaları</summary><Talimat b="CEO Yazışmaları" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div className={x.zamaninda ? 'soru' : 'soru uyari'} key={x.kimlik}><span>{tarih(x.gelis_zamani)} · {x.kanal} · {x.gonderen} · {x.konu}{x.dosya_no ? ` · ${x.dosya_no}` : ''}{x.zamaninda ? '' : ' · 24 saati aştı'}</span></div>)}
    <div className="yan"><label htmlFor="cy-g">Geliş Zamanı</label><input id="cy-g" type="datetime-local" value={f.gelisZamani} onChange={(e) => setF({ ...f, gelisZamani: e.target.value })} />
    <label htmlFor="cy-k">Kanal</label><select id="cy-k" value={f.kanal} onChange={(e) => setF({ ...f, kanal: e.target.value })}>{['E-posta', 'Posta', 'Elden', 'Telefon', 'Diğer'].map((k) => <option key={k}>{k}</option>)}</select>
    <label htmlFor="cy-s">Gönderen</label><input id="cy-s" value={f.gonderen} onChange={(e) => setF({ ...f, gonderen: e.target.value })} /></div>
    <label htmlFor="cy-u">Konu</label><input id="cy-u" value={f.konu} onChange={(e) => setF({ ...f, konu: e.target.value })} />
    <label htmlFor="cy-d">Dosya No (Varsa)</label><input id="cy-d" value={f.dosyaNo} onChange={(e) => setF({ ...f, dosyaNo: e.target.value })} />
    <button className="btn2 kucuk" disabled={!f.gelisZamani || !f.gonderen || !f.konu} onClick={() => void istek('/ceo-yazisma', { ...f, gelisZamani: isoZaman(f.gelisZamani), dosyaNo: f.dosyaNo || undefined }).then(() => { setM('Yazışma kaydedildi.'); setF({ ...f, gonderen: '', konu: '', dosyaNo: '', gelisZamani: '' }); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button>
  </details>;
}

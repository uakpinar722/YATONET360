import { useEffect, useState } from 'react';
import { DigerGirdi } from './DigerGirdi';
import { istek } from './api';
import { tarih, isoZaman, digerAd, digerEksik, dosyaEt } from './bicim';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type Y = { kimlik: string; gelis_zamani: string; kayit_zamani: string; kanal: string; kanal_diger?: string | null; gonderen: string; konu: string; dosya_no: string | null; yat_adi?: string | null; zamaninda: boolean };
/** YG-961: CEO'ya gelen yazışmanın geliş zamanıyla kayda aktarılması (CEO Asistanı); 24 saat içinde aktarılanlar göstergede sayılır. */
export function CeoYazisma() {
  const [l, setL] = useState<Y[] | null>(null); const [f, setF] = useState({ gelisZamani: '', kanal: 'E-posta', kanalDiger: '', gonderen: '', konu: '', dosyaNo: '' }); const [m, setM] = useState('');
  const yk = () => istek<Y[]>('/ceo-yazisma').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  return <details><summary>CEO Yazışmaları</summary><Talimat b="CEO Yazışmaları" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Geliş</th><th className="sut-dar">Kanal</th><th>Gönderen</th><th>Konu</th><th className="sut-dar">Dosya</th><th className="sut-dar">Süre</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Geliş" className="sut-dar">{tarih(x.gelis_zamani)}</td><td data-ad="Kanal" className="sut-dar">{digerAd(x.kanal, x.kanal_diger)}</td><td data-ad="Gönderen"><b>{x.gonderen}</b></td><td data-ad="Konu">{x.konu}</td><td data-ad="Dosya" className="sut-dar">{x.dosya_no ? dosyaEt(x.dosya_no, x.yat_adi) : '—'}</td><td data-ad="Süre" className="sut-dar">{x.zamaninda ? <em className="rozet yesil">Zamanında</em> : <em className="rozet kirmizi">24 Saati Aştı</em>}</td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="cy-g">Geliş Zamanı</label><input id="cy-g" type="datetime-local" value={f.gelisZamani} onChange={(e) => setF({ ...f, gelisZamani: e.target.value })} />
    <label htmlFor="cy-k">Kanal</label><select id="cy-k" value={f.kanal} onChange={(e) => setF({ ...f, kanal: e.target.value })}>{['E-posta', 'Posta', 'Elden', 'Telefon', 'Diğer'].map((k) => <option key={k}>{k}</option>)}</select>
    <DigerGirdi id="cy-kd" secim={f.kanal} deger={f.kanalDiger} degis={(v) => setF({ ...f, kanalDiger: v })} ad="Kanal" />
    <label htmlFor="cy-s">Gönderen</label><input id="cy-s" value={f.gonderen} onChange={(e) => setF({ ...f, gonderen: e.target.value })} /></div>
    <label htmlFor="cy-u">Konu</label><input id="cy-u" value={f.konu} onChange={(e) => setF({ ...f, konu: e.target.value })} />
    <label htmlFor="cy-d">Dosya No (Varsa)</label><input id="cy-d" value={f.dosyaNo} onChange={(e) => setF({ ...f, dosyaNo: e.target.value })} />
    <button className="btn2 kucuk birincil" disabled={!f.gelisZamani || !f.gonderen || !f.konu || digerEksik(f.kanal, f.kanalDiger)} onClick={() => void istek('/ceo-yazisma', { ...f, gelisZamani: isoZaman(f.gelisZamani), dosyaNo: f.dosyaNo || undefined }).then(() => { setM('Yazışma kaydedildi.'); setF({ ...f, gonderen: '', konu: '', dosyaNo: '', gelisZamani: '' }); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button>
  </details>;
}

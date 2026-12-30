import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

/** YG-856, KS-11: bölge katsayıları (kartela birim fiyatı çarpanı); değişiklik Ticari İşler Direktörü talebi, GMY ve CEO onayı. */
export function BolgeKatsayisi() {
  type V = { bolgeler: { bolge: string; katsayi: string }[]; talepler: { kimlik: string; bolge: string; yeni_katsayi: string; gerekce: string; durum: string }[]; hazirlar: boolean };
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ bolge: '', katsayi: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<V>('/bolge-katsayisi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const k = (x: string) => Number(x).toFixed(2).replace('.', ',');
  return <details><summary>Bölge Katsayıları</summary><Talimat b="Bölge Katsayıları" />{m && <div className="not" role="status">{m}</div>}
    {v.bolgeler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Bölge</th><th className="tutar">Katsayı</th></tr></thead>
    <tbody>{v.bolgeler.map((x) => <tr key={x.bolge}><td data-ad="Bölge"><b>{x.bolge}</b></td><td data-ad="Katsayı" className="tutar">{k(x.katsayi)}</td></tr>)}</tbody></STablo></div>}
    {v.talepler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Bölge</th><th className="tutar">Yeni Katsayı</th><th className="sut-dar">Durum</th><th>Gerekçe</th></tr></thead>
    <tbody>{v.talepler.map((x) => <tr key={x.kimlik}><td data-ad="Bölge"><b>{x.bolge}</b></td><td data-ad="Yeni Katsayı" className="tutar">{k(x.yeni_katsayi)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Gerekçe">{x.gerekce}</td></tr>)}</tbody></STablo></div>}
    {v.hazirlar && <div className="ozet">
      <div className="yan"><label htmlFor="bk-b">Bölge</label><select id="bk-b" value={f.bolge} onChange={(e) => setF({ ...f, bolge: e.target.value })}><option value="">Seçiniz</option>{v.bolgeler.map((x) => <option key={x.bolge}>{x.bolge}</option>)}</select>
      <label htmlFor="bk-k">Yeni Katsayı</label><input id="bk-k" inputMode="decimal" value={f.katsayi} onChange={(e) => setF({ ...f, katsayi: e.target.value })} /></div>
      <label htmlFor="bk-g">Gerekçe</label><input required id="bk-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <OnayaGonder rol="Genel Müdür Yardımcısı" className="btn2" disabled={!f.bolge || !f.katsayi || !f.gerekce.trim()} onClick={() => void istek('/bolge-katsayisi/talep', f).then(() => { setM('Talep onaya gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder>
    </div>}
  </details>;
}

import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama, ay } from './Aciklama';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

/** YG-996: yetki matrisi görünümü; işlev veya risk değişiminde gerekçeli değişiklik talebi (rol makamı ve Ticari İşler Direktörü onayı). */
export function YetkiMatrisi() {
  type V = { izinler: string[]; roller: string[]; rolIzinleri: string[]; talepler: { kimlik: string; rol_adi: string; izin: string; islem: string; risk: string; gerekce: string; durum: string; hazirlayan: string }[]; hazirlar: boolean };
  const [rol, setRol] = useState(''); const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ izin: '', islem: 'Ekle', risk: 'Orta', gerekce: '' }); const [m, setM] = useState('');
  const yk = (r = rol) => istek<V>(`/yetki-matrisi${r ? `?rol=${encodeURIComponent(r)}` : ''}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const gonder = () => void istek('/yetki-matrisi/talep', { rol, ...f }).then(() => { setM('Talep onaya gönderildi.'); setF({ ...f, gerekce: '' }); return yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Yetki Matrisi</span><span className="oz-ek">{v.talepler.filter((x) => x.durum === 'Onay Bekliyor').length} talep onay bekliyor</span></summary>{/* EKSD-40: sayı başlık içinde parantezle değil, diğer bölümler gibi özet yazısında */}<Talimat b="Yetki Matrisi" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="ym-r">Rol</label><select id="ym-r" value={rol} onChange={(e) => { setRol(e.target.value); void yk(e.target.value); }}><option value="">Seçiniz</option>{v.roller.map((x) => <option key={x}>{x}</option>)}</select>
    {rol && <Aciklama>{`İzinler: ${ay(v.rolIzinleri.length ? v.rolIzinleri.join(', ') : 'Yok')}`}</Aciklama>}
    {rol && v.hazirlar && <div className="ozet">
      <div className="yan"><label htmlFor="ym-i">İzin</label><select id="ym-i" value={f.izin} onChange={(e) => setF({ ...f, izin: e.target.value })}><option value="">Seçiniz</option>{v.izinler.map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="ym-s">İşlem</label><select id="ym-s" value={f.islem} onChange={(e) => setF({ ...f, islem: e.target.value })}><option>Ekle</option><option>Kaldır</option></select>
      <label htmlFor="ym-k">Risk</label><select id="ym-k" value={f.risk} onChange={(e) => setF({ ...f, risk: e.target.value })}>{['Düşük', 'Orta', 'Yüksek'].map((x) => <option key={x}>{x}</option>)}</select></div>
      <label htmlFor="ym-g">İşlev veya Risk Değişikliği Gerekçesi</label><input required id="ym-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <OnayaGonder rol="Rolün Bağlı Olduğu Makam" className="btn2" disabled={!f.izin || !f.gerekce.trim()} onClick={gonder}>Onaya Gönder</OnayaGonder>
    </div>}
    {v.talepler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Rol</th><th>İzin</th><th className="sut-dar">İşlem</th><th className="sut-dar">Risk</th><th className="sut-dar">Durum</th><th>Hazırlayan</th><th>Gerekçe</th></tr></thead>
    <tbody>{v.talepler.map((x) => <tr key={x.kimlik}><td data-ad="Rol"><b>{x.rol_adi}</b></td><td data-ad="İzin">{x.izin}</td><td data-ad="İşlem" className="sut-dar">{x.islem}</td><td data-ad="Risk" className="sut-dar"><em className="rozet lac">{x.risk}</em></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Hazırlayan">{x.hazirlayan}</td><td data-ad="Gerekçe">{x.gerekce}</td></tr>)}</tbody></STablo></div>}
  </details>;
}

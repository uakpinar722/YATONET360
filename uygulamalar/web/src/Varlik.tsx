import { useEffect, useState } from 'react';
import { Aciklama } from './Aciklama';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type V = { varliklar: { kimlik: string; varlik_no: string; tur: string; tur_aciklama?: string | null; ad: string; seri_no: string | null; durum: string; zimmetli: string | null }[]; personel: { kimlik: string; ad_soyad: string }[] };
/** YG-1618: LGM-VR varlık listesi; zimmet teslim ve iadeleri varlık numarasına bağlı hareket olarak tutulur. */
export function Varliklar() {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ tur: 'Cihaz', ad: '', seri: '', turAciklama: '' }); const [p, setP] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/varlik').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (x: Promise<unknown>, t: string) => void x.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>Demirbaş ve Cihazlar</summary><Talimat b="Demirbaş ve Cihazlar" />{m && <div className="not" role="status">{m}</div>}
    <div className="ia-yan"><span><label htmlFor="vr-t">Tür</label><select id="vr-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option>Cihaz</option><option>Demirbaş</option><option>Demirbaş ve Cihaz</option><option>Diğer</option></select></span>
    {f.tur === 'Diğer' && <span><label htmlFor="vr-d">Ne Olduğu</label><input required id="vr-d" placeholder="Örn. Sanat Eseri, Lisans Anahtarı" value={f.turAciklama} onChange={(e) => setF({ ...f, turAciklama: e.target.value })} /></span>}
    <span><label htmlFor="vr-a">Ad</label><input required id="vr-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} /></span><span><label htmlFor="vr-s">Seri No</label><input id="vr-s" value={f.seri} onChange={(e) => setF({ ...f, seri: e.target.value })} /></span></div>
    {f.tur === 'Demirbaş ve Cihaz' && <Aciklama>Demirbaş ve Cihaz (ör. dizüstü bilgisayar, telefon) hem demirbaş kaydına girer hem cihaz kurallarına tabidir: MDM kaydı, kayıpta veri ihlali bildirimi ve uzaktan kilit.</Aciklama>}
    <button className="btn2 kucuk birincil" disabled={!f.ad.trim() || (f.tur === 'Diğer' && !f.turAciklama.trim())} onClick={() => is(istek('/varlik', f), 'Varlık kaydedildi.')}>Kaydet</button>
    {v.varliklar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Varlık No</th><th className="sut-dar">Tür</th><th>Ad</th><th className="sut-dar">Seri No</th><th className="sut-dar">Durum</th><th>Zimmetli</th><th>İşlem</th></tr></thead>
    <tbody>{v.varliklar.map((x) => <tr key={x.kimlik}><td data-ad="Varlık No"><b>{x.varlik_no}</b></td><td data-ad="Tür" className="sut-dar">{x.tur === 'Diğer' && x.tur_aciklama ? `Diğer: ${x.tur_aciklama}` : x.tur}</td><td data-ad="Ad">{x.ad}</td><td data-ad="Seri No" className="sut-dar">{x.seri_no || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Kayıp' || x.durum === 'Arızalı' ? 'kirmizi' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Zimmetli">{x.zimmetli || '—'}</td><td data-ad="İşlem">
      {x.durum === 'Depoda' && <div className="tam"><label htmlFor={`vr-p-${x.kimlik}`}>Personel</label><select required id={`vr-p-${x.kimlik}`} value={p[x.kimlik] ?? ''} onChange={(e) => setP({ ...p, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{v.personel.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad_soyad}</option>)}</select><button className="btn2 kucuk birincil" disabled={!p[x.kimlik]} onClick={() => is(istek(`/varlik/${x.kimlik}/teslim`, { personel: p[x.kimlik] }), 'Zimmet teslim edildi.')}>Zimmetle</button></div>}
      {x.durum === 'Zimmette' && <button className="btn2 kucuk ertele" onClick={() => is(istek(`/varlik/${x.kimlik}/iade`, {}), 'İade alındı.')}>İade Al</button>}</td></tr>)}</tbody></STablo></div>}</details>;
}

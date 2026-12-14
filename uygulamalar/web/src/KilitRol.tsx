import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type R = { kimlik: string; rol_adi: string; rol_sahibi_birim: string; sahip: string | null; vekil: string | null; talep: string | null; kirmizi: boolean };
/** YG-1480: kilit roller; boş rol kırmızı görünür, Direktör atama talebi açar (GMY görüşü, CEO onayı). */
export function KilitRoller() {
  const [v, setV] = useState<{ talepEder: boolean; personel: { kimlik: string; ad_soyad: string }[]; roller: R[] } | null>(null); const [f, setF] = useState({ rol: '', aday: '', vekil: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/kilit-rol').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const bos = v.roller.filter((x) => x.kirmizi);
  const sec = (id: string, d: string, k: (x: string) => void) => <select id={id} value={d} onChange={(e) => k(e.target.value)}><option value="">Seçiniz</option>{v.personel.map((p) => <option key={p.kimlik} value={p.kimlik}>{p.ad_soyad}</option>)}</select>;
  return <details open={bos.length > 0}><summary><span className="oz-bas">Kilit Roller</span>{bos.length > 0 && <span className="oz-ek">{bos.length} boş</span>}</summary><Talimat b="Kilit Roller" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 14.12.2026: tablo; boş rol kırmızı rozet, vekil ve talep ayrı sütunda; boş rolde talep düğmesi */}
    <div className="not">Kilit rol boş kaldığında geçici vekil yürütür. Boş rol için atama talebi Direktörce açılır; GMY görüşü ve CEO onayıyla kesinleşir.</div>
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Rol</th><th>Birim</th><th className="sut-dar">Durum</th><th>Görevli / Geçici Vekil</th><th>Talep</th>{v.talepEder && <th className="sut-dar" />}</tr></thead>
      <tbody>{v.roller.map((x) => <tr key={x.kimlik}><td data-ad="Rol"><b>{x.rol_adi}</b></td><td data-ad="Birim">{x.rol_sahibi_birim}</td>
        <td data-ad="Durum" className="sut-dar">{x.sahip ? <em className="rozet yesil">Dolu</em> : <em className="rozet kirmizi">Boş</em>}</td>
        <td data-ad="Görevli / Geçici Vekil">{x.sahip ?? (x.vekil ? <><em className="rozet sari">Geçici Vekil</em> {x.vekil}</> : <em className="rozet kirmizi">Vekilsiz</em>)}</td>
        <td data-ad="Talep">{x.talep ?? '—'}</td>
        {v.talepEder && <td className="sut-dar">{!x.sahip && !x.talep && <button type="button" className="btn2 kucuk" onClick={() => { setF({ ...f, rol: x.kimlik }); document.getElementById('kr-a')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>Atama Talebi Aç</button>}</td>}</tr>)}</tbody></STablo></div>
    {v.talepEder && <><Bolum b="Atama Talebi" /><label htmlFor="kr-r">Rol</label><select required id="kr-r" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}><option value="">Seçiniz</option>{v.roller.filter((x) => !x.talep).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.rol_adi}</option>)}</select>
      <label htmlFor="kr-a">Aday</label>{sec('kr-a', f.aday, (x) => setF({ ...f, aday: x }))}<label htmlFor="kr-v">Geçici Vekil (Rol Boşsa)</label>{sec('kr-v', f.vekil, (x) => setF({ ...f, vekil: x }))}<label htmlFor="kr-g">Gerekçe</label><input required id="kr-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <button className="btn2 kucuk" disabled={!f.rol || !f.aday || !f.gerekce.trim()} onClick={() => void istek('/kilit-rol/talep', { ...f, vekil: f.vekil || undefined }).then(() => { setM('Talep GMY görüşüne gönderildi.'); setF({ rol: '', aday: '', vekil: '', gerekce: '' }); return yk(); }).catch((e) => setM(e.message))}>Talep Aç</button></>}</details>;
}

import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { STablo, durumRenk } from './SiraliTablo';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

type Set_ = { ad: string; alanlar: Record<string, string>; hassas: Record<string, string> };
type T = { kimlik: string; veri_seti: string; alanlar: string[]; kayit_sayisi: number; hassas: boolean; durum: string; son_gecerlilik: string | null };
/** YG-755: Yönetici ve üstü; gerekçeli, sınırlı, büyük veya hassas aktarım ek onaylı; indirme dosya kimliğiyle kaydedilir. */
export function DisaAktarim() {
  const [v, setV] = useState<{ setler: Set_[]; talepler: T[]; makam?: string | null } | null>(null); const [f, setF] = useState({ veriSeti: '', amac: '', gerekce: '' }); const [sec, setSec] = useState<string[]>([]); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/disa-aktarim').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const st = v.setler.find((x) => x.ad === f.veriSeti);
  const kutu = (k: string, et: string, h = false) => <label key={k}><input type="checkbox" checked={sec.includes(k)} onChange={(e) => setSec(e.target.checked ? [...sec, k] : sec.filter((x) => x !== k))} /> {et}{h ? ' (Hassas)' : ''}</label>;
  return <details><summary>Toplu Dışa Aktarma</summary><Talimat b="Toplu Dışa Aktarma" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="da-s">Veri Seti</label><select id="da-s" value={f.veriSeti} onChange={(e) => { setF({ ...f, veriSeti: e.target.value }); setSec([]); }}><option value="">Seçiniz</option>{v.setler.map((x) => <option key={x.ad}>{x.ad}</option>)}</select>
    {st && <div className="tam">{Object.entries(st.alanlar).map(([k, et]) => kutu(k, et))}{Object.entries(st.hassas).map(([k, et]) => kutu(k, et, true))}</div>}
    <label htmlFor="da-a">Amaç</label><input required id="da-a" value={f.amac} onChange={(e) => setF({ ...f, amac: e.target.value })} /><label htmlFor="da-g">Gerekçe</label><input required id="da-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    <button className="btn2 kucuk" disabled={!st || !sec.length || !f.amac.trim() || !f.gerekce.trim()} onClick={() => void istek<{ durum: string; kayit: number }>('/disa-aktarim', { ...f, alanlar: sec, bicim: 'CSV' }).then((r) => { setM(r.durum === 'Onayda' ? `${r.kayit} kayıt; ek onaya gönderildi.` : `${r.kayit} kayıt hazır; 24 saat içinde bir kez indirebilirsiniz.`); return yk(); }).catch((e) => setM(e.message))}>{v.makam ? `Talep Et (Ek Onay: ${v.makam})` : 'Talep Et'}</button>
    {v.talepler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Veri Seti</th><th className="tutar">Kayıt</th><th className="sut-dar">Hassas</th><th className="sut-dar">Durum</th><th className="sut-dar" /></tr></thead>
    <tbody>{v.talepler.map((t) => <tr key={t.kimlik}><td data-ad="Veri Seti"><b>{t.veri_seti}</b></td><td data-ad="Kayıt" className="tutar">{t.kayit_sayisi}</td><td data-ad="Hassas" className="sut-dar">{t.hassas ? <em className="rozet sari">Hassas</em> : '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(t.durum)}`}>{t.durum}</em>{onaydaMi(t.durum) && <OnayBekleyen kimlik={t.kimlik} />}</td><td className="sut-dar">{t.durum === 'Hazır' && <a href={`/api/disa-aktarim/${t.kimlik}/indir`} onClick={() => setTimeout(() => void yk(), 1500)}>İndir</a>}</td></tr>)}</tbody></STablo></div>}</details>;
}

import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { tarih, donemAdi, dosyaEt } from './bicim';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

const t = (x: number | string) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type V = { anlik: { donem?: string; sla?: { tur: string; toplam: number; zamaninda: number; oran: number | null }[]; filo: { yat_adi: string; dosya_no: string; statu: string; asama: string; acilis: string }[]; bakiye: number }; raporlar: { kimlik: string; donem: string; durum: string; itiraz_son: string | null; itiraz: string | null }[] };
/** YG-765: kurumsal müşteri filo panosu ve aylık raporlar; itiraz süresi içinde itiraz edilebilir. */
export function KurumsalFilo() {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/kurumsal/filo').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <section><Bolum b="Filo ve Cari Hesap" />{m && <div className="not" role="status">{m}</div>}
    <div className="ozet">{v.anlik.filo.length === 0 ? <Bos m="Kayıt bulunmamaktadır." adim="Filonuzdaki yat için dosya açıldığında burada görünür." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Yat Adı</th><th className="sut-dar">Dosya No</th><th className="sut-dar">Statü</th><th>Aşama</th><th className="sut-dar">Açılış</th></tr></thead>
      <tbody>{v.anlik.filo.map((x) => <tr key={x.dosya_no}><td data-ad="Yat Adı"><b>{x.yat_adi}</b></td><td data-ad="Dosya No" className="sut-dar">{dosyaEt(x.dosya_no, x.yat_adi)}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td><td data-ad="Aşama">{x.asama || '—'}</td><td data-ad="Açılış" className="sut-dar">{x.acilis}</td></tr>)}</tbody></STablo></div>}<div>Açık Bakiye: <b>{t(v.anlik.bakiye)} EUR</b></div></div>
    {(v.anlik.sla?.length ?? 0) > 0 && <div className="ozet" data-t="sla"><b>Hizmet Seviyesi · {donemAdi(v.anlik.donem)}</b>{v.anlik.sla!.map((s) => <div key={s.tur}>{s.tur}: {s.zamaninda} / {s.toplam} zamanında{s.oran === null ? '' : ` (%${String(s.oran).replace('.', ',')})`}</div>)}</div>}
    {v.raporlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dönem</th><th className="sut-dar">Durum</th><th className="sut-dar">Belge</th><th className="sut-dar">İtiraz Son</th><th>İtiraz</th></tr></thead>
    <tbody>{v.raporlar.map((r) => <tr key={r.kimlik}><td data-ad="Dönem"><b>{donemAdi(r.donem)} Aylık Rapor</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(r.durum)}`}>{r.durum}</em></td><td data-ad="Belge" className="sut-dar"><a href={`/api/kurumsal/rapor/${r.kimlik}/belge`}>PDF</a> · <a href={`/api/kurumsal/rapor/${r.kimlik}/belge?bicim=docx`}>Word</a></td><td data-ad="İtiraz Son" className="sut-dar">{r.itiraz_son && r.durum === 'Gönderildi' ? tarih(r.itiraz_son) : '—'}</td><td data-ad="İtiraz">
      {r.durum === 'Gönderildi' && <div className="tam"><label htmlFor={`kf-${r.kimlik}`}>İtiraz</label><input required id={`kf-${r.kimlik}`} value={g[r.kimlik] ?? ''} onChange={(e) => setG({ ...g, [r.kimlik]: e.target.value })} /><button className="btn2 kucuk ertele" disabled={!g[r.kimlik]?.trim()} onClick={() => void istek(`/kurumsal/rapor/${r.kimlik}/itiraz`, { itiraz: g[r.kimlik] }).then(() => { setM('İtirazınız iletildi.'); return yk(); }).catch((e) => setM(e.message))}>İtiraz Et</button></div>}</td></tr>)}</tbody></STablo></div>}</section>;
}

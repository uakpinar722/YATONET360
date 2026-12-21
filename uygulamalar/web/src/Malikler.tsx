import { useEffect, useState } from 'react';
import { istek } from './api';
import { TarafSecici } from './KayitSecici';
import { sayiOku } from './bicim';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type M = { kimlik: string; ad: string; pay_orani: string | null; yetkili: boolean; taraf_no: string | null; yurt_disi: boolean; tebligat_adresi_tr: string | null };

/** YG-478: çok malikli yat; malikler ve tek yetkili malik. */
export function Malikler({ dosya }: { dosya: string }) {
  const [l, setL] = useState<M[]>([]); const [f, setF] = useState({ ad: '', pay: '', tarafNo: '', yurtDisi: false, tebligat: '' }); const [day, setDay] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<M[]>(`/dosya/${dosya}/malikler`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [dosya]);
  return <details className="ozet"><summary>Yat Malikleri{l.length ? ` (${l.length})` : ''}</summary><Talimat b="Yat Malikleri" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Malik</th><th className="tutar">Pay</th><th className="sut-dar">Taraf No</th><th className="sut-dar">Yetki</th><th>Türkiye Tebligat Adresi</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Malik"><b>{x.ad}</b></td><td data-ad="Pay" className="tutar">{x.pay_orani ? `%${Number(x.pay_orani).toLocaleString('tr-TR')}` : '—'}</td><td data-ad="Taraf No" className="sut-dar">{x.taraf_no || '—'}</td><td data-ad="Yetki" className="sut-dar">{x.yetkili ? <em className="rozet yesil">Yetkili Malik</em> : '—'}</td><td data-ad="Türkiye Tebligat Adresi">{x.yurt_disi ? x.tebligat_adresi_tr ?? '—' : '—'}</td><td className="sut-dar">
      {!x.yetkili && <button className="btn2 kucuk birincil" disabled={!day.trim()} onClick={() => void istek(`/dosya/${dosya}/malik/${x.kimlik}/yetkili`, { dayanak: day }).then(() => { setM('Yetkili malik kaydedildi.'); setDay(''); return yk(); }).catch((e) => setM(e.message))}>Yetkili Malik Yap</button>}</td></tr>)}</tbody></STablo></div>}
    {l.length > 1 && <div className="dugmeler"><button className="btn2 kucuk" onClick={() => void istek<{ gonderilen: number }>(`/dosya/${dosya}/yetkili-malik-beyani`, {}).then((r) => setM(`Yetkili malik seçim ekranı ${r.gonderilen} malike SMS koduyla gönderildi.`)).catch((e) => setM(e.message))}>Maliklere Yetkili Malik Seçimini Gönder</button></div>}{/* YG-1463 */}
    {l.length > 0 && <><label htmlFor="mk-d">Yetkili Malik Dayanağı (Belge / Beyan)</label><input required id="mk-d" value={day} onChange={(e) => setDay(e.target.value)} /></>}
    <div className="yan"><label htmlFor="mk-a">Malik Adı / Unvanı</label><input required id="mk-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
    <label htmlFor="mk-p">Pay Oranı (%)</label><input id="mk-p" inputMode="decimal" value={f.pay} onChange={(e) => setF({ ...f, pay: e.target.value })} />
    <label htmlFor="mk-t">Müşteri Kaydı (Varsa)</label><TarafSecici id="mk-t" deger={f.tarafNo} sec={(d) => setF({ ...f, tarafNo: d })} yol={`/dosya/${dosya}/malik/taraf/ara`} temizlenir /></div>
    <label className="kutu"><input type="checkbox" checked={f.yurtDisi} onChange={(e) => setF({ ...f, yurtDisi: e.target.checked })} /><span>Yurt Dışında Yerleşik / Yabancı Malik</span></label>
    {f.yurtDisi && <><label htmlFor="mk-tb">Türkiye Tebligat Adresi</label><textarea id="mk-tb" value={f.tebligat} onChange={(e) => setF({ ...f, tebligat: e.target.value })} /></>}
    <button className="btn2 kucuk birincil" disabled={!f.ad.trim()} onClick={() => void istek(`/dosya/${dosya}/malik`, { ad: f.ad, pay: f.pay ? sayiOku(f.pay, false) : undefined, tarafNo: f.tarafNo || undefined, yurtDisi: f.yurtDisi, tebligat: f.tebligat || undefined }).then(() => { setF({ ad: '', pay: '', tarafNo: '', yurtDisi: false, tebligat: '' }); return yk(); }).catch((e) => setM(e.message))}>Malik Ekle</button></details>;
}

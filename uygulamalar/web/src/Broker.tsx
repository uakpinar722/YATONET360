import { DurumSayilari } from './DurumSayilari';
import { Bos } from './Bos';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { Bolum } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type D = { kimlik: string; dosya_no: string; statu: string; yat_adi: string; yat_sahibi: string | null; yetki: string; bitis: string | null };
const tarih = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '—');
/** YG-1573: acente ve broker ana ekranı (A6). */
/** YG-1079: teslim sonrası arıza bildirimi; Dosya Sorumlusuna iletilir. */
export function ArizaBildir({ url }: { url: string }) {
  const [ac, setAc] = useState(false); const [b, setB] = useState(''); const [m, setM] = useState('');
  if (m) return <div className="not" role="status">{m}</div>;
  if (!ac) return <button className="lnk" onClick={() => setAc(true)}>Arıza Bildir</button>;
  return <div><label htmlFor={`ab-${url}`}>Arızayı Kısaca Yazınız</label><input required id={`ab-${url}`} value={b} onChange={(e) => setB(e.target.value)} /><button className="btn2 kucuk birincil" disabled={!b.trim()} onClick={() => void istek(url, { belirti: b }).then(() => setM('Arıza bildiriminiz Dosya Sorumlusuna iletildi.')).catch((x) => setM(x.message))}>Gönder</button></div>;
}

export function BrokerAna() {
  const [v, setV] = useState<{ dosyalar: D[]; bekleyen: D[]; dolan: D[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/broker/ana').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const sat = (l: D[]) => <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Yat</th><th>Yat Sahibi</th><th className="sut-dar">Statü</th><th className="sut-dar">Yetki</th><th className="sut-dar">Bitiş</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{x.dosya_no}</b></td><td data-ad="Yat">{x.yat_adi}</td><td data-ad="Yat Sahibi">{x.yat_sahibi || '—'}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td><td data-ad="Yetki" className="sut-dar"><em className={`rozet ${x.yetki === 'Geçerli' ? 'yesil' : 'kirmizi'}`}>{x.yetki}</em></td><td data-ad="Bitiş" className="sut-dar">{x.bitis ? tarih(x.bitis) : '—'}</td><td className="sut-dar">{x.yetki === 'Geçerli' && ['Teknik Kapalı', 'Kapalı'].includes(x.statu) && <ArizaBildir url={`/broker/dosya/${x.kimlik}/ariza-bildirimi`} />}</td></tr>)}</tbody></STablo></div>;
  return <section><DurumSayilari ogeler={[['Yetkili Dosya', v.dosyalar.length], ['Yetki Belgesi Bekleyen', v.bekleyen.length], ['Süresi Dolan Yetki', v.dolan.length]]} /><Bolum b="Yetki Belgesi Bekleyen Dosyalar" />{v.bekleyen.length ? sat(v.bekleyen) : <Bos m="Yetki belgesi bekleyen dosya bulunmamaktadır." adim="Yetki belgesi istenen dosya olduğunda burada görünür; belgeyi buradan yüklersiniz." />}
    <Bolum b="Süresi Dolmak Üzere Olan Yetki Belgeleri" />{v.dolan.length ? sat(v.dolan) : <Bos m="Süresi dolmak üzere olan yetki belgesi bulunmamaktadır." adim="Yetki belgesinin süresi 30 gün içinde dolacaksa burada uyarı görünür." />}
    <Bolum b="Dosyalarım" />{v.dosyalar.length ? sat(v.dosyalar) : <Bos m="Dosya bulunmamaktadır." adim="Size bağlanan dosyalar burada listelenir; arıza bildirimi için Arıza Bildir düğmesini kullanınız." />}</section>;
}

type Y = { kimlik: string; dosya: string; dosya_no: string; yat_adi: string; kapsam: string[]; parasal_sinir: string | null; bitis: string | null; yetki_durumu: string; yenileme: string | null };
/** YG-1573: Yetki Belgeleri sayfası; kapsam, tek işlem üst limiti, bitiş ve yenilenmiş belge yükleme. */
export function YetkiBelgeleri() {
  const [l, setL] = useState<Y[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<Y[]>('/broker/yetki-belgeleri').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  return <><h1>Yetki Belgeleri</h1>{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Yetki belgesi bulunmamaktadır." adim="Yetki belgenizi Yenilenmiş Belgeyi Yükle ile ekleyiniz." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Yat</th><th>Kapsam</th><th className="tutar">Tek İşlem Üst Limiti (EUR)</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Durum</th><th className="sut-dar">Yenileme</th><th>Yenilenmiş Belge</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{x.dosya_no}</b></td><td data-ad="Yat">{x.yat_adi}</td><td data-ad="Kapsam">{x.kapsam.join(', ')}</td><td data-ad="Tek İşlem Üst Limiti (EUR)" className="tutar">{x.parasal_sinir ? Number(x.parasal_sinir).toLocaleString('tr-TR', { minimumFractionDigits: 2 }) : '—'}</td><td data-ad="Bitiş" className="sut-dar">{tarih(x.bitis)}</td><td data-ad="Durum" className="sut-dar"><em className="rozet lac">{x.yetki_durumu}</em></td><td data-ad="Yenileme" className="sut-dar">{x.yenileme || '—'}</td><td data-ad="Yenilenmiş Belge">
      <div className="tam"><BelgeSec ad="Yenilenmiş Yetki Belgesi" bagTuru="Dosya" bagKimligi={x.dosya} deger={g[x.kimlik] ?? ''} sec={(b) => setG({ ...g, [x.kimlik]: b })} /><label htmlFor={`yt-${x.kimlik}`}>Yeni Bitiş</label><input id={`yt-${x.kimlik}`} type="date" value={g[`t${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" onClick={() => void istek(`/broker/yetki/${x.kimlik}/yenile`, { belge: g[x.kimlik], bitis: g[`t${x.kimlik}`] || undefined }).then(() => { setM('Belge kontrole gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Yenilenmiş Belgeyi Yükle</button></div></td></tr>)}</tbody></STablo></div>}</>;
}

import { useEffect, useState } from 'react';
import { tarihSaat, isoZaman } from './bicim';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

type R = { kimlik: string; tur: string; randevu_zamani: string; yer: string; is_test: string | null; alici_sayisi: number; teyit: string | null; teyit_notu: string | null; kaptan_ad: string | null; kaptan_telefon: string | null };
/** YG-552: garanti keşfi, tanıklık ve deniz denemesi bildirimi takvim davetiyle; keşif bildirimi planlamayla kendiliğinden gider. */
export function Randevular({ dosya }: { dosya: string }) {
  const [l, setL] = useState<R[] | null>(null); const [f, setF] = useState({ tur: 'Deniz Denemesi', zaman: '', yer: '', isTest: '', kayitNo: '' }); const [m, setM] = useState('');
  const yk = () => istek<R[]>(`/dosya/${dosya}/randevu`).then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!l) return null;
  return <details><summary>Randevu Bildirimleri{l.length ? ` · ${l.length}` : ''}</summary><Talimat b="Randevu Bildirimleri" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div className="soru" key={x.kimlik}><span>{x.tur} · {tarihSaat(x.randevu_zamani)} · {x.yer}{x.is_test ? ` · ${x.is_test}` : ''} · {x.alici_sayisi} alıcı · {x.teyit ?? 'Teyit bekleniyor'}{x.kaptan_ad ? ` · Kaptan: ${x.kaptan_ad} ${x.kaptan_telefon ?? ''}` : ''}{x.teyit_notu ? ` · ${x.teyit_notu}` : ''}</span></div>)}
    <div className="yan"><label htmlFor="rv-t">Tür</label><select id="rv-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option>Deniz Denemesi</option><option>Tanıklık</option><option>Garanti Keşfi</option></select>
    <label htmlFor="rv-z">Tarih-Saat</label><input required id="rv-z" type="datetime-local" value={f.zaman} onChange={(e) => setF({ ...f, zaman: e.target.value })} /><label htmlFor="rv-y">Yer</label><input required id="rv-y" value={f.yer} onChange={(e) => setF({ ...f, yer: e.target.value })} /></div>
    {f.tur === 'Tanıklık' && <><label htmlFor="rv-i">İş / Test</label><input id="rv-i" value={f.isTest} onChange={(e) => setF({ ...f, isTest: e.target.value })} /></>}
    {f.tur === 'Garanti Keşfi' && <><label htmlFor="rv-k">Garanti Bildirim No</label><input id="rv-k" value={f.kayitNo} onChange={(e) => setF({ ...f, kayitNo: e.target.value })} /></>}
    <button className="btn2 kucuk" disabled={!f.zaman || !f.yer.trim()} onClick={() => void istek<{ alicilar: number }>(`/dosya/${dosya}/randevu`, { ...f, zaman: isoZaman(f.zaman), isTest: f.isTest || undefined, kayitNo: f.kayitNo || undefined }).then((r) => { setM(`Bildirim hazırlandı (${r.alicilar} alıcı).`); return yk(); }).catch((e) => setM(e.message))}>Bildir ve Davet Gönder</button></details>;
}

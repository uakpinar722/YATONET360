import { useEffect, useState } from 'react';
import { useIlkOn } from './SiradakiAdim';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';

/** YG-412: firma, kaptan veya mürettebattan gelen menfaat talebini bildirir. */
export function MenfaatBildir({ isEmri }: { isEmri: string }) {
  const [f, setF] = useState({ kaynak: 'Kaptan', aciklama: '' }); const [m, setM] = useState('');
  return <div className="blok"><Bolum b="Menfaat Talebi Bildirimi" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor={`mf-k-${isEmri}`}>Talebi Yapan</label><select id={`mf-k-${isEmri}`} value={f.kaynak} onChange={(e) => setF({ ...f, kaynak: e.target.value })}><option>Kaptan</option><option>Mürettebat</option></select>
    <label htmlFor={`mf-a-${isEmri}`}>Açıklama</label><textarea required id={`mf-a-${isEmri}`} rows={2} value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <button className="btn2 kucuk ertele" disabled={!f.aciklama.trim()} onClick={() => void istek(`/firma-portal/is-emri/${isEmri}/menfaat-bildirimi`, f).then(() => { setM('Bildiriminiz iletildi.'); setF({ ...f, aciklama: '' }); }).catch((e) => setM(e.message))}>Bildir</button></div>;
}

type MB = { kimlik: string; kaynak: string; aciklama: string; is_emri_no: string; ticari_unvan: string };
/** YG-412: bildirimleri yalnız Hukuk, Risk ve Uyum Direktörü görür. */
export function MenfaatListesi() {
  const [l, setL] = useState<MB[] | null>(null);
  useEffect(() => { void istek<MB[]>('/menfaat-bildirimleri').then(setL).catch(() => setL(null)); }, []);
  if (!l?.length) return null;
  return <><Bolum b="Menfaat Bildirimleri" /><div className="ozet">{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">İş Emri No</th><th>Ticari Unvan</th><th>Kaynak</th><th>Açıklama</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="İş Emri No" className="sut-dar"><b>{x.is_emri_no}</b></td><td data-ad="Ticari Unvan">{x.ticari_unvan}</td><td data-ad="Kaynak">{x.kaynak}</td><td data-ad="Açıklama">{x.aciklama}</td></tr>)}</tbody></STablo></div>}</div></>;
}

type FA = { kimlik: string; masraf_turu: string; fis_tarihi: string; belge_ozeti: string; ad_soyad: string };
/** YG-1622: kâğıt fiş aslının teslim alınması. */
export function FisAsliTeslim() {
  const [l, setL] = useState<FA[] | null>(null); const [m, setM] = useState('');
  const yk = () => istek<FA[]>('/masraf/asil-bekleyen').then(setL).catch(() => setL(null));
  const { gorunen, tumu } = useIlkOn(l); // EKS-6: ilk 10 fiş
  useEffect(() => { void yk(); }, []);
  if (!l?.length) return null;
  return <><Bolum b="Teslim Edilecek Fiş Asılları" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Masraf Türü</th><th className="sut-dar">Belge Tarihi</th><th>Belge Özeti</th><th className="sut-dar" /></tr></thead>
    <tbody>{gorunen.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Masraf Türü" className="sut-dar"><em className="rozet lac">{x.masraf_turu}</em></td><td data-ad="Belge Tarihi" className="sut-dar">{x.fis_tarihi.split('-').reverse().join('.')}</td><td data-ad="Belge Özeti">{x.belge_ozeti}</td><td className="sut-dar"><button className="btn2 kucuk evet" onClick={() => void istek(`/masraf/${x.kimlik}/asil-teslim`, {}).then(() => { setM('Teslim alındı.'); return yk(); }).catch((e) => setM(e.message))}>Asıl Teslim Edildi</button></td></tr>)}</tbody></STablo></div>}{tumu}</>;
}

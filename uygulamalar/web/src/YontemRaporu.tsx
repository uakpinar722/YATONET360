import { Blok } from './SiradakiAdim';
import { AD } from './AlanDeger';
import { STablo, durumRenk } from './SiraliTablo';
import { OnayaGonder } from './Dugme';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { Bolum } from './BolumAciklama';

const TURLER = ['Kompozit Laminasyon ve Kür', 'Yapıştırma, Sızdırmazlık ve Dolgu'];
type Rapor = { kimlik: string; rapor_no: string; durum: string; kapsam: string };
type FirmaRapor = { rapor_no: string; kapsam: string; malzeme_tablosu: string; uygulama_sirasi: string; eszamanli_yapilamaz: string | null };

/** YG-1454: Teknik Uzman hazırlar, Teknik Müdür onaylar; proses sınırları iş emrine aktarılır. */
export function YontemRaporu({ dosya, hazirlar = true }: { dosya: string; hazirlar?: boolean }) {
  const bos = { kapsam: '', malzeme: '', sira: '', eszamanli: '', muadil: '', tur: TURLER[0]!, sicaklikMin: '', sicaklikMax: '', nemMin: '', nemMax: '' };
  const [l, setL] = useState<Rapor[] | null>(null); const [f, setF] = useState(bos); const [m, setM] = useState('');
  const [vf, setVf] = useState<{ malzeme: string; bolge: string; belge: string }[]>([{ malzeme: '', bolge: '', belge: '' }]); // YG-133
  const yk = () => istek<Rapor[]>(`/dosya/${dosya}/yontem-raporu`).then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!l) return null;
  const al = (a: keyof typeof bos, ad: string, uzun = false) => <><label htmlFor={`yr-${a}`}>{ad}</label>{uzun ? <textarea id={`yr-${a}`} rows={3} value={f[a]} onChange={(e) => setF({ ...f, [a]: e.target.value })} /> : <input id={`yr-${a}`} value={f[a]} onChange={(e) => setF({ ...f, [a]: e.target.value })} />}</>;
  const sinirVar = [f.sicaklikMin, f.sicaklikMax, f.nemMin, f.nemMax].some((x) => x.trim());
  const kaydet = () => void istek<{ raporNo: string }>(`/dosya/${dosya}/yontem-raporu`, { kapsam: f.kapsam, malzeme: f.malzeme, sira: f.sira, eszamanli: f.eszamanli || undefined, muadil: f.muadil.split('\n').map((x) => x.trim()).filter(Boolean), veriFoyleri: vf.filter((x) => x.malzeme.trim() || x.belge), sinirlar: sinirVar ? [{ tur: f.tur, sicaklikMin: f.sicaklikMin, sicaklikMax: f.sicaklikMax, nemMin: f.nemMin, nemMax: f.nemMax }] : [] })
    .then((r) => { setM(`${r.raporNo} Teknik Müdür onayına gönderildi.`); setF(bos); return yk(); }).catch((e) => setM(e.message));
  return <Blok baslik="Onarım Yöntem Raporu" sade>{m && <div className="not" role="status">{m}</div>}
    <div className="ozet">{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Rapor No</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Rapor No"><b>{x.rapor_no}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div>}</div>
    {hazirlar && <>{al('kapsam', 'Yöntem Kapsamı', true)}{al('malzeme', 'Malzeme Tablosu', true)}{al('sira', 'Uygulama Sırası', true)}{al('eszamanli', 'Eş Zamanlı Yapılamayacak İşler', true)}{al('muadil', 'Muadil Parçalar (her satıra bir parça)', true)}
    <Bolum b="Malzeme Veri Föyleri (Her Malzeme için)" />
    {vf.map((x, n) => <div key={n} className="ozet"><label htmlFor={`vf-m-${n}`}>Malzeme</label><input id={`vf-m-${n}`} value={x.malzeme} onChange={(e) => setVf(vf.map((z, k) => (k === n ? { ...z, malzeme: e.target.value } : z)))} />
      <label htmlFor={`vf-b-${n}`}>Hasar Bölgesi</label><input id={`vf-b-${n}`} value={x.bolge} onChange={(e) => setVf(vf.map((z, k) => (k === n ? { ...z, bolge: e.target.value } : z)))} />
      <BelgeSec ad={`Veri Föyü ${n + 1}`} bagTuru="Dosya" bagKimligi={dosya} deger={x.belge} sec={(v) => setVf(vf.map((z, k) => (k === n ? { ...z, belge: v } : z)))} /></div>)}
    <button className="btn2 kucuk birincil" onClick={() => setVf([...vf, { malzeme: '', bolge: '', belge: '' }])}>Malzeme Ekle</button>
    <label htmlFor="yr-tur">Proses Türü (Sınır)</label><select id="yr-tur" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{TURLER.map((x) => <option key={x}>{x}</option>)}</select>
    {al('sicaklikMin', 'Sıcaklık Alt (°C) ')}{al('sicaklikMax', 'Sıcaklık Üst (°C) ')}{al('nemMin', 'Nem Alt (%) ')}{al('nemMax', 'Nem Üst (%) ')}
    <OnayaGonder rol="Teknik Müdür" className="btn2 kucuk" disabled={!f.kapsam.trim() || !f.malzeme.trim() || !f.sira.trim() || !vf.some((x) => x.malzeme.trim() && x.belge)} onClick={kaydet}>Onaya Gönder</OnayaGonder></>}</Blok>;
}

/** K-192: firmaya ON iş emrinin bağlayıcı eki. */
export function YontemRaporuFirma({ isEmri }: { isEmri: string }) {
  const [r, setR] = useState<FirmaRapor | null>(null);
  useEffect(() => { void istek<FirmaRapor | null>(`/firma-portal/is-emri/${isEmri}/yontem-raporu`).then(setR).catch(() => setR(null)); }, [isEmri]);
  if (!r) return null;
  return <div className="blok"><Bolum b="İş Emri Onarım Yöntem Raporu" ad={`Onarım Yöntem Raporu · ${r.rapor_no}`} />
    <div className="ozet"><AD et="Kapsam">{r.kapsam}</AD><AD et="Malzeme Tablosu">{r.malzeme_tablosu}</AD><AD et="Uygulama Sırası">{r.uygulama_sirasi}</AD>{r.eszamanli_yapilamaz && <AD et="Eş Zamanlı Yapılamayacak İşler">{r.eszamanli_yapilamaz}</AD>}</div></div>;
}

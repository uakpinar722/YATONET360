import { AD } from './AlanDeger';
import { IndirmeIzgara } from './Indirme';
import { STablo } from './SiraliTablo';
import { useEffect, useState } from 'react';
import { useIlkOn } from './SiradakiAdim';
import { istek } from './api';
import { eur, dosyaEt } from './bicim';
import { Bolum } from './BolumAciklama';

type F = { fatura_no: string; fatura_tarihi: string; dosya_no: string; yat_adi?: string | null; muhatap: string; kdv_eur: string; tevkifat_orani: string | null; tevkifat_eur: string };

/** YG-882: KDV tevkifatlı faturaların aylık listesi ve KDV iade dosyası için döküm. */
export function TevkifatListesi() {
  const [ay, setAy] = useState(() => new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 7));
  const [v, setV] = useState<{ faturalar: F[]; toplamTevkifatEur: number } | null>(null); const [m, setM] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>(`/muhasebe/tevkifatli?ay=${ay}`).then((x) => { setV(x); setM(''); }).catch((e) => { setV(null); setM(e.message); }); }, [ay]);
  const { gorunen, tumu } = useIlkOn(v?.faturalar); // EKS-6: ilk 10 fatura
  return <><Bolum b="KDV Tevkifatlı Faturalar" /><div className="ozet">{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="tv-a">Ay</label><input id="tv-a" type="month" value={ay} onChange={(e) => setAy(e.target.value)} />
    {v && (v.faturalar.length === 0 ? <div className="not">Bu ayda tevkifatlı fatura bulunmamaktadır.<div className="ilk-adim">İlk adım: Tevkifatlı fatura işlendiğinde bu ayın listesinde görünür.</div></div> : <><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Fatura No</th><th className="sut-dar">Fatura Tarihi</th><th className="sut-dar">Dosya No</th><th>Muhatap</th><th className="tutar">KDV</th><th className="sut-dar">Tevkifat Oranı</th><th className="tutar">Tevkifat</th></tr></thead>
      <tbody>{gorunen.map((x) => <tr key={x.fatura_no}><td data-ad="Fatura No" className="sut-dar"><b>{x.fatura_no}</b></td><td data-ad="Fatura Tarihi" className="sut-dar">{x.fatura_tarihi.split('-').reverse().join('.')}</td><td data-ad="Dosya No" className="sut-dar">{dosyaEt(x.dosya_no, x.yat_adi)}</td><td data-ad="Muhatap">{x.muhatap}</td><td data-ad="KDV" className="tutar">{eur(x.kdv_eur)}</td><td data-ad="Tevkifat Oranı" className="sut-dar">{x.tevkifat_orani ?? '—'}</td><td data-ad="Tevkifat" className="tutar">{eur(x.tevkifat_eur)}</td></tr>)}</tbody></STablo></div>{tumu}
      <AD et="Toplam tevkifat">{eur(v.toplamTevkifatEur)}</AD><IndirmeIzgara ogeler={[{ ad: 'KDV İade Dökümü', href: `/api/muhasebe/tevkifatli?ay=${ay}&bicim=csv`, bicim: 'excel' }]} /></>)}</div></>;
}

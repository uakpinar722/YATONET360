import { useEffect, useState } from 'react';
import { istek } from './api';
import { RaporAltbilgisi } from './RaporAltbilgisi';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

const t = (x: number | string) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type R = { donem: string; wip: { dosya_no: string; satis: string; faturalanan: string; wip: string }[]; tahsil: { dosya_no: string; fatura_no: string; muhatap: string; kalan: string; vade: string | null; gecikme: number | null }[]; firma: { dosya_no: string; tahsil: string; odenmemis: string }[]; toplam: { wip: number; tahsil: number; firma: number } };
/** YG-761: RP-TIC-002 aylık yönetim raporu. */
export function YonetimRaporu() {
  const [d, setD] = useState(''); const [r, setR] = useState<R | null>(null);
  useEffect(() => { void istek<R>(`/yonetim-raporu${d ? `?donem=${d}` : ''}`).then(setR).catch(() => setR(null)); }, [d]);
  if (!r) return null;
  return <details><summary><span className="oz-bas">Aylık Yönetim Raporu</span><span className="oz-ek">{r.donem}</span></summary><Talimat b="Aylık Yönetim Raporu" />
    <label htmlFor="yr-d">Dönem</label><input id="yr-d" type="month" value={d || r.donem} onChange={(e) => setD(e.target.value)} />
    <div className="dugmeler"><a className="btn2 kucuk" href={`/api/yonetim-raporu/belge?donem=${r.donem}`}>Aylık Yönetim Raporu PDF</a><a className="btn2 kucuk" href={`/api/yonetim-raporu/belge?donem=${r.donem}&bicim=docx`}>Aylık Yönetim Raporu Word</a><a className="btn2 kucuk" href={`/api/ceo-raporu/belge?donem=${r.donem}`}>Aylık CEO Raporu PDF</a><a className="btn2 kucuk" href={`/api/ceo-raporu/belge?donem=${r.donem}&bicim=docx`}>Aylık CEO Raporu Word</a></div>
    <Bolum b="Faturalanmamış İş" ad={`Faturalanmamış İş · ${t(r.toplam.wip)} EUR`} />{r.wip.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="tutar">Onaylı (EUR)</th><th className="tutar">Faturalanan (EUR)</th><th className="tutar">Kalan (EUR)</th></tr></thead>
    <tbody>{r.wip.map((x) => <tr key={x.dosya_no}><td data-ad="Dosya"><b>{x.dosya_no}</b></td><td data-ad="Onaylı (EUR)" className="tutar">{t(x.satis)}</td><td data-ad="Faturalanan (EUR)" className="tutar">{t(x.faturalanan)}</td><td data-ad="Kalan (EUR)" className="tutar">{t(x.wip)}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Tahsil Edilmemiş Fatura" ad={`Tahsil Edilmemiş Fatura · ${t(r.toplam.tahsil)} EUR`} />{r.tahsil.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="sut-dar">Fatura No</th><th>Muhatap</th><th className="tutar">Kalan (EUR)</th><th className="sut-dar">Vade</th><th className="sut-dar">Gecikme</th></tr></thead>
    <tbody>{r.tahsil.map((x) => <tr key={x.fatura_no}><td data-ad="Dosya"><b>{x.dosya_no}</b></td><td data-ad="Fatura No" className="sut-dar">{x.fatura_no}</td><td data-ad="Muhatap">{x.muhatap}</td><td data-ad="Kalan (EUR)" className="tutar">{t(x.kalan)}</td><td data-ad="Vade" className="sut-dar">{x.vade ? x.vade.split('-').reverse().join('.') : '—'}</td><td data-ad="Gecikme" className="sut-dar">{x.gecikme ? <em className="rozet kirmizi">{x.gecikme} Gün</em> : '—'}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Tahsil Edildi, Firmaya Ödenmedi" ad={`Tahsil Edildi, Firmaya Ödenmedi · ${t(r.toplam.firma)} EUR`} />{r.firma.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="tutar">Tahsil (EUR)</th><th className="tutar">Ödenmemiş Hakediş (EUR)</th></tr></thead>
    <tbody>{r.firma.map((x) => <tr key={x.dosya_no}><td data-ad="Dosya"><b>{x.dosya_no}</b></td><td data-ad="Tahsil (EUR)" className="tutar">{t(x.tahsil)}</td><td data-ad="Ödenmemiş Hakediş (EUR)" className="tutar">{t(x.odenmemis)}</td></tr>)}</tbody></STablo></div>}
    <RaporAltbilgisi donem={r.donem} suzgec="Tüm dosyalar" veri={r} /></details>;
}

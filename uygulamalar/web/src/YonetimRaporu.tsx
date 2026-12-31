import { useEffect, useState } from 'react';
import { istek } from './api';
import { RaporAltbilgisi } from './RaporAltbilgisi';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { DosyaNo } from './DosyaNo';

const t = (x: number | string) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type R = { donem: string; wip: { dosya_no: string; yat_adi?: string | null; satis: string; faturalanan: string; wip: string }[]; tahsil: { dosya_no: string; yat_adi?: string | null; fatura_no: string; muhatap: string; kalan: string; vade: string | null; gecikme: number | null }[]; firma: { dosya_no: string; yat_adi?: string | null; tahsil: string; odenmemis: string }[]; toplam: { wip: number; tahsil: number; firma: number } };
/** YG-761: RP-TIC-002 aylık yönetim raporu. */
export function YonetimRaporu() {
  const [d, setD] = useState(''); const [r, setR] = useState<R | null>(null);
  useEffect(() => { void istek<R>(`/yonetim-raporu${d ? `?donem=${d}` : ''}`).then(setR).catch(() => setR(null)); }, [d]);
  if (!r) return null;
  return <details><summary><span className="oz-bas">Aylık Yönetim Raporu</span><span className="oz-ek">{r.donem}</span></summary><Talimat b="Aylık Yönetim Raporu" />
    <label htmlFor="yr-d">Dönem</label><input id="yr-d" type="month" value={d || r.donem} onChange={(e) => setD(e.target.value)} />
    {/* CEO 30.12.2026: indirme düğmeleri satıra tam yayılır; PDF ve Word ayrı renkte ve simgeli */}
    <div className="indirme-izgara">{[['Aylık Yönetim Raporu', 'yonetim-raporu', 'pdf'], ['Aylık Yönetim Raporu', 'yonetim-raporu', 'docx'], ['Aylık CEO Raporu', 'ceo-raporu', 'pdf'], ['Aylık CEO Raporu', 'ceo-raporu', 'docx']].map(([ad, uc, b]) => <a key={`${uc}${b}`} className={`indirme ${b === 'pdf' ? 'ind-pdf' : 'ind-word'}`} href={`/api/${uc}/belge?donem=${r.donem}${b === 'docx' ? '&bicim=docx' : ''}`}><BelgeSimge b={b!} /><span><b>{ad}</b><small>{b === 'pdf' ? 'PDF İndir' : 'Word İndir'}</small></span></a>)}</div>
    <Bolum b="Faturalanmamış İş" ad={`Faturalanmamış İş · ${t(r.toplam.wip)} EUR`} />{r.wip.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Dosya</th><th className="tutar">Onaylı (EUR)</th><th className="tutar">Faturalanan (EUR)</th><th className="tutar">Kalan (EUR)</th></tr></thead>
    <tbody>{r.wip.map((x) => <tr key={x.dosya_no}><td data-ad="Dosya"><DosyaNo no={x.dosya_no} yat={x.yat_adi} kalin /></td><td data-ad="Onaylı (EUR)" className="tutar">{t(x.satis)}</td><td data-ad="Faturalanan (EUR)" className="tutar">{t(x.faturalanan)}</td><td data-ad="Kalan (EUR)" className="tutar">{t(x.wip)}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Tahsil Edilmemiş Fatura" ad={`Tahsil Edilmemiş Fatura · ${t(r.toplam.tahsil)} EUR`} />{r.tahsil.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="sut-dar">Fatura No</th><th>Muhatap</th><th className="tutar">Kalan (EUR)</th><th className="sut-dar">Vade</th><th className="sut-dar">Gecikme</th></tr></thead>
    <tbody>{r.tahsil.map((x) => <tr key={x.fatura_no}><td data-ad="Dosya"><DosyaNo no={x.dosya_no} yat={x.yat_adi} kalin /></td><td data-ad="Fatura No" className="sut-dar">{x.fatura_no}</td><td data-ad="Muhatap">{x.muhatap}</td><td data-ad="Kalan (EUR)" className="tutar">{t(x.kalan)}</td><td data-ad="Vade" className="sut-dar">{x.vade ? x.vade.split('-').reverse().join('.') : '—'}</td><td data-ad="Gecikme" className="sut-dar">{x.gecikme ? <em className="rozet kirmizi">{x.gecikme} Gün</em> : '—'}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Tahsil Edildi, Firmaya Ödenmedi" ad={`Tahsil Edildi, Firmaya Ödenmedi · ${t(r.toplam.firma)} EUR`} />{r.firma.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="tutar">Tahsil (EUR)</th><th className="tutar">Ödenmemiş Hakediş (EUR)</th></tr></thead>
    <tbody>{r.firma.map((x) => <tr key={x.dosya_no}><td data-ad="Dosya"><DosyaNo no={x.dosya_no} yat={x.yat_adi} kalin /></td><td data-ad="Tahsil (EUR)" className="tutar">{t(x.tahsil)}</td><td data-ad="Ödenmemiş Hakediş (EUR)" className="tutar">{t(x.odenmemis)}</td></tr>)}</tbody></STablo></div>}
    <RaporAltbilgisi donem={r.donem} suzgec="Tüm dosyalar" veri={r} /></details>;
}

/** Belge simgesi: sayfa şekli ve üzerinde biçim etiketi (PDF kırmızı, Word mavi). */
function BelgeSimge({ b }: { b: string }) {
  const r = b === 'pdf' ? '#B3261E' : '#1F5BB5';
  return <svg className="ind-simge" width="30" height="36" viewBox="0 0 30 36" aria-hidden="true"><path d="M3 1h17l7 7v25a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z" fill="#fff" stroke={r} strokeWidth="1.6" /><path d="M20 1v7h7" fill="none" stroke={r} strokeWidth="1.6" /><rect x="3" y="19" width="24" height="11" rx="2" fill={r} /><text x="15" y="27.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#fff">{b === 'pdf' ? 'PDF' : 'DOC'}</text></svg>;
}

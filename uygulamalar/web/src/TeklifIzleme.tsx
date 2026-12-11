import { useEffect, useState } from 'react';
import { istek } from './api';

const tarih = (x: string) => new Date(x).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

type G = { zaman: string; teklif_no: string; surum_no: number; teklif_muhatabi: string; dosya_no: string; eski_statu: string | null; yeni_statu: string; karar: string | null };
/** YG-227: Teklif Statü Geçişi ekranı. */
export function TeklifStatuGecisleri() {
  const [d, setD] = useState(() => new Date().toISOString().slice(0, 7)); const [v, setV] = useState<G[] | null>(null); const [m, setM] = useState('');
  useEffect(() => { void istek<{ gecisler: G[] }>(`/teklif-statu-gecisleri?donem=${d}`).then((x) => { setV(x.gecisler); setM(''); }).catch((e) => { setV(null); setM(e.message); }); }, [d]);
  return <><h1>Teklif Statü Geçişleri</h1>{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="tg-d">Dönem</label><input id="tg-d" type="month" value={d} onChange={(e) => setD(e.target.value)} />
    {v && (v.length ? <><div className="renk-aciklama">{([['yesil', 'Tam Onay'], ['sari', 'Kısmi Onay'], ['kirmizi', 'Ret'], ['turuncu', 'Süre Dolumu']] as const).map(([r, e]) => <span key={e} className={`rozet ${r}`}>{e}</span>)}</div><div className="tablo"><table className="kartli"><thead><tr><th>Tarih</th><th>Dosya No</th><th>Teklif</th><th>Muhatap</th><th>Önceki</th><th>Yeni</th><th>Karar</th></tr></thead>
      <tbody>{v.map((x, n) => <tr key={n}><td data-ad="Tarih">{tarih(x.zaman)}</td><td data-ad="Dosya No">{x.dosya_no}</td><td data-ad="Teklif">{x.teklif_no} Rev.{x.surum_no}</td><td data-ad="Muhatap">{x.teklif_muhatabi}</td><td data-ad="Önceki">{x.eski_statu ? <span className={`rozet ${statuRenk(x.eski_statu)}`}>{x.eski_statu}</span> : '—'}</td><td data-ad="Yeni"><span className={`rozet ${statuRenk(x.yeni_statu)}`}>{x.yeni_statu}</span></td><td data-ad="Karar">{x.karar ? <span className={`rozet ${kararRenk(x.karar)}`}>{x.karar}</span> : '—'}</td></tr>)}</tbody></table></div></> : <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Teklif statüsü değiştiğinde geçiş burada görünür.</div></div>)}</>;
}

type E = { dosya_no: string; neden: string; olusturma_zamani: string; hedef_tarih: string | null; eskalasyon_zamani: string | null; gun45_karari: string | null; gun: number; sorumlu: string | null };
/** YG-227, YG-068: Beklemede Eskalasyonu ekranı. */
export function BeklemedeEskalasyonlari() {
  const [v, setV] = useState<E[] | null>(null); const [m, setM] = useState('');
  useEffect(() => { void istek<E[]>('/beklemede-eskalasyonlari').then(setV).catch((e) => setM(e.message)); }, []);
  return <><h1>Beklemede Eskalasyonları</h1>{m && <div className="not" role="status">{m}</div>}
    {v && (v.length ? <><div className="renk-aciklama"><span className="rozet gri">10 Günden Az</span><span className="rozet turuncu">10. Gün Yükseltildi</span><span className="rozet kirmizi">45. Gün · Karar Bekleniyor</span><span className="rozet lac">Karar Verildi</span></div>
      <div className="tablo"><table className="kartli"><thead><tr><th>Dosya No</th><th>Neden</th><th>Gün</th><th>Sorumlu</th><th>Hedef Tarih</th><th>10. Gün Yükseltmesi</th><th>45. Gün</th></tr></thead>
      <tbody>{v.map((x, n) => <tr key={n}><td data-ad="Dosya No">{x.dosya_no}</td><td data-ad="Neden">{x.neden}</td><td data-ad="Gün"><span className={`rozet ${x.gun >= 45 ? 'kirmizi' : x.gun >= 10 ? 'turuncu' : 'gri'}`}>{x.gun} Gün</span></td><td data-ad="Sorumlu">{x.sorumlu ?? '—'}</td><td data-ad="Hedef Tarih">{x.hedef_tarih ? (() => { const gecti = x.hedef_tarih.slice(0, 10) < new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); return <span className={`rozet ${gecti ? 'kirmizi' : 'lac'}`}>{x.hedef_tarih.slice(0, 10).split('-').reverse().join('.')}{gecti ? ' · Geçti' : ''}</span>; })() : '—'}</td><td data-ad="10. Gün Yükseltmesi">{x.eskalasyon_zamani ? <span className="rozet turuncu">↑ {tarih(x.eskalasyon_zamani)}</span> : <span className="rozet gri">Yükseltilmedi</span>}</td><td data-ad="45. Gün">{x.gun45_karari ? <span className="rozet lac">{x.gun45_karari}</span> : x.gun >= 45 ? <span className="rozet kirmizi">Karar Bekleniyor</span> : <span className="rozet gri">{45 - x.gun} Gün Kaldı</span>}</td></tr>)}</tbody></table></div></> : <div className="not">Açık Beklemede işareti bulunmamaktadır.<div className="ilk-adim">İlk adım: Dosyada Beklemede işareti açıldığında burada izlenir.</div></div>)}</>;
}

/** CEO 11.12.2026: teklif kararı ve statüsü renk kodlu. */
const kararRenk = (k: string) => (/Tam Onay/u.test(k) ? 'yesil' : /Kısmi/u.test(k) ? 'sari' : /Ret|Red/u.test(k) ? 'kirmizi' : /Süre/u.test(k) ? 'turuncu' : 'gri');
const statuRenk = (x: string) => ({ Onaylı: 'yesil', Karar: 'lac', Gönderildi: 'mavi', 'İç Onayda': 'sari', Taslak: 'gri', 'Yerine Geçti': 'gri', Reddedildi: 'kirmizi', 'Süresi Doldu': 'turuncu' } as Record<string, string>)[x] ?? 'gri';

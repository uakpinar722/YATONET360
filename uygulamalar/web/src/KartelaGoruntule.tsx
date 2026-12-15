import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';

type K = { kod: string; ana_brans: string; tali_brans: string; islem: string; birim: string };

/** YG-433: Çözüm Ortağı portalında fiyat kartelası fiyatsız gösterilir (kod, branş, işlem, birim). */
export function KartelaGoruntule() {
  const [q, setQ] = useState(''); const [l, setL] = useState<K[]>([]);
  useEffect(() => { const s = q.trim(); if (s.length < 2) { setL([]); return; } const t = setTimeout(() => { void istek<K[]>(`/kartela/ara?q=${encodeURIComponent(s)}`).then(setL).catch(() => setL([])); }, 250); return () => clearTimeout(t); }, [q]);
  return <><h1>Fiyat Kartelası</h1><div className="not">Kartela işlemleri fiyatsız gösterilir; fiyat teklif talebinde iletilir.</div>
    <label htmlFor="kg-q">İşlem veya Kod</label><input id="kg-q" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
    <div className="ozet">{q.trim().length < 2 ? <div className="not">Aramak için en az iki harf yazınız.</div> : l.length === 0 ? <div className="not">Sonuç bulunmamaktadır.<div className="ilk-adim">İlk adım: Aramayı kalem adı, kodu veya branşla yeniden deneyiniz.</div></div> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>Branş</th><th>İşlem</th><th className="sut-dar">Birim</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kod}><td data-ad="Kod" className="sut-dar"><b>{x.kod}</b></td><td data-ad="Branş">{x.ana_brans}{x.tali_brans ? ` / ${x.tali_brans}` : ''}</td><td data-ad="İşlem">{x.islem}</td><td data-ad="Birim" className="sut-dar">{x.birim}</td></tr>)}</tbody></STablo></div>}</div></>;
}

export type KartelaMiktar = { kod: string; islem: string; birim: string; miktar: string };
/** KRT-1 (CEO 12.12.2026): iş kalemi kartela aramasıyla seçilir, birim karteladan gelir; kullanıcı yalnız miktarı girer. */
export function KartelaMiktarSecici({ satirlar, degisti }: { satirlar: KartelaMiktar[]; degisti: (l: KartelaMiktar[]) => void }) {
  const [q, setQ] = useState(''); const [l, setL] = useState<K[]>([]);
  useEffect(() => { const s = q.trim(); if (s.length < 2) { setL([]); return; } const t = setTimeout(() => { void istek<K[]>(`/kartela/ara?q=${encodeURIComponent(s)}`).then(setL).catch(() => setL([])); }, 250); return () => clearTimeout(t); }, [q]);
  const ekle = (x: K) => { if (!satirlar.some((r) => r.kod === x.kod)) degisti([...satirlar, { kod: x.kod, islem: x.islem, birim: x.birim, miktar: '' }]); setQ(''); setL([]); };
  return <div className="km-secici">
    <input aria-label="İş Kalemi Ara" placeholder="Kalem Adı veya Kodu ile Arayınız" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
    {l.length > 0 && <div className="km-sonuc" role="listbox">{l.slice(0, 12).map((x) => <button key={x.kod} type="button" role="option" aria-selected={false} className="km-oge" onClick={() => ekle(x)}><b>{x.kod}</b><span>{x.islem}</span><i>{x.birim}</i></button>)}</div>}
    {satirlar.length > 0 && <div className="km-liste">{satirlar.map((r, n) => <div key={r.kod} className="km-satir">
      <div className="km-ad"><b>{r.kod}</b><span>{r.islem}</span></div>
      <input aria-label={`${r.kod} Miktar`} inputMode="decimal" placeholder="Miktar" value={r.miktar} onChange={(e) => degisti(satirlar.map((z, k) => (k === n ? { ...z, miktar: e.target.value } : z)))} />
      <span className="km-birim">{r.birim}</span>
      <button type="button" className="btn2 kucuk hayir" aria-label={`${r.kod} Çıkar`} onClick={() => degisti(satirlar.filter((_, k) => k !== n))}>Çıkar</button>
    </div>)}</div>}
  </div>;
}

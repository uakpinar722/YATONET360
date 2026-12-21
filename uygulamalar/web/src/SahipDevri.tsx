import { useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { TarafSecici } from './KayitSecici';
import { Talimat } from './BolumAciklama';

/** YG-091: yat satışında sahip devri; önceki sahip geçmişte kalır. */
export function SahipDevri({ yat }: { yat: string }) {
  const [f, setF] = useState({ tarafNo: '', devirTarihi: '', dayanak: '' }); const [m, setM] = useState('');
  const [g, setG] = useState<{ devir_tarihi: string; onceki: string | null; yeni: string; dayanak: string }[] | null>(null);
  return <details className="ozet" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !g) void istek<NonNullable<typeof g>>(`/yat/${yat}/sahip-gecmisi`).then(setG).catch(() => setG([])); }}><summary>Yat Satışı / Sahip Devri</summary><Talimat b="Yat Satışı / Sahip Devri" />{m && <div className="not" role="status">{m}</div>}
    {g && g.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Devir Tarihi</th><th>Önceki Sahip</th><th>Yeni Sahip</th><th>Dayanak</th></tr></thead>
      <tbody>{g.map((x, n) => <tr key={n}><td data-ad="Devir Tarihi" className="sut-dar"><b>{x.devir_tarihi.split('-').reverse().join('.')}</b></td><td data-ad="Önceki Sahip">{x.onceki ?? '—'}</td><td data-ad="Yeni Sahip">{x.yeni}</td><td data-ad="Dayanak">{x.dayanak}</td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="sd-t">Yeni Sahip</label><TarafSecici id="sd-t" deger={f.tarafNo} sec={(d) => setF({ ...f, tarafNo: d })} yol={`/yat/${yat}/sahip-devri/taraf/ara`} bos={{ m: 'Seçilebilecek aktif müşteri kaydı bulunmamaktadır.', adim: 'Yeni sahibin müşteri kaydı aktif olmalıdır; kayıt yoksa önce müşteri kaydı oluşturulmalıdır.' }} />
    <label htmlFor="sd-d">Devir Tarihi</label><input required id="sd-d" type="date" value={f.devirTarihi} onChange={(e) => setF({ ...f, devirTarihi: e.target.value })} />
    <label htmlFor="sd-b">Devir Dayanağı (Satış Sözleşmesi, Ruhsat Vb.)</label><input required id="sd-b" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} /></div>
    <button className="btn2 kucuk" disabled={!f.tarafNo.trim() || !f.devirTarihi || !f.dayanak.trim()} onClick={() => void istek<{ acikDosya: number }>(`/yat/${yat}/sahip-devri`, f).then((r) => { setM(`Sahip devri kaydedildi.${r.acikDosya ? ` Açık ${r.acikDosya} dosyanın Dosya Sorumlusuna gözden geçirme görevi açıldı.` : ''}`); setF({ tarafNo: '', devirTarihi: '', dayanak: '' }); setG(null); }).catch((e) => setM(e.message))}>Sahip Devrini Kaydet</button></details>;
}

import { Blok } from './SiradakiAdim';
import { AD } from './AlanDeger';
import { STablo, durumRenk } from './SiraliTablo';
import { useEffect, useState } from 'react';
import { istek } from './api';

type V = { tahmini: string | null; ilk: string | null; kalan: number | null; karar: boolean; gecmis: { hedef_tarih: string; sonuc: string; ek_is_gunu: number | null; yeni_tarih: string | null; gerekce: string | null; gec_bildirim: boolean }[] };
const tr = (s: string) => s.split('-').reverse().join('.');

/** SRE-1: tahmini teslim tarihi; 5 iş günü kala değerlendirme, uzamada gerekçeli bildirim. */
export function TeslimSure({ dosya }: { dosya: string }) {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ sonuc: 'Uzama Yok', ekGun: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<V>(`/dosya/${dosya}/teslim-sure`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v?.tahmini) return null; // BLM-Ö1 (CEO 02.01.2027, karar 122): veri yokken bu koşullu bölüm "Tüm Bölümleri Göster"de boş kutu olarak gösterilmez
  const uz = f.sonuc === 'Uzama Var';
  const kaydet = () => void istek<{ yeniTarih: string | null; gecBildirim: boolean }>(`/dosya/${dosya}/teslim-sure`, { sonuc: f.sonuc, ekGun: uz ? Number(f.ekGun) : undefined, gerekce: uz ? f.gerekce : undefined }).then((r) => { setM(r.yeniTarih ? `Yeni teslim tarihi ${tr(r.yeniTarih)}; taraflara iletildi.${r.gecBildirim ? ' 3 iş gününden az kala bildirildi.' : ''}` : 'Değerlendirme kaydedildi.'); setF({ sonuc: 'Uzama Yok', ekGun: '', gerekce: '' }); return yk(); }).catch((e) => setM(e.message));
  return <Blok baslik="Teslim Süresi" sade>{m && <div className="not" role="status">{m}</div>}
    <div className="ozet"><div>Tahmini Teslim Tarihi: {tr(v.tahmini)} · Kalan: {v.kalan?.toLocaleString('tr-TR')} iş günü</div>{v.ilk && v.ilk !== v.tahmini && <AD et="İlk Bildirilen Tarih">{tr(v.ilk)}</AD>}
      {v.gecmis.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Hedef Tarih</th><th className="sut-dar">Sonuç</th><th className="sut-dar">Yeni Tarih</th><th className="sayi">Ek İş Günü</th><th>Gerekçe</th><th className="sut-dar">Bildirim</th></tr></thead>
        <tbody>{v.gecmis.map((x) => <tr key={x.hedef_tarih}><td data-ad="Hedef Tarih" className="sut-dar"><b>{tr(x.hedef_tarih)}</b></td><td data-ad="Sonuç" className="sut-dar"><em className={`rozet ${durumRenk(x.sonuc)}`}>{x.sonuc}</em></td><td data-ad="Yeni Tarih" className="sut-dar">{x.yeni_tarih ? tr(x.yeni_tarih) : '—'}</td><td data-ad="Ek İş Günü" className="sayi">{x.yeni_tarih ? `+${x.ek_is_gunu}` : '—'}</td><td data-ad="Gerekçe">{x.yeni_tarih ? x.gerekce : '—'}</td><td data-ad="Bildirim" className="sut-dar">{x.gec_bildirim ? <em className="rozet kirmizi">Geç Bildirim</em> : '—'}</td></tr>)}</tbody></STablo></div>}</div>
    {v.karar && <>
      <label htmlFor="ts-s">Değerlendirme</label><select id="ts-s" value={f.sonuc} onChange={(e) => setF({ ...f, sonuc: e.target.value })}><option>Uzama Yok</option><option>Uzama Var</option></select>
      {uz && <><label htmlFor="ts-e">Ek İş Günü</label><input required id="ts-e" inputMode="numeric" value={f.ekGun} onChange={(e) => setF({ ...f, ekGun: e.target.value })} />
        <label htmlFor="ts-g">Gerekçe (Taraflara Aynen İletilir; Firma Adı Yazmayınız)</label><input required id="ts-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} /></>}
      <button className="btn2 kucuk birincil" disabled={uz && (!f.ekGun || !f.gerekce.trim())} onClick={kaydet}>Değerlendirmeyi Kaydet</button></>}</Blok>;
}

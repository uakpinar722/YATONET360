import { Blok } from './SiradakiAdim';
import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { eur } from './bicim';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { STablo, durumRenk } from './SiraliTablo';

type K = { sira_no: number; aciklama: string; tutar_eur: string };
type T = { kimlik: string; teklif_no: string; sigorta_odenecek_eur: string | null; odeme_farki_eur: string | null; odeme_farki_durum: string | null; onayli: number; kalemler: K[] };

/** YG-891, SGF-1: sigortanın bildirdiği ödeme tutarı ve fark kararı (iç ekran). */
export function SigortaFark({ dosya }: { dosya: string }) {
  const [v, setV] = useState<{ yetkili: boolean; teklifler: T[] } | null>(null); const [tut, setTut] = useState<Record<string, string>>({}); const [sec, setSec] = useState<Record<string, Record<number, string>>>({}); const [ne, setNe] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/dosya/${dosya}/sigorta-fark`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v?.yetkili || !v.teklifler.length) return null; // BLM-Ö1 (CEO 02.01.2027, karar 122): veri yokken bu koşullu bölüm "Tüm Bölümleri Göster"de boş kutu olarak gösterilmez
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(hataIletisi(e)));
  const karar = (t: T) => { const s = sec[t.kimlik] ?? {}; const al = (d: string) => Object.entries(s).filter(([, x]) => x === d).map(([k]) => Number(k)); is(istek(`/teklif/${t.kimlik}/odeme-farki`, { neden: ne[t.kimlik] ?? 'Diğer', kapsamdan: al('k'), ayri: al('a') }), 'Fark kararı kaydedildi.'); };
  return <Blok baslik="Sigorta Ödeme Tutarı" sade><SonucSatiri m={m} />
    {v.teklifler.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Teklif No</th><th className="tutar">Onaylı (KDV Hariç)</th><th className="tutar">Bildirilen</th><th className="tutar">Fark</th><th className="sut-dar">Fark Durumu</th><th>İşlem</th></tr></thead>
    <tbody>{v.teklifler.map((t) => <tr key={t.kimlik}><td data-ad="Teklif No"><b>{t.teklif_no}</b></td><td data-ad="Onaylı (KDV Hariç)" className="tutar">{eur(t.onayli)}</td><td data-ad="Bildirilen" className="tutar">{t.sigorta_odenecek_eur !== null ? eur(t.sigorta_odenecek_eur) : '—'}</td><td data-ad="Fark" className="tutar">{t.odeme_farki_durum ? eur(t.odeme_farki_eur ?? 0) : '—'}</td><td data-ad="Fark Durumu" className="sut-dar">{t.odeme_farki_durum ? <em className={`rozet ${durumRenk(t.odeme_farki_durum)}`}>{t.odeme_farki_durum}</em> : '—'}</td><td data-ad="İşlem">
      {t.sigorta_odenecek_eur === null && <div className="tam"><label htmlFor={`sf-${t.kimlik}`}>Sigortanın Bildirdiği Ödeme Tutarı (KDV Hariç)</label><input required id={`sf-${t.kimlik}`} inputMode="decimal" value={tut[t.kimlik] ?? ''} onChange={(e) => setTut({ ...tut, [t.kimlik]: e.target.value })} /><button className="btn2 kucuk birincil" disabled={!tut[t.kimlik]} onClick={() => is(istek(`/teklif/${t.kimlik}/sigorta-odenecek`, { tutar: Number(String(tut[t.kimlik]).replace(/\./g, '').replace(',', '.')) }), 'Tutar kaydedildi.')}>Kaydet</button></div>}
      {t.odeme_farki_durum === 'Açık' && <div className="tam">
        <label htmlFor={`sn-${t.kimlik}`}>Fark Nedeni</label><select id={`sn-${t.kimlik}`} value={ne[t.kimlik] ?? 'Diğer'} onChange={(e) => setNe({ ...ne, [t.kimlik]: e.target.value })}><option>Diğer</option><option>Muafiyet</option></select>
        {(ne[t.kimlik] ?? 'Diğer') === 'Diğer' && t.kalemler.map((k) => <div key={k.sira_no}><label htmlFor={`sk-${t.kimlik}-${k.sira_no}`}>{k.sira_no}. {k.aciklama} · {eur(k.tutar_eur)}</label><select id={`sk-${t.kimlik}-${k.sira_no}`} value={sec[t.kimlik]?.[k.sira_no] ?? ''} onChange={(e) => setSec({ ...sec, [t.kimlik]: { ...sec[t.kimlik], [k.sira_no]: e.target.value } })}><option value="">Kalsın</option><option value="k">Kapsamdan Çıkar</option><option value="a">Yat Sahibine Ayrı Teklif</option></select></div>)}
        <button className="btn2 kucuk birincil" onClick={() => karar(t)}>Fark Kararını Kaydet</button></div>}</td></tr>)}</tbody></STablo></div>}</Blok>;
}

import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';

type M = { tr: string; en_oneri: string | null; hukuki: boolean; en_onayli: string | null; onay_zamani: string | null; bekliyor: boolean };
type V = { hazirlar: boolean; onaylar: boolean; ceo: boolean; metinler: M[] };

/** YG-1390, YG-1391: arayüz metni çeviri kütüphanesi; öneri Sistem Yöneticisi / Bilgi İşlem Müdürü; hukuki metnin İngilizcesi CEO onayıyla, diğerleri doğrudan kullanılır (V-1308). */
export function ArayuzMetni() {
  const [v, setV] = useState<V | null>(null); const [m, setM] = useState(''); const [ara, setAra] = useState(''); const [sec, setSec] = useState<string[]>([]);
  const [f, setF] = useState({ tr: '', en: '', hukuki: false }); const [bekleyen, setBekleyen] = useState(false); const [terim, setTerim] = useState<{ kaynak: string; kod: string; bulgu: string }[] | null>(null);
  const yk = () => istek<V>('/arayuz-metni/yonetim').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const onaylayabilir = (x: M) => x.bekliyor && (x.hukuki ? v.ceo : v.onaylar); const hukukiBekleyen = v.metinler.filter((x) => x.bekliyor && x.hukuki).map((x) => x.tr);
  const onayla = (l: string[]) => void istek<{ onaylanan: number; uyari?: string }>('/arayuz-metni/onay', { metinler: l }).then((r) => { setM(`${r.onaylanan} metin onaylandı.${r.uyari ? ` ${r.uyari}` : ''}`); setSec([]); return yk(); }).catch((e) => setM(e.message));
  const tum = v.metinler.filter((x) => (!bekleyen || !x.en_oneri) && (!ara.trim() || `${x.tr} ${x.en_oneri ?? ''}`.toLocaleLowerCase('tr').includes(ara.toLocaleLowerCase('tr')))); const l = tum.slice(0, 300);
  return <div data-cevirme>
    <Bolum b="Arayüz Metinleri (İngilizce)" />
    <div className="not">Hukuki işaretli olmayan metnin İngilizcesi kaydedildiği anda kullanılır. Hukuki işaretli metnin İngilizcesi CEO onaylayana kadar ekranda Türkçe metin gösterilir.</div>
    {m && <div className="not" role="status">{m}</div>}
    <label htmlFor="am-ara">Ara</label><input id="am-ara" value={ara} onChange={(e) => setAra(e.target.value)} />
    <div className="not">{v.metinler.filter((x) => x.bekliyor).length} metin onay bekliyor · {v.metinler.filter((x) => x.en_onayli).length} metin onaylı · {v.metinler.filter((x) => !x.en_oneri).length} metnin İngilizcesi yazılmadı{tum.length > l.length ? ` · ilk ${l.length} / ${tum.length} gösteriliyor` : ''}</div>
    <label className="kutu"><input type="checkbox" checked={bekleyen} onChange={(e) => setBekleyen(e.target.checked)} /><span>Yalnız İngilizcesi yazılmamış metinler</span></label>
    <details onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !terim) void istek<{ bulgular: NonNullable<typeof terim> }>('/arayuz-metni/terim-denetimi').then((r) => setTerim(r.bulgular)).catch(() => setTerim([])); }}><summary>Terim Denetimi (Yacht Owner / Authorised Representative)</summary><Talimat b="Terim Denetimi (Yacht Owner / Authorised Representative)" />
      {terim === null ? <div className="not">Yükleniyor.</div> : terim.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Kaynak</th><th className="sut-dar">Kod</th><th>Bulgu</th></tr></thead>
        <tbody>{terim.map((x, i) => <tr key={i}><td data-ad="Kaynak"><b>{x.kaynak}</b></td><td data-ad="Kod" className="sut-dar">{x.kod}</td><td data-ad="Bulgu">{x.bulgu}</td></tr>)}</tbody></STablo></div> : <div className="not">Terim bulgusu bulunmamaktadır.<div className="ilk-adim">Yeni öneriler kaydedilirken de denetlenir.</div></div>}</details>
    {v.ceo && hukukiBekleyen.length > 0 && <div className="dugmeler"><button className="btn evet" onClick={() => onayla(hukukiBekleyen)}>Bekleyen Hukuki Metinlerin Tümünü Onayla ({hukukiBekleyen.length})</button></div>}
    {(v.onaylar || v.ceo) && <div className="dugmeler"><button className="btn2 kucuk" onClick={() => setSec(l.filter(onaylayabilir).map((x) => x.tr))}>Onaylayabileceklerimin Tümünü Seç</button>
      <button className="btn evet kucuk" disabled={!sec.length} onClick={() => onayla(sec)}>Seçilenleri Onayla ({sec.length})</button></div>}
    <div className="tablo"><STablo><thead><tr><th></th><th>Türkçe</th><th>İngilizce Öneri</th><th>Onaylı İngilizce</th><th>Onay</th></tr></thead><tbody>
      {l.map((x) => <tr key={x.tr}><td>{onaylayabilir(x) && <input type="checkbox" aria-label={`${x.tr} seç`} checked={sec.includes(x.tr)} onChange={(e) => setSec(e.target.checked ? [...sec, x.tr] : sec.filter((y) => y !== x.tr))} />}</td>
        <td>{x.tr}</td><td>{x.en_oneri ?? '—'}</td><td>{x.en_onayli ?? '—'}</td><td>{x.hukuki ? 'CEO (hukuki)' : 'Doğrudan'}{x.bekliyor ? ' · Bekliyor' : ''}</td></tr>)}
    </tbody></STablo></div>
    {v.hazirlar && <details><summary>Metin Öner</summary><Talimat b="Metin Öner" />
      <label htmlFor="am-tr">Türkçe Metin (Ekrandaki Gibi)</label><input id="am-tr" value={f.tr} onChange={(e) => setF({ ...f, tr: e.target.value })} />
      <label htmlFor="am-en">İngilizce Karşılık</label><input id="am-en" value={f.en} onChange={(e) => setF({ ...f, en: e.target.value })} />
      <label className="kutu"><input type="checkbox" checked={f.hukuki} onChange={(e) => setF({ ...f, hukuki: e.target.checked })} /><span>Hukuki metin (İngilizcesi CEO onayıyla kullanılır)</span></label>
      <button className="btn2 kucuk" disabled={!f.tr.trim() || !f.en.trim()} onClick={() => void istek('/arayuz-metni/oneri', f).then((r) => { setM((r as { kullanimda?: boolean }).kullanimda ? 'Öneri kaydedildi ve kullanıma alındı.' : 'Öneri kaydedildi; CEO onayı bekliyor.'); setF({ tr: '', en: '', hukuki: false }); return yk(); }).catch((e) => setM(e.message))}>Öneriyi Kaydet</button>
    </details>}
  </div>;
}

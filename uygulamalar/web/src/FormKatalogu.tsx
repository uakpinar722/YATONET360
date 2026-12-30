import { OnayaGonder } from './Dugme';
import { STablo } from './SiraliTablo';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { GenelForm } from './GenelForm';
import { Talimat } from './BolumAciklama';

type K = { kod: string; ad: string; sinif: string; bicim: string; dolduran: string | null; onaylayan: string | null; goren: string | null; kanal: string | null; sistem_karsiligi: string | null; yerine: string | null; surum: number; yururluk_tarihi: string | null; durum: string; iptal_gerekcesi: string | null };
type A = { kod: string; ad: string; dolduran: string | null; onaylayan: string | null; alanlar: { alan: string; tur: string; bicim: string; zorunlu: string; liste: string }[] };
const BOS = { kod: '', ad: '', sinif: 'İç', bicim: 'Ekran adımı', dolduran: '', onaylayan: '', goren: '' };
/** YG-601, YG-632, YG-633: Ek II belge kataloğu (FR-RAP-002'nin yerini alan sistem tablosu). */
export function FormKatalogu() {
  const [v, setV] = useState<{ yonetir: boolean; degisiklikTalebi?: boolean; kalemler: K[] } | null>(null); const [ara, setAra] = useState(''); const [a, setA] = useState<A | null>(null);
  const [f, setF] = useState(BOS); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState(''); const [yon, setYon] = useState<string | null>(null);
  const yk = () => void istek<NonNullable<typeof v>>(`/form-katalogu?ara=${encodeURIComponent(ara)}`).then(setV).catch(() => setV(null));
  useEffect(() => { const t = setTimeout(yk, 250); return () => clearTimeout(t); }, [ara]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return null;
  const is = (p: Promise<unknown>, s: string) => void p.then(() => { setM(s); setG({}); yk(); }).catch((e) => setM(e.message));
  const say = (d: string) => v.kalemler.filter((x) => x.durum === d).length;
  const bagsiz = v.kalemler.filter((x) => x.durum !== 'İptal' && !x.sistem_karsiligi).length;
  return <details><summary><span className="oz-bas">Belge Kataloğu</span><span className="oz-ek">{say('Yürürlükte')} yürürlükte · {say('Taslak')} taslak · {say('İptal')} iptal{bagsiz ? ` · ${bagsiz} sistem karşılığı bekliyor` : ''}</span></summary><Talimat b="Belge Kataloğu (Ek II)" />
    {m && <div className="not" role="status">{m}</div>}
    
    <label htmlFor="fk-ara">Kod veya Ad Ara</label><input id="fk-ara" value={ara} onChange={(e) => setAra(e.target.value)} />
    {/* FK-1 (CEO 24.12.2026): katalog sade kart satırları; sistem adı ve kod dosyası gösterilmez; yönetim alanları yalnız Yönet ile açılır. */}
    <div className="fk-liste">{v.kalemler.map((x) => <div className={`fk-oge ${x.durum === 'Yürürlükte' ? 'yururlukte' : x.durum === 'İptal' ? 'iptal' : 'taslak'}`} key={x.kod}>
      <div className="fk-ust"><div className="fk-ad"><span className="fk-kod">{x.kod}</span><b>{x.ad}</b></div>
        <div className="fk-dugmeler"><button className="btn2 kucuk birincil" onClick={() => void (a?.kod === x.kod ? setA(null) : istek<A>(`/form-katalogu/${x.kod}/alanlar`).then(setA).catch((e) => setM(e.message)))}>{a?.kod === x.kod ? 'Alanları Gizle' : 'Alanlar'}</button>{x.durum !== 'İptal' && <a className="btn2 kucuk git" href={`/api/form-katalogu/${x.kod}/bos.pdf`} target="_blank" rel="noreferrer">Boş Şablon</a>}
          {(v.yonetir || v.degisiklikTalebi) && x.durum !== 'İptal' && <button className="btn2 kucuk" onClick={() => setYon(yon === x.kod ? null : x.kod)}>{yon === x.kod ? 'Kapat' : 'Yönet'}</button>}</div></div>
      <div className="fk-bilgi"><em className={`rozet ${x.durum === 'Yürürlükte' ? 'yesil' : x.durum === 'İptal' ? 'gri' : 'sari'}`}>{x.durum}</em><span className="fk-cip">{x.sinif}</span><span className="fk-cip">{x.bicim}</span><span className="fk-cip">Sürüm {x.surum}</span>{x.yerine && <span className="fk-cip">{x.durum === 'İptal' ? 'Yerine' : 'Önceki'}: {x.yerine}</span>}{x.durum !== 'İptal' && !x.sistem_karsiligi && <em className="rozet sari">Ekrana Bağlanmadı</em>}
        <span className="fk-kim">Dolduran: <b>{x.dolduran ?? '—'}</b> · Onaylayan: <b>{x.onaylayan ?? '—'}</b></span></div>
      {yon === x.kod && <div className="fk-yonet">
        {v.yonetir && <><label htmlFor={`fk-g-${x.kod}`}>Gerekçe</label><input id={`fk-g-${x.kod}`} value={g[x.kod] ?? ''} onChange={(e) => setG({ ...g, [x.kod]: e.target.value })} />
          <div className="dugmeler orta">{x.durum === 'Taslak' && <button className="btn2 kucuk evet" onClick={() => is(istek(`/form-katalogu/${x.kod}/durum`, { durum: 'Yürürlükte' }), 'Yürürlüğe alındı.')}>Yürürlüğe Al</button>}
          {x.durum === 'Yürürlükte' && <button className="btn2 kucuk birincil cerceve" onClick={() => is(istek(`/form-katalogu/${x.kod}/durum`, { durum: 'Yeni Sürüm', gerekce: g[x.kod] }), 'Yeni sürüm taslak olarak açıldı.')}>Yeni Sürüm</button>}
          <button className="btn2 kucuk hayir cerceve" onClick={() => is(istek(`/form-katalogu/${x.kod}/durum`, { durum: 'İptal', gerekce: g[x.kod] }), 'İptal edildi; kod yeniden verilmez.')}>İptal Et</button></div></>}
        {v.degisiklikTalebi && x.durum === 'Yürürlükte' && <>{/* YG-1691: Ek II Değişiklik Talebi */}<label htmlFor={`fk-d-${x.kod}`}>Değişiklik</label><input id={`fk-d-${x.kod}`} value={g[`d${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`d${x.kod}`]: e.target.value })} /><label htmlFor={`fk-dg-${x.kod}`}>Gerekçe</label><input id={`fk-dg-${x.kod}`} value={g[`dg${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`dg${x.kod}`]: e.target.value })} />
          <div className="dugmeler orta"><OnayaGonder rol="Hukuk, Risk ve Uyum Direktörü" className="btn2 kucuk" disabled={!g[`d${x.kod}`]?.trim() || !g[`dg${x.kod}`]?.trim()} onClick={() => is(istek(`/form-katalogu/${x.kod}/degisiklik-talebi`, { degisiklik: g[`d${x.kod}`], gerekce: g[`dg${x.kod}`] }), 'Belge değişiklik talebi Hukuk, Risk ve Uyum Direktörü onayına gönderildi.')}>Belge Değişiklik Talebi · Onaya Gönder</OnayaGonder></div></>}</div>}
      {a?.kod === x.kod && <div className="fk-alanlar">{a.alanlar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Alan</th><th className="sut-dar">Tür</th><th className="sut-dar">Biçim</th><th className="sut-dar">Zorunlu</th><th>Liste</th></tr></thead>
        <tbody>{a.alanlar.map((l) => <tr key={l.alan}><td data-ad="Alan"><b>{l.alan}</b></td><td data-ad="Tür" className="sut-dar">{l.tur}</td><td data-ad="Biçim" className="sut-dar">{l.bicim || '—'}</td><td data-ad="Zorunlu" className="sut-dar">{l.zorunlu}</td><td data-ad="Liste">{l.liste || '—'}</td></tr>)}</tbody></STablo></div> : <div className="not">Alan sözlüğünde bu araca bağlı alan yok.</div>}</div>}</div>)}</div>
    <GenelForm />
    {v.yonetir && <div className="izgara"><b>Yeni Araç (taslak doğar)</b>
      {(['kod', 'ad', 'dolduran', 'onaylayan', 'goren'] as const).map((k) => <div key={k}><label htmlFor={`fk-y-${k}`}>{{ kod: 'Kod', ad: 'Ad', dolduran: 'Dolduran', onaylayan: 'Onaylayan', goren: 'Gören' }[k]}</label><input id={`fk-y-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>)}
      <div><label htmlFor="fk-y-sinif">Sınıf</label><select id="fk-y-sinif" value={f.sinif} onChange={(e) => setF({ ...f, sinif: e.target.value })}>{['İç', 'Dışa', 'Firmaya', 'Firmadan'].map((s) => <option key={s}>{s}</option>)}</select></div>
      <div><label htmlFor="fk-y-bicim">Biçim</label><select id="fk-y-bicim" value={f.bicim} onChange={(e) => setF({ ...f, bicim: e.target.value })}>{['Ekran adımı', 'A4 belge', 'Bildirim', 'Yüklenen belge'].map((s) => <option key={s}>{s}</option>)}</select></div>
      <button className="btn kucuk" onClick={() => is(istek('/form-katalogu', f).then(() => setF(BOS)), 'Taslak araç eklendi.')}>Ekle</button></div>}</details>;
}

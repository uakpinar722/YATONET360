import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type K = { kimlik: string; grup: string; no: string; ad: string; il: string | null };
type V = { firmalar: K[]; noktalar: K[] };

/** ANV-1: aktarılan ana verideki olası mükerrer kayıtlar için Sicil kararı. */
export function AnaVeriMukerrer() {
  const [v, setV] = useState<V | null>(null); const [ana, setAna] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/ana-veri/mukerrer').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v || (!v.firmalar.length && !v.noktalar.length)) return null;
  const karar = (tur: string, x: K, k: string) => void istek('/ana-veri/mukerrer', { tur, kimlik: x.kimlik, karar: k, ana: k === 'Birleştirildi' ? ana[x.kimlik] : undefined }).then(() => { setM('Karar kaydedildi.'); return yk(); }).catch((e) => setM(e.message));
  const liste = (tur: string, l: K[]) => l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Grup</th><th className="sut-dar">No</th><th>Ad</th><th className="sut-dar">İl</th><th>Karar</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Grup" className="sut-dar"><em className="rozet lac">{x.grup}</em></td><td data-ad="No" className="sut-dar">{x.no}</td><td data-ad="Ad"><b>{x.ad}</b></td><td data-ad="İl" className="sut-dar">{x.il || '—'}</td><td data-ad="Karar">
    <label htmlFor={`am-${x.kimlik}`}>Ana Kayıt</label><select required id={`am-${x.kimlik}`} value={ana[x.kimlik] ?? ''} onChange={(e) => setAna({ ...ana, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{l.filter((y) => y.grup === x.grup && y.kimlik !== x.kimlik).map((y) => <option key={y.kimlik} value={y.kimlik}>{y.ad}</option>)}</select>
    <button className="btn2 kucuk birincil" onClick={() => karar(tur, x, 'Ayrı Kayıt')}>Ayrı Kayıt</button><button className="btn2 kucuk birincil" disabled={!ana[x.kimlik]} onClick={() => karar(tur, x, 'Birleştirildi')}>Birleştir</button></td></tr>)}</tbody></STablo></div>;
  return <><Bolum b="Ana Veri Mükerrer Kararları" />{m && <div className="not" role="status">{m}</div>}{liste('firma', v.firmalar)}{liste('nokta', v.noktalar)}</>;
}

/** YG-1288: ilk yüklemenin kaynak sütun → hedef alan eşlemesi (Sicil yetkililerine). */
export function AnaVeriEslemesi() {
  const [l, setL] = useState<{ kaynak: string; sutun: string; hedef: string | null; not?: string }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/ana-veri/alan-eslemesi').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  return <details><summary>İlk Yükleme Alan Eşlemesi ({l.length})</summary><Talimat b="İlk Yükleme Alan Eşlemesi" /><div className="ozet">{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kaynak</th><th>Sütun</th><th>Hedef</th><th>Not</th></tr></thead>
    <tbody>{l.map((x) => <tr key={`${x.kaynak}-${x.sutun}`}><td data-ad="Kaynak"><b>{x.kaynak}</b></td><td data-ad="Sütun">{x.sutun}</td><td data-ad="Hedef">{x.hedef ?? 'Kayda yazılmaz'}</td><td data-ad="Not">{x.not || '—'}</td></tr>)}</tbody></STablo></div>}</div></details>;
}

type Aday = { kimlik: string; etiket: string };
type Gecmis = { kimlik: string; tur: string; durum: string; gerekce: string; zaman: string; ana: string; eski: string; tasinan_sayisi: number | null };

/** YG-1244: mükerrer yat, taraf, ekipman, sözleşme ve belge kayıtlarının birleştirilmesi; ana kaydı türün veri sahibi seçer, çelişen alanlar önce gösterilir, geri alınabilir. */
export function KayitBirlestirme() {
  const [gecmis, setGecmis] = useState<Gecmis[] | null>(null); const [turler, setTurler] = useState<{ tur: string; ad: string }[]>([]); const [tur, setTur] = useState(''); const [m, setM] = useState('');
  const [q, setQ] = useState({ ana: '', eski: '' }); const [l, setL] = useState<{ ana: Aday[]; eski: Aday[] }>({ ana: [], eski: [] }); const [sec, setSec] = useState({ ana: '', eski: '' });
  const [on, setOn] = useState<{ celisenAlanlar: { alan: string; ana: unknown; eski: unknown }[] } | null>(null); const [gerekce, setGerekce] = useState('');
  const yk = () => istek<Gecmis[]>('/birlestirme').then(setGecmis).catch(() => setGecmis(null));
  useEffect(() => { void istek<{ tur: string; ad: string }[]>('/birlestirme/turler').then((l) => { setTurler(l); setTur((t) => t || (l[0]?.tur ?? '')); if (l.length) void yk(); }).catch(() => {}); }, []);
  if (!gecmis) return null;
  const ara = (k: 'ana' | 'eski', v: string) => { setQ({ ...q, [k]: v }); setOn(null); if (v.trim().length >= 2) void istek<Aday[]>(`/birlestirme/ara?tur=${tur}&q=${encodeURIComponent(v)}`).then((x) => setL((o) => ({ ...o, [k]: x }))).catch(() => {}); };
  const hata = (e: Error) => setM(e.message);
  return <><Bolum b="Mükerrer Kayıt Birleştirme" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="kb-t">Kayıt Türü</label><select id="kb-t" value={tur} onChange={(e) => { setTur(e.target.value); setSec({ ana: '', eski: '' }); setL({ ana: [], eski: [] }); setOn(null); }}>{turler.map((x) => <option key={x.tur} value={x.tur}>{x.ad}</option>)}</select>
    {(['ana', 'eski'] as const).map((k) => <div key={k}><label htmlFor={`kb-${k}`}>{k === 'ana' ? 'Ana Kayıt (korunacak)' : 'Mükerrer Kayıt'}</label><input id={`kb-${k}`} value={q[k]} onChange={(e) => ara(k, e.target.value)} />
      <select aria-label={k === 'ana' ? 'Ana Kayıt Seçimi' : 'Mükerrer Kayıt Seçimi'} value={sec[k]} onChange={(e) => { setSec({ ...sec, [k]: e.target.value }); setOn(null); }}><option value="">Seçiniz</option>{l[k].map((x) => <option key={x.kimlik} value={x.kimlik}>{x.etiket}</option>)}</select></div>)}
    <button className="btn2 kucuk" disabled={!sec.ana || !sec.eski || sec.ana === sec.eski} onClick={() => void istek<typeof on>(`/birlestirme/onizleme?tur=${tur}&ana=${sec.ana}&eski=${sec.eski}`).then(setOn).catch(hata)}>Çelişen Alanları Göster</button>
    {on && <>{on.celisenAlanlar.length ? on.celisenAlanlar.map((x) => <div key={x.alan}>{x.alan}: Ana {String(x.ana)} · Mükerrer {String(x.eski)}</div>) : <div>Çelişen alan yoktur.</div>}
      <label htmlFor="kb-g">Gerekçe</label><input required id="kb-g" value={gerekce} onChange={(e) => setGerekce(e.target.value)} />
      <button className="btn2 kucuk birincil" disabled={!gerekce.trim()} onClick={() => void istek('/birlestirme', { tur, ana: sec.ana, eski: sec.eski, gerekce }).then(() => { setM('Kayıtlar birleştirildi; mükerrer kayıt ana kayda yönlendirildi.'); setOn(null); setSec({ ana: '', eski: '' }); setGerekce(''); return yk(); }).catch(hata)}>Birleştir</button></>}
    {gecmis.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th>Mükerrer Kayıt</th><th>Ana Kayıt</th><th className="sut-dar">Durum</th><th className="tutar">Taşınan İlişki</th><th>Gerekçe</th><th className="sut-dar">İşlem</th></tr></thead>
      <tbody>{gecmis.map((x) => <tr key={x.kimlik}><td data-ad="Tür" className="sut-dar"><b>{x.tur === 'yat' ? 'Yat' : 'Taraf'}</b></td><td data-ad="Mükerrer Kayıt">{x.eski}</td><td data-ad="Ana Kayıt">{x.ana}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Taşınan İlişki" className="tutar">{x.tasinan_sayisi ?? 0}</td><td data-ad="Gerekçe">{x.gerekce}</td>
        <td data-ad="İşlem" className="sut-dar">{x.durum === 'Ana Kayda Bağlandı' ? <button className="btn2 kucuk hayir cerceve" onClick={() => { const g = window.prompt('Geri alma gerekçesi'); if (g?.trim()) void istek(`/birlestirme/${x.kimlik}/geri-al`, { gerekce: g }).then(() => { setM('Birleştirme geri alındı.'); return yk(); }).catch(hata); }}>Geri Al</button> : '—'}</td></tr>)}</tbody></STablo></div>}
  </>;
}

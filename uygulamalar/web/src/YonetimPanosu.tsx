import { useEffect, useState } from 'react';
import { istek } from './api';
import { RaporAltbilgisi } from './RaporAltbilgisi';
import { sayiOku } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type C = { kod: string; ad: string; tablo: string; deger: number | null; birim: string; birimAdi: string; hedef: number | null; renk: 'yesil' | 'sari' | 'kirmizi' | null; durum: string; guven: string };
type V = { kapsam: string | string[]; hedefGirer: boolean; gostergeler: { kod: string; ad: string; deger: number; birim: string; birimAdi: string; uyari: boolean }[]; cilt1: C[] };
const RENK = { yesil: '#2e8540', sari: '#c79a00', kirmizi: '#c62828' };
const d = (v: number | null, b: string) => (v === null ? '—' : b === 'EUR' ? `${v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR` : b === '%' ? `%${v.toLocaleString('tr-TR')}` : `${v.toLocaleString('tr-TR')} ${b}`);
/** YG-758, YG-759: yönetim panosu; Cilt I §9 göstergeleri trafik ışığıyla, hedef ve eşik CEO/GMY girişiyle (§9.12). */
export function YonetimPanosu() {
  const [v, setV] = useState<V | null>(null); const [h, setH] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/yonetim-panosu').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const sayi = (x?: string) => (x ? sayiOku(x) : null);
  return <details open><summary><span className="oz-bas">Yönetim Panosu</span><span className="oz-ek">{Array.isArray(v.kapsam) ? v.kapsam.join(', ') : 'Tüm Birimler'}</span></summary><Talimat b="Yönetim Panosu" />{m && <div className="not" role="status">{m}</div>}
    <div className="ozet">{v.gostergeler.map((x) => <div key={x.kod} className={x.uyari ? 'hata' : undefined}>{x.ad}: <b>{d(x.deger, x.birim === 'adet' ? 'adet' : x.birim)}</b> · {x.birimAdi}</div>)}</div>
    <Bolum b="Cilt I §9 Performans Göstergeleri" />
    {v.cilt1.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tablo</th><th>Gösterge</th><th className="tutar">Değer</th><th className="tutar">Hedef</th><th className="sut-dar">Durum</th><th className="sut-dar">Güven</th><th>Birim</th>{v.hedefGirer && <th>Hedef ve Eşik</th>}</tr></thead>
    <tbody>{v.cilt1.map((x) => <tr key={x.kod}><td data-ad="Tablo" className="sut-dar"><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, marginRight: 6, background: x.renk ? RENK[x.renk] : '#b8c2cc' }} />{x.tablo}</td><td data-ad="Gösterge"><b>{x.ad}</b></td><td data-ad="Değer" className="tutar">{d(x.deger, x.birim)}</td><td data-ad="Hedef" className="tutar">{x.hedef !== null ? d(x.hedef, x.birim) : '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.renk ?? 'gri'}`}>{x.durum}</em></td><td data-ad="Güven" className="sut-dar">{x.guven !== 'Yeterli' && x.guven !== 'Veri yok' ? x.guven : '—'}</td><td data-ad="Birim">{x.birimAdi}</td>
      {v.hedefGirer && <td data-ad="Hedef ve Eşik"><div className="tam"><input aria-label={`${x.ad} hedef`} placeholder="Hedef" value={h[`h${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`h${x.kod}`]: e.target.value })} /><input aria-label={`${x.ad} uyarı eşiği`} placeholder="Uyarı" value={h[`u${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`u${x.kod}`]: e.target.value })} /><input aria-label={`${x.ad} kritik eşik`} placeholder="Kritik" value={h[`k${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`k${x.kod}`]: e.target.value })} /><input aria-label={`${x.ad} gerekçe`} placeholder="Gerekçe" value={h[`g${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`g${x.kod}`]: e.target.value })} />
        <button className="btn2 kucuk" onClick={() => void istek('/gosterge/hedef', { kod: x.kod, hedef: sayi(h[`h${x.kod}`]), uyari: sayi(h[`u${x.kod}`]), kritik: sayi(h[`k${x.kod}`]), gerekce: h[`g${x.kod}`] }).then(() => { setM('Hedef kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></div></td>}</tr>)}</tbody></STablo></div>}
    <RaporAltbilgisi donem="Güncel" suzgec={Array.isArray(v.kapsam) ? v.kapsam.join(', ') : 'Tüm Birimler'} veri={v} /></details>;
}

/** YG-536: görev ve onay türüne göre süre, uyarı ve eskalasyon eşiği; tanımsız türde öncelik parametresi geçerlidir. */
export function GorevEsikleri() {
  type E = { tur: string; onay_sure_dk: number | null; uyari_once_dk: number | null; eskalasyon_saat: number | null; gerekce: string };
  const [v, setV] = useState<{ turler: string[]; esikler: E[] } | null>(null); const [m, setM] = useState('');
  const [f, setF] = useState({ tur: '', onay: '', uyari: '', esk: '', gerekce: '' });
  const yk = () => istek<NonNullable<typeof v>>('/gorev-esigi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const s = (x: string) => (x ? Number(x) : null);
  return <details><summary>Görev Türü Eşikleri</summary><Talimat b="Görev Türü Eşikleri" />{m && <div className="not" role="status">{m}</div>}
    <div className="not">Tanımlanmayan türde önceliğe göre süre ve 24 saat eskalasyon geçerlidir.</div>
    {v.esikler.map((x) => <div className="ozet" key={x.tur}>{x.tur} · Onay Süresi: {x.onay_sure_dk ?? '—'} dk · Uyarı: {x.uyari_once_dk ?? '—'} dk önce · Eskalasyon: {x.eskalasyon_saat ?? '—'} saat · {x.gerekce}</div>)}
    <label htmlFor="ge-t">Tür</label><input required id="ge-t" list="ge-turler" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })} /><datalist id="ge-turler">{v.turler.map((x) => <option key={x} value={x} />)}</datalist>
    <div className="yan"><label htmlFor="ge-o">Onay Süresi (Dakika)</label><input id="ge-o" inputMode="numeric" value={f.onay} onChange={(e) => setF({ ...f, onay: e.target.value })} />
    <label htmlFor="ge-u">Uyarı (Süre Dolmadan Kaç Dakika Önce)</label><input id="ge-u" inputMode="numeric" value={f.uyari} onChange={(e) => setF({ ...f, uyari: e.target.value })} />
    <label htmlFor="ge-e">Eskalasyon (Süre Dolduktan Kaç Saat Sonra)</label><input id="ge-e" inputMode="numeric" value={f.esk} onChange={(e) => setF({ ...f, esk: e.target.value })} /></div>
    <label htmlFor="ge-g">Gerekçe</label><input required id="ge-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    <button className="btn2 kucuk" disabled={!f.tur.trim() || !f.gerekce.trim()} onClick={() => void istek('/gorev-esigi', { tur: f.tur, onaySureDk: s(f.onay), uyariOnceDk: s(f.uyari), eskalasyonSaat: s(f.esk), gerekce: f.gerekce }).then(() => { setM('Eşik kaydedildi.'); setF({ tur: '', onay: '', uyari: '', esk: '', gerekce: '' }); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></details>;
}

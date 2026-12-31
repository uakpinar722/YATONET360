import { useEffect, useState, type ReactNode } from 'react';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { basHarfBuyuk } from './Yazim';
import { dugmeRenk } from './dugmeRenk';
import { dosyaEt } from './bicim';

const E = { tr: { b: 'Memnuniyet Anketi', g: 'Genel Memnuniyet', i: 'İletişim', k: 'İş Kalitesi', y: 'Yorum (isteğe bağlı)', d: 'Gönder', t: 'Teşekkür ederiz.' }, en: { b: 'Satisfaction Survey', g: 'Overall Satisfaction', i: 'Communication', k: 'Quality of Work', y: 'Comment (optional)', d: 'Submit', t: 'Thank you.' } };

/** YG-1470: 3 soru (1–5) ve isteğe bağlı yorum; giriş gerektirmez, firma adı yer almaz. */
export function Anket({ belirtec }: { belirtec: string }) {
  const [v, setV] = useState<{ dil: 'tr' | 'en'; yanitlandi: boolean } | null>(null); const [p, setP] = useState<Record<string, number>>({}); const [yorum, setYorum] = useState(''); const [m, setM] = useState(''); const [bitti, setBitti] = useState(false); const [yok, setYok] = useState(false);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/anket/${belirtec}`).then(setV).catch(() => setYok(true)); }, [belirtec]);
  if (yok) return <div className="kart"><div className="not" role="alert">—</div></div>;
  if (!v) return null;
  const e = E[v.dil];
  if (bitti || v.yanitlandi) return <div className="kart"><h1>{e.b}</h1><div className="not" role="status">{e.t}</div></div>;
  const S = (a: string, et: string) => <fieldset key={a}><legend>{et}</legend>{[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name={a} checked={p[a] === n} onChange={() => setP({ ...p, [a]: n })} /> {n}</label>)}</fieldset>;
  return <div className="kart"><h1>{e.b}</h1>{m && <div className="not" role="alert">{m}</div>}
    {S('genel', e.g)}{S('iletisim', e.i)}{S('isKalitesi', e.k)}
    <label htmlFor="an-y">{e.y}</label><textarea id="an-y" rows={3} value={yorum} onChange={(x) => setYorum(x.target.value)} />
    <button className={`btn2 ${dugmeRenk(String(e.d))}`} disabled={Object.keys(p).length < 3} onClick={() => void istek(`/anket/${belirtec}`, { ...p, yorum: yorum || undefined }).then(() => setBitti(true)).catch((x) => setM(x.message))}>{e.d}</button></div>;
}

type G = { kimlik: string; dosya_no: string; yat_adi?: string | null; genel: number; iletisim: number; is_kalitesi: number; yorum: string | null };
/** K-203: 2 veya altı puanda Müşteri ve Paydaş Gelişim Uzmanı arar, sonucu kaydeder. */
export function MemnuniyetGorusme() {
  const [l, setL] = useState<G[] | null>(null); const [s, setS] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<G[]>('/anket-gorusme').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l?.length) return null;
  return <><Bolum b="Memnuniyet Görüşmeleri" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Dosya</th><th className="tutar">Genel</th><th className="tutar">İletişim</th><th className="tutar">İş Kalitesi</th><th>Yorum</th><th>Görüşme</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Genel" className="tutar">{x.genel}</td><td data-ad="İletişim" className="tutar">{x.iletisim}</td><td data-ad="İş Kalitesi" className="tutar">{x.is_kalitesi}</td><td data-ad="Yorum">{x.yorum || '—'}</td><td data-ad="Görüşme"><div className="tam"><label htmlFor={`mg-${x.kimlik}`}>Görüşme Sonucu</label><input required id={`mg-${x.kimlik}`} value={s[x.kimlik] ?? ''} onChange={(e) => setS({ ...s, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk birincil" disabled={!s[x.kimlik]?.trim()} onClick={() => void istek(`/anket-gorusme/${x.kimlik}`, { sonuc: s[x.kimlik] }).then(() => { setM('Görüşme kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></div></td></tr>)}</tbody></STablo></div>}</>;
}

type B = { rol: string; bloklar: { t: 'b' | 'a' | 'm'; m: string }[] };
/** YG-973: Görev Tanımım. */
export function GorevTanimim() {
  const [l, setL] = useState<B[]>([]);
  useEffect(() => { void istek<B[]>('/gorev-tanimim').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  // CEO 14.12.2026: üst bilgiler etiketli kutularda; alt başlık rozette; sorumluluklar sola yaslı, renkli satırlı liste.
  // Tüm rollerde ilk bölüm başlığından önceki "Etiket: değer" satırları (Kademe, Bağlı olduğu, İkiz görev, Bağlı roller, Vekili, kurumsal e-posta) tek kutu ızgarasında toplanır.
  const BILGI = /(Kademe|Bağlı olduğu|İkiz görev|Bağlı roller|Vekili):\s*/g;
  const basHarf = (k: string) => basHarfBuyuk(k);
  const bilgi = (m: string): [string, string][] => {
    if (BILGI.test(m)) { BILGI.lastIndex = 0; const p = m.split(BILGI).filter((x) => x.trim()); const o: [string, string][] = []; for (let i = 0; i + 1 < p.length; i += 2) o.push([p[i]!, p[i + 1]!.trim()]); return o; }
    const i = m.indexOf(':'); return i > 2 && i < 45 ? [[m.slice(0, i), m.slice(i + 1).trim()]] : [['Not', m]];
  };
  const parca = (b: B['bloklar']) => { const o: ReactNode[] = []; let liste: string[] = []; let ust: [string, string][] = []; let bolumGecti = false;
    const kapat = () => { if (liste.length) { o.push(<ul key={`l${o.length}`} className="gt-liste">{liste.map((x, j) => <li key={j}>{x}</li>)}</ul>); liste = []; } };
    const ustKapat = () => { if (ust.length) { o.push(<dl key={`u${o.length}`} className="gt-bilgi">{ust.map(([k, v], j) => <div key={j}><dt>{basHarf(k)}</dt><dd>{v}</dd></div>)}</dl>); ust = []; } };
    for (const x of b) {
      if (x.t === 'a' && !bolumGecti) { ust.push(...bilgi(x.m)); continue; }
      // CEO 15.12.2026: madde madde; birden çok cümle içeren madde cümle cümle ayrı maddeye bölünür.
      if (x.t === 'm') { ustKapat(); liste.push(...x.m.split(/(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜ0-9%(])/u).map((c) => c.trim()).filter(Boolean)); continue; }
      ustKapat(); kapat();
      if (x.t === 'b') { bolumGecti = true; o.push(<Bolum b="Görev Tanımı Bölümü" ad={x.m} key={o.length} />); }
      else o.push(<div key={o.length} className="gt-alt"><em className="rozet lac">{x.m}</em></div>);
    }
    ustKapat(); kapat(); return o; };
  return <>{l.map((r) => <details key={r.rol} className="gorev-tanimi"><summary><span className="oz-bas">Görev Tanımım</span><span className="oz-ek">{r.rol}</span></summary><Talimat b="Görev Tanımım" />{parca(r.bloklar)}</details>)}</>;
}

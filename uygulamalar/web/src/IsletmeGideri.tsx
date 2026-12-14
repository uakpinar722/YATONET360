import { useEffect, useState } from 'react';
import { istek } from './api';
import { sayiOku } from './bicim';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { Talimat } from './BolumAciklama';

const e = (x: number | null) => (x ?? 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** YG-930: YATONET 360 aylık işletme giderleri ve tavan. */
export function IsletmeGideri() {
  const [v, setV] = useState<{ tavan: number; giren: boolean; aylar: { ay: string; toplam: number | null; onayda: number | null }[]; kalemler: { kimlik: string; ay: string; kalem: string; saglayici: string; tutar_eur: number; gerekce: string | null; durum: string }[] } | null>(null);
  const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/yatonet-giderleri').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const al = (k: string, et: string, tip = 'text') => <span key={k}><label htmlFor={`ig-${k}`}>{et}</label><input id={`ig-${k}`} type={tip} value={g[k] ?? ''} onChange={(x) => setG({ ...g, [k]: x.target.value })} /></span>;
  return <details><summary><span className="oz-bas">YATONET 360 İşletme Giderleri</span><span className="oz-ek">Tavan {e(v.tavan)} EUR</span></summary><Talimat b="YATONET 360 İşletme Giderleri" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 14.12.2026: boş bölümde kimin ne gireceği yazılır; aylar ve kalemler tablo */}
    <div className="not">Aylık tavan {e(v.tavan)} EUR. Tavanı aşan gider gerekçesiyle CEO onayına gider. Gideri Bilgi Teknolojileri ve Firma Yönetimi Direktörü veya Bilgi İşlem Müdürü girer.</div>
    {v.aylar.length === 0 && v.kalemler.length === 0 && <Bos m="İşletme gideri kaydı bulunmamaktadır." adim={v.giren ? 'Sunucu, alan adı, SMS ve benzeri aylık YATONET 360 giderlerini aşağıdaki formla giriniz.' : 'Gider girildiğinde aylık toplam ve kalemler burada görünür.'} />}
    {v.aylar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ay</th><th className="tutar">Toplam (EUR)</th><th className="tutar">Onayda (EUR)</th><th className="sut-dar">Tavan</th></tr></thead>
      <tbody>{v.aylar.map((a) => <tr key={a.ay}><td data-ad="Ay"><b>{a.ay}</b></td><td data-ad="Toplam (EUR)" className="tutar">{e(a.toplam)}</td><td data-ad="Onayda (EUR)" className="tutar">{a.onayda ? e(a.onayda) : '—'}</td>
        <td data-ad="Tavan" className="sut-dar">{(a.toplam ?? 0) > v.tavan ? <em className="rozet kirmizi">Aşıldı</em> : <em className="rozet yesil">İçinde</em>}</td></tr>)}</tbody></STablo></div>}
    {v.kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Ay</th><th>Kalem</th><th>Sağlayıcı</th><th className="tutar">Tutar (EUR)</th><th className="sut-dar">Durum</th><th>Gerekçe</th></tr></thead>
      <tbody>{v.kalemler.map((k) => <tr key={k.kimlik}><td data-ad="Ay" className="sut-dar">{k.ay}</td><td data-ad="Kalem"><b>{k.kalem}</b></td><td data-ad="Sağlayıcı">{k.saglayici}</td><td data-ad="Tutar (EUR)" className="tutar">{e(k.tutar_eur)}</td>
        <td data-ad="Durum" className="sut-dar"><em className={`rozet ${k.durum === 'Onayda' ? 'sari' : k.durum === 'Reddedildi' ? 'kirmizi' : 'yesil'}`}>{k.durum}</em></td><td data-ad="Gerekçe">{k.gerekce ?? '—'}</td></tr>)}</tbody></STablo></div>}
    {v.giren && <div className="tam"><div className="yan">{al('ay', 'Ay', 'month')}{al('kalem', 'Kalem')}{al('saglayici', 'Sağlayıcı')}{al('tutar', 'Tutar (EUR)')}</div>{al('gerekce', 'Gerekçe (tavan aşılırsa)')}
      <button className="btn2 kucuk" onClick={() => void istek<{ durum: string }>('/yatonet-gideri', { ay: g.ay, kalem: g.kalem, saglayici: g.saglayici, tutar: sayiOku(g.tutar ?? ''), gerekce: g.gerekce }).then((r) => { setM(r.durum === 'Onayda' ? 'Tavan aşıldı; gider CEO onayına gönderildi.' : 'Gider kaydedildi.'); setG({}); return yk(); }).catch((x) => setM(x.message))}>Kaydet</button></div>}</details>;
}

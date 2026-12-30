import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { sayiOku } from './bicim';
import { STablo, durumRenk } from './SiraliTablo';
import { Bos } from './Bos';
import { Talimat } from './BolumAciklama';

/** CEO 18.12.2026: ay YYYY-AA yerine ay adı ve yılla yazılır. */
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const ayAdi = (a: string) => { const m = /^(\d{4})-(\d{2})$/.exec(a); return m && +m[2]! >= 1 && +m[2]! <= 12 ? `${AYLAR[+m[2]! - 1]} ${m[1]}` : a; };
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
    <Aciklama>{`Aylık tavan ${ay(e(v.tavan))} EUR. Tavanı aşan gider gerekçesiyle CEO onayına gider. Gideri Ticari İşler Direktörü veya Bilgi İşlem Uzmanı girer.`}</Aciklama>
    {v.aylar.length === 0 && v.kalemler.length === 0 && <Bos m="İşletme gideri kaydı bulunmamaktadır." adim={v.giren ? 'Sunucu, alan adı, SMS ve benzeri aylık YATONET 360 giderlerini aşağıdaki formla giriniz.' : 'Gider girildiğinde aylık toplam ve kalemler burada görünür.'} />}
    {v.aylar.length > 0 && <GiderGrafigi aylar={v.aylar} tavan={v.tavan} />}
    {v.aylar.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Ay</th><th className="tutar">Toplam (EUR)</th><th className="tutar">Onayda (EUR)</th><th className="sut-dar">Tavan</th></tr></thead>
      <tbody>{v.aylar.map((a) => <tr key={a.ay}><td data-ad="Ay"><b>{ayAdi(a.ay)}</b></td><td data-ad="Toplam (EUR)" className="tutar">{e(a.toplam)}</td><td data-ad="Onayda (EUR)" className="tutar">{a.onayda ? e(a.onayda) : '—'}</td>
        <td data-ad="Tavan" className="sut-dar">{(a.toplam ?? 0) > v.tavan ? <em className="rozet kirmizi">Aşıldı</em> : <em className="rozet yesil">İçinde</em>}</td></tr>)}</tbody></STablo></div>}
    {v.kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Ay</th><th>Kalem</th><th>Sağlayıcı</th><th className="tutar">Tutar (EUR)</th><th className="sut-dar">Durum</th><th>Gerekçe</th></tr></thead>
      <tbody>{v.kalemler.map((k) => <tr key={k.kimlik}><td data-ad="Ay" className="sut-dar">{ayAdi(k.ay)}</td><td data-ad="Kalem"><b>{k.kalem}</b></td><td data-ad="Sağlayıcı">{k.saglayici}</td><td data-ad="Tutar (EUR)" className="tutar">{e(k.tutar_eur)}</td>
        <td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(k.durum)}`}>{k.durum}</em>{onaydaMi(k.durum) && <OnayBekleyen kimlik={k.kimlik} />}</td><td data-ad="Gerekçe">{k.gerekce ?? '—'}</td></tr>)}</tbody></STablo></div>}
    {v.giren && <div className="tam"><div className="yan">{al('ay', 'Ay', 'month')}{al('kalem', 'Kalem')}{al('saglayici', 'Sağlayıcı')}{al('tutar', 'Tutar (EUR)')}</div>{al('gerekce', 'Gerekçe (tavan aşılırsa)')}
      <button className="btn2 kucuk" onClick={() => void istek<{ durum: string }>('/yatonet-gideri', { ay: g.ay, kalem: g.kalem, saglayici: g.saglayici, tutar: sayiOku(g.tutar ?? ''), gerekce: g.gerekce }).then((r) => { setM(r.durum === 'Onayda' ? 'Tavan aşıldı; gider CEO onayına gönderildi.' : 'Gider kaydedildi.'); setG({}); return yk(); }).catch((x) => setM(x.message))}>Kaydet</button></div>}</details>;
}

/** CEO 18.12.2026: son 12 ayın gideri sütun grafikte; kayıtlı ve onaylanan koyu, onaydaki açık; kesikli çizgi aylık tavan. Tavanı aşan ay kırmızı. */
function GiderGrafigi({ aylar, tavan }: { aylar: { ay: string; toplam: number | null; onayda: number | null }[]; tavan: number }) {
  const l = [...aylar].sort((a, b) => a.ay.localeCompare(b.ay)).slice(-12);
  const tepe = Math.max(tavan, ...l.map((a) => (a.toplam ?? 0) + (a.onayda ?? 0))) * 1.12 || 1;
  const yuz = (x: number) => `${Math.round((x / tepe) * 170)}px`; // çubuk alanı 170 piksel; etiket çubuğun hemen üstünde
  return <div className="gider-grafik" role="img" aria-label="Aylık işletme gideri ve tavan grafiği">
    <div className="gg-alan">
      <div className="gg-tavan" style={{ bottom: yuz(tavan) }}><span>Tavan {e(tavan)}</span></div>
      {l.map((a) => { const t = a.toplam ?? 0; const o = a.onayda ?? 0; const asim = t > tavan;
        return <div key={a.ay} className="gg-sutun" title={`${ayAdi(a.ay)}: ${e(t)} EUR${o ? ` · onayda ${e(o)} EUR` : ''}`}>
          <span className="gg-deger">{e(t + o)}</span>
          <div className="gg-cubuk">{o > 0 && <i className="gg-onayda" style={{ height: yuz(o) }} />}<i className={`gg-toplam${asim ? ' asim' : ''}`} style={{ height: yuz(t) }} /></div>
          <span className="gg-ay">{ayAdi(a.ay).replace(/ (\d{2})(\d{2})$/, ' $2')}</span>
        </div>; })}
    </div>
    <div className="gg-aciklama"><span><i className="gg-toplam" />Kayıtlı ve Onaylanan</span><span><i className="gg-onayda" />Onayda</span><span><i className="gg-toplam asim" />Tavanı Aşan</span><span><i className="gg-tavan-imi" />Aylık Tavan</span></div>
  </div>;
}

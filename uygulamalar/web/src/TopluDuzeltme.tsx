import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { sayiOku, tarihSaat } from './bicim';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { KayitSecici } from './KayitSecici';

type K = { kimlik: string; kapsam: string; veri_kumesi: string; beklenen_kayit: number; gerceklesen_kayit: number | null; durum: string; betik_surumu: string };
const ETKI: [string, string][] = [['rapor', 'Rapor'], ['bildirim', 'Bildirim'], ['onay', 'Onay'], ['fatura', 'Fatura'], ['disSistem', 'Dış Sistem']];
/** YG-1247, YG-1248: toplu veri düzeltme kaydı ve etki uzlaştırması. */
export function TopluDuzeltme() {
  const [v, setV] = useState<{ hazirlar: boolean; kayitlar: K[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/toplu-duzeltme').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  // EKS4-T3 (CEO 20.12.2026): yedek kimliği yazılmaz; Geri Yükleme ekranındaki gibi başarılı yedekler tarih ve türüyle seçilir (Yedekler listesiyle aynı yetki).
  const [yl, setYl] = useState<{ kimlik: string; tur: string; baslangic: string; durum: string }[] | null>(null);
  useEffect(() => { if (v?.hazirlar) void istek<{ yedekler: NonNullable<typeof yl> }>('/yedekler').then((r) => setYl(r.yedekler.filter((x) => x.durum === 'Başarılı'))).catch(() => setYl([])); }, [v?.hazirlar]);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  const al = (k: string, et: string) => <span key={k}><label htmlFor={`td-${k}`}>{et}</label><input id={`td-${k}`} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></span>;
  return <details><summary>Toplu Veri Düzeltme</summary><Talimat b="Toplu Veri Düzeltme" />{m && <div className="not" role="status">{m}</div>}
    {v.kayitlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Veri Kümesi</th><th>Kapsam</th><th className="tutar">Beklenen Kayıt</th><th className="tutar">Gerçekleşen Kayıt</th><th className="sut-dar">Betik Sürümü</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{v.kayitlar.map((x) => <tr key={x.kimlik}><td data-ad="Veri Kümesi"><b>{x.veri_kumesi}</b></td><td data-ad="Kapsam">{x.kapsam}</td><td data-ad="Beklenen Kayıt" className="tutar">{x.beklenen_kayit}</td><td data-ad="Gerçekleşen Kayıt" className="tutar">{x.gerceklesen_kayit ?? '—'}</td><td data-ad="Betik Sürümü" className="sut-dar">{x.betik_surumu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="İşlem">
      {v.hazirlar && x.durum === 'Onaylandı' && <div className="tam">{al(`g${x.kimlik}`, 'Gerçekleşen Kayıt')}{al(`s${x.kimlik}`, 'Sonuç Kontrolü')}{al(`f${x.kimlik}`, 'Fark Açıklaması')}<button className="btn2 kucuk evet" onClick={() => is(istek(`/toplu-duzeltme/${x.kimlik}/uygulandi`, { gerceklesen: sayiOku(g[`g${x.kimlik}`]), sonucKontrol: g[`s${x.kimlik}`], farkAciklamasi: g[`f${x.kimlik}`] }), 'Uygulama kaydedildi.')}>Uygulandı</button></div>}
      {v.hazirlar && x.durum === 'Uygulandı' && <div className="tam">{ETKI.map(([k, et]) => <span key={k}><label htmlFor={`te-${k}-${x.kimlik}`}>{et}</label><select id={`te-${k}-${x.kimlik}`} value={g[`${k}${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`${k}${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option><option>Etkilenmedi</option><option>Uzlaştırıldı</option></select></span>)}<button className="btn2 kucuk" onClick={() => is(istek(`/toplu-duzeltme/${x.kimlik}/kapat`, { etkiler: Object.fromEntries(ETKI.map(([k]) => [k, g[`${k}${x.kimlik}`]])) }), 'Düzeltme kapandı.')}>Kapat</button></div>}</td></tr>)}</tbody></STablo></div>}
    {v.hazirlar && <>{al('veriKumesi', 'Veri Kümesi')}{al('kapsam', 'Kapsam')}{al('gerekce', 'Gerekçe')}{al('ornek', 'Örnek Doğrulama')}<span><label htmlFor="td-yedek">Düzeltme Öncesi Yedek</label><KayitSecici id="td-yedek" deger={g.yedek ?? ''} sec={(x) => setG({ ...g, yedek: x })} secenekler={yl ? yl.slice(0, 30).map((x) => ({ deger: x.kimlik, ad: `${tarihSaat(x.baslangic)} · ${x.tur}` })) : null} bos={{ m: 'Başarılı yedek bulunmamaktadır.', adim: 'Düzeltmeden önce yedek alınmalıdır; Yedek ve İzleme bölümünde yedeğin başarılı tamamlandığını görünce burada seçiniz.' }} /></span>{al('betikSurumu', 'Betik Sürümü')}{al('betikOzeti', 'Betik SHA-256')}{al('beklenen', 'Beklenen Kayıt Sayısı')}
      <OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" onClick={() => is(istek('/toplu-duzeltme', { ...g, beklenen: sayiOku(g.beklenen) }), 'Onaya gönderildi.')}>Onaya Gönder</OnayaGonder></>}</details>;
}

import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bos } from './Bos';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { YerSecimi } from './YerSecimi';
import { sayiOku } from './bicim';

export type RotaSonuc = { hizmet: boolean; km?: number; sureDk?: number; gecisler?: { ad: string; tur: string; ucretTl: number }[]; gecisTl?: number; hata?: string };
const tl = (x: number) => `${x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;

/**
 * SYH-1A (CEO 15.12.2026): seçilen çıkış, ara duraklar ve varış için km ve köprü/tünel/otoyol geçiş ücreti sunucudaki rota hizmetinden hesaplanır.
 * Hizmet tanımlı değilse km elle girilir. Yurt dışı yolculukta hesaplanmaz.
 */
export function useRota(noktalar: string[], kapali = false): RotaSonuc | null {
  const [r, setR] = useState<RotaSonuc | null>(null); const anahtar = noktalar.join('|');
  useEffect(() => {
    const l = noktalar.filter(Boolean);
    if (kapali || l.length < 2) { setR(null); return; }
    const t = setTimeout(() => { void istek<RotaSonuc>('/rota/hesapla', { noktalar: l }).then(setR).catch(() => setR({ hizmet: false })); }, 300);
    return () => clearTimeout(t);
  }, [anahtar, kapali]); // eslint-disable-line react-hooks/exhaustive-deps
  return r;
}

/** Rota özeti: km (otomatik), tahmini süre ve güzergâhtaki geçişler; hizmet yoksa elle giriş notu. */
export function RotaOzeti({ r }: { r: RotaSonuc | null }) {
  if (!r) return null;
  if (!r.hizmet) return <div className="not rota-not">{r.hata ?? 'Rota hizmeti kurulduğunda mesafe ve köprü, tünel, otoyol geçiş ücreti otomatik hesaplanır; şimdilik mesafeyi elle giriniz.'}</div>;
  return <div className="rota-ozet">
    <div><span>Mesafe (Otomatik)</span><b>{r.km?.toLocaleString('tr-TR')} km</b></div>
    {r.sureDk !== undefined && <div><span>Tahmini Sürüş</span><b>{Math.floor(r.sureDk / 60)} sa {r.sureDk % 60} dk</b></div>}
    <div><span>Geçiş Ücreti</span><b>{tl(r.gecisTl ?? 0)}</b>{(r.gecisler ?? []).length > 0 && <small>{r.gecisler!.map((g) => `${g.ad} ${tl(g.ucretTl)}`).join(', ')}</small>}</div>
  </div>;
}

type Tarife = { kimlik: string; ad: string; tur: string; giris_yeri: string; cikis_yeri: string | null; ucret_tl: string; yururluk: string; tarife_kaynagi: string; aktif: boolean };
/** SYH-1A: köprü, tünel ve otoyol geçiş ücreti tarifesi; İdari İşler resmî tarifeden girer ve yılda bir günceller. */
export function GecisUcretleri() {
  const [v, setV] = useState<{ duzenler: boolean; hizmet: boolean; tarife: Tarife[] } | null>(null); const [m, setM] = useState('');
  const bos = { ad: '', tur: 'Köprü', giris: '', cikis: '', ucret: '', yururluk: '', kaynak: '' }; const [f, setF] = useState(bos);
  const yk = () => istek<NonNullable<typeof v>>('/gecis-ucretleri').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const kaydet = () => void istek('/gecis-ucreti', { ad: f.ad, tur: f.tur, girisYeri: f.giris, cikisYeri: f.cikis || undefined, ucretTl: sayiOku(f.ucret), yururluk: f.yururluk, kaynak: f.kaynak }).then(() => { setM('Tarife kaydedildi.'); setF(bos); return yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Köprü, Tünel ve Otoyol Geçiş Ücretleri</span><span className="oz-ek">{v.tarife.filter((x) => x.aktif).length} tarife · Rota hizmeti {v.hizmet ? 'açık' : 'kurulmadı'}</span></summary><Talimat b="Köprü, Tünel ve Otoyol Geçiş Ücretleri" />{m && <div className="not" role="status">{m}</div>}
    {!v.hizmet && <div className="uyari">Rota hizmeti henüz kurulmadı: seyahat ve özel araç formlarında km elle girilir. Hizmet kurulunca bu tarife güzergâha göre kendiliğinden uygulanır.</div>}
    {v.tarife.length === 0 ? <Bos m="Tanımlı geçiş ücreti bulunmamaktadır." adim="Resmî tarifeden (Karayolları Genel Müdürlüğü ve işletmeci tarifeleri) köprü, tünel veya otoyol kesimi ücretini aşağıdaki formla giriniz." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>Geçiş</th><th className="sut-dar">Tür</th><th>Nokta</th><th className="tutar">Ücret (Otomobil)</th><th className="sut-dar">Yürürlük</th><th>Tarife Kaynağı</th><th className="sut-dar">Durum</th>{v.duzenler && <th className="sut-dar" />}</tr></thead>
        <tbody>{v.tarife.map((x) => <tr key={x.kimlik}><td data-ad="Geçiş"><b>{x.ad}</b></td><td data-ad="Tür" className="sut-dar"><em className="rozet lac">{x.tur}</em></td><td data-ad="Nokta">{x.cikis_yeri ? `${x.giris_yeri} – ${x.cikis_yeri}` : x.giris_yeri}</td><td data-ad="Ücret (Otomobil)" className="tutar">{tl(Number(x.ucret_tl))}</td><td data-ad="Yürürlük" className="sut-dar">{x.yururluk.split('-').reverse().join('.')}</td><td data-ad="Tarife Kaynağı">{x.tarife_kaynagi}</td>
          <td data-ad="Durum" className="sut-dar">{x.aktif ? <em className="rozet yesil">Yürürlükte</em> : <em className="rozet gri">Kaldırıldı</em>}</td>{v.duzenler && <td className="sut-dar">{x.aktif && <button className="btn2 kucuk hayir cerceve" onClick={() => void istek(`/gecis-ucreti/${x.kimlik}/kaldir`, {}).then(() => { setM('Tarife kaldırıldı.'); return yk(); }).catch((e) => setM(e.message))}>Kaldır</button>}</td>}</tr>)}</tbody></STablo></div>}
    {v.duzenler && <div className="form-kutu"><div className="fk-baslik">Tarife Ekle</div>
      <div className="form-uc"><div><label htmlFor="gu-a">Geçiş Adı</label><input id="gu-a" placeholder="Örn. Osmangazi Köprüsü, Avrasya Tüneli, Kuzey Marmara Otoyolu" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} /></div>
        <div><label htmlFor="gu-t">Tür</label><select id="gu-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value, cikis: '' })}>{['Köprü', 'Tünel', 'Otoyol Kesimi'].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="gu-u">Ücret (TL, Otomobil)</label><input id="gu-u" inputMode="decimal" value={f.ucret} onChange={(e) => setF({ ...f, ucret: e.target.value })} /></div></div>
      <div className="form-iki"><YerSecimi id="gu-g" et={f.tur === 'Otoyol Kesimi' ? 'Giriş Gişesi Yeri' : 'Geçiş Yeri'} deger={f.giris} sec={(x) => setF({ ...f, giris: x })} />{f.tur === 'Otoyol Kesimi' && <YerSecimi id="gu-c" et="Çıkış Gişesi Yeri" deger={f.cikis} sec={(x) => setF({ ...f, cikis: x })} />}</div>
      <div className="form-iki"><div><label htmlFor="gu-y">Yürürlük Tarihi</label><input id="gu-y" type="date" value={f.yururluk} onChange={(e) => setF({ ...f, yururluk: e.target.value })} /></div><div><label htmlFor="gu-k">Tarife Kaynağı</label><input id="gu-k" placeholder="Yayımlayan kurum ve tarife tarihi" value={f.kaynak} onChange={(e) => setF({ ...f, kaynak: e.target.value })} /></div></div>
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!f.ad.trim() || !f.giris || (f.tur === 'Otoyol Kesimi' && !f.cikis) || !f.ucret || !f.yururluk || !f.kaynak.trim()} onClick={kaydet}>Tarifeyi Kaydet</button></div></div>}
  </details>;
}

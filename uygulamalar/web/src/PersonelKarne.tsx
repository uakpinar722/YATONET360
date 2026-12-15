import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';

type S = { kimlik: string; gosterge: string; hedef: string; agirlik: string | number; deger: string | number | null; puan: string | number | null; kapsam: string | null; olcek?: number | null };
type K = { rol: string; donem: string; durum: string; kendisi: boolean; ikYetkili: boolean; satirlar: S[]; sistem: number | null; yonetici: number | null; nihai: number | null; itiraz: { durum: string; konu: string; karar_gerekce: string | null }[]; haftalik: { pay: number; payda: number }; degerlendirmeler: { tur: string; donem: string; gorusme_tarihi: string; notlar: string; egitim_ihtiyaci: string | null }[] };
type I = { kimlik: string; konu: string; donem: string; nihai_puan: string | null; ad_soyad: string };
const buAy = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 7);
const p = (x: unknown) => (x === null || x === undefined ? 'Ölçüm Yok' : Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 2 }));

/** YG-960–968: kişisel karne, yönetici puanı, itiraz ve dönem kapanışı. Karne tek başına disiplin gerekçesi olmaz. */
export function PersonelKarne() {
  const [donem, setDonem] = useState(buAy()); const [kisi, setKisi] = useState(''); const [k, setK] = useState<K | null>(null); const [bagli, setBagli] = useState<{ kimlik: string; ad_soyad: string }[]>([]); const [bek, setBek] = useState<I[]>([]);
  const [konu, setKonu] = useState(''); const [yp, setYp] = useState({ puan: '', gerekce: '' }); const [ger, setGer] = useState<Record<string, string>>({}); const [dg, setDg] = useState({ tur: 'Üç Aylık', donem: '', gorusmeTarihi: '', notlar: '', egitim: '' }); const [m, setM] = useState('');
  const yk = () => istek<K>(`/personel-karne?donem=${donem}${kisi ? `&kullanici=${kisi}` : ''}`).then(setK).catch(() => setK(null));
  useEffect(() => { void yk(); }, [donem, kisi]);
  useEffect(() => { void istek<typeof bagli>('/personel-karne/bagli').then(setBagli).catch(() => setBagli([])); void istek<I[]>('/personel-karne/itiraz-bekleyen').then(setBek).catch(() => setBek([])); }, []);
  const is = (x: Promise<unknown>, t: string) => void x.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  if (!k && !bek.length && !bagli.length) return null;
  return <><Bolum b="Karnem" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="pk-d">Dönem</label><input id="pk-d" type="month" value={donem} onChange={(e) => setDonem(e.target.value)} />
    {bagli.length > 0 && <><label htmlFor="pk-k">Personel</label><select id="pk-k" value={kisi} onChange={(e) => setKisi(e.target.value)}><option value="">Kendi Karnem</option>{bagli.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select></>}
    {k && <><div className="ozet"><div>{k.rol} · {k.durum}</div><div>Sistem Puanı: {p(k.sistem)} · Yönetici Puanı: {k.yonetici === null ? 'Girilmedi' : p(k.yonetici)} · Karne Puanı: {p(k.nihai)}</div>
      {k.satirlar.map((x) => <div key={x.kimlik}>{x.gosterge} · Ağırlık %{p(x.agirlik)} · Hedef: {x.hedef} · {x.deger === null ? 'Ölçüm Yok' : `${x.olcek ? `${p(x.deger)} / ${x.olcek}` : `%${p(x.deger)}`} · Puan ${p(x.puan)}`}{x.kapsam ? ` · ${x.kapsam}` : ''}</div>)}
      <div>Bu Hafta Süre Uyumu: {k.haftalik.payda ? `${k.haftalik.pay} / ${k.haftalik.payda}` : 'Vadesi gelen görev yok'}</div>
      {k.degerlendirmeler.map((x, n) => <div key={`d${n}`}>{x.tur} · {x.donem} · {x.gorusme_tarihi.split('-').reverse().join('.')} · {x.notlar}{x.egitim_ihtiyaci ? ` · Eğitim ve Gelişim İhtiyacı: ${x.egitim_ihtiyaci}` : ''}</div>)}
      {k.itiraz.map((x, n) => <div key={n}>İtiraz: {x.durum} · {x.konu}{x.karar_gerekce ? ` · ${x.karar_gerekce}` : ''}</div>)}
      <div>Karne bağlamlı bir değerlendirme aracıdır; tek başına disiplin veya cezalandırma gerekçesi olmaz.</div></div>
      {k.kendisi && k.durum === 'Kapalı' && <><label htmlFor="pk-i">İtiraz Konusu</label><input required id="pk-i" value={konu} onChange={(e) => setKonu(e.target.value)} /><button className="btn2 kucuk" disabled={!konu.trim()} onClick={() => is(istek('/personel-karne/itiraz', { donem, konu }).then(() => setKonu('')), 'İtirazınız üst makama iletildi.')}>İtiraz Et</button></>}
      {!k.kendisi && k.durum === 'Açık' && <><label htmlFor="pk-yp">Yönetici Puanı (0–100)</label><input required id="pk-yp" inputMode="numeric" value={yp.puan} onChange={(e) => setYp({ ...yp, puan: e.target.value })} /><label htmlFor="pk-yg">Gerekçe</label><input required id="pk-yg" value={yp.gerekce} onChange={(e) => setYp({ ...yp, gerekce: e.target.value })} /><button className="btn2 kucuk" disabled={!yp.puan || !yp.gerekce.trim()} onClick={() => is(istek('/personel-karne/yonetici-puani', { kullanici: kisi, donem, puan: Number(yp.puan), gerekce: yp.gerekce }).then(() => setYp({ puan: '', gerekce: '' })), 'Yönetici puanı kaydedildi.')}>Kaydet</button></>}
      {!k.kendisi && <><label htmlFor="pk-dt">Değerlendirme</label><select id="pk-dt" value={dg.tur} onChange={(e) => setDg({ ...dg, tur: e.target.value })}><option>Üç Aylık</option><option>Yıllık</option></select><label htmlFor="pk-dd">Dönem ({dg.tur === 'Yıllık' ? '2026' : '2026-Q4'})</label><input required id="pk-dd" value={dg.donem} onChange={(e) => setDg({ ...dg, donem: e.target.value })} /><label htmlFor="pk-dg">Görüşme Tarihi</label><input required id="pk-dg" type="date" value={dg.gorusmeTarihi} onChange={(e) => setDg({ ...dg, gorusmeTarihi: e.target.value })} /><label htmlFor="pk-dn">Notlar</label><input required id="pk-dn" value={dg.notlar} onChange={(e) => setDg({ ...dg, notlar: e.target.value })} />{dg.tur === 'Yıllık' && <><label htmlFor="pk-de">Eğitim ve Gelişim İhtiyacı</label><input id="pk-de" value={dg.egitim} onChange={(e) => setDg({ ...dg, egitim: e.target.value })} /></>}<button className="btn2 kucuk" disabled={!dg.donem || !dg.gorusmeTarihi || !dg.notlar.trim()} onClick={() => is(istek('/personel-karne/degerlendirme', { ...dg, kullanici: kisi }).then(() => setDg({ ...dg, donem: '', notlar: '', egitim: '' })), 'Değerlendirme kaydedildi.')}>Değerlendirmeyi Kaydet</button></>}
      {k.ikYetkili && k.durum === 'Açık' && donem < buAy() && <button className="btn2 kucuk" onClick={() => is(istek('/personel-karne/donem-kapat', { donem }), 'Karne dönemi kapatılır ve kapanış kayda geçer.')}>Dönemi Kapat</button>}</>}
    {bek.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Dönem</th><th>Konu</th><th>Karar</th></tr></thead>
    <tbody>{bek.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Dönem" className="sut-dar">{x.donem}</td><td data-ad="Konu">{x.konu}</td><td data-ad="Karar"><div className="tam"><label htmlFor={`pk-g-${x.kimlik}`}>Gerekçe</label><input required id={`pk-g-${x.kimlik}`} value={ger[x.kimlik] ?? ''} onChange={(e) => setGer({ ...ger, [x.kimlik]: e.target.value })} />{['Kabul', 'Kısmi Kabul', 'Ret'].map((d) => <button key={d} className="btn2 kucuk" disabled={!ger[x.kimlik]?.trim()} onClick={() => void istek(`/personel-karne/itiraz/${x.kimlik}/karar`, { karar: d, gerekce: ger[x.kimlik] }).then(() => { setM('Karne itirazı kararınız gerekçesiyle kayda geçer; sonuç personele bildirilir.'); setBek(bek.filter((z) => z.kimlik !== x.kimlik)); }).catch((e) => setM(e.message))}>{d}</button>)}</div></td></tr>)}</tbody></STablo></div>}</>;
}

/** TN-18, YG-960, YG-961: kayıtlardan henüz ölçülemeyen göstergeler (canlı liste; yeni ölçüm kodlandıkça kısalır). */
export function OlcumKapsami() {
  const [v, setV] = useState<{ toplam: number; olculen: number; olculemeyen: { rol_adi: string; gosterge: string; hesap: string; hedef: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/personel-karne/olcum-kapsami').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  return <details className="blok"><summary><span className="oz-bas">Gösterge Ölçüm Kapsamı</span><span className="oz-ek">{v.olculen} / {v.toplam} ölçülüyor · {v.olculemeyen.length} ölçülemiyor</span></summary><Talimat b="Gösterge Ölçüm Kapsamı" />
    {/* CEO 15.12.2026: kapsam özet kartlarla; ölçülemeyen göstergeler rozetli tabloda */}
    <div className="kpi-satiri">
      <div className="kpi"><div className="kpi-et">Toplam Gösterge</div><div className="kpi-deger">{v.toplam}</div><div className="kpi-alt">Personel karnesindeki tüm göstergeler</div></div>
      <div className={`kpi ${v.olculen === v.toplam ? 'kpi-yesil' : 'kpi-brz'}`}><div className="kpi-et">Ölçülüyor</div><div className="kpi-deger">{v.olculen}</div><div className="kpi-alt">Kapsam %{v.toplam ? Math.floor((v.olculen / v.toplam) * 100) : 0}</div>
        <div className="ok-cubuk"><span style={{ width: `${v.toplam ? (v.olculen / v.toplam) * 100 : 0}%` }} /></div></div>
      <div className={`kpi ${v.olculemeyen.length ? 'kpi-sari' : 'kpi-yesil'}`}><div className="kpi-et">Henüz Ölçülemiyor</div><div className="kpi-deger">{v.olculemeyen.length}</div><div className="kpi-alt">Kayıtlardan hesaplanması kodlanınca listeden düşer</div></div>
    </div>
    {v.olculemeyen.length === 0 ? <Bos m="Ölçülemeyen gösterge bulunmamaktadır." adim="Tüm göstergeler kayıtlardan hesaplanmaktadır; ek işlem gerekmez." />
      : <><div className="alt-baslik">Henüz Ölçülemeyen Göstergeler</div><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rol</th><th>Gösterge</th><th>Hesap Yöntemi</th><th className="sut-dar">Hedef</th></tr></thead>
      <tbody>{v.olculemeyen.map((x) => <tr key={`${x.rol_adi}-${x.gosterge}`}><td data-ad="Rol" className="sut-dar"><em className="rozet lac">{x.rol_adi}</em></td><td data-ad="Gösterge"><b>{x.gosterge}</b></td><td data-ad="Hesap Yöntemi">{x.hesap}</td><td data-ad="Hedef" className="sut-dar ok-hedef"><em className="rozet gri">{x.hedef}</em></td></tr>)}</tbody></STablo></div></>}</details>;
}

import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { Cubuklar } from './Grafik';
import { STablo, durumRenk } from './SiraliTablo';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { dugmeRenk } from './dugmeRenk';

type S = { kimlik: string; gosterge: string; hedef: string; agirlik: string | number; deger: string | number | null; puan: string | number | null; kapsam: string | null; olcek?: number | null };
type K = { rol: string; donem: string; durum: string; kendisi: boolean; ikYetkili: boolean; satirlar: S[]; sistem: number | null; yonetici: number | null; nihai: number | null; itiraz: { durum: string; konu: string; karar_gerekce: string | null }[]; haftalik: { pay: number; payda: number }; degerlendirmeler: { tur: string; donem: string; gorusme_tarihi: string; notlar: string; egitim_ihtiyaci: string | null }[] };
type I = { kimlik: string; konu: string; donem: string; nihai_puan: string | null; ad_soyad: string };
const buAy = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 7);
const p = (x: unknown) => (x === null || x === undefined ? 'Ölçüm Yok' : Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 2 }));

/** YG-960–968: kişisel karne, yönetici puanı, itiraz ve dönem kapanışı. Karne tek başına disiplin gerekçesi olmaz. */
/** CEO 15.12.2026: gösterge adlarında toplantı kodu (TPL-nn) yerine toplantının adı yazılır; kayıt anahtarı değişmez. */
const TPL_AD: Record<string, string> = { 'TPL-01': 'Günlük Saha Koordinasyonu', 'TPL-03': 'Aylık Yönetim', 'TPL-04': 'Üç Aylık Stratejik Gözden Geçirme', 'TPL-05': 'Yıllık Gözden Geçirme', 'TPL-06': 'Kapsam Hazırlık Toplantısı' };
const gostergeAdi = (g: string) => g.replace(/TPL-0\d(?:\/0\d)*/g, (m) => m.split('/').map((k, i) => TPL_AD[i ? `TPL-${k}` : k] ?? k).join(', ')).replace(/^(.)/, (c) => c.toLocaleUpperCase('tr'));
export function PersonelKarne() {
  const [donem, setDonem] = useState(buAy()); const [kisi, setKisi] = useState(''); const [k, setK] = useState<K | null>(null); const [bagli, setBagli] = useState<{ kimlik: string; ad_soyad: string }[]>([]); const [bek, setBek] = useState<I[]>([]);
  const [konu, setKonu] = useState(''); const [yp, setYp] = useState({ puan: '', gerekce: '' }); const [ger, setGer] = useState<Record<string, string>>({}); const [dg, setDg] = useState({ tur: 'Üç Aylık', donem: '', gorusmeTarihi: '', notlar: '', egitim: '' }); const [m, setM] = useState('');
  const yk = () => istek<K>(`/personel-karne?donem=${donem}${kisi ? `&kullanici=${kisi}` : ''}`).then(setK).catch(() => setK(null));
  useEffect(() => { void yk(); }, [donem, kisi]);
  useEffect(() => { void istek<typeof bagli>('/personel-karne/bagli').then(setBagli).catch(() => setBagli([])); void istek<I[]>('/personel-karne/itiraz-bekleyen').then(setBek).catch(() => setBek([])); }, []);
  const is = (x: Promise<unknown>, t: string) => void x.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  if (!k && !bek.length && !bagli.length) return null;
  return <><Bolum b="Karnem" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 15.12.2026: seçim satırı, puan kartları ve halka grafik, göstergeler çubuklu tabloda */}
    <div className={bagli.length > 0 ? 'form-iki' : ''}><div><label htmlFor="pk-d">Dönem</label><input id="pk-d" type="month" value={donem} onChange={(e) => setDonem(e.target.value)} /></div>
    {bagli.length > 0 && <div><label htmlFor="pk-k">Personel</label><select id="pk-k" value={kisi} onChange={(e) => setKisi(e.target.value)}><option value="">Kendi Karnem</option>{bagli.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select></div>}</div>
    {k && <><div className="pk-ust"><b>{k.rol}</b><em className={`rozet ${k.durum === 'Kapalı' ? 'gri' : 'yesil'}`}>Dönem {k.durum}</em></div>
      <div className="pk-ozet">
        <div className="pk-halka">{/* CEO 30.12.2026: karne puanı grafikli: büyük puan (100 üzerinden), ölçekli kalın çubuk, altında sistem–yönetici–nihai karşılaştırma çubukları */}<KarnePuani nihai={k.nihai === null ? null : Number(k.nihai)} sistem={k.sistem === null || k.sistem === undefined ? null : Number(k.sistem)} yonetici={k.yonetici === null || k.yonetici === undefined ? null : Number(k.yonetici)} />{/* EKSD-42 (CEO 22.12.2026): yüzdenin ne olduğu yazılır */}</div>
        <div className="kpi-satiri pk-kpi">
          <div className="kpi"><div className="kpi-et">Sistem Puanı</div><div className="kpi-deger">{p(k.sistem)}</div><div className="kpi-alt">Göstergelerden hesaplanır</div></div>
          <div className="kpi kpi-brz"><div className="kpi-et">Yönetici Puanı</div><div className="kpi-deger">{k.yonetici === null ? '—' : p(k.yonetici)}</div><div className="kpi-alt">{k.yonetici === null ? 'Henüz girilmedi' : 'Bağlı olunan yöneticiden'}</div></div>
          <div className="kpi"><div className="kpi-et">Bu Hafta Süre Uyumu</div><div className="kpi-deger">{k.haftalik.payda ? `${k.haftalik.pay} / ${k.haftalik.payda}` : '—'}</div><div className="kpi-alt">{k.haftalik.payda ? 'Süresinde kapanan / vadesi gelen görev' : 'Vadesi gelen görev yok'}</div></div>
        </div>
      </div>
      <div className="tablo"><STablo className="kartli pk-gosterge"><thead><tr><th>Gösterge</th><th className="tutar">Ağırlık</th><th>Hedef</th><th className="pk-sut">Gerçekleşen</th><th className="pk-sut">Puan</th></tr></thead>
        <tbody>{k.satirlar.map((x) => <tr key={x.kimlik}><td data-ad="Gösterge"><b>{gostergeAdi(x.gosterge)}</b>{x.kapsam && <div className="not">{x.kapsam}</div>}</td><td data-ad="Ağırlık" className="tutar">%{p(x.agirlik)}</td><td data-ad="Hedef"><em className="rozet gri">{x.hedef}</em></td>
          <td data-ad="Gerçekleşen" className="pk-sut">{x.deger === null ? <em className="rozet sari">Ölçüm Yok</em> : <span className="pk-cubuk"><span className="kp-iz"><span style={{ width: `${Math.min(100, x.olcek ? (Number(x.deger) / Number(x.olcek)) * 100 : Number(x.deger))}%`, background: '#1F3A66' }} /></span><b>{x.olcek ? `${p(x.deger)} / ${x.olcek}` : `%${p(x.deger)}`}</b></span>}</td>
          <td data-ad="Puan" className="pk-sut">{x.deger === null ? '—' : <span className="pk-cubuk"><span className="kp-iz"><span style={{ width: `${Math.min(100, Number(x.puan))}%`, background: '#B08A5A' }} /></span><b>{p(x.puan)}</b></span>}</td></tr>)}</tbody></STablo></div>
      {k.degerlendirmeler.length > 0 && <><div className="alt-baslik">Değerlendirme Görüşmeleri</div><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th className="sut-dar">Dönem</th><th className="sut-dar">Görüşme</th><th>Notlar</th><th>Eğitim ve Gelişim İhtiyacı</th></tr></thead>
        <tbody>{k.degerlendirmeler.map((x, n) => <tr key={`d${n}`}><td data-ad="Tür" className="sut-dar">{x.tur}</td><td data-ad="Dönem" className="sut-dar">{x.donem}</td><td data-ad="Görüşme" className="sut-dar">{x.gorusme_tarihi.split('-').reverse().join('.')}</td><td data-ad="Notlar">{x.notlar}</td><td data-ad="Eğitim ve Gelişim İhtiyacı">{x.egitim_ihtiyaci || '—'}</td></tr>)}</tbody></STablo></div></>}
      {k.itiraz.length > 0 && <><div className="alt-baslik">İtirazlar</div><div className="tablo"><STablo className="kartli"><thead><tr><th>Konu</th><th className="sut-dar">Durum</th><th>Karar Gerekçesi</th></tr></thead>
        <tbody>{k.itiraz.map((x, n) => <tr key={n}><td data-ad="Konu">{x.konu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Karar Gerekçesi">{x.karar_gerekce || '—'}</td></tr>)}</tbody></STablo></div></>}
      <p className="ince">Karne bağlamlı bir değerlendirme aracıdır; tek başına disiplin veya cezalandırma gerekçesi olmaz.</p>
      {k.kendisi && k.durum === 'Kapalı' && <><label htmlFor="pk-i">İtiraz Konusu</label><input required id="pk-i" value={konu} onChange={(e) => setKonu(e.target.value)} /><button className="btn2 kucuk ertele" disabled={!konu.trim()} onClick={() => is(istek('/personel-karne/itiraz', { donem, konu }).then(() => setKonu('')), 'İtirazınız üst makama iletildi.')}>İtiraz Et</button></>}
      {!k.kendisi && k.durum === 'Açık' && <><label htmlFor="pk-yp">Yönetici Puanı (0–100)</label><input required id="pk-yp" inputMode="numeric" value={yp.puan} onChange={(e) => setYp({ ...yp, puan: e.target.value })} /><label htmlFor="pk-yg">Gerekçe</label><input required id="pk-yg" value={yp.gerekce} onChange={(e) => setYp({ ...yp, gerekce: e.target.value })} /><button className="btn2 kucuk birincil" disabled={!yp.puan || !yp.gerekce.trim()} onClick={() => is(istek('/personel-karne/yonetici-puani', { kullanici: kisi, donem, puan: Number(yp.puan), gerekce: yp.gerekce }).then(() => setYp({ puan: '', gerekce: '' })), 'Yönetici puanı kaydedildi.')}>Kaydet</button></>}
      {!k.kendisi && <><label htmlFor="pk-dt">Değerlendirme</label><select id="pk-dt" value={dg.tur} onChange={(e) => setDg({ ...dg, tur: e.target.value })}><option>Üç Aylık</option><option>Yıllık</option></select><label htmlFor="pk-dd">Dönem ({dg.tur === 'Yıllık' ? '2026' : '2026-Q4'})</label><input required id="pk-dd" value={dg.donem} onChange={(e) => setDg({ ...dg, donem: e.target.value })} /><label htmlFor="pk-dg">Görüşme Tarihi</label><input required id="pk-dg" type="date" value={dg.gorusmeTarihi} onChange={(e) => setDg({ ...dg, gorusmeTarihi: e.target.value })} /><label htmlFor="pk-dn">Notlar</label><input required id="pk-dn" value={dg.notlar} onChange={(e) => setDg({ ...dg, notlar: e.target.value })} />{dg.tur === 'Yıllık' && <><label htmlFor="pk-de">Eğitim ve Gelişim İhtiyacı</label><input id="pk-de" value={dg.egitim} onChange={(e) => setDg({ ...dg, egitim: e.target.value })} /></>}<button className="btn2 kucuk birincil" disabled={!dg.donem || !dg.gorusmeTarihi || !dg.notlar.trim()} onClick={() => is(istek('/personel-karne/degerlendirme', { ...dg, kullanici: kisi }).then(() => setDg({ ...dg, donem: '', notlar: '', egitim: '' })), 'Değerlendirme kaydedildi.')}>Değerlendirmeyi Kaydet</button></>}
      {k.ikYetkili && k.durum === 'Açık' && donem < buAy() && <button className="btn2 kucuk evet" onClick={() => is(istek('/personel-karne/donem-kapat', { donem }), 'Karne dönemi kapatılır ve kapanış kayda geçer.')}>Dönemi Kapat</button>}</>}
    {bek.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Dönem</th><th>Konu</th><th>Karar</th></tr></thead>
    <tbody>{bek.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Dönem" className="sut-dar">{x.donem}</td><td data-ad="Konu">{x.konu}</td><td data-ad="Karar"><div className="tam"><label htmlFor={`pk-g-${x.kimlik}`}>Gerekçe</label><input required id={`pk-g-${x.kimlik}`} value={ger[x.kimlik] ?? ''} onChange={(e) => setGer({ ...ger, [x.kimlik]: e.target.value })} />{['Kabul', 'Kısmi Kabul', 'Ret'].map((d) => <button key={d} className={`btn2 kucuk ${dugmeRenk(String(d))}`} disabled={!ger[x.kimlik]?.trim()} onClick={() => void istek(`/personel-karne/itiraz/${x.kimlik}/karar`, { karar: d, gerekce: ger[x.kimlik] }).then(() => { setM('Karne itirazı kararınız gerekçesiyle kayda geçer; sonuç personele bildirilir.'); setBek(bek.filter((z) => z.kimlik !== x.kimlik)); }).catch((e) => setM(e.message))}>{d}</button>)}</div></td></tr>)}</tbody></STablo></div>}</>;
}

/** TN-18, YG-960, YG-961: kayıtlardan henüz ölçülemeyen göstergeler (canlı liste; yeni ölçüm kodlandıkça kısalır). */
export function OlcumKapsami() {
  const [v, setV] = useState<{ toplam: number; olculen: number; olculemeyen: { rol_adi: string; gosterge: string; hesap: string; hedef: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/personel-karne/olcum-kapsami').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  return <details className="blok"><summary><span className="oz-bas">Gösterge Ölçüm Kapsamı</span><span className="oz-ek">{v.olculen} / {v.toplam} Ölçülüyor · {v.olculemeyen.length} Ölçülemiyor</span></summary><Talimat b="Gösterge Ölçüm Kapsamı" />
    {/* CEO 15.12.2026: kapsam özet kartlarla; ölçülemeyen göstergeler rozetli tabloda */}
    <div className="kpi-satiri">
      <div className="kpi"><div className="kpi-et">Toplam Gösterge</div><div className="kpi-deger">{v.toplam}</div><div className="kpi-alt">Personel karnesindeki tüm göstergeler</div></div>
      <div className={`kpi ${v.olculen === v.toplam ? 'kpi-yesil' : 'kpi-brz'}`}><div className="kpi-et">Ölçülüyor</div><div className="kpi-deger">{v.olculen}</div><div className="kpi-alt">Kapsam %{v.toplam ? Math.floor((v.olculen / v.toplam) * 100) : 0}</div>
        <div className="ok-cubuk"><span style={{ width: `${v.toplam ? (v.olculen / v.toplam) * 100 : 0}%` }} /></div></div>
      <div className={`kpi ${v.olculemeyen.length ? 'kpi-sari' : 'kpi-yesil'}`}><div className="kpi-et">Henüz Ölçülemiyor</div><div className="kpi-deger">{v.olculemeyen.length}</div><div className="kpi-alt">Kayıtlardan hesaplanması kodlanınca listeden düşer</div></div>
    </div>
    {v.olculemeyen.length === 0 ? <Bos m="Ölçülemeyen gösterge bulunmamaktadır." adim="Tüm göstergeler kayıtlardan hesaplanmaktadır; ek işlem gerekmez." />
      : <><div className="alt-baslik">Henüz Ölçülemeyen Göstergeler</div><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rol</th><th>Gösterge</th><th>Hesap Yöntemi</th><th className="sut-dar">Hedef</th></tr></thead>
      <tbody>{v.olculemeyen.map((x) => <tr key={`${x.rol_adi}-${gostergeAdi(x.gosterge)}`}><td data-ad="Rol" className="sut-dar"><em className="rozet lac">{x.rol_adi}</em></td><td data-ad="Gösterge"><b>{gostergeAdi(x.gosterge)}</b></td><td data-ad="Hesap Yöntemi">{x.hesap}</td><td data-ad="Hedef" className="sut-dar ok-hedef"><em className="rozet gri">{x.hedef}</em></td></tr>)}</tbody></STablo></div></>}</details>;
}

/** CEO 30.12.2026: karne puanı göstergesi: 100 üzerinden puan, 0–25–50–75–100 ölçekli çubuk ve puan bileşenleri. */
function KarnePuani({ nihai, sistem, yonetici }: { nihai: number | null; sistem: number | null; yonetici: number | null }) {
  const o = nihai === null ? 0 : Math.max(0, Math.min(100, nihai)); const yaz = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  return <div className="kp-puan">
    <div className="kpp-ust"><span>Karne Puanı</span><b>{nihai === null ? '—' : yaz(nihai)}<small> / 100</small></b></div>
    <div className="kpp-iz" role="progressbar" aria-label="Karne Puanı" aria-valuemin={0} aria-valuemax={100} aria-valuenow={nihai ?? undefined}><span className="kpp-dolu" style={{ width: `${o}%` }} />{[25, 50, 75].map((t) => <i key={t} style={{ left: `${t}%` }} />)}</div>
    <div className="kpp-olcek"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
    {nihai === null ? <small className="kpp-not">Henüz nihai puan yok; sistem ve yönetici puanı girildiğinde hesaplanır.</small>
      : <Cubuklar bicim={yaz} veri={[{ et: 'Sistem Puanı', deger: sistem, renk: '#1F3A66' }, { et: 'Yönetici Puanı', deger: yonetici, renk: '#A6743E' }, { et: 'Nihai Puan', deger: nihai, renk: '#2E7D4F' }].filter((x): x is { et: string; deger: number; renk: string } => x.deger !== null)} />}
  </div>;
}

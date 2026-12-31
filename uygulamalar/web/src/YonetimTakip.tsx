import { useEffect, useState } from 'react';
import { DigerGirdi } from './DigerGirdi';
import { Aciklama, ay as ackAy } from './Aciklama';
import { istek } from './api';
import { Bos } from './Bos';
import { sayiOku, digerAd, digerEksik } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { IlkOn, KapaliBolum } from './SiradakiAdim';

const e = (x: number) => x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ay = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth() - 1, 1)).toISOString().slice(0, 7); };

/** YG-763: KDV/tevkifat özeti ve bütçe-gerçekleşme. */
export function OnMuhasebeRaporlari() {
  const [d, setD] = useState(ay()); const [y, setY] = useState(new Date().getFullYear());
  const [k, setK] = useState<{ kesim: string; satir: { durum: string; oran: number; fatura: number; matrah: number; kdv: number; tevkifat: number; beyan: number }[]; toplam: { matrah: number; kdv: number; tevkifat: number; beyan: number; kdvTl: number } } | null>(null);
  const [b, setB] = useState<{ butceDurumu: string | null; satir: { birim: string; butce: number; gerceklesen: number; fark: number; oran: number | null }[]; gelir: number; toplam: { butce: number; gerceklesen: number } } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof k>>(`/on-muhasebe/kdv-ozeti?donem=${d}`).then(setK).catch(() => setK(null)); }, [d]);
  const [sec, setSec] = useState<string | null>(null);
  useEffect(() => { setSec(null); void istek<NonNullable<typeof b>>(`/on-muhasebe/butce-gerceklesme?yil=${y}`).then(setB).catch(() => setB(null)); }, [y]);
  if (!k && !b) return null;
  return <details><summary>Ön Muhasebe Raporları</summary><Talimat b="Ön Muhasebe Raporları" />
    {/* CEO 14.12.2026: KDV ve bütçe tablo; toplam satırı vurgulu, aşım rozetli */}
    {k && <><Bolum b="KDV ve Tevkifat Özeti" /><div className="yan"><label htmlFor="om-d">Dönem</label><input id="om-d" type="month" value={d} onChange={(x) => setD(x.target.value)} /></div><Aciklama>{`Kesim: ${ackAy(k.kesim)}. Tutarlar EUR; beyan edilecek KDV'nin TL karşılığı toplam satırındadır.`}</Aciklama>
      <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>KDV Durumu</th><th className="sut-dar sayi">Oran</th><th className="sut-dar tutar">Fatura</th><th className="tutar">Matrah</th><th className="tutar">KDV</th><th className="tutar">Tevkifat</th><th className="tutar">Beyan</th></tr></thead>
        <tbody>{k.satir.map((x, i) => <tr key={i}><td data-ad="KDV Durumu"><b>{x.durum}</b></td><td data-ad="Oran" className="sut-dar sayi">%{x.oran}</td><td data-ad="Fatura" className="sut-dar tutar">{x.fatura}</td><td data-ad="Matrah" className="tutar">{e(x.matrah)}</td><td data-ad="KDV" className="tutar">{e(x.kdv)}</td><td data-ad="Tevkifat" className="tutar">{e(x.tevkifat)}</td><td data-ad="Beyan" className="tutar">{e(x.beyan)}</td></tr>)}</tbody></STablo></div>
      <div className="kpi-satiri"><div className="kpi kpi-dolu mavi"><div className="kpi-et">Matrah</div><div className="kpi-deger">{e(k.toplam.matrah)} EUR</div><div className="kpi-alt">Dönem toplamı.</div></div>
        <div className="kpi kpi-dolu yesil"><div className="kpi-et">KDV</div><div className="kpi-deger">{e(k.toplam.kdv)} EUR</div><div className="kpi-alt">Tevkifat {e(k.toplam.tevkifat)} EUR.</div></div>
        <div className="kpi kpi-dolu turuncu"><div className="kpi-et">Beyan Edilecek</div><div className="kpi-deger">{e(k.toplam.beyan)} EUR</div><div className="kpi-alt">TL karşılığı {e(k.toplam.kdvTl)} TL.</div></div></div></>}
    {b && <><Bolum b="Bütçe – Gerçekleşme" /><div className="yan"><label htmlFor="om-y">Yıl</label><input id="om-y" type="number" value={y} onChange={(x) => setY(Number(x.target.value))} /></div>{b.butceDurumu !== 'Onaylandı' && <div className="uyari">Bütçe dönemi: {b.butceDurumu ?? 'Açılmadı'}. Bütçe onaylanmadan birim bütçeleri sıfır görünür; bütçe çalışması Kasım başında açılır.</div>}
      {sec ? <ButceBirimAyrinti yil={y} birim={sec} kapat={() => setSec(null)} /> : <>
      <Aciklama>Ayrıntısını görmek istediğiniz birimin adına basınız.</Aciklama>
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Birim</th><th className="tutar">Bütçe</th><th className="tutar">Gerçekleşen</th><th className="tutar">Fark</th><th className="sut-dar">Kullanım</th></tr></thead>
        <tbody>{b.satir.map((x) => <tr key={x.birim}><td data-ad="Birim"><button type="button" className="baglanti bgr-birim" onClick={() => setSec(x.birim)}>{x.birim}</button></td><td data-ad="Bütçe" className="tutar">{e(x.butce)}</td><td data-ad="Gerçekleşen" className="tutar">{e(x.gerceklesen)}</td><td data-ad="Fark" className={`tutar${x.fark < 0 ? ' eksi' : ''}`}>{e(x.fark)}</td>
          <td data-ad="Kullanım" className="sut-dar">{x.oran === null ? '—' : <em className={`rozet ${x.oran > 100 ? 'kirmizi' : 'yesil'}`}>%{x.oran}</em>}</td></tr>)}</tbody></STablo></div>
      <div className="kpi-satiri"><div className="kpi kpi-dolu mavi"><div className="kpi-et">Toplam Bütçe</div><div className="kpi-deger">{e(b.toplam.butce)} EUR</div><div className="kpi-alt">Onaylı birim bütçeleri.</div></div>
        <div className="kpi kpi-dolu kirmizi"><div className="kpi-et">Toplam Gider</div><div className="kpi-deger">{e(b.toplam.gerceklesen)} EUR</div><div className="kpi-alt">Gerçekleşen gider.</div></div>
        <div className="kpi kpi-dolu yesil"><div className="kpi-et">Toplam Gelir</div><div className="kpi-deger">{e(b.gelir)} EUR</div><div className="kpi-alt">Gerçekleşen gelir.</div></div></div>
      {/* BGR-1 (CEO 24.12.2026): bütçe–gerçekleşme ve gelir–gider grafiği. */}
      {(() => { const enb = Math.max(1, ...b.satir.flatMap((x) => [x.butce, x.gerceklesen]), b.gelir, b.toplam.gerceklesen); const w = (n: number) => `${Math.max(0, Math.round((n / enb) * 100))}%`; const net = b.gelir - b.toplam.gerceklesen;
        return <div className="bgr"><div className="bgr-kutu"><div className="bgr-baslik">Birim Bazında Bütçe ve Gerçekleşen</div><div className="bgr-aciklama"><span className="bgr-lej butce" />Bütçe<span className="bgr-lej gercek" />Gerçekleşen<span className="bgr-lej asim" />Bütçe Aşımı</div>
          {b.satir.map((x) => <div key={x.birim} className="bgr-satir"><span className="bgr-et">{x.birim}</span><div className="bgr-cubuklar"><span className="bgr-cubuk butce" style={{ width: w(x.butce) }}><i>{e(x.butce)}</i></span><span className={`bgr-cubuk ${x.gerceklesen > x.butce ? 'asim' : 'gercek'}`} style={{ width: w(x.gerceklesen) }}><i>{e(x.gerceklesen)}</i></span></div></div>)}</div>
          <div className="bgr-kutu"><div className="bgr-baslik">Gelir ve Gider</div>
            <div className="bgr-satir"><span className="bgr-et">Gelir</span><div className="bgr-cubuklar"><span className="bgr-cubuk gelir" style={{ width: w(b.gelir) }}><i>{e(b.gelir)}</i></span></div></div>
            <div className="bgr-satir"><span className="bgr-et">Gider</span><div className="bgr-cubuklar"><span className="bgr-cubuk asim" style={{ width: w(b.toplam.gerceklesen) }}><i>{e(b.toplam.gerceklesen)}</i></span></div></div>
            <div className={`bgr-net ${net < 0 ? 'eksi' : ''}`}>Gelir − Gider: <b>{e(net)} EUR</b></div></div></div>; })()}
    </>}</>}</details>;
}

type BirimAyrintisi = { butce: number; gerceklesen: number; kaynaklar: { kaynak: string; tutar: number; adet: number }[]; butceKalemleri: { kategori: string; aciklama: string; tutar: number }[]; kalemler: { kaynak: string; tarih: string; aciklama: string; tutar: number }[]; kalemSayisi: number };
/** BGR-2 (CEO 24.12.2026): Bütçe – Gerçekleşme tablosunda birime basınca aynı yerde açılan ayrıntı; kısa özet, bütçe kalemleri ve gerçekleşen gider dökümü. Kapat ile tabloya dönülür. */
function ButceBirimAyrinti({ yil, birim, kapat }: { yil: number; birim: string; kapat: () => void }) {
  const [v, setV] = useState<BirimAyrintisi | null>(null); const [h, setH] = useState('');
  useEffect(() => { setV(null); setH(''); void istek<BirimAyrintisi>(`/on-muhasebe/butce-gerceklesme/birim?yil=${yil}&birim=${encodeURIComponent(birim)}`).then(setV).catch((x: Error) => setH(x.message)); }, [yil, birim]);
  const kalan = v ? v.butce - v.gerceklesen : 0;
  return <div className="bgr-kutu bgr-ayrinti" role="region" aria-label={`${birim} ayrıntısı`}>
    <div className="bgr-ayrinti-bas"><span className="bgr-baslik">{birim} · {yil}</span><button type="button" className="btn2 kucuk hayir" onClick={kapat}>Kapat</button></div>
    {h && <div className="hata" role="alert">{h}</div>}
    {v && <>
      <div className="kpi-satiri"><div className="kpi kpi-dolu mavi"><div className="kpi-et">Bütçe</div><div className="kpi-deger">{e(v.butce)} EUR</div><div className="kpi-alt">{v.butceKalemleri.length} bütçe kalemi.</div></div>
        <div className={`kpi kpi-dolu ${v.gerceklesen > v.butce ? 'kirmizi' : 'turuncu'}`}><div className="kpi-et">Gerçekleşen</div><div className="kpi-deger">{e(v.gerceklesen)} EUR</div><div className="kpi-alt">{v.kalemSayisi} gider kalemi.</div></div>
        <div className={`kpi kpi-dolu ${kalan < 0 ? 'kirmizi' : 'yesil'}`}><div className="kpi-et">Kalan</div><div className="kpi-deger">{e(kalan)} EUR</div><div className="kpi-alt">{kalan < 0 ? 'Bütçe aşıldı.' : 'Kullanılabilir bütçe.'}</div></div></div>
      {v.kaynaklar.length > 0 && <div className="not">Kaynağa göre: {v.kaynaklar.map((k) => `${k.kaynak} ${e(k.tutar)} EUR (${k.adet})`).join(' · ')}.</div>}
      <div className="bgr-baslik">Gerçekleşen Gider</div>
      {v.kalemler.length === 0 ? <Bos m="Bu birimde yıl içinde gerçekleşen gider kalemi bulunmamaktadır." adim="Onaylanan masraf fişi, teslim alınan idari sipariş veya doğrulanan hakediş burada görünür." /> : <div className="tablo"><STablo className="kartli tka-tablo"><thead><tr><th className="sut-dar">Tarih</th><th className="sut-dar">Kaynak</th><th>Açıklama</th><th className="tutar">Tutar</th></tr></thead>
        <tbody>{v.kalemler.map((k, i) => <tr key={i}><td data-ad="Tarih" className="sut-dar">{k.tarih.split('-').reverse().join('.')}</td><td data-ad="Kaynak" className="sut-dar">{k.kaynak}</td><td data-ad="Açıklama">{k.aciklama}</td><td data-ad="Tutar" className="tutar">{e(k.tutar)}</td></tr>)}</tbody></STablo></div>}
      {v.kalemSayisi > v.kalemler.length && <Aciklama>{`En yeni ${ackAy(v.kalemler.length)} kalem gösterilmektedir; toplam ${ackAy(v.kalemSayisi)} kalem vardır.`}</Aciklama>}
      <div className="bgr-baslik">Bütçe Kalemleri</div>
      {v.butceKalemleri.length === 0 ? <Bos m="Bu birim için bu yıla girilmiş bütçe kalemi bulunmamaktadır." adim="Bütçe kalemleri Bütçe Dönemi bölümünde birimlerce girilir ve CEO onayıyla kesinleşir." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kategori</th><th>Açıklama</th><th className="tutar">Tutar</th></tr></thead>
        <tbody>{v.butceKalemleri.map((k, i) => <tr key={i}><td data-ad="Kategori" className="sut-dar">{k.kategori}</td><td data-ad="Açıklama">{k.aciklama}</td><td data-ad="Tutar" className="tutar">{e(k.tutar)}</td></tr>)}</tbody></STablo></div>}
    </>}
  </div>;
}

/** YG-805: yaklaşan ve geciken gözden geçirmeler. */
/** GMY Bugün sadeleştirme (CEO 21.12.2026): Bugün sayfasında kapalı başlar; başlıkta kayıt ve geciken sayısı yazar, tabloda ilk 10 kayıt (EKS6-T5). İşin kendisi görev kartındadır. */
export function GozdenGecirmeler() {
  const [l, setL] = useState<{ tur: string; konu: string; tarih: string; gecikti: boolean }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/gozden-gecirmeler').then(setL).catch(() => setL(null)); }, []);
  if (!l?.length) return null;
  const gec = l.filter((x) => x.gecikti).length;
  return <KapaliBolum b="Gözden Geçirmeler" sayi={`${l.length} Kayıt`} uyari={gec > 0} ek={gec > 0 && <em className="rozet kirmizi">{gec} Gecikti</em>}><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th className="sut-dar">Tür</th><th>Konu</th><th className="sut-dar">Durum</th></tr></thead>
    <tbody><IlkOn l={l.map((x, i) => ({ ...x, i }))} sutun={4} ciz={(x) => <tr key={x.i}><td data-ad="Tarih" className="sut-dar">{x.tarih.split('-').reverse().join('.')}</td><td data-ad="Tür" className="sut-dar">{x.tur}</td><td data-ad="Konu"><b>{x.konu}</b></td><td data-ad="Durum" className="sut-dar">{x.gecikti ? <em className="rozet kirmizi">Gecikti</em> : '—'}</td></tr>} /></tbody></STablo></div></KapaliBolum>;
}

type D = { adet: number; kayitlar: string[] };
/** YG-774: yönetim değerlendirmesi girdi seti. */
export function YonetimDegerlendirmesi() {
  const [v, setV] = useState<Record<string, unknown> | null>(null);
  useEffect(() => { void istek<Record<string, unknown>>('/yonetim-degerlendirmesi').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const AD: Record<string, string> = { guvenlikOlaylari: 'Güvenlik Olayları', hizmetOlaylari: 'Hizmet Olayları', surekliliktestleri: 'Süreklilik Testleri', destekTalepleri: 'Destek Talepleri', denetimBulgulari: 'Denetim Bulguları', istisnalar: 'İstisnalar', acikDuzelticiEylemler: 'Açık Düzeltici Eylemler', veriKalitesi: 'Veri Kalitesi (eksik alanlı dosyalar)', gostergeHedefDegisiklikleri: 'Gösterge Hedef Değişiklikleri' };
  // CEO 15.12.2026: her girdi ayrı kartta; adet büyük, kayıtların ilk 8'i rozet, kalanı "Tümünü Göster" ile açılır; kayıt olmayan girdi sönük.
  const dg = v.degisiklikler as { uretimeAlinan: D; geriAlinan: D };
  const girdiler: [string, D][] = [...Object.entries(AD).map(([k, a]) => [a, v[k] as D] as [string, D]), ['Üretime Alınan Değişiklikler', dg.uretimeAlinan], ['Geri Alınan Değişiklikler', dg.geriAlinan]];
  const dolu = girdiler.filter(([, x]) => x.adet > 0).length;
  return <details><summary><span className="oz-bas">Yönetim Değerlendirmesi Girdi Seti</span><span className="oz-ek">{dolu} / {girdiler.length} girdide kayıt var</span></summary><Talimat b="Yönetim Değerlendirmesi Girdi Seti" />
    <div className="yd-kartlar">{girdiler.map(([ad, x]) => <div key={ad} className={`yd-kart${x.adet ? '' : ' bos'}`}>
      <div className="yd-ust"><b>{ad}</b><span className="yd-adet">{x.adet.toLocaleString('tr-TR')}</span></div>
      {x.kayitlar.length === 0 ? <Bos m="Dönemde kayıt bulunmamaktadır." adim="Bu girdide kayıt oluştuğunda burada görünür." /> : <>
        <div className="ye-rozetler">{x.kayitlar.slice(0, 8).map((k, i) => <em key={`${i}-${k}`} className="rozet gri">{k}</em>)}</div>
        {x.kayitlar.length > 8 && <details className="yd-tum"><summary>Tümünü Göster ({x.kayitlar.length})</summary><div className="ye-rozetler">{x.kayitlar.slice(8).map((k, i) => <em key={`${i}-${k}`} className="rozet gri">{k}</em>)}</div></details>}</>}
    </div>)}</div></details>;
}

/** YG-771: aylık görüşme hedefleri ve gerçekleşen görüşmeler. */
export function SatisGorusmeleri() {
  const [d, setD] = useState(new Date().toISOString().slice(0, 7)); const [v, setV] = useState<{ hedefGirer: boolean; ozet: { kimlik: string; ad: string; hedef: number; gerceklesen: number; oran: number | null }[]; gorusmeler: { kimlik: string; tarih: string; kurum: string; kurum_turu: string; kurum_turu_diger?: string | null; tur: string; sonuc: string; sonraki_adim: string | null; ad_soyad: string }[]; kisiler: { kimlik: string; ad_soyad: string }[] } | null>(null);
  const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/satis-gorusmeleri?donem=${d}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return null;
  const is = (p: Promise<unknown>, s: string) => void p.then(() => { setM(s); setG({}); return yk(); }).catch((x) => setM(x.message));
  const al = (k: string, et: string, tip = 'text') => <span key={k}><label htmlFor={`sg-${k}`}>{et}</label><input id={`sg-${k}`} type={tip} value={g[k] ?? ''} onChange={(x) => setG({ ...g, [k]: x.target.value })} /></span>;
  const sec = (k: string, et: string, l: string[]) => <span key={k}><label htmlFor={`sg-${k}`}>{et}</label><select id={`sg-${k}`} value={g[k] ?? ''} onChange={(x) => setG({ ...g, [k]: x.target.value })}><option value="">Seçiniz</option>{l.map((x) => <option key={x}>{x}</option>)}</select></span>;
  return <details><summary><span className="oz-bas">Satış Görüşmeleri</span><span className="oz-ek">{d}</span></summary><Talimat b="Satış Görüşmeleri" />{m && <div className="not" role="status">{m}</div>}<label htmlFor="sg-d">Dönem</label><input id="sg-d" type="month" value={d} onChange={(x) => setD(x.target.value)} />
    {v.ozet.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Ad Soyad</th><th className="tutar">Hedef</th><th className="tutar">Gerçekleşen</th><th className="sayi">Oran</th></tr></thead>
    <tbody>{v.ozet.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad}</b></td><td data-ad="Hedef" className="tutar">{x.hedef}</td><td data-ad="Gerçekleşen" className="tutar">{x.gerceklesen}</td><td data-ad="Oran" className="sayi">{x.oran !== null ? <em className={`rozet ${x.oran < 100 ? 'kirmizi' : 'yesil'}`}>%{x.oran}</em> : '—'}</td></tr>)}</tbody></STablo></div>}
    {v.hedefGirer && <div className="tam"><span><label htmlFor="sg-k">Kişi</label><select id="sg-k" value={g.k ?? ''} onChange={(x) => setG({ ...g, k: x.target.value })}><option value="">Seçiniz</option>{v.kisiler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select></span>{al('h', 'Aylık Hedef Görüşme')}<button className="btn2 kucuk birincil" onClick={() => is(istek('/satis-hedefi', { donem: d, kullanici: g.k, hedef: sayiOku(g.h) }), 'Hedef kaydedildi.')}>Hedefi Kaydet</button></div>}
    {v.gorusmeler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th>Kurum</th><th className="sut-dar">Kurum Türü</th><th className="sut-dar">Görüşme Türü</th><th>Görüşen</th><th>Sonuç</th><th>Sonraki Adım</th></tr></thead>
    <tbody>{v.gorusmeler.map((x) => <tr key={x.kimlik}><td data-ad="Tarih" className="sut-dar">{x.tarih.split('-').reverse().join('.')}</td><td data-ad="Kurum"><b>{x.kurum}</b></td><td data-ad="Kurum Türü" className="sut-dar"><em className="rozet lac">{digerAd(x.kurum_turu, x.kurum_turu_diger)}</em></td><td data-ad="Görüşme Türü" className="sut-dar">{x.tur}</td><td data-ad="Görüşen">{x.ad_soyad}</td><td data-ad="Sonuç">{x.sonuc}</td><td data-ad="Sonraki Adım">{x.sonraki_adim || '—'}</td></tr>)}</tbody></STablo></div>}
    <div className="tam">{al('t', 'Tarih', 'date')}{al('kr', 'Kurum')}{sec('kt', 'Kurum Türü', ['Sigorta Şirketi', 'Broker / Acente', 'Kurumsal Müşteri', 'Marina / Tesis', 'Diğer'])}{g.kt === 'Diğer' && <span key="ktd"><DigerGirdi id="sg-ktd" secim={g.kt} deger={g.ktd ?? ''} degis={(x) => setG({ ...g, ktd: x })} ad="Kurum Türü" /></span>}{sec('tr', 'Görüşme Türü', ['Yüz Yüze', 'Telefon', 'Video', 'E-posta'])}{al('s', 'Sonuç')}{al('sa', 'Sonraki Adım')}
      <button className="btn2 kucuk birincil" disabled={digerEksik(g.kt, g.ktd)} onClick={() => is(istek('/satis-gorusmesi', { tarih: g.t, kurum: g.kr, kurumTuru: g.kt, kurumTuruDiger: g.ktd, tur: g.tr, sonuc: g.s, sonrakiAdim: g.sa }), 'Görüşme kaydedildi.')}>Görüşmeyi Kaydet</button></div></details>;
}

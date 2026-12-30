import { Bos } from './Bos';
import { Cubuklar, IlerlemeCubugu, KpiKutu, RENK } from './Grafik';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { eur } from './bicim';
import { Bolum } from './BolumAciklama';
import { KonuSayfasi } from './SiradakiAdim';
import { TeklifStatuGecisleri } from './TeklifIzleme';

type V = { donem: string; ozet: { olusturulan: number; gonderilen: number; revizyon: number; hazirlik_saat: string | null; karar_saat: string | null; gonderilen_tutar: string }; durumlar: { statu: string; n: number }[]; kararlar: { karar: string; n: number }[]; muhataplar: { teklif_muhatabi: string; n: number; tutar: string }[] };

/**
 * EKS-4 (CEO 19.12.2026): Teklif Performansı ile Teklif Statü Geçişleri tek sayfa. Eski "teklifgecis" bağlantısı da bu sayfayı açar (Panel.tsx).
 * İki bölüm aynı rollere açıktır (KONU_ROLLERI.teklif); bölümler açık başlar, her birinde ? talimatı ve boş durumda İlk Adım yönlendirmesi vardır.
 */
export function TeklifSayfasi() {
  // EKS4-T1 (CEO 20.12.2026): sayfada tek dönem seçimi; varsayılan bu ay; özet ve statü geçişleri aynı dönemi kullanır.
  const [d, setD] = useState(buAy);
  return <KonuSayfasi baslik="Teklif Performansı" sayfa="teklifperf" yonlendirme="Dönemi seçiniz; üstte teklif sayıları, süreler ve karar dağılımı, altta tekliflerin statü geçişleri tarih sırasıyla listelenir."
    ust={<div className="donem-secimi"><label htmlFor="tps-d">Dönem</label><input id="tps-d" type="month" value={d} onChange={(e) => { if (e.target.value) setD(e.target.value); }} /></div>} bolumler={[
    { b: 'Teklif Performans Özeti', el: <TeklifPerformans gomulu donem={d} />, ac: true },
    { b: 'Teklif Statü Geçişleri', el: <TeklifStatuGecisleri gomulu donem={d} />, ac: true },
  ]} />;
}
/** Bu ay (İstanbul saatiyle), YYYY-AA. */
const buAy = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 7);

/** YG-227: Teklif Performans Verisi. gomulu: birleşik Teklif Performansı sayfasının bölümü (sayfa başlığı yazılmaz); donem verilirse dönem sayfadan gelir, bölümde ayrı seçim yoktur. */
export function TeklifPerformans({ gomulu = false, donem }: { gomulu?: boolean; donem?: string }) {
  const [dYerel, setD] = useState(() => new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 7)); const d = donem ?? dYerel; const [v, setV] = useState<V | null>(null); const [m, setM] = useState('');
  useEffect(() => { void istek<V>(`/teklif-performans?donem=${d}`).then((x) => { setV(x); setM(''); }).catch((e) => { setV(null); setM(e.message); }); }, [d]);
  const saat = (x: string | null) => (x === null ? '---' : `${Number(x).toLocaleString('tr-TR')} saat`);
  // CEO 11.12.2026: özet kutuları, durum ve karar çubukları, onay halkası, muhatap tutar çubukları.
  const DURUM_RENK: Record<string, string> = { Onaylı: RENK.yesil, Karar: RENK.lac, Gönderildi: RENK.mavi, 'İç Onayda': RENK.sari, Taslak: RENK.gri, 'Yerine Geçti': '#B9B2A6', Reddedildi: RENK.kirmizi, 'Süresi Doldu': RENK.turuncu };
  const KARAR_RENK = (k: string) => (/Tam Onay/u.test(k) ? RENK.yesil : /Kısmi/u.test(k) ? RENK.sari : /Ret|Red/u.test(k) ? RENK.kirmizi : /Süre/u.test(k) ? RENK.turuncu : RENK.brz);
  const toplamKarar = v ? v.kararlar.reduce((a, x) => a + x.n, 0) : 0; const tamOnay = v ? v.kararlar.filter((x) => /Tam Onay/u.test(x.karar)).reduce((a, x) => a + x.n, 0) : 0;
  return <>{!gomulu && <h1>Teklif Performansı</h1>}{m && <div className="not" role="status">{m}</div>}
    {donem === undefined && <div className="donem-secimi"><label htmlFor="tp-d">Dönem</label><input id="tp-d" type="month" value={d} onChange={(e) => setD(e.target.value)} /></div>}
    {v && <>
      <div className="kpi-satiri">
        <KpiKutu et="Oluşturulan Teklif" deger={v.ozet.olusturulan.toLocaleString('tr-TR')} alt={`${v.ozet.revizyon} Revizyon`} />
        <KpiKutu et="Gönderilen Teklif" deger={v.ozet.gonderilen.toLocaleString('tr-TR')} alt={v.ozet.olusturulan ? `Oluşturulanın %${Math.round((v.ozet.gonderilen / v.ozet.olusturulan) * 100)}` : '—'} ton="brz" />
        <KpiKutu et="Gönderilen Tutar" deger={eur(v.ozet.gonderilen_tutar)} ton="yesil" />
        <KpiKutu et="Ortalama Süreler" deger={saat(v.ozet.hazirlik_saat)} alt={`Hazırlık · Karar ${saat(v.ozet.karar_saat)}`} />
      </div>
      <Bolum b="Durum Dağılımı" />
      {v.durumlar.length ? <div className="grafik-kart tek"><Cubuklar veri={v.durumlar.map((x) => ({ et: x.statu, deger: x.n, renk: DURUM_RENK[x.statu] ?? RENK.brz }))} /></div> : <Bos m="Kayıt bulunmamaktadır." adim="Dönemde teklif gönderildiğinde dağılım burada oluşur." />}
      <Bolum b="Karar Dağılımı" />
      {v.kararlar.length ? <div className="grafik-kart"><div className="gk-sol"><Cubuklar veri={v.kararlar.map((x) => ({ et: x.karar, deger: x.n, renk: KARAR_RENK(x.karar) }))} /></div>
        <div className="gk-sag"><IlerlemeCubugu et="Tam Onay" oran={toplamKarar ? Math.round((tamOnay / toplamKarar) * 100) : null} aciklama="Tam onaylanan tekliflerin bütün kararlara oranı." /></div></div> : <Bos m="Kayıt bulunmamaktadır." adim="Teklif kararları geldiğinde dağılım burada oluşur." />}
      <Bolum b="Muhataba Göre" />
      {v.muhataplar.length ? <div className="grafik-kart tek"><Cubuklar bicim={(x) => eur(x)} veri={v.muhataplar.map((x) => ({ et: `${x.teklif_muhatabi} (${x.n} Teklif)`, deger: Number(x.tutar), renk: RENK.lac }))} /></div> : <Bos m="Kayıt bulunmamaktadır." adim="Dönemde teklif gönderildiğinde muhatap dağılımı burada oluşur." />}
    </>}</>;
}

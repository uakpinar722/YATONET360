import { useEffect, useState } from 'react';
import { istek } from './api';
import { eur } from './bicim';
import { Bos, MaliErkenUyarilar, Rozet, TahsilatIzleme } from './Bugun';

type Butce = { birim: string; butce: number; gerceklesen: number; donemButcesi: number; oran: number | null; asim: boolean };
type Gosterge = {
  donem: string;
  teklif: { gonderilen: number; onaylanan: number; oran: number | null; ucAylik: number | null; hedef: number; uyari: boolean };
  butce: { yil: number; durum: string | null; gelir: number; toplam: { butce: number; gerceklesen: number }; satir: Butce[] };
  sigortaTahsilat: { tahsilEur: number; tahsilatAdedi: number; ortalamaGun: number | null; acikEur: number; vadeyiGecen: number; vadeGun: number };
  mutabakat: { toplam: number; gonderilen: number; geciken: number };
  teklifKaybi: { reddedilen: number; suresiDolan: number };
  teknikRet: { adet: number; kismiOnay: number; tutarEur: number }; ticariKayip: { adet: number; tutarEur: number }; // TN-27
  ucretBandi: { sonGozdenGecirme: string | null; bantSayisi: number; buYilYapildi: boolean; durum: string };
  maliSonuc: { kesim: string; faturalanmamisIs: number; tahsilEdilmemis: number; firmayaOdenmemis: number };
};
type Kapanis = { donem: string; hedef: number; uyari: number; bekleyen: { kimlik: string; dosyaNo: string; isGunu: number; durum: string }[]; kapanan: { adet: number; ortalamaIsGunu: number | null } };

const oncekiAy = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth() - 1, 1)).toISOString().slice(0, 7); };
const yuzde = (x: number | null) => (x === null ? '—' : `%${x.toLocaleString('tr-TR')}`);
const Donem = ({ d, set }: { d: string; set: (x: string) => void }) => <><label htmlFor="tic-donem">Dönem</label><input id="tic-donem" type="month" value={d} onChange={(e) => e.target.value && set(e.target.value)} /></>;
const Satir = ({ et, deger, uyari }: { et: string; deger: string; uyari?: string | null }) => <div className="ozet kart-sol"><div className="ust2"><b>{et}</b>{uyari && <Rozet s="kirmizi" c={uyari} />}</div><div className="not">{deger}</div></div>;

/** YG-1613: Ticari İşler Direktörü "Göstergeler ve Bütçe" ekranı. */
export function GostergelerButce() {
  const [d, setD] = useState(oncekiAy()); const [v, setV] = useState<Gosterge | null>(null); const [m, setM] = useState('');
  useEffect(() => { setV(null); setM(''); void istek<Gosterge>(`/ticari/gostergeler?donem=${d}`).then(setV).catch((e) => setM(e.message)); }, [d]);
  return <>
    <h1>Göstergeler ve Bütçe</h1>
    <Donem d={d} set={setD} />
    {m && <div className="hata" role="alert">{m}</div>}
    {v && <>
      <div className="bolum">Teklif Dönüşümü</div>
      <Satir et="Dönem Dönüşümü" deger={`${yuzde(v.teklif.oran)} · Gönderilen ${v.teklif.gonderilen}, onaylanan ${v.teklif.onaylanan} · Üç aylık ortalama ${yuzde(v.teklif.ucAylik)} · Hedef %${v.teklif.hedef}`} uyari={v.teklif.uyari ? '%60 Altı' : null} />
      <Satir et="Reddedilen ve Süresi Dolan Teklifler" deger={`Reddedilen ${v.teklifKaybi.reddedilen} · Süresi dolan ${v.teklifKaybi.suresiDolan}`} />
      <Satir et="Teknik Ret (Sigorta Onaylamadı)" deger={`${v.teknikRet.adet} teklif · ${eur(v.teknikRet.tutarEur)} · Kısmi onay ${v.teknikRet.kismiOnay}`} />
      <Satir et="Ticari Kayıp (Müşteri Reddi veya Süre Dolumu)" deger={`${v.ticariKayip.adet} teklif · ${eur(v.ticariKayip.tutarEur)}`} />
      <Satir et="Ücret Bandı Toplantısı" deger={`${v.ucretBandi.durum}${v.ucretBandi.sonGozdenGecirme ? ` · Son gözden geçirme ${new Date(v.ucretBandi.sonGozdenGecirme).toLocaleDateString('tr-TR')}` : ''}`} />
      <div className="bolum">Bütçe · {v.butce.yil}{v.butce.durum ? ` · ${v.butce.durum}` : ''}</div>
      {v.butce.satir.length === 0 ? <Bos m="Bu yıl için bütçe kaydı bulunmamaktadır." adim="Yılın bütçesi onaylandığında burada görünür." /> : <div className="tablo"><table className="kartli"><thead><tr><th>Birim</th><th>Yıllık Bütçe</th><th>Dönem Bütçesi</th><th>Gerçekleşen</th><th>Oran</th></tr></thead>
        <tbody>{v.butce.satir.map((x) => <tr key={x.birim} className={x.asim ? 'hata' : undefined}><td data-ad="Birim">{x.birim}{x.asim ? ' · %10 Aşım' : ''}</td><td data-ad="Yıllık Bütçe">{eur(x.butce)}</td><td data-ad="Dönem Bütçesi">{eur(x.donemButcesi)}</td><td data-ad="Gerçekleşen">{eur(x.gerceklesen)}</td><td data-ad="Oran">{yuzde(x.oran)}</td></tr>)}</tbody></table></div>}
      <Satir et="Toplam" deger={`Bütçe ${eur(v.butce.toplam.butce)} · Gerçekleşen ${eur(v.butce.toplam.gerceklesen)} · Faturalanan gelir ${eur(v.butce.gelir)}`} />
      <div className="bolum">Sigorta Tahsilatı ve Mutabakat</div>
      <Satir et="Sigorta Tahsilatı" deger={`Dönemde tahsil edilen ${eur(v.sigortaTahsilat.tahsilEur)} (${v.sigortaTahsilat.tahsilatAdedi} tahsilat) · Ortalama ${v.sigortaTahsilat.ortalamaGun === null ? '—' : `${v.sigortaTahsilat.ortalamaGun.toLocaleString('tr-TR')} gün`} · Açık alacak ${eur(v.sigortaTahsilat.acikEur)}`} uyari={v.sigortaTahsilat.vadeyiGecen ? `${v.sigortaTahsilat.vadeyiGecen} Fatura ${v.sigortaTahsilat.vadeGun} Günü Geçti` : null} />
      <Satir et="Mutabakat Gönderimi" deger={`${v.mutabakat.toplam} rapor · Gönderilen ${v.mutabakat.gonderilen}`} uyari={v.mutabakat.geciken ? `${v.mutabakat.geciken} Rapor Gecikti` : null} />
      <div className="bolum">Aylık Mali Sonuç (RP-TIC-002)</div>
      <Satir et="Dönem Sonu" deger={`Faturalanmamış iş ${eur(v.maliSonuc.faturalanmamisIs)} · Tahsil edilmemiş ${eur(v.maliSonuc.tahsilEdilmemis)} · Firmaya ödenmemiş ${eur(v.maliSonuc.firmayaOdenmemis)}`} />
    </>}
  </>;
}

/** YG-1613: Ticari İşler Direktörü "Tahsilat ve Kapanış" ekranı; vadesi geçen faturalar ve yazılı ihtar, mali kapanış süresi (hedef 10, uyarı 15 iş günü). */
export function TahsilatKapanis() {
  const [d, setD] = useState(oncekiAy()); const [v, setV] = useState<Kapanis | null>(null); const [m, setM] = useState('');
  useEffect(() => { setV(null); setM(''); void istek<Kapanis>(`/ticari/kapanis?donem=${d}`).then(setV).catch((e) => setM(e.message)); }, [d]);
  return <>
    <h1>Tahsilat ve Kapanış</h1>
    <MaliErkenUyarilar />
    <TahsilatIzleme />
    <FaturasizIsler />
    <div className="bolum">Mali Kapanış Bekleyen Dosyalar</div>
    {m && <div className="hata" role="alert">{m}</div>}
    {v && <>
      {v.bekleyen.length === 0 ? <Bos m="Teknik kapanışı yapılıp mali kapanışı bekleyen dosya bulunmamaktadır." adim="Teknik kapanışı yapılan dosya mali kapanışınız için burada görünür." /> : v.bekleyen.map((x) => <div key={x.kimlik} className={`ozet kart-sol${x.durum === 'Uyarı' ? ' hata' : ''}`}>
        <div className="ust2"><b>{x.dosyaNo}</b><Rozet s={x.durum === 'Süresinde' ? 'yesil' : x.durum === 'Uyarı' ? 'kirmizi' : 'sari'} c={`${x.isGunu.toLocaleString('tr-TR')} İş Günü`} /></div>
        <div className="not">Teknik kapanıştan bu yana · Hedef {v.hedef}, uyarı {v.uyari} iş günü</div></div>)}
      <div className="bolum">Dönemde Kapanan</div>
      <Donem d={d} set={setD} />
      <Satir et="Mali Kapanış Süresi" deger={`${v.kapanan.adet} dosya · Ortalama ${v.kapanan.ortalamaIsGunu === null ? '—' : `${v.kapanan.ortalamaIsGunu.toLocaleString('tr-TR')} iş günü`} · Hedef ${v.hedef} iş günü`} uyari={v.kapanan.ortalamaIsGunu !== null && v.kapanan.ortalamaIsGunu > v.hedef ? 'Hedef Aşıldı' : null} />
    </>}
  </>;
}

interface Faturasiz { kaynak_turu: string; no: string; dosya_no: string; neden: string; esas_tarih: string; kur: number; kur_tarihi: string; tutar_eur: number; zaman: string }
const tr = (x: string) => x.split('-').reverse().join('.');
/** YG-1482: müşteri faturası doğmayan işte firma ve tedarikçiye giden fatura düzenleme bildirimleri (esas tarih ve önceki iş günü kuru). */
function FaturasizIsler() {
  const [l, setL] = useState<Faturasiz[] | null>(null);
  useEffect(() => { void istek<Faturasiz[]>('/faturasiz-is').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  return <details><summary>Faturasız İş Bildirimleri ({l.length})</summary>
    {l.length === 0 ? <Bos m="Faturasız iş bildirimi bulunmamaktadır." adim="Garanti işi veya müşteri faturası kesilmeden kapanan dosyada teknik kabul (teslim) olduğunda burada görünür." />
      : l.map((x) => <div key={`${x.kaynak_turu}-${x.no}`} className="ozet">{x.no} · {x.dosya_no} · {x.neden} · Esas tarih {tr(x.esas_tarih)} · Kur {String(x.kur).replace('.', ',')} ({tr(x.kur_tarihi)}) · {eur(x.tutar_eur)}</div>)}
  </details>;
}

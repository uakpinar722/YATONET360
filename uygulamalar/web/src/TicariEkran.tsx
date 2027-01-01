import { useEffect, useState } from 'react';
import { noBolme } from './DosyaNo';
import { Aciklama, ay } from './Aciklama';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { eur, dosyaEt } from './bicim';
import { Bos, MaliErkenUyarilar, Rozet, TahsilatIzleme } from './Bugun';
import { Cubuklar, Doluluk, IlerlemeCubugu, KpiKutu, RENK, Sutunlar } from './Grafik';
import { Bolum, Talimat } from './BolumAciklama';
import { KonuSayfasi } from './SiradakiAdim';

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
type Kapanis = { donem: string; hedef: number; uyari: number; bekleyen: { kimlik: string; dosyaNo: string; yat?: string | null; isGunu: number; durum: string }[]; kapanan: { adet: number; ortalamaIsGunu: number | null } };

const oncekiAy = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth() - 1, 1)).toISOString().slice(0, 7); };
const yuzde = (x: number | null) => (x === null ? '—' : `%${x.toLocaleString('tr-TR')}`);
const Donem = ({ d, set }: { d: string; set: (x: string) => void }) => <><label htmlFor="tic-donem">Dönem</label><input id="tic-donem" type="month" value={d} onChange={(e) => e.target.value && set(e.target.value)} /></>;

/** YG-1613: Ticari İşler Direktörü "Göstergeler ve Bütçe" ekranı. */
export function GostergelerButce() {
  const [d, setD] = useState(oncekiAy()); const [v, setV] = useState<Gosterge | null>(null); const [m, setM] = useState('');
  useEffect(() => { setV(null); setM(''); void istek<Gosterge>(`/ticari/gostergeler?donem=${d}`).then(setV).catch((e) => setM(e.message)); }, [d]);
  const [birim, setBirim] = useState<string | null>(null);
  if (!v && m) return null; // MOD-1: göstergeler yalnız yetkili role; mali bölümler aynı sayfada kendi yetkileriyle görünür
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  // CEO 11.12.2026: özet kutuları, halka ve çubuk grafikler, bütçede doluluk çubuğu ve birim ayrıntısı.
  return <>
    <div className="donem-secimi"><Donem d={d} set={setD} /></div>
    {m && <div className="hata" role="alert">{m}</div>}
    {v && <>
      <div className="kpi-satiri">
        <KpiKutu et="Teklif Dönüşümü" deger={yuzde(v.teklif.oran)} alt={`Hedef %${v.teklif.hedef}`} oran={v.teklif.oran} hedef={v.teklif.hedef} ton={v.teklif.oran === null ? 'lac' : v.teklif.oran >= v.teklif.hedef ? 'yesil' : v.teklif.uyari ? 'kirmizi' : 'sari'} />
        <KpiKutu et="Faturalanan Gelir" deger={eur(v.butce.gelir)} alt={`${v.butce.yil} Yılı`} ton="brz" />
        <KpiKutu et="Tahsil Edilen" deger={eur(v.sigortaTahsilat.tahsilEur)} alt={`${v.sigortaTahsilat.tahsilatAdedi} Sigorta Tahsilatı`} ton="yesil" />
        <KpiKutu et="Açık Alacak" deger={eur(v.sigortaTahsilat.acikEur)} alt={v.sigortaTahsilat.vadeyiGecen ? `${v.sigortaTahsilat.vadeyiGecen} Vadesi Geçen` : 'Vadesi Geçen Yok'} ton={v.sigortaTahsilat.vadeyiGecen ? 'kirmizi' : 'lac'} />
      </div>
      <Bolum b="Teklif Dönüşümü" />
      <div className="grafik-kart">
        <div className="gk-sol">
          <div className="gk-baslik">Dönem Dönüşümü{v.teklif.uyari && <Rozet s="kirmizi" c="%60 Altı" />}</div>
          <div className="gk-degerler">
            <div><span>Gönderilen</span><b>{v.teklif.gonderilen.toLocaleString('tr-TR')}</b></div>
            <div><span>Onaylanan</span><b>{v.teklif.onaylanan.toLocaleString('tr-TR')}</b></div>
            <div><span>Üç Aylık Ortalama</span><b>{yuzde(v.teklif.ucAylik)}</b></div>
            <div><span>Hedef</span><b>%{v.teklif.hedef}</b></div>
          </div>
          <div className="gk-alt-baslik">Kayıp Nedenleri</div>
          <Cubuklar veri={[{ et: 'Reddedilen', deger: v.teklifKaybi.reddedilen, renk: RENK.kirmizi }, { et: 'Süresi Dolan', deger: v.teklifKaybi.suresiDolan, renk: RENK.sari }, { et: 'Teknik Ret', deger: v.teknikRet.adet, renk: RENK.turuncu }, { et: 'Ticari Kayıp', deger: v.ticariKayip.adet, renk: RENK.brz }]} />
          {/* CEO 30.12.2026: kayıp tutarları düz yazı yerine ayrı, etiketli kutucuklar */}
          <div className="gk-kayip"><div className="gkk gkk-turuncu"><span>Teknik Ret Tutarı</span><b>{eur(v.teknikRet.tutarEur)}</b><small>{v.teknikRet.kismiOnay ? `${v.teknikRet.kismiOnay} Kısmi Onay` : 'Kısmi Onay Yok'}</small></div><div className="gkk gkk-brz"><span>Ticari Kayıp Tutarı</span><b>{eur(v.ticariKayip.tutarEur)}</b><small>{v.ticariKayip.adet ? `${v.ticariKayip.adet} Teklif` : 'Kayıp Yok'}</small></div></div>
        </div>
        <div className="gk-sag"><IlerlemeCubugu et="Dönüşüm" oran={v.teklif.oran} hedef={v.teklif.hedef} uyari={60} aciklama={`Onaylanan teklifin gönderilen teklife oranı · Hedef %${v.teklif.hedef}`} /></div>
      </div>
      <div className="grafik-kart tek"><div className="gk-baslik">Ücret Bandı Toplantısı</div><div className="gk-degerler"><div><span>Durum</span><b>{v.ucretBandi.durum}</b></div><div><span>Bant Sayısı</span><b>{v.ucretBandi.bantSayisi}</b></div><div><span>Son Gözden Geçirme</span><b>{v.ucretBandi.sonGozdenGecirme ? new Date(v.ucretBandi.sonGozdenGecirme).toLocaleDateString('tr-TR') : '—'}</b></div></div></div>
      <Bolum b="Bütçe" ad={`Bütçe · ${v.butce.yil}${v.butce.durum ? ` · ${v.butce.durum}` : ''}`} />
      {v.butce.satir.length === 0 ? <Bos m="Bu yıl için bütçe kaydı bulunmamaktadır." adim="Yılın bütçesi onaylandığında burada görünür." /> : <>
        <div className="kpi-satiri">
          <KpiKutu et="Yıllık Bütçe" deger={eur(v.butce.toplam.butce)} ton="lac" />
          <KpiKutu et="Gerçekleşen" deger={eur(v.butce.toplam.gerceklesen)} alt={v.butce.toplam.butce ? `%${Math.round((v.butce.toplam.gerceklesen / v.butce.toplam.butce) * 100)} Kullanıldı` : 'Bütçe Tanımsız'} ton={v.butce.toplam.butce && v.butce.toplam.gerceklesen > v.butce.toplam.butce ? 'kirmizi' : 'brz'} />
          <KpiKutu et="Faturalanan Gelir" deger={eur(v.butce.gelir)} ton="yesil" />
        </div>
        {/* BGR-3 (CEO 24.12.2026): yıllık bütçe, gerçekleşen gider ve faturalanan gelir aynı ölçekte çubuk grafikte. */}
        {(() => { const b = v.butce; const enb = Math.max(1, b.toplam.butce, b.toplam.gerceklesen, b.gelir); const w = (n: number) => `${Math.round((n / enb) * 100)}%`; const net = b.gelir - b.toplam.gerceklesen;
          return <div className="bgr"><div className="bgr-kutu"><div className="bgr-baslik">Bütçe, Gider ve Gelir · {b.yil}</div>
            {([['Yıllık Bütçe', b.toplam.butce, 'butce'], ['Gerçekleşen Gider', b.toplam.gerceklesen, b.toplam.butce && b.toplam.gerceklesen > b.toplam.butce ? 'asim' : 'gercek'], ['Faturalanan Gelir', b.gelir, 'gelir']] as const).map(([et, n, s]) => <div key={et} className="bgr-satir"><span className="bgr-et">{et}</span><div className="bgr-cubuklar"><span className={`bgr-cubuk ${s}`} style={{ width: w(n) }}><i>{eur(n)}</i></span></div></div>)}
            <div className={`bgr-net ${net < 0 ? 'eksi' : ''}`}>Gelir − Gider: <b>{eur(net)}</b>{!b.toplam.butce && <span className="bgr-not"> · Bütçe onaylanınca kullanım oranı da görünür.</span>}</div></div></div>; })()}
        <div className="tablo"><STablo className="butce-tablo"><thead><tr><th>Birim</th><th>Yıllık Bütçe</th><th>Dönem Bütçesi</th><th>Gerçekleşen</th><th>Kullanım</th></tr></thead>
          <tbody>{v.butce.satir.map((x) => <tr key={x.birim} className={`tiklanir${x.asim ? ' gecikti' : ''}${birim === x.birim ? ' secili' : ''}`} tabIndex={0} onClick={() => setBirim(birim === x.birim ? null : x.birim)} onKeyDown={(e) => { if (e.key === 'Enter') setBirim(birim === x.birim ? null : x.birim); }}>
            <td data-ad="Birim"><span className="bt-birim">{x.birim}</span>{x.asim && <Rozet s="kirmizi" c="%10 Aşım" />}</td><td data-ad="Yıllık Bütçe">{eur(x.butce)}</td><td data-ad="Dönem Bütçesi">{eur(x.donemButcesi)}</td><td data-ad="Gerçekleşen"><b>{eur(x.gerceklesen)}</b></td>
            <td data-ad="Kullanım" className="bt-kullanim"><Doluluk oran={x.donemButcesi ? Math.round((x.gerceklesen / x.donemButcesi) * 100) : null} /><span>{x.donemButcesi ? `%${Math.round((x.gerceklesen / x.donemButcesi) * 100)}` : 'Bütçe Yok'}</span></td></tr>)}</tbody></STablo></div>
        <Aciklama>Ayrıntı için birime tıklayınız.</Aciklama>
        {birim && <BirimAyrinti yil={v.butce.yil} birim={birim} ay={AY} kapat={() => setBirim(null)} />}
      </>}
      <Bolum b="Sigorta Tahsilatı ve Mutabakat" />
      <div className="kpi-satiri">
        <KpiKutu et="Dönemde Tahsil Edilen" deger={eur(v.sigortaTahsilat.tahsilEur)} alt={`${v.sigortaTahsilat.tahsilatAdedi} Tahsilat`} ton="yesil" />
        <KpiKutu et="Ortalama Tahsil Süresi" deger={v.sigortaTahsilat.ortalamaGun === null ? '—' : `${v.sigortaTahsilat.ortalamaGun.toLocaleString('tr-TR')} Gün`} alt={`Vade ${v.sigortaTahsilat.vadeGun} Gün`} ton={v.sigortaTahsilat.ortalamaGun !== null && v.sigortaTahsilat.ortalamaGun > v.sigortaTahsilat.vadeGun ? 'kirmizi' : 'lac'} />
        <KpiKutu et="Mutabakat Raporu" deger={`${v.mutabakat.gonderilen} / ${v.mutabakat.toplam}`} alt={v.mutabakat.geciken ? `${v.mutabakat.geciken} Rapor Gecikti` : 'Gönderilen / Toplam'} ton={v.mutabakat.geciken ? 'kirmizi' : 'yesil'} />
      </div>
      <Bolum b="Aylık Mali Sonuç" />
      <div className="grafik-kart tek"><div className="gk-baslik">Dönem Sonu Açık Tutarlar</div>
        <Cubuklar bicim={eur} veri={[{ et: 'Faturalanmamış İş', deger: v.maliSonuc.faturalanmamisIs, renk: RENK.sari }, { et: 'Tahsil Edilmemiş', deger: v.maliSonuc.tahsilEdilmemis, renk: RENK.kirmizi }, { et: 'Firmaya Ödenmemiş', deger: v.maliSonuc.firmayaOdenmemis, renk: RENK.lac }]} /></div>
    </>}
  </>;
}

type BirimAyrintisi = { butce: number; gerceklesen: number; aylik: number[]; kaynaklar: { kaynak: string; tutar: number; adet: number }[]; enBuyuk: { kaynak: string; tarih: string; aciklama: string; tutar: number }[] };
/** CEO 11.12.2026: bütçe birim ayrıntısı; aylık gerçekleşme, kaynak dağılımı ve en büyük on kalem. */
function BirimAyrinti({ yil, birim, ay, kapat }: { yil: number; birim: string; ay: string[]; kapat: () => void }) {
  const [v, setV] = useState<BirimAyrintisi | null>(null); const [h, setH] = useState('');
  useEffect(() => { setV(null); setH(''); void istek<BirimAyrintisi>(`/ticari/butce-birim?yil=${yil}&birim=${encodeURIComponent(birim)}`).then(setV).catch((e) => setH(e.message)); }, [yil, birim]);
  return <div className="grafik-kart tek birim-ayrinti" role="region" aria-label={`${birim} ayrıntısı`}>
    <div className="gk-baslik">{birim} · {yil}<button type="button" className="btn2 kucuk hayir" onClick={kapat}>Kapat</button></div>
    {h && <div className="hata" role="alert">{h}</div>}
    {v && <>
      <div className="gk-degerler"><div><span>Yıllık Bütçe</span><b>{eur(v.butce)}</b></div><div><span>Gerçekleşen</span><b>{eur(v.gerceklesen)}</b></div><div><span>Kalan</span><b>{eur(v.butce - v.gerceklesen)}</b></div></div>
      <div className="gk-alt-baslik">Aylık Gerçekleşme</div>
      <Sutunlar veri={v.aylik} etiketler={ay} bicim={eur} vurgu={new Date().getMonth()} />
      {v.kaynaklar.length > 0 && <><div className="gk-alt-baslik">Kaynağa Göre</div><Cubuklar bicim={eur} veri={v.kaynaklar.map((k) => ({ et: `${k.kaynak} (${k.adet})`, deger: k.tutar }))} /></>}
      <div className="gk-alt-baslik">En Büyük Kalemler</div>
      {v.enBuyuk.length === 0 ? <Bos m="Bu birimde yıl içinde gerçekleşen kalem bulunmamaktadır." adim="Onaylanan masraf fişi, teslim alınan idari sipariş veya doğrulanan hakediş burada görünür." /> : <div className="tablo"><STablo className="kartli bk-kalem tka-tablo" kutu={false}><thead><tr><th>Tarih</th><th>Kaynak</th><th>Açıklama</th><th className="tutar">Tutar</th></tr></thead>
        <tbody>{v.enBuyuk.map((k, i) => <tr key={i}><td>{k.tarih.split('-').reverse().join('.')}</td><td><em className="rozet lac">{k.kaynak}</em></td><td>{k.aciklama}</td><td className="tutar"><b>{eur(k.tutar)}</b></td></tr>)}</tbody></STablo></div>}
    </>}
  </div>;
}

/** YG-1613: Ticari İşler Direktörü "Tahsilat ve Kapanış" ekranı; vadesi geçen faturalar ve yazılı ihtar, mali kapanış süresi (hedef 10, uyarı 15 iş günü). */
/** EKS-3 (CEO 19.12.2026): sayfa KonuSayfasi ile kurulur; Mali Erken Uyarılar ve Faturasız İş Bildirimleri uç noktalarının sunucuda açık olduğu rollerde yüklenir. */
export function TahsilatKapanis() {
  return <KonuSayfasi baslik="Tahsilat ve Kapanış" sayfa="tickapanis" yonlendirme="Bölüm başlığına basarak açınız; vadesi geçen faturalar, faturasız işler ve mali kapanış bekleyen dosyalar ayrı bölümlerdedir." bolumler={[
    { b: 'Mali Erken Uyarılar', el: <MaliErkenUyarilar />, roller: ['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü'] },
    { b: 'Tahsilat', el: <TahsilatIzleme /> },
    { b: 'Faturasız İş Bildirimleri', el: <FaturasizIsler />, roller: ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Uzmanı'], acik: true },
    { b: 'Mali Kapanış Bekleyen Dosyalar', el: <MaliKapanis /> },
  ]} />;
}

function MaliKapanis() {
  const [d, setD] = useState(oncekiAy()); const [v, setV] = useState<Kapanis | null>(null); const [m, setM] = useState('');
  useEffect(() => { setV(null); setM(''); void istek<Kapanis>(`/ticari/kapanis?donem=${d}`).then(setV).catch((e) => setM(e.message)); }, [d]);
  return <>
    <Bolum b="Mali Kapanış Bekleyen Dosyalar" />
    {m && <div className="hata" role="alert">{m}</div>}
    {v && <>
      {v.bekleyen.length === 0 ? <Bos m="Teknik kapanışı yapılıp mali kapanışı bekleyen dosya bulunmamaktadır." adim="Teknik kapanışı yapılan dosya mali kapanışınız için burada görünür." /> : v.bekleyen.map((x) => <div key={x.kimlik} className={`ozet kart-sol${x.durum === 'Uyarı' ? ' hata' : ''}`}>
        <div className="ust2"><b>{noBolme(dosyaEt(x.dosyaNo, x.yat))}</b><Rozet s={x.durum === 'Süresinde' ? 'yesil' : x.durum === 'Uyarı' ? 'kirmizi' : 'sari'} c={`${x.isGunu.toLocaleString('tr-TR')} İş Günü`} /></div>
        <Aciklama>{`Teknik kapanıştan bu yana · Hedef ${ay(v.hedef)}, uyarı ${ay(v.uyari)} iş günü`}</Aciklama></div>)}
      <Bolum b="Dönemde Kapanan" />
      <div className="donem-secimi"><Donem d={d} set={setD} /></div>
      <div className="grafik-kart dikey">{/* CEO 11.12.2026: değerler alt alta, sağda büyük halka */}
        <div className="gk-sol"><div className="gk-baslik">Mali Kapanış Süresi</div>
          <div className="gk-degerler"><div><span>Kapanan Dosya</span><b>{v.kapanan.adet.toLocaleString('tr-TR')}</b></div><div><span>Ortalama</span><b>{v.kapanan.ortalamaIsGunu === null ? '—' : `${v.kapanan.ortalamaIsGunu.toLocaleString('tr-TR')} İş Günü`}</b></div><div><span>Hedef</span><b>{v.hedef} İş Günü</b></div><div><span>Uyarı Eşiği</span><b>{v.uyari} İş Günü</b></div><div><span>Bekleyen</span><b>{v.bekleyen.length.toLocaleString('tr-TR')}</b></div></div>
          {v.bekleyen.length > 0 && <><div className="gk-alt-baslik">Bekleyenlerin Durumu</div><Cubuklar veri={[{ et: 'Süresinde', deger: v.bekleyen.filter((x) => x.durum === 'Süresinde').length, renk: RENK.yesil }, { et: 'Hedef Aşıldı', deger: v.bekleyen.filter((x) => x.durum !== 'Süresinde' && x.durum !== 'Uyarı').length, renk: RENK.sari }, { et: 'Uyarı', deger: v.bekleyen.filter((x) => x.durum === 'Uyarı').length, renk: RENK.kirmizi }]} /></>}</div>
        <div className="gk-sag"><IlerlemeCubugu et="Uyarı Eşiğine Göre" oran={v.kapanan.ortalamaIsGunu === null ? null : Math.min(100, Math.round((v.kapanan.ortalamaIsGunu / v.uyari) * 100))} aciklama={`Ortalama kapanış süresinin uyarı eşiğine oranı · Hedef ${v.hedef} iş günü`} /></div>
      </div>
    </>}
  </>;
}

interface Faturasiz { kaynak_turu: string; no: string; dosya_no: string; yat_adi?: string | null; neden: string; esas_tarih: string; kur: number; kur_tarihi: string; tutar_eur: number; zaman: string }
const tr = (x: string) => x.split('-').reverse().join('.');
/** YG-1482: müşteri faturası doğmayan işte firma ve tedarikçiye giden fatura düzenleme bildirimleri (esas tarih ve önceki iş günü kuru). */
function FaturasizIsler() {
  const [l, setL] = useState<Faturasiz[] | null>(null);
  useEffect(() => { void istek<Faturasiz[]>('/faturasiz-is').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  return <details><summary>Faturasız İş Bildirimleri ({l.length})</summary><Talimat b="Faturasız İş Bildirimleri" />
    {l.length === 0 ? <Bos m="Faturasız iş bildirimi bulunmamaktadır." adim="Garanti işi veya müşteri faturası kesilmeden kapanan dosyada teknik kabul (teslim) olduğunda burada görünür." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">No</th><th className="sut-dar">Dosya No</th><th>Neden</th><th className="sut-dar">Esas Tarih</th><th className="tutar">Kur</th><th className="sut-dar">Kur Tarihi</th><th className="tutar">Tutar</th></tr></thead>
        <tbody>{l.map((x) => <tr key={`${x.kaynak_turu}-${x.no}`}><td data-ad="No" className="sut-dar"><b>{x.no}</b></td><td data-ad="Dosya No" className="sut-dar">{dosyaEt(x.dosya_no, x.yat_adi)}</td><td data-ad="Neden">{x.neden}</td><td data-ad="Esas Tarih" className="sut-dar">{tr(x.esas_tarih)}</td><td data-ad="Kur" className="tutar">{String(x.kur).replace('.', ',')}</td><td data-ad="Kur Tarihi" className="sut-dar">{tr(x.kur_tarihi)}</td><td data-ad="Tutar" className="tutar">{eur(x.tutar_eur)}</td></tr>)}</tbody></STablo></div>}
  </details>;
}

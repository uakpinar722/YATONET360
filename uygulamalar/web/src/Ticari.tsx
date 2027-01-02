import { Blok } from './SiradakiAdim';
import { etkinDil, yerel } from './ceviri';
import { noBolme } from './DosyaNo';
import { Sarmal } from './DisAna';
import { DigerGirdi } from './DigerGirdi';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { DurumSatiri, SonucSatiri, hataIletisi } from './DurumSatiri';
import { Aciklama, ay } from './Aciklama';
import { DigerKisiselIslemlerim, Taleplerim } from './IdariTalebim';
import { IsKurallari } from './IsKurallari';
import { KartelaMiktarSecici, type KartelaMiktar } from './KartelaGoruntule';
import { FiyatUyarisi, KALEM_TURU, KesifPaketiFirma, KesifPaketiKontrol, TurOzeti } from './KesifPaketi';
import { OnarimTaslagi } from './OnarimTaslagi';
import { STablo, durumRenk } from './SiraliTablo';
import { AylikMutabakat } from './Mutabakat';
import { Bos } from './Bos';
import { AcilSonucFirma } from './AcilSonuc';
import { AD } from './AlanDeger';
import { EksikSatiri, ilkEksigeGit } from './Eksik';
import { isEmriAdi, isEmriAdli, isEmriTurAdi, kayitAdi, kayitSiraEki as kayitSira } from './Yazim';
import { PdfBag } from './PdfBag';
import { BolgeGorunumu } from './HasarBolgesi';
import { NedenMetinleri } from './Neden';
import { ImzaBeyani } from './ImzaBeyani';
import { Paydaslar } from './Paydaslar';
import { KapasiteIstisnaIste } from './KapasiteIstisnasi';
import { Izlenebilirlik, TicariBekletme } from './IsEmriBag';
import { ArayuzMetni } from './ArayuzMetni';
import { OnayaGonder } from './Dugme';
import { SigortaPanel } from './SigortaPanel';
import { EksperAna, EksperBolumu, eksperSonucBirak } from './Eksper';
import { ArizaBildir } from './Broker';
import { OdemeTakvimi } from './OdemeTakvimi';
import { eur, miktar as miktarYaz, sayiOku, tarih as gunBicim, tarih, isoZaman, tarihSaat, dosyaEt, digerEksik } from './bicim';
import { TevkifatListesi } from './Tevkifat';
import { SigortaDosyaAyrinti, SigortaIhbar, SigortaMutabakat, SigortaTalimat } from './SigortaIhbar';
import { OdemeYatSahibine } from './OdemeYatSahibine';
import { Fragment, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { IkYonetimi, PersonelIslemlerim } from './Ik';
import { istek, type Ben } from './api';
import { useAyrintiGecmisi } from './ayrintiGecmisi';
import { bolumAc, useDisHedef } from './DosyaBag';
import { TaslakNotu, taslakTemizle, useTaslakDurum } from './taslak'; // DMO-6
import { YAZISMA_DOSYA } from './Iletisim';
import { BelgeSec, belgeYukle } from './Kalite';
import { Seyahat } from './Seyahat';
import { KartelaResmiEtiket } from './ResmiOnay';
import { TicariAtamaBekleyenler } from './TicariAtama';
import { TopluOdeme } from './TopluOdeme';
import { IdariTalep } from './IdariTalep';
import { IdariAna } from './IdariAna';
import { GecisUcretleri } from './Rota';
import { SurumHizmet } from './SurumHizmet';
import { DurumSozlugu } from './DurumSozlugu';
import { PersonelEk } from './PersonelEk';
import { PoliceListesi } from './FirmaPolice';
import { OlcumKapsami, PersonelKarne } from './PersonelKarne';
import { MemnuniyetGorusme } from './Memnuniyet';
import { MusteriAnaKaydi } from './MusteriAnaKaydi';
import { FaturaTakipFormu } from './FaturaTakipFormu';
import { Guvenlik } from './Guvenlik';
import { YetkiMatrisi } from './YetkiMatrisi';
import { BolgeKatsayisi } from './BolgeKatsayisi';
import { KdvIade } from './GarantiMali';
import { ArsivListesi } from './ArsivFirma';
import { KurFarkiArsivi, MuhasebeGelenFatura, OdemeBaglantisi } from './TicariBaglanti';
import { CeoYazisma } from './CeoYazisma';
import { BankaHesaplari, SirketBilgileri } from './DestekHatti';
import { DegisiklikBiletleri, EtikBildirim, ErisimEnvanteri, ErisimInceleme, ErisimKapatma, IcDenetim, OzDenetim } from './ErisimEtik';
import { KurumTalepleri, GelenTalepler } from './KurumTalebi';
import { UcretBandi } from './UcretBandi';
import { KilitRoller } from './KilitRol';
import { DenetimPlani, ResmiGazete, SosyalMedya, HukukiMetinler } from './DenetimUyum';
import { DisaAktarim } from './DisaAktarim';
import { GeriYukleme, YedekIslemTalebi } from './GeriYukleme';
import { EpostaHesaplari } from './EpostaHesaplari';
import { Varliklar } from './Varlik';
import { YonetimRaporu } from './YonetimRaporu';
import { IcDenetimOrneklem, YonetimEkleri } from './YonetimEkleri';
import { RaporKatalogu } from './RaporKatalogu';
import { Analiz, VeriProfili } from './Analiz';
import { MasterPlan, UyumMatrisi } from './MasterPlan';
import { SigortaPerformans } from './SigortaPerformans';
import { OnMuhasebeRaporlari, SatisGorusmeleri, YonetimDegerlendirmesi } from './YonetimTakip';
import { SistemIzleme } from './SistemIzleme';
import { Kapasite } from './Kapasite';
import { EntegrasyonEnvanteri } from './EntegrasyonEnvanteri';
import { SahiplikDevri, VeriKalitesi } from './VeriKalitesi';
import { SureklilikOrtam } from './SureklilikOrtam';
import { IslemAramaKutusu } from './IslemAramaKutusu';
import { FotografListesi } from './FotografListesi';
import { TarafSecici } from './KayitSecici';
import { ListeKutusu, ResmiListeSecimi } from './ListeKutusu';
import { HaberDuyurusu, IstifaBildirimi, IzinBakiyesi, OzelAracOnayi } from './PersonelTalepleri';
import { IsletmeGideri } from './IsletmeGideri';
import { IslemKatalogu } from './IslemKatalogu';
import { TeklifMadde } from './TeklifMadde';
import { FormKatalogu } from './FormKatalogu';
import { SablonMetinleri } from './SablonMetinleri';
import { SozlesmeTakip } from './SozlesmeTakip';
import { NakitTahmini } from './NakitTahmini';
import { GorevEsikleri, YonetimPanosu } from './YonetimPanosu';
import { EntegrasyonKarantina, Entegrasyonlar, SaglayiciBaglantilari } from './Entegrasyon';
import { SantralDahilileri, SonGelenAramalar } from './Santral';
import { KartelaNorm } from './KartelaNorm';
import { TopluDuzeltme } from './TopluDuzeltme';
import { Kesinti } from './Kesinti';
import { FirmaHaritasi } from './FirmaHaritasi';
import { OperasyonHaritasi } from './OperasyonHaritasi';
import { KurtarmaIslerimFirma } from './KurtarmaSonuc';
import { DestekBolumu, DigerBolum, DisAnaKabi, DisGeri, DosyaListesi, SiradakiIsiniz, durumCumlesi, kadar, type DisIs, type DisSatir } from './DisAna';
import { AcilDugmesi, PortalToplantilar } from './Portal';
import { ProblemBulgu, VeriEnvanteri, VeriSozlugu } from './VeriUyum';
import { FisAsliTeslim, MenfaatBildir, MenfaatListesi } from './MenfaatMasraf';
import { ProsesFirma } from './Proses';
import { GenelForm } from './GenelForm';
import { YontemRaporuFirma } from './YontemRaporu';
import { KatalogKuyrugu } from './KatalogKuyrugu';
import { KartelaOnerileri } from './KartelaOnerileri';
import { DosyaEkIslemler, FirmaAcilIslemleri, ButceDonemi, FirmaKapsamaRaporu, KartelaMaliyet, KurumBelgeleri, YurtDisiFirmaTalebi, MaliParametreler, MutabakatRaporlari, TatilTakvimi, YasalAyipRaporu } from './DosyaEk';
import { IbanTeyit, KarneParametreleri, NobetCizelge, NobetTeknikTaraf } from './Sicil';
import { SozlesmeSureleri } from './SozlesmeSureleri';
import { EkipKarti, GecikmeBildirimi, GUNLUK_SEC, ParcaVeTeslim, SahaKayitlari } from './Portallar';
import { OnayYetkisi } from './Nitelik';
import { IkizGorevler } from './IkizGorev';
import { Bolum, SoruIpucu, Talimat } from './BolumAciklama';
import { CeoAdinaSaglayici } from './CeoAdina';
import { dugmeRenk } from './dugmeRenk';
import { Rozet, type BugunVeri } from './Bugun';
import { AdimAdim, KonuKatla, KonuSayfasi, OturumBaglami, SiradakiAdim, Zorunlu, bekleyenSayilari, bolumeGit, sayfayaGit, useIlkOn, type Adim } from './SiradakiAdim';
import { GostergelerButce } from './TicariEkran';
import { DosyaHaritasi, KonumPlani } from './IsGorunumu';
import { RamakKalaFormu } from './RamakKala';
import { OnayKoduYardim } from './DenemeKodu';
import { gecerliSecim, izinliIsEmriTurleri } from './isEmriTurleri';

/** YG-202: gerçekleşen teslimlerden ortalama tedarik süresi. */
function TedarikSuresi({ id }: { id: string }) {
  const [q, setQ] = useState(''); const [l, setL] = useState<{ parcaNo: string; ad: string; adet: number; gun: number }[] | null>(null); const [hata, setHata] = useState('');
  return (
    <div>
      <label htmlFor={`ts-${id}`}>Tahmini Tedarik Süresi: Parça No veya Adı</label><input id={`ts-${id}`} value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn2 kucuk" disabled={q.trim().length < 2} onClick={() => { setHata(''); void istek<NonNullable<typeof l>>(`/dosya/${id}/tedarik-suresi?parca=${encodeURIComponent(q)}`).then(setL).catch((x) => setHata((x as Error).message)); }}>Süreyi Göster</button>
      <SonucSatiri hata={hata} />
      {l && l.length === 0 && <Bos m="Bu parça için gerçekleşen teslim kaydı bulunmamaktadır." adim="Parça teslim alındığında süre burada hesaplanır." />}
      {l && l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Parça No</th><th>Parça Adı</th><th className="tutar">Ortalama Süre</th><th className="sayi">Teslim Sayısı</th></tr></thead><tbody>{l.map((x) => <tr key={x.parcaNo}><td data-ad="Parça No" className="sut-dar"><b>{x.parcaNo}</b></td><td data-ad="Parça Adı">{x.ad}</td><td data-ad="Ortalama Süre" className="tutar">{String(x.gun).replace('.', ',')} Gün</td><td data-ad="Teslim Sayısı" className="sayi">{x.adet}</td></tr>)}</tbody></STablo></div>}
    </div>
  );
}

/** YG-1434: teslim eden sırası (Teknik Uzman → Saha Koordinatörü → Çözüm Ortağı ekip lideri); seçenekler sıradaki ilk dolu gruptan gelir. */
function TeslimEdenSec({ dosya, deger, degisti }: { dosya: string; deger: string; degisti: (v: string) => void }) {
  const [a, setA] = useState<{ rol: string | null; kisiler: { kullanici: string; ad: string }[] } | null>(null);
  useEffect(() => { void istek<typeof a>(`/dosya/${dosya}/teslim-eden-adaylari`).then(setA).catch(() => setA(null)); }, [dosya]);
  if (!a?.rol) return null;
  return <><label htmlFor="tk-te">Teslim Eden ({a.rol})</label><select id="tk-te" value={deger} onChange={(e) => degisti(e.target.value)}><option value="">{a.kisiler[0]?.ad ?? 'Seçiniz'}</option>{a.kisiler.slice(1).map((x) => <option key={x.kullanici} value={x.kullanici}>{x.ad}</option>)}</select>
    {a.rol === 'Çözüm Ortağı Ekip Lideri' && <Aciklama>Teslimi ekip lideri LGM adına yapar; teslimi Dosya Sorumlusu başlatır.</Aciklama>}</>;
}

/** YG-1379: onaylayan yetkili Ek-3 / Ek-2 listesinden seçilir; listede yoksa "Diğer" ve açıklama; liste yoksa ad yazılır. */
function YetkiliSec({ no, dosya, yetkili, setYetkili }: { no: string; dosya: string; yetkili: string; setYetkili: (x: string) => void }) {
  const [l, setL] = useState<{ ad: string; gorev: string | null }[] | null>(null); const [diger, setDiger] = useState(false);
  useEffect(() => { void istek<{ ad: string; gorev: string | null }[]>(`/dosya/${dosya}/sigorta-onay-yetkilileri`).then(setL).catch(() => setL([])); }, [dosya]);
  if (!l) return null;
  if (!l.length) return <><label htmlFor={`y-${no}`}>Onaylayan Yetkili</label><input id={`y-${no}`} value={yetkili} onChange={(e) => setYetkili(e.target.value)} /></>;
  return <><label htmlFor={`y-${no}`}>Onaylayan Yetkili</label><select id={`y-${no}`} value={diger ? 'Diğer' : yetkili} onChange={(e) => { setDiger(e.target.value === 'Diğer'); setYetkili(e.target.value === 'Diğer' ? '' : e.target.value); }}><option value="">Seçiniz</option>{l.map((x) => <option key={x.ad} value={x.ad}>{x.ad}{x.gorev ? ` · ${x.gorev}` : ''}</option>)}<option>Diğer</option></select>
    {diger && <><label htmlFor={`ya-${no}`}>Diğer Yetkili (Ad, Görev ve Dayanak)</label><input required id={`ya-${no}`} value={yetkili.replace(/^Diğer: /, '')} onChange={(e) => setYetkili(e.target.value.trim() ? `Diğer: ${e.target.value}` : '')} /></>}</>;
}

const KURUMSAL = 'Sözleşmede Tanımlı Kurumsal E-posta';
/** T3-115: yazılı onayın kanalı seçilmiş olmalı; "YATONET 360" yazılı onay kanalı değildir. */
const yaziliKanal = (k: string) => Boolean(k) && k !== 'YATONET 360';
/** YG-218, YG-219, YG-221: telefon ve WhatsApp kanal sayılmaz; e-posta onayında gönderen adres Ek-2 listesiyle denetlenir. */
function OnayKanali({ no, id, kanal: kanal0, setKanal, yetkili, setYetkili, gonderen, setGonderen, belge, setBelge, belgeli, eksper }: { eksper?: boolean; belgeli?: boolean; no: string; id: string; kanal: string; setKanal: (x: string) => void; yetkili: string; setYetkili: (x: string) => void; gonderen: string; setGonderen: (x: string) => void; belge: string; setBelge: (x: string) => void }) {
  const kanal = belgeli && kanal0 === 'YATONET 360' ? '' : kanal0; // YG-449: LGM kullanıcısı yazılı onayı belgeyle girer; T3-115: kanal seçilmeden değer atanmaz
  // TST-07: kurumsal e-posta kanalı kullanılamıyorsa seçenekte yer almaz; neden baştan yazılır.
  const [ek2, setEk2] = useState<{ kullanilir: boolean; neden?: string } | null>(null);
  useEffect(() => { void istek<{ kullanilir: boolean; neden?: string }>(`/dosya/${id}/kurumsal-eposta-kanali`).then(setEk2).catch(() => setEk2(null)); }, [id]);
  const secenek = (belgeli ? ['KEP', 'E-imza', KURUMSAL] : ['YATONET 360', 'KEP', 'E-imza', KURUMSAL]).filter((x) => x !== KURUMSAL || ek2?.kullanilir !== false);
  return (
    <>
      <label htmlFor={`k-${no}`}>Onay Kanalı</label><select id={`k-${no}`} value={kanal} onChange={(e) => setKanal(e.target.value)}>{belgeli && <option value="">Seçiniz</option>}{secenek.map((x) => <option key={x}>{x}</option>)}</select>{belgeli && !kanal && <EksikSatiri eylem="Onay kaydedilemez" eksik={['Onay Kanalı']} />}
      {eksper ? <><label htmlFor={`ex-${no}`}>Onaylayan Eksper (Ad Soyad veya E-posta)</label><input id={`ex-${no}`} value={yetkili} onChange={(e) => setYetkili(e.target.value)} /></> : <YetkiliSec no={no} dosya={id} yetkili={yetkili} setYetkili={setYetkili} />}{/* F2b: eksperin yazılı onayında Ek-2 / Ek-3 yetkili listesi aranmaz (YG-1570) */}
      {ek2?.kullanilir === false && <div className="not">{ek2.neden}</div>}
      {kanal === KURUMSAL && <><label htmlFor={`g-${no}`}>Onayın Geldiği E-posta Adresi</label><input id={`g-${no}`} type="email" value={gonderen} onChange={(e) => setGonderen(e.target.value)} /></>}
      {kanal !== 'YATONET 360' && <BelgeSec ad={`Onay Belgesi ${no}`} etiket="Onay Belgesi" bagTuru="Dosya" bagKimligi={id} deger={belge} sec={setBelge} />}
      {belgeli && <GelisAlani no={no} />}
    </>
  );
}

/** YG-455: yazılı onayın geliş zamanı; 8 saati aşan kayıtta gecikme gerekçesi. Değerler karar isteğine eklenir. */
const GELIS = { zaman: '', gerekce: '' };
const gelisAlani = () => (GELIS.zaman ? { gelis: new Date(GELIS.zaman).toISOString(), gecikmeGerekcesi: GELIS.gerekce || undefined } : {});
function GelisAlani({ no }: { no: string }) {
  const [z, setZ] = useState(GELIS.zaman); const [g, setG] = useState(GELIS.gerekce);
  const gec = z && Date.now() - new Date(z).getTime() > 8 * 3_600_000;
  return <><label htmlFor={`gz-${no}`}>Onayın Geliş Zamanı</label><input id={`gz-${no}`} type="datetime-local" value={z} onChange={(e) => { GELIS.zaman = e.target.value; setZ(e.target.value); }} />
    {gec && <><label htmlFor={`gg-${no}`}>Kayıt Gecikmesinin Gerekçesi</label><input id={`gg-${no}`} value={g} onChange={(e) => { GELIS.gerekce = e.target.value; setG(e.target.value); }} /></>}</>;
}

interface Karsilastirma { dosyaSorumlusu?: boolean; satirlar: { sira: number; aciklama: string; teklif: number; eksper: number | null; fark: number | null; not: string | null; onay: string | null; yd: string | null }[]; toplam: { teklif: number; eksper: number; fark: number; girilen: number }; talep: { kimlik: string; durum: string } | null; kosullar?: { karar: string; sart: string; izinli_siralar: number[] | null; onay_tarihi: string; sart_dogrulama_zamani: string | null }[] }
/** YG-203: eksper raporuyla kalem kalem karşılaştırma. YG-204: onaylanmayan kalem için bir kez yeniden değerlendirme, sonucu. YG-205: kısmi onay kaydı. */
function SigortaTeklifIslem({ id, teklif, statu, karar, kanal, setKanal, yetkili, setYetkili, gonderen, setGonderen, onayBelge, setOnayBelge, yap }: { id: string; teklif: string; statu: string; karar: string | null; kanal: string; setKanal: (x: string) => void; yetkili: string; setYetkili: (x: string) => void; gonderen: string; setGonderen: (x: string) => void; onayBelge: string; setOnayBelge: (x: string) => void; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> }) {
  const [v, setV] = useState<Karsilastirma | null>(null); const [hata, setHata] = useState(''); const [ek, setEk] = useState<Record<number, { tutar: string; not: string }>>({}); const [belge, setBelge] = useState(''); const [sec, setSec] = useState<number[]>([]); const [gerekce, setGerekce] = useTaslakDurum(`onay-karar:${teklif}`, 'gerekce', ''); const [sart, setSart] = useTaslakDurum(`onay-karar:${teklif}`, 'sart', ''); /* TST-E */ const [sartBelge, setSartBelge] = useState('');
  const yukle = () => istek<Karsilastirma>(`/teklif/${teklif}/eksper-karsilastirma`).then(setV).catch((x) => setHata((x as Error).message));
  useEffect(() => { void yukle(); }, [teklif, statu, karar]);
  const isle = (f: () => Promise<any>, tamam: string) => yap(async () => { await f(); setSec([]); taslakTemizle(`onay-karar:${teklif}`); taslakTemizle(`onay:${id}`); await yukle(); }, tamam);
  if (hata) return <div className="hata" role="alert">{hata}</div>;
  if (!v) return null;
  const degis = (s: number) => setSec(sec.includes(s) ? sec.filter((x) => x !== s) : [...sec, s]);
  const istenebilir = statu === 'Karar' && (karar === 'Kısmi Onay' || karar === 'Ret');
  const girilen = Object.entries(ek).filter(([, x]) => x.tutar !== '');
  // Seçim yalnız kararı etkileyebilen kalemlerde: kısmi onay, istenmemiş onaylanmayan kalem veya yanıtı beklenen kalem.
  const secilebilir = (s: Karsilastirma['satirlar'][number]) => statu === 'Gönderildi' || (v.talep ? s.yd === 'Gönderildi' : istenebilir && s.onay === 'Onaylanmadı' && !s.yd);
  const secimli = v.satirlar.some(secilebilir);
  return (
    <div className="tam">
      <h3>Kalemler ve Eksper Raporu</h3>
      <div className="tablo"><STablo className="kartli"><thead><tr><th>#</th><th>Kalem</th><th>Teklif (EUR)</th><th>Eksper (EUR)</th><th>Fark (EUR)</th><th>Eksper Notu</th><th>Onay</th>{secimli && <th>Seç</th>}</tr></thead>
        <tbody>{v.satirlar.map((s) => (
          <tr key={s.sira}><td data-ad="#">{s.sira}</td><td data-ad="Kalem">{s.aciklama}</td><td data-ad="Teklif (EUR)">{eur(s.teklif)}</td>
            <td data-ad="Eksper (EUR)">{!v.dosyaSorumlusu ? (s.eksper === null ? '—' : eur(s.eksper)) : <input aria-label={`Eksper Tutarı ${s.sira}`} type="number" min="0" step="0.01" value={ek[s.sira]?.tutar ?? (s.eksper ?? '')} onChange={(e) => setEk({ ...ek, [s.sira]: { tutar: e.target.value, not: ek[s.sira]?.not ?? s.not ?? '' } })} />}</td>
            <td data-ad="Fark (EUR)">{eur(s.fark)}</td>
            <td data-ad="Eksper Notu">{!v.dosyaSorumlusu ? (s.not ?? '—') : <input aria-label={`Eksper Notu ${s.sira}`} value={ek[s.sira]?.not ?? s.not ?? ''} onChange={(e) => setEk({ ...ek, [s.sira]: { tutar: ek[s.sira]?.tutar ?? (s.eksper === null ? '' : String(s.eksper)), not: e.target.value } })} />}</td>
            <td data-ad="Onay">{s.onay ?? '—'}{s.yd ? ` · Yeniden Değerlendirme: ${s.yd}` : ''}</td>
            {secimli && <td data-ad="Seç">{secilebilir(s) && <input type="checkbox" aria-label={`Kalem Seç ${s.sira}`} checked={sec.includes(s.sira)} onChange={() => degis(s.sira)} />}</td>}</tr>
        ))}</tbody>
      </STablo></div>
      <div>Toplam · Teklif: {eur(v.toplam.teklif)} · Eksper: {v.toplam.girilen ? eur(v.toplam.eksper) : '—'} · Fark: {v.toplam.girilen ? eur(v.toplam.fark) : '—'}</div>
      {v.dosyaSorumlusu && <><BelgeSec ad="Eksper Raporu" bagTuru="Dosya" bagKimligi={id} deger={belge} sec={setBelge} />
      <EksikSatiri eylem="Eksper tutarları kaydedilemez" eksik={[!belge && 'Eksper Raporu', !girilen.length && 'En Az Bir Eksper Tutarı'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!belge || !girilen.length} onClick={() => void isle(() => istek(`/teklif/${teklif}/eksper-karsilastirma`, { belge, satirlar: girilen.map(([s, x]) => ({ sira: Number(s), tutar: sayiOku(x.tutar), not: x.not })) }), 'Eksper tutarları kaydedildi.')}>Eksper Tutarlarını Kaydet</button></>}
      {statu === 'Gönderildi' && <button className="btn2 kucuk ertele" disabled={!sec.length || !yaziliKanal(kanal)} onClick={() => void isle(() => istek(`/teklif/${teklif}/sigorta-karar`, { karar: 'Kısmi Onay', kanal: kanal, yetkili, gonderen: gonderen || undefined, belge: onayBelge || undefined, onaylananSiralar: sec, ...gelisAlani() }), 'Sigorta kararı kaydedildi.')}>Seçilenlerle Kısmi Onay Kaydet</button>}
      {/* YG-154: Koşullu Onay (şart doğrulanınca uygulama) ve Sınırlı Yetki (yalnız seçilen ön/koruyucu işlem; esas karar beklenir). */}
      {(v.kosullar ?? []).length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Karar</th><th className="sut-dar">Onay Tarihi</th><th>Şart</th><th>Kalemler</th><th>Şart Doğrulama</th></tr></thead><tbody>{(v.kosullar ?? []).map((k, n) => <tr key={n}><td data-ad="Karar" className="sut-dar"><b>{k.karar}</b></td><td data-ad="Onay Tarihi" className="sut-dar">{tarih(k.onay_tarihi)}</td><td data-ad="Şart">{k.sart}</td><td data-ad="Kalemler">{k.izinli_siralar?.length ? k.izinli_siralar.join(', ') : '—'}</td><td data-ad="Şart Doğrulama">{k.karar === 'Koşullu Onay' ? (k.sart_dogrulama_zamani ? <><em className="rozet yesil">Şart doğrulandı</em> {new Date(k.sart_dogrulama_zamani).toLocaleDateString('tr-TR')}</> : <em className="rozet sari">Şart doğrulanmadı</em>) : '—'}</td></tr>)}</tbody></STablo></div>}
      {statu === 'Gönderildi' && <>
        <label htmlFor={`ks-${teklif}`}>Şart veya İzin Verilen Ön/Koruyucu İşlem</label><input required id={`ks-${teklif}`} value={sart} onChange={(e) => setSart(e.target.value)} />
        <div className="dugmeler"><button className="btn2 kucuk evet" disabled={!sart.trim() || !yaziliKanal(kanal)} onClick={() => void isle(() => istek(`/teklif/${teklif}/sigorta-karar`, { karar: 'Koşullu Onay', sart, kanal: kanal, yetkili, gonderen: gonderen || undefined, belge: onayBelge || undefined, ...gelisAlani() }).then(() => setSart('')), 'Koşullu onay kaydedildi; şart doğrulanınca uygulama başlar.')}>Koşullu Onay Kaydet</button>
          <EksikSatiri eylem="Sınırlı yetki kaydedilemez" eksik={[!sart.trim() && 'Şart', !sec.length && 'İzin Verilen İşlem'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil cerceve" disabled={!sart.trim() || !sec.length || !yaziliKanal(kanal)} onClick={() => void isle(() => istek(`/teklif/${teklif}/sigorta-karar`, { karar: 'Sınırlı Yetki', sart, onaylananSiralar: sec, kanal: kanal, yetkili, gonderen: gonderen || undefined, belge: onayBelge || undefined, ...gelisAlani() }).then(() => setSart('')), 'Sınırlı yetki kaydedildi; esas onarım için sigorta kararı beklenir.')}>Seçilenlerle Sınırlı Yetki Kaydet</button></div>
      </>}
      {v.dosyaSorumlusu && statu === 'Karar' && karar === 'Koşullu Onay' && (v.kosullar ?? []).some((k) => k.karar === 'Koşullu Onay' && !k.sart_dogrulama_zamani) && <>
        <BelgeSec ad="Şartın Sağlandığını Gösteren Belge" bagTuru="Dosya" bagKimligi={id} deger={sartBelge} sec={setSartBelge} />
        <button className="btn2 kucuk evet" disabled={!sartBelge} onClick={() => void isle(() => istek(`/teklif/${teklif}/sart-dogrula`, { belge: sartBelge }).then(() => setSartBelge('')), 'Şart doğrulandı; dosya uygulamaya geçti.')}>Şart Doğrulandı</button>
      </>}
      {v.dosyaSorumlusu && istenebilir && !v.talep && secimli && <>
        <label htmlFor={`yd-${teklif}`}>Teknik Gerekçe</label><textarea required id={`yd-${teklif}`} value={gerekce} onChange={(e) => setGerekce(e.target.value)} />
        <button className="btn2 kucuk ertele" disabled={!sec.length || !gerekce.trim()} onClick={() => void isle(() => istek(`/teklif/${teklif}/yeniden-degerlendirme`, { siralar: sec, gerekce }).then(() => { window.dispatchEvent(new Event('sigorta-gonderim')); }), 'Yeniden değerlendirme teyide hazırlandı.')}>Seçilenler İçin Yeniden Değerlendirme İste</button>
      </>}
      {v.talep && !v.dosyaSorumlusu && <DurumSatiri tur="bilgi" bas={"Sigorta şirketinin yeniden değerlendirme yanıtı bekleniyor"} />}
      {v.talep && v.dosyaSorumlusu && <>
        <DurumSatiri tur="bilgi" bas={"Sigorta şirketinin yeniden değerlendirme yanıtı bekleniyor"}>Olumlu kalemleri seçerek sonucu kaydediniz; hiç seçilmezse tüm kalemler onaylanmamış kalır.</DurumSatiri>
        <OnayKanali belgeli no={`yd-${teklif}`} id={id} kanal={kanal} setKanal={setKanal} yetkili={yetkili} setYetkili={setYetkili} gonderen={gonderen} setGonderen={setGonderen} belge={onayBelge} setBelge={setOnayBelge} />
        <button className="btn2 kucuk ertele" disabled={!yetkili.trim() || !yaziliKanal(kanal)} onClick={() => void isle(() => istek(`/yeniden-degerlendirme/${v.talep!.kimlik}/sonuc`, { onaylananSiralar: sec, kanal: kanal, yetkili, gonderen: gonderen || undefined, belge: onayBelge || undefined }), 'Sonuç kaydedildi.')}>Yeniden Değerlendirme Sonucunu Kaydet</button>
      </>}
    </div>
  );
}

const saat = (s: string) => tarihSaat(s);
// EKS-3: Blok ortak bileşendir (SiradakiAdim.tsx); dosya ayrıntısında kapalı açılır kutu olur, başka yerde eskisi gibi başlık ve kutudur.
function useYap(yenile: () => unknown) {
  const [hata, setHata] = useState(''); const [not, setNot] = useState(''); const [uy, setUy] = useState(''); // İş 6 (CEO 01.01.2027): sunucu uyarısı sarı dikkat satırıdır
  const [yer, setYer] = useState(''); // U1-079: ileti, işlemi başlatan alanın yanında (yer anahtarı) ya da bölüm başında (boş) gösterilir
  const yap = async (f: () => Promise<any>, tamam?: string | ((r: any) => string), burada?: string) => { setHata(''); setNot(''); setUy(''); setYer(burada ?? ''); try { const r = await f(); if (r?.uyari) setUy(r.uyari); else if (tamam) setNot(typeof tamam === 'function' ? tamam(r) : tamam); await yenile(); return r; } catch (x) { setHata((x as Error).message); } };
  const Mesaj = ({ burada = '' }: { burada?: string } = {}) => (yer === burada ? <SonucSatiri hata={hata} m={not} uyari={uy} /> : null); // DRM-1: hata kırmızı engel, sonuç yeşil tamam, uyarı sarı dikkat
  /** U5-Y01 (K40): başka kayda geçilince önceki kaydın iletisi yeni ekranda kalmaz. */
  const temizle = () => { setHata(''); setNot(''); setUy(''); setYer(''); };
  return { yap, Mesaj, temizle };
}

const NITELIK = ['Onarım', 'Yenileme (Değişim)', 'Bakım', 'Keşif ve Test', 'Geçici / Acil Önlem', 'Yat Sahibi Talebi'];
const BEDEL = ['Malzeme', 'İşçilik', 'Nakliye', 'Masraf', 'Kurtarma', 'Çekme / Refakat', 'Dalgıçlık', 'Ulaşım', 'Konaklama', 'Harcırah', 'Gümrük ve İzin Giderleri'];
/** YG-132: metraj satırının bölge kodu hasar haritası ve bulgulardaki kodlardan seçilir; bölgeli bulgular tek düğmeyle satıra aktarılır. */
function BolgeSecimi({ dosya, deger, sec, aktar }: { dosya: string; deger: string; sec: (b: string) => void; aktar: (l: { bolge_kodu: string; aciklama: string }[]) => void }) {
  const [v, setV] = useState<{ kodlar: { kod: string; kaynak: string }[]; bulgular: { bulgu_no: string; bolge_kodu: string; aciklama: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/dosya/${dosya}/bolge-kodlari`).then(setV).catch(() => setV(null)); }, [dosya]);
  if (!v || !v.kodlar.length) return null;
  // ARM-1 (CEO 30.12.2026): bölge kodu ortak liste kutusundan (yazdıkça süzülür, ok tuşları ve Enter; seçilmeden çıkılırsa yazılan kalmaz). Boş bırakılırsa satır bölgesizdir.
  const ad = (k: { kod: string; kaynak: string }) => `${k.kod} · ${k.kaynak}`;
  const secili = v.kodlar.find((k) => k.kod === deger);
  return <><label htmlFor="c-bk">Bölge Kodu (Hasar Haritası / Bulgu) <span className="istege-bagli">(İsteğe Bağlı)</span></label><ListeKutusu id="c-bk" secenekler={v.kodlar.map(ad)} deger={secili ? ad(secili) : ''} degis={(x) => sec(v.kodlar.find((k) => ad(k) === x)?.kod ?? '')} yerTutucu="Bölgesiz; yazıp listeden seçiniz" />
    {v.bulgular.length > 0 && <button type="button" className="btn2 kucuk" onClick={() => aktar(v.bulgular)}>Bölgeli Bulguları Satır Olarak Aktar ({v.bulgular.length})</button>}</>;
}

interface Satir { kod: string; bolge?: string; aciklama: string; nitelik: string; bedel: string; /** KTR-2: tek Kalem Türü; nitelik ve bedel türünü sistem belirler */ kalemTuru?: string; ozel?: string; miktar: string; birim: string; olcut?: string; tur?: string; teknikPay?: string; olculemez?: boolean }
interface Kayitlar {
  cetveller: { kimlik: string; surum: number; durum: string; satir: number }[]; cetvelKilidi?: string | null; // İZL-8
  ozelNitelikler?: string[]; // KTR-2: yalnız ilgili dosyada (sigorta bağlantılı: Yat Sahibi Talebi; kurtarma operasyonu: Kurtarma Hizmeti)
  ekonomikKilit: boolean;
  teklifler: { /** Bölüm 4.3 */ odeme_vadesi?: string | null; fatura_bilgisi?: string | null; cetvel_yenilenir?: boolean; cetvel_eski?: boolean; ana_teklif_no?: string | null; bant_disi?: boolean; alt_banda?: number; firma_bedeli_eur?: string | null; bant_onayli?: boolean; kimlik: string; teklif_no: string; surum_no: number; teklif_turu: string; statu: string; karar: string | null; ara_toplam_eur: string; genel_toplam_eur: string; gecerlilik_bitis_tarihi: string | null; teklif_muhatabi: string; onaylayan?: { taraf: string | null; yetkili: string; kanal: string; zaman: string } | null }[];
  firma: { kimlik: string; teklif_no: string; durum: string; toplam_eur: string; gecerlilik: string; aralik_disi?: number }[];
  zarfSapmalari: { kimlik: string; aciklama: string; is_emri_no: string }[];
  /** F6a-K2: paketli dosyada elle Ek Fiyat Teklifine izinli firma teklifleri (kendiliğinden hazırlanamayan onaylı paket); paketsiz dosyada null (sınır yok). */ elleEkFirma?: string[] | null;
  /** İSE-1 */ isEmriVerir?: boolean;
  isEmirleri: { eski_akis?: boolean; paketli?: boolean; kimlik: string; is_emri_no: string; is_emri_turu: string; statu: string; cekince_aciklamasi?: string | null; mali_limit?: number | null; limit_surumu?: number; namina?: string | null; paket_statusu: string | null; firma_yaniti: string | null; firma: string; ana_is_emri_ref: string | null; aski: { kimlik: string; oneri: string } | null }[];
}
interface Mali { hakedisDogrular?: boolean; duzeltmeler?: { kimlik: string; fatura_no: string; kaynak_turu: string; tutar_eur: string; bakiyeden_dusulur: boolean; belge_turu: string; belge_no: string | null; belge_tarihi: string | null; durum: string }[]; kredi: { acik: number; limit: number; oran: number; uyari: boolean; asim: boolean; buyuk: boolean } | null; itirazlar: { kimlik: string; fatura_ref: string; kalem: string; tutar_eur: string; durum: string; yanit: string | null; yanit_son: string }[]; gecikme: { fatura: string; gun: number; tur: string; oran: number | null; faiz: number | null }[]; sigortali: boolean; ayriKalemler: { kimlik: string; tur: string; aciklama: string; tutar_eur: string; durum: string }[]; isEmirleri: { kimlik: string; is_emri_no: string; kurulus_ref: string; ticari_unvan: string }[]; odemeTalepleri: { kimlik: string; tur: string; tutar_eur: string; son_tarih: string; durum: string }[]; faturalar: { kimlik: string; proforma_no: string; durum: string; fatura_no: string | null; toplam_eur: string; toplam_tl: string | null; vade: string | null; tahsil_edilen_eur: string }[]; hakedisler: { kimlik: string; hakedis_no: string; bu_donem_brut: string; kesinti: string; net: string; statu: string; firma_fatura_no?: string | null; talimatsiz?: boolean; limit?: { ilerleme: number; yarim: number; kalan: number; nihai: boolean; araToplam: number } }[]; teslimEngeli: string | null }

/** YG-386, SDL-K13 (CEO 31.12.2026): firmanın girdiği ilerleme "Firma Beyanı" olarak listelenir; ayrı doğrulama yoktur, hakediş doğrulanırken birlikte doğrulanır. Yanlış kayıt gerekçeyle iade edilir. */
function IlerlemeDogrula({ isEmri }: { isEmri: string }) {
  const [l, setL] = useState<{ kimlik: string; aciklama: string; miktar: string; dogrulandi: boolean; birim?: string | null }[]>([]); const [m, setM] = useState(''); const [iade, setIade] = useState<{ no: string; gerekce: string } | null>(null);
  const yukle = () => istek<typeof l>(`/is-emri/${isEmri}/ilerlemeler`).then(setL).catch((e) => setM(hataIletisi(e)));
  useEffect(() => { void yukle(); }, [isEmri]);
  // T3-104: her kayıt doğrulanır ya da gerekçeyle firmaya iade edilir (yanlış miktar, yanlış kanıt); iade edilen kayıt teknik kabulü engellemez.
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); setIade(null); return yukle(); }).catch((e) => setM(hataIletisi(e)));
  return <><SonucSatiri m={m} />{l.filter((x) => !x.dogrulandi).map((x) => <div key={x.kimlik} className="ozet"><b>{x.aciklama}</b> · {miktarYaz(x.miktar)}{x.birim ? ` ${x.birim}` : ''}
    {iade?.no === x.kimlik ? <><label htmlFor={`ia-${x.kimlik}`}>İade Gerekçesi</label><input id={`ia-${x.kimlik}`} value={iade.gerekce} onChange={(e) => setIade({ no: x.kimlik, gerekce: e.target.value })} />
      <EksikSatiri eylem="İade edilemez" eksik={iade.gerekce.trim() ? [] : ['İade Gerekçesi']} /><div className="dugmeler"><button className="btn2 kucuk hayir" disabled={!iade.gerekce.trim()} onClick={() => is(istek(`/is-emri/${isEmri}/ilerleme/${x.kimlik}/iade`, { gerekce: iade.gerekce }), 'Kayıt firmaya iade edildi.')}>Gerekçeyle İade Et</button><button className="btn2 kucuk cerceve" onClick={() => setIade(null)}>Vazgeç</button></div></>
      : <div className="dugmeler"><em className="rozet turuncu">Firma Beyanı</em><button className="btn2 kucuk hayir cerceve" onClick={() => setIade({ no: x.kimlik, gerekce: '' })}>Gerekçeyle İade Et</button></div>}</div>)}</>;
}

/** F2a (CEO 25.12.2026): kendiliğinden oluşan taslak teklifte eksik ödeme vadesi ve fatura bilgisi tamamlanır (YG-1552); ardından Onaya Gönder. */
function TeklifOdemeBilgisi({ teklif, yap, vade, fatura }: { teklif: string; yap: (f: () => Promise<any>, t?: string) => Promise<any>; vade?: string | null; fatura?: string | null }) {
  // Bölüm 4.3 (CEO 31.12.2026): alanlar teklifteki değerle (sigorta şirketi kaydından gelen varsayılan) dolu gelir; yalnız gerekiyorsa değiştirilir.
  const [g, setG] = useState({ odemeVadesi: vade ?? '', faturaBilgisi: fatura ?? '' });
  return <details><summary>Ödeme Vadesi ve Fatura Bilgisi</summary>
    <div className="yan"><label htmlFor={`ob-v-${teklif}`}>Ödeme Vadesi</label><input id={`ob-v-${teklif}`} value={g.odemeVadesi} onChange={(e) => setG({ ...g, odemeVadesi: e.target.value })} />
      <label htmlFor={`ob-f-${teklif}`}>Fatura Bilgisi</label><input id={`ob-f-${teklif}`} value={g.faturaBilgisi} onChange={(e) => setG({ ...g, faturaBilgisi: e.target.value })} /></div>
    <EksikSatiri eylem="Bilgiler kaydedilemez" eksik={[!g.odemeVadesi.trim() && !g.faturaBilgisi.trim() && 'Ödeme Vadesi veya Fatura Bilgisi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!g.odemeVadesi.trim() && !g.faturaBilgisi.trim()} onClick={() => void yap(() => istek(`/teklif/${teklif}/odeme-bilgisi`, { odemeVadesi: g.odemeVadesi.trim() || undefined, faturaBilgisi: g.faturaBilgisi.trim() || undefined }), 'Bilgiler kaydedildi; teklifi Onaya Gönder ile gönderebilirsiniz.')}>Bilgileri Kaydet</button>
  </details>;
}

/** MSR-1: tesisin kendi tarifesiyle fiyatladığı bedel, belgesiyle ve gerçek tutarıyla Masraf kalemi olur; fiyat kuralı uygulanmaz. */
function MasrafKalemi({ dosya, teklif, yap }: { dosya: string; teklif: string; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [f, setF] = useState({ aciklama: '', tutar: '', belge: '', nitelik: '' }); const [km, setKm] = useState('');
  const kmS = Number(km.replace(/\./g, '')); const arac = kmS > 500 ? 'Uçak (Ekonomi)' : 'Karayolu';
  return <div className="soru">
    <label htmlFor={`mk-n-${teklif}`}>İşin Niteliği</label><select id={`mk-n-${teklif}`} value={f.nitelik} onChange={(e) => setF({ ...f, nitelik: e.target.value })}><option value="">Seçiniz</option>{NITELIK.map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor={`mk-a-${teklif}`}>Masraf Açıklaması (Tesis Bedeli)</label><input id={`mk-a-${teklif}`} value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <label htmlFor={`mk-t-${teklif}`}>Gerçek Tutar (EUR)</label><input id={`mk-t-${teklif}`} inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} />
    <label htmlFor={`mk-km-${teklif}`}>Seyahat Mesafesi (km, Seyahat Değilse Boş)</label><input id={`mk-km-${teklif}`} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} />
    {kmS > 0 && <Aciklama>{`Ulaşım: ${ay(arac)}`}</Aciklama>}
    <BelgeSec ad="Tesis Teklifi veya Tarifesi" bagTuru="Dosya" bagKimligi={dosya} deger={f.belge} sec={(x) => setF({ ...f, belge: x })} />
    <button className="btn2 kucuk" disabled={!f.belge} onClick={() => void yap(() => istek(`/teklif/${teklif}/masraf-kalemi`, { aciklama: f.aciklama, nitelik: f.nitelik, tutar: sayiOku(f.tutar), belge: f.belge, seyahat: kmS > 0 ? { km: kmS, arac } : undefined }), 'Masraf kalemi eklendi.').then(() => setF({ aciklama: '', tutar: '', belge: '', nitelik: '' }))}>Masraf Ekle</button>
  </div>;
}

/** YG-1660: firma geçici askıda; öneri öndeğer, farklı kararda gerekçe. */
function AskiKarari({ aski, yap }: { aski: { kimlik: string; oneri: string }; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [k, setK] = useState(aski.oneri); const [g, setG] = useState('');
  return <><label htmlFor={`ak-${aski.kimlik}`}>Firma Geçici Askıda · Karar</label><select id={`ak-${aski.kimlik}`} value={k} onChange={(e) => setK(e.target.value)}>{['Güvenli Durdurma', 'Kontrollü Devam', 'Ek Gözetim', 'Devir'].map((x) => <option key={x}>{x}</option>)}</select>
    {k !== aski.oneri && <><label htmlFor={`akg-${aski.kimlik}`}>Gerekçe</label><input required id={`akg-${aski.kimlik}`} value={g} onChange={(e) => setG(e.target.value)} /></>}
    <EksikSatiri eylem="Karar kaydedilemez" eksik={[k !== aski.oneri && !g.trim() && 'Gerekçe'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={k !== aski.oneri && !g.trim()} onClick={() => void yap(() => istek(`/aski-karari/${aski.kimlik}`, { karar: k, gerekce: g.trim() || undefined }), 'Askı kararı kaydedildi.')}>Kararı Kaydet</button></>;
}

/** DNT-Ö3 (CEO 17.12.2026): firmanın çekincesi gerekçeyle kabul edilir (iş emri başlangıç kontrolüne geçer) veya reddedilir (iptal, firma değiştirilir). */
function CekinceKarari({ kimlik, cekince, yap }: { kimlik: string; cekince: string | null; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [g, setG] = useState('');
  return <>{cekince && <DurumSatiri tur="dikkat" bas={<>Firmanın Çekincesi: {cekince}</>} />}
    <label htmlFor={`ck-${kimlik}`}>Çekince Kararının Gerekçesi</label><input required id={`ck-${kimlik}`} value={g} onChange={(e) => setG(e.target.value)} />
    <div className="dugmeler"><button className="btn2 kucuk evet" disabled={!g.trim()} onClick={() => void yap(() => istek(`/is-emri/${kimlik}/cekince-karari`, { karar: 'Kabul', gerekce: g.trim() }), 'Çekince kabul edildi; iş emri başlangıç kontrolüne geçti.')}>Çekinceyi Kabul Et</button>
    <button className="btn2 kucuk hayir cerceve" disabled={!g.trim()} onClick={() => void yap(() => istek(`/is-emri/${kimlik}/cekince-karari`, { karar: 'Ret', gerekce: g.trim() }), 'Çekince reddedildi; iş emri iptal edildi, firma değiştirme görevi açıldı.')}>Çekinceyi Reddet</button></div></>;
}

/** DNT-144: ödeme tamamlanmadan teslim gerekiyorsa Dosya Sorumlusu gerekçeyle Genel Müdür Yardımcısı onayına istisna sunar; önceden ekranda yoktu. */
function TeslimIstisnasi({ dosya, yap }: { dosya: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [g, setG] = useState('');
  return <details><summary><span className="oz-bas">Ödeme Beklenmeden Teslim İstisnası</span></summary>
    <label htmlFor={`ti-${dosya}`}>İstisna Gerekçesi</label><input required id={`ti-${dosya}`} value={g} onChange={(e) => setG(e.target.value)} placeholder="Ör. Yat sahibi ödeme taahhüdü verdi; sezon başlangıcı" />
    <button className="btn2 kucuk ertele" disabled={!g.trim()} onClick={() => void yap(() => istek(`/dosya/${dosya}/teslim-istisnasi`, { gerekce: g.trim() }), 'Teslim istisnası Genel Müdür Yardımcısı onayına gönderildi.')}>İstisnayı Onaya Gönder</button>
  </details>;
}

/** DNT-130: teklif revizyonu yeni sürüm açar, önceki sürüm Yerine Geçti olur, bekleyen onay kartı ve müşteri onayı düşer. Önceden düğmesi yoktu. */
function TeklifRevizyonu({ teklif, yap }: { teklif: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [n, setN] = useState(''); const [a, setA] = useState('');
  // SEC-1 (CEO 30.12.2026): revizyon nedeni resmî listeden (LST_REVIZYON_NEDENI); ayrıntı isteğe bağlı kısa açıklamayla nedene eklenir.
  return <details><summary><span className="oz-bas">Revizyon Aç</span></summary>
    <label htmlFor={`rv-${teklif}`}>Revizyon Nedeni</label><ResmiListeSecimi required id={`rv-${teklif}`} liste="LST_REVIZYON_NEDENI" deger={n} degis={setN} />
    <label htmlFor={`rv-a-${teklif}`}>Açıklama <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id={`rv-a-${teklif}`} value={a} onChange={(e) => setA(e.target.value)} placeholder="Örnek: Firma fiyatı düzeltildi; 3. kalem miktarı keşifle güncellendi" />
    <button className="btn2 kucuk ertele" disabled={!n.trim()} onClick={() => void yap(() => istek(`/teklif/${teklif}/revizyon`, { neden: a.trim() ? `${n.trim()}: ${a.trim()}` : n.trim() }), 'Yeni sürüm taslak olarak açıldı; önceki sürüm yerine geçti.')}>Revizyon Aç</button>
  </details>;
}

/** DNT-125: avans ve keşif ücreti gibi ödeme taleplerinin havale tahsilatı; önceden yalnız faturaya tahsilat girilebiliyordu, avans "Ödendi" olmadığı için onarım başlamıyordu. */
/** T3-201: İstanbul günü (tarih alanlarının üst sınırı). */
const istBugun = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
/** T3-201, T3-208: yanlış girilen fatura bilgisi gerekçeyle düzeltilir; Ticari İşler Direktörü onaylayınca proforma fatura bilgisi bekler duruma döner. */
function FaturaDuzelt({ fatura, yap }: { fatura: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [g, setG] = useState('');
  return <details><summary>Fatura Bilgisini Düzelt</summary>
    <Aciklama>Fatura no, tarih veya kur yanlış girildiyse kullanınız. Tahsilat, firma ödeme talimatı veya ödenmiş tedarikçi faturası varsa düzeltme yapılamaz. Ticari İşler Direktörü onaylayınca doğru bilgiyi yeniden girersiniz; firma ve tedarikçiye önceki bildirimin geçersiz olduğu bildirilir.</Aciklama>
    <label htmlFor={`fd-g-${fatura}`}>Düzeltme Gerekçesi</label><input required id={`fd-g-${fatura}`} placeholder="Örnek: Fatura tarihi yanlış girildi" value={g} onChange={(e) => setG(e.target.value)} />
    <EksikSatiri eylem="Düzeltme kaydedilemez" eksik={g.trim().length < 10 ? ['Düzeltme Gerekçesi (en az 10 karakter)'] : []} />
    <OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" disabled={g.trim().length < 10} onClick={() => void yap(() => istek(`/fatura/${fatura}/bilgi-duzeltme`, { gerekce: g.trim() }), 'Düzeltme isteği Ticari İşler Direktörünün onayına gönderildi.').then(() => setG(''))}>Düzeltme İste</OnayaGonder>
  </details>;
}
function TalepTahsilati({ kimlik, yap }: { kimlik: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [tt, setTt] = useState(''); const [tr, setTr] = useState(''); const [rf, setRf] = useState('');
  return <div className="yan">
    <label htmlFor={`tt-${kimlik}`}>Tahsilat (EUR)</label><input required id={`tt-${kimlik}`} inputMode="decimal" value={tt} onChange={(e) => setTt(e.target.value)} />
    <label htmlFor={`tr-${kimlik}`}>Tahsilat Tarihi</label><input required id={`tr-${kimlik}`} type="date" value={tr} onChange={(e) => setTr(e.target.value)} />
    <label htmlFor={`rf-${kimlik}`}>Banka Referansı</label><input id={`rf-${kimlik}`} value={rf} onChange={(e) => setRf(e.target.value)} />
    <EksikSatiri eylem="Tahsilat kaydedilemez" eksik={[!tt && 'Tahsilat (EUR)', !tr && 'Tahsilat Tarihi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!tt || !tr} onClick={() => void yap(() => istek('/tahsilat', { odemeTalebi: kimlik, tutar: sayiOku(tt), tarih: tr, kanal: 'Havale', referans: rf.trim() || undefined }), 'Havale tahsilatı kaydedildi.')}>Havale Tahsilatı</button>
  </div>;
}

/** SDL-K10 (CEO 31.12.2026): firma keşif iş emrini kabul etmeden önce dosyanın Teknik Müdürü firmayı değiştirir; eski iş emri iptal olur, aynısı yeni firmaya gider. */
function FirmaDegistir({ e, dosya, yap }: { e: { kimlik: string; is_emri_no: string }; dosya: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [ac, setAc] = useState(false); const [f, setF] = useState<{ k: string; ad: string } | null>(null);
  if (!ac) return <button type="button" className="btn2 kucuk ertele" onClick={() => setAc(true)}>Firmayı Değiştir</button>;
  return <>
    <FirmaAdaylari dosya={dosya} tur="KN" sec={(k, ad) => setF({ k, ad })} />
    {f && <Aciklama>{`Yeni firma: ${f.ad}. ${e.is_emri_no} iptal edilir, aynı iş emri bu firmaya gönderilir.`}</Aciklama>}
    <div className="dugmeler"><button type="button" className="btn2 kucuk birincil" disabled={!f} onClick={() => void yap(() => istek(`/is-emri/${e.kimlik}/firma-degistir`, { firma: f!.k }), "Keşif iş emri yeni firmaya gönderildi.")}>Firmayı Değiştir</button><button type="button" className="btn2 kucuk gezinme" onClick={() => { setAc(false); setF(null); }}>Vazgeç</button></div>
  </>;
}

/** YG-1660: firma işi bırakırsa iş emri kapanır; rücu bilgisi Muhasebe ve Finans Uzmanına gider. */
function FirmaBirakti({ kimlik, yap }: { kimlik: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [g, setG] = useState('');
  return <><label htmlFor={`fb-${kimlik}`}>Firmanın İşi Bırakma Gerekçesi</label><input required id={`fb-${kimlik}`} value={g} onChange={(e) => setG(e.target.value)} />
    <button className="btn2 kucuk hayir" disabled={!g.trim()} onClick={() => void yap(() => istek(`/is-emri/${kimlik}/firma-birakti`, { gerekce: g.trim() }), 'İş emri kapatıldı; firma değiştirme görevi açıldı.')}>Firma İşi Bıraktı</button></>;
}

/** DNT-20f (YG-834, YG-1609): Saha Koordinatörü atanmamış dosyada hakedişi doğrulayan Dosya Sorumlusu, Saha ekranındaki gibi gerekçesiyle iade eder (aynı uç). */
function HakedisIade({ kimlik, yap }: { kimlik: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [g, setG] = useState('');
  return <><label htmlFor={`hi-${kimlik}`}>İade Gerekçesi</label><input required id={`hi-${kimlik}`} value={g} onChange={(e) => setG(e.target.value)} />
    <button className="btn2 kucuk hayir" disabled={!g.trim()} onClick={() => void yap(() => istek(`/hakedis/${kimlik}/dogrula`, { karar: 'Reddet', gerekce: g.trim() }), 'Hakediş gerekçesiyle iade edildi.')}>Gerekçeyle İade Et</button></>;
}

/** YG-224, K-139: firmanın sistem erişimi yoksa ıslak imzalı kabul belgesi gerekçesiyle kaydedilir. */
function IslakKabul({ kimlik, dosya, yap }: { kimlik: string; dosya: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [g, setG] = useState(''); const [bl, setBl] = useState('');
  return <details><summary><span className="oz-bas">Firmanın Sistem Erişimi Yok</span><span className="oz-ek">Islak İmzalı Kabul</span></summary><Talimat b="Firmanın Sistem Erişimi Yok" /><BelgeSec ad="Islak İmzalı Kabul" bagTuru="Dosya" bagKimligi={dosya} deger={bl} sec={setBl} />
    <label htmlFor={`ik-${kimlik}`}>Gerekçe</label><input required id={`ik-${kimlik}`} value={g} onChange={(e) => setG(e.target.value)} />
    <button className="btn2 kucuk evet" disabled={!g.trim() || !bl} onClick={() => void yap(() => istek(`/is-emri/${kimlik}/islak-imza-kabul`, { gerekce: g.trim(), belge: bl }), 'Islak imzalı kabul kaydedildi.')}>Kabulü Kaydet</button></details>;
}

/** YG-368: ön koşullar; eksikte Koşullu ve gerekçe. F4 (CEO 26.12.2026): firmanın kabulde işaretlediği ön koşullar hazır işaretli gelir; eksikler adıyla yazılır. */
function BaslangicKontrolu({ kimlik, yap }: { kimlik: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [ON, setON] = useState<string[]>(['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut']);
  const [s, setS] = useState<string[]>([]); const [g, setG] = useTaslakDurum(`baslangic:${kimlik}`, 'g', ''); const [ay, setAy] = useTaslakDurum(`baslangic:${kimlik}`, 'ay', ''); const [eksik, setEksik] = useState<string[]>([]); // TST-E
  useEffect(() => { void istek<{ liste: string[]; firma: string[] | null; eksik: string[] }>(`/is-emri/${kimlik}/on-kosullar`).then((x) => { setON(x.liste); if (x.firma) setS(x.firma); setEksik(x.eksik); }).catch(() => undefined); }, [kimlik]);
  return <div className="tam"><Bolum b="Onarım Alanı Teslimi ve İşe Başlama (FR-ONR-002)" ad="Onarım Alanı Teslimi ve İşe Başlama" />{eksik.length > 0 && <DurumSatiri tur="dikkat" bas={<>Firmanın sağlanmadı dediği ön koşul: {eksik.join(', ')}</>}>Sağlandıysa işaretleyip Başlanabilir; sağlanmadan başlanacaksa gerekçeyle Koşullu Başlanabilir.</DurumSatiri>}{ON.map((x) => <label className="kutu" key={x}><input type="checkbox" checked={s.includes(x)} onChange={(e) => setS(e.target.checked ? [...s, x] : s.filter((y) => y !== x))} /><span>{x}</span></label>)}
    <label htmlFor={`bk-${kimlik}`}>Sapma Gerekçesi</label><input id={`bk-${kimlik}`} value={g} onChange={(e) => setG(e.target.value)} />
    <label htmlFor={`bka-${kimlik}`}>Sahadaki Alt Yükleniciler (Virgülle; Yoksa Boş)</label><input id={`bka-${kimlik}`} value={ay} onChange={(e) => setAy(e.target.value)} />
    <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/is-emri/${kimlik}/baslangic`, { sonuc: 'Başlanabilir', onKosul: s, altYuklenici: ay }))}>Başlanabilir</button><button className="btn2 kucuk evet cerceve" disabled={!g.trim()} title={g.trim() ? undefined : 'Koşullu Başlanabilir için sapma gerekçesini yazınız.'} onClick={() => void yap(() => istek(`/is-emri/${kimlik}/baslangic`, { sonuc: 'Koşullu Başlanabilir', onKosul: s, gerekce: g, altYuklenici: ay }))}>Koşullu Başlanabilir</button></div>
    {!g.trim() && <Aciklama>Koşullu Başlanabilir için önce sapma gerekçesini yazınız.</Aciklama>}{/* U4-Y11 (K40): sunucunun zaten istediği gerekçe boşken düğme kapalı; yeni kontrol değil */}</div>;
}

/** YG-195, YG-230, YG-301, YG-302, YG-884: dosya içinde kapsam, teklif, iş emri ve mali akış. */
export function TicariBolumu({ id, rollerim, roller, asama, teslimBitti = false }: { id: string; rollerim: string[]; roller: string[]; asama: string | null; /** Şüphe 1 (KLC-1): teslim tamamlandı (Teknik Kapalı / Kapalı) */ teslimBitti?: boolean }) {
  const [v, setV] = useState<Kayitlar | null>(null); const [m, setM] = useState<Mali | null>(null); const [firmalar, setFirmalar] = useState<{ kimlik: string; ticari_unvan: string; engel: string | null }[]>([]);
  const [acilT, setAcilT] = useTaslakDurum(`ticari:${id}`, 'acilT', false);
  const yukle = () => Promise.all([istek<Kayitlar>(`/dosya/${id}/teklifler`).then(setV), istek<Mali>(`/dosya/${id}/mali`).then(setM)]);
  // U4-Y06 (K40): ticari kayıttan (fatura, tahsilat, ödeme) sonra dosya özeti ve Kapanış Aşamaları da yenilenir (F5 gerekmez).
  const { yap, Mesaj } = useYap(async () => { await yukle(); window.dispatchEvent(new CustomEvent('dosya-ticari-degisti', { detail: id })); });
  useEffect(() => { void yap(yukle); void istek<typeof firmalar>('/firma/uygunluk').then(setFirmalar).catch(() => setFirmalar([])); void istek<{ yer: string; kapsam: string }>(`/dosya/${id}/kesif-talebi`).then((r) => setIe((x) => ({ ...x, yer: x.yer || r.yer, kapsam: x.kapsam || r.kapsam }))).catch(() => {}); }, [id]);
  const [olcuBirimleri, setOlcuBirimleri] = useState<string[]>([]); const [birimElle, setBirimElle] = useState(false); // YG-1257 (KS-2)
  useEffect(() => { void istek<{ deger: string }[]>('/olcu-birimleri').then((l) => setOlcuBirimleri(l.map((x) => x.deger))).catch(() => {}); }, []);
  const [satir, setSatir] = useTaslakDurum<Satir>(`ticari:${id}`, 'satir', { kod: '', aciklama: '', nitelik: NITELIK[0]!, bedel: BEDEL[1]!, kalemTuru: 'Onarım', ozel: '', miktar: '1', birim: 'saat' }); const [satirlar, setSatirlar] = useTaslakDurum<Satir[]>(`ticari:${id}`, 'satirlar', []);
  // DMO-8: Firma Ek İş Bildirdi kartından gelindiyse iş emri türü Keşif (KN) hazır seçilir.
  useEffect(() => { try { const t = sessionStorage.getItem('yatonet_ie_tur'); if (t) { const kp = sessionStorage.getItem('yatonet_ie_kapsam'); sessionStorage.removeItem('yatonet_ie_tur'); sessionStorage.removeItem('yatonet_ie_kapsam'); setIe((x) => ({ ...x, tur: t, ...(kp ? { kapsam: `Ek keşif: ${kp}` } : {}) })); } } catch { /* depo kapalı */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [ie, setIe] = useTaslakDurum(`ticari:${id}`, 'ie', { bas: '', bit: '', onceki: '', ts: '', yo: '', bag: '', secim: '', tur: 'KN' /* İZL-2: geçersizse aşağıdaki eşitleme düzeltir */, firma: '', tesis: '', yer: '', kapsam: '', bedel: '', teklif: '', ana: '', sapma: '', ta: false, as: '' }); const [atikOneri, setAtikOneri] = useState<{ oneri: boolean; toplam: number; tehlikeli: number } | null>(null);
  // İZL-2 (29.12.2026): rol, taslak veya liste değişince seçim kutularının değeri seçeneklerinden biri olur; tarayıcının "Keşif" gösterip formun Garanti ile
  // çalışması (eski rollerim veya eski taslak) önlenir. GRD-1 A: tek aday ana iş emri kendiliğinden seçilir.
  const ieTurleri = izinliIsEmriTurleri(v?.isEmriVerir ?? rollerim.includes('Teknik Müdür'), Boolean(v?.isEmirleri.length)).map(([a]) => a);
  const ieFirmalari = firmalar.filter((f) => !/Pasif|Çıkarıldı/.test(f.engel ?? '') && !f.engel).map((f) => f.kimlik);
  useEffect(() => {
    if (!v) return;
    const tur = gecerliSecim(ie.tur, ieTurleri, true);
    const anaAday = v.isEmirleri.map((e) => e.kimlik);
    const ana = tur === 'EK' || tur === 'GR' ? (gecerliSecim(ie.ana, anaAday) || (anaAday.length === 1 ? anaAday[0]! : '')) : ie.ana;
    const teklif = gecerliSecim(ie.teklif, v.teklifler.filter((t) => t.statu === 'Karar').map((t) => t.kimlik));
    const sapma = gecerliSecim(ie.sapma, v.zarfSapmalari.map((z) => z.kimlik));
    const firma = firmalar.length ? gecerliSecim(ie.firma, ieFirmalari) : ie.firma; // liste gelmeden taslak firması silinmez
    if (tur !== ie.tur || ana !== ie.ana || teklif !== ie.teklif || sapma !== ie.sapma || firma !== ie.firma) setIe((x) => ({ ...x, tur, ana, teklif, sapma, firma, ...(teklif !== x.teklif ? { bedel: '' } : {}) }));
  }, [v, ieTurleri.join(','), ieFirmalari.join(','), ie.tur, ie.ana, ie.teklif, ie.sapma, ie.firma]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setAtikOneri(null); if (ie.teklif) void istek<NonNullable<typeof atikOneri>>(`/dosya/${id}/atik-onerisi?teklif=${ie.teklif}`).then(setAtikOneri).catch(() => setAtikOneri(null)); }, [id, ie.teklif]); /* YG-330 */ const [tesisler, setTesisler] = useState<{ kimlik: string; ad: string; il: string | null; ilce: string | null }[]>([]);
  useEffect(() => { setTesisler([]); if (ie.firma) void istek<typeof tesisler>(`/firma/${ie.firma}/tesis`).then(setTesisler).catch(() => setTesisler([])); }, [ie.firma]); /* YG-309 */ const [gKay, setGKay] = useState<Record<string, string>>({}); const [ft, setFt] = useTaslakDurum(`ticari:${id}`, 'ft', ''); const [esg, setEsg] = useTaslakDurum(`ticari:${id}`, 'esg', ''); const [ek, setEk] = useTaslakDurum(`ticari:${id}`, 'ek', ''); const [ov, setOv] = useTaslakDurum(`ticari:${id}`, 'ov', ''); const [fb, setFb] = useTaslakDurum(`ticari:${id}`, 'fb', ''); // YG-1552
  const [envEksik, setEnvEksik] = useState(''); const [tEden, setTEden] = useState(''); const [kanal, setKanal] = useState('YATONET 360'); const [onayTaraf, setOnayTaraf] = useState('Sigorta Şirketi'); const [yetkili, setYetkili] = useTaslakDurum(`onay:${id}`, 'yetkili', ''); const [gonderen, setGonderen] = useTaslakDurum(`onay:${id}`, 'gonderen', ''); /* TST-E */ const [onayBelge, setOnayBelge] = useState(''); const [sonTarih, setSonTarih] = useTaslakDurum(`onay:${id}`, 'sonTarih', ''); const [fNo, setFNo] = useState(''); const [fTarih, setFTarih] = useState(''); const [fKur, setFKur] = useState(''); const [fKurT, setFKurT] = useState(''); const [fKurG, setFKurG] = useState(''); const [fPdf, setFPdf] = useState<Record<string, string>>({}); const [fGelis, setFGelis] = useState(''); const [thTutar, setThTutar] = useState(''); const [thTarih, setThTarih] = useState('');
  const [fhTutar, setFhTutar] = useState<Record<string, string>>({}); const [fhYok, setFhYok] = useState<Record<string, boolean>>({}); // K32: fatura satırındaki tahsilat (varsayılan proforma toplamı)
  if (!v) return null;
  const ticari = roller.includes('Muhasebe ve Finans Uzmanı');
  const ekIzinli = !v.elleEkFirma || v.elleEkFirma.includes(ft); // F6a-K2
  const tu =rollerim.includes('Teknik Uzman') || rollerim.includes('Sorumlu Teknik Uzman (Koordinatör)');
  const iskrtYazar = v.isEmriVerir ?? rollerim.includes('Teknik Müdür'); // İSE-1: iş emrini dosyanın Teknik Müdürü (vekil ve ikiz görevli dahil) çıkarır
  return (
    <>
      <Mesaj />
      <TaslakNotu onek={`ticari:${id}`} />{/* DMO-6: iş emri, kapsam cetveli ve teklif formlarının kaydedilmemiş bilgisi */}
      {ticari && <TicariOzet id={id} />}
      {ticari && <OdemeYatSahibine id={id} />}
      <div id="kapsam-cetveli" tabIndex={-1} />{/* YG-1386: takılan adım hedefi */}
      {/* F2a (CEO 25.12.2026): keşif paketi kontrolü ve onayı eski "Kapsam ve Metraj Cetveli" bloğunun yerini alır. Eski cetvel bloğu silinmedi; yalnız paketsiz dosyada
          (yurt dışı, eski kayıt, keşif iş emri olmayan dosya) ve onaylı paket sonrasında ek iş ve revizyon için gösterilir. */}
      <KesifPaketiKontrol id={id} yenile={yukle} eskiCetvel={<Blok baslik="Kapsam ve Metraj Cetveli">
        {v.cetveller.map((c) => <div key={c.kimlik}>Rev.{c.surum} · {c.satir} satır · {c.durum}</div>)}
        {v.cetvelKilidi ? <DurumSatiri tur="dikkat" bas={<>{v.cetvelKilidi}</>} /> : tu && <>{/* İZL-8: teklif onaylandıktan sonra revize yok; yol ek keşif */}
          {satirlar.map((x, n) => <div key={n}>{x.bolge ? `${x.bolge} · ` : ''}{x.aciklama} · {x.miktar} {x.birim}{x.olculemez ? ' (tahmini)' : ''}{x.teknikPay && sayiOku(x.teknikPay) > 0 ? ` · Teknik Pay: ${x.teknikPay} ${x.birim}` : ''} · {x.kalemTuru ?? x.nitelik}{x.kalemTuru ? (x.ozel ? ` · ${x.ozel}` : '') : ` · ${x.bedel}`}{x.kod ? '' : ' · Kartelada Yok'}{x.tur && x.tur !== 'Ana Kapsam' ? ` · ${x.tur}` : ''}{x.olcut?.trim() ? ` · Ölçüt: ${x.olcut}` : <> <em className="rozet kirmizi">Kabul Ölçütü Eksik</em></>}{/* KLV-B1 (CEO 18.12.2026): taslak satır onaya gönderilmeden düzeltilir veya silinir */}<span className="dugmeler satir-dugme"><button type="button" className="btn2 kucuk ertele cerceve" onClick={() => { setSatir(x); setSatirlar(satirlar.filter((_, j) => j !== n)); document.getElementById('c-a')?.focus(); }}>Düzenle</button><button type="button" className="btn2 kucuk hayir cerceve" onClick={() => setSatirlar(satirlar.filter((_, j) => j !== n))}>Sil</button></span></div>)}
          <button className="btn2 kucuk" onClick={() => void yap(async () => { const r = await istek<{ rapor: string | null; satirlar: string[]; ogeler?: { aciklama: string; kod: string }[] }>(`/dosya/${id}/rapor-onerileri`); if (!r.rapor) throw new Error('Önerisi olan teknik rapor bulunmamaktadır.'); /* DMO-5: metin satırları ayıklanmış, kartelada eşi olan satır kodu ile gelir */ setSatirlar([...satirlar, ...(r.ogeler ?? r.satirlar.map((x) => ({ aciklama: x, kod: '' }))).map((x) => ({ ...satir, aciklama: x.aciklama, kod: x.kod }))]); }, 'Teknik rapor önerileri taslak satır olarak aktarıldı; her satırda Düzenle ile kabul ölçütü, kartela kodu, miktar ve birimi tamamlayıp Satır Ekle ile geri ekleyiniz.')}>Teknik Rapor Önerilerini Aktar</button>
          <BolgeSecimi dosya={id} deger={satir.bolge ?? ''} sec={(b) => setSatir({ ...satir, bolge: b })} aktar={(l) => setSatirlar([...satirlar, ...l.map((x) => ({ ...satir, aciklama: x.aciklama, bolge: x.bolge_kodu, kod: '' }))])} />
          {/* ISA-1 (CEO 29.12.2026): Açıklama tek akıllı arama kutusudur; kartela kalemi seçilirse açıklama ve birim kartelaya bağlanır (kod içeride tutulur), seçilmezse satır Kartelada Yok olur. Ayrı Kartela Kodu alanı ve branş kutuları kaldırıldı. */}
          <IslemAramaKutusu id="c-a" serbest etiket="Açıklama (Kartelada Arayınız veya Yazınız)" deger={satir.aciklama} degis={(t) => setSatir({ ...satir, aciklama: t, kod: '' })} sec={(k) => setSatir({ ...satir, aciklama: k.islem, kod: k.kod, birim: k.birim })} />
          {satir.aciklama.trim() && <div className="not">{satir.kod ? 'Kartela kalemi seçildi; birim kartelaya göre gelir.' : 'Kartelada Yok: listeden seçmezseniz satır kartela dışı kalem olarak eklenir.'}</div>}
          <label htmlFor="c-ol">Kabul Ölçütü</label><input required id="c-ol" placeholder="Örnek: Yüzey düz, 3 kat vernik, kabarma ve akıntı yok" value={satir.olcut ?? ''} onChange={(e) => setSatir({ ...satir, olcut: e.target.value })} />
          {/* CÖL-1 (CEO 25.12.2026): ölçüt birim değildir; işin hangi durumda tamam sayılacağıdır. */}<Aciklama>Kabul Ölçütü ölçü birimi değildir (metre, adet Birim alanına yazılır). İşin hangi durumda tamam ve kabul edilmiş sayılacağını yazınız.</Aciklama>
          {/* KTR-2 (CEO 01.01.2027, iş 10): Nitelik ve Bedel Türü yerine tek Kalem Türü (firma ekranı ve PDF ile aynı altı değer); iç nitelik ve bedel türünü sistem belirler. Özel Nitelik yalnız ilgili dosyada ve varsayılan boş. */}<div className="iki-tarih"><div><label htmlFor="c-kt">Kalem Türü</label><select id="c-kt" value={satir.kalemTuru ?? 'Onarım'} onChange={(e) => setSatir({ ...satir, kalemTuru: e.target.value })}>{KALEM_TURU.map((x) => <option key={x}>{x}</option>)}</select></div>{(v.ozelNitelikler?.length ?? 0) > 0 && <div><label htmlFor="c-oz">Özel Nitelik</label><select id="c-oz" value={satir.ozel ?? ''} onChange={(e) => setSatir({ ...satir, ozel: e.target.value })}><option value="">Yok</option>{v.ozelNitelikler!.map((x) => <option key={x}>{x}</option>)}</select></div>}</div>
          <label htmlFor="c-st">Satır Türü</label><select id="c-st" value={satir.tur ?? 'Ana Kapsam'} onChange={(e) => setSatir({ ...satir, tur: e.target.value })}>{['Ana Kapsam', 'Opsiyon', 'Koşullu', 'Alternatif'].map((x) => <option key={x}>{x}</option>)}</select>
          <div className="iki-tarih"><div><label htmlFor="c-m">Miktar</label><input id="c-m" inputMode="decimal" value={satir.miktar} onChange={(e) => setSatir({ ...satir, miktar: e.target.value })} /></div><div><label htmlFor="c-r">Birim</label>{/* ARM-1 / SEC-1 (CEO 30.12.2026): birim resmî ölçü birimi listesinden (ortak liste kutusu); kartela kaleminde kartelanın birimi salt okunur. */}{satir.kod ? <input id="c-r" readOnly title="Kartela kaleminin birimi" value={satir.birim} /> : <ListeKutusu id="c-r" secenekler={olcuBirimleri} deger={satir.birim} degis={(x) => setSatir({ ...satir, birim: x })} digerEtiket="Diğer (Listede Yok)" elle={birimElle} elleDegis={setBirimElle} elleYerTutucu="Birimi yazınız" />}</div></div>
          {/* YG-196: teknik pay metrajdan ayrı; ölçülemeyen değer kesin metraj gibi gösterilmez. */}
          <div className="iki-tarih"><div><label htmlFor="c-tp">Teknik Pay (Metraja Dahil Değil)</label><input id="c-tp" inputMode="decimal" value={satir.teknikPay ?? ''} onChange={(e) => setSatir({ ...satir, teknikPay: e.target.value })} /></div><div><label className="kutu"><input type="checkbox" checked={Boolean(satir.olculemez)} onChange={(e) => setSatir({ ...satir, olculemez: e.target.checked })} /><span>Ölçülemedi (Tahmini Miktar)</span></label></div></div>
          <EksikSatiri eylem="Satır eklenemez" eksik={[!satir.aciklama.trim() && 'Açıklama', !satir.olcut?.trim() && 'Kabul Ölçütü'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!satir.aciklama.trim() || !satir.olcut?.trim()} onClick={() => { setSatirlar([...satirlar, satir]); setSatir({ ...satir, aciklama: '', kod: '', olcut: '', teknikPay: '', olculemez: false }); }}>Satır Ekle</button>
          {satirlar.some((x) => !x.olcut?.trim()) && <DurumSatiri tur="dikkat" bas={<>{satirlar.filter((x) => !x.olcut?.trim()).length} satırda Kabul Ölçütü eksik</>}>Kırmızı işaretli satırda Düzenle'ye basınız, Kabul Ölçütü alanını doldurup Satır Ekle ile geri ekleyiniz; ardından cetveli onaya gönderebilirsiniz.</DurumSatiri>}
          <OnayaGonder rol="Teknik Müdür" className="btn2" disabled={!satirlar.length || satirlar.some((x) => !x.olcut?.trim())} onClick={() => void yap(() => istek(`/dosya/${id}/cetvel`, { satirlar: satirlar.map((x) => ({ olcut: x.olcut, bolge: x.bolge || undefined, aciklama: x.aciklama, kartela: x.kod || undefined, ...(x.kalemTuru ? { kalemTuru: x.kalemTuru, ozel: x.ozel || undefined } : { nitelik: x.nitelik, bedel: x.bedel }), miktar: sayiOku(x.miktar, false), birim: x.birim, tur: x.tur || undefined, teknikPay: x.teknikPay ? sayiOku(x.teknikPay) : undefined, olculemez: x.olculemez || undefined })) }).then((r) => { taslakTemizle(`ticari:${id}`); return r; }), 'Teknik Müdürün onayına gönderildi.').then(() => setSatirlar([]))}>Cetveli Onaya Gönder</OnayaGonder>
        </>}
      </Blok>} />
      <Blok baslik="Fiyat Teklifleri">
        {v.teklifler.length === 0 && <div className="not">Teklif bulunmamaktadır.<div className="ilk-adim">{tu || ticari ? 'İlk adım: Keşif paketi Teknik Müdürün onayından geçince teklif kendiliğinden oluşur ve burada görünür.' : 'Hazırlanan fiyat teklifleri burada durumlarıyla listelenir.'}</div></div>}
        {v.ekonomikKilit && <div className="soru"><div className="tam">
          <DurumSatiri tur="dikkat" bas={"Sigorta şirketinin onarıma devam kararı bekleniyor; kararına kadar yeni kalem eklenmemektedir"} />
          {(rollerim.includes('Dosya Sorumlusu') || rollerim.includes('Yedek Sorumlu')) && <OnayKanali no="ekonomik" id={id} kanal={kanal} setKanal={setKanal} yetkili={yetkili} setYetkili={setYetkili} gonderen={gonderen} setGonderen={setGonderen} belge={onayBelge} setBelge={setOnayBelge} />}
          {(rollerim.includes('Dosya Sorumlusu') || rollerim.includes('Yedek Sorumlu')) && ['Devam', 'Onarım Yapılmayacak'].map((k) => <button key={k} className="btn2 kucuk" disabled={!yetkili.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/ekonomik-karar`, { karar: k, kanal, yetkili, gonderen: gonderen || undefined, belge: onayBelge || undefined }), 'Sigorta kararı kaydedildi.')}>Sigorta Kararı: {k}</button>)}
        </div></div>}
        {v.teklifler.map((t) => (
          <div key={t.kimlik} className="soru">
            <span>{t.teklif_no} Rev.{t.surum_no} · {t.teklif_muhatabi} · {t.statu}{t.ana_teklif_no ? ` · Bağlı Olduğu Belge: ${t.ana_teklif_no}` : ''}{t.karar ? ` · ${t.karar}` : ''}{t.onaylayan?.taraf ? ` · Onaylayan: ${t.onaylayan.taraf} (${t.onaylayan.yetkili}, ${t.onaylayan.kanal}, ${tarihSaat(t.onaylayan.zaman)})` : ''} · {eur(t.ara_toplam_eur)} (KDV hariç) · Genel Toplam {eur(t.genel_toplam_eur)} (KDV dahil){/* TST-13: parasal onay kartıyla aynı tutar etiketli */}{t.gecerlilik_bitis_tarihi ? ` · Geçerlilik: ${t.gecerlilik_bitis_tarihi.split('-').reverse().join('.')}` : ''}</span>
            <div className="dugmeler">
              {ticari && t.statu === 'Taslak' && !t.cetvel_eski && <OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/onaya-gonder`, {}), (r) => r?.sonMakam === 'Onaysız' ? 'Teklif onaylandı (bant içi, eşik altı; parasal onay gerekmedi).' : 'Onaya gönderildi.')}>Onaya Gönder</OnayaGonder>}
              {ticari && t.statu === 'Taslak' && <MasrafKalemi dosya={id} teklif={t.kimlik} yap={yap} />}
              {ticari && t.statu === 'Taslak' && <TeklifMadde teklif={t.kimlik} />}
              {ticari && t.statu === 'Taslak' && <TeklifIndirim teklif={t.kimlik} uygular={roller.includes('Genel Müdür Yardımcısı') || roller.includes('CEO')} yap={yap} />}
              {ticari && t.statu === 'Taslak' && <KartelaUyari teklif={t.kimlik} />}
              {ticari && t.statu === 'Taslak' && <TeklifOdemeBilgisi teklif={t.kimlik} yap={yap} vade={t.odeme_vadesi} fatura={t.fatura_bilgisi} />}
              {(t.alt_banda ?? 0) > 0 && <em className="rozet gri" title="Satış fiyatı bandın altındaydı; alt bant değerine taşındı (yalnız LGM ekranında)">Alt Banda Taşındı: {t.alt_banda} Kalem</em>}{/* FKL4-K2 */}
              {t.cetvel_eski && <span className="uyari">Teklif eski kapsam cetveline dayanıyor; onaya gönderilemez. {t.cetvel_yenilenir ? <button className="btn2 kucuk birincil cerceve" onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/guncel-cetvel`, {}), 'Teklif güncel kapsam cetveliyle yeniden kuruldu.')}>Güncel Cetvelle Yenile</button> : <>Keşif Paketi bölümünde Firmadan Revize Teklif İste deyiniz; firmanın yeni paketi onaylanınca teklif kendiliğinden yenilenir. <button type="button" className="btn2 kucuk git cerceve" onClick={() => bolumAc('Keşif Paketi · LGM Kontrolü ve Onay')}>Keşif Paketine Git</button></>}</span>}{/* DMO-10 */}
              {t.bant_disi && <span className="hata">{t.bant_onayli ? 'Bant Dışı · Onaylı' : '⚠ Bant Dışı · Bant Dışı Gerekçesini yazıp Bant Dışı Onayı İste deyiniz (Ticari İşler Direktörü onaylar)'}{/* TST-14 */}</span>}
              {ticari && t.statu === 'Taslak' && t.bant_disi && !t.bant_onayli && <BantOnayi teklif={t.kimlik} yap={yap} />}
              {rollerim.includes('Dosya Sorumlusu') && t.statu === 'Karar' && <CaymaKaydi teklif={t.kimlik} yap={yap} />}
              {rollerim.includes('Dosya Sorumlusu') && t.statu === 'Gönderildi' && t.teklif_muhatabi !== 'Sigorta Şirketi' && <IslakImzaKarari dosya={id} teklif={t.kimlik} yap={yap} />}
              {t.statu === 'Onaylı' && <button className="btn2 kucuk" onClick={() => void yap(() => istek<{ durum: string }>(`/teklif/${t.kimlik}/gonder`, {}).then((r) => { window.dispatchEvent(new Event('sigorta-gonderim')); return { uyari: r.durum === 'Teyit Bekliyor' ? 'Sigortaya gönderim için iki teyit gereklidir; aşağıdaki bölümden teyit ediniz.' : 'Gönderildi.' }; }))}>Gönder</button>}
              {ticari && ['İç Onayda', 'Onaylı', 'Gönderildi', 'Süresi Doldu'].includes(t.statu) && <TeklifRevizyonu teklif={t.kimlik} yap={yap} />}{/* DNT-130 */}
              {t.statu === 'Karar' && ticari && <>
                <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek<{ onay?: string }>(`/teklif/${t.kimlik}/proforma`, {}), (r) => (r?.onay === 'Gerekmedi' ? 'Proforma hazırlandı; tutar onaylı teklifle aynı olduğundan onay gerekmedi. Ödeme ve Fatura bölümünden Muhasebeye Gönder deyiniz.' : 'Proforma Ticari İşler Direktörünün onayına gönderildi.'))}>Proforma Hazırla</button>
                <TicariBekletme dosya={id} yap={yap} />
                {t.karar !== 'Ret' && t.karar !== 'Reddedildi' && <>{/* T3-155 (a): ret kararlı teklifte avans talebi yoktur */}<EksikSatiri eylem="Avans talebi gönderilemez" eksik={[!sonTarih && 'Son Ödeme Tarihi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil cerceve" disabled={!sonTarih} onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/odeme-talebi`, { tur: 'Avans', sonTarih }), 'Ödeme talebi onaya gönderildi.')}>Avans Talebi</button></>}
              </>}
            </div>
            {t.statu === 'Gönderildi' && t.teklif_muhatabi === 'Sigorta Şirketi' && <div className="tam">
              {/* F2b (CEO 26.12.2026, OMG-3 A): eksper veya sigorta şirketinden birinin yazılı onayı yeterlidir; onaylayan taraf seçilir. */}
              <label htmlFor={`ot-${t.kimlik}`}>Onaylayan Taraf</label><select id={`ot-${t.kimlik}`} value={onayTaraf} onChange={(e) => { setOnayTaraf(e.target.value); setYetkili(''); }}><option>Sigorta Şirketi</option><option>Eksper</option></select>
              <OnayKanali belgeli eksper={onayTaraf === 'Eksper'} no={t.kimlik} id={id} kanal={kanal} setKanal={setKanal} yetkili={yetkili} setYetkili={setYetkili} gonderen={gonderen} setGonderen={setGonderen} belge={onayBelge} setBelge={setOnayBelge} />
              <button disabled={!yaziliKanal(kanal)} className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/sigorta-karar`, { taraf: onayTaraf, karar: 'Tam Onay', kanal: kanal, yetkili, gonderen: gonderen || undefined, belge: onayBelge || undefined, ...gelisAlani() }), 'Sigorta kararı kaydedildi.')}>Tam Onay Kaydet</button>
            </div>}
            {t.teklif_muhatabi === 'Sigorta Şirketi' && ['Gönderildi', 'Karar'].includes(t.statu) && <SigortaTeklifIslem id={id} teklif={t.kimlik} statu={t.statu} karar={t.karar} kanal={kanal} setKanal={setKanal} yetkili={yetkili} setYetkili={setYetkili} gonderen={gonderen} setGonderen={setGonderen} onayBelge={onayBelge} setOnayBelge={setOnayBelge} yap={yap} />}
          </div>
        ))}
        <TedarikSuresi id={id} />
        {ticari && <>
          {/* F2a (CEO 25.12.2026): keşif paketiyle gelen teklif Teknik Müdür onayından sonra kendiliğinden oluşur; elle hazırlık Ek Fiyat Teklifi, Acil Tedbir ve kendiliğinden hazırlanamayan teklif içindir. */}
          <details><summary>Elle Fiyat Teklifi Hazırla</summary>
          <Aciklama>Keşif paketiyle gelen teklif, Teknik Müdürün paket onayından sonra kendiliğinden oluşur. Bu form Acil Tedbir Teklifi, kendiliğinden hazırlanamayan teklif ve keşif paketi olmayan eski dosyanın Ek Fiyat Teklifi içindir.</Aciklama>
          <label htmlFor="t-f">Firma Fiyat Teklifi</label><select required id="t-f" value={ft} onChange={(e) => setFt(e.target.value)}><option value="">Seçiniz</option>{v.firma.map((f) => <option key={f.kimlik} value={f.kimlik}>{f.teklif_no} · {eur(f.toplam_eur)} · {f.durum}{f.aralik_disi ? ` · Fiyat aralığının üst sınırını aşan: ${f.aralik_disi} kalem` : ''}</option>)}</select>
          {/* F6a-K2 (CEO 28.12.2026, A): paketli dosyada ek kapsamın Ek Fiyat Teklifi firmanın ek keşif paketiyle kendiliğinden oluşur; ek teklif seçimi yalnız paketsiz dosyada ve kendiliğinden hazırlanamayan paket teklifinde görünür. */}
          {v.teklifler.some((t) => t.statu === 'Karar') && !ekIzinli && <Aciklama>Bu dosya keşif paketiyle yürüyor; ek kapsam için firmaya keşif iş emri verilir, Ek Teknik Rapor ve Ek Fiyat Teklifi firmanın ek keşif paketiyle kendiliğinden oluşur.</Aciklama>}
          {v.teklifler.some((t) => t.statu === 'Karar') && ekIzinli && <><label htmlFor="t-a">Ek Fiyat Teklifi İçin Ana Teklif</label><select id="t-a" value={ek} onChange={(e) => setEk(e.target.value)}><option value="">Ek Teklif Değil</option>{v.teklifler.filter((t) => t.statu === 'Karar').map((t) => <option key={t.kimlik} value={t.kimlik}>{t.teklif_no}</option>)}</select>
            {ek && <><label htmlFor="t-esg">Süreye Etkisi (Ek Gün)</label><input id="t-esg" type="number" min={1} max={365} value={esg} onChange={(e) => setEsg(e.target.value)} /></>}</>}
          <label className="kutu"><input type="checkbox" checked={acilT} onChange={(e) => setAcilT(e.target.checked)} /><span>Acil Tedbir Fiyat Teklifi</span></label>
          {/* YG-1552: çerçeve sözleşmesi olmayan sigorta dosyasında teklif gönderimi için zorunludur. */}
          <div className="yan"><label htmlFor="t-ov">Ödeme Vadesi</label><input id="t-ov" value={ov} onChange={(e) => setOv(e.target.value)} />
          <label htmlFor="t-fb">Fatura Bilgisi</label><input id="t-fb" value={fb} onChange={(e) => setFb(e.target.value)} /></div>
          <EksikSatiri eylem="Fiyat teklifi hazırlanamaz" eksik={[!ft && 'Firma Fiyat Teklifi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!ft} onClick={() => void yap(() => istek(`/dosya/${id}/teklif`, { firmaTeklifi: ft, ekTeklif: ekIzinli && ek ? ek : undefined, ekSureGun: ekIzinli && ek && Number(esg) >= 1 ? Number(esg) : undefined, acilTedbir: acilT || undefined, odemeVadesi: ov.trim() || undefined, faturaBilgisi: fb.trim() || undefined }).then((r) => { taslakTemizle(`ticari:${id}`); return r; }), 'Teklif hazırlandı.')}>Fiyat Teklifi Hazırla</button>
          </details>
          <label htmlFor="t-s">Ödeme Son Tarihi</label><input required id="t-s" type="date" min={new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) /* Statik 8 */} value={sonTarih} onChange={(e) => setSonTarih(e.target.value)} />
        </>}
      </Blok>
      <OnarimTaslagi id={id} yenile={yukle} />{/* F2b (CEO 26.12.2026): onaylı tekliften hazırlanan onarım iş emri taslağı; taslak yoksa görünmez */}
      <Blok baslik="İş Emirleri">
        {v.isEmirleri.length === 0 && <div className="not">İş emri bulunmamaktadır.<div className="ilk-adim">{/* BRN-1: ipucu iş emri türüne göre */}{iskrtYazar ? (ie.tur === 'KN' ? 'İlk adım: Firmayı seçip mali limiti yazınız; firma keşfe gider, Teknik Rapor ve Fiyat Teklifi gönderir.' : ie.tur === 'GR' ? 'İlk adım: Ana iş emrini ve firmayı seçip garanti ve düzeltme işini Firmaya Gönder ile açınız.' : 'İlk adım: Onaylı tekliften iş emrini Firmaya Gönder ile açınız.') : 'Dosyanın ilk iş emri keşif iş emridir; Teknik Müdür açar.'}</div></div>}
        {v.isEmirleri.map((e) => (
          <IsEmriKarti key={e.kimlik} e={e} ana={e.ana_is_emri_ref ? v.isEmirleri.find((a) => a.kimlik === e.ana_is_emri_ref)?.is_emri_no ?? null : null}
            saha={!['Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti'].includes(e.statu) && !(e.paketli && ['Tamamlandı', 'Kapalı'].includes(e.statu))} /* İZL-6: iptal edilen ve keşif paketiyle tamamlanan keşif iş emrinde saha denetimi yok; kapalı işte karne kayıtları yapılabilir */
            iz={!['Taslak', 'İptal'].includes(e.statu)}
            kapat={e.statu === 'Tamamlandı' && rollerim.includes('Dosya Sorumlusu') ? () => { if (window.confirm(`${e.is_emri_no} iş emri kapatılsın mı? Kapatılan iş emri yeniden açılmaz.`)) void yap(() => istek(`/is-emri/${e.kimlik}/kapat`, {}), 'İş emri kapatıldı.'); } : undefined}>
              {e.aski && (rollerim.includes('Dosya Sorumlusu') || roller.includes('Operasyon Müdürü')) && <AskiKarari aski={e.aski} yap={yap} />}
              {e.is_emri_turu === 'KN' && e.statu === 'Taslak' && rollerim.includes('Dosya Sorumlusu') && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/is-emri/${e.kimlik}/firmaya-gonder`, {}), 'Keşif iş emri firmaya gönderildi.')}>Firmaya Gönder</button>}
              {e.statu === 'Başlangıç Kontrolünde' && (tu || rollerim.includes('Saha Koordinatörü') || rollerim.includes('Teknik Müdür')) && <BaslangicKontrolu kimlik={e.kimlik} yap={yap} />}
              {['Aktif', 'Tamamlandı'].includes(e.statu) && (tu || rollerim.includes('Saha Koordinatörü')) && <IlerlemeDogrula isEmri={e.kimlik} />}
              {e.statu === 'Tamamlandı' && tu && (['ON', 'EK', 'GR'].includes(e.is_emri_turu) || (e.is_emri_turu === 'KN' && !e.paketli)) && <><label htmlFor={`gk-${e.kimlik}`}>Garanti Kaynağı (Garanti Tanımlıysa)</label><select id={`gk-${e.kimlik}`} value={gKay[e.kimlik] ?? ''} onChange={(x) => setGKay({ ...gKay, [e.kimlik]: x.target.value })}><option value="">Seçiniz</option>{['İşçilik', 'Firma Tedariki', 'Üretici', 'Müşteri Tedariki'].map((k) => <option key={k}>{k}</option>)}</select>{/* YG-082 */}<button className="btn2 kucuk evet cerceve" onClick={() => void yap(() => istek(`/is-emri/${e.kimlik}/teknik-kabul`, { sonuc: 'Kabul', garantiKaynagi: gKay[e.kimlik] || undefined }), 'Teknik kabul kaydedildi.')}>Teknik Kabul</button></>}
              {e.statu === 'Çekinceli' && rollerim.includes('Dosya Sorumlusu') && <CekinceKarari kimlik={e.kimlik} cekince={e.cekince_aciklamasi ?? null} yap={yap} />}
              {['Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu'].includes(e.statu) && rollerim.includes('Dosya Sorumlusu') && <FirmaBirakti kimlik={e.kimlik} yap={yap} />}
              {e.is_emri_turu === 'KN' && e.statu === 'Kabul Bekliyor' && rollerim.includes('Teknik Müdür') && <FirmaDegistir e={e} dosya={id} yap={yap} />}{/* SDL-K10 */}
              {e.statu === 'Kabul Bekliyor' && rollerim.includes('Dosya Sorumlusu') && <IslakKabul kimlik={e.kimlik} dosya={id} yap={yap} />}
          </IsEmriKarti>
        ))}
        {/* İZL-2, GRD-1 A, IEK-1 (CEO 31.12.2026): "İş emrini dosyanın Teknik Müdürü çıkarır." bilgisi bölüm başlığındaki ? açıklamasına taşındı. */}
        {iskrtYazar && ieTurleri.length > 0 && <>
          <div className="yan"><label htmlFor="e-t">Tür</label><select id="e-t" value={ie.tur} onChange={(x) => setIe({ ...ie, tur: x.target.value })}>{/* DNT-134: yalnız çıkarabileceği türler listelenir (İSE-1: bütün türler Teknik Müdürde); önceden seçilebilip 403 alınıyordu */ izinliIsEmriTurleri(iskrtYazar, v.isEmirleri.length > 0).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
          {ie.tur === 'KN' && v.isEmirleri.filter((e) => e.is_emri_turu === 'KN' && !['Tamamlandı', 'Kapalı', 'İptal', 'Yerine Geçti'].includes(e.statu)).map((e) => <div key={`ea-${e.kimlik}`} className="uyari" role="note">Dosyada açık keşif iş emri var: {e.is_emri_no} ({e.statu}); yenisi açılmaz, gerekiyorsa önce onu iptal ediniz.</div>)}{/* T3-003, T3-031: tamamlanan keşif açık sayılmaz */}{/* DMO-13 */}
          <label htmlFor="e-f">Firma (Tüm Firmalar)</label><select id="e-f" value={ie.firma} onChange={(x) => setIe({ ...ie, firma: x.target.value })}><option value="">Seçiniz</option>{firmalar.filter((f) => !/Pasif|Çıkarıldı/.test(f.engel ?? '')).sort((a, b) => Number(Boolean(a.engel)) - Number(Boolean(b.engel))).map((f) => <option key={f.kimlik} value={f.kimlik} disabled={Boolean(f.engel)}>{/* TST2-13, TST-24: pasif ve çıkarılmış firma listelenmez; kullanılabilir firmalar önce */}{f.ticari_unvan}{f.engel ? ` · ${f.engel}` : ''}</option>)}</select></div>
          <FirmaAdaylari dosya={id} tur={ie.tur} tumListe sec={(k) => setIe({ ...ie, firma: k })} />
          <label htmlFor="e-sg">Firma Seçim Gerekçesi</label><input id="e-sg" value={ie.secim} onChange={(x) => setIe({ ...ie, secim: x.target.value })} />
          <div className="yan"><label htmlFor="e-y">Uygulama Yeri</label><input id="e-y" value={ie.yer} onChange={(x) => setIe({ ...ie, yer: x.target.value })} />
          <label htmlFor="e-bg">Bağımlılıklar (Önce Tamamlanacak İş veya Girdi)</label><input id="e-bg" value={ie.bag} onChange={(x) => setIe({ ...ie, bag: x.target.value })} /></div>
          <label htmlFor="e-k">Kapsam</label><input id="e-k" value={ie.kapsam} onChange={(x) => setIe({ ...ie, kapsam: x.target.value })} />
          {ie.tur !== 'KN' && <><label htmlFor="e-ts">Beklenen Teknik Sonuç</label><input id="e-ts" value={ie.ts ?? ''} onChange={(x) => setIe({ ...ie, ts: x.target.value })} /><label htmlFor="e-yo">Yöntem</label><input id="e-yo" value={ie.yo ?? ''} onChange={(x) => setIe({ ...ie, yo: x.target.value })} /></>}
          {/* DMO-4 (CEO 28.12.2026): onarım, ek iş ve parça hizmetinde önce onaylı teklif seçilir; firma bedeli tekliften gelir ve değiştirilemez (sunucu da tekliften hesaplar). */}
          {(ie.tur === 'ON' || ie.tur === 'EK' || ie.tur === 'PH') && <><label htmlFor="e-tk">Onaylı Teklif</label><select id="e-tk" value={ie.teklif} onChange={(x) => { const t = v.teklifler.find((z) => z.kimlik === x.target.value); setIe({ ...ie, teklif: x.target.value, bedel: t?.firma_bedeli_eur != null ? String(t.firma_bedeli_eur).replace('.', ',') : '' }); }}><option value="">Seçiniz</option>{v.teklifler.filter((t) => t.statu === 'Karar').map((t) => <option key={t.kimlik} value={t.kimlik}>{t.teklif_no}</option>)}</select>
            <label htmlFor="e-b">Firma Bedeli (EUR)</label><input id="e-b" readOnly value={ie.teklif ? ie.bedel : ''} placeholder="Önce onaylı teklifi seçiniz" />
            {ie.teklif && <Aciklama>Onaylı tekliften gelir: onaylanan, masraf dışı kalemlerin firma maliyeti toplamı. Değiştirilemez.</Aciklama>}</>}
          {/* YG-323: keşif iş emri de mali limitle yayımlanır */}{!(ie.tur === 'ON' || ie.tur === 'EK' || ie.tur === 'PH') && <><label htmlFor="e-b">{ie.tur === 'KN' ? 'Mali Limit (EUR)' : 'Firma Bedeli (EUR)'}</label><input id="e-b" inputMode="decimal" value={ie.bedel} onChange={(x) => setIe({ ...ie, bedel: x.target.value })} /></>}
          {ie.tur === 'EK' && v.zarfSapmalari.length > 0 && <><label htmlFor="e-sp">Onarım Zarfı Sapması</label><select id="e-sp" value={ie.sapma} onChange={(x) => setIe({ ...ie, sapma: x.target.value })}><option value="">Sapmaya Bağlanmasın</option>{v.zarfSapmalari.map((z) => <option key={z.kimlik} value={z.kimlik}>{z.is_emri_no} · {z.aciklama}</option>)}</select></>}
          <div className="iki-tarih"><div><label htmlFor="e-bs">Planlanan Başlangıç</label><input id="e-bs" type="date" value={ie.bas} onChange={(x) => setIe({ ...ie, bas: x.target.value })} /></div><div><label htmlFor="e-bt">Hedef Bitiş</label><input id="e-bt" type="date" value={ie.bit} onChange={(x) => setIe({ ...ie, bit: x.target.value })} /></div></div>{/* YG-310: saha penceresi */}
          {v.isEmirleri.length > 0 && <><label htmlFor="e-on">Önce Bitmesi Gereken İş Emri</label><select id="e-on" value={ie.onceki} onChange={(x) => setIe({ ...ie, onceki: x.target.value })}><option value="">Yok</option>{v.isEmirleri.map((e) => <option key={e.kimlik} value={e.kimlik}>{e.is_emri_no}</option>)}</select></>}
          {(ie.tur === 'EK' || ie.tur === 'GR') && <><label htmlFor="e-an">Ana İş Emri</label><select id="e-an" value={ie.ana} onChange={(x) => setIe({ ...ie, ana: x.target.value })}><option value="">Seçiniz</option>{v.isEmirleri.map((e) => <option key={e.kimlik} value={e.kimlik}>{e.is_emri_no}</option>)}</select></>}
          {/* YG-330 */}<label className="kutu"><input type="checkbox" checked={ie.ta} onChange={(x) => setIe({ ...ie, ta: x.target.checked })} /> Tehlikeli Atık Çıkar</label>
          {atikOneri?.oneri && !ie.ta && <DurumSatiri tur="dikkat" bas={<>Bu branştaki geçmiş {atikOneri.toplam} iş emrinin {atikOneri.tehlikeli} tanesinde tehlikeli atık çıktı; işaretlemeniz önerilir</>} />}
          {ie.ta && <><label htmlFor="e-as">Atık Sorumlusu</label><input id="e-as" value={ie.as} onChange={(x) => setIe({ ...ie, as: x.target.value })} /></>}
          <button className="btn2 birincil" onClick={() => void yap(() => istek<{ uyarilar?: string[] }>(`/dosya/${id}/is-emri`, { tehlikeliAtik: ie.ta || undefined, atikSorumlusu: ie.ta && ie.as.trim() ? ie.as : undefined, teknikSonuc: ie.ts || undefined, yontem: ie.yo || undefined, bagimliliklar: ie.bag || undefined, secimGerekcesi: ie.secim || undefined, tur: ie.tur, firma: ie.firma, yer: ie.yer, kapsam: ie.kapsam, bedel: ie.bedel ? sayiOku(ie.bedel) : undefined, teklif: ie.teklif || undefined, ana: ie.ana || undefined, sapma: ie.sapma || undefined, baslangic: ie.bas || undefined, bitis: ie.bit || undefined, onceki: ie.onceki || undefined }).then((r) => { taslakTemizle(`ticari:${id}`); return r; }).then((r: { uyarilar?: string[] }) => (r?.uyarilar?.length ? { ...r, uyari: `İş emri oluşturuldu. ${r.uyarilar.join(' ')}` } : r)), 'İş emri oluşturuldu.')}>İş Emri Oluştur</button>
        </>}
      </Blok>
      {m && <Blok baslik="Ödeme ve Fatura">
        {m.teslimEngeli && <DurumSatiri tur="engel" bas={<>Teslim Engeli: {m.teslimEngeli}</>} />}
        {m.teslimEngeli?.startsWith('Ödeme bekleniyor') && (rollerim.includes('Dosya Sorumlusu') || rollerim.includes('Yedek Sorumlu')) && <TeslimIstisnasi dosya={id} yap={yap} />}{/* DNT-144 */}
        {m.odemeTalepleri.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Tür</th><th className="tutar">Tutar</th><th className="sut-dar">Durum</th>{ticari && <th>İşlem</th>}</tr></thead><tbody>{m.odemeTalepleri.map((o) => <tr key={o.kimlik}><td data-ad="Tür"><b>{o.tur}</b></td><td data-ad="Tutar" className="tutar">{eur(o.tutar_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(o.durum)}`}>{o.durum}</em>{onaydaMi(o.durum) && <OnayBekleyen kimlik={o.kimlik} />}</td>{ticari && <td data-ad="İşlem">{o.durum === 'Gönderildi' && <TalepTahsilati kimlik={o.kimlik} yap={yap} />}</td>}</tr>)}</tbody></STablo></div>}
        {m.faturalar.map((f) => (
          <div key={f.kimlik} className="soru">
            <span>{f.proforma_no} · {f.durum} · {eur(f.toplam_eur)}{f.fatura_no ? ` · Fatura: ${f.fatura_no}` : ''}{f.vade ? ` · Vade: ${f.vade.split('-').reverse().join('.')}` : ''}</span>
            <FaturaTakipFormu id={f.kimlik} />{/* YG-640 */}
            {ticari && <div className="dugmeler">
              {f.durum === 'Proforma' && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/fatura/${f.kimlik}/muhasebeye`, {}), 'Proforma muhasebeye iletildi; fatura bilgisi gelince bu satırdan giriniz.')}>Muhasebeye Gönder</button>}
              {['Faturalandı', 'Kısmi Tahsil'].includes(f.durum) && <OdemeBaglantisi fatura={f.kimlik} yap={yap} />}
            </div>}
            {/* KUR-Ö1 (karar 127): kur farkı faturası formu kaldırıldı; karardan önceki kayıtlar yalnız okunur arşiv listesinde (kayıt yoksa görünmez). */}
            {ticari && f.fatura_no && <KurFarkiArsivi fatura={f.kimlik} />}
            {/* T3-211: fatura alanları yalnız fatura bekleyen proformanın satırında; faturalandıktan sonra gizlenir. T3-201: tarih bugünü geçemez, elle kur gerekçeli. */}
            {ticari && f.durum === 'Muhasebeye İletildi' && <div className="tam">
              <MuhasebeGelenFatura fatura={f.kimlik} yap={yap} />
              <div className="iki-tarih"><div><label htmlFor={`f-n-${f.kimlik}`}>Fatura No (Muhasebeden)</label><input required id={`f-n-${f.kimlik}`} value={fNo} onChange={(e) => setFNo(e.target.value)} /></div><div><label htmlFor={`f-t-${f.kimlik}`}>Fatura Tarihi</label><input required id={`f-t-${f.kimlik}`} type="date" max={istBugun()} value={fTarih} onChange={(e) => setFTarih(e.target.value)} /></div></div>
              <details className="katla"><summary>Kur ve Geliş Zamanı (Yalnız Gerekirse)</summary>
              <div className="iki-tarih"><div><label htmlFor={`f-k-${f.kimlik}`}>Kur (Yalnız TCMB Yayını Yoksa Elle)</label><input id={`f-k-${f.kimlik}`} inputMode="decimal" value={fKur} onChange={(e) => setFKur(e.target.value)} /></div><div><label htmlFor={`f-kt-${f.kimlik}`}>Kur Tarihi</label><input id={`f-kt-${f.kimlik}`} type="date" max={istBugun()} value={fKurT} onChange={(e) => setFKurT(e.target.value)} /></div></div>
              {fKur.trim() && <><label htmlFor={`f-kg-${f.kimlik}`}>Elle Kur Gerekçesi</label><input required id={`f-kg-${f.kimlik}`} placeholder="Örnek: Resmî tatil, TCMB yayını yok" value={fKurG} onChange={(e) => setFKurG(e.target.value)} /></>}
              <label htmlFor={`f-g-${f.kimlik}`}>Muhasebeden Geliş Zamanı (Boşsa Şimdi; 8 Saat İçinde İşlenir)</label><input id={`f-g-${f.kimlik}`} type="datetime-local" value={fGelis} onChange={(e) => setFGelis(e.target.value)} />
              </details>
              <label htmlFor={`f-p-${f.kimlik}`}>Fatura PDF</label><input required id={`f-p-${f.kimlik}`} type="file" accept=".pdf" onChange={(e) => { const d = e.target.files?.[0]; if (d) void belgeYukle(d, 'Müşteri Faturası', f.kimlik).then((b) => setFPdf({ ...fPdf, [f.kimlik]: b })).catch(() => {}); }} />{/* YG-884 */}
              <label className="kutu"><input type="checkbox" checked={Boolean(fhYok[f.kimlik])} onChange={(e) => setFhYok({ ...fhYok, [f.kimlik]: e.target.checked })} /><span>Tahsilat henüz gelmedi (yalnız fatura bilgisini kaydet)</span></label>
              {!fhYok[f.kimlik] && <div className="iki-tarih"><div><label htmlFor={`fh-t-${f.kimlik}`}>Gelen Tahsilat (EUR)</label><input id={`fh-t-${f.kimlik}`} inputMode="decimal" value={fhTutar[f.kimlik] ?? String(f.toplam_eur).replace('.', ',')} onChange={(e) => setFhTutar({ ...fhTutar, [f.kimlik]: e.target.value })} /></div><div><label htmlFor={`fh-d-${f.kimlik}`}>Tahsilat Tarihi (Valör)</label><input id={`fh-d-${f.kimlik}`} type="date" max={istBugun()} value={thTarih || istBugun()} onChange={(e) => setThTarih(e.target.value)} /></div></div>}
              {/* U2-024 (K37): gelen tahsilat sıfırdan büyük olmalıdır; negatif ya da sıfır tutar alanın yanında söylenir ve kayıt düğmesi bekler (önceden fatura kaydedilip tahsilat sessizce atlanıyordu). */}
              {(() => { const tm = fhTutar[f.kimlik]; return !fhYok[f.kimlik] && tm !== undefined && tm.trim() !== '' && !(sayiOku(tm) > 0) ? <div className="hata" role="alert">Gelen tahsilat sıfırdan büyük olmalıdır. Tahsilat henüz gelmediyse yukarıdaki kutuyu işaretleyiniz.</div> : null; })()}
              <EksikSatiri eylem="Fatura bilgisi kaydedilemez" eksik={[!fNo.trim() && 'Fatura No', !fTarih && 'Fatura Tarihi', fKur.trim() && fKurG.trim().length < 5 && 'Elle Kur Gerekçesi', !fPdf[f.kimlik] && 'Fatura PDF', !fhYok[f.kimlik] && (fhTutar[f.kimlik] ?? '1').trim() !== '' && !(sayiOku(fhTutar[f.kimlik] ?? '1') > 0) && 'Gelen Tahsilat (sıfırdan büyük)'].filter(Boolean) as string[]} />
              <button className="btn2 kucuk birincil" disabled={!fNo || !fTarih || !fPdf[f.kimlik] || (!fhYok[f.kimlik] && (fhTutar[f.kimlik] ?? '1').trim() !== '' && !(sayiOku(fhTutar[f.kimlik] ?? '1') > 0))} onClick={() => void yap(async () => { await istek(`/fatura/${f.kimlik}/bilgi`, { no: fNo, tarih: fTarih, kur: fKur ? sayiOku(fKur, false) : undefined, kurTarihi: fKurT || undefined, kurGerekcesi: fKurG.trim() || undefined, pdf: fPdf[f.kimlik], gelis: fGelis ? new Date(fGelis).toISOString() : undefined }); const tm = fhTutar[f.kimlik] ?? String(f.toplam_eur).replace('.', ','); const t = sayiOku(tm); if (!fhYok[f.kimlik] && t > 0) return istek<{ durum: string; kalan: number }>('/tahsilat', { fatura: f.kimlik, tutar: t, tarih: thTarih || istBugun(), kanal: 'Havale' }); return null; }, (r) => (r && (r as { kalan: number }).kalan > 0 ? `Fatura ve tahsilat kaydedildi; kalan ${eur((r as { kalan: number }).kalan)}.` : r ? 'Fatura ve tahsilat kaydedildi; fatura tamamen tahsil edildi.' : 'Fatura bilgisi kaydedildi; tahsilat gelince bu satırdan giriniz.'), `f-${f.kimlik}`)}>Fatura ve Tahsilatı Kaydet</button><Mesaj burada={`f-${f.kimlik}`} />
            </div>}
            {ticari && ['Faturalandı', 'Kısmi Tahsil'].includes(f.durum) && <div className="tam">
              <div className="iki-tarih"><div><label htmlFor={`h-t-${f.kimlik}`}>Tahsilat (EUR)</label><input required id={`h-t-${f.kimlik}`} inputMode="decimal" value={thTutar} onChange={(e) => setThTutar(e.target.value)} /></div><div><label htmlFor={`h-d-${f.kimlik}`}>Tahsilat Tarihi (Valör)</label><input required id={`h-d-${f.kimlik}`} type="date" max={istBugun()} value={thTarih} onChange={(e) => setThTarih(e.target.value)} /></div></div>
              <EksikSatiri eylem="Tahsilat kaydedilemez" eksik={[!thTutar && 'Tahsilat (EUR)', !thTarih && 'Tahsilat Tarihi (Valör)'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!thTutar || !thTarih} onClick={() => void yap(() => istek<{ durum: string; kalan: number }>('/tahsilat', { fatura: f.kimlik, tutar: sayiOku(thTutar), tarih: thTarih, kanal: 'Havale' }), (r) => (r?.kalan > 0 ? `Tahsilat kaydedildi; kalan ${eur(r.kalan)}.` : 'Tahsilat kaydedildi; fatura tamamen tahsil edildi.'), `h-${f.kimlik}`)}>Havale Tahsilatı</button><Mesaj burada={`h-${f.kimlik}`} />{/* T3-217 */}
            </div>}
            {ticari && ['Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi'].includes(f.durum) && <FaturaDuzelt fatura={f.kimlik} yap={yap} />}
          </div>
        ))}
        {m.hakedisler.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Hakediş No</th><th className="tutar">Brüt</th><th className="tutar">Kesinti</th><th className="tutar">Net</th><th className="sut-dar">Statü</th><th className="sut-dar" /></tr></thead>
        <tbody>{m.hakedisler.map((h) => <tr key={h.kimlik}><td data-ad="Hakediş No"><b>{h.hakedis_no}</b> <PdfBag kod="FR-TIC-003" id={h.kimlik} />{h.limit && <div className="not">{h.limit.nihai ? `Nihai hakediş · Kalan ${eur(h.limit.kalan)}` : `Ara hakediş · Doğrulanmış ilerleme %${String(h.limit.ilerleme).replace('.', ',')} · Yarı tavan ${eur(h.limit.yarim)} (ara ödemeler ve avans dahil ${eur(h.limit.araToplam)}) · Kalan ${eur(h.limit.kalan)}`}</div>}</td><td data-ad="Brüt" className="tutar">{eur(h.bu_donem_brut)}</td><td data-ad="Kesinti" className="tutar">{eur(h.kesinti)}</td><td data-ad="Net" className="tutar">{eur(h.net)}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${h.statu === 'Doğrulama Bekliyor' ? 'sari' : durumRenk(h.statu)}`}>{h.statu}</em></td><td className="sut-dar"><div className="dugmeler">{h.statu === 'Doğrulama Bekliyor' && m.hakedisDogrular && <><button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/hakedis/${h.kimlik}/dogrula`, {}))}>Doğrula</button><HakedisIade kimlik={h.kimlik} yap={yap} /></>}{h.statu === 'Doğrulandı' && ticari && <button className="btn2 kucuk birincil cerceve" onClick={() => void yap(() => istek(`/hakedis/${h.kimlik}/odeme-talimati`, {}), 'Talimat onaya gönderildi.')}>Ödeme Talimatı</button>}{ticari && h.firma_fatura_no && h.talimatsiz && <button className="btn2 kucuk ertele cerceve" onClick={() => { const gr = window.prompt('İade gerekçesi'); if (gr?.trim()) void yap(() => istek(`/hakedis/${h.kimlik}/fatura-iade`, { gerekce: gr }), 'Fatura iade edildi.'); }}>Faturayı İade Et</button>}</div></td></tr>)}</tbody></STablo></div>}
        {asama === 'Teslim' && !teslimBitti /* Şüphe 1 (KLC-1): teslimi tamamlanmış dosyada Teslimi Başlat ve alanları görünmez */ && rollerim.includes('Dosya Sorumlusu') && <><Aciklama>Teslim süresi değerlendirmesi, alıcı doğrulaması (yat sahibinin portal hesabı) ve Teslime Hazır bildirimi Teslimi Başlat ile kendiliğinden yapılır.</Aciklama>{/* H15 (Bölüm 4.2) */}
          <label htmlFor="tk-ee">Envantere Göre Eksik (Yoksa Boş Bırakınız)</label><input id="tk-ee" value={envEksik} onChange={(e) => setEnvEksik(e.target.value)} />
          <TeslimEdenSec dosya={id} deger={tEden} degisti={setTEden} />
          <button className="btn2 evet" disabled={Boolean(m.teslimEngeli)} onClick={() => void yap(() => istek(`/dosya/${id}/teslim`, { envanterEksik: envEksik || undefined, teslimEden: tEden || undefined }), 'Teslim onayı yat sahibine gönderildi.')}>Teslimi Başlat</button></>}
        {/* ÖDF-Ö1 (CEO 02.01.2027, karar 127): seyrek alanlar (itiraz, üçüncü kişi, taahhüt, kurtarma sağlayıcı ödemesi, tarama, hukuk kararı, uyuşmazlık, mahsup, keşif bedeli ve ayrı kalem) kapalı "Diğer İşlemler" bölümünde; olağan fatura, tahsilat, hakediş ve teslim alanları üstte, bu bölüm en altta. İçeride kayıt ya da uyarı varsa bölüm açık gelir. Kontrol kaldırılmadı. */}
        <DigerIslemler veri={m.itirazlar.length > 0 || (m.duzeltmeler ?? []).length > 0 || m.gecikme.length > 0 || Boolean(m.kredi?.uyari || m.kredi?.asim) || m.ayriKalemler.length > 0}>
          <AlacakBolumu dosya={id} m={m} ticari={ticari} roller={roller} yap={yap} />
          {ticari && <MahsupAvans dosya={id} isEmirleri={m.isEmirleri} yap={yap} />}
          {(ticari || m.sigortali) && <KesifVeAyriKalem dosya={id} ticari={ticari} ds={roller.includes('Dosya Sorumlusu')} sigortali={m.sigortali} kalemler={m.ayriKalemler} yap={yap} />}
        </DigerIslemler>
      </Blok>}
      {v && m && <DosyaEkIslemler id={id} firmaTeklifleri={v.firma} teklifler={v.teklifler} sigortali={m.sigortali} ticari={ticari} ds={rollerim.includes('Dosya Sorumlusu')} roller={roller} rollerim={rollerim} firmalar={[...new Map(m.isEmirleri.map((x) => [x.kurulus_ref, x])).values()]} />}
    </>
  );
}

/**
 * U6-Y02 (K42): çözüm ortağının iş emri durumu liste satırında ve iş emri ayrıntısında aynı yazılır. Keşif iş emri başlangıç kontrolünde ya da aktifken
 * "Keşif Sürüyor" (K35, U2-018); keşifsiz teklif izinli keşif iş emrinde kabul adımı olmadığından "Teklif Bekleniyor" (Y-05, KŞF-1); diğerlerinde kayıt durumu.
 */
const firmaIeDurumu = (e: { tur: string; statu: string; kesifsizIzin?: boolean }) => (e.tur === 'KN' && ['Başlangıç Kontrolünde', 'Aktif'].includes(e.statu) ? 'Keşif Sürüyor' : e.kesifsizIzin ? 'Teklif Bekleniyor' : e.statu);
interface IsEmri { hakedisBekliyor?: boolean; /** Y-05 (K38) */ kesifsizIzin?: boolean; kimlik: string; dosya: string; isEmriNo: string; anaIsEmriNo?: string | null; tur: string; statu: string; dosyaNo: string; oncelik: string; yat: string; yatTuru: string | null; yer: string; kapsam: string; bedel: string | null; yanitSon: string | null; yanit: string | null }
interface FaturaBildirimi { tarih: string; kur: number }
/** DNT-23: firmanın gönderdiği hakediş; fatura bilgisi tamamlanmamışsa faturaBekleniyor, bildirim geldiyse faturaBildirimi dolu. */
interface FirmaHakedis { redGerekcesi?: string | null; kimlik: string; hakedisNo: string; statu: string; brut: string; net: string; faturaNo: string | null; faturaTarihi: string | null; faturaBekleniyor: boolean; iadeGerekcesi: string | null; faturaBildirimi: FaturaBildirimi | null }
/** HKD-1, HKD-2: iş emrinin hakediş durumu (api/src/hakedis_limit.ts). */
interface HakedisDurumu { bedel: number; onceki: number; kalan: number; nihai: boolean; nihaiVerildi: boolean; ilerleme: number; yarim: number; avans: number; grupAra: number; araEnCok: number; dilim: number; sonrakiTarih: string | null }
interface FirmaAyrinti extends IsEmri { hakedisDurumu?: HakedisDurumu | null; /** K35 */ ilerlemeKaniti?: boolean; acilVarisZamani?: string | null; onKosullar?: string[] | null; kesifTarihiGerekir?: boolean; /** U2-008 (K37) */ kesifsizIzin?: boolean; kesifZamani?: string | null; faturaBildirimi?: FaturaBildirimi | null; hakedisler?: FirmaHakedis[]; bolgeler?: Parameters<typeof BolgeGorunumu>[0]['bolgeler']; secilmeyenKalemler?: string | null; ilerlemeler?: { kimlik: string; kalem: string; miktar: number; zaman: string; durum: string; iadeGerekcesi: string | null }[]; kalemler: { aciklama: string; miktar: string; birim: string; gerceklesen_miktar: string; /** SDL-K13 */ beyan_miktar?: number; kalan?: number; ana_brans?: string | null; alt_brans?: string | null; tali_brans?: string | null; kabul_olcutu?: string | null; teknik_pay?: string; olculemez?: boolean; birim_fiyat?: number | null; tutar?: number | null }[]; guvenlik?: string[]; bitis?: string | null }
interface AcilCagri { kimlik: string; cagri_no: string; son_zaman: string; konum: string; yat_tipi: string | null; olay_turu: string; tehlike: string; hizmet_turu: string | null; erisim: string | null; erisim_konumu: string | null }

/** YG-371, YG-372, YG-373: izni firma tesisten alır ve belgesini yükler; LGM düzenlemez. Sıcak iş ve kapalı alanda gaz ölçümü istenir. */
/** OND-11: keşif tarihi gösterilir; firma gerekçeyle değiştirir (Dosya Sorumlusuna bilgi gider). */
function KesifTarihi({ isEmri, zaman, yap }: { isEmri: string; zaman: string | null; yap: FirmaYap }) {
  const [ac, setAc] = useState(false); const [z, setZ] = useState(''); const [n, setN] = useState('');
  return <div className="not">Keşif Tarihi: {zaman ? tarihSaat(zaman) : 'LGM planlıyor'} {!ac && <button type="button" className="btn2 kucuk birincil cerceve" onClick={() => setAc(true)}>Tarihi Değiştir</button>}
    {ac && <div className="yan"><label htmlFor={`kt-z-${isEmri}`}>Yeni Tarih ve Saat</label><input id={`kt-z-${isEmri}`} type="datetime-local" value={z} onChange={(e) => setZ(e.target.value)} />
      <label htmlFor={`kt-n-${isEmri}`}>Neden</label><input id={`kt-n-${isEmri}`} placeholder="Örnek: Hava koşulları, yata erişim yok" value={n} onChange={(e) => setN(e.target.value)} />
      <EksikSatiri eylem="Kaydedilemez" eksik={[!z && 'Yeni Tarih ve Saat', n.trim().length < 5 && 'Neden (En Az 5 Karakter)'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!z || n.trim().length < 5} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/kesif-zamani`, { zaman: new Date(z).toISOString(), neden: n.trim() }), 'Keşif tarihi değiştirildi; Dosya Sorumlusuna bildirildi.').then(() => { setAc(false); setZ(''); setN(''); })}>Kaydet</button>
      <button type="button" className="btn2 kucuk" onClick={() => setAc(false)}>Vazgeç</button></div>}</div>;
}
/** OND-14: alt yüklenici kullanılacaksa önceden Operasyon Müdürü onayına gönderilir (YG-411). */
function AltYuklenici({ isEmri, yap }: { isEmri: string; yap: FirmaYap }) {
  const [ad, setAd] = useState(''); const [k, setK] = useState('');
  return <div className="ozet"><b>Alt Yüklenici Onayı</b><Aciklama>Bu işte alt yüklenici çalıştıracaksanız önce onaya gönderiniz; onaysız alt yüklenici çalıştırılamaz.</Aciklama>
    <div className="yan"><label htmlFor={`ay-a-${isEmri}`}>Alt Yüklenici Adı</label><input id={`ay-a-${isEmri}`} value={ad} onChange={(e) => setAd(e.target.value)} />
    <label htmlFor={`ay-k-${isEmri}`}>Kapsam</label><input id={`ay-k-${isEmri}`} value={k} onChange={(e) => setK(e.target.value)} /></div>
    <EksikSatiri eylem="Onaya gönderilemez" eksik={[!ad.trim() && 'Alt Yüklenici Adı', !k.trim() && 'Kapsam'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!ad.trim() || !k.trim()} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/alt-yuklenici`, { ad: ad.trim(), kapsam: k.trim() }), 'Alt yüklenici talebi onaya gönderildi.').then(() => { setAd(''); setK(''); })}>Onaya Gönder</button></div>;
}
/** OND-20: açık çalışma izni kapatılır; sıcak işte en az 60 dakika yangın gözetimi girilir. */
function AcikIzinler({ isEmri, yap }: { isEmri: string; yap: FirmaYap }) {
  const [l, setL] = useState<{ kimlik: string; izin_turu: string; izin_no: string | null; bitis: string | null }[]>([]); const [g, setG] = useState<Record<string, string>>({});
  const yk = () => void istek<typeof l>(`/firma-portal/is-emri/${isEmri}/calisma-izinleri`).then(setL).catch(() => setL([]));
  useEffect(yk, [isEmri]);
  if (!l.length) return null;
  return <div className="ozet"><b>Açık Çalışma İzinleri</b>{l.map((x) => { const sicak = /sıcak/i.test(x.izin_turu); return <div key={x.kimlik} className="yan"><span>{x.izin_turu}{x.izin_no ? ` · ${x.izin_no}` : ''}{x.bitis ? ` · Bitiş: ${tarihSaat(x.bitis)}` : ''}</span>
    {sicak && <><label htmlFor={`iz-g-${x.kimlik}`}>Yangın Gözetimi (dk)</label><input id={`iz-g-${x.kimlik}`} inputMode="numeric" value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} /></>}
    <button className="btn2 kucuk evet" disabled={sicak && !(Number(g[x.kimlik]) >= 60)} onClick={() => void yap(() => istek(`/firma-portal/calisma-izni/${x.kimlik}/kapat`, { gozetimDk: sicak ? Number(g[x.kimlik]) : undefined }), 'Çalışma izni kapatıldı.').then(yk)}>İzni Kapat</button></div>; })}
    {l.some((x) => /sıcak/i.test(x.izin_turu)) && <Aciklama>Sıcak işte izni kapatmak için en az 60 dakikalık yangın gözetimini giriniz.</Aciklama>}</div>;
}
function CalismaIzni({ isEmri, yap }: { isEmri: string; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [f, setF] = useState({ tur: 'Sıcak iş', tesis: '', no: '', veren: '', baslangic: '', bitis: '', belge: '', oksijen: '', yanici: '' });
  const gaz = /sıcak|kapalı/i.test(f.tur);
  return <Blok baslik="Çalışma İzni Belgesi">
    <div className="yan"><label htmlFor="ci-t">İzin Türü</label><select id="ci-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Sıcak iş', 'Kapalı alan', 'Yüksekte çalışma', 'Enerji kesme/kilitleme'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="ci-s">Tesis</label><input id="ci-s" value={f.tesis} onChange={(e) => setF({ ...f, tesis: e.target.value })} />
    <label htmlFor="ci-n">İzin No</label><input id="ci-n" value={f.no} onChange={(e) => setF({ ...f, no: e.target.value })} /></div>
    <label htmlFor="ci-v">İzni Veren</label><input id="ci-v" value={f.veren} onChange={(e) => setF({ ...f, veren: e.target.value })} />
    <div className="iki-tarih"><div><label htmlFor="ci-b">Başlangıç</label><input id="ci-b" type="datetime-local" value={f.baslangic} onChange={(e) => setF({ ...f, baslangic: e.target.value })} /></div><div><label htmlFor="ci-e">Bitiş (En Çok 12 Saat)</label><input id="ci-e" type="datetime-local" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div></div>
    {gaz && <div className="iki-tarih"><div><label htmlFor="ci-o">Oksijen (%)</label><input id="ci-o" inputMode="decimal" value={f.oksijen} onChange={(e) => setF({ ...f, oksijen: e.target.value })} /></div><div><label htmlFor="ci-y">Yanıcı Gaz (%)</label><input id="ci-y" inputMode="decimal" value={f.yanici} onChange={(e) => setF({ ...f, yanici: e.target.value })} /></div></div>}
    <BelgeSec ad="İzin Belgesi" bagTuru="İş Emri" bagKimligi={isEmri} deger={f.belge} sec={(k) => setF({ ...f, belge: k })} />
    <EksikSatiri eylem="İzin belgesi kaydedilemez" eksik={[!f.belge && 'İzin Belgesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!f.belge} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/calisma-izni`, { ...f, baslangic: f.baslangic && new Date(f.baslangic).toISOString(), bitis: f.bitis && new Date(f.bitis).toISOString(), oksijen: gaz ? sayiOku(f.oksijen) : undefined, yanici: gaz ? sayiOku(f.yanici) : undefined }), 'İzin belgesi kaydedildi.')}>İzin Belgesini Kaydet</button>
  </Blok>;
}

/** YG-428, YG-429, YG-1518: fiyat içermez; Firma Değerlendirmesi zorunlu; son zaman görünür. */
function FirmaRapor({ isEmri, yap }: { isEmri: string; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [v, setV] = useState<{ rapor: { rapor_no: string } | null; sonZaman: string } | null>(null); const [km, setKm] = useState<KartelaMiktar[]>([]); const [f, setF] = useState({ tarih: '', bulgular: '', oneriler: '', malzeme: '', sure: '', degerlendirme: '', resmi: '', miktar: '' }); const [foto, setFoto] = useState<string[]>([]); const [fs, setFs] = useState(''); // YG-427
  const yukle = () => istek<NonNullable<typeof v>>(`/firma-portal/is-emri/${isEmri}/teknik-rapor`).then(setV);
  useEffect(() => { void yap(yukle); }, [isEmri]);
  if (!v) return null;
  if (v.rapor) return <Blok baslik="Firma Teknik Raporu"><div>{kayitAdi(v.rapor.rapor_no) /* KOD-Ö1 */} iletildi.</div></Blok>;
  return <Blok baslik="Firma Teknik Raporu">
    <Aciklama>{`Son Zaman: ${ay(saat(v.sonZaman))}`}</Aciklama>
    <label htmlFor="fr-t">İnceleme Tarihi</label><input id="fr-t" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} />
    <label htmlFor="fr-b">Bulgular</label><textarea id="fr-b" value={f.bulgular} onChange={(e) => setF({ ...f, bulgular: e.target.value })} />
    <label htmlFor="fr-o">Önerilen İşlemler</label><textarea id="fr-o" value={f.oneriler} onChange={(e) => setF({ ...f, oneriler: e.target.value })} />
    <div className="yan"><label htmlFor="fr-m">Malzeme İhtiyacı</label><input id="fr-m" value={f.malzeme} onChange={(e) => setF({ ...f, malzeme: e.target.value })} />
    <label htmlFor="fr-s">Tahmini Süre (İş Günü)</label><input id="fr-s" inputMode="numeric" value={f.sure} onChange={(e) => setF({ ...f, sure: e.target.value })} /></div>
    <label htmlFor="fr-r">Önerilen İşlemler İçin Resmî / Klas Onayı Gerekir mi?</label><select id="fr-r" value={f.resmi} onChange={(e) => setF({ ...f, resmi: e.target.value })}><option value="">Seçiniz</option><option>Evet</option><option>Hayır</option></select>
    <div className="alan-baslik">İş Kalemi Miktarları</div><KartelaMiktarSecici satirlar={km} degisti={setKm} />
    <BelgeSec ad="Rapor Fotoğrafı" bagTuru="İş Emri" bagKimligi={isEmri} deger={fs} sec={(k) => { setFs(''); if (k && !foto.includes(k)) setFoto([...foto, k]); }} />{foto.length > 0 && <Aciklama>{`${ay(foto.length)} fotoğraf eklendi.`}</Aciklama>}
    <label htmlFor="fr-d">Firma Değerlendirmesi</label><textarea id="fr-d" value={f.degerlendirme} onChange={(e) => setF({ ...f, degerlendirme: e.target.value })} />
    <button className="btn2 evet" onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/teknik-rapor`, { ...f, resmi: undefined, miktar: undefined, sure: Number(f.sure), resmiOnay: f.resmi ? f.resmi === 'Evet' : undefined, fotograflar: foto, miktarlar: km.filter((x) => x.miktar.trim()).map((x) => ({ kalem: `${x.kod} · ${x.islem}`, miktar: x.miktar, birim: x.birim })) }).then(yukle), 'Raporunuz iletildi.')}>Raporu Onayla ve Gönder</button>
  </Blok>;
}

/**
 * YG-430: firma yalnız kendi birim fiyatını girer; müşteri fiyatı görünmez. FKL-K4 (CEO 28.12.2026): kartelalı satırda fiyat aralığı (maliyet bandı) görünür; birim fiyat
 * aralığın üst sınırını aşarsa uyarı çıkar (gönderimi engellemez), alt sınırın altında uyarı yoktur. Kalemleri onaylı kapsam belirler (eski akış).
 */
function FirmaFiyat({ dosya, yap }: { dosya: string; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [l, setL] = useState<{ kimlik: string; aciklama: string; miktar: string; birim: string; bandAlt?: number | null; bandUst?: number | null }[]>([]); const [f, setF] = useState<Record<string, string>>({});
  const [iletildi, setIletildi] = useState<string | null>(null); // DMO-13
  useEffect(() => { void istek<{ iletildi: string | null }>(`/firma-portal/dosya/${dosya}/teklif-iletildi`).then((r) => { setIletildi(r.iletildi); if (!r.iletildi) void yap(() => istek<typeof l>(`/firma-portal/dosya/${dosya}/kapsam`).then(setL)); }).catch(() => void yap(() => istek<typeof l>(`/firma-portal/dosya/${dosya}/kapsam`).then(setL))); }, [dosya]);
  if (iletildi) return <Aciklama>{`Bu dosyanın teknik raporu ve fiyat teklifi ${ay(iletildi)} ile iletildi; bu iş emrinde ayrıca fiyat teklifi gerekmez.`}</Aciklama>;
  if (!l.length) return null;
  return <Blok baslik="Firma Fiyat Teklifi">{l.map((s) => <div key={s.kimlik}><label htmlFor={`fy-${s.kimlik}`}>{s.aciklama} · {miktarYaz(s.miktar)} {s.birim} · Birim Fiyat (EUR)</label><input id={`fy-${s.kimlik}`} inputMode="decimal" value={f[s.kimlik] ?? ''} onChange={(e) => setF({ ...f, [s.kimlik]: e.target.value })} />
    {s.bandAlt != null && s.bandUst != null && <Aciklama>{`Fiyat aralığı: ${ay(eur(s.bandAlt))} – ${ay(eur(s.bandUst))} / ${ay(s.birim)}`}</Aciklama>}
    <FiyatUyarisi fiyat={sayiOku(f[s.kimlik] ?? '')} bandUst={s.bandUst ?? null} /></div>)}<button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma-portal/dosya/${dosya}/fiyat`, { kalemler: l.map((s) => ({ satir: s.kimlik, fiyat: Number((f[s.kimlik] ?? '').replace(',', '.')) })) }), 'Fiyat teklifiniz gönderildi.')}>Fiyat Teklifini Gönder</button></Blok>;
}

/**
 * FKL-K5 (CEO 28.12.2026): iş emrinde yapılacak işler Ana / Alt / Tali Branş ve İşlem Kalemi olarak iletilir. Aynı branş grubundaki kalemler art arda sıralanır,
 * grubun branş hücreleri yalnız ilk satırda yazılır (sade). Kartela dışı kalemde Ana Branş hücresinde "Kartela Dışı" yazar.
 */
function bransSirali<T extends { aciklama: string; ana_brans?: string | null; alt_brans?: string | null; tali_brans?: string | null }>(l: T[]): { k: T; g: [string, string, string] }[] {
  const a = (k: T) => (k.ana_brans ? `${k.ana_brans}|${k.alt_brans}|${k.tali_brans}` : '');
  const s = [...l].sort((x, y) => (x.ana_brans ? 0 : 1) - (y.ana_brans ? 0 : 1) || a(x).localeCompare(a(y), 'tr') || x.aciklama.localeCompare(y.aciklama, 'tr'));
  let once: string | null = null;
  return s.map((k) => { const g = a(k); const ilk = g !== once; once = g; return { k, g: !k.ana_brans ? ['Kartela Dışı', '', ''] : ilk ? [k.ana_brans, k.alt_brans ?? '', k.tali_brans ?? ''] : ['', '', ''] }; });
}

/** YG-292, YG-388: firma yalnız kendi uygunsuzluğunu görür ve yanıtlar. */
function FirmaUygunsuzluk({ yap }: { yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [l, setL] = useState<{ kimlik: string; uygunsuzluk_no: string; sinif: string; gercek_durum: string; statu: string; firma_yaniti: string | null }[]>([]); const [y, setY] = useState<Record<string, string>>({});
  const yukle = () => istek<typeof l>('/firma-portal/uygunsuzluklar').then(setL);
  useEffect(() => { void yukle().catch(() => {}); }, []);
  const acik = l.filter((u) => u.statu !== 'Kapalı' && u.statu !== 'Geçersiz');
  if (!acik.length) return null;
  return <Blok baslik="Uygunsuzluklar">{acik.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Uygunsuzluk No</th><th className="sut-dar">Sınıf</th><th>Gerçek Durum</th><th>Yanıt</th></tr></thead>
    <tbody>{acik.map((u) => <tr key={u.kimlik}><td data-ad="Uygunsuzluk No"><b>{u.uygunsuzluk_no}</b></td><td data-ad="Sınıf" className="sut-dar"><em className="rozet lac">{u.sinif}</em></td><td data-ad="Gerçek Durum">{u.gercek_durum}</td><td data-ad="Yanıt"><label htmlFor={`fu-${u.kimlik}`}>Yanıtınız</label><input id={`fu-${u.kimlik}`} value={y[u.kimlik] ?? u.firma_yaniti ?? ''} onChange={(e) => setY({ ...y, [u.kimlik]: e.target.value })} /><button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/firma-portal/uygunsuzluk/${u.kimlik}/yanit`, { yanit: y[u.kimlik] }).then(yukle), 'Yanıtınız kaydedildi.')}>Yanıtla</button></td></tr>)}</tbody></STablo></div>}</Blok>;
}

/**
 * DMO-8 (CEO 29.12.2026): firma iş emrinde tek "Teknik Durum ve Ek İş" bölümü. Teknik durum notu günlük kayda eklenir; işte ek iş çıkarsa açıklama ve fotoğrafla
 * bildirilir, Dosya Sorumlusu ek keşif iş emri verir (firma fiyat yazmaz; ek kapsam ek keşif paketiyle gelir).
 */
function TeknikDurumEkIs({ isEmri, yap, gomulu = false }: { isEmri: string; yap: (f: () => Promise<any>, t?: string) => Promise<any>; gomulu?: boolean }) {
  const TK = `teknik-durum:${isEmri}`; const [not_, setNot] = useTaslakDurum(TK, 'not', ''); const [ekVar, setEkVar] = useTaslakDurum(TK, 'ekVar', false); const [ek, setEk] = useTaslakDurum(TK, 'ek', ''); const [foto, setFoto] = useTaslakDurum<string[]>(TK, 'foto', []); // TST-E, FOT-1: birden çok fotoğraf
  const ekEksik = ekVar && (ek.trim().length < 10 || !foto.length);
  const gonder = () => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/teknik-durum`, { not: not_.trim() || undefined, ekIs: ekVar ? { aciklama: ek.trim(), fotograf: foto[0], fotograflar: foto } : undefined }), ekVar ? 'Ek iş Dosya Sorumlusuna bildirildi; ek keşif iş emri size iletilecektir.' : 'Teknik durum notu günlük kayda eklendi.').then(() => { taslakTemizle(TK); setFoto([]); });
  const ic = <>{/* K28: gomulu iken Sorun veya Gecikme Bildir kutusunun içinde kendi kutusu çizilmez */}
    <label htmlFor={`td-n-${isEmri}`}>Teknik Durum Notu</label><textarea id={`td-n-${isEmri}`} placeholder="Örnek: Söküm tamamlandı, alt yüzeyde ek çatlak yok" value={not_} onChange={(e) => setNot(e.target.value)} />
    <label className="secim"><input type="checkbox" checked={ekVar} onChange={(e) => setEkVar(e.target.checked)} /> İşte Ek İş Çıktı</label>
    {ekVar && <>
      <label htmlFor={`td-e-${isEmri}`}>Ek İşin Açıklaması</label><textarea id={`td-e-${isEmri}`} required placeholder="Ne bulundu, nerede, neden ek iş gerekiyor" value={ek} onChange={(e) => setEk(e.target.value)} />
      <FotografListesi id={`td-foto-${isEmri}`} etiket="Ek İş Fotoğrafları" degerler={foto} degis={setFoto} bagTuru="İş Emri" bagKimligi={isEmri} tur="Saha Fotoğrafı" kamera />
      {ekEksik && <Aciklama>Ek işi bildirmek için en az 10 karakterlik açıklama yazıp fotoğraf yükleyiniz.</Aciklama>}
    </>}
    <EksikSatiri yan eylem="Kaydedilemez" eksik={[!not_.trim() && !ekVar && 'Teknik Durum Notu', ekVar && ek.trim().length < 10 && 'Ek İşin Açıklaması (En Az 10 Karakter)', ekVar && !foto.length && 'Ek İş Fotoğrafı'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={(!not_.trim() && !ekVar) || ekEksik} onClick={gonder}>{ekVar ? 'Ek İşi Bildir' : 'Notu Kaydet'}</button>
  </>;
  return gomulu ? <div className="ozet"><b>Teknik Durum ve Ek İş</b>{ic}</div> : <Blok baslik="Teknik Durum ve Ek İş">{ic}</Blok>;
}

/** YG-1574 A7 Çözüm Ortağı: İşleminizi Bekleyenler, acil çağrı, iş emirleri, kabul kodla, ilerleme ve hakediş. Müşteri bilgisi ve müşteri fiyatı yoktur (YG-294). */
/** YG-1624: Dosya No, İş Emri No veya Yat Adı. */
function FirmaArama() {
  const [q, setQ] = useState(''); const [l, setL] = useState<{ kimlik: string; is_emri_no: string; statu: string; dosya_no: string; yat_adi: string }[]>([]);
  return <><label htmlFor="fa-q">Dosya No, İş Emri No veya Yat Adı</label><input id="fa-q" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length >= 2) void istek<typeof l>(`/firma-portal/ara?q=${encodeURIComponent(e.target.value.trim())}`).then(setL).catch(() => setL([])); else setL([]); }} />
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">İş Emri No</th><th>Dosya No</th><th className="sut-dar">Statü</th></tr></thead><tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="İş Emri No" className="sut-dar"><b>{x.is_emri_no}</b></td><td data-ad="Dosya No">{dosyaEt(x.dosya_no, x.yat_adi)}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em>{onaydaMi(x.statu) && <OnayBekleyen kimlik={x.kimlik} />}</td></tr>)}</tbody></STablo></div>}</>;
}

/** YG-1566, YG-1070: Yat Yetkilisi belgesinin kontrolü; onay türleri belgede yazılı olanlar. */
function YetkiBelgeleri() {
  const ONY: [string, string][] = [['ONY-05', 'Değişiklik Onayı'], ['ONY-06', 'Ek İş Ret Beyanı'], ['ONY-07', 'Muadil Parça Onayı'], ['ONY-08', 'İadesi Mümkün Olmayan Parça'], ['ONY-09', 'Deniz Denemesi'], ['ONY-10', 'Garanti İşi Planı'], ['ONY-23', 'Fiyat Teklifi ve Sözleşme'], ['ONY-24', 'Keşif Teklifi'], ['ONY-25', 'Ek Fiyat Teklifi'], ['ONY-27', 'Teslim Tutanağı'], ['ONY-30', 'Yata Erişim ve Kurtarma']];
  const { yap, Mesaj } = useYap(() => undefined); const [l, setL] = useState<{ kullanici_ref: string; ad_soyad: string; rol: string; sahip_ad: string }[]>([]); const [f, setF] = useState<Record<string, { islemler: string[]; limit: string; bitis: string; odeme: boolean }>>({});
  const yk = () => istek<typeof l>('/yat-yetkilisi/bekleyen').then(setL);
  useEffect(() => { void yk().catch(() => {}); }, []);
  if (!l.length) return null;
  return <Blok baslik="Yetki Belgesi Kontrolü"><Mesaj />{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>Rol</th><th>Yat Sahibi</th><th>Yetki</th></tr></thead>
    <tbody>{l.map((x) => { const v = f[x.kullanici_ref] ?? { islemler: [], limit: '', bitis: '', odeme: false }; const d = (z: Partial<typeof v>) => setF({ ...f, [x.kullanici_ref]: { ...v, ...z } }); return <tr key={x.kullanici_ref}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Rol">{x.rol}</td><td data-ad="Yat Sahibi">{x.sahip_ad}</td><td data-ad="Yetki"><div className="tam">
    {ONY.map(([k, a]) => <label className="kutu" key={k}><input type="checkbox" checked={v.islemler.includes(k)} onChange={(e) => d({ islemler: e.target.checked ? [...v.islemler, k] : v.islemler.filter((y) => y !== k) })} /><span>{a}</span></label>)}
    <div className="iki-tarih"><div><label htmlFor={`yb-l-${x.kullanici_ref}`}>Tek İşlem Limiti (EUR)</label><input required id={`yb-l-${x.kullanici_ref}`} inputMode="decimal" value={v.limit} onChange={(e) => d({ limit: e.target.value })} /></div><div><label htmlFor={`yb-b-${x.kullanici_ref}`}>Bitiş Tarihi</label><input required id={`yb-b-${x.kullanici_ref}`} type="date" value={v.bitis} onChange={(e) => d({ bitis: e.target.value })} /></div></div>
    <EksikSatiri eylem="Yetki kaydedilemez" eksik={[!v.islemler.length && 'İşlem', !v.limit && 'Tek İşlem Limiti (EUR)', !v.bitis && 'Bitiş Tarihi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!v.islemler.length || !v.limit || !v.bitis} onClick={() => void yap(() => istek(`/yat-yetkilisi/${x.kullanici_ref}/dogrula`, { islemler: v.islemler, limit: sayiOku(v.limit), bitis: v.bitis, odeme: v.odeme }).then(yk).then(() => ({ uyari: 'Yetki kaydedildi.' })))}>Yetkiyi Kaydet</button></div></td></tr>; })}</tbody></STablo></div>}</Blok>;
}

const KAPALI_IE = ['Tamamlandı', 'Kapalı', 'İptal', 'Yerine Geçti']; // TST-21: tamamlanan iş emri açık listede durmaz (hakediş ve fatura işi Bekleyenler kartından ve bu listeden açılır)
const kurYaz = (k: number) => String(k).replace('.', ',');
type FirmaYap = (f: () => Promise<any>, t?: string) => Promise<any>;
/**
 * DNT-23 (EKSD-10, CEO 22.12.2026; DNT-22b): Fatura Düzenleme Bildirimi çoğunlukla hakedişten sonra gelir. Firma, gönderdiği hakedişin fatura bilgisini
 * bildirim gelince burada girer: fatura no, bildirimdeki tarih (sunucu aynı olmasını denetler), varsa fatura PDF'i. Kur bildirimden yazılır, firma girmez.
 */
function FaturaBilgisi({ h, isEmri, yap }: { h: FirmaHakedis; isEmri: string; yap: FirmaYap }) {
  const fb = h.faturaBildirimi!; const k = h.kimlik.slice(0, 8);
  const [no, setNo] = useState(h.faturaNo ?? ''); const [t, setT] = useState(fb.tarih); const [pdf, setPdf] = useState('');
  return <Blok anahtar="Fatura Bilgisi" baslik={`Fatura Bilgisi · ${kayitAdi(h.hakedisNo) /* KOD-Ö1: Hakediş, ikinci ve sonrakinde (No: n) */}`}>
    {h.iadeGerekcesi && <div className="uyari" role="note">{`Önceki faturanız iade edildi: ${h.iadeGerekcesi}`}</div>}
    <div className="not">{`Fatura Düzenleme Bildirimi: ${gunBicim(fb.tarih)} tarihi, ${kurYaz(fb.kur)} kuru. Fatura tarihi bildirimdeki tarihle aynı olmalıdır; kur bildirimden alınır.`}</div>
    <div className="iki-tarih"><div><label htmlFor={`fb-no-${k}`}>Fatura No</label><input id={`fb-no-${k}`} value={no} onChange={(e) => setNo(e.target.value)} /></div><div><label htmlFor={`fb-t-${k}`}>Fatura Tarihi</label><input id={`fb-t-${k}`} type="date" value={t} readOnly aria-readonly="true" title="Fatura tarihi Fatura Düzenleme Bildirimindeki tarihtir; değiştirilmez." onChange={(e) => setT(e.target.value)} /></div></div>{/* U2-037 (K37): tarih bildirimden gelir, salt okunur (yanlış tarih ve ardından yanlış eksik iletisi çıkmaz) */}
    <BelgeSec ad="Fatura PDF" etiket="Fatura PDF *" bagTuru="İş Emri" bagKimligi={isEmri} deger={pdf} sec={setPdf} kabul=".pdf" tur="Firma Faturası" />
    {/* FTR-Ö1 (CEO 02.01.2027, karar 124): fatura PDF olmadan gönderilemez; kapalı düğmenin yanında saygılı ve net yönlendirme */}
    <EksikSatiri eylem="Fatura gönderilemez" eksik={[!no.trim() && 'Fatura No', !t && 'Fatura Tarihi', !pdf && 'Fatura PDF'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!no.trim() || !t || !pdf} onClick={() => void yap(() => istek(`/firma-portal/hakedis/${h.kimlik}/fatura`, { no: no.trim(), tarih: t, belge: pdf }), 'Fatura bilginiz PDF ile birlikte iletildi; teşekkür ederiz.')}>Faturayı Gönder</button>
  </Blok>;
}
/** DNT-23: iş emrinin gönderilen hakedişleri; fatura bilgisi bekleyen hakedişte bildirim geldiyse Fatura Bilgisi alanı, gelmediyse tek satır not. */
function FirmaHakedisleri({ l, isEmri, yap }: { l: FirmaHakedis[]; isEmri: string; yap: FirmaYap }) {
  const bildirimsiz = l.some((h) => h.faturaBekleniyor && !h.faturaBildirimi);
  return <>
    <Blok baslik="Gönderilen Hakedişler">
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Hakediş No</th><th className="tutar">Brüt</th><th className="sut-dar">Statü</th><th>Fatura</th></tr></thead>
        <tbody>{l.map((h) => <tr key={h.kimlik}><td data-ad="Hakediş No"><b>{h.hakedisNo}</b></td><td data-ad="Brüt" className="tutar">{eur(h.brut)}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${h.statu === 'Reddedildi' ? 'turuncu' : durumRenk(h.statu)}`}>{h.statu === 'Reddedildi' ? 'İade Edildi' : h.statu /* T3-131: firmaya iade olarak yazılır */}</em>{onaydaMi(h.statu) && <OnayBekleyen kimlik={h.kimlik} />}{h.redGerekcesi && <Aciklama>{`İade gerekçesi: ${ay(h.redGerekcesi)}. Düzeltip Hakediş bölümünden yeniden gönderiniz.`}</Aciklama>}</td><td data-ad="Fatura">{h.faturaNo && h.faturaTarihi ? `${h.faturaNo} · ${gunBicim(h.faturaTarihi)}` : h.faturaBekleniyor ? <>Fatura bilgisi bekleniyor</> : '—'}</td></tr>)}</tbody></STablo></div>
      {bildirimsiz && <Aciklama>Faturanızı, programın göndereceği Fatura Düzenleme Bildirimindeki tarih ve kurla düzenleyiniz; bildirim gelince fatura bilgisini burada girersiniz.</Aciklama>}
    </Blok>
    {l.filter((h) => h.faturaBekleniyor && h.faturaBildirimi).map((h) => <FaturaBilgisi key={`${h.kimlik}-${h.faturaBildirimi!.tarih}`} h={h} isEmri={isEmri} yap={yap} />)}
  </>;
}

/** YG-1574, K28: çözüm ortağının bekleyen işi; dosya no ve yat adı ile iş ortağı dilinde tek cümle kurulur. */
interface FirmaBekleyen { tur: string; baslik: string; isEmri: string | null; son: string | null; acil: boolean; dosyaNo?: string | null; yat?: string | null; isEmriNo?: string | null; tarih?: string | null; ek?: string | null }
/** K28 (CEO 01.01.2027): "Teknik Rapor ve Fiyat Teklifi: ...-KN02 (Son Tarih: ...)" yerine saygılı rica cümlesi. */
export function firmaBekleyenCumlesi(x: FirmaBekleyen): string {
  const son = x.son ? ` ${kadar(x.son)}` : '';
  switch (x.tur) {
    case 'Acil İş Emri': return x.ek === 'Kabul Bekliyor' ? `Acil iş emrine yanıtınızı${son} iletmenizi rica ederiz.` : 'Acil iş emri önceliklidir; ilerlemeyi güncel tutmanızı rica ederiz.'; // İŞE-1: dosya no ve yat satırda yazar
    case 'Teknik Rapor ve Fiyat Teklifi': return `Teknik rapor ve fiyat teklifinizi${son} göndermenizi rica ederiz.`;
    case 'Teknik Rapor ve Fiyat Teklifi (Düzeltme)': return 'İade edilen teknik rapor ve fiyat teklifinizi düzelterek yeniden göndermenizi rica ederiz.';
    case 'Firma Fiyat Teklifi': return `Fiyat teklifinizi${son} göndermenizi rica ederiz.`;
    case 'Uygunsuzluk Yanıtı': return `${x.ek ? `Uygunsuzluk kaydına${kayitSira(x.ek)}` : `${isEmriAdli(x.baslik)} uygunsuzluk kaydına`} yanıtınızı${son} iletmenizi rica ederiz.`; // KOD-Ö1: kayıt eki yerine tür adı; dosya no ve yat satırda yazar
    case 'Kapatılmamış Günlük Kayıt': return x.tarih ? `${x.tarih} günlük kaydını kapatmanızı rica ederiz.` : `${x.baslik} günlük kaydını kapatmanızı rica ederiz.`;
    case 'Fatura Bilgisi': return `${x.ek ? `Hakedişiniz${kayitSira(x.ek)}` : `${isEmriAdli(x.baslik)} hakedişi`} için fatura bilgisini girmenizi rica ederiz.`; // KOD-Ö1
    default: return `${x.tur}: ${isEmriAdli(x.baslik)}${x.son ? ` (${kadar(x.son)})` : ''}.`;
  }
}

/**
 * ÇEV-K44-Ö1 (K45, karar 130): iş emri türüyle kurulan rica cümlesi. Türü tanınmayan iş emrinde "Bu iş emri…" tam cümle olarak yazılır (önceden "Bu" kalıba
 * yakalanan değer olarak girdiğinden İngilizce ekranda Türkçe kalıyordu); İngilizce ekranda tür adı kütüphane karşılığıyla yazılır, kalıp cümleyi çevirir. Türkçe görünüm aynı.
 */
const ieRica = (no: string, kalip: string, bu: string) => { const t = isEmriTurAdi(no); return t ? kalip.replace('{}', yerel(t)) : bu; };

export function FirmaAna({ ben, bolum = 'ana' }: { ben: Ben; bolum?: 'ana' | 'isemri' }) {
  // DMO-12 A: firmanın keşif iş emrinde Teknik Rapor / Fiyat Teklifi adımı (adım listesi için).
  const [kpAdim, setKpAdim] = useState<'rapor' | 'fiyat' | 'gonderildi' | 'eski'>('rapor'); const knYeni = (t: string) => t === 'KN' && kpAdim !== 'eski'; // eski akış (paketten önce gönderilmiş rapor) eski adımlarla sürer
  const [l, setL] = useState<IsEmri[] | null>(null); const [ac, setAc] = useState<AcilCagri[]>([]); const [acik, setAcik] = useState<FirmaAyrinti | null>(null); const [kod, setKod] = useState(''); const [not_, setNot_] = useTaslakDurum(acik ? `firma-ie:${acik.kimlik}` : null, 'not_', ''); const [tahmini, setTahmini] = useTaslakDurum(acik ? `firma-ie:${acik.kimlik}` : null, 'tahmini', ''); const [brut, setBrut] = useTaslakDurum(acik ? `firma-ie:${acik.kimlik}` : null, 'brut', ''); const [kalem, setKalem] = useTaslakDurum(acik ? `firma-ie:${acik.kimlik}` : null, 'kalem', ''); const [miktar, setMiktar] = useTaslakDurum(acik ? `firma-ie:${acik.kimlik}` : null, 'miktar', ''); const [belge, setBelge] = useState(''); const [hBelge, setHBelge] = useState(''); /* T3-138: ilerleme kanıtı ile hakediş kanıtı ayrı seçilir */ // TST-E: firma iş emri Yanıt, İlerleme ve Hakediş alanları iş emrine göre taslaklanır
  const [bek, setBek] = useState<FirmaBekleyen[]>([]); // YG-1574
  const [foto, setFoto] = useState('');
  const [kesifZ, setKesifZ] = useState(''); // F2b: keşif iş emri kabulünde keşif tarihi ve saati
  const [durdurAc, setDurdurAc] = useState(false); const [tamamTeyit, setTamamTeyit] = useState(false); 
  const tamamEksik = (acik?.kalemler ?? []).filter((k) => !k.olculemez && Number(k.beyan_miktar ?? k.gerceklesen_miktar ?? 0) < Number(k.miktar)).map((k) => `${k.aciklama} (${miktarYaz(Number(k.beyan_miktar ?? k.gerceklesen_miktar ?? 0))} / ${miktarYaz(Number(k.miktar))} ${k.birim})`); // K35 (U1-059): sayfa içi teyit metni
  // S1-050 (K28): durdurma nedeni yalnız İşi Durdur düğmesiyle açılır
  const [sokum, setSokum] = useState(false); const [sokumNot, setSokumNot] = useState(''); // AÇ-4: keşifte söküm veya numune alma gerekir (isteğe bağlı)
  // ÖNK-1 (CEO 02.01.2027, karar 116): on kutu yerine tek "Tüm ön koşullar sağlandı" kutusu; sağlanmayan varsa "Sağlanmayan var" seçilir ve yalnız o madde işaretlenir.
  // Sunucuya eskisi gibi sağlanan ön koşulların listesi gider (kayıt ve iz aynen): tümü ya da sağlanmayanlar dışındakiler.
  const [onKosulSecim, setOnKosulSecim] = useState<'' | 'tumu' | 'eksik'>(''); const [saglanmayan, setSaglanmayan] = useState<string[]>([]);
  useEffect(() => { void istek<{ onDeger: number | null }>('/firma-portal/acil-on-deger').then((r) => { if (r.onDeger !== null) setTahmini((t) => t || String(r.onDeger).replace('.', ',')); }).catch(() => {}); }, []); // YG-1473: acil birim fiyatlarından ön değer
  const [rehber, setRehber] = useState<{ baslik: string; metin: string; dugme: string } | null>(null); const [rehberAcik, setRehberAcik] = useState(false); // ONY-22
  const [kurtarmaVar, setKurtarmaVar] = useState(false); const [toplantiVar, setToplantiVar] = useState(false); // K27: Diğer bölümünde boş kutu gösterilmez
  useEffect(() => { void istek<unknown[]>('/firma-portal/kurtarma').then((x) => setKurtarmaVar(x.length > 0)).catch(() => {}); void istek<unknown[]>('/portal/toplantilarim').then((x) => setToplantiVar(x.length > 0)).catch(() => {}); }, []);
  // U5-Y02 (K40): açık iş emri ref'te de tutulur. yukle() eski kapanıştaki iş emrini okuyup "← Ana Sayfa"dan sonra iş emrini yeniden açıyordu;
  // U5-Y01: geç dönen yanıt da başka iş emrine geçilmişse yeni iş emrinin üstüne yazılmaz.
  const acikRef = useRef<string | null>(null); acikRef.current = acik?.kimlik ?? null;
  const acikAta = (x: FirmaAyrinti | null) => { acikRef.current = x?.kimlik ?? null; setAcik(x); };
  const yukle = async () => { const r = await istek<{ isEmirleri: IsEmri[]; rehber?: { baslik: string; metin: string; dugme: string } | null }>('/firma-portal/ana'); setL(r.isEmirleri); setRehber(r.rehber ?? null); setBek(await istek<typeof bek>('/firma-portal/bekleyenler').catch(() => [])); setAc(await istek<AcilCagri[]>('/firma-portal/acil-cagrilar')); const id = acikRef.current; if (id) { const x = await istek<FirmaAyrinti>(`/firma-portal/is-emri/${id}`); if (acikRef.current === id) setAcik(x); } };
  const { yap, Mesaj, temizle } = useYap(yukle);
  // U5-Y01 (K40): iş emri değişince (başka iş emri açılınca ya da listeye dönülünce) iş emrine özgü ekran durumu sıfırlanır:
  // ön koşul seçimi, onay kodu, keşif adımı, kanıt ve fotoğraf seçimi, teyit ve durdurma kutuları, başarı/hata iletisi. Taslaklı alanlar (useTaslakDurum) zaten iş emrine göre yüklenir.
  const [durumIe, setDurumIe] = useState<string | null>(null);
  if ((acik?.kimlik ?? null) !== durumIe) {
    setDurumIe(acik?.kimlik ?? null);
    setKpAdim('rapor'); setKod(''); setBelge(''); setHBelge(''); setFoto(''); setKesifZ(''); setDurdurAc(false); setTamamTeyit(false); setSokum(false); setSokumNot(''); setOnKosulSecim(''); setSaglanmayan([]); temizle();
  }
  useEffect(() => { void yukle().catch(() => setL([])); }, []);
  useAyrintiGecmisi('isEmri', acik?.kimlik ?? null, (id) => isEmriAc(id), () => acikAta(null)); // TST2-08, TST2-09; T3-001: kanca erken dönüşten önce (kanca sırası)
  useDisHedef('isEmri', (id) => void istek<FirmaAyrinti>(`/firma-portal/is-emri/${id}`).then((x) => { acikAta(x); window.scrollTo({ top: 0 }); }).catch(() => { /* iş emri erişilemezse ana ekran kalır */ })); // K34 (U1-056): bildirim kartı iş emrini doğrudan açar
  if (!l) return null;
  // YG-1574: Ek İş ve Garanti iş emirleri ana iş emrinin hemen altında; acil (Kritik) iş emri kırmızı satır.
  const sirala = (x: IsEmri[]) => x.slice().sort((x, y) => (x.anaIsEmriNo ?? x.isEmriNo).localeCompare(y.anaIsEmriNo ?? y.isEmriNo, 'tr') || Number(Boolean(x.anaIsEmriNo)) - Number(Boolean(y.anaIsEmriNo)) || x.isEmriNo.localeCompare(y.isEmriNo, 'tr'));
  const kapali = (e: IsEmri) => KAPALI_IE.includes(e.statu) && !e.hakedisBekliyor; /* T3-130: nihai hakedişi bekleyen tamamlanan iş emri açık listede kalır */ const acikIe = sirala(l.filter((e) => !kapali(e))); const kapaliIe = sirala(l.filter(kapali));
  const isEmriAc = (id: string) => void istek<FirmaAyrinti>(`/firma-portal/is-emri/${id}`).then(acikAta).catch((e) => yap(() => Promise.reject(e)));
  const tablo = (x: IsEmri[]) => <div className="tablo"><STablo className="kartli"><thead><tr><th>İş Emri</th><th>Yat</th><th>Durum</th><th /></tr></thead><tbody>{x.map((e) => <tr key={e.kimlik} className={e.oncelik === 'Kritik' ? 'hata' : undefined}><td data-ad="İş Emri">{e.anaIsEmriNo ? `↳ ${isEmriAdi(e.isEmriNo)} (Ana: ${isEmriAdi(e.anaIsEmriNo)})` : isEmriAdi(e.isEmriNo) /* İŞE-1: yat ayrı sütunda */}</td><td data-ad="Yat">{e.yat}</td><td data-ad="Durum">{e.statu}</td><td data-ad="İşlem"><button className="btn2 kucuk birincil" onClick={() => isEmriAc(e.kimlik)}>Aç</button></td></tr>)}</tbody></STablo></div>;
  if (acik) {
    // EKS-7 (CEO 19.12.2026): iş emri ayrıntısı tek sayfada ~17 kutu yerine adım adım: Yanıt → İlerleme ve Fotoğraf → Rapor → Hakediş.
    // Her kutunun görünme koşulu (statü ve iş emri türü) aynen korunur; yalnız ilgili adımın içine taşınır. Uymayan adım gösterilmez.
    const s = acik.statu, t = acik.tur; const guv = acik.guvenlik ?? []; const izinGerekli = guv.some((x) => /izin/i.test(x));
    const fiyatli = acik.kalemler.some((k) => k.birim_fiyat != null); // AÇ-2: firmanın kendi birim fiyatı varsa fiyat sütunları görünür
    const yanitta = ['Kabul Bekliyor', 'Çekinceli'].includes(s); const calisiyor = ['Başlangıç Kontrolünde', 'Aktif', 'Durduruldu'].includes(s); const kapali = KAPALI_IE.includes(s);
    const guvenlik = (m: string) => guv.length > 0 && <Blok key="gv" baslik="Güvenlik Gereği"><Zorunlu metin={m}>{guv.map((x) => <div key={x}>{x}</div>)}</Zorunlu></Blok>;
    const parca = <ParcaVeTeslim key="pt" isEmri={acik.kimlik} yap={yap} />;
    const kesifsiz = t === 'KN' && s === 'Kabul Bekliyor' && Boolean(acik.kesifsizIzin); // U2-008 (K37)
    const yanit = kesifsiz ? [<div key="ks" className="not" role="note">Bu dosyada keşif yapılmadan teklif hazırlanacaktır. Keşif tarihi girmeniz ve iş emrini ayrıca kabul etmeniz gerekmez; aşağıdaki Teknik Rapor ve Fiyat Teklifini göndermeniz iş emrini kabul ettiğiniz anlamına gelir. İşi alamayacaksanız Dosya Sorumlusuna yazmanızı rica ederiz.</div>] : s === 'Kabul Bekliyor' ? [guvenlik('Kabul etmeden önce güvenlik gereklerini okuyunuz; işe başlarken uygulanması zorunludur.'), <Blok key="yn" baslik="Yanıt">
        {/* F2b (CEO 26.12.2026): keşif iş emrini kabul ederken keşif tarihini ve saatini aynı ekranda girersiniz; LGM ayrıca keşif planlamaz. */}
        {acik.kesifTarihiGerekir && <><label htmlFor="f-kz">Keşif Tarihi ve Saati</label><input id="f-kz" required type="datetime-local" min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} /* U5-Y06 (K40): geçmiş tarih baştan seçilemez; sunucu denetimi aynen */ value={kesifZ} onChange={(e) => setKesifZ(e.target.value)} /></>}
        {/* AÇ-4 (CEO 26.12.2026): keşifte söküm veya numune alma gerekiyorsa işaretlersiniz; işaretlenmezse keşifte söküm ve numune yapılmaz. */}
        {t === 'KN' && <><label className="kutu"><input type="checkbox" checked={sokum} onChange={(e) => setSokum(e.target.checked)} /><span>Keşifte Söküm veya Numune Alma Gerekir</span></label>
          {sokum && <><label htmlFor="f-sn">Kısa Açıklama (Ne Sökülecek, Hangi Numune)</label><input id="f-sn" maxLength={300} value={sokumNot} onChange={(e) => setSokumNot(e.target.value)} /></>}</>}
        {/* ÖNK-1 (CEO 02.01.2027): tek "Tüm ön koşullar sağlandı" kutusu; hepsi tamamsa iş kendiliğinden başlar. Sağlanmayan varsa yalnız o madde işaretlenir ve işe başlamayı LGM Teknik Müdürü kontrol eder (istisna). */}
        {(acik.onKosullar?.length ?? 0) > 0 && <fieldset className="on-kosul"><legend>İşe Başlama Ön Koşulları <SoruIpucu metin={`Ön koşullar: ${acik.onKosullar!.join(', ')}.`} etiket="İşe Başlama Ön Koşulları" /></legend>
          <label className="kutu"><input type="checkbox" checked={onKosulSecim === 'tumu'} onChange={(e) => { setOnKosulSecim(e.target.checked ? 'tumu' : ''); setSaglanmayan([]); }} /><span>Tüm ön koşullar sağlandı</span></label>
          <label className="kutu"><input type="checkbox" checked={onKosulSecim === 'eksik'} onChange={(e) => setOnKosulSecim(e.target.checked ? 'eksik' : '')} /><span>Sağlanmayan var</span></label>
          {onKosulSecim === 'eksik' && <div className="on-kosul-eksik"><Aciklama>Yalnız sağlanmayan ön koşulu işaretleyiniz.</Aciklama>{acik.onKosullar!.map((x) => <label key={x} className="kutu"><input type="checkbox" checked={saglanmayan.includes(x)} onChange={(e) => setSaglanmayan(e.target.checked ? [...saglanmayan, x] : saglanmayan.filter((y) => y !== x))} /><span>{x}</span></label>)}</div>}
          <div className="not">{onKosulSecim === 'tumu' ? 'Kabul ettiğinizde iş hemen başlar.' : onKosulSecim === 'eksik' && saglanmayan.length ? 'Kabul edebilirsiniz; işe başlamayı LGM Teknik Müdürü kontrol eder.' : ''}</div></fieldset>}
        <label htmlFor="f-k">Onay Kodu</label><input id="f-k" inputMode="numeric" value={kod} onChange={(e) => setKod(e.target.value)} /><OnayKoduYardim yaz={setKod} />
        {/* U4 (K39): kapalı Kabul Ediyorum düğmesinin yanında kısa yönlendirme (keşif tarihi, ön koşul seçimi) */}<EksikSatiri eylem="Kabul edilemez" eksik={[...(acik.kesifTarihiGerekir && !kesifZ ? ['Keşif Tarihi ve Saati'] : []), ...((acik.onKosullar?.length ?? 0) > 0 && onKosulSecim === '' ? ['İşe Başlama Ön Koşulları'] : []), ...(onKosulSecim === 'eksik' && !saglanmayan.length ? ['Sağlanmayan Ön Koşul'] : [])]} />
        <button className="btn" disabled={(Boolean(acik.kesifTarihiGerekir) && !kesifZ) || ((acik.onKosullar?.length ?? 0) > 0 && (onKosulSecim === '' || (onKosulSecim === 'eksik' && !saglanmayan.length)))} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/yanit`, { yanit: 'Kabul', kod, kesifZamani: acik.kesifTarihiGerekir && kesifZ ? new Date(kesifZ).toISOString() : undefined, ...(t === 'KN' && sokum ? { sokumNumune: true, sokumAciklama: sokumNot.trim() } : {}), ...((acik.onKosullar?.length ?? 0) > 0 ? { onKosul: onKosulSecim === 'tumu' ? acik.onKosullar! : acik.onKosullar!.filter((x) => !saglanmayan.includes(x)) } : {}) }), (x) => x?.statu === 'Aktif' ? 'İş emrini kabul ettiniz. İşe başlama ön koşulları tamam olduğu için iş başladı.' : x?.statu === 'Başlangıç Kontrolünde' ? 'İş emrini kabul ettiniz. LGM işe başlama kontrolünü yapınca iş başlar.' : 'Yanıtınız kaydedildi.')}>Kabul Ediyorum</button>{/* T3-140 */}
        <label htmlFor="f-g">Çekince veya Ret Gerekçesi</label><input id="f-g" value={not_} onChange={(e) => setNot_(e.target.value)} /><Aciklama>Çekince ve ret için gerekçe zorunludur.</Aciklama>{/* OND-21 */}
        <div className="dugmeler"><button className="btn2 ertele" disabled={!not_.trim()} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/yanit`, { yanit: 'Çekince', aciklama: not_ }).then((x) => { taslakTemizle(`firma-ie:${acik.kimlik}`); return x; }))}>Çekince Bildir</button><button className="btn2 hayir cerceve" disabled={!not_.trim()} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/yanit`, { yanit: 'Ret', aciklama: not_ }).then((x) => { taslakTemizle(`firma-ie:${acik.kimlik}`); return x; }))}>Reddet</button></div>
      </Blok>].filter(Boolean) : s === 'Çekinceli' ? [<div key="ck" className="not">Çekinceniz LGM tarafından değerlendirilmektedir; sonuç size bildirilir.</div>] : [];
    const diger = [
      !knYeni(t) && ['Başlangıç Kontrolünde', 'Aktif', 'Tamamlandı'].includes(s) && <div key="fo">{/* YG-1574; S1-049 (K28): Diğer İşlemler altında */}<BelgeSec ad="Saha Fotoğrafı" bagTuru="İş Emri" bagKimligi={acik.kimlik} deger={foto} sec={setFoto} />{foto && <DurumSatiri tur="bilgi" bas={"Fotoğraf iş emrine eklendi; günlük kayıtta ve ilerlemede kanıt olarak seçebilirsiniz"} />}</div>,
      ['Başlangıç Kontrolünde', 'Aktif'].includes(s) && <AltYuklenici key="ay" isEmri={acik.kimlik} yap={yap} />, // OND-14
      s === 'Aktif' && !izinGerekli && <CalismaIzni key="ci" isEmri={acik.kimlik} yap={yap} />,
      ['Aktif', 'Çekinceli'].includes(s) && <EkipKarti key="ek" isEmri={acik.kimlik} yap={yap} />,
      s === 'Aktif' && t !== 'KN' && <ProsesFirma key="pr" isEmri={acik.kimlik} />,
      s === 'Aktif' && t !== 'KN' && <GenelForm key="gf" isEmri={acik.kimlik} />,
    ].filter(Boolean);
    const ilerleme = [
      t === 'KN' && ['Başlangıç Kontrolünde', 'Aktif'].includes(s) && <KesifTarihi key="kz" isEmri={acik.kimlik} zaman={acik.kesifZamani ?? null} yap={yap} />,
      t === 'AC' && calisiyor && (acik.acilVarisZamani ? <div key="av" className="not">Sahaya Varış: {tarihSaat(acik.acilVarisZamani)}</div> : <div key="av" className="dugmeler"><button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/varis`, {}), 'Sahaya varışınız kaydedildi; yat sahibinin konum gönderimi durduruldu.')}>Sahaya Varışı Bildir</button></div>), // OND-07
      calisiyor && guvenlik('İşe başlamadan ve iş süresince aşağıdaki güvenlik gereklerini uygulayınız.'),
      s === 'Durduruldu' && <div key="dr" className="uyari" role="note">İş durdurulmuştur. İşi Teknik Müdür yeniden başlatır; karar size bildirilir. Sorunuzu Dosya Yazışmasından iletebilirsiniz.{/* OND-22 */}</div>,
      s === 'Aktif' && izinGerekli && <Zorunlu key="ciz" metin="Bu işte tesis çalışma izni gereklidir; izin belgesini yükleyip kaydediniz."><CalismaIzni isEmri={acik.kimlik} yap={yap} /></Zorunlu>,
      s === 'Başlangıç Kontrolünde' && <EkipKarti key="ekb" isEmri={acik.kimlik} yap={yap} />,
      t === 'ON' && <YontemRaporuFirma key="yr" isEmri={acik.kimlik} />,
      s === 'Aktif' && <Blok key="il" baslik="İlerleme">
        {/* DMO-11: kalem bazlı ilerleme yalnız kalemi olan iş emrinde; keşif ve kalemsiz iş emrinde yönlendirme */}
        {t !== 'KN' && acik.kalemler.length > 0 ? <>
        <div className="yan"><label htmlFor="f-ka">Kalem</label><select id="f-ka" value={kalem} onChange={(e) => setKalem(e.target.value)}><option value="">Seçiniz</option>{acik.kalemler.map((k) => <option key={k.aciklama}>{k.aciklama}</option>)}</select>
        <label htmlFor="f-m">Miktar</label><input id="f-m" inputMode="decimal" value={miktar} onChange={(e) => setMiktar(e.target.value)} /></div>
        {(() => { // T3-104: seçilen kalemin kalanı ve yazılan miktarın nasıl okunduğu ("1.000" bin okunur); kalanı aşan miktar kaydedilmez
          const ka = acik.kalemler.find((k) => k.aciklama === kalem); const mk = sayiOku(miktar); const asar = Boolean(ka && !ka.olculemez && ka.kalan !== undefined && mk > ka.kalan + 1e-9);
          return <>{ka && ka.kalan !== undefined && <Aciklama>{`Kalan Miktar: ${miktarYaz(ka.kalan)} ${ka.birim}${ka.olculemez ? ' (tahmini kalem)' : ''}${miktar.trim() && Number.isFinite(mk) ? ` · Okunan Miktar: ${miktarYaz(mk)} ${ka.birim}` : ''}`}</Aciklama>}
            {miktar.trim() !== '' && !(mk > 0) && <div className="not" role="note">Miktar sıfırdan büyük olmalıdır; lütfen düzeltiniz.</div>}{/* U4-Y13 (K40) */}
            {asar && <DurumSatiri tur="engel" bas="Miktar kalemin kalan miktarını aşıyor">Kalan miktarı aşmayan bir değer yazınız; binlik ayırıcı nokta (1.000), ondalık virgüldür (2,5).</DurumSatiri>}</>; })()}
        <BelgeSec ad="Kanıt Belgesi" bagTuru="İş Emri" bagKimligi={acik.kimlik} deger={belge} sec={setBelge} />
        {/* U2-015-Ö1 (karar 127): ilerleme formu da yan form; not yalnız forma dokununca */}<EksikSatiri yan eylem="İlerleme kaydedilemez" eksik={[!kalem && 'Kalem', !(sayiOku(miktar) > 0) && 'Miktar', !belge && 'Kanıt Belgesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!belge || !kalem || !(sayiOku(miktar) > 0)} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/ilerleme`, { kalem, miktar: sayiOku(miktar), belge }).then((x) => { taslakTemizle(`firma-ie:${acik.kimlik}`); return x; }), 'İlerleme kaydedildi.').then((r) => { if (r) setBelge(''); })}>İlerleme Kaydet</button>{/* T3-128: kanıt yalnız kayıt başarılıysa temizlenir */}
        {(acik.ilerlemeler ?? []).length > 0 && <details open={(acik.ilerlemeler ?? []).some((x) => x.durum === 'İade Edildi')}><summary>İlerleme Kayıtlarım ({acik.ilerlemeler!.length})</summary><ul>{acik.ilerlemeler!.map((x) => <li key={x.kimlik}><b>{x.kalem}</b> · {miktarYaz(x.miktar)} · {gunBicim(x.zaman)} · <em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}{x.iadeGerekcesi && <div>İade Gerekçesi: {x.iadeGerekcesi}. Doğru miktarla yeniden kaydediniz.</div>}</li>)}</ul></details>}
        </> : <div className="not">{t === 'KN' ? 'Keşif bulgularınızı aşağıdaki Teknik Rapor bölümünde yazınız; Fiyat Teklifi ile birlikte gönderiniz. LGM onayladığında keşif iş emri kendiliğinden tamamlanır.' : 'Bu iş emrinde kalem tanımlı değildir; ilerlemeyi Teknik Durum ve Ek İş bölümünden yazınız.'}</div>}
        {t === 'AC' && <><label htmlFor="f-th">Tahmini Tutar (EUR)</label><input id="f-th" inputMode="decimal" value={tahmini} onChange={(e) => setTahmini(e.target.value)} /><button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/acil-tutar`, { tahmini: sayiOku(tahmini) }))}>Tutarı Güncelle</button></>}
        {/* DNT-116; S1-050 (K28): ilerleme formunda durdurma alanı sürekli görünmez; ikincil "İşi Durdur" düğmesi neden seçimini ve bildirim düğmesini açar */}
        {durdurAc && <><label htmlFor="f-dn">Durdurma Nedeni</label><ResmiListeSecimi id="f-dn" required liste="LST_DURDURMA_NEDENI" deger={not_} degis={setNot_} />{/* SEC-1 */}</>}
        {/* K35 (U1-059): tarayıcı onay penceresi yerine sayfa içi teyit. İLR-1 (CEO 02.01.2027): İş Tamamlandı ilerlemeyi %100 yapar; kalan miktarlar firma beyanı olarak yazılır. */}{tamamTeyit && <DurumSatiri tur="dikkat" bas={tamamEksik.length ? 'İlerlemesi eksik kalemler var' : 'İşi tamamlandı olarak bildiriyorsunuz'} dugme={<><button type="button" className="btn2 kucuk evet" onClick={() => { setTamamTeyit(false); void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/tamamlandi`, {}), 'İş tamamlandı olarak bildirildi; ilerleme %100 oldu. Şimdi Hakediş bölümünden nihai hakedişinizi gönderiniz.'); }}>Evet, Bildir</button><button type="button" className="btn2 kucuk gezinme" onClick={() => setTamamTeyit(false)}>Vazgeç</button></>}>{tamamEksik.length ? `${tamamEksik.join('; ')}. Bildirdiğinizde bu kalemlerin kalan miktarı tamamlanmış sayılır ve ilerleme %100 olur; LGM hakedişinizle birlikte doğrular.` : 'Bildirdiğinizde ilerleme %100 olur; bildirimden sonra iş emrine ilerleme girilmez.'}</DurumSatiri>}
        <div className="dugmeler">{!knYeni(t) && !tamamTeyit && <button className="btn2 evet" onClick={() => setTamamTeyit(true)}>İş Tamamlandı</button>}{/* T3-130: teyit ve sonraki adım */}{/* DMO-12: keşif iş emri gönderimle tamamlanır */}{!durdurAc ? <button className="btn2 hayir cerceve" onClick={() => setDurdurAc(true)}>İşi Durdur</button> : <><button className="btn2 hayir cerceve" disabled={!not_.trim()} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/durdur`, { neden: not_ }), 'İş durduruldu; LGM bilgilendirildi. İşin yeniden başlaması LGM Teknik Müdürünün kararıyla olur.').then(() => setDurdurAc(false)) /* T3-140 */}>İşi Durdur ve Bildir</button><button className="btn2 gezinme" onClick={() => setDurdurAc(false)}>Vazgeç</button></>}</div>
      </Blok>,
      // S1-049 (K28): Teknik Durum ve Ek İş ile Gecikme Bildirimi tek "Sorun veya Gecikme Bildir" kutusunda; ayrı Fotoğraf Yükle kutusu Diğer İşlemler'e indi (kanıt ilerleme ve günlük kayıt içinden yüklenir).
      ['Başlangıç Kontrolünde', 'Aktif', 'Çekinceli'].includes(s) && <Blok key="sg" baslik="Sorun veya Gecikme Bildir">{['Başlangıç Kontrolünde', 'Aktif'].includes(s) && <TeknikDurumEkIs gomulu isEmri={acik.kimlik} yap={yap} />}<GecikmeBildirimi isEmri={acik.kimlik} yap={yap} />{/* OND-13 */}</Blok>,
      s === 'Aktif' && <AcikIzinler key="ai" isEmri={acik.kimlik} yap={yap} />, // OND-20
      // S1-051 (K28): günlük kayıt formu iş emrinde tekrar edilmez; düğme Günlük Kayıt sayfasını bu iş emri seçili olarak açar.
      s === 'Aktif' && !knYeni(t) && <div key="gk" className="dugmeler"><button type="button" className="btn2 birincil cerceve" onClick={() => { try { sessionStorage.setItem(GUNLUK_SEC, acik.kimlik); } catch { /* depo kapalı */ } sayfayaGit('gunluk'); }}>Günlük Kayıt Gir</button></div>,
      ['Aktif', 'Tamamlandı'].includes(s) && parca, // parça girişi çalışırken, Teslim Talebi işi bitirir
      !yanitta && <Zorunlu key="mf" metin="Kaptan veya mürettebattan menfaat talebi gelirse hemen bildiriniz."><MenfaatBildir isEmri={acik.kimlik} /></Zorunlu>,
      diger.length > 0 && <details key="dg"><summary>Diğer İşlemler</summary><Talimat b="Diğer İşlemler" />{diger}</details>,
    ].filter(Boolean);
    const rapor = [
      // F2a, DMO-12 A: Teknik Rapor ve Fiyat Teklifi iki adımda, tek gönderimle; paketten önce eski düzenle gönderilmiş raporda eski iki kutu sürer.
      t === 'KN' && (!yanitta || kesifsiz) && <KesifPaketiFirma key="kp" isEmri={acik.kimlik} dosya={acik.dosya} kesifsiz={Boolean(acik.kesifsizIzin)} adimBildir={setKpAdim} yap={yap} eski={<><FirmaRapor isEmri={acik.kimlik} yap={yap} /><FirmaFiyat dosya={acik.dosya} yap={yap} /></>} />,
      t === 'AC' && ['Aktif', 'Tamamlandı', 'Kapalı'].includes(s) && <AcilSonucFirma key="as" isEmri={acik.kimlik} yap={yap} />,
    ].filter(Boolean);
    const hd = acik.hakedisDurumu ?? null; // HKD-1
    const kanitHazir = Boolean(hd?.nihai && acik.ilerlemeKaniti); // K35: nihai hakedişte ilerleme kanıtı yeterli
    const hakedis = [
      hd && !hd.nihaiVerildi && hd.kalan > 0 && ['Aktif', 'Tamamlandı', 'Kapalı'].includes(s) && <Blok key="hk" baslik="Hakediş">{/* HKD-1 (CEO 30.12.2026): bedel, önceki hakedişler, kalan; tamamlanan işte nihai hakediş kalanın tamamıdır. Fatura bu formda değil, Fatura Bilgisi adımında girilir. Nihai hakediş verilince form gizlenir (T3-209). */}
        <div className="ozet"><AD et="İş Emri Bedeli">{eur(hd.bedel)}</AD><AD et="Önceki Hakedişler">{eur(hd.onceki)}</AD><AD et="Kalan">{eur(hd.kalan)}</AD></div>
        {kanitHazir ? <div className="not">Gerçekleşme kanıtı olarak ilerlemede yüklediğiniz son belge kullanılır; dilerseniz başka belge ekleyebilirsiniz.</div> : null}{/* K35 */}
        <BelgeSec ad="Hakediş Kanıtı" etiket={kanitHazir ? 'Hakediş Kanıtı (İsteğe Bağlı)' : 'Hakediş Kanıtı (Gerçekleşme) *'} bagTuru="İş Emri" bagKimligi={acik.kimlik} deger={hBelge} sec={setHBelge} />
        {hd.nihai
          ? <><label htmlFor="f-br">Nihai Hakediş (EUR)</label><input id="f-br" readOnly value={eur(hd.kalan)} />
            <DurumSatiri tur="bilgi" bas={"İş tamamlandı; kalan tutarın tamamı nihai hakedişle ödenir"}>{kanitHazir ? 'Nihai Hakedişi Gönder demeniz yeterlidir.' : 'Yalnız gerçekleşme kanıtını ekleyip gönderiniz.'}</DurumSatiri></>
          : hd.araEnCok > 0
            ? <><div className="not">{`Bu ara hakedişte en çok: ${eur(hd.araEnCok)}. İlerleme %${String(hd.ilerleme).replace('.', ',')} (Firma Beyanı); ara ödemeler toplamı (malzeme avansı dahil) iş emri tutarının yarısını (${eur(hd.yarim)}) geçemez, kalan tutar iş tamamlanınca nihai hakedişle ödenir.`}</div>
              {hd.sonrakiTarih && <div className="not">{`Ara hakediş aylık ya da ${eur(hd.dilim)} dilimle verilir; bu tutardan az bir ara hakediş için bir sonraki tarih ${gunBicim(hd.sonrakiTarih)}.`}</div>}
              <label htmlFor="f-br">Ara Hakediş Brüt (EUR, KDV Hariç)</label>{/* T3-152 */}<input id="f-br" required inputMode="decimal" value={brut} onChange={(e) => setBrut(e.target.value)} />
              {sayiOku(brut) > hd.araEnCok && <DurumSatiri tur="dikkat" bas={<>{`Tutar en çok ${eur(hd.araEnCok)} olabilir.`}</>} />}</>
            : <div className="not">{`Şu an ara hakediş verilemez: ilerleme %${String(hd.ilerleme).replace('.', ',')} (Firma Beyanı), ara ödemeler (malzeme avansı dahil) iş emri tutarının yarısıyla (${eur(hd.yarim)}) sınırlıdır. İlerlemeniz LGM teknik ekibince doğrulandıkça ara hakediş açılır; kalan tutar iş tamamlanınca nihai hakedişle ödenir.`}</div>}
        {(hd.nihai || hd.araEnCok > 0) && <><EksikSatiri eylem="Hakediş gönderilemez" eksik={[!hBelge && !kanitHazir && 'Hakediş Kanıtı', !hd.nihai && !(sayiOku(brut) > 0) && 'Ara Hakediş Brüt (EUR)'].filter((x): x is string => Boolean(x))} />
          <button className="btn2 birincil" disabled={(!hBelge && !kanitHazir) || (!hd.nihai && !(sayiOku(brut) > 0))} onClick={() => { const eks = [{ ad: 'Hakediş Kanıtı', id: `b-HakedişKanıtı-${acik.kimlik.slice(0, 6)}`, dolu: Boolean(hBelge) || kanitHazir }, { ad: 'Ara Hakediş Brüt (EUR)', id: 'f-br', dolu: hd.nihai || sayiOku(brut) > 0 }]; if (ilkEksigeGit(eks)) return; void yap(() => istek(`/firma-portal/is-emri/${acik.kimlik}/hakedis`, { brut: hd.nihai ? hd.kalan : sayiOku(brut), belge: hBelge || undefined }).then((x) => { taslakTemizle(`firma-ie:${acik.kimlik}`); setHBelge(''); return x; }), (r) => `${r.tur} doğrulamaya gönderildi. Fatura Düzenleme Bildirimi gelince faturanızı Gönderilen Hakedişler altındaki Fatura Bilgisi bölümünden girersiniz.`); }}>{hd.nihai ? 'Nihai Hakedişi Gönder' : 'Ara Hakedişi Gönder'}</button></>}
      </Blok>,
      // DNT-23: gönderilen hakedişler ve fatura bilgisi iş emri kapansa da bu adımda kalır (bildirim çoğunlukla teknik kabulde veya müşteri faturasında gelir).
      (acik.hakedisler?.length ?? 0) > 0 && <FirmaHakedisleri key="ghk" l={acik.hakedisler!} isEmri={acik.kimlik} yap={yap} />,
    ].filter(Boolean);
    const faturaSirada = (acik.hakedisler ?? []).some((h) => h.faturaBekleniyor && h.faturaBildirimi);
    const raporVar = t === 'KN' || t === 'AC';
    // DMO-12 A (CEO 29.12.2026): keşif iş emrinde adımlar Yanıt → Teknik Rapor → Fiyat Teklifi; İş Tamamlandı ve kalem ilerlemesi yoktur.
    const knAdimlar: Adim[] = [
      // U2-008 (K37): keşifsiz teklif izninde Yanıt adımı yoktur; iş emri Teknik Rapor adımında açılır (gönderim kabul sayılır).
      ...(kesifsiz ? [] : [{ ad: 'Yanıt', durum: (yanitta ? 'simdi' : 'bitti') as Adim['durum'], ozet: 'Yanıt verildi', gelecek: '', icerik: yanit.length ? yanit : null }]),
      { ad: 'Teknik Rapor', durum: yanitta && !kesifsiz ? 'sonra' : kpAdim === 'rapor' && !kapali ? 'simdi' : 'bitti', ozet: kpAdim === 'gonderildi' ? 'Teknik Rapor gönderildi' : 'Teknik Rapor hazır', gelecek: 'İş emrini kabul ettiğinizde keşif bulgularınızı ve işlem kalemlerinizi bu adımda yazarsınız.', icerik: [...(kesifsiz ? yanit : []), ...rapor, ...ilerleme].length ? [...(kesifsiz ? yanit : []), ...rapor, ...ilerleme] : null }, // DMO-14: Teknik Rapor formu adımın başında (önceden ~8 kutunun altında kalıyordu)
      { ad: 'Fiyat Teklifi', durum: kpAdim === 'gonderildi' || kapali ? 'bitti' : kpAdim === 'fiyat' ? 'simdi' : 'sonra', ozet: 'Teknik Rapor ve Fiyat Teklifi gönderildi · LGM onayıyla iş emri tamamlanır', gelecek: 'Teknik Raporu tamamlayıp Fiyat Teklifine Geç dediğinizde birim fiyatları girer, ikisini birlikte gönderirsiniz.', icerik: null },
    ];
    const adimlar: Adim[] = knYeni(t) ? knAdimlar : [
      { ad: 'Yanıt', durum: yanitta ? 'simdi' : 'bitti', ozet: 'Yanıt verildi', gelecek: '', icerik: yanit.length ? yanit : null },
      { ad: 'İlerleme ve Fotoğraf', durum: calisiyor ? 'simdi' : yanitta ? 'sonra' : 'bitti', ozet: s === 'Tamamlandı' ? 'İş tamamlandı · Parça girişi ve teslim talebi bu adımda' : 'Tamamlandı', gelecek: 'İş emrini kabul ettiğinizde ilerleme, fotoğraf, parça girişi ve teslim bu adımda girilir.', icerik: ilerleme.length ? ilerleme : null },
      ...(raporVar ? [{ ad: 'Rapor', durum: (s === 'Tamamlandı' ? 'simdi' : kapali ? 'bitti' : 'sonra') as Adim['durum'], ozet: 'Rapor adımı tamamlandı', gelecek: t === 'KN' ? 'Keşif sonrası raporunuzu ve fiyat teklifinizi bu adımda birlikte gönderirsiniz.' : 'Acil müdahale sonucunu bu adımda bildirirsiniz.', icerik: rapor.length ? rapor : null }] : []),
      ...(t !== 'KN' ? [{ ad: 'Hakediş', durum: ((s === 'Tamamlandı' && !raporVar) || faturaSirada ? 'simdi' : kapali ? 'bitti' : 'sonra') as Adim['durum'], ozet: 'İş emri kapandı', gelecek: 'İş tamamlanınca hakedişinizi bu adımda gönderirsiniz.', icerik: hakedis.length ? hakedis : null }] : []),
    ];
    return (
      <Fragment key={acik.kimlik}>{/* U5-Y01 (K40): iş emri değişince alt bileşenler (keşif paketi, rapor, fiyat, hakediş, fatura) kendi durumuyla yeniden kurulur */}
        {/* CEO 30.12.2026: İş Emirleri sayfasında üstteki Geri bu ayrıntıyı kapatır; yinelenen düğme yalnız Ana Sayfada (Geri yokken) kalır */}
        {/* K27: ana ekrana dönüş ve başlık aynı satırda; başlık dosya no (yat adı) ve iş emri no */}<div className="geri-baslik">{bolum === 'ana' && <button className="btn2 kucuk gezinme" onClick={() => { acikAta(null); void yukle(); window.scrollTo({ top: 0 }); }}>← Ana Sayfa</button>}<h1>{dosyaEt(acik.dosyaNo, acik.yat)} · {isEmriAdi(acik.isEmriNo) /* İŞE-1 */}</h1></div><Mesaj />
        {acik.anaIsEmriNo && <Aciklama>{`Bağlı Olduğu İş Emri: ${ay(acik.anaIsEmriNo)}`}</Aciklama>}
        {/* OND-03: firma iş emrinden dosyanın yazışmasına tek bağlantı (soru, gecikme açıklaması, durdurulan iş) */}<div className="dugmeler"><button type="button" className="btn2 kucuk birincil" onClick={() => { try { sessionStorage.setItem(YAZISMA_DOSYA, acik.dosya); } catch { /* depo kapalı */ } window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'mesaj' })); }}>Dosya Yazışması (LGM'ye Yaz)</button></div>
        <div className="ozet">{/* S1-054 (K27): alan ve değer satırları; bedel girilmemişse (0) yazılmaz (S2-046) */}<AD et="Yat">{acik.yat}{acik.yatTuru ? ` · ${acik.yatTuru}` : ''}</AD><AD et="Yer">{acik.yer}</AD><AD et="Durum">{/* U2-018 (K37, U1-053): keşif iş emrinde başlıkta da "Keşif Sürüyor" yazılır (liste satırıyla aynı) */}<em className={`rozet ${durumRenk(acik.statu)}`}>{firmaIeDurumu(acik) /* U6-Y02 (K42): listeyle aynı durum */}</em></AD>{Number(acik.bedel ?? 0) > 0 && <AD et="Bedel">{eur(acik.bedel)}</AD>}{(acik.kapsam ?? '').trim().length > 2 && <AD et="Kapsam">{acik.kapsam}</AD>}{acik.yanitSon && acik.statu === 'Kabul Bekliyor' && !acik.kesifsizIzin /* U6-Y02: keşifsiz iş emrinde kabul adımı yok */ && <AD et="Yanıt Son Tarihi">{saat(acik.yanitSon)}</AD>}{acik.bitis && <AD et="Hedef Bitiş">{saat(acik.bitis)}</AD>}</div>
        {acik.secilmeyenKalemler && <div className="uyari" role="note">Seçilmeyen opsiyon ve alternatifler (uygulanmaz): {acik.secilmeyenKalemler}</div>}
        {/* DMO-14 (CEO demo 31.12.2026): sunucu bolgeler'i boş dizi gönderir; boş dizi doğru sayıldığından içi boş Kapsam kutusu açılıyordu. Keşifte kapsam boşsa Teknik Rapor adımına yönlendirilir. */}
        {/* K35 (U1-031): "Kapsam henüz oluşmadı" kutusu kaldırıldı; Teknik Rapor adımı zaten Sıradaki Adım olarak açık gelir, rapor gönderildikten sonra da eskimiş bilgi kalmaz. */}
        {(acik.kalemler.length > 0 || (acik.bolgeler?.length ?? 0) > 0) && <details open={s === 'Kabul Bekliyor'}><summary>Kapsam</summary><Talimat b="Kapsam" />
          {acik.bolgeler?.length ? <BolgeGorunumu bolgeler={acik.bolgeler} /> : null}
          {/* AÇ-2 (CEO 26.12.2026): firmanın keşif paketinde verdiği birim fiyat ve tutar kalem bazında görünür (yalnız firmanın kendi fiyatı) */}
          {acik.kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ana Branş</th><th>Alt Branş</th><th>Tali Branş</th><th>İşlem Kalemi</th><th className="sayi">Gerçekleşen / Miktar</th><th className="sut-dar">Birim</th>{fiyatli && [<th key="bf" className="tutar">Birim Fiyatınız</th>, <th key="tt" className="tutar">Tutar</th>]}<th className="tutar">Teknik Pay</th><th>Teslim Ölçütü</th></tr></thead><tbody>{bransSirali(acik.kalemler).map(({ k, g }) => <tr key={k.aciklama}><td data-ad="Ana Branş">{g[0]}</td><td data-ad="Alt Branş">{g[1]}</td><td data-ad="Tali Branş">{g[2]}</td><td data-ad="İşlem Kalemi"><b>{k.aciklama}</b></td><td data-ad="Gerçekleşen / Miktar" className="sayi">{miktarYaz(k.gerceklesen_miktar)} / {miktarYaz(k.miktar)}{k.olculemez ? ' (tahmini)' : ''}</td><td data-ad="Birim" className="sut-dar">{k.birim}</td>{fiyatli && [<td key="bf" data-ad="Birim Fiyatınız" className="tutar">{k.birim_fiyat != null ? eur(k.birim_fiyat) : '—'}</td>, <td key="tt" data-ad="Tutar" className="tutar">{k.tutar != null ? eur(k.tutar) : '—'}</td>]}<td data-ad="Teknik Pay" className="tutar">{Number(k.teknik_pay) > 0 ? `${k.teknik_pay} ${k.birim}` : '—'}</td><td data-ad="Teslim Ölçütü">{k.kabul_olcutu || '—'}</td></tr>)}</tbody>{fiyatli && <tfoot><tr><td colSpan={7}><b>Toplam</b></td><td data-ad="Toplam" className="tutar"><b>{eur(acik.kalemler.reduce((a, k) => a + (k.tutar ?? 0), 0))}</b></td><td colSpan={2} /></tr></tfoot>}</STablo></div>}
        </details>}
        <AdimAdim key={`${acik.kimlik}-${s}`} adimlar={adimlar} />
      </Fragment>
    );
  }
  // K27 (CEO 01.01.2027): çözüm ortağı ana ekranı dört bölüm; Sıradaki İşiniz (acil çağrı, bekleyen işlem, yanıt bekleyen iş emri, portal rehberi),
  // İşlerim (açık iş emirleri; son durum cümlesi ve Aç), Destek ve Diğer (Günlük Kayıt, Fiyat Kartelası, Firma, Kurtarma İşlerim, kapanan iş emirleri, arama, müsaitlik, toplantılar).
  // Bekleyen sözleşme onayı ve itirazlar Sıradaki İşiniz altında (S1-043); kurtarma iş emri ve sonuç tutanağı tek "Kurtarma İşlerim" kutusunda.
  const bekIsEmri = new Set(bek.map((x) => x.isEmri).filter(Boolean));
  const isler: DisIs[] = [
    ...ac.map((c) => ({ anahtar: `ac-${c.kimlik}`, acil: true, beklenen: `Acil görev çağrısına (${c.cagri_no}) yanıtınızı rica ederiz: ${c.olay_turu} · ${c.konum}.`, dugme: 'Çağrıyı Yanıtla', tikla: () => bolumeGit('acil-cagri') })),
    ...bek.map((x, n) => ({ anahtar: `bk-${n}`, acil: x.acil, dosyaNo: x.dosyaNo, yat: x.yat, yalin: true, beklenen: firmaBekleyenCumlesi(x), dugme: x.isEmri ? 'İş Emrini Aç' : 'İşleme Git', tikla: () => (x.isEmri ? isEmriAc(x.isEmri) : bolumeGit('firma-bekleyen')) })),
    ...acikIe.filter((e) => e.statu === 'Kabul Bekliyor' && !bekIsEmri.has(e.kimlik)).map((e) => ({ anahtar: `ie-${e.kimlik}`, acil: e.oncelik === 'Kritik', dosyaNo: e.dosyaNo, yat: e.yat, yalin: true, beklenen: e.kesifsizIzin ? 'Keşif yapılmadan Teknik Rapor ve Fiyat Teklifinizi göndermenizi rica ederiz.' /* Y-05 (K38); İŞE-1: dosya no ve yat satırda */ : ieRica(e.isEmriNo, '{} iş emrine yanıtınızı (kabul veya çekince) iletmenizi rica ederiz.', 'Bu iş emrine yanıtınızı (kabul veya çekince) iletmenizi rica ederiz.'), dugme: 'İş Emrini Aç', tikla: () => isEmriAc(e.kimlik) })),
    // K28: İşlerim'de "Hakedişinizi göndermenizi rica ederiz" yazan her iş Sıradaki İşiniz'de de görünür (bekleyen iş iki yerde tutarlı).
    ...acikIe.filter((e) => e.hakedisBekliyor && !bek.some((x) => x.isEmri === e.kimlik && x.tur === 'Fatura Bilgisi')).map((e) => ({ anahtar: `hk-${e.kimlik}`, dosyaNo: e.dosyaNo, yat: e.yat, yalin: true, beklenen: ieRica(e.isEmriNo, '{} iş emri tamamlandı; hakedişinizi göndermenizi rica ederiz.', 'Bu iş emri tamamlandı; hakedişinizi göndermenizi rica ederiz.'), dugme: 'Hakedişi Gönder', tikla: () => isEmriAc(e.kimlik) })),
    // K35: devam eden iş de Sıradaki İşiniz'de görünür (İşlerim'de aramak gerekmez).
    ...acikIe.filter((e) => e.statu === 'Aktif' && !e.hakedisBekliyor && !bekIsEmri.has(e.kimlik)).map((e) => ({ anahtar: `ak-${e.kimlik}`, dosyaNo: e.dosyaNo, yat: e.yat, yalin: true, beklenen: ieRica(e.isEmriNo, '{} iş emrinde ilerlemenizi girip iş bitince İş Tamamlandı demenizi rica ederiz.', 'Bu iş emrinde ilerlemenizi girip iş bitince İş Tamamlandı demenizi rica ederiz.'), dugme: 'İş Emrini Aç', tikla: () => isEmriAc(e.kimlik) })),
    ...(rehber ? [{ anahtar: 'rehber', beklenen: 'Portal rehberini okuyup onaylamanızı rica ederiz.', dugme: 'Rehberi Aç', tikla: () => setRehberAcik(true) }] : []),
  ];
  // K35-Y5 (U1-055): en acil iş üstte; sonra yanıt bekleyen yeni iş emirleri, fatura ve hakediş, en sonda diğer bekleyen işler (günlük kaydı vb.). Sıra kararlıdır.
  // U4-Y07 (K40): Fatura Düzenleme Bildirimi gelen fatura işi (tarihi bildirimle sabit) sıradaysa ana "Sıradaki İşiniz" kartında durur; yanıt bekleyen iş emri ondan sonra gelir.
  const sira = (x: DisIs) => (x.acil ? 0 : /fatura/i.test(x.beklenen) ? 1 : x.anahtar.startsWith('ie-') ? 2 : x.anahtar.startsWith('hk-') ? 3 : x.anahtar.startsWith('ak-') ? 4 : x.anahtar === 'rehber' ? 6 : 5);
  isler.sort((a, b) => sira(a) - sira(b));
  // K28: son durum cümlesinde rica yalnız Sıradaki İşiniz'de de görünen bekleyen işlerde yazılır (Kabul Bekliyor, hakediş); devam eden iş bilgi cümlesidir.
  const SON_DURUM: Record<string, string> = { 'Kabul Bekliyor': 'Yanıtınızı (kabul veya çekince) rica ederiz.', 'Çekinceli': 'Çekinceniz LGM tarafından değerlendiriliyor; sonuç size bildirilecektir.', 'Başlangıç Kontrolünde': 'İşe başlama kontrolü sürüyor; iş başlayınca size bildirilecektir.', 'Aktif': 'İş devam ediyor; ilerleme ve günlük kayıtlar bu iş emrinden girilir.', 'Durduruldu': 'İş durduruldu; karar size bildirilecektir.' };
  const kesifSurer = (e: IsEmri) => e.tur === 'KN' && e.statu === 'Başlangıç Kontrolünde'; // K35 (U1-031): keşif iş emrinde bu durum "Keşif Sürüyor" diye yazılır
  const sonDurum = (e: IsEmri) => (e.hakedisBekliyor ? 'Hakedişinizi göndermenizi rica ederiz.' : e.kesifsizIzin ? 'Keşif yapılmadan Teknik Rapor ve Fiyat Teklifinizi göndermenizi rica ederiz.' /* Y-05 (K38) */ : kesifSurer(e) ? 'Keşfi yapıp Teknik Rapor ve Fiyat Teklifinizi göndermenizi rica ederiz.' : SON_DURUM[e.statu] ?? null);
  const satirlar = (x: IsEmri[]): DisSatir[] => x.map((e) => ({ anahtar: e.kimlik, dosyaNo: e.dosyaNo, yat: e.yat, ust: [isEmriAdi(e.isEmriNo), e.anaIsEmriNo ? `Ana İş Emri: ${isEmriAdi(e.anaIsEmriNo)}` : null, e.oncelik === 'Kritik' ? 'Kritik Öncelik' : null].filter(Boolean).join(' · '), durum: firmaIeDurumu(e) /* Y-05 (K38), U6-Y02 (K42): ayrıntıyla aynı */, renk: e.oncelik === 'Kritik' ? 'kirmizi' : durumRenk(e.statu), cumle: sonDurum(e), ac: () => isEmriAc(e.kimlik) }));
  const kapaliKutu = kapaliIe.length > 0 && <details><summary>Tamamlanan ve Kapanan İş Emirleri ({kapaliIe.length})</summary><Talimat b="Kapanan İş Emirleri" />{tablo(kapaliIe)}</details>;
  if (bolum === 'isemri') return <div className="dis-ana"><h1>İşlerim</h1><Mesaj /><FirmaArama />
    <DosyaListesi baslik="İşlerim" satirlar={satirlar(acikIe)} bos="Açık iş emriniz bulunmamaktadır. LGM size iş emri gönderdiğinde burada görünür ve bildirim alırsınız." alt={kapaliKutu} /></div>;
  return (
    <DisAnaKabi ad={ben.adSoyad}>
      <Mesaj />
      <SiradakiIsiniz isler={isler} bos="Şu an sizden beklenen bir işlem bulunmamaktadır. Açık işlerinizi aşağıdaki İşlerim listesinden izleyebilirsiniz."
        ek={<>
          {rehber && rehberAcik && <div className="ozet"><b>{rehber.baslik}</b><p>{rehber.metin}</p><button className={`btn2 ${dugmeRenk(String(rehber.dugme))}`} onClick={() => void istek('/firma-portal/rehber-okundu', {}).then(() => { setRehber(null); setRehberAcik(false); }).catch((e) => yap(() => Promise.reject(e)))}>{rehber.dugme}</button></div>}{/* ONY-22, D-067; S2-049: rehber artık Sıradaki İşiniz listesinin bir satırı */}
          {ac.length > 0 && <div id="acil-cagri">{ac.map((c) => <div className="ood" role="alert" key={c.kimlik}><b>Acil Görev Çağrısı · {c.cagri_no}</b><div>{c.olay_turu} · {c.hizmet_turu ?? '—'} · {c.konum} · {c.yat_tipi ?? '—'}</div><div>{c.tehlike}</div>{(c.erisim || c.erisim_konumu) && <AD et="Erişim">{[c.erisim, c.erisim_konumu].filter(Boolean).join(' · ')}</AD>}<AD et="Yanıt Son">{saat(c.son_zaman)}</AD>
            <label htmlFor={`c-${c.kimlik}`}>Tahmini Tutar (EUR)</label><input id={`c-${c.kimlik}`} inputMode="decimal" value={tahmini} onChange={(e) => setTahmini(e.target.value)} />
            <div className="dugmeler"><button className="btn" onClick={() => void yap(() => istek(`/firma-portal/acil-cagri/${c.kimlik}/yanit`, { yanit: 'Kabul', tahmini: Number(tahmini.replace(',', '.') || 0) }))}>Kabul Ediyorum, Yola Çıkıyorum</button><button className="btn2 hayir" onClick={() => void yap(() => istek(`/firma-portal/acil-cagri/${c.kimlik}/yanit`, { yanit: 'Müsait Değil' }))}>Müsait Değilim</button></div></div>)}</div>}
          <div id="firma-bekleyen"><FirmaUygunsuzluk yap={yap} /><FirmaAcilIslemleri yap={yap} kisim="bekleyen" /></div>
        </>} />
      <DosyaListesi baslik="İşlerim" id="is-emirlerim" satirlar={satirlar(acikIe)} bos="Açık iş emriniz bulunmamaktadır. LGM size iş emri gönderdiğinde burada görünür ve bildirim alırsınız." />
      <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Bir iş emriyle ilgili yazışmayı iş emrini açıp Dosya Yazışması düğmesinden göndermenizi rica ederiz." acil={<AcilDugmesi sade />} />
      <DigerBolum ogeler={[
        { ad: 'Günlük Kayıt', git: () => sayfayaGit('gunluk') },
        { ad: 'Fiyat Kartelası', git: () => sayfayaGit('kartela') },
        { ad: 'Firma', git: () => sayfayaGit('kurum') },
        kurtarmaVar && { ad: 'Kurtarma İşlerim', icerik: <KurtarmaIslerimFirma /> },
        kapaliIe.length > 0 && { ad: 'Tamamlanan ve Kapanan İş Emirleri', icerik: tablo(kapaliIe) },
        { ad: 'İş Emri Ara', icerik: <FirmaArama /> },
        { ad: 'Acil Görev Müsaitliği', icerik: <FirmaAcilIslemleri yap={yap} kisim="musaitlik" /> },
        toplantiVar && { ad: 'Toplantılarım', icerik: <PortalToplantilar basliksiz /> },
      ]} />
    </DisAnaKabi>
  );
}

interface SigortaDosya { kimlik: string; dosyaNo: string; hasarNo: string | null; yat: string; durum: string; renk: string; garanti: string | null; tahminiTeslim: string | null; ilerleme?: number; fotograflar?: { kimlik: string; aciklama: string }[]; raporlar?: { kimlik: string; rapor_no: string }[] }
interface SigortaTeklif { kimlik: string; teklif_no: string; surum_no: number; teklif_turu: string; genel_toplam_eur: string; sigorta_karar_son: string | null; dosya_no: string; yat_adi?: string | null }
interface TeklifAyrinti extends SigortaTeklif { raporlar?: { kimlik: string; rapor_no: string; rapor_turu: string }[]; tevkifat_eur?: string | null; indirim_tutari_eur?: string | null; bildirilen_sure_gun: number | null; tahmini_teslim_tarihi: string | null; ara_toplam_eur: string; kdv_tutari_eur: string; kalemler: { sira_no: number; aciklama: string; isin_niteligi: string; tutar_eur: string; bedel_turu?: string | null; /** KTR-1 */ kalem_turu?: string | null; miktar?: string | null; birim?: string | null; birim_satis_fiyati_eur?: string | null; kartela_kodu?: string | null; kartela_disi?: boolean; opsiyon?: boolean }[] }

/** YG-854: yürürlükteki kartelanın birim fiyatları sigorta şirketine menü olarak sunulur (KDV hariç, EUR). */
export function SigortaKartela({ gomulu = false }: { gomulu?: boolean } = {}) {
  const [q, setQ] = useState(''); const [v, setV] = useState<{ surum: string | null; yururluk: string | null; kalemler: { kod: string; ana_brans: string; alt_brans: string; islem: string; birim: string; birim_fiyat_eur: string; yatBoyunaGore: boolean }[] } | null>(null); const [m, setM] = useState('');
  return <Sarmal gomulu={gomulu} baslik="Fiyat Kartelası"><SonucSatiri m={m} />
    <label htmlFor="sk-q">İşlem, Branş veya Kod</label><input id="sk-q" value={q} onChange={(e) => setQ(e.target.value)} />
    <button className="btn2 kucuk" disabled={q.trim().length < 2} onClick={() => void istek<NonNullable<typeof v>>(`/sigorta/kartela?q=${encodeURIComponent(q.trim())}`).then((r) => { setV(r); setM(''); }).catch((e) => setM(hataIletisi(e)))}>Ara</button>
    {v && <><div className="not">Kartela {v.surum ?? '-'}{v.yururluk ? ` · yürürlük ${tarih(v.yururluk)}` : ''} · birim fiyatlar KDV hariç EUR</div>
      {v.kalemler.length === 0 ? <Bos m="Eşleşen kalem bulunmamaktadır." adim="Aramayı kalem adı, kodu veya branşla yeniden deneyiniz." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Kod</th><th>Branş</th><th>İşlem</th><th>Birim</th><th>Birim Fiyat</th></tr></thead><tbody>{v.kalemler.map((k) => <tr key={k.kod}><td data-ad="Kod">{k.kod}</td><td data-ad="Branş">{k.ana_brans} · {k.alt_brans}</td><td data-ad="İşlem">{k.islem}</td><td data-ad="Birim">{k.birim}</td><td data-ad="Birim Fiyat">{eur(k.birim_fiyat_eur)}{k.yatBoyunaGore ? ' (referans yat; yat boyutuna göre hesaplanır)' : ''}</td></tr>)}</tbody></STablo></div>}</>}
  </Sarmal>;
}

/** YG-1568: teklif kalemleri seçimli onaylanır; ret düğmesi yoktur. EKS-7: sigorta ve broker ana sayfası aynı karar ekranını kullanır. */
export function SigortaTeklifKarari({ kimlik, geri, ust }: { kimlik: string; geri: (sonuc?: string) => void; ust?: ReactNode }) {
  const [t, setT] = useState<TeklifAyrinti | null>(null); const [sec, setSec] = useState<number[]>([]); const [mesgul, setMesgul] = useState(false);
  const { yap, Mesaj } = useYap(() => undefined);
  useEffect(() => { void istek<TeklifAyrinti>(`/sigorta/teklif/${kimlik}`).then((x) => { setT(x); setSec([]); }).catch((e) => yap(() => Promise.reject(e))); }, [kimlik]);
  const top = (t?.kalemler ?? []).filter((k) => sec.includes(k.sira_no)).reduce((a, k) => a + Number(k.tutar_eur), 0);
  const secilmeyen = (t?.kalemler ?? []).filter((k) => !k.opsiyon && !sec.includes(k.sira_no)).length; // T3-139: kısmi onayda seçilmeyen ana kalem sayısı
  // T3-101: ekran yalnız karar kaydedilince Ana Sayfaya döner ve sonucu orada yazar; ret (örneğin eksper daha önce karar verdi) bu ekranda nedeniyle görünür. İstek sürerken düğme kilitli.
  const onayla = async () => {
    if (!t || mesgul) return; setMesgul(true);
    const r = await yap(() => istek<{ karar: string; onaylanmayan: number }>(`/sigorta/teklif/${t.kimlik}/karar`, { siralar: sec, surum: t.surum_no })); setMesgul(false);
    if (r) geri(`Kararınız kaydedildi (${r.karar}${r.onaylanmayan ? `; onaylanmayan kalem: ${r.onaylanmayan}` : ''}). Değerli onayınız için teşekkür ederiz.`); // U2-038 (K37): nazik sonuç iletisi
  };
  return (
    <>
      <button className="btn2 kucuk gezinme" onClick={() => geri()}>← Ana Sayfa</button>
      {t && <h1 title={t.teklif_no}>{t.dosya_no} · {kayitAdi(t.teklif_no) /* KOD-Ö1 */} Rev.{t.surum_no}</h1>}<Mesaj />
      {ust}
      {t && <>
        {t.bildirilen_sure_gun && <Aciklama>{`Tahmini Onarım Süresi: ${ay(t.bildirilen_sure_gun)} iş günü`}</Aciklama>}
        {/* T3-137: teklifin tutar dökümü ve teknik rapor bağlantısı karar ekranında */}
        <div className="ozet"><AD et="Ara Toplam (KDV Hariç)">{eur(t.ara_toplam_eur)}</AD>{Number(t.indirim_tutari_eur ?? 0) > 0 && <AD et="İndirim">{eur(t.indirim_tutari_eur!)}</AD>}<AD et="KDV">{eur(t.kdv_tutari_eur)}</AD>{Number(t.tevkifat_eur ?? 0) > 0 && <AD et="KDV Tevkifatı">{eur(t.tevkifat_eur!)}</AD>}<AD et="Genel Toplam (KDV ve Tevkifat Dahil)">{eur(t.genel_toplam_eur)}</AD></div>
        {/* U2-038 (K37): teklifin kendisi de PDF olarak açılır */}
        <div className="dugmeler"><a className="btn2 kucuk birincil cerceve" href={`/api/sigorta/teklif/${t.kimlik}/pdf`} target="_blank" rel="noreferrer">{`Fiyat Teklifi (PDF) · ${t.teklif_no}`}</a></div>
        {(t.raporlar ?? []).length > 0 && <div className="dugmeler">{t.raporlar!.map((r) => <a key={r.kimlik} className="btn2 kucuk cerceve" href={`/api/sigorta/rapor/${r.kimlik}`} target="_blank" rel="noreferrer">{`${r.rapor_turu} (PDF) · ${r.rapor_no}`}</a>)}</div>}
        <label className="kutu"><input type="checkbox" checked={sec.length === t.kalemler.length} onChange={(e) => setSec(e.target.checked ? t.kalemler.map((k) => k.sira_no) : [])} /><span>Tümünü Seç</span></label>
        {t.kalemler.map((k) => <label className="kutu" key={k.sira_no}><input type="checkbox" checked={sec.includes(k.sira_no)} onChange={(e) => setSec(e.target.checked ? [...sec, k.sira_no] : sec.filter((x) => x !== k.sira_no))} /><span aria-label="Kalem Kartı"><b>{k.aciklama}</b><div>Kalem Türü: {k.kalem_turu ?? k.isin_niteligi}{k.opsiyon ? ' · Opsiyonel' : ''}</div>{/* KTR-1: nitelik ve bedel türü tek "Kalem Türü" adıyla */}<div>{k.kartela_disi || !k.kartela_kodu ? (['Malzeme', 'Nakliye', 'Masraf'].includes(k.kalem_turu ?? '') ? null : 'Katalog Dışı Kalem') : `Kartela Kodu: ${k.kartela_kodu}`}</div>{k.miktar && k.birim_satis_fiyati_eur && <div>{Number(k.miktar).toLocaleString('tr-TR')} {k.birim ?? ''} × {eur(k.birim_satis_fiyati_eur)}</div>}<div><b>Tutar: {eur(k.tutar_eur)}</b></div></span></label>)}{/* YG-1568: kalem kartı (ad, nitelik, tutar) */}
        <TurOzeti k={t.kalemler.filter((k) => !k.opsiyon).map((k) => ({ tur: k.kalem_turu ?? '', tutar: Number(k.tutar_eur) }))} />
        <Aciklama>{`Seçilen Toplam (KDV Hariç): ${ay(eur(top))}`}</Aciklama>
        {sec.length > 0 && secilmeyen > 0 && <DurumSatiri tur="dikkat" bas={`Seçilmeyen ${secilmeyen} kalem onaylanmamış sayılır`}>Karar kısmi onay olarak kaydedilir; onaylanmayan kalemler için LGM ayrıca teklif hazırlar.</DurumSatiri>}
        {!sec.length && <EksikSatiri secim eylem="Karar kaydedilemez" eksik={['Onaylanacak Kalem']} />}
        <button className="btn" disabled={!sec.length || mesgul} onClick={() => void onayla()}>{mesgul ? 'Kaydediliyor…' : 'Seçilen Kalemleri Onayla'}</button>
      </>}
    </>
  );
}

/** YG-1568, YG-1571 A4 Sigorta Şirketi: teklif kalemleri seçimli onaylanır; ret düğmesi yoktur; firma adı görünmez. */
export function SigortaAna({ ben }: { ben: Ben }) {
  const [v, setV] = useState<{ dosyalar: SigortaDosya[]; bekleyen: SigortaTeklif[]; sirketli?: boolean; ihbarlar?: { kimlik: string; talepNo: string; yat: string; hasarNo: string | null; durum: string }[] } | null>(null); const [tk, setTk] = useState<string | null>(null);
  const [form, setForm] = useState<'' | 'ihbar' | 'talimat'>(''); // EKS-7: İhbar ve Talimat düğmeyle açılır
  const [son, setSon] = useState(''); // T3-101: karar ekranından dönüşte sonuç iletisi
  const [ayr, setAyr] = useState<{ id: string; n: number }>({ id: '', n: 0 }); // EKSD-16: satırdan açılan dosya ayrıntısı
  const yukle = () => istek<NonNullable<typeof v>>('/sigorta/ana').then(setV);
  const { Mesaj } = useYap(yukle);
  useEffect(() => { void yukle().catch(() => setV({ dosyalar: [], bekleyen: [] })); }, []);
  if (!v) return null;
  const sirket = ben.grup.startsWith('Sigorta') && v.sirketli !== false; // EKS-7 (CEO 20.12.2026): Sigorta Eksperi aynı grupta; şirket bölümlerini ve kartelayı görmez
  // K28 (CEO 01.01.2027): teklif kararı ekranının üstündeki durum sayıları kaldırıldı; ekran yalnız karar verilecek teklifi gösterir. Bekleyen başka teklif varsa tek satırla belirtilir.
  if (tk) return <SigortaTeklifKarari key={tk} /* U5-Y01 (K40) */ kimlik={tk} geri={(m) => { setTk(null); setSon(m ?? ''); if (!sirket && m) eksperSonucBirak(m); void yukle(); }} ust={v.bekleyen.length > 1 ? <Aciklama>{sirket ? `Kararınızı bekleyen ${v.bekleyen.length - 1} teklif daha bulunuyor; bu teklifin ardından Ana Sayfa'dan inceleyebilirsiniz.` : `İncelemenizi bekleyen ${v.bekleyen.length - 1} teklif daha bulunuyor; bu teklifin ardından Ana Sayfa'dan inceleyebilirsiniz.`}</Aciklama> : undefined} />;
  // F5-D2 (CEO 27.12.2026, A): Sigorta Eksperinin kendi sade tek ekranı (Eksper.tsx EksperAna); sigorta şirketi kullanıcısının ekranı aşağıda değişmeden kalır.
  if (!sirket) return <EksperAna adSoyad={ben.adSoyad} dosyalar={v.dosyalar} bekleyen={v.bekleyen} teklifAc={setTk} />; // F5-D2; karar sonucu eksperSonucBirak ile iletilir
  // K27 (CEO 01.01.2027): sigorta şirketi kullanıcısı ana ekranı dört bölüm. Sıradaki İşiniz (kararınızı bekleyen teklifler; iş yokken Yeni Hasar İhbarı),
  // Dosyalarım (dosyalar ve henüz dosyası açılmamış ihbarlar tek listede, S1-060; Aç ayrıntıyı ayrı ekranda açar, seçim kutusu yok, S1-057), Destek ve Diğer
  // (Talimat Değişikliği, Aylık Mutabakat Raporları, Fiyat Kartelası, Dosya Haritası; S1-059). Durum sayıları kalktı (tekrar).
  const dosyaAdi = (d: SigortaDosya) => `${dosyaEt(d.dosyaNo, d.yat)}${d.hasarNo ? ` · Hasar No: ${d.hasarNo}` : ''}`; // S1-056
  const anaya = () => { setForm(''); setAyr({ id: '', n: 0 }); void yukle(); window.scrollTo({ top: 0 }); };
  if (ayr.id) { const d = v.dosyalar.find((x) => x.kimlik === ayr.id);
    return <SigortaDosyaAyrinti dosyalar={[]} id={ayr.id} geri={anaya} ekler={d && <div className="ozet"><ul className="dis-kompakt"><li><span className="dk-ad">İlerleme Raporu</span><a className="btn2 kucuk birincil cerceve" href={`/api/sigorta/dosya/${d.kimlik}/ilerleme-raporu`}>İndir</a></li>{(d.fotograflar ?? []).map((f) => <li key={f.kimlik}><span className="dk-ad">{f.aciklama}</span><a className="btn2 kucuk birincil cerceve" href={`/api/portal/fotograf/${f.kimlik}`}>Aç</a></li>)}{d.garanti && <li><span className="dk-ad">Garanti: {d.garanti}</span><ArizaBildir url={`/sigorta/dosya/${d.kimlik}/ariza-bildirimi`} /></li>}</ul></div>} />; }
  if (form === 'ihbar') return <div className="dis-ana"><DisGeri geri={anaya} baslik="Yeni Hasar İhbarı veya Görevlendirme" /><SigortaIhbar acik sonra={anaya} /></div>;
  if (form === 'talimat') return <div className="dis-ana"><DisGeri geri={anaya} baslik="Talimat Değişikliği Bildir" /><SigortaTalimat acik dosyalar={v.dosyalar.map((d) => ({ kimlik: d.kimlik, ad: dosyaAdi(d) }))} /></div>; // YG-446
  // ÇEV-K44-Ö1 (K45): iç içe şablon kalıba girmiyor, cümle İngilizce ekranda Türkçe kalıyordu; son tarih eki ayrı yazılır, teklif türü kütüphane karşılığıyla.
  const sonTarihEki = (t: string | null | undefined) => (t ? `${etkinDil() === 'en' ? '; Deadline' : '; Son Tarih'}: ${saat(t)}` : '');
  const yeniIhbar = { ad: 'Yeni Hasar İhbarı veya Görevlendirme', tikla: () => setForm('ihbar') };
  const isler: DisIs[] = v.bekleyen.map((b) => ({ anahtar: b.kimlik, dosyaNo: b.dosya_no, yat: b.yat_adi, beklenen: `${yerel(b.teklif_turu)} için kararınızı rica ederiz (Genel Toplam: ${eur(b.genel_toplam_eur)}${sonTarihEki(b.sigorta_karar_son)}).`, dugme: 'Teklifi İncele', tikla: () => setTk(b.kimlik) }));
  const renk = (r: string) => (r === 'kırmızı' ? 'kirmizi' : r === 'sarı' ? 'sari' : r === 'gri' ? 'gri' : 'yesil');
  const satirlar: DisSatir[] = [
    ...(v.ihbarlar ?? []).map((x) => ({ anahtar: `ih-${x.kimlik}`, dosyaNo: x.talepNo, yat: x.yat, ust: x.hasarNo ? `Hasar No: ${x.hasarNo}` : null, durum: x.durum, renk: 'sari', cumle: 'İhbarınız alındı; dosya açılınca ayrıntısı burada görünecektir.' })),
    ...v.dosyalar.map((d) => ({ anahtar: d.kimlik, dosyaNo: d.dosyaNo, yat: d.yat, ust: d.hasarNo ? `Hasar No: ${d.hasarNo}` : null, durum: d.durum, renk: renk(d.renk), cumle: [d.tahminiTeslim && !/Kapand|Teslim Edildi/i.test(d.durum) /* U5-Y08 (K40): kapanmış dosyada tahmini teslim yazılmaz */ ? `Tahmini teslim tarihi: ${tarih(d.tahminiTeslim)}` : null, d.garanti ? `Garanti: ${d.garanti}` : null].filter(Boolean).join(' · ') || durumCumlesi(d.durum), ac: () => setAyr({ id: d.kimlik, n: ayr.n + 1 }) })),
  ];
  return (
    <DisAnaKabi ad={ben.adSoyad}>
      <Mesaj /><SonucSatiri m={son} />
      <SiradakiIsiniz isler={isler} bos="Şu an kararınızı bekleyen bir teklif bulunmuyor. Teşekkür ederiz." bosDugme={yeniIhbar} ek={<EksperBolumu dosyalar={v.dosyalar.map((d) => ({ kimlik: d.kimlik, ad: dosyaAdi(d) }))} />} />{/* YG-1570: yalnız eksper kaydı olan hesapta görünür */}
      <DosyaListesi id="sg-dosyalar" satirlar={satirlar} altDugme={isler.length ? yeniIhbar : null} bos="Size bağlı bir dosya bulunmuyor. Yeni bir hasar ihbarı için yukarıdaki düğmeyi kullanabilirsiniz." />
      <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Bir dosyayla ilgili bilgi için dosyayı Aç ile açabilirsiniz." />
      <DigerBolum ogeler={[
        v.dosyalar.length > 0 && { ad: 'Talimat Değişikliği Bildir', git: () => setForm('talimat') },
        // F5-D2: mutabakat ve kartela yalnız sigorta şirketi kullanıcısında (sirket); Diğer kutusunda Sarmal kendiliğinden gömülüdür (K28).
        { ad: 'Aylık Mutabakat Raporları', icerik: <>{sirket && <SigortaMutabakat />}</> },
        { ad: 'Fiyat Kartelası', icerik: <>{sirket && <SigortaKartela />}</> },
        { ad: 'Dosya Haritası', icerik: <DosyaHaritasi ic={false} /> }, // F5-D2: harita yalnız sigorta şirketi ekranında
      ]} />
      {/* EKSD-16 (CEO 22.12.2026): seyrek kullanılan Kullanıcı Hesabı Kapatma Talebi Profil sayfasındadır */}
    </DisAnaKabi>
  );
}

/** EKSD-36: nöbet rotasındaki roller (sunucu acil.ts KATMAN_ROL: iki nöbetçi rolü ve BT katmanı; NBT-1, CEO 24.12.2026) */
const NOBET_ROTA_ROLLERI = ['Dosya Sorumlusu', 'Teknik Uzman', 'Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı'];
const ACIL_TURLER = ['Can Güvenliği', 'Su Alma veya Batma', 'Yangın', 'Sürüklenme veya Bağlama Tehlikesi', 'Kirlilik', 'Diğer'];

/** YG-263, YG-264, YG-244: Acil Çağrı Aç, nöbetçi görünümü, 112 hatırlatması, nöbet devri. */
/** YG-243 nöbet çağrısı; YG-261 olay komutası; YG-1658 acil konum; YG-1489 olağanüstü dönem. */
function NobetCagrilari() {
  const tarih = (x: string) => tarihSaat(x);
  const [l, setL] = useState<{ kimlik: string; hat: string; arayan: string; telefon: string | null; ozet: string; sorumlu_rol: string; son_zaman: string; gecikti: boolean }[]>([]); const [k, setK] = useState<{ talep_ref: string; talep_no: string; enlem: string | null; boylam: string | null; kaynak: string | null; metin: string | null; zaman: string | null; durdurabilir: boolean }[]>([]);
  const [f, setF] = useState({ hat: 'Operasyon', arayan: '', telefon: '', ozet: '' }); const [n, setN] = useState<Record<string, string>>({}); const [o, setO] = useState({ tur: 'İş Kazası', ozet: '' }); const [d, setD] = useState({ bolge: '', olay: '' });
  const [ood, setOod] = useState({ oneriVerir: false, bitirir: false });
  const yukle = () => Promise.all([istek<typeof l>('/nobet/cagrilar').then(setL), istek<typeof k>('/acil-konum').then(setK), istek<typeof ood>('/olaganustu/yetki').then(setOod).catch(() => {})]);
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yukle().catch(() => {}); }, []);
  return (<>
    <Bolum b="Nöbet Çağrıları" /><Mesaj />
    <div className="ozet">
      {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Arayan</th><th className="sut-dar">Telefon</th><th>Özet</th><th className="sut-dar">Hat</th><th>Sorumlu</th><th className="sut-dar">Son</th><th>Dönüş</th></tr></thead>
      <tbody>{l.map((c) => <tr key={c.kimlik}><td data-ad="Arayan"><b>{c.arayan}</b></td><td data-ad="Telefon" className="sut-dar">{c.telefon ?? '—'}</td><td data-ad="Özet">{c.ozet}</td><td data-ad="Hat" className="sut-dar"><em className="rozet lac">{c.hat}</em></td><td data-ad="Sorumlu">{c.sorumlu_rol}</td><td data-ad="Son" className="sut-dar">{c.gecikti ? <em className="rozet kirmizi">⚠ {tarih(c.son_zaman)}</em> : tarih(c.son_zaman)}</td><td data-ad="Dönüş"><div className="tam"><label htmlFor={`nc-${c.kimlik}`}>Görüşme Notu</label><input required id={`nc-${c.kimlik}`} value={n[c.kimlik] ?? ''} onChange={(e) => setN({ ...n, [c.kimlik]: e.target.value })} /><button className="btn2 kucuk evet" disabled={!n[c.kimlik]?.trim()} onClick={() => void yap(() => istek(`/nobet/cagri/${c.kimlik}/donus`, { not: n[c.kimlik] }))}>Dönüldü</button></div></td></tr>)}</tbody></STablo></div>}
      <div className="form-kutu"><div className="fk-baslik">Yeni Çağrı</div>{/* CEO 11.12.2026 */}
      <div className="form-iki">
        <div><label htmlFor="nc-h">Hat</label><select id="nc-h" value={f.hat} onChange={(e) => setF({ ...f, hat: e.target.value })}><option>Operasyon</option><option>Teknik</option></select></div>
        <div><label htmlFor="nc-t">Arayan Telefonu</label><input id="nc-t" inputMode="tel" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} /></div>
      </div>
      <label htmlFor="nc-a">Arayan</label><input required id="nc-a" value={f.arayan} onChange={(e) => setF({ ...f, arayan: e.target.value })} />
      <label htmlFor="nc-o">Çağrı Özeti</label><textarea required id="nc-o" rows={3} value={f.ozet} onChange={(e) => setF({ ...f, ozet: e.target.value })} />
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!f.arayan.trim() || !f.ozet.trim()} onClick={() => void yap(() => istek('/nobet/cagri', f).then(() => { setF({ hat: 'Operasyon', arayan: '', telefon: '', ozet: '' }); return { uyari: 'Çağrı kaydedildi; 15 dakika başladı.' }; }))}>Çağrıyı Kaydet</button></div></div>
    </div>
    {k.length > 0 && <><Bolum b="Acil Konumlar" /><div className="ozet"><div className="tablo"><STablo className="kartli"><thead><tr><th>Talep No</th><th className="sut-dar">Kaynak</th><th>Konum</th><th className="sut-dar">Zaman</th><th>İşlem</th></tr></thead>
      <tbody>{k.map((x) => <tr key={x.talep_ref}><td data-ad="Talep No"><b>{x.talep_no}</b></td><td data-ad="Kaynak" className="sut-dar">{x.kaynak ? <em className="rozet lac">{x.kaynak}</em> : <em className="rozet sari">Bekleniyor</em>}</td><td data-ad="Konum">{x.enlem ? <a href={`https://www.openstreetmap.org/?mlat=${x.enlem}&mlon=${x.boylam}#map=14/${x.enlem}/${x.boylam}`} target="_blank" rel="noreferrer">{x.enlem}, {x.boylam}</a> : x.metin || '—'}</td><td data-ad="Zaman" className="sut-dar">{x.zaman ? tarih(x.zaman) : '—'}</td><td data-ad="İşlem">{x.durdurabilir ? <button className="btn2 kucuk hayir" onClick={() => void yap(() => istek(`/acil-konum/${x.talep_ref}/durdur`, {}))}>Durdur</button> : <span className="not">Durdurma yetkiniz bulunmamaktadır.</span>}
      {x.enlem && <iframe className="harita" title={`${x.talep_no} Konum Haritası`} loading="lazy" src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(x.boylam) - 0.02},${Number(x.enlem) - 0.012},${Number(x.boylam) + 0.02},${Number(x.enlem) + 0.012}&layer=mapnik&marker=${x.enlem},${x.boylam}`} />}</td></tr>)}</tbody></STablo></div></div></>}
    <Bolum b="Olay Komutası" />
    <div className="ozet">
      <label htmlFor="ok-t">Olay Türü</label><select id="ok-t" value={o.tur} onChange={(e) => setO({ ...o, tur: e.target.value })}>{['Saha veya Deniz Acili', 'İş Kazası', 'BT Kesintisi veya Veri İhlali', 'Kurumsal Kriz'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="ok-o">Olay Özeti</label><input required id="ok-o" value={o.ozet} onChange={(e) => setO({ ...o, ozet: e.target.value })} />
      <button className="btn hayir" disabled={!o.ozet.trim()} onClick={() => void yap(() => istek('/olay-komutasi', o).then(() => ({ uyari: 'Olay Komutası bilgilendirildi.' })))}>Olayı Bildir</button>
      {ood.oneriVerir && <><div className="yan"><label htmlFor="ood-b">Olağanüstü Dönem Bölgesi</label><input required id="ood-b" value={d.bolge} onChange={(e) => setD({ ...d, bolge: e.target.value })} />
      <label htmlFor="ood-o">Olağanüstü Olay</label><input required id="ood-o" value={d.olay} onChange={(e) => setD({ ...d, olay: e.target.value })} /></div>
      </>}<div className="dugmeler">{ood.oneriVerir && <><EksikSatiri eylem="Dönem önerilemez" eksik={[!d.bolge.trim() && 'Olağanüstü Dönem Bölgesi', !d.olay.trim() && 'Olağanüstü Olay'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!d.bolge.trim() || !d.olay.trim()} onClick={() => void yap(() => istek('/olaganustu/oneri', d).then(() => ({ uyari: 'Öneri onaya gönderildi.' })))}>Dönem Öner (Genel Müdür Yardımcısı)</button></>}{ood.bitirir && <button className="btn2 evet cerceve" onClick={() => void yap(() => istek('/olaganustu/bitir', {}).then(() => ({ uyari: 'Dönem kapatıldı.' })))}>Dönemi Kapat</button>}</div>
    </div>
  </>);
}

/** YG-247: nöbet ve kurumsal cihaz devri; kontrol listesi tamamlanmadan devredilmez, devralan onaylar. */
function NobetDevri() {
  const [v, setV] = useState<{ liste: string[]; cihazlarim?: { kimlik: string; varlik_no: string; ad: string }[]; kisiler: { kimlik: string; ad_soyad: string; rol?: string }[]; bekleyen: { kimlik: string; devreden: string; acik_olaylar: string | null; cihazlar?: string[] | null }[] } | null>(null);
  const [cz, setCz] = useState<string[]>([]); /* YG-245 */
  const [f, setF] = useState({ devralan: '', acikOlaylar: '' }); const [s, setS] = useState<string[]>([]);
  const [ih, setIh] = useState<{ ozet: string; oncelik: string; kanal: string }[]>([]); /* YG-246 */
  const yk = () => istek<NonNullable<typeof v>>('/nobet/devir').then(setV).catch(() => setV(null));
  const { yap, Mesaj } = useYap(yk);
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <><Bolum b="Nöbet Devri" /><Mesaj />
    <div className="ozet" data-t="nobet-devri">
      {v.bekleyen.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Devreden</th><th>Açık Olaylar</th><th>Teslim Alacağınız Cihazlar</th><th className="sut-dar" /></tr></thead>
      <tbody>{v.bekleyen.map((x) => <tr key={x.kimlik}><td data-ad="Devreden"><b>{x.devreden}</b> nöbeti size devretti</td><td data-ad="Açık Olaylar">{x.acik_olaylar || '—'}</td><td data-ad="Teslim Alacağınız Cihazlar">{x.cihazlar?.length ? x.cihazlar.join(', ') : '—'}</td><td className="sut-dar"><button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/nobet/devir/${x.kimlik}/onayla`, {}).then(() => ({ uyari: 'Nöbet devri onaylandı.' })))}>Devraldım</button></td></tr>)}</tbody></STablo></div>}
      <label htmlFor="nd-k">Devralan</label><select required id="nd-k" value={f.devralan} onChange={(e) => setF({ ...f, devralan: e.target.value })}><option value="">Seçiniz</option>{v.kisiler.filter((x, i, l) => l.findIndex((z) => z.ad_soyad === x.ad_soyad && z.rol === x.rol) === i).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.rol ? `${x.ad_soyad} · ${x.rol}` : x.ad_soyad}</option>)}</select>{/* EKSD-36: aynı ad ve rol bir kez */}
      {v.liste.map((m) => <label className="kutu" key={m}><input type="checkbox" checked={s.includes(m)} onChange={(e) => setS(e.target.checked ? [...s, m] : s.filter((x) => x !== m))} /><span>{m}</span></label>)}
      {(v.cihazlarim ?? []).length > 0 && <><div className="not">El değiştiren kurumsal cihazlar (devralan onaylayınca zimmet devralana geçer)</div>{v.cihazlarim!.map((x) => <label className="kutu" key={x.kimlik}><input type="checkbox" checked={cz.includes(x.kimlik)} onChange={(e) => setCz(e.target.checked ? [...cz, x.kimlik] : cz.filter((z) => z !== x.kimlik))} /><span>{x.varlik_no} · {x.ad}</span></label>)}</>}
      <label htmlFor="nd-a">Açık Olaylar</label><input id="nd-a" value={f.acikOlaylar} onChange={(e) => setF({ ...f, acikOlaylar: e.target.value })} />
      <div className="not">Dosyaya aktarılmamış e-posta veya telefon ihbarları (Kritik ve Yüksek ilk yanıt süresinde, Normal ve Planlı 24 saatte aktarılır)</div>
      {ih.map((x, n) => <div className="dugmeler" key={n}><input aria-label="İhbar Özeti" value={x.ozet} onChange={(e) => setIh(ih.map((z, m) => m === n ? { ...z, ozet: e.target.value } : z))} />
        <select aria-label="Öncelik" value={x.oncelik} onChange={(e) => setIh(ih.map((z, m) => m === n ? { ...z, oncelik: e.target.value } : z))}><option value="">Öncelik</option>{['Kritik', 'Yüksek', 'Normal', 'Planlı'].map((p) => <option key={p}>{p}</option>)}</select>
        <select aria-label="Kanal" value={x.kanal} onChange={(e) => setIh(ih.map((z, m) => m === n ? { ...z, kanal: e.target.value } : z))}><option value="">Kanal</option><option>E-posta</option><option>Telefon</option></select>
        <button className="btn2 kucuk hayir cerceve" onClick={() => setIh(ih.filter((_, m) => m !== n))}>Çıkar</button></div>)}
      <div className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => setIh([...ih, { ozet: '', oncelik: '', kanal: '' }])}>İhbar Ekle</button></div>
      <EksikSatiri eylem="Nöbet devredilemez" eksik={[!f.devralan && 'Devralan', s.length < v.liste.length && 'Tüm Devir Maddelerinin İşaretlenmesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 devret birincil" disabled={!f.devralan || s.length < v.liste.length} onClick={() => void yap(() => istek('/nobet/devir', { devralan: f.devralan, liste: s, acikOlaylar: f.acikOlaylar || undefined, ihbarlar: ih, cihazlar: cz }).then(() => { setF({ devralan: '', acikOlaylar: '' }); setS([]); setIh([]); setCz([]); return { uyari: 'Devir kaydedildi; devralanın onayı bekleniyor.' }; }))}>Nöbeti Devret</button>
    </div></>;
}

/** YG-920, YG-2456, KLN-3: fiş tarihinden kalan giriş günü; son teslim (ayın 1'i/15'i 12:00), onay (5'i/19'u) ve ödeme (7'si/21'i) günleri. Son teslim, onay ve ödeme günü
 *  pazar veya resmî tatilde ilk iş gününe kayar; hesap sunucudadır (resmî tatil takvimi). */
function MasrafTakvimi({ tarih }: { tarih: string }) {
  const [t, setT] = useState<{ kalanGun: number; sonTeslim: string; onay: string; odeme: string; teslimKaydirildi: boolean; onayKaydirildi: boolean; odemeKaydirildi: boolean } | null>(null);
  useEffect(() => { setT(null); if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) return; void istek<NonNullable<typeof t>>(`/masraf/takvim?fisTarihi=${tarih}`).then(setT).catch(() => setT(null)); }, [tarih]);
  if (!t) return null;
  const kayma = t.teslimKaydirildi || t.onayKaydirildi || t.odemeKaydirildi;
  return <div className="not" data-t="masraf-takvim">Kalan giriş günü: {t.kalanGun} · Son teslim: {gunBicim(t.sonTeslim)} 12:00 · Onay: {gunBicim(t.onay)} · Ödeme: {gunBicim(t.odeme)}{kayma ? ' · Pazar veya resmî tatile denk gelen gün sonraki iş gününe kaydırıldı.' : ''}</div>;
}

/** YG-244: günlük nöbet takvimi (yürürlükteki çizelge). */
function NobetTakvimi() {
  const bugun = new Date(Date.now() + 3 * 3_600_000).toISOString();
  const [donem, setDonem] = useState(bugun.slice(0, 7)); const [l, setL] = useState<{ gun: string; katman: string; brans: string | null; ad_soyad: string; baslangic: string; bitis: string }[]>([]); const [h, setH] = useState('');
  useEffect(() => { if (!/^\d{4}-\d{2}$/.test(donem)) return; setH(''); void istek<typeof l>(`/nobet/takvim?donem=${donem}`).then(setL).catch((e) => { setL([]); setH((e as Error).message); }); }, [donem]);
  const gunler = [...new Set(l.map((x) => x.gun))];
  return <details><summary>Nöbet Takvimi</summary><Talimat b="Nöbet Takvimi" />
    <label htmlFor="ntk-d">Dönem (YYYY-AA)</label><input id="ntk-d" value={donem} onChange={(e) => setDonem(e.target.value)} /><SonucSatiri hata={h} />
    {gunler.length === 0 ? <Bos m="Bu dönem için yürürlükte çizelge bulunmamaktadır." adim="Nöbet çizelgesi onaylandığında bu dönemin takvimi burada görünür." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Gün</th><th>Nöbetçiler</th></tr></thead><tbody>{gunler.map((g) => <tr key={g} className={g === bugun.slice(0, 10) ? 'secili' : undefined}><td data-ad="Gün">{g.split('-').reverse().join('.')}</td><td data-ad="Nöbetçiler">{l.filter((x) => x.gun === g).map((x, i) => <div key={i}>{x.katman}{x.brans ? ` (${x.brans})` : ''}: {x.ad_soyad} · {x.baslangic}–{x.bitis}</div>)}</td></tr>)}</tbody></STablo></div>}
  </details>;
}

/** YG-278: sistem kesintisinde kullanılacak numaralı alternatif kayıt formları. */
function AlternatifFormBlogu() {
  const [adet, setAdet] = useState('10'); const [b, setB] = useState<{ kimlik: string; ilk: string; son: string } | null>(null); const [h, setH] = useState('');
  return <><Bolum b="Alternatif Kayıt Formu" /><div className="ozet">
    <label htmlFor="af-a">Form Adedi</label><input id="af-a" type="number" min={1} max={50} value={adet} onChange={(e) => setAdet(e.target.value)} />
    <button className="btn2 kucuk" onClick={() => { setH(''); void istek<{ kimlik: string; ilk: string; son: string }>('/alternatif-form/blok', { adet: Number(adet) }).then(setB).catch((x) => setH(x.message)); }}>Numara Bloğu Al</button>
    {b && <div className="not">{b.ilk} – {b.son} · <a href={`/api/alternatif-form/blok/${b.kimlik}/pdf`} target="_blank" rel="noreferrer">Formları Yazdır</a></div>}
    <SonucSatiri hata={h} />
  </div></>;
}

/** CEO 11.12.2026: Nöbet ve Acil ayrı menü sayfaları; nöbetçiler kutusu ikisinde de görünür (acil çağrıyı açan kimi arayacağını görür). */
/** GMYB-T13 (CEO 21.12.2026): ramakKala verilirse (LGM personeli) Ramak Kala Bildir formu acil çağrının altında yer alır; üst çubuktaki bağlantı bu bölümü açar. */
export function NobetAcil({ dosyaAc, izinli, cizelge, kisim = 'hepsi', ramakKala = false }: { dosyaAc: (id: string) => void; izinli: boolean; cizelge: boolean; kisim?: 'nobet' | 'acil' | 'hepsi'; ramakKala?: boolean }) {
  // EKS-1 (CEO 19.12.2026): Nöbet ve Acil tek sayfa. Sıra: nöbetçiler, acil çağrı, nöbet çağrıları ve devri, takvim ve çizelge hazırlığı.
  const nb = kisim !== 'acil'; const ac = kisim !== 'nobet';
  // EKSD-36 (CEO 22.12.2026): nöbet rotasında olmayan rol yalnız nöbetçi listesini ve Ramak Kala Bildir'i görür (çizelge hazırlayan çizelgeyi de); bölümler kapalı başlar.
  const oturum = useContext(OturumBaglami); const roller = oturum?.roller ?? [];
  const rotada = !oturum || roller.some((r) => NOBET_ROTA_ROLLERI.includes(r));
  const [n, setN] = useState<{ mesaiIcinde: boolean; dosyaSorumlusu: string | null; teknikUzman: string | null; branslar?: string[] } | null>(null);
  const { yap, Mesaj } = useYap(() => istek<NonNullable<typeof n>>('/nobet/simdi').then(setN));
  useEffect(() => { void istek<NonNullable<typeof n>>('/nobet/simdi').then(setN).catch(() => {}); }, []);
  const [f, setF] = useState({ telefon: '', yatAdi: '', konum: '', olay: '', olayTuru: ACIL_TURLER[1]!, musteriTuru: 'Bireysel Müşteri', musteriAciklama: '', sigortaci: '', brans: '' }); const [h112, setH112] = useState(false);
  return (
    <>
      <h1>{kisim === 'acil' ? 'Acil' : kisim === 'nobet' ? 'Nöbet' : 'Nöbet ve Acil'}</h1><Mesaj />
      {n && <div className="ozet nobetci-kutu">{/* CEO 11.12.2026: mesai rozeti, sırayla renkli nöbetçi satırları; atanmamış gri */}
        <div className="nk-ust"><span className={`rozet ${n.mesaiIcinde ? 'yesil' : 'lac'}`}>{n.mesaiIcinde ? 'Mesai İçi' : 'Mesai Dışı'}</span><b>Nöbetçiler</b></div>
        <div className="nk-liste">{/* NBT-1 (CEO 24.12.2026): nöbette yalnız iki nöbetçi rolü */}{([['Nöbetçi Dosya Sorumlusu', n.dosyaSorumlusu], ['Nöbetçi Teknik Uzman', n.teknikUzman]] as const).map(([et, ad]) => <div key={et} className="nk-satir"><span className="nk-et">{et}</span><span className={ad ? 'nk-ad' : 'nk-ad nk-yok'}>{ad ?? 'Atanmamış'}</span></div>)}</div></div>}
      {ac && (!izinli || !rotada) && <Aciklama>Acil çağrıyı nöbetçi açar; yukarıdaki nöbetçiye ulaşınız.</Aciklama>}
      {ac && izinli && rotada && <KonuKatla b="Acil Çağrı Aç" n={0}>
        <div className="ozet">
          <DurumSatiri tur="dikkat" bas={"Can tehlikesi yoksa da kaptana 112'yi hatırlatınız"}>Kaptan yoksa 112'yi nöbetçi arar.</DurumSatiri>
          <label className="kutu"><input type="checkbox" checked={h112} onChange={(e) => setH112(e.target.checked)} /><span>112 Hatırlatıldı</span></label>
          <SonGelenAramalar sec={(numara) => setF({ ...f, telefon: numara })} />
          {/* CEO 14.12.2026: kısa alanlar yan yana; olay özeti çok satırlı; MT-3: müşteri türünde Diğer + açıklama */}
          <div className="yan"><label htmlFor="ac-t">Arayan Numara</label><input id="ac-t" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} />
            <label htmlFor="ac-y">Yat Adı</label><input id="ac-y" value={f.yatAdi} onChange={(e) => setF({ ...f, yatAdi: e.target.value })} />
            <label htmlFor="ac-k">Konum</label><input id="ac-k" value={f.konum} onChange={(e) => setF({ ...f, konum: e.target.value })} /></div>
          <div className="yan"><label htmlFor="ac-u">Olay Türü</label><select id="ac-u" value={f.olayTuru} onChange={(e) => setF({ ...f, olayTuru: e.target.value })}>{ACIL_TURLER.map((x) => <option key={x}>{x}</option>)}</select>
            <label htmlFor="ac-b">Gereken Branş</label><select id="ac-b" value={f.brans} onChange={(e) => setF({ ...f, brans: e.target.value })}><option value="">Belirsiz</option>{(n?.branslar ?? []).map((x) => <option key={x}>{x}</option>)}</select>{/* YG-241 */}
            <label htmlFor="ac-m">Müşteri Türü</label><select id="ac-m" value={f.musteriTuru} onChange={(e) => setF({ ...f, musteriTuru: e.target.value })}>{['Bireysel Müşteri', 'Kurumsal Müşteri', 'Sigorta Şirketi', 'Diğer'].map((x) => <option key={x} value={x}>{x === 'Diğer' ? 'Diğer / Bilinmiyor' : x}</option>)}</select></div>
          <Aciklama>Branş seçilirse o branşın nöbetçi Teknik Uzmanı çağrılır.</Aciklama>
          {f.musteriTuru === 'Diğer' && <><label htmlFor="ac-ma">Müşteri Açıklaması</label><input required id="ac-ma" placeholder="Arayanın kim olduğunu ve yatla ilişkisini yazınız" value={f.musteriAciklama} onChange={(e) => setF({ ...f, musteriAciklama: e.target.value })} />
            <Aciklama>Dosya müşteri türü belirlenmeden açılır; Dosya Sorumlusu türü belirleyene kadar fiyat teklifi hazırlanamaz.</Aciklama></>}
          {f.musteriTuru === 'Sigorta Şirketi' && <><label htmlFor="ac-s">Sigorta Şirketi</label><input id="ac-s" value={f.sigortaci} onChange={(e) => setF({ ...f, sigortaci: e.target.value })} /></>}
          <label htmlFor="ac-o">Olay Özeti</label><textarea className="metin-alani" id="ac-o" value={f.olay} onChange={(e) => setF({ ...f, olay: e.target.value })} />
          <button className="btn" onClick={() => void yap(() => istek<{ kimlik: string }>('/acil/cagri', { ...f, hatirlatma112: h112 }).then((r) => dosyaAc(r.kimlik)))}>Acil Çağrı Aç</button>
        </div></KonuKatla>}
      {ac && ramakKala && <KonuKatla b="Ramak Kala Bildir" n={0}><RamakKalaFormu /></KonuKatla>}
      {nb && rotada && <><KonuKatla b="Nöbet Çağrıları" n={0}><NobetCagrilari /></KonuKatla>
      <KonuKatla b="Nöbet Devri" n={0}><NobetDevri /></KonuKatla></>}
      {nb && (rotada || cizelge) && <NobetTakvimi />}
      {nb && cizelge && <KonuKatla b="Nöbet Çizelgesi" n={0}><NobetCizelge /></KonuKatla>}
      {nb && roller.includes('Teknik Müdür') && <KonuKatla b="Nöbet Çizelgesi · Teknik Taraf" n={0}><NobetTeknikTaraf /></KonuKatla>}{/* EKSD-43: teknik taraf yalnız Teknik Müdürde yüklenir */}
      {nb && izinli && rotada && <KonuKatla b="Alternatif Kayıt Formu" n={0}><AlternatifFormBlogu /></KonuKatla>}
    </>
  );
}

/** YG-948, YG-920: İdari Talebim: izin ve masraf. Metin sağlık veya tanı bilgisi içermez (YG-952). */
/** YG-845, YG-918: tedarikçi faturaları vade sırasıyla; ödeme yalnız üçlü eşleşmeden sonra kaydedilir. */
/** YG-872: faiz oranı dayanağıyla elle girilir. */
function FaizOranlari({ yap }: { yap: (f: () => Promise<unknown>, x?: string) => Promise<void> }) {
  const [f, setF] = useState({ tur: 'Kanuni Faiz', oran: '', yururluk: '', dayanak: '' });
  return (<>
    <div className="yan"><label htmlFor="fo-t">Faiz Türü</label><select id="fo-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option>Kanuni Faiz</option><option>Ticari Temerrüt Faizi</option></select>
    <label htmlFor="fo-o">Yıllık Oran (%)</label><input required id="fo-o" inputMode="decimal" value={f.oran} onChange={(e) => setF({ ...f, oran: e.target.value })} />
    <label htmlFor="fo-y">Oran Yürürlüğü</label><input required id="fo-y" type="date" value={f.yururluk} onChange={(e) => setF({ ...f, yururluk: e.target.value })} /></div>
    <label htmlFor="fo-d">Oran Dayanağı</label><input required id="fo-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} />
    <EksikSatiri eylem="Faiz oranı kaydedilemez" eksik={[!f.oran && 'Yıllık Oran (%)', !f.yururluk && 'Oran Yürürlüğü', !f.dayanak.trim() && 'Oran Dayanağı'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!f.oran || !f.yururluk || !f.dayanak.trim()} onClick={() => void yap(() => istek('/faiz-orani', { ...f, oran: sayiOku(f.oran, false) }), 'Faiz oranı kaydedildi.')}>Faiz Oranını Kaydet</button>
  </>);
}

/** YG-909 kredi; YG-872 faiz; YG-887 itiraz; YG-916 üçüncü kişi; YG-820 hukuk kararı; YG-107 uyuşmazlık. */
/** YG-847, YG-848: kurtarma sağlayıcısının LGM'ye faturası, ödeme ve mahsup; yalnız LGM görür (firma ve müşteri kullanıcısına uç 404 döner). */
function KurtarmaMali({ dosya, ticari, yap }: { dosya: string; ticari: boolean; yap: (f: () => Promise<unknown>, x?: string) => Promise<void> }) {
  type V = { lgmFiyat: number; faturalar: { kimlik: string; fatura_no: string; fatura_tarihi: string; tutar: number; durum: string; saglayici: string; odeme_referansi: string | null; odemeGirer?: boolean }[]; saglayiciyaOdenen: number; mahsupSonrasi: number };
  const [v, setV] = useState<V | null>(null); const [ops, setOps] = useState<{ kimlik: string; hizmet_turu: string; ticari_unvan: string }[]>([]);
  const [f, setF] = useState({ op: '', faturaNo: '', tarih: '', tutar: '' }); const [od, setOd] = useState({ referans: '', tarih: '' });
  const yukle = () => Promise.all([istek<V>(`/dosya/${dosya}/kurtarma-mali`).then(setV), istek<typeof ops>(`/dosya/${dosya}/kurtarma`).then(setOps)]).catch(() => {});
  useEffect(() => { void yukle(); }, [dosya]);
  const y2 = (g: () => Promise<unknown>, m: string) => yap(() => g().then(yukle), m);
  useDigerIslemVerisi(Boolean(v && ops.length)); // ÖDF-Ö1
  if (!v || !ops.length) return null;
  return <>
    <Bolum b="Kurtarma Sağlayıcı Ödemesi" />
    <div>LGM Kurtarma Fiyatı: {eur(String(v.lgmFiyat))} · Sağlayıcıya Ödenen: {eur(String(v.saglayiciyaOdenen))} · Mahsup Sonrası: {eur(String(v.mahsupSonrasi))}</div>
    {v.faturalar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sağlayıcı</th><th className="sut-dar">Fatura No</th><th className="sut-dar">Fatura Tarihi</th><th className="tutar">Tutar</th><th className="sut-dar">Durum</th><th className="sut-dar">Ödeme Referansı</th><th>İşlem</th></tr></thead><tbody>{v.faturalar.map((x) => <tr key={x.kimlik}><td data-ad="Sağlayıcı"><b>{x.saglayici}</b></td><td data-ad="Fatura No" className="sut-dar">{x.fatura_no}</td><td data-ad="Fatura Tarihi" className="sut-dar">{tarih(x.fatura_tarihi)}</td><td data-ad="Tutar" className="tutar">{eur(String(x.tutar))}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Ödeme Referansı" className="sut-dar">{x.odeme_referansi || '—'}</td>
      <td data-ad="İşlem">{x.durum === 'Kontrolde' && x.odemeGirer ? <><input required aria-label="Banka Referansı" placeholder="Banka Referansı" value={od.referans} onChange={(e) => setOd({ ...od, referans: e.target.value })} /><input required aria-label="Ödeme Tarihi" type="date" value={od.tarih} onChange={(e) => setOd({ ...od, tarih: e.target.value })} /><button className="btn2 kucuk evet" disabled={!od.referans.trim() || !od.tarih} onClick={() => void y2(() => istek(`/kurtarma-saglayici-faturasi/${x.kimlik}/odendi`, od), 'Ödeme ve mahsup kaydedildi.')}>Ödendi</button></> : '—'}</td></tr>)}</tbody></STablo></div>}
    {ticari && <>
      <div className="yan"><label htmlFor="km-o">Operasyon</label><select required id="km-o" value={f.op} onChange={(e) => setF({ ...f, op: e.target.value })}><option value="">Seçiniz</option>{ops.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.hizmet_turu} · {x.ticari_unvan}</option>)}</select>
      <label htmlFor="km-n">Sağlayıcı Fatura No</label><input required id="km-n" value={f.faturaNo} onChange={(e) => setF({ ...f, faturaNo: e.target.value })} /></div>
      <div className="iki-tarih"><div><label htmlFor="km-t">Fatura Tarihi</label><input required id="km-t" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} /></div><div><label htmlFor="km-u">Tutar (EUR)</label><input required id="km-u" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /></div></div>
      <EksikSatiri eylem="Sağlayıcı faturası kaydedilemez" eksik={[!f.op && 'Operasyon', !f.faturaNo.trim() && 'Sağlayıcı Fatura No', !f.tarih && 'Fatura Tarihi', !f.tutar && 'Tutar (EUR)'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!f.op || !f.faturaNo.trim() || !f.tarih || !f.tutar} onClick={() => void y2(() => istek(`/kurtarma/${f.op}/saglayici-faturasi`, { faturaNo: f.faturaNo, tarih: f.tarih, tutar: sayiOku(f.tutar) }), 'Sağlayıcı faturası kaydedildi.')}>Sağlayıcı Faturasını Kaydet</button>
    </>}
  </>;
}

/** YG-851: ödemeyi üstlenen tarafın yazılı taahhüdü; kısmi ödeme ve kalan yükümlülük ayrı izlenir. Sigorta şirketi yalnız yazılı taahhüdüyle yükümlü olur. */
function OdemeTaahhutleri({ dosya, ticari, faturalar, yap }: { dosya: string; ticari: boolean; faturalar: { kimlik: string; fatura_no: string | null }[]; yap: (f: () => Promise<unknown>, x?: string) => Promise<void> }) {
  type Y = { taahhutler: { kimlik: string; ustlenen_turu: string; ustlenen_adi: string; tutar: number; vade: string | null; dayanak: string; durum: string; odenen: number; kalan: number }[]; kalanYukumluluk: number };
  const [v, setV] = useState<Y | null>(null); const [f, setF] = useState({ ustlenenTuru: 'Yat Sahibi', ustlenen: '', tutar: '', vade: '', dayanak: '' }); const [t, setT] = useState({ taahhut: '', fatura: '', tutar: '', tarih: '' });
  const yukle = () => istek<Y>(`/dosya/${dosya}/odeme-yukumlulugu`).then(setV).catch(() => {});
  useEffect(() => { void yukle(); }, [dosya]);
  const sayi = (x: string) => sayiOku(x); const y2 = (g: () => Promise<unknown>, m: string) => yap(() => g().then(yukle), m);
  useDigerIslemVerisi(Boolean(v?.taahhutler.length)); // ÖDF-Ö1
  if (!v || (!ticari && !v.taahhutler.length)) return null;
  return <>
    <Bolum b="Ödeme Taahhütleri" />
    {v.taahhutler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Üstlenen Türü</th><th>Üstlenen</th><th className="tutar">Taahhüt</th><th className="tutar">Ödenen</th><th className="tutar">Kalan</th><th className="sut-dar">Durum</th><th className="sut-dar">Vade</th><th>Dayanak</th></tr></thead><tbody>{v.taahhutler.map((x) => <tr key={x.kimlik}><td data-ad="Üstlenen Türü" className="sut-dar"><b>{x.ustlenen_turu}</b></td><td data-ad="Üstlenen">{x.ustlenen_adi}</td><td data-ad="Taahhüt" className="tutar">{eur(String(x.tutar))}</td><td data-ad="Ödenen" className="tutar">{eur(String(x.odenen))}</td><td data-ad="Kalan" className="tutar">{eur(String(x.kalan))}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Vade" className="sut-dar">{x.vade ? tarih(x.vade) : '—'}</td><td data-ad="Dayanak">{x.dayanak}</td></tr>)}</tbody></STablo></div>}
    {v.taahhutler.length > 0 && <div><b>Kalan Yükümlülük: {eur(String(v.kalanYukumluluk))}</b></div>}
    {ticari && <>
      <div className="yan"><label htmlFor="ot-u">Ödemeyi Üstlenen</label><select id="ot-u" value={f.ustlenenTuru} onChange={(e) => setF({ ...f, ustlenenTuru: e.target.value })}>{['Yat Sahibi', 'Kurumsal Müşteri', 'Sigorta Şirketi', 'Üçüncü Kişi'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="ot-a">Üstlenenin Adı</label><input required id="ot-a" value={f.ustlenen} onChange={(e) => setF({ ...f, ustlenen: e.target.value })} />
      <label htmlFor="ot-t">Taahhüt Tutarı (EUR)</label><input id="ot-t" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /></div>
      <div className="yan"><label htmlFor="ot-v">Vade</label><input id="ot-v" type="date" value={f.vade} onChange={(e) => setF({ ...f, vade: e.target.value })} />
      <label htmlFor="ot-d">Yazılı Dayanak</label><input required id="ot-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} /></div>
      <button className="btn2 kucuk" disabled={!f.ustlenen.trim() || !f.dayanak.trim() || !(sayi(f.tutar) > 0)} onClick={() => void y2(() => istek(`/dosya/${dosya}/odeme-taahhudu`, { ...f, tutar: sayi(f.tutar), vade: f.vade || undefined }), 'Ödeme taahhüdü kaydedildi.')}>Taahhüdü Kaydet</button>
      {v.taahhutler.some((x) => x.kalan > 0) && faturalar.length > 0 && <>
        <div className="yan"><label htmlFor="ot-s">Tahsilatın Bağlanacağı Taahhüt</label><select required id="ot-s" value={t.taahhut} onChange={(e) => setT({ ...t, taahhut: e.target.value })}><option value="">Seçiniz</option>{v.taahhutler.filter((x) => x.kalan > 0).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ustlenen_adi} · Kalan {eur(String(x.kalan))}</option>)}</select>
        <label htmlFor="ot-f">Fatura</label><select required id="ot-f" value={t.fatura} onChange={(e) => setT({ ...t, fatura: e.target.value })}><option value="">Seçiniz</option>{faturalar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.fatura_no}</option>)}</select></div>
        <div className="iki-tarih"><div><label htmlFor="ot-ht">Tutar (EUR)</label><input id="ot-ht" inputMode="decimal" value={t.tutar} onChange={(e) => setT({ ...t, tutar: e.target.value })} /></div><div><label htmlFor="ot-hd">Tarih</label><input required id="ot-hd" type="date" value={t.tarih} onChange={(e) => setT({ ...t, tarih: e.target.value })} /></div></div>
        <button className="btn2 kucuk" disabled={!t.taahhut || !t.fatura || !t.tarih || !(sayi(t.tutar) > 0)} onClick={() => void y2(() => istek('/tahsilat', { fatura: t.fatura, taahhut: t.taahhut, tutar: sayi(t.tutar), tarih: t.tarih, kanal: 'Havale' }), 'Tahsilat taahhüde bağlandı.')}>Taahhüt Tahsilatı</button>
      </>}
    </>}
  </>;
}

/**
 * ÖDF-Ö1 (CEO 02.01.2027, karar 127): Ödeme ve Fatura bölümünün seyrek alanları tek kapalı "Diğer İşlemler" bölümünde toplanır. Bölüm, içinde kayıt ya da uyarı
 * (itiraz, düzeltme, gecikme, kredi uyarısı, ayrı kalem; kendi verisini yükleyen ödeme taahhüdü ve kurtarma sağlayıcı ödemesi) varsa açık gelir; kullanıcı kapatırsa kapalı kalır.
 */
const DigerIslemVerisi = createContext<(() => void) | null>(null);
function DigerIslemler({ veri, children }: { veri: boolean; children: ReactNode }) {
  const [acik, setAcik] = useState(veri); const oto = useRef(veri);
  const ac = useRef(() => { if (!oto.current) { oto.current = true; setAcik(true); } }).current;
  useEffect(() => { if (veri) ac(); }, [veri, ac]);
  return <details className="katla diger-islemler" open={acik} onToggle={(e) => setAcik(e.currentTarget.open)}><summary>Diğer İşlemler</summary><Talimat b="Diğer İşlemler (Ödeme ve Fatura)" />
    <DigerIslemVerisi.Provider value={ac}>{children}</DigerIslemVerisi.Provider></details>;
}
/** ÖDF-Ö1: kendi verisini yükleyen alt bölüm kaydı varsa Diğer İşlemler bölümünü açar. */
const useDigerIslemVerisi = (var_: boolean) => { const ac = useContext(DigerIslemVerisi); useEffect(() => { if (var_) ac?.(); }, [var_, ac]); };

function AlacakBolumu({ dosya, m, ticari, roller, yap }: { dosya: string; m: Mali; ticari: boolean; roller: string[]; yap: (f: () => Promise<unknown>, x?: string) => Promise<void> }) {
  const [it, setIt] = useState({ fatura: '', kalem: '', tutar: '', gerekce: '' }); const [g, setG] = useState(''); const [u, setU] = useState({ ad: '', tutar: '', gerekce: '' }); const [h, setH] = useState({ tur: 'Dava', oneri: '' }); const [uy, setUy] = useState({ merci: '', esasNo: '', savunmaSon: '' }); const [tr, setTr] = useState({ tarafNo: '' });
  const sayi = (x: string) => sayiOku(x); const faturali = m.faturalar.filter((f) => f.fatura_no);
  // YK-1: alanlar kayıt uçlarının rol denetimiyle gösterilir (tarama: Hukuk, Risk ve Uyum Direktörü; risk olayı ve hukuk kararı: HUD, TİD, MFM; uyuşmazlık: HUD).
  const HUD = roller.includes('Hukuk, Risk ve Uyum Direktörü'); const ust = HUD || roller.includes('Ticari İşler Direktörü') || roller.includes('Muhasebe ve Finans Uzmanı');
  const mfm = roller.includes('Muhasebe ve Finans Uzmanı'); const [db, setDb] = useState<Record<string, { no: string; tarih: string }>>({}); // DNT-Ö5
  return (
    <div className="soru"><span><b className="koyu">Alacak ve Hukuk</b></span>
      <div className="tam">
        {m.kredi && <div className={m.kredi.uyari ? 'uyari' : ''}>{m.kredi.uyari ? '⚠ ' : ''}Kredi Kullanımı: {eur(String(m.kredi.acik))} / {eur(String(m.kredi.limit))} (%{m.kredi.oran}){m.kredi.buyuk ? ' · Büyük Alacak' : ''}</div>}
        {m.kredi?.asim && <><label htmlFor="ab-g">Limit Aşım Gerekçesi</label><input required id="ab-g" value={g} onChange={(e) => setG(e.target.value)} /><button className="btn2 kucuk evet" disabled={!g.trim()} onClick={() => void yap(() => istek(`/dosya/${dosya}/is-acma-onayi`, { tur: 'Kredi Limiti', gerekce: g }), 'Genel Müdür Yardımcısı onayına gönderildi.')}>GMY Onayı İste</button></>}
        {m.gecikme.map((x) => <div key={x.fatura}>Gecikme: {x.gun} gün · {x.tur}{x.faiz === null ? ' · Oran tanımlı değil' : ` · %${String(x.oran).replace('.', ',')} · ${eur(String(x.faiz))}`}</div>)}
        {m.itirazlar.map((x) => <div key={x.kimlik}>İtiraz: {x.kalem} · {eur(x.tutar_eur)} · {x.durum}{x.yanit ? ` · ${x.yanit}` : ''}</div>)}
        {(m.duzeltmeler ?? []).map((z) => { const d = db[z.kimlik] ?? { no: '', tarih: '' }; return <div key={z.kimlik} className="ozet kart-sol">{/* DNT-Ö5: kabul edilen itiraz ve alacak kararı düzeltmesi */}
          <div className="ust2"><b>{z.belge_turu} · <span className="dno">{z.fatura_no}</span></b><Rozet s={durumRenk(z.durum)} c={z.durum} /></div>
          <div className="not">{z.kaynak_turu} · {eur(z.tutar_eur)}{z.bakiyeden_dusulur ? ' · açık bakiyeden düşüldü' : ' · bakiye düşülmedi, takip sürer'}{z.belge_no ? ` · Belge: ${z.belge_no} (${(z.belge_tarihi ?? '').split('-').reverse().join('.')})` : ''}</div>
          {mfm && z.durum === 'Belge Bekleniyor' && <div className="iki-tarih"><div><label htmlFor={`dz-n-${z.kimlik}`}>Belge No</label><input id={`dz-n-${z.kimlik}`} value={d.no} onChange={(e) => setDb({ ...db, [z.kimlik]: { ...d, no: e.target.value } })} /></div><div><label htmlFor={`dz-t-${z.kimlik}`}>Belge Tarihi</label><input id={`dz-t-${z.kimlik}`} type="date" value={d.tarih} onChange={(e) => setDb({ ...db, [z.kimlik]: { ...d, tarih: e.target.value } })} /></div></div>}
          {mfm && z.durum === 'Belge Bekleniyor' && <div className="dugmeler"><button className="btn2 kucuk evet" disabled={!d.no.trim() || !d.tarih} onClick={() => void yap(() => istek(`/alacak-duzeltmesi/${z.kimlik}/belge`, d), 'Düzeltme belgesi kaydedildi.')}>Belgeyi Kaydet</button></div>}
        </div>; })}
        {faturali.length > 0 && <>
          <div className="yan"><label htmlFor="ab-f">İtiraz Edilen Fatura</label><select required id="ab-f" value={it.fatura} onChange={(e) => setIt({ ...it, fatura: e.target.value })}><option value="">Seçiniz</option>{faturali.map((f) => <option key={f.kimlik} value={f.kimlik}>{f.fatura_no}</option>)}</select>
          <label htmlFor="ab-k">İtiraz Kalemi</label><input required id="ab-k" value={it.kalem} onChange={(e) => setIt({ ...it, kalem: e.target.value })} />
          <label htmlFor="ab-t">İtiraz Tutarı (EUR)</label><input id="ab-t" inputMode="decimal" value={it.tutar} onChange={(e) => setIt({ ...it, tutar: e.target.value })} /></div>
          <label htmlFor="ab-e">İtiraz Gerekçesi</label><input required id="ab-e" value={it.gerekce} onChange={(e) => setIt({ ...it, gerekce: e.target.value })} />
          <button className="btn2 kucuk ertele" disabled={!it.fatura || !it.kalem.trim() || !it.gerekce.trim()} onClick={() => void yap(() => istek(`/fatura/${it.fatura}/itiraz`, { kalem: it.kalem, tutar: sayi(it.tutar), gerekce: it.gerekce }), 'İtiraz kaydedildi; 48 saat yanıt süresi başladı.')}>İtirazı Kaydet</button>
        </>}
        {ticari && <>
          <div className="yan"><label htmlFor="ab-u">Üçüncü Kişi (Ödeyen)</label><input required id="ab-u" value={u.ad} onChange={(e) => setU({ ...u, ad: e.target.value })} />
          <label htmlFor="ab-ut">Üçüncü Kişi Tutarı (EUR)</label><input id="ab-ut" inputMode="decimal" value={u.tutar} onChange={(e) => setU({ ...u, tutar: e.target.value })} /></div>
          <label htmlFor="ab-ug">Üçüncü Kişi Gerekçesi</label><input required id="ab-ug" value={u.gerekce} onChange={(e) => setU({ ...u, gerekce: e.target.value })} />
          <button className="btn2 kucuk evet" disabled={!u.ad.trim() || !u.gerekce.trim()} onClick={() => void yap(() => istek(`/dosya/${dosya}/ucuncu-kisi-odeme`, { ad: u.ad, tutar: sayi(u.tutar), gerekce: u.gerekce }), 'Üçüncü kişi ödemesi onaya gönderildi.')}>Üçüncü Kişi Onayı İste</button>
        </>}
        <OdemeTaahhutleri dosya={dosya} ticari={ticari} faturalar={faturali} yap={yap} />
        <KurtarmaMali dosya={dosya} ticari={ticari} yap={yap} />
        {ust && <><label htmlFor="ab-tn">Müşteri (Tarama ve Risk Olayı)</label><TarafSecici id="ab-tn" deger={tr.tarafNo} sec={(d) => setTr({ ...tr, tarafNo: d })} yol="/taraf-risk-olayi/ara" />
        <div className="dugmeler">{HUD && ['Temiz', 'İnceleme', 'Ret'].map((x) => <button key={x} className="btn2 kucuk" disabled={!tr.tarafNo.trim()} onClick={() => void yap(() => istek('/taraf-tarama', { tarafNo: tr.tarafNo, sonuc: x }), 'Tarama sonucu kaydedildi.')}>Tarama: {x}</button>)}{['İflas', 'Konkordato', 'Tasfiye'].map((x) => <button key={x} className="btn hayir" disabled={!tr.tarafNo.trim()} onClick={() => void yap(() => istek('/taraf-risk-olayi', { tarafNo: tr.tarafNo, olay: x }), 'Risk olayı kaydedildi.')}>{x}</button>)}</div>
        <label htmlFor="ab-h">Hukuk Kararı Türü</label><select id="ab-h" value={h.tur} onChange={(e) => setH({ ...h, tur: e.target.value })}>{['Dava', 'İcra Takibi', 'Şüpheli Alacak', 'Alacak Silme', 'İhtiyati Haciz'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="ab-o">Hukuk Kararı Önerisi</label><input required id="ab-o" value={h.oneri} onChange={(e) => setH({ ...h, oneri: e.target.value })} />
        <EksikSatiri eylem="Öneri gönderilemez" eksik={[!h.oneri.trim() && 'Hukuk Kararı Önerisi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!h.oneri.trim()} onClick={() => void yap(() => istek(`/dosya/${dosya}/hukuk-karari`, h), 'Öneri görüşe gönderildi.')}>Hukuk Kararı Öner (Hukuk, Risk ve Uyum Direktörü)</button></>}
        {HUD && <>
        <div className="yan"><label htmlFor="ab-m">Uyuşmazlık Mercii</label><input required id="ab-m" value={uy.merci} onChange={(e) => setUy({ ...uy, merci: e.target.value })} />
        <label htmlFor="ab-n">Esas No</label><input id="ab-n" value={uy.esasNo} onChange={(e) => setUy({ ...uy, esasNo: e.target.value })} />
        <label htmlFor="ab-s">Savunma Son Günü</label><input id="ab-s" type="date" value={uy.savunmaSon} onChange={(e) => setUy({ ...uy, savunmaSon: e.target.value })} /></div>
        <button className="btn2 kucuk" disabled={!uy.merci.trim()} onClick={() => void yap(() => istek<{ kimlik: string }>(`/dosya/${dosya}/uyusmazlik`, { merci: uy.merci, esasNo: uy.esasNo, savunmaSon: uy.savunmaSon || undefined }).then((r) => istek(`/uyusmazlik/${r.kimlik}/paket`, {})), 'Uyuşmazlık kaydedildi, paket üretiliyor.')}>Uyuşmazlık Kaydı ve Paket</button></>}
      </div>
    </div>
  );
}

/** YG-879, YG-881: dayanak belgesiz kayıt yok; yalnız Muhasebe ve Finans Uzmanı. */
export function VergiKayitlari() {
  const [l, setL] = useState<{ sigortaci_adi: string; kdv_uygulamasi: string; tevkifat_pay: number | null; tevkifat_payda: number | null; yururluk: string }[] | null>(null);
  const [p, setP] = useState({ sigortaci: '', uygulama: 'Standart KDV', pay: '', payda: '', yururluk: '', belge: '' }); const [t, setT] = useState({ tarafNo: '', bitis: '', belge: '' });
  const yukle = () => istek<NonNullable<typeof l>>('/sigorta-vergi-profili').then(setL).catch(() => setL(null));
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yukle(); }, []);
  if (!l) return null;
  return (
    <Blok baslik="KDV ve Vergi Profili"><Mesaj />
      {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sigorta Şirketi</th><th>KDV Uygulaması</th><th className="sut-dar">Tevkifat Oranı</th><th className="sut-dar">Yürürlük</th></tr></thead><tbody>{l.map((x) => <tr key={x.sigortaci_adi + x.yururluk}><td data-ad="Sigorta Şirketi"><b>{x.sigortaci_adi}</b></td><td data-ad="KDV Uygulaması">{x.kdv_uygulamasi}</td><td data-ad="Tevkifat Oranı" className="sut-dar">{x.tevkifat_pay ? `${x.tevkifat_pay}/${x.tevkifat_payda}` : '—'}</td><td data-ad="Yürürlük" className="sut-dar">{x.yururluk.split('-').reverse().join('.')}</td></tr>)}</tbody></STablo></div>}
      <div className="yan"><label htmlFor="vp-s">Sigorta Şirketi</label><input id="vp-s" value={p.sigortaci} onChange={(e) => setP({ ...p, sigortaci: e.target.value })} />
      <label htmlFor="vp-u">KDV Uygulaması</label><select id="vp-u" value={p.uygulama} onChange={(e) => setP({ ...p, uygulama: e.target.value })}><option>Standart KDV</option><option>KDV tevkifatlı</option></select></div>
      {p.uygulama === 'KDV tevkifatlı' && <div className="iki-tarih"><div><label htmlFor="vp-p">Tevkifat Payı</label><input id="vp-p" inputMode="numeric" value={p.pay} onChange={(e) => setP({ ...p, pay: e.target.value })} /></div><div><label htmlFor="vp-d">Tevkifat Paydası</label><input id="vp-d" inputMode="numeric" value={p.payda} onChange={(e) => setP({ ...p, payda: e.target.value })} /></div></div>}
      <label htmlFor="vp-y">Yürürlük Tarihi</label><input required id="vp-y" type="date" value={p.yururluk} onChange={(e) => setP({ ...p, yururluk: e.target.value })} />
      {p.sigortaci.trim() && <BelgeSec ad="Vergi Profili Dayanağı" bagTuru="Vergi Dayanağı" bagKimligi={p.sigortaci.trim()} deger={p.belge} sec={(x) => setP({ ...p, belge: x })} />}
      <EksikSatiri eylem="Profil kaydedilemez" eksik={[!p.belge && 'Vergi Profili Dayanağı', !p.yururluk && 'Yürürlük Tarihi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!p.belge || !p.yururluk} onClick={() => void yap(() => istek('/sigorta-vergi-profili', { sigortaci: p.sigortaci, uygulama: p.uygulama, pay: Number(p.pay) || undefined, payda: Number(p.payda) || undefined, yururluk: p.yururluk, belge: p.belge }).then(() => { setP({ sigortaci: '', uygulama: 'Standart KDV', pay: '', payda: '', yururluk: '', belge: '' }); return { uyari: 'Vergi profili kaydedildi.' }; }))}>Profili Kaydet</button>
      <div className="yan"><label htmlFor="ki-t">Müşteri (KDV İstisna Yazısı)</label><TarafSecici id="ki-t" deger={t.tarafNo} sec={(d) => setT({ ...t, tarafNo: d })} yol="/taraf-kdv-istisna/ara" />
      <label htmlFor="ki-b">Geçerlilik Bitişi</label><input required id="ki-b" type="date" value={t.bitis} onChange={(e) => setT({ ...t, bitis: e.target.value })} /></div>
      {t.tarafNo.trim() && <BelgeSec ad="KDV İstisna Yazısı" bagTuru="Vergi Dayanağı" bagKimligi={t.tarafNo.trim()} deger={t.belge} sec={(x) => setT({ ...t, belge: x })} />}
      <FaizOranlari yap={yap} />
      <button className="btn2 ertele" disabled={!t.belge || !t.bitis} onClick={() => void yap(() => istek('/taraf-kdv-istisna', t).then(() => { setT({ tarafNo: '', bitis: '', belge: '' }); return { uyari: 'İstisna yazısı kaydedildi.' }; }))}>İstisna Yazısını Kaydet</button>
    </Blok>
  );
}

/** YG-864, YG-865 keşif bedeli; YG-894 sigorta kararına bağlı ayrı kalemler. */
function KesifVeAyriKalem({ dosya, ticari, ds, kalemler, sigortali, yap }: { dosya: string; ticari: boolean; ds: boolean; sigortali: boolean; kalemler: { kimlik: string; tur: string; aciklama: string; tutar_eur: string; durum: string }[]; yap: (f: () => Promise<unknown>, m?: string) => Promise<void> }) {
  const [t, setT] = useState(''); const [son, setSon] = useState(''); const [f, setF] = useState({ tur: 'Acil Tedbir', aciklama: '', tutar: '' }); const sayi = (x: string) => sayiOku(x);
  return (
    <div className="soru"><span><b className="koyu">Keşif Bedeli ve Ayrı Kalemler</b></span>
      <div className="tam">
        {(ticari || ds) && <><label htmlFor="ka-s">Son Ödeme Tarihi</label><input required id="ka-s" type="date" value={son} onChange={(e) => setSon(e.target.value)} /></>}
        {ticari && <><label htmlFor="ka-t">{sigortali ? 'Keşif Bedeli (EUR; Keşif Bedeli Mutabakatı Varsa Boş Bırakınız)' : 'Bölge Dışı Ulaşım ve Konaklama (EUR)'}</label><input id="ka-t" inputMode="decimal" value={t} onChange={(e) => setT(e.target.value)} />
          {sigortali ? <button className="btn2 kucuk" onClick={() => void yap(() => istek(`/dosya/${dosya}/kesif-faturasi`, { tutar: sayi(t) > 0 ? sayi(t) : undefined }), 'Keşif bedeli proforması onaya gönderildi.')}>Keşif Bedeli Proforması</button>
            : <><EksikSatiri eylem="Keşif ücreti talebi gönderilemez" eksik={[!son && 'Son Ödeme Tarihi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!son} onClick={() => void yap(() => istek(`/dosya/${dosya}/kesif-ucreti`, { sonTarih: son, bolgeDisi: t ? sayi(t) : undefined }), 'Keşif Ücreti talebi onaya gönderildi.')}>Keşif Ücreti Talebi</button></>}</>}
        {!sigortali && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/dosya/${dosya}/kesif-teklifi`, { bolgeDisi: t ? sayi(t) : undefined }), 'Keşif Teklifi yat sahibinin onayına gönderildi.')}>Keşif Teklifini Gönder</button>}{/* YG-211 */}
        {sigortali && <>
          <label htmlFor="ka-k">Ayrı Kalem Türü</label><select id="ka-k" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Acil Tedbir', 'Keşif Söküm-Montaj', 'Bekleme ve Muhafaza'].map((x) => <option key={x}>{x}</option>)}</select>
          <label htmlFor="ka-a">Kalem Açıklaması</label><input required id="ka-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
          <label htmlFor="ka-u">Kalem Tutarı (EUR)</label><input id="ka-u" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} />
          <button className="btn2 kucuk" disabled={!f.aciklama.trim() || !(sayi(f.tutar) > 0)} onClick={() => void yap(() => istek(`/dosya/${dosya}/ayri-kalem`, { tur: f.tur, aciklama: f.aciklama, tutar: sayi(f.tutar) }), 'Kalem kaydedildi.')}>Kalemi Kaydet</button>
          {kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th>Açıklama</th><th className="tutar">Tutar</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead><tbody>{kalemler.map((k) => <tr key={k.kimlik}><td data-ad="Tür" className="sut-dar"><b>{k.tur}</b></td><td data-ad="Açıklama">{k.aciklama}</td><td data-ad="Tutar" className="tutar">{eur(k.tutar_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(k.durum)}`}>{k.durum}</em>{onaydaMi(k.durum) && <OnayBekleyen kimlik={k.kimlik} />}</td><td data-ad="İşlem">{k.durum === 'Sigorta Kararı Bekleniyor' && ds ? <span className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/ayri-kalem/${k.kimlik}/karar`, { karar: 'Sigorta Öder' }))}>Sigorta Öder</button><button className="btn hayir" disabled={!son} onClick={() => void yap(() => istek(`/ayri-kalem/${k.kimlik}/karar`, { karar: 'Sigorta Ödemez', sonTarih: son }))}>Sigorta Ödemez</button></span> : '—'}</td></tr>)}</tbody></STablo></div>}
        </>}
      </div>
    </div>
  );
}

/** V-186: itirazlı mahsup durur; Ticari İşler Direktörü karar verir. */
export function MahsupItirazlari() {
  const { yap, Mesaj } = useYap(() => undefined);
  const [l, setL] = useState<{ kimlik: string; tur: string; tutar_eur: string; aciklama: string; firma_itiraz: string; ticari_unvan: string; dosya_no: string; yat_adi?: string | null }[]>([]); const [g, setG] = useState<Record<string, string>>({});
  const yk = () => istek<typeof l>('/mahsup-itirazlar').then(setL);
  useEffect(() => { void yk().catch(() => {}); }, []);
  if (!l.length) return null;
  const k = (id: string, karar: string) => void yap(() => istek(`/mahsup/${id}/itiraz-karar`, { karar, gerekce: g[id] }).then(yk), 'İtiraz kararı kaydedildi.');
  return <div className="soru"><span><b className="koyu">Mahsup İtirazları</b></span><Mesaj />{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Firma</th><th className="sut-dar">Tür</th><th className="tutar">Tutar</th><th>İtiraz</th><th>Karar</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Firma">{x.ticari_unvan}</td><td data-ad="Tür" className="sut-dar">{x.tur}</td><td data-ad="Tutar" className="tutar">{eur(x.tutar_eur)}</td><td data-ad="İtiraz">{x.firma_itiraz}</td><td data-ad="Karar"><div className="tam"><label htmlFor={`mk-${x.kimlik}`}>Karar Gerekçesi</label><input required id={`mk-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} /><div className="dugmeler"><button className="btn2 kucuk evet" disabled={!g[x.kimlik]?.trim()} onClick={() => k(x.kimlik, 'Kabul')}>İtirazı Kabul Et</button><button className="btn hayir" disabled={!g[x.kimlik]?.trim()} onClick={() => k(x.kimlik, 'Ret')}>İtirazı Reddet</button></div></div></td></tr>)}</tbody></STablo></div>}</div>;
}

/** YG-840, YG-1418, YG-353 mahsup önerisi; YG-842 malzeme avansı. */
/**
 * IEK-1 (CEO 31.12.2026): iş emri kartı. Alan ızgarası ve karışık düğmeler yerine: başlık satırı (iş emri no kalın · firma, sağda statü rozeti),
 * altında tek satırlık özet (paket durumu · firma yanıtı · namına · mali limit), duruma özel işlemler, en altta sağa yaslı düğme satırı:
 * birincil Saha Kayıtları, ikincil İzlenebilirlik (açılır kutu değil; kartın içinde açılır), gerçek kapatma işlemi kırmızı çerçeveli ve onay sorar.
 */
/** U1-028: firma iş emrini kabul etmeden paket satırı iş emri statüsünden yazılır; paket statüsünün kendisi (YG-385, yedi sabit değer) değişmez. */
const paketEtiketi = (statu: string, paket: string) => statu === 'Taslak' ? 'Firmaya Gönderilmedi' : statu === 'Kabul Bekliyor' ? 'Firma Yanıtı Bekleniyor' : paket;
function IsEmriKarti({ e, ana, saha, iz, kapat, children }: { e: Kayitlar['isEmirleri'][number]; ana: string | null; saha: boolean; iz: boolean; kapat?: () => void; children: ReactNode }) {
  const [panel, setPanel] = useState<'' | 'saha' | 'iz'>('');
  const limit = e.mali_limit !== null && e.mali_limit !== undefined ? `Mali Limit ${eur(e.mali_limit)}${(e.limit_surumu ?? 0) > 1 ? ` (Limit Sürümü ${e.limit_surumu})` : ''}` : null;
  const ozet = [ana && `Bağlı Olduğu İş Emri: ${ana}`, e.paket_statusu && `${e.is_emri_turu === 'KN' ? 'Keşif Paketi' : 'İş Paketi'}: ${paketEtiketi(e.statu, e.paket_statusu)}`, e.firma_yaniti && `Firma Yanıtı: ${e.firma_yaniti}` /* YG-889 */, e.namina && `Namına: ${e.namina}` /* YG-323 */, limit].filter(Boolean) as string[];
  const ac = (p: 'saha' | 'iz') => setPanel(panel === p ? '' : p);
  return <div className="ie-kart">
    <div className="ie-bas"><span className="ie-kimlik"><b title={e.is_emri_no}>{isEmriAdi(e.is_emri_no) /* İŞE-1: numara ipucunda */}</b>{e.firma ? <> · {e.firma}</> : null}</span><span className="ie-statu"><em className={`rozet ${durumRenk(e.statu)}`}>{e.statu}</em>{onaydaMi(e.statu) && <OnayBekleyen kimlik={e.kimlik} />}</span></div>
    {ozet.length > 0 && <div className="ie-ozet">{ozet.join(' · ')}</div>}
    <div className="ie-islemler">{children}</div>
    {(saha || iz || kapat) && <div className="dugmeler sag ie-dugmeler">
      {saha && <button type="button" className="btn2 kucuk birincil" aria-expanded={panel === 'saha'} onClick={() => ac('saha')}>Saha Kayıtları</button>}
      {iz && <button type="button" className="btn2 kucuk birincil cerceve" aria-expanded={panel === 'iz'} onClick={() => ac('iz')}>İzlenebilirlik</button>}
      {kapat && <button type="button" className="btn2 kucuk hayir cerceve" onClick={kapat}>İş Emrini Kapat</button>}
    </div>}
    {panel === 'saha' && saha && <SahaKayitlari isEmri={e.kimlik} acik />}
    {panel === 'iz' && iz && <Izlenebilirlik isEmri={e.kimlik} panel />}
  </div>;
}

function MahsupAvans({ dosya, isEmirleri, yap }: { dosya: string; isEmirleri: { kimlik: string; is_emri_no: string; kurulus_ref: string; ticari_unvan: string }[]; yap: (f: () => Promise<unknown>, m?: string) => Promise<void> }) {
  const [e, setE] = useState(''); const [tur, setTur] = useState('Garanti Masrafı'); const [t, setT] = useState(''); const [a, setA] = useState(''); const [bl, setBl] = useState('');
  const sayi = sayiOku(t); const ie = isEmirleri.find((x) => x.kimlik === e);
  if (!isEmirleri.length) return null;
  return (
    <div className="soru"><span><b className="koyu">Mahsup ve Malzeme Avansı</b></span>
      <div className="tam">
        <div className="yan"><label htmlFor="ma-e">İş Emri</label><select id="ma-e" value={e} onChange={(x) => setE(x.target.value)}><option value="">Seçiniz</option>{isEmirleri.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.is_emri_no} · {x.ticari_unvan}</option>)}</select>
        <label htmlFor="ma-t">Tutar (EUR)</label><input id="ma-t" inputMode="decimal" value={t} onChange={(x) => setT(x.target.value)} /></div>
        <label htmlFor="ma-a">Açıklama</label><input required id="ma-a" value={a} onChange={(x) => setA(x.target.value)} />
        <label htmlFor="ma-k">Mahsup Türü</label><select id="ma-k" value={tur} onChange={(x) => setTur(x.target.value)}>{['Garanti Masrafı', 'Başka Firmaya Verilen Zarar', 'Çevre Cezası', 'Kusur Cezası', 'Temizlik Bedeli', 'İşi Bırakma Maliyet Farkı'].map((x) => <option key={x}>{x}</option>)}</select>
        <BelgeSec ad="Mahsup Dayanağı" bagTuru="Dosya" bagKimligi={dosya} deger={bl} sec={setBl} />
        <div className="dugmeler">
          <button className="btn2 kucuk" disabled={!ie || !(sayi > 0) || !a.trim()} onClick={() => void yap(() => istek(`/dosya/${dosya}/mahsup`, { kurulus: ie!.kurulus_ref, tur, tutar: sayi, belge: bl, aciklama: a }), 'Mahsup önerisi onaya gönderildi.')}>Mahsup Öner (Ticari İşler Direktörü)</button>
          <button className="btn2 kucuk" disabled={!ie || !(sayi > 0) || !a.trim()} onClick={() => void yap(() => istek(`/is-emri/${e}/malzeme-avansi`, { tutar: sayi, gerekce: a }), 'Malzeme avansı onaya gönderildi.')}>Malzeme Avansı İste</button>
        </div>
      </div>
    </div>
  );
}

/** YG-833, YG-844, SDL-M3 (CEO 31.12.2026): onaylı talimat ödeme listesindedir (liste ayrıca onaylanmaz); plan tarihi gelince bankada ödenir ve kaydedilir. Acil istisna en çok 5.000,00 EUR. */
/** TST-02: dosyadan Ödemeye Git ile gelindiğinde aranacak dosya numarası (bir kez okunur). */
export const ODEME_ARA = 'yatonet_odeme_ara';
export function FirmaOdemeleri() {
  const [q, setQ] = useState(() => { try { const v = sessionStorage.getItem(ODEME_ARA) ?? ''; sessionStorage.removeItem(ODEME_ARA); return v; } catch { return ''; } });
  const [l, setL] = useState<{ kimlik: string; tutar_eur: string; mahsup_eur: string; tutulan_eur: string; belge_no: string; firma_fatura_no: string | null; ticari_unvan: string; plan: string; tahsilataBagli: boolean; durumAdi: string; liste_no: string | null; liste_durumu: string | null; acil_onayli: boolean }[]>([]); const [ref, setRef] = useState<Record<string, string>>({}); const [ac, setAc] = useState<Record<string, string>>({});
  const yukle = () => istek<typeof l>('/firma-odemeleri').then(setL);
  // K32 (demo yürüyüşü): sayfa açıkken karttan gelinirse de liste kartın dosyasına süzülür.
  useEffect(() => { const f = (e: Event) => { const d = (e as CustomEvent<string>).detail; if (d) setQ(d); }; window.addEventListener('odeme-ara', f); return () => window.removeEventListener('odeme-ara', f); }, []);
  // K32 (U1-084): deneme ortamında ödeme planını beklemeden Ödendi adımını yürütmek için kolaylık; üretimde görünmez (/deneme/giris kapalı).
  const [deneme, setDeneme] = useState(false);
  useEffect(() => { void istek('/deneme/giris').then((r) => setDeneme(Boolean((r as { acik?: boolean }).acik))).catch(() => setDeneme(false)); }, []);
  // EKS-6: ilk açılışta en acil 10 talimat (önce plan tarihi geçmiş, sonra en yakın plan); sayaç kutuları tüm listeyi sayar.
  const bugunS = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  // TST-02: dosya no, hakediş no, firma veya fatura no ile arama; aramada eşleşenlerin hepsi görünür.
  const qn = q.trim().toLocaleLowerCase('tr');
  const suzulmus = [...l].filter((t) => !qn || `${t.belge_no} ${t.ticari_unvan} ${t.firma_fatura_no ?? ''}`.toLocaleLowerCase('tr').includes(qn)).sort((a, b) => Number(bugunS > b.plan) - Number(bugunS > a.plan) || a.plan.localeCompare(b.plan));
  const ilk = useIlkOn(suzulmus); const gorunen = qn ? suzulmus : ilk.gorunen; const tumu = qn ? null : ilk.tumu;
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yap(yukle); }, []);
  return (
    // CEO 15.12.2026: talimatlar kart olarak; tutar büyük, durum rozetli, plan tarihi geçen kırmızı, her kartta sıradaki adım ve düğmesi.
    <Blok baslik="Çözüm Ortağı Ödemeleri"><Mesaj />
      {l.length === 0 ? <Bos m="Onaylı ödeme talimatı bulunmamaktadır." adim="Hakediş onaylanıp ödeme talimatı verildiğinde burada görünür." /> : (() => {
        const bugun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
        const top = (x: typeof l) => x.reduce((a, t) => a + Number(t.tutar_eur), 0);
        const hazir = l.filter((t) => t.plan <= bugun || t.acil_onayli); const bekleyen = l.filter((t) => t.plan > bugun && !t.acil_onayli); const geciken = l.filter((t) => bugun > t.plan);
        return <>
          <div className="kpi-satiri">
            <div className="kpi"><div className="kpi-et">Onaylı Talimat</div><div className="kpi-deger">{l.length}</div><div className="kpi-alt">Toplam {eur(top(l))}</div></div>
            <div className="kpi kpi-brz"><div className="kpi-et">Plan Tarihi Bekleyen</div><div className="kpi-deger">{bekleyen.length}</div><div className="kpi-alt">{eur(top(bekleyen))}</div></div>
            <div className={`kpi ${hazir.length ? 'kpi-yesil' : ''}`}><div className="kpi-et">Ödemeye Hazır</div><div className="kpi-deger">{hazir.length}</div><div className="kpi-alt">Plan tarihi geldi veya acil istisna · {eur(top(hazir))}</div></div>
            <div className={`kpi ${geciken.length ? 'kpi-kirmizi' : ''}`}><div className="kpi-et">Plan Tarihi Geçen</div><div className="kpi-deger">{geciken.length}</div><div className="kpi-alt">{geciken.length ? eur(top(geciken)) : 'Yok'}</div></div>
          </div>
          <label htmlFor="odm-ara">Dosya No, Hakediş No veya Firma ile Ara</label><input id="odm-ara" placeholder="Ör. LGM-2026-12-0169" value={q} onChange={(e) => setQ(e.target.value)} />
          {qn && !suzulmus.length && <Bos m="Aramaya uyan talimat bulunmamaktadır." adim="Dosya numarasını veya hakediş numarasını kontrol ediniz." />}
          <div className="odm-kartlar">{gorunen.map((t) => { const gecti = bugun > t.plan; const planTarihi = t.plan.split('-').reverse().join('.'); const odenir = t.plan <= bugun || t.acil_onayli;
            return <div key={t.kimlik} className={`odm-kart${gecti ? ' gecikti' : ''}`}>
              <div className="odm-ust"><div><b className="koyu">{t.ticari_unvan}</b><div className="odm-no">{t.belge_no}{t.firma_fatura_no ? ` · Fatura ${t.firma_fatura_no}` : ''}</div></div><em className={`rozet ${durumRenk(t.durumAdi)}`}>{t.durumAdi}</em></div>
              <div className="odm-tutar">{eur(t.tutar_eur)}</div>
              {(Number(t.mahsup_eur) > 0 || Number(t.tutulan_eur) > 0) && <div className="odm-kesinti">{Number(t.mahsup_eur) > 0 && <span>Mahsup: <b>{eur(t.mahsup_eur)}</b></span>}{Number(t.tutulan_eur) > 0 && <span>Tutulan: <b>{eur(t.tutulan_eur)}</b></span>}</div>}
              <div className="odm-rozetler"><em className={`rozet ${gecti ? 'kirmizi' : 'gri'}`}>{gecti ? '⚠ ' : ''}Plan {planTarihi}</em>{t.tahsilataBagli && <em className="rozet sari">Tahsilata Bağlı</em>}{t.acil_onayli && <em className="rozet kirmizi">Acil İstisna</em>}{t.liste_no && <em className={`rozet ${durumRenk(t.liste_durumu)}`}>{t.liste_no} · {t.liste_durumu}</em>}</div>
              <div className="odm-adim">
                {odenir ? <><div className="odm-adim-et">Sıradaki Adım: Bankada ödeyip işlem referansını giriniz.</div>
                  <div className="odm-satir"><input aria-label="Banka İşlem Referansı" placeholder="Banka İşlem Referansı" value={ref[t.kimlik] ?? ''} onChange={(e) => setRef({ ...ref, [t.kimlik]: e.target.value })} /><button className="btn2 kucuk btn-olumlu" disabled={!ref[t.kimlik]?.trim()} onClick={() => void yap(() => istek(`/firma-odemeleri/${t.kimlik}/odendi`, { referans: ref[t.kimlik] }))}>Ödendi Olarak Kaydet</button></div>
                  {ref[t.kimlik]?.trim() && <div className="odm-adim-et" role="note">{`Teyit: ${t.belge_no} · ${t.ticari_unvan} · ${eur(t.tutar_eur)} ödendi olarak kaydedilecek (Banka Referansı: ${ref[t.kimlik]}). Doğruysa Ödendi Olarak Kaydet deyiniz.`}</div>}{/* K32: tarayıcı onay penceresi yerine sayfa içinde teyit satırı */}</>
                  : <><div className="odm-adim-et">Sıradaki Adım: Ödeme planı tarihi {planTarihi}; o tarihte Ödendi Olarak Kaydet açılır.{Number(t.tutar_eur) > 5000 ? ' 5.000,00 EUR üstündeki ödemede acil istisna yoktur.' : ''}</div>
                    {deneme && <div className="odm-satir"><button type="button" className="btn2 kucuk git cerceve" onClick={() => void yap(() => istek('/deneme/odeme-tarihi', { talimat: t.kimlik }))}>Deneme: Ödeme Tarihini Bugüne Al</button></div>}
                    {Number(t.tutar_eur) <= 5000 && <details className="odm-acil"><summary>Acil Ödeme Gerekiyorsa (En Çok 5.000,00 EUR)</summary><Talimat b="Acil Ödeme Gerekiyorsa" />
                      <div className="odm-satir"><input aria-label="Acil Ödeme Gerekçesi" placeholder="Acil Ödeme Gerekçesi" value={ac[t.kimlik] ?? ''} onChange={(e) => setAc({ ...ac, [t.kimlik]: e.target.value })} /><button className="btn2 kucuk ertele" disabled={!ac[t.kimlik]?.trim()} onClick={() => void yap(() => istek(`/odeme-talimati/${t.kimlik}/acil`, { gerekce: ac[t.kimlik] }))}>Acil İstisna İste</button></div></details>}</>}
              </div>
            </div>; })}</div>{tumu}
        </>; })()}
    </Blok>
  );
}

export function TedarikciOdemeleri() {
  return (
    <>
      {/* CEO 15.12.2026: sayfa çözüm ortağı ve tedarikçi ödemelerini birlikte içerir */}
      <h1>Çözüm Ortağı ve Tedarikçi Ödemeleri</h1><p className="ince">Ödeme takvimi, mahsup itirazları, çözüm ortağı ödeme talimatları, vergi kayıtları, tedarikçi açık faturaları ve tevkifat listesi.</p>
      <OdemeTakvimi />
      <MahsupItirazlari />
      <FirmaOdemeleri />
      <VergiKayitlari />
      <TedarikciAcikFaturalar />
    </>
  );
}

/** EKS-6 (CEO 19.12.2026): tedarikçi açık faturaları ayrı bileşen; Muhasebe ve Finans ekranında Ödeme Hazırlığı sekmesinin bölümüdür (işlev aynı). */
export function TedarikciAcikFaturalar() {
  const [l, setL] = useState<{ kimlik: string; fatura_no: string; tarih: string; tutar_eur: string; vade: string; ticari_unvan: string; siparis_no: string; eslestirme: string | null; liste_no: string | null; liste_durumu: string | null }[]>([]); const [sec, setSec] = useState<string[]>([]);
  const [ref, setRef] = useState<Record<string, string>>({}); // DNT-157
  const yukle = () => istek<typeof l>('/tedarikci-odemeleri').then(setL);
  const { gorunen: gl, tumu: gt } = useIlkOn([...l].sort((a, b) => a.vade.localeCompare(b.vade))); // EKS-6: en yakın vade önce, ilk 10
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yap(yukle); }, []);
  return (
    <>
      <Mesaj />
      <Blok baslik="Açık Faturalar">
        {l.length === 0 && <Bos m="Açık fatura bulunmamaktadır." adim="Tedarikçi faturası işlendiğinde burada görünür." />}
        {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Fatura No</th><th>Tedarikçi</th><th className="sut-dar">Sipariş No</th><th className="tutar">Tutar</th><th className="sut-dar">Vade</th><th className="sut-dar">Üçlü Eşleşme</th><th>Liste</th><th className="sut-dar" /></tr></thead>
        <tbody>{gl.map((f) => <tr key={f.kimlik}><td data-ad="Fatura No"><b className="koyu">{f.fatura_no}</b></td><td data-ad="Tedarikçi">{f.ticari_unvan}</td><td data-ad="Sipariş No" className="sut-dar">{f.siparis_no}</td><td data-ad="Tutar" className="tutar">{eur(f.tutar_eur)}</td><td data-ad="Vade" className="sut-dar">{f.vade.split('-').reverse().join('.')}</td><td data-ad="Üçlü Eşleşme" className="sut-dar"><em className={`rozet ${f.eslestirme === 'Eşleşti' ? 'yesil' : durumRenk(f.eslestirme ?? 'Bekleniyor')}`}>{f.eslestirme ?? 'Bekleniyor'}</em></td><td data-ad="Liste">{f.liste_no ? `${f.liste_no}: ${f.liste_durumu}` : '—'}</td><td className="sut-dar">
          {!f.liste_no && f.eslestirme === 'Eşleşti' && <label><input type="checkbox" checked={sec.includes(f.kimlik)} onChange={(e) => setSec(e.target.checked ? [...sec, f.kimlik] : sec.filter((x) => x !== f.kimlik))} /> Ödemeye Seç</label>}
          {f.liste_durumu === 'Onaylandı' && <div className="odm-satir"><input aria-label="Banka İşlem Referansı" placeholder="Banka İşlem Referansı" value={ref[f.kimlik] ?? ''} onChange={(e) => setRef({ ...ref, [f.kimlik]: e.target.value })} /><button className="btn2 kucuk evet" disabled={!ref[f.kimlik]?.trim()} onClick={() => void yap(() => istek(`/tedarikci-odemeleri/${f.kimlik}/odendi`, { referans: ref[f.kimlik] }))}>Ödendi Olarak Kaydet</button></div>}
        </td></tr>)}</tbody></STablo></div>}{gt}
        {sec.length > 0 && <button className="btn2 birincil" onClick={() => void yap(() => istek('/odeme-listesi', { faturalar: sec }).then(() => { setSec([]); return { uyari: 'Seçilen faturalar ödeme onayına gönderildi.' }; }))}>Seçilen Faturaları Ödeme Onayına Gönder</button>}
      </Blok>
    </>
  );
}

interface Ek2Satir { eposta: string; ad: string; gorev: string; onay: boolean; temsilci: boolean; limit: string; bitis: string }
interface Ek2Surum { kimlik: string; sigortaci_adi: string; surum: number; durum: string; adresler: { eposta: string; ad: string; onay: boolean; temsilci: boolean; limit: string | null; bitis: string | null }[] }
/** YG-1563: kurumu ve ilk yetkiliyi A53 Müşteri ve Paydaş Gelişim Uzmanı tanımlar. */
export function KurumsalTanim() {
  const { yap, Mesaj } = useYap(() => undefined);
  const [f, setF] = useState({ tarafNo: '', ek2Siniri: '', yetkiliAd: '', yetkiliEposta: '', eImzaSarti: false });
  return (
    <Blok baslik="Kurumsal Müşteri Tanımı"><Mesaj />
      <div className="yan"><label htmlFor="kt-t">Kurumsal Müşteri</label><TarafSecici id="kt-t" deger={f.tarafNo} sec={(d) => setF({ ...f, tarafNo: d })} yol="/kurumsal-kurum/ara" bos={{ m: 'Kurumu tanımlanmamış kurumsal müşteri kaydı bulunmamaktadır.', adim: 'Müşteri kaydının türü Kurumsal Müşteri olmalıdır; kurum daha önce tanımlandıysa yeni kullanıcıyı kurum yetkilisi ekler.' }} />
      <label htmlFor="kt-s">Onay Sınırı (EUR)</label><input id="kt-s" inputMode="decimal" value={f.ek2Siniri} onChange={(e) => setF({ ...f, ek2Siniri: e.target.value })} />
      <label htmlFor="kt-a">Kurum Yetkilisi</label><input id="kt-a" value={f.yetkiliAd} onChange={(e) => setF({ ...f, yetkiliAd: e.target.value })} /></div>
      <label htmlFor="kt-e">Yetkili E-postası</label><input id="kt-e" type="email" value={f.yetkiliEposta} onChange={(e) => setF({ ...f, yetkiliEposta: e.target.value })} />
      <label className="kutu"><input type="checkbox" checked={f.eImzaSarti} onChange={(e) => setF({ ...f, eImzaSarti: e.target.checked })} /><span>Yetkililer ve onay adresleri özel hükmü: sözleşme güvenli elektronik imzalı nüshayla yürürlüğe girer</span></label>{/* YG-208 */}
      <button className="btn2 birincil" onClick={() => void yap(() => istek('/kurumsal-kurum', { ...f, ek2Siniri: sayiOku(f.ek2Siniri) }).then(() => ({ uyari: 'Kurum tanımlandı, yetkiliye davet gönderildi.' })))}>Kurumu Tanımla</button>
    </Blok>
  );
}

/** YG-219, YG-1522: Sigorta Çerçeve Sözleşmesi Ek-2. Değişiklik temsilcinin bildirimiyle yeni sürüm olur. */
export function SigortaEk2() {
  const { yap, Mesaj } = useYap(() => undefined);
  const bos: Ek2Satir = { eposta: '', ad: '', gorev: '', onay: false, temsilci: false, limit: '', bitis: '' };
  const [l, setL] = useState<Ek2Surum[]>([]); const [hata, setHata] = useState(''); const [sig, setSig] = useState(''); const [bildiren, setBildiren] = useState(''); const [ref, setRef] = useState(''); const [s, setS] = useState<Ek2Satir[]>([bos]);
  const yukle = () => istek<Ek2Surum[]>('/sigorta-ek2').then(setL).catch((x) => setHata((x as Error).message));
  useEffect(() => { void yukle(); }, []);
  const deg = (n: number, x: Partial<Ek2Satir>) => setS(s.map((a, i) => (i === n ? { ...a, ...x } : a)));
  const kayitli = l.some((x) => x.sigortaci_adi.toLocaleLowerCase('tr-TR') === sig.trim().toLocaleLowerCase('tr-TR') && x.durum === 'Yürürlükte');
  const [ara, setAra] = useState(''); const [secAd, setSecAd] = useState('');
  const adlar = [...new Set(l.map((x) => x.sigortaci_adi))].sort((a, b) => a.localeCompare(b, 'tr'));
  const secAdi = secAd || adlar[0] || '';
  const secili = l.filter((x) => x.sigortaci_adi === secAdi).sort((a, b) => Number(b.durum === 'Yürürlükte') - Number(a.durum === 'Yürürlükte') || b.surum - a.surum)[0];
  return (
    <>
      {/* SEK-1 (CEO 15.12.2026): sayfa adı sözleşme ek numarası değil, işlevi; kaynak ek alt satırda */}
      <h1>Sigortacı Yetkilileri ve Onay Adresleri</h1><p className="ince">Sigorta şirketlerinin yetkili kişileri, onay adresleri ve onay sınırları</p><Mesaj />
      <YetkiBelgeleri />
      <SonucSatiri hata={hata} />
      <Blok baslik="Kayıtlı Listeler">
        {l.length === 0 && <Bos m="Kayıtlı yetkili listesi bulunmamaktadır." adim="Sigorta şirketinin onay yetkilisi ve kurumsal temsilci listesini kaydettiğinizde burada sürümüyle görünür." />}
        {/* EKSD-27 (CEO 22.12.2026): üstte sigortacı araması ve seçimi; seçilen sigortacının yürürlükteki (yoksa son) listesi tek tabloda. CEO 14.12.2026: sürüm ve durum rozet, adresler tablo */}
        {l.length > 0 && <div className="yan"><label htmlFor="e2-ara">Sigorta Şirketi Ara</label><input id="e2-ara" value={ara} onChange={(e) => setAra(e.target.value)} />
          <label htmlFor="e2-sec">Sigorta Şirketi</label><select id="e2-sec" value={secili?.sigortaci_adi ?? ''} onChange={(e) => setSecAd(e.target.value)}>{adlar.filter((a) => !ara.trim() || a.toLocaleLowerCase('tr-TR').includes(ara.trim().toLocaleLowerCase('tr-TR')) || a === secili?.sigortaci_adi).map((a) => <option key={a} value={a}>{a}</option>)}</select></div>}
        {l.length > 0 && <Aciklama>{`${ay(adlar.length)} sigorta şirketinin listesi kayıtlıdır; görmek istediğiniz şirketi seçiniz.`}</Aciklama>}
        {secili && [secili].map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.sigortaci_adi)}</b><span><em className="rozet lac">Sürüm {x.surum}</em> <em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</span></div>
          <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad</th><th>E-posta</th><th>Görev</th><th className="tutar">Sınır</th><th className="sut-dar">Bitiş</th></tr></thead>
            <tbody>{x.adresler.map((a) => <tr key={a.eposta}><td data-ad="Ad"><b>{a.ad}</b></td><td data-ad="E-posta">{a.eposta}</td>
              <td data-ad="Görev">{a.onay && <em className="rozet yesil">Onay Adresi</em>} {a.temsilci && <em className="rozet mavi">Kurumsal Temsilci</em>}{!a.onay && !a.temsilci && '—'}</td>
              <td data-ad="Sınır" className="tutar">{a.limit ? eur(a.limit) : '—'}</td><td data-ad="Bitiş" className="sut-dar">{a.bitis ? a.bitis.split('T')[0]!.split('-').reverse().join('.') : '—'}</td></tr>)}</tbody></STablo></div></div>)}
      </Blok>
      <Blok baslik="Liste Kaydet">
        <label htmlFor="e2-s">Sigorta Şirketi</label><input id="e2-s" value={sig} onChange={(e) => setSig(e.target.value)} />
        {kayitli && <><label htmlFor="e2-b">Bildirimi Gönderen Temsilci Adresi</label><input id="e2-b" type="email" value={bildiren} onChange={(e) => setBildiren(e.target.value)} /><label htmlFor="e2-r">Bildirim Referansı</label><input id="e2-r" value={ref} onChange={(e) => setRef(e.target.value)} /></>}
        {s.map((a, n) => (
          <div key={n} className="soru"><div className="tam">
            <label htmlFor={`e2-a${n}`}>Ad Soyad</label><input id={`e2-a${n}`} value={a.ad} onChange={(e) => deg(n, { ad: e.target.value })} />
            <label htmlFor={`e2-e${n}`}>E-posta</label><input id={`e2-e${n}`} type="email" value={a.eposta} onChange={(e) => deg(n, { eposta: e.target.value })} />
            <label htmlFor={`e2-l${n}`}>Tek İşlem Sınırı (EUR)</label><input id={`e2-l${n}`} type="number" min="0" step="0.01" value={a.limit} onChange={(e) => deg(n, { limit: e.target.value })} />
            <label htmlFor={`e2-d${n}`}>Yetki Bitişi</label><input id={`e2-d${n}`} type="date" value={a.bitis} onChange={(e) => deg(n, { bitis: e.target.value })} />
            <label><input type="checkbox" checked={a.onay} onChange={(e) => deg(n, { onay: e.target.checked })} /> Onay Adresi</label>
            <label><input type="checkbox" checked={a.temsilci} onChange={(e) => deg(n, { temsilci: e.target.checked })} /> Kurumsal Temsilci</label>
          </div></div>
        ))}
        <button className="btn2 kucuk birincil" onClick={() => setS([...s, bos])}>Satır Ekle</button>
        <button className="btn" onClick={() => void yap(() => istek<{ surum: number }>('/sigorta-ek2', { sigortaci: sig, bildiren: bildiren || undefined, referans: ref || undefined, adresler: s.map((a) => ({ eposta: a.eposta, ad: a.ad, onay: a.onay, temsilci: a.temsilci, limit: a.limit ? sayiOku(a.limit) : undefined, bitis: a.bitis || undefined })) }).then((r) => { setS([bos]); setSig(''); setBildiren(''); setRef(''); void yukle(); return { uyari: `Sürüm ${r.surum} kaydedildi.` }; }))}>Listeyi Kaydet</button>
      </Blok>
    </>
  );
}

/** YG-1080, YG-917: ön muhasebe (genel gider, banka/kasa hareketi, hesap bakiyeleri); yalnız CEO, GMY, TİD ve MF Müdürü. Resmî defter değildir. */
export function OnMuhasebe() {
  const [h, setH] = useState<{ hesap_turu: string; hesap_adi: string; bakiye: number; hareket: number }[] | null>(null); const [m, setM] = useState('');
  const [g, setG] = useState({ tarih: '', kalem: '', tutar: '' }); const [x, setX] = useState({ hesapTuru: 'Banka', hesapAdi: '', tarih: '', yon: 'Giriş', tutar: '', aciklama: '' });
  const [giris, setGiris] = useState(false); // ONM-1: kayıt girişi yalnız Muhasebe ve Finans Uzmanında (ve vekilinde)
  const yk = () => istek<NonNullable<typeof h>>('/on-muhasebe/hesaplar').then(setH).catch(() => setH(null));
  useEffect(() => { void yk(); void istek<{ giris: boolean }>('/on-muhasebe/yetki').then((r) => setGiris(r.giris)).catch(() => setGiris(false)); }, []);
  const { gorunen: hg, tumu: ht } = useIlkOn(h); // EKS-6: ilk 10 hesap
  if (!h) return null;
  const sayi = (v: string) => sayiOku(v);
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <><Bolum b="Ön Muhasebe" /><div className="ozet"><SonucSatiri m={m} />
    {h.length === 0 ? <Bos m="Kayıtlı banka veya kasa hareketi bulunmamaktadır." adim="Muhasebe ve Finans Uzmanı banka veya kasa hareketi girdiğinde hesaplar burada listelenir." /> : <div className="tablo"><STablo className="kartli om-hesap"><thead><tr><th className="sut-dar">Hesap Türü</th><th>Hesap</th><th className="sut-dar tutar">Bakiye</th><th className="sut-dar tutar">Hareket</th></tr></thead>
      <tbody>{hg.map((r) => <tr key={r.hesap_turu + r.hesap_adi}><td data-ad="Hesap Türü" className="sut-dar"><em className={`rozet ${r.hesap_turu === 'Banka' ? 'lac' : 'gri'}`}>{r.hesap_turu}</em></td><td data-ad="Hesap">{r.hesap_adi}</td><td data-ad="Bakiye" className={`sut-dar tutar${r.bakiye < 0 ? ' eksi' : ''}`}>{eur(r.bakiye)}</td><td data-ad="Hareket" className="sut-dar tutar">{r.hareket}</td></tr>)}</tbody></STablo></div>}{ht}
    {!giris && <Aciklama>Kayıtları izlersiniz; kayıt girişini Muhasebe ve Finans Uzmanı yapar.</Aciklama>}
    {giris && <><label htmlFor="om-gt">Gider Tarihi</label><input id="om-gt" type="date" value={g.tarih} onChange={(e) => setG({ ...g, tarih: e.target.value })} />
    <div className="yan"><label htmlFor="om-gk">Gider Kalemi</label><input id="om-gk" value={g.kalem} onChange={(e) => setG({ ...g, kalem: e.target.value })} />
    <label htmlFor="om-gu">Tutar (EUR)</label><input id="om-gu" inputMode="decimal" value={g.tutar} onChange={(e) => setG({ ...g, tutar: e.target.value })} /></div>
    <button className="btn2 kucuk" disabled={!g.tarih || !g.kalem.trim() || !(sayi(g.tutar) > 0)} onClick={() => is(istek('/on-muhasebe/genel-gider', { ...g, tutar: sayi(g.tutar) }).then(() => setG({ tarih: '', kalem: '', tutar: '' })), 'Genel gider kaydedildi.')}>Genel Gideri Kaydet</button>
    <div className="yan"><label htmlFor="om-ht">Hesap Türü</label><select id="om-ht" value={x.hesapTuru} onChange={(e) => setX({ ...x, hesapTuru: e.target.value })}><option>Banka</option><option>Kasa</option></select>
    <label htmlFor="om-ha">Hesap Adı</label><input id="om-ha" value={x.hesapAdi} onChange={(e) => setX({ ...x, hesapAdi: e.target.value })} />
    <label htmlFor="om-hd">Hareket Tarihi</label><input id="om-hd" type="date" value={x.tarih} onChange={(e) => setX({ ...x, tarih: e.target.value })} /></div>
    <div className="yan"><label htmlFor="om-hy">Yön</label><select id="om-hy" value={x.yon} onChange={(e) => setX({ ...x, yon: e.target.value })}><option>Giriş</option><option>Çıkış</option></select>
    <label htmlFor="om-hu">Hareket Tutarı (EUR)</label><input id="om-hu" inputMode="decimal" value={x.tutar} onChange={(e) => setX({ ...x, tutar: e.target.value })} /></div>
    <label htmlFor="om-hc">Açıklama</label><input id="om-hc" value={x.aciklama} onChange={(e) => setX({ ...x, aciklama: e.target.value })} />
    <button className="btn2 kucuk" disabled={!x.hesapAdi.trim() || !x.tarih || !(sayi(x.tutar) > 0) || !x.aciklama.trim()} onClick={() => is(istek('/on-muhasebe/hesap-hareketi', { ...x, tutar: sayi(x.tutar) }).then(() => setX({ ...x, tutar: '', aciklama: '' })), 'Hareket kaydedildi.')}>Hareketi Kaydet</button></>}
  </div></>;
}

/** YG-850: gelir, maliyet ve nakit hareketleri ayrı satırlarda (yalnız CEO, GMY, TİD ve MF Müdürü). */
const MH_RENK: Record<string, string> = { Gelir: 'yesil', Maliyet: 'kirmizi', 'Nakit Giriş': 'mavi', 'Nakit Çıkış': 'sari' };
function MaliHareketler() {
  const [v, setV] = useState<{ satirlar: { tur: string; kaynak: string; kaynak_ref: string; tarih: string; tutar: number; belge_no: string | null; dosya_no: string | null; yat_adi?: string | null }[]; toplam: Record<string, number> } | null>(null); const [tur, setTur] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>(`/mali-hareket${tur ? `?tur=${encodeURIComponent(tur)}` : ''}`).then(setV).catch(() => setV(null)); }, [tur]);
  if (!v) return null;
  return <><Bolum b="Mali Hareketler" /><div className="ozet">
    {/* MH-1 (CEO 24.12.2026): toplamlar renkli özet kartlarında, tür seçimi düğme şeridinde. */}
    <div className="mh-suzgec" role="tablist" aria-label="Hareket Türü">{['', 'Gelir', 'Maliyet', 'Nakit Giriş', 'Nakit Çıkış'].map((x) => <button type="button" role="tab" key={x || 'tum'} aria-selected={tur === x} className={tur === x ? 'secili' : undefined} onClick={() => setTur(x)}>{x || 'Tümü'}</button>)}</div>
    {/* CEO 14.12.2026: estetik tablo, renkli satırlar; tür renkli rozette, tutar sağa yaslı. */}
    {v.satirlar.length === 0 ? <Bos m="Hareket bulunmamaktadır." adim="Gelir, maliyet, tahsilat ve ödeme kayıtları oluştukça burada listelenir." /> : <>
      <div className="mh-toplam">{Object.entries(v.toplam).map(([k, x]) => { const enb = Math.max(...Object.values(v.toplam).map(Math.abs), 1); return <div key={k} className={`mh-kart ${MH_RENK[k] ?? 'gri'}`}><span className="mh-et">{k}</span><b>{eur(x)}</b><span className="mh-cubuk"><span style={{ width: `${Math.round((Math.abs(x) / enb) * 100)}%` }} /></span></div>; })}</div>
      <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th className="sut-dar">Tür</th><th>Kaynak</th><th>Dosya</th><th>Belge</th><th className="sut-dar tutar">Tutar</th></tr></thead>
        <tbody>{v.satirlar.slice(0, 100).map((x) => <tr key={x.kaynak + x.kaynak_ref}>
          <td data-ad="Tarih" className="sut-dar">{x.tarih.split('-').reverse().join('.')}</td>
          <td data-ad="Tür" className="sut-dar"><em className={`rozet ${MH_RENK[x.tur] ?? 'gri'}`}>{x.tur}</em></td>
          <td data-ad="Kaynak">{x.kaynak}</td>
          <td data-ad="Dosya">{x.dosya_no ? dosyaEt(x.dosya_no, x.yat_adi) : '—'}</td>
          <td data-ad="Belge">{x.belge_no ?? '—'}</td>
          <td data-ad="Tutar" className="sut-dar tutar">{eur(x.tutar)}</td></tr>)}</tbody></STablo></div>
      {v.satirlar.length > 100 && <Aciklama>İlk 100 hareket gösterilmektedir; tümü için Dışa Aktarım'ı kullanınız.</Aciklama>}</>}
  </div></>;
}

/**
 * EKS-10 (CEO 19.12.2026): üst çubuktaki tek "İdari Talebim" girişi. Sayfa tek satır yönlendirme ve "Ne Talep Etmek İstiyorsunuz?" seçimiyle başlar;
 * seçilen türün yalnız formu açılır (formlar ve kuralları aynıdır). Altında kişinin bütün talepleri tek "Taleplerim" tablosunda (tür, durum, nerede beklediği).
 * Diğer Sayfalarım kapalı kutudadır. EKS10-T1 (CEO 21.12.2026): puantaj, zimmet, belge onayı, karne, istifa gibi diğer kişisel bölümler tek kapalı
 * "Diğer Kişisel İşlemlerim" kutusundadır; kişiden işlem bekleyen kayıt varsa kutu başlığında "n Bekleyen İş" rozeti çıkar ve kutu açık gelir.
 * Kart ve modül bağlantıları seçimi data-secim ile açar (DosyaBag.bolumAc, Moduller.bolumeGit). git: Erişim Talebi ve Vekâlet kendi sayfalarında açılır.
 */
export function IdariIslemler({ ben, sayfalar, git }: { ben: Ben; sayfalar?: ReactNode; git?: (s: string) => void }) {
  const [yenile, setYenile] = useState(0);
  const { yap, Mesaj } = useYap(() => setYenile((x) => x + 1));
  // CEO-1 (CEO 14.12.2026): CEO kişisel/operasyonel giriş formu doldurmaz; kayıtlarını CEO Asistanı "CEO adına" girer.
  const ceo = ben.roller.some((r) => r.rol_adi === 'CEO');
  const asistan = ben.roller.some((r) => r.rol_adi === 'CEO Asistanı'); const [adina, setAdina] = useState(false); const ek = adina ? { adina: 'CEO' } : {};
  const [izId, setIzId] = useState(''); const [izB, setIzB] = useState('');
  const [msId, setMsId] = useState(''); const [msB, setMsB] = useState(''); const [tk, setTk] = useState(0); // YG-920
  const [bl, setBl] = useState(false); const [iz, setIz] = useState({ tur: 'Yıllık', baslangic: '', bitis: '' }); const [m, setM] = useState({ tur: 'Yemek', turDiger: '', tarih: '', tutarTl: '', kur: '', miktar: '1', belgeOzeti: '', belgeTuru: 'Kağıt Fiş', istisna: '' });
  const [secim, setSecim] = useState('');
  // İZL-7 taraması: açık dosyası olan personel izin talebinde vekilini seçer (sunucu kuralı; önceden formda alan yoktu).
  const [izVekil, setIzVekil] = useState(''); const [vekilA, setVekilA] = useState<{ gerekli: boolean; adaylar: { kimlik: string; ad: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof vekilA>>(`/izin/vekil-adaylari${adina ? '?adina=CEO' : ''}`).then(setVekilA).catch(() => setVekilA(null)); }, [adina]);
  // EKS-10: CEO adına seçiliyken yalnız CEO adına girilebilen türler; CEO kendisi form doldurmaz (Erişim Talebi ve Vekâlet sayfaları açıktır).
  const secenekler: { k: string; ad: string; b: string; sayfa?: string }[] = [
    ...(ceo ? [] : [{ k: 'izin', ad: 'İzin', b: 'İzin Talebi' }, { k: 'masraf', ad: 'Masraf', b: 'Masraf Fişi' }, { k: 'arac', ad: 'Özel Araç', b: 'Özel Araç Kullanımı Ön Onayı' }, { k: 'seyahat', ad: 'Seyahat', b: 'Seyahat Talepleri' }, { k: 'yurtdisi', ad: 'Yurt Dışı Görevlendirme', b: 'Yurt Dışı Görevlendirme' }]),
    ...(ceo || adina ? [] : [{ k: 'malzeme', ad: 'Malzeme veya Hizmet', b: 'İdari Talepler' }]),
    ...(git && !adina ? [{ k: 'erisim', ad: 'Erişim Talebi', b: 'Erişim Talebi', sayfa: 'erisim' }, { k: 'vekalet', ad: 'Vekâlet', b: 'Vekâlet', sayfa: 'vekalet' }] : []),
  ];
  const secili = secenekler.some((x) => x.k === secim && !x.sayfa) ? secim : '';
  const form = (k: string) => {
    if (k === 'izin') return <>
        <Blok baslik="İzin Talebi">
          <IzinBakiyesi />
          {/* CEO 15.12.2026: izin türü ve tarihler tek satırda; bilgi notu kutuda; düğme sağda */}
          <div className="form-uc"><div><label htmlFor="iz-t">İzin Türü</label><select id="iz-t" value={iz.tur} onChange={(e) => setIz({ ...iz, tur: e.target.value })}>{['Yıllık', 'Mazeret', 'Ücretsiz', 'Rapor'].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label htmlFor="iz-b">Başlangıç</label><input id="iz-b" type="date" value={iz.baslangic} onChange={(e) => setIz({ ...iz, baslangic: e.target.value })} /></div><div><label htmlFor="iz-s">Bitiş</label><input id="iz-s" type="date" value={iz.bitis} onChange={(e) => setIz({ ...iz, bitis: e.target.value })} /></div></div>
          <label className="kutu"><input type="checkbox" checked={bl} onChange={(e) => setBl(e.target.checked)} /><span>Bölünmüş İzin Talebi</span></label>
          {vekilA?.gerekli && <><label htmlFor="iz-v">İzin Süresince Vekil</label><select required id="iz-v" value={izVekil} onChange={(e) => setIzVekil(e.target.value)}><option value="">Seçiniz</option>{vekilA.adaylar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select><Aciklama>Açık dosyanız olduğu için izin süresince işlerinizi yürütecek vekili seçiniz.</Aciklama></>}
          <EksikSatiri eylem="İzin kaydedilemez" eksik={[!iz.baslangic && 'Başlangıç', !iz.bitis && 'Bitiş', vekilA?.gerekli && !izVekil && 'İzin Süresince Vekil'].filter((x): x is string => Boolean(x))} />
          <div className="iz-bilgi"><b>Belge ve Gizlilik</b><span>Rapor veya belgeyi izin kaydından sonra yükleyebilirsiniz; belgeyi yalnız İnsan Kaynakları görür.</span><span>Açıklamaya sağlık bilgisi yazmayınız.</span></div>
          <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!iz.baslangic || !iz.bitis || Boolean(vekilA?.gerekli && !izVekil)} onClick={() => void yap(() => istek<{ gun: number; kimlik: string }>('/izin', { ...iz, bolunmus: bl, ...(izVekil ? { vekil: izVekil } : {}), ...ek }).then((r) => (setIzId(r.kimlik), { uyari: `İzin talebiniz gönderildi: ${r.gun} gün.` })))}>{`İzin Talep Et (${adina ? 'CEO' : 'Birim Amiri'})`}</button></div>
        </Blok>
        {izId && adina && <Aciklama>CEO'nun izin belgesini (rapor vb.) CEO doğrudan İnsan Kaynaklarına iletir.</Aciklama>}
        {izId && !adina && <Blok baslik="İzin Belgesi"><BelgeSec ad="Rapor veya Belge" bagTuru="İzin" bagKimligi={izId} deger={izB} sec={(k) => { setIzB(k); void yap(() => istek(`/izin/${izId}/belge`, { belge: k }).then(() => ({ uyari: 'Belge izin talebinize eklendi.' }))); }} /></Blok>}</>;
    if (k === 'masraf') return (
        <Blok baslik="Masraf Fişi">
          <div className="yan"><label htmlFor="ms-t">Masraf Türü</label><select id="ms-t" value={m.tur} onChange={(e) => setM({ ...m, tur: e.target.value })}>{['Yemek', 'Konaklama', 'Km', 'Ulaşım', 'Otopark', 'Köprü / Otoyol', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="ms-td" secim={m.tur} deger={m.turDiger} degis={(v) => setM({ ...m, turDiger: v })} ad="Masraf Türü" />
          <label htmlFor="ms-bt">Belge Türü</label><select id="ms-bt" value={m.belgeTuru} onChange={(e) => setM({ ...m, belgeTuru: e.target.value })}><option>Kağıt Fiş</option><option>e-Fatura</option><option>e-Arşiv</option></select></div>
          <div className="iki-tarih"><div><label htmlFor="ms-d">Belge Tarihi</label><input id="ms-d" type="date" value={m.tarih} onChange={(e) => setM({ ...m, tarih: e.target.value })} /></div><div><label htmlFor="ms-n">Belge No</label><input id="ms-n" value={m.belgeOzeti} onChange={(e) => setM({ ...m, belgeOzeti: e.target.value })} /></div></div>
          <div className="iki-tarih"><div><label htmlFor="ms-a">Tutar (TL)</label><input id="ms-a" inputMode="decimal" value={m.tutarTl} onChange={(e) => setM({ ...m, tutarTl: e.target.value })} /></div><div><label htmlFor="ms-k">TCMB Kuru</label><input id="ms-k" inputMode="decimal" value={m.kur} onChange={(e) => setM({ ...m, kur: e.target.value })} /></div></div>
          {m.tur === 'Konaklama' && <><label htmlFor="ms-i">Sınır Aşımı İstisna Gerekçesi <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="ms-i" value={m.istisna} onChange={(e) => setM({ ...m, istisna: e.target.value })} /><Aciklama>Gecelik sınırı aşan kısım yalnız Ticari İşler Direktörünün istisna onayıyla ödenir.</Aciklama></>}
          <MasrafTakvimi tarih={m.tarih} />
          <button className="btn2" disabled={digerEksik(m.tur, m.turDiger)} onClick={() => void yap(() => istek<{ odenecek: number; kesilen: number; kimlik?: string }>('/masraf', { ...m, tutarTl: sayiOku(m.tutarTl), kur: sayiOku(m.kur, false), miktar: sayiOku(m.miktar), ...ek }).then((r) => { if (r.kimlik) setMsId(r.kimlik); return { uyari: `Ödenecek: ${eur(r.odenecek)}${r.kesilen > 0 ? ` · Limit Aşımı: ${eur(r.kesilen)}` : ''}${m.belgeTuru === 'Kağıt Fiş' ? ' · Fiş görselini yükleyiniz.' : ''}` }; }))}>{`Masraf Gönder (${adina ? 'CEO' : 'Birim Amiri'})`}</button>
          {msId && <BelgeSec ad="Fiş Görseli" bagTuru="Masraf" bagKimligi={msId} deger={msB} sec={(k) => { setMsB(k); void yap(() => istek(`/masraf/${msId}/belge`, { belge: k }).then(() => ({ uyari: 'Fiş görseli eklendi.' }))); }} />}
          {!adina && <button className="btn2" disabled={digerEksik(m.tur, m.turDiger)} onClick={() => void yap(() => istek<{ kimlik: string }>('/masraf', { ...m, taslak: true, tutarTl: sayiOku(m.tutarTl), kur: sayiOku(m.kur, false), miktar: sayiOku(m.miktar) }).then((r) => { setMsId(r.kimlik); setTk(tk + 1); return { uyari: 'Fiş taslak olarak kaydedildi; onaya göndermeyi unutmayınız.' }; }))}>Taslak Olarak Kaydet</button>}
          <MasrafTaslaklari yenile={tk} yap={yap} />
        </Blok>);
    if (k === 'arac') return <OzelAracOnayi />;
    if (k === 'seyahat') return <Seyahat acik />; // SEY-1
    if (k === 'yurtdisi') return <PersonelIslemlerim yap={yap} ceo={ceo} asistan={asistan} kisim="yurtdisi" />;
    if (k === 'malzeme') return <IdariTalep />;
    return null;
  };
  return (
    <>
      <h1>Kurumsal Hizmetler</h1><Mesaj />{/* SDE-4: ilk kutu İdari Hizmet Talepleri, altında rol sayfaları (Görev Alanı Sayfaları kutusu) */}
      <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin={ceo ? 'İzin, masraf ve seyahat kayıtlarınızı CEO Asistanı CEO adına girer; durumlarını aşağıdaki Talepler tablosunda izlersiniz.' : 'İdari Hizmet Talepleri bölümünde talep türünü seçiniz; yalnız o türün formu açılır. Gönderdiğiniz taleplerin durumunu ve nerede beklediğini Talepler tablosunda izlersiniz.'} />
      {asistan && <div className="ozet"><label className="kutu"><input type="checkbox" checked={adina} onChange={(e) => setAdina(e.target.checked)} /><span>Kayıtları CEO adına gir</span></label>
        {adina && <Aciklama>İzin, masraf, özel araç ve seyahat kayıtları CEO'nun adına açılır ve CEO'nun onayına gider; kayıtta girenin siz olduğunuz görünür. Masraf fişi taslak olarak saklanmaz; fiş görselini siz yüklersiniz.</Aciklama>}</div>}
      <CeoAdinaSaglayici adina={adina}>
      {secenekler.length > 0 && <><Bolum b="İdari Hizmet Talepleri" />
      <div className="ozet diger-sayfalar talep-secim">{secenekler.map((x) => <button key={x.k} type="button" className={`ds-oge${secili === x.k ? ' secili' : ''}`} aria-pressed={x.sayfa ? undefined : secili === x.k} data-secim={x.sayfa ? undefined : x.b}
        onClick={() => (x.sayfa ? git?.(x.sayfa) : setSecim(secili === x.k ? '' : x.k))}>{x.ad}</button>)}</div></>}
      {secili && <div className="talep-formu">{form(secili)}</div>}
      </CeoAdinaSaglayici>
      <Taleplerim adina={adina} yenile={yenile} />
      {sayfalar}{/* EKS-1, EKS-10: Diğer Sayfalarım kapalı kutuda (Toplantılar, Vekâlet, Erişim Talebi, Periyodik İşler, Eğitim, Simülasyon, Kataloglar, yetkiliye Duyuru Yayımla ve sol menüde olmayan diğer sayfalar) */}
      <DigerKisiselIslemlerim yenile={yenile}>
      <PersonelIslemlerim yap={yap} ceo={ceo} asistan={asistan} kisim="kayitlar" />
      <PersonelEk />
      <ImzaBeyani />
      <PersonelKarne />{/* CEO 15.12.2026: Görev Tanımım yalnız Profilim sayfasında (aynı bilgi tek yerde) */}
      <ErisimInceleme />
      <EtikBildirim />
      <SosyalMedya />
      <MasterPlan />
      <Kesinti kapsam="kisisel" />{/* EKS-4: yalnız kişiye üretilen geçici referanslar; kesinti yönetimi yalnız Bilgi Güvenliği ve BT sayfasında */}
      {!ceo && <><HaberDuyurusu />
      <IstifaBildirimi /></>}
      </DigerKisiselIslemlerim>
    </>
  );
}

// MOD-1 (CEO 14.12.2026): İdari Talebim'den taşınan konu sayfaları; menü görünürlüğü menuKurgusu.ts KONU_ROLLERI.
// EKS-3 (CEO 19.12.2026): her konu sayfası KonuSayfasi ile kurulur: tek satır yönlendirme, kapalı açılan bölümler, bekleyen iş rozeti.
// Bölümün rol listesi, bölümün okuma uç noktasının sunucuda açık olduğu rollerdir (20.12.2026 rol önizleme hesaplarıyla tek tek doğrulandı);
// rolü listede olmayan kişide bölüm hiç yüklenmez. Liste yoksa sayfaya erişen herkes görür. Asıl yetki denetimi her uç noktada sunucudadır (YG-988);
// bir uç noktanın rol kuralı değişirse buradaki liste de güncellenir (değişiklik yayılımı). acik: bölüm zaten kendi açılır kutusudur, olduğu gibi kalır.
const R = {
  CEO: 'CEO', GMY: 'Genel Müdür Yardımcısı', ASISTAN: 'CEO Asistanı', TID: 'Ticari İşler Direktörü', SPI: 'Strateji ve Paydaş İlişkileri Direktörü', HRU: 'Hukuk, Risk ve Uyum Direktörü', TOD: 'Teknik ve Operasyon Direktörü',
  OPM: 'Operasyon Müdürü', TM: 'Teknik Müdür', BIU: 'Bilgi İşlem Uzmanı', HUU: 'Hukuk ve Uyum Uzmanı', RU: 'Risk Uzmanı', IKU: 'İnsan Kaynakları Uzmanı', IIU: 'İdari İşler Uzmanı', KU: 'Kalite Uzmanı',
  MFU: 'Muhasebe ve Finans Uzmanı', MPG: 'Müşteri ve Paydaş Gelişim Uzmanı', PYU: 'Paydaş Yönetimi Uzmanı', TDU: 'Tedarik Uzmanı', DS: 'Dosya Sorumlusu',
} as const;
const { CEO, GMY, ASISTAN, TID, SPI, HRU, TOD, OPM, TM, BIU, HUU, RU, IKU, IIU, KU, MFU, MPG, PYU, TDU, DS } = R;
const MALI4 = [CEO, GMY, TID, MFU];

/** EKS-6 (CEO 19.12.2026): haric, kişinin Muhasebe ve Finans ekranındaki sekmelere taşınan bölümlerdir (MF_TASINAN); bu sayfada tekrar edilmez. */
/** GMYB-T4 (CEO 21.12.2026): Operasyon Haritası Genel Müdür Yardımcısında Bugün yerine bu sayfadadır; diğer rollerde haric ile gizlenir (Panel.tsx). Uç noktası her LGM rolüne açıktır, rol listesi yoktur. */
export function MaliBolumler({ haric }: { haric?: readonly string[] } = {}) {
  return <KonuSayfasi baslik="Göstergeler ve Bütçe" sayfa="ticgosterge" haric={haric} yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği mali bölümler listelenir." bolumler={[
    { b: 'Göstergeler ve Bütçe Özeti', el: <GostergelerButce />, roller: [CEO, GMY, TID] },
    { b: 'Sigorta Mutabakat Raporları', el: <MutabakatRaporlari />, roller: [TID, MFU] },
    { b: 'Mali Hareketler', el: <MaliHareketler />, roller: MALI4 }, // YG-850
    { b: 'Ön Muhasebe', el: <OnMuhasebe />, roller: MALI4 }, // YG-1080, YG-917
    { b: 'Aylık Mutabakat', el: <AylikMutabakat />, roller: MALI4, acik: true },
    { b: 'Atama Bekleyenler', el: <TicariAtamaBekleyenler />, roller: [TID] },
    { b: 'Sigorta Toplu Ödemesi', el: <TopluOdeme />, roller: [MFU] },
    { b: 'KDV İade Dosyaları', el: <KdvIade />, roller: [TID, MFU], acik: true },
    { b: '13 Haftalık Nakit Tahmini ve Sigortacı Kârlılığı', el: <NakitTahmini />, roller: MALI4, acik: true },
    { b: 'Ön Muhasebe Raporları', el: <OnMuhasebeRaporlari />, roller: MALI4, acik: true },
    { b: 'YATONET 360 İşletme Giderleri', el: <IsletmeGideri />, roller: [CEO, GMY, TID, BIU, MFU], acik: true },
    { b: 'Teslim Edilecek Fiş Asılları', el: <FisAsliTeslim />, roller: [MFU] },
    { b: 'Bütçe Dönemi', el: <ButceDonemi />, roller: [CEO, GMY, TID, SPI, HRU, TOD, BIU, IKU, MFU] },
    { b: 'Kurumsal Belgeler', el: <KurumBelgeleri />, roller: [CEO, GMY, TID, HRU, MFU, PYU] },
    { b: 'IBAN Teyidi', el: <IbanTeyit />, roller: [MFU] },
    { b: 'Operasyon Haritası', el: <DosyaHaritasi />, acik: true }, // GMYB-T4
  ]} />;
}

export function SistemAyarlari() {
  // EKSD-40 (CEO 22.12.2026): bekleyen katalog önerisi ve yetki matrisi talebi bölüm başlığında "n Bekleyen" rozetiyle ve Sıradaki Adım satırında; kuyruk sayısı yalnız sunucunun açtığı rolde okunur.
  const c = useContext(OturumBaglami); const [kuyruk, setKuyruk] = useState(0);
  const kuyrukRolu = (c?.roller ?? []).some((r) => r === TID || r === TM || r === OPM);
  useEffect(() => { if (kuyrukRolu) void istek<{ durum: string }[]>('/katalog-gelistirme?durum=Kuyrukta').then((l) => setKuyruk(l.length)).catch(() => setKuyruk(0)); }, [kuyrukRolu]);
  const bekleyen = { ...bekleyenSayilari(c?.kartlar ?? [], 'ayarlar'), ...(kuyruk ? { 'Kartela Önerileri': kuyruk } : {}) };
  return <KonuSayfasi baslik="Sistem Ayarları ve Parametreler" sayfa="ayarlar" bekleyen={bekleyen} yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği veya değiştirebildiği ayarlar listelenir. Değişiklik yetkili rolün onayıyla yürürlüğe girer." bolumler={[
    { b: 'Şirket Bilgileri', el: <SirketBilgileri /> }, // TN-23: personel görür, CEO girer
    { b: 'Banka Hesapları', el: <BankaHesaplari />, roller: MALI4 }, // HSP-1
    { b: 'Mali Parametreler', el: <MaliParametreler />, roller: [CEO, GMY, TID, TOD] },
    { b: 'Onay Yetkisi', el: <OnayYetkisi tum /> }, // YAP-2: kişiye özel onay limitleri; CEO tanımlar
    { b: 'Kartela Maliyetleri', el: <KartelaMaliyet />, roller: [CEO, TID] },
    { b: 'Kartela Önerileri', el: <KartelaOnerileri />, roller: [OPM, TM, TID] }, // FKL-K6: Diğer kalemlerine program branş önerir; Operasyon Müdürü ve Teknik Müdür ortak onaylar
    { b: 'Katalog Geliştirme Kuyruğu', el: <KatalogKuyrugu />, roller: [TID, TM, OPM] }, // YG-662; EKSD-40: rozetli kapalı bölüm
    { b: 'Resmî / Klas Onayı Etiketi', el: <KartelaResmiEtiket />, roller: [TM] },
    { b: 'Gösterge Ölçüm Kapsamı', el: <OlcumKapsami />, roller: [CEO, GMY, HRU, IKU], acik: true }, // TN-18
    { b: 'Yetki Matrisi', el: <YetkiMatrisi />, roller: [TID, BIU] }, // EKSD-40: rozetli kapalı bölüm
    { b: 'Arayüz Metinleri (İngilizce)', el: <ArayuzMetni />, roller: [CEO, TID, BIU] },
    { b: 'Bölge Katsayıları', el: <BolgeKatsayisi />, roller: [CEO, GMY, TID], acik: true },
    { b: 'Veri Sözlüğü', el: <VeriSozlugu />, acik: true },
    { b: 'Görev Türü Eşikleri', el: <GorevEsikleri />, roller: [CEO, GMY, OPM], acik: true },
    { b: 'Kartela İşçilik Normu ve Fire Oranı', el: <KartelaNorm />, roller: [CEO, TID, TOD, TM], acik: true },
    { b: 'Branş ve İşlem Kataloğu', el: <IslemKatalogu />, acik: true },
    { b: 'Belge Kataloğu (Ek II)', el: <FormKatalogu />, acik: true },
    { b: 'Metin Kütüphanesi', el: <SablonMetinleri />, acik: true },
    { b: 'Durum Sözlüğü', el: <DurumSozlugu />, acik: true },
    { b: 'İş Kuralları', el: <IsKurallari />, acik: true }, // YG-1366
    { b: 'Resmî Tatil ve Arife Takvimi', el: <TatilTakvimi /> },
    { b: 'Sözleşme Şartları', el: <SozlesmeSureleri />, roller: [MPG, TID] }, // F5-M4 (CEO 27.12.2026): sol menüden bu sayfaya taşındı; erişim menuKurgusu.ts KONU_ROLLERI.sozsure ile aynı
    { b: 'Karne Parametreleri', el: <KarneParametreleri />, roller: [TOD] }, // F5-M4: sol menüden bu sayfaya taşındı; erişim değişmedi
  ]} />;
}

export function BilgiGuvenligiBT() {
  const BT2 = [TID, BIU];
  return <KonuSayfasi baslik="Bilgi Güvenliği ve BT" sayfa="bt" yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği güvenlik ve sistem bölümleri listelenir." bolumler={[
    { b: 'Güvenlik Alarmları', el: <Guvenlik />, roller: BT2 },
    { b: 'Problem ve Denetim Bulguları', el: <ProblemBulgu />, roller: [TID, HRU, BIU, RU], acik: true },
    { b: 'Erişim Envanteri', el: <ErisimEnvanteri />, roller: BT2, acik: true },
    { b: 'Değişiklik Biletleri', el: <DegisiklikBiletleri />, roller: [BIU], acik: true },
    { b: 'Sistem Öz Denetimi', el: <OzDenetim />, roller: BT2, acik: true },
    { b: 'Erişim Kapatma', el: <ErisimKapatma />, roller: BT2, acik: true },
    { b: 'Gerçek Geri Yükleme Kaydı', el: <GeriYukleme />, roller: [BIU], acik: true },
    { b: 'Yedek İşlemi Talebi', el: <YedekIslemTalebi />, roller: [BIU], acik: true },
    { b: 'E-posta Hesapları', el: <EpostaHesaplari />, roller: [BIU, TID], acik: true }, // YG-3045
    { b: 'Entegrasyonlar', el: <Entegrasyonlar />, roller: [CEO, GMY, TID, HRU, BIU], acik: true },
    { b: 'Sağlayıcı Bağlantıları', el: <SaglayiciBaglantilari />, roller: [CEO, GMY, TID, HRU, BIU], acik: true },
    { b: 'Santral Dahilileri', el: <SantralDahilileri />, roller: [BIU], acik: true },
    { b: 'Entegrasyon Karantinası', el: <EntegrasyonKarantina />, roller: BT2, acik: true },
    { b: 'Toplu Veri Düzeltme', el: <TopluDuzeltme />, roller: [CEO, TID, BIU], acik: true },
    { b: 'Kesinti ve Platform Dışı İşlem', el: <Kesinti kapsam="yonetim" />, roller: BT2, acik: true }, // EKS-4: kesinti yönetimi tek yerde (sunucuda yöneten roller)
    { b: 'Sürüm ve Test Kayıtları', el: <SurumHizmet />, roller: BT2 },
    { b: 'Veri Profilleme', el: <VeriProfili />, roller: [CEO, GMY, TID, SPI, HRU, BIU], acik: true },
    { b: 'Sistem İzleme', el: <SistemIzleme />, roller: [CEO, GMY, TID, BIU], acik: true },
    { b: 'Entegrasyon Envanteri', el: <EntegrasyonEnvanteri />, roller: [CEO, GMY, TID, HRU, BIU, MFU], acik: true },
    { b: 'Süreklilik Testleri ve Alt Ortam Verisi', el: <SureklilikOrtam />, roller: BT2, acik: true },
  ]} />;
}

export function HukukUyumDenetim() {
  return <KonuSayfasi baslik="Hukuk, Uyum ve Denetim" sayfa="hukuk" yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği hukuk, uyum ve denetim bölümleri listelenir." bolumler={[
    { b: 'Kişisel Veri Envanteri', el: <VeriEnvanteri />, roller: [HRU, HUU], acik: true },
    { b: 'İç Denetim', el: <IcDenetim />, roller: [CEO, RU], acik: true },
    { b: 'Kilit Roller', el: <KilitRoller />, roller: [CEO, GMY, TID, SPI, HRU, TOD], acik: true },
    { b: 'İç Denetim Planı ve Bulgu Takibi', el: <DenetimPlani />, roller: [CEO, RU], acik: true },
    { b: 'Resmî Gazete Taraması', el: <ResmiGazete />, roller: [HRU, HUU], acik: true },
    { b: 'Sabit Hukuki Metinler', el: <HukukiMetinler />, roller: [CEO, HRU, HUU], acik: true },
    { b: 'Onay Gerekçe Metinleri', el: <NedenMetinleri />, roller: [HRU, HUU] },
    { b: 'İç Denetim Örneklemi', el: <IcDenetimOrneklem />, roller: [RU], acik: true },
    { b: 'Mevzuat Uyum Matrisi', el: <UyumMatrisi />, roller: [CEO, GMY, HRU, HUU, RU], acik: true },
    { b: 'Sözleşme Takibi', el: <SozlesmeTakip />, roller: [CEO, GMY, HRU, OPM, TM, IIU, MPG, PYU, TDU], acik: true },
    { b: 'Menfaat Bildirimleri', el: <MenfaatListesi />, roller: [HRU] },
    { b: 'Yasal Ayıp ve Rücu Kayıtları', el: <YasalAyipRaporu />, roller: [CEO, GMY, TID, SPI, HRU, TOD] },
  ]} />;
}

/** GMYB-T5 (CEO 21.12.2026): ekibin 7 Günlük Konum Planı Genel Müdür Yardımcısı ve CEO'da Bugün yerine bu sayfadadır; diğer rollerde haric ile gizlenir (Panel.tsx). Uç noktası her LGM rolüne açıktır, rol listesi yoktur. */
export function YonetimRaporlar({ haric }: { haric?: readonly string[] } = {}) {
  return <KonuSayfasi baslik="Yönetim ve Raporlar" sayfa="yonetim" haric={haric} yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği rapor ve göstergeler listelenir." bolumler={[
    { b: 'CEO Yazışmaları', el: <CeoYazisma />, roller: [CEO, ASISTAN], acik: true }, // YG-961: CEO Asistanı
    { b: 'Toplu Dışa Aktarma', el: <DisaAktarim />, roller: [CEO, GMY, TID, SPI, HRU, TOD, OPM, TM], acik: true },
    { b: 'Yönetim Panosu', el: <YonetimPanosu />, roller: [CEO, GMY, ASISTAN, TID, SPI, HRU, TOD, OPM, TM], acik: true },
    { b: 'Aylık Yönetim Raporu', el: <YonetimRaporu />, roller: MALI4, acik: true },
    { b: 'Firma Haritası', el: <FirmaHaritasi />, acik: true },
    { b: 'Operasyon Haritası', el: <OperasyonHaritasi />, acik: true },
    { b: 'Yönetim Raporu Ekleri', el: <YonetimEkleri />, roller: [CEO, GMY, TID, SPI, MFU], acik: true },
    { b: 'Rapor ve Gösterge Kataloğu', el: <RaporKatalogu />, roller: [CEO, GMY, TID, SPI, HRU, TOD, OPM, BIU, MFU], acik: true },
    { b: 'Süre ve Sapma Analizi', el: <Analiz />, roller: [CEO, GMY, TID, SPI, HRU, TOD, OPM, TM, BIU, KU, MFU, PYU], acik: true },
    { b: 'Sigortacı Aylık Performans Raporları', el: <SigortaPerformans />, roller: [CEO, GMY, TID, SPI, MPG], acik: true },
    { b: 'Satış Görüşmeleri', el: <SatisGorusmeleri />, roller: [CEO, GMY, TID, MPG], acik: true },
    { b: 'Yönetim Değerlendirmesi Girdi Seti', el: <YonetimDegerlendirmesi />, roller: [CEO, GMY, SPI, HRU], acik: true },
    { b: 'Kapasite Analizi', el: <Kapasite />, roller: [CEO, GMY, SPI, TOD, OPM, TM, PYU], acik: true },
    { b: 'Veri Kalitesi', el: <VeriKalitesi />, roller: [CEO, GMY, TID, SPI, TOD, OPM, BIU, MFU, PYU, TDU, DS], acik: true },
    { b: 'Sahiplik ve Devir', el: <SahiplikDevri />, acik: true },
    { b: 'Firma Kapsama Raporu', el: <FirmaKapsamaRaporu />, roller: [CEO, GMY, SPI, PYU] },
    { b: '7 Günlük Konum Planı', el: <KonumPlani />, acik: true }, // GMYB-T5
  ]} />;
}

export function InsanKaynaklariIdari() {
  const { yap, Mesaj } = useYap(() => undefined);
  return <KonuSayfasi baslik="İnsan Kaynakları ve İdari İşler" sayfa="ik" yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği personel ve idari işler bölümleri listelenir." ust={<Mesaj />} bolumler={[
    { b: 'İkiz Görev ve Geçici Vekil Atamaları', el: <IkizGorevler tum />, acik: true }, // ROL-1: tüm ikiz görev atamaları
    { b: 'İnsan Kaynakları Yönetimi', el: <IkYonetimi yap={yap} />, roller: [IKU] },
    { b: 'İdari İşler', el: <IdariAna />, roller: [IIU] },
    { b: 'Köprü, Tünel ve Otoyol Geçiş Ücretleri', el: <GecisUcretleri />, acik: true }, // SYH-1A
    { b: 'Ücret Bandı ve Teklifleri', el: <UcretBandi />, roller: [CEO, GMY, TID], acik: true },
    { b: 'Demirbaş ve Cihazlar', el: <Varliklar />, roller: [IIU], acik: true },
  ]} />;
}

export function MusteriPaydas() {
  const { yap, Mesaj } = useYap(() => undefined);
  return <KonuSayfasi baslik="Müşteri ve Paydaş" sayfa="paydas" yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği müşteri ve paydaş bölümleri listelenir." ust={<Mesaj />} bolumler={[
    { b: 'Kurumsal Müşteri Yetkilileri ve Onay Adresleri', el: <KurumsalEk2 yap={yap} />, roller: [MPG] },
    { b: 'Firma Poliçe Listesi', el: <PoliceListesi />, roller: [GMY, SPI, PYU] },
    { b: 'Memnuniyet Görüşmeleri', el: <MemnuniyetGorusme />, roller: [MPG] },
    { b: 'Müşteri Ana Kaydı', el: <MusteriAnaKaydi />, roller: [OPM, MPG, DS], acik: true },
    { b: 'Kurumsal İletişim Talepleri', el: <KurumTalepleri />, roller: [SPI, PYU], acik: true },
    { b: 'Gelen Talepler', el: <GelenTalepler />, roller: [MPG], acik: true },
    { b: 'Paydaş Kayıtları', el: <Paydaslar />, roller: [SPI, MPG, PYU] },
    { b: 'Sigorta ve Panel', el: <SigortaPanel />, roller: [CEO, GMY, SPI, HRU, MPG], acik: true },
    { b: 'Yurt Dışı Yerel Firma Talepleri', el: <YurtDisiFirmaTalebi />, roller: [CEO, GMY, SPI, HRU, OPM, PYU] },
  ]} />;
}

export function DosyaArsivi() {
  return (
    <>
      
      <ArsivListesi />
    </>
  );
}

/** YG-920: taslak masraf fişleri; kalan giriş günü ve "Onaya Gönder". */
function MasrafTaslaklari({ yenile, yap }: { yenile: number; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> | void }) {
  const [l, setL] = useState<{ kimlik: string; masraf_turu: string; fis_tarihi: string; belge_ozeti: string; odenecek_eur: string; kalan_gun: number; son_teslim?: string }[]>([]); const [n, setN] = useState(0);
  useEffect(() => { void istek<typeof l>('/masraf/taslaklarim').then(setL).catch(() => setL([])); }, [yenile, n]);
  if (!l.length) return null;
  return <><Bolum b="Taslak Fişlerim" />{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Masraf Türü</th><th className="sut-dar">Belge Tarihi</th><th>Belge Özeti</th><th className="tutar">Ödenecek</th><th className="sut-dar">Giriş Süresi</th><th className="sut-dar">Son Teslim</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Masraf Türü" className="sut-dar"><b>{x.masraf_turu}</b></td><td data-ad="Belge Tarihi" className="sut-dar">{x.fis_tarihi.split('-').reverse().join('.')}</td><td data-ad="Belge Özeti">{x.belge_ozeti}</td><td data-ad="Ödenecek" className="tutar">{eur(Number(x.odenecek_eur))}</td><td data-ad="Giriş Süresi" className="sut-dar"><em className={`rozet ${x.kalan_gun >= 0 ? 'sari' : 'kirmizi'}`}>{x.kalan_gun >= 0 ? `Girişe ${x.kalan_gun} Gün Kaldı` : 'Giriş Süresi Doldu'}</em></td><td data-ad="Son Teslim" className="sut-dar">{x.son_teslim ? `${x.son_teslim.split('-').reverse().join('.')} 12:00` : '—'}</td><td className="sut-dar">
    <OnayaGonder rol="Birim Amiriniz" className="btn2 kucuk" disabled={x.kalan_gun < 0} onClick={() => void yap(() => istek(`/masraf/${x.kimlik}/gonder`, {}).then(() => { setN(n + 1); return { uyari: 'Fiş onaya gönderildi.' }; }))}>Onaya Gönder</OnayaGonder></td></tr>)}</tbody></STablo></div>}</>;
}

/** YG-234: bant dışı kalemde gerekçeli Ticari İşler Direktörü onayı. */
function BantOnayi({ teklif, yap }: { teklif: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> | void }) {
  const [g, setG] = useTaslakDurum(`bant:${teklif}`, 'g', ''); // TST-E
  return <><BantAraligi teklif={teklif} /><label htmlFor={`bo-${teklif}`}>Bant Dışı Gerekçesi</label><input required id={`bo-${teklif}`} value={g} onChange={(e) => setG(e.target.value)} /><button className="btn2 kucuk ertele" disabled={!g.trim()} onClick={() => void yap(() => istek(`/teklif/${teklif}/bant-onayi`, { gerekce: g }).then((x) => { taslakTemizle(`bant:${teklif}`); return x; }), 'Onay talebi gönderildi.')}>Bant Dışı Onayı İste</button></>;
}

/** YG-1493: WhatsApp dahil beyan; 8 saatten geç kayıt bildirilir. */
/** YG-220: sistem erişimi olmayan yat sahibinin ıslak imzalı teklif kararı; telefonla verilen onay kaydedilmez. */
function IslakImzaKarari({ dosya, teklif, yap }: { dosya: string; teklif: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> | void }) {
  const [ac, setAc] = useState(false); const [karar, setKarar] = useState('Onaylandı'); const [belge, setBelge] = useState(''); const [gerekce, setGerekce] = useState(''); const [tarih, setTarih] = useState(''); const [erken, setErken] = useState(false);
  if (!ac) return <button className="btn2 kucuk birincil" onClick={() => setAc(true)}>Islak İmzalı Kararı Kaydet</button>;
  return <div className="tam">
    <Aciklama>Yalnız yat sahibinin sisteme erişimi yoksa kullanılır. Telefonla verilen onay geçerli değildir.</Aciklama>
    <label htmlFor={`ii-k-${teklif}`}>Karar</label><select id={`ii-k-${teklif}`} value={karar} onChange={(e) => setKarar(e.target.value)}><option>Onaylandı</option><option>Reddedildi</option></select>
    <label htmlFor={`ii-g-${teklif}`}>Sisteme Erişememe Nedeni</label><input required id={`ii-g-${teklif}`} value={gerekce} onChange={(e) => setGerekce(e.target.value)} />
    <label htmlFor={`ii-t-${teklif}`}>İmza Tarihi</label><input required id={`ii-t-${teklif}`} type="datetime-local" value={tarih} onChange={(e) => setTarih(e.target.value)} />
    <BelgeSec ad="Islak İmzalı Taranmış Teklif" bagTuru="Dosya" bagKimligi={dosya} deger={belge} sec={setBelge} />
    {karar === 'Onaylandı' && <label className="kutu"><input type="checkbox" checked={erken} onChange={(e) => setErken(e.target.checked)} /><span>İmzalı belgede cayma süresi içinde işe başlanması onayı var</span></label>}
    <EksikSatiri eylem="Kaydedilemez" eksik={[!belge && 'Islak İmzalı Taranmış Teklif', !gerekce.trim() && 'Sisteme Erişememe Nedeni', !tarih && 'İmza Tarihi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!belge || !gerekce.trim() || !tarih} onClick={() => void yap(() => istek(`/teklif/${teklif}/islak-imza`, { karar, belge, gerekce, imzaTarihi: isoZaman(tarih), erkenIfa: karar === 'Onaylandı' && erken }).then(() => setAc(false)), 'Islak imzalı karar kaydedildi.')}>Kaydet</button>
  </div>;
}

function CaymaKaydi({ teklif, yap }: { teklif: string; yap: (f: () => Promise<any>, tamam?: string) => Promise<void> | void }) {
  const [z, setZ] = useState('');
  return <><label htmlFor={`ck-${teklif}`}>Cayma Beyanının Geldiği Zaman</label><input required id={`ck-${teklif}`} type="datetime-local" value={z} onChange={(e) => setZ(e.target.value)} /><button className="btn2 kucuk evet" disabled={!z} onClick={() => void yap(() => istek(`/teklif/${teklif}/cayma`, { beyanZamani: isoZaman(z) }), 'Cayma kaydedildi.')}>Cayma Beyanını Kaydet</button></>;
}

/** YG-304: kapsamaya göre süzülmüş liste; seçim kişidedir, fiyat ve mesafe sıralamaya girmez. */
const KATMANLAR = ['Bölge', 'Komşu', 'Mobil Ekip', 'Ulusal'] as const;
const KATMAN_NOTU: Record<string, string> = { 'Bölge': 'Dosyanın bölgesindeki firmalar listeleniyor.', 'Komşu': 'Bölge ve komşu bölgelerdeki firmalar listeleniyor; varış süresi ve yol maliyeti artabilir.', 'Mobil Ekip': 'Bölge, komşu bölgeler ve mobil ekipler listeleniyor; mobil ekipte yol ve konaklama maliyeti doğabilir.', 'Ulusal': 'Ülke genelindeki tüm firmalar listeleniyor; varış süresi ve maliyet en yüksektir.' };

/**
 * BRN-1 (CEO 29.12.2026): firma önerisi. Branşlar isteğe bağlı çoklu seçimdir (her seçenekte bölgedeki yetkin firma sayısı); seçince uygun firmalar kendiliğinden listelenir
 * (önce uygun olanlar, sonra engelli olanlar gerekçesiyle). Tek süzgeç "Yalnız uygun olanlar" (belge geçerli ve kapasite uygun); "Aramayı Genişlet" Bölge → Komşu → Mobil
 * Ekip → Ulusal sırasıyla genişletir. Keşif iş emrinde olası branşlar ihbar özeti, bulgular ve hasar bölgesinden önceden seçilir (değiştirilebilir). YG-1539 katmanları korunur.
 */
/** BRN-1 firma aday listesi; SDL-K10: dosya açılışında (Dosya Ekibini Ata) ve Teknik Müdürün Firmayı Değiştir işleminde de kullanılır. */
export function FirmaAdaylari({ dosya, sec, tur, tumListe = false }: { dosya: string; sec: (k: string, ad: string) => void; tur: string; tumListe?: boolean }) {
  const [br, setBr] = useState<{ kod: string; ad: string; bolgeFirma: number }[]>([]); const [secili, setSecili] = useState<string[]>([]); const [oneri, setOneri] = useState<string[]>([]);
  const [l, setL] = useState<{ kimlik: string; ticari_unvan: string; kapsama: string; katman: string; branslar?: string[]; bolgeDisi: boolean; sonuc: string; engeller: string[]; uyarilar: string[] }[] | null>(null); const [h, setH] = useState('');
  const [uygun, setUygun] = useState(false); const [katman, setKatman] = useState(0); const onSecildi = useRef(false);
  useEffect(() => { void istek<{ branslar: typeof br; oneri: string[] }>(`/dosya/${dosya}/firma-branslari`).then((r) => { setBr(r.branslar); setOneri(r.oneri); }).catch(() => setBr([])); }, [dosya]);
  // Keşif iş emrinde önerilen branşlar bir kez önceden seçilir; kullanıcı değiştirebilir.
  useEffect(() => { if (tur === 'KN' && !onSecildi.current && oneri.length && !secili.length) { onSecildi.current = true; setSecili(oneri); } }, [tur, oneri]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!secili.length) { setL(null); return; }
    const t = setTimeout(() => { setH(''); void istek<NonNullable<typeof l>>(`/dosya/${dosya}/firma-adaylari?brans=${encodeURIComponent(secili.join(','))}&katman=${encodeURIComponent(KATMANLAR[katman]!)}${uygun ? '&yalnizUygun=1' : ''}`).then(setL).catch((e) => setH(e.message)); }, 300);
    return () => clearTimeout(t);
  }, [dosya, secili.join(','), katman, uygun]); // eslint-disable-line react-hooks/exhaustive-deps
  const ad = (k: string) => br.find((x) => x.kod === k)?.ad ?? k;
  return <div className="firma-adaylari">
    <label htmlFor={`fa-${dosya}`}>Branş <span className="istege-bagli">(İsteğe Bağlı)</span> <SoruIpucu metin="Yapılacak işin branşlarını seçiniz; seçtikçe uygun firmalar aşağıda listelenir. Keşif iş emrinde olası branşlar ihbar ve bulgulardan önceden seçilir; değiştirebilirsiniz. Firma listede yoksa Aramayı Genişlet ile komşu bölgeleri, mobil ve ulusal ekipleri ekleyiniz." etiket="Firma Önerisi Nasıl Çalışır" /></label>
    {/* CEO 31.12.2026: seçilen branşlar alt alta binmeyen, sarılan çipler; kaldır düğmesi çipin içinde */}{secili.length > 0 && <div className="brans-cipleri">{secili.map((k) => <span key={k} className="brans-cip">{ad(k)} <button type="button" className="bc-kaldir" aria-label={`${ad(k)} Branşını Kaldır`} onClick={() => setSecili(secili.filter((x) => x !== k))}>×</button></span>)}</div>}
    <select id={`fa-${dosya}`} value="" onChange={(e) => { if (e.target.value) setSecili([...secili, e.target.value]); }}><option value="">{secili.length ? 'Başka Branş Ekle' : 'Branş Seçiniz'}</option>
      {br.filter((x) => !secili.includes(x.kod)).map((x) => <option key={x.kod} value={x.kod}>{x.ad} · bölgede {x.bolgeFirma} yetkin firma</option>)}</select>
    {secili.length > 0 && <>
      <label className="kutu"><input type="checkbox" checked={uygun} onChange={(e) => setUygun(e.target.checked)} /><span>Yalnız Uygun Olanlar</span></label>
      <Aciklama>{`Katman: ${ay(KATMANLAR.slice(0, katman + 1).join(' + '))}. ${ay(KATMAN_NOTU[KATMANLAR[katman]!])}`}</Aciklama>
      {katman < KATMANLAR.length - 1 && <div className="dugmeler"><button type="button" className="btn2 kucuk ertele" onClick={() => setKatman(katman + 1)}>Aramayı Genişlet</button></div>}
    </>}
    {!secili.length && <Aciklama>Branş seçince uygun firmalar burada listelenir.</Aciklama>}
    <SonucSatiri hata={h} />{l && l.length === 0 && <Bos m="Seçilen branşlarda bu katmanda yetkin firma bulunmamaktadır." adim={`${katman < KATMANLAR.length - 1 ? 'Aramayı Genişlet ile bir sonraki katmanı ekleyiniz.' : 'Başka branş seçiniz veya Firma Yönetimi Müdüründen firma ağının genişletilmesini isteyiniz.'}${tumListe ? ' Yukarıdaki Firma (Tüm Firmalar) listesi branş yetkinliğine bakmaz; oradan seçerseniz gerekçeyi yazınız.' : ''}`} />}{/* U1-026: aday listesi ile tüm firmalar listesi çelişkili görünmesin */}
    {l && l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Firma</th><th className="sut-dar">Katman</th><th className="tutar">Mesafe</th><th className="sut-dar">Sonuç</th><th>Engel ve Uyarılar</th><th>İşlem</th></tr></thead><tbody>{l.map((f) => <tr key={f.kimlik}><td data-ad="Firma"><b>{f.ticari_unvan}</b>{f.branslar && secili.length > 1 && <div className="ince">{f.branslar.map(ad).join(', ')}</div>}</td><td data-ad="Katman" className="sut-dar">{f.katman}</td><td data-ad="Mesafe" className="tutar">{(f as { mesafeKm?: number | null }).mesafeKm != null ? `${(f as { mesafeKm?: number }).mesafeKm} km` : '—'}</td><td data-ad="Sonuç" className="sut-dar"><em className={`rozet ${durumRenk(f.sonuc)}`}>{f.sonuc}</em></td><td data-ad="Engel ve Uyarılar">{f.bolgeDisi || (f as { planlananGecikme?: boolean }).planlananGecikme || (f as { varisAsimi?: boolean }).varisAsimi ? <em className="rozet sari">Dikkat</em> : null}{[...f.engeller, ...f.uyarilar].length ? ` ${[...f.engeller, ...f.uyarilar].join(' ')}` : (f.bolgeDisi || (f as { planlananGecikme?: boolean }).planlananGecikme || (f as { varisAsimi?: boolean }).varisAsimi ? '' : '—')}</td><td data-ad="İşlem">{f.sonuc !== 'Ret' && <button className="btn2 kucuk birincil cerceve" onClick={() => sec(f.kimlik, f.ticari_unvan)}>Seç</button>}{f.sonuc === 'Ret' && f.engeller.some((e) => /kapasite/i.test(e)) && <KapasiteIstisnaIste dosya={dosya} firma={f.kimlik} />}</td></tr>)}</tbody></STablo></div>}</div>;
}

/** YG-1070, D-135: Ek-2 kaydı; her kayıt yeni sürüm, sınır kuruma yansır; PDF kayıttan üretilir. */
export function KurumsalEk2({ yap }: { yap: (f: () => Promise<any>, tamam?: string) => Promise<void> | void }) {
  const [l, setL] = useState<{ kimlik: string; unvan: string; surum: number | null; onayda?: boolean }[]>([]); const [k, setK] = useState('');
  const [f, setF] = useState({ muhatapAd: '', muhatapIl: '', kapsamAd: '', kapsamIl: '', fiyatAd: '', fiyatIl: '', limit: '', teslimAd: '', teslimIl: '', teslimBelge: '', kaptanAd: '', kaptanIl: '', kaptanLimit: '', lgmAd: '', lgmIl: '', dayanak: '', gunluk: '', resmi: '', yatlar: '', bitis: '' }); const [b, setB] = useState<string[]>([]);
  const yk = () => istek<typeof l>('/kurumsal-kurumlar').then(setL);
  useEffect(() => { void yk().catch(() => setL([])); }, []);
  if (!l.length) return <Blok baslik="Kurumsal Müşteri Yetkilileri ve Onay Adresleri"><Bos m="Tanımlı kurumsal müşteri bulunmamaktadır." adim="Kurumsal müşteriyi Sigortacı Yetkilileri ve Onay Adresleri menüsündeki Kurumsal Müşteri Tanımı bölümünde tanımladığınızda yetkili ve onay adresi tablosu burada hazırlanır." /></Blok>; // CEO 15.12.2026: boşken yönlendirme
  const A = (a: keyof typeof f, et: string) => <><label htmlFor={`e2-${a}`}>{et}</label><input id={`e2-${a}`} value={f[a]} onChange={(e) => setF({ ...f, [a]: e.target.value })} /></>;
  const sayi = (x: string) => (x.trim() ? sayiOku(x) : undefined);
  return <Blok baslik="Kurumsal Müşteri Yetkilileri ve Onay Adresleri"><label htmlFor="e2-k">Kurum</label><select id="e2-k" value={k} onChange={(e) => setK(e.target.value)}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.unvan}{x.surum ? ` · Sürüm ${x.surum}` : ''}{x.onayda ? ' · Temsilci onayı bekleniyor' : ''}</option>)}</select>
    {k && <><div className="dugmeler"><button className="btn2 kucuk" onClick={() => void istek<Partial<typeof f>>(`/kurumsal-kurum/${k}/ek2-taslak`).then((t) => setF({ ...f, ...t })).catch((e) => yap(() => Promise.reject(e)))}>Yetki Kayıtlarından Doldur</button></div>{/* YG-1449 */}{A('muhatapAd', 'Müşteri Sözleşme Muhatabı')}{A('muhatapIl', 'E-posta / KEP / Telefon')}{A('kapsamAd', 'Teknik Kapsam Onayı')}{A('kapsamIl', 'E-posta / KEP / Telefon')}{A('fiyatAd', 'Fiyat ve Ödeme Onayı')}{A('fiyatIl', 'E-posta / KEP / Telefon')}{A('limit', 'Üst Limit (EUR)')}{A('teslimAd', 'Yat Teslim/İade Yetkilisi')}{A('teslimIl', 'E-posta / KEP / Telefon')}{A('teslimBelge', 'Yetki Belgesi')}{A('kaptanAd', 'Yatın Kaptanı / Yat Yetkilisi (yetki yoksa boş)')}{A('kaptanIl', 'E-posta / KEP / Telefon')}{A('kaptanLimit', 'Kaptan Üst Limiti (EUR)')}{A('lgmAd', 'Hizmet Sağlayıcı Muhatabı')}{A('lgmIl', 'E-posta / KEP / Telefon')}{A('dayanak', 'Yetki Belgesi / İmza Sirküleri / Vekâletname')}{A('gunluk', 'Günlük Operasyon Kanalı')}{A('resmi', 'Resmî Bildirim Kanalı')}{A('yatlar', 'Kapsadığı Yatlar (Virgülle)')}{A('bitis', 'Bitiş Tarihi (YYYY-AA-GG)')}
      {['Sörveyör', 'Broker', 'Lehtar', 'Klas Kuruluşu'].map((x) => <label className="kutu" key={x}><input type="checkbox" checked={b.includes(x)} onChange={(e) => setB(e.target.checked ? [...b, x] : b.filter((z) => z !== x))} /><span>Bilgi Paylaşım İzni: {x}</span></label>)}
      <button className="btn2 evet" onClick={() => void yap(() => istek(`/kurumsal-kurum/${k}/ek2`, { satirlar: { muhatap: { ad: f.muhatapAd, iletisim: f.muhatapIl }, kapsam: { ad: f.kapsamAd, iletisim: f.kapsamIl }, fiyat: { ad: f.fiyatAd, iletisim: f.fiyatIl, limit: sayi(f.limit) }, teslim: { ad: f.teslimAd, iletisim: f.teslimIl, belge: f.teslimBelge }, kaptan: { ad: f.kaptanAd, iletisim: f.kaptanIl, limit: sayi(f.kaptanLimit) }, lgm: { ad: f.lgmAd, iletisim: f.lgmIl } }, dayanak: f.dayanak, gunluk: f.gunluk, resmi: f.resmi, yatlar: f.yatlar.split(',').map((s) => s.trim()).filter(Boolean), islemler: ['ONY-23', 'ONY-25', 'ONY-27'], bitis: f.bitis, bilgi: b }).then(yk), 'Yetkili ve onay adresi tablosu temsilcinin SMS kodlu onayına gönderildi.')}>Onay Adresleri Listesini Temsilci Onayına Gönder</button>
      {l.find((x) => x.kimlik === k)?.surum && <div className="dugmeler"><a href={`/api/kurumsal-kurum/${k}/ek2.pdf`} target="_blank" rel="noreferrer">Yetkili ve Onay Adresi Tablosu PDF (Türkçe)</a> <a href={`/api/kurumsal-kurum/${k}/ek2.pdf?dil=en`} target="_blank" rel="noreferrer">Yetkili ve Onay Adresi Tablosu PDF (İngilizce)</a></div>}</>}</Blok>;
}

/** YG-231: indirim %1–%10 tam sayı, gerekçe zorunlu; %5'e kadar Genel Müdür Yardımcısı, üzeri CEO (yetki sunucuda denetlenir). */
function TeklifIndirim({ teklif, uygular, yap }: { teklif: string; uygular: boolean; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [ac, setAc] = useState(false); const [oran, setOran] = useState(''); const [ger, setGer] = useState('');
  if (!ac) return <button className="btn2 kucuk birincil" onClick={() => setAc(true)}>İndirim</button>;
  return <span className="satir">
    <label htmlFor={`ti-o-${teklif}`}>İndirim Oranı (%)</label><input required id={`ti-o-${teklif}`} inputMode="numeric" value={oran} onChange={(x) => setOran(x.target.value)} />
    <label htmlFor={`ti-g-${teklif}`}>İndirim Gerekçesi</label><input required id={`ti-g-${teklif}`} value={ger} onChange={(x) => setGer(x.target.value)} />
    <EksikSatiri eylem="İndirim talep edilemez" eksik={[!oran && 'İndirim Oranı (%)', !ger.trim() && 'İndirim Gerekçesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!oran || !ger.trim()} onClick={() => void yap(() => istek(`/teklif/${teklif}/indirim-talebi`, { oran: sayiOku(oran, false), gerekce: ger }), 'İndirim talebi onaya gönderildi.').then(() => setAc(false))}>Talep Et (Muhasebe ve Finans Uzmanı)</button>
    {uygular && <button className="btn2 kucuk evet" disabled={!oran || !ger.trim()} onClick={() => void yap(() => istek(`/teklif/${teklif}/indirim`, { oran: sayiOku(oran, false), gerekce: ger }), 'İndirim uygulandı.').then(() => setAc(false))}>Uygula (GMY / CEO)</button>}
  </span>;
}

/** YG-233: kartelalı kalemde satış fiyatı ve izin verilen aralık (alt – üst) Türkçe sayı biçimiyle. */
function BantAraligi({ teklif }: { teklif: string }) {
  const [l, setL] = useState<{ sira_no: number; aciklama: string; ana_brans?: string | null; alt_brans?: string | null; tali_brans?: string | null; birim_satis_fiyati_eur: string; bant_alt_eur: string | null; bant_ust_eur: string | null; bant_disi: boolean; alt_banda_tasindi?: boolean }[]>([]);
  useEffect(() => { void istek<{ kalemler: typeof l }>(`/teklif/${teklif}`).then((x) => setL(x.kalemler)).catch(() => setL([])); }, [teklif]);
  const s = (x: string) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <>{l.filter((k) => k.bant_alt_eur !== null && k.bant_ust_eur !== null).map((k) => <div key={k.sira_no} className={k.bant_disi ? 'uyari' : undefined}>{k.ana_brans ? `${k.ana_brans} / ${k.alt_brans} / ${k.tali_brans} · ` : ''}{k.aciklama} · Birim Satış: {s(k.birim_satis_fiyati_eur)} · Aralık: {s(k.bant_alt_eur!)} - {s(k.bant_ust_eur!)} EUR{k.alt_banda_tasindi ? ' · Alt banda taşındı' : ''}</div>)}</>;
}

/** YG-1705, YG-1704: birlikte yazılmayan kartela kalemleri taslak teklifte sarı uyarıyla gösterilir. */
function KartelaUyari({ teklif }: { teklif: string }) {
  const [l, setL] = useState<{ grup: string; not: string }[]>([]);
  useEffect(() => { void istek<{ uyarilar?: { grup: string; not: string }[] }>(`/teklif/${teklif}`).then((x) => setL(x.uyarilar ?? [])).catch(() => setL([])); }, [teklif]);
  return <>{l.map((u) => <div key={u.grup} className="uyari">⚠ Birlikte yazılmaz ({u.grup}): {u.not}</div>)}</>;
}

/** YG-1024: Muhasebe ve Finans Uzmanının dosya özeti (teklif, iş emri, hakediş, fatura, teknik rapor). */
function TicariOzet({ id }: { id: string }) {
  type R = Record<string, string | number | null>;
  const [v, setV] = useState<{ teklifler: R[]; isEmirleri: R[]; hakedisler: R[]; faturalar: R[]; teknikRaporlar: R[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/dosya/${id}/ticari-ozet`).then(setV).catch(() => setV(null)); }, [id]);
  if (!v) return null;
  const e = (x: unknown) => (x == null ? '—' : eur(Number(x)));
  return <details className="ozet"><summary>Dosya Ticari Özeti</summary><Talimat b="Dosya Ticari Özeti" />
    <Bolum b="Teklifler" veriAnahtari="Ticari Özet: Teklifler" />{v.teklifler.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Teklif No</th><th className="sut-dar">Revizyon</th><th>Teklif Türü</th><th className="sut-dar">Statü</th><th className="tutar">Genel Toplam</th></tr></thead><tbody>{v.teklifler.map((x, n) => <tr key={n}><td data-ad="Teklif No" className="sut-dar"><b>{x.teklif_no}</b></td><td data-ad="Revizyon" className="sut-dar">Rev.{x.surum_no}</td><td data-ad="Teklif Türü">{x.teklif_turu}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(String(x.statu))}`}>{x.statu}</em></td><td data-ad="Genel Toplam" className="tutar">{e(x.genel_toplam_eur)}</td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Dosyada teklif hazırlandığında burada görünür." />}
    <Bolum b="İş Emirleri" veriAnahtari="Ticari Özet: İş Emirleri" />{v.isEmirleri.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">İş Emri No</th><th>İş Emri Türü</th><th className="sut-dar">Statü</th></tr></thead><tbody>{v.isEmirleri.map((x, n) => <tr key={n}><td data-ad="İş Emri No" className="sut-dar"><b>{x.is_emri_no}</b></td><td data-ad="İş Emri Türü">{x.is_emri_turu}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(String(x.statu))}`}>{x.statu}</em></td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Dosyada iş emri açıldığında burada görünür." />}
    <Bolum b="Hakedişler" veriAnahtari="Ticari Özet: Hakedişler" />{v.hakedisler.length ? <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th className="sut-dar">Hakediş No</th><th className="sut-dar">Statü</th><th className="tutar">Brüt</th><th className="tutar">Kesinti</th><th className="tutar">Net</th></tr></thead><tbody>{v.hakedisler.map((x, n) => <tr key={n}><td data-ad="Hakediş No" className="sut-dar"><b>{x.hakedis_no}</b></td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(String(x.statu))}`}>{x.statu}</em></td><td data-ad="Brüt" className="tutar">{e(x.bu_donem_brut)}</td><td data-ad="Kesinti" className="tutar">{e(x.kesinti)}</td><td data-ad="Net" className="tutar">{e(x.net)}</td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Firma hakediş gönderdiğinde burada görünür." />}
    <Bolum b="Proforma ve Faturalar" veriAnahtari="Ticari Özet: Proforma ve Faturalar" />{v.faturalar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Proforma No</th><th className="sut-dar">Fatura No</th><th className="sut-dar">Durum</th><th>Muhatap</th><th className="tutar">Toplam</th></tr></thead><tbody>{v.faturalar.map((x, n) => <tr key={n}><td data-ad="Proforma No" className="sut-dar"><b>{x.proforma_no}</b></td><td data-ad="Fatura No" className="sut-dar">{x.fatura_no || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(String(x.durum))}`}>{x.durum}</em></td><td data-ad="Muhatap">{x.muhatap}</td><td data-ad="Toplam" className="tutar">{e(x.toplam_eur)}</td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Proforma hazırlandığında burada görünür." />}
    <Bolum b="Teknik Raporlar" veriAnahtari="Ticari Özet: Teknik Raporlar" />{v.teknikRaporlar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rapor No</th><th>Rapor Türü</th><th className="tutar">Sürüm</th><th className="sut-dar">Durum</th></tr></thead><tbody>{v.teknikRaporlar.map((x, n) => <tr key={n}><td data-ad="Rapor No" className="sut-dar"><b>{x.rapor_no}</b></td><td data-ad="Rapor Türü">{x.rapor_turu}</td><td data-ad="Sürüm" className="tutar">{x.surum}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(String(x.durum))}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Teknik rapor onaylandığında burada görünür." />}
  </details>;
}

/** YG-1025: Muhasebe Hizmeti ana ekranı: proforma görüntüleme ve fatura no, tarih, kur ve PDF girişi. */
/** EKS-7 (CEO 19.12.2026): Muhasebe Hizmeti ana sayfası; en üstte tek Sıradaki Adım, proformalar, onay ve görevler kapalı bölümde (bekleyen varsa açık). */
export function MuhasebeAna({ ben, veri, ek }: { ben?: Ben; veri?: BugunVeri | null; ek?: ReactNode } = {}) {
  type P = { kimlik: string; proforma_no: string; dosya_no: string; yat_adi?: string | null; muhatap: string; kdv_haric_eur: string; kdv_eur: string; toplam_eur: string; durum: string; fatura_no: string | null; fatura_tarihi: string | null };
  const [l, setL] = useState<P[]>([]); const [m, setM] = useState(''); const [f, setF] = useState<Record<string, { no: string; tarih: string; kur: string; kurTarihi: string; pdf: string; gerekce?: string }>>({});
  const yk = () => istek<P[]>('/muhasebe/proformalar').then(setL).catch((e) => setM(hataIletisi(e)));
  useEffect(() => { void yk(); }, []);
  const al = (id: string) => f[id] ?? { no: '', tarih: '', kur: '', kurTarihi: '', pdf: '' };
  const yaz = (id: string, k: string, v: string) => setF({ ...f, [id]: { ...al(id), [k]: v } });
  const bekleyen = l.filter((x) => x.durum === 'Muhasebeye İletildi'); const isler = veri ? veri.onay.length + veri.islem.length + veri.sureUyarilari.length : 0;
  // EKSD-20 (CEO 22.12.2026; EKS6-T5 ilk 10 kuralı): fatura bekleyenler üstte tabloda (satırdaki düğme fatura bilgisi formunu açar); faturalananlar kapalı kutuda tablo, ilk 10 kayıt ve dosya no araması.
  const [form, setForm] = useState<string | null>(null); const [ara, setAra] = useState('');
  const digerleri = l.filter((x) => x.durum !== 'Muhasebeye İletildi'); const q = ara.trim().toLocaleLowerCase('tr');
  const bulunan = q ? digerleri.filter((x) => x.dosya_no.toLocaleLowerCase('tr').includes(q) || x.proforma_no.toLocaleLowerCase('tr').includes(q)) : digerleri;
  const formAc = (id: string) => { setForm(id); window.setTimeout(() => bolumeGit(`pf-${id}`), 50); };
  // K28 (CEO 01.01.2027): dış muhasebeci ana ekranı dört bölüm. Sıradaki İşiniz: fatura bilgisi bekleyen proformalar (dosya no yat adıyla, S1-068) ve form
  // tablosu; Faturalanan Proformalar listesi (ilk 10 ve arama); Destek; Diğer: KDV Tevkifatlı Faturalar ve Onay ve Görevlerim. Durum Sayıları kaldırıldı.
  const [tumu, setTumu] = useState(false);
  const isIs: DisIs[] = [
    ...bekleyen.map((x) => ({ anahtar: x.kimlik, dosyaNo: x.dosya_no, yat: x.yat_adi, yalin: true, beklenen: `${x.proforma_no} proformasının fatura bilgisini girmenizi rica ederiz.`, dugme: 'Fatura Bilgisini Gir', tikla: () => formAc(x.kimlik) })),
    ...(isler > 0 ? [{ anahtar: 'gorev', beklenen: `Onay ve görevlerinizde bekleyen ${isler} iş bulunuyor; incelemenizi rica ederiz.`, dugme: 'Onay ve Görevlerime Git', tikla: () => bolumeGit('mh-gorev') }] : []),
  ];
  const gorunen = tumu || q ? bulunan : bulunan.slice(0, 10);
  const satirlar: DisSatir[] = gorunen.map((x) => ({ anahtar: x.kimlik, dosyaNo: x.dosya_no, yat: x.yat_adi, ust: `Proforma: ${x.proforma_no} · ${x.muhatap} · ${eur(Number(x.toplam_eur))}`, durum: x.durum, renk: durumRenk(x.durum),
    cumle: x.fatura_no ? `Fatura No: ${x.fatura_no}${x.fatura_tarihi ? ` · ${tarih(x.fatura_tarihi)}` : ''}` : null, ek: onaydaMi(x.durum) ? <OnayBekleyen kimlik={x.kimlik} /> : null }));
  const gorevKutusu = ek !== undefined && <details id="mh-gorev" open={isler > 0 || undefined}><summary>Onay ve Görevlerim</summary><Talimat b="Onay ve Görevlerim" />{ek}</details>;
  return <DisAnaKabi ad={ben?.adSoyad ?? ''}>
    <SonucSatiri m={m} />
    <SiradakiIsiniz isler={isIs} bos="Şu an fatura bilgisi bekleyen bir proforma bulunmuyor. LGM proforma ilettiğinde fatura bilgisi girişi için burada görünür ve size bildirim gönderilir. Teşekkür ederiz."
      ek={<>{bekleyen.length > 0 && <><Bolum b="Fatura Bekleyen Proformalar" /><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Proforma No</th><th className="sut-dar">Dosya No</th><th>Muhatap</th><th className="tutar">KDV Hariç</th><th className="tutar">KDV</th><th className="tutar">Toplam</th><th className="sut-dar" /></tr></thead>
    <tbody>{bekleyen.map((x) => { const v = al(x.kimlik); return <Fragment key={x.kimlik}><tr id={`pf-${x.kimlik}`}><td data-ad="Proforma No" className="sut-dar"><b>{x.proforma_no}</b></td><td data-ad="Dosya No" className="sut-dar">{dosyaEt(x.dosya_no, x.yat_adi)}</td><td data-ad="Muhatap">{x.muhatap}</td><td data-ad="KDV Hariç" className="tutar">{eur(Number(x.kdv_haric_eur))}</td><td data-ad="KDV" className="tutar">{eur(Number(x.kdv_eur))}</td><td data-ad="Toplam" className="tutar">{eur(Number(x.toplam_eur))}</td>
      <td className="sut-dar sag-hiza"><button type="button" className={`btn2 kucuk ${form === x.kimlik ? 'git' : 'birincil'}`} onClick={() => setForm(form === x.kimlik ? null : x.kimlik)}>{form === x.kimlik ? 'Formu Kapat' : 'Fatura Bilgisini Gir'}</button></td></tr>
      {form === x.kimlik && <tr><td colSpan={7}>
        <div className="iki-tarih"><div><label htmlFor={`mh-n-${x.kimlik}`}>Fatura No</label><input required id={`mh-n-${x.kimlik}`} value={v.no} onChange={(e) => yaz(x.kimlik, 'no', e.target.value)} /></div><div><label htmlFor={`mh-t-${x.kimlik}`}>Fatura Tarihi</label><input required id={`mh-t-${x.kimlik}`} type="date" value={v.tarih} onChange={(e) => yaz(x.kimlik, 'tarih', e.target.value)} /></div></div>
        <div className="iki-tarih"><div><label htmlFor={`mh-k-${x.kimlik}`}>Kur (Yalnız TCMB Yayını Yoksa Elle)</label><input id={`mh-k-${x.kimlik}`} inputMode="decimal" value={v.kur} onChange={(e) => yaz(x.kimlik, 'kur', e.target.value)} /></div><div><label htmlFor={`mh-kt-${x.kimlik}`}>Kur Tarihi</label><input id={`mh-kt-${x.kimlik}`} type="date" value={v.kurTarihi} onChange={(e) => yaz(x.kimlik, 'kurTarihi', e.target.value)} /></div></div>
        {v.kur.trim() && <><label htmlFor={`mh-kg-${x.kimlik}`}>Elle Kur Gerekçesi</label><input required id={`mh-kg-${x.kimlik}`} placeholder="Örnek: Resmî tatil, TCMB yayını yok" value={v.gerekce ?? ''} onChange={(e) => yaz(x.kimlik, 'gerekce', e.target.value)} /></>}{/* T3-201 */}
        <label htmlFor={`mh-p-${x.kimlik}`}>Fatura PDF</label><input id={`mh-p-${x.kimlik}`} type="file" accept=".pdf" onChange={(e) => { const d = e.target.files?.[0]; if (d) void belgeYukle(d, 'Müşteri Faturası', x.kimlik).then((b) => yaz(x.kimlik, 'pdf', b)).catch((h) => setM(hataIletisi(h))); }} />
        <EksikSatiri eylem="Fatura bilgisi kaydedilemez" eksik={[!v.no.trim() && 'Fatura No', !v.tarih && 'Fatura Tarihi', !v.pdf && 'Fatura PDF'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!v.no.trim() || !v.tarih || !v.pdf} onClick={() => void istek(`/fatura/${x.kimlik}/bilgi`, { no: v.no, tarih: v.tarih, kur: v.kur ? sayiOku(v.kur, false) : undefined, kurTarihi: v.kurTarihi || undefined, kurGerekcesi: v.gerekce?.trim() || undefined, pdf: v.pdf }).then(() => { setM('Fatura bilgisi kaydedildi.'); setForm(null); return yk(); }).catch((h) => setM(hataIletisi(h)))}>Fatura Bilgisini Kaydet</button>
      </td></tr>}</Fragment>; })}</tbody></STablo></div></>}
        {isler > 0 && gorevKutusu}</>} />
    <div id="mh-proforma"><DosyaListesi baslik="Faturalanan Proformalar" satirlar={satirlar} bos={digerleri.length ? 'Aramanıza uyan proforma bulunmuyor; dosya veya proforma numarasını kontrol etmenizi rica ederiz.' : 'Henüz faturalanan proforma bulunmuyor. Fatura bilgisini girdiğiniz proformalar burada listelenir.'}
      alt={digerleri.length > 10 && <><div className="ozet bugun-ara"><label htmlFor="mh-ara">Dosya No veya Proforma No ile Ara</label><input id="mh-ara" value={ara} onChange={(e) => setAra(e.target.value)} /></div>{!q && <button type="button" className="btn2 birincil cerceve" onClick={() => setTumu(!tumu)}>{tumu ? 'İlk 10 Kaydı Göster' : `Tümünü Göster (${digerleri.length})`}</button>}</>} /></div>
    <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Bir proformayla ilgili bilgi için LGM Muhasebe ve Finans Uzmanına da ulaşabilirsiniz." />
    <DigerBolum ogeler={[
      { ad: 'KDV Tevkifatlı Faturalar', icerik: <TevkifatListesi /> },
      isler === 0 && ek !== undefined && { ad: 'Onay ve Görevlerim', icerik: ek },
    ]} />
  </DisAnaKabi>;
}

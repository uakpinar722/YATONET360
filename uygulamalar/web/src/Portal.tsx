import { EksikSatiri } from './Eksik';
import { DurumSatiri } from './DurumSatiri';
import { Aciklama } from './Aciklama';
import { mobilde } from './Izinler';
import { FotografListesi } from './FotografListesi';
import { STablo, durumRenk } from './SiraliTablo';
import { AD } from './AlanDeger';
import { Bos } from './Bos';
import { DestekHattiDugmesi } from './DestekHatti';
import { DurumSayilari } from './DurumSayilari';
import { eur as eurB, guvenliAdres, miktar, sayiOku, tarih, tarihSaat } from './bicim';
import { useEffect, useState, type FormEvent } from 'react';
import { belgeGonder, istek, type Ben } from './api';
import { TaslakNotu, taslakTemizle, useTaslakDurum } from './taslak'; // TST-E
import { DIGER_YER, useYerAdlari, yerEslesme } from './YerListesi';
import { ListeKutusu } from './ListeKutusu';
import { KurumsalFilo } from './KurumsalFilo';
import { BelgeSec } from './Kalite';
import { PazarlamaSorusu } from './PazarlamaSorusu';
import { DosyaYazismasi } from './DosyaYazismasi';
import { Bolum } from './BolumAciklama';
import { SonTarih } from './SonTarih';
import { dugmeRenk } from './dugmeRenk';
import { SiradakiAdim, TekSatirBolum, bolumeGit } from './SiradakiAdim';
import { basHarfBuyuk } from './Yazim';

interface Kart { kimlik: string; dosyaNo: string; yat: string; durum: string; renk: string; ilerleme?: number; dosyaSorumlusu?: string | null }
interface OnayKart { kimlik: string; baslik: string; belge_adi: string; dosya_no: string | null }
interface Yetkili { rol: string; sahip_ad: string; belge_durumu: string; ust_limit_eur: string | null; bitis_tarihi: string | null; odeme_yetkisi: boolean }
interface Ana { yetkili: Yetkili | null; onaylar: (OnayKart & { ony_kod?: string })[]; dosyalar: Kart[]; talepler: Kart[] }
interface OnayEkran { baslik: string; metin: string; dugme: string; kutular: { ad: string; zorunlu?: boolean }[]; formTuru: string | null; durum: string; epostaKodu: boolean; telefonSonu: string | null; kodKanali?: string | null; dosyaNo: string | null; onyKod: string; dil?: string; secenekler?: { kimlik: string; ad: string }[] | null }

const Durum = ({ k }: { k: Kart }) => <span className={`m-durum m-${k.renk === 'kırmızı' ? 'k' : k.renk === 'sarı' ? 's' : k.renk === 'gri' ? 'g' : 'y'}`}>{k.durum}</span>;
const MULKIYET = ['Malik', 'Finansal kiralama (leasing)', 'Kredi / ipotekli', 'Miras (elbirliği)', 'Paylı'];
const TAKYIDAT = ['Yok', 'Rehin / ipotek', 'Haciz', 'İhtiyati tedbir / ihtiyati haciz', 'Diğer kısıt'];

/** YG-1565: A1 Yat Sahibi Ana Ekranı: Onayınızı Bekleyenler, Dosyalarım, Hızlı İşlemler, Acil Durum. */
export function YatSahibiAna({ ben }: { ben: Ben }) {
  const [v, setV] = useState<Ana | null>(null); const [hata, setHata] = useState(''); const [form, setForm] = useState(false); const [acik, setAcik] = useState<string | null>(null); const [onay, setOnay] = useState<string | null>(null);
  const yukle = () => istek<Ana>('/portal/ana').then(setV).catch((e) => setHata(e.message));
  const [hizli, setHizli] = useState<'' | 'yat' | 'garanti'>(''); // YG-1565
  useEffect(() => { void yukle(); }, []);
  if (onay) return <OnayEkrani belirtec={onay} gomulu geri={() => { setOnay(null); void yukle(); }} />;
  if (form) return <HasarBildirimi bitti={() => { setForm(false); void yukle(); }} />;
  if (acik) return <DosyaOzeti id={acik} geri={() => setAcik(null)} />;
  const ac = (id: string) => void istek<{ belirtec: string }>(`/portal/onay/${id}/ac`, {}).then((r) => setOnay(r.belirtec)).catch((e) => setHata(e.message));
  // EKS-7 (CEO 19.12.2026): en acil bekleyen iş tek kartta; yoksa ana iş (talep veya hasar bildirimi) önerilir.
  const acilOnay = v?.onaylar.find((o) => o.ony_kod === 'ONY-30'); const ilkOnay = v?.onaylar.find((o) => o.ony_kod !== 'ONY-30');
  return (
    <>
      <h1 className="selam"><span className="selam-hos">Hoş Geldiniz,</span> <span className="selam-ad">{ben.adSoyad}</span></h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {v && (acilOnay ? <SiradakiAdim acil metin="Yatınıza erişim ve kurtarma için izniniz bekleniyor. Lütfen hemen inceleyiniz." dugme="İzni İncele" tikla={() => bolumeGit('acil-erisim')} />
        : ilkOnay ? <SiradakiAdim metin={`${ilkOnay.belge_adi}${ilkOnay.dosya_no ? ` (${ilkOnay.dosya_no})` : ''} onayınızı bekliyor.`} dugme="İncele ve Onayla" tikla={() => ac(ilkOnay.kimlik)} />
        : <SiradakiAdim bos metin="Şu an sizden beklenen bir işlem yok. Yeni bir hasarı veya bakım talebinizi buradan iletebilirsiniz." dugme="Talep / Hasar Bildir" tikla={() => setForm(true)} />)}
      <div id="acil-erisim">{v?.onaylar.filter((o) => o.ony_kod === 'ONY-30').map((o) => <AcilErisimKarti key={o.kimlik} o={o} bitti={() => void yukle()} />)}</div>{/* YG-1566: acil kart en üstte */}
      {/* EKSD-7 (CEO 22.12.2026): kurumsal müşteride ilk satır filonun özeti (yat sayısı ve açık dosya); ayrıntılı filo panosu aşağıdadır. */}
      {v && ben.grup === 'Kurumsal Müşteri' && <TekSatirBolum b="Filom">{new Set(v.dosyalar.map((k) => k.yat)).size} yat · {v.dosyalar.filter((k) => k.renk !== 'gri').length} açık dosya{v.talepler.length ? ` · ${v.talepler.length} işlemdeki bildirim` : ''}</TekSatirBolum>}
      {v && <DurumSayilari ogeler={[['Açık Dosya', v.dosyalar.filter((k) => k.renk !== 'gri').length], ['Onayınızı Bekleyen', v.onaylar.length], ['İşlemdeki Bildirim', v.talepler.length], ['Tamamlanan Dosya', v.dosyalar.filter((k) => k.renk === 'gri').length]]} />}
      {v?.yetkili && <div className="not">{v.yetkili.rol} · {v.yetkili.sahip_ad}</div>}
      {ben.grup === 'Kurumsal Müşteri' && <KurumsalFilo />}{/* EKSD-43: filo panosu yalnız kurumsal müşteride yüklenir */}
      <PazarlamaSorusu ben={ben} />
      {v?.yetkili && <Yetkilerim ben={ben} y={v.yetkili} yenile={() => void yukle()} />}
      {(v as { limitAsan?: { kimlik: string; belge_adi: string | null; dosya_no: string | null; tutar_eur: string }[] } | null)?.limitAsan?.map((x) => <div className="uyari" key={x.kimlik} role="note">⚠ {x.belge_adi ?? 'Onay'}{x.dosya_no ? ` · ${x.dosya_no}` : ''}: tek işlem limitinizi aşmaktadır; onay yat sahibince verilir.</div>)}{/* YG-1449 */}
      {v && v.onaylar.some((o) => o.ony_kod !== 'ONY-30') && <>
        <Bolum b="Onayınızı Bekleyenler" />
        {v.onaylar.filter((o) => o.ony_kod !== 'ONY-30').map((o) => <div className="ozet" key={o.kimlik}><b>{o.belge_adi}</b>{o.dosya_no ? ` · ${o.dosya_no}` : ''}<button className="btn" onClick={() => ac(o.kimlik)}>İncele ve Onayla</button></div>)}
      </>}
      <Bolum b="Dosyalarım" />
      {v && v.dosyalar.length + v.talepler.length === 0 && <Bos m="Dosyanız bulunmamaktadır." adim="Hasar veya bakım ihtiyacınızı Talep / Hasar Bildir düğmesiyle iletiniz; dosyanız açılınca burada görünür. Acil durumda Acil Durum bölümünü kullanınız." />}
      {v?.talepler.map((k) => <div className="ozet" key={k.kimlik}><b>{k.yat}</b> · {k.dosyaNo}<div><Durum k={k} /></div><TalepAyrintisi id={k.kimlik} /></div>)}{/* OND-12 */}
      {v?.dosyalar.map((k) => (
        <div className="ozet" key={k.kimlik}>
          <b>{k.yat}</b> · {k.dosyaNo}
          <div><Durum k={k} /></div>
          {/* EKSD-3 (CEO 22.12.2026): çubuk dosyanın gerçek yüzdesini gösterir ve yüzde yazılır (ilk giriş adım çubuğunun stili bu çubuğa uygulanmaz). */}
          <div className="dosya-ilerleme"><div className="ilerleme-cubuk" role="progressbar" aria-label="Dosya İlerlemesi" aria-valuenow={k.ilerleme ?? 0} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100, Math.max(0, k.ilerleme ?? 0))}%` }} /></div><span className="ilerleme-yuzde">%{k.ilerleme ?? 0}</span></div>
          {(k as { sonrakiAdim?: string }).sonrakiAdim && <div className="not">Sonraki Adım: {(k as { sonrakiAdim?: string }).sonrakiAdim}</div>}
          <button className="btn2 kucuk" onClick={() => setAcik(k.kimlik)}>Ayrıntı</button>
        </div>
      ))}
      <Bolum b="Hızlı İşlemler" />
      <div className="dugmeler">{(acilOnay || ilkOnay) && <button className="btn2 ertele" onClick={() => setForm(true)}>Talep / Hasar Bildir</button>}{/* EKS-7: bekleyen iş yokken bu düğme Sıradaki Adım kartındadır; aynı ekranda iki kez görünmez */}{/* EKS-4: Hasar Bildir ve Yeni Talep aynı formu açıyordu; tür formun içinde seçilir */}
        <button className="btn2 birincil cerceve" onClick={() => setHizli(hizli === 'yat' ? '' : 'yat')}>Yatlarım</button>
        {v?.dosyalar.some((k) => k.renk === 'gri') && <button className="btn2 birincil cerceve" onClick={() => setHizli(hizli === 'garanti' ? '' : 'garanti')}>Garanti Talebi</button>}</div>{/* EKSD-7 (CEO 22.12.2026): garanti talebi tamamlanan dosyada verilir; tamamlanan dosya yokken düğme görünmez */}
      {hizli === 'yat' && v && <div className="ozet">{[...new Set(v.dosyalar.map((k) => k.yat))].map((y) => <div key={y}><b>{y}</b> · {v.dosyalar.filter((k) => k.yat === y).length} dosya</div>)}{!v.dosyalar.length && <Bos m="Kayıtlı yatınız bulunmamaktadır." adim="Talep / Hasar Bildir ile bildirim yaptığınızda yatınız burada görünür." />}</div>}
      {hizli === 'garanti' && v && <div className="ozet"><Aciklama>Garanti talebi tamamlanan dosyanın ayrıntısından iletilir; dosyayı seçiniz.</Aciklama>{v.dosyalar.some((k) => k.renk === 'gri') && <div className="tablo"><STablo className="kartli"><thead><tr><th>Yat</th><th className="sut-dar">Dosya No</th><th className="sut-dar">İşlem</th></tr></thead><tbody>{v.dosyalar.filter((k) => k.renk === 'gri').map((k) => <tr key={k.kimlik}><td data-ad="Yat"><b>{k.yat}</b></td><td data-ad="Dosya No" className="sut-dar">{k.dosyaNo}</td><td data-ad="İşlem" className="sut-dar"><button className="btn2 kucuk birincil" onClick={() => setAcik(k.kimlik)}>Seç</button></td></tr>)}</tbody></STablo></div>}{!v.dosyalar.some((k) => k.renk === 'gri') && <Bos m="Tamamlanan dosyanız bulunmamaktadır." adim="Garanti talebi tamamlanan dosyanızın ayrıntısından iletilir." />}</div>}
      <YetkiliAtama />
      <AcilDurumBolumu />
    </>
  );
}

/** YG-1658: konum 10 dakikada bir iletilir; izin yoksa yatın kayıtlı konumu; kullanıcı her an durdurabilir. */
/** YG-1408: dış katılımcının toplantıları (dosya, zaman, görüşme bağlantısı). */
export function PortalToplantilar() {
  const [l, setL] = useState<{ kimlik: string; konu: string; baslangic: string; sure_dk: number; gorusme_baglantisi: string | null; dosya_no: string | null }[]>([]);
  useEffect(() => { void istek<typeof l>('/portal/toplantilarim').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <><Bolum b="Toplantılarım" />{l.map((t) => <div key={t.kimlik} className="ozet kart-sol"><b>{t.konu}</b><div className="not">{t.dosya_no ? `${t.dosya_no} · ` : ''}{+new Date(t.baslangic) > Date.now() - 30 * 60_000 ? <SonTarih zaman={t.baslangic} etiket="" kucuk /> : tarihSaat(t.baslangic)} · {t.sure_dk} dk{t.gorusme_baglantisi ? <> · <a href={guvenliAdres(t.gorusme_baglantisi)} target="_blank" rel="noreferrer">Görüşmeye Katıl</a></> : ''}</div></div>)}</>;
}

/** YG-1566, YG-1565: Belgelerim; dosyalarınızın yürürlükteki belgeleri (görüntüleme ve indirme). */
export function Belgelerim() {
  const [l, setL] = useState<{ kimlik: string; ad: string; surum_no: number; dosya_no: string; yat_adi: string }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/portal/belgelerim').then(setL).catch(() => setL([])); }, []);
  return <><h1>Belgelerim</h1>{l === null ? null : l.length === 0 ? <Bos m="Belge bulunmamaktadır." adim="Dosyanıza yüklenen ve size gönderilen belgeler burada listelenir." /> : l.map((b) => <div className="ozet" key={`${b.kimlik}-${b.surum_no}`}><a href={`/api/belge/${b.kimlik}/surum/${b.surum_no}/indir`}>{b.ad}</a><div className="not">{b.yat_adi} · {b.dosya_no}</div></div>)}</>;
}

/** YG-1566, YG-1565: Talep / Hasar Bildir; ana ekrandaki tek formla aynı (yetkili, yat sahibi adına gönderir). EKS-4: menüde ayrıca yer almaz. */
export function YeniTalep({ bitti }: { bitti: () => void }) {
  return <HasarBildirimi bitti={bitti} />;
}

/** YG-1566: Yetkilerim sayfası (ana ekrandaki blokla birebir aynı). */
export function YetkilerimSayfasi({ ben }: { ben: Ben }) {
  const [v, setV] = useState<Ana | null>(null);
  const yukle = () => istek<Ana>('/portal/ana').then(setV).catch(() => setV(null));
  useEffect(() => { void yukle(); }, []);
  return v?.yetkili ? <Yetkilerim ben={ben} y={v.yetkili} yenile={() => void yukle()} /> : <Bos m="Yetki kaydınız bulunmamaktadır." adim="Yat yetkilisi olarak tanımlandığınızda yetki kaydınız burada görünür." />;
}

/** YG-1656: A1, A2, A3, A6, A7 ve A8 ana ekranlarında her zaman görünen Acil Durum bölümü. */
/** EKS-7 (CEO 19.12.2026): sayfa sonunda kısa kırmızı kutu (112 uyarısı, 112'yi Ara, Acil Durum Bildir); form düğmeyle aynı alanlar ve kurallarla açılır. */
export function AcilDurumBolumu() {
  return <><PortalToplantilar /><Bolum b="Acil Durum" />
    <AcilDugmesi /><DestekHattiDugmesi /></>;
}

function AcilDugmesi() {
  const TUR = ['Can Güvenliği', 'Su Alma veya Batma', 'Yangın', 'Sürüklenme veya Bağlama Tehlikesi', 'Kirlilik', 'Diğer'];
  const [f, setF] = useState({ tur: TUR[1]!, yatAdi: '', konum: '', aciklama: '' }); const [t, setT] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [hata, setHata] = useState('');
  const [foto, setFoto] = useState<File | null>(null); // YG-1656: isteğe bağlı fotoğraf
  const [ac, setAc] = useState(false); // EKS-7: form Acil Durum Bildir ile açılır
  const gonder = async () => {
    setHata('');
    try {
      const r = await istek<{ talep: string; talepNo: string; uyari112: string }>('/portal/acil', f);
      setMsg(`${r.talepNo} · ${r.uyari112}`); setT(r.talep);
      if (foto) {
        const q = new URLSearchParams({ ad: foto.name, tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: r.talep, kaynak: 'Sistem', dosya: foto.name });
        const y = await belgeGonder(q, foto);
        if (!y.ok) setMsg(`${r.talepNo} · ${r.uyari112} · Fotoğraf eklenemedi; nöbetçimiz sizi arayacaktır.`);
      }
    } catch (e) { setHata((e as Error).message); }
  };
  useEffect(() => {
    if (!t) return;
    const gonder = () => {
      const yolla = (g: object) => void istek<{ durdu: boolean }>(`/portal/acil/${t}/konum`, g).then((r) => { if (r.durdu) { setT(null); setMsg('Konum gönderimi durduruldu.'); } }).catch(() => {});
      if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => yolla({ enlem: p.coords.latitude, boylam: p.coords.longitude }), () => yolla({})); else yolla({});
    };
    gonder(); const z = setInterval(gonder, 600_000);
    // YG-1658: mobil uygulamada ekran kapalıyken de gönderim sürer (arka plan konumu, imzalı belirteçle).
    if (mobilde()) void istek<{ belirtec: string }>(`/portal/acil/${t}/konum-belirteci`, {}).then((r) => window.ReactNativeWebView!.postMessage(JSON.stringify({ tur: 'acil-konum-basla', belirtec: r.belirtec }))).catch(() => {});
    return () => clearInterval(z);
  }, [t]);
  const u112 = <div className="hata" role="alert" data-t="uyari-112"><b>Acil durumlarda lütfen önce 112&apos;yi arayınız.</b> <a className="btn hayir" href="tel:112">112&apos;yi Ara</a></div>; // YG-1657
  if (t) return <div className="ozet">{u112}<div>{msg}</div>{!mobilde() && <Aciklama>Konumunuzun iletilmesi için lütfen bu sayfayı açık tutunuz.</Aciklama>}<button className="btn2 hayir" onClick={() => void istek(`/portal/acil/${t}/konum-durdur`, {}).then(() => { window.ReactNativeWebView?.postMessage(JSON.stringify({ tur: 'acil-konum-durdur' })); setT(null); setMsg('Konum gönderimi durduruldu.'); }).catch((e) => setMsg(e.message))}>Konum Göndermeyi Durdur</button></div>;
  if (!ac) return <div className="ozet acil-kutu">{u112}{msg && <div>{msg}</div>}<button className="btn hayir" onClick={() => setAc(true)}>Acil Durum Bildir</button></div>;
  return (
    <div className="ozet acil-kutu">
      {u112}
      <DurumSatiri tur="dikkat" bas={"Yat su alıyor, sürükleniyor, yangın sonrası durum varsa veya bağlama emniyeti tehlikedeyse hemen arayınız"}>Acil durumlarda lütfen önce 112'yi arayınız.</DurumSatiri>
      {hata && <div className="hata" role="alert">{hata}</div>}{msg && <div>{msg}</div>}
      <div className="yan"><label htmlFor="pa-t">Acil Durum Türü</label><select id="pa-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{TUR.map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="pa-y">Yat</label><input required id="pa-y" value={f.yatAdi} onChange={(e) => setF({ ...f, yatAdi: e.target.value })} /></div>
      <label htmlFor="pa-k">Konum</label><input required id="pa-k" value={f.konum} onChange={(e) => setF({ ...f, konum: e.target.value })} />
      <label htmlFor="pa-a">{f.tur === 'Diğer' ? 'Kısaca Belirtiniz' : 'Açıklama'}</label><input required id="pa-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <label htmlFor="pa-f">Fotoğraf <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="pa-f" type="file" accept="image/jpeg,image/png,image/heic" capture="environment" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
      <Aciklama>Acil Durum düğmesini kullandığınızda cihazınızın konumu Aydınlatma Metnimizde açıklandığı şekilde işlenir; konum izni vermezseniz yatın kayıtlı konumu iletilir.</Aciklama>
      <button className="btn hayir" disabled={!f.yatAdi.trim() || !f.konum.trim() || (f.tur === 'Diğer' && !f.aciklama.trim())} onClick={() => void gonder()}>Acil Durum</button>
      <button type="button" className="btn2 kucuk" onClick={() => setAc(false)}>Vazgeç</button>
    </div>
  );
}

/** YG-482: parça bazında seçim; sigortalıda önce sigorta talimatı. */
function SokulenParcalar({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; parca_adi: string; secim: string | null; son_tarih: string }[]>([]); const [h, setH] = useState('');
  const yukle = () => istek<typeof l>(`/dosya/${id}/sokulen-parca`).then(setL).catch(() => {});
  useEffect(() => { void yukle(); }, [id]);
  if (!l.length) return null;
  return <><Bolum b="Sökülen Parçalar" /><div className="ozet">{h && <div className="hata" role="alert">{h}</div>}{l.map((p) => <div key={p.kimlik}><label htmlFor={`sp-${p.kimlik}`}>{p.parca_adi} · Son Tarih: {p.son_tarih.split('-').reverse().join('.')}</label><select id={`sp-${p.kimlik}`} value={p.secim ?? ''} onChange={(e) => { setH(''); void istek(`/sokulen-parca/${p.kimlik}/secim`, { secim: e.target.value }).then(yukle).catch((x) => setH(x.message)); }}><option value="">Seçiniz</option>{['İade', 'Montaj', 'Süreli Bekletme', 'Hurda-Bertaraf'].map((x) => <option key={x}>{x}</option>)}</select></div>)}</div></>;
}

/** YG-458: portaldan garanti talebi. */
function GarantiTalebi({ id }: { id: string }) {
  const [b, setB] = useState(''); const [m, setM] = useState('');
  return <div className="ozet">{m && <div className="not" role="status">{m}</div>}<label htmlFor="gt-b">Sorunu Kısaca Yazınız</label><input required id="gt-b" value={b} onChange={(e) => setB(e.target.value)} /><button className="btn2 birincil" disabled={!b.trim()} onClick={() => void istek(`/portal/dosya/${id}/garanti-talebi`, { belirti: b }).then(() => { setB(''); setM('Talebiniz Dosya Sorumlunuza iletildi.'); }).catch((x) => setM(x.message))}>Garanti Talebi Gönder</button></div>;
}

/** YG-1449, ONY-16: yat sahibinin Bilgi Paylaşım İzni; yalnız seçilen taraflar, her zaman güncellenir. */
function BilgiPaylasimIzni({ id }: { id: string }) {
  const [v, setV] = useState<{ baslik: string; metin: string; dugme: string; secenekler: string[]; secili: string[] } | null>(null); const [sec, setSec] = useState<string[]>([]); const [m, setM] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>(`/portal/dosya/${id}/bilgi-paylasim`).then((r) => { setV(r); setSec(r.secili); }).catch(() => setV(null)); }, [id]);
  if (!v) return null;
  return <><Bolum b="Bilgi Paylaşım İzni" ad={v.baslik} /><div className="ozet">{m && <div className="not" role="status">{m}</div>}<p>{v.metin}</p>
    {v.secenekler.map((x) => <label className="kutu" key={x}><input type="checkbox" checked={sec.includes(x)} onChange={(e) => setSec(e.target.checked ? [...sec, x] : sec.filter((z) => z !== x))} /><span>{x}</span></label>)}
    <button className={`btn2 ${dugmeRenk(String(v.dugme))}`} onClick={() => void istek(`/portal/dosya/${id}/bilgi-paylasim`, { taraflar: sec }).then(() => setM('Paylaşım izniniz kaydedildi.')).catch((h) => setM(h.message))}>{basHarfBuyuk(v.dugme)}</button>{/* EKSD-5 (CEO 22.12.2026): düğme başlık yazımıyla */}</div></>;
}

/** YG-108: portaldan iptal veya devir talebi; Dosya Sorumlusuna iletilir. */
function IptalDevirTalebi({ id }: { id: string }) {
  const [ac, setAc] = useState(false); const [f, setF] = useState({ tur: 'İptal', gerekce: '', devralan: '' }); const [m, setM] = useState('');
  if (!ac) return <button className="btn2 kucuk hayir cerceve" onClick={() => setAc(true)}>İptal veya Devir Talebi</button>;
  return <div className="ozet">{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="idt-t">Talep Türü</label><select id="idt-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option>İptal</option><option>Devir</option></select>
    <label htmlFor="idt-g">Gerekçe</label><input required id="idt-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    {f.tur === 'Devir' && <><label htmlFor="idt-d">Devralacak Taraf</label><input id="idt-d" value={f.devralan} onChange={(e) => setF({ ...f, devralan: e.target.value })} /></>}
    <button className="btn2 birincil" disabled={!f.gerekce.trim()} onClick={() => void istek(`/portal/dosya/${id}/iptal-devir-talebi`, f).then(() => setM('Talebiniz Dosya Sorumlunuza iletildi.')).catch((x) => setM(x.message))}>Talebi Gönder</button></div>;
}

function DosyaOzeti({ id, geri }: { id: string; geri: () => void }) {
  const [bilgi, setBilgi] = useState('');
  const [d, setD] = useState<(Kart & { muvafakat?: { baslik: string; metin: string } | null; beklemeNotu?: string | null; tahmini_teslim_tarihi?: string | null; cayma?: boolean; belgeler: { kimlik: string; ad: string; surum_no: number }[]; fotograflar?: { kimlik: string; aciklama: string; onay_zamani: string }[]; kapsamOzeti?: { satir_kodu: string; aciklama: string; miktar: string; birim: string }[]; faturalar: { kimlik: string; fatura_no: string; fatura_tarihi: string | null; toplam_eur: string; toplam_tl: string | null; durum: string }[]; teslim: { teslime_hazir_zamani: string | null; kalan_gun: number | null } | null; teklifler: { teklif_no: string; surum_no: number; teklif_turu: string; bildirilen_sure_gun?: number | null; statu: string; karar: string | null; genel_toplam_eur: string; kalemler: { sira_no: number; aciklama: string; miktar: string; birim: string; tutar_eur: string }[] }[] }) | null>(null); const [hata, setHata] = useState('');
  useEffect(() => { void istek<NonNullable<typeof d>>(`/portal/dosya/${id}`).then(setD).catch((e) => setHata(e.message)); }, [id]);
  if (!d) return hata ? <div className="hata" role="alert">{hata}</div> : null;
  return (
    <>
      {/* EKSD-5 (CEO 22.12.2026): geri bağlantısı solda, sayfa başlığıyla aynı satırda. EKSD-4: başta ana sayfadaki gibi tek satır Sıradaki Adım. */}
      <div className="geri-baslik"><button className="btn2 kucuk gezinme" onClick={geri}>← Ana Sayfa</button><h1>{d.yat} · {d.dosyaNo}</h1></div>
      {(d as { sonrakiAdim?: string }).sonrakiAdim && <SiradakiAdim tekSatir bos baslik="Sıradaki Adım" metin={(d as { sonrakiAdim?: string }).sonrakiAdim!} />}
      {d.cayma && !bilgi && <button className="btn2 kucuk ertele" onClick={() => void istek<{ kimlik: string }>(`/portal/dosya/${id}/cayma`, {}).then(() => setBilgi('Cayma bildirimi Onayınızı Bekleyenler bölümüne eklendi; onayınız bekleniyor.')).catch((e) => setHata(e.message))}>Cayma Hakkımı Kullanmak İstiyorum</button>}
      {bilgi && <div className="not" role="status">{bilgi}</div>}
      <div className="ozet"><div><Durum k={d} /></div>{d.dosyaSorumlusu && <AD et="Dosya Sorumlunuz">{d.dosyaSorumlusu}</AD>}</div>
      {d.tahmini_teslim_tarihi && <div className="ozet">Tahmini Teslim Tarihi: {d.tahmini_teslim_tarihi.split('-').reverse().join('.')}</div>}
      {(d.kapsamOzeti?.length ?? 0) > 0 && <><Bolum b="Onaylı Kapsam Özeti" /><div className="ozet"><div className="tablo"><STablo className="kartli"><thead><tr><th>Açıklama</th><th className="tutar">Miktar</th><th className="sut-dar">Birim</th></tr></thead><tbody>{d.kapsamOzeti!.map((s) => <tr key={s.satir_kodu}><td data-ad="Açıklama"><b>{s.aciklama}</b></td><td data-ad="Miktar" className="tutar">{miktar(s.miktar)}</td><td data-ad="Birim" className="sut-dar">{s.birim}</td></tr>)}</tbody></STablo></div></div></>}{/* YG-055 */}
      {d.muvafakat && <><Bolum b="Lehtar Muvafakati" ad={d.muvafakat.baslik} /><div className="ozet"><div className="not" role="note">{d.muvafakat.metin}</div></div></>}{/* YG-1449 */}
      {d.teklifler.length > 0 && <><Bolum b="Teklifler" /><div className="ozet">{d.beklemeNotu && <div className="not" role="note">{d.beklemeNotu}</div>}{d.teklifler.map((t) => <div key={t.teklif_no + t.surum_no}><b className="koyu">{t.teklif_no} Rev.{t.surum_no}</b>{t.bildirilen_sure_gun ? ` · Tahmini Onarım Süresi: ${t.bildirilen_sure_gun} iş günü` : ''} · {t.teklif_turu} · {t.statu}{t.karar ? ` · ${t.karar}` : ''} · {eurB(t.genel_toplam_eur)}{t.kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kalem</th><th className="tutar">Miktar</th><th className="sut-dar">Birim</th><th className="tutar">Tutar</th></tr></thead><tbody>{t.kalemler.map((k) => <tr key={k.sira_no}><td data-ad="Kalem"><b>{k.aciklama}</b></td><td data-ad="Miktar" className="tutar">{miktar(k.miktar)}</td><td data-ad="Birim" className="sut-dar">{k.birim}</td><td data-ad="Tutar" className="tutar">{eurB(k.tutar_eur)}</td></tr>)}</tbody></STablo></div>}</div>)}</div></>}
      {d.teslim?.teslime_hazir_zamani && <DurumSatiri tur="dikkat" bas={"Yatınız teslime hazırdır"}>Teslim için kalan gün: {d.teslim.kalan_gun}. Bu süreden sonraki barınma gideri tarafınıza aittir.</DurumSatiri>}
      {d.faturalar.length > 0 && <><Bolum b="Faturalar" /><div className="ozet"><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Fatura No</th><th className="sut-dar">Fatura Tarihi</th><th className="tutar">Toplam (EUR)</th><th className="tutar">Toplam (TL)</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead><tbody>{d.faturalar.map((f) => <tr key={f.fatura_no}><td data-ad="Fatura No" className="sut-dar"><b>{f.fatura_no}</b></td><td data-ad="Fatura Tarihi" className="sut-dar">{f.fatura_tarihi ? f.fatura_tarihi.split('-').reverse().join('.') : '—'}</td><td data-ad="Toplam (EUR)" className="tutar">{eurB(f.toplam_eur)}</td><td data-ad="Toplam (TL)" className="tutar">{f.toplam_tl ? `${f.toplam_tl} TL` : '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(f.durum)}`}>{f.durum}</em></td><td data-ad="İşlem"><FaturaItiraz id={f.kimlik} /></td></tr>)}</tbody></STablo></div></div></>}
      <SokulenParcalar id={id} />
      <DosyaYazismasi id={id} />
      <div className="ozet"><a href={`/api/portal/dosya/${id}/ilerleme-raporu`}>İlerleme Raporu (PDF)</a></div>{/* YG-460 */}
      {(d.fotograflar?.length ?? 0) > 0 && <><Bolum b="İlerleme Fotoğrafları, Videoları ve Belgeleri" /><div className="ozet">{d.fotograflar!.map((f) => <div key={f.kimlik}><a href={`/api/portal/fotograf/${f.kimlik}`}>{f.aciklama}</a> · {tarih(f.onay_zamani)}</div>)}</div></>}
      {d.renk === 'gri' && <><Bolum b="Garanti Talebi" />
      <GarantiTalebi id={id} /></>}{/* EKSD-4 (CEO 22.12.2026): garanti talebi yalnız teslimden (tamamlanan dosya) sonra */}
      <BilgiPaylasimIzni id={id} />{/* YG-1449, ONY-16 */}
      <IptalDevirTalebi id={id} />
      <Bolum b="Belgelerim" />
      {d.belgeler.length === 0 ? <Bos m="Belge bulunmamaktadır." adim="Dosyanıza belge eklendiğinde burada görünür." /> : <div className="ozet">{d.belgeler.map((b) => <div key={b.kimlik}><a href={`/api/belge/${b.kimlik}/surum/${b.surum_no}/indir`}>{b.ad}</a></div>)}</div>}
    </>
  );
}

/** YG-011, YG-1562: kısa form; bu form acil durumlar için değildir. Fotoğraf isteğe bağlı, en fazla 5. */
function HasarBildirimi({ bitti }: { bitti: () => void }) {
  const [tur, setTur] = useState<'Hasar' | 'Talep'>('Hasar'); // EKS-4: bildirim türü formun içinde seçilir
  // TST-E: gönderilmemiş bildirim, başka sayfaya geçip dönünce yerinde durur.
  const TK = 'portal:hasar'; const [yat, setYat] = useTaslakDurum(TK, 'yat', ''); const [yer, setYer] = useTaslakDurum(TK, 'yer', ''); const [ozet, setOzet] = useTaslakDurum(TK, 'ozet', ''); const [sigorta, setSigorta] = useTaslakDurum(TK, 'sigorta', 'Bilinmiyor'); const [sg, setSg] = useTaslakDurum(TK, 'sg', ''); const [hn, setHn] = useTaslakDurum(TK, 'hn', ''); const [fotolar, setFotolar] = useState<File[]>([]); const [yerElle, setYerElle] = useTaslakDurum(TK, 'yerElle', false); const yerler = useYerAdlari(); // ARM-1
  const [hata, setHata] = useState(''); const [no, setNo] = useState(''); const [gidiyor, setGidiyor] = useState(false); const [fotoHata, setFotoHata] = useState<string[]>([]);
  // T3-005: talep oluştuysa fotoğraf hatası olsa da "Bildiriminiz Alındı" ekranına geçilir (taslak silinir, ikinci basış mükerrer talep açmaz); eklenemeyen fotoğraflar orada yazılır.
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); if (gidiyor) return; setHata(''); setFotoHata([]); setGidiyor(true);
    try {
      const r = await istek<{ kimlik: string; talepNo: string }>('/portal/ihbar', { tur, yatAdi: yat, konum: yer, ozet, sigorta, sigortaci: sg, hasarNo: hn });
      const eklenemeyen: string[] = [];
      for (const f of fotolar) {
        const q = new URLSearchParams({ ad: f.name, tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: r.kimlik, kaynak: 'Sistem', dosya: f.name });
        const y = await belgeGonder(q, f).catch(() => null);
        if (!y?.ok) eklenemeyen.push(f.name);
      }
      setFotoHata(eklenemeyen); setNo(r.talepNo); taslakTemizle(TK);
    } catch (x) { setHata((x as Error).message); } finally { setGidiyor(false); }
  };
  const formEksik = [!yat.trim() && 'Yatın Adı', !yer.trim() && 'Yatın Bulunduğu Yer', !ozet.trim() && 'Olay Özeti'].filter(Boolean) as string[]; // T3-027
  if (no) return (
    <div className="ozet">
      <h1>Bildiriminiz Alındı</h1>
      <div>Kaydınız oluşturulmuştur.</div><div><b>Talep No: {no}</b></div>
      {fotoHata.length > 0 && <DurumSatiri tur="dikkat" bas={<>Eklenemeyen fotoğraf: {fotoHata.join(', ')}</>}>Talep ayrıntısından yeniden ekleyebilirsiniz (JPG, PNG veya HEIC).</DurumSatiri>}{/* T3-005 */}
      <div>Dosya Sorumlumuz sizinle iletişime geçecektir. Durum değişikliklerini bu uygulamadan ve bildirimlerle takip edebilirsiniz.</div>
      <button className="btn" onClick={bitti}>Ana Ekrana Git</button>
    </div>
  );
  return (
    <form className="ozet" onSubmit={(e) => void gonder(e)}>
      <h1>Talep / Hasar Bildirimi</h1><TaslakNotu onek={TK} />
      <DurumSatiri tur="dikkat" bas={"Bu form acil durumlar için değildir"}>Acil durumda 7/24 Destek Hattını arayınız.</DurumSatiri>
      {hata && <div className="hata" role="alert">{hata}</div>}
      <label htmlFor="h-t">Bildirim Türü</label><select id="h-t" value={tur} onChange={(e) => setTur(e.target.value as 'Hasar' | 'Talep')}><option value="Hasar">Hasar</option><option value="Talep">Bakım veya Diğer Talep</option></select>
      <div className="yan"><label htmlFor="h-y">Yatın Adı</label><input required id="h-y" value={yat} onChange={(e) => setYat(e.target.value)} />
      <label htmlFor="h-b">Yatın Bulunduğu Yer<span className="zorunlu-yildiz" aria-hidden="true"> *</span></label><ListeKutusu id="h-b" zorunlu secenekler={yerler} sira={yerEslesme} deger={yer} degis={setYer} digerEtiket={DIGER_YER} elle={yerElle} elleDegis={setYerElle} yerTutucu="Marina veya liman adını yazıp seçiniz" elleYerTutucu="Yerin adını yazınız" />{/* TST-17: yat sahibi formunda da konum önerisi */}</div>
      <label htmlFor="h-o">{tur === 'Hasar' ? 'Olay Özeti' : 'Talebinizin Özeti'}</label><textarea required id="h-o" rows={4} value={ozet} onChange={(e) => setOzet(e.target.value)} />
      <FotografListesi id="h-f" etiket="Fotoğraflar (İsteğe Bağlı)" azami={5} kamera dosyalar={fotolar} dosyalarDegis={setFotolar} />{/* FOT-1 */}
      <label htmlFor="h-s">Sigorta Durumu</label><select id="h-s" value={sigorta} onChange={(e) => setSigorta(e.target.value)}>{["Türkiye'de Sigortalı", 'Yurt Dışında Sigortalı', 'Sigortasız', 'Bilinmiyor'].map((x) => <option key={x}>{x}</option>)}</select>
      {sigorta === "Türkiye'de Sigortalı" && <><label htmlFor="h-sg">Sigorta Şirketi</label><input id="h-sg" value={sg} onChange={(e) => setSg(e.target.value)} /><label htmlFor="h-hn">Hasar Dosya Numarası</label><input id="h-hn" value={hn} onChange={(e) => setHn(e.target.value)} /></>}
      <EksikSatiri eksik={formEksik} eylem="Bildirim gönderilemez" />
      <button className="btn" disabled={formEksik.length > 0 || gidiyor}>{gidiyor ? 'Gönderiliyor…' : 'Bildirimi Gönder'}</button>
      <button type="button" className="btn2 kucuk gezinme" onClick={bitti}>Vazgeç</button>
    </form>
  );
}

/** YG-1433, YG-1448, YG-1507: bağlantı açılınca metin, varsa kutular, tek düğme ve kod. Uygulama kurmak gerekmez. */
export function OnayEkrani({ belirtec, gomulu, geri }: { belirtec: string; gomulu?: boolean; geri?: () => void }) {
  const [tkr, setTkr] = useState('Kabul'); const [cek, setCek] = useState('');
  const [t, setT] = useState<OnayEkran | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState(''); const [kutu, setKutu] = useState<Record<string, boolean>>({}); const [kod, setKod] = useState(''); const [son, setSon] = useState<{ durum: string; onayKodu: string } | null>(null);
  const [m, setM] = useState(''); const [tk, setTk] = useState<string[]>([]); const [lehtar, setLehtar] = useState(''); const [secMalik, setSecMalik] = useState(''); // YG-1463
  const [malikDegil, setMalikDegil] = useState(false); const [malikAdi, setMalikAdi] = useState(''); // YG-103
  const [faturaBilgisi, setFaturaBilgisi] = useState(''); // YG-476
  useEffect(() => { void istek<OnayEkran>(`/onay/${belirtec}`).then(setT).catch((e) => setHata(e.message)); }, [belirtec]);
  const kodIste = async (kanal: string) => { setHata(''); setNot(''); try { await istek(`/onay/${belirtec}/kod`, { kanal }); setNot(kanal === 'E-posta' ? 'Kod e-posta adresinize gönderilmiştir.' : `Kod ••${t?.telefonSonu ?? ''} ile biten telefonunuza gönderilmiştir.`); } catch (x) { setHata((x as Error).message); void istek<OnayEkran>(`/onay/${belirtec}`).then(setT).catch(() => {}); } };
  const karar = async () => { setHata(''); try { setSon(await istek<{ durum: string; onayKodu: string }>(`/onay/${belirtec}/karar`, { kod, kutular: kutu, form: t?.formTuru === 'Teslim Kararı' ? { teslimKarar: tkr, cekince: cek } : t?.formTuru === 'Yetkili Malik Seçimi' ? { malik: secMalik } : t?.formTuru ? { mulkiyet: m, takyidat: tk, lehtar, malikDegil, malikAdi, faturaBilgisi: faturaBilgisi.trim() || undefined } : undefined })); } catch (x) { setHata((x as Error).message); } };
  const tumKutu = (t?.kutular ?? []).every((k) => !k.zorunlu || kutu[k.ad]);
  // DNT-129: yat sahibi teklifi portalda reddedebilir (önceden tek düğme vardı; ret yalnız ıslak imzayla girilebiliyordu). K-172: ret kesindir, dosya Müşteri Vazgeçti ile kapanışa gider.
  const teklifOnayi = ['ONY-23', 'ONY-25', 'ONY-26'].includes(t?.onyKod ?? ''); const [retTeyit, setRetTeyit] = useState(false);
  const reddet = async () => { setHata(''); try { setSon(await istek<{ durum: string; onayKodu: string }>(`/onay/${belirtec}/karar`, { kod, karar: 'Reddet', kutular: {} })); } catch (x) { setHata((x as Error).message); } };
  const icerik = !t ? (hata ? <div className="hata" role="alert">{hata}</div> : null) : son ? (
    <div className="ozet"><h2>{son.durum === 'Reddedildi' ? 'Kararınız Alınmıştır' : 'Onayınız Alınmıştır'}</h2><div>Onay Kodu: <b>{son.onayKodu}</b></div><div>Değerli onayınız için teşekkür ederiz.</div>{geri && <button className="btn" onClick={geri}>Ana Sayfaya Dön</button>}</div>
  ) : t.durum !== 'Bekliyor' ? (
    <div className="ozet"><h2>{t.baslik}</h2><DurumSatiri tur="dikkat" bas={<>Bu onay artık açık değildir ({t.durum})</>} />{geri && <button className="btn" onClick={geri}>Ana Sayfaya Dön</button>}</div>
  ) : (
    <div className="ozet">
      <h2>{t.baslik}</h2>
      {t.dosyaNo && <div className="not">Dosya No: {t.dosyaNo}</div>}
      <OnayMetni metin={t.metin} />{/* YG-1507 */}
      {t.formTuru === 'Teslim Kararı' && <>
        <label htmlFor="o-tk">Teslim Kararı</label><select id="o-tk" value={tkr} onChange={(e) => setTkr(e.target.value)}><option value="Kabul">Kabul</option><option value="Koşullu Kabul">Koşullu Kabul (çekinceli)</option></select>
        {tkr === 'Koşullu Kabul' && <><label htmlFor="o-c">Çekince</label><input id="o-c" value={cek} onChange={(e) => setCek(e.target.value)} /></>}
      </>}
      {t.formTuru === 'Yetkili Malik Seçimi' && <><label htmlFor="o-ym">{t.dil === 'en' ? 'Authorised Owner' : 'Yetkili Malik'}</label><select id="o-ym" value={secMalik} onChange={(e) => setSecMalik(e.target.value)}><option value="">{t.dil === 'en' ? 'Select' : 'Seçiniz'}</option>{(t.secenekler ?? []).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select></>}
      {t.formTuru === 'Mülkiyet Beyanı' && <>
        <label htmlFor="o-m">Mülkiyet Türü</label><select id="o-m" value={m} onChange={(e) => setM(e.target.value)}><option value="">Seçiniz</option>{MULKIYET.map((x) => <option key={x}>{x}</option>)}</select>
        <label>Takyidat</label>{TAKYIDAT.map((x) => <label className="kutu" key={x}><input type="checkbox" checked={tk.includes(x)} onChange={(e) => setTk((o) => (e.target.checked ? [...o, x] : o.filter((y) => y !== x)))} /><span>{x}</span></label>)}
        {m !== 'Malik' && m !== '' && <><label htmlFor="o-l">{m === 'Finansal kiralama (leasing)' ? 'Kiralayan (Leasing) Şirketi · Lehtar' : 'Lehtar'}</label><input id="o-l" value={lehtar} onChange={(e) => setLehtar(e.target.value)} /></>}
        {m === 'Finansal kiralama (leasing)' && <Aciklama>Leasingde siz kiracı olarak taraf olursunuz; kiralayan şirket malik olarak ayrıca kaydedilir.</Aciklama>}
        {m !== '' && m !== 'Finansal kiralama (leasing)' && <><label className="kutu"><input type="checkbox" checked={malikDegil} onChange={(e) => setMalikDegil(e.target.checked)} /><span>Yat belgesinde malik olarak ben yazılı değilim (yatı kullanıyorum)</span></label>
          {malikDegil && <><label htmlFor="o-ma">Yat Belgesindeki Malik</label><input id="o-ma" value={malikAdi} onChange={(e) => setMalikAdi(e.target.value)} /></>}</>}
        <label htmlFor="o-fb">{t.dil === 'en' ? 'Invoice Details (name or company, tax / ID no., tax office, address)' : 'Fatura Bilgileri (ad soyad veya unvan, vergi / kimlik no, vergi dairesi, adres)'}</label><textarea id="o-fb" maxLength={500} value={faturaBilgisi} onChange={(e) => setFaturaBilgisi(e.target.value)} />{/* YG-476 */}
      </>}
      {t.kutular.map((k) => <label className="kutu" key={k.ad}><input type="checkbox" checked={Boolean(kutu[k.ad])} onChange={(e) => setKutu((o) => ({ ...o, [k.ad]: e.target.checked }))} /><span>{k.ad}</span></label>)}
      {/* S4: düğme kanaldan bağımsız "Onaylıyorum"; kodun gittiği gerçek kanal bu bilgi satırında yazılır */}
      {not ? <div className="not" role="status">{not}</div> : t.kodKanali && <div className="not" role="status">{t.kodKanali === 'E-posta Kodu' ? 'Kod e-posta adresinize gönderilmiştir.' : `Kod ••${t.telefonSonu ?? ''} ile biten telefonunuza gönderilmiştir.`}</div>}
      {hata && <div className="hata" role="alert">{hata}</div>}
      <button type="button" className="btn2 birincil" onClick={() => void kodIste('SMS')}>SMS Kodu Gönder</button>
      {t.epostaKodu && <button type="button" className="btn2 kucuk birincil cerceve" onClick={() => void kodIste('E-posta')}>Kodu E-postayla Gönder</button>}
      <label htmlFor="o-k">Doğrulama Kodu</label><input id="o-k" inputMode="numeric" value={kod} onChange={(e) => setKod(e.target.value)} />
      <button className="btn" disabled={!tumKutu || kod.length !== 6} onClick={() => void karar()}>{t.dugme}</button>
      {teklifOnayi && <div className="kutu-grup">
        <Aciklama>Teklifi reddetmeniz kesin karardır; dosyanız kapanışa gider. Teklifte değişiklik istiyorsanız reddetmeden önce Dosya Sorumlunuzla görüşünüz.</Aciklama>
        <label className="kutu" htmlFor="o-ret"><input id="o-ret" type="checkbox" checked={retTeyit} onChange={(e) => setRetTeyit(e.target.checked)} /><span>Teklifi kabul etmiyorum</span></label>
        <button type="button" className="btn2 hayir" disabled={!retTeyit || kod.length !== 6} onClick={() => void reddet()}>Teklifi Reddet</button></div>}
      {geri && <button type="button" className="btn2 kucuk gezinme" onClick={geri}>Vazgeç</button>}
    </div>
  );
  if (gomulu) return icerik;
  return <div className="ilk"><div className="ilk-kart"><div className="ilk-bas"><img src="/lgm_yatay_tr.png" alt="LİMİT GLOBAL MARINE" /></div><div className="ilk-ic">{icerik}</div><div className="ilk-dip"><span className="ayrac" aria-hidden="true" /><img src="/yatonet.png" alt="YATONET 360" /></div></div></div>;
}

/** YG-1507: onaylı beyan metni yapılandırılmış gösterilir; "Onayınıza sunulan belgeler" bağlantılı liste, "Bilmeniz gereken önemli hususlar" numaralı maddeler. Metin değiştirilmez. */
/** YG-1566: acil yata erişim izni kırmızı acil kartı; "İzin Ver" (yeşil) / "İzin Verme" (kırmızı), karar SMS koduyla verilir. */
function AcilErisimKarti({ o, bitti }: { o: { kimlik: string; dosya_no: string | null }; bitti: () => void }) {
  const [b, setB] = useState<string | null>(null); const [t, setT] = useState<OnayEkran | null>(null); const [karar, setKarar] = useState<'Onayla' | 'Reddet' | null>(null);
  const [kod, setKod] = useState(''); const [kutu, setKutu] = useState<Record<string, boolean>>({}); const [not, setNot] = useState(''); const [hata, setHata] = useState('');
  const sec = async (k: 'Onayla' | 'Reddet') => {
    setHata('');
    try {
      const r = b ?? (await istek<{ belirtec: string }>(`/portal/onay/${o.kimlik}/ac`, {})).belirtec; setB(r);
      const e = t ?? await istek<OnayEkran>(`/onay/${r}`); setT(e);
      await istek(`/onay/${r}/kod`, { kanal: 'SMS' }); setKarar(k); setNot(`Doğrulama kodu ••${e.telefonSonu ?? ''} ile biten telefonunuza gönderilmiştir.`);
    } catch (x) { setHata((x as Error).message); }
  };
  const gonder = async () => { setHata(''); try { await istek(`/onay/${b}/karar`, { kod, karar, kutular: kutu }); bitti(); } catch (x) { setHata((x as Error).message); } };
  const eksik = karar === 'Onayla' && (t?.kutular ?? []).some((k) => k.zorunlu && !kutu[k.ad]);
  return <div className="hata" role="alert"><b>⚠ Acil: Yata Erişim İzni</b>{o.dosya_no ? ` · ${o.dosya_no}` : ''}
    <div>Acil müdahale için ekibin yata erişmesine izin vermeniz istenmektedir.</div>
    {!karar ? <div className="dugmeler"><button className="btn evet" onClick={() => void sec('Onayla')}>İzin Ver</button><button className="btn hayir" onClick={() => void sec('Reddet')}>İzin Verme</button></div> : <>
      {t && <OnayMetni metin={t.metin} />}
      {karar === 'Onayla' && t?.kutular.map((k) => <label className="kutu" key={k.ad}><input type="checkbox" checked={Boolean(kutu[k.ad])} onChange={(e) => setKutu({ ...kutu, [k.ad]: e.target.checked })} /><span>{k.ad}</span></label>)}
      {not && <div className="not" role="status">{not}</div>}
      <label htmlFor={`ak-${o.kimlik}`}>Doğrulama Kodu</label><input id={`ak-${o.kimlik}`} inputMode="numeric" autoComplete="one-time-code" value={kod} onChange={(e) => setKod(e.target.value)} />
      <div className="dugmeler"><button className={`btn ${karar === 'Onayla' ? 'evet' : 'hayir'}`} disabled={!kod.trim() || eksik} onClick={() => void gonder()}>{karar === 'Onayla' ? 'İzin Ver' : 'İzin Verme'}</button>
        <button className="btn2" onClick={() => { setKarar(null); setKod(''); setNot(''); }}>Vazgeç</button></div></>}
    {hata && <div>{hata}</div>}
  </div>;
}

function OnayMetni({ metin }: { metin: string }) {
  const BAS_B = /Onayınıza sunulan belgeler:|Documents submitted for your approval:/i; const BAS_H = /Bilmeniz gereken önemli hususlar:|Important points you should know:/i;
  const baglanti = (s: string) => s.split(/(https?:\/\/\S+)/g).map((x, i) => (/^https?:\/\//.test(x) ? <a key={i} href={x.replace(/[.,;)]+$/, '')} target="_blank" rel="noopener noreferrer">Görüntüle</a> : x));
  return <>{metin.split('\n').filter(Boolean).map((p, i) => {
    const b = BAS_B.exec(p); const h = BAS_H.exec(p);
    if (!b && !h) return <p key={i}>{baglanti(p)}</p>;
    const ilk = b ? p.slice(0, b.index) : p.slice(0, h!.index);
    const belgeKismi = b ? p.slice(b.index + b[0].length, h && h.index > b.index ? h.index : undefined) : '';
    const husus = h ? p.slice(h.index + h[0].length) : ''; const kutuIx = husus.search(/Kutu 1:|Box 1:/);
    const maddeler = (kutuIx >= 0 ? husus.slice(0, kutuIx) : husus).split(/\(\d\)\s*/).map((x) => x.trim()).filter(Boolean);
    return <div key={i}>{ilk.trim() && <p>{baglanti(ilk.trim())}</p>}
      {b && <><b>{b[0].replace(':', '')}</b><ul>{belgeKismi.split(';').map((x) => x.trim().replace(/\.$/, '')).filter(Boolean).map((x, n) => <li key={n}>{baglanti(x)}</li>)}</ul></>}
      {h && <><b>{h[0].replace(':', '')}</b><ol>{maddeler.map((x, n) => <li key={n}>{x}</li>)}</ol></>}</div>;
  })}</>;
}

/** Y1: Yat Sahibi Kaydı: telefon, kod, bilgiler. Koşul, aydınlatma ve izin adımları kayıt sonrası ilk giriş akışında gelir. */
/** YG-1566: metinler A2 taslağından. */
function Yetkilerim({ ben, y, yenile }: { ben: Ben; y: Yetkili; yenile: () => void }) {
  const [b, setB] = useState(''); const [h, setH] = useState('');
  return <>
    <Bolum b="Yetkilerim" />
    <div className="ozet">{y.sahip_ad} adına yapabileceğiniz işlemler aşağıda gösterilmiştir.
      {y.belge_durumu === 'Geçerli' ? <div>Yetki Belgesi Geçerli{y.ust_limit_eur ? ` · Üst Limit: ${eurB(y.ust_limit_eur)}` : ''}{y.bitis_tarihi ? ` · Bitiş: ${y.bitis_tarihi}` : ''}{!y.odeme_yetkisi && <div><b>Ödeme ve Onay Yetkisi: Yok</b> · Onay işlemleri yat sahibine gönderilir.</div>}<div>Yetki sınırınızı aşan veya yetki belgenizde yer almayan işlemler yat sahibinin onayına iletilir.</div></div>
        : y.belge_durumu === 'Kontrolde' ? <div>Yetki belgeniz kontrol edilmektedir.</div>
        : <><div><b>Yetki Belgesi Bekleniyor</b></div><div>Yetki belgeniz sisteme ulaşana kadar dosyaları, teknik raporu ve fiyat teklifini görüntüleyebilirsiniz; onay veremezsiniz. Onay işlemleri yat sahibine gönderilir.</div><div>Vekâletname, yetki yazısı veya yat yönetim sözleşmesi (PDF ya da fotoğraf).</div>
          {h && <div className="hata" role="alert">{h}</div>}<BelgeSec ad="Yetki Belgesi" tur="Yetki Belgesi" bagTuru="Yat Yetkilisi" bagKimligi={ben.kimlik} deger={b} sec={setB} /><button className="btn2 birincil" disabled={!b} onClick={() => void istek('/yetkilerim/belge', { belge: b }).then(yenile).catch((e) => setH(e.message))}>Yetki Belgesi Yükle</button></>}
    </div>
  </>;
}

export function YatSahibiKayit({ bitti, geri, yetkili }: { bitti: () => void; geri: () => void; yetkili?: boolean }) {
  const [yt, setYt] = useState({ rol: '', sahipAd: '', sahipTelefon: '+90', sahipEposta: '' });
  const [adim, setAdim] = useState<'tel' | 'kod'>('tel'); const [tel, setTel] = useState('+90'); const [kod, setKod] = useState(''); const [ad, setAd] = useState(''); const [ep, setEp] = useState(''); const [hata, setHata] = useState('');
  const kodAl = async (e: FormEvent) => { e.preventDefault(); setHata(''); try { await istek('/kayit/kod', { telefon: tel }); setAdim('kod'); } catch (x) { setHata((x as Error).message); } };
  const tamam = async (e: FormEvent) => { e.preventDefault(); setHata(''); try { await istek('/kayit/tamamla', { telefon: tel, kod, ad, eposta: ep || undefined, yetkili: yetkili ? { ...yt, sahipEposta: yt.sahipEposta || undefined } : undefined }); bitti(); } catch (x) { setHata((x as Error).message); } };
  return (
    <div>
      <h2>{yetkili ? 'Yat Sahibi Adına İşlem Yapıyorum' : 'Yat Sahibi Kaydı'}</h2>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {adim === 'tel' ? (
        <form onSubmit={(e) => void kodAl(e)}>
          <Aciklama>Doğrulama kodu almak için cep telefonu numaranızı giriniz.</Aciklama>
          <label htmlFor="y-t">Telefon</label><input id="y-t" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} />
          <button className="btn">SMS Kodu Gönder</button>
        </form>
      ) : (
        <form onSubmit={(e) => void tamam(e)}>
          <div className="yan"><label htmlFor="y-k">Doğrulama Kodu</label><input id="y-k" inputMode="numeric" value={kod} onChange={(e) => setKod(e.target.value)} />
          <label htmlFor="y-a">Ad Soyad</label><input required id="y-a" value={ad} onChange={(e) => setAd(e.target.value)} />
          <label htmlFor="y-e">E-posta</label><input id="y-e" type="email" value={ep} onChange={(e) => setEp(e.target.value)} /></div>
          <Aciklama>Teklif ve belgeleriniz PDF olarak bu adrese de gönderilecektir.</Aciklama>
          {yetkili && <>
            <label htmlFor="yy-r">Yat Sahibine Göre Rolünüz</label><select required id="yy-r" value={yt.rol} onChange={(e) => setYt({ ...yt, rol: e.target.value })}><option value="">Seçiniz</option>{['Yatın Kaptanı', 'Yat Sahibinin Yetkili Temsilcisi', 'Yat Yönetim Şirketi / İşletmeci', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Yat Brokeri', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select>
            <Aciklama>Adına işlem yaptığınız yat sahibinin bilgilerini giriniz. Yat sahibine bilgilendirme mesajı gönderilecektir.</Aciklama>
            <div className="yan"><label htmlFor="yy-a">Yat Sahibinin Adı Soyadı / Unvanı</label><input required id="yy-a" value={yt.sahipAd} onChange={(e) => setYt({ ...yt, sahipAd: e.target.value })} />
            <label htmlFor="yy-t">Yat Sahibinin Cep Telefonu</label><input id="yy-t" inputMode="tel" value={yt.sahipTelefon} onChange={(e) => setYt({ ...yt, sahipTelefon: e.target.value })} />
            <label htmlFor="yy-e">Yat Sahibinin E-postası</label><input id="yy-e" type="email" value={yt.sahipEposta} onChange={(e) => setYt({ ...yt, sahipEposta: e.target.value })} /></div>
            <Aciklama>Yetki belgesi olmadan talep açabilir ve dosyayı izleyebilirsiniz. Teklif onayı gibi işlemler yalnız yetki belgesinde yazılı kapsam, tutar ve süre içinde yapılabilir.</Aciklama>
          </>}
          <button className="btn" disabled={kod.length !== 6 || !ad.trim() || (yetkili && (!yt.rol || !yt.sahipAd.trim()))}>Hesabımı Oluştur</button>
        </form>
      )}
      <button type="button" className="btn2 kucuk gezinme" onClick={geri}>← Geri</button>
    </div>
  );
}

/** YG-887: kalem, tutar ve gerekçe; itiraz edilmeyen kısım ödenince teslim yapılır. */
function FaturaItiraz({ id }: { id: string }) {
  const [ac, setAc] = useState(false); const [f, setF] = useState({ kalem: '', tutar: '', gerekce: '' }); const [m, setM] = useState('');
  if (!ac) return <button className="btn2 kucuk ertele cerceve" onClick={() => setAc(true)}>İtiraz Et</button>;
  return <><label htmlFor={`fi-k-${id}`}>İtiraz Edilen Kalem</label><input id={`fi-k-${id}`} value={f.kalem} onChange={(e) => setF({ ...f, kalem: e.target.value })} /><label htmlFor={`fi-t-${id}`}>Tutar (EUR)</label><input id={`fi-t-${id}`} value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /><label htmlFor={`fi-g-${id}`}>Gerekçe</label><input id={`fi-g-${id}`} value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} /><button className="btn2 kucuk ertele" onClick={() => void istek(`/fatura/${id}/itiraz`, { kalem: f.kalem, gerekce: f.gerekce, tutar: sayiOku(f.tutar) }).then(() => setM('İtirazınız alındı; yanıt bekleniyor.')).catch((e) => setM(e.message))}>İtirazı Gönder</button>{m && <div className="not" role="status">{m}</div>}</>;
}

/** YG-1070, ONY-14: sizi yat sahibi gösteren yetkililer; atama SMS kodlu ekranda onaylanır. */
function YetkiliAtama() {
  const [l, setL] = useState<{ kullanici_ref: string; rol: string; ad_soyad: string; belge_durumu: string; ust_limit_eur: string | null; bitis_tarihi: string | null }[]>([]); const [ac, setAc] = useState(''); const [f, setF] = useState({ yatlar: '', limit: '', bitis: '', odeme: false, bilgi: false }); const [m, setM] = useState('');
  useEffect(() => { void istek<typeof l>('/portal/yetkililerim').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <><Bolum b="Yetkililerim" />{m && <div className="not" role="status">{m}</div>}{l.map((y) => <div className="ozet" key={y.kullanici_ref}><div>{y.ad_soyad} · {y.rol} · {y.belge_durumu}{y.ust_limit_eur !== null ? ` · ${eurB(y.ust_limit_eur)}` : ''}{y.bitis_tarihi ? ` · Bitiş: ${y.bitis_tarihi.split('-').reverse().join('.')}` : ''}</div>{ac === y.kullanici_ref ? <><label htmlFor="ya-y">Kapsadığı Yatlar (Virgülle)</label><input id="ya-y" value={f.yatlar} onChange={(e) => setF({ ...f, yatlar: e.target.value })} /><label htmlFor="ya-l">Tek İşlem Üst Limiti (EUR){y.rol === 'Yatın Kaptanı' ? ' · Boşsa Sıfır' : ''}</label><input id="ya-l" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} /><label htmlFor="ya-b">Bitiş Tarihi</label><input id="ya-b" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /><label className="kutu"><input type="checkbox" checked={f.odeme} onChange={(e) => setF({ ...f, odeme: e.target.checked })} /><span>Ödeme Yetkisi (limit girilirse)</span></label><label className="kutu"><input type="checkbox" checked={f.bilgi} onChange={(e) => setF({ ...f, bilgi: e.target.checked })} /><span>Bilgi Paylaşım İzni</span></label><button className="btn2 kucuk evet" onClick={() => void istek(`/portal/yetkili/${y.kullanici_ref}/atama`, { yatlar: f.yatlar.split(',').map((s) => s.trim()).filter(Boolean), islemler: ['ONY-23', 'ONY-25', 'ONY-27'], limit: f.limit ? sayiOku(f.limit) : undefined, bitis: f.bitis, odeme: f.odeme, bilgi: f.bilgi }).then(() => { setAc(''); setM('Atama, onayınız için Onayınızı Bekleyenler bölümüne eklendi.'); }).catch((e) => setM(e.message))}>Atamayı Onaya Gönder</button></> : <button className="btn2 kucuk birincil" onClick={() => setAc(y.kullanici_ref)}>Yetki Ata</button>}</div>)}</>;
}

/** OND-12: dosya açılmadan önceki bildirimin ayrıntısı; fotoğraf ekleme (5 sınırı) ve Bildirimden Vazgeç. */
function TalepAyrintisi({ id }: { id: string }) {
  const [ac, setAc] = useState(false); const [v, setV] = useState<{ ozet: string; konum: string; fotolar: string[]; fotoEklenebilir: number; vazgecildi: boolean } | null>(null);
  const [n, setN] = useState(''); const [m, setM] = useState(''); const [h, setH] = useState(''); const [yeniFoto, setYeniFoto] = useState<string[]>([]);
  const yk = () => void istek<NonNullable<typeof v>>(`/portal/talep/${id}`).then(setV).catch((e) => setH((e as Error).message));
  if (!ac) return <button type="button" className="btn2 kucuk" onClick={() => { setAc(true); yk(); }}>Ayrıntı</button>;
  if (!v) return h ? <div className="hata" role="alert">{h}</div> : null;
  // FOT-1: talebe ek fotoğraflar birden çok seçilebilir; her biri ayrı yüklenir, hata yanında yazar.
  const fotoYukle = async (f: File) => { setH(''); const q = new URLSearchParams({ ad: f.name, tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: id, kaynak: 'Sistem', dosya: f.name }); const r = await belgeGonder(q, f); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(r.status === 409 ? 'Bu fotoğraf zaten eklendi.' : (j.hata ?? 'Fotoğraf eklenemedi.')); return j.belge as string; };
  return <div className="ozet">{m && <div className="not" role="status">{m}</div>}{h && <div className="hata" role="alert">{h}</div>}
    <div><b>Bildiriminiz:</b> {v.ozet}</div><div><b>Yer:</b> {v.konum}</div>
    <div><b>Fotoğraflar:</b> {v.fotolar.length ? v.fotolar.join(', ') : 'Yok'}</div>
    {v.fotoEklenebilir > 0 && !v.vazgecildi && <FotografListesi id={`ta-f-${id}`} etiket="Fotoğraflar" azami={5} mevcut={v.fotolar.length} kamera degerler={yeniFoto} degis={(l) => { setYeniFoto(l); setM('Fotoğraf eklendi.'); yk(); }} yukle={fotoYukle} />}
    {v.vazgecildi ? <div className="not">Vazgeçme bildiriminiz alındı; talebiniz LGM tarafından kapatılacaktır.</div> : <>
      <label htmlFor={`ta-v-${id}`}>Vazgeçme Nedeni</label><input id={`ta-v-${id}`} value={n} onChange={(e) => setN(e.target.value)} />
      <button className="btn2 kucuk hayir" disabled={n.trim().length < 3} onClick={() => void istek(`/portal/talep/${id}/vazgec`, { neden: n.trim() }).then(() => { setM('Vazgeçme bildiriminiz LGM\'ye iletildi.'); yk(); }).catch((e) => setH((e as Error).message))}>Bildirimden Vazgeç</button></>}
    <button type="button" className="btn2 kucuk" onClick={() => setAc(false)}>Kapat</button></div>;
}

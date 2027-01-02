import { virgulle } from './ceviri';
import { Blok } from './SiradakiAdim';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama } from './Aciklama';
import { AD } from './AlanDeger';
import { STablo, durumRenk } from './SiraliTablo';
import { OnayaGonder } from './Dugme';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { Bolum } from './BolumAciklama';
import { EksikSatiri, eksikAlanlar, ilkEksigeGit, type EksikAlan } from './Eksik';

const TURLER = ['Kompozit Laminasyon ve Kür', 'Yapıştırma, Sızdırmazlık ve Dolgu'];
type Sinir = { tur: string; sicaklikMin: number | null; sicaklikMax: number | null; nemMin: number | null; nemMax: number | null };
type Foy = { malzeme: string; bolge: string | null };
type Rapor = { kimlik: string; rapor_no: string; durum: string; kapsam: string; malzeme_tablosu: string; uygulama_sirasi: string; eszamanli_yapilamaz: string | null; muadil_parcalar: string[]; sinirlar: Sinir[]; veri_foyleri?: Foy[] | null };
type FirmaRapor = { rapor_no: string; kapsam: string; malzeme_tablosu: string; uygulama_sirasi: string; eszamanli_yapilamaz: string | null; sinirlar?: Sinir[]; veri_foyleri?: Foy[] | null };

const aralik = (a: number | null, b: number | null, birim: string) => (a === null && b === null ? null : `${a ?? '—'} … ${b ?? '—'} ${birim}`);
const sinirMetni = (l: Sinir[] | undefined) => (l ?? []).map((s) => [s.tur, aralik(s.sicaklikMin, s.sicaklikMax, '°C'), aralik(s.nemMin, s.nemMax, '% nem')].filter(Boolean).join(' · ')).join('\n');

/** İZL-5: onay görünümü, firma görünümü ve PDF aynı iki bölümle: 1. Onarım Yöntemi, 2. Malzeme. */
function RaporBolumleri({ r, muadil }: { r: FirmaRapor; muadil?: string[] }) {
  const sm = sinirMetni(r.sinirlar); const foy = (r.veri_foyleri ?? []).map((f) => (f.bolge ? `${f.malzeme} (${f.bolge})` : f.malzeme)).join(', ');
  return <>
    <Bolum b="1. Onarım Yöntemi" sinif="numarali" />
    <div className="ozet"><AD et="Yöntem Kapsamı">{r.kapsam}</AD><AD et="Uygulama Sırası">{r.uygulama_sirasi}</AD>{r.eszamanli_yapilamaz && <AD et="Eş Zamanlı Yapılamayacak İşler">{r.eszamanli_yapilamaz}</AD>}{sm && <AD et="Proses Sınırları">{sm}</AD>}</div>
    <Bolum b="2. Malzeme" sinif="numarali" />
    <div className="ozet"><AD et="Malzeme Tablosu">{r.malzeme_tablosu}</AD>{muadil && muadil.length > 0 && <AD et="Muadil Parçalar">{muadil.join(', ')}</AD>}{foy && <AD et="Malzeme Veri Föyleri">{foy}</AD>}</div>
  </>;
}

/**
 * YG-1454: Teknik Uzman hazırlar, Teknik Müdür onaylar; proses sınırları iş emrine aktarılır.
 * YNT-3 (CEO 01.01.2027, A): bölüm yalnız Teknik Müdür keşif paketinde "Onarım yöntem raporu gerekli" dediyse veya dosyada rapor varsa görünür.
 * Uygulayıcı bildirimi (01.01.2027): boş kutu kalmaz, zorunlu notu tekrar etmez, iç başlıklar sayfa numarasına eklenmez (3. 1. değil 1.), sonuç iletisi düğmenin yanında;
 * rapor ekleyemeyen kişi (ör. rol önizlemesi, ekipte Teknik Uzman değil) nedenini nazik bir cümleyle görür.
 */
export function YontemRaporu({ dosya, hazirlar: hazirlar0 = true }: { dosya: string; hazirlar?: boolean }) {
  const bos = { kapsam: '', malzeme: '', sira: '', eszamanli: '', muadil: '', tur: TURLER[0]!, sicaklikMin: '', sicaklikMax: '', nemMin: '', nemMax: '' };
  const [l, setL] = useState<Rapor[] | null>(null); const [f, setF] = useState(bos); const [m, setM] = useState(''); const [acik, setAcik] = useState<string | null>(null);
  const [vf, setVf] = useState<{ malzeme: string; bolge: string; belge: string }[]>([{ malzeme: '', bolge: '', belge: '' }]); // YG-133
  const [oz, setOz] = useState<{ gerekli: boolean; hazirlar: boolean } | null>(null); const [onizleme, setOnizleme] = useState(false);
  const yk = () => istek<{ gerekli: boolean; hazirlar: boolean; raporlar: Rapor[] }>(`/dosya/${dosya}/yontem-raporu?ozet=1`).then((r) => { setL(r.raporlar); setOz({ gerekli: r.gerekli, hazirlar: r.hazirlar }); if (!r.hazirlar && r.gerekli) void istek<{ onizlemede: boolean }>('/deneme/roller').then((x) => setOnizleme(Boolean(x.onizlemede))).catch(() => setOnizleme(false)); }).catch(() => setL(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!l || !oz) return null;
  if (!oz.gerekli && l.length === 0) return null; // YNT-3: varsayılan Gerekmez
  const hazirlar = hazirlar0 && oz.hazirlar;
  const al = (a: keyof typeof bos, ad: string, uzun = false, zorunlu = false) => <><label htmlFor={`yr-${a}`}>{ad}</label>{uzun ? <textarea id={`yr-${a}`} rows={3} required={zorunlu} value={f[a]} onChange={(e) => setF({ ...f, [a]: e.target.value })} /> : <input id={`yr-${a}`} required={zorunlu} value={f[a]} onChange={(e) => setF({ ...f, [a]: e.target.value })} />}</>;
  const sinirVar = [f.sicaklikMin, f.sicaklikMax, f.nemMin, f.nemMax].some((x) => x.trim());
  const doluFoy = vf.filter((x) => x.malzeme.trim() || x.belge);
  // ZOR-1: eksik alanlar adıyla; sunucunun kuralıyla aynı (kapsam, malzeme tablosu, uygulama sırası, en az bir veri föyü ve her föyde malzeme ile belge).
  const alanlar: EksikAlan[] = [
    { ad: 'Yöntem Kapsamı', id: 'yr-kapsam', dolu: Boolean(f.kapsam.trim()) },
    { ad: 'Uygulama Sırası', id: 'yr-sira', dolu: Boolean(f.sira.trim()) },
    { ad: 'Malzeme Tablosu', id: 'yr-malzeme', dolu: Boolean(f.malzeme.trim()) },
    ...(doluFoy.length ? vf.flatMap((x, n) => (x.malzeme.trim() || x.belge ? [{ ad: `Malzeme ${n + 1}`, id: `vf-m-${n}`, dolu: Boolean(x.malzeme.trim()) }, { ad: `Veri Föyü ${n + 1}`, id: `vf-b-${n}`, dolu: Boolean(x.belge) }] : []))
      : [{ ad: 'Malzeme Veri Föyü', id: 'vf-m-0', dolu: false }]),
  ];
  const eksik = eksikAlanlar(alanlar).map((a) => a.ad);
  const kaydet = () => {
    if (ilkEksigeGit(alanlar)) { setM(`Eksik: ${virgulle(eksik)}.`); return; }
    void istek<{ raporNo: string }>(`/dosya/${dosya}/yontem-raporu`, { kapsam: f.kapsam, malzeme: f.malzeme, sira: f.sira, eszamanli: f.eszamanli || undefined, muadil: f.muadil.split('\n').map((x) => x.trim()).filter(Boolean), veriFoyleri: doluFoy, sinirlar: sinirVar ? [{ tur: f.tur, sicaklikMin: f.sicaklikMin, sicaklikMax: f.sicaklikMax, nemMin: f.nemMin, nemMax: f.nemMax }] : [] })
      .then((r) => { setM(`${r.raporNo} Teknik Müdür onayına gönderildi. Onaylanınca bekleyen onarım iş emri kendiliğinden onaya gider.`); setF(bos); setVf([{ malzeme: '', bolge: '', belge: '' }]); return yk(); }).catch((e) => setM(e.message));
  };
  const onayda = l.some((x) => x.durum === 'Onayda');
  return <Blok baslik="Onarım Yöntem Raporu" sade>{m && !(hazirlar && !onayda) && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="ozet"><div className="tablo"><STablo className="kartli"><thead><tr><th>Rapor No</th><th className="sut-dar">Durum</th><th className="sut-dar">İşlem</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Rapor No"><b>{x.rapor_no}</b>{acik === x.kimlik && <RaporBolumleri r={x} muadil={x.muadil_parcalar} />}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td>
        <td data-ad="İşlem" className="sut-dar"><button className="btn2 kucuk birincil" onClick={() => setAcik(acik === x.kimlik ? null : x.kimlik)}>{acik === x.kimlik ? 'Gizle' : 'Raporu Gör'}</button></td></tr>)}</tbody></STablo></div></div>}
    {hazirlar && onayda && <div className="not">Rapor Teknik Müdür onayındadır; onaylanınca bekleyen onarım iş emri kendiliğinden onaya gider.</div>}
    {hazirlar && !onayda && <>
      <div className="form-ipucu">Önce onarım yöntemini, sonra malzemeleri ve her malzemenin veri föyünü giriniz; Onaya Gönder ile rapor Teknik Müdüre gider.</div>
      <Bolum b="1. Onarım Yöntemi" sinif="numarali" />
      {al('kapsam', 'Yöntem Kapsamı', true, true)}{al('sira', 'Uygulama Sırası', true, true)}{al('eszamanli', 'Eş Zamanlı Yapılamayacak İşler', true)}
      <label htmlFor="yr-tur">Proses Türü (Sınır)</label><select id="yr-tur" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{TURLER.map((x) => <option key={x}>{x}</option>)}</select>
      <div className="yan">{al('sicaklikMin', 'Sıcaklık Alt (°C)')}{al('sicaklikMax', 'Sıcaklık Üst (°C)')}</div>
      <div className="yan">{al('nemMin', 'Nem Alt (%)')}{al('nemMax', 'Nem Üst (%)')}</div>
      <Bolum b="2. Malzeme" sinif="numarali" />
      {al('malzeme', 'Malzeme Tablosu', true, true)}{al('muadil', 'Muadil Parçalar (Her Satıra Bir Parça)', true)}
      <Bolum b="Malzeme Veri Föyleri (Her Malzeme için)" ad="3. Malzeme Veri Föyleri (Her Malzeme İçin)" sinif="numarali" />
      {vf.map((x, n) => <div key={n} className="ozet"><label htmlFor={`vf-m-${n}`}>Malzeme</label><input id={`vf-m-${n}`} required value={x.malzeme} onChange={(e) => setVf(vf.map((z, k) => (k === n ? { ...z, malzeme: e.target.value } : z)))} />
        <label htmlFor={`vf-bo-${n}`}>Hasar Bölgesi</label><input id={`vf-bo-${n}`} value={x.bolge} onChange={(e) => setVf(vf.map((z, k) => (k === n ? { ...z, bolge: e.target.value } : z)))} />
        <div id={`vf-b-${n}`} tabIndex={-1}><BelgeSec ad={`Veri Föyü ${n + 1}`} etiket={`Veri Föyü ${n + 1} *`} bagTuru="Dosya" bagKimligi={dosya} deger={x.belge} sec={(v) => setVf(vf.map((z, k) => (k === n ? { ...z, belge: v } : z)))} />{x.belge && <div className="not">Veri föyü yüklendi.</div>}</div></div>)}
      <button className="btn2 kucuk birincil" onClick={() => setVf([...vf, { malzeme: '', bolge: '', belge: '' }])}>Malzeme Ekle</button>
      <EksikSatiri eksik={eksik} eylem="Yöntem raporu kaydedilemez" alanlar={alanlar} />
      <OnayaGonder rol="Teknik Müdür" className="btn2" onClick={kaydet}>Onaya Gönder</OnayaGonder>
      {m && <div className="not" role="status">{m}</div>}</>}
    {!hazirlar && !l.some((x) => ['Onayda', 'Onaylı'].includes(x.durum)) && <Aciklama>{onizleme ? 'Rol önizlemesinde bu dosyanın ekibinde Teknik Uzman olarak yer almadığınız için rapor ekleyemezsiniz. Raporu dosyanın Teknik Uzmanı hazırlar, Teknik Müdür onaylar; denemek için Teknik Uzman hesabıyla giriş yapmanızı rica ederiz.' : 'Onarım Yöntem Raporunu dosyanın Teknik Uzmanı hazırlar, Teknik Müdür onaylar.'}</Aciklama>}
  </Blok>;
}

/** K-192: firmaya ON iş emrinin bağlayıcı eki. */
export function YontemRaporuFirma({ isEmri }: { isEmri: string }) {
  const [r, setR] = useState<FirmaRapor | null>(null);
  useEffect(() => { void istek<FirmaRapor | null>(`/firma-portal/is-emri/${isEmri}/yontem-raporu`).then(setR).catch(() => setR(null)); }, [isEmri]);
  if (!r) return null;
  return <div className="blok"><Bolum b="İş Emri Onarım Yöntem Raporu" ad={`Onarım Yöntem Raporu · ${r.rapor_no}`} />
    <RaporBolumleri r={r} /></div>;
}

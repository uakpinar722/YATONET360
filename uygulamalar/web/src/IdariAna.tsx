import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama, ay } from './Aciklama';
import { Bos } from './Bos';
import { useEffect, useState, type ReactNode } from 'react';
import { SeyahatAyrinti } from './Seyahat';
import { istek } from './api';
import { miktar, sayiOku } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type Kart = { sira: number; tedarikci: string; tutar: string; gecerlilik: string };
type V = {
  rol: 'Sorumlu' | 'Müdür' | 'Uzman';
  yeniTalepler: { kimlik: string; talep_no: string; konu: string; son_zaman: string | null }[];
  iadeEdilenler: { kimlik: string; talep_no: string; konu: string }[];
  mudurde: { kimlik: string; talep_no: string; konu: string; kategori: string; teknik_sart: string; miktar: string; bt_sartname: string | null; hazirlayan: string; kartlar: Kart[] | null }[];
  siparisler: { kimlik: string; siparis_no: string; konu: string; durum: string; siparis_tutar_eur: string; teslim_plan: string | null; eslesme: string | null; tedarikci: string | null }[];
  tedarikciler: { kimlik: string; ad: string; iban: string | null; iban_onayli: boolean }[];
  varliklar: { kimlik: string; varlik_no: string; ad: string; tur: string; durum: string; kritik_cihaz: string | null; yedek: string | null; zimmetli: string | null; mdm_kimligi?: string | null }[];
  sarf: { kimlik: string; ad: string; birim: string; miktar: string; kritik: boolean }[];
  sozlesmeler: { kimlik: string; sozlesme_no: string; karsi_taraf: string; konu: string; bitis: string; durum: string; kalan: number }[];
  butce: { kimlik: string; yil: number; kalem: string; tutar_eur: string; durum: string }[];
  butceGerceklesen?: { yil: number; tutar: string }[];
  uyarilar: { kimlik: string; baslik: string; ozet: string | null }[];
};
const t = (x: string | number) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sayi = (x?: string) => sayiOku(x ?? '');
type Sy = { kimlik: string; talep_no: string; cikis: string; duraklar?: string[]; varis: string; gidis: string; donus: string; durum: string; personel: string; rezervasyon: number };
const tr = (d: string) => d.slice(0, 10).split('-').reverse().join('.');
const kalanSaat = (s: string | null) => (s ? Math.round((+new Date(s) - Date.now()) / 3_600_000) : null);
/** YG-1617 (A30 İdari İşler Uzmanı), YG-1620 (A31 İdari İşler Uzmanı) ana ekranı. */
export function IdariAna() {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [kartlar, setKartlar] = useState<Record<string, { tedarikci: string; tutar: string; gecerlilik: string }[]>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/idari-ana').then(setV).catch(() => setV(null));
  // EKS-10: onaylı seyahatlerin rezervasyonu da İdari İşler Uzmanını bekler; mevcut seyahat listesi (İdari İşler tüm talepleri görür).
  const [seyahatler, setSeyahatler] = useState<Sy[]>([]); const [syAc, setSyAc] = useState(''); const [isle, setIsle] = useState(''); // EKS10-T4: formu açık satır
  const syYk = () => void istek<{ idari: boolean; talepler: Sy[] }>('/seyahat').then((r) => setSeyahatler(r.idari ? r.talepler : [])).catch(() => setSeyahatler([]));
  useEffect(() => { void yk(); syYk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, s: string | ((r: unknown) => string)) => void p.then((r) => { setM(typeof s === 'string' ? s : s(r)); return yk(); }).catch((e) => setM(e.message));
  const al = (k: string, et: string, tip = 'text') => <span key={k}><label htmlFor={`ia-${k}`}>{et}</label><input id={`ia-${k}`} type={tip} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></span>;
  const tedSec = (k: string, d: string, f: (x: string) => void) => <select id={k} value={d} onChange={(e) => f(e.target.value)}><option value="">Tedarikçi</option>{v.tedarikciler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select>;
  const mud = v.rol !== 'Sorumlu'; const sor = v.rol !== 'Müdür'; // R01: İdari İşler Uzmanı her iki adımı yürütür
  // EKS-10: tek Bekleyen Talepler listesinin satırları; sıra: grup (1 hazırlanacak, 2 sunulacak sipariş, rezervasyon ve teslim girişi, 3 bilgi için iade), grup içinde son zaman.
  type Bek = { k: string; no: string; tur: string; konu: ReactNode; durum: string; renk: string; son: string | null; grup: number; islem: ReactNode };
  const bekleyen: Bek[] = [
    ...(sor ? v.yeniTalepler.map((x): Bek => { const l = kartlar[x.kimlik] ?? [{ tedarikci: '', tutar: '', gecerlilik: '' }]; return { k: x.kimlik, no: x.talep_no, tur: 'Malzeme veya Hizmet', konu: x.konu, durum: 'Sipariş Hazırlanacak', renk: 'sari', son: x.son_zaman, grup: 1, islem: <>
      {/* EKS10-T4 (CEO 21.12.2026): sipariş hazırlığı formu satırda kapalı durur; yalnız İşle ile açılır. */}
      <button className="btn2 kucuk birincil" aria-expanded={isle === x.kimlik} onClick={() => setIsle(isle === x.kimlik ? '' : x.kimlik)}>{isle === x.kimlik ? 'Formu Kapat' : 'İşle'}</button>
      {isle === x.kimlik && <div className="tam">
      <label htmlFor={`ia-kat-${x.kimlik}`}>Kategori</label><select id={`ia-kat-${x.kimlik}`} value={g[`kat${x.kimlik}`] ?? 'Genel'} onChange={(e) => setG({ ...g, [`kat${x.kimlik}`]: e.target.value })}><option>Genel</option><option>Bilgi Teknolojisi</option></select>
      {al(`ts${x.kimlik}`, 'Teknik Şart')}{al(`mk${x.kimlik}`, 'Miktar')}
      {l.map((k, n) => <div key={n} className="tam">{tedSec(`ia-kt-${x.kimlik}-${n}`, k.tedarikci, (y) => setKartlar({ ...kartlar, [x.kimlik]: l.map((z, j) => (j === n ? { ...z, tedarikci: y } : z)) }))}<input aria-label="Fiyat (EUR)" placeholder="Fiyat (EUR)" value={k.tutar} onChange={(e) => setKartlar({ ...kartlar, [x.kimlik]: l.map((z, j) => (j === n ? { ...z, tutar: e.target.value } : z)) })} /><input aria-label="Geçerlilik" type="date" value={k.gecerlilik} onChange={(e) => setKartlar({ ...kartlar, [x.kimlik]: l.map((z, j) => (j === n ? { ...z, gecerlilik: e.target.value } : z)) })} /></div>)}
      <button className="btn2 kucuk birincil" onClick={() => setKartlar({ ...kartlar, [x.kimlik]: [...l, { tedarikci: '', tutar: '', gecerlilik: '' }] })}>Fiyat Kartı Ekle</button>
      {/* SDL-M8 (CEO 31.12.2026): talep ve sipariş tek form; seçilen fiyat kartı ve planlanan teslimle sipariş aynı adımda sunulur, eşik ve bütçe içindeyse kendiliğinden onaylanır. */}
      {(g[`kat${x.kimlik}`] ?? 'Genel') !== 'Bilgi Teknolojisi' && <><label htmlFor={`ia-sc-${x.kimlik}`}>Seçilen Fiyat Kartı</label><select id={`ia-sc-${x.kimlik}`} value={g[`sc${x.kimlik}`] ?? '1'} onChange={(e) => setG({ ...g, [`sc${x.kimlik}`]: e.target.value })}>{l.map((k, n) => <option key={n} value={n + 1}>{n + 1}. {v.tedarikciler.find((z) => z.kimlik === k.tedarikci)?.ad ?? 'Tedarikçi'}{k.tutar ? ` · ${k.tutar} EUR` : ''}</option>)}</select>{al(`tp${x.kimlik}`, 'Planlanan Teslim', 'date')}</>}
      <OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" onClick={() => is(istek<{ kendiliginden?: boolean; durum?: string }>(`/idari-talep/${x.kimlik}/satin-alma`, { kategori: g[`kat${x.kimlik}`] ?? 'Genel', teknikSart: g[`ts${x.kimlik}`], miktar: sayi(g[`mk${x.kimlik}`]), kartlar: l.map((k) => ({ ...k, tutar: sayi(k.tutar) })), secilen: Number(g[`sc${x.kimlik}`] ?? 1), teslimPlan: g[`tp${x.kimlik}`] || undefined }), (r) => (r as { kendiliginden?: boolean })?.kendiliginden ? 'Sipariş bütçe içinde kendiliğinden onaylandı; Ticari İşler Direktörüne bilgi gitti.' : 'Sipariş onaya gönderildi.')}>Siparişi Onaya Gönder</OnayaGonder></div>}</> }; }) : []),
    ...(mud ? v.mudurde.map((x): Bek => ({ k: x.kimlik, no: x.talep_no, tur: 'Malzeme veya Hizmet', durum: 'Sipariş Sunulacak', renk: 'lac', son: null, grup: 2,
      konu: <>{x.konu}<div className="not">{x.kategori} · Teknik Şart: {x.teknik_sart} · Miktar: {miktar(x.miktar)} · Hazırlayan: {x.hazirlayan}{x.kategori === 'Bilgi Teknolojisi' ? ` · BT Şartnamesi: ${x.bt_sartname ? 'Var' : 'Bekleniyor'}` : ''}</div></>, islem: <div className="tam">
      <label htmlFor={`ia-ks-${x.kimlik}`}>Fiyat Kartı</label><select id={`ia-ks-${x.kimlik}`} value={g[`ks${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`ks${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{(x.kartlar ?? []).map((k) => <option key={k.sira} value={k.sira}>{k.tedarikci} · {t(k.tutar)} EUR · {k.gecerlilik.slice(0, 10).split('-').reverse().join('.')}</option>)}</select>
      {al(`tp${x.kimlik}`, 'Planlanan Teslim', 'date')}<OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" onClick={() => is(istek(`/idari-talep/${x.kimlik}/siparis`, { kart: Number(g[`ks${x.kimlik}`]), teslimPlan: g[`tp${x.kimlik}`] }), 'Sipariş onaya gönderildi.')}>Onaya Gönder</OnayaGonder>
      {al(`ig${x.kimlik}`, 'İade Gerekçesi')}<button className="btn2 kucuk hayir" onClick={() => is(istek(`/idari-talep/${x.kimlik}/mudur-iade`, { gerekce: g[`ig${x.kimlik}`] }), 'İade edildi.')}>Gerekçeyle İade Et</button></div> })) : []),
    ...(sor ? seyahatler.filter((x) => x.durum === 'Rezervasyonda' || (x.durum === 'İptal' && x.rezervasyon > 0)).map((x): Bek => ({ k: x.kimlik, no: x.talep_no, tur: 'Seyahat', son: null, grup: 2,
      konu: `${[x.cikis, ...(x.duraklar ?? []), x.varis].join(' → ')} · ${tr(x.gidis)}–${tr(x.donus)} · ${x.personel}`, durum: x.durum === 'İptal' ? 'Rezervasyon İptal Edilecek' : 'Rezervasyon Yapılacak', renk: x.durum === 'İptal' ? 'kirmizi' : 'sari',
      islem: <><button className="btn2 kucuk" onClick={() => setSyAc(syAc === x.kimlik ? '' : x.kimlik)}>{syAc === x.kimlik ? 'Gizle' : 'Ayrıntı'}</button>{syAc === x.kimlik && <SeyahatAyrinti id={x.kimlik} bitti={(s) => { setM(s); syYk(); }} />}</> })) : []),
    // EKS10-T2 (CEO 21.12.2026): onaylanan ve teslim girişi bekleyen siparişler de bu listede; teslim kaydı satırdan yapılır (eski Siparişler kutusundaki işlem).
    ...(sor ? v.siparisler.filter((x) => x.durum === 'Sipariş Onaylandı').map((x): Bek => ({ k: x.kimlik, no: x.siparis_no, tur: 'Malzeme veya Hizmet', son: null, grup: 2, durum: 'Teslim Girişi Bekleniyor', renk: 'lac',
      konu: <>{x.konu}<Aciklama>{`${ay(x.tedarikci ?? 'Tedarikçi Yok')} · ${ay(t(x.siparis_tutar_eur))} EUR · Planlanan Teslim: ${ay(x.teslim_plan ? x.teslim_plan.split('-').reverse().join('.') : '---')}`}</Aciklama></>,
      islem: <div className="tam">{al(`ir${x.kimlik}`, 'İrsaliye No')}{al(`fn${x.kimlik}`, 'Fatura No')}{al(`ft${x.kimlik}`, 'Fatura Tutarı (EUR)')}<button className="btn2 kucuk birincil" onClick={() => is(istek(`/idari-talep/${x.kimlik}/teslim`, { irsaliye: g[`ir${x.kimlik}`], fatura: g[`fn${x.kimlik}`], faturaTutar: sayi(g[`ft${x.kimlik}`]) }), 'Teslim kaydedildi.')}>Kaydet</button></div> })) : []),
    ...(sor ? v.iadeEdilenler.map((x): Bek => ({ k: x.kimlik, no: x.talep_no, tur: 'Malzeme veya Hizmet', konu: x.konu, durum: 'İade Edildi', renk: 'gri', son: null, grup: 3, islem: <span className="not">Talep eden düzeltip yeniden gönderir.</span> })) : []),
  ].sort((a, b) => a.grup - b.grup || (a.son ? +new Date(a.son) : Number.MAX_SAFE_INTEGER) - (b.son ? +new Date(b.son) : Number.MAX_SAFE_INTEGER));
  return <><Bolum b="İdari İşler Uzmanı Ekranı" ad="İdari İşler Uzmanı" />{m && <div className="not" role="status">{m}</div>}
    <Bolum b="Uyarılar" />{v.uyarilar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Uyarı</th><th>Özet</th></tr></thead>
      <tbody>{v.uyarilar.map((x) => <tr key={x.kimlik}><td data-ad="Uyarı"><em className="rozet kirmizi">{x.baslik}</em></td><td data-ad="Özet">{x.ozet || '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Uyarı bulunmamaktadır." adim="Stok, sözleşme veya bakım tarihi yaklaştığında burada uyarı görünür." />}
    {/* EKS-10 (CEO 19.12.2026): İdari İşler Uzmanını bekleyen bütün talepler tek listede (eski Yeni İdari Talepler, Gelen Satın Alma Talepleri ve İade Edilenler kutuları ile
        kişisel sayfadaki seyahat rezervasyonları); önce süresi geçen ve yaklaşan, sonra sunulacak siparişler ve rezervasyonlar, en sonda bilgi için iade edilenler. İşlemler aynıdır. */}
    <Bolum b="Bekleyen Talepler" />{bekleyen.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Talep No</th><th className="sut-dar">Tür</th><th>Konu</th><th className="sut-dar">Durum</th><th className="sut-dar">Süre</th><th>İşlem</th></tr></thead>
      <tbody>{bekleyen.map((x) => { const ks = kalanSaat(x.son); return <tr key={x.k}><td data-ad="Talep No"><b>{x.no}</b></td><td data-ad="Tür" className="sut-dar">{x.tur}</td><td data-ad="Konu">{x.konu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.renk}`}>{x.durum}</em></td>
        <td data-ad="Süre" className="sut-dar">{ks !== null ? <em className={`rozet ${ks >= 0 ? 'sari' : 'kirmizi'}`}>{ks >= 0 ? `${ks} Saat Kaldı` : `${-ks} Saat Gecikti`}</em> : '—'}</td><td data-ad="İşlem">{x.islem}</td></tr>; })}</tbody></STablo></div> : <Bos m="Bekleyen talep yok." adim="Çalışanlar Kurumsal Hizmetler sayfasındaki İdari Hizmet Talepleri bölümünden talep gönderdiğinde veya onaylanan sipariş teslim girişi beklediğinde burada görünür." />}
    {/* EKS10-T2 (CEO 21.12.2026): teslim girişi bekleyen siparişler Bekleyen Talepler listesine taşındı; buradaki kapalı kutu tüm siparişlerin durumunu izlemek içindir. */}
    {v.siparisler.length > 0 && <details><summary><span className="oz-bas">Siparişler</span><span className="oz-ek">{v.siparisler.length} Sipariş</span></summary><Talimat b="Siparişler" /><div className="tablo"><STablo className="kartli"><thead><tr><th>Sipariş No</th><th>Konu</th><th>Tedarikçi</th><th className="tutar">Tutar (EUR)</th><th className="sut-dar">Durum</th><th className="sut-dar">Teslim</th><th className="sut-dar">Eşleşme</th></tr></thead>
    <tbody>{v.siparisler.map((x) => <tr key={x.kimlik}><td data-ad="Sipariş No"><b>{x.siparis_no}</b></td><td data-ad="Konu">{x.konu}</td><td data-ad="Tedarikçi">{x.tedarikci ?? '—'}</td><td data-ad="Tutar (EUR)" className="tutar">{t(x.siparis_tutar_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`} title={SIPARIS_DURUM[x.durum]?.[1]}>{SIPARIS_DURUM[x.durum]?.[0] ?? x.durum}</em></td><td data-ad="Teslim" className="sut-dar">{x.teslim_plan ? x.teslim_plan.split('-').reverse().join('.') : '—'}</td><td data-ad="Eşleşme" className="sut-dar">{x.eslesme ? <em className="rozet lac">{x.eslesme}</em> : '—'}</td></tr>)}</tbody></STablo></div></details>}
    <details><summary>İdari Tedarikçiler</summary><Talimat b="İdari Tedarikçiler" />{v.tedarikciler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Tedarikçi</th><th>IBAN</th><th className="sut-dar">IBAN Teyidi</th></tr></thead>
      <tbody>{v.tedarikciler.map((x) => <tr key={x.kimlik}><td data-ad="Tedarikçi"><b>{x.ad}</b></td><td data-ad="IBAN">{x.iban || '—'}</td><td data-ad="IBAN Teyidi" className="sut-dar">{x.iban ? <em className={`rozet ${x.iban_onayli ? 'yesil' : 'sari'}`}>{x.iban_onayli ? 'Teyitli' : 'Teyit Bekliyor'}</em> : '—'}</td></tr>)}</tbody></STablo></div>}{al('tdAd', 'Tedarikçi Adı')}{al('tdIban', 'IBAN')}<button className="btn2 kucuk birincil" onClick={() => is(istek('/idari-tedarikci', { ad: g.tdAd, iban: g.tdIban || undefined }), 'Tedarikçi kaydedildi.')}>Kaydet</button></details>
    <details><summary>Zimmet ve Cihazlar</summary><Talimat b="Zimmet ve Cihazlar" />{v.varliklar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Varlık No</th><th>Ad</th><th className="sut-dar">Durum</th><th>Zimmetli</th><th>Kritik Cihaz</th><th>Yedek</th><th>İşlem</th></tr></thead>
      <tbody>{v.varliklar.map((x) => <tr key={x.kimlik}><td data-ad="Varlık No"><b>{x.varlik_no}</b></td><td data-ad="Ad">{x.ad}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Kayıp' || x.durum === 'Arızalı' ? 'kirmizi' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Zimmetli">{x.zimmetli || '—'}</td><td data-ad="Kritik Cihaz">{x.kritik_cihaz || '—'}</td><td data-ad="Yedek">{x.yedek || '—'}</td><td data-ad="İşlem">
      {x.durum !== 'Kayıp' && <div className="tam">{al(`ky${x.kimlik}`, 'Kayıp Açıklaması')}<button className="btn2 kucuk" onClick={() => is(istek(`/varlik/${x.kimlik}/kayip`, { aciklama: g[`ky${x.kimlik}`] }), (x.tur === 'Cihaz' || x.tur === 'Demirbaş ve Cihaz') ? 'Kayıp kaydedildi; veri ihlali bildirimi gönderildi.' : 'Kayıp kaydedildi.')}>{(x.tur === 'Cihaz' || x.tur === 'Demirbaş ve Cihaz') ? 'Kayıp · Veri İhlali Bildirimini Gönder' : 'Kayıp'}</button>
        {sor && <select aria-label="Sayım Sonucu" value={g[`sy${x.kimlik}`] ?? 'Bulundu'} onChange={(e) => setG({ ...g, [`sy${x.kimlik}`]: e.target.value })}><option>Bulundu</option><option>Bulunamadı</option><option>Hasarlı</option></select>}
        {x.durum === 'Arızalı' ? <button className="btn2 kucuk evet" onClick={() => is(istek(`/varlik/${x.kimlik}/ariza`, { giderildi: true }), 'Arıza giderildi.')}>Arıza Giderildi</button> : <button className="btn2 kucuk hayir" onClick={() => is(istek(`/varlik/${x.kimlik}/ariza`, {}), 'Arıza kaydedildi.')}>Arızalı</button>}</div>}
      {(x.tur === 'Cihaz' || x.tur === 'Demirbaş ve Cihaz') && <div className="tam">{/* YG-499, YG-1200 */}{al(`mdm${x.kimlik}`, `MDM Kimliği${x.mdm_kimligi ? ` (${x.mdm_kimligi})` : ''}`)}<button className="btn2 kucuk birincil" onClick={() => is(istek(`/varlik/${x.kimlik}/mdm-kimligi`, { mdmKimligi: g[`mdm${x.kimlik}`] ?? '' }), 'MDM kimliği kaydedildi.')}>MDM Kimliğini Kaydet</button>
        {mud && x.mdm_kimligi && <>{al(`mdg${x.kimlik}`, 'Kilitleme Gerekçesi')}<button className="btn2 kucuk hayir" onClick={() => is(istek(`/varlik/${x.kimlik}/mdm`, { komut: 'Kilitle', gerekce: g[`mdg${x.kimlik}`] }), 'Kilitleme komutu MDM\'ye iletildi.')}>Uzaktan Kilitle</button></>}</div>}</td></tr>)}</tbody></STablo></div>}</details>
    <details><summary>Sarf Stok ve Sayım</summary><Talimat b="Sarf Stok ve Sayım" />{v.sarf.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Malzeme</th><th className="sayi">Miktar</th><th className="sut-dar">Birim</th><th className="sut-dar">Seviye</th><th>İşlem</th></tr></thead>
      <tbody>{v.sarf.map((x) => <tr key={x.kimlik}><td data-ad="Malzeme"><b>{x.ad}</b></td><td data-ad="Miktar" className="sayi">{miktar(x.miktar)}</td><td data-ad="Birim" className="sut-dar">{x.birim}</td><td data-ad="Seviye" className="sut-dar">{x.kritik ? <em className="rozet kirmizi">Kritik Seviye</em> : '—'}</td><td data-ad="İşlem"><div className="tam">{al(`sm${x.kimlik}`, 'Miktar')}<button className="btn2 kucuk" onClick={() => is(istek('/sarf', { kimlik: x.kimlik, tur: 'Giriş', miktar: sayi(g[`sm${x.kimlik}`]) }), 'Giriş kaydedildi.')}>Giriş</button><button className="btn2 kucuk" onClick={() => is(istek('/sarf', { kimlik: x.kimlik, tur: 'Çıkış', miktar: sayi(g[`sm${x.kimlik}`]) }), 'Çıkış kaydedildi.')}>Çıkış</button></div></td></tr>)}</tbody></STablo></div>}
      {al('srAd', 'Yeni Malzeme')}{al('srBirim', 'Birim')}{al('srKritik', 'Kritik Seviye')}<button className="btn2 kucuk birincil" onClick={() => is(istek('/sarf', { ad: g.srAd, birim: g.srBirim, kritik: sayi(g.srKritik) }), 'Malzeme eklendi.')}>Ekle</button>
      {sor && <>{al('sayDonem', 'Sayım Dönemi (ör. 2026-Q4)')}<button className="btn2 kucuk birincil" onClick={() => is(istek('/varlik/sayim', { donem: g.sayDonem, varliklar: v.varliklar.filter((x) => x.durum !== 'Kayıp').map((x) => ({ kimlik: x.kimlik, sonuc: g[`sy${x.kimlik}`] ?? 'Bulundu' })), sarf: v.sarf.map((x) => ({ kimlik: x.kimlik, miktar: g[`sc${x.kimlik}`] ? sayi(g[`sc${x.kimlik}`]) : Number(x.miktar) })) }), 'Sayım kaydedildi.')}>Sayımı Kaydet</button></>}</details>
    {mud && <><details><summary>Ofis Sözleşmeleri</summary><Talimat b="Ofis Sözleşmeleri" />{v.sozlesmeler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sözleşme No</th><th>Karşı Taraf</th><th>Konu</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
      <tbody>{v.sozlesmeler.map((x) => <tr key={x.kimlik}><td data-ad="Sözleşme No"><b>{x.sozlesme_no}</b></td><td data-ad="Karşı Taraf">{x.karsi_taraf}</td><td data-ad="Konu">{x.konu}</td><td data-ad="Bitiş" className="sut-dar">{x.bitis.split('-').reverse().join('.')}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}{x.kalan <= 90 && x.durum === 'Yürürlükte' && <em className="rozet kirmizi" title="Sözleşmenin bitişine 90 günden az kaldı">{x.kalan < 0 ? 'Süresi Geçti' : `Bitişe ${x.kalan} Gün`}</em>}</td><td data-ad="İşlem">
      {x.durum === 'Yürürlükte' && <div className="tam">{al(`og${x.kimlik}`, 'Öneri Gerekçesi')}<button className="btn2 kucuk birincil" onClick={() => is(istek(`/ofis-sozlesmesi/${x.kimlik}/oneri`, { oneri: 'Yenileme', gerekce: g[`og${x.kimlik}`] }), 'Ticari İşler Direktörüne gönderildi.')}>Yenileme Öner (Ticari İşler Direktörü)</button><button className="btn2 kucuk hayir" onClick={() => is(istek(`/ofis-sozlesmesi/${x.kimlik}/oneri`, { oneri: 'Fesih', gerekce: g[`og${x.kimlik}`] }), 'Ticari İşler Direktörüne gönderildi.')}>Fesih Öner (Ticari İşler Direktörü)</button></div>}</td></tr>)}</tbody></STablo></div>}
      {al('szT', 'Karşı Taraf')}{al('szK', 'Konu')}{al('szB', 'Başlangıç', 'date')}{al('szS', 'Bitiş', 'date')}{al('szU', 'Yıllık Tutar (EUR)')}<button className="btn2 kucuk birincil" onClick={() => is(istek('/ofis-sozlesmesi', { karsiTaraf: g.szT, konu: g.szK, baslangic: g.szB, bitis: g.szS, tutar: sayi(g.szU) || undefined }), 'Sözleşme kaydedildi.')}>Kaydet</button></details>
      <details><summary>İdari Bütçe</summary><Talimat b="İdari Bütçe" />{v.butce.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Yıl</th><th>Kalem</th><th className="tutar">Tutar (EUR)</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{v.butce.map((x) => <tr key={x.kimlik}><td data-ad="Yıl" className="sut-dar">{x.yil}</td><td data-ad="Kalem"><b>{x.kalem}</b></td><td data-ad="Tutar (EUR)" className="tutar">{t(x.tutar_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td></tr>)}</tbody></STablo></div>}<ButceGrafigi butce={v.butce} gerceklesen={v.butceGerceklesen ?? []} /><div className="ia-yan">{al('bY', 'Yıl', 'number')}{al('bK', 'Kalem')}{al('bT', 'Tutar (EUR)')}</div><button className="btn2 kucuk birincil" onClick={() => is(istek('/idari-butce', { yil: Number(g.bY), kalemler: [{ kalem: g.bK, tutar: sayi(g.bT) }] }), 'Kalem kaydedildi.')}>Kalemi Kaydet</button><OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" onClick={() => is(istek('/idari-butce', { yil: Number(g.bY), kalemler: [], gonder: true }), 'Ticari İşler Direktörüne gönderildi.')}>Onaya Gönder</OnayaGonder></details></>}</>;
}

/** CEO 18.12.2026: sipariş durum rozeti kayıt adı yerine işin kimde olduğunu söyler; ayrıntı üzerine gelince (durum sözlüğü). */
const SIPARIS_DURUM: Record<string, [string, string]> = {
  'İhtiyaç Onayında': ['Amir Onayı Bekleniyor', 'Talebin ihtiyacı, talep edenin amir silsilesinin onayını bekliyor.'],
  'İdari İşlerde': ['İdari İşler Uzmanı Hazırlıyor', 'Teknik şart, miktar ve fiyat kartları hazırlanıyor.'],
  'Müdürde': ['Sipariş Sunulacak', 'Bilgi İşlem şartnamesi geldikten sonra İdari İşler Uzmanı fiyat kartını seçip siparişi onaya sunacak.'],
  'Sipariş Onayında': ['Sipariş Onay Zincirinde', 'Sipariş tutarına göre parasal onay zincirinde.'],
  'Sipariş Onaylandı': ['Sipariş Verildi, Teslim Bekleniyor', 'Sipariş onaylandı; irsaliye ve fatura ile teslim kaydı bekleniyor.'],
  'Teslim Alındı': ['Teslim Alındı', 'Malzeme veya hizmet teslim alındı.'],
  'Reddedildi': ['Reddedildi', 'Talep reddedildi.'],
  'İade Edildi': ['Düzeltme İçin İade Edildi', 'Talep eksik veya düzeltme gerekçesiyle hazırlayana geri gönderildi.'],
};

/** CEO 18.12.2026: idari bütçede her yılın toplamı, kalemlerin payı ve onaylı siparişlerle gerçekleşen tutar çubuk grafikte. */
function ButceGrafigi({ butce, gerceklesen }: { butce: { yil: number; kalem: string; tutar_eur: string | number; durum: string }[]; gerceklesen: { yil: number; tutar: string | number }[] }) {
  const yillar = [...new Set(butce.map((x) => x.yil))].sort((a, b) => b - a);
  if (!yillar.length) return null;
  const f = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <div className="butce-grafik">{yillar.map((yil) => {
    const k = butce.filter((x) => x.yil === yil); const top = k.reduce((s, x) => s + Number(x.tutar_eur), 0);
    const ger = Number(gerceklesen.find((x) => x.yil === yil)?.tutar ?? 0); const oran = top > 0 ? (ger / top) * 100 : 0;
    return <div key={yil} className="bg-yil">
      <div className="bg-baslik"><b>{yil} İdari Bütçe</b><span>Toplam <b>{f(top)} EUR</b></span></div>
      <div className="bg-satir"><span className="bg-ad">Gerçekleşen (onaylı siparişler)</span><span className="bg-cubuk"><i className={oran > 100 ? 'asim' : oran > 85 ? 'uyari' : ''} style={{ width: `${Math.min(oran, 100)}%` }} /></span><span className="bg-deger">{f(ger)} EUR · %{oran.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</span></div>
      {k.map((x) => { const p = top > 0 ? (Number(x.tutar_eur) / top) * 100 : 0;
        return <div key={x.kalem} className="bg-satir"><span className="bg-ad">{x.kalem}</span><span className="bg-cubuk kalem"><i style={{ width: `${p}%` }} /></span><span className="bg-deger">{f(Number(x.tutar_eur))} EUR · %{p.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</span></div>; })}
    </div>; })}</div>;
}

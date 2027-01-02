import { useEffect, useState } from 'react';
import { OnayaGonder } from './Dugme';
import { istek } from './api';
import { Bos } from './Bos';
import { IsDurdur } from './IsDurdur';
import { IzinKapisi } from './Izinler';
import { belgeYukle } from './Kalite';
import { GunlukKayit } from './Portallar';
import { guvenliAdres, miktar, dosyaEt } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { SiradakiAdim } from './SiradakiAdim';
import { STablo, durumRenk } from './SiraliTablo';
import { SonTarih } from './SonTarih';
import { isEmriAdi } from './Yazim';

type V = {
  sahalar: { kimlik: string; dosya_no: string; yat_adi: string; durdu: boolean; koordinasyon: boolean }[]; sahaSiniri: number;
  izinler: { isEmri: string; isEmriNo: string; dosyaNo: string; yat?: string | null; izinTuru: string | null; tesis: string | null; izinNo: string | null; belge: string | null; gecerlilikSonu: string | null; durum: string; kalanDk: number }[];
  gunluk: { isEmri: string; isEmriNo: string; dosyaNo: string; yat?: string | null; durum: string; eksikler: string[] }[];
  girisler: { kimlik: string; kayit_no: string; siparis_no: string; dosya_ref: string; miktar: string; lot_no: string; irsaliye_no: string; kabul_karari: string | null }[];
  hakedisler: { kimlik: string; hakedis_no: string; is_emri_no: string; bu_donem_brut: string; kanitsiz: boolean }[];
  toplantilar: { kimlik: string; konu: string; baslangic: string; gorusme_baglantisi: string | null }[];
};
const SEKMELER = ['Sahalarım', 'Saha Günlüğü', 'Çalışma İzni Takibi', 'Giriş Kabulü', 'Hakediş Doğrulama'] as const;
const KARARLAR = ['Kabul', 'Koşullu Kabul', 'Karantina', 'Ret', 'İade Edildi'];
const eur = (x: string) => `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;

/** YG-1609 (A23): Saha Koordinatörü ana ekranı, telefon öncelikli; Bugün sekmesi genel Bugün sayfasıdır. */
export function SahaSorumlusu() {
  const [v, setV] = useState<V | null>(null); const [sekme, setSekme] = useState<(typeof SEKMELER)[number]>('Sahalarım');
  const [m, setM] = useState(''); const [h, setH] = useState(''); const [g, setG] = useState<Record<string, string>>({}); const [fot, setFot] = useState<Record<string, string[]>>({}); const [acik, setAcik] = useState('');
  const [secildi, setSecildi] = useState(false);
  // EKS-3 (CEO 19.12.2026): sekme başlığında bekleyen iş sayısı; sayfa ilk açılışta işi bekleyen ilk sekmede açılır.
  const bekleyen = (x: V, s: (typeof SEKMELER)[number]) => s === 'Saha Günlüğü' ? x.gunluk.filter((g) => g.durum !== 'Kapatıldı' && g.eksikler.length > 0).length : s === 'Çalışma İzni Takibi' ? x.izinler.filter((i) => i.durum !== 'Geçerli').length : s === 'Giriş Kabulü' ? x.girisler.filter((g) => !g.kabul_karari).length : s === 'Hakediş Doğrulama' ? x.hakedisler.length : 0;
  const yk = () => istek<V>('/saha-sorumlusu/ana').then((x) => { setV(x); if (!secildi) { setSecildi(true); const ilk = SEKMELER.find((s) => bekleyen(x, s) > 0); if (ilk) setSekme(ilk); } }).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  const yap = (f: () => Promise<unknown>, tamam: string) => { setM(''); setH(''); return f().then(() => { setM(tamam); return yk(); }).catch((e) => setH((e as Error).message)); };
  const al = (k: string, et: string, tip = 'text') => <><label htmlFor={`ss-${k}`}>{et}</label><input id={`ss-${k}`} type={tip} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></>;
  const foto = (k: string, bag: string) => <IzinKapisi tur="Kamera"><label htmlFor={`ss-f-${k}`}>Fotoğraf Çek</label><input id={`ss-f-${k}`} type="file" accept="image/*" capture="environment" onChange={(e) => { const d = e.target.files?.[0]; if (d) void belgeYukle(d, 'Dosya', bag).then((b) => setFot({ ...fot, [k]: [...(fot[k] ?? []), b] })).catch((x) => setH((x as Error).message)); }} />{fot[k]?.length ? <span className="not">{fot[k]!.length} fotoğraf</span> : null}</IzinKapisi>;
  if (!v) return null;
  return <>
    <h1>Saha</h1>
    {m && <div className="not" role="status">{m}</div>}{h && <div className="hata" role="alert">{h}</div>}
    {v.toplantilar.length > 0 && <Bolum b="Yeni Görevler" />}
    {v.toplantilar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Konu</th><th className="sut-dar">Başlangıç</th><th className="sut-dar" /></tr></thead>
    <tbody>{v.toplantilar.map((t) => <tr key={t.kimlik}><td data-ad="Konu"><b>{t.konu}</b></td><td data-ad="Başlangıç" className="sut-dar"><SonTarih zaman={t.baslangic} etiket="" kucuk /></td><td className="sut-dar">{t.gorusme_baglantisi && <a className="btn2 kucuk" href={guvenliAdres(t.gorusme_baglantisi)} target="_blank" rel="noreferrer">Toplantıya Katıl</a>}</td></tr>)}</tbody></STablo></div>}
    {(() => { const ilk = SEKMELER.find((s) => bekleyen(v, s) > 0); return ilk // EKS-3: tek satır yönlendirme
      ? <SiradakiAdim tekSatir acil baslik="Sıradaki Adım" metin={`${ilk} sekmesinde ${bekleyen(v, ilk)} iş sizi bekliyor.`} dugme={sekme === ilk ? undefined : 'Sekmeye Git'} tikla={() => setSekme(ilk)} />
      : <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin="Bekleyen saha işiniz yok. Sahalarım sekmesinden sahanızı açıp günlük koordinasyonu ve yeni hasarı kaydedersiniz." />; })()}
    <div className="dugmeler">{SEKMELER.map((s) => { const n = bekleyen(v, s); return <button key={s} className={sekme === s ? 'btn kucuk' : 'btn2 kucuk'} aria-pressed={sekme === s} onClick={() => setSekme(s)}>{s}{n > 0 && <em className="sayi dolu">{n}</em>}</button>; })}</div>
    <Talimat b={sekme} />

    {sekme === 'Sahalarım' && <>
      {v.sahalar.length > v.sahaSiniri && <div className="uyari">Aynı anda en fazla {v.sahaSiniri} sahada görev verilir; {v.sahalar.length} sahanız var. Teknik Müdüre bildiriniz.</div>}
      {v.sahalar.length ? v.sahalar.map((s) => <details key={s.kimlik} open={acik === s.kimlik} onToggle={(e) => (e.target as HTMLDetailsElement).open && setAcik(s.kimlik)}><summary>{dosyaEt(s.dosya_no, s.yat_adi)}{s.koordinasyon ? ' · Günlük Koordinasyon Bugün Kayıtlı' : ' · Günlük Koordinasyon Bekleniyor'}{s.durdu ? ' · İş durduruldu' : ''}</summary>
        <IsDurdur dosya={s.kimlik} durdu={s.durdu} baslatabilir={false} />
        <Bolum b="Günlük Saha Koordinasyonu" />
        {al(`kat${s.kimlik}`, 'Katılımcılar')}{al(`isl${s.kimlik}`, 'Günün İşleri')}{al(`rsk${s.kimlik}`, 'Riskler ve Çakışmalar')}{al(`kar${s.kimlik}`, 'Kararlar')}
        <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek('/saha-sorumlusu/koordinasyon', { dosya: s.kimlik, katilimcilar: g[`kat${s.kimlik}`], gununIsleri: g[`isl${s.kimlik}`], riskler: g[`rsk${s.kimlik}`], kararlar: g[`kar${s.kimlik}`] }), 'Günlük Saha Koordinasyonu kaydedildi.')}>Kaydet</button>
        <Bolum b="Yeni veya Gizli Hasar" />
        {al(`hs${s.kimlik}`, 'Hasar Açıklaması')}
        <label className="kutu"><input type="checkbox" checked={g[`gz${s.kimlik}`] === '1'} onChange={(e) => setG({ ...g, [`gz${s.kimlik}`]: e.target.checked ? '1' : '' })} /><span>Gizli hasar</span></label>
        {foto(`h${s.kimlik}`, s.kimlik)}
        <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek('/saha-sorumlusu/hasar-bildirimi', { dosya: s.kimlik, aciklama: g[`hs${s.kimlik}`], gizli: g[`gz${s.kimlik}`] === '1', fotograflar: fot[`h${s.kimlik}`] ?? [] }).then(() => setFot({ ...fot, [`h${s.kimlik}`]: [] })), 'Hasar bildirimi Dosya Sorumlusu ve Teknik Uzmana gönderildi.')}>Dosya Sorumlusu ve Teknik Uzmana Gönder</button>
      </details>) : <Bos m="Sorumlu olduğunuz saha bulunmamaktadır." adim="Teknik Müdür sizi bir dosyaya Saha Koordinatörü olarak atadığında sahanız burada görünür." />}
    </>}

    {sekme === 'Saha Günlüğü' && <>
      {v.gunluk.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>İş Emri</th><th className="sut-dar">Durum</th><th>Eksik</th><th>İşlem</th></tr></thead>
        <tbody>{v.gunluk.map((x) => <tr key={x.isEmri}><td data-ad="Dosya"><b>{dosyaEt(x.dosyaNo, x.yat)}</b></td><td data-ad="İş Emri">{isEmriAdi(x.isEmriNo) /* İŞE-1: dosya ayrı sütunda */}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Kapatıldı' ? 'gri' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Eksik">{x.eksikler.length ? <em className={`rozet ${durumRenk(x.durum)}`}>{x.eksikler.join(', ')}</em> : '—'}</td><td data-ad="İşlem">
        {x.durum !== 'Kapatıldı' && (acik === `g${x.isEmri}` ? <GunlukKayit isEmri={x.isEmri} yap={(f, t) => yap(f, t ?? 'Kaydedildi.')} /> : <button className="btn2 kucuk birincil" onClick={() => setAcik(`g${x.isEmri}`)}>Kayıt Gir</button>)}</td></tr>)}</tbody></STablo></div>
        : <Bos m="Aktif iş emri bulunmamaktadır." adim="Sahanızdaki iş emri aktif olduğunda günlük kaydı buradan tutulur." />}
    </>}

    {sekme === 'Çalışma İzni Takibi' && <>
      {v.izinler.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>İş Emri</th><th className="sut-dar">Durum</th><th>İzin Türü</th><th>Tesis</th><th className="sut-dar">İzin No</th><th className="sut-dar">Kalan</th><th className="sut-dar" /></tr></thead>
        <tbody>{v.izinler.map((x) => <tr key={x.isEmri}><td data-ad="Dosya"><b>{dosyaEt(x.dosyaNo, x.yat)}</b></td><td data-ad="İş Emri">{isEmriAdi(x.isEmriNo) /* İŞE-1: dosya ayrı sütunda */}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="İzin Türü">{x.izinTuru || '—'}</td><td data-ad="Tesis">{x.izinTuru ? x.tesis ?? '—' : '—'}</td><td data-ad="İzin No" className="sut-dar">{x.izinTuru ? x.izinNo ?? '—' : '—'}</td><td data-ad="Kalan" className="sut-dar">{x.durum === 'Geçerli' ? `${Math.floor(x.kalanDk / 60)} sa ${x.kalanDk % 60} dk` : '—'}</td><td className="sut-dar">
        {x.belge && <a className="btn2 kucuk" href={`/api/belge/${x.belge}/surum/1/indir`}>Belgeyi Görüntüle</a>}</td></tr>)}</tbody></STablo></div>
        : <Bos m="Çalışma izni gereken aktif iş bulunmamaktadır." adim="Çözüm Ortağı tesisten aldığı izin belgesini firma portalından yüklediğinde burada görünür." />}
    </>}

    {sekme === 'Giriş Kabulü' && <>
      {v.girisler.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Kayıt No</th><th>Sipariş No</th><th className="sayi">Miktar</th><th className="sut-dar">Lot</th><th className="sut-dar">İrsaliye</th><th className="sut-dar">Kabul Kararı</th><th>İşlem</th></tr></thead>
        <tbody>{v.girisler.map((x) => <tr key={x.kimlik}><td data-ad="Kayıt No"><b>{x.kayit_no}</b></td><td data-ad="Sipariş No">{x.siparis_no}</td><td data-ad="Miktar" className="sayi">{miktar(x.miktar)}</td><td data-ad="Lot" className="sut-dar">{x.lot_no}</td><td data-ad="İrsaliye" className="sut-dar">{x.irsaliye_no}</td><td data-ad="Kabul Kararı" className="sut-dar">{x.kabul_karari ? <em className={`rozet ${durumRenk(x.kabul_karari)}`}>{x.kabul_karari}</em> : '—'}</td><td data-ad="İşlem">
        <div className="tam"><label htmlFor={`ss-k-${x.kimlik}`}>Karar</label><select id={`ss-k-${x.kimlik}`} value={g[`k${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`k${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{KARARLAR.filter((k) => !(x.kabul_karari === 'Karantina' && k === 'Karantina')).map((k) => <option key={k}>{k}</option>)}</select>
          <button className="btn2 kucuk birincil" disabled={!g[`k${x.kimlik}`]} onClick={() => void yap(() => istek(`/malzeme-giris/${x.kimlik}/karar`, { karar: g[`k${x.kimlik}`] }), 'Giriş kontrolü kararı kaydedildi.')}>Kararı Kaydet</button>
          {x.kabul_karari && <>{foto(`m${x.kimlik}`, x.dosya_ref)}{al(`tn${x.kimlik}`, 'Not')}<OnayaGonder rol="Tedarik Uzmanı" className="btn2 kucuk" onClick={() => void yap(() => istek(`/malzeme-giris/${x.kimlik}/tedarige-gonder`, { not: g[`tn${x.kimlik}`], fotograflar: fot[`m${x.kimlik}`] ?? [] }), 'Giriş kontrolü sonucu Tedarik Uzmanına gönderildi.')}>Talebi Gönder</OnayaGonder></>}</div></td></tr>)}</tbody></STablo></div>
        : <Bos m="Giriş kontrolü bekleyen malzeme bulunmamaktadır." adim="Tedarik Uzmanı sahaya teslim edilen malzemenin giriş kaydını açtığında kontrol görevi burada görünür." />}
    </>}

    {sekme === 'Hakediş Doğrulama' && <>
      {v.hakedisler.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Hakediş No</th><th>İş Emri</th><th className="tutar">Bu Dönem Brüt</th><th className="sut-dar">Kanıt</th><th>İşlem</th></tr></thead>
        <tbody>{v.hakedisler.map((x) => <tr key={x.kimlik}><td data-ad="Hakediş No"><b>{x.hakedis_no}</b></td><td data-ad="İş Emri">{x.is_emri_no}</td><td data-ad="Bu Dönem Brüt" className="tutar">{eur(x.bu_donem_brut)}</td><td data-ad="Kanıt" className="sut-dar">{x.kanitsiz ? <em className="rozet sari">Kanıtsız Kalem</em> : '—'}</td><td data-ad="İşlem">
        <div className="tam"><button className="btn evet kucuk" onClick={() => void yap(() => istek(`/hakedis/${x.kimlik}/dogrula`, { karar: 'Onayla' }), 'Hakediş doğrulandı.')}>Onayla</button>
          {al(`hg${x.kimlik}`, 'İade Gerekçesi')}<button className="btn2 kucuk hayir" disabled={!g[`hg${x.kimlik}`]?.trim()} onClick={() => void yap(() => istek(`/hakedis/${x.kimlik}/dogrula`, { karar: 'Reddet', gerekce: g[`hg${x.kimlik}`] }), 'Hakediş gerekçesiyle iade edildi.')}>Gerekçeyle İade Et</button></div></td></tr>)}</tbody></STablo></div>
        : <Bos m="Doğrulama bekleyen hakediş bulunmamaktadır." adim="Çözüm Ortağı hakediş gönderdiğinde ilerleme ve kabul kanıtlarıyla burada görünür." />}
    </>}
  </>;
}

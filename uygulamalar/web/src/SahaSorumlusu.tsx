import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bos } from './Bos';
import { IsDurdur } from './IsDurdur';
import { IzinKapisi } from './Izinler';
import { belgeYukle } from './Kalite';
import { GunlukKayit } from './Portallar';
import { guvenliAdres, tarih } from './bicim';

type V = {
  sahalar: { kimlik: string; dosya_no: string; yat_adi: string; durdu: boolean; koordinasyon: boolean }[]; sahaSiniri: number;
  izinler: { isEmri: string; isEmriNo: string; dosyaNo: string; izinTuru: string | null; tesis: string | null; izinNo: string | null; belge: string | null; gecerlilikSonu: string | null; durum: string; kalanDk: number }[];
  gunluk: { isEmri: string; isEmriNo: string; dosyaNo: string; durum: string; eksikler: string[] }[];
  girisler: { kimlik: string; kayit_no: string; siparis_no: string; dosya_ref: string; miktar: string; lot_no: string; irsaliye_no: string; kabul_karari: string | null }[];
  hakedisler: { kimlik: string; hakedis_no: string; is_emri_no: string; bu_donem_brut: string; kanitsiz: boolean }[];
  toplantilar: { kimlik: string; konu: string; baslangic: string; gorusme_baglantisi: string | null }[];
};
const SEKMELER = ['Sahalarım', 'Saha Günlüğü', 'Çalışma İzni Takibi', 'Giriş Kabulü', 'Hakediş Doğrulama'] as const;
const KARARLAR = ['Kabul', 'Koşullu Kabul', 'Karantina', 'Ret', 'İade Edildi'];
const eur = (x: string) => `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;

/** YG-1609 (A23): Saha Sorumlusu ana ekranı, telefon öncelikli; Bugün sekmesi genel Bugün sayfasıdır. */
export function SahaSorumlusu() {
  const [v, setV] = useState<V | null>(null); const [sekme, setSekme] = useState<(typeof SEKMELER)[number]>('Sahalarım');
  const [m, setM] = useState(''); const [h, setH] = useState(''); const [g, setG] = useState<Record<string, string>>({}); const [fot, setFot] = useState<Record<string, string[]>>({}); const [acik, setAcik] = useState('');
  const yk = () => istek<V>('/saha-sorumlusu/ana').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  const yap = (f: () => Promise<unknown>, tamam: string) => { setM(''); setH(''); return f().then(() => { setM(tamam); return yk(); }).catch((e) => setH((e as Error).message)); };
  const al = (k: string, et: string, tip = 'text') => <><label htmlFor={`ss-${k}`}>{et}</label><input id={`ss-${k}`} type={tip} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></>;
  const foto = (k: string, bag: string) => <IzinKapisi tur="Kamera"><label htmlFor={`ss-f-${k}`}>Fotoğraf Çek</label><input id={`ss-f-${k}`} type="file" accept="image/*" capture="environment" onChange={(e) => { const d = e.target.files?.[0]; if (d) void belgeYukle(d, 'Dosya', bag).then((b) => setFot({ ...fot, [k]: [...(fot[k] ?? []), b] })).catch((x) => setH((x as Error).message)); }} />{fot[k]?.length ? <span className="not">{fot[k]!.length} fotoğraf</span> : null}</IzinKapisi>;
  if (!v) return null;
  return <>
    <h1>Saha</h1>
    {m && <div className="not" role="status">{m}</div>}{h && <div className="hata" role="alert">{h}</div>}
    {v.toplantilar.length > 0 && <div className="bolum">Yeni Görevler</div>}
    {v.toplantilar.map((t) => <div className="soru" key={t.kimlik}><span>{t.konu} · {tarih(t.baslangic)}</span>{t.gorusme_baglantisi && <a className="btn2 kucuk" href={guvenliAdres(t.gorusme_baglantisi)} target="_blank" rel="noreferrer">Toplantıya Katıl</a>}</div>)}
    <div className="dugmeler">{SEKMELER.map((s) => <button key={s} className={sekme === s ? 'btn kucuk' : 'btn2 kucuk'} onClick={() => setSekme(s)}>{s}</button>)}</div>

    {sekme === 'Sahalarım' && <>
      {v.sahalar.length > v.sahaSiniri && <div className="uyari">Aynı anda en fazla {v.sahaSiniri} sahada görev verilir; {v.sahalar.length} sahanız var. Teknik Müdüre bildiriniz.</div>}
      {v.sahalar.length ? v.sahalar.map((s) => <details key={s.kimlik} open={acik === s.kimlik} onToggle={(e) => (e.target as HTMLDetailsElement).open && setAcik(s.kimlik)}><summary>{s.dosya_no} · {s.yat_adi}{s.koordinasyon ? ' · TPL-01 bugün kayıtlı' : ' · TPL-01 bekleniyor'}{s.durdu ? ' · İş durduruldu' : ''}</summary>
        <IsDurdur dosya={s.kimlik} durdu={s.durdu} baslatabilir={false} />
        <div className="bolum">Günlük Saha Koordinasyonu (TPL-01)</div>
        {al(`kat${s.kimlik}`, 'Katılımcılar')}{al(`isl${s.kimlik}`, 'Günün İşleri')}{al(`rsk${s.kimlik}`, 'Riskler ve Çakışmalar')}{al(`kar${s.kimlik}`, 'Kararlar')}
        <button className="btn2 kucuk" onClick={() => void yap(() => istek('/saha-sorumlusu/koordinasyon', { dosya: s.kimlik, katilimcilar: g[`kat${s.kimlik}`], gununIsleri: g[`isl${s.kimlik}`], riskler: g[`rsk${s.kimlik}`], kararlar: g[`kar${s.kimlik}`] }), 'Günlük Saha Koordinasyonu kaydedildi.')}>Kaydet</button>
        <div className="bolum">Yeni veya Gizli Hasar</div>
        {al(`hs${s.kimlik}`, 'Hasar Açıklaması')}
        <label className="kutu"><input type="checkbox" checked={g[`gz${s.kimlik}`] === '1'} onChange={(e) => setG({ ...g, [`gz${s.kimlik}`]: e.target.checked ? '1' : '' })} /><span>Gizli hasar</span></label>
        {foto(`h${s.kimlik}`, s.kimlik)}
        <button className="btn2 kucuk" onClick={() => void yap(() => istek('/saha-sorumlusu/hasar-bildirimi', { dosya: s.kimlik, aciklama: g[`hs${s.kimlik}`], gizli: g[`gz${s.kimlik}`] === '1', fotograflar: fot[`h${s.kimlik}`] ?? [] }).then(() => setFot({ ...fot, [`h${s.kimlik}`]: [] })), 'Hasar bildirimi Dosya Sorumlusu ve Teknik Uzmana gönderildi.')}>Dosya Sorumlusu ve Teknik Uzmana Gönder</button>
      </details>) : <Bos m="Sorumlu olduğunuz saha bulunmamaktadır." adim="Teknik Müdür sizi bir dosyaya Saha Sorumlusu olarak atadığında sahanız burada görünür." />}
    </>}

    {sekme === 'Saha Günlüğü' && <>
      {v.gunluk.length ? v.gunluk.map((x) => <div className={x.eksikler.length && x.durum !== 'Kapatıldı' ? 'soru uyari' : 'soru'} key={x.isEmri}><span>{x.dosyaNo} · {x.isEmriNo} · {x.durum}{x.eksikler.length ? ` · Eksik: ${x.eksikler.join(', ')}` : ''}</span>
        {x.durum !== 'Kapatıldı' && (acik === `g${x.isEmri}` ? <GunlukKayit isEmri={x.isEmri} yap={(f, t) => yap(f, t ?? 'Kaydedildi.')} /> : <button className="btn2 kucuk" onClick={() => setAcik(`g${x.isEmri}`)}>Kayıt Gir</button>)}</div>)
        : <Bos m="Aktif iş emri bulunmamaktadır." adim="Sahanızdaki iş emri aktif olduğunda günlük kaydı buradan tutulur." />}
    </>}

    {sekme === 'Çalışma İzni Takibi' && <>
      {v.izinler.length ? v.izinler.map((x) => <div className={x.durum === 'Geçerli' ? 'soru' : 'soru hata'} key={x.isEmri}><span>{x.dosyaNo} · {x.isEmriNo} · {x.durum}{x.izinTuru ? ` · ${x.izinTuru} · ${x.tesis ?? ''} · ${x.izinNo ?? ''}` : ''}{x.durum === 'Geçerli' ? ` · ${Math.floor(x.kalanDk / 60)} sa ${x.kalanDk % 60} dk kaldı` : ''}</span>
        {x.belge && <a className="btn2 kucuk" href={`/api/belge/${x.belge}/surum/1/indir`}>Belgeyi Görüntüle</a>}</div>)
        : <Bos m="Çalışma izni gereken aktif iş bulunmamaktadır." adim="Çözüm Ortağı tesisten aldığı izin belgesini firma portalından yüklediğinde burada görünür." />}
    </>}

    {sekme === 'Giriş Kabulü' && <>
      {v.girisler.length ? v.girisler.map((x) => <div className="soru" key={x.kimlik}><span>{x.kayit_no} · {x.siparis_no} · {x.miktar} · Lot {x.lot_no} · İrsaliye {x.irsaliye_no}{x.kabul_karari ? ` · ${x.kabul_karari}` : ''}</span>
        <div className="tam"><label htmlFor={`ss-k-${x.kimlik}`}>Karar</label><select id={`ss-k-${x.kimlik}`} value={g[`k${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`k${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{KARARLAR.filter((k) => !(x.kabul_karari === 'Karantina' && k === 'Karantina')).map((k) => <option key={k}>{k}</option>)}</select>
          <button className="btn2 kucuk" disabled={!g[`k${x.kimlik}`]} onClick={() => void yap(() => istek(`/malzeme-giris/${x.kimlik}/karar`, { karar: g[`k${x.kimlik}`] }), 'Giriş kontrolü kararı kaydedildi.')}>Kararı Kaydet</button>
          {x.kabul_karari && <>{foto(`m${x.kimlik}`, x.dosya_ref)}{al(`tn${x.kimlik}`, 'Not')}<button className="btn2 kucuk" onClick={() => void yap(() => istek(`/malzeme-giris/${x.kimlik}/tedarige-gonder`, { not: g[`tn${x.kimlik}`], fotograflar: fot[`m${x.kimlik}`] ?? [] }), 'Giriş kontrolü sonucu Tedarik Sorumlusuna gönderildi.')}>Tedarik Sorumlusuna Gönder</button></>}</div></div>)
        : <Bos m="Giriş kontrolü bekleyen malzeme bulunmamaktadır." adim="Tedarik Sorumlusu sahaya teslim edilen malzemenin giriş kaydını açtığında kontrol görevi burada görünür." />}
    </>}

    {sekme === 'Hakediş Doğrulama' && <>
      {v.hakedisler.length ? v.hakedisler.map((x) => <div className={x.kanitsiz ? 'soru uyari' : 'soru'} key={x.kimlik}><span>{x.hakedis_no} · {x.is_emri_no} · {eur(x.bu_donem_brut)}{x.kanitsiz ? ' · Kanıtsız kalem' : ''}</span>
        <div className="tam"><button className="btn evet kucuk" onClick={() => void yap(() => istek(`/hakedis/${x.kimlik}/dogrula`, { karar: 'Onayla' }), 'Hakediş doğrulandı.')}>Onayla</button>
          {al(`hg${x.kimlik}`, 'İade Gerekçesi')}<button className="btn2 kucuk hayir" disabled={!g[`hg${x.kimlik}`]?.trim()} onClick={() => void yap(() => istek(`/hakedis/${x.kimlik}/dogrula`, { karar: 'Reddet', gerekce: g[`hg${x.kimlik}`] }), 'Hakediş gerekçesiyle iade edildi.')}>Gerekçeyle İade Et</button></div></div>)
        : <Bos m="Doğrulama bekleyen hakediş bulunmamaktadır." adim="Çözüm Ortağı hakediş gönderdiğinde ilerleme ve kabul kanıtlarıyla burada görünür." />}
    </>}
  </>;
}

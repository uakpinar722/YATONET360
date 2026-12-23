import { DurumSayilari } from './DurumSayilari';
import { Bos } from './Bos';
import { useEffect, useState } from 'react';
import { istek, type Ben } from './api';
import { BelgeSec } from './Kalite';
import { Bolum, Talimat } from './BolumAciklama';
import { eur } from './bicim';
import { SiradakiAdim, bolumeGit, sayfayaGit } from './SiradakiAdim';
import { SigortaTeklifKarari } from './Ticari';
import { SigortaDosyaAyrinti } from './SigortaIhbar';
import { EksperBolumu } from './Eksper';
import { STablo, durumRenk } from './SiraliTablo';

type D = { kimlik: string; dosya_no: string; statu: string; yat_adi: string; yat_sahibi: string | null; yetki: string; bitis: string | null };
const tarih = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '—');
/** YG-1573: acente ve broker ana ekranı (A6). */
/** YG-1079: teslim sonrası arıza bildirimi; Dosya Sorumlusuna iletilir. */
export function ArizaBildir({ url }: { url: string }) {
  const [ac, setAc] = useState(false); const [b, setB] = useState(''); const [m, setM] = useState('');
  if (m) return <div className="not" role="status">{m}</div>;
  if (!ac) return <button className="lnk" onClick={() => setAc(true)}>Arıza Bildir</button>;
  return <div><label htmlFor={`ab-${url}`}>Arızayı Kısaca Yazınız</label><input required id={`ab-${url}`} value={b} onChange={(e) => setB(e.target.value)} /><button className="btn2 kucuk birincil" disabled={!b.trim()} onClick={() => void istek(url, { belirti: b }).then(() => setM('Arıza bildiriminiz Dosya Sorumlusuna iletildi.')).catch((x) => setM(x.message))}>Gönder</button></div>;
}

type SgD = { kimlik: string; dosyaNo: string; ilerleme?: number; garanti: string | null; fotograflar?: { kimlik: string; aciklama: string }[]; raporlar?: { kimlik: string; rapor_no: string }[] };
type SgT = { kimlik: string; teklif_turu: string; dosya_no: string; genel_toplam_eur: string; sigorta_karar_son: string | null };
/**
 * YG-1573 A6 acente ve broker ana ekranı. EKS-4/EKS-7 (CEO 19.12.2026): kendi sade ana sayfası; sigorta şirketi ana sayfası artık eklenmez.
 * "Dosyalarım" ve "Dosyalar" tek listedir; yetki belgesi yükleme ve yenileme yalnız Yetki Belgeleri sayfasındadır.
 */
export function BrokerAna({ ben }: { ben: Ben }) {
  const [v, setV] = useState<{ dosyalar: D[]; bekleyen: D[]; dolan: D[] } | null>(null);
  const [sg, setSg] = useState<{ dosyalar: SgD[]; bekleyen: SgT[] } | null>(null); const [tk, setTk] = useState<string | null>(null);
  const yukle = () => { void istek<NonNullable<typeof v>>('/broker/ana').then(setV).catch(() => setV({ dosyalar: [], bekleyen: [], dolan: [] })); if (ben.grup.startsWith('Sigorta')) void istek<NonNullable<typeof sg>>('/sigorta/ana').then(setSg).catch(() => setSg(null)); }; // DNT-12: /sigorta/ana yalnız sigorta kullanıcısına açık; broker grubunda 403 veren istek gönderilmez
  useEffect(yukle, []);
  if (!v) return null;
  if (tk) return <SigortaTeklifKarari kimlik={tk} geri={() => { setTk(null); yukle(); }} />;
  const ek = new Map((sg?.dosyalar ?? []).map((d) => [d.dosyaNo, d])); const teklif = sg?.bekleyen ?? [];
  const sirada = teklif[0] ? <SiradakiAdim metin={`${teklif[0].teklif_turu} · ${teklif[0].dosya_no} kararınızı bekliyor${teklif[0].sigorta_karar_son ? ` · Son Tarih: ${tarih(teklif[0].sigorta_karar_son)}` : ''}.`} dugme="Teklifi İncele" tikla={() => setTk(teklif[0]!.kimlik)} />
    : v.bekleyen.length ? <SiradakiAdim acil metin={`${v.bekleyen.length} dosyada sizden yetki belgesi bekleniyor (${v.bekleyen.map((x) => x.dosya_no).slice(0, 3).join(', ')}).`} dugme="Yetki Belgesini Yükle" tikla={() => sayfayaGit('yetkibelge')} />
    : v.dolan.length ? <SiradakiAdim metin={`${v.dolan.length} dosyada yetki belgenizin süresi doluyor; yenilenmiş belgeyi yükleyiniz.`} dugme="Yetki Belgesini Yenile" tikla={() => sayfayaGit('yetkibelge')} />
    : <SiradakiAdim bos metin="Şu an sizden beklenen bir işlem yok. Yetkili olduğunuz dosyaları aşağıdaki listeden izleyebilirsiniz." dugme="Dosyalarıma Git" tikla={() => bolumeGit('br-dosyalar')} />;
  return <>
    <h1 className="selam"><span className="selam-hos">Hoş Geldiniz,</span> <span className="selam-ad">{ben.adSoyad}</span></h1>
    {sirada}
    <DurumSayilari ogeler={[['Yetkili Dosya', v.dosyalar.length], ['Yetki Belgesi Bekleyen', v.bekleyen.length], ['Süresi Dolan Yetki', v.dolan.length]]} />
    {teklif.length > 0 && <><Bolum b="Kararınızı Bekleyen Teklifler" />{teklif.map((b) => <div className="ozet" key={b.kimlik}><b>{b.teklif_turu} · {b.dosya_no}</b><div>{eur(b.genel_toplam_eur)}{b.sigorta_karar_son ? ` · Son Tarih: ${tarih(b.sigorta_karar_son)}` : ''}</div><button className="btn" onClick={() => setTk(b.kimlik)}>İncele</button></div>)}</>}
    <div id="br-dosyalar"><Bolum b="Dosyalarım" /></div>
    {v.dosyalar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Yat</th><th>Yat Sahibi</th><th className="sut-dar">Statü</th><th className="sut-dar">Yetki</th><th className="sut-dar">Bitiş</th><th>İlerleme</th><th className="sut-dar" /></tr></thead>
      <tbody>{v.dosyalar.map((x) => { const d = ek.get(x.dosya_no); return <tr key={x.kimlik}><td data-ad="Dosya"><b>{x.dosya_no}</b></td><td data-ad="Yat">{x.yat_adi}</td><td data-ad="Yat Sahibi">{x.yat_sahibi || '—'}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td><td data-ad="Yetki" className="sut-dar"><em className={`rozet ${x.yetki === 'Geçerli' ? 'yesil' : 'kirmizi'}`}>{x.yetki}</em></td><td data-ad="Bitiş" className="sut-dar">{x.bitis ? tarih(x.bitis) : '—'}</td>
        <td data-ad="İlerleme">{d ? <>%{d.ilerleme ?? 0}<div><a href={`/api/sigorta/dosya/${d.kimlik}/ilerleme-raporu`}>İlerleme Raporu (PDF)</a></div>{(d.fotograflar ?? []).map((f) => <div key={f.kimlik}><a href={`/api/portal/fotograf/${f.kimlik}`}>{f.aciklama}</a></div>)}{(d.raporlar ?? []).map((r) => <div key={r.kimlik}><a href={`/api/sigorta/rapor/${r.kimlik}`}>Teknik Rapor {r.rapor_no}</a></div>)}</> : '—'}</td>
        <td className="sut-dar">{x.yetki === 'Geçerli' && ['Teknik Kapalı', 'Kapalı'].includes(x.statu) ? <ArizaBildir url={`/broker/dosya/${x.kimlik}/ariza-bildirimi`} /> : d?.garanti ? <ArizaBildir url={`/sigorta/dosya/${d.kimlik}/ariza-bildirimi`} /> : null}</td></tr>; })}</tbody></STablo></div>
      : <Bos m="Dosya bulunmamaktadır." adim="Size bağlanan dosyalar burada listelenir; yetki belgesi istenirse Sıradaki Adım kartı sizi Yetki Belgeleri sayfasına götürür." />}
    {sg && sg.dosyalar.length > 0 && <details><summary>Diğer İşlemler</summary><Talimat b="Diğer İşlemler" />
      <SigortaDosyaAyrinti dosyalar={sg.dosyalar.map((d) => ({ kimlik: d.kimlik, ad: d.dosyaNo }))} /><EksperBolumu dosyalar={sg.dosyalar.map((d) => ({ kimlik: d.kimlik, ad: d.dosyaNo }))} /></details>}
  </>;
}

type Y = { kimlik: string; dosya: string; dosya_no: string; yat_adi: string; kapsam: string[]; parasal_sinir: string | null; bitis: string | null; yetki_durumu: string; yenileme: string | null; bekleyen?: boolean };
/** YG-1573: Yetki Belgeleri sayfası; kapsam, tek işlem üst limiti, bitiş ve yenilenmiş belge yükleme. */
export function YetkiBelgeleri() {
  const [l, setL] = useState<Y[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<Y[]>('/broker/yetki-belgeleri').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  return <><h1>Yetki Belgeleri</h1>{m && <div className="not" role="status">{m}</div>}
    {/* EKSD-18 (CEO 22.12.2026): yetki kaydı beklenen dosya da listededir; satırdaki Belgeyi Yükle ilk belgeyi gönderir. */}
    {l.length === 0 ? <Bos m="Yetki belgesi bulunmamaktadır." adim="Size bağlanan bir dosyada yetki belgesi istendiğinde dosya bu listede görünür; satırdaki Belgeyi Yükle ile belgenizi gönderirsiniz." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Yat</th><th>Kapsam</th><th className="tutar">Tek İşlem Üst Limiti (EUR)</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Durum</th><th className="sut-dar">Kontrol</th><th>Belge</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{x.dosya_no}</b></td><td data-ad="Yat">{x.yat_adi}</td><td data-ad="Kapsam">{x.kapsam.join(', ') || '—'}</td><td data-ad="Tek İşlem Üst Limiti (EUR)" className="tutar">{x.parasal_sinir ? Number(x.parasal_sinir).toLocaleString('tr-TR', { minimumFractionDigits: 2 }) : '—'}</td><td data-ad="Bitiş" className="sut-dar">{tarih(x.bitis)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.bekleyen ? 'kirmizi' : 'lac'}`}>{x.yetki_durumu}</em></td><td data-ad="Kontrol" className="sut-dar">{x.yenileme || '—'}</td><td data-ad="Belge">
      {x.bekleyen ? x.yenileme ? '—' : <div className="tam"><BelgeSec ad="Yetki Belgesi" bagTuru="Dosya" bagKimligi={x.dosya} deger={g[x.kimlik] ?? ''} sec={(b) => setG({ ...g, [x.kimlik]: b })} /><label htmlFor={`yt-${x.kimlik}`}>Bitiş</label><input id={`yt-${x.kimlik}`} type="date" value={g[`t${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!g[x.kimlik]} onClick={() => void istek(`/broker/taraf/${x.kimlik}/yetki-belgesi`, { belge: g[x.kimlik], bitis: g[`t${x.kimlik}`] || undefined }).then(() => { setM('Belge kontrole gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Belgeyi Yükle</button></div>
      : <div className="tam"><BelgeSec ad="Yenilenmiş Yetki Belgesi" bagTuru="Dosya" bagKimligi={x.dosya} deger={g[x.kimlik] ?? ''} sec={(b) => setG({ ...g, [x.kimlik]: b })} /><label htmlFor={`yt-${x.kimlik}`}>Yeni Bitiş</label><input id={`yt-${x.kimlik}`} type="date" value={g[`t${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" onClick={() => void istek(`/broker/yetki/${x.kimlik}/yenile`, { belge: g[x.kimlik], bitis: g[`t${x.kimlik}`] || undefined }).then(() => { setM('Belge kontrole gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Yenilenmiş Belgeyi Yükle</button></div>}</td></tr>)}</tbody></STablo></div>}</>;
}

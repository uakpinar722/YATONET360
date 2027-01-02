import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Bos } from './Bos';
import { useEffect, useState } from 'react';
import { istek, type Ben } from './api';
import { BelgeSec } from './Kalite';
import { sayfayaGit } from './SiradakiAdim';
import { DestekBolumu, DigerBolum, DisAnaKabi, DosyaListesi, SiradakiIsiniz, type DisIs, type DisSatir } from './DisAna';
import { AcilDugmesi } from './Portal';
import { STablo, durumRenk, dosyaStatuRenk } from './SiraliTablo';
import { dosyaEt } from './bicim';

type D = { kimlik: string; dosya_no: string; statu: string; yat_adi: string; yat_sahibi: string | null; yetki: string; bitis: string | null };
const tarih = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '—');
/** YG-1573: acente ve broker ana ekranı (A6). */
/** YG-1079: teslim sonrası arıza bildirimi; Dosya Sorumlusuna iletilir. */
export function ArizaBildir({ url }: { url: string }) {
  const [ac, setAc] = useState(false); const [b, setB] = useState(''); const [m, setM] = useState('');
  if (m) return <div className="not" role="status">{m}</div>;
  if (!ac) return <button className="btn2 kucuk ertele cerceve" onClick={() => setAc(true)}>Arıza Bildir</button>;
  return <div><label htmlFor={`ab-${url}`}>Arızayı Kısaca Yazınız</label><input required id={`ab-${url}`} value={b} onChange={(e) => setB(e.target.value)} /><button className="btn2 kucuk birincil" disabled={!b.trim()} onClick={() => void istek(url, { belirti: b }).then(() => setM('Arıza bildiriminiz Dosya Sorumlusuna iletildi.')).catch((x) => setM(x.message))}>Gönder</button></div>;
}

/**
 * YG-1573 A6 acente ve broker ana ekranı. EKS-4/EKS-7 (CEO 19.12.2026): kendi sade ana sayfası; sigorta şirketi ana sayfası artık eklenmez.
 * "Dosyalarım" ve "Dosyalar" tek listedir; yetki belgesi yükleme ve yenileme yalnız Yetki Belgeleri sayfasındadır.
 * DNT12-K1 (CEO 23.12.2026, A): /sigorta/ana broker grubuna kapalı olduğundan brokerde hiç görünmeyen bölümler kaldırıldı.
 * K28 (CEO 01.01.2027): dört bölüm (Sıradaki İşiniz, Dosyalarım, Destek, Diğer). Durum Sayıları kaldırıldı (S1-067: aynı sayı listede ve Yetki Belgeleri
 * sayfasında var); Bitiş sütunu yalnız Yetki Belgeleri sayfasında; dosya no her yerde yat adıyla (S1-066). Üslup müşteri tarafı nazik hizmet dilidir.
 */
export function BrokerAna({ ben }: { ben: Ben }) {
  const [v, setV] = useState<{ dosyalar: D[]; bekleyen: D[]; dolan: D[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/broker/ana').then(setV).catch(() => setV({ dosyalar: [], bekleyen: [], dolan: [] })); }, []);
  if (!v) return null;
  const isler: DisIs[] = [
    ...v.bekleyen.map((x) => ({ anahtar: `b-${x.kimlik}`, acil: true, dosyaNo: x.dosya_no, yat: x.yat_adi, yalin: true, beklenen: 'Bu dosya için yetki belgenizi yüklemenizi rica ederiz.', dugme: 'Yetki Belgesini Yükle', tikla: () => sayfayaGit('yetkibelge') })),
    ...v.dolan.map((x) => ({ anahtar: `d-${x.kimlik}`, dosyaNo: x.dosya_no, yat: x.yat_adi, yalin: true, beklenen: x.yetki === 'Süresi Doldu' ? 'Yetki belgenizin süresi doldu; yenilenmiş belgeyi yüklemenizi rica ederiz.' : 'Yetki belgenizin süresi doluyor; yenilenmiş belgeyi yüklemenizi rica ederiz.' /* ÇEV-K44-Ö1 (K45): tam cümle; kalıba Türkçe parça girmez */, dugme: 'Yetki Belgesini Yenile', tikla: () => sayfayaGit('yetkibelge') })),
  ];
  const cumle = (x: D) => (x.yetki === 'Bekleniyor' ? 'Yetki belgeniz bekleniyor.' : x.yetki !== 'Geçerli' ? x.yetki === 'Süresi Doldu' ? 'Yetki belgenizin süresi doldu.' : 'Yetki belgenizin süresi doluyor.'
    : ['Teknik Kapalı', 'Kapalı'].includes(x.statu) ? 'Yat teslim edildi. Bir arıza fark ederseniz buradan bildirebilirsiniz.' : 'Dosya sürüyor; gelişmeler size bildirilecektir.');
  const satirlar: DisSatir[] = v.dosyalar.map((x) => ({ anahtar: x.kimlik, dosyaNo: x.dosya_no, yat: x.yat_adi, ust: x.yat_sahibi ? `Yat Sahibi: ${x.yat_sahibi}` : null, durum: x.statu, renk: dosyaStatuRenk(x.statu),
    cumle: cumle(x), ek: <>{onaydaMi(x.statu) && <OnayBekleyen kimlik={x.kimlik} />}{x.yetki === 'Geçerli' && ['Teknik Kapalı', 'Kapalı'].includes(x.statu) ? <div><ArizaBildir url={`/broker/dosya/${x.kimlik}/ariza-bildirimi`} /></div> : null}</> }));
  return <DisAnaKabi ad={ben.adSoyad}>
    <SiradakiIsiniz isler={isler} bos="Şu an sizden beklenen bir işlem bulunmuyor. Yetkili olduğunuz dosyaları aşağıdaki Dosyalarım listesinden izleyebilirsiniz. Teşekkür ederiz." />
    <DosyaListesi id="br-dosyalar" satirlar={satirlar} bos="Size bağlı bir dosya bulunmuyor. Bir dosyaya acente veya broker olarak eklendiğinizde dosya burada listelenir ve size bildirim gönderilir." />
    <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Acil bir durumda aşağıdaki Acil Durum Bildir düğmesini kullanabilirsiniz." acil={<AcilDugmesi sade />} />
    <DigerBolum ogeler={[{ ad: 'Yetki Belgeleri', git: () => sayfayaGit('yetkibelge') }]} />
  </DisAnaKabi>;
}

type Y = { kimlik: string; dosya: string; dosya_no: string; yat_adi: string; kapsam: string[]; parasal_sinir: string | null; bitis: string | null; yetki_durumu: string; yenileme: string | null; bekleyen?: boolean };
/** YG-1573: Yetki Belgeleri sayfası; kapsam, tek işlem üst limiti, bitiş ve yenilenmiş belge yükleme. */
export function YetkiBelgeleri() {
  const [l, setL] = useState<Y[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<Y[]>('/broker/yetki-belgeleri').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  return <><h1>Yetki Belgeleri</h1>{m && <div className="not" role="status">{m}</div>}
    {/* EKSD-18 (CEO 22.12.2026): yetki kaydı beklenen dosya da listededir; satırdaki Belgeyi Yükle ilk belgeyi gönderir. */}
    {l.length === 0 ? <Bos m="Yetki belgesi bulunmamaktadır." adim="Size bağlanan bir dosyada yetki belgesi istendiğinde dosya bu listede görünür; satırdaki Belgeyi Yükle ile belgenizi gönderirsiniz." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Kapsam</th><th className="tutar">Tek İşlem Üst Limiti (EUR)</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Durum</th><th className="sut-dar">Kontrol</th><th>Belge</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Kapsam">{x.kapsam.join(', ') || '—'}</td><td data-ad="Tek İşlem Üst Limiti (EUR)" className="tutar">{x.parasal_sinir ? Number(x.parasal_sinir).toLocaleString('tr-TR', { minimumFractionDigits: 2 }) : '—'}</td><td data-ad="Bitiş" className="sut-dar">{tarih(x.bitis)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.bekleyen ? 'kirmizi' : durumRenk(x.yetki_durumu)}`}>{x.yetki_durumu}</em></td><td data-ad="Kontrol" className="sut-dar">{x.yenileme || '—'}</td><td data-ad="Belge">
      {x.bekleyen ? x.yenileme ? '—' : <div className="tam"><BelgeSec ad="Yetki Belgesi" tur="Yetki Belgesi" bagTuru="Dosya" bagKimligi={x.dosya} deger={g[x.kimlik] ?? ''} sec={(b) => setG({ ...g, [x.kimlik]: b })} /><label htmlFor={`yt-${x.kimlik}`}>Bitiş</label><input id={`yt-${x.kimlik}`} type="date" value={g[`t${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!g[x.kimlik]} onClick={() => void istek(`/broker/taraf/${x.kimlik}/yetki-belgesi`, { belge: g[x.kimlik], bitis: g[`t${x.kimlik}`] || undefined }).then(() => { setM('Belge kontrole gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Belgeyi Yükle</button></div>
      : <div className="tam"><BelgeSec ad="Yenilenmiş Yetki Belgesi" tur="Yetki Belgesi" bagTuru="Dosya" bagKimligi={x.dosya} deger={g[x.kimlik] ?? ''} sec={(b) => setG({ ...g, [x.kimlik]: b })} /><label htmlFor={`yt-${x.kimlik}`}>Yeni Bitiş</label><input id={`yt-${x.kimlik}`} type="date" value={g[`t${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" onClick={() => void istek(`/broker/yetki/${x.kimlik}/yenile`, { belge: g[x.kimlik], bitis: g[`t${x.kimlik}`] || undefined }).then(() => { setM('Belge kontrole gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Yenilenmiş Belgeyi Yükle</button></div>}</td></tr>)}</tbody></STablo></div>}</>;
}

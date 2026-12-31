import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { EtiketMetni } from './Eksik';
import { Aciklama } from './Aciklama';
import { useEffect, useState } from 'react';
import { GelenBildirimler, type GelenBildirim } from './GelenBildirimler';
import { createPortal } from 'react-dom';
import { STablo, durumRenk } from './SiraliTablo';
import { belgeGonder, istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { eur, tarihSaat, dosyaEt } from './bicim';
import { Bos } from './Bos';
import { SiradakiAdim, bolumeGit } from './SiradakiAdim';
import { SigortaDosyaAyrinti } from './SigortaIhbar';
import { ArizaBildir } from './Broker';

const saat = (x: string) => tarihSaat(x);
const gun = (x: string) => x.split('-').reverse().join('.');

type EksperAna = { adEksik?: boolean; /** SGB-1 */ bildirimler?: GelenBildirim[];
  eksper: boolean; unvan?: string | null; sirketler?: string[];
  davetler?: { kimlik: string; no: string; nokta_turu: string; kontrol_ozelligi: string; planlanan_zaman: string; dosya_no: string; yat_adi?: string | null; konum: string | null; hasar_no: string | null; yanit: string | null }[];
  parcalar?: { dosya: string; dosya_no: string; yat_adi?: string | null; konum: string | null; hasar_no: string | null; parca: number; son_tarih: string; randevu: { durum: string; istenen: string; planlanan: string | null } | null }[];
};

/** YG-1570 (A5): bağımsız Sigorta Eksperinin ekranı; davet yanıtı, parça incelemesi randevusu ve isteğe bağlı ekspertiz raporu. */
export function EksperBolumu({ dosyalar }: { dosyalar: { kimlik: string; ad: string }[] }) {
  const [v, setV] = useState<EksperAna | null>(null); const [m, setM] = useState(''); const [z, setZ] = useState<Record<string, string>>({}); const [rd, setRd] = useState(''); const [rf, setRf] = useState<File | null>(null);
  const yk = () => istek<EksperAna>('/eksper/ana').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v?.eksper) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); setZ({}); return yk(); }).catch((e) => setM(hataIletisi(e)));
  const raporYukle = async (f: File) => {
    const q = new URLSearchParams({ ad: 'Ekspertiz Raporu', tur: 'Ekspertiz Raporu', bagTuru: 'Dosya', bagKimligi: rd, kaynak: 'Sistem', dosya: f.name });
    const r = await belgeGonder(q, f);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.hata ?? 'Yükleme tamamlanamadı.');
  };
  return <>
    {/* EKSD-17 (CEO 22.12.2026): kurum satırı sayfa başlığının altında (yer tutucu varsa); boş kutular gösterilmez (EKS-2). */}
    {(() => { const satir = <div className="not">{v.unvan ? `${v.unvan} · ` : ''}Sigorta Eksperi{v.sirketler?.length ? ` · ${v.sirketler.join(', ')}` : ''}</div>; const yer = document.getElementById('eksper-kimlik'); return yer ? createPortal(satir, yer) : satir; })()}
    <SonucSatiri m={m} />
    {(v.davetler?.length ?? 0) > 0 && <Bolum b="Yanıt Bekleyen Davetler" />}
    {v.davetler?.map((x) => <div className="ozet" key={x.kimlik}><b>{x.nokta_turu} Noktası Daveti · {saat(x.planlanan_zaman)}</b>
      <div className="not">{x.konum ? `${x.konum} · ` : ''}{x.hasar_no ? `Hasar Dosya No: ${x.hasar_no} · ` : ''}LGM Dosya No: {dosyaEt(x.dosya_no, x.yat_adi)} · İş: {x.kontrol_ozelligi}</div>
      <div className="not">Katılmamanız hâlinde bu aşama fotoğraf ve video kaydıyla belgelenerek ilerleyecektir.{x.yanit ? ` · Yanıtınız: ${x.yanit}` : ''}</div>
      <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => is(istek(`/eksper/davet/${x.kimlik}/yanit`, { yanit: 'Katılacağım' }), 'Katılım durumunuz kaydedildi.')}>Katılacağım</button>
        <button className="btn2 kucuk hayir cerceve" onClick={() => is(istek(`/eksper/davet/${x.kimlik}/yanit`, { yanit: 'Katılmayacağım' }), 'Katılım durumunuz kaydedildi.')}>Katılmayacağım</button></div></div>)}
    {(v.parcalar?.length ?? 0) > 0 && <Bolum b="Parça İncelemesi" />}
    {v.parcalar?.map((x) => <div className="ozet" key={x.dosya}><b>{x.parca} parça · Son Tarih: {gun(x.son_tarih)}</b>
      <div className="not">{x.konum ? `${x.konum} · ` : ''}{x.hasar_no ? `Hasar Dosya No: ${x.hasar_no} · ` : ''}LGM Dosya No: {dosyaEt(x.dosya_no, x.yat_adi)}</div>
      <div className="not">Sökülen parçalar incelemeniz için bekletilmektedir.</div>
      {x.randevu && <div className="not">Randevu: {x.randevu.durum === 'Planlandı' && x.randevu.planlanan ? `${saat(x.randevu.planlanan)} · Planlandı` : `${saat(x.randevu.istenen)} · Talep Edildi`}{x.randevu.durum === 'Talep Edildi' && !z[`d${x.dosya}`] && <> <button type="button" className="btn2 kucuk birincil cerceve" onClick={() => setZ({ ...z, [`d${x.dosya}`]: '1' })}>Tarihi Değiştir</button></>}</div>}{/* OND-19 */}
      {(x.randevu?.durum !== 'Talep Edildi' || z[`d${x.dosya}`]) && <><label htmlFor={`er-${x.dosya}`}>İstenen Tarih ve Saat</label><input id={`er-${x.dosya}`} type="datetime-local" value={z[x.dosya] ?? ''} onChange={(e) => setZ({ ...z, [x.dosya]: e.target.value })} />
        <label htmlFor={`en-${x.dosya}`}>Not</label><input id={`en-${x.dosya}`} value={z[`n${x.dosya}`] ?? ''} onChange={(e) => setZ({ ...z, [`n${x.dosya}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!z[x.dosya]} title="Gönderilecek: Dosya Sorumlusu" onClick={() => is(istek(`/eksper/dosya/${x.dosya}/randevu`, { zaman: new Date(z[x.dosya]!).toISOString(), not: z[`n${x.dosya}`], degistir: Boolean(z[`d${x.dosya}`]) || undefined }), 'Randevu talebiniz Dosya Sorumlusuna iletildi.')}>İnceleme Randevusu Talep Et</button></>}</div>)}
    <Bolum b="Ekspertiz Raporu" />
    
    <label htmlFor="ek-d">Dosya</label><select id="ek-d" value={rd} onChange={(e) => setRd(e.target.value)}><option value="">Seçiniz</option>{dosyalar.map((d) => <option key={d.kimlik} value={d.kimlik}>{d.ad}</option>)}</select>
    <label htmlFor="ek-r">Ekspertiz Raporu (PDF)</label><input id="ek-r" type="file" accept=".pdf" disabled={!rd} onChange={(e) => setRf(e.target.files?.[0] ?? null)} />
    <button type="button" className="btn2 birincil" disabled={!rd || !rf} onClick={() => { if (rf) { is(raporYukle(rf), 'Ekspertiz raporunuz yüklendi; Dosya Sorumlusu bilgilendirildi.'); setRf(null); } }}>Raporu Gönder</button>{/* EKSD-17: dosya ve rapor seçilince gönderilir */}
  </>;
}

/** F5-D2: /sigorta/ana dosya satırı (eksperin ekranında kullanılan alanlar). */
export interface EksperSigortaDosyasi { kimlik: string; dosyaNo: string; hasarNo: string | null; yat: string; garanti: string | null; fotograflar?: { kimlik: string; aciklama: string }[]; raporlar?: { kimlik: string; rapor_no: string }[] }
/** F5-D2: /sigorta/ana incelemesi bekleyen teklif satırı. */
export interface EksperTeklifi { kimlik: string; teklif_turu: string; dosya_no: string; yat_adi?: string | null; genel_toplam_eur: string; sigorta_karar_son: string | null }
type EksperDosyasi = { kimlik: string; dosya_no: string; yat: string; hasar_no: string | null; asama: string | null };

/**
 * F5-D2 (CEO 27.12.2026, A): Sigorta Eksperinin kendine özgü sade tek ekranı. Yalnız eksperin işi, sırasıyla: Sıradaki Adım yönlendirmesi,
 * incelemesini bekleyen teklifler (Teklifi İncele), parça incelemesi (İnceleme Randevusu Talep Et), yanıt bekleyen davetler, ekspertiz raporu ve
 * Dosyalarım (dosya no, yat, aşama). Sigorta şirketi bölümleri (ihbar, talimat, mutabakat, kartela, harita) bu ekranda yoktur.
 * Uçlar: /sigorta/ana (dosyalar, teklifler; SigortaAna'dan gelir) ve /eksper/ana (davet, parça, aşamalı dosya listesi; yalnız eksperin kendi dosyaları).
 */
export function EksperAna({ adSoyad, dosyalar, bekleyen, teklifAc, sonuc }: { sonuc?: string; adSoyad: string; dosyalar: EksperSigortaDosyasi[]; bekleyen: EksperTeklifi[]; teklifAc: (id: string) => void }) {
  const [v, setV] = useState<(EksperAna & { dosyalar?: EksperDosyasi[] }) | null>(null); const [m, setM] = useState(sonuc ?? ''); const [z, setZ] = useState<Record<string, string>>({});
  const [adim, setAdim] = useState(''); // EKS-A: adı olmayan eksper ilk girişte adını yazar
  const [rd, setRd] = useState(''); const [rf, setRf] = useState<File | null>(null); const [ayr, setAyr] = useState<{ id: string; n: number }>({ id: '', n: 0 });
  const yk = () => istek<EksperAna & { dosyalar?: EksperDosyasi[] }>('/eksper/ana').then(setV).catch(() => setV({ eksper: true }));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); setZ({}); return yk(); }).catch((e) => setM(hataIletisi(e)));
  const raporYukle = async (f: File) => {
    const q = new URLSearchParams({ ad: 'Ekspertiz Raporu', tur: 'Ekspertiz Raporu', bagTuru: 'Dosya', bagKimligi: rd, kaynak: 'Sistem', dosya: f.name });
    const r = await belgeGonder(q, f);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.hata ?? 'Yükleme tamamlanamadı.');
  };
  const dosyaAdi = (d: EksperSigortaDosyasi) => `${d.dosyaNo}${d.hasarNo ? ` · ${d.hasarNo}` : ''} · ${d.yat}`;
  const secenek = dosyalar.map((d) => ({ kimlik: d.kimlik, ad: dosyaAdi(d) }));
  const asama = new Map((v.dosyalar ?? []).map((d) => [d.kimlik, d.asama]));
  const ust = new Map(dosyalar.map((d) => [d.kimlik, d]));
  const liste = (v.dosyalar ?? []).length ? v.dosyalar! : dosyalar.map((d) => ({ kimlik: d.kimlik, dosya_no: d.dosyaNo, yat: d.yat, hasar_no: d.hasarNo, asama: null }));
  const davet = (v.davetler ?? []).find((x) => !x.yanit); const parca = (v.parcalar ?? []).find((x) => !x.randevu); const ilk = bekleyen[0];
  const garantiVar = dosyalar.some((d) => d.garanti);
  return <>
    <h1 className="selam"><span className="selam-hos">Hoş Geldiniz,</span> <span className="selam-ad">{v.adEksik ? 'Sayın Sigorta Eksperi' : adSoyad}</span></h1>
    {v.adEksik && <div className="ozet"><label htmlFor="ek-adim">Adınız Soyadınız</label><input id="ek-adim" value={adim} onChange={(e) => setAdim(e.target.value)} /><Aciklama>Yazışmalarda ve belgelerde adınızla hitap edilmesi için bir kez yazınız.</Aciklama><button className="btn2 kucuk birincil" disabled={adim.trim().length < 3} onClick={() => is(istek('/eksper/ad', { ad: adim.trim() }).then(() => { window.location.reload(); }), 'Adınız kaydedildi.')}>Kaydet</button></div>}{/* EKS-A */}
    <div className="not">{v.unvan ? `${v.unvan} · ` : ''}Sigorta Eksperi{v.sirketler?.length ? ` · ${v.sirketler.join(', ')}` : ''}</div>
    <SonucSatiri m={m} />
    {/* Sıradaki Adım (T3-219: bütün dış rollerde aynı başlık): sıra teklif, parça incelemesi, davet; iş yoksa dosyalara yönlendirir. */}
    {ilk ? <SiradakiAdim baslik="Sıradaki Adım" metin={`${ilk.teklif_turu} · ${ilk.dosya_no} incelemenizi bekliyor${ilk.sigorta_karar_son ? ` · Son Tarih: ${saat(ilk.sigorta_karar_son)}` : ''}. Sizin veya sigorta şirketinin onayı yeterlidir.`} dugme="Teklifi İncele" tikla={() => teklifAc(ilk.kimlik)} />
      : parca ? <SiradakiAdim baslik="Sıradaki Adım" metin={`${parca.dosya_no} dosyasında incelemeniz için bekletilen ${parca.parca} parça var (Son Tarih: ${gun(parca.son_tarih)}). İnceleme randevusu talep ediniz.`} dugme="Parça İncelemesi" tikla={() => bolumeGit('ek-parca')} />
      : davet ? <SiradakiAdim baslik="Sıradaki Adım" metin={`${davet.dosya_no} · ${davet.nokta_turu} noktası davetine (${saat(davet.planlanan_zaman)}) katılım durumunuzu bildiriniz.`} dugme="Davete Git" tikla={() => bolumeGit('ek-davet')} />
      : <SiradakiAdim baslik="Sıradaki Adım" bos metin="Şu an yapmanız gereken bir iş yok. İncelemenizi bekleyen teklif, parça incelemesi veya davet geldiğinde burada görünür ve size bildirim gider." dugme="Dosyalarıma Git" tikla={() => bolumeGit('ek-dosyalar')} />}
    {bekleyen.length > 0 && <><Bolum b="İncelemenizi Bekleyen Teklifler" />{bekleyen.map((b) => <div className="ozet" key={b.kimlik}><b>{b.teklif_turu} · {dosyaEt(b.dosya_no, b.yat_adi)}</b><div>{`Genel Toplam (KDV ve Tevkifat Dahil): ${eur(b.genel_toplam_eur)}`}{b.sigorta_karar_son ? /* T3-137 */ ` · Son Tarih: ${saat(b.sigorta_karar_son)}` : ''}</div><button className="btn" onClick={() => teklifAc(b.kimlik)}>Teklifi İncele</button></div>)}</>}
    {(v.parcalar?.length ?? 0) > 0 && <div id="ek-parca"><Bolum b="Parça İncelemesi" /></div>}
    {v.parcalar?.map((x) => <div className="ozet" key={x.dosya}><b>{x.parca} parça · Son Tarih: {gun(x.son_tarih)}</b>
      <div className="not">{x.konum ? `${x.konum} · ` : ''}{x.hasar_no ? `Hasar Dosya No: ${x.hasar_no} · ` : ''}LGM Dosya No: {dosyaEt(x.dosya_no, x.yat_adi)}</div>
      <div className="not">Sökülen parçalar incelemeniz için bekletilmektedir.</div>
      {x.randevu && <div className="not">Randevu: {x.randevu.durum === 'Planlandı' && x.randevu.planlanan ? `${saat(x.randevu.planlanan)} · Planlandı` : `${saat(x.randevu.istenen)} · Talep Edildi`}{x.randevu.durum === 'Talep Edildi' && !z[`d${x.dosya}`] && <> <button type="button" className="btn2 kucuk birincil cerceve" onClick={() => setZ({ ...z, [`d${x.dosya}`]: '1' })}>Tarihi Değiştir</button></>}</div>}{/* OND-19 */}
      {(x.randevu?.durum !== 'Talep Edildi' || z[`d${x.dosya}`]) && <><label htmlFor={`er-${x.dosya}`}>İstenen Tarih ve Saat</label><input id={`er-${x.dosya}`} type="datetime-local" value={z[x.dosya] ?? ''} onChange={(e) => setZ({ ...z, [x.dosya]: e.target.value })} />
        <label htmlFor={`en-${x.dosya}`}>Not</label><input id={`en-${x.dosya}`} value={z[`n${x.dosya}`] ?? ''} onChange={(e) => setZ({ ...z, [`n${x.dosya}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!z[x.dosya]} title="Gönderilecek: Dosya Sorumlusu" onClick={() => is(istek(`/eksper/dosya/${x.dosya}/randevu`, { zaman: new Date(z[x.dosya]!).toISOString(), not: z[`n${x.dosya}`], degistir: Boolean(z[`d${x.dosya}`]) || undefined }), 'Randevu talebiniz Dosya Sorumlusuna iletildi.')}>İnceleme Randevusu Talep Et</button></>}</div>)}
    {(v.davetler?.length ?? 0) > 0 && <div id="ek-davet"><Bolum b="Yanıt Bekleyen Davetler" /></div>}
    {v.davetler?.map((x) => <div className="ozet" key={x.kimlik}><b>{x.nokta_turu} Noktası Daveti · {saat(x.planlanan_zaman)}</b>
      <div className="not">{x.konum ? `${x.konum} · ` : ''}{x.hasar_no ? `Hasar Dosya No: ${x.hasar_no} · ` : ''}LGM Dosya No: {dosyaEt(x.dosya_no, x.yat_adi)} · İş: {x.kontrol_ozelligi}</div>
      <div className="not">Katılmamanız hâlinde bu aşama fotoğraf ve video kaydıyla belgelenerek ilerleyecektir.{x.yanit ? ` · Yanıtınız: ${x.yanit}` : ''}</div>
      <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => is(istek(`/eksper/davet/${x.kimlik}/yanit`, { yanit: 'Katılacağım' }), 'Katılım durumunuz kaydedildi.')}>Katılacağım</button>
        <button className="btn2 kucuk hayir cerceve" onClick={() => is(istek(`/eksper/davet/${x.kimlik}/yanit`, { yanit: 'Katılmayacağım' }), 'Katılım durumunuz kaydedildi.')}>Katılmayacağım</button></div></div>)}
    {dosyalar.length > 0 && <><Bolum b="Ekspertiz Raporu" />
      <div className="yan"><label htmlFor="ek-d">Dosya</label><select id="ek-d" value={rd} onChange={(e) => setRd(e.target.value)}><option value="">Seçiniz</option>{secenek.map((d) => <option key={d.kimlik} value={d.kimlik}>{d.ad}</option>)}</select>
        <label htmlFor="ek-r">Ekspertiz Raporu (PDF)</label><input id="ek-r" type="file" accept=".pdf" disabled={!rd} onChange={(e) => setRf(e.target.files?.[0] ?? null)} /></div>
      <button type="button" className="btn2 birincil" disabled={!rd || !rf} onClick={() => { if (rf) { is(raporYukle(rf), 'Ekspertiz raporunuz yüklendi; Dosya Sorumlusu bilgilendirildi.'); setRf(null); } }}>Raporu Gönder</button></>}
    <GelenBildirimler l={v.bildirimler ?? []} />{/* SGB-1 */}
    <div id="ek-dosyalar"><Bolum b="Eksper Dosyalarım" ad="Dosyalarım" /></div>
    {liste.length === 0 ? <Bos m="Görevli olduğunuz dosya bulunmamaktadır." adim="Dosya Sorumlusu sizi bir dosyaya eksper olarak eklediğinde dosya burada listelenir ve size bildirim gider." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>LGM Dosya No</th><th>Hasar Dosya No</th><th className="sut-dar">Aşama</th><th>Raporlar</th>{garantiVar && <th>Garanti</th>}<th className="sut-dar" /></tr></thead>
        <tbody>{liste.map((d) => { const s = ust.get(d.kimlik); return <tr key={d.kimlik}><td data-ad="LGM Dosya No"><b>{dosyaEt(d.dosya_no, d.yat)}</b></td><td data-ad="Hasar Dosya No">{d.hasar_no ?? '—'}</td><td data-ad="Aşama" className="sut-dar">{asama.get(d.kimlik) ?? d.asama ?? '—'}</td>
          <td data-ad="Raporlar"><a href={`/api/sigorta/dosya/${d.kimlik}/ilerleme-raporu`}>İlerleme Raporu (PDF)</a>{(s?.raporlar ?? []).map((x) => <div key={x.kimlik}><a href={`/api/sigorta/rapor/${x.kimlik}`}>Teknik Rapor {x.rapor_no}</a></div>)}{(s?.fotograflar ?? []).map((f) => <div key={f.kimlik}><a href={`/api/portal/fotograf/${f.kimlik}`}>{f.aciklama}</a></div>)}</td>
          {garantiVar && <td data-ad="Garanti">{s?.garanti ?? '—'}{s?.garanti && <ArizaBildir url={`/sigorta/dosya/${d.kimlik}/ariza-bildirimi`} />}</td>}
          <td className="sut-dar">{s && <button type="button" className="btn2 kucuk birincil" onClick={() => { setAyr((x) => ({ id: d.kimlik, n: x.n + 1 })); window.setTimeout(() => bolumeGit('ek-ayrinti'), 50); }}>Aç</button>}</td></tr>; })}</tbody></STablo></div>}
    <div id="ek-ayrinti"><SigortaDosyaAyrinti dosyalar={secenek} secili={ayr} /></div>
  </>;
}

type DosyaEksper = { /* EKS-A */
  eksperler: { kimlik: string; ad_yok?: boolean; ad: string; unvan: string | null; eposta: string; hesap_durumu: string | null }[];
  randevular: { kimlik: string; eksper: string; istenen_zaman: string; not_metni: string | null; durum: string; planlanan_zaman: string | null }[];
  yanitlar: { kontrol_noktasi_no: string; planlanan_zaman: string; eksper: string; yanit: string; zaman: string }[];
};

/** YG-1570: Dosya Sorumlusu dosyaya Sigorta Eksperini ekler; davet yanıtlarını ve parça incelemesi randevu taleplerini görür, randevuyu planlar. */
export function DosyaEksperi({ id }: { id: string }) {
  const [v, setV] = useState<DosyaEksper | null>(null); const [f, setF] = useState({ ad: '', eposta: '', telefon: '', unvan: '' }); const [p, setP] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const [ad, setAd] = useState<Record<string, string>>({}); // EKS-A: adı boş eksperin adı
  const yk = () => istek<DosyaEksper>(`/dosya/${id}/eksper`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [id]);
  if (!v) return null;
  const is = (x: Promise<unknown>, t: string) => void x.then(() => { setM(t); return yk(); }).catch((e) => setM(hataIletisi(e)));
  const al = (k: keyof typeof f, et: string) => <><label htmlFor={`de-${k}`}><EtiketMetni metin={et} /></label><input id={`de-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return <details><summary>Sigorta Eksperi</summary><Talimat b="Sigorta Eksperi" /><SonucSatiri m={m} />
    {v.eksperler.map((x) => <div className="ozet" key={x.kimlik}><b>{x.ad}</b><div className="not">{x.unvan ? `${x.unvan} · ` : ''}{x.eposta}{x.hesap_durumu ? ` · Hesap: ${x.hesap_durumu}` : ''}</div>
      {x.ad_yok && <div className="yan"><label htmlFor={`ea-${x.kimlik}`}>Eksperin Adı Soyadı</label><input id={`ea-${x.kimlik}`} value={ad[x.kimlik] ?? ''} onChange={(e) => setAd({ ...ad, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk birincil" disabled={(ad[x.kimlik] ?? '').trim().length < 3} onClick={() => is(istek(`/dosya/${id}/eksper/${x.kimlik}/ad`, { ad: ad[x.kimlik] }), 'Eksperin adı kaydedildi.')}>Adı Kaydet</button></div>}{/* EKS-A */}</div>)}
    {al('eposta', 'Sigorta Eksperi E-posta')}{al('ad', 'Sigorta Eksperi Ad Soyad (İsteğe Bağlı)')}{al('unvan', 'Eksper veya Eksper Şirketi Unvanı (İsteğe Bağlı)')}{al('telefon', 'Cep Telefonu')}
    <button className="btn2 kucuk birincil" disabled={!f.eposta.trim()} onClick={() => is(istek(`/dosya/${id}/eksper`, f).then((r) => { setF({ ad: '', eposta: '', telefon: '', unvan: '' }); return r; }), 'Eksper dosyaya eklendi.')}>Eksperi Ekle</button>
    {v.yanitlar.length > 0 && <><Bolum b="Davet Yanıtları" /><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kontrol Noktası</th><th className="sut-dar">Planlanan Zaman</th><th>Eksper</th><th className="sut-dar">Yanıt</th></tr></thead>
      <tbody>{v.yanitlar.map((x, n) => <tr key={n}><td data-ad="Kontrol Noktası" className="sut-dar"><b>{x.kontrol_noktasi_no}</b></td><td data-ad="Planlanan Zaman" className="sut-dar">{saat(x.planlanan_zaman)}</td><td data-ad="Eksper">{x.eksper}</td><td data-ad="Yanıt" className="sut-dar"><em className={`rozet ${durumRenk(x.yanit)}`}>{x.yanit}</em></td></tr>)}</tbody></STablo></div></>}
    {v.randevular.length > 0 && <><Bolum b="Parça İncelemesi Randevuları" />{v.randevular.map((x) => <div className="ozet" key={x.kimlik}><b>{x.eksper} · İstenen: {saat(x.istenen_zaman)}</b><div className="not">{x.durum}{x.planlanan_zaman ? ` · ${saat(x.planlanan_zaman)}` : ''}{x.not_metni ? ` · ${x.not_metni}` : ''}</div>
      {x.durum === 'Talep Edildi' && <><label htmlFor={`rp-${x.kimlik}`}>Randevu Tarihi ve Saati</label><input id={`rp-${x.kimlik}`} type="datetime-local" value={p[x.kimlik] ?? ''} onChange={(e) => setP({ ...p, [x.kimlik]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!p[x.kimlik]} onClick={() => is(istek(`/eksper-randevu/${x.kimlik}/planla`, { zaman: new Date(p[x.kimlik]!).toISOString() }), 'Randevu kaydedildi; eksper bilgilendirildi.')}>Randevuyu Kaydet</button></>}</div>)}</>}
  </details>;
}

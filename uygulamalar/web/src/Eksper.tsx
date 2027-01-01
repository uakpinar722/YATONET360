import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { EtiketMetni } from './Eksik';
import { Aciklama } from './Aciklama';
import { useEffect, useState } from 'react';
import { type GelenBildirim } from './GelenBildirimler';
import { createPortal } from 'react-dom';
import { STablo, durumRenk } from './SiraliTablo';
import { belgeGonder, istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { eur, tarihSaat, dosyaEt } from './bicim';
import { bolumeGit } from './SiradakiAdim';
import { SigortaDosyaAyrinti } from './SigortaIhbar';
import { DestekBolumu, DisAnaKabi, DosyaListesi, SiradakiIsiniz, durumCumlesi, type DisIs, type DisSatir } from './DisAna';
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
/** F5-D2, K28: teklif kararı ekranından dönüşte sonuç cümlesi eksper ana ekranında bir kez gösterilir (sayfa yenilenince kaybolur). */
let eksperSonucu = '';
export const eksperSonucBirak = (m: string) => { eksperSonucu = m; };
const eksperSonucAl = () => { const m = eksperSonucu; eksperSonucu = ''; return m; };
export function EksperAna({ adSoyad, dosyalar, bekleyen, teklifAc, sonuc }: { sonuc?: string; adSoyad: string; dosyalar: EksperSigortaDosyasi[]; bekleyen: EksperTeklifi[]; teklifAc: (id: string) => void }) {
  const [v, setV] = useState<(EksperAna & { dosyalar?: EksperDosyasi[] }) | null>(null); const [m, setM] = useState(() => sonuc ?? eksperSonucAl()); const [z, setZ] = useState<Record<string, string>>({});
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
  const asama = new Map((v.dosyalar ?? []).map((d) => [d.kimlik, d.asama]));
  const ust = new Map(dosyalar.map((d) => [d.kimlik, d]));
  const liste = (v.dosyalar ?? []).length ? v.dosyalar! : dosyalar.map((d) => ({ kimlik: d.kimlik, dosya_no: d.dosyaNo, yat: d.yat, hasar_no: d.hasarNo, asama: null }));
  const bekDavet = (v.davetler ?? []).filter((x) => !x.yanit); const bekParca = (v.parcalar ?? []).filter((x) => !x.randevu);
  // K27 (CEO 01.01.2027): eksper ana ekranı dört bölüm. Sıradaki İşiniz: teklifler, parça incelemesi, davetler (kutuları kartın altında). Dosyalarım: tek liste; Aç dosyayı
  // ayrı ekranda açar ve ekspertiz raporu o ekrandan yüklenir (S1-064: dosya üç yerden seçilmez). Gelen Bildirimler ana ekranda tekrarlanmaz (üst çubuk ve dosya ayrıntısı, S2-052).
  const isler: DisIs[] = [
    ...bekleyen.map((b) => ({ anahtar: b.kimlik, dosyaNo: b.dosya_no, yat: b.yat_adi, beklenen: `${b.teklif_turu} için incelemenizi rica ederiz (Genel Toplam: ${eur(b.genel_toplam_eur)}${b.sigorta_karar_son ? `; Son Tarih: ${saat(b.sigorta_karar_son)}` : ''}). Sizin veya sigorta şirketinin onayı yeterlidir.`, dugme: 'Teklifi İncele', tikla: () => teklifAc(b.kimlik) })),
    ...bekParca.map((x) => ({ anahtar: `p-${x.dosya}`, dosyaNo: x.dosya_no, yat: x.yat_adi, beklenen: `bekletilen ${x.parca} parça için inceleme randevusu talep etmenizi rica ederiz (Son Tarih: ${gun(x.son_tarih)}).`, dugme: 'Parça İncelemesi', tikla: () => bolumeGit('ek-parca') })),
    ...bekDavet.map((x) => ({ anahtar: `d-${x.kimlik}`, dosyaNo: x.dosya_no, yat: x.yat_adi, beklenen: `${x.nokta_turu} noktası davetine (${saat(x.planlanan_zaman)}) katılım durumunuzu bildirmenizi rica ederiz.`, dugme: 'Davete Git', tikla: () => bolumeGit('ek-davet') })),
  ];
  const secili = ayr.id ? dosyalar.find((d) => d.kimlik === ayr.id) : undefined;
  if (ayr.id) return <SigortaDosyaAyrinti dosyalar={[]} id={ayr.id} geri={() => { setAyr({ id: '', n: 0 }); setRd(''); void yk(); window.scrollTo({ top: 0 }); }} ekler={<div className="ozet"><SonucSatiri m={m} /><ul className="dis-kompakt">
    <li><span className="dk-ad">İlerleme Raporu</span><a className="btn2 kucuk birincil cerceve" href={`/api/sigorta/dosya/${ayr.id}/ilerleme-raporu`}>İndir</a></li>
    {(secili?.fotograflar ?? []).map((x) => <li key={x.kimlik}><span className="dk-ad">{x.aciklama}</span><a className="btn2 kucuk birincil cerceve" href={`/api/portal/fotograf/${x.kimlik}`}>Aç</a></li>)}
    {secili?.garanti && <li><span className="dk-ad">Garanti: {secili.garanti}</span><ArizaBildir url={`/sigorta/dosya/${ayr.id}/ariza-bildirimi`} /></li>}</ul>
    <h3 className="alt-baslik">Ekspertiz Raporu</h3><label htmlFor="ek-r">Ekspertiz Raporu (PDF)</label><input id="ek-r" type="file" accept=".pdf" onChange={(e) => { setRd(ayr.id); setRf(e.target.files?.[0] ?? null); }} />
    <button type="button" className="btn2 birincil" disabled={!rf} onClick={() => { if (rf) { is(raporYukle(rf), 'Ekspertiz raporunuz yüklendi; Dosya Sorumlusu bilgilendirildi.'); setRf(null); } }}>Raporu Gönder</button></div>} />;
  const satirlar: DisSatir[] = liste.map((d) => { const s = ust.get(d.kimlik); const durum = (s as { durum?: string } | undefined)?.durum ?? asama.get(d.kimlik) ?? d.asama ?? 'Açık'; return { anahtar: d.kimlik, dosyaNo: d.dosya_no, yat: d.yat, ust: d.hasar_no ? `Hasar No: ${d.hasar_no}` : null, durum, renk: durumRenk(durum), cumle: durumCumlesi(durum), ac: s ? () => setAyr((x) => ({ id: d.kimlik, n: x.n + 1 })) : undefined }; });
  return <DisAnaKabi ad={v.adEksik ? 'Sayın Sigorta Eksperi' : adSoyad}>
    {v.adEksik && <div className="ozet"><label htmlFor="ek-adim">Adınız Soyadınız</label><input id="ek-adim" value={adim} onChange={(e) => setAdim(e.target.value)} /><Aciklama>Yazışmalarda ve belgelerde adınızla hitap edilmesi için bir kez yazınız.</Aciklama><button className="btn2 kucuk birincil" disabled={adim.trim().length < 3} onClick={() => is(istek('/eksper/ad', { ad: adim.trim() }).then(() => { window.location.reload(); }), 'Adınız kaydedildi.')}>Kaydet</button></div>}{/* EKS-A */}
    <SonucSatiri m={m} />
    <SiradakiIsiniz isler={isler} bos="Şu an sizden beklenen bir işlem bulunmuyor. İncelemenizi bekleyen bir teklif, parça incelemesi veya davet geldiğinde burada görünür ve size bildirim gönderilir. Teşekkür ederiz."
      ek={<>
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
      </>} />
    <DosyaListesi id="ek-dosyalar" satirlar={satirlar} bos="Görevli olduğunuz bir dosya bulunmuyor. Dosya Sorumlusu sizi bir dosyaya eksper olarak eklediğinde dosya burada listelenir ve size bildirim gönderilir." />
    <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Bir dosyayla ilgili bilgi için dosyayı Aç ile açabilirsiniz." />
  </DisAnaKabi>;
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

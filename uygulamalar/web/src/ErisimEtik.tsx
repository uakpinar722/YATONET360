import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { STablo, durumRenk } from './SiraliTablo';
import { Bos } from './Bos';
import { belgeYukle } from './Kalite';
import { tarih, tarihSaat, damga } from './bicim';
import { useContext, useEffect, useState, Fragment } from 'react';
import { OturumBaglami } from './SiradakiAdim';
import { istek } from './api';
import { Bolum, SoruIpucu, Talimat } from './BolumAciklama';
import { dugmeRenk } from './dugmeRenk';

type K = { kimlik: string; ad_soyad: string; son_giris_zamani: string | null; rol_adi: string; kademe: string; ayricalikli_rol: boolean; karar: string | null; onceki: string | null; oneri?: string | null; izinler?: string | null };
type I = { kimlik: string; donem: string; kapsam: string; paket?: boolean; kalemler: K[] };
/** YG-1045, YG-1047: erişim incelemesi; rol, görev, son giriş ve önceki karar görünür. */
export function ErisimInceleme() {
  const [l, setL] = useState<I[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<I[]>('/erisim-inceleme').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length) return null;
  const is = (id: string, karar: string) => void istek(`/erisim-inceleme/kalem/${id}`, { karar, gerekce: g[id] || undefined, yeniBitis: g[`b${id}`] || undefined }).then(() => { setM(l.find((x) => x.kalemler.some((k) => k.kimlik === id))?.paket ? 'Öneri kaydedildi.' : 'Karar kaydedildi.'); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Erişim İncelemesi" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <details key={x.kimlik}><summary>{x.donem} · {x.kapsam} · {x.kalemler.filter((k) => !k.karar && !k.oneri).length} bekleyen</summary>{x.paket && <div className="not">Üç aylık paket: her kalem için öneri yazınız; öneriler Ticari İşler Direktörü onayıyla uygulanır. <OnayaGonder rol="Ticari İşler Direktörü" className="btn kucuk" disabled={x.kalemler.some((k) => !k.karar && !k.oneri)} onClick={() => void istek(`/erisim-inceleme/${x.kimlik}/onaya-gonder`, {}).then(() => { setM('Paket Ticari İşler Direktörü onayına gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div>}{x.kalemler.map((k) => <div className="soru" key={k.kimlik}><span>{k.ad_soyad} · {k.rol_adi} ({k.kademe}){k.ayricalikli_rol ? ' · Ayrıcalıklı' : ''} · Son Giriş: {k.son_giris_zamani ? tarih(k.son_giris_zamani) : 'Yok'}{k.onceki ? ` · Önceki: ${k.onceki}` : ''}{k.izinler ? ` · İzinler: ${k.izinler}` : ''}{k.oneri ? ` · Öneri: ${k.oneri}` : ''}{k.karar ? ` · ${k.karar}` : ''}</span>{!k.karar && <div className="tam"><label htmlFor={`ei-${k.kimlik}`}>Gerekçe</label><input id={`ei-${k.kimlik}`} value={g[k.kimlik] ?? ''} onChange={(e) => setG({ ...g, [k.kimlik]: e.target.value })} /><label htmlFor={`eb-${k.kimlik}`}>Yeni Bitiş</label><input id={`eb-${k.kimlik}`} type="date" value={g[`b${k.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`b${k.kimlik}`]: e.target.value })} />{['Koru', 'Daralt', 'Süre Uzat', 'Askıya Al', 'Kapat'].map((d) => <button key={d} className={`btn2 kucuk ${dugmeRenk(String(d))}`} onClick={() => is(k.kimlik, d)}>{d}</button>)}</div>}</div>)}</details>)}</>;
}

type Env = { roller: { rol_adi: string; ayricalikli_rol: boolean; kisi: number; izin: number }[]; gruplar: { grup: string; aktif: number; diger: number }[]; apiAnahtarlari: { ad: string; hizmet_hesabi: string; onek: string; son_gecerlilik: string; durum: string; son_kullanim: string | null }[];
  saglayicilar: { ad: string; tanimli: boolean }[]; veritabaniHesaplari: { hesap: string; ustyetkili: boolean; roleolusturur?: boolean; uyelikler: string; gecerlilik: string | null }[]; acilErisimler: { kapsam: string; durum: string; olusturma_zamani: string; kullanan: string }[]; bekleyen: string | null };
/** YG-1044: ortak erişim envanteri; uygulama rolleri, gruplar, API anahtarları, veritabanı hesapları, dış portal ve acil erişimler. */
export function ErisimEnvanteri() {
  const [v, setV] = useState<Env | null>(null); const [n, setN] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<Env>('/erisim-inceleme/envanter').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <details><summary>Erişim Envanteri{v.bekleyen ? ` · ${v.bekleyen} incelemesi bekliyor` : ''}</summary><Talimat b="Erişim Envanteri" />{m && <div className="not" role="status">{m}</div>}
    <Bolum b="Uygulama Rolleri" />{v.roller.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Rol</th><th className="sut-dar">Ayrıcalıklı</th><th className="tutar">Kişi</th><th className="tutar">İzin</th></tr></thead>
      <tbody>{v.roller.map((x) => <tr key={x.rol_adi}><td data-ad="Rol"><b>{x.rol_adi}</b></td><td data-ad="Ayrıcalıklı" className="sut-dar">{x.ayricalikli_rol ? <em className="rozet sari">Ayrıcalıklı</em> : '—'}</td><td data-ad="Kişi" className="tutar">{x.kisi}</td><td data-ad="İzin" className="tutar">{x.izin}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Kullanıcı Grupları" />{v.gruplar.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Grup</th><th className="tutar">Aktif</th><th className="tutar">Pasif</th></tr></thead>
      <tbody>{v.gruplar.map((x) => <tr key={x.grup}><td data-ad="Grup"><b>{x.grup}</b></td><td data-ad="Aktif" className="tutar">{x.aktif}</td><td data-ad="Pasif" className="tutar">{x.diger}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Entegrasyon Anahtarları" />{v.apiAnahtarlari.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad</th><th>Hizmet Hesabı</th><th className="sut-dar">Önek</th><th className="sut-dar">Durum</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Son Kullanım</th></tr></thead>
      <tbody>{v.apiAnahtarlari.map((x) => <tr key={x.onek}><td data-ad="Ad"><b>{x.ad}</b></td><td data-ad="Hizmet Hesabı">{x.hizmet_hesabi}</td><td data-ad="Önek" className="sut-dar">{x.onek}…</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Bitiş" className="sut-dar">{tarih(x.son_gecerlilik)}</td><td data-ad="Son Kullanım" className="sut-dar">{x.son_kullanim ? tarih(x.son_kullanim) : '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Entegrasyon anahtarı bulunmamaktadır." adim="Entegrasyon anahtarı üretildiğinde burada listelenir." />}
    {v.saglayicilar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sağlayıcı</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{v.saglayicilar.map((x) => <tr key={x.ad}><td data-ad="Sağlayıcı"><b>{x.ad}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.tanimli ? 'yesil' : 'kirmizi'}`}>{x.tanimli ? 'Tanımlı' : 'Tanımsız'}</em></td></tr>)}</tbody></STablo></div>}
    <Bolum b="Veritabanı Hesapları" />{v.veritabaniHesaplari.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Hesap</th><th className="sut-dar">Yetki</th><th>Üyelikler</th><th className="sut-dar">Geçerlilik</th></tr></thead>
      <tbody>{v.veritabaniHesaplari.map((x) => <tr key={x.hesap}><td data-ad="Hesap"><b>{x.hesap}</b></td><td data-ad="Yetki" className="sut-dar">{x.ustyetkili ? <em className="rozet kirmizi">Üst Yetkili</em> : '—'}</td><td data-ad="Üyelikler">{x.uyelikler || '—'}</td><td data-ad="Geçerlilik" className="sut-dar">{x.gecerlilik ? tarih(x.gecerlilik) : '—'}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Acil Erişimler (Son 90 Gün)" />{v.acilErisimler.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th>Kullanan</th><th>Kapsam</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{v.acilErisimler.map((x, i) => <tr key={i}><td data-ad="Tarih" className="sut-dar">{tarih(x.olusturma_zamani)}</td><td data-ad="Kullanan"><b>{x.kullanan}</b></td><td data-ad="Kapsam">{x.kapsam}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div> : <Bos m="Acil erişim bulunmamaktadır." adim="Kır-cam erişimi açıldığında burada görünür." />}
    {v.bekleyen && <><label htmlFor="env-n">İnceleme Notu</label><input id="env-n" value={n} onChange={(e) => setN(e.target.value)} /><button className="btn2 kucuk evet" onClick={() => void istek('/erisim-inceleme/envanter/incelendi', { donem: v.bekleyen, not: n }).then(() => { setM('Envanter incelemesi kaydedildi.'); setN(''); return yk(); }).catch((e) => setM(e.message))}>İncelendi</button></>}
  </details>;
}

const KAT = ['Etik Bildirim', 'Yönlendirme Komisyonu', 'Suistimal Şüphesi', 'Sosyal Medya', 'Doğrudan Müşteri Talebi'];
type E = { kimlik: string; bildirim_no: string; kategori: string; aciklama: string; durum: string };
/** YG-585, YG-587, YG-1068. */
export function EtikBildirim() {
  const [f, setF] = useState({ kategori: KAT[0]!, aciklama: '' }); const [l, setL] = useState<E[] | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  // EKSD-43 (CEO 22.12.2026): bildirim listesi yalnız karar makamı rollerinde (sunucu: Genel Müdür Yardımcısı, Müşteri ve Paydaş Gelişim Uzmanı) okunur; diğer rolde deneme isteği atılmaz.
  const c = useContext(OturumBaglami); const makam = !c || c.roller.some((r) => r === 'Genel Müdür Yardımcısı' || r === 'Müşteri ve Paydaş Gelişim Uzmanı');
  const yk = async () => { if (!makam) { setL(null); return; } await istek<E[]>('/etik-bildirim').then(setL).catch(() => setL(null)); };
  useEffect(() => { void yk(); }, [makam]);
  const karar = (x: E, yatSahibi?: string) => void istek(`/etik-bildirim/${x.kimlik}/karar`, { sonuc: g[x.kimlik], yatSahibi }).then(() => { setM('Karar kaydedildi.'); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>Bildirimler</summary><Talimat b="Bildirimler" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="eb-k">Kategori</label><select id="eb-k" value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value })}>{KAT.map((x) => <option key={x}>{x}</option>)}</select><label htmlFor="eb-a">Açıklama</label><input required id="eb-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} /><button className="btn2 kucuk ertele" disabled={!f.aciklama.trim()} onClick={() => void istek('/etik-bildirim', f).then(() => { setM('Bildiriminiz iletildi.'); setF({ ...f, aciklama: '' }); return yk(); }).catch((e) => setM(e.message))}>Bildir</button>
    {!!l?.some((x) => x.durum === 'Açık') && <div className="tablo"><STablo className="kartli"><thead><tr><th>Bildirim No</th><th className="sut-dar">Kategori</th><th>Açıklama</th><th>İşlem</th></tr></thead>
    <tbody>{l.filter((x) => x.durum === 'Açık').map((x) => <tr key={x.kimlik}><td data-ad="Bildirim No"><b>{x.bildirim_no}</b></td><td data-ad="Kategori" className="sut-dar"><em className="rozet lac">{x.kategori}</em></td><td data-ad="Açıklama">{x.aciklama}</td><td data-ad="İşlem"><div className="tam"><label htmlFor={`es-${x.kimlik}`}>Sonuç</label><input id={`es-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />{['Etik Bildirim', 'Yönlendirme Komisyonu'].includes(x.kategori) ? <><button className="btn2 kucuk birincil" onClick={() => karar(x, 'Bildirilsin')}>Yat Sahibine Bildirilsin</button><button className="btn2 kucuk hayir" onClick={() => karar(x, 'Bildirilmesin')}>Bildirilmesin</button></> : <button className="btn2 kucuk" onClick={() => karar(x)}>Kapat</button>}</div></td></tr>)}</tbody></STablo></div>}</details>;
}

type D = { kimlik: string; denetim_no: string; surec: string; durum: string; vekaleten: boolean; kalite_sureci?: boolean; denetci_ref: string; erisim_bitis: string | null; erisim_amaci: string | null; bulgular: { sinif: string; tanim: string }[] | null };
/** YG-1673–1675, YG-1681: iç denetim; rapor yalnız Müdür ve CEO'ya gider. */
export function IcDenetim() {
  const [v, setV] = useState<{ acabilir: boolean; atayabilir?: boolean; kaliteAtayabilir?: boolean; kaliteVekili?: boolean; denetciler?: { kimlik: string; ad_soyad: string }[]; kaliteAdaylari?: { kimlik: string; ad_soyad: string }[]; ben?: string; denetimler: D[] } | null>(null); const [f, setF] = useState({ surec: '', kapsam: '', cikarYok: false, sonOnIkiAyGorevYok: false, kaliteSureci: false }); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/ic-denetim').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>İç Denetim</summary><Talimat b="İç Denetim" />{m && <div className="not" role="status">{m}</div>}
    {v.denetimler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Denetim No</th><th>Süreç</th><th className="sut-dar">Durum</th><th className="sut-dar">Vekâlet</th><th>Bulgular</th><th>İşlem</th></tr></thead>
    <tbody>{v.denetimler.map((d) => <tr key={d.kimlik}><td data-ad="Denetim No"><b>{d.denetim_no}</b></td><td data-ad="Süreç">{d.surec}{d.kalite_sureci && <> <em className="rozet lac">Kalite Süreci</em></>}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(d.durum)}`}>{d.durum}</em>{onaydaMi(d.durum) && <OnayBekleyen kimlik={d.kimlik} />}</td><td data-ad="Vekâlet" className="sut-dar">{d.vekaleten ? <em className="rozet sari">Vekâleten Yürütüldü</em> : '—'}</td><td data-ad="Bulgular">{(d.bulgular ?? []).length ? (d.bulgular ?? []).map((b) => `${b.sinif}: ${b.tanim}`).join(' · ') : '—'}</td><td data-ad="İşlem">{d.durum === 'Açık' && <DenetciAtama d={d} v={v} />}{d.durum === 'Açık' && <div className="tam"><label htmlFor={`id-s-${d.kimlik}`}>Bulgu Sınıfı</label><select id={`id-s-${d.kimlik}`} value={g[`s${d.kimlik}`] ?? 'Gözlem'} onChange={(e) => setG({ ...g, [`s${d.kimlik}`]: e.target.value })}><option>Gözlem</option><option>Minör</option><option>Majör</option><option>Kritik</option></select><label htmlFor={`id-t-${d.kimlik}`}>Bulgu</label><input id={`id-t-${d.kimlik}`} value={g[`t${d.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${d.kimlik}`]: e.target.value })} />{(['Koşul', 'Ölçüt', 'Neden', 'Etki'] as const).map((a) => <span key={a}><label htmlFor={`id-${a}-${d.kimlik}`}>{a}</label><input id={`id-${a}-${d.kimlik}`} value={g[`${a}${d.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`${a}${d.kimlik}`]: e.target.value })} /></span>)}
        <label htmlFor={`id-h-${d.kimlik}`}>Kapanış Hedef Tarihi</label><input id={`id-h-${d.kimlik}`} type="date" value={g[`h${d.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`h${d.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" onClick={() => is(istek(`/ic-denetim/${d.kimlik}/bulgu`, { sinif: g[`s${d.kimlik}`] ?? 'Gözlem', tanim: g[`t${d.kimlik}`], kosul: g[`Koşul${d.kimlik}`], olcut: g[`Ölçüt${d.kimlik}`], neden: g[`Neden${d.kimlik}`], etki: g[`Etki${d.kimlik}`], hedefTarih: g[`h${d.kimlik}`] || undefined }), 'Bulgu eklendi.')}>Bulgu Ekle</button><label htmlFor={`id-o-${d.kimlik}`}>Rapor Özeti</label><input id={`id-o-${d.kimlik}`} value={g[`o${d.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`o${d.kimlik}`]: e.target.value })} /><button className="btn2 kucuk birincil" onClick={() => is(istek(`/ic-denetim/${d.kimlik}/rapor`, { ozet: g[`o${d.kimlik}`] }), 'Rapor gönderildi.')}>Raporu Gönder</button></div>}</td></tr>)}</tbody></STablo></div>}
    {v.acabilir && <><label htmlFor="id-su">Süreç</label><input id="id-su" value={f.surec} onChange={(e) => setF({ ...f, surec: e.target.value })} /><label htmlFor="id-ka">Kapsam</label><input id="id-ka" value={f.kapsam} onChange={(e) => setF({ ...f, kapsam: e.target.value })} /><label><input type="checkbox" checked={f.cikarYok} onChange={(e) => setF({ ...f, cikarYok: e.target.checked })} /> Çıkar çatışmam yoktur</label><label><input type="checkbox" checked={f.sonOnIkiAyGorevYok} onChange={(e) => setF({ ...f, sonOnIkiAyGorevYok: e.target.checked })} /> Son 12 ayda bu süreçte görev almadım</label><label><input type="checkbox" checked={f.kaliteSureci} onChange={(e) => setF({ ...f, kaliteSureci: e.target.checked })} /> Kalite süreci</label><SoruIpucu metin="Denetlenen süreç bir kalite süreciyse işaretleyiniz. Risk Uzmanına vekâlet eden Kalite Uzmanı işaretli kayıtta işlem yapamaz, bu kaydı CEO'nun görevlendirdiği kişi yürütür." /><button className="btn2 kucuk birincil" onClick={() => is(istek('/ic-denetim', f), 'Denetim açıldı.')}>Denetim Aç</button></>}</details>;
}

/** YG-1679: denetçi ataması (Risk Uzmanı) ve atanmış denetçinin süre/amaçla sınırlı salt okunur iz erişimi. */
function DenetciAtama({ d, v }: { d: D; v: { atayabilir?: boolean; kaliteAtayabilir?: boolean; denetciler?: { kimlik: string; ad_soyad: string }[]; kaliteAdaylari?: { kimlik: string; ad_soyad: string }[]; ben?: string } }) {
  // VKL-K1: kalite süreci kaydında CEO görevlendireceği kişiyi iç personelden seçer (Hukuk, Risk ve Uyum Direktörü ve Kalite Uzmanı hariç).
  const ceo = Boolean(d.kalite_sureci && v.kaliteAtayabilir); const adaylar = ceo ? v.kaliteAdaylari ?? [] : v.denetciler ?? [];
  const [f, setF] = useState({ denetci: '', bitis: '', amac: '' }); const [m, setM] = useState(''); const [iz, setIz] = useState<{ olay_zamani: string; eylem: string; sonuc: string; aktor: string | null }[] | null>(null);
  return <div className="tam">{d.erisim_bitis && <div className="not">Erişim bitişi: {d.erisim_bitis.split('-').reverse().join('.')}{d.erisim_amaci ? ` · Amaç: ${d.erisim_amaci}` : ''}</div>}{m && <div className="not" role="status">{m}</div>}
    {(v.atayabilir || ceo) && <><label htmlFor={`da-d-${d.kimlik}`}>{ceo ? <>Görevlendirilecek Kişi</> : <>Denetçi</>}</label><select required id={`da-d-${d.kimlik}`} value={f.denetci} onChange={(e) => setF({ ...f, denetci: e.target.value })}><option value="">Seçiniz</option>{adaylar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select>
      <label htmlFor={`da-b-${d.kimlik}`}>Erişim Bitişi</label><input required id={`da-b-${d.kimlik}`} type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} />
      <label htmlFor={`da-a-${d.kimlik}`}>Denetim Amacı</label><input required id={`da-a-${d.kimlik}`} value={f.amac} onChange={(e) => setF({ ...f, amac: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!f.denetci || !f.bitis || !f.amac.trim()} onClick={() => void istek(`/ic-denetim/${d.kimlik}/ata`, f).then(() => setM('Denetçi atandı; erişim açıldı.')).catch((e) => setM(e.message))}>Denetçi Ata</button></>}
    {d.denetci_ref === v.ben && <button className="btn2 kucuk" onClick={() => void istek<NonNullable<typeof iz>>(`/ic-denetim/${d.kimlik}/izler`).then(setIz).catch((e) => setM(e.message))}>İşlem İzlerini Gör</button>}
    {d.denetci_ref === v.ben && <DenetimKanit id={d.kimlik} />}
    {iz && <div className="ozet">{iz.length === 0 ? <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: İç denetim örneklemi atandığında burada görünür.</div></div> : iz.map((x, n) => <div key={n}>{damga(x.olay_zamani)} · {x.eylem} · {x.sonuc}{x.aktor ? ` · ${x.aktor}` : ''}</div>)}</div>}</div>;
}

/** YG-1642, YG-1646: değişiklik bileti (DGS) açma, izleme ve öncesi/sonrası kanıtıyla kapatma. */
export function DegisiklikBiletleri() {
  type B = { kimlik: string; bilet_no: string; konu: string; gerekce: string; durum: string; kisisel_veri: boolean; zaman: string; benim: boolean };
  const [l, setL] = useState<B[] | null>(null); const [f, setF] = useState<Record<string, string>>({}); const [kv, setKv] = useState(false); const [m, setM] = useState('');
  const [kn, setKn] = useState<Record<string, { oncesi?: File; sonrasi?: File }>>({}); const [acik, setAcik] = useState(''); // CEO 16.12.2026: kanıt formu satırın altında açılır
  const yk = () => istek<B[]>('/degisiklik-biletleri').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const ALAN: [string, string][] = [['konu', 'Konu (Sorun)'], ['gerekce', 'Gerekçe'], ['mevcut', 'Mevcut Davranış'], ['beklenen', 'Beklenen Sonuç'], ['talepSahibi', 'Talep Sahibi'], ['etkilenen', 'Etkilenen Kullanıcılar'], ['kabulOlcutu', 'Kabul Ölçütü']];
  const kapat = async (x: B) => { const k = kn[x.kimlik]; if (!k?.oncesi || !k.sonrasi) return; try { const oncesi = await belgeYukle(k.oncesi, 'Değişiklik Bileti', x.kimlik); const sonrasi = await belgeYukle(k.sonrasi, 'Değişiklik Bileti', x.kimlik); await istek(`/degisiklik-bileti/${x.kimlik}/kapat`, { oncesi, sonrasi }); setM(`${x.bilet_no} kapatıldı.`); await yk(); } catch (e) { setM((e as Error).message); } };
  return <details><summary><span className="oz-bas">Değişiklik Biletleri</span><span className="oz-ek">{l.filter((x) => x.durum !== 'Kapalı').length} açık</span></summary><Talimat b="Değişiklik Biletleri" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Bilet No</th><th>Konu</th><th className="sut-dar">Durum</th><th className="sut-dar">Kişisel Veri</th><th>İşlem</th></tr></thead>
    <tbody>{l.map((x) => <Fragment key={x.kimlik}><tr><td data-ad="Bilet No" className="sut-dar nowrap"><b>{x.bilet_no}</b></td><td data-ad="Konu">{x.konu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum === 'Onayda' ? 'Ticari İşler Direktörü Kontrolünde' : x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Kişisel Veri" className="sut-dar">{x.kisisel_veri ? <em className="rozet sari">Kişisel Veri</em> : '—'}</td>
      <td data-ad="İşlem" className="sut-dar">{x.benim && x.durum === 'Onaylandı' && <button type="button" className="btn2 kucuk evet" aria-expanded={acik === x.kimlik} onClick={() => setAcik(acik === x.kimlik ? '' : x.kimlik)}>Kanıt Yükleyip Kapat</button>}</td></tr>
      {acik === x.kimlik && <tr className="satir-form-satiri"><td colSpan={5}><div className="satir-acilir"><div className="yan"><span><label htmlFor={`dg-o-${x.kimlik}`}>Değişiklik Öncesi Ekran veya Kayıt</label><input required id={`dg-o-${x.kimlik}`} type="file" onChange={(e) => setKn({ ...kn, [x.kimlik]: { ...kn[x.kimlik], oncesi: e.target.files?.[0] } })} /></span>
        <span><label htmlFor={`dg-s-${x.kimlik}`}>Değişiklik Sonrası Ekran veya Kayıt</label><input required id={`dg-s-${x.kimlik}`} type="file" onChange={(e) => setKn({ ...kn, [x.kimlik]: { ...kn[x.kimlik], sonrasi: e.target.files?.[0] } })} /></span></div>
        <div className="dugmeler"><button type="button" className="btn2 kucuk evet" disabled={!kn[x.kimlik]?.oncesi || !kn[x.kimlik]?.sonrasi} onClick={() => void kapat(x)}>Bileti Kapat</button><button type="button" className="btn2 kucuk" onClick={() => setAcik('')}>Vazgeç</button></div></div></td></tr>}</Fragment>)}</tbody></STablo></div>}
    <Bolum b="Yeni Değişiklik Bileti" />
    {ALAN.map(([k, et]) => <span key={k}><label htmlFor={`dg-${k}`}>{et}</label><input id={`dg-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></span>)}
    <label><input type="checkbox" checked={kv} onChange={(e) => setKv(e.target.checked)} /> Kişisel veriye dokunuyor</label>
    {kv && <span><label htmlFor="dg-vs">Veri Sahibi Rol</label><input id="dg-vs" value={f.veriSahibiRol ?? ''} onChange={(e) => setF({ ...f, veriSahibiRol: e.target.value })} /></span>}
    <OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" disabled={ALAN.some(([k]) => !(f[k] ?? '').trim()) || (kv && !(f.veriSahibiRol ?? '').trim())} onClick={() => void istek<{ biletNo: string }>('/degisiklik-bileti', { ...f, kisiselVeri: kv }).then((r) => { setM(`${r.biletNo} Ticari İşler Direktörü onayına gönderildi.`); setF({}); setKv(false); return yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></details>;
}

/** YG-1652: Sistem Öz Denetimi; çalışmalar, senaryo sonuçları ve bulgular. Sürüm öncesi ve kural değişikliği sonrası çalışma elle başlatılır. */
export function OzDenetim() {
  type S = { senaryo_kodu: string; surec: string; ad: string; senaryo_turu: string; beklenen: string; gerceklesen: string; basarili: boolean; bulgu_no: string | null };
  type C = { kimlik: string; calisma_no: string; tur: string; sonuc: string; aciklama: string | null; baslangic: string; surum: string | null; sonuclar: S[] };
  const [v, setV] = useState<{ calismalar: C[]; setler: { kimlik: string; surum: string; ortam: string }[]; havuz: number; sabit: string[] } | null>(null);
  const [tur, setTur] = useState(''); const [ys, setYs] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/oz-denetim').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const zaman = (z: string) => tarihSaat(z);
  return <details><summary><span className="oz-bas">Sistem Öz Denetimi</span><span className="oz-ek">Havuz {v.havuz} senaryo{v.sabit.length ? ` · Sabit set ${v.sabit.length}` : ''}</span></summary><Talimat b="Sistem Öz Denetimi" />{m && <div className="not" role="status">{m}</div>}
    {v.calismalar.length === 0 && <div className="not">Öz denetim çalışması bulunmamaktadır.<div className="ilk-adim">İlk adım: Öz denetimi Öz Denetimi Başlat ile başlatınız.</div></div>}
    {v.calismalar.map((c) => <div className="ozet" key={c.kimlik}><div><b>{c.calisma_no}</b> · {c.tur}{c.surum ? ` · ${c.surum}` : ''} · {zaman(c.baslangic)} · <span className={c.sonuc === 'Başarılı' ? 'rozet yesil' : c.sonuc === 'Sürüyor' ? 'rozet gri' : 'rozet kirmizi'}>{c.sonuc}</span>{c.aciklama ? ` · ${c.aciklama}` : ''}</div>
      {c.sonuclar.map((s) => <div key={s.senaryo_kodu} className="not">{s.basarili ? '✓' : '✗'} {s.senaryo_kodu} · {s.surec} · {s.ad} · Beklenen: {s.beklenen} · Gerçekleşen: {s.gerceklesen}{s.bulgu_no ? ` · Bulgu: ${s.bulgu_no}` : ''}</div>)}</div>)}
    <Bolum b="Öz Denetim Başlat" />
    <label htmlFor="od-t">Çalışma Türü</label><select required id="od-t" value={tur} onChange={(e) => setTur(e.target.value)}><option value="">Seçiniz</option><option>Sürüm Öncesi</option><option>Kural Değişikliği</option></select>
    {tur === 'Sürüm Öncesi' && <><label htmlFor="od-y">Yayın Seti</label><select required id="od-y" value={ys} onChange={(e) => setYs(e.target.value)}><option value="">Seçiniz</option>{v.setler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.surum} · {x.ortam}</option>)}</select></>}
    <button className="btn2 kucuk" disabled={!tur || (tur === 'Sürüm Öncesi' && !ys)} onClick={() => void istek<{ calismaNo: string }>('/oz-denetim', { tur, yayin: ys || undefined }).then((r) => { setM(`${r.calismaNo} başlatıldı; sonuç birkaç dakika içinde listelenir.`); return yk(); }).catch((e) => setM(e.message))}>Öz Denetimi Başlat</button></details>;
}

/** YG-1055: Erişim Kapatma; ayrılan personelin hesap, oturum, rol, cihaz ve sistem dışı erişim kapanışı. */
export function ErisimKapatma() {
  const [l, setL] = useState<{ kimlik: string; ad_soyad: string; son_is_gunu: string; ayrilis_durumu: string; hesap_durumu: string; acik_oturum: number; aktif_rol: number; aktif_cihaz: number; sistem_disi: string | null }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/erisim-kapatma').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  const tamam = (x: (typeof l)[number]) => x.hesap_durumu === 'Kapalı' && x.acik_oturum === 0 && x.aktif_cihaz === 0 && x.sistem_disi === 'Tamamlandı';
  return <details><summary>Erişim Kapatma{l.some((x) => !tamam(x)) ? ` · ${l.filter((x) => !tamam(x)).length} bekleyen` : ''}</summary><Talimat b="Erişim Kapatma" />
    {l.length === 0 ? <Bos m="Son 90 günde ayrılan personel bulunmamaktadır." adim="Personel ayrıldığında erişim kapatma kontrolü burada görünür." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Personel</th><th>Son İş Günü</th><th>Hesap</th><th>Açık Oturum</th><th>Aktif Rol</th><th>Mobil Cihaz</th><th>Sistem Dışı Erişim</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Personel">{x.ad_soyad}{tamam(x) ? ' ✓' : ''}</td><td data-ad="Son İş Günü">{x.son_is_gunu.split('-').reverse().join('.')}</td><td data-ad="Hesap">{x.hesap_durumu}</td><td data-ad="Açık Oturum">{x.acik_oturum}</td><td data-ad="Aktif Rol">{x.aktif_rol}</td><td data-ad="Mobil Cihaz">{x.aktif_cihaz}</td><td data-ad="Sistem Dışı Erişim">{x.sistem_disi === 'Tamamlandı' ? 'Kapatıldı' : x.sistem_disi ? 'Hesap Kapanış Kontrolü bekliyor' : 'Son iş gününde açılır'}</td></tr>)}</tbody></STablo></div>}
  </details>;
}

/** YG-1671 (A47): kanıt toplama (belge, kayıt, gözlem, ölçüm, yetkili görüşme) ve kanıt talebi. */
function DenetimKanit({ id }: { id: string }) {
  const [v, setV] = useState<{ kanitlar: { tur: string; aciklama: string }[]; talepler: { kimlik: string; konu: string; son_tarih: string; yanit: string | null; istenen: string }[] } | null>(null); const [f, setF] = useState<Record<string, string>>({ tur: 'Belge' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/ic-denetim/${id}/kanitlar`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [id]);
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); setF({ tur: 'Belge' }); return yk(); }).catch((e) => setM(e.message));
  return <div className="tam">{m && <div className="not" role="status">{m}</div>}
    {v?.kanitlar.map((k, n) => <div key={n} className="not">Kanıt · {k.tur}: {k.aciklama}</div>)}
    {v?.talepler.map((k) => <div key={k.kimlik} className="not">Kanıt Talebi · {k.istenen} · {k.konu} · Son Tarih: {k.son_tarih.split('-').reverse().join('.')}{k.yanit ? ` · Yanıt: ${k.yanit}` : ' · Bekleniyor'}</div>)}
    <label htmlFor={`dk-t-${id}`}>Kanıt Türü</label><select id={`dk-t-${id}`} value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Belge', 'Kayıt', 'Gözlem', 'Ölçüm', 'Yetkili Görüşme'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor={`dk-a-${id}`}>Kanıt Açıklaması</label><input required id={`dk-a-${id}`} value={f.aciklama ?? ''} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <button className="btn2 kucuk birincil" disabled={!f.aciklama?.trim()} onClick={() => is(istek(`/ic-denetim/${id}/kanit`, { tur: f.tur, aciklama: f.aciklama }), 'Kanıt kaydedildi.')}>Kanıtı Kaydet</button>
    <label htmlFor={`dk-e-${id}`}>Kanıt İstenecek Personel (Kurumsal E-posta)</label><input required id={`dk-e-${id}`} value={f.eposta ?? ''} onChange={(e) => setF({ ...f, eposta: e.target.value })} />
    <label htmlFor={`dk-k-${id}`}>Talep Konusu</label><input required id={`dk-k-${id}`} value={f.konu ?? ''} onChange={(e) => setF({ ...f, konu: e.target.value })} />
    <label htmlFor={`dk-s-${id}`}>Yanıt Son Tarihi</label><input required id={`dk-s-${id}`} type="date" value={f.son ?? ''} onChange={(e) => setF({ ...f, son: e.target.value })} />
    <button className="btn2 kucuk birincil" disabled={!f.eposta?.trim() || !f.konu?.trim() || !f.son} onClick={() => is(istek(`/ic-denetim/${id}/kanit-talebi`, { eposta: f.eposta, konu: f.konu, sonTarih: f.son }), 'Kanıt talebi gönderildi.')}>Kanıt İste</button></div>;
}

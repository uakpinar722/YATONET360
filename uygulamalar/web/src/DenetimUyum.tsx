import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama, ay } from './Aciklama';
import { Bos } from './Bos';
import { useContext, useEffect, useState } from 'react';
import { OturumBaglami } from './SiradakiAdim';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { dugmeRenk } from './dugmeRenk';

type Ek = { planlar: { kimlik: string; yil: number; surecler: string[]; aciklama: string | null; durum: string }[]; planHazirlar: boolean; raporlar: boolean; bulgular: { kimlik: string; denetim_no: string; sinif: string; tanim: string; durum: string; takip_sonucu: string | null; takip_notu: string | null }[]; ozet: { sinif: string; acik: number; kapandi: number }[] };
/** YG-1676, YG-1680: yıllık plan ve bulgu takibi. */
export function DenetimPlani() {
  const [v, setV] = useState<Ek | null>(null); const [f, setF] = useState({ yil: String(new Date().getFullYear() + 1), surecler: '', aciklama: '' }); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<Ek>('/ic-denetim/ek').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>İç Denetim Planı ve Bulgu Takibi</summary><Talimat b="İç Denetim Planı ve Bulgu Takibi" />{m && <div className="not" role="status">{m}</div>}
    {v.planlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Yıl</th><th className="sut-dar">Durum</th><th>Süreçler</th></tr></thead>
    <tbody>{v.planlar.map((p) => <tr key={p.kimlik}><td data-ad="Yıl" className="sut-dar"><b>{p.yil}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(p.durum)}`}>{p.durum}</em>{onaydaMi(p.durum) && <OnayBekleyen kimlik={p.kimlik} />}</td><td data-ad="Süreçler">{p.surecler.join(', ')}</td></tr>)}</tbody></STablo></div>}
    {v.planHazirlar && <><label htmlFor="dp-y">Yıl</label><input id="dp-y" inputMode="numeric" value={f.yil} onChange={(e) => setF({ ...f, yil: e.target.value })} /><label htmlFor="dp-s">Denetlenecek Süreçler (Virgülle)</label><input id="dp-s" value={f.surecler} onChange={(e) => setF({ ...f, surecler: e.target.value })} /><label htmlFor="dp-a">Açıklama</label><input id="dp-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <button className="btn2 kucuk evet" onClick={() => is(istek('/ic-denetim/plan', { yil: Number(f.yil), surecler: f.surecler.split(','), aciklama: f.aciklama }), 'Plan CEO onayına gönderildi.')}>Planı Onaya Gönder (CEO)</button></>}
    {v.ozet.length > 0 && <div className="not">{v.ozet.map((x) => `${x.sinif}: ${x.acik} açık / ${x.kapandi} kapalı`).join(' · ')}</div>}
    {v.raporlar && <button className="btn2 kucuk birincil" onClick={() => is(istek('/ic-denetim/bulgu-raporu', {}), 'Kapanış durumu CEO\'ya raporlandı.')}>Kapanış Durumunu CEO'ya Raporla</button>}
    {v.bulgular.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Denetim No</th><th className="sut-dar">Sınıf</th><th>Tanım</th><th className="sut-dar">Durum</th><th>Takip</th><th>İşlem</th></tr></thead>
    <tbody>{v.bulgular.map((x) => <tr key={x.kimlik}><td data-ad="Denetim No"><b>{x.denetim_no}</b></td><td data-ad="Sınıf" className="sut-dar"><em className="rozet lac">{x.sinif}</em></td><td data-ad="Tanım">{x.tanim}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Takip">{x.takip_sonucu || '—'}</td><td data-ad="İşlem">{x.durum === 'Açık' && <div className="tam"><label htmlFor={`bt-${x.kimlik}`}>Takip Notu</label><input id={`bt-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk evet" onClick={() => is(istek(`/ic-denetim/bulgu/${x.kimlik}/takip`, { sonuc: 'Etkin', not: g[x.kimlik] }), 'Bulgu kapandı.')}>Etkin</button><button className="btn2 kucuk hayir" onClick={() => is(istek(`/ic-denetim/bulgu/${x.kimlik}/takip`, { sonuc: 'Etkin Değil', not: g[x.kimlik] }), 'Takip kaydedildi.')}>Etkin Değil</button></div>}</td></tr>)}</tbody></STablo></div>}</details>;
}

type Rg = { taramalar: { kimlik: string; donem: string; sonuc: string | null; aciklama: string | null; mum_listesi: string[] }[]; kurallar: { mum_no: string; mevzuat: string | null; yukumluluk: string }[]; baglar?: { kimlik: string; mum_no: string; bag_turu: string; bag_kodu: string; aciklama: string | null }[]; bagTurleri?: string[] };
/** RG-1 (CEO 25.12.2026): ISO hafta kodunu (2026-W52) tarih aralığına çevirir. */
function haftaAraligi(d: string) {
  const m = /^(\d{4})-W(\d{2})$/.exec(d); if (!m) return d;
  const y = Number(m[1]), w = Number(m[2]); const j4 = new Date(Date.UTC(y, 0, 4)); const pzt = new Date(j4); pzt.setUTCDate(j4.getUTCDate() - ((j4.getUTCDay() + 6) % 7) + (w - 1) * 7);
  const paz = new Date(pzt); paz.setUTCDate(pzt.getUTCDate() + 6);
  const ay = (x: Date) => x.toLocaleDateString('tr-TR', { month: 'long', timeZone: 'UTC' });
  return pzt.getUTCMonth() === paz.getUTCMonth() ? `${pzt.getUTCDate()}–${paz.getUTCDate()} ${ay(paz)} ${paz.getUTCFullYear()}` : `${pzt.getUTCDate()} ${ay(pzt)} – ${paz.getUTCDate()} ${ay(paz)} ${paz.getUTCFullYear()}`;
}

/** YG-807: haftalık Resmî Gazete taraması; değişiklik uyum kuralına işlenir. RG-1 (CEO 25.12.2026): bekleyen haftalar sade kartlarda, sonuçlananlar ayrı tabloda. */
export function ResmiGazete() {
  const [v, setV] = useState<Rg | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [sec, setSec] = useState<string[]>([]); const [m, setM] = useState('');
  const [acik, setAcik] = useState(''); const [ara, setAra] = useState('');
  const yk = () => istek<Rg>('/resmi-gazete').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const kaydet = (id: string, sonuc: string) => void istek(`/resmi-gazete/${id}`, { sonuc, aciklama: g[id], mumlar: sonuc === 'Değişiklik Var' ? sec : [] }).then(() => { setM('Tarama kaydedildi.'); setSec([]); setAcik(''); setAra(''); return yk(); }).catch((e) => setM(e.message));
  const bekleyen = v.taramalar.filter((t) => !t.sonuc); const biten = v.taramalar.filter((t) => t.sonuc);
  const kural = (no: string) => v.kurallar.find((k) => k.mum_no === no);
  const suzulmus = v.kurallar.filter((k) => !ara || `${k.mum_no} ${k.yukumluluk} ${k.mevzuat ?? ''}`.toLocaleLowerCase('tr').includes(ara.toLocaleLowerCase('tr')));
  const eksik = (id: string) => !(g[id] ?? '').trim() || sec.length === 0;
  return <details><summary><span className="oz-bas">Resmî Gazete Taraması</span>{bekleyen.length > 0 && <span className="oz-ek"><em className="rozet sari">{bekleyen.length} Hafta Bekliyor</em></span>}</summary><Talimat b="Resmî Gazete Taraması" />{m && <div className="not" role="status">{m}</div>}
    {bekleyen.length > 0 && <div className="rg-liste">{bekleyen.map((t) => <div key={t.kimlik} className="rg-kart">
      <div className="rg-bas"><div><b>{haftaAraligi(t.donem)}</b><span className="rg-kod">{t.donem}</span></div><em className="rozet sari">Bekliyor</em></div>
      {acik !== t.kimlik ? <>
        <div className="rg-soru">Bu haftanın Resmî Gazetesinde şirketi ilgilendiren bir değişiklik var mı?</div>
        <div className="rg-secim"><button type="button" className="btn2 evet" onClick={() => kaydet(t.kimlik, 'Değişiklik Yok')}>Değişiklik Yok</button><button type="button" className="btn2 ertele" onClick={() => { setAcik(t.kimlik); setSec([]); setAra(''); }}>Değişiklik Var</button></div>
      </> : <div className="rg-form">
        <label htmlFor={`rg-a-${t.kimlik}`}>Değişikliğin Kısa Açıklaması</label><textarea id={`rg-a-${t.kimlik}`} rows={2} value={g[t.kimlik] ?? ''} onChange={(e) => setG({ ...g, [t.kimlik]: e.target.value })} placeholder="Yayımlanan düzenleme ve etkilediği konu" />
        <label htmlFor={`rg-s-${t.kimlik}`}>Etkilenen Uyum Kuralları{sec.length > 0 && <em className="rozet lac rg-sayi">{sec.length} Seçili</em>}</label>
        <input id={`rg-s-${t.kimlik}`} type="search" value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Kural numarası veya konu ile arayınız" />
        <div className="rg-kurallar" role="group" aria-label="Etkilenen Uyum Kuralları">{suzulmus.map((k) => <label key={k.mum_no} className={`rg-kural${sec.includes(k.mum_no) ? ' secili' : ''}`}><input type="checkbox" checked={sec.includes(k.mum_no)} onChange={(e) => setSec(e.target.checked ? [...sec, k.mum_no] : sec.filter((x) => x !== k.mum_no))} /><b>{k.mum_no}</b><span>{k.yukumluluk}</span></label>)}
          {suzulmus.length === 0 && <Bos m="Aramaya uyan kural bulunmamaktadır." adim="Aramayı kısaltınız veya kural numarasıyla arayınız." />}</div>
        <div className="dugmeler orta"><button type="button" className="btn2" onClick={() => setAcik('')}>Vazgeç</button><button type="button" className="btn2 birincil" disabled={eksik(t.kimlik)} onClick={() => kaydet(t.kimlik, 'Değişiklik Var')}>Değişikliği İşle</button></div>
        {eksik(t.kimlik) && <div className="not orta">Açıklamayı yazıp en az bir uyum kuralı seçince Değişikliği İşle düğmesi açılır.</div>}
      </div>}
    </div>)}</div>}
    {bekleyen.length === 0 && <Bos m="Bekleyen tarama bulunmamaktadır." adim="Yeni hafta başladığında tarama kartı burada kendiliğinden açılır." />}
    {biten.length > 0 && <><div className="rg-ara">Sonuçlanan Taramalar</div><div className="tablo"><STablo className="kartli"><thead><tr><th>Hafta</th><th className="sut-dar">Sonuç</th><th>Etkilenen Uyum Kuralları</th><th>Açıklama</th></tr></thead>
      <tbody>{biten.map((t) => <tr key={t.kimlik}><td data-ad="Hafta"><b>{haftaAraligi(t.donem)}</b></td><td data-ad="Sonuç" className="sut-dar"><em className={`rozet ${durumRenk(t.sonuc)}`}>{t.sonuc}</em></td><td data-ad="Etkilenen Uyum Kuralları">{t.mum_listesi.length ? t.mum_listesi.map((no) => <em key={no} className="rozet lac" title={kural(no)?.yukumluluk}>{no}</em>) : '—'}</td><td data-ad="Açıklama">{t.aciklama || '—'}</td></tr>)}</tbody></STablo></div></>}
    <UyumBaglari v={v} yenile={() => void yk()} /></details>;
}

/** YG-807: kuralın bağlı olduğu şablon metni, eğitim, sözleşme türü, belge türü ve iş emri adımı; değişiklikte gözden geçirilecekler buradan çıkar. */
function UyumBaglari({ v, yenile }: { v: Rg; yenile: () => void }) {
  const [f, setF] = useState({ mum: '', tur: '', kod: '' }); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); setF({ ...f, kod: '' }); yenile(); }).catch((e) => setM(e.message));
  return <><Bolum b="Kural Bağları" />{m && <div className="not" role="status">{m}</div>}
    <div className="yan"><label htmlFor="ub-m">Uyum Kuralı</label><select id="ub-m" value={f.mum} onChange={(e) => setF({ ...f, mum: e.target.value })}><option value="">Seçiniz</option>{v.kurallar.map((k) => <option key={k.mum_no} value={k.mum_no}>{k.mum_no} · {k.yukumluluk.slice(0, 60)}</option>)}</select>
    <label htmlFor="ub-t">Bağ Türü</label><select id="ub-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option value="">Seçiniz</option>{(v.bagTurleri ?? []).map((x) => <option key={x}>{x}</option>)}</select></div>
    <label htmlFor="ub-k">{f.tur === 'Şablon Metni' ? 'Şablon Kodu' : f.tur === 'Eğitim' ? 'Eğitim Adı' : 'Ad'}</label><input id="ub-k" value={f.kod} onChange={(e) => setF({ ...f, kod: e.target.value })} />
    <button className="btn2 kucuk birincil" disabled={!f.mum || !f.tur || !f.kod.trim()} onClick={() => is(istek(`/uyum-kurali/${encodeURIComponent(f.mum)}/bag`, { tur: f.tur, kod: f.kod }), 'Bağ eklendi.')}>Bağı Ekle</button>
    {(v.baglar ?? []).filter((x) => !f.mum || x.mum_no === f.mum).length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Uyum Kuralı</th><th className="sut-dar">Bağ Türü</th><th>Bağ Kodu</th><th>İşlem</th></tr></thead>
    <tbody>{(v.baglar ?? []).filter((x) => !f.mum || x.mum_no === f.mum).map((x) => <tr key={x.kimlik}><td data-ad="Uyum Kuralı"><b>{x.mum_no}</b></td><td data-ad="Bağ Türü" className="sut-dar"><em className="rozet lac">{x.bag_turu}</em></td><td data-ad="Bağ Kodu">{x.bag_kodu}</td><td data-ad="İşlem"><div className="tam"><label htmlFor={`ub-g-${x.kimlik}`}>Kaldırma Gerekçesi</label><input id={`ub-g-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk hayir" disabled={!g[x.kimlik]?.trim()} onClick={() => is(istek(`/uyum-kurali-bagi/${x.kimlik}/kaldir`, { gerekce: g[x.kimlik] }), 'Bağ kaldırıldı.')}>Bağı Kaldır</button></div></td></tr>)}</tbody></STablo></div>}</>;
}

type Sm = { kimlik: string; kayit_no: string; kaynak: string; platform: string; ozet: string; olumsuz: boolean; sonuc: string | null; gecikti: boolean; dosya_no?: string | null; sikayet_no?: string | null; yanit_varyant?: string | null; yanit_zamani?: string | null; yanitlar?: boolean };
/** YG-731, YG-1466: yalnız sözcü onaylı FR-KLT-017 şablonuyla yanıtlar ve "Yanıtlandı" işaretler; metin platforma elle yapıştırılır. */
function SozcuYanit({ id, dosyali, bitti }: { id: string; dosyali: boolean; bitti: (t: string) => void }) {
  const [v, setV] = useState(''); const [dil, setDil] = useState('tr'); const [metin, setMetin] = useState(''); const [h, setH] = useState('');
  const getir = (vv: string, dd: string) => { setV(vv); setDil(dd); setMetin(''); setH(''); if (vv) void istek<{ metin: string }>(`/sosyal-medya/${id}/yanit-metni?varyant=${encodeURIComponent(vv)}&dil=${dd}`).then((r) => setMetin(r.metin)).catch((e) => setH(e.message)); };
  return <div className="tam"><label htmlFor={`sy-v-${id}`}>Yanıt Şablonu</label><select id={`sy-v-${id}`} value={v} onChange={(e) => getir(e.target.value, dil)}><option value="">Seçiniz</option><option>Genel</option>{dosyali && <option>Dosyalı</option>}<option>Olumlu</option></select>
    <label htmlFor={`sy-d-${id}`}>Dil</label><select id={`sy-d-${id}`} value={dil} onChange={(e) => getir(v, e.target.value)}><option value="tr">Türkçe</option><option value="en">İngilizce</option></select>
    {h && <div className="hata" role="alert">{h}</div>}{metin && <div className="not">{metin}</div>}
    <button className="btn2 kucuk birincil" disabled={!metin} onClick={() => void istek(`/sosyal-medya/${id}/yanitlandi`, { varyant: v, dil }).then(() => bitti('Yanıtlandı olarak işaretlendi.')).catch((e) => setH(e.message))}>Yanıtlandı Olarak İşaretle</button></div>;
}

/** YG-586: personel bildirir; Müşteri ve Paydaş Gelişim Uzmanı 2 saat içinde değerlendirir. Personel paylaşıma yanıt vermez. */
export function SosyalMedya() {
  const [l, setL] = useState<Sm[] | null>(null); const [f, setF] = useState({ platform: '', baglanti: '', ozet: '' }); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  // EKSD-43 (CEO 22.12.2026): liste yalnız sunucunun açtığı rollerde okunur (sosyal_medya.ts gorur); diğer rolde deneme isteği atılmaz.
  const c = useContext(OturumBaglami); const gorur = !c || c.roller.some((r) => ['Müşteri ve Paydaş Gelişim Uzmanı', 'CEO', 'Strateji ve Paydaş İlişkileri Direktörü'].includes(r));
  const yk = async () => { if (!gorur) { setL(null); return; } await istek<Sm[]>('/sosyal-medya').then(setL).catch(() => setL(null)); };
  useEffect(() => { void yk(); }, [gorur]);
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>Sosyal Medya Bildirimi</summary><Talimat b="Sosyal Medya Bildirimi" />{m && <div className="not" role="status">{m}</div>}
    
    <label htmlFor="sm-p">Platform</label><input required id="sm-p" value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })} /><label htmlFor="sm-b">Paylaşım Bağlantısı</label><input required id="sm-b" value={f.baglanti} onChange={(e) => setF({ ...f, baglanti: e.target.value })} /><label htmlFor="sm-o">Not <span className="istege-bagli">(İsteğe Bağlı)</span></label><input required id="sm-o" value={f.ozet} onChange={(e) => setF({ ...f, ozet: e.target.value })} />
    <button className="btn2 kucuk ertele" disabled={!f.platform.trim() || (!f.ozet.trim() && !f.baglanti.trim())} onClick={() => is(istek('/sosyal-medya', { ...f, tarama: l !== null }), 'Bildiriminiz Strateji ve Paydaş İlişkileri Direktörlüğüne iletildi.')}>Paylaşımı Bildir</button>
    {!!l?.length && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kayıt No</th><th className="sut-dar">Kaynak</th><th className="sut-dar">Platform</th><th>Özet</th><th className="sut-dar">Sonuç</th><th className="sut-dar">Dosya</th><th className="sut-dar">Yanıt</th><th className="sut-dar">Şikâyet</th><th>İşlem</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Kayıt No"><b>{x.kayit_no}</b></td><td data-ad="Kaynak" className="sut-dar">{x.kaynak}</td><td data-ad="Platform" className="sut-dar">{x.platform}</td><td data-ad="Özet">{x.ozet}</td><td data-ad="Sonuç" className="sut-dar">{x.sonuc ? <em className={`rozet ${x.gecikti ? 'kirmizi' : durumRenk(x.sonuc)}`}>{x.sonuc}</em> : x.gecikti ? <em className="rozet kirmizi">2 Saat Aşıldı</em> : x.olumsuz ? <em className="rozet kirmizi">Değerlendirilmedi</em> : '—'}</td><td data-ad="Dosya" className="sut-dar">{x.dosya_no || '—'}</td><td data-ad="Yanıt" className="sut-dar">{x.yanit_zamani ? <em className="rozet yesil">Yanıtlandı ({x.yanit_varyant})</em> : '—'}</td><td data-ad="Şikâyet" className="sut-dar">{x.sikayet_no || '—'}</td><td data-ad="İşlem">{x.dosya_no && !x.sikayet_no && l !== null && <button className="btn2 kucuk birincil" onClick={() => is(istek(`/sosyal-medya/${x.kimlik}/sikayet`, {}), 'Şikâyet kaydı açıldı.')}>Şikâyet Kaydı Aç</button>}{!x.dosya_no && <div className="tam"><label htmlFor={`sm-dn-${x.kimlik}`}>Dosya No</label><input id={`sm-dn-${x.kimlik}`} value={g[`dn${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`dn${x.kimlik}`]: e.target.value })} /><button className="btn2 kucuk birincil" disabled={!g[`dn${x.kimlik}`]?.trim()} onClick={() => is(istek(`/sosyal-medya/${x.kimlik}/dosya`, { dosyaNo: g[`dn${x.kimlik}`] }), 'Paylaşım dosyayla eşleştirildi; Dosya Sorumlusu bilgilendirildi.')}>Dosyayla Eşleştir</button></div>}{x.yanitlar && !x.yanit_zamani && <SozcuYanit id={x.kimlik} dosyali={Boolean(x.dosya_no)} bitti={(t) => is(Promise.resolve(), t)} />}{!x.sonuc && <div className="tam"><label htmlFor={`sm-d-${x.kimlik}`}>Değerlendirme</label><input id={`sm-d-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />{['İşlem Gerekmez', 'Sözcüye İletildi', 'Hukuka İletildi', 'Kapatıldı'].map((s) => <button key={s} className={`btn2 kucuk ${dugmeRenk(String(s))}`} onClick={() => is(istek(`/sosyal-medya/${x.kimlik}/degerlendir`, { degerlendirme: g[x.kimlik], sonuc: s }), 'Değerlendirme kaydedildi.')}>{s}</button>)}</div>}</td></tr>)}</tbody></STablo></div>}</details>;
}

type HM = { kod: string; dil: string; surum: string; baslik: string; durum: string; govde: string };
/** YG-1697 (A51-S8): Sabit Hukuki Metinler; metin değişikliği ve İngilizce sürüm "Onaya Gönder" ile Genel Müdür Yardımcısı üzerinden CEO'ya; onaylı sürüm yürürlüğe girer.
 *  HM-1 (CEO 25.12.2026): her metin tek satırda (ad, yürürlükteki sürüm, diller, durum); değişiklik formu satırdaki düğmeyle açılır. */
export function HukukiMetinler() {
  const [v, setV] = useState<{ hazirlar: boolean; metinler: HM[] } | null>(null); const [ac, setAc] = useState(''); const [f, setF] = useState<{ tr: string; en: string; gerekce: string }>({ tr: '', en: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/hukuki-metinler').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const kodlar = [...new Set(v.metinler.map((x) => x.kod))];
  const yurur = (kod: string, dil: string) => v.metinler.find((x) => x.kod === kod && x.dil === dil && x.durum === 'Yürürlükte');
  const ozet = (kod: string) => { const l = v.metinler.filter((x) => x.kod === kod); const y = l.filter((x) => x.durum === 'Yürürlükte');
    return { baslik: (y.find((x) => x.dil === 'tr') ?? y[0] ?? l[0])?.baslik ?? '', surum: y[0]?.surum ?? '—', diller: [...new Set(y.map((x) => x.dil.toUpperCase()))].sort((a, b) => (a === 'TR' ? -1 : b === 'TR' ? 1 : 0)), onayda: l.find((x) => x.durum === 'Onayda')?.surum, onceki: new Set(l.filter((x) => x.durum === 'Yerine Geçti').map((x) => x.surum)).size }; };
  const formAc = (k: string) => { if (ac === k) { setAc(''); return; } setAc(k); setF({ tr: yurur(k, 'tr')?.govde ?? '', en: yurur(k, 'en')?.govde ?? '', gerekce: '' }); };
  return <details><summary><span className="oz-bas">Sabit Hukuki Metinler</span><span className="oz-ek">{kodlar.length} Metin</span></summary><Talimat b="Sabit Hukuki Metinler" />{m && <div className="not" role="status">{m}</div>}
    {kodlar.length > 0 && <div className="tablo hm-tablo"><STablo className="kartli" kutu={false}><thead><tr><th>Metin</th><th className="sut-dar">Yürürlükteki Sürüm</th><th className="sut-dar">Diller</th><th className="sut-dar">Durum</th>{v.hazirlar && <th className="sut-dar">İşlem</th>}</tr></thead>
    <tbody>{kodlar.map((k) => { const o = ozet(k); return <tr key={k}><td data-ad="Metin"><b>{k}</b>{o.baslik && <div className="hm-baslik">{o.baslik}</div>}{o.onceki > 0 && <Aciklama>{`${ay(o.onceki)} önceki sürüm arşivde`}</Aciklama>}</td>
      <td data-ad="Yürürlükteki Sürüm" className="sut-dar orta"><em className="rozet lac">{o.surum}</em></td>
      <td data-ad="Diller" className="sut-dar orta">{o.diller.map((d) => <em key={d} className="rozet gri hm-dil">{d}</em>)}</td>
      <td data-ad="Durum" className="sut-dar orta">{o.onayda ? <em className="rozet sari">{o.onayda} Onayda</em> : <em className="rozet yesil">Yürürlükte</em>}</td>
      {v.hazirlar && <td data-ad="İşlem" className="sut-dar orta">{o.onayda ? <span className="not">Onay Bekleniyor</span> : <button type="button" className={`btn2 kucuk ${ac === k ? 'hayir' : 'birincil'}`} onClick={() => formAc(k)}>{ac === k ? 'Formu Kapat' : 'Değişiklik Öner'}</button>}</td>}</tr>; })}</tbody></STablo></div>}
    {v.hazirlar && ac && <div className="hm-form">
      <div className="hm-form-bas">{ac} · {ozet(ac).baslik} <em className="rozet lac">{ozet(ac).surum} → Yeni Sürüm</em></div>
      <Aciklama>Aşağıda yürürlükteki metin açılmıştır. Yalnız değişecek cümleleri düzeltiniz; her paragraf ayrı satırdır. Metnin Türkçe ve İngilizce sürümü birlikte onaya gider ve birlikte yürürlüğe girer, bu yüzden bir dilde yaptığınız değişikliği diğer dile de işleyiniz.</Aciklama>
      <div className="hm-diller">{yurur(ac, 'tr') && <span><label htmlFor="hm-tr">Türkçe Metin</label><textarea id="hm-tr" rows={10} value={f.tr} onChange={(e) => setF({ ...f, tr: e.target.value })} /></span>}
        {yurur(ac, 'en') && <span><label htmlFor="hm-en">İngilizce Metin</label><textarea id="hm-en" rows={10} value={f.en} onChange={(e) => setF({ ...f, en: e.target.value })} /></span>}</div>
      <label htmlFor="hm-g">Değişiklik Gerekçesi</label><input required id="hm-g" value={f.gerekce} placeholder="Değişikliğin nedeni: mevzuat değişikliği, kurul kararı, hizmet değişikliği vb." onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <div className="dugmeler orta"><button type="button" className="btn2" onClick={() => setAc('')}>Vazgeç</button>
        <OnayaGonder rol="Genel Müdür Yardımcısı" className="btn2 birincil" disabled={!f.gerekce.trim()} onClick={() => void istek<{ surum: string }>(`/hukuki-metin/${encodeURIComponent(ac)}`, f).then((r) => { setM(`${ac} ${r.surum} Genel Müdür Yardımcısının onayına gönderildi; ardından CEO onaylar.`); setAc(''); return yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div>
      {!f.gerekce.trim() && <div className="not orta">Gerekçeyi yazınca Onaya Gönder düğmesi açılır.</div>}
    </div>}</details>;
}

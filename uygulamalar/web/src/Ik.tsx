import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { IndirmeIzgara } from './Indirme';
import { DigerGirdi } from './DigerGirdi';
import { DurumSatiri, SonucSatiri, hataIletisi } from './DurumSatiri';
import { Aciklama } from './Aciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { Bos } from './Bos';
import { KayitSecici, RolSecici, personelOge } from './KayitSecici';
import { OnayaGonder } from './Dugme';
import { useEffect, useState } from 'react';
import { sayiOku, tarih, digerAd, digerEksik } from './bicim';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { Bolum, Talimat } from './BolumAciklama';
import { useCeoAdina } from './CeoAdina';

type Yap = (f: () => Promise<any>) => Promise<void>;
const saat = (dk: number) => `${Math.floor(dk / 60)} sa ${dk % 60} dk`;
const tl = (x: number | string) => `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
type Pers = { kimlik: string; ad_soyad: string; ise_giris_tarihi: string | null; personel_durumu: string | null; brut_aylik_tl: string | null; ek3_yil: number | null; ek3_serbest_zaman: boolean | null; kisisel_eposta?: string | null; is_eposta?: string | null };

/** Personelin kendi puantaj, disiplin, ayrılış ve yurt dışı işlemleri. EKS-10: kisim verilirse yalnız yurt dışı görevlendirme formu (İdari Talebim seçimi) veya yalnız diğer kayıtlar. */
export function PersonelIslemlerim({ yap, ceo = false, asistan = false, kisim }: { yap: Yap; ceo?: boolean; asistan?: boolean; kisim?: 'yurtdisi' | 'kayitlar' }) {
  const ydg = kisim !== 'kayitlar'; const kay = kisim !== 'yurtdisi';
  const { adina } = useCeoAdina(); // CEO-1: İdari Talebim'deki tek "Kayıtları CEO adına gir" seçimi
  const [p, setP] = useState({ tarih: '', gunTuru: 'Çalışma', giris: '', cikis: '', nobetFiili: '' }); const [d, setD] = useState<{ kimlik: string; konu: string; kademe: string; savunma_son: string | null; savunma: string | null; karar: string | null; itiraz: string | null }[]>([]); const [m, setM] = useState<Record<string, string>>({}); const [a, setA] = useState<{ kimlik: string; benim: boolean; son_is_gunu: string; cihaz_beyan_zamani: string | null; gizlilik_okundu_zamani: string | null }[]>([]); const [cb, setCb] = useState(''); const [yd, setYd] = useState({ ulke: '', baslangic: '', bitis: '' });
  const yk = () => { void istek<typeof d>('/disiplin/benim').then(setD).catch(() => {}); void istek<typeof a>('/ayrilis').then((l) => setA(l.filter((x) => x.benim))).catch(() => {}); };
  useEffect(() => { if (kay) yk(); }, []);
  const [makam, setMakam] = useState<string | null>(null); // YDG-1: onay makamı asıl rolden; düğme altında gerçek rol adı
  useEffect(() => { if (!ceo && ydg) void istek<{ makam: string | null }>('/yurtdisi-gorev/makam').then((r) => setMakam(r.makam)).catch(() => {}); }, [ceo, ydg]);
  return (<>
    {/* CEO-1: CEO puantaj ve yurt dışı görevlendirme girmez; kaydını CEO Asistanı CEO adına girer. */}
    {kay && !ceo && <><Bolum b="Puantaj" />
    <div className="iki-tarih"><div><label htmlFor="pu-t">Tarih</label><input required id="pu-t" type="date" value={p.tarih} onChange={(e) => setP({ ...p, tarih: e.target.value })} /></div><div><label htmlFor="pu-g">Gün Türü</label><select id="pu-g" value={p.gunTuru} onChange={(e) => setP({ ...p, gunTuru: e.target.value })}>{['Çalışma', 'Hafta tatili', 'Resmî tatil'].map((x) => <option key={x}>{x}</option>)}</select></div></div>
    <div className="iki-tarih"><div><label htmlFor="pu-i">Giriş</label><input id="pu-i" type="time" value={p.giris} onChange={(e) => setP({ ...p, giris: e.target.value })} /></div><div><label htmlFor="pu-c">Çıkış</label><input id="pu-c" type="time" value={p.cikis} onChange={(e) => setP({ ...p, cikis: e.target.value })} /></div></div>
    <label htmlFor="pu-n">Nöbette Fiilî Çalışma (Dakika)</label><input id="pu-n" inputMode="numeric" value={p.nobetFiili} onChange={(e) => setP({ ...p, nobetFiili: e.target.value })} />
    <button className="btn2" disabled={!p.tarih} onClick={() => void yap(() => istek<{ netDakika: number; fazlaDakika: number }>('/puantaj', { tarih: p.tarih, gunTuru: p.gunTuru, giris: p.giris || undefined, cikis: p.cikis || undefined, nobetFiili: Number(p.nobetFiili) || 0 }).then((r) => ({ uyari: `Kaydedildi: ${saat(r.netDakika)}${r.fazlaDakika ? `, fazla çalışma ${saat(r.fazlaDakika)}` : ''}.` })))}>Puantaj Kaydet</button>

    </>}
    {kay && d.length > 0 && <Bolum b="Disiplin Kayıtlarım" />}
    {/* CEO 30.12.2026: disiplin kaydı kartı: kademe rozeti (ağırlığına göre renk), konu, karar ve süreç durumu */}
    {kay && d.map((x) => <div className="ozet dsp-kart" key={x.kimlik}><div className="dsp-ust"><em className={`rozet ${x.kademe === 'Fesih' ? 'kirmizi' : x.kademe === 'Sözlü Uyarı' ? 'sari' : 'turuncu'}`}>{x.kademe}</em><b className="dsp-konu">{x.konu}</b><em className={`rozet ${x.karar ? 'lac' : x.savunma ? 'mavi' : 'sari'}`}>{x.karar ? 'Karar Verildi' : x.savunma ? 'Savunma Verildi' : 'Savunma Bekleniyor'}</em></div>{x.karar && <div className="dsp-karar"><span>Karar</span>{x.karar}</div>}
      {!x.karar && !x.savunma && x.savunma_son && <><label htmlFor={`sv-${x.kimlik}`}>Savunmanız (Son Tarih: {x.savunma_son})</label><textarea required id={`sv-${x.kimlik}`} value={m[x.kimlik] ?? ''} onChange={(e) => setM({ ...m, [x.kimlik]: e.target.value })} /><button className="btn2" disabled={!m[x.kimlik]?.trim()} onClick={() => void yap(() => istek(`/disiplin/${x.kimlik}/savunma`, { metin: m[x.kimlik] }).then(() => { yk(); return { uyari: 'Savunmanız alındı.' }; }))}>{`Savunmayı Gönder (${x.kademe === 'Fesih' ? 'CEO' : 'İnsan Kaynakları Uzmanı'})`}</button></>}
      {x.karar && !x.itiraz && x.kademe !== 'Sözlü Uyarı' && <><label htmlFor={`it-${x.kimlik}`}>İtiraz (5 İş Günü)</label><input required id={`it-${x.kimlik}`} value={m[x.kimlik] ?? ''} onChange={(e) => setM({ ...m, [x.kimlik]: e.target.value })} /><button className="btn2 ertele" disabled={!m[x.kimlik]?.trim()} onClick={() => void yap(() => istek(`/disiplin/${x.kimlik}/itiraz`, { metin: m[x.kimlik] }).then(() => { yk(); return { uyari: 'İtirazınız alındı.' }; }))}>İtiraz Et</button></>}
    </div>)}

    {kay && a.map((x) => <div className="ozet dsp-kart ayr-kart" key={x.kimlik}><div className="dsp-ust"><em className="rozet lac">Ayrılış</em><b className="dsp-konu">Son İş Günü: {tarih(`${x.son_is_gunu}T12:00:00`)}</b></div>
      {!x.gizlilik_okundu_zamani && <button className="btn2 evet" onClick={() => void yap(() => istek(`/ayrilis/${x.kimlik}/beyan`, { gizlilik: true }).then(() => { yk(); return { uyari: 'Okundu onayınız kaydedildi.' }; }))}>Gizlilik Yükümlülüğünü Okudum</button>}
      {!x.cihaz_beyan_zamani && <><label htmlFor="cb-b">Cihaz İadesi Beyanı</label><input required id="cb-b" value={cb} onChange={(e) => setCb(e.target.value)} /><button className="btn2 evet" disabled={!cb.trim()} onClick={() => void yap(() => istek(`/ayrilis/${x.kimlik}/beyan`, { cihaz: cb }).then(() => { yk(); return { uyari: 'Beyanınız kaydedildi.' }; }))}>Beyan Et</button></>}
    </div>)}

    {ydg && !ceo && <><Bolum b="Yurt Dışı Görevlendirme" />
    <label htmlFor="yd-u">Ülke</label><input required id="yd-u" value={yd.ulke} onChange={(e) => setYd({ ...yd, ulke: e.target.value })} />
    <div className="iki-tarih"><div><label htmlFor="yd-b">Başlangıç</label><input required id="yd-b" type="date" value={yd.baslangic} onChange={(e) => setYd({ ...yd, baslangic: e.target.value })} /></div><div><label htmlFor="yd-s">Bitiş</label><input required id="yd-s" type="date" value={yd.bitis} onChange={(e) => setYd({ ...yd, bitis: e.target.value })} /></div></div>
    {asistan && adina && <Aciklama>CEO'nun yurt dışı görevlendirmesi onaya gitmeden kaydedilir.</Aciklama>}
    {adina ? <button className="btn2 birincil" disabled={!yd.ulke.trim() || !yd.baslangic || !yd.bitis} onClick={() => void yap(() => istek('/yurtdisi-gorev', { ...yd, adina: 'CEO' }).then(() => ({ uyari: 'CEO adına görevlendirme kaydedildi.' })))}>CEO Adına Kaydet</button>
      : <OnayaGonder rol={makam ? `${makam} → Genel Müdür Yardımcısı` : 'Birim Amiriniz'} className="btn2" disabled={!yd.ulke.trim() || !yd.baslangic || !yd.bitis} onClick={() => void yap(() => istek('/yurtdisi-gorev', yd).then(() => ({ uyari: 'Görevlendirme onaya gönderildi.' })))}>Onaya Gönder</OnayaGonder>}</>}
  </>);
}

/** İnsan Kaynakları: personel kartı, eğitim, puantaj özeti, disiplin, ayrılış, iş kazası. */
/** YG-1615: bakiye kontrolü bekleyen izinler; karar Bugün sayfasındaki İzin Talebi kartından verilir. */
function IzinKontrol() {
  const [l, setL] = useState<{ kimlik: string; ad_soyad: string; izin_turu: string; baslangic: string; bitis: string; gun: number; kalan_gun: number; kalan_bakiye: number | null }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/ik/izin-kontrol').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  const tr = (d: string) => d.slice(0, 10).split('-').reverse().join('.');
  return <><Bolum b="Bakiye Kontrolü Bekleyen İzinler" />
    {l.length === 0 ? <Bos m="Bakiye kontrolü bekleyen izin talebi bulunmamaktadır." adim="Personel izin talebi gönderdiğinde bakiye kontrolünüz için burada görünür." /> : l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b>{x.ad_soyad} · {x.izin_turu} · {x.gun} Gün</b><em className={`rozet ${x.kalan_gun <= 2 ? 'kirmizi' : x.kalan_gun <= 7 ? 'sari' : 'gri'}`}>{x.kalan_gun < 0 ? 'Başladı' : `Başlangıca ${x.kalan_gun} Gün`}</em></div>
      <div className="not">{tr(x.baslangic)} – {tr(x.bitis)}{x.kalan_bakiye !== null ? ` · Kalan Bakiye: ${x.kalan_bakiye} gün${x.kalan_bakiye >= x.gun ? ' · İzin Bakiyesi Yeterli' : ' · Bakiye Yetersiz'}` : ''}</div></div>)}</>;
}

/** YG-1615: Personel ve Akademi; sertifika geçerlilikleri, zorunlu ders tamamlama, özel gün rıza durumu. */
function PersonelAkademi() {
  const [v, setV] = useState<{ sertifika: { ad_soyad: string; tur: string; tur_diger?: string | null; ad: string; bitis: string; dolmus: boolean }[]; personel: { ad_soyad: string; personel_durumu: string; zorunlu: number; tamamlanan: number; dogum_rizasi: boolean; ise_giris_rizasi: boolean; evlilik_rizasi: boolean }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/ik/personel-akademi').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const e = (b: boolean) => (b ? 'Var' : 'Yok');
  return <details><summary>Personel ve Akademi ({v.sertifika.length} sertifika uyarısı)</summary><Talimat b="Personel ve Akademi" />
    <Bolum b="Sertifika Takibi (Dolmuş veya 60 Gün İçinde Dolacak)" />
    {v.sertifika.length === 0 ? <Bos m="Süresi dolan veya dolmak üzere olan sertifika bulunmamaktadır." adim="Personel sertifikasının süresi 60 gün içinde dolacaksa burada görünür." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Tür</th><th>Sertifika</th><th className="sut-dar">Durum</th><th className="sut-dar">Bitiş</th></tr></thead>
      <tbody>{v.sertifika.map((x, n) => <tr key={n}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Tür" className="sut-dar">{digerAd(x.tur, x.tur_diger)}</td><td data-ad="Sertifika">{x.ad}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.dolmus ? 'kirmizi' : 'sari'}`}>{x.dolmus ? 'Süresi doldu' : 'Süresi doluyor'}</em></td><td data-ad="Bitiş" className="sut-dar">{tarih(x.bitis)}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Akademi ve Özel Gün Rızaları" />
    {v.personel.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Durum</th><th className="tutar">Zorunlu Eğitim</th><th className="sut-dar">Doğum Günü Rızası</th><th className="sut-dar">İşe Giriş Yıl Dönümü Rızası</th><th className="sut-dar">Evlilik Yıl Dönümü Rızası</th></tr></thead>
    <tbody>{v.personel.map((x, n) => <tr key={n}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.personel_durumu)}`}>{x.personel_durumu}</em></td><td data-ad="Zorunlu Eğitim" className="tutar">{x.tamamlanan}/{x.zorunlu}</td><td data-ad="Doğum Günü Rızası" className="sut-dar"><em className={`rozet ${x.dogum_rizasi ? 'yesil' : 'gri'}`}>{e(x.dogum_rizasi)}</em></td><td data-ad="İşe Giriş Yıl Dönümü Rızası" className="sut-dar"><em className={`rozet ${x.ise_giris_rizasi ? 'yesil' : 'gri'}`}>{e(x.ise_giris_rizasi)}</em></td><td data-ad="Evlilik Yıl Dönümü Rızası" className="sut-dar"><em className={`rozet ${x.evlilik_rizasi ? 'yesil' : 'gri'}`}>{e(x.evlilik_rizasi)}</em></td></tr>)}</tbody></STablo></div>}
  </details>;
}

/** YG-1616: yıllık eğitim planı; gerçekleşme hedef rollerdeki personelin tamamlama oranıdır. */
function EgitimPlani() {
  type P = { kimlik: string; egitim_adi: string; hedef_roller: string[]; planlanan_ay: number; ders: string | null; hedef: number; tamamlayan: number; oran: number | null };
  const [yil, setYil] = useState(new Date().getFullYear()); const [v, setV] = useState<{ planlar: P[]; dersler: { kimlik: string; ad: string }[]; duzenler: boolean; roller?: string[] } | null>(null);
  const [f, setF] = useState({ ders: '', ad: '', roller: [] as string[], ay: '1', aciklama: '' }); const [m, setM] = useState('');
  const yk = (y = yil) => istek<NonNullable<typeof v>>(`/ik/egitim-plani?yil=${y}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const ekle = () => void istek('/ik/egitim-plani', { yil, ders: f.ders || undefined, ad: f.ad || undefined, roller: f.roller, ay: Number(f.ay), aciklama: f.aciklama || undefined }).then(() => { setM('Plan satırı kaydedildi.'); setF({ ders: '', ad: '', roller: [], ay: '1', aciklama: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <details><summary><span className="oz-bas">Yıllık Eğitim Planı</span><span className="oz-ek">{yil}</span></summary><Talimat b="Yıllık Eğitim Planı" /><SonucSatiri m={m} />
    <label htmlFor="ep-y">Plan Yılı</label><input id="ep-y" inputMode="numeric" value={yil} onChange={(e) => { const y = Number(e.target.value) || yil; setYil(y); if (String(y).length === 4) void yk(y); }} />
    {v.planlar.length === 0 ? <Bos m="Bu yıl için plan satırı bulunmamaktadır." adim={v.duzenler ? 'Yıllık eğitim planına satırı Plana Ekle ile ekleyiniz.' : 'Yıllık eğitim planı İnsan Kaynakları Uzmanınca hazırlanınca burada listelenir.'} /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Ay</th><th>Eğitim</th><th>Hedef Roller</th><th className="tutar">Gerçekleşme</th></tr></thead>
    <tbody>{v.planlar.map((x) => <tr key={x.kimlik}><td data-ad="Ay" className="sut-dar">{AY[x.planlanan_ay - 1]}</td><td data-ad="Eğitim"><b>{x.egitim_adi}</b>{x.ders ? ' (Akademi)' : ''}</td><td data-ad="Hedef Roller">{x.hedef_roller.length ? x.hedef_roller.join(', ') : 'Tüm LGM personeli'}</td><td data-ad="Gerçekleşme" className="tutar">{x.oran === null ? 'Hedef personel yok' : `%${String(x.oran).replace('.', ',')} (${x.tamamlayan}/${x.hedef})`}</td></tr>)}</tbody></STablo></div>}
    {v.duzenler && <div className="ozet">
      <div className="yan"><label htmlFor="ep-d">Akademi Dersi</label><select id="ep-d" value={f.ders} onChange={(e) => setF({ ...f, ders: e.target.value })}><option value="">Ders bağı yok</option>{v.dersler.map((d) => <option key={d.kimlik} value={d.kimlik}>{d.ad}</option>)}</select>
      <label htmlFor="ep-a">Eğitim Adı</label><input id="ep-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
      </div>
      <label htmlFor="ep-r">Hedef Roller (Seçilmezse Tüm Personel)</label><RolSecici id="ep-r" degerler={f.roller} sec={(l) => setF({ ...f, roller: l })} roller={v.roller ?? null} />
      <label htmlFor="ep-m">Planlanan Ay</label><select id="ep-m" value={f.ay} onChange={(e) => setF({ ...f, ay: e.target.value })}>{AY.map((a, n) => <option key={a} value={n + 1}>{a}</option>)}</select>
      <label htmlFor="ep-c">Açıklama</label><input id="ep-c" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <button className="btn2 birincil" disabled={!f.ders && !f.ad.trim()} onClick={ekle}>Plana Ekle</button>
    </div>}
  </details>;
}

/** YG-1616: personel yan hakları (tutar tutulmaz). */
function YanHaklar({ l }: { l: Pers[] }) {
  const [v, setV] = useState<{ kimlik: string; ad_soyad: string; tur: string; aciklama: string | null; baslangic: string; bitis: string | null }[] | null>(null);
  const [f, setF] = useState({ personel: '', tur: '', aciklama: '', baslangic: '', bitis: '' }); const [bt, setBt] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/ik/yan-hak').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <details><summary>Yan Haklar ({v.filter((x) => !x.bitis).length} süren)</summary><Talimat b="Yan Haklar" /><SonucSatiri m={m} />
    {v.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Tür</th><th>Açıklama</th><th className="sut-dar">Başlangıç</th><th className="sut-dar">Bitiş</th><th>İşlem</th></tr></thead>
    <tbody>{v.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Tür" className="sut-dar"><em className="rozet lac">{x.tur}</em></td><td data-ad="Açıklama">{x.aciklama || '—'}</td><td data-ad="Başlangıç" className="sut-dar">{tarih(x.baslangic)}</td><td data-ad="Bitiş" className="sut-dar">{x.bitis ? tarih(x.bitis) : <em className="rozet yesil">Sürüyor</em>}</td><td data-ad="İşlem">
      {!x.bitis && <div className="tam"><label htmlFor={`yh-b-${x.kimlik}`}>Bitiş</label><input id={`yh-b-${x.kimlik}`} type="date" value={bt[x.kimlik] ?? ''} onChange={(e) => setBt({ ...bt, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk hayir" disabled={!bt[x.kimlik]} onClick={() => is(istek(`/ik/yan-hak/${x.kimlik}/sonlandir`, { bitis: bt[x.kimlik] }), 'Yan hak sonlandırıldı.')}>Sonlandır</button></div>}</td></tr>)}</tbody></STablo></div>}
    <div className="ozet">
      <div className="yan"><label htmlFor="yh-p">Personel</label><select id="yh-p" value={f.personel} onChange={(e) => setF({ ...f, personel: e.target.value })}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select>
      <label htmlFor="yh-t">Yan Hak Türü</label><input id="yh-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })} /></div>
      <label htmlFor="yh-a">Açıklama</label><input id="yh-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <div className="iki-tarih"><div><label htmlFor="yh-s">Başlangıç</label><input id="yh-s" type="date" value={f.baslangic} onChange={(e) => setF({ ...f, baslangic: e.target.value })} /></div><div><label htmlFor="yh-e">Bitiş</label><input id="yh-e" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div></div>
      <button className="btn2 birincil" disabled={!f.personel || !f.tur.trim() || !f.baslangic} onClick={() => is(istek('/ik/yan-hak', { ...f, aciklama: f.aciklama || undefined, bitis: f.bitis || undefined }), 'Yan hak kaydedildi.')}>Yan Hakkı Kaydet</button>
    </div>
  </details>;
}

/** YG-936: dış sertifika kaydı (geçerlilik süresiyle). */
function DisSertifika({ l }: { l: Pers[] }) {
  const [f, setF] = useState({ personel: '', ad: '', veren: '', tarih: '', gecerlilik: '' }); const [m, setM] = useState('');
  return <details><summary>Dış Sertifika Kaydı</summary><Talimat b="Dış Sertifika Kaydı" /><SonucSatiri m={m} /><div className="ozet">
    <div className="yan"><label htmlFor="ds-p">Personel</label><select id="ds-p" value={f.personel} onChange={(e) => setF({ ...f, personel: e.target.value })}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select>
    <label htmlFor="ds-a">Sertifika Adı</label><input id="ds-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
    <label htmlFor="ds-v">Veren Kurum</label><input id="ds-v" value={f.veren} onChange={(e) => setF({ ...f, veren: e.target.value })} /></div>
    <div className="yan"><label htmlFor="ds-t">Tarih</label><input id="ds-t" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} />
    <label htmlFor="ds-g">Geçerlilik Sonu</label><input id="ds-g" type="date" value={f.gecerlilik} onChange={(e) => setF({ ...f, gecerlilik: e.target.value })} /></div>
    <button className="btn2 birincil" disabled={!f.personel || !f.ad.trim() || !f.veren.trim() || !f.tarih} onClick={() => void istek('/akademi/sertifika', { ...f, gecerlilik: f.gecerlilik || undefined }).then(() => { setM('Sertifika kaydedildi.'); setF({ personel: '', ad: '', veren: '', tarih: '', gecerlilik: '' }); }).catch((e) => setM(hataIletisi(e)))}>Kaydet</button>
  </div></details>;
}

/** YG-1003: iç hesap İK işe giriş kaydından açılır; görev rolü Erişim Talebiyle onaya gider. */
function IseGiris() {
  const [roller, setRoller] = useState<{ kimlik: string; rol_adi: string }[]>([]); const [f, setF] = useState({ adSoyad: '', eposta: '', telefon: '', rol: '', iseGiris: '' }); const [m, setM] = useState('');
  useEffect(() => { void istek<{ roller: { kimlik: string; rol_adi: string }[] }>('/erisim/secenekler').then((r) => setRoller(r.roller)).catch(() => {}); }, []);
  return <details><summary>İşe Giriş ve Hesap Açılışı</summary><Talimat b="İşe Giriş ve Hesap Açılışı" /><SonucSatiri m={m} />
    <div className="ozet">
      <div className="yan"><label htmlFor="ig-a">Ad Soyad</label><input id="ig-a" value={f.adSoyad} onChange={(e) => setF({ ...f, adSoyad: e.target.value })} />
      <label htmlFor="ig-e">Kurumsal E-posta</label><input id="ig-e" type="email" value={f.eposta} onChange={(e) => setF({ ...f, eposta: e.target.value })} />
      <label htmlFor="ig-t">Cep Telefonu</label><input id="ig-t" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} /></div>
      <div className="yan"><label htmlFor="ig-r">Görev Rolü</label><select id="ig-r" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}><option value="">Seçiniz</option>{roller.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.rol_adi}</option>)}</select>
      <label htmlFor="ig-g">İşe Giriş Tarihi</label><input id="ig-g" type="date" value={f.iseGiris} onChange={(e) => setF({ ...f, iseGiris: e.target.value })} /></div>
      <Aciklama>Hesap rolsüz açılır; görev rolü Erişim Talebi olarak rol makamının onayına gider.</Aciklama>
      <button className="btn2" disabled={!f.adSoyad.trim() || !f.eposta.trim() || !f.rol || !f.iseGiris} onClick={() => void istek<{ erisimTalebi: string }>('/ik/ise-giris', { ...f, telefon: f.telefon || undefined }).then((r) => { setM(`Hesap açıldı, davet gönderildi; görev rolü ${r.erisimTalebi} ile onaya gitti.`); setF({ adSoyad: '', eposta: '', telefon: '', rol: '', iseGiris: '' }); }).catch((e) => setM(hataIletisi(e)))}>Hesabı Aç</button>
    </div></details>;
}

export function IkYonetimi({ yap }: { yap: Yap }) {
  const [yt, setYt] = useState<{ ik: boolean; isg: boolean; tid: boolean; ikm?: boolean; hud?: boolean } | null>(null); const [l, setL] = useState<Pers[]>([]); const [k, setK] = useState({ kisi: '', iseGiris: '', brut: '', ek3Yil: '', ek3Serbest: false, vize: '', pasaport: '', dogum: '' }); const [eg, setEg] = useState({ personel: '', tur: 'İSG', turDiger: '', ad: '', saat: '', tesis: '', tamamlanma: '', gecerlilik: '' }); const [ay, setAy] = useState(''); const [oz, setOz] = useState<{ kimlik: string; ad_soyad: string; net: number; fazla: number; izin: number; devamsizlik: number; serbestDakika: number; fazlaUcretTl: number }[]>([]); const [ds, setDs] = useState({ personel: '', olayTarihi: '', konu: '', kademe: 'Yazılı Uyarı', savunmaSon: '' }); const [dl, setDl] = useState<{ kimlik: string; ad_soyad: string; konu: string; kademe: string; savunma: string | null; karar: string | null; savunma_son: string | null; kararVerir?: boolean }[]>([]); const [kr, setKr] = useState<Record<string, string>>({}); const [ay2, setAy2] = useState({ personel: '', tur: 'İşveren Feshi', bildirim: '', son: '', dilekce: '' }); const [al, setAl] = useState<{ kimlik: string; personel_ref: string; ad_soyad: string; tur: string; son_is_gunu: string; odeme_durumu: string; durum: string }[]>([]); const [dt, setDt] = useState<Record<string, { net?: { kidem: { damga: number; net: number } | null; ihbar: { damga: number; netDamgaSonrasi: number } } | null; devir: { kimlik: string; tur: string; aciklama: string; durum: string }[]; engel: string | null; ihbar?: { hafta: number; tutar: number; odeyen: string | null }; kidem?: number | null; uyari?: string | null }>>({}); const [dv, setDv] = useState<Record<string, string>>({}); const [par, setPar] = useState(''); const [kz, setKz] = useState<{ olay_ref: string; isveren: string; ticari_unvan: string | null; son_zaman: string; bilgi_gonderme_zamani: string | null; ozet: string }[]>([]); const [sg, setSg] = useState(''); const [dg, setDg] = useState('');
  const [ip, setIp] = useState<{ kimlik: string; ad_soyad: string; roller: string[] }[] | null>(null); // EKS4-T3: İK olmayan Risk Uzmanının eğitim kaydı personel listesi
  const yk = (r: { ik: boolean; isg: boolean }) => {
    if (!r.ik && r.isg) void istek<{ personel: NonNullable<typeof ip> }>('/isg/kayitlar').then((x) => setIp(x.personel)).catch(() => setIp([]));
    if (r.ik) { void istek<Pers[]>('/ik/personel').then(setL).catch(() => {}); void istek<typeof dl>('/disiplin').then(setDl).catch(() => {}); void istek<typeof al>('/ayrilis').then(setAl).catch(() => {}); }
    if (r.ik || r.isg) void istek<typeof kz>('/is-kazasi').then(setKz).catch(() => {});
  };
  useEffect(() => { void istek<NonNullable<typeof yt>>('/ik/yetki').then((r) => { setYt(r); yk(r); }).catch(() => {}); }, []);
  if (!yt || (!yt.ik && !yt.isg && !yt.tid)) return null;
  const secici = (id: string, v: string, f: (x: string) => void) => <select id={id} value={v} onChange={(e) => f(e.target.value)}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select>;
  const ayrilisAc = (id: string) => void istek<(typeof dt)[string]>(`/ayrilis/${id}`).then((r) => setDt({ ...dt, [id]: r })).catch((e) => yap(() => Promise.reject(e)));
  return (<>
    {yt.tid && <><Bolum b="Günlük Harcırah" /><label htmlFor="hr-t">Günlük Tutar (EUR)</label><input required id="hr-t" inputMode="decimal" value={par} onChange={(e) => setPar(e.target.value)} /><button className="btn2 birincil" disabled={!par} onClick={() => void yap(() => istek('/ik/parametre', { kod: 'harcirah_gunluk_eur', deger: sayiOku(par) }).then(() => ({ uyari: 'Tutar kaydedildi.' })))}>Kaydet</button></>}
    {yt.ik && <>
      <IseGiris />
      <DisSertifika l={l} />
      <IzinKontrol />
      <PersonelAkademi />
      <EgitimPlani />
      <YanHaklar l={l} />
      <Bolum b="Personel Kartı" />
      <label htmlFor="pk-k">Personel</label>{secici('pk-k', k.kisi, (x) => { const s = l.find((y) => y.kimlik === x); setK({ kisi: x, iseGiris: s?.ise_giris_tarihi ?? '', brut: s?.brut_aylik_tl ?? '', ek3Yil: s?.ek3_yil ? String(s.ek3_yil) : '', ek3Serbest: Boolean(s?.ek3_serbest_zaman), vize: '', pasaport: '', dogum: '' }); })}
      {k.kisi && (() => { const s = l.find((y) => y.kimlik === k.kisi); return <div className="not">İş E-postası: {s?.is_eposta ?? 'Atanmadı'} · Kişisel E-posta: {s?.kisisel_eposta ?? '---'}<div className="ilk-adim">İş e-postasını (numaralı hesabın ad.soyad@ takma adı) Bilgi İşlem Uzmanı E-posta Hesapları bölümünde atar.</div></div>; })()}{/* YG-3045 */}
      <div className="iki-tarih"><div><label htmlFor="pk-g">İşe Giriş</label><input required id="pk-g" type="date" value={k.iseGiris} onChange={(e) => setK({ ...k, iseGiris: e.target.value })} /></div><div><label htmlFor="pk-b">Brüt Aylık (TL)</label><input id="pk-b" inputMode="decimal" value={k.brut} onChange={(e) => setK({ ...k, brut: e.target.value })} /></div></div>
      <label htmlFor="pk-e">Fazla Çalışma Onayı Yılı</label><input id="pk-e" inputMode="numeric" value={k.ek3Yil} onChange={(e) => setK({ ...k, ek3Yil: e.target.value })} />
      <label className="kutu"><input type="checkbox" checked={k.ek3Serbest} onChange={(e) => setK({ ...k, ek3Serbest: e.target.checked })} /><span>Fazla Çalışma Karşılığı Serbest Zaman</span></label>
      <div className="iki-tarih"><div><label htmlFor="pk-vz">Vize Bitişi</label><input id="pk-vz" type="date" value={k.vize} onChange={(e) => setK({ ...k, vize: e.target.value })} /></div><div><label htmlFor="pk-ps">Pasaport Bitişi</label><input id="pk-ps" type="date" value={k.pasaport} onChange={(e) => setK({ ...k, pasaport: e.target.value })} /></div></div>
      <label htmlFor="pk-dt">Doğum Tarihi (Yıllık İzin Yaş Kuralı için)</label><input id="pk-dt" type="date" value={k.dogum} onChange={(e) => setK({ ...k, dogum: e.target.value })} />
      <button className="btn2 birincil" disabled={!k.kisi || !k.iseGiris} onClick={() => void yap(() => istek(`/ik/personel/${k.kisi}`, { iseGiris: k.iseGiris, dogumTarihi: k.dogum || undefined, vizeBitis: k.vize || undefined, pasaportBitis: k.pasaport || undefined, brut: k.brut ? sayiOku(k.brut) : undefined, ek3Yil: Number(k.ek3Yil) || undefined, ek3Serbest: k.ek3Serbest }).then(() => { yk(yt); return { uyari: 'Personel kartı kaydedildi.' }; }))}>Kartı Kaydet</button>
      {yt.ikm && <><label htmlFor="kt-d">Damga Vergisi Oranı (Binde, İnsan Kaynakları Uzmanı)</label><input required id="kt-d" inputMode="decimal" value={dg} onChange={(e) => setDg(e.target.value)} /><button className="btn2 birincil" disabled={!dg} onClick={() => void yap(() => istek('/ik/parametre', { kod: 'damga_vergisi_binde', deger: sayiOku(dg, false) }).then(() => ({ uyari: 'Oran Ticari İşler Direktörünün onayına gönderildi.' })))}>Oranı Kaydet</button></>}
      {yt.ikm && <><label htmlFor="kt-t">Kıdem Tavanı (TL, İnsan Kaynakları Uzmanı)</label><input required id="kt-t" inputMode="decimal" value={sg} onChange={(e) => setSg(e.target.value)} /><button className="btn2 birincil" disabled={!sg} onClick={() => void yap(() => istek('/ik/parametre', { kod: 'kidem_tavani_tl', deger: sayiOku(sg) }).then(() => ({ uyari: 'Tavan Ticari İşler Direktörünün onayına gönderildi.' })))}>Tavanı Kaydet</button></>}

      <Bolum b="Puantaj Özeti" />
      <label htmlFor="po-a">Ay (YYYY-AA)</label><input required id="po-a" value={ay} onChange={(e) => setAy(e.target.value)} />
      <div className="dugmeler"><button className="btn2" disabled={!ay} onClick={() => void yap(() => istek<typeof oz>(`/puantaj/ozet?ay=${ay}`).then(setOz))}>Getir</button><button className="btn2" disabled={!ay} onClick={() => void yap(() => istek<{ adet: number; aktarim: string }>('/puantaj/bordro', { ay }).then((r) => ({ uyari: `${r.adet} kayıt bordroya aktarıldı.${r.aktarim === 'Gönderildi' ? ' Muhasebe programına iletildi.' : ' Muhasebe programı bağlantısı tanımlı değil; bordro dosyasını indirip iletiniz.'}` })))}>Bordroya Aktar</button></div>{ay && <IndirmeIzgara ogeler={[{ ad: 'Bordro Dosyası', href: `/api/puantaj/bordro.csv?ay=${ay}`, bicim: 'excel' }]} />}
      {oz.length > 0 && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Ad Soyad</th><th className="tutar">Net</th><th className="tutar">Fazla</th><th className="tutar">İzin</th><th className="tutar">Devamsızlık</th><th className="tutar">Serbest Zaman</th><th className="tutar">Fazla Ücret</th></tr></thead>
      <tbody>{oz.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Net" className="tutar">{saat(x.net)}</td><td data-ad="Fazla" className="tutar">{saat(x.fazla)}</td><td data-ad="İzin" className="tutar">{x.izin}</td><td data-ad="Devamsızlık" className="tutar">{x.devamsizlik}</td><td data-ad="Serbest Zaman" className="tutar">{x.serbestDakika ? saat(x.serbestDakika) : '—'}</td><td data-ad="Fazla Ücret" className="tutar">{x.fazlaUcretTl ? tl(x.fazlaUcretTl) : '—'}</td></tr>)}</tbody></STablo></div>}
    </>}
    {(yt.ik || yt.isg) && <><Bolum b="Eğitim Kaydı" />
    {!yt.ik && <><label htmlFor="eg-pk">Personel</label><KayitSecici id="eg-pk" deger={eg.personel} sec={(x) => setEg({ ...eg, personel: x })} secenekler={ip?.map(personelOge) ?? null} bos={{ m: 'Seçilebilecek personel bulunmamaktadır.', adim: 'Personelin hesabı açılınca burada listelenir; İnsan Kaynakları Uzmanına başvurunuz.' }} /></>}
    {yt.ik && <><label htmlFor="eg-p">Personel</label>{secici('eg-p', eg.personel, (x) => setEg({ ...eg, personel: x }))}</>}
    <div className="yan"><label htmlFor="eg-t">Tür</label><select id="eg-t" value={eg.tur} onChange={(e) => setEg({ ...eg, tur: e.target.value })}>{['İSG', 'Tesis Oryantasyonu', 'Mesleki Belge', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="eg-td" secim={eg.tur} deger={eg.turDiger} degis={(v) => setEg({ ...eg, turDiger: v })} ad="Eğitim Türü" />
    <label htmlFor="eg-a">Ad</label><input required id="eg-a" value={eg.ad} onChange={(e) => setEg({ ...eg, ad: e.target.value })} /></div>
    {eg.tur === 'İSG' && <><label htmlFor="eg-s">Süre (Saat)</label><input id="eg-s" inputMode="numeric" value={eg.saat} onChange={(e) => setEg({ ...eg, saat: e.target.value })} /></>}
    {eg.tur === 'Tesis Oryantasyonu' && <><label htmlFor="eg-z">Tesis</label><input id="eg-z" value={eg.tesis} onChange={(e) => setEg({ ...eg, tesis: e.target.value })} /></>}
    <div className="iki-tarih"><div><label htmlFor="eg-b">Tamamlanma</label><input required id="eg-b" type="date" value={eg.tamamlanma} onChange={(e) => setEg({ ...eg, tamamlanma: e.target.value })} /></div>{eg.tur !== 'İSG' && <div><label htmlFor="eg-g">Geçerlilik Sonu</label><input id="eg-g" type="date" value={eg.gecerlilik} onChange={(e) => setEg({ ...eg, gecerlilik: e.target.value })} /></div>}</div>
    <button className="btn2 birincil" disabled={!eg.personel || !eg.ad.trim() || !eg.tamamlanma || digerEksik(eg.tur, eg.turDiger)} onClick={() => void yap(() => istek('/ik/egitim', { ...eg, saat: eg.saat ? Number(eg.saat) : undefined, gecerlilik: eg.gecerlilik || undefined }).then(() => ({ uyari: 'Eğitim kaydedildi.' })))}>Eğitimi Kaydet</button></>}

    {yt.ik && <>
      <Bolum b="Disiplin" />
      <label htmlFor="ds-p">Personel</label>{secici('ds-p', ds.personel, (x) => setDs({ ...ds, personel: x }))}
      <label htmlFor="ds-k">Kademe</label><select id="ds-k" value={ds.kademe} onChange={(e) => setDs({ ...ds, kademe: e.target.value })}>{['Sözlü Uyarı', 'Yazılı Uyarı', 'Ücret Kesme', 'Fesih'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="ds-z">Konu</label><input required id="ds-z" value={ds.konu} onChange={(e) => setDs({ ...ds, konu: e.target.value })} />
      <div className="iki-tarih"><div><label htmlFor="ds-o">Olay Tarihi</label><input required id="ds-o" type="date" value={ds.olayTarihi} onChange={(e) => setDs({ ...ds, olayTarihi: e.target.value })} /></div>{ds.kademe !== 'Sözlü Uyarı' && <div><label htmlFor="ds-s">Savunma Son Tarihi</label><input id="ds-s" type="date" value={ds.savunmaSon} onChange={(e) => setDs({ ...ds, savunmaSon: e.target.value })} /></div>}</div>
      <button className="btn2 birincil" disabled={!ds.personel || !ds.konu.trim() || !ds.olayTarihi} onClick={() => void yap(() => istek('/disiplin', { ...ds, savunmaSon: ds.savunmaSon || undefined }).then(() => { yk(yt); return { uyari: 'Disiplin kaydı açıldı.' }; }))}>Kaydı Aç</button>
      {dl.some((x) => !x.karar) && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Kademe</th><th>Konu</th><th className="sut-dar">Savunma</th><th>İşlem</th></tr></thead>
      <tbody>{dl.filter((x) => !x.karar).map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Kademe" className="sut-dar"><em className="rozet lac">{x.kademe}</em></td><td data-ad="Konu">{x.konu}</td><td data-ad="Savunma" className="sut-dar"><em className={`rozet ${x.savunma ? 'yesil' : 'sari'}`}>{x.savunma ? 'Savunma Alındı' : `Savunma Bekleniyor (${x.savunma_son ?? ''})`}</em></td><td data-ad="İşlem">{x.kararVerir ? <div className="tam"><label htmlFor={`dk-${x.kimlik}`}>Karar</label><input required id={`dk-${x.kimlik}`} value={kr[x.kimlik] ?? ''} onChange={(e) => setKr({ ...kr, [x.kimlik]: e.target.value })} />{x.kademe === 'Ücret Kesme' && <><label htmlFor={`dg-${x.kimlik}`}>Kesinti (Gündelik)</label><input id={`dg-${x.kimlik}`} inputMode="decimal" value={kr[`${x.kimlik}g`] ?? ''} onChange={(e) => setKr({ ...kr, [`${x.kimlik}g`]: e.target.value })} /></>}<button className="btn2 kucuk birincil" disabled={!kr[x.kimlik]?.trim()} onClick={() => void yap(() => istek(`/disiplin/${x.kimlik}/karar`, { karar: kr[x.kimlik], gundelik: kr[`${x.kimlik}g`] ? Number(kr[`${x.kimlik}g`]!.replace(',', '.')) : undefined }).then(() => { yk(yt); return { uyari: 'Karar kaydedildi.' }; }))}>Kararı Kaydet</button></div> : 'Karar bekleniyor'}</td></tr>)}</tbody></STablo></div>}

      <Bolum b="Ayrılış" />
      <label htmlFor="ay-p">Personel</label>{secici('ay-p', ay2.personel, (x) => setAy2({ ...ay2, personel: x }))}
      <label htmlFor="ay-t">Ayrılış Türü</label><select id="ay-t" value={ay2.tur} onChange={(e) => setAy2({ ...ay2, tur: e.target.value })}>{['İşveren Feshi', 'İstifa', 'Haklı Fesih (25/II)', 'Emeklilik', 'Askerlik', 'Evlilik', 'Ölüm', 'Mutabakat'].map((x) => <option key={x}>{x}</option>)}</select>
      <div className="iki-tarih"><div><label htmlFor="ay-b">Bildirim Tarihi</label><input required id="ay-b" type="date" value={ay2.bildirim} onChange={(e) => setAy2({ ...ay2, bildirim: e.target.value })} /></div><div><label htmlFor="ay-s">Son İş Günü</label><input required id="ay-s" type="date" value={ay2.son} onChange={(e) => setAy2({ ...ay2, son: e.target.value })} /></div></div>
      {ay2.tur === 'İstifa' && ay2.personel && <BelgeSec ad="İmzalı İstifa Dilekçesi" bagTuru="Personel" bagKimligi={ay2.personel} deger={ay2.dilekce} sec={(x: string) => setAy2({ ...ay2, dilekce: x })} />}
      <button className="btn2 evet" disabled={!ay2.personel || !ay2.bildirim || !ay2.son} onClick={() => void yap(() => istek('/ayrilis', { personel: ay2.personel, tur: ay2.tur, bildirim: ay2.bildirim, son: ay2.son, dilekce: ay2.dilekce || undefined }).then(() => { yk(yt); return { uyari: 'Ayrılış başlatıldı, devir listesi çıkarıldı.' }; }))}>Ayrılışı Başlat</button>
      {al.some((x) => x.durum === 'Kapandı') && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Durum</th><th className="sut-dar">Son İş Günü</th><th className="sut-dar" /></tr></thead>
      <tbody>{al.filter((x) => x.durum === 'Kapandı').map((x) => <tr key={`cb-${x.kimlik}`}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Durum" className="sut-dar"><em className="rozet gri">Ayrıldı</em></td><td data-ad="Son İş Günü" className="sut-dar">{x.son_is_gunu}</td><td className="sut-dar"><a className="btn2 kucuk" href={`/api/personel/${x.personel_ref}/calisma-belgesi.pdf`} target="_blank" rel="noreferrer">Çalışma Belgesi</a></td></tr>)}</tbody></STablo></div>}
      {al.some((x) => x.durum === 'Açık') && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Tür</th><th className="sut-dar">Son İş Günü</th><th className="sut-dar">Ödeme Durumu</th><th>İşlem</th></tr></thead>
      <tbody>{al.filter((x) => x.durum === 'Açık').map((x) => { const v = dt[x.kimlik]; return <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Tür" className="sut-dar"><em className="rozet lac">{x.tur}</em></td><td data-ad="Son İş Günü" className="sut-dar">{x.son_is_gunu}</td><td data-ad="Ödeme Durumu" className="sut-dar"><em className={`rozet ${durumRenk(x.odeme_durumu)}`}>{x.odeme_durumu}</em></td><td data-ad="İşlem"><div className="tam"><button className="btn2 kucuk" onClick={() => ayrilisAc(x.kimlik)}>Ayrıntı</button>
        {v && <>{v.ihbar && <div>Bildirim Süresi: {v.ihbar.hafta} hafta{v.ihbar.tutar ? ` · İhbar: ${tl(v.ihbar.tutar)} (${v.ihbar.odeyen} öder)` : ''}{v.kidem != null ? ` · Kıdem: ${tl(v.kidem)}` : ''}</div>}{v.net && <div>Net (damga sonrası): {v.net.kidem ? `Kıdem ${tl(v.net.kidem.net)} (damga ${tl(v.net.kidem.damga)})` : ''}{v.net.ihbar.netDamgaSonrasi ? ` · İhbar ${tl(v.net.ihbar.netDamgaSonrasi)}; gelir vergisi bordroda` : ''}</div>}{v.uyari && <DurumSatiri tur="dikkat" bas={v.uyari} />}{v.engel && <DurumSatiri tur="engel" bas={v.engel} />}
          {v.devir.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th>Açıklama</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
            <tbody>{v.devir.map((d) => <tr key={d.kimlik}><td data-ad="Tür" className="sut-dar"><b>{d.tur}</b></td><td data-ad="Açıklama">{d.aciklama}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(d.durum)}`}>{d.durum}</em>{onaydaMi(d.durum) && <OnayBekleyen kimlik={d.kimlik} />}{/* YG-986 */ d.durum === 'Devralan Kabulünde' ? ' (devralanın kabulü bekleniyor)' : ''}</td>
              <td data-ad="İşlem">{d.durum === 'Bekliyor' ? <>{secici(`dv-${d.kimlik}`, dv[d.kimlik] ?? '', (z) => setDv({ ...dv, [d.kimlik]: z }))}<button className="btn2 kucuk birincil" disabled={!dv[d.kimlik]} onClick={() => void yap(() => istek(`/ayrilis-devir/${d.kimlik}`, { devralan: dv[d.kimlik] }).then(() => { ayrilisAc(x.kimlik); return { uyari: 'Devredildi.' }; }))}>Devret</button></> : '—'}</td></tr>)}</tbody></STablo></div>}
          {(yt.ikm || yt.hud) && <><input aria-label="Derhal Kapatma Gerekçesi" value={dv[`r${x.kimlik}`] ?? ''} onChange={(e) => setDv({ ...dv, [`r${x.kimlik}`]: e.target.value })} /><button className="btn hayir" disabled={!dv[`r${x.kimlik}`]?.trim()} onClick={() => void yap(() => istek(`/ayrilis/${x.kimlik}/derhal-kapat`, { gerekce: dv[`r${x.kimlik}`] }).then(() => ({ uyari: 'Hesap kapatıldı.' })))}>Riskli Ayrılış: Hesabı Derhal Kapat</button></>}
          <button className="btn2 kucuk evet" disabled={Boolean(v.engel) || x.odeme_durumu !== 'Bekliyor'} onClick={() => void yap(() => istek(`/ayrilis/${x.kimlik}/tazminat`, {}).then(() => { yk(yt); return { uyari: 'Tazminat onaya gönderildi.' }; }))}>Tazminat Onayına Gönder (Genel Müdür Yardımcısı)</button></>}</div></td></tr>; })}</tbody></STablo></div>}
    </>}

    {kz.length > 0 && <Bolum b="İş Kazası Bildirimleri" />}
    {kz.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Özet</th><th>İşveren</th><th className="sut-dar">Son</th><th className="sut-dar" /></tr></thead>
    <tbody>{kz.map((x) => <tr key={x.olay_ref}><td data-ad="Özet"><b>{x.ozet}</b></td><td data-ad="İşveren">{x.ticari_unvan ?? x.isveren}</td><td data-ad="Son" className="sut-dar">{tarih(x.son_zaman)}</td><td className="sut-dar"><div className="dugmeler">
      {yt.isg && x.isveren === 'LGM' && !x.bilgi_gonderme_zamani && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/is-kazasi/${x.olay_ref}/bilgi-gonder`, {}).then(() => { yk(yt); return { uyari: 'Olay bilgisi gönderildi.' }; }))}>Olay Bilgisini Gönder (İnsan Kaynakları Uzmanı)</button>}
      {yt.isg && x.isveren !== 'LGM' && <button className="btn2 kucuk birincil cerceve" onClick={() => void yap(() => istek(`/is-kazasi/${x.olay_ref}/belge-iste`, {}).then(() => ({ uyari: 'Belge istendi.' })))}>Belge İste</button>}
      {yt.ik && x.isveren === 'LGM' && <button className="btn2 kucuk evet cerceve" onClick={() => void yap(() => istek(`/is-kazasi/${x.olay_ref}/sgk`, { tarih: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) }).then(() => { yk(yt); return { uyari: 'SGK bildirimi kaydedildi.' }; }))}>SGK Bildirimi Yapıldı</button>}
    </div></td></tr>)}</tbody></STablo></div>}
    <IsgKayitlari yap={yap} />
    <HesapBirlestirme yap={yap} />
  </>);
}

/** YG-1670: sağlık gözetimi (yalnız muayene tarihi ve sonuç) ve OSGB yazışma kaydı. İK yalnız sonuçları görür. */
function IsgKayitlari({ yap }: { yap: Yap }) {
  const [v, setV] = useState<{ isg: boolean; personel: { kimlik: string; ad_soyad: string }[]; gozetim: { kimlik: string; ad_soyad: string; muayene_tarihi: string; sonuc: string; sonraki_muayene: string | null }[]; osgb: { kimlik: string; yon: string; konu: string; tarih: string }[] } | null>(null);
  const [sg, setSg] = useState({ personel: '', tarih: '', sonuc: '', sonraki: '' }); const [os, setOs] = useState({ yon: "OSGB'den Gelen", konu: '', tarih: '' });
  const yk = () => istek<NonNullable<typeof v>>('/isg/kayitlar').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const tr = (x: string) => x.split('-').reverse().join('.');
  return <>
    <Bolum b="Sağlık Gözetimi" />
    
    {v.gozetim.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th className="sut-dar">Muayene Tarihi</th><th className="sut-dar">Sonuç</th><th className="sut-dar">Sonraki</th></tr></thead>
    <tbody>{v.gozetim.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Muayene Tarihi" className="sut-dar">{tr(x.muayene_tarihi)}</td><td data-ad="Sonuç" className="sut-dar"><em className={`rozet ${durumRenk(x.sonuc)}`}>{x.sonuc}</em></td><td data-ad="Sonraki" className="sut-dar">{x.sonraki_muayene ? tr(x.sonraki_muayene) : '—'}</td></tr>)}</tbody></STablo></div>}
    {v.isg && <>
      <label htmlFor="sg-p">Personel</label><select required id="sg-p" value={sg.personel} onChange={(e) => setSg({ ...sg, personel: e.target.value })}><option value="">Seçiniz</option>{v.personel.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select>
      <div className="iki-tarih"><div><label htmlFor="sg-t">Muayene Tarihi</label><input required id="sg-t" type="date" value={sg.tarih} onChange={(e) => setSg({ ...sg, tarih: e.target.value })} /></div><div><label htmlFor="sg-s">Sonraki Muayene</label><input id="sg-s" type="date" value={sg.sonraki} onChange={(e) => setSg({ ...sg, sonraki: e.target.value })} /></div></div>
      <label htmlFor="sg-r">Sonuç</label><select required id="sg-r" value={sg.sonuc} onChange={(e) => setSg({ ...sg, sonuc: e.target.value })}><option value="">Seçiniz</option><option>Çalışmaya Uygun</option><option>Çalışmaya Uygun Değil</option></select>
      <button className="btn2 birincil" disabled={!sg.personel || !sg.tarih || !sg.sonuc} onClick={() => void yap(() => istek('/isg/saglik-gozetimi', { ...sg, sonraki: sg.sonraki || undefined }).then(() => { setSg({ personel: '', tarih: '', sonuc: '', sonraki: '' }); void yk(); return { uyari: 'Sağlık gözetimi kaydedildi.' }; }))}>Kaydet</button>
      <Bolum b="OSGB Yazışmaları" />
      {v.osgb.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th className="sut-dar">Yön</th><th>Konu</th></tr></thead>
      <tbody>{v.osgb.map((x) => <tr key={x.kimlik}><td data-ad="Tarih" className="sut-dar">{tr(x.tarih)}</td><td data-ad="Yön" className="sut-dar"><em className="rozet lac">{x.yon}</em></td><td data-ad="Konu"><b>{x.konu}</b></td></tr>)}</tbody></STablo></div>}
      <label htmlFor="os-y">Yön</label><select id="os-y" value={os.yon} onChange={(e) => setOs({ ...os, yon: e.target.value })}><option>OSGB'den Gelen</option><option>OSGB'ye İletilen</option></select>
      <label htmlFor="os-k">Konu</label><input required id="os-k" value={os.konu} onChange={(e) => setOs({ ...os, konu: e.target.value })} />
      <label htmlFor="os-t">Tarih</label><input required id="os-t" type="date" value={os.tarih} onChange={(e) => setOs({ ...os, tarih: e.target.value })} />
      <button className="btn2 birincil" disabled={!os.konu.trim() || !os.tarih} onClick={() => void yap(() => istek('/isg/osgb', os).then(() => { setOs({ ...os, konu: '', tarih: '' }); void yk(); return { uyari: 'OSGB yazışması kaydedildi.' }; }))}>Kaydet</button>
    </>}
  </>;
}

type HbKisi = { kimlik: string; ad_soyad: string; e_posta: string };
type HbOzet = { ad: string; roller: string[]; acikDosyaGorevi: number; bekleyenKart: number; personelKarti: boolean };
/** YG-1244: mükerrer personel hesaplarını İnsan Kaynakları Uzmanı birleştirir; ana hesabı seçer, çelişen alanları görür, gerekirse geri alır. */
function HesapBirlestirme({ yap }: { yap: Yap }) {
  const [v, setV] = useState<{ kisiler: HbKisi[]; gecmis: { kimlik: string; ana: string; eski: string; gerekce: string; durum: string; zaman: string }[] } | null>(null);
  const [f, setF] = useState({ ana: '', eski: '', gerekce: '' }); const [on, setOn] = useState<{ ana: HbOzet; eski: HbOzet; celisenAlanlar: { alan: string; ana: string; eski: string }[] } | null>(null);
  const yukle = () => istek<NonNullable<typeof v>>('/hesap-birlestirme').then(setV).catch(() => setV(null));
  useEffect(() => { void yukle(); }, []);
  if (!v) return null;
  const sec = (k: 'ana' | 'eski', id: string) => { setF({ ...f, [k]: id }); setOn(null); };
  const S = (k: 'ana' | 'eski', et: string) => <><label htmlFor={`hb-${k}`}>{et}</label><select id={`hb-${k}`} value={f[k]} onChange={(e) => sec(k, e.target.value)}><option value="">Seçiniz</option>{v.kisiler.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad} · {x.e_posta}</option>)}</select></>;
  const O = (et: string, x: HbOzet) => <p>{et}: {x.ad} · Roller: {x.roller.join(', ') || '-'} · Açık dosya görevi: {x.acikDosyaGorevi} · Bekleyen iş: {x.bekleyenKart} · Personel kartı: {x.personelKarti ? 'Var' : 'Yok'}</p>;
  return <details className="ozet"><summary>Mükerrer Personel Hesabı Birleştirme</summary><Talimat b="Mükerrer Personel Hesabı Birleştirme" />
    {S('ana', 'Ana Hesap')}{S('eski', 'Mükerrer Hesap')}
    <div className="dugmeler"><button className="btn2 kucuk" disabled={!f.ana || !f.eski || f.ana === f.eski} onClick={() => void yap(() => istek<NonNullable<typeof on>>(`/hesap-birlestirme/onizleme?ana=${f.ana}&eski=${f.eski}`).then(setOn))}>Ön İzleme</button></div>
    {on && <>{O('Ana Hesap', on.ana)}{O('Mükerrer Hesap', on.eski)}
      {on.celisenAlanlar.length > 0 && <div className="not">Çelişen alanlar (ana hesaptaki değer kalır): {on.celisenAlanlar.map((c) => `${c.alan}: ${c.ana} / ${c.eski}`).join('; ')}</div>}
      <label htmlFor="hb-g">Gerekçe</label><input id="hb-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!f.gerekce.trim()} onClick={() => void yap(() => istek('/hesap-birlestirme', f).then(() => { setF({ ana: '', eski: '', gerekce: '' }); setOn(null); return yukle(); }))}>Birleştir</button></>}
    {v.gecmis.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ana Hesap</th><th>Mükerrer Hesap</th><th>Gerekçe</th><th>Durum</th><th>Tarih</th><th></th></tr></thead><tbody>{v.gecmis.map((g) => <tr key={g.kimlik}><td data-etiket="Ana Hesap">{g.ana}</td><td data-etiket="Mükerrer Hesap">{g.eski}</td><td data-etiket="Gerekçe">{g.gerekce}</td><td data-etiket="Durum">{g.durum}</td><td data-etiket="Tarih">{tarih(g.zaman)}</td>
      <td>{g.durum === 'Ana Kayda Bağlandı' && <button className="btn2 kucuk hayir cerceve" onClick={() => { const n = window.prompt('Geri alma gerekçesi'); if (n?.trim()) void yap(() => istek(`/hesap-birlestirme/${g.kimlik}/geri-al`, { gerekce: n }).then(yukle)); }}>Geri Al</button>}</td></tr>)}</tbody></STablo></div>}
  </details>;
}

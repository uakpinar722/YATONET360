import { virgulle } from './ceviri';
import { EksikSatiri, eksikAlanlar, ilkEksigeGit, type EksikAlan } from './Eksik';
import { DigerGirdi } from './DigerGirdi';
import { IlSecimi, IlceSecimi } from './ListeKutusu';
import { DurumSatiri, SonucSatiri, hataIletisi } from './DurumSatiri';
import { ResmiListeSecimi } from './ListeKutusu';
import { Aciklama, ay } from './Aciklama';
import { OnayKoduYardim } from './DenemeKodu';
import { FotografListesi } from './FotografListesi';
import { Blok } from './SiradakiAdim';
import { Bos } from './Bos';
import { IzinKapisi } from './Izinler';
import { STablo, durumRenk } from './SiraliTablo';
import { belgeGonder } from './api';
import { taslakTemizle, useTaslakDurum } from './taslak'; // TST-E
import { AD, AlanIzgara } from './AlanDeger';
import { eur, miktar, sayiOku, damga, digerAd, digerEksik } from './bicim';
import { ProsesLgm } from './Proses';
import { useEffect, useState } from 'react';
import { ApiHatasi, istek, type Ben } from './api';
import { BelgeSec } from './Kalite';
import { Bolum, Talimat } from './BolumAciklama';
import { Oncelik } from './Dosya';
import { SonTarih } from './SonTarih';
import { dugmeRenk } from './dugmeRenk';
import { KapaliBolum, bolumeGit } from './SiradakiAdim';
import { DestekBolumu, DigerBolum, DisAnaKabi, DosyaListesi, SiradakiIsiniz, kadar, type DisIs, type DisSatir } from './DisAna';
import { AcilDugmesi } from './Portal';
import { konumaGit } from './DosyaBag';
import { isEmriAdli } from './Yazim';

// EKS-3: Blok ortak bileşendir (SiradakiAdim.tsx); dosya ayrıntısında kapalı açılır kutu olur, başka yerde eskisi gibi başlık ve kutudur.
const tarih = (s: string | null) => (s ? s.split('-').reverse().join('.') : '—');
const sayi = (x: string) => sayiOku(x);
function useYap(yenile: () => unknown) {
  const [hata, setHata] = useState(''); const [not_, setNot] = useState(''); const [uy, setUy] = useState(''); // İş 6 (CEO 01.01.2027): sunucu uyarısı sarı dikkat satırıdır
  const yap = async (f: () => Promise<unknown>, t?: string) => { setHata(''); setNot(''); setUy(''); try { const r = await f(); const u = (r as { uyari?: string } | undefined)?.uyari; if (u) setUy(u); else if (t) setNot(t); await yenile(); } /* BKD-1: sunucunun uyarısı varsa o yazılır (DosyaEk useYap ile aynı) */ catch (x) { setHata((x as Error).message); } };
  const Mesaj = () => <SonucSatiri hata={hata} m={not_} uyari={uy} />; // DRM-1: hata kırmızı engel, sonuç yeşil tamam, uyarı sarı dikkat
  return { yap, Mesaj };
}

interface TesisV {
  kurulus: string;
  bekleyen: { kimlik: string; tur: string; hedef_tarih: string; aciklama: string | null; yat_adi: string; tam_boy_m: string | null; yat_turu: string | null }[];
  takvim: { kimlik: string; tur: string; hedef_tarih: string; tesis_izin_no: string | null; yat_adi: string }[];
  yatlar: { dosya: string; yat_adi: string; teslim: string | null; serbest_birakma_kodu: string | null }[];
  kayitlar: { kimlik: string; tur: string; baslik: string }[];
  faturalar: { kimlik: string; fatura_no: string; tarih: string; kalem: string; kalem_diger?: string | null; gun: number | null; tutar_eur: string; durum: string }[];
}

/** YG-1575, YG-1576 A8 Tesis: firma unvanı, müşteri fiyatı, firma maliyeti ve teknik dosya yoktur; dil naziktir. */
export function TesisAna({ ben }: { ben: Ben }) {
  const [v, setV] = useState<TesisV | null>(null); const [iz, setIz] = useState<Record<string, string>>({}); const [g, setG] = useState<Record<string, string>>({});
  const [k, setK] = useState({ tur: 'Tesis Kuralı', baslik: '', belge: '' }); const [f, setF] = useState({ talep: '', no: '', tarih: '', kalem: 'Çekek', kalemDiger: '', gun: '', tutar: '', belge: '' });
  const yukle = () => istek<TesisV>('/tesis-portal/ana').then(setV);
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yap(yukle); }, []);
  if (!v) return <Mesaj />;
  // K28 (CEO 01.01.2027): dört bölüm. Sıradaki İşiniz: yanıt bekleyen izin talepleri (yanıt formları listenin altında); İşlerim: onaylı planlı işler ve
  // tesisteki yatların teslim durumu (teslim onayı bekleyen yatta Teslim Talebi düğmesi); Destek (7/24 ve Acil Durum Bildir); Diğer: Faturalar, Tesis Kuralları ve Tarife.
  // Durum Sayıları kaldırıldı (aynı sayılar listelerde görünür). Tesis dosya numarasını görmez; iş yat adıyla yazılır. Üslup saygılı iş ortağı dilidir.
  const teslimBek = v.yatlar.filter((y) => !y.teslim);
  const teslimTalebi = (dosya: string) => void yap(() => istek(`/tesis-portal/dosya/${dosya}/teslim-talebi`, {}), 'Teslim talebiniz iletildi.');
  const isler: DisIs[] = v.bekleyen.map((t) => ({ anahtar: t.kimlik, beklenen: `${t.yat_adi} · ${t.tur} talebine ${tarih(t.hedef_tarih)} hedef tarihinden önce yanıtınızı rica ederiz.`, dugme: 'Talebi Yanıtla', tikla: () => bolumeGit(`tb-${t.kimlik}`) }));
  const satirlar: DisSatir[] = [
    ...v.yatlar.map((y) => ({ anahtar: `y-${y.dosya}`, dosyaNo: '', yat: y.yat_adi, ust: 'Teslim veya Taşıma', durum: y.teslim ? 'Teslim Onaylandı' : 'Teslim Onayı Bekleniyor', renk: y.teslim ? 'yesil' : 'gri',
      cumle: y.teslim ? `Teslim onayı verilmiştir. Onay Kodu: ${y.serbest_birakma_kodu ?? '—'}` : 'LGM teslim onayını bekliyoruz; dilerseniz teslim talebinizi iletebilirsiniz.',
      ...(y.teslim ? {} : { ac: () => teslimTalebi(y.dosya), acAd: 'Teslim Talebi' }) })),
    ...v.takvim.map((t) => ({ anahtar: `t-${t.kimlik}`, dosyaNo: '', yat: t.yat_adi, ust: `${t.tur} · Hedef Tarih: ${tarih(t.hedef_tarih)}`, durum: 'Onaylı', renk: 'yesil', cumle: t.tesis_izin_no ? `İzin No: ${t.tesis_izin_no}` : 'Planlı iş onaylıdır.' })),
  ];
  return (
    <DisAnaKabi ad={ben.adSoyad}>
      <Mesaj />
      <SiradakiIsiniz isler={isler} bos={teslimBek.length ? 'Şu an yanıtınızı bekleyen bir talep bulunmuyor. Tesisinizdeki yatların teslim durumunu aşağıdaki İşlerim listesinden izleyebilirsiniz.' : 'Şu an yanıtınızı bekleyen bir talep bulunmuyor. LGM tesisinizle ilgili bir talep gönderdiğinde burada görünür ve size bildirim gönderilir.'}
        ek={v.bekleyen.length > 0 && <Blok baslik="Bekleyen İşlerim">
        {v.bekleyen.map((t) => (
          <div className="soru" id={`tb-${t.kimlik}`} key={t.kimlik}>
            <span><b className="koyu">{t.tur}</b> · {t.yat_adi} · {t.yat_turu ?? '—'}{t.tam_boy_m ? ` · ${Number(t.tam_boy_m).toLocaleString('tr-TR')} m` : ''} · {tarih(t.hedef_tarih)}</span>
            {t.aciklama && <div>{t.aciklama}</div>}
            {t.tur === 'Çalışma İzni' && <><label htmlFor={`ti-${t.kimlik}`}>Verdiğiniz İznin Numarası</label><input id={`ti-${t.kimlik}`} value={iz[t.kimlik] ?? ''} onChange={(e) => setIz({ ...iz, [t.kimlik]: e.target.value })} /></>}{/* YG-1339 */}
            <button className="btn evet" onClick={() => void yap(() => istek(`/tesis-portal/talep/${t.kimlik}/yanit`, { izin: true, izinNo: iz[t.kimlik] }), 'Yanıtınız iletildi.')}>İzin Ver</button>
            <label htmlFor={`tg-${t.kimlik}`}>Gerekçe</label><input id={`tg-${t.kimlik}`} value={g[t.kimlik] ?? ''} onChange={(e) => setG({ ...g, [t.kimlik]: e.target.value })} />
            <button className="btn hayir" onClick={() => void yap(() => istek(`/tesis-portal/talep/${t.kimlik}/yanit`, { izin: false, gerekce: g[t.kimlik] }), 'Yanıtınız iletildi.')}>İzin Verme</button>
          </div>
        ))}
        </Blok>} />
      <DosyaListesi baslik="İşlerim" satirlar={satirlar} bos="Tesisinizde planlanmış bir iş bulunmuyor. LGM tesisinizde bir iş planladığında burada görünür." />
      <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Tesisinizde acil bir durum olduğunda aşağıdaki Acil Durum Bildir düğmesini kullanabilirsiniz." acil={<AcilDugmesi sade />} />
      <DigerBolum ogeler={[
        { ad: 'Faturalar', icerik: <div id="ts-fatura">
        {v.faturalar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Fatura No</th><th className="sut-dar">Tarih</th><th>Kalem</th><th className="sayi">Gün</th><th className="tutar">Tutar</th><th className="sut-dar">Durum</th></tr></thead><tbody>{v.faturalar.map((x) => <tr key={x.kimlik}><td data-ad="Fatura No" className="sut-dar"><b>{x.fatura_no}</b></td><td data-ad="Tarih" className="sut-dar">{tarih(x.tarih)}</td><td data-ad="Kalem">{digerAd(x.kalem, x.kalem_diger)}</td><td data-ad="Gün" className="sayi">{x.gun ? `${x.gun} Gün` : '—'}</td><td data-ad="Tutar" className="tutar">{eur(x.tutar_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div>}
        <label htmlFor="tf-t">İş</label><select id="tf-t" value={f.talep} onChange={(e) => setF({ ...f, talep: e.target.value })}><option value="">Seçiniz</option>{v.takvim.map((t) => <option key={t.kimlik} value={t.kimlik}>{t.yat_adi} · {t.tur}</option>)}</select>
        <div className="iki-tarih"><div><label htmlFor="tf-n">Fatura No</label><input id="tf-n" value={f.no} onChange={(e) => setF({ ...f, no: e.target.value })} /></div><div><label htmlFor="tf-d">Fatura Tarihi</label><input id="tf-d" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} /></div></div>
        <div className="iki-tarih"><div><label htmlFor="tf-k">Kalem</label><select id="tf-k" value={f.kalem} onChange={(e) => setF({ ...f, kalem: e.target.value })}>{['Çekek', 'Barınma', 'Bekleme ve Muhafaza', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="tf-kd" secim={f.kalem} deger={f.kalemDiger ?? ''} degis={(v) => setF({ ...f, kalemDiger: v })} ad="Kalem" satirsiz /></div>
        <div><label htmlFor="tf-u">Tutar (EUR)</label><input id="tf-u" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /></div></div>
        {f.kalem === 'Bekleme ve Muhafaza' && <><label htmlFor="tf-g">Gün</label><input id="tf-g" inputMode="numeric" value={f.gun} onChange={(e) => setF({ ...f, gun: e.target.value })} /></>}
        <BelgeSec ad="Fatura Belgesi" bagTuru="Kuruluş" bagKimligi={v.kurulus} deger={f.belge} sec={(x) => setF({ ...f, belge: x })} />
        <EksikSatiri eylem="Fatura gönderilemez" eksik={[digerEksik(f.kalem, f.kalemDiger) && 'Kalem (Diğer) açıklaması', !f.belge && 'Fatura Belgesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!f.belge || digerEksik(f.kalem, f.kalemDiger)} onClick={() => void yap(() => istek('/tesis-portal/fatura', { ...f, tutar: sayi(f.tutar), gun: f.gun ? Number(f.gun) : undefined }), 'Faturanız kaydedildi.')}>Fatura Gönder</button>
      </div> },
        { ad: 'Tesis Kuralları ve Tarife', icerik: <>
        {v.kayitlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th>Başlık</th></tr></thead><tbody>{v.kayitlar.map((x) => <tr key={x.kimlik}><td data-ad="Tür" className="sut-dar"><b>{x.tur}</b></td><td data-ad="Başlık">{x.baslik}</td></tr>)}</tbody></STablo></div>}
        <div className="yan"><label htmlFor="tk-t">Tür</label><select id="tk-t" value={k.tur} onChange={(e) => setK({ ...k, tur: e.target.value })}>{['Tesis Kuralı', 'Tarife'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="tk-b">Başlık</label><input id="tk-b" value={k.baslik} onChange={(e) => setK({ ...k, baslik: e.target.value })} /></div>
        <BelgeSec ad="Kural veya Tarife Belgesi" bagTuru="Kuruluş" bagKimligi={v.kurulus} deger={k.belge} sec={(x) => setK({ ...k, belge: x })} />
        <EksikSatiri eylem="Belge yüklenemez" eksik={[!k.belge && 'Kural veya Tarife Belgesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!k.belge} onClick={() => void yap(() => istek('/tesis-portal/kayit', k), 'Belgeniz kaydedildi.')}>Yükle</button>
      </> },
      ]} />
    </DisAnaKabi>
  );
}

interface TedarikciV {
  kurulus: string;
  talepler: { kimlik: string; talep_no: string; son_zaman: string; durum: string; kalemler: { kimlik: string; urun_tanimi: string; uretici_parca_no: string | null; miktar: string; birim: string; birim_fiyat_eur: string | null; teslim_suresi_gun: number | null }[] }[];
  siparisler: { kimlik: string; siparis_no: string; statu: string; kdv_haric_eur: string; teslim_tarihi: string; teslim_yeri: string; tedarikci_kabul: string | null; tedarikci_teslim_tarihi: string | null; sevk_var: boolean; fatura_kuru?: { tarih: string; kur: number; kurTarihi: string } | null; kalemler: { urun_tanimi: string; uretici_parca_no: string; miktar: string; birim: string; birim_bedel_eur: string }[] }[];
  faturalar: { kimlik: string; fatura_no: string; tarih: string; tutar_eur: string; siparis_no: string; eslestirme: string | null; vade: string; odeme_durumu: string }[];
}

/** YG-1577, YG-298 A9 Tedarikçi: yalnız kendi teklif ve siparişleri; müşteri kimliği yoktur. */
interface KurumHesapV { kurum: { kimlik: string; sicil_no: string; ticari_unvan: string; kayit_rolu: string; kayit_rolleri?: string[]; kurumsal_eposta: string | null; kurumsal_telefon: string | null; il: string | null; ilce: string | null }; kullanicilar: { kimlik: string; ad_soyad: string; e_posta: string; cep_telefonu: string | null; hesap_durumu: string; ben: boolean }[]; talepler: { kimlik: string; ad_soyad: string; eposta: string; durum: string }[]; bankalar: { kimlik: string; iban: string; durum: string }[]; bilgiTalepleri: { kimlik: string; alan: string; yeni_deger: string; durum: string }[]; itiraz: { durum: string } | null; itirazEdilebilir: boolean }
interface Cari { satirlar: { hakedis_no: string; is_emri_no: string; tur: string; bu_donem_brut: string; kesinti: string; net: string; statu: string; firma_fatura_no: string | null; planlanan_tarih: string | null; talimat: string | null; tahsilat_tarihi: string | null }[]; acikNet: number }
/** YG-1574: gün başına kayıt; zorunlu alanlar dolmadan Günü Kapat çalışmaz. */
/** T3-133: tarih verilirse önceki günden açık kalan kayıt, mevcut içeriğiyle açılır ve kendi tarihiyle kapatılır. */
export function GunlukKayit({ isEmri, yap, tarih: gun, ilk }: { isEmri: string; yap: (f: () => Promise<any>, t?: string) => Promise<any>; tarih?: string; ilk?: AcikGunluk }) {
  const TK = `gunluk:${isEmri}${gun ? `:${gun}` : ''}`; const [f, setF] = useTaslakDurum(TK, 'f', { faaliyet: ilk?.faaliyet ?? '', olcumler: ilk?.olcumler ?? '', engel: ilk?.engel ?? '', sonrakiPlan: ilk?.sonraki_plan ?? '', sorumlu: ilk?.sorumlu ?? '', sahaDuzeni: ilk?.saha_duzeni ?? '' }); const [fot, setFot] = useState<string[]>(ilk?.fotograflar ?? []); // TST-E
  const [konum, setKonum] = useState<{ enlem: number; boylam: number } | null>(null); const [fm, setFm] = useState('');
  // YG-493, YG-500 (KVKK-1): konum yalnız kullanıcı "Konumumu Kaydet"e dokununca ve AYD-KONUM aydınlatmasıyla verilen izinle alınır.
  const konumAl = () => navigator.geolocation?.getCurrentPosition((p) => setKonum({ enlem: p.coords.latitude, boylam: p.coords.longitude }), () => setFm(hataIletisi('Konum alınamadı.')), { timeout: 10000, maximumAge: 60_000 });
  // ZOR-1: Günü Kapat için eksik alanlar adıyla; eksikle basılınca ilk eksik alana gidilir.
  const alanlar: EksikAlan[] = [{ ad: 'Yapılan Faaliyet', id: `gl-f-${isEmri}`, dolu: Boolean(f.faaliyet.trim()) }, { ad: 'Fotoğraf', id: `gl-foto-${isEmri}`, dolu: fot.length > 0 }, { ad: 'Ölçümler', id: `gl-o-${isEmri}`, dolu: Boolean(f.olcumler.trim()) }, { ad: 'Engel', id: `gl-e-${isEmri}`, dolu: Boolean(f.engel.trim()) }, { ad: 'Sonraki Plan', id: `gl-p-${isEmri}`, dolu: Boolean(f.sonrakiPlan.trim()) }, { ad: 'Sorumlu', id: `gl-s-${isEmri}`, dolu: Boolean(f.sorumlu.trim()) }];
  const eksik = eksikAlanlar(alanlar).map((a) => a.ad);
  const kaydet = (kapat: boolean) => { if (kapat && ilkEksigeGit(alanlar)) { setFm(hataIletisi(`Günü kapatmak için eksik: ${virgulle(eksik)}.`)); return; } void yap(() => istek(`/firma-portal/is-emri/${isEmri}/gunluk`, { ...f, fotograflar: fot, kapat, ...(gun ? { tarih: gun } : {}), ...(konum ?? {}) }).then((x) => { taslakTemizle(TK); return x; }), kapat ? 'Gün kapatıldı.' : 'Kayıt saklandı.'); };
  const fotoCek = async (d: File) => {
    const q = new URLSearchParams({ ad: `Günlük Fotoğrafı ${new Date().toLocaleString('tr-TR')}`, tur: 'Saha Fotoğrafı', bagTuru: 'İş Emri', bagKimligi: isEmri, kaynak: 'Sistem', dosya: d.name || 'foto.jpg', kamera: '1', ...(konum ? { enlem: String(konum.enlem), boylam: String(konum.boylam) } : {}) });
    const rn = window.ReactNativeWebView;
    if (rn && !navigator.onLine) { // YG-494: çevrim dışında fotoğraf cihazın şifreli kuyruğuna alınır
      const veri = await new Promise<string>((c) => { const r = new FileReader(); r.onload = () => c(String(r.result).split(',')[1] ?? ''); r.readAsDataURL(d); });
      rn.postMessage(JSON.stringify({ tur: 'foto-kuyruk', sorgu: q.toString(), tip: d.type || 'image/jpeg', veri })); setFm('Fotoğraf cihazda şifreli olarak saklandı; bağlantı gelince yüklenecek.'); return;
    }
    const r = await belgeGonder(q, d); const j = await r.json().catch(() => ({})); if (!r.ok) { setFm(hataIletisi(j.hata ?? 'Fotoğraf yüklenemedi.')); return; }
    setFot([...fot, j.belge]); setFm('Fotoğraf eklendi.');
  };
  return (
    <Blok baslik={gun ? `Günlük Kayıt · ${gun.split('-').reverse().join('.')}` : 'Günlük Kayıt'}>
      {gun && <div className="not">Bu kayıt önceki günden açık kaldı. Eksik alanları tamamlayıp Günü Kapat ile kapatınız; kayıt kendi tarihinde kalır.</div>}
      <div className="form-ipucu">* işaretli alanlar günü kapatmak için zorunludur; ölçüm veya engel yoksa "Yok" yazınız.</div>
      <label htmlFor={`gl-f-${isEmri}`}>Yapılan Faaliyet</label><input required id={`gl-f-${isEmri}`} value={f.faaliyet} onChange={(e) => setF({ ...f, faaliyet: e.target.value })} />
      <FotografListesi id={`gl-foto-${isEmri}`} etiket="Günlük Fotoğrafları *" degerler={fot} degis={setFot} bagTuru="İş Emri" bagKimligi={isEmri} tur="İş Emri Kanıtı" />{/* FOT-1; çevrimdışı kuyruklu çekim aşağıdaki Fotoğraf Çek ile sürer */}
      <IzinKapisi tur="Kamera"><label htmlFor={`gl-k-${isEmri}`}>Fotoğraf Çek</label><input id={`gl-k-${isEmri}`} type="file" accept="image/*" capture="environment" onChange={(e) => { const d = e.target.files?.[0]; e.target.value = ''; if (d) void fotoCek(d); }} /></IzinKapisi>
      <SonucSatiri m={fm} />{konum ? <div className="not">Konum kayda eklenecek.</div> : <IzinKapisi tur="Konum"><button className="btn2 kucuk birincil" onClick={konumAl}>Konumumu Kaydet</button></IzinKapisi>}
      <label htmlFor={`gl-o-${isEmri}`}>Ölçümler</label><input required id={`gl-o-${isEmri}`} value={f.olcumler} onChange={(e) => setF({ ...f, olcumler: e.target.value })} />
      <label htmlFor={`gl-e-${isEmri}`}>Engel</label><input required id={`gl-e-${isEmri}`} value={f.engel} onChange={(e) => setF({ ...f, engel: e.target.value })} />
      <label htmlFor={`gl-p-${isEmri}`}>Bir Sonraki Çalışma Günü Planı</label><input required id={`gl-p-${isEmri}`} value={f.sonrakiPlan} onChange={(e) => setF({ ...f, sonrakiPlan: e.target.value })} />
      <label htmlFor={`gl-s-${isEmri}`}>Sorumlu</label><input required id={`gl-s-${isEmri}`} value={f.sorumlu} onChange={(e) => setF({ ...f, sorumlu: e.target.value })} />
      <label htmlFor={`gl-d-${isEmri}`}>Saha Düzeni (Saha Koordinatörü atanmamışsa zorunlu; düzenliyse "Uygun")</label><input id={`gl-d-${isEmri}`} value={f.sahaDuzeni} onChange={(e) => setF({ ...f, sahaDuzeni: e.target.value })} />
      <EksikSatiri eksik={eksik} eylem="Gün kapatılamaz" alanlar={alanlar} />
      <div className="dugmeler"><button className="btn2 birincil" onClick={() => kaydet(false)}>Kaydı Sakla</button><button className="btn evet" onClick={() => kaydet(true)}>Günü Kapat</button></div>
    </Blok>
  );
}

/** YG-420: öngörülen gecikme nedeni ve yeni tahmini bitiş tarihiyle LGM'ye bildirilir. */
export function GecikmeBildirimi({ isEmri, yap }: { isEmri: string; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [n, setN] = useState(''); const [t, setT] = useState('');
  return <div className="ozet" data-t="gecikme-bildirimi"><b>Gecikme Bildirimi</b>
    <label htmlFor={`gc-n-${isEmri}`}>Gecikme Nedeni</label><ResmiListeSecimi required id={`gc-n-${isEmri}`} liste="LST_GECIKME_NEDENI" deger={n} degis={setN} />{/* SEC-1 */}
    <label htmlFor={`gc-t-${isEmri}`}>Yeni Tahmini Bitiş Tarihi</label><input required id={`gc-t-${isEmri}`} type="date" value={t} onChange={(e) => setT(e.target.value)} />
    <button className="btn2 kucuk ertele" disabled={!n.trim() || !t} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/gecikme`, { neden: n, yeniTarih: t }), 'Gecikme bildirildi.').then(() => { setN(''); setT(''); })}>Gecikmeyi Bildir</button></div>;
}

interface AcikGunluk { kimlik: string; tarih: string; is_emri: string; is_emri_no: string; faaliyet?: string | null; fotograflar?: string[] | null; olcumler?: string | null; engel?: string | null; sonraki_plan?: string | null; sorumlu?: string | null; saha_duzeni?: string | null }
/** S1-051 (K28): iş emrindeki "Günlük Kayıt Gir" düğmesi seçilecek iş emrini bu anahtarla bırakır; Günlük Kayıt sayfası açılınca o iş emrinin formu açık gelir. */
export const GUNLUK_SEC = 'gunluk-is-emri';
const gunlukSecimi = () => { try { const x = sessionStorage.getItem(GUNLUK_SEC); if (x) sessionStorage.removeItem(GUNLUK_SEC); return x ?? ''; } catch { return ''; } };
/** A7 Çözüm Ortağı alt menüsü: açık kayıtlar ve aktif iş emirleri. */
export function GunlukSayfasi() {
  const [v, setV] = useState<{ acik: AcikGunluk[]; aktif: { kimlik: string; is_emri_no: string; bugun: string | null }[]; baslamamis?: { kimlik: string; is_emri_no: string; statu: string }[] } | null>(null); const [sec, setSec] = useState(gunlukSecimi);
  const [eski, setEski] = useState<AcikGunluk | null>(null); const bugunT = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const eskiAcik = (v?.acik ?? []).filter((x) => x.tarih < bugunT);
  const yukle = () => istek<NonNullable<typeof v>>('/firma-portal/gunluk').then(setV);
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yap(yukle); }, []);
  return (
    <>
      <h1>Günlük Kayıt</h1><Mesaj />
      {v && <>
        {/* T3-133: önceki günlerden açık kalan kayıt "Tamamla ve Kapat" ile kendi tarihinde kapatılır; bugünün açık kaydı aşağıdaki tabloda. */}
        {eskiAcik.length > 0 && <Blok baslik="Kapatılmamış Günlük Kayıtlar">{eskiAcik.map((x) => <div key={x.kimlik} className="uyari">⚠ {isEmriAdli(x.is_emri_no) /* İŞE-1 */} · {tarih(x.tarih)} <button className="btn2 kucuk birincil" onClick={() => { setSec(''); setEski(x); }}>Tamamla ve Kapat</button></div>)}</Blok>}
        {eski && eskiAcik.some((x) => x.kimlik === eski.kimlik) && <GunlukKayit key={eski.kimlik} isEmri={eski.is_emri} tarih={eski.tarih} ilk={eski} yap={yap} />}
        <Blok baslik="Aktif İş Emirleri">
          {/* S2-044, S1-052 (K27): ana ekrandaki İşlerim ile aynı iş emirleri; henüz başlamamış olanlar "İş Başlayınca" rozetiyle listelenir. */}
          {v.aktif.length === 0 && !(v.baslamamis ?? []).length && <Bos m="Günlük kayıt girilecek iş emriniz bulunmamaktadır." adim="Size gönderilen iş emirleri Ana Sayfa'daki İşlerim listesinde görünür; iş başladığında günlük kaydı buradan girmenizi rica ederiz." />}
          {(v.baslamamis ?? []).length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Henüz Başlamamış İş Emri</th><th className="sut-dar">Durum</th><th className="sut-dar">Günlük Kayıt</th></tr></thead><tbody>{v.baslamamis!.map((x) => <tr key={x.kimlik}><td data-ad="Henüz Başlamamış İş Emri"><b>{x.is_emri_no}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td><td data-ad="Günlük Kayıt" className="sut-dar"><em className="rozet gri">İş Başlayınca</em></td></tr>)}</tbody></STablo></div>}
          {v.aktif.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>İş Emri</th><th className="sut-dar">Bugün</th><th className="sut-dar" /></tr></thead>
          <tbody>{v.aktif.map((x) => <tr key={x.kimlik}><td data-ad="İş Emri"><b>{x.is_emri_no}</b></td><td data-ad="Bugün" className="sut-dar">{x.bugun ? <em className="rozet lac">{x.bugun}</em> : <em className="rozet sari">Kayıt Yok</em>}</td><td className="sut-dar">{x.bugun === 'Kapatıldı' ? <span className="not">Bugünün kaydı kapandı; yarın girilir.</span> : <button className="btn2 kucuk birincil" onClick={() => { setEski(null); setSec(x.kimlik); }}>Kayıt Gir</button>}{/* TST2-20 */}</td></tr>)}</tbody></STablo></div>}
        </Blok>
        {sec && <GunlukKayit key={sec} isEmri={sec} yap={yap} />}
      </>}
    </>
  );
}

/** YG-1430, YG-404, YG-417: firma tedariki parça ve teslim talebi; kabulü LGM verir. */
export function ParcaVeTeslim({ isEmri, yap }: { isEmri: string; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [l, setL] = useState<{ kimlik: string; urun_tanimi: string; parca_no: string; lot_no: string; kabul_karari: string | null }[]>([]); const [p, setP] = useState({ urun: '', parcaNo: '', miktar: '', birim: 'adet', lot: '' }); const [b, setB] = useState(''); const [ts, setTs] = useState<boolean | null>(null); const [tpl, setTpl] = useState<{ tarih: string; kisa_form: boolean; katilimcilar: string; konusulanlar: string } | null>(null);
  const yukle = () => Promise.all([istek<typeof l>(`/firma-portal/is-emri/${isEmri}/parca`).then(setL), istek<{ teslimOnayi: boolean }>(`/firma-portal/is-emri/${isEmri}/teslim-durumu`).then((x) => setTs(x.teslimOnayi)), istek<typeof tpl>(`/firma-portal/is-emri/${isEmri}/baslangic-toplantisi`).then(setTpl)]);
  useEffect(() => { void yukle().catch(() => undefined); }, [isEmri]);
  return (
    <>
      <Blok baslik="Parça Girişi">
        {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ürün</th><th className="sut-dar">Parça No</th><th className="sut-dar">Lot</th><th className="sut-dar">Kabul Kararı</th></tr></thead><tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Ürün"><b>{x.urun_tanimi}</b></td><td data-ad="Parça No" className="sut-dar">{x.parca_no}</td><td data-ad="Lot" className="sut-dar">{x.lot_no}</td><td data-ad="Kabul Kararı" className="sut-dar"><em className={`rozet ${durumRenk((x.kabul_karari ?? 'Kontrol Bekliyor'))}`}>{(x.kabul_karari ?? 'Kontrol Bekliyor')}</em></td></tr>)}</tbody></STablo></div>}
        <label htmlFor={`pg-u-${isEmri}`}>Ürün</label><input id={`pg-u-${isEmri}`} value={p.urun} onChange={(e) => setP({ ...p, urun: e.target.value })} />
        <label htmlFor={`pg-n-${isEmri}`}>Parça No</label><input id={`pg-n-${isEmri}`} value={p.parcaNo} onChange={(e) => setP({ ...p, parcaNo: e.target.value })} />
        <div className="iki-tarih"><div><label htmlFor={`pg-m-${isEmri}`}>Parça Miktarı</label><input id={`pg-m-${isEmri}`} inputMode="decimal" value={p.miktar} onChange={(e) => setP({ ...p, miktar: e.target.value })} /></div><div><label htmlFor={`pg-b-${isEmri}`}>Birim</label><ResmiListeSecimi id={`pg-b-${isEmri}`} liste="LST_OLCU_BIRIMI" deger={p.birim} degis={(x) => setP({ ...p, birim: x })} />{/* SEC-1 */}</div></div>
        <label htmlFor={`pg-l-${isEmri}`}>Lot No</label><input id={`pg-l-${isEmri}`} value={p.lot} onChange={(e) => setP({ ...p, lot: e.target.value })} />
        <BelgeSec ad="İrsaliye veya Sertifika" bagTuru="İş Emri" bagKimligi={isEmri} deger={b} sec={setB} />
        <EksikSatiri yan eylem="Parça girişi kaydedilemez" eksik={[!b && 'İrsaliye veya Sertifika'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!b} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/parca`, { ...p, miktar: sayiOku(p.miktar, false), belge: b }).then(() => { setB(''); setP({ urun: '', parcaNo: '', miktar: '', birim: 'adet', lot: '' }); return yukle(); }), 'Parça girişi kontrole gönderildi.')}>Parça Girişini Kaydet</button>
      </Blok>
      {tpl && <Blok baslik="Başlangıç Toplantısı"><div>{tarih(tpl.tarih)}{tpl.kisa_form ? ' · Kısa Form' : ''} · {tpl.katilimcilar}</div><div>{tpl.konusulanlar}</div></Blok>}
      <Blok baslik="Teslim">
        <div className={ts ? 'not' : 'uyari'}>{ts ? 'Teslim Onayı Verildi.' : '⚠ LGM teslim onayını beklemenizi rica ederiz; yat, anahtar ve evrak bu onaydan önce teslim edilmez.'}</div>
        <button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/teslim-talebi`, {}), 'Teslim talebiniz iletildi.')}>Teslim Talebi</button>
      </Blok>
    </>
  );
}

interface SahaV { zarfAcik?: boolean; yetki?: { parcaKarar: boolean; yenidenBaslat: boolean; toplanti: boolean; sapma: boolean; teshis: boolean; denetim: boolean }; teshisiBelirsiz: boolean; statu: string; toplanti: { tarih: string; kisa_form: boolean; katilimcilar: string } | null; gunlukler: { kimlik: string; tarih: string; faaliyet: string | null; engel: string | null; durum: string; saha_duzeni?: string | null }[]; sahaDuzeniSorumlusu?: string; parcalar: { kimlik: string; urun_tanimi: string; parca_no: string; lot_no: string; kabul_karari: string | null }[]; sapmalar: { kapatir?: boolean; kimlik: string; tur: string; aciklama: string; karar: string; durum: string; hedef_tarih: string | null }[]; bulgular: { kimlik: string; sinif: string; aciklama: string }[]; testler?: { kimlik: string; test_no: string; test_grubu: string; sonuc: string | null }[]; dosyaBulgulari?: { kimlik: string; bulgu_no: string; aciklama: string }[]; }
/** YG-379, YG-786, Ek I §7.5: LGM saha kayıtları; karneye kayıtlardan yansır. */
/** IEK-1 (CEO 31.12.2026): acik verilirse panel dışarıdan açılır (iş emri kartındaki Saha Kayıtları düğmesi); verilmezse kendi düğmesiyle açılır. */
export function SahaKayitlari({ isEmri, acik }: { isEmri: string; acik?: boolean }) {
  const [v, setV] = useState<SahaV | null>(null); const [s, setS] = useTaslakDurum(`sapma:${isEmri}`, 's', { tur: 'Yöntem', aciklama: '', karar: 'Düzeltme', firmaKaynakli: false, isgIhlali: false, onaysizEkIs: false, ekTest: '', zarfGenisledi: false, bulgu: '' }); /* TST-E */ const [d, setD] = useState({ sinif: 'Minör', aciklama: '', hedef: '' }); const [be, setBe] = useState(''); const [ac, setAc] = useState(false); const [hedef, setHedef] = useState(''); const [kk, setKk] = useState<Record<string, string>>({}); const [gv, setGv] = useState(''); const [tp, setTp] = useState({ tarih: '', katilimcilar: '', konusulanlar: '', kisaForm: false });
  const yukle = () => istek<SahaV>(`/is-emri/${isEmri}/saha-kayitlari`).then(setV);
  const zarf = s.tur === 'Kapsam' && s.zarfGenisledi; // T3-142: yalnız görünen alanlar gönderilir
  const { yap, Mesaj } = useYap(yukle);
  const gorunur = acik ?? ac;
  useEffect(() => { if (gorunur) void yap(yukle); }, [gorunur]);
  if (!gorunur) return acik === undefined ? <button className="btn2 kucuk birincil" onClick={() => setAc(true)}>Saha Kayıtları</button> : null;
  return (
    <div className="tam"><Mesaj />
      {v && <>
        {v.sahaDuzeniSorumlusu && <Aciklama>{`Saha düzeninden sorumlu: ${ay(v.sahaDuzeniSorumlusu)}`}</Aciklama>}
        {v.gunlukler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th>Faaliyet</th><th>Engel</th><th>Saha Düzeni</th><th className="sut-dar">Durum</th></tr></thead><tbody>{v.gunlukler.map((x) => <tr key={x.kimlik}><td data-ad="Tarih" className="sut-dar"><b>{tarih(x.tarih)}</b></td><td data-ad="Faaliyet">{x.faaliyet ?? '—'}</td><td data-ad="Engel">{x.engel || '—'}</td><td data-ad="Saha Düzeni">{x.saha_duzeni || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div>}
        {v.parcalar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ürün</th><th className="sut-dar">Parça No</th><th className="sut-dar">Lot</th><th className="sut-dar">Kabul Kararı</th><th className="sut-dar" /></tr></thead>
        <tbody>{v.parcalar.map((x) => <tr key={x.kimlik}><td data-ad="Ürün"><b>{x.urun_tanimi}</b></td><td data-ad="Parça No" className="sut-dar">{x.parca_no}</td><td data-ad="Lot" className="sut-dar">{x.lot_no}</td><td data-ad="Kabul Kararı" className="sut-dar"><em className={`rozet ${durumRenk(x.kabul_karari ?? 'Kontrol Bekliyor')}`}>{x.kabul_karari ?? 'Kontrol Bekliyor'}</em></td><td className="sut-dar">{!x.kabul_karari && v.yetki?.parcaKarar && ['Kabul', 'Koşullu Kabul', 'Karantina', 'Ret'].map((k) => <button key={k} className={`btn2 kucuk ${dugmeRenk(String(k))}`} onClick={() => void yap(() => istek(`/parca-girisi/${x.kimlik}/karar`, { karar: k }))}>{k}</button>)}</td></tr>)}</tbody></STablo></div>}
        {v.statu === 'Durduruldu' && <div className="uyari">⚠ İş durduruldu. {v.yetki?.yenidenBaslat && <><label htmlFor={`rb-${isEmri}`}>Güvenli Koşul Doğrulaması</label><input required id={`rb-${isEmri}`} value={gv} onChange={(e) => setGv(e.target.value)} />{v.zarfAcik && <Aciklama>Onarım zarfı genişledi: iş, ek kapsamın ek iş emri onaylanınca yeniden başlatılır. Ek Fiyat Teklifi onaylanınca ek iş emri kendiliğinden onaya gider.</Aciklama>}<button className="btn2 kucuk evet" disabled={!gv.trim() || Boolean(v.zarfAcik)} onClick={() => void yap(() => istek(`/is-emri/${isEmri}/yeniden-baslat`, { gerekce: gv }).then((r) => ((r as { statu?: string }).statu === 'Başlangıç Kontrolünde' ? { ...(r as object), uyari: 'Durdurma kaldırıldı. İş başlangıç kontrolünde durdurulduğu için önce başlangıç kontrolüne döndü; Teknik Müdür ön koşulları kontrol edince başlar.' } : r)) /* BKD-1 */, 'İş yeniden başlatıldı.')}>Yeniden Başlat</button></>}</div>}
        {v.toplanti ? <div>Başlangıç Toplantısı: {tarih(v.toplanti.tarih)}{v.toplanti.kisa_form ? ' · Kısa Form' : ''} · {v.toplanti.katilimcilar}</div> : v.yetki?.toplanti && <>
          <label htmlFor={`tp-t-${isEmri}`}>Başlangıç Toplantısı Tarihi</label><input required id={`tp-t-${isEmri}`} type="date" value={tp.tarih} onChange={(e) => setTp({ ...tp, tarih: e.target.value })} />
          <label htmlFor={`tp-k-${isEmri}`}>Toplantı Katılımcıları</label><input required id={`tp-k-${isEmri}`} value={tp.katilimcilar} onChange={(e) => setTp({ ...tp, katilimcilar: e.target.value })} />
          <label htmlFor={`tp-o-${isEmri}`}>Konuşulanlar</label><input required id={`tp-o-${isEmri}`} value={tp.konusulanlar} onChange={(e) => setTp({ ...tp, konusulanlar: e.target.value })} />
          <label><input type="checkbox" checked={tp.kisaForm} onChange={(e) => setTp({ ...tp, kisaForm: e.target.checked })} /> Kısa Form (Basit İş)</label>
          <EksikSatiri eylem="Toplantı kaydedilemez" eksik={[!tp.tarih && 'Başlangıç Toplantısı Tarihi', !tp.katilimcilar.trim() && 'Toplantı Katılımcıları', !tp.konusulanlar.trim() && 'Konuşulanlar'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!tp.tarih || !tp.katilimcilar.trim() || !tp.konusulanlar.trim()} onClick={() => void yap(() => istek(`/is-emri/${isEmri}/baslangic-toplantisi`, tp), 'Başlangıç toplantısı kaydedildi.')}>Toplantıyı Kaydet</button>
        </>}
        {v.sapmalar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sapma Türü</th><th className="sut-dar">Karar</th><th>Açıklama</th><th className="sut-dar">Durum</th><th className="sut-dar">Hedef</th><th>İşlem</th></tr></thead>
        <tbody>{v.sapmalar.map((x) => <tr key={x.kimlik}><td data-ad="Sapma Türü"><b>{x.tur}</b></td><td data-ad="Karar" className="sut-dar"><em className={`rozet ${durumRenk(x.karar)}`}>{x.karar}</em></td><td data-ad="Açıklama">{x.aciklama}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Hedef" className="sut-dar">{x.hedef_tarih ? tarih(x.hedef_tarih) : '—'}</td><td data-ad="İşlem">{x.durum === 'Açık' && x.kapatir && <div className="tam"><BelgeSec ad={`Kapanış Kanıtı ${x.tur}`} bagTuru="İş Emri" bagKimligi={isEmri} deger={kk[x.kimlik] ?? ''} sec={(b) => setKk({ ...kk, [x.kimlik]: b })} /><button className="btn2 kucuk evet" disabled={!kk[x.kimlik]} onClick={() => void yap(() => istek(`/sapma/${x.kimlik}/kapat`, { belge: kk[x.kimlik] }))}>Sapmayı Kapat</button></div>}</td></tr>)}</tbody></STablo></div>}
        {v.bulgular.map((x) => <div key={x.kimlik}>Denetim: {x.sinif} · {x.aciklama}</div>)}
        <ProsesLgm isEmri={isEmri} />
        {v.yetki?.teshis ? <label><input type="checkbox" checked={v.teshisiBelirsiz} onChange={(e) => void yap(() => istek(`/is-emri/${isEmri}/teshisi-belirsiz`, { deger: e.target.checked }))} /> Teşhisi Belirsiz İş</label> : v.teshisiBelirsiz && <div className="not">Teşhisi Belirsiz İş</div>}
        {v.yetki?.sapma && <><label htmlFor={`sp-t-${isEmri}`}>Sapma Türü</label><select id={`sp-t-${isEmri}`} value={s.tur} onChange={(e) => setS({ ...s, tur: e.target.value })}>{['Kapsam', 'Yöntem', 'Süre', 'Maliyet', 'Kalite', 'Güvenlik', 'Belge'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor={`sp-a-${isEmri}`}>Sapma Açıklaması</label><input required id={`sp-a-${isEmri}`} value={s.aciklama} onChange={(e) => setS({ ...s, aciklama: e.target.value })} />
        <label htmlFor={`sp-k-${isEmri}`}>Sapma Kararı</label><select id={`sp-k-${isEmri}`} value={s.karar} onChange={(e) => setS({ ...s, karar: e.target.value })}>{['İşi Durdur', 'Sınırlı Devam', 'Düzeltme', 'Değişiklik Talebi'].map((x) => <option key={x}>{x}</option>)}</select>
        <label><input type="checkbox" checked={s.firmaKaynakli} onChange={(e) => setS({ ...s, firmaKaynakli: e.target.checked })} /> Firma Kaynaklı</label>
        <label><input type="checkbox" checked={s.isgIhlali} onChange={(e) => setS({ ...s, isgIhlali: e.target.checked })} /> İSG İhlali</label>
        <label><input type="checkbox" checked={s.onaysizEkIs} onChange={(e) => setS({ ...s, onaysizEkIs: e.target.checked })} /> Onaysız Ek İş</label>
        {s.tur === 'Kapsam' && <><label><input type="checkbox" checked={s.zarfGenisledi} onChange={(e) => setS({ ...s, zarfGenisledi: e.target.checked })} /> Onarım Zarfı Genişledi</label>{s.zarfGenisledi && ((v.dosyaBulgulari ?? []).length ? <><label htmlFor={`sp-g-${isEmri}`}>Gizli Hasar Bulgusu</label><select id={`sp-g-${isEmri}`} value={s.bulgu} onChange={(e) => setS({ ...s, bulgu: e.target.value })}><option value="">Seçiniz</option>{(v.dosyaBulgulari ?? []).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.bulgu_no} · {x.aciklama}</option>)}</select></>
          : <DurumSatiri tur="dikkat" bas="Dosyada gizli hasar bulgusu yok" dugme={<button type="button" className="btn2 kucuk birincil cerceve" onClick={() => { if (document.getElementById('bg-k')) { bolumeGit('bg-k'); document.getElementById('bg-k')?.focus(); } void yukle(); }}>Bulgulara Git</button>}>Önce Dosya sayfasındaki Bulgular bölümünden gizli hasarı bulgu olarak ekleyiniz (Konum Referansı, Açıklama, Önem). Eklenen bulgu bu listede görünür; liste düğmeyle yenilenir.</DurumSatiri>)}</>}{/* T3-123 */}
        {Boolean(v.testler?.length) && <><label htmlFor={`sp-e-${isEmri}`}>Ek Test (Gerekiyorsa)</label><select id={`sp-e-${isEmri}`} value={s.ekTest} onChange={(e) => setS({ ...s, ekTest: e.target.value })}><option value="">Gerekmiyor</option>{v.testler!.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.test_no} · {x.test_grubu} · {x.sonuc ?? 'Sonuç bekleniyor'}</option>)}</select></>}
        {(s.karar === 'Düzeltme' || s.karar === 'Sınırlı Devam') && <><label htmlFor={`sp-h-${isEmri}`}>Düzeltme Hedef Tarihi</label><input id={`sp-h-${isEmri}`} type="date" value={hedef} onChange={(e) => setHedef(e.target.value)} /></>}
        <EksikSatiri eylem="Sapma kaydedilemez" eksik={[!s.aciklama.trim() && 'Sapma Açıklaması', zarf && !s.bulgu && 'Gizli Hasar Bulgusu'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!s.aciklama.trim() || (zarf && !s.bulgu)} onClick={() => void yap(() => istek(`/is-emri/${isEmri}/sapma`, { ...s, ekTest: v.testler?.length ? s.ekTest || undefined : undefined, zarfGenisledi: zarf || undefined, bulgu: zarf ? s.bulgu : undefined, hedef: (s.karar === 'Düzeltme' || s.karar === 'Sınırlı Devam') && hedef ? hedef : undefined }).then(() => { taslakTemizle(`sapma:${isEmri}`); setHedef(''); }), s.karar === 'İşi Durdur' ? 'Sapma kaydedildi; iş durduruldu ve ilgililere bildirildi.' : 'Sapma kaydedildi; Dosya Sorumlusuna iletildi.')}>Sapmayı Kaydet</button></>}
        {v.yetki?.denetim && <><label htmlFor={`db-s-${isEmri}`}>Denetim Bulgusu Sınıfı</label><select id={`db-s-${isEmri}`} value={d.sinif} onChange={(e) => setD({ ...d, sinif: e.target.value })}><option>Minör</option><option>Majör</option></select>
        <label htmlFor={`db-a-${isEmri}`}>Bulgu Açıklaması</label><input required id={`db-a-${isEmri}`} value={d.aciklama} onChange={(e) => setD({ ...d, aciklama: e.target.value })} />
        <BelgeSec ad="Denetim Kanıtı" bagTuru="İş Emri" bagKimligi={isEmri} deger={be} sec={setBe} />
        <EksikSatiri eylem="Bulgu kaydedilemez" eksik={[!d.aciklama.trim() && 'Bulgu Açıklaması', !be && 'Denetim Bulgusu Sınıfı'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!d.aciklama.trim() || !be} onClick={() => void yap(() => istek(`/is-emri/${isEmri}/denetim-bulgusu`, { ...d, belge: be }).then(() => { setBe(''); setD({ ...d, aciklama: '' }); }))}>Bulguyu Kaydet</button></>}
      </>}
    </div>
  );
}

interface KurumsalV { kurum: string; kurumId?: string; ek2Siniri: string; yetkili: boolean; rol: string; kullanicilar: { kimlik: string; ad_soyad: string; e_posta: string; hesap_durumu: string; rol: string; onay_siniri: string | null; yetkili: boolean; ben: boolean }[] }
/** YG-1563: kurumsal müşteri kendi kullanıcısını ekler; onay adımı yok; onay sınırı Ek-2 sınırını aşmaz. */
/** YG-304, YG-339: firma personeli; ayrılan personelin ekip kartları ve hesabı kapanır. */
export function FirmaPersoneli() {
  const [l, setL] = useState<{ kimlik: string; ad_soyad: string; gorev: string; isg_egitim_bitis: string | null; yetki_belgesi: string | null; yetki_belgesi_bitis: string | null; aktif: boolean; kritik: boolean; esdegerlik_sonucu: string | null }[]>([]); const [f, setF] = useState({ ad: '', gorev: '', telefon: '', isgBitis: '', belge: '', belgeBitis: '' }); const [m, setM] = useState('');
  const [kr, setKr] = useState(false); const [kv, setKv] = useState(false); const [yer, setYer] = useState(''); const [yb, setYb] = useState(''); const [kurum, setKurum] = useState(''); // YG-340
  const [form, setForm] = useState(false); // EKSD-9 (CEO 22.12.2026): ekleme formu Personel Ekle düğmesiyle açılır
  const yk = () => istek<typeof l>('/firma-portal/personel').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); void istek<{ kurum: { kimlik: string } }>('/kurum/hesap').then((h) => setKurum(h.kurum.kimlik)).catch(() => setKurum('')); }, []);
  const eskiKritik = l.find((x) => x.kimlik === yer)?.kritik;
  const tr = (x: string | null) => x ? x.split('-').reverse().join('.') : '-';
  return <><Bolum b="Personelimiz" /><SonucSatiri m={m} />
    <div className="ozet">{l.length === 0 && <Bos m="Kayıt bulunmamaktadır." adim="Personelinizi bu bölümdeki formla ekleyiniz." />}{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>Görev</th><th className="sut-dar">Kritik</th><th>Eşdeğerlik Sonucu</th><th className="sut-dar">İSG Eğitimi Bitişi</th><th>Yetki Belgesi</th><th className="sut-dar">İşlem</th></tr></thead><tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Görev">{x.gorev}</td><td data-ad="Kritik" className="sut-dar">{x.kritik ? <em className="rozet kirmizi">Kritik</em> : '—'}</td><td data-ad="Eşdeğerlik Sonucu">{x.esdegerlik_sonucu || '—'}</td><td data-ad="İSG Eğitimi Bitişi" className="sut-dar">{tr(x.isg_egitim_bitis)}</td><td data-ad="Yetki Belgesi">{x.yetki_belgesi ? `${x.yetki_belgesi}: ${tr(x.yetki_belgesi_bitis)}` : '—'}</td><td data-ad="İşlem" className="sut-dar">{x.aktif ? <button className="btn2 kucuk hayir cerceve" onClick={() => window.confirm(`${x.ad_soyad} ayrıldı olarak kaydedilsin mi? Ekip kartları kapanır.`) && void istek(`/firma-portal/personel/${x.kimlik}/ayrildi`, {}).then(() => { setM('Ayrılış kaydedildi; ekip kartları kapandı.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Ayrıldı</button> : <em className="rozet gri">Ayrıldı</em>}</td></tr>)}</tbody></STablo></div>}</div>
    {!form ? <div className="dugmeler"><button type="button" className="btn2 birincil" onClick={() => setForm(true)}>Personel Ekle</button></div> : <>
    <div className="yan"><label htmlFor="fp-a">Ad Soyad</label><input id="fp-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
    <label htmlFor="fp-g">Görevi</label><input id="fp-g" value={f.gorev} onChange={(e) => setF({ ...f, gorev: e.target.value })} />
    <label htmlFor="fp-t">Telefon</label><input id="fp-t" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} /></div>
    <div className="yan"><label htmlFor="fp-i">İSG Eğitimi Geçerlilik Bitişi</label><input id="fp-i" type="date" value={f.isgBitis} onChange={(e) => setF({ ...f, isgBitis: e.target.value })} />
    <label htmlFor="fp-b">Yetki Belgesi / Sertifika</label><input id="fp-b" value={f.belge} onChange={(e) => setF({ ...f, belge: e.target.value })} />
    <label htmlFor="fp-bb">Belge Geçerlilik Bitişi</label><input id="fp-bb" type="date" value={f.belgeBitis} onChange={(e) => setF({ ...f, belgeBitis: e.target.value })} /></div>
    <label><input type="checkbox" checked={kr} onChange={(e) => setKr(e.target.checked)} /> Kritik görevde (yerine geçecek kişide eşdeğer yeterlilik aranır)</label>
    <label htmlFor="fp-y">Yerine Geçtiği Personel</label><select id="fp-y" value={yer} onChange={(e) => setYer(e.target.value)}><option value="">Yok</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}{x.kritik ? ' (Kritik)' : ''}</option>)}</select>
    {eskiKritik && kurum && <BelgeSec ad="Yeterlilik Belgesi" bagTuru="Kuruluş" bagKimligi={kurum} deger={yb} sec={setYb} />}
    <label><input type="checkbox" checked={kv} onChange={(e) => setKv(e.target.checked)} /> Bu personele Çözüm Ortağı Aydınlatma Metni iletilmiştir.</label>
    <EksikSatiri eylem="Personel kaydedilemez" eksik={[Boolean(eskiKritik) && !yb && 'Yeterlilik Belgesi', !kv && 'Aydınlatma Metni Onayı'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={(Boolean(eskiKritik) && !yb) || !kv} onClick={() => void istek('/firma-portal/personel', { ...f, kvkk03: kv, isgBitis: f.isgBitis || undefined, belgeBitis: f.belgeBitis || undefined, kritik: kr, yerine: yer || undefined, yeterlilikBelgesi: yb || undefined }).then(() => { setF({ ad: '', gorev: '', telefon: '', isgBitis: '', belge: '', belgeBitis: '' }); setKr(false); setKv(false); setYer(''); setYb(''); setForm(false); setM('Personel kaydedildi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Personeli Kaydet</button><button type="button" className="btn2" onClick={() => setForm(false)}>Vazgeç</button></>}<SahaOryantasyonu /></>;
}

/** YG-424: Görevli Ekip Kartı; firma unvanı yazılmaz, QR doğrulamaya gider. */
export function EkipKarti({ isEmri, yap }: { isEmri: string; yap: (f: () => Promise<any>, t?: string) => Promise<any> }) {
  const [l, setL] = useState<{ kimlik: string; ad_soyad: string; gorev: string; aktif: boolean }[]>([]); const [s, setS] = useState<string[]>([]); const [k, setK] = useState<{ personel: string; kod: string; qr: string }[]>([]); const [yuklendi, setYuklendi] = useState(false);
  useEffect(() => { void istek<typeof l>('/firma-portal/personel').then((x) => setL(x.filter((y) => y.aktif))).catch(() => setL([])).finally(() => setYuklendi(true)); }, []);
  return <><Bolum b="Görevli Ekip Kartı" />
    {/* DMO-14 (CEO demo 31.12.2026): aktif personel yoksa düğme sessizce soluk kalıyordu; önce personel eklemeye yönlendirilir. */}
    {yuklendi && l.length === 0 && <DurumSatiri tur="bilgi" bas="Ekip kartını oluşturabilmemiz için önce personelinizi eklemenizi rica ederiz." dugme={<button type="button" className="btn2 kucuk birincil" onClick={() => konumaGit('kurum', 'Personelimiz')}>Personel Ekle</button>} />}
    {l.map((x) => <label className="kutu" key={x.kimlik}><input type="checkbox" checked={s.includes(x.kimlik)} onChange={(e) => setS(e.target.checked ? [...s, x.kimlik] : s.filter((y) => y !== x.kimlik))} /><span>{x.ad_soyad} · {x.gorev}</span></label>)}
    {l.length > 0 && <><EksikSatiri yan eylem="Ekip kartı oluşturulamaz" eksik={s.length ? [] : ['Personel Seçimi']} /><button className="btn2 birincil" disabled={!s.length} onClick={() => void yap(() => istek<{ kartlar: typeof k }>(`/firma-portal/is-emri/${isEmri}/ekip-karti`, { personel: s }).then((r) => setK(r.kartlar)), 'Ekip kartları hazırlandı.')}>Ekip Kartı Oluştur</button></>}
    {k.map((x) => { const p = l.find((y) => y.kimlik === x.personel); return <div className="ozet" key={x.kod}><div>LİMİT GLOBAL MARINE adına görevli</div><div>{p?.ad_soyad} · {p?.gorev}</div><img src={x.qr} alt={`Doğrulama kodu ${x.kod}`} width={180} height={180} /><div>{x.kod}</div></div>; })}</>;
}

/** YG-424: QR ile açılan herkese açık ekip kartı doğrulaması. */
export function EkipKartiDogrula({ kod }: { kod: string }) {
  const [v, setV] = useState<{ ifade: string; ad: string; gorev: string; gecerlilik: string; dosyaNo: string; gecerli: boolean } | null | false>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/ekip-karti/${encodeURIComponent(kod)}`).then(setV).catch(() => setV(false)); }, [kod]);
  if (v === null) return null;
  return <main className="kart"><h1>Görevli Ekip Kartı Doğrulama</h1>{v === false ? <div className="not" role="alert">Kart bulunamadı.</div> : <div className="ozet"><div>{v.ifade}</div><div>{v.ad} · {v.gorev}</div><AD et="Dosya No">{v.dosyaNo}</AD><AD et="Geçerlilik">{v.gecerlilik.split('-').reverse().join('.')}</AD><div role="status">{v.gecerli ? 'Kart geçerlidir.' : 'Kart geçerli değildir.'}</div></div>}</main>;
}

export function Kullanicilarim() {
  const [v, setV] = useState<KurumsalV | null>(null); const [f, setF] = useState({ ad: '', eposta: '', telefon: '', rol: 'İzleyici', sinir: '' }); const [ge, setGe] = useState<Record<string, string>>({});
  // EKSD-6 (CEO 22.12.2026): kurum bağı tanımlı değilse (sunucu 404) kırmızı hata yerine İlk Adım yönlendirmesi gösterilir.
  const [bagYok, setBagYok] = useState(false);
  const yukle = () => istek<KurumsalV>('/kurumsal/kullanicilar').then((x) => { setBagYok(false); setV(x); }).catch((e) => { if (e instanceof ApiHatasi && e.kod === 404) { setBagYok(true); return; } throw e; });
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yap(yukle); }, []);
  return (
    <>
      <h1>Kullanıcılarım</h1><Mesaj />
      {bagYok && <Bos m="Kurum kaydınız tamamlanmadı." adim="Kurumunuzun kullanıcılarını burada yönetebilmeniz için kurum kaydınızın tamamlanması gerekir; LGM Merkez ile iletişime geçiniz." />}
      {v && <>
        <div className="ozet"><div>{v.kurum} · Onay Sınırı: {eur(v.ek2Siniri)} · Rolünüz: {v.rol}</div>{v.yetkili && v.kurumId && <div><a href={`/api/kurumsal-kurum/${v.kurumId}/ek2.pdf`} target="_blank" rel="noreferrer">Yetkili ve Onay Adresi Tablosu PDF</a> · <a href={`/api/kurumsal-kurum/${v.kurumId}/ek2.pdf?dil=en`} target="_blank" rel="noreferrer">Yetkili ve Onay Adresi Tablosu PDF (İngilizce)</a>{/* EKS-5 */}</div>}</div>
        <Blok baslik="Kullanıcılar">
          {v.kullanicilar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol</th><th className="tutar">Sınır</th><th className="sut-dar">Yetki</th><th className="sut-dar">Hesap Durumu</th><th>İşlem</th></tr></thead>
          <tbody>{v.kullanicilar.map((u) => <tr key={u.kimlik}><td data-ad="Ad Soyad"><b>{u.ad_soyad}</b></td><td data-ad="E-posta">{u.e_posta}</td><td data-ad="Rol">{u.rol}</td><td data-ad="Sınır" className="tutar">{u.onay_siniri ? eur(u.onay_siniri) : '—'}</td><td data-ad="Yetki" className="sut-dar">{u.yetkili ? <em className="rozet lac">Kurum Yetkilisi</em> : '—'}</td><td data-ad="Hesap Durumu" className="sut-dar"><em className={`rozet ${u.hesap_durumu === 'Kapalı' ? 'gri' : durumRenk(u.hesap_durumu)}`}>{u.hesap_durumu}</em></td><td data-ad="İşlem">
            {v.yetkili && !u.ben && u.hesap_durumu !== 'Kapalı' && <div className="tam"><label htmlFor={`ku-${u.kimlik}`}>Kapatma Nedeni</label><input required id={`ku-${u.kimlik}`} value={ge[u.kimlik] ?? ''} onChange={(e) => setGe({ ...ge, [u.kimlik]: e.target.value })} /><button className="btn hayir" disabled={!ge[u.kimlik]?.trim()} onClick={() => void yap(() => istek(`/kurumsal/kullanici/${u.kimlik}/kapat`, { gerekce: ge[u.kimlik] }))}>Hesabı Kapat</button></div>}
          </td></tr>)}</tbody></STablo></div>}
        </Blok>
        {v.yetkili && <Blok baslik="Kullanıcı Ekle">
          <div className="yan"><label htmlFor="kk-a">Ad Soyad</label><input required id="kk-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
          <label htmlFor="kk-e">E-posta</label><input required id="kk-e" type="email" value={f.eposta} onChange={(e) => setF({ ...f, eposta: e.target.value })} />
          <label htmlFor="kk-t">Telefon</label><input id="kk-t" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} /></div>
          <label htmlFor="kk-r">Rol</label><select id="kk-r" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}>{['İzleyici', 'Talep Açan', 'Onaylayan'].map((x) => <option key={x}>{x}</option>)}</select>
          {f.rol === 'Onaylayan' && <Aciklama>{`Onaylayan kullanıcılar kurumunuzun onay sınırı (${ay(eur(v.ek2Siniri))}) içinde onay verir.`}</Aciklama>}
          <EksikSatiri eylem="Kullanıcı kaydedilemez" eksik={[!f.ad.trim() && 'Ad Soyad', !f.eposta.trim() && 'E-posta'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!f.ad.trim() || !f.eposta.trim()} onClick={() => void yap(() => istek('/kurumsal/kullanici', { ad: f.ad, eposta: f.eposta, telefon: f.telefon, rol: f.rol, sinir: f.sinir ? sayiOku(f.sinir) : undefined }).then(() => { setF({ ad: '', eposta: '', telefon: '', rol: 'İzleyici', sinir: '' }); return { uyari: 'Kullanıcı eklendi, davet gönderildi.' }; }))}>Kullanıcı Ekle</button>
        </Blok>}
      </>}
    </>
  );
}

interface KarneOlay { kimlik: string; is_emri_no: string; oncelik: string; kalite_puani: string | null; sure_puani: string | null; maliyet_puani: string | null; iletisim_puani: string | null; uyum_puani: string | null; dosya_puani: string; itiraz: string | null }
interface KarneV { donem: { donem_puani: string | null; yetersiz_veri: boolean; kapanan_dosya_sayisi: number; uygunsuzluk_kesintisi: string; kalite: string | null; sure: string | null; maliyet: string | null; iletisim: string | null; uyum: string | null } | null; olaylar: KarneOlay[] }
const puan = (x: string | null | undefined) => (x === null || x === undefined ? '—' : Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
/** YG-351, YG-422: firma kendi dönem puanını ve boyut dökümünü görür, risk derecesini görmez; puana itiraz edebilir, geçmiş silinmez. */
function FirmaKarne({ yap }: { yap: (f: () => Promise<any>) => Promise<void> }) {
  const [v, setV] = useState<KarneV | null>(null); const [itz, setItz] = useState<Record<string, string>>({}); const [itzAc, setItzAc] = useState<string | null>(null);
  const yukle = () => istek<KarneV>('/firma-portal/karne').then(setV);
  useEffect(() => { void yukle().catch(() => setV({ donem: null, olaylar: [] })); }, []);
  if (!v) return null;
  const d = v.donem;
  return (
    <Blok baslik="Performans Karnesi">
      {!d && <Bos m="Henüz kapanan iş emri bulunmamaktadır." adim="İş emriniz kapandığında performans karneniz burada oluşur." />}
      {/* S1-048 (K28): dönem puanı alan–değer ızgarasında, iş emri puanları tabloda; itiraz satırdaki düğmeyle açılır */}
      {d && <AlanIzgara><AD et="Dönem Puanı (Son 12 Ay)">{d.yetersiz_veri ? 'Yetersiz veri' : puan(d.donem_puani)}</AD><AD et="Kapanan Dosya">{d.kapanan_dosya_sayisi}</AD>{Number(d.uygunsuzluk_kesintisi) > 0 && <AD et="Uygunsuzluk Kesintisi">{puan(d.uygunsuzluk_kesintisi)}</AD>}<AD et="Kalite">{puan(d.kalite)}</AD><AD et="Uyum ve Güvenlik">{puan(d.uyum)}</AD><AD et="Süre">{puan(d.sure)}</AD><AD et="Maliyet">{puan(d.maliyet)}</AD><AD et="İletişim">{puan(d.iletisim)}</AD></AlanIzgara>}
      {v.olaylar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>İş Emri</th><th className="sut-dar">Öncelik</th><th className="sayi">Puan</th><th className="sayi">Kalite</th><th className="sayi">Uyum</th><th className="sayi">Süre</th><th className="sayi">Maliyet</th><th className="sayi">İletişim</th><th>İtiraz</th></tr></thead>
      <tbody>{v.olaylar.map((x) => (
        <tr key={x.kimlik}><td data-ad="İş Emri"><b>{x.is_emri_no}</b></td><td data-ad="Öncelik" className="sut-dar"><Oncelik o={x.oncelik} /></td><td data-ad="Puan" className="sayi"><b>{puan(x.dosya_puani)}</b></td><td data-ad="Kalite" className="sayi">{puan(x.kalite_puani)}</td><td data-ad="Uyum" className="sayi">{puan(x.uyum_puani)}</td><td data-ad="Süre" className="sayi">{puan(x.sure_puani)}</td><td data-ad="Maliyet" className="sayi">{puan(x.maliyet_puani)}</td><td data-ad="İletişim" className="sayi">{puan(x.iletisim_puani)}</td>
          <td data-ad="İtiraz">{x.itiraz && <em className={`rozet ${durumRenk(x.itiraz)}`}>{x.itiraz}</em>}
          {x.itiraz !== 'İncelemede' && (itzAc !== x.kimlik ? <button type="button" className="btn2 kucuk hayir cerceve" onClick={() => setItzAc(x.kimlik)}>İtiraz Et</button> : <div className="tam"><label htmlFor={`kr-${x.kimlik}`}>İtiraz Konusu</label><input required id={`kr-${x.kimlik}`} value={itz[x.kimlik] ?? ''} onChange={(e) => setItz({ ...itz, [x.kimlik]: e.target.value })} /><button className="btn hayir" disabled={!itz[x.kimlik]?.trim()} onClick={() => void yap(() => istek(`/firma-portal/karne/${x.kimlik}/itiraz`, { konu: itz[x.kimlik] }).then(() => { setItz({ ...itz, [x.kimlik]: '' }); return yukle().then(() => { setItzAc(null); return { uyari: 'İtirazınız Paydaş Yönetimi Uzmanına iletildi.' }; }); }))}>İtirazı Gönder</button><button type="button" className="btn2 kucuk gezinme" onClick={() => setItzAc(null)}>Vazgeç</button></div>)}</td>
        </tr>
      ))}</tbody></STablo></div>}
    </Blok>
  );
}

// SDL-M10 (CEO 31.12.2026): vergi alanları LGM onayına gider; diğer alanlar kaydedilince hemen geçerli olur.
const ALANLAR: Record<string, string> = { kurumsal_eposta: 'Kurumsal E-posta', kurumsal_telefon: 'Kurumsal Telefon', il: 'İl', ilce: 'İlçe', vergi_no: 'Vergi Numarası', vergi_dairesi: 'Vergi Dairesi' };
const TALEP_BITTI = ['İşlendi', 'Reddedildi']; // EKSD-9: sonuçlanan bilgi değişikliği talepleri
/** EKSD-13 (CEO 22.12.2026): siparişin tek güncel durumu; kabul ve sevk bilgisi Verildi statüsünün üstüne yazılır. */
const SIPARIS_BITTI = ['Teslim Alındı', 'Kapandı', 'İptal'];
// T3-132: kısmi teslimde kalan miktar için yeni sevk beklenir; durum Kısmi Teslim olarak görünür.
const kalanSevk = (s: { statu: string; tedarikci_kabul?: string | null; sevk_var?: boolean }) => s.tedarikci_kabul === 'Kabul' && (!s.sevk_var || s.statu === 'Kısmi Teslim');
const siparisDurumu = (s: { statu: string; tedarikci_kabul?: string | null; sevk_var?: boolean }) => (SIPARIS_BITTI.includes(s.statu) || s.statu === 'Kısmi Teslim' ? s.statu : s.sevk_var ? 'Sevk Edildi' : s.tedarikci_kabul === 'Kabul' ? 'Kabul Edildi' : s.tedarikci_kabul ? 'Kabul Edilmedi' : s.statu === 'Verildi' ? 'Yanıtınız Bekleniyor' : s.statu);
/** YG-425, YG-1004: firma bilgileri ve kullanıcılar; yeni kullanıcı LGM teyidiyle açılır, ayrılan kişinin hesabı hemen kapanır. YG-298: tedarikçide fatura ve ödeme durumu. */
export function KurumHesap({ baslik, tedarikciPortali = false }: { baslik: string; tedarikciPortali?: boolean }) {
  const [v, setV] = useState<KurumHesapV | null>(null); const [f, setF] = useState({ ad: '', eposta: '', telefon: '' }); const [ge, setGe] = useState<Record<string, string>>({}); const [fat, setFat] = useState<TedarikciV['faturalar']>([]); const [cari, setCari] = useState<Cari | null>(null); const [iban, setIban] = useState(''); const [bi, setBi] = useState({ alan: 'kurumsal_eposta', yeni: '' }); const [itz, setItz] = useState('');
  const yukle = async () => { const h = await istek<KurumHesapV>('/kurum/hesap'); setV(h); if ((h.kurum.kayit_rolleri ?? [h.kurum.kayit_rolu]).includes('Tedarikçi')) setFat((await istek<TedarikciV>('/tedarikci-portal/ana')).faturalar); if (!tedarikciPortali && (h.kurum.kayit_rolleri ?? [h.kurum.kayit_rolu]).includes('Çözüm Ortağı')) setCari(await istek<Cari>('/firma-portal/cari')); };
  const { yap, Mesaj } = useYap(yukle);
  const [kForm, setKForm] = useState(false);
  // S1-045 (K28): işlev kutuları Kullanıcılar tablosunda; veri /firma-portal/kullanicilar ucundan (kurulus kullanıcısı değilse boş kalır).
  const [isl, setIsl] = useState<{ islevler: string[]; yonetici?: boolean; kullanicilar: { kimlik: string; ad_soyad: string; islevler: string[] }[] } | null>(null); const [islevM, setIslevM] = useState(''); const [kapatAc, setKapatAc] = useState<string | null>(null);
  const islYukle = () => istek<NonNullable<typeof isl>>('/firma-portal/kullanicilar').then(setIsl).catch(() => setIsl(null));
  useEffect(() => { void yap(yukle); void islYukle(); }, []);
  const islevDegis = (k: { kimlik: string; islevler: string[] }, x: string, acik: boolean) => void istek(`/firma-portal/kullanici/${k.kimlik}/islev`, { islevler: acik ? [...k.islevler, x] : k.islevler.filter((z) => z !== x) }).then(() => { setIslevM('Kullanıcı işlevi güncellendi.'); return islYukle(); }).catch((e) => setIslevM(hataIletisi(e)));
  if (!v) return <Mesaj />;
  const k = v.kurum;
  // EKSD-14 (CEO 22.12.2026): tedarikçi hakediş değil fatura gönderir, iş emri değil sipariş alır; metinler hesap türüne göre.
  // Tedarikçi portalında (kurum aynı zamanda Çözüm Ortağı olsa da) hakediş, iş emri karnesi ve firma personeli bölümleri gösterilmez; bunlar Firma portalındadır.
  const tedarikci = tedarikciPortali || (!(k.kayit_rolleri ?? [k.kayit_rolu]).includes('Çözüm Ortağı') && (k.kayit_rolleri ?? [k.kayit_rolu]).includes('Tedarikçi'));
  const cozumOrtagi = !tedarikciPortali && (k.kayit_rolleri ?? [k.kayit_rolu]).includes('Çözüm Ortağı');
  return (
    <>
      <h1>{baslik}</h1><Mesaj />
      <Blok baslik="Kurum Bilgileri">
        {/* YAN-1 (CEO 30.12.2026): kurum bilgileri noktalı satırlar yerine alan–değer ızgarasında; boş değer soluk "Girilmedi". */}
        <AlanIzgara><AD et="Ticari Unvan" genis>{k.ticari_unvan}</AD>{/* S1-047 (K28): Kayıt Rolü sistem alanıdır, gösterilmez */}<AD et="Sicil No">{k.sicil_no}</AD><AD et="Konum">{[k.il, k.ilce].filter(Boolean).join(' / ')}</AD><AD et="E-posta">{k.kurumsal_eposta}</AD><AD et="Telefon">{k.kurumsal_telefon}</AD></AlanIzgara>
        {/* EKSD-9 (CEO 22.12.2026): yalnız bekleyen değişiklik talebi görünür; sonuçlananlar Geçmiş Talepler kutusunda */}
        {v.bilgiTalepleri.filter((x) => !TALEP_BITTI.includes(x.durum)).map((x) => <div key={x.kimlik} className="not">{ALANLAR[x.alan]}: {x.yeni_deger} · <em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></div>)}
        {v.bilgiTalepleri.some((x) => TALEP_BITTI.includes(x.durum)) && <details><summary>Geçmiş Talepler ({v.bilgiTalepleri.filter((x) => TALEP_BITTI.includes(x.durum)).length})</summary><Talimat b="Geçmiş Talepler" />{v.bilgiTalepleri.filter((x) => TALEP_BITTI.includes(x.durum)).map((x) => <div key={x.kimlik}>{ALANLAR[x.alan]}: {x.yeni_deger} · {x.durum}</div>)}</details>}
        <div className="yan"><label htmlFor="bi-a">Değiştirilecek Bilgi</label><select id="bi-a" value={bi.alan} onChange={(e) => setBi({ ...bi, alan: e.target.value })}>{Object.entries(ALANLAR).map(([a, ad]) => <option key={a} value={a}>{ad}</option>)}</select>
        <label htmlFor="bi-y">Yeni Değer</label>{bi.alan === 'il' ? <IlSecimi id="bi-y" deger={bi.yeni} degis={(x) => setBi((o) => ({ ...o, yeni: x }))} /> : bi.alan === 'ilce' ? <IlceSecimi id="bi-y" il={v.kurum.il ?? ''} deger={bi.yeni} degis={(x) => setBi((o) => ({ ...o, yeni: x }))} /> : <input required id="bi-y" value={bi.yeni} onChange={(e) => setBi({ ...bi, yeni: e.target.value })} />}</div>{/* LST-1 */}
        <EksikSatiri eylem="Değişiklik talep edilemez" eksik={[!bi.yeni.trim() && 'Yeni Değer'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!bi.yeni.trim()} onClick={() => void yap(() => istek<{ durum: string }>('/kurum/bilgi-degisikligi', bi).then((r) => { setBi({ ...bi, yeni: '' }); return { uyari: r.durum === 'İşlendi' ? 'Bilginiz güncellendi.' : 'Vergi bilgisi değişikliğiniz LGM onayına gönderildi.' }; }))}>{bi.alan === 'vergi_no' || bi.alan === 'vergi_dairesi' ? 'Onaya Gönder' : 'Kaydet'}</button>
      </Blok>
      <Blok baslik="Banka Hesabı">
        {v.bankalar.length === 0 && <div className="not">Kayıtlı banka hesabı bulunmamaktadır.<div className="ilk-adim">{tedarikci ? 'İlk adım: fatura ödemesi için banka hesabınızı bu bölümden ekleyiniz; hesap teyit edildikten sonra kullanılır.' : 'İlk adım: hakediş ödemesi için banka hesabınızı bu bölümden ekleyiniz; hesap teyit edildikten sonra kullanılır.'}</div></div>}
        {v.bankalar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>IBAN</th><th className="sut-dar">Durum</th></tr></thead><tbody>{v.bankalar.map((x) => <tr key={x.kimlik}><td data-ad="IBAN"><b>{x.iban}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk((x.durum === 'Karantina' ? 'Teyit Bekleniyor' : x.durum))}`}>{(x.durum === 'Karantina' ? 'Teyit Bekleniyor' : x.durum)}</em></td></tr>)}</tbody></STablo></div>}
        <label htmlFor="ib-n">Yeni IBAN</label><input required id="ib-n" value={iban} onChange={(e) => setIban(e.target.value)} />
        <Aciklama>Yeni hesap, sicilde kayıtlı numaranızdan geri aranarak teyit edilince geçerli olur.</Aciklama>
        <button className="btn2 ertele" disabled={!iban.trim()} onClick={() => void yap(() => istek('/kurum/banka', { iban }).then(() => { setIban(''); return { uyari: 'IBAN teyide gönderildi.' }; }))}>IBAN Bildir</button>
      </Blok>
      {cari && cozumOrtagi && <Blok baslik="Cari Ekstre">
        <AD et="Açık Net Tutar">{eur(cari.acikNet)}</AD>
        {cari.satirlar.length === 0 && <Bos m="Hakediş bulunmamaktadır." adim="Hakediş gönderdiğinizde burada görünür." />}
        {cari.satirlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Hakediş No</th><th className="sut-dar">İş Emri No</th><th className="sut-dar">Tür</th><th className="tutar">Brüt</th><th className="tutar">Kesinti</th><th className="tutar">Net</th><th className="sut-dar">Statü</th><th className="sut-dar">Fatura</th><th className="sut-dar">Tahsilat</th><th className="sut-dar">Ödeme Günü</th></tr></thead><tbody>{cari.satirlar.map((x) => <tr key={x.hakedis_no}><td data-ad="Hakediş No" className="sut-dar"><b>{x.hakedis_no}</b></td><td data-ad="İş Emri No" className="sut-dar">{x.is_emri_no}</td><td data-ad="Tür" className="sut-dar">{x.tur} Hakediş</td><td data-ad="Brüt" className="tutar">{eur(x.bu_donem_brut)}</td><td data-ad="Kesinti" className="tutar">{eur(x.kesinti)}</td><td data-ad="Net" className="tutar">{eur(x.net)}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td><td data-ad="Fatura" className="sut-dar">{x.firma_fatura_no || '—'}</td><td data-ad="Tahsilat" className="sut-dar">{x.tahsilat_tarihi ? tarih(x.tahsilat_tarihi) : '—'}</td><td data-ad="Ödeme Günü" className="sut-dar">{x.planlanan_tarih ? tarih(x.planlanan_tarih) : '—'}</td></tr>)}</tbody></STablo></div>}
      </Blok>}
      {cozumOrtagi && <FirmaKarne yap={yap} />}
      {cozumOrtagi && <FirmaPersoneli />}
      {/* S1-045, S2-048 (K28): Kullanıcı İşlevleri ayrı bölüm değildir; işlev kutuları aşağıdaki Kullanıcılar tablosunun satırındadır (FirmaKullaniciIslevleri bileşeni korunur). */}
      {(v.itirazEdilebilir || v.itiraz) && <Blok baslik="Kabul Kararı İtirazı">
        {v.itiraz && <AD et="İtiraz Durumu">{v.itiraz.durum}</AD>}
        {v.itirazEdilebilir && <><label htmlFor="it-g">İtiraz Gerekçesi</label><input required id="it-g" value={itz} onChange={(e) => setItz(e.target.value)} /><button className="btn2 ertele" disabled={!itz.trim()} onClick={() => void yap(() => istek('/kurum/kabul-itiraz', { gerekce: itz }))}>İtiraz Et</button></>}
      </Blok>}
      {(k.kayit_rolleri ?? [k.kayit_rolu]).includes('Tedarikçi') && <Blok baslik="Faturalar ve Ödeme Durumu">
        {fat.length === 0 && <Bos m="Fatura bulunmamaktadır." adim="Faturanız işlendiğinde ödeme durumuyla burada görünür." />}
        {fat.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Fatura No</th><th className="sut-dar">Sipariş No</th><th className="tutar">Tutar</th><th className="sut-dar">Ödeme Durumu</th><th className="sut-dar">Vade</th></tr></thead><tbody>{fat.map((x) => <tr key={x.kimlik}><td data-ad="Fatura No" className="sut-dar"><b>{x.fatura_no}</b></td><td data-ad="Sipariş No" className="sut-dar">{x.siparis_no}</td><td data-ad="Tutar" className="tutar">{eur(x.tutar_eur)}</td><td data-ad="Ödeme Durumu" className="sut-dar"><em className={`rozet ${durumRenk(x.odeme_durumu)}`}>{x.odeme_durumu}</em></td><td data-ad="Vade" className="sut-dar">{tarih(x.vade)}</td></tr>)}</tbody></STablo></div>}
      </Blok>}
      <Blok baslik="Kullanıcılar">
        {/* S1-045, S2-047, S2-048 (K28): tek tablo (Ad Soyad, E-posta, İşlevler, Durum, Hesabı Kapat); kapatma nedeni satırdaki düğmeyle açılır. */}
        <SonucSatiri m={islevM} />
        <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>E-posta</th>{isl && <th>İşlevler</th>}<th className="sut-dar">Durum</th><th className="sut-dar" data-sirasiz><span className="gizli">İşlem</span></th></tr></thead>
        <tbody>{v.kullanicilar.map((u) => { const ki = isl?.kullanicilar.find((x) => x.kimlik === u.kimlik); return (
          <tr key={u.kimlik}><td data-ad="Ad Soyad"><b>{u.ad_soyad}</b></td><td data-ad="E-posta">{u.e_posta}</td>
            {isl && <td data-ad="İşlevler">{ki ? <div className="kanallar kull-islev">{isl.islevler.map((x) => <label key={x} className="kutu"><input type="checkbox" checked={ki.islevler.includes(x)} disabled={!isl.yonetici} onChange={(e) => islevDegis(ki, x, e.target.checked)} /><span>{x}</span></label>)}</div> : '—'}</td>}
            <td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(u.hesap_durumu)}`}>{u.hesap_durumu}</em></td>
            <td data-ad="İşlem" className="sut-dar">{!u.ben && u.hesap_durumu !== 'Kapalı' && (kapatAc !== u.kimlik ? <button type="button" className="btn2 kucuk hayir cerceve" onClick={() => setKapatAc(u.kimlik)}>Hesabı Kapat</button> : <div className="tam">
              <label htmlFor={`kk-${u.kimlik}`}>Kapatma Nedeni</label><input required id={`kk-${u.kimlik}`} value={ge[u.kimlik] ?? ''} onChange={(e) => setGe({ ...ge, [u.kimlik]: e.target.value })} />
              <div className="dugmeler"><button className="btn2 kucuk hayir cerceve" disabled={!ge[u.kimlik]?.trim()} onClick={() => window.confirm(`${u.ad_soyad} kullanıcısının hesabı kapatılsın mı?`) && void yap(() => istek(`/kurum/kullanici/${u.kimlik}/kapat`, { gerekce: ge[u.kimlik] }).then(() => setKapatAc(null)))}>Hesabı Kapat</button><button type="button" className="btn2 kucuk gezinme" onClick={() => setKapatAc(null)}>Vazgeç</button></div>
            </div>)}</td></tr>); })}</tbody></STablo></div>
        {v.talepler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>E-posta</th><th className="sut-dar">Durum</th></tr></thead><tbody>{v.talepler.map((u) => <tr key={u.kimlik}><td data-ad="Ad Soyad"><b>{u.ad_soyad}</b></td><td data-ad="E-posta">{u.eposta}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(u.durum)}`}>{u.durum}</em></td></tr>)}</tbody></STablo></div>}
        {!kForm ? <div className="dugmeler"><button type="button" className="btn2 birincil" onClick={() => setKForm(true)}>Kullanıcı Ekle</button></div> : <>{/* EKSD-9: kullanıcı ekleme formu düğmeyle açılır */}
        <div className="yan"><label htmlFor="ky-a">Ad Soyad</label><input required id="ky-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
        <label htmlFor="ky-e">E-posta</label><input required id="ky-e" type="email" value={f.eposta} onChange={(e) => setF({ ...f, eposta: e.target.value })} />
        <label htmlFor="ky-t">Telefon</label><input id="ky-t" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} /></div>
        <EksikSatiri eylem="Kullanıcı kaydedilemez" eksik={[!f.ad.trim() && 'Ad Soyad', !f.eposta.trim() && 'E-posta'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!f.ad.trim() || !f.eposta.trim()} onClick={() => void yap(() => istek('/kurum/kullanici', f).then(() => { setF({ ad: '', eposta: '', telefon: '' }); setKForm(false); return { uyari: 'Kullanıcı eklendi; giriş daveti e-postasına gönderildi.' }; }))}>Kullanıcıyı Kaydet</button><button type="button" className="btn2" onClick={() => setKForm(false)}>Vazgeç</button></>}
      </Blok>
    </>
  );
}

/** YG-298: tedarikçi yalnız kendi teslimatındaki uygunsuzluğu görür ve yanıtlar; müşteri kimliği görünmez. */
function TedarikciUygunsuzluk({ yap }: { yap: (f: () => Promise<unknown>, m?: string) => Promise<void> }) {
  const [l, setL] = useState<{ kimlik: string; uygunsuzluk_no: string; sinif: string; gercek_durum: string; dayanak_olcut: string; statu: string; firma_yaniti: string | null }[]>([]); const [yn, setYn] = useState<Record<string, string>>({});
  const yukle = () => istek<typeof l>('/firma-portal/uygunsuzluklar').then(setL).catch(() => setL([]));
  useEffect(() => { void yukle(); }, []);
  const acik = l.filter((u) => u.statu !== 'Kapalı' && u.statu !== 'Geçersiz');
  if (!acik.length) return null;
  return <Blok baslik="Uygunsuzluklar">{acik.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Uygunsuzluk No</th><th className="sut-dar">Sınıf</th><th>Gerçek Durum</th><th>Ölçüt</th><th>Yanıtınız</th><th>Yanıt</th></tr></thead>
    <tbody>{acik.map((u) => <tr key={u.kimlik}><td data-ad="Uygunsuzluk No"><b>{u.uygunsuzluk_no}</b></td><td data-ad="Sınıf" className="sut-dar"><em className="rozet lac">{u.sinif}</em></td><td data-ad="Gerçek Durum">{u.gercek_durum}</td><td data-ad="Ölçüt">{u.dayanak_olcut}</td><td data-ad="Yanıtınız">{u.firma_yaniti || '—'}</td><td data-ad="Yanıt">
    <label htmlFor={`tu-${u.kimlik}`}>Yanıt ve Düzeltici Faaliyet</label><input required id={`tu-${u.kimlik}`} value={yn[u.kimlik] ?? ''} onChange={(e) => setYn({ ...yn, [u.kimlik]: e.target.value })} />
    <EksikSatiri eylem="Yanıt gönderilemez" eksik={[!yn[u.kimlik]?.trim() && 'Yanıt ve Düzeltici Faaliyet'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!yn[u.kimlik]?.trim()} onClick={() => void yap(() => istek(`/firma-portal/uygunsuzluk/${u.kimlik}/yanit`, { yanit: yn[u.kimlik] }), 'Yanıtınız iletildi.').then(yukle)}>Yanıtı Gönder</button></td></tr>)}</tbody></STablo></div>}</Blok>;
}

export function TedarikciAna({ ben, bolum = 'ana' }: { ben: Ben; bolum?: 'ana' | 'siparis' | 'teklif' }) {
  const [v, setV] = useState<TedarikciV | null>(null); const [fy, setFy] = useState<Record<string, { fiyat: string; sure: string }>>({});
  const [ka, setKa] = useState<Record<string, { kod: string; teslim: string; gerekce: string }>>({});
  const [se, setSe] = useState<Record<string, { tarih: string; irsaliye: string; tasiyici: string; lot: string; belge: string; sertifika?: string }>>({});
  const [fa, setFa] = useState<Record<string, { no: string; tarih: string; tutar: string; belge: string }>>({});
  const yukle = () => istek<TedarikciV>('/tedarikci-portal/ana').then(setV);
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yap(yukle); }, []);
  if (!v) return <Mesaj />;
  const bekT = v.talepler.filter((t) => t.durum === 'Yanıt Bekliyor');
  // T3-107: yanıtlanan teklif son zamana kadar düzeltilebilir.
  const duzT = v.talepler.filter((t) => t.durum === 'Yanıtlandı' && new Date(t.son_zaman).getTime() > Date.now());
  // YG-1577; F5-D1: ana ekranın ilk kutusu kabulünüzü bekleyen siparişlerdir; Siparişler ve Teklifler ayrı menü değildir (eski bağlantılar tam listeyi açar).
  const gorunenS = bolum === 'ana' ? v.siparisler.filter((s) => s.statu === 'Verildi' && !s.tedarikci_kabul) : v.siparisler;
  // YG-1577, K28: sevk bekleyen siparişler teslim tarihine göre sıralanır; tarihi geçen sevk Sıradaki İşiniz'de acil satırdır.
  const bugun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const teslimT = (s: TedarikciV['siparisler'][number]) => String(s.tedarikci_teslim_tarihi ?? s.teslim_tarihi);
  // EKSD-11 (CEO 22.12.2026): sevk edilmiş, faturası henüz girilmemiş sipariş bekleyen iştir (Fatura Gönderiniz); Sıradaki Adım ve Bekleyen İşlerim aynı listeden okur.
  const faturaS = v.siparisler.filter((s) => s.tedarikci_kabul === 'Kabul' && s.sevk_var && !['Kapandı', 'İptal'].includes(s.statu) && !v.faturalar.some((f) => f.siparis_no === s.siparis_no));
  // K28: yaklaşan sevkler Sevk Bekleyen Siparişler listesinde teslim tarihine göre sıralıdır (sevkS).
  const teklifKart = (t: TedarikciV['talepler'][number]) => (
    <div className="soru" id={`tt-${t.kimlik}`} key={t.kimlik}>
      <span><b className="koyu">{t.talep_no}</b> <SonTarih zaman={t.son_zaman} kucuk /></span>
      {t.durum === 'Yanıtlandı' && <Aciklama>Teklifinizi gönderdiniz. Yanıt son zamanına kadar fiyatı veya teslim süresini düzeltip yeniden gönderebilirsiniz; yeni değerler öncekinin yerine geçer.</Aciklama>}
      {t.kalemler.map((k) => { const a = fy[k.kimlik] ?? { fiyat: k.birim_fiyat_eur != null ? String(k.birim_fiyat_eur).replace('.', ',') : '', sure: k.teslim_suresi_gun != null ? String(k.teslim_suresi_gun) : '' }; return <div key={k.kimlik}><div>{k.urun_tanimi}{k.uretici_parca_no ? ` · ${k.uretici_parca_no}` : ''} · {miktar(k.miktar)} {k.birim}</div><div className="iki-tarih"><div><label htmlFor={`tf-${k.kimlik}`}>Birim Fiyat (EUR)</label><input id={`tf-${k.kimlik}`} inputMode="decimal" value={a.fiyat} onChange={(e) => setFy({ ...fy, [k.kimlik]: { ...a, fiyat: e.target.value } })} /></div><div><label htmlFor={`ts-${k.kimlik}`}>Teslim Süresi (Gün)</label><input id={`ts-${k.kimlik}`} inputMode="numeric" value={a.sure} onChange={(e) => setFy({ ...fy, [k.kimlik]: { ...a, sure: e.target.value } })} /></div></div></div>; })}
      <button className="btn2 birincil" onClick={() => void yap(() => istek(`/tedarikci-portal/talep/${t.kimlik}/yanit`, { duzeltme: t.durum === 'Yanıtlandı', kalemler: t.kalemler.map((k) => ({ kimlik: k.kimlik, fiyat: sayi(fy[k.kimlik]?.fiyat ?? (k.birim_fiyat_eur != null ? String(k.birim_fiyat_eur).replace('.', ',') : '')), sure: sayiOku(fy[k.kimlik]?.sure ?? (k.teslim_suresi_gun != null ? String(k.teslim_suresi_gun) : '')) })) }), t.durum === 'Yanıtlandı' ? 'Düzeltilmiş teklifiniz iletildi; geçerlilik 30 gündür.' : 'Teklifiniz iletildi; geçerlilik 30 gündür.')}>{t.durum === 'Yanıtlandı' ? <>Düzeltilmiş Teklifi Gönder</> : <>Teklifi Gönder</>}</button>{/* F5-D1: düğme adı kaynakta düz metin */}
    </div>
  );
  const siparisKart = (s: TedarikciV['siparisler'][number]) => {
    const a = ka[s.kimlik] ?? { kod: '', teslim: '', gerekce: '' }; const b = se[s.kimlik] ?? { tarih: '', irsaliye: '', tasiyici: '', lot: '', belge: '' }; const c = fa[s.kimlik] ?? { no: '', tarih: '', tutar: '', belge: '' };
    return (
      <div className="soru" id={`ts-${s.kimlik}`} key={s.kimlik}>
        {/* EKSD-13 (CEO 22.12.2026): tek güncel durum rozeti; bilgiler etiketli satırlarda */}
        <div className="ust2"><b className="koyu">{s.siparis_no}</b><em className={`rozet ${durumRenk(siparisDurumu(s))}`}>{siparisDurumu(s)}</em></div>
        <AD et="Tutar (KDV Hariç)">{eur(s.kdv_haric_eur)}</AD><AD et="Teslim Yeri">{s.teslim_yeri}</AD>{s.tedarikci_kabul === 'Kabul' && <AD et="Söz Verilen Teslim">{tarih(s.tedarikci_teslim_tarihi)}</AD>}
        {s.fatura_kuru && <Aciklama>{`Faturanızı ${ay(s.fatura_kuru.tarih.split('-').reverse().join('.'))} tarihli, ${ay(s.fatura_kuru.kurTarihi.split('-').reverse().join('.'))} TCMB satış kuru ${ay(String(s.fatura_kuru.kur).replace('.', ','))} ile TL düzenleyiniz.`}</Aciklama>}
        {s.kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ürün</th><th className="sut-dar">Üretici Parça No</th><th className="sayi">Miktar</th><th className="sut-dar">Birim</th><th className="tutar">Birim Bedel</th></tr></thead><tbody>{s.kalemler.map((k) => <tr key={k.uretici_parca_no + k.urun_tanimi}><td data-ad="Ürün"><b>{k.urun_tanimi}</b></td><td data-ad="Üretici Parça No" className="sut-dar">{k.uretici_parca_no}</td><td data-ad="Miktar" className="sayi">{miktar(k.miktar)}</td><td data-ad="Birim" className="sut-dar">{k.birim}</td><td data-ad="Birim Bedel" className="tutar">{eur(k.birim_bedel_eur)}</td></tr>)}</tbody></STablo></div>}
        {s.statu === 'Verildi' && !s.tedarikci_kabul && <>
          <div className="iki-tarih"><div><label htmlFor={`sk-t-${s.kimlik}`}>Teslim Tarihi</label><input id={`sk-t-${s.kimlik}`} type="date" min={bugun} value={a.teslim} onChange={(e) => setKa({ ...ka, [s.kimlik]: { ...a, teslim: e.target.value } })} /></div><div><label htmlFor={`sk-k-${s.kimlik}`}>Onay Kodu</label><input id={`sk-k-${s.kimlik}`} inputMode="numeric" value={a.kod} onChange={(e) => setKa({ ...ka, [s.kimlik]: { ...a, kod: e.target.value } })} /></div></div><OnayKoduYardim yaz={(kod) => setKa({ ...ka, [s.kimlik]: { ...a, kod } })} />
          <button className="btn evet" onClick={() => void yap(() => istek(`/tedarikci-portal/siparis/${s.kimlik}/yanit`, { kabul: true, kod: a.kod, teslim: a.teslim }), 'Siparişi kabul ettiniz.')}>Siparişi Kabul Ediyorum</button>
          <label htmlFor={`sk-g-${s.kimlik}`}>Gerekçe</label><input id={`sk-g-${s.kimlik}`} value={a.gerekce} onChange={(e) => setKa({ ...ka, [s.kimlik]: { ...a, gerekce: e.target.value } })} />
          <button className="btn hayir" onClick={() => void yap(() => istek(`/tedarikci-portal/siparis/${s.kimlik}/yanit`, { kabul: false, gerekce: a.gerekce }), 'Yanıtınız iletildi.')}>Kabul Etmiyorum</button>
        </>}
        {kalanSevk(s) && <>
          {s.sevk_var && <Aciklama>LGM siparişin bir bölümünü teslim aldı. Kalan miktarı gönderdiğinizde yeni irsaliyeyle sevk bildiriniz.</Aciklama>}
          <div className="iki-tarih"><div><label htmlFor={`sv-t-${s.kimlik}`}>Sevk Tarihi</label><input id={`sv-t-${s.kimlik}`} type="date" max={bugun} value={b.tarih} onChange={(e) => setSe({ ...se, [s.kimlik]: { ...b, tarih: e.target.value } })} /></div><div><label htmlFor={`sv-i-${s.kimlik}`}>İrsaliye No</label><input id={`sv-i-${s.kimlik}`} value={b.irsaliye} onChange={(e) => setSe({ ...se, [s.kimlik]: { ...b, irsaliye: e.target.value } })} /></div></div>
          <div className="iki-tarih"><div><label htmlFor={`sv-s-${s.kimlik}`}>Taşıyıcı</label><input id={`sv-s-${s.kimlik}`} value={b.tasiyici} onChange={(e) => setSe({ ...se, [s.kimlik]: { ...b, tasiyici: e.target.value } })} /></div><div><label htmlFor={`sv-l-${s.kimlik}`}>Lot No</label><input id={`sv-l-${s.kimlik}`} value={b.lot} onChange={(e) => setSe({ ...se, [s.kimlik]: { ...b, lot: e.target.value } })} /></div></div>
          <BelgeSec ad="İrsaliye" bagTuru="Kuruluş" bagKimligi={v.kurulus} deger={b.belge} sec={(x) => setSe({ ...se, [s.kimlik]: { ...b, belge: x } })} />
          <BelgeSec ad="Sertifika (Varsa)" bagTuru="Kuruluş" bagKimligi={v.kurulus} deger={b.sertifika ?? ''} sec={(x) => setSe({ ...se, [s.kimlik]: { ...b, sertifika: x } })} />
          <button className="btn2 ertele" disabled={!b.belge} onClick={() => void yap(() => istek(`/tedarikci-portal/siparis/${s.kimlik}/sevk`, b), 'Sevk bildiriminiz iletildi.')}>Sevk Bildir</button>
        </>}
        {s.tedarikci_kabul === 'Kabul' && <>
          <div className="iki-tarih"><div><label htmlFor={`sf-n-${s.kimlik}`}>Fatura No</label><input id={`sf-n-${s.kimlik}`} value={c.no} onChange={(e) => setFa({ ...fa, [s.kimlik]: { ...c, no: e.target.value } })} /></div><div><label htmlFor={`sf-t-${s.kimlik}`}>Fatura Tarihi</label><input id={`sf-t-${s.kimlik}`} type="date" value={c.tarih} onChange={(e) => setFa({ ...fa, [s.kimlik]: { ...c, tarih: e.target.value } })} /></div></div>
          <label htmlFor={`sf-u-${s.kimlik}`}>KDV Hariç Tutar (EUR)</label><input id={`sf-u-${s.kimlik}`} inputMode="decimal" value={c.tutar} onChange={(e) => setFa({ ...fa, [s.kimlik]: { ...c, tutar: e.target.value } })} />
          <BelgeSec ad="Fatura Belgesi" bagTuru="Kuruluş" bagKimligi={v.kurulus} deger={c.belge} sec={(x) => setFa({ ...fa, [s.kimlik]: { ...c, belge: x } })} />
          <EksikSatiri eylem="Fatura gönderilemez" eksik={[!c.belge && 'Fatura Belgesi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!c.belge} onClick={() => void yap(() => istek(`/tedarikci-portal/siparis/${s.kimlik}/fatura`, { no: c.no, tarih: c.tarih, tutar: sayi(c.tutar), belge: c.belge }), 'Faturanız kaydedildi.')}>Fatura Gönder</button>
        </>}
      </div>
    );
  };
  if (bolum !== 'ana') return (
    <>
      <h1 className="selam">{bolum === 'siparis' ? 'Siparişler' : 'Teklifler'}</h1><Mesaj />
      {bolum === 'siparis' && <TedarikciUygunsuzluk yap={yap} />}
      {bolum === 'teklif' && <Blok baslik="Teklif Talepleri">
        {bekT.length === 0 && <Bos m="Bekleyen teklif talebi bulunmamaktadır." adim="LGM teklif talebi gönderdiğinde burada görünür." />}
        {bekT.map(teklifKart)}
      </Blok>}
      {bolum === 'teklif' && duzT.length > 0 && <Blok baslik="Gönderdiğiniz Teklifler (Son Zamana Kadar Düzeltilebilir)">{duzT.map(teklifKart)}</Blok>}
      {/* EKSD-13 (CEO 22.12.2026): sayfa başlığı tekrar etmez; açık ve tamamlanan siparişler ayrı kutuda */}
      {bolum === 'siparis' && <Blok baslik="Açık Siparişler">
        {gorunenS.filter((s) => !SIPARIS_BITTI.includes(s.statu)).length === 0 && <Bos m="Açık sipariş bulunmamaktadır." adim="Teklifiniz kabul edilip sipariş gönderildiğinde burada görünür." />}
        {gorunenS.filter((s) => !SIPARIS_BITTI.includes(s.statu)).map(siparisKart)}
      </Blok>}
      {bolum === 'siparis' && gorunenS.some((s) => SIPARIS_BITTI.includes(s.statu)) && <Blok baslik="Tamamlanan Siparişler">
        {gorunenS.filter((s) => SIPARIS_BITTI.includes(s.statu)).map(siparisKart)}
      </Blok>}
    </>
  );
  // F5-D1 (CEO 27.12.2026, A): Ana Sayfa ile Siparişler tek ekran (Teklif Talepleri de bu ekranda). Sıra: Sıradaki Adım, kabulünüzü bekleyen siparişler,
  // sevk bekleyen siparişler, teklif talepleri, fatura bekleyen siparişler; diğer açık ve tamamlanan siparişler kapalı kutuda. Her sipariş tek kutuda görünür.
  // Düğme adları (Siparişi Kabul Ediyorum, Sevk Bildir, Teklifi Gönder, Fatura Gönder) değişmedi. Eski Siparişler ve Teklifler bağlantıları çalışır (bolum).
  const kabulS = gorunenS;
  const sevkS = v.siparisler.filter((s) => kalanSevk(s) && !SIPARIS_BITTI.includes(s.statu)).sort((a, c) => teslimT(a).localeCompare(teslimT(c)));
  const isteki = new Set([...kabulS, ...sevkS, ...faturaS].map((s) => s.kimlik));
  const digerS = v.siparisler.filter((s) => !SIPARIS_BITTI.includes(s.statu) && !isteki.has(s.kimlik));
  const bitenS = v.siparisler.filter((s) => SIPARIS_BITTI.includes(s.statu) && !isteki.has(s.kimlik));
  const gec = (s: TedarikciV['siparisler'][number]) => Boolean(s.tedarikci_teslim_tarihi ?? s.teslim_tarihi) && teslimT(s) < bugun;
  // K28 (CEO 01.01.2027): dört bölüm. Sıradaki İşiniz: her bekleyen iş tek satırda saygılı rica cümlesiyle; iş kartları (kabul, sevk, teklif, fatura) listenin
  // altında F5-D1 sırasıyla. İşlerim: açık siparişler (durum ve son durum); Destek; Diğer: gönderilen teklifler, tamamlanan siparişler ve faturalar. Durum Sayıları kaldırıldı.
  const gun = (x: string) => x.split('-').reverse().join('.');
  const isler: DisIs[] = ([
    ...kabulS.map((x) => ({ anahtar: `k-${x.kimlik}`, beklenen: `${x.siparis_no} siparişini incelemenizi ve kabul yanıtınızı iletmenizi rica ederiz.`, dugme: 'Siparişi Yanıtla', tikla: () => bolumeGit(`ts-${x.kimlik}`) })),
    ...sevkS.map((x) => ({ anahtar: `s-${x.kimlik}`, acil: gec(x), beklenen: gec(x) ? `${x.siparis_no} siparişinin teslim tarihi (${gun(teslimT(x))}) geçti; sevk bilgisini girmenizi rica ederiz.` : `${x.siparis_no} siparişini ${gun(teslimT(x))} tarihine kadar sevk edip sevk bilgisini girmenizi rica ederiz.`, dugme: 'Sevk Bildir', tikla: () => bolumeGit(`ts-${x.kimlik}`) })),
    ...bekT.map((t) => ({ anahtar: `t-${t.kimlik}`, beklenen: `${t.talep_no} teklif talebine fiyat ve teslim sürenizi ${kadar(t.son_zaman)} iletmenizi rica ederiz.`, dugme: 'Teklifi Hazırla', tikla: () => bolumeGit(`tt-${t.kimlik}`) })),
    ...faturaS.filter((x) => !sevkS.includes(x)).map((x) => ({ anahtar: `f-${x.kimlik}`, beklenen: `${x.siparis_no} siparişi sevk edildi; faturanızı göndermenizi rica ederiz.`, dugme: 'Fatura Gönder', tikla: () => bolumeGit(`ts-${x.kimlik}`) })),
  ] as DisIs[]).sort((a, c) => Number(Boolean(c.acil)) - Number(Boolean(a.acil)));
  const SON: Record<string, string> = { 'Kabul Bekliyor': 'Kabul yanıtınızı rica ederiz.', Kabul: 'Sevk bilginizi bekliyoruz.', 'Sevk Edildi': 'Sevk bildiriminiz alındı; teslim alındığında size bildirilecektir.', 'Kısmi Teslim': 'Kalan miktarın sevkini bekliyoruz.' };
  const acikS = v.siparisler.filter((x) => !SIPARIS_BITTI.includes(x.statu));
  const satirlar: DisSatir[] = acikS.map((x) => ({ anahtar: x.kimlik, dosyaNo: x.siparis_no, ust: `Teslim Yeri: ${x.teslim_yeri} · Teslim: ${gun(teslimT(x))}`, durum: siparisDurumu(x), renk: durumRenk(siparisDurumu(x)),
    cumle: faturaS.includes(x) && !sevkS.includes(x) ? 'Faturanızı göndermenizi rica ederiz.' : SON[siparisDurumu(x)] ?? null, ...(isteki.has(x.kimlik) ? { ac: () => bolumeGit(`ts-${x.kimlik}`) } : {}) }));
  return (
    <DisAnaKabi ad={ben.adSoyad}>
      <Mesaj />
      <SiradakiIsiniz isler={isler} bos="Şu an yapmanız gereken bir iş yok. LGM sipariş veya teklif talebi gönderdiğinde burada görünür ve size bildirim gönderilir. Teşekkür ederiz."
        ek={<>
          <TedarikciUygunsuzluk yap={yap} />
          {kabulS.length > 0 && <Blok baslik="Kabulünüzü Bekleyen Siparişler">{kabulS.map(siparisKart)}</Blok>}
          {sevkS.length > 0 && <Blok baslik="Sevk Bekleyen Siparişler">{sevkS.map((s) => <div key={`s-${s.kimlik}`}>{gec(s) && <div className="hata kart-sol" role="alert">Sevk Gecikti · Teslim: {teslimT(s).split('-').reverse().join('.')}</div>}{siparisKart(s)}</div>)}</Blok>}
          {bekT.length > 0 && <Blok baslik="Teklif Talepleri">{bekT.map(teklifKart)}</Blok>}
          {/* T3-132: kısmi teslimde sevk de bekleyen sipariş yalnız Sevk Bekleyen kutusunda görünür (kartta fatura formu da vardır). */}{faturaS.some((x) => !sevkS.includes(x)) && <Blok baslik="Fatura Bekleyen Siparişler">{faturaS.filter((x) => !sevkS.includes(x)).map(siparisKart)}</Blok>}
        </>} />
      <DosyaListesi baslik="İşlerim" satirlar={satirlar} bos="Açık siparişiniz bulunmuyor. Teklifiniz kabul edilip sipariş gönderildiğinde burada görünür." alt={digerS.length > 0 && <KapaliBolum b="Diğer Açık Siparişler" sayi={`${digerS.length} Sipariş`}>{digerS.map(siparisKart)}</KapaliBolum>} />
      <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Bir siparişle ilgili bilgi için LGM Tedarik Uzmanına da ulaşabilirsiniz." />
      <DigerBolum ogeler={[
        duzT.length > 0 && { ad: 'Gönderdiğiniz Teklifler (Son Zamana Kadar Düzeltilebilir)', icerik: <>{duzT.map(teklifKart)}</> },
        bitenS.length > 0 && { ad: 'Tamamlanan Siparişler', icerik: <>{bitenS.map(siparisKart)}</> },
        v.faturalar.length > 0 && { ad: 'Faturalarım', icerik: <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Fatura No</th><th className="sut-dar">Sipariş No</th><th className="sut-dar">Tarih</th><th className="tutar">Tutar</th><th className="sut-dar">Vade</th><th className="sut-dar">Ödeme</th></tr></thead>
          <tbody>{v.faturalar.map((x) => <tr key={x.kimlik}><td data-ad="Fatura No" className="sut-dar"><b>{x.fatura_no}</b></td><td data-ad="Sipariş No" className="sut-dar">{x.siparis_no}</td><td data-ad="Tarih" className="sut-dar">{tarih(x.tarih)}</td><td data-ad="Tutar" className="tutar">{eur(x.tutar_eur)}</td><td data-ad="Vade" className="sut-dar">{tarih(x.vade)}</td><td data-ad="Ödeme" className="sut-dar"><em className={`rozet ${durumRenk(x.odeme_durumu)}`}>{x.odeme_durumu}</em></td></tr>)}</tbody></STablo></div> },
      ]} />
    </DisAnaKabi>
  );
}

interface TesisTalep { kimlik: string; tur: string; hedef_tarih: string; durum: string; tesis_izin_no: string | null; red_gerekcesi: string | null; ticari_unvan: string; renk?: string | null }

/** YG-1447: dosya içinde Tesis İşlemleri listesi; açmak Dosya Sorumlusunun işidir. */
export function TesisIslemleri({ id, ds }: { id: string; ds: boolean }) {
  const [l, setL] = useState<TesisTalep[]>([]); const [t, setT] = useState<{ kimlik: string; ticari_unvan: string }[]>([]); const [f, setF] = useState({ tesis: '', tur: 'Saha Girişi', hedef: '', aciklama: '' });
  const yukle = () => istek<TesisTalep[]>(`/dosya/${id}/tesis-talepleri`).then(setL);
  const { yap, Mesaj } = useYap(yukle);
  const [bu, setBu] = useState<{ ticari_unvan: string; tur: string; bitis: string; dolmus: boolean }[]>([]); /* YG-1447 */
  useEffect(() => { void yukle().catch(() => {}); if (ds) { void istek<typeof t>('/tesis-listesi').then(setT).catch(() => {}); void istek<typeof bu>(`/dosya/${id}/firma-belge-uyarilari`).then(setBu).catch(() => setBu([])); } }, [id]);
  if (!ds && !l.length) return null;
  return (
    <Blok baslik="Tesis İşlemleri">
      <Mesaj />
      {bu.map((x, n) => <div key={n} className="uyari">Firma Sicil Belgesi: {x.ticari_unvan} · {x.tur} · {x.dolmus ? 'süresi doldu' : 'süresi doluyor'} ({tarih(x.bitis)})</div>)}
      {l.map((x) => <div key={x.kimlik}>{x.renk && <em className={`rozet ${x.renk === 'Kırmızı' ? 'kirmizi' : x.renk === 'Sarı' ? 'sari' : 'yesil'}`}>{x.renk}</em>} {x.ticari_unvan} · {x.tur} · {tarih(x.hedef_tarih)} · {x.durum}{x.tesis_izin_no ? ` · İzin No: ${x.tesis_izin_no}` : ''}{x.red_gerekcesi ? ` · ${x.red_gerekcesi}` : ''}{ds && x.durum !== 'Geri Çekildi' && <TesisYazisma id={id} talep={x.kimlik} yap={yap} />}</div>)}
      {ds && <>
        <div className="yan"><label htmlFor="tis-t">Tesis</label><select id="tis-t" value={f.tesis} onChange={(e) => setF({ ...f, tesis: e.target.value })}><option value="">Seçiniz</option>{t.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ticari_unvan}</option>)}</select>
        <label htmlFor="tis-u">İşlem</label><select id="tis-u" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Saha Girişi', 'Çalışma İzni', 'Çekek Randevusu', 'Kalış Uzatma'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="tis-h">Hedef Tarih</label><input id="tis-h" type="date" value={f.hedef} onChange={(e) => setF({ ...f, hedef: e.target.value })} /></div>
        <label htmlFor="tis-a">Açıklama</label><input id="tis-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
        <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/tesis-talebi`, f), 'Talep tesise iletildi.')}>Tesise Talep Gönder</button>
      </>}
    </Blok>
  );
}

/** YG-1447: firmadan veya tesisten gelen yazışmanın hızlı girişi (özet, ek, durum, yeni hedef tarih). */
function TesisYazisma({ id, talep, yap }: { id: string; talep: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void> }) {
  const [f, setF] = useState({ kaynak: 'Firma', ozet: '', durum: 'Yanıt Bekliyor', izinNo: '', yeniHedef: '', belge: '' }); const [l, setL] = useState<{ kaynak: string; ozet: string; durum: string; yeni_hedef: string | null; zaman: string; giren: string }[]>([]);
  const yk = () => istek<typeof l>(`/tesis-talebi/${talep}/yazismalar`).then(setL).catch(() => setL([]));
  const sor = () => void istek<{ firma: string; telefon: string | null; metin: string }>(`/tesis-talebi/${talep}/firmaya-sor`).then((r) => { const no = (r.telefon ?? '').replace(/\D/g, '').replace(/^0/, '90'); window.open(`https://wa.me/${no}?text=${encodeURIComponent(r.metin)}`, '_blank', 'noopener'); }).catch((e) => alert(e.message)); // MTN-8 BLD-107
  return <details onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) void yk(); }}><summary>Yazışma Gir</summary><Talimat b="Yazışma Gir" />
    <div className="dugmeler"><button type="button" className="btn2 kucuk birincil" onClick={sor}>Firmaya Sor (WhatsApp)</button></div>
    {l.map((x, n) => <div key={n} className="not">{damga(x.zaman)} · {x.kaynak} · {x.durum}{x.yeni_hedef ? ` · Yeni hedef ${tarih(x.yeni_hedef)}` : ''} · {x.ozet} · {x.giren}</div>)}
    <label htmlFor={`ty-k-${talep}`}>Kaynak</label><select id={`ty-k-${talep}`} value={f.kaynak} onChange={(e) => setF({ ...f, kaynak: e.target.value })}><option>Firma</option><option>Tesis</option></select>
    <label htmlFor={`ty-o-${talep}`}>Yazışma Özeti</label><input required id={`ty-o-${talep}`} value={f.ozet} onChange={(e) => setF({ ...f, ozet: e.target.value })} />
    <label htmlFor={`ty-d-${talep}`}>Durum</label><select id={`ty-d-${talep}`} value={f.durum} onChange={(e) => setF({ ...f, durum: e.target.value })}>{['Yanıt Bekliyor', 'Onaylı', 'İzin Verilmedi'].map((x) => <option key={x}>{x}</option>)}</select>
    {f.durum === 'Onaylı' && <><label htmlFor={`ty-i-${talep}`}>Tesis İzin No</label><input id={`ty-i-${talep}`} value={f.izinNo} onChange={(e) => setF({ ...f, izinNo: e.target.value })} /></>}
    <label htmlFor={`ty-h-${talep}`}>Yeni Hedef Tarih</label><input id={`ty-h-${talep}`} type="date" value={f.yeniHedef} onChange={(e) => setF({ ...f, yeniHedef: e.target.value })} />
    <BelgeSec ad="Yazışma Eki" bagTuru="Dosya" bagKimligi={id} deger={f.belge} sec={(v) => setF({ ...f, belge: v })} />
    <EksikSatiri eylem="Yazışma kaydedilemez" eksik={[!f.ozet.trim() && 'Özet'].filter((x): x is string => Boolean(x))} /><button className="btn2 kucuk birincil" disabled={!f.ozet.trim()} onClick={() => void yap(() => istek(`/tesis-talebi/${talep}/yazisma`, { ...f, izinNo: f.izinNo || undefined, yeniHedef: f.yeniHedef || undefined, belge: f.belge || undefined }).then(yk), 'Yazışma kaydedildi.')}>Yazışmayı Kaydet</button>
  </details>;
}

interface TeklifTalebi { kimlik: string; talep_no: string; durum: string; gecerlilik: string | null; ticari_unvan: string; kalemler: { urun_tanimi: string; miktar: string; birim: string; birim_fiyat_eur: string | null; teslim_suresi_gun: number | null }[] }

/** YG-298: tedarikçiden teklif talebi; Tedarik Uzmanı açar. */
export function TeklifTalebiBolumu({ id, roller }: { id: string; roller: string[] }) {
  const [l, setL] = useState<TeklifTalebi[]>([]); const [ted, setTed] = useState<{ kimlik: string; ticari_unvan: string; engel: string | null }[]>([]); const [f, setF] = useState({ tedarikci: '', sonZaman: '', tanim: '', parcaNo: '', miktar: '1', birim: 'adet', satir: '' }); const [satirlar, setSatirlar] = useState<{ kimlik: string; satir_kodu: string; aciklama: string }[]>([]);
  const ts = roller.includes('Tedarik Uzmanı');
  const [kar, setKar] = useState<{ kimlik: string; talepNo: string; tedarikci: string; kdvHaric: number; teslimGun: number | null; gecerlilik: string | null; eksikFiyat: boolean; enDusuk: boolean; onayMakami: string }[]>([]);
  const yukle = () => Promise.all([istek<TeklifTalebi[]>(`/dosya/${id}/teklif-talepleri`).then(setL), istek<typeof kar>(`/dosya/${id}/teklif-karsilastirma`).then(setKar).catch(() => {})]);
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yukle().catch(() => {}); if (ts) { void istek<typeof ted>('/firma/uygunluk?rol=Tedarikçi').then(setTed).catch(() => {}); void istek<typeof satirlar>(`/dosya/${id}/tedarik-satirlari`).then(setSatirlar).catch(() => {}); } }, [id]);
  if (!ts && !l.length) return null;
  return (
    <Blok baslik="Tedarikçi Teklif Talepleri">
      <Mesaj />
      {/* YG-1590: aynı şartla karşılaştırma; seçim gerekçesi siparişte zorunludur, onay makamı sistemce belirlenir. */}
      {kar.length > 0 && <><Bolum b="Teklif Karşılaştırma" />
        <STablo className="tablo"><thead><tr><th>Teklif</th><th>Tedarikçi</th><th>KDV Hariç Toplam</th><th>Teslim Süresi</th><th>Geçerlilik</th><th>Onay Makamı</th></tr></thead>
          <tbody>{kar.map((x) => <tr key={x.kimlik}><td>{x.talepNo}{x.enDusuk ? ' · En Düşük' : ''}</td><td>{x.tedarikci}</td><td>{x.eksikFiyat ? 'Fiyatı eksik kalem var' : eur(x.kdvHaric)}</td><td>{x.teslimGun !== null ? `${x.teslimGun} Gün` : '---'}</td><td>{x.gecerlilik ? tarih(x.gecerlilik) : '---'}</td><td>{x.onayMakami}</td></tr>)}</tbody></STablo>
        <Aciklama>En düşük teklif dışındaki seçimde gerekçe siparişte yazılır; onay makamı sistemce belirlenir.</Aciklama></>}
      {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Talep No</th><th>Tedarikçi</th><th className="sut-dar">Durum</th><th className="sut-dar">Geçerlilik</th><th>Kalemler</th></tr></thead>
      <tbody>{l.map((t) => <tr key={t.kimlik}><td data-ad="Talep No"><b>{t.talep_no}</b></td><td data-ad="Tedarikçi">{t.ticari_unvan}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(t.durum)}`}>{t.durum}</em></td><td data-ad="Geçerlilik" className="sut-dar">{t.gecerlilik ? tarih(t.gecerlilik) : '—'}</td><td data-ad="Kalemler">{t.kalemler.length ? t.kalemler.map((k, n) => <div key={n}>{k.urun_tanimi} · {miktar(k.miktar)} {k.birim}{k.birim_fiyat_eur !== null ? ` · ${eur(k.birim_fiyat_eur)} · ${k.teslim_suresi_gun} Gün` : ''}</div>) : '—'}</td></tr>)}</tbody></STablo></div>}
      {ts && <>
        <div className="yan"><label htmlFor="tt-t">Tedarikçi</label><select id="tt-t" value={f.tedarikci} onChange={(e) => setF({ ...f, tedarikci: e.target.value })}><option value="">Seçiniz</option>{ted.filter((x) => !x.engel).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ticari_unvan}</option>)}</select>
        <label htmlFor="tt-s">Yanıt Son Zamanı</label><input id="tt-s" type="datetime-local" min={new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)} value={f.sonZaman} onChange={(e) => setF({ ...f, sonZaman: e.target.value })} /></div>
        <label htmlFor="tt-k">Kapsam Satırı (Fiyat Teklife Geçer)</label><select id="tt-k" value={f.satir} onChange={(e) => setF({ ...f, satir: e.target.value })}><option value="">Bağlama</option>{satirlar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.satir_kodu} · {x.aciklama}</option>)}</select>
        <div className="yan"><label htmlFor="tt-u">Ürün</label><input id="tt-u" value={f.tanim} onChange={(e) => setF({ ...f, tanim: e.target.value })} />
        <label htmlFor="tt-p">Üretici Parça No</label><input id="tt-p" value={f.parcaNo} onChange={(e) => setF({ ...f, parcaNo: e.target.value })} /></div>
        <div className="iki-tarih"><div><label htmlFor="tt-m">Miktar</label><input id="tt-m" inputMode="decimal" value={f.miktar} onChange={(e) => setF({ ...f, miktar: e.target.value })} /></div><div><label htmlFor="tt-b">Birim</label><ResmiListeSecimi id="tt-b" liste="LST_OLCU_BIRIMI" deger={f.birim} degis={(x) => setF({ ...f, birim: x })} />{/* SEC-1 */}</div></div>
        <button className="btn2 birincil" onClick={() => void yap(() => istek(`/dosya/${id}/teklif-talebi`, { tedarikci: f.tedarikci, sonZaman: f.sonZaman && new Date(f.sonZaman).toISOString(), kalemler: [{ tanim: f.tanim, parcaNo: f.parcaNo, miktar: sayi(f.miktar), birim: f.birim, satir: f.satir || undefined }] }), 'Teklif talebi gönderildi.')}>Teklif Talebi Gönder</button>
      </>}
    </Blok>
  );
}

/** YG-938: Çözüm Ortağı saha oryantasyonu; firma yetkilisi dersin verildiği personeli işaretler. */
export function SahaOryantasyonu() {
  const [l, setL] = useState<{ kimlik: string; ad: string; icerik: string; surum: number; verilenler: string[] }[]>([]); const [p, setP] = useState<{ kimlik: string; ad_soyad: string; aktif: boolean }[]>([]);
  const [sec, setSec] = useState<Record<string, string[]>>({}); const [m, setM] = useState('');
  const yk = () => Promise.all([istek<typeof l>('/firma-portal/oryantasyon').then(setL), istek<typeof p>('/firma-portal/personel').then((x) => setP(x.filter((y) => y.aktif)))]).catch(() => undefined);
  useEffect(() => { void yk(); }, []);
  if (!l.length) return null;
  return <><Bolum b="Saha Oryantasyonu" /><SonucSatiri m={m} />
    {l.map((d) => <details className="ozet" key={d.kimlik}><summary>{d.ad} · Sürüm {d.surum} · {d.verilenler.length}/{p.length} personel</summary>
      <div className="not" style={{ whiteSpace: 'pre-wrap' }}>{d.icerik}</div>
      {p.filter((x) => !d.verilenler.includes(x.kimlik)).map((x) => <label key={x.kimlik}><input type="checkbox" checked={(sec[d.kimlik] ?? []).includes(x.kimlik)} onChange={(e) => setSec({ ...sec, [d.kimlik]: e.target.checked ? [...(sec[d.kimlik] ?? []), x.kimlik] : (sec[d.kimlik] ?? []).filter((z) => z !== x.kimlik) })} /> {x.ad_soyad}</label>)}
      <button className="btn2 kucuk evet" disabled={!(sec[d.kimlik] ?? []).length} onClick={() => void istek(`/firma-portal/oryantasyon/${d.kimlik}`, { personel: sec[d.kimlik] }).then(() => { setM('Oryantasyon kaydedildi.'); setSec({ ...sec, [d.kimlik]: [] }); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Oryantasyon Verildi</button></details>)}</>;
}

/** YG-994: kurum yöneticisi kullanıcıların işlevini (Teklif ve Mali, Saha, Kalite, Yönetici) belirler; işlem bu işleve göre sınırlanır. */
export function FirmaKullaniciIslevleri() {
  const [v, setV] = useState<{ islevler: string[]; yonetici?: boolean; kullanicilar: { kimlik: string; ad_soyad: string; islevler: string[] }[] } | null>(null); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/firma-portal/kullanicilar').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const degis = (k: { kimlik: string; islevler: string[] }, x: string, acik: boolean) => void istek(`/firma-portal/kullanici/${k.kimlik}/islev`, { islevler: acik ? [...k.islevler, x] : k.islevler.filter((z) => z !== x) }).then(() => { setM('Kullanıcı işlevi güncellendi.'); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <><Bolum b="Kullanıcı İşlevleri" /><SonucSatiri m={m} />
    {v.kullanicilar.map((k) => <div className="ozet" key={k.kimlik}><b>{k.ad_soyad}</b>
      <div className="kanallar">{v.islevler.map((x) => <label key={x} className="kutu"><input type="checkbox" checked={k.islevler.includes(x)} disabled={!v.yonetici} onChange={(e) => degis(k, x, e.target.checked)} /><span>{x}</span></label>)}</div></div>)}</>;
}

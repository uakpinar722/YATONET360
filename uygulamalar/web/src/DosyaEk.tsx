import { EksikSatiri } from './Eksik';
import { IndirmeIzgara } from './Indirme';
import { DigerGirdi } from './DigerGirdi';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { DurumSatiri, SonucSatiri, hataIletisi } from './DurumSatiri';
import { Aciklama, ay } from './Aciklama';
import { OnayKoduYardim } from './DenemeKodu';
import { Blok, IlkOn, useIlkOn } from './SiradakiAdim';
import { STablo, durumRenk } from './SiraliTablo';
import { TeslimKurumsalEposta } from './Mutabakat';
import { NumaraDogrulama, SesKayitlari } from './IletisimKutusu';
import { DosyaWhatsappIletileri } from './GelenIletiler';
import { DosyaPostalari } from './PostaKutulari';
import { AcilSonucListesi } from './AcilSonuc';
import { ResmiBildirimSuresi } from './ResmiBildirimSuresi';
import { ErisimSeviyesi, GumrukTalimati } from './Nitelik';
import { IsEmriSec } from './IsEmriBag';
import { OnayaGonder } from './Dugme';
import { eur as eurB, sayiOku, isoZaman, tarihSaat, dosyaEt, digerAd, digerEksik } from './bicim';
import { ImzaliNusha } from './ImzaliNusha';
import { KatalogReferansi } from './KatalogReferansi';
import { YatKarada } from './YatKarada';
import { HassasGorsel } from './HassasGorsel';
import { GenelForm } from './GenelForm';
import { RaporAltbilgisi } from './RaporAltbilgisi';
import { ZorunluFormlar } from './ZorunluFormlar';
import { TeknikCizim } from './TeknikCizim';
import { BelgeOnceligi } from './BelgeOnceligi';
import { KurtarmaEk1, KurtarmaSonucKontrol } from './KurtarmaSonuc';
import { OnDegerlendirme } from './OnDegerlendirme';
import { IlkKapsam } from './IlkKapsam';
import { KritikBulgular } from './KritikBulgu';
import { Randevular } from './Randevu';
import { IletisimBilgisi } from './IletisimBilgisi';
import { IcIlerleme } from './IcIlerleme';
import { DosyaPerformans } from './DosyaPerformans';
import { ZorlukKatsayisi } from './Zorluk';
/** U2-030 (K37): ZK-1 sonrası zorluk katsayısı girişi kapalı. */
const ZORLUK_GIRISI = false as boolean;
import { useEffect, useState } from 'react';
import { DosyaDestek } from './Destek';
import { DosyaYazismasi } from './DosyaYazismasi';
import { WhatsappSohbet } from './WhatsappSohbet';
import { PortalaAc } from './PortalaAc';
import { DurumBoyutlari } from './DurumBoyutlari';
import { OnayKayitlari } from './OnayKayitlari';
import { YatGecmisi } from './YatGecmis';
import { KilometreTaslari } from './Kilometre';
import { KislikSorumlusu } from './Kislik';
import { ErtelenenKalemler } from './Ertelenen';
import { ResmiOnayIsaretleri } from './ResmiOnay';
import { YontemRaporu } from './YontemRaporu';
import { RiskRezervi } from './RiskRezervi';
import { TeslimSure } from './TeslimSure';
import { SigortaFark } from './SigortaFark';
import { OnerilenTesisler } from './BaglamaNoktasi';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { TeslimAlici } from './TeslimAlici';
import { Bos } from './Bos';
import { Bolum, Talimat } from './BolumAciklama';
import { DosyaBag } from './DosyaBag';

// EKS-3: Blok ortak bileşendir (SiradakiAdim.tsx); dosya ayrıntısında kapalı açılır kutu olur, başka yerde eskisi gibi başlık ve kutudur.
function useYap(yenile: () => unknown) {
  const [hata, setHata] = useState(''); const [not, setNot] = useState(''); const [uy, setUy] = useState(''); // İş 6 (CEO 01.01.2027): sunucu uyarısı sarı dikkat satırıdır
  const yap = async (f: () => Promise<any>, tamam?: string) => { setHata(''); setNot(''); setUy(''); try { const r = await f(); if (r?.uyari) setUy(r.uyari); else if (tamam) setNot(tamam); await yenile(); return r; } catch (x) { setHata((x as Error).message); } };
  const Mesaj = () => <SonucSatiri hata={hata} m={not} uyari={uy} />; // DRM-1: hata kırmızı engel, sonuç yeşil tamam, uyarı sarı dikkat
  return { yap, Mesaj };
}

type Yap = (f: () => Promise<unknown>, m?: string) => Promise<void>;
const sayi = (x: string) => sayiOku(x);
const gun = (x: string | null) => (x ? x.slice(0, 10).split('-').reverse().join('.') : '—');
interface TeklifOz { odeme_farki_ayri?: boolean; kimlik: string; teklif_no: string; surum_no: number; statu: string; karar: string | null; teklif_muhatabi: string }

/** İP-4 ve İP-6 dosya işlemleri: hasar no, koşul, kesin teslim, protokol, yurt dışı, kurtarma, acil temas. */
/** "a, b ve c" biçiminde liste. */
const listeVe = (l: string[]) => l.length > 1 ? `${l.slice(0, -1).join(', ')} ve ${l[l.length - 1]}` : (l[0] ?? '');
export function DosyaEkIslemler({ id, teklifler, sigortali, ticari, ds, roller, rollerim = [], firmalar, firmaTeklifleri }: { firmaTeklifleri: { kimlik: string; teklif_no: string }[]; id: string; teklifler: TeklifOz[]; sigortali: boolean; ticari: boolean; ds: boolean; roller: string[]; rollerim?: string[]; firmalar: { kurulus_ref: string; ticari_unvan: string }[] }) {
  const [kosul, setKosul] = useState<{ kimlik: string; eylem: string; son_tarih: string; gerceklesmezse: string; durum: string; sorumlu: string; kalan: number }[]>([]);
  const [deg, setDeg] = useState<{ degisiklik_no: string; tur: string; mevcut: string; onerilen: string; bedel_farki_eur: string; kumulatif_eur: string; ek_sure_gun: number; kanal: string; sigorta_onayi: string; durum: string }[]>([]);
  const [kur, setKur] = useState<{ kimlik: string; hizmet_turu: string; acil: boolean; ticari_unvan: string; yat_sahibi_onay_zamani: string | null; firma_onay_zamani: string | null; koordinator_onay_zamani: string | null; baslama_zamani: string | null; koordinatorOnaylar: boolean }[]>([]);
  const [tem, setTem] = useState<{ tur: string; ozet: string; zaman: string }[]>([]);
  const [ekip, setEkip] = useState<{ kullanici: string; ad_soyad: string; rol: string }[]>([]);
  useEffect(() => { void istek<{ ekip: typeof ekip }>(`/dosya/${id}`).then((r) => setEkip(r.ekip)).catch(() => {}); }, [id]);
  const yukle = () => Promise.all([istek<typeof kosul>(`/dosya/${id}/kosullar`).then(setKosul), istek<typeof deg>(`/dosya/${id}/degisiklikler`).then(setDeg), istek<typeof kur>(`/dosya/${id}/kurtarma`).then(setKur), istek<typeof tem>(`/acil/${id}/temas`).then(setTem)]);
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yukle().catch(() => {}); }, [id]);
  const [hn, setHn] = useState(''); const [k, setK] = useState({ teklif: '', eylem: '', sorumlu: '', son: '', gerceklesmezse: '' }); const [kb, setKb] = useState(''); const [kg, setKg] = useState(''); const [kt, setKt] = useState({ tarih: '', bedel: '' });
  const [p, setP] = useState({ tur: 'Değişiklik', mevcut: '', onerilen: '', fark: '', toplam: '', sure: '', kanal: 'YATONET 360', sigorta: 'Gerekli Değil', starih: '' }); const [pb, setPb] = useState('');
  const [ek, setEk] = useState({ firma: '', kanal: 'Telefon', kisi: '', talimat: '', tahmini: '', temasSaati: '', kabulSaati: '' }); // YG-270, YG-1456
  const [ioS, setIoS] = useState(''); // YG-555
  // F4 (CEO 26.12.2026, ADM-3 A): taslağı program yazar; sigortalı dosyada özet sigortaya ve eksperine de Dosya Sorumlusunun çift teyidiyle gider.
  const [ioT, setIoT] = useState<{ sigortaya: boolean; eksper: boolean; acente?: boolean; yatSahibiIletisimYok?: boolean; firmaFotolari?: { anahtar: string; ad: string }[] } | null>(null);
  useEffect(() => { void istek<{ sonrakiAdim: string; sigortaya: boolean; eksper: boolean }>(`/dosya/${id}/ilerleme-ozeti/taslak`).then((x) => { setIoS((o) => o || x.sonrakiAdim); setIoT(x); }).catch(() => setIoT(null)); }, [id]);
  const [ioG, setIoG] = useState<string[]>([]); const [fotolar, setFotolar] = useState<{ gorsel_no: string | null; cekim_kalemi: string; bolge_kodu: string | null }[]>([]);
  useEffect(() => { void istek<{ gorseller: typeof fotolar }>(`/dosya/${id}/saha`).then((v) => setFotolar(v.gorseller.filter((x) => x.gorsel_no))).catch(() => setFotolar([])); }, [id]);
  const [ak, setAk] = useState({ sonuc: '', risk: '', kapsam: '', gerekce: '', yetkiliKisi: '', kaynak: '', sonradan: '', devam: '' }); // YG-254
  const [ku, setKu] = useState({ hizmet: 'Kurtarma', saglayici: '', acil: false }); const [dalis, setDalis] = useState({ limanIzni: '', dalisPlani: '', enerjiIzolasyonu: '' }); const [kod, setKod] = useState(''); const [te, setTe] = useState({ tur: '112 Arandı', ozet: '' }); const [sec, setSec] = useState('Devam');
  const ret = teklifler.filter((t) => t.teklif_muhatabi === 'Sigorta Şirketi' && t.karar === 'Ret');
  const kismi = teklifler.filter((t) => t.teklif_muhatabi === 'Sigorta Şirketi' && (['Kısmi Onay', 'Ret'].includes(t.karar ?? '') || t.odeme_farki_ayri));
  return (
    <><Mesaj />{/* EKS-3: bölümler ayrı bloktur; dosya ayrıntısında her biri kendi açılır kutusudur */}
    <Blok baslik="Dosya İşlemleri">
      {ds && !sigortali && <ImzaliNusha dosya={id} teklifler={teklifler} yap={yap} />}
      {sigortali && <><label htmlFor="de-hn">Hasar Dosya No</label><input required id="de-hn" value={hn} onChange={(e) => setHn(e.target.value)} /><button className="btn2 kucuk birincil" disabled={!hn.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/hasar-no`, { no: hn }), 'Hasar dosya numarası kaydedildi.')}>Hasar No Kaydet</button></>}
      {ticari && kismi.map((t) => <div className="soru" key={t.kimlik}><span>{t.teklif_no}: Sigortaca onaylanmayan kalemler</span><button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/onaylanmayan-teklif`, {}), 'Yat sahibine ayrı teklif taslağı açıldı.')}>Yat Sahibine Teklif Aç</button></div>)}
      {ds && ret.map((t) => <div className="soru" key={t.kimlik}><span>{t.teklif_no}: Yat Sahibinin Seçimi</span><div className="tam"><label htmlFor={`de-rs-${t.kimlik}`}>Seçim</label><select id={`de-rs-${t.kimlik}`} value={sec} onChange={(e) => setSec(e.target.value)}><option>Devam</option><option>Kapanış</option><option>Devir</option></select><button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/ret-secenegi`, { secim: sec }), 'Seçim kaydedildi.')}>Seçimi Kaydet</button></div></div>)}

      <TeklifIslemleri id={id} teklifler={teklifler} firma={firmaTeklifleri} ticari={ticari} tid={roller.includes('Ticari İşler Direktörü')} yap={yap} />
      </Blok>
      <Blok baslik="Koşullu Onay" sade>
      {kosul.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Eylem</th><th>Sorumlu</th><th className="sut-dar">Son</th><th className="sayi">Kalan (Gün)</th><th>Gerçekleşmezse</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
      <tbody>{kosul.map((x) => <tr key={x.kimlik}><td data-ad="Eylem"><b>{x.eylem}</b></td><td data-ad="Sorumlu">{x.sorumlu}</td><td data-ad="Son" className="sut-dar">{gun(x.son_tarih)}</td><td data-ad="Kalan (Gün)" className="sayi">{x.durum === 'Açık' ? x.kalan : '—'}</td><td data-ad="Gerçekleşmezse">{x.gerceklesmezse}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="İşlem">
        {x.durum === 'Açık' && <div className="tam"><BelgeSec ad={`Koşul Kanıtı ${x.kimlik.slice(0, 6)}`} bagTuru="Dosya" bagKimligi={id} deger={kb} sec={setKb} /><button className="btn2 kucuk evet" disabled={!kb} onClick={() => void yap(() => istek(`/teklif-kosulu/${x.kimlik}/kapat`, { belge: kb }), 'Koşul kapatıldı.')}>Koşulu Kapat</button><label htmlFor={`de-rk-${x.kimlik}`}>Risk Kabulü Gerekçesi</label><input required id={`de-rk-${x.kimlik}`} value={kg} onChange={(e) => setKg(e.target.value)} /><button className="btn2 kucuk ertele" disabled={!kg.trim()} onClick={() => void yap(() => istek(`/teklif-kosulu/${x.kimlik}/risk-kabulu`, { gerekce: kg }), 'Risk kabulü onaya gönderildi.')}>Risk Kabulü İste</button></div>}
      </td></tr>)}</tbody></STablo></div>}
      {teklifler.length > 0 && <>
        <div className="yan"><label htmlFor="de-kt">Teklif</label><select required id="de-kt" value={k.teklif} onChange={(e) => setK({ ...k, teklif: e.target.value })}><option value="">Seçiniz</option>{teklifler.map((t) => <option key={t.kimlik} value={t.kimlik}>{t.teklif_no} Rev.{t.surum_no}</option>)}</select>
        <label htmlFor="de-ke">Tamamlanacak Eylem</label><input required id="de-ke" value={k.eylem} onChange={(e) => setK({ ...k, eylem: e.target.value })} />
        <label htmlFor="de-ks">Sorumlu</label><select required id="de-ks" value={k.sorumlu} onChange={(e) => setK({ ...k, sorumlu: e.target.value })}><option value="">Seçiniz</option>{ekip.map((x) => <option key={`${x.rol}-${x.kullanici}`} value={x.kullanici}>{x.rol} ({x.ad_soyad})</option>)}</select></div>
        <div className="yan"><label htmlFor="de-kd">Koşul Son Tarihi</label><input required id="de-kd" type="date" value={k.son} onChange={(e) => setK({ ...k, son: e.target.value })} />
        <label htmlFor="de-kg">Gerçekleşmezse Sonuç</label><input required id="de-kg" value={k.gerceklesmezse} onChange={(e) => setK({ ...k, gerceklesmezse: e.target.value })} /></div>
        <button className="btn2 kucuk birincil" disabled={!k.teklif || !k.sorumlu || !k.eylem.trim() || !k.son || !k.gerceklesmezse.trim()} onClick={() => void yap(() => istek(`/teklif/${k.teklif}/kosul`, k), 'Koşul kaydedildi.')}>Koşul Ekle</button>
      </>}

      </Blok>
      <Blok baslik="Kesin Teslim Tarihi" sade>
      <div className="iki-tarih"><div><label htmlFor="de-kst">Kesin Teslim</label><input required id="de-kst" type="date" value={kt.tarih} onChange={(e) => setKt({ ...kt, tarih: e.target.value })} /></div><div><label htmlFor="de-ksb">Gecikme Bedeli (EUR)</label><input required id="de-ksb" inputMode="decimal" value={kt.bedel} onChange={(e) => setKt({ ...kt, bedel: e.target.value })} /></div></div>
      <div className="dugmeler"><OnayaGonder rol="Genel Müdür Yardımcısı" className="btn2 kucuk" disabled={!kt.tarih || !kt.bedel} onClick={() => void yap(() => istek(`/dosya/${id}/kesin-teslim`, { tarih: kt.tarih, gecikmeBedeli: sayi(kt.bedel) }), 'Kesin teslim tarihi Genel Müdür Yardımcısı onayına gönderildi.')}>Onaya Gönder</OnayaGonder><button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/dosya/${id}/yurt-disi`, {}), 'Yurt dışı işaretlendi; teklif Genel Müdür Yardımcısı onayına gider.')}>Yurt Dışı Yat</button></div>

      </Blok>
      <Blok baslik="Değişiklik Protokolü" sade>
      {deg.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Değişiklik No</th><th className="sut-dar">Tür</th><th>Eski</th><th>Yeni</th><th className="tutar">Fark</th><th className="tutar">Onaylı Kümülatif</th><th className="tutar">Ek Süre</th><th>Kanal</th><th className="sut-dar">Sigorta Onayı</th><th className="sut-dar">Durum</th></tr></thead>
        <tbody>{deg.map((x) => <tr key={x.degisiklik_no}><td data-ad="Değişiklik No" className="sut-dar"><b>{x.degisiklik_no}</b></td><td data-ad="Tür" className="sut-dar">{x.tur}</td><td data-ad="Eski">{x.mevcut}</td><td data-ad="Yeni">{x.onerilen}</td><td data-ad="Fark" className="tutar">{eurB(x.bedel_farki_eur)}</td><td data-ad="Onaylı Kümülatif" className="tutar">{eurB(x.kumulatif_eur)}</td><td data-ad="Ek Süre" className="tutar">{x.ek_sure_gun} Gün</td><td data-ad="Kanal">{x.kanal}</td><td data-ad="Sigorta Onayı" className="sut-dar"><em className={`rozet ${durumRenk(x.sigorta_onayi)}`}>{x.sigorta_onayi}</em></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td></tr>)}</tbody></STablo></div>}
      <div className="yan"><label htmlFor="de-pt">Değişiklik Türü</label><select id="de-pt" value={p.tur} onChange={(e) => setP({ ...p, tur: e.target.value })}>{['Değişiklik', 'İlave İş', 'Süre Uzatımı'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="de-pm">Mevcut Durum</label><input required id="de-pm" value={p.mevcut} onChange={(e) => setP({ ...p, mevcut: e.target.value })} /></div>
      <label htmlFor="de-po">Önerilen Durum</label><input required id="de-po" value={p.onerilen} onChange={(e) => setP({ ...p, onerilen: e.target.value })} />
      <div className="iki-tarih"><div><label htmlFor="de-pf">Bedel Farkı (EUR)</label><input id="de-pf" inputMode="decimal" value={p.fark} onChange={(e) => setP({ ...p, fark: e.target.value })} /></div><div><label htmlFor="de-pn">Yeni Toplam (EUR)</label><input id="de-pn" inputMode="decimal" value={p.toplam} onChange={(e) => setP({ ...p, toplam: e.target.value })} /></div></div>
      <label htmlFor="de-ps">Ek Süre (Gün)</label><input id="de-ps" inputMode="numeric" value={p.sure} onChange={(e) => setP({ ...p, sure: e.target.value })} />
      <label htmlFor="de-pk">Protokol Onay Kanalı</label><select id="de-pk" value={p.kanal} onChange={(e) => setP({ ...p, kanal: e.target.value })}>{['YATONET 360', 'E-imza', 'Islak İmza'].map((x) => <option key={x}>{x}</option>)}</select>
      {p.kanal !== 'YATONET 360' && <BelgeSec ad="İmzalı Protokol" bagTuru="Dosya" bagKimligi={id} deger={pb} sec={setPb} />}
      <label htmlFor="de-pg">Sigorta Şirketi Onayı</label><select id="de-pg" value={p.sigorta} onChange={(e) => setP({ ...p, sigorta: e.target.value })}><option>Gerekli Değil</option><option>Alındı</option></select>
      {p.sigorta === 'Alındı' && <><label htmlFor="de-pd">Sigorta Onay Tarihi</label><input id="de-pd" type="date" value={p.starih} onChange={(e) => setP({ ...p, starih: e.target.value })} /></>}
      <button className="btn2 kucuk birincil" disabled={!p.mevcut.trim() || !p.onerilen.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/degisiklik`, { tur: p.tur, mevcut: p.mevcut, onerilen: p.onerilen, bedelFarki: p.fark ? sayi(p.fark) : 0, yeniToplam: p.toplam ? sayi(p.toplam) : undefined, ekSure: Number(p.sure) || 0, kanal: p.kanal, belge: pb || undefined, sigortaOnayi: p.sigorta, sigortaTarih: p.starih || undefined }), 'Protokol kaydedildi.')}>Protokol Aç</button>

      </Blok>
      <Blok baslik="Kurtarma, Çekme ve Dalgıçlık" sade>
      {kur.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Hizmet Türü</th><th className="sut-dar">Acil</th><th>Sağlayıcı</th><th className="sut-dar">Yat Sahibi</th><th className="sut-dar">Firma</th><th className="sut-dar">Koordinatör</th><th className="sut-dar">Başlama</th><th>İşlem</th></tr></thead>
      <tbody>{kur.map((x) => <tr key={x.kimlik}><td data-ad="Hizmet Türü"><b>{x.hizmet_turu}</b></td><td data-ad="Acil" className="sut-dar">{x.acil ? <em className="rozet kirmizi">Acil</em> : '—'}</td><td data-ad="Sağlayıcı">{x.ticari_unvan}</td><td data-ad="Yat Sahibi" className="sut-dar"><em className={`rozet ${x.yat_sahibi_onay_zamani ? 'yesil' : 'sari'}`}>{x.yat_sahibi_onay_zamani ? 'Onaylı' : 'Bekleniyor'}</em></td><td data-ad="Firma" className="sut-dar"><em className={`rozet ${x.firma_onay_zamani ? 'yesil' : 'sari'}`}>{x.firma_onay_zamani ? 'Onaylı' : 'Bekleniyor'}</em></td><td data-ad="Koordinatör" className="sut-dar"><em className={`rozet ${x.koordinator_onay_zamani ? 'yesil' : 'sari'}`}>{x.koordinator_onay_zamani ? 'Onaylı' : 'Bekleniyor'}</em></td><td data-ad="Başlama" className="sut-dar">{x.baslama_zamani ? <em className="rozet yesil">Başladı</em> : '—'}</td><td data-ad="İşlem">
        {!x.baslama_zamani && <div className="tam">
          {!x.koordinator_onay_zamani && x.koordinatorOnaylar && <><label htmlFor={`de-ko-${x.kimlik}`}>Koordinatör Onay Kodu</label><input required id={`de-ko-${x.kimlik}`} inputMode="numeric" value={kod} onChange={(e) => setKod(e.target.value)} /><OnayKoduYardim yaz={setKod} /><button className="btn2 kucuk evet" disabled={!kod} onClick={() => void yap(() => istek(`/kurtarma/${x.kimlik}/koordinator-onay`, { kod }), 'Koordinatör onayı kaydedildi.')}>Koordinatör Onayı</button></>}
          {['Dalgıçlık', 'Birden Fazla'].includes(x.hizmet_turu) && <><BelgeSec ad="Liman İzni" bagTuru="Dosya" bagKimligi={id} deger={dalis.limanIzni} sec={(v) => setDalis({ ...dalis, limanIzni: v })} /><BelgeSec ad="Dalış Planı" bagTuru="Dosya" bagKimligi={id} deger={dalis.dalisPlani} sec={(v) => setDalis({ ...dalis, dalisPlani: v })} /><BelgeSec ad="Enerji İzolasyonu" bagTuru="Dosya" bagKimligi={id} deger={dalis.enerjiIzolasyonu} sec={(v) => setDalis({ ...dalis, enerjiIzolasyonu: v })} /></>}
          <button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/kurtarma/${x.kimlik}/baslat`, dalis), 'Operasyon başladı.')}>Operasyonu Başlat</button>
          <button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/kurtarma/${x.kimlik}/saglayici-gorunur`, {}), 'Sağlayıcı yat sahibine gösterilecek.')}>Açıklama Onayı Var</button>
        </div>}
      </td></tr>)}</tbody></STablo></div>}
      <div className="yan"><label htmlFor="de-kh">Hizmet Türü</label><select id="de-kh" value={ku.hizmet} onChange={(e) => setKu({ ...ku, hizmet: e.target.value })}>{['Kurtarma', 'Çekme / Refakat', 'Dalgıçlık', 'Birden Fazla'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="de-kf">Sağlayıcı</label><select required id="de-kf" value={ku.saglayici} onChange={(e) => setKu({ ...ku, saglayici: e.target.value })}><option value="">Seçiniz</option>{firmalar.map((f) => <option key={f.kurulus_ref} value={f.kurulus_ref}>{f.ticari_unvan}</option>)}</select></div>
      <label className="kutu"><input type="checkbox" checked={ku.acil} onChange={(e) => setKu({ ...ku, acil: e.target.checked })} /><span>Acil</span></label>
      <button className="btn2 kucuk birincil" disabled={!ku.saglayici} onClick={() => void yap(() => istek(`/dosya/${id}/kurtarma`, ku), 'Kurtarma operasyonu açıldı; yat sahibi onayı gönderildi.')}>Operasyon Aç</button>

      </Blok>
      {ds && <Blok baslik="Müşteri İlerleme Özeti" sade>
      
      <label htmlFor="io-s">Sonraki Adım (Taslağı Program Yazdı; Düzeltebilirsiniz)</label><input required id="io-s" value={ioS} onChange={(e) => setIoS(e.target.value)} />
      {ioT?.yatSahibiIletisimYok && (ioT.sigortaya || ioT.acente) && <Aciklama>{`Yat sahibinin iletişim bilgisi yok; özet yalnız ${ay(ioT.sigortaya ? (ioT.acente ? 'sigortaya, eksperine ve acenteye' : 'sigortaya ve eksperine') : 'acenteye')} gönderilecek.`}</Aciklama>}
      {!ioT?.yatSahibiIletisimYok && (ioT?.sigortaya || ioT?.acente) && <Aciklama>{`Özet yat sahibine gider; aynı özet ${ay(listeVe([...(ioT.sigortaya ? ['sigortaya'] : []), ...(ioT.sigortaya && ioT.eksper ? ['dosyanın eksperine'] : []), ...(ioT.acente ? ['acenteye'] : [])]))} de kendiliğinden gider; Geri Çek süresi içinde geri alabilirsiniz.`}</Aciklama>}
      {/* T3-127: Yönlendirmeli Fotoğraf kayıtlarına ek olarak firmanın doğrulanmış ilerleme ve kapatılmış günlük kayıt fotoğrafları */}
      {(() => { const sec = [...fotolar.map((f) => ({ k: f.gorsel_no!, ad: `${f.gorsel_no} · ${f.cekim_kalemi}${f.bolge_kodu ? ` · ${f.bolge_kodu}` : ''}` })), ...(ioT?.firmaFotolari ?? []).map((f) => ({ k: f.anahtar, ad: `Firma · ${f.ad}` }))];
        return sec.length ? <><Aciklama>Rapora eklenecek fotoğrafları seçiniz (en çok 6).</Aciklama>{sec.map((f) => <label className="kutu" key={f.k}><input type="checkbox" checked={ioG.includes(f.k)} disabled={!ioG.includes(f.k) && ioG.length >= 6} onChange={(e) => setIoG(e.target.checked ? [...ioG, f.k] : ioG.filter((x) => x !== f.k))} /><span>{f.ad}</span></label>)}</>
          : <Aciklama>Seçilebilecek fotoğraf yok: Yönlendirmeli Fotoğraf kaydı, doğrulanmış firma ilerleme fotoğrafı veya kapatılmış günlük kayıt fotoğrafı bulunmuyor. Özet fotoğrafsız gönderilebilir.</Aciklama>; })()}
      <button className="btn2 kucuk birincil" disabled={!ioS.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/ilerleme-ozeti`, { sonrakiAdim: ioS, gorseller: ioG }).then(() => { setIoS(''); setIoG([]); }), 'İlerleme Özeti gönderildi.')}>İlerleme Özetini Gönder</button></Blok>}
      <Blok baslik="Sigortalı Dosyada Yat Sahibi İtirazı" sade>
      
      <div className="dugmeler"><button className="btn hayir kucuk" onClick={() => { if (window.confirm('Yat sahibi itirazı kaydedilsin ve çalışmalar geçici olarak durdurulsun mu?')) void yap(() => istek(`/dosya/${id}/itiraz`, {}), 'İtiraz kaydedildi; çalışmalar durduruldu.'); }}>Yat Sahibi İtirazını Kaydet</button></div>
      </Blok>
      <GarantiKarari id={id} yap={yap} />
      <TalimatKayitlari id={id} />
      <TeslimIslemleri id={id} ds={ds} roller={roller} rollerim={rollerim} ticari={ticari} fotoAcar={ds || rollerim.some((r) => ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü'].includes(r))} tu={rollerim.some((r) => r === 'Teknik Uzman' || r === 'Sorumlu Teknik Uzman (Koordinatör)')} yap={yap} />
      <SahaIslemleri id={id} ty={roller.includes('Teknik Müdür')} yap={yap} />

      <Blok baslik="Acil Temas Kaydı" sade>
      {tem.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Muhatap</th><th>Özet</th><th className="sut-dar">Zaman</th></tr></thead>
        <tbody>{tem.map((x, n) => <tr key={n}><td data-ad="Muhatap"><b>{x.tur}</b></td><td data-ad="Özet">{x.ozet}</td><td data-ad="Zaman" className="sut-dar">{tarihSaat(x.zaman)}</td></tr>)}</tbody></STablo></div>}
      <label htmlFor="de-tt">Muhatap</label><select id="de-tt" value={te.tur} onChange={(e) => setTe({ ...te, tur: e.target.value })}>{['112 Arandı', 'Marina Teması', 'Operasyon Müdürü Arandı', 'Refakatli Giriş', 'Sahil Güvenlik', 'Liman Başkanlığı', 'İl Çevre Müdürlüğü'].map((x) => <option key={x}>{x}</option>)}</select>
      {['Sahil Güvenlik', 'Liman Başkanlığı', 'İl Çevre Müdürlüğü'].includes(te.tur) && <ResmiBildirimSuresi muhatap={te.tur} />}
      <label htmlFor="de-to">Temas Özeti</label><input required id="de-to" value={te.ozet} onChange={(e) => setTe({ ...te, ozet: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!te.ozet.trim()} onClick={() => void yap(() => istek(`/acil/${id}/temas`, te), 'Temas kaydedildi.')}>Temas Kaydet</button>
      <AcilSonucListesi dosya={id} />{/* YG-274 */}
      </Blok>
      <Blok baslik="Acil Tedbiri Kapat" sade>
      
      <div className="yan"><label htmlFor="ak-s">Yapılan İşlem ve Sonuç</label><input required id="ak-s" value={ak.sonuc} onChange={(e) => setAk({ ...ak, sonuc: e.target.value })} />
      <label htmlFor="ak-r">Riskin Son Durumu</label><input required id="ak-r" value={ak.risk} onChange={(e) => setAk({ ...ak, risk: e.target.value })} /></div>
      <label htmlFor="ak-k">Müdahale Kapsamı</label><input id="ak-k" value={ak.kapsam} onChange={(e) => setAk({ ...ak, kapsam: e.target.value })} />
      <label htmlFor="ak-g">Acil Müdahale Gerekçesi</label><input id="ak-g" value={ak.gerekce} onChange={(e) => setAk({ ...ak, gerekce: e.target.value })} />
      <div className="yan"><label htmlFor="ak-y">Talimat Veren / Yetkili Kişi</label><input id="ak-y" value={ak.yetkiliKisi} onChange={(e) => setAk({ ...ak, yetkiliKisi: e.target.value })} />
      <label htmlFor="ak-ky">Kaynak (Ekip, Firma, Ekipman)</label><input id="ak-ky" value={ak.kaynak} onChange={(e) => setAk({ ...ak, kaynak: e.target.value })} />
      <label htmlFor="ak-st">Sonradan Tamamlanacak Kayıtlar</label><input id="ak-st" value={ak.sonradan} onChange={(e) => setAk({ ...ak, sonradan: e.target.value })} /></div>
      <label htmlFor="ak-d">Devam Kararı</label><select required id="ak-d" value={ak.devam} onChange={(e) => setAk({ ...ak, devam: e.target.value })}><option value="">Seçiniz</option><option>Esas Onarıma Devam</option><option>Dosya Kapatılsın</option></select>
      <button className="btn2 kucuk evet" disabled={!ak.sonuc.trim() || !ak.risk.trim() || !ak.devam} onClick={() => void yap(() => istek(`/acil/${id}/kapat`, { ...ak }), 'Acil tedbir kapatıldı.')}>Acil Tedbiri Kapat</button>
      </Blok>
      <Blok baslik="Firma Kabulünü Elle Kaydet" sade>
      
      <div className="yan"><label htmlFor="de-ef">Kabul Eden Firma</label><select required id="de-ef" value={ek.firma} onChange={(e) => setEk({ ...ek, firma: e.target.value })}><option value="">Seçiniz</option>{firmalar.map((f) => <option key={f.kurulus_ref} value={f.kurulus_ref}>{f.ticari_unvan}</option>)}</select>
      <label htmlFor="de-ek">Kanal</label><select id="de-ek" value={ek.kanal} onChange={(e) => setEk({ ...ek, kanal: e.target.value })}>{['Telefon', 'WhatsApp', 'E-posta', 'Yüz Yüze'].map((x) => <option key={x}>{x}</option>)}</select></div>
      <label htmlFor="de-ei">Firmada Görüşülen Kişi</label><input required id="de-ei" value={ek.kisi} onChange={(e) => setEk({ ...ek, kisi: e.target.value })} />
      <div className="yan"><label htmlFor="de-et">Verilen Talimat</label><input required id="de-et" value={ek.talimat} onChange={(e) => setEk({ ...ek, talimat: e.target.value })} />
      <label htmlFor="de-eu">Firmanın Tahmini Tutarı (EUR)</label><input id="de-eu" inputMode="decimal" value={ek.tahmini} onChange={(e) => setEk({ ...ek, tahmini: e.target.value })} />
      <label htmlFor="de-ets">Temas Saati</label><input id="de-ets" type="datetime-local" value={ek.temasSaati} onChange={(e) => setEk({ ...ek, temasSaati: e.target.value })} /></div>
      <label htmlFor="de-eks">Kabul Saati</label><input id="de-eks" type="datetime-local" value={ek.kabulSaati} onChange={(e) => setEk({ ...ek, kabulSaati: e.target.value })} />
      <button className="btn2 kucuk evet" disabled={!ek.firma || !ek.kisi.trim() || !ek.talimat.trim()} onClick={() => void yap(() => istek(`/acil/${id}/elle-kabul`, { ...ek, tahmini: ek.tahmini ? sayi(ek.tahmini) : 0, temasSaati: ek.temasSaati ? new Date(ek.temasSaati).toISOString() : undefined, kabulSaati: ek.kabulSaati ? new Date(ek.kabulSaati).toISOString() : undefined }), 'Firma kabulü kaydedildi; acil iş emri açıldı.')}>Kabulü Kaydet</button>
      </Blok>
    </>
  );
}

/** YG-062 geri alma; YG-208 kurumsal e-posta onayı; YG-189 firma fiyatı düzeltme. */
function TeklifIslemleri({ id, teklifler, firma, ticari, tid, yap }: { id: string; teklifler: TeklifOz[]; firma: { kimlik: string; teklif_no: string }[]; ticari: boolean; tid: boolean; yap: Yap }) {
  const [g, setG] = useState<Record<string, string>>({}); const [ep, setEp] = useState(''); const [eb, setEb] = useState(''); const [ft, setFt] = useState(''); const [kl, setKl] = useState<{ kimlik: string; satir_kodu: string; aciklama: string; birim_fiyat_eur: string; eski_fiyat_eur: string | null; iade_gerekcesi: string | null }[]>([]); const [dz, setDz] = useState<Record<string, { gerekce: string; fiyat: string }>>({}); const [db, setDb] = useState('');
  const kurumsal = teklifler.filter((t) => t.teklif_muhatabi === 'Kurumsal Müşteri' && t.statu === 'Gönderildi');
  const sg = teklifler.filter((t) => t.teklif_muhatabi === 'Sigorta Şirketi' && t.karar);
  return (<>
    {tid && sg.map((t) => <div className="soru" key={`og-${t.kimlik}`}><span>{t.teklif_no}: Süre Dolumuyla Kabul</span><div className="tam"><label htmlFor={`og-${t.kimlik}`}>Geri Alma Gerekçesi</label><input required id={`og-${t.kimlik}`} value={g[t.kimlik] ?? ''} onChange={(e) => setG({ ...g, [t.kimlik]: e.target.value })} /><button className="btn2 kucuk hayir cerceve" disabled={!g[t.kimlik]?.trim()} onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/otomatik-kabul-geri`, { gerekce: g[t.kimlik] }), 'Kabul geri alındı.')}>Geri Al</button></div></div>)}
    {kurumsal.map((t) => <div className="soru" key={`ke-${t.kimlik}`}><span>{t.teklif_no}: Kurumsal E-posta Onayı</span><div className="tam"><label htmlFor={`ke-${t.kimlik}`}>Gönderen Adres</label><input required id={`ke-${t.kimlik}`} type="email" value={ep} onChange={(e) => setEp(e.target.value)} /><BelgeSec ad={`Kurumsal Onay ${t.teklif_no}`} bagTuru="Dosya" bagKimligi={id} deger={eb} sec={setEb} /><button className="btn2 kucuk evet" disabled={!ep.trim() || !eb} onClick={() => void yap(() => istek(`/teklif/${t.kimlik}/kurumsal-eposta-onay`, { gonderen: ep, belge: eb }), 'Onay kaydedildi.')}>Onayı Kaydet</button></div></div>)}
    {ticari && firma.length > 0 && <>
      <label htmlFor="fk-t">Firma Fiyat Düzeltme</label><select id="fk-t" value={ft} onChange={(e) => { setFt(e.target.value); if (e.target.value) void istek<typeof kl>(`/firma-teklif/${e.target.value}/kalemler`).then(setKl).catch((e) => yap(() => Promise.reject(e))); else setKl([]); }}><option value="">Seçiniz</option>{firma.map((f) => <option key={f.kimlik} value={f.kimlik}>{f.teklif_no}</option>)}</select>
      {kl.length > 0 && <BelgeSec ad={`Firma Teklif Belgesi ${ft.slice(0, 6)}`} bagTuru="Dosya" bagKimligi={id} deger={db} sec={setDb} />}
      {kl.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Satır Kodu</th><th>Açıklama</th><th className="tutar">Birim Fiyat</th><th className="tutar">Eski Fiyat</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
      <tbody>{kl.map((k) => { const d = dz[k.kimlik] ?? { gerekce: '', fiyat: '' }; const set = (x: Partial<typeof d>) => setDz({ ...dz, [k.kimlik]: { ...d, ...x } }); return <tr key={k.kimlik}><td data-ad="Satır Kodu" className="sut-dar"><b>{k.satir_kodu}</b></td><td data-ad="Açıklama">{k.aciklama}</td><td data-ad="Birim Fiyat" className="tutar">{eurB(k.birim_fiyat_eur)}</td><td data-ad="Eski Fiyat" className="tutar">{k.eski_fiyat_eur ? eurB(k.eski_fiyat_eur) : '—'}</td><td data-ad="Durum" className="sut-dar">{k.iade_gerekcesi ? <em className="rozet kirmizi">Firmaya İade Edildi</em> : '—'}</td><td data-ad="İşlem"><div className="tam"><label htmlFor={`dz-g-${k.kimlik}`}>Düzeltme Gerekçesi</label><input required id={`dz-g-${k.kimlik}`} value={d.gerekce} onChange={(e) => set({ gerekce: e.target.value })} /><label htmlFor={`dz-f-${k.kimlik}`}>Doğru Fiyat (EUR)</label><input required id={`dz-f-${k.kimlik}`} inputMode="decimal" value={d.fiyat} onChange={(e) => set({ fiyat: e.target.value })} /><div className="dugmeler"><button className="btn2 kucuk ertele" disabled={!d.gerekce.trim()} onClick={() => void yap(() => istek(`/firma-kalem/${k.kimlik}/iade`, { gerekce: d.gerekce }), 'Kalem firmaya iade edildi.')}>Firmaya İade Et</button><button className="btn2 kucuk birincil cerceve" disabled={!d.gerekce.trim() || !d.fiyat || !db} onClick={() => void yap(() => istek(`/firma-kalem/${k.kimlik}/lgm-duzeltme`, { fiyat: sayi(d.fiyat), gerekce: d.gerekce, belge: db }), 'Düzeltme Muhasebe ve Finans Uzmanı onayına gönderildi.')}>LGM Düzeltmesi</button></div></div></td></tr>; })}</tbody></STablo></div>}
    </>}
  </>);
}

/** İP-5: yat sahibi onayları, teslime hazır, onaysız teslim, yat kabul, sökülen parça, kapanış hesabı. */
/** YG-082, YG-870 (KS-1): garanti dosya bazında; varsayılan garanti yok, 12 ay önerilen değer; kararı Dosya Sorumlusu verir. */
function GarantiKarari({ id, yap }: { id: string; yap: Yap }) {
  const [v, setV] = useState<{ tanimli: boolean | null; sureAy: number | null; kapsam: string | null; onerilenAy: number; duzenleyebilir: boolean } | null>(null);
  const [f, setF] = useState({ tanimli: '', sureAy: '12', kapsam: '' });
  const yk = () => istek<NonNullable<typeof v>>(`/dosya/${id}/garanti`).then((x) => { setV(x); setF({ tanimli: x.tanimli === null ? '' : x.tanimli ? 'Evet' : 'Hayır', sureAy: String(x.sureAy ?? x.onerilenAy), kapsam: x.kapsam ?? '' }); }).catch(() => setV(null));
  useEffect(() => { void yk(); }, [id]);
  if (!v) return null;
  return <Blok baslik="Garanti" sade>
    <div className="not" data-t="garanti-durum">{v.tanimli === null ? 'Garanti kararı verilmedi; karar verilmeden garanti oluşmaz.' : v.tanimli ? `Garanti tanımlı · ${v.sureAy} ay · ${v.kapsam}` : 'Bu dosyada garanti tanımlanmadı.'}</div>
    {v.duzenleyebilir && <>
      <label htmlFor="gk-t">Garanti Tanımlı mı?</label><select required id="gk-t" value={f.tanimli} onChange={(e) => setF({ ...f, tanimli: e.target.value })}><option value="">Seçiniz</option><option>Evet</option><option>Hayır</option></select>
      {f.tanimli === 'Evet' && <><label htmlFor="gk-s">Garanti Süresi (Ay; Önerilen {v.onerilenAy})</label><input id="gk-s" inputMode="numeric" value={f.sureAy} onChange={(e) => setF({ ...f, sureAy: e.target.value })} />
        <label htmlFor="gk-k">Garanti Kapsamı</label><textarea required id="gk-k" value={f.kapsam} onChange={(e) => setF({ ...f, kapsam: e.target.value })} /></>}
      <button className="btn2 kucuk birincil" disabled={!f.tanimli || (f.tanimli === 'Evet' && !f.kapsam.trim())} onClick={() => void yap(() => istek(`/dosya/${id}/garanti`, { tanimli: f.tanimli === 'Evet', sureAy: Number(f.sureAy), kapsam: f.kapsam || undefined }).then(yk), 'Garanti kararı kaydedildi.')}>Garanti Kararını Kaydet</button></>}
  </Blok>;
}

/** T3-203: yanlışlıkla gönderilen Teslime Hazır bildirimi teslim başlamadan gerekçeyle geri alınır. */
function TeslimeHazirGeriAl({ dosya, yap }: { dosya: string; yap: Yap }) {
  const [g, setG] = useState('');
  return <details><summary>Teslime Hazır Bildirimini Geri Al</summary>
    <Aciklama>Bildirim yanlışlıkla gönderildiyse ve teslim henüz başlamadıysa kullanınız. Yat sahibine "henüz hazır değil" bildirimi gider; süre ve barınma kartları geri çekilir.</Aciklama>
    <label htmlFor={`thg-${dosya}`}>Geri Alma Gerekçesi</label><input required id={`thg-${dosya}`} value={g} onChange={(e) => setG(e.target.value)} />
    <EksikSatiri eylem="Bildirim geri alınamaz" eksik={g.trim().length < 10 ? ['Geri Alma Gerekçesi (en az 10 karakter)'] : []} />
    <button className="btn2 kucuk ertele" disabled={g.trim().length < 10} onClick={() => void yap(() => istek(`/dosya/${dosya}/teslime-hazir-geri-al`, { gerekce: g.trim() }), 'Teslime Hazır bildirimi geri alındı; yat sahibine bildirildi.').then(() => setG(''))}>Bildirimi Geri Al</button>
  </details>;
}
function TeslimIslemleri({ id, ds, roller, rollerim, ticari, fotoAcar, tu, yap }: { id: string; ds: boolean; roller: string[]; rollerim: string[]; ticari: boolean; fotoAcar: boolean; tu: boolean; yap: Yap }) {
  // EKSD-43 (CEO 22.12.2026): bölümler sunucunun açtığı rolde (dosya ekibi veya rol) yüklenir; erişimsiz kişide deneme isteği (404) atılmaz. Sunucu kuralları değişmedi.
  const ekipte = rollerim.length > 0; const rolde = (...l: string[]) => roller.some((r) => l.includes(r));
  const [bg, setBg] = useState(''); // YG-1867
  const [yd, setYd] = useState({ mevcut: '', yeni: '' }); // YG-1864
  const [islak, setIslak] = useState(''); // YG-1433
  // Y-12 (K38): teslim kaydedildikten sonra (onaylı, onaysız, ıslak imzalı, kurumsal e-postalı) teslim formları kapanır; yerinde kısa teslim bilgisi görünür.
  const [td, setTd] = useState<{ durum: string | null; teslimAlan: string | null; zaman: string | null } | null>(null);
  const tdYukle = () => istek<NonNullable<typeof td>>(`/dosya/${id}/teslim-durumu`).then(setTd).catch(() => setTd(null));
  useEffect(() => { void tdYukle(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const yapT: Yap = async (f, m) => { await yap(f, m); void tdYukle(); };
  const teslimEdildi = Boolean(td?.durum?.startsWith('Teslim Edildi'));
  const [on, setOn] = useState({ ony: 'ONY-03', parca: '', tutar: '', zaman: '', kayitNo: '', teklifNo: '', yapilmayanIs: '', teknikEtki: '', kullanimSiniri: '', onerilenKontrol: '' }); const [tes, setTes] = useState({ aliciTuru: 'Yetkili Temsilci', alici: '' }); const [foto, setFoto] = useState(''); const [ka, setKa] = useState({ teslimAlan: 'LGM', envanter: '', anahtarlar: '', sayaclar: '', yakit: '' }); const [kaF, setKaF] = useState(''); const [pa, setPa] = useState(''); const [paIe, setPaIe] = useState(''); const [parca, setParca] = useState<{ kimlik: string; parca_adi: string; sonuc?: string | null; secim: string | null; son_tarih: string }[]>([]); const [hs, setHs] = useState<Record<string, number> | null>(null);
  const [ps, setPs] = useState<Record<string, { foto?: string; sigorta?: string; akibet?: string }>>({});
  const yp = () => istek<typeof parca>(`/dosya/${id}/sokulen-parca`).then(setParca);
  useEffect(() => { void yp().catch(() => {}); }, [id]);
  const AD: Record<string, string> = { 'ONY-03': 'Sigorta Bilgilendirmesi', 'ONY-06': 'Ek İş Ret Beyanı', 'ONY-07': 'Muadil Parça', 'ONY-08': 'İadesi Mümkün Olmayan Parça', 'ONY-09': 'Deniz Denemesi', 'ONY-09Y': 'Yer Değiştirme', 'ONY-10': 'Garanti İşi Planı' };
  return (<>
    <Blok baslik="Yat Sahibi Onayı İste" sade>
    <label htmlFor="ts-o">Onay Türü</label><select id="ts-o" value={on.ony} onChange={(e) => setOn({ ...on, ony: e.target.value })}>{Object.entries(AD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    {['ONY-07', 'ONY-08'].includes(on.ony) && <><label htmlFor="ts-p">Parça Adı</label><input id="ts-p" value={on.parca} onChange={(e) => setOn({ ...on, parca: e.target.value })} /></>}
    {on.ony === 'ONY-08' && <><label htmlFor="ts-t">Parça Bedeli (EUR)</label><input id="ts-t" inputMode="decimal" value={on.tutar} onChange={(e) => setOn({ ...on, tutar: e.target.value })} /></>}
    {on.ony === 'ONY-09' && <><label htmlFor="ts-z">Deneme Tarih ve Saati</label><input id="ts-z" type="datetime-local" value={on.zaman} onChange={(e) => setOn({ ...on, zaman: e.target.value })} /></>}
    {on.ony === 'ONY-09Y' && <><label htmlFor="ts-yz">Taşıma Tarih ve Saati</label><input id="ts-yz" type="datetime-local" value={on.zaman} onChange={(e) => setOn({ ...on, zaman: e.target.value })} />
      <label htmlFor="ts-my">Mevcut Yer</label><input id="ts-my" value={yd.mevcut} onChange={(e) => setYd({ ...yd, mevcut: e.target.value })} />
      <label htmlFor="ts-yy">Yeni Yer</label><input id="ts-yy" value={yd.yeni} onChange={(e) => setYd({ ...yd, yeni: e.target.value })} /></>}
    {on.ony === 'ONY-10' && <><label htmlFor="ts-k">Garanti Kayıt No</label><input id="ts-k" value={on.kayitNo} onChange={(e) => setOn({ ...on, kayitNo: e.target.value })} /></>}
    {on.ony === 'ONY-06' && <><label htmlFor="ts-n">Teklif No</label><input id="ts-n" value={on.teklifNo} onChange={(e) => setOn({ ...on, teklifNo: e.target.value })} /></>}{on.ony === 'ONY-06' && <>{[['yapilmayanIs', 'Yapılmayan İş'], ['teknikEtki', 'Olası Teknik Etki'], ['kullanimSiniri', 'Kullanım Sınırı'], ['onerilenKontrol', 'Önerilen Kontrol']].map(([k, ad]) => <div key={k}><label htmlFor={`oi-${k}`}>{ad}</label><input required id={`oi-${k}`} value={(on as Record<string, string>)[k!]} onChange={(e) => setOn({ ...on, [k!]: e.target.value })} /></div>)}</>}
    <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/dosya/${id}/onay-iste`, { ony: on.ony, mevcutYer: yd.mevcut || undefined, yeniYer: yd.yeni || undefined, parca: on.parca || undefined, tutar: on.tutar ? sayi(on.tutar) : undefined, zaman: on.zaman || undefined, kayitNo: on.kayitNo || undefined, teklifNo: on.teklifNo || undefined, ...(on.ony === 'ONY-06' ? { yapilmayanIs: (on as Record<string, string>).yapilmayanIs, teknikEtki: (on as Record<string, string>).teknikEtki, kullanimSiniri: (on as Record<string, string>).kullanimSiniri, onerilenKontrol: (on as Record<string, string>).onerilenKontrol } : {}) }), 'Onay ekranı yat sahibine gönderildi.')}>Onay İste</button><button className="btn2 kucuk birincil cerceve" onClick={() => void yap(() => istek(`/acil/${id}/ilk-tedbir-talebi`, {}), 'Acil İlk Tedbir talebi gönderildi.')}>Acil İlk Tedbir Talebi</button></div>
    </Blok>
    <DisTalepler id={id} />
    <DosyaDestek dosya={id} />
    <YatGecmisi dosya={id} />
    <KilometreTaslari dosya={id} />
    <KislikSorumlusu dosya={id} />
    <ErtelenenKalemler dosya={id} />
    <ResmiOnayIsaretleri dosya={id} />
    <YontemRaporu dosya={id} hazirlar={tu} />
    <RiskRezervi dosya={id} />
    <TeslimSure dosya={id} />
    <SigortaFark dosya={id} />
    <OnerilenTesisler dosya={id} />
    {/* U2-030 (K37): ZK-1 A (CEO 01.01.2027) sonrası zorluk katsayısını program teklif onayında kendiliğinden yazar; giriş bölümü gösterilmez (bileşen kodda kalır). */}
    {ZORLUK_GIRISI && rolde('Teknik Müdür') && <ZorlukKatsayisi dosya={id} />}
    <GumrukTalimati dosya={id} />
    <ErisimSeviyesi dosya={id} />
    <OnDegerlendirme dosya={id} />
    {ekipte && <KritikBulgular dosya={id} />}
    {rollerim.some((r) => ['Dosya Sorumlusu', 'Yedek Sorumlu', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'].includes(r)) && <Randevular dosya={id} />}{/* TST-45: API yetkisiyle aynı roller; yetkisiz rolde arka planda 404 isteği gitmez */}
    {rollerim.some((r) => ['Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Müdürü'].includes(r)) && <IletisimBilgisi dosya={id} />}
    {ekipte && <IcIlerleme dosya={id} />}
    <DurumBoyutlari dosya={id} />
    <OnayKayitlari dosya={id} />
    {(ekipte || rolde('Operasyon Müdürü', 'Teknik Müdür')) && <IlkKapsam dosya={id} />}
    <KatalogReferansi dosya={id} />
    <YatKarada dosya={id} />
    <HassasGorsel dosya={id} />
    <ZorunluFormlar dosya={id} />
    <TeknikCizim dosya={id} />
    <BelgeOnceligi dosya={id} />
    <GenelForm dosya={id} />
    <KurtarmaEk1 dosya={id} />
    <KurtarmaSonucKontrol dosya={id} />
    <DosyaPerformans dosya={id} />
    <DurumOzeti id={id} />
    <TarafGorevleri id={id} />
    <DosyaBolgesi id={id} />
    <DosyaYazismalari id={id} />
    <DosyaYazismasi id={id} ic dosyaSorumlusu={ds} />
    <DosyaWhatsappIletileri id={id} />
    <DosyaPostalari id={id} />
    <NumaraDogrulama id={id} />
    {(rollerim.some((r) => r === 'Dosya Sorumlusu' || r === 'Operasyon Müdürü') || rolde('Müşteri ve Paydaş Gelişim Uzmanı', 'Hukuk, Risk ve Uyum Direktörü')) && <SesKayitlari id={id} />}
    <WhatsappSohbet dosya={id} />
    <GonderimDurumu id={id} />
    {fotoAcar && <PortalaAc dosya={id} />}
    <TeslimAlici dosya={id} />
    <Blok baslik="Teslim" sade>
    <div className="dugmeler">{ds && <button className="btn2 kucuk ertele" onClick={() => void yap(() => istek(`/dosya/${id}/teslime-hazir`, {}), 'Hazır bildirimi gönderildi; 7 gün başladı.')}>Teslime Hazır Bildir</button>}{ds && <TeslimeHazirGeriAl dosya={id} yap={yap} />}<button className="btn2 kucuk ertele cerceve" onClick={() => void yap(() => istek(`/dosya/${id}/teslim-hatirlat`, {}), 'Tek hatırlatma gönderildi.')}>Tutanak Hatırlat</button><button className="btn2 kucuk" onClick={() => void yap(() => istek<Record<string, number>>(`/dosya/${id}/kapanis-hesabi`).then(setHs))}>Kapanış Hesabı</button></div>
    {ticari && <><label htmlFor="tb-bg">Barınma Gideri (EUR; Teslim Süresi Dolunca Muhasebe ve Finans Uzmanı Girer)</label><input required id="tb-bg" inputMode="decimal" value={bg} onChange={(e) => setBg(e.target.value)} />
    <button className="btn2 kucuk birincil" disabled={!bg.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/barinma-gideri`, { tutar: sayi(bg) }), 'Barınma gideri kaydedildi.')}>Barınma Giderini Kaydet</button></>}
    {hs && <div>{/* T3-240: tutarlar 4.000.000,00 EUR biçiminde; KDV durumu yazılır */}Onaylı (KDV Hariç): {eurB(Number(hs.onayliKdvHaric))} · Faturalı (KDV Dahil): {eurB(Number(hs.faturali))} · Tahsil: {eurB(Number(hs.tahsil))} · Açık Alacak: {eurB(Number(hs.acikAlacak))} · Firma Hakedişi: {eurB(Number(hs.firmaHakedis))} · Ödenen: {eurB(Number(hs.firmayaOdenen))} · Firma Borcu: {eurB(Number(hs.firmaBorcu))}</div>}
    {teslimEdildi ? <DurumSatiri sabit tur="tamam" bas={`Teslim kaydedildi: ${td!.durum}`}>{[td!.teslimAlan && `Teslim Alan: ${td!.teslimAlan}`, td!.zaman && tarihSaat(td!.zaman)].filter(Boolean).join(' · ')}</DurumSatiri> : <>
    <div className="yan"><label htmlFor="ts-at">Teslim Alan Türü</label><select id="ts-at" value={tes.aliciTuru} onChange={(e) => setTes({ ...tes, aliciTuru: e.target.value })}>{['Yat Sahibi', 'Yetkili Temsilci', 'Marina veya Tersane'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="ts-a">Teslim Alan</label><input required id="ts-a" value={tes.alici} onChange={(e) => setTes({ ...tes, alici: e.target.value })} /></div>
    <BelgeSec ad="Teslim Fotoğrafı" bagTuru="Dosya" bagKimligi={id} deger={foto} sec={setFoto} />
    <button className="btn2 kucuk evet" disabled={!tes.alici.trim() || !foto} onClick={() => void yapT(() => istek(`/dosya/${id}/teslim-onaysiz`, { ...tes, belge: foto }), 'Teslim edildi, onay verilmedi olarak kaydedildi.')}>Onaysız Teslimi Kaydet</button>
    <BelgeSec ad="Islak İmzalı Teslim Tutanağı (Taranmış)" bagTuru="Dosya" bagKimligi={id} deger={islak} sec={setIslak} />
    <button className="btn2 kucuk birincil" disabled={!tes.alici.trim() || !islak || tes.aliciTuru === 'Marina veya Tersane'} onClick={() => void yapT(() => istek(`/dosya/${id}/teslim-islak-imza`, { ...tes, belge: islak }), 'Islak imzalı tutanakla teslim kaydedildi.')}>Islak İmzalı Teslimi Kaydet</button>
    <TeslimKurumsalEposta id={id} />{/* YG-443 */}
    {ds && <button className="btn2 kucuk birincil" disabled={!tes.alici.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/tam-ziya-teslim`, { teslimAlan: `${tes.aliciTuru}: ${tes.alici.trim()}` }), 'Tam ziya teslimi kaydedildi; kapanışı başlatabilirsiniz.')}>Tam Ziya Teslimini Kaydet</button>}
    </>}
    </Blok>
    <Blok anahtar="Yat Teslim Alma ve Envanter Tutanağı (Yat Onarım Sözleşmesi Ek-2)" baslik="Yat Teslim Alma ve Envanter Tutanağı" sade>
    <div className="yan"><label htmlFor="ka-t">Teslim Alan Taraf</label><select id="ka-t" value={ka.teslimAlan} onChange={(e) => setKa({ ...ka, teslimAlan: e.target.value })}><option>LGM</option><option>Görevli Firma</option></select>
    <label htmlFor="ka-e">Envanter</label><input id="ka-e" value={ka.envanter} onChange={(e) => setKa({ ...ka, envanter: e.target.value })} />
    <label htmlFor="ka-a">Anahtarlar</label><input id="ka-a" value={ka.anahtarlar} onChange={(e) => setKa({ ...ka, anahtarlar: e.target.value })} /></div>
    <div className="yan"><label htmlFor="ka-s">Sayaçlar</label><input id="ka-s" value={ka.sayaclar} onChange={(e) => setKa({ ...ka, sayaclar: e.target.value })} />
    <label htmlFor="ka-y">Yakıt Seviyesi</label><input id="ka-y" value={ka.yakit} onChange={(e) => setKa({ ...ka, yakit: e.target.value })} /></div>
    <BelgeSec ad="Yat Kabul Fotoğrafları" bagTuru="Dosya" bagKimligi={id} deger={kaF} sec={setKaF} />
    <button className="btn2 kucuk birincil" disabled={!kaF} onClick={() => void yap(() => istek(`/dosya/${id}/yat-kabul`, { ...ka, belge: kaF }), 'Yat kabul tutanağı kaydedildi.')}>Tutanağı Kaydet</button>
    </Blok>
    <Blok baslik="Sökülen Parçalar" sade>
    {parca.map((p) => <div key={p.kimlik}><label htmlFor={`spl-${p.kimlik}`}>{p.parca_adi} · Son Tarih: {gun(p.son_tarih)}</label><select id={`spl-${p.kimlik}`} value={p.secim ?? ''} onChange={(e) => void yap(() => istek(`/sokulen-parca/${p.kimlik}/secim`, { secim: e.target.value }).then(yp))}><option value="">Seçiniz</option>{['İade', 'Montaj', 'Süreli Bekletme', 'Hurda-Bertaraf', 'Sigorta Eksperi İncelemesi İçin Bekletme'].map((x) => <option key={x}>{x}</option>)}</select>
      {p.sonuc ? <Aciklama>{`Akıbet: ${ay(p.sonuc)}`}</Aciklama> : p.secim && <div className="tam">
        <label htmlFor={`spk-${p.kimlik}`}>Akıbet</label><select id={`spk-${p.kimlik}`} value={ps[p.kimlik]?.akibet ?? ''} onChange={(e) => setPs({ ...ps, [p.kimlik]: { ...ps[p.kimlik], akibet: e.target.value } })}><option value="">Seçiniz</option>{['Yeniden Kullanım', 'İnceleme-Delil', 'Müşteriye İade', 'Garanti İadesi', 'Hurda', 'Çevresel Bertaraf'].map((x) => <option key={x}>{x}</option>)}</select>
        <BelgeSec ad="Akıbet Fotoğrafı" bagTuru="Dosya" bagKimligi={id} deger={ps[p.kimlik]?.foto ?? ''} sec={(x) => setPs({ ...ps, [p.kimlik]: { ...ps[p.kimlik], foto: x } })} />
        {['Hurda', 'Çevresel Bertaraf'].includes(ps[p.kimlik]?.akibet ?? '') && <BelgeSec ad="Sigorta İmha Onayı (sigortalı dosyada)" bagTuru="Dosya" bagKimligi={id} deger={ps[p.kimlik]?.sigorta ?? ''} sec={(x) => setPs({ ...ps, [p.kimlik]: { ...ps[p.kimlik], sigorta: x } })} />}
        <button className="btn2 kucuk birincil" disabled={!ps[p.kimlik]?.foto || !ps[p.kimlik]?.akibet} onClick={() => void yap(() => istek(`/sokulen-parca/${p.kimlik}/sonuc`, { akibet: ps[p.kimlik]?.akibet, foto: ps[p.kimlik]?.foto, sigortaOnay: ps[p.kimlik]?.sigorta || undefined }).then(yp), 'Parça sonucu kaydedildi.')}>Sonucu Kaydet</button></div>}</div>)}
    <label htmlFor="sp-a">Parça Adı</label><input required id="sp-a" value={pa} onChange={(e) => setPa(e.target.value)} />
    <IsEmriSec dosya={id} deger={paIe} degisti={setPaIe} kimlik="sp-ie" />
    <button className="btn2 kucuk birincil" disabled={!pa.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/sokulen-parca`, { ad: pa, isEmri: paIe || undefined }).then(() => { setPa(''); return yp(); }), 'Parça eklendi.')}>Parça Ekle</button>
    </Blok>
  </>);
}

/** İP-7: geçici onarım, kaldırma ve taşıma, hiza, kaptan görevlendirme. */
function SahaIslemleri({ id, ty, yap }: { id: string; ty: boolean; yap: Yap }) {
  const [g, setG] = useState({ islem: '', uygulama: '', kullanim: '', son: '', suAlma: false }); const [l, setL] = useState<{ kimlik: string; islem: string; son_gecerlilik: string; uzatma_sayisi: number; durum: string }[]>([]); const [uz, setUz] = useState(''); const [t, setT] = useState({ tur: 'Kaldırma', ekipman: '', kapasite: '', agirlik: '', yeniHasar: false, guzergah: '', suAlma: '', hasarAciklama: '', acilRisk: '' , gerekliIzin: '', varisYeri: '' }); const [hz, setHz] = useState(''); const [kp, setKp] = useState<{ kimlik: string; ad_soyad: string; ticari_unvan: string; gecerli: boolean }[]>([]); const [ks, setKs] = useState(''); const [hg, setHg] = useState('');
  const yk = () => istek<typeof l>(`/dosya/${id}/gecici-onarim`).then(setL);
  useEffect(() => { void yk().catch(() => {}); void istek<typeof kp>('/kaptanlar').then(setKp).catch(() => {}); }, [id]);
  return (<>
    <Blok baslik="Geçici Onarım" sade>
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>İşlem</th><th className="sut-dar">Son</th><th className="tutar">Uzatma</th><th className="sut-dar">Durum</th><th>Süre</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="İşlem"><b>{x.islem}</b></td><td data-ad="Son" className="sut-dar">{gun(x.son_gecerlilik)}</td><td data-ad="Uzatma" className="tutar">{x.uzatma_sayisi}/2</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Süre">{x.durum === 'Açık' && <div className="tam">{ty && <><label htmlFor={`gu-${x.kimlik}`}>Yeni Son Tarih</label><input required id={`gu-${x.kimlik}`} type="date" value={uz} onChange={(e) => setUz(e.target.value)} /></>}<div className="dugmeler">{ty && <button className="btn2 kucuk ertele" disabled={!uz} onClick={() => void yap(() => istek(`/gecici-onarim/${x.kimlik}/uzat`, { son: uz }).then(yk), 'Süre uzatıldı.')}>Uzat</button>}<button className="btn2 kucuk" onClick={() => void yap(() => istek(`/gecici-onarim/${x.kimlik}/kapat`, {}).then(yk), 'Geçici onarım kapatıldı.')}>Kapat</button></div></div>}</td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="go-i">Geçici İşlem</label><input required id="go-i" value={g.islem} onChange={(e) => setG({ ...g, islem: e.target.value })} />
    <label htmlFor="go-k">İzin Verilen Kullanım</label><input required id="go-k" value={g.kullanim} onChange={(e) => setG({ ...g, kullanim: e.target.value })} /></div>
    <div className="iki-tarih"><div><label htmlFor="go-u">Uygulama Tarihi</label><input required id="go-u" type="date" value={g.uygulama} onChange={(e) => setG({ ...g, uygulama: e.target.value })} /></div><div><label htmlFor="go-s">Son Geçerlilik</label><input required id="go-s" type="date" value={g.son} onChange={(e) => setG({ ...g, son: e.target.value })} /></div></div>
    <label className="kutu"><input type="checkbox" checked={g.suAlma} onChange={(e) => setG({ ...g, suAlma: e.target.checked })} /><span>Su Alma Riski</span></label>
    <button className="btn2 kucuk birincil" disabled={!g.islem.trim() || !g.uygulama || !g.son || !g.kullanim.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/gecici-onarim`, g).then(yk), 'Geçici onarım kaydedildi.')}>Geçici Onarım Kaydet</button>
    </Blok>
    <Blok baslik="Kaldırma ve Taşıma" sade>
    <KaldirmaTutanaklari dosya={id} />
    <div className="yan"><label htmlFor="kt-t">İşlem</label><select id="kt-t" value={t.tur} onChange={(e) => setT({ ...t, tur: e.target.value })}>{['Kaldırma', 'Taşıma', 'Tesis Değişikliği', 'Kara Taşıması', 'Denize İndirme'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="kt-e">Ekipman</label><input required id="kt-e" value={t.ekipman} onChange={(e) => setT({ ...t, ekipman: e.target.value })} /></div>
    <div className="iki-tarih"><div><label htmlFor="kt-k">Kapasite (Ton)</label><input id="kt-k" inputMode="decimal" value={t.kapasite} onChange={(e) => setT({ ...t, kapasite: e.target.value })} /></div><div><label htmlFor="kt-a">Yat Ağırlığı (Ton)</label><input id="kt-a" inputMode="decimal" value={t.agirlik} onChange={(e) => setT({ ...t, agirlik: e.target.value })} /></div></div>
    {t.tur === 'Kara Taşıması' && <><label htmlFor="kt-g">Güzergâh (Çıkış – Varış)</label><input id="kt-g" value={t.guzergah} onChange={(e) => setT({ ...t, guzergah: e.target.value })} /></>}
    {t.tur === 'Denize İndirme' && <><label htmlFor="kt-s">Su Alma Kontrolü</label><select id="kt-s" value={t.suAlma} onChange={(e) => setT({ ...t, suAlma: e.target.value })}><option value="">Seçiniz</option><option>Su Alma Yok</option><option>Su Alma Var</option></select></>}
    <label className="kutu"><input type="checkbox" checked={t.yeniHasar} onChange={(e) => setT({ ...t, yeniHasar: e.target.checked })} /><span>Yeni Hasar Oluştu</span></label>
    <label htmlFor="kt-r">Acil Risk (Haciz veya Tedbirli Yatta Onay Beklemeden)</label><select id="kt-r" value={t.acilRisk} onChange={(e) => setT({ ...t, acilRisk: e.target.value })}><option value="">Yok</option><option>Can</option><option>Çevre</option><option>Batma</option></select>{/* YG-104 */}
    {t.yeniHasar && <><label htmlFor="kt-ha">Yeni Hasarın Tanımı</label><input id="kt-ha" value={t.hasarAciklama} onChange={(e) => setT({ ...t, hasarAciklama: e.target.value })} /></>}
    <div className="yan"><label htmlFor="kt-iz">Gerekli İzin (Varsa; Yat Sahibine Bildirilir)</label><input id="kt-iz" value={t.gerekliIzin} onChange={(e) => setT({ ...t, gerekliIzin: e.target.value })} />
    <label htmlFor="kt-vy">Varış Yeri</label><input id="kt-vy" value={t.varisYeri} onChange={(e) => setT({ ...t, varisYeri: e.target.value })} /></div>
    <button className="btn2 kucuk birincil" disabled={!t.ekipman.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/kaldirma-tasima`, { tur: t.tur, ekipman: t.ekipman, kapasite: t.kapasite ? sayi(t.kapasite) : undefined, agirlik: t.agirlik ? sayi(t.agirlik) : undefined, yeniHasar: t.yeniHasar, guzergah: t.guzergah || undefined, suAlma: t.suAlma || undefined, hasarAciklama: t.hasarAciklama || undefined, acilRisk: t.acilRisk || undefined, gerekliIzin: t.gerekliIzin || undefined, varisYeri: t.varisYeri || undefined }), 'Kaydedildi.')}>Kaydı Gir</button>
    <label htmlFor="kt-h">Hukuk Onayı Gerekçesi</label><input required id="kt-h" value={hg} onChange={(e) => setHg(e.target.value)} /><button className="btn2 kucuk evet" disabled={!hg.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/tasima-onayi`, { gerekce: hg }), 'Hukuk, Risk ve Uyum Direktörü onayına gönderildi.')}>Taşıma Onayı İste</button>
    </Blok>
    <Blok baslik="Deniz Denemesi ve Kaptan" sade>
    <BelgeSec ad="Ana Makine Hiza Ölçümü" bagTuru="Dosya" bagKimligi={id} deger={hz} sec={setHz} /><button className="btn2 kucuk birincil" disabled={!hz} onClick={() => void yap(() => istek(`/dosya/${id}/hiza-kontrolu`, { belge: hz }), 'Hiza kontrolü kaydedildi.')}>Hiza Kontrolünü Kaydet</button>
    <label htmlFor="kp-s">Kaptan</label><select required id="kp-s" value={ks} onChange={(e) => setKs(e.target.value)}><option value="">Seçiniz</option>{kp.map((x) => <option key={x.kimlik} value={x.kimlik} disabled={!x.gecerli}>{x.ad_soyad} · {x.ticari_unvan}{x.gecerli ? '' : ' · Belge Süresi Dolmuş'}</option>)}</select>
    <button className="btn2 kucuk birincil" disabled={!ks} onClick={() => void yap(() => istek(`/dosya/${id}/kaptan-gorevlendirme`, { kaptan: ks }), 'Kaptan görevlendirildi.')}>Kaptan Görevlendir</button>
    </Blok>
  </>);
}

/** YG-456: Ticari İşler Direktörü mutabakat raporunu gönderir; ikili teyit sonrası itiraz süresi başlar. */
/** YG-569, YG-570: dış kanaldan gelen talimat ve kararların özgün metinle kaydı; aktaranın notu ayrı. */
export function TalimatKayitlari({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; kanal: string; kanal_diger?: string | null; tur: string; gonderen: string; alinma_zamani: string; ozgun_metin: string; aktaran_notu: string | null; kaydeden: string; kaynak_yetkili: boolean; gec_aktarim?: boolean; aktarim_siniri_saat?: string | null; kaynak_sonucu: string | null; kaynak_notu: string | null; kaynak_rolu: string | null }[]>([]);
  const [taraflar, setTaraflar] = useState<{ kimlik: string; taraf_rolu: string; kisi_adi_soyadi: string }[]>([]); const [kd, setKd] = useState<Record<string, string>>({});
  const [f, setF] = useState({ kanal: 'E-posta', kanalDiger: '', tur: 'Talimat', gonderen: '', zaman: '', metin: '', not: '', kaynakTaraf: '' }); const [bl, setBl] = useState(''); const [m, setM] = useState('');
  const [dogrular, setDogrular] = useState(false);
  const yk = () => istek<{ kayitlar: typeof l; taraflar: typeof taraflar; kaynakDogrular: boolean }>(`/dosya/${id}/talimatlar?taraflar=1`).then((r) => { setL(r.kayitlar); setTaraflar(r.taraflar); setDogrular(r.kaynakDogrular); }).catch(() => setL([]));
  const kaynak = (t: string, sonuc: string) => void istek(`/talimat/${t}/kaynak`, { sonuc, not: kd[t] ?? '' }).then(() => { setM('Kaynak işlemi kaydedildi.'); return yk(); }).catch((e) => setM(hataIletisi(e)));
  useEffect(() => { void yk(); }, [id]);
  return <Blok baslik="Talimat ve Karar Kayıtları"><SonucSatiri m={m} />
    {l.map((x) => <div className="soru" key={x.kimlik}><span><b>{x.tur}</b> · {digerAd(x.kanal, x.kanal_diger)} · {x.gonderen} · {tarihSaat(x.alinma_zamani)}<div>“{x.ozgun_metin}”</div>{x.aktaran_notu && <Aciklama>{`Aktaranın notu: ${ay(x.aktaran_notu)}`}</Aciklama>}<div className="not">Kaydeden: {x.kaydeden}{x.kaynak_rolu ? ` · Kaynak: ${x.kaynak_rolu}` : ''}</div>
      {x.gec_aktarim && <DurumSatiri tur="dikkat" bas={<>Geç aktarıldı (sınır {String(x.aktarim_siniri_saat ?? '').replace('.', ',')} saat)</>} />}
      {x.tur !== 'Bilgi' && !x.kaynak_yetkili && (x.kaynak_sonucu ? <Aciklama>{`Yetkisiz kaynak · ${ay(x.kaynak_sonucu)}: ${ay(x.kaynak_notu)}`}</Aciklama> : <><div className="hata">Yetkisiz kaynak: doğrulanmadan aşama geçilemez.</div>
        {dogrular && <><label htmlFor={`tk-d-${x.kimlik}`}>Yetkili Taraftan Alınan Teyit veya Gerekçe</label><input required id={`tk-d-${x.kimlik}`} value={kd[x.kimlik] ?? ''} onChange={(e) => setKd({ ...kd, [x.kimlik]: e.target.value })} />
        <div className="dugmeler"><button className="btn2 kucuk evet" disabled={!kd[x.kimlik]?.trim()} onClick={() => kaynak(x.kimlik, 'Doğrulandı')}>Doğrulandı</button><button className="btn2 kucuk hayir cerceve" disabled={!kd[x.kimlik]?.trim()} onClick={() => kaynak(x.kimlik, 'Dikkate Alınmadı')}>Dikkate Alınmadı</button></div></>}</>)}</span></div>)}
    <div className="yan"><label htmlFor="tk-k">Kanal</label><select id="tk-k" value={f.kanal} onChange={(e) => setF({ ...f, kanal: e.target.value })}>{['E-posta', 'Telefon', 'SMS', 'WhatsApp', 'WhatsApp Grubu', 'Yüz Yüze', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="tk-kd" secim={f.kanal} deger={f.kanalDiger} degis={(v) => setF({ ...f, kanalDiger: v })} ad="Kanal" />
    <label htmlFor="tk-t">Kayıt Türü</label><select id="tk-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Talimat', 'Karar', 'Bilgi'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="tk-g">Gönderen</label><input required id="tk-g" value={f.gonderen} onChange={(e) => setF({ ...f, gonderen: e.target.value })} /></div>
    <div className="yan"><label htmlFor="tk-s">Gönderenin Dosyadaki Tarafı</label><select id="tk-s" value={f.kaynakTaraf} onChange={(e) => setF({ ...f, kaynakTaraf: e.target.value })}><option value="">Dosyada Kayıtlı Değil</option>{taraflar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.taraf_rolu} · {x.kisi_adi_soyadi}</option>)}</select>
    <label htmlFor="tk-z">Alınma Zamanı</label><input required id="tk-z" type="datetime-local" value={f.zaman} onChange={(e) => setF({ ...f, zaman: e.target.value })} /></div>
    <label htmlFor="tk-m">Özgün İleti (Değiştirmeden)</label><textarea required id="tk-m" value={f.metin} onChange={(e) => setF({ ...f, metin: e.target.value })} />
    <BelgeSec ad="Ekran Görüntüsü veya İleti Belgesi (Varsa)" bagTuru="Dosya" bagKimligi={id} deger={bl} sec={setBl} />
    <label htmlFor="tk-n">Aktaranın Notu <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="tk-n" value={f.not} onChange={(e) => setF({ ...f, not: e.target.value })} />
    <button className="btn2 kucuk" disabled={!f.gonderen.trim() || !f.zaman || !f.metin.trim() || digerEksik(f.kanal, f.kanalDiger)} onClick={() => void istek<{ kaynakYetkili: boolean }>(`/dosya/${id}/talimat`, { ...f, zaman: isoZaman(f.zaman), belge: bl || undefined, not: f.not || undefined, kaynakTaraf: f.kaynakTaraf || undefined }).then((r) => { setF({ ...f, kanalDiger: '', gonderen: '', zaman: '', metin: '', not: '', kaynakTaraf: '' }); setBl(''); setM(r.kaynakYetkili || f.tur === 'Bilgi' ? 'Kayıt eklendi.' : 'Kayıt eklendi. Kaynak yetkili değildir; doğrulanana kadar aşama geçilemez.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Kaydet</button>
  </Blok>;
}

export function MutabakatRaporlari() {
  const [l, setL] = useState<{ kimlik: string; sigortaci_adi: string; donem: string; kesim_tarihi: string; itiraz_son: string | null; durum: string; gonderir: boolean; satirlar: { kimlik: string; dosya_no: string; yat_adi?: string | null; fatura_no: string; acik_bakiye: string; itiraz_edildi: boolean; mutabik: boolean }[] }[] | null>(null); const [not, setNot] = useState<Record<string, string>>({});
  const yukle = () => istek<NonNullable<typeof l>>('/mutabakat').then(setL).catch(() => setL(null));
  const { gorunen, tumu } = useIlkOn(l); // EKS-6: ilk 10 rapor; rapor satırlarında da ilk 10
  const { yap, Mesaj } = useYap(yukle);
  useEffect(() => { void yukle(); }, []);
  if (!l) return null;
  return (
    <Blok baslik="Sigorta Mutabakat Raporları"><Mesaj />
      {l.length === 0 && <div className="not">Rapor bulunmamaktadır.<div className="ilk-adim">İlk adım: Aylık mutabakat raporu ay sonunda hazırlanınca burada görünür.</div></div>}
      {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sigortacı</th><th className="sut-dar">Dönem</th><th className="sut-dar">Durum</th><th className="sut-dar">İtiraz Son</th><th>Satırlar</th></tr></thead>
      <tbody>{gorunen.map((r) => <tr key={r.kimlik}><td data-ad="Sigortacı"><b className="koyu">{r.sigortaci_adi}</b></td><td data-ad="Dönem" className="sut-dar">{r.donem}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(r.durum)}`}>{r.durum}</em>{onaydaMi(r.durum) && <OnayBekleyen kimlik={r.kimlik} />}</td><td data-ad="İtiraz Son" className="sut-dar">{r.itiraz_son ? gun(r.itiraz_son) : '—'}</td><td data-ad="Satırlar">
        <div className="tam">
          {r.satirlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya No</th><th className="sut-dar">Fatura No</th><th className="tutar">Açık Bakiye</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
            <tbody><IlkOn l={r.satirlar} sutun={5} ciz={(s) => <tr key={s.kimlik}><td data-ad="Dosya No" className="sut-dar"><b>{dosyaEt(s.dosya_no, s.yat_adi)}</b></td><td data-ad="Fatura No" className="sut-dar">{s.fatura_no}</td><td data-ad="Açık Bakiye" className="tutar">{s.acik_bakiye} EUR</td><td data-ad="Durum" className="sut-dar">{s.itiraz_edildi || s.mutabik ? <span className="ye-rozetler">{s.itiraz_edildi && <em className="rozet kirmizi">İtiraz</em>}{s.mutabik && <em className="rozet yesil">Mutabık</em>}</span> : '—'}</td>
              <td data-ad="İşlem">{r.durum === 'Gönderildi' && !s.itiraz_edildi ? <><label htmlFor={`mu-${s.kimlik}`}>İtiraz Notu</label><input required id={`mu-${s.kimlik}`} value={not[s.kimlik] ?? ''} onChange={(e) => setNot({ ...not, [s.kimlik]: e.target.value })} /><button className="btn2 kucuk ertele" disabled={!not[s.kimlik]?.trim()} onClick={() => void yap(() => istek(`/mutabakat-satiri/${s.kimlik}/itiraz`, { not: not[s.kimlik] }), 'İtiraz kaydedildi.')}>İtirazı Kaydet</button></> : '—'}</td></tr>} /></tbody></STablo></div>}
          {r.durum === 'Hazır' && r.gonderir && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/mutabakat/${r.kimlik}/gonder`, {}), 'Rapor ikili teyide gönderildi.')}>Raporu Gönder</button>}
        </div>
      </td></tr>)}</tbody></STablo></div>}{tumu}
    </Blok>
  );
}

/** YG-210, YG-273: firma kurtarma onayı ve acil müsaitlik. */
/** K27: kisim verilirse yalnız bekleyen onay/itiraz kutuları (Sıradaki İşiniz altında) ya da yalnız Acil Görev Müsaitliği (Diğer içinde) çizilir. */ export function FirmaAcilIslemleri({ yap, kisim }: { yap: Yap; kisim?: 'bekleyen' | 'musaitlik' }) {
  const [it, setIt] = useState<{ garanti: { kimlik: string; kayit_no: string; firma_itiraz: string | null }[]; mahsup: { kimlik: string; tur: string; tutar_eur: string; aciklama: string; firma_itiraz: string | null }[] } | null>(null); const [ig, setIg] = useState<Record<string, string>>({});
  const yi = () => istek<NonNullable<typeof it>>('/firma-portal/itirazlar').then(setIt);
  useEffect(() => { void yi().catch(() => {}); }, []);
  const [l, setL] = useState<{ kimlik: string; hizmet_turu: string; acil: boolean; firma_onay_zamani: string | null; dosya_no: string; yat_adi?: string | null }[]>([]); const [kod, setKod] = useState(''); const [m, setM] = useState({ musait: true, dk: '' });
  useEffect(() => { void istek<typeof l>('/firma-portal/kurtarma').then(setL).catch(() => {}); }, []);
  useEffect(() => { void istek<{ musait: boolean | null; yanitDk: number | null }>('/firma-portal/acil-musaitlik').then((r) => setM({ musait: r.musait ?? true, dk: r.yanitDk ? String(r.yanitDk) : '' })).catch(() => {}); }, []);
  const bekleyen = kisim !== 'musaitlik'; const musaitlik = kisim !== 'bekleyen'; return (<>
    {bekleyen && l.filter((x) => !x.firma_onay_zamani).map((x) => <div className="ozet" key={x.kimlik}><div>{dosyaEt(x.dosya_no, x.yat_adi)} · {x.hizmet_turu}{x.acil ? ' · Acil' : ''} Sözleşmesi</div><label htmlFor={`fk-${x.kimlik}`}>Onay Kodu</label><input required id={`fk-${x.kimlik}`} inputMode="numeric" value={kod} onChange={(e) => setKod(e.target.value)} /><OnayKoduYardim yaz={setKod} /><button className="btn2 evet" disabled={!kod} onClick={() => void yap(() => istek(`/firma-portal/kurtarma/${x.kimlik}/onay`, { kod }).then(() => istek<typeof l>('/firma-portal/kurtarma').then(setL)), 'Onayınız kaydedildi.')}>Sözleşmeyi Onayla</button></div>)}
    {bekleyen && it?.garanti.filter((x) => !x.firma_itiraz).map((x) => <div className="ozet" key={x.kimlik}><div>Garanti Kararı: {x.kayit_no} (2 iş günü içinde itiraz edebilirsiniz)</div><label htmlFor={`gi-${x.kimlik}`}>İtiraz Gerekçesi</label><input required id={`gi-${x.kimlik}`} value={ig[x.kimlik] ?? ''} onChange={(e) => setIg({ ...ig, [x.kimlik]: e.target.value })} /><button className="btn2 ertele" disabled={!ig[x.kimlik]?.trim()} onClick={() => void yap(() => istek(`/firma-portal/garanti/${x.kimlik}/itiraz`, { gerekce: ig[x.kimlik] }).then(yi), 'İtirazınız alındı.')}>İtiraz Et</button></div>)}
    {bekleyen && it?.mahsup.filter((x) => !x.firma_itiraz).map((x) => <div className="ozet" key={x.kimlik}><div>Rücu ve Mahsup: {x.tur} · {eurB(x.tutar_eur)} · {x.aciklama} (5 iş günü içinde itiraz edebilirsiniz)</div><label htmlFor={`mi-${x.kimlik}`}>İtiraz Gerekçesi</label><input required id={`mi-${x.kimlik}`} value={ig[x.kimlik] ?? ''} onChange={(e) => setIg({ ...ig, [x.kimlik]: e.target.value })} /><button className="btn2 ertele" disabled={!ig[x.kimlik]?.trim()} onClick={() => void yap(() => istek(`/firma-portal/mahsup/${x.kimlik}/itiraz`, { gerekce: ig[x.kimlik] }).then(yi), 'İtirazınız alındı.')}>İtiraz Et</button></div>)}
    {/* EKSD-8 (CEO 22.12.2026): kutu başlıklı ve ? açıklamalı; süre alanı kayıtlı değerle dolu gelir ve yalnız müsaitken görünür (müsait değilken kayıtlı süre korunur). */}
    {musaitlik && kisim !== 'musaitlik' && <Bolum b="Acil Görev Müsaitliği" />}
    {musaitlik && <div className="ozet"><label className="kutu"><input type="checkbox" checked={m.musait} onChange={(e) => setM({ ...m, musait: e.target.checked })} /><span>Acil Göreve Müsaitim</span></label>{m.musait && <><label htmlFor="fk-dk">Yanıt Süresi (Dakika)</label><input required id="fk-dk" inputMode="numeric" value={m.dk} onChange={(e) => setM({ ...m, dk: e.target.value })} /></>}<button className="btn2 birincil" disabled={m.musait && !(Number(m.dk) > 0)} onClick={() => void yap(() => istek('/firma-portal/acil-musaitlik', { musait: m.musait, yanitDk: Number(m.dk) > 0 ? Number(m.dk) : undefined }), 'Müsaitlik kaydedildi.')}>Müsaitliği Kaydet</button></div>}
  </>);
}

/** YG-1078: Direktör ve üstü; diğer kullanıcılara bölüm görünmez. */
export function YasalAyipRaporu() {
  const [v, setV] = useState<{ ayip: { kayit_no: string; dosya_no: string; yat_adi?: string | null; statu: string; karar: string | null; tarih: string }[]; rucu: { dosya_no: string; yat_adi?: string | null; ticari_unvan: string; tur: string; tutar_eur: string; kalan_eur: string; statu: string; tarih: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/rapor/yasal-ayip').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  // CEO 14.12.2026: boşken ilk adım; doluyken iki tablo; dışa aktarma yalnız kayıt varken ve ne yaptığı açık yazılı.
  const bosMu = v.ayip.length === 0 && v.rucu.length === 0;
  return <><Bolum b="Yasal Ayıp ve Rücu Kayıtları" />
    {bosMu ? <Bos m="Yasal ayıp veya rücu kaydı bulunmamaktadır." adim="Yasal ayıp veya rücu kaydı açıldığında burada izlenir." /> : <>
      <IndirmeIzgara ogeler={[{ ad: 'Yasal Ayıp Kayıtları', href: '/api/rapor/yasal-ayip.csv', bicim: 'excel', title: "Kayıtları Excel'de açılabilen dosya olarak indirir" }]} />
      {v.ayip.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Kayıt No</th><th className="sut-dar">Durum</th><th>Karar</th><th className="sut-dar">Tarih</th></tr></thead>
        <tbody>{v.ayip.map((x) => <tr key={x.kayit_no}><td data-ad="Dosya"><DosyaBag no={x.dosya_no} /></td><td data-ad="Kayıt No"><b>{x.kayit_no}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td><td data-ad="Karar">{x.karar ?? '—'}</td><td data-ad="Tarih" className="sut-dar">{x.tarih}</td></tr>)}</tbody></STablo></div>}
      {v.rucu.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Firma</th><th>Tür</th><th className="tutar">Tutar</th><th className="tutar">Kalan</th><th className="sut-dar">Durum</th></tr></thead>
        <tbody>{v.rucu.map((x, n) => <tr key={n}><td data-ad="Dosya"><DosyaBag no={x.dosya_no} /></td><td data-ad="Firma">{x.ticari_unvan}</td><td data-ad="Tür">{x.tur}</td><td data-ad="Tutar" className="tutar">{eurB(x.tutar_eur)}</td><td data-ad="Kalan" className="tutar">{eurB(x.kalan_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td></tr>)}</tbody></STablo></div>}</>}
    <RaporAltbilgisi donem="Tüm kayıtlar" suzgec="Yok" veri={v} /></>;
}

/** YG-1299: Sağlayıcı ve Sözleşme Matrisi; yurt dışında KVKK m.9 dayanağı ve maskeleme kuralı zorunlu. */
export function SaglayiciMatrisi() {
  const bos = { baglanti: '', saglayici: '', veriYeri: 'Türkiye', ulke: '', erisim: '', ucret: '', seviye: '', yedek: '', kvkk: false, m9: '', maskeleme: '', kurulBildirim: '' };
  const [l, setL] = useState<{ kimlik: string; baglanti: string; saglayici: string; veri_yeri: string; ulke: string | null; kvkk_sozlesmesi: boolean; m9_dayanak: string | null; hizmet_seviyesi: string | null; yedek_saglayici: string | null }[] | null>(null); const [f, setF] = useState(bos); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/saglayici-matrisi').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const A = (k: keyof typeof bos, et: string) => <><label htmlFor={`sm-${k}`}>{et}</label><input id={`sm-${k}`} value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return <><Bolum b="Sağlayıcı ve Sözleşme Matrisi" /><SonucSatiri m={m} /><div className="ozet">{l.length === 0 && <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Sağlayıcıyı Matrise Ekle ile tanımlayınız.</div></div>}{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Bağlantı</th><th>Sağlayıcı</th><th>Veri Yeri</th><th className="sut-dar">KVKK Sözleşmesi</th><th>Madde 9 Dayanağı</th><th>Yedek Sağlayıcı</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Bağlantı"><b>{x.baglanti}</b></td><td data-ad="Sağlayıcı">{x.saglayici}</td><td data-ad="Veri Yeri">{x.veri_yeri}{x.ulke ? ` (${x.ulke})` : ''}</td><td data-ad="KVKK Sözleşmesi" className="sut-dar">{x.kvkk_sozlesmesi ? <em className="rozet yesil">Var</em> : <em className="rozet kirmizi">Yok</em>}</td><td data-ad="Madde 9 Dayanağı">{x.m9_dayanak || '—'}</td><td data-ad="Yedek Sağlayıcı">{x.yedek_saglayici || '—'}</td></tr>)}</tbody></STablo></div>}</div>
    <div className="ozet">{A('baglanti', 'Bağlantı (ör. SMS, WhatsApp, E-posta)')}{A('saglayici', 'Sağlayıcı')}<label htmlFor="sm-v">Veri Yeri</label><select id="sm-v" value={f.veriYeri} onChange={(e) => setF({ ...f, veriYeri: e.target.value })}><option>Türkiye</option><option>Yurt Dışı</option></select>{f.veriYeri === 'Yurt Dışı' && <>{A('ulke', 'Ülke')}{A('m9', 'KVKK m.9 Dayanağı')}{A('maskeleme', 'Maskeleme Kuralı')}{A('kurulBildirim', 'Kurula Bildirim Tarihi (YYYY-AA-GG)')}</>}{A('erisim', 'Erişim Yöntemi')}{A('ucret', 'Ücret')}{A('seviye', 'Hizmet Seviyesi')}{A('yedek', 'Yedek Sağlayıcı')}<label className="kutu"><input type="checkbox" checked={f.kvkk} onChange={(e) => setF({ ...f, kvkk: e.target.checked })} /><span>KVKK Veri İşleyen Sözleşmesi İmzalandı</span></label>
      <button className="btn2 birincil" onClick={() => void istek('/saglayici-matrisi', { ...f, kurulBildirim: f.kurulBildirim || undefined }).then(() => { setF(bos); setM('Kayıt eklendi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Matrise Ekle</button></div></>;
}

/** YG-826: mali parametreler; boş değer işlemi bir üst onaya gönderir. Her değişiklik gerekçeyle kayda geçer. */
/** YG-176 (KS-8): Ara Kademesiz Dönem; açıkken 5.000 EUR üstü onaylar doğrudan CEO'ya gider. Yalnız CEO değiştirir. */
function AraKademesizDonem() {
  const [v, setV] = useState<{ acik: boolean; ceo: boolean } | null>(null); const [g, setG] = useState(''); const [m, setM] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>('/ara-kademesiz-donem').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  return <div className="ozet" data-t="ara-kademesiz">
    <div>Ara Kademesiz Dönem: <b>{v.acik ? 'Açık' : 'Kapalı'}</b>{v.acik ? ' · 5.000,00 EUR üstü onaylar doğrudan CEO’ya gider.' : ''}</div><SonucSatiri m={m} />
    {v.ceo && <><label htmlFor="akd-g">Gerekçe</label><input required id="akd-g" value={g} onChange={(e) => setG(e.target.value)} />
      <button className="btn2 kucuk" disabled={!g.trim()} onClick={() => void istek<{ acik: boolean }>('/ara-kademesiz-donem', { acik: !v.acik, gerekce: g }).then((r) => { setV({ ...v, acik: r.acik }); setG(''); setM(r.acik ? 'Ara Kademesiz Dönem açıldı.' : 'Ara Kademesiz Dönem kapatıldı.'); }).catch((e) => setM(hataIletisi(e)))}>{v.acik ? 'Dönemi Kapat' : 'Dönemi Aç'}</button></>}
  </div>;
}

export function MaliParametreler() {
  const [l, setL] = useState<{ kod: string; deger: string | null; aciklama: string; sahip?: string; onaylayan?: string; yururluk?: string; oneriVerir: boolean }[] | null>(null); const [d, setD] = useState<Record<string, string>>({}); const [g, setG] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/parametreler').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  // CEO 14.12.2026: parametreler tabloda; değer biçimli, sahibe göre sıralı, satırlar renkli. Öneri GMY görüşü ve CEO onayına gider.
  const sirali = [...l].sort((a, b) => (a.sahip ?? '').localeCompare(b.sahip ?? '', 'tr') || a.aciklama.localeCompare(b.aciklama, 'tr'));
  const deger = (v: string | null) => v === null ? null : Number.isFinite(Number(v)) ? Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 4 }) : v;
  const oneri = l.some((x) => x.oneriVerir);
  return <><Bolum b="Mali Parametreler" /><AraKademesizDonem /><SonucSatiri m={m} />
    {oneri && <><label htmlFor="mp-g">Değişiklik Gerekçesi</label><input required id="mp-g" value={g} onChange={(e) => setG(e.target.value)} />
    <Aciklama>Yeni değeri ilgili satıra yazıp "Onaya Gönder"e basınız; değişiklik Genel Müdür Yardımcısının görüşü ve CEO onayıyla yürürlüğe girer.</Aciklama></>}
    <div className="tablo"><STablo className="kartli mp-tablo"><thead><tr><th>Parametre</th><th className="sut-dar tutar">Değer</th>{oneri && <th className="mp-yeni-sut">Yeni Değer</th>}</tr></thead>
      <tbody>{sirali.map((x) => <tr key={x.kod}>
        {/* CEO 15.12.2026: tablo sayfaya sığar; sahip, yürürlük ve onaylayan parametre adının altında */}
        <td data-ad="Parametre"><b className="pt-ad">{x.aciklama}</b><div className="mp-meta">{x.sahip && <em className="rozet lac">{x.sahip}</em>}{x.yururluk && <span>Yürürlük: {x.yururluk}</span>}</div>{x.onaylayan && <div className="mp-onay">Onaylayan: {x.onaylayan}</div>}</td>
        <td data-ad="Değer" className="sut-dar tutar">{deger(x.deger) ?? <em className="rozet sari">Tanımsız · bir üst onaya gider</em>}</td>
        {oneri && <td data-ad="Yeni Değer" className="mp-yeni-sut">{x.oneriVerir && <div className="mp-yeni"><input aria-label={`${x.aciklama} yeni değer`} inputMode="decimal" value={d[x.kod] ?? ''} onChange={(e) => setD({ ...d, [x.kod]: e.target.value })} />
          <OnayaGonder rol="Genel Müdür Yardımcısı" className="btn2 kucuk" disabled={!g.trim() || d[x.kod] === undefined} onClick={() => void istek(`/parametre/${x.kod}`, { deger: d[x.kod] === '' ? null : Number(String(d[x.kod]).replace(',', '.')), gerekce: g }).then(() => { setM('Öneri GMY görüşü ve CEO onayına gönderildi.'); setD({ ...d, [x.kod]: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)))} /></div>}</td>}
      </tr>)}</tbody></STablo></div></>;
}

/** YG-1472: resmî tatil ve arife takvimi (yıllık parametre). Arife yarım iş günü sayılır. */
export function TatilTakvimi() {
  const [l, setL] = useState<{ tarih: string; ad: string; yarim_gun: boolean }[] | null>(null); const [f, setF] = useState({ tarih: '', ad: '', arife: false }); const [m, setM] = useState('');
  const [duzenler, setDuzenler] = useState(false);
  const yk = () => istek<{ gunler: NonNullable<typeof l>; duzenler: boolean }>('/takvim').then((r) => { setL(r.gunler); setDuzenler(r.duzenler); }).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  return <><Bolum b="Resmî Tatil ve Arife Takvimi" /><SonucSatiri m={m} />{/* CEO 14.12.2026: estetik tablo, renkli satırlar; gün adı ve tür rozette. */}
    {l.length === 0 ? <div className="not">⚠ Takvim boş: iş günü sayaçları yalnız Pazar gününü düşüyor.</div> : <div className="tablo"><STablo className="kartli tt-tablo"><thead><tr><th className="sut-dar">Tarih</th><th className="sut-dar">Gün</th><th>Tatil</th><th className="sut-dar">Tür</th><th className="sut-dar" /></tr></thead>
      <tbody>{l.map((x) => <tr key={x.tarih}>
        <td data-ad="Tarih" className="sut-dar"><em className="rozet lac">{x.tarih.split('-').reverse().join('.')}</em></td>
        <td data-ad="Gün" className="sut-dar">{new Date(`${x.tarih}T12:00:00Z`).toLocaleDateString('tr-TR', { weekday: 'long', timeZone: 'Europe/Istanbul' })}</td>
        <td data-ad="Tatil">{x.ad}</td>
        <td data-ad="Tür" className="sut-dar">{x.yarim_gun ? <em className="rozet sari">Arife · Yarım Gün</em> : <em className="rozet yesil">Tam Gün</em>}</td>
        <td className="sut-dar">{duzenler && <button className="btn2 kucuk hayir cerceve" onClick={() => void istek('/takvim', { tarih: x.tarih, sil: true }).then(() => yk()).catch((e) => setM(hataIletisi(e)))}>Kaldır</button>}</td></tr>)}</tbody></STablo></div>}
    {/* CEO 15.12.2026: tablo içeriğe göre daralır (sütunlar arası gereksiz boşluk yok); ekleme formu başlıklı kutuda, alanlar yan yana */}
    {duzenler && <div className="form-kutu"><div className="fk-baslik">Takvime Gün Ekle</div>
      <div className="form-iki"><div><label htmlFor="tt-t">Tarih</label><input id="tt-t" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} /></div><div><label htmlFor="tt-a">Tatil Adı</label><input id="tt-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} /></div></div>
      <label className="kutu"><input type="checkbox" checked={f.arife} onChange={(e) => setF({ ...f, arife: e.target.checked })} /><span>Arife (Yarım Gün)</span></label>
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!f.tarih || !f.ad.trim()} onClick={() => void istek('/takvim', f).then(() => { setF({ tarih: '', ad: '', arife: false }); setM('Takvim güncellendi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Takvime Ekle</button></div></div>}</>;
}

/** CEO 06.11.2026: yıllık bütçe; birimler talep girer, CEO nihai onay toplantısında onaylar. */
/** BTD-1 (CEO 24.12.2026): sade düzen; adım şeridi, renkli özet kutuları, birim dağılımı grafiği, "Ne yapılmalı" satırı ve sade kalem tablosu. Onay düğmesi yalnız CEO'da ve Hazırlık durumunda, sağa yaslı. */
const BTD_ADIM = [{ k: 'Hazırlık', alt: 'Birimler kalem girer' }, { k: 'İnceleme', alt: 'Genel Müdür Yardımcısı inceler' }, { k: 'Onay', alt: 'CEO onaylar' }, { k: 'Yürürlükte', alt: '1 Ocak' }];
const BTD_SIRA: Record<string, number> = { 'Açılmadı': -1, 'Hazırlık': 0, 'İnceleme': 1, 'Onay': 2, 'Onaylandı': 3, 'Yürürlükte': 4 };
export function ButceDonemi() {
  const [yil, setYil] = useState(new Date().getFullYear() + 1);
  const [v, setV] = useState<{ durum: string; asama: string; talepler: { kimlik: string; birim: string; kategori: string; aciklama: string; tutar_eur: string; gerekce: string }[]; birimToplam: { ad: string; tutarEur: number }[]; birimlerim: string[]; kategoriler: string[]; onaylayabilir: boolean } | null>(null);
  const [f, setF] = useState({ birim: '', kategori: '', aciklama: '', tutar: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/butce/${yil}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [yil]);
  if (!v) return null;
  const para = (x: number) => x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const toplam = v.birimToplam.reduce((a, x) => a + x.tutarEur, 0);
  const dagilim = [...v.birimToplam].sort((a, b) => b.tutarEur - a.tutarEur); const enb = Math.max(1, ...dagilim.map((x) => x.tutarEur));
  const sira = BTD_SIRA[v.asama] ?? -1; const giris = v.durum === 'Hazırlık' && v.birimlerim.length > 0;
  const yap = v.asama === 'Açılmadı' ? 'Bütçe dönemi her yıl Kasım başında sistemce açılır; bu yıl için şimdilik yapılacak iş yoktur.'
    : v.asama === 'Yürürlükte' ? 'Bütçe yürürlüktedir; harcamaları Bütçe – Gerçekleşme raporundan izleyiniz.'
    : v.asama === 'Onaylandı' ? `Bütçe onaylandı; 1 Ocak ${yil} tarihinde yürürlüğe girer. Kalemler değişikliğe kapalıdır.`
    : v.asama === 'Onay' ? (v.onaylayabilir ? 'Kalemleri kontrol ediniz ve Bütçe Nihai Onay Toplantısında Bütçeyi Onayla düğmesine basınız.' : 'Bütçe CEO onayını bekliyor; birimler son düzeltme kalemlerini girebilir.')
    : v.asama === 'İnceleme' ? `Genel Müdür Yardımcısı talepleri toplantıda inceler, Ticari İşler Direktörü konsolide taslağı hazırlar.${giris ? ' Gerekiyorsa biriminizin düzeltme kalemini aşağıdan ekleyiniz.' : ''}`
    : `Birimler kalemlerini girer; Genel Müdür Yardımcısı inceler; CEO onaylar.${giris ? ' Biriminizin kalemlerini aşağıdaki formla giriniz.' : ''}`;
  return <><Bolum b="Bütçe Dönemi" /><SonucSatiri m={m} />
    <div className="yan"><label htmlFor="bd-y">Bütçe Yılı</label><input id="bd-y" type="number" value={yil} onChange={(e) => setYil(Number(e.target.value))} /></div>
    <ol className="btd-adimlar" aria-label="Bütçe dönemi aşaması">{BTD_ADIM.map((a, i) => { const d = i < sira ? 'bitti' : i === sira ? 'simdi' : 'sonra'; return <li key={a.k} className={`btd-adim ${d}`} aria-current={d === 'simdi' ? 'step' : undefined}><span className="btd-no">{d === 'bitti' ? '✓' : i + 1}</span><span className="btd-yazi"><b>{a.k}</b><small>{a.alt}</small></span></li>; })}</ol>
    <div className="btd-yap"><b>Ne yapılmalı:</b> {yap}</div>
    <div className="kpi-satiri"><div className="kpi kpi-dolu mavi"><div className="kpi-et">Toplam Bütçe</div><div className="kpi-deger">{para(toplam)} EUR</div><div className="kpi-alt">{yil} yılı talepleri.</div></div>
      <div className="kpi kpi-dolu yesil"><div className="kpi-et">Kalem Sayısı</div><div className="kpi-deger">{v.talepler.length}</div><div className="kpi-alt">Girilen bütçe kalemi.</div></div>
      <div className="kpi kpi-dolu turuncu"><div className="kpi-et">Birim Sayısı</div><div className="kpi-deger">{v.birimToplam.length}</div><div className="kpi-alt">Kalem giren birim.</div></div></div>
    {dagilim.length > 0 && <div className="bgr-kutu btd-grafik"><div className="bgr-baslik">Birim Bazında Dağılım</div>
      {dagilim.map((x) => <div key={x.ad} className="bgr-satir"><span className="bgr-et">{x.ad}</span><div className="bgr-cubuklar"><span className="bgr-cubuk btd" style={{ width: `${Math.max(1, Math.round((x.tutarEur / enb) * 100))}%` }}><i>{para(x.tutarEur)} · %{toplam ? Math.round((1000 * x.tutarEur) / toplam) / 10 : 0}</i></span></div></div>)}</div>}
    {v.talepler.length === 0 ? <Bos m="Bu yıl için girilmiş bütçe kalemi bulunmamaktadır." adim={giris ? 'Biriminizin ilk kalemini aşağıdaki formla ekleyiniz.' : 'Kalemler bütçe dönemi açıldığında birimlerce girilir.'} />
      : <div className="tablo btd-tablo"><STablo className="kartli"><thead><tr><th>Birim</th><th className="sut-dar">Kategori</th><th>Açıklama</th><th className="tutar">Tutar (EUR)</th></tr></thead>
        <tbody>{v.talepler.map((x) => <tr key={x.kimlik}><td data-ad="Birim"><b>{x.birim}</b></td><td data-ad="Kategori" className="sut-dar">{x.kategori}</td><td data-ad="Açıklama">{x.aciklama}<small className="btd-gerekce">{x.gerekce}</small></td><td data-ad="Tutar (EUR)" className="tutar">{para(Number(x.tutar_eur))}</td></tr>)}</tbody></STablo></div>}
    {giris && <div className="form-kutu"><div className="fk-baslik">Bütçe Kalemi Ekle</div>
      <div className="form-iki">{v.birimlerim.length > 1 && <div><label htmlFor="bd-b">Birim</label><select id="bd-b" value={f.birim} onChange={(e) => setF({ ...f, birim: e.target.value })}><option value="">Seçiniz</option>{v.birimlerim.map((x) => <option key={x}>{x}</option>)}</select></div>}
        <div><label htmlFor="bd-k">Kategori</label><select id="bd-k" value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value })}><option value="">Seçiniz</option>{v.kategoriler.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="bd-t">Tutar (EUR)</label><input id="bd-t" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /></div></div>
      <label htmlFor="bd-a">Kalem Açıklaması</label><input id="bd-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <label htmlFor="bd-g">Gerekçe</label><input id="bd-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <div className="dugmeler sag"><button className="btn2 kucuk birincil" onClick={() => void istek(`/butce/${yil}/talep`, { ...f, birim: f.birim || undefined, tutar: sayiOku(f.tutar) }).then(() => { setF({ ...f, aciklama: '', tutar: '', gerekce: '' }); setM('Talep eklendi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Talep Ekle</button></div></div>}
    {v.durum === 'Hazırlık' && v.onaylayabilir && v.talepler.length > 0 && <div className="dugmeler sag btd-onay"><button className="btn2 evet" onClick={() => void istek(`/butce/${yil}/onay`, {}).then(() => { setM('Bütçe onaylandı.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Bütçeyi Onayla</button></div>}</>;
}

/** YG-532: LGM poliçesi, imza sirküleri, broker ve acente yetki belgeleri; bitişe göre uyarı. */
/** YG-1071: tarafların dosyadaki görevleri (talebi ileten, teknik muhatap, imzalayan, onaylayan, ödeme yapan, teslim alan) dayanak ve sınırla. */
function TarafGorevleri({ id }: { id: string }) {
  type V = { gorevler: string[]; taraflar: { kimlik: string; taraf_rolu: string; kisi_adi_soyadi: string }[]; kayitlar: { kimlik: string; gorev: string; dayanak: string; sinir: string | null; kisi_adi_soyadi: string; taraf_rolu: string }[] };
  const [v, setV] = useState<V | null>(null); const [m, setM] = useState(''); const [f, setF] = useState({ taraf: '', gorev: '', dayanak: '', sinir: '' });
  const yk = () => istek<V>(`/dosya/${id}/taraf-gorevleri`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [id]);
  if (!v) return null;
  return <Blok baslik="Taraf Görevleri" sade><SonucSatiri m={m} />
    {v.kayitlar.map((x) => <div className="ozet" key={x.kimlik}>{x.gorev}: {x.kisi_adi_soyadi} ({x.taraf_rolu}) · Dayanak: {x.dayanak}{x.sinir ? ` · Sınır: ${x.sinir}` : ''}
      <button className="btn2 kucuk hayir" onClick={() => { const g = window.prompt('Sonlandırma gerekçesi'); if (g?.trim()) void istek(`/taraf-gorevi/${x.kimlik}/sonlandir`, { gerekce: g }).then(yk).catch((e) => setM(hataIletisi(e))); }}>Sonlandır</button></div>)}
    <div className="yan"><label htmlFor="tg-t">Taraf</label><select required id="tg-t" value={f.taraf} onChange={(e) => setF({ ...f, taraf: e.target.value })}><option value="">Seçiniz</option>{v.taraflar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.kisi_adi_soyadi} ({x.taraf_rolu})</option>)}</select>
    <label htmlFor="tg-g">Görev</label><select required id="tg-g" value={f.gorev} onChange={(e) => setF({ ...f, gorev: e.target.value })}><option value="">Seçiniz</option>{v.gorevler.map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="tg-d">Yetki Dayanağı</label><input required id="tg-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} /></div>
    <label htmlFor="tg-s">Sınır <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="tg-s" value={f.sinir} onChange={(e) => setF({ ...f, sinir: e.target.value })} />
    <button className="btn2 kucuk birincil" disabled={!f.taraf || !f.gorev || !f.dayanak.trim()} onClick={() => void istek(`/dosya/${id}/taraf-gorevi`, f).then(() => { setM('Taraf görevi kaydedildi.'); setF({ taraf: '', gorev: '', dayanak: '', sinir: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Kaydet</button></Blok>;
}

/** YG-539: açık işler, bekleyen onayın kimde olduğu, durma nedeni, eksikler ve sonraki işlem tek görünümde. */
function DurumOzeti({ id }: { id: string }) {
  type I = { is: string; sorumlu: string; engel?: boolean; hedef?: string | null };
  const [v, setV] = useState<{ isler: I[]; onaylar: { baslik: string; makam: string; kimde: string | null; son_zaman: string | null }[]; durma: string[]; eksik: string[]; bagimliliklar: string[]; sonraki: I | null } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/dosya/${id}/durum-ozeti`).then(setV).catch(() => setV(null)); }, [id]);
  if (!v) return null;
  const h = (x?: string | null) => (x ? ` · Hedef ${tarihSaat(x)}` : '');
  return <Blok baslik="Durum Özeti" sade><div className="ozet">
    <div><b>Sonraki İşlem:</b> {v.sonraki ? `${v.sonraki.is} · ${v.sonraki.sorumlu}${h(v.sonraki.hedef)}` : 'Bekleyen işlem yoktur.'}</div>
    {v.durma.length > 0 && <div><b>Neden Bekliyor:</b> {v.durma.join(' · ')}</div>}
    {v.onaylar.map((x, n) => <div key={`o${n}`}>Onay Bekliyor: {x.baslik} · Makam: {x.makam}{x.kimde ? ` (${x.kimde})` : ''}{h(x.son_zaman)}</div>)}
    {v.bagimliliklar.length > 0 && <div><b>Önce Tamamlanmalı:</b> {v.bagimliliklar.join(' · ')}</div>}
    {v.eksik.length > 0 && <div><b>Eksik:</b> {v.eksik.join(' · ')}</div>}
    {v.isler.map((x, n) => <div key={`i${n}`}>{x.engel ? 'Engel · ' : ''}{x.is} · {x.sorumlu}{h(x.hedef)}</div>)}
  </div></Blok>;
}

/** YG-1145: tamamlanan, bekleyen ve başarısız gönderim parçaları ayrı görünür. */
function GonderimDurumu({ id }: { id: string }) {
  const [v, setV] = useState<{ ozet: { tamamlandi: number; bekliyor: number; basarisiz: number }; satirlar: { kanal: string; konu: string; hedef: string; parca: string; deneme: number }[]; entegrasyonBeklemeleri?: { ad: string; beklenen_sonuc: string; hata: string | null }[] } | null>(null);
  return <Blok baslik="Gönderim Durumu" sade>
    <button className="btn2 kucuk" onClick={() => void istek<NonNullable<typeof v>>(`/dosya/${id}/gonderimler`).then(setV).catch(() => setV(null))}>Gönderimleri Göster</button>
    {v?.entegrasyonBeklemeleri?.map((x, n) => <div className="hata" key={`e${n}`}>Bekliyor · {x.ad}: {x.beklenen_sonuc}{x.hata ? ` · ${x.hata}` : ''}</div>)}
    {v && <div className="ozet"><div>Tamamlandı: {v.ozet.tamamlandi} · Bekliyor: {v.ozet.bekliyor} · Başarısız: {v.ozet.basarisiz}</div>{v.satirlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Parça</th><th className="sut-dar">Kanal</th><th>Konu</th><th>Hedef</th><th className="sayi">Deneme</th></tr></thead>
      <tbody>{v.satirlar.map((x, n) => <tr key={n}><td data-ad="Parça"><b>{x.parca}</b></td><td data-ad="Kanal" className="sut-dar">{x.kanal}</td><td data-ad="Konu">{x.konu}</td><td data-ad="Hedef">{x.hedef}</td><td data-ad="Deneme" className="sayi">{x.deneme}</td></tr>)}</tbody></STablo></div>}</div>}</Blok>;
}

/** YG-1272: dışarıdan gelen banka, fiyat, kapsam veya teslim değişikliği; kayıtlı numaradan teyit edilmeden uygulanmaz. */
function DisTalepler({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; tur: string; gelis_kanali: string; gelis_kanali_diger?: string | null; gonderen: string; ozet: string; durum: string; guvenlik_uyarisi: string | null }[]>([]); const [f, setF] = useState({ tur: 'Kapsam', kanal: 'E-posta', kanalDiger: '', gonderen: '', ozet: '' }); const [ty, setTy] = useState({ telefon: '', not: '' }); const [m, setM] = useState('');
  const yk = () => istek<typeof l>(`/dosya/${id}/dis-talepler`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [id]);
  const teyit = (k: string, sonuc: string) => void istek(`/dis-talep/${k}/teyit`, { ...ty, sonuc }).then(() => { setM('Teyit kaydedildi.'); setTy({ telefon: '', not: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <Blok baslik="Dışarıdan Gelen Değişiklik Talepleri" sade><SonucSatiri m={m} />
    <div className="ozet">{l.length === 0 && <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Dışarıdan gelen değişiklik talebini Talebi Kaydet ile kaydediniz.</div></div>}{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th className="sut-dar">Geliş Kanalı</th><th>Gönderen</th><th>Özet</th><th className="sut-dar">Durum</th><th>Güvenlik Uyarısı</th><th className="sut-dar">İşlem</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Tür" className="sut-dar"><b>{x.tur}</b></td><td data-ad="Geliş Kanalı" className="sut-dar">{digerAd(x.gelis_kanali, x.gelis_kanali_diger)}</td><td data-ad="Gönderen">{x.gonderen}</td><td data-ad="Özet">{x.ozet}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Güvenlik Uyarısı">{x.guvenlik_uyarisi || '—'}</td>
        <td data-ad="İşlem" className="sut-dar">{x.durum === 'Teyit Bekliyor' ? <><button className="btn2 kucuk evet" disabled={!ty.telefon.trim() || !ty.not.trim()} onClick={() => teyit(x.kimlik, 'Teyit Edildi')}>Teyit Edildi</button><button className="btn2 kucuk hayir" disabled={!ty.telefon.trim() || !ty.not.trim()} onClick={() => teyit(x.kimlik, 'Teyit Edilmedi')}>Teyit Edilmedi</button></> : '—'}</td></tr>)}</tbody></STablo></div>}</div>
    {l.some((x) => x.durum === 'Teyit Bekliyor') && <><label htmlFor="dt-tel">Aranan Kayıtlı Numara</label><input required id="dt-tel" value={ty.telefon} onChange={(e) => setTy({ ...ty, telefon: e.target.value })} /><label htmlFor="dt-not">Görüşme Notu</label><input required id="dt-not" value={ty.not} onChange={(e) => setTy({ ...ty, not: e.target.value })} /></>}
    <div className="yan"><label htmlFor="dt-t">Talep Türü</label><select id="dt-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Banka', 'Fiyat', 'Kapsam', 'Teslim'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="dt-k">Geldiği Kanal</label><select id="dt-k" value={f.kanal} onChange={(e) => setF({ ...f, kanal: e.target.value })}>{['E-posta', 'WhatsApp', 'Telefon', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="dt-kd" secim={f.kanal} deger={f.kanalDiger} degis={(v) => setF({ ...f, kanalDiger: v })} ad="Geldiği Kanal" /></div>
    <label htmlFor="dt-g">Gönderen (Adres veya Numara)</label><input required id="dt-g" value={f.gonderen} onChange={(e) => setF({ ...f, gonderen: e.target.value })} />
    <label htmlFor="dt-o">Talep Özeti</label><input required id="dt-o" value={f.ozet} onChange={(e) => setF({ ...f, ozet: e.target.value })} />
    <button className="btn2 kucuk" disabled={!f.gonderen.trim() || !f.ozet.trim() || digerEksik(f.kanal, f.kanalDiger)} onClick={() => void istek<{ uyari: string | null }>(`/dosya/${id}/dis-talep`, f).then((r) => { setM(r.uyari ?? 'Talep kaydedildi; kayıtlı numaradan teyit bekleniyor.'); setF({ ...f, kanalDiger: '', gonderen: '', ozet: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Talebi Kaydet</button></Blok>;
}

/** YG-1081, YG-859: kartela maliyeti yalnız Ticari İşler Direktörü ve CEO; taslak sürümde girilir, CEO onayıyla yürürlüğe girer. */
export function KartelaMaliyet() {
  const [v, setV] = useState<{ surum: string; taslak: boolean; kalemler: { kod: string; islem: string; birim: string; maliyet_eur: string; maliyet_tarihi: string | null; kaynak_norm: string | null; izin_gerektirir: boolean }[] } | null>(null); const [q, setQ] = useState(''); const [f, setF] = useState({ kod: '', maliyet: '', tarih: '', kaynak: '' }); const [kg, setKg] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/kartela/maliyet?q=${encodeURIComponent(q)}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [q]);
  if (!v) return null;
  const is = (u: string, g: object, ok: string) => void istek(u, g).then(() => { setM(ok); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <><Bolum b="Kartela Maliyetleri" ad={`Kartela Maliyetleri · ${v.surum}${v.taslak ? ' (Taslak)' : ' (Yürürlükte)'}`} /><SonucSatiri m={m} />
    <label htmlFor="km-q">Kalem Ara</label><input id="km-q" value={q} onChange={(e) => setQ(e.target.value)} />
    {/* CEO 14.12.2026: estetik tablo, renkli satırlar; maliyet sağa yaslı, eksik tarih/kaynak rozette. */}
    {v.kalemler.length === 0 ? <Bos m="Aramanıza uyan kalem bulunmamaktadır." adim="Arama sözcüğünü kısaltarak veya kalem koduyla yeniden arayınız." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>İşlem</th><th className="sut-dar">Birim</th><th className="sut-dar tutar">Maliyet</th><th className="sut-dar">Maliyet Tarihi</th><th className="sut-dar">Kaynak Norm</th><th className="sut-dar">İzin Gerektirir</th></tr></thead>
      <tbody>{v.kalemler.map((x) => <tr key={x.kod}>
        <td data-ad="Kod" className="sut-dar"><em className="rozet lac">{x.kod}</em></td>
        <td data-ad="İşlem">{x.islem}</td>
        <td data-ad="Birim" className="sut-dar">{x.birim}</td>
        <td data-ad="Maliyet" className="sut-dar tutar">{Number(x.maliyet_eur).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} EUR</td>
        <td data-ad="Maliyet Tarihi" className="sut-dar">{x.maliyet_tarihi ? x.maliyet_tarihi.split('-').reverse().join('.') : <em className="rozet sari">Girilmedi</em>}</td>
        <td data-ad="Kaynak Norm" className="sut-dar">{x.kaynak_norm ?? <em className="rozet sari">Girilmedi</em>}</td>
        {/* F5/AÇ-K5 (CEO 27.12.2026): izin yazısı gerektiren iş kod bazlı işaretlenir; işaret tüm sürümlerde birlikte değişir, taslak gerekmez. */}
        <td data-ad="İzin Gerektirir" className="sut-dar"><label className="kutu"><input type="checkbox" aria-label={`${x.kod} İzin Gerektirir`} checked={x.izin_gerektirir} onChange={(e) => is(`/kartela/${encodeURIComponent(x.kod)}/izin`, { izin: e.target.checked }, e.target.checked ? `${x.kod} izin gerektirir olarak işaretlendi.` : `${x.kod} izin işareti kaldırıldı.`)} /><span>İzin Gerektirir</span></label></td></tr>)}</tbody></STablo></div>}
    {!v.taslak && <button className="btn2 birincil" onClick={() => is('/kartela/taslak', {}, 'Taslak sürüm açıldı.')}>Taslak Sürüm Aç</button>}
    {v.taslak && <>
      <div className="yan"><label htmlFor="km-k">Kalem Kodu</label><input required id="km-k" value={f.kod} onChange={(e) => setF({ ...f, kod: e.target.value })} />
      <label htmlFor="km-m">Maliyet (EUR)</label><input id="km-m" inputMode="decimal" value={f.maliyet} onChange={(e) => setF({ ...f, maliyet: e.target.value })} />
      <label htmlFor="km-t">Maliyet Tarihi</label><input id="km-t" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} /></div>
      <label htmlFor="km-n">Kaynak Norm</label><input id="km-n" value={f.kaynak} onChange={(e) => setF({ ...f, kaynak: e.target.value })} />
      <label htmlFor="km-g">Kaldırma Gerekçesi (Kalemi Kullanımdan Kaldırmak için)</label><input required id="km-g" value={kg} onChange={(e) => setKg(e.target.value)} />
      <button className="btn2 kucuk hayir" disabled={!f.kod.trim() || !kg.trim()} onClick={() => { is('/kartela/taslak/kaldir', { kod: f.kod.trim(), gerekce: kg }, 'Kalem taslak sürümden kaldırıldı; sürüm onaylanınca yürürlükten çıkar.'); setKg(''); }}>Kalemi Kullanımdan Kaldır</button>
      <KartelaToplu yenile={() => void yk()} />
      <div className="dugmeler"><button className="btn2 birincil" onClick={() => is('/kartela/taslak/maliyet', { ...f, maliyet: sayiOku(f.maliyet) }, 'Maliyet kaydedildi.')}>Maliyeti Kaydet</button><OnayaGonder rol="Genel Müdür Yardımcısı" className="btn2" onClick={() => is('/kartela/taslak/onaya-gonder', {}, 'Sürüm CEO onayına gönderildi.')}>Yürürlüğe Almak İçin Onaya Gönder</OnayaGonder></div></>}</>;
}

/** YG-856: Excel'den toplu maliyet güncellemesi; dört sütun (Kod, Maliyet, Maliyet Tarihi, Kaynak Norm) yapıştırılır. */
function KartelaToplu({ yenile }: { yenile: () => void }) {
  const [t, setT] = useState(''); const [m, setM] = useState('');
  return <details><summary>Excel'den Toplu Güncelleme</summary><Talimat b="Excel'den Toplu Güncelleme" /><SonucSatiri m={m} />
    <label htmlFor="km-x">Excel Satırları (Kod, Maliyet, Maliyet Tarihi, Kaynak Norm)</label><textarea id="km-x" rows={6} value={t} onChange={(e) => setT(e.target.value)} />
    <button className="btn2 kucuk" disabled={!t.trim()} onClick={() => void istek<{ islenen: number }>('/kartela/taslak/maliyet-toplu', { metin: t }).then((r) => { setM(`${r.islenen} kalemin maliyeti taslak sürüme işlendi.`); setT(''); yenile(); }).catch((e) => setM(hataIletisi(e)))}>Toplu İşle</button>
  </details>;
}

/** YG-1660: Firma Kapsama Raporu (Strateji ve Paydaş İlişkileri Direktörü) ve aday raporu (GMY). Yetkisiz rolde görünmez. */
export function FirmaKapsamaRaporu() {
  const [aday, setAday] = useState(false); const [l, setL] = useState<{ ana_brans: string; kapsama: string; bolge: string; firma: number }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>(`/rapor/firma-kapsama${aday ? '?aday=1' : ''}`).then(setL).catch(() => setL(null)); }, [aday]);
  if (!l) return null;
  return <><Bolum b="Firma Kapsama Raporu" ad={aday ? 'Aday Firma Kapsama Raporu' : 'Firma Kapsama Raporu'} />
    <label className="kutu"><input type="checkbox" checked={aday} onChange={(e) => setAday(e.target.checked)} /><span>Aday firmalar</span></label>
    {l.length === 0 ? <div className="ozet"><div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Excel dosyasını yükleyerek toplu güncellemeyi başlatınız.</div></div></div> : <KapsamaTablosu l={l} />}
    {/* CEO 30.12.2026: renk açıklaması tablodaki hücre renkleriyle aynı örnek kutulu anahtar */}
    <div className="renk-anahtari" role="note" aria-label="Renk Anahtarı"><b>Renk Anahtarı</b><span><i className="ks-0" />Firma Yok · Kapsama Açığı</span><span><i className="ks-1" />Tek Firma · Yedeksiz</span><span><i className="ks-2" />İki ve Üzeri Firma · Yeterli</span></div>
    <RaporAltbilgisi donem="Güncel" suzgec={aday ? 'Aday firmalar' : 'Kayıtlı firmalar'} veri={l} />
    {!aday && <AgGelistirme l={l} />}</>;
}

/** YG-1662: firması olmayan veya tek firmaya bağlı branş-bölge için ağ geliştirme önerisi (Genel Müdür Yardımcısı onayına). Yalnız Direktörde yazılabilir. */
function AgGelistirme({ l }: { l: { ana_brans: string; bolge: string; firma: number }[] }) {
  const [v, setV] = useState<{ yazabilir: boolean; oneriler: { kimlik: string; ana_brans: string; bolge: string; mevcut_firma: number; durum: string }[] } | null>(null); const [f, setF] = useState({ s: '', oneri: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/ag-gelistirme-onerisi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const adaylar = [...new Map(l.filter((x) => x.firma <= 1).map((x) => [`${x.ana_brans}|${x.bolge}`, x])).values()];
  const [brans, bolge] = f.s.split('|');
  return <><Bolum b="Bölgesel Kapasite · Ağ Geliştirme Önerisi" /><SonucSatiri m={m} />
    {v.yazabilir && <><label htmlFor="ag-s">Tek Kaynak veya Boş Kapasite</label><select id="ag-s" value={f.s} onChange={(e) => setF({ ...f, s: e.target.value })}><option value="">Seçiniz</option>{adaylar.map((x) => <option key={`${x.ana_brans}|${x.bolge}`} value={`${x.ana_brans}|${x.bolge}`}>{x.ana_brans} · {x.bolge} · {x.firma === 0 ? 'Firma yok' : 'Tek firma'}</option>)}</select>
    <label htmlFor="ag-o">Öneri</label><textarea id="ag-o" rows={3} value={f.oneri} onChange={(e) => setF({ ...f, oneri: e.target.value })} />
    <OnayaGonder rol="Genel Müdür Yardımcısı" className="btn2 kucuk" disabled={!f.s || !f.oneri.trim()} onClick={() => void istek('/ag-gelistirme-onerisi', { brans, bolge, oneri: f.oneri }).then(() => { setM('Öneri Genel Müdür Yardımcısı onayına gönderildi.'); setF({ s: '', oneri: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Onaya Gönder</OnayaGonder></>}
    {v.oneriler.map((x) => <div className="ozet" key={x.kimlik}><b>{x.ana_brans} · {x.bolge}</b><Aciklama>{`Aktif firma: ${ay(x.mevcut_firma)} · ${ay(x.durum)}`}</Aciklama></div>)}</>;
}

/** YG-772: bölge × branş tablosu; hücre rengi firma sayısına göre (0 kırmızı, 1 sarı, 2+ yeşil). */
function KapsamaTablosu({ l }: { l: { ana_brans: string; kapsama: string; bolge: string; firma: number }[] }) {
  const bolgeler = [...new Set(l.map((x) => x.bolge))].sort((a, b) => a.localeCompare(b, 'tr'));
  const satirlar = [...new Set(l.map((x) => `${x.ana_brans} · ${x.kapsama}`))];
  const say = new Map(l.map((x) => [`${x.ana_brans} · ${x.kapsama}|${x.bolge}`, x.firma]));
  const sinif = (n: number) => n === 0 ? 'ks-0' : n === 1 ? 'ks-1' : 'ks-2';
  return <div className="tablo"><STablo className="kapsama">
    <thead><tr><th>Branş</th>{bolgeler.map((b) => <th key={b}>{b}</th>)}</tr></thead>
    <tbody>{satirlar.map((s) => <tr key={s}><th scope="row">{s}</th>{bolgeler.map((b) => { const n = say.get(`${s}|${b}`); return <td key={b} className={n === undefined ? '' : sinif(n)}>{n === undefined ? '' : n}</td>; })}</tr>)}</tbody>
  </STablo></div>;
}

/** YG-1660: yurt dışı yerel firma talebi; Operasyon Müdürü açar, iki onay birbirini beklemez. */
export function YurtDisiFirmaTalebi() {
  const [l, setL] = useState<{ kimlik: string; ulke: string; sehir: string; ana_brans: string; fym_karari: string | null; hud_karari: string | null; durum: string }[] | null>(null); const [f, setF] = useState({ ulke: '', sehir: '', brans: '', firma: '', gerekce: '' }); const [m, setM] = useState('');
  const [acar, setAcar] = useState(false);
  const yk = () => istek<{ kayitlar: NonNullable<typeof l>; acar: boolean }>('/firma/yurt-disi-talep').then((r) => { setL(r.kayitlar); setAcar(r.acar); }).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  return <><Bolum b="Yurt Dışı Yerel Firma Talepleri" /><SonucSatiri m={m} />
    <div className="ozet">{l.length === 0 && <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">{acar ? 'İlk adım: Yurt dışında yerel firma gerektiğinde Talep Aç ile talep açınız.' : 'Operasyon Müdürünün açtığı yurt dışı yerel firma talepleri burada onay durumlarıyla listelenir.'}</div></div>}{l.map((x) => <div key={x.kimlik}>{x.ulke} / {x.sehir} · {x.ana_brans} · Firma Yönetimi: {x.fym_karari ?? 'Bekliyor'} · Hukuk: {x.hud_karari ?? 'Bekliyor'} · {x.durum}</div>)}</div>
    {acar && <><div className="yan"><label htmlFor="yd-u">Ülke</label><input id="yd-u" value={f.ulke} onChange={(e) => setF({ ...f, ulke: e.target.value })} />
    <label htmlFor="yd-s">Şehir</label><input id="yd-s" value={f.sehir} onChange={(e) => setF({ ...f, sehir: e.target.value })} />
    <label htmlFor="yd-b">Branş</label><input id="yd-b" value={f.brans} onChange={(e) => setF({ ...f, brans: e.target.value })} /></div>
    <label htmlFor="yd-f">Önerilen Firma (Varsa)</label><input id="yd-f" value={f.firma} onChange={(e) => setF({ ...f, firma: e.target.value })} />
    <label htmlFor="yd-g">Gerekçe</label><input id="yd-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    <button className="btn2 birincil" onClick={() => void istek('/firma/yurt-disi-talep', { ...f, firma: f.firma || undefined }).then(() => { setF({ ulke: '', sehir: '', brans: '', firma: '', gerekce: '' }); setM('Talep onaya gönderildi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Talep Aç</button></>}</>;
}

export function KurumBelgeleri() {
  const T = ['LGM Sigorta Poliçesi', 'İmza Sirküleri', 'Broker Yetki Belgesi', 'Acente Yetki Belgesi'];
  const [l, setL] = useState<{ kimlik: string; tur: string; ad: string; karsi_taraf: string | null; bitis: string; durum: string }[] | null>(null); const [f, setF] = useState({ tur: '', ad: '', karsiTaraf: '', bitis: '', yenilenen: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/kurum-belgesi').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  // KB-1 (CEO 24.12.2026): bitişe kalan gün rozeti; süresi geçen "Geçerli" belge Süresi Doldu görünür; yeni belge formu başlıklı kutuda, Yenile ile form dolar.
  const kalan = (b: string) => Math.ceil((new Date(`${b}T23:59:59`).getTime() - Date.now()) / 86_400_000);
  const bos = { tur: '', ad: '', karsiTaraf: '', bitis: '', yenilenen: '' };
  return <><Bolum b="Kurumsal Belgeler" /><SonucSatiri m={m} /><div className="ozet">{l.length === 0 && <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Kurumsal belgeyi aşağıdaki Yeni Belge kutusundan ekleyiniz.</div></div>}{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Belge Türü</th><th>Belge Adı / No</th><th>Karşı Taraf</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Durum</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((x) => { const g = kalan(x.bitis); const doldu = x.durum === 'Geçerli' && g < 0; return <tr key={x.kimlik}><td data-ad="Belge Türü"><b>{x.tur}</b></td><td data-ad="Belge Adı / No">{x.ad}</td><td data-ad="Karşı Taraf">{x.karsi_taraf || '—'}</td>
      <td data-ad="Bitiş" className="sut-dar"><span className="kb-bitis">{x.bitis.split('-').reverse().join('.')}{x.durum === 'Geçerli' && <small className={g < 0 ? 'kirmizi' : g <= 30 ? 'sari' : ''}>{g < 0 ? `${-g} gün geçti` : g === 0 ? 'Bugün bitiyor' : `${g} gün kaldı`}</small>}</span></td>
      <td data-ad="Durum" className="sut-dar"><em className={`rozet ${doldu ? 'kirmizi' : durumRenk(x.durum)}`}>{doldu ? 'Süresi Doldu' : x.durum}</em></td>
      <td className="sut-dar">{x.durum === 'Geçerli' && <button type="button" className="btn2 kucuk birincil cerceve" onClick={() => { setF({ ...bos, tur: x.tur, karsiTaraf: x.karsi_taraf ?? '', yenilenen: x.kimlik }); document.getElementById('kb-a')?.focus(); }}>Yenile</button>}</td></tr>; })}</tbody></STablo></div>}</div>
    <fieldset className="form-kutu"><legend className="fk-baslik">{f.yenilenen ? 'Belge Yenile' : 'Yeni Belge'}</legend>
    <div className="form-uc"><div><label htmlFor="kb-t">Belge Türü</label><select id="kb-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option value="">Seçiniz</option>{T.map((x) => <option key={x}>{x}</option>)}</select></div>
    <div><label htmlFor="kb-a">Belge Adı / No</label><input id="kb-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} /></div>
    <div><label htmlFor="kb-k">Karşı Taraf</label><input id="kb-k" placeholder="Sigorta şirketi, broker veya acente" value={f.karsiTaraf} onChange={(e) => setF({ ...f, karsiTaraf: e.target.value })} /></div></div>
    <div className="form-uc"><div><label htmlFor="kb-b">Bitiş</label><input id="kb-b" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div>
    <div><label htmlFor="kb-y">Yenilenen Belge (Varsa)</label><select id="kb-y" value={f.yenilenen} onChange={(e) => setF({ ...f, yenilenen: e.target.value })}><option value="">Yok</option>{l.filter((x) => x.durum === 'Geçerli').map((x) => <option key={x.kimlik} value={x.kimlik}>{x.tur} · {x.ad}</option>)}</select></div></div>
    <div className="dugmeler orta">{f.yenilenen && <button type="button" className="btn2 kucuk" onClick={() => setF(bos)}>Vazgeç</button>}<button className="btn2 birincil" disabled={!f.tur || !f.ad.trim() || !f.bitis} onClick={() => void istek('/kurum-belgesi', { ...f, yenilenen: f.yenilenen || undefined }).then(() => { setF(bos); setM('Belge kaydedildi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Belge Kaydet</button></div></fieldset></>;
}

/** YG-1281, YG-1283: BT kesintisi ve kurumsal kriz olayları; sürümlü etki, yanıt, geçici çözüm, kapanış. */
export function OlayKayitlari() {
  type O = { kimlik: string; olay_turu: string; ozet: string; durum: string; surum: number; onem: string | null; ana_olay_ref: string | null; bagli_sayisi: number; olusturma_zamani: string; yanit_zamani: string | null; gecici_cozum_zamani: string | null; ihlal_bagli: boolean; acan: string; aciklama_yetkilisi: string | null };
  const [l, setL] = useState<O[] | null>(null); const [f, setF] = useState<Record<string, { hizmet: string; kullanici: string; surec: string; veri: string; kisiselVeri: boolean; kapanis: string; belirti: string; isSonucu: string; onem: string; adimTur: string; adim: string; kanit: string; ana: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<O[]>('/olaylar').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const z = (x: string | null) => (x ? tarihSaat(x) : '—');
  const al = (id: string) => f[id] ?? { hizmet: '', kullanici: '', surec: '', veri: '', kisiselVeri: false, kapanis: '', belirti: '', isSonucu: '', onem: '', adimTur: 'Müdahale', adim: '', kanit: '', ana: '' };
  const yaz = (id: string, k: string, v: string | boolean) => setF({ ...f, [id]: { ...al(id), [k]: v } });
  const is = (yol: string, g: object, t: string) => void istek(yol, g).then(() => { setM(t); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <><Bolum b="Kesinti ve Olay Kayıtları" /><SonucSatiri m={m} />{l.length === 0 && <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Sistem kesintisi veya olay kaydedildiğinde burada görünür.</div></div>}
    {l.map((x) => { const v = al(x.kimlik); return <div className="ozet" key={x.kimlik}>
      <div><b>{x.olay_turu}</b> · {x.ozet} · {x.durum} · Sürüm {x.surum}{x.onem ? ` · Önem: ${x.onem}` : ''}{x.ihlal_bagli ? ' · Veri ihlali kaydı bağlı' : ''}{x.ana_olay_ref ? ' · Ana olaya bağlı' : ''}{x.bagli_sayisi ? ` · ${x.bagli_sayisi} bağlı kayıt` : ''}</div>
      <OlayCizelgesi olay={x.kimlik} />
      <div>Başlangıç: {z(x.olusturma_zamani)} · Yanıt: {z(x.yanit_zamani)} · Geçici Çözüm: {z(x.gecici_cozum_zamani)} · Açıklama Yetkilisi: {x.aciklama_yetkilisi ?? '—'}</div>
      {x.durum === 'Açık' && <>
        <label htmlFor={`ol-h-${x.kimlik}`}>Etkilenen Hizmet</label><input id={`ol-h-${x.kimlik}`} value={v.hizmet} onChange={(e) => yaz(x.kimlik, 'hizmet', e.target.value)} />
        <label htmlFor={`ol-k-${x.kimlik}`}>Etkilenen Kullanıcılar</label><input id={`ol-k-${x.kimlik}`} value={v.kullanici} onChange={(e) => yaz(x.kimlik, 'kullanici', e.target.value)} />
        <label htmlFor={`ol-s-${x.kimlik}`}>Etkilenen Süreç</label><input id={`ol-s-${x.kimlik}`} value={v.surec} onChange={(e) => yaz(x.kimlik, 'surec', e.target.value)} />
        <label htmlFor={`ol-v-${x.kimlik}`}>Etkilenen Veri</label><input id={`ol-v-${x.kimlik}`} value={v.veri} onChange={(e) => yaz(x.kimlik, 'veri', e.target.value)} />
        <label htmlFor={`ol-b-${x.kimlik}`}>Belirti</label><input id={`ol-b-${x.kimlik}`} value={v.belirti} onChange={(e) => yaz(x.kimlik, 'belirti', e.target.value)} />
        <label htmlFor={`ol-i-${x.kimlik}`}>İş Sonucu</label><input id={`ol-i-${x.kimlik}`} value={v.isSonucu} onChange={(e) => yaz(x.kimlik, 'isSonucu', e.target.value)} />
        <label htmlFor={`ol-o-${x.kimlik}`}>Önem</label><select id={`ol-o-${x.kimlik}`} value={v.onem} onChange={(e) => yaz(x.kimlik, 'onem', e.target.value)}><option value="">Seçiniz</option>{['Düşük', 'Orta', 'Yüksek', 'Kritik'].map((d) => <option key={d}>{d}</option>)}</select>
        <label className="kutu"><input type="checkbox" checked={v.kisiselVeri} onChange={(e) => yaz(x.kimlik, 'kisiselVeri', e.target.checked)} /><span>Kişisel Veri Etkilendi (veri ihlali kaydı açılır)</span></label>
        <div className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => is(`/olay/${x.kimlik}/guncelle`, { hizmet: v.hizmet, kullanici: v.kullanici, surec: v.surec, veri: v.veri, kisiselVeri: v.kisiselVeri, belirti: v.belirti, isSonucu: v.isSonucu, onem: v.onem || undefined }, 'Olay güncellendi.')}>Etkiyi Güncelle</button>
          {!x.yanit_zamani && <button className="btn2 kucuk evet cerceve" onClick={() => is(`/olay/${x.kimlik}/yanit`, {}, 'Yanıt kaydedildi.')}>Yanıt Verildi</button>}
          {!x.gecici_cozum_zamani && <button className="btn2 kucuk evet cerceve" onClick={() => is(`/olay/${x.kimlik}/gecici-cozum`, {}, 'Geçici çözüm kaydedildi.')}>Geçici Çözüm Uygulandı</button>}</div>
        <label htmlFor={`ol-at-${x.kimlik}`}>Adım Türü</label><select id={`ol-at-${x.kimlik}`} value={v.adimTur} onChange={(e) => yaz(x.kimlik, 'adimTur', e.target.value)}>{['Müdahale', 'Karar', 'İletişim'].map((d) => <option key={d}>{d}</option>)}</select>
        <label htmlFor={`ol-a-${x.kimlik}`}>Adım Açıklaması</label><input required id={`ol-a-${x.kimlik}`} value={v.adim} onChange={(e) => yaz(x.kimlik, 'adim', e.target.value)} />
        <button className="btn2 kucuk birincil" disabled={!v.adim.trim()} onClick={() => is(`/olay/${x.kimlik}/adim`, { tur: v.adimTur, metin: v.adim }, 'Adım kaydedildi.')}>Adımı Kaydet</button>
        {!x.ana_olay_ref && l.some((a) => a.kimlik !== x.kimlik && a.durum === 'Açık' && !a.ana_olay_ref) && <><label htmlFor={`ol-ana-${x.kimlik}`}>Aynı Kesintinin Ana Olayı</label><select required id={`ol-ana-${x.kimlik}`} value={v.ana} onChange={(e) => yaz(x.kimlik, 'ana', e.target.value)}><option value="">Seçiniz</option>{l.filter((a) => a.kimlik !== x.kimlik && a.durum === 'Açık' && !a.ana_olay_ref).map((a) => <option key={a.kimlik} value={a.kimlik}>{a.ozet}</option>)}</select>
          <button className="btn2 kucuk birincil" disabled={!v.ana} onClick={() => is(`/olay/${x.kimlik}/bagla`, { anaOlay: v.ana }, 'Kayıt ana olaya bağlandı.')}>Ana Olaya Bağla</button></>}
        {!x.ana_olay_ref && <><label htmlFor={`ol-kn-${x.kimlik}`}>Kapanış Kanıtı</label><input required id={`ol-kn-${x.kimlik}`} value={v.kanit} onChange={(e) => yaz(x.kimlik, 'kanit', e.target.value)} />
        <label htmlFor={`ol-z-${x.kimlik}`}>Kapanış Özeti (Kök Neden ve Önlem)</label><input required id={`ol-z-${x.kimlik}`} value={v.kapanis} onChange={(e) => yaz(x.kimlik, 'kapanis', e.target.value)} />
        <button className="btn2 kucuk evet" disabled={!v.kapanis.trim() || !v.kanit.trim()} onClick={() => is(`/olay/${x.kimlik}/kapat`, { ozet: v.kapanis, kanit: v.kanit }, 'Olay kapatıldı.')}>Olayı Kapat</button></>}</>}
    </div>; })}</>;
}

/** YG-1285: olayın zaman çizelgesi (başlangıç, yanıt, adımlar, bağlı kayıtlar, kapanış). */
function OlayCizelgesi({ olay }: { olay: string }) {
  const [l, setL] = useState<{ zaman: string; tur: string; metin: string }[] | null>(null);
  if (!l) return <button className="btn2 kucuk" onClick={() => void istek<{ zaman: string; tur: string; metin: string }[]>(`/olay/${olay}/zaman-cizelgesi`).then(setL).catch(() => setL([]))}>Zaman Çizelgesi</button>;
  return <ul>{l.map((x, n) => <li key={n}>{tarihSaat(x.zaman)} · {x.tur} · {x.metin}</li>)}</ul>;
}

/** YG-376: dosyadaki kaldırma ve taşıma kayıtları; her biri için FR-OPS-012 tutanağı indirilir. */
function KaldirmaTutanaklari({ dosya }: { dosya: string }) {
  const [l, setL] = useState<{ kimlik: string; tur: string; ekipman: string; zaman: string; yeni_hasar: boolean }[]>([]);
  useEffect(() => { void istek<typeof l>(`/dosya/${dosya}/kaldirma-tasima`).then(setL).catch(() => setL([])); }, [dosya]);
  if (!l.length) return null;
  return <div className="ozet">{l.map((x) => <div key={x.kimlik}>{tarihSaat(x.zaman)} · {x.tur} · {x.ekipman}{x.yeni_hasar ? ' · Yeni hasar' : ''} · <a href={`/api/kaldirma-tasima/${x.kimlik}/tutanak`}>Tutanak (PDF)</a></div>)}</div>;
}

/** YG-322: konumu bağlama noktasıyla eşleşmeyen dosyada bölge seçimi. */
export function DosyaBolgesi({ id }: { id: string }) {
  const [v, setV] = useState<{ bolge: string | null; secer: boolean; secenekler: string[] } | null>(null); const [s, setS] = useState(''); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>(`/dosya/${id}/bolge`).then(setV).catch(() => setV(null));
  useEffect(yk, [id]);
  if (!v) return null;
  return <Blok baslik="Dosya Bölgesi">
    <div>{v.bolge ?? (v.secer ? 'Dosya konumu bir bağlama noktasıyla eşleşmedi; iş emri için bölgeyi seçiniz.' : 'Dosya konumu bir bağlama noktasıyla eşleşmedi; bölgeyi Dosya Sorumlusu seçer.')}</div>
    {v.secer && <><label htmlFor={`db-${id}`}>Bölge</label><select required id={`db-${id}`} value={s} onChange={(e) => setS(e.target.value)}><option value="">Seçiniz</option>{v.secenekler.map((x) => <option key={x}>{x}</option>)}</select>
    <button className="btn2 kucuk birincil" disabled={!s} onClick={() => void istek(`/dosya/${id}/bolge-sec`, { bolge: s }).then(() => { setM('Bölge kaydedildi.'); yk(); }).catch((e) => setM(hataIletisi(e)))}>Bölgeyi Kaydet</button></>}
    <SonucSatiri m={m} />
  </Blok>;
}

/** YG-1601: dosyaya ait giden yazışmaların kopyası (ticari koldan gidenler dahil). */
export function DosyaYazismalari({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; kanal: string; hedef: string; konu: string; durum: string; olusturma_zamani: string }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>(`/dosya/${id}/yazismalar`).then(setL).catch(() => setL(null)); }, [id]);
  if (!l?.length) return null;
  return <Blok baslik="Giden Yazışmalar"><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th className="sut-dar">Kanal</th><th>Hedef</th><th>Konu</th><th className="sut-dar">Durum</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Zaman" className="sut-dar"><b>{tarihSaat(x.olusturma_zamani)}</b></td><td data-ad="Kanal" className="sut-dar">{x.kanal}</td><td data-ad="Hedef">{x.hedef}</td><td data-ad="Konu">{x.konu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td></tr>)}</tbody></STablo></div></Blok>;
}

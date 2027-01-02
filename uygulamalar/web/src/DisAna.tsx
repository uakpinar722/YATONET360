import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Bolum, Talimat } from './BolumAciklama';
import { DestekHattiDugmesi, destekHattiAl } from './DestekHatti';
import { STablo } from './SiraliTablo';
import { dosyaEt, tarihSaat } from './bicim';
import { noBolme } from './DosyaNo';
import { etkinDil, yerel, type Dil } from './ceviri';

/**
 * K27 (CEO 01.01.2027): dış kullanıcı ana ekranı dört bölümden oluşur: Sıradaki İşiniz, Dosyalarım (firmada İşlerim), Destek ve Diğer.
 * Yat sahibi, çözüm ortağı, sigorta kullanıcısı, sigorta eksperi, acente ve kurum portalı aynı bileşenleri kullanır; üslup çağıranın metnindedir
 * (müşteri tarafı en nazik hizmet dili, çözüm ortağı saygılı iş ortağı dili).
 */

/** Sıradaki İşiniz listesindeki tek iş: dosya no (yat adıyla), sizden beklenen iş ve tek düğme. */
export interface DisIs { anahtar: string; dosyaNo?: string | null; yat?: string | null; beklenen: string; dugme: string; tikla: () => void; acil?: boolean; yalin?: boolean }

/** yalin: beklenen tam bir rica cümlesidir (çözüm ortağı dili); "Sizden beklenen:" öneki yazılmaz. */
/**
 * ÇEV-2 A (K44, karar 130): dosya no (yat adı), "Sizden beklenen:" öneki ve beklenen cümle ayrı metin düğümleridir; İngilizce ekranda çevirici beklenen cümleyi
 * kalıbıyla çevirir (tek düğümde dosya öneki kalıbı bozuyor, cümle Türkçe kalıyordu). İngilizcede beklenen cümle numara kırılmasına bölünmez (kalıp eşleşsin). Türkçe görünüm aynı.
 */
const IsMetni = ({ x }: { x: DisIs }) => {
  const b = etkinDil() === 'en' ? x.beklenen : noBolme(x.beklenen);
  return x.dosyaNo ? <>{noBolme(`${dosyaEt(x.dosyaNo, x.yat)} · `)}{x.yalin ? null : <>{'Sizden beklenen:'}{' '}</>}{b}</> : <>{b}</>;
};

/** K28: saatin okunuşuna göre yönelme eki (10:40'a, 12:00'ye, 09:30'a). */
const SAYI_EKI: Record<number, string> = { 0: 'a', 1: 'e', 2: 'ye', 3: 'e', 4: 'e', 5: 'e', 6: 'ya', 7: 'ye', 8: 'e', 9: 'a', 10: 'a', 20: 'ye', 30: 'a', 40: 'a', 50: 'ye' };
const sayiEki = (n: number) => (n % 10 ? SAYI_EKI[n % 10] : SAYI_EKI[n]) ?? 'a';
/** K28: son zaman cümle içinde: "04.01.2027 10:40'a kadar". ÇEV-2 A (K44, karar 130): İngilizce ekranda "by 04.01.2027 10:40" (tarih biçimi aynı). */
export function kadar(iso: string, dil: Dil = etkinDil()) {
  const t = tarihSaat(iso); if (dil === 'en') return `by ${t}`; const m = /(d{2}):(d{2})$/.exec(t);
  if (!m) return `${t} tarihine kadar`;
  const sa = Number(m[1]); const dk = Number(m[2]);
  return `${t}'${dk ? sayiEki(dk) : sayiEki(sa)} kadar`;
}

/** 1. Sıradaki İşiniz: en acil iş tek büyük kartta, kalanlar aciliyet sırasıyla kısa listede (her satırda tek düğme). İş yoksa nazik boş durum yazısı. */
/** bosDugme: iş yokken kartın tek birincil düğmesi (ör. Yeni Talep veya Hasar Bildir). */
export function SiradakiIsiniz({ isler, bos, ek, baslik = 'Sıradaki İşiniz', bosDugme }: { isler: DisIs[]; bos: string; ek?: ReactNode; baslik?: string; bosDugme?: { ad: string; tikla: () => void } }) {
  const [ilk, ...kalan] = isler;
  return <section className="dis-bolum dis-sirada" aria-label={baslik}>
    <Bolum b={baslik} sinif="sirada-baslik" />
    {ilk ? <div className={`sirada dis-sirada-kart${ilk.acil ? ' sirada-acil' : ''}`} role="status">
      <p className="sirada-metin"><IsMetni x={ilk} /></p>
      <button type="button" className="btn birincil sirada-dugme" onClick={ilk.tikla}>{ilk.dugme}</button>
    </div> : <div className="sirada sirada-bos dis-sirada-kart" role="status"><p className="sirada-metin">{bos}</p>{bosDugme && <button type="button" className="btn birincil sirada-dugme" onClick={bosDugme.tikla}>{bosDugme.ad}</button>}</div>}
    {/* U2-039 (K37): ekranda tek büyük Sıradaki İşiniz kartı; diğer işler altında sayılı ve kapalı satırda (ikiden çoksa), açılınca liste. Acil iş varsa açık gelir. */}
    {kalan.length > 0 && <details className="katla dis-diger-isler" open={kalan.length <= 2 || kalan.some((x) => x.acil)}><summary><span className="kt-ad">Sıradaki Diğer İşleriniz</span><em className="rozet gri">{kalan.length}</em></summary><ul className="dis-is-liste">{kalan.map((x) => <li key={x.anahtar} className={x.acil ? 'dis-is-acil' : undefined}>
      <span className="dis-is-metin"><IsMetni x={x} /></span>
      <button type="button" className="btn2 kucuk birincil cerceve" onClick={x.tikla}>{x.dugme}</button></li>)}</ul></details>}
    {ek}
  </section>;
}

/** Dosyalarım / İşlerim listesindeki satır: dosya no (yat adı), durum rozeti, son durum cümlesi ve en sağda "Aç". */
export interface DisSatir { anahtar: string; dosyaNo: string; yat?: string | null; ust?: string | null; durum: string; renk: string; cumle?: string | null; ac?: () => void; acAd?: string; ek?: ReactNode }

/** 2. Dosyalarım (firmada İşlerim): sade liste. altDugme listenin altındaki standart ikincil düğmedir (başlık şeridinde düğme yok); bos boş listede nazik yazıdır; alt listenin altındaki ek içeriktir. */
export function DosyaListesi({ baslik = 'Dosyalarım', satirlar, bos, altDugme, alt, id }: { baslik?: string; satirlar: DisSatir[]; bos: string; altDugme?: { ad: string; tikla: () => void } | null; alt?: ReactNode; id?: string }) {
  return <section className="dis-bolum" aria-label={baslik} id={id}>
    <Bolum b={baslik} />
    {satirlar.length === 0 ? <div className="ozet dis-bos"><p>{bos}</p></div>
      : <div className="tablo dis-liste"><STablo className="kartli"><thead><tr><th>{baslik === 'İşlerim' ? 'İş' : 'Dosya'}</th><th className="sut-dar">Durum</th><th>Son Durum</th><th className="sut-dar" data-sirasiz><span className="gizli">Aç</span></th></tr></thead>
        <tbody>{satirlar.map((s) => <tr key={s.anahtar}>
          <td data-ad={baslik === 'İşlerim' ? 'İş' : 'Dosya'}><b>{dosyaEt(s.dosyaNo, s.yat)}</b>{s.ust && <div className="dis-ust">{noBolme(s.ust)}</div>}</td>
          <td data-ad="Durum" className="sut-dar"><em className={`rozet ${s.renk}`}>{s.durum}</em></td>
          <td data-ad="Son Durum">{s.cumle || '—'}{s.ek}</td>
          <td data-ad="Aç" className="sut-dar">{s.ac && <button type="button" className="btn2 kucuk birincil" onClick={s.ac}>{s.acAd ?? 'Aç'}</button>}</td></tr>)}</tbody></STablo></div>}
    {(altDugme || alt) && <div className="dugmeler dis-alt-dugmeler">{altDugme && <button type="button" className="btn2 birincil cerceve" onClick={altDugme.tikla}>{altDugme.ad}</button>}{alt}</div>}
  </section>;
}

/**
 * 3. Destek: kısa yardım (sola yaslı), tek satırda iki eşit düğme (7/24 Destek Hattı ve varsa Acil Durum Bildir) ve küçük 112 notu.
 * 112 ayrı düğme değildir; nottaki 112 telefonda tıklanabilir bağlantıdır. acil verilirse (Acil Durum Bildir düğmesi ve formu) ikinci sütundadır; form açılınca satırın tamamını kaplar.
 */
export function DestekBolumu({ yardim, acil }: { yardim: string; acil?: ReactNode }) {
  const [t, setT] = useState<string | null>(null); const NOT_112 = yerel("Acil durumlarda lütfen önce {}'yi arayınız.").split('{}');
  useEffect(() => { void destekHattiAl().then(setT); }, []);
  return <section className="dis-bolum" aria-label="Destek">
    <Bolum b="Destek" />
    <div className="ozet dis-destek"><p className="dis-yardim">{yardim}</p>
      <div className="dis-destek-dugmeler">{t ? <DestekHattiDugmesi /> : null}{acil}</div>
      {/* ÇEV-K44-Ö1 (K45): bağlantıyla bölünen cümle İngilizce ekranda kalıpla çevrilemiyordu ("… please first call 112'yi arayınız"); cümle kütüphaneden tek kalıpla alınır, 112 bağlantısı yer tutucunun yerine girer. Türkçe görünüm aynı. */}
      {acil && <p className="dis-112">{NOT_112[0]}<a href="tel:112">112</a>{NOT_112[1]}</p>}</div>
  </section>;
}

/** K28: Diğer kutusunun içindeki bileşenler gömülüdür; Sarmal kendi katlanır kutusunu çizmez (gomulu prop'u verilmese de). */
const GomuluBaglam = createContext(false);

/** 4. Diğer: seyrek gereken işler tek kapalı bölümde; her öğe ya bir sayfaya götüren düğme ya da kendi içinde açılan kutudur. Öğe yoksa bölüm hiç görünmez. */
export interface DigerOge { ad: string; git?: () => void; icerik?: ReactNode }
export function DigerBolum({ ogeler }: { ogeler: (DigerOge | null | false | undefined)[] }) {
  const l = ogeler.filter((x): x is DigerOge => Boolean(x));
  const [acik, setAcik] = useState<string | null>(null);
  if (l.length === 0) return null;
  const sayfalar = l.filter((x) => x.git); const kutular = l.filter((x) => !x.git && x.icerik);
  return <details className="katla dis-diger" id="dis-diger">
    <summary data-bolum="Diğer"><span className="kt-ad">Diğer</span><em className="rozet gri">{l.length}</em></summary>
    <Talimat b="Diğer" />
    {sayfalar.length > 0 && <div className="dis-diger-dugmeler">{sayfalar.map((x) => <button key={x.ad} type="button" className="btn2 birincil cerceve" onClick={x.git}>{x.ad}</button>)}</div>}
    {kutular.map((x) => <details key={x.ad} className="katla dis-diger-kutu" open={acik === x.ad} onToggle={(e) => { if (e.currentTarget.open) setAcik(x.ad); else if (acik === x.ad) setAcik(null); }}>
      <summary data-bolum={x.ad}><span className="kt-ad">{x.ad}</span></summary><Talimat b={x.ad} />{acik === x.ad && <GomuluBaglam.Provider value>{x.icerik}</GomuluBaglam.Provider>}</details>)}
  </details>;
}

/** Ayrıntı ekranının başı: ana ekrana dönüş ve sayfa başlığı aynı satırda (dosya no yat adıyla). */
export function DisGeri({ geri, baslik, ad = 'Ana Sayfa' }: { geri: () => void; baslik: ReactNode; ad?: string }) {
  return <div className="geri-baslik"><button type="button" className="btn2 kucuk gezinme" onClick={geri}>← {ad}</button><h1>{baslik}</h1></div>;
}

/** Dış kullanıcı ana ekranının kabı: büyük yazı ve geniş boşluk (telefon öncelikli). */
export function DisAnaKabi({ ad, children }: { ad: string; children: ReactNode }) {
  return <div className="dis-ana">
    <h1 className="selam"><span className="selam-hos">Hoş Geldiniz,</span> <span className="selam-ad">{ad}</span></h1>
    {children}
  </div>;
}

/** K27: bileşen Diğer kutusunun içinde (gomulu) ise kendi katlanır kutusu çizilmez; iç içe iki kutu açılmaz. */
export function Sarmal({ gomulu = false, baslik, ozet, children }: { gomulu?: boolean; baslik: string; ozet?: ReactNode; children: ReactNode }) {
  const baglam = useContext(GomuluBaglam);
  if (gomulu || baglam) return <>{children}</>;
  return <details className={ozet ? 'ozet' : undefined}><summary>{ozet ?? baslik}</summary><Talimat b={baslik} />{children}</details>;
}

/** K27: dosyayı izleyen taraf (sigorta, eksper, acente) için durum adından kısa son durum cümlesi; tanımsız durumda null. */
const DURUM_CUMLESI: Record<string, string> = {
  'Talebiniz Alındı': 'İhbar inceleniyor; keşif planlanacaktır.', 'Keşif Planlandı': 'Keşif planlandı.', 'Teklif Hazırlanıyor': 'Teklif hazırlanıyor; hazır olduğunda size sunulacaktır.',
  'Onay Bekleniyor': 'Teklif onay sürecindedir.', 'Planlama Başladı': 'Onarım planlanıyor.', 'Onarıma Devam Ediliyor': 'Onarım sürüyor.', 'Test ve Kontrol Aşamasında': 'Son test ve kontroller yapılıyor.',
  'Teslime Hazır': 'Yat teslime hazırdır.', 'Beklemede': 'Dosya beklemededir; gelişme olduğunda size bildirilecektir.', 'Teslim Edildi': 'Yat teslim edildi.', 'Kapandı': 'Dosya kapandı.',
};
export const durumCumlesi = (durum: string) => DURUM_CUMLESI[durum] ?? null;

import { Anket } from './Memnuniyet';
import { AydinlatmaAcik } from './AydinlatmaAcik';
import { RandevuTeyit } from './RandevuTeyit';
import { useEffect, useLayoutEffect, useState } from 'react';
import { ApiHatasi, istek, kuyrukSahibi, oturumuYenile, type Ben } from './api';
import { BelgeDogrula, PaylasimAc } from './Genel';
import { Giris } from './Giris';
import { ParolaYenile } from './Hesabim';
import { Davet, IlkAdimlar } from './IlkGiris';
import { PaylasimAl } from './PaylasimAl';
import { Panel } from './Panel';
import { OnayEkrani } from './Portal';
import { EkipKartiDogrula } from './Portallar';
import { ceviriBaslat, ceviriDurdur } from './ceviri';

const davetBelirteci = () => /^#davet=(.+)$/.exec(location.hash)?.[1] ?? null;

/** YG-1399: eğitim ortamında bütün ekranlarda kalıcı EĞİTİM işareti. */
export function EgitimSeridi() {
  const [e, setE] = useState(false);
  useEffect(() => { void fetch('/api/ortam').then((r) => r.json()).then((j) => setE(j.ortam === 'egitim')).catch(() => {}); }, []);
  if (!e) return null;
  return <div role="status" style={{ position: 'sticky', top: 0, zIndex: 50, background: '#b42318', color: '#fff', textAlign: 'center', padding: '6px 12px', fontWeight: 700, letterSpacing: '.05em' }}>EĞİTİM · Bu ortamdaki kayıtlar gerçek değildir; dışarıya ileti, bildirim veya ödeme gitmez.</div>;
}

export function Uygulama() {
  const [ben, setBen] = useState<Ben | null>(null);
  const [hazir, setHazir] = useState(false);
  useEffect(() => { kuyrukSahibi(ben?.kimlik ?? null); }, [ben?.kimlik]); // DNT-83
  // P-6 (KLC-1): çıkışta kesilen oturum sinyali, önceki kullanıcının paneli kaldırıldıktan sonra (yerleşim aşaması, giriş ekranının isteklerinden önce) yenilenir.
  useLayoutEffect(() => { if (!ben) oturumuYenile(); }, [ben]);
  const [davet, setDavet] = useState(davetBelirteci);
  const [parola, setParola] = useState(() => /^#parola=(.+)$/.exec(location.hash)?.[1] ?? null);
  // Adımlar bu oturumda başladıysa son "Hesabınız Hazır" ekranı da gösterilir.
  const [adimda, setAdimda] = useState(false);
  // CEO 31.12.2026: sunucu güncellenirken (yeniden başlatma, ağ kesintisi) oturum düşürülmez, boş ekran kalmaz: "Sunucu güncelleniyor" ekranı ve 3 sn arayla kendiliğinden yeniden deneme.
  const [baglanti, setBaglanti] = useState(false);
  const yenile = (): Promise<void> => istek<Ben>('/ben')
    .then((b) => { setBaglanti(false); setBen(b); if (b.eksik.length) setAdimda(true); })
    .catch((e) => { if (e instanceof ApiHatasi && (e.kod === 0 || e.kod >= 500)) { setBaglanti(true); return; } setBaglanti(false); if (e instanceof ApiHatasi) setBen(null); })
    .finally(() => setHazir(true));
  useEffect(() => { if (!baglanti) return; const z = setInterval(() => { void yenile(); }, 3000); return () => clearInterval(z); }, [baglanti]);
  useEffect(() => { void yenile(); }, []);
  // YG-1390: tercih dili İngilizce ise onaylı arayüz metinleri uygulanır.
  // ÇEV-2 A (K44, karar 130): İngilizce kullanıcıda panel sözlük yüklenince çizilir; cümleye giren değerleri (tarih ifadesi, eksik alan listesi) üreten yardımcılar ilk çizimde dili bilir. Sözlük alınamazsa panel Türkçe açılır.
  const [ceviriHazir, setCeviriHazir] = useState(false);
  useEffect(() => { if (ben?.dil === 'en' && !ben.eksik.length) void istek<{ en: Record<string, string> }>('/arayuz-metinleri').then((r) => ceviriBaslat(r.en)).catch(() => {}).finally(() => setCeviriHazir(true)); else ceviriDurdur(); }, [ben?.dil, ben?.eksik.length]);
  // Bağlantı, sayfa açıkken aynı sekmeye yapıştırılırsa da karşılanır.
  useEffect(() => {
    const degisti = () => { setDavet(davetBelirteci()); setParola(/^#parola=(.+)$/.exec(location.hash)?.[1] ?? null); };
    addEventListener('hashchange', degisti);
    return () => removeEventListener('hashchange', degisti);
  }, []);
  if (!hazir) return null;
  if (baglanti && !ben) return <div className="baglanti-bekle" role="status"><div className="bb-kutu"><span className="bb-donen" aria-hidden="true" /><b>Sunucu Güncelleniyor</b><span>Program birkaç saniye içinde kendiliğinden açılacak; sayfayı kapatmanıza veya yenilemenize gerek yok.</span></div></div>;
  // Giriş gerektirmeyen sayfalar (YG-611, YG-691).
  const genel = /^#(dogrula|paylasim|onay|ekip|anket|randevu|aydinlatma)=?(.*)$/.exec(location.hash);
  if (genel?.[1] === 'dogrula') return <BelgeDogrula ilkKod={genel[2] ?? ''} />;
  if (genel?.[1] === 'aydinlatma' && genel[2]) return <AydinlatmaAcik kod={decodeURIComponent(genel[2])} />; // YG-1477
  if (genel?.[1] === 'paylasim' && genel[2]) return <PaylasimAc belirtec={genel[2]} />;
  if (genel?.[1] === 'onay' && genel[2]) return <OnayEkrani belirtec={genel[2]} />;
  if (genel?.[1] === 'anket' && genel[2]) return <Anket belirtec={genel[2]} />; // YG-1470
  if (genel?.[1] === 'randevu' && genel[2]) return <RandevuTeyit belirtec={genel[2]} />; // YG-552
  if (genel?.[1] === 'ekip' && genel[2]) return <EkipKartiDogrula kod={genel[2]} />; // YG-424
  if (davet) return <Davet belirtec={davet} bitti={() => { setDavet(null); void yenile(); }} />;
  if (parola) return <ParolaYenile belirtec={parola} bitti={() => { history.replaceState(null, '', location.pathname); setParola(null); setBen(null); }} />;
  if (!ben) return <Giris girdi={yenile} />;
  if (adimda) return <IlkAdimlar ben={ben} bitti={() => { setAdimda(false); void yenile(); }} />;
  if (ben.dil === 'en' && !ben.eksik.length && !ceviriHazir) return null;
  return <><PaylasimAl ben={ben} /><Panel key={ben.kimlik} /* P-6: oturum değişince önceki kullanıcının sayfaları ve zamanlayıcıları kapanır */ ben={ben} cikti={() => setBen(null)} /></>; // YG-501: paylaş menüsünden gelen
}

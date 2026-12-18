import { SahaSorumlusu } from './SahaSorumlusu';
import { RolOnizleme } from './RolOnizleme';
import { PeriyodikIslerSayfasi } from './Toplanti';
import { Akademi, DenemeDegerlendirme, Sertifikalarim } from './Akademi';
import { CokluSimulasyon, EgitimSenaryolari } from './EgitimSenaryolari';
import { YzSenaryo } from './YzSenaryo';
import { STablo, veriSirala, type Sira } from './SiraliTablo';
import { MenuSimge } from './MenuSimge';
import { KuyrukGostergesi } from './IsEmriBag';
import { KayitCakismasi } from './KayitCakismasi';
import { TakilanAdim } from './TakilanAdim';
import { useSayfa } from './Sayfalama';
import { RolTanimi } from './RolTanimi';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { istek, type Ben } from './api';
import { DestekSayfasi } from './Destek';
import { Bildirimler, Bugun, type BugunVeri } from './Bugun';
import { AramaSonucu, Dosyalar } from './Dosya';
import { ErisimTalebi, ErisimVeRol } from './Erisim';
import { Profilim } from './Hesabim';
import { AcilDurumBolumu, Belgelerim, YatSahibiAna, YeniTalep, YetkilerimSayfasi } from './Portal';
import { DenetimArama, IhlalBildir, KvkkEkrani } from './Kvkk';
import { FirmaAna, IdariIslemler, MuhasebeAna, NobetAcil, SigortaAna, SigortaEk2, KurumsalTanim, TedarikciOdemeleri, MaliBolumler, SistemAyarlari, BilgiGuvenligiBT, HukukUyumDenetim, YonetimRaporlar, InsanKaynaklariIdari, MusteriPaydas, DosyaArsivi } from './Ticari';
import { KarneParametreleri, FirmaSicil } from './Sicil';
import { SozlesmeSureleri } from './SozlesmeSureleri';
import { SigortaHesaplari } from './SigortaHesaplari';
import { TevkifatListesi } from './Tevkifat';
import { KartelaGoruntule } from './KartelaGoruntule';
import { KendiArama } from './KendiArama';
import { TeklifPerformans } from './TeklifPerformans';
import { BeklemedeEskalasyonlari, TeklifStatuGecisleri } from './TeklifIzleme';
import { GunlukSayfasi, Kullanicilarim, KurumHesap, TedarikciAna, TesisAna } from './Portallar';
import { BrokerAna, YetkiBelgeleri } from './Broker';
import { DosyaHaritasi } from './IsGorunumu';
import { DugmeAciklamalari, IlkKullanimTuru, SayfaAciklama } from './Yonlendirme';
import { DuyuruYayimla, Mesajlar } from './Iletisim';
import { HesapKurtarma } from './Kurtarma';
import { Toplantilar } from './Toplanti';
import { VekaletSayfasi } from './Vekalet';
import { AtamaSayfasi } from './Atama';
import { GostergelerButce, TahsilatKapanis } from './TicariEkran';
import { Moduller } from './Moduller';
import { IzinTanimlari } from './IzinTanimlari';
import { DenemeSenaryolari, type DenemeVeri } from './DenemeSenaryolari';
import { damga, tarihSaat } from './bicim';
import { Hatirlatma } from './Hatirlatma';
import { ZorunluUyari } from './ZorunluUyari';

/**
 * MOD-1 (CEO 14.12.2026): konu menülerinin görünürlüğü. Her liste, o sayfadaki bölümlerin API'de erişime açık olduğu rollerin birleşimidir;
 * bir bölümün rol kuralı değişirse bu liste de güncellenir (değişiklik yayılımı). Bölümler yetkisiz rolde kendini gizler.
 */
const KONU_ROLLERI = {
  mali: ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Müdürü', 'Muhasebe ve Finans Müdür Yardımcısı', 'Muhasebe ve Finans Yöneticisi', 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Bilgi İşlem Müdürü', 'Risk ve Kalite Direktörü', 'Hukuk ve Uyum Direktörü', 'Strateji ve Kurumsal Gelişim Direktörü', 'Teknik ve Operasyon Direktörü', 'İnsan Kaynakları Müdürü', 'Sicil Sorumlusu'],
  bt: ['Bilgi İşlem Müdürü', 'Bilgi İşlem Müdür Yardımcısı', 'Bilgi İşlem Destek Sorumlusu', 'Sistem Yöneticisi', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'CEO', 'Genel Müdür Yardımcısı', 'Hukuk ve Uyum Direktörü', 'Muhasebe ve Finans Müdürü', 'İç Denetim Müdürü', 'İç Denetçi', 'Strateji ve Kurumsal Gelişim Direktörü', 'Risk ve Kalite Direktörü'],
  hukuk: ['Hukuk ve Uyum Direktörü', 'Hukuk ve Uyum Uzmanı', 'İç Denetim Müdürü', 'İç Denetçi', 'CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Risk ve Kalite Direktörü', 'Strateji ve Kurumsal Gelişim Direktörü', 'Teknik ve Operasyon Direktörü', 'Müşteri ve Paydaş İlişkileri Müdürü', 'Operasyon Müdürü', 'Teknik Müdür', 'Firma Yönetimi Müdürü', 'Tedarik Yönetimi Müdürü', 'İdari İşler Müdürü'],
  ik: ['İnsan Kaynakları Müdürü', 'İnsan Kaynakları Sorumlusu', 'İSG Sorumlusu', 'Ticari İşler Direktörü', 'CEO', 'Genel Müdür Yardımcısı', 'İdari İşler Müdürü', 'İdari İşler Sorumlusu',
    'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Risk ve Kalite Direktörü', 'Hukuk ve Uyum Direktörü', 'Strateji ve Kurumsal Gelişim Direktörü', 'Teknik ve Operasyon Direktörü'], // ROL-1: ikiz görev atamalarını direktörler de görür
  paydas: ['Müşteri ve Paydaş İlişkileri Müdürü', 'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı', 'Firma Yönetimi Müdürü', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Genel Müdür Yardımcısı', 'CEO', 'Strateji ve Kurumsal Gelişim Direktörü', 'Hukuk ve Uyum Direktörü', 'Operasyon Müdürü', 'Dosya Sorumlusu', 'Operasyon Yöneticisi', 'Operasyon Müdür Yardımcısı'],
} as const;
type Sayfa = 'ceodiger' | 'ayarlar' | 'bt' | 'hukuk' | 'yonetim' | 'ik' | 'paydas' | 'saha' | 'acil' | 'egitim' | 'simulasyon' | 'periyodik' | 'moduller' | 'atama' | 'ticgosterge' | 'tickapanis' | 'belgelerim' | 'yenitalep' | 'yetkilerim' | 'teklifgecis' | 'eskalasyon' | 'teklifperf' | 'kartela' | 'sozsure' | 'kvkk' | 'yetkibelge' | 'kullanicilarim' | 'gunluk' | 'karnepar' | 'firmaisemri' | 'ek2' | 'tedodeme' | 'tedsiparis' | 'tedteklif' | 'kurum' | 'ana' | 'bildirim' | 'roller' | 'iz' | 'profil' | 'mesaj' | 'idari' | 'yardim' | 'erisim' | 'erisimrol' | 'kurtarma' | 'vekalet' | 'duyuru' | 'toplanti' | 'dosya' | 'ara' | 'nobet' | 'sicil' | 'deneme';
interface Rol { kimlik: string; rol_adi: string; rol_sahibi_birim: string; kademe: string; ayricalikli_rol: boolean; is_amaci: string | null; sahip_rol: string | null; gozden_gecirme_ay: number | null }
interface Iz { kimlik: string; olay_zamani: string; eylem: string; sonuc: string; gerekce: string | null; aktor: string | null }

const tarih = (s: string) => damga(s); // CEO 16.12.2026: saniyeli ve ayraçlı

/** YG-1638: telefonda her satır kart olur, her bilginin başında sütun adı yazar. */
/** CEO 11.12.2026: kısa içerikli sütun (zaman, tarih, sonuç, durum, tutar, no) içeriği kadar dar, açıklama sütunu kalan alanı alır. */
const sutunSinifi = (b: string) => (/^(Zaman|Tarih|Sonuç|Durum|Tutar|No|Numara|Sıra|Kod|Oran|Adet|Süre)$|Tarihi$|Zamanı$| No$/u.test(b) ? 'sut-dar' : /Açıklama|Ayrıntı|Not|Gerekçe|Konu|Özet/u.test(b) ? 'sut-genis' : undefined);
function Tablo<T>({ yol, baslik, satir }: { yol: string; baslik: string[]; satir: (x: T) => (string | null)[] }) {
  const [d, setD] = useState<T[] | null>(null);
  const [h, setH] = useState('');
  useEffect(() => { istek<T[]>(yol).then(setD).catch((e) => setH(e.message)); }, [yol]);
  const [sira, setSira] = useState<Sira>(null); // CEO 11.12.2026: sıralama tüm veride, sonra sayfalama
  const { parca, gezgin } = useSayfa(veriSirala(d ?? [], sira, (x, i) => String(satir(x)[i] ?? ''))); // YG-1367
  if (h) return <div className="hata" role="alert">{h}</div>;
  if (!d) return null;
  return (
    <div className="tablo"><STablo className="kartli" sira={sira} onSirala={setSira}>
      <thead><tr>{baslik.map((b) => <th key={b} className={sutunSinifi(b)}>{b}</th>)}</tr></thead>
      <tbody>{parca.map((x, i) => <tr key={i}>{satir(x).map((c, j) => <td key={j} data-ad={baslik[j]} className={sutunSinifi(baslik[j] ?? '')}>{c ?? '—'}</td>)}</tr>)}</tbody>
    </STablo>{gezgin}</div>
  );
}


// Menüde yalnız yetkili sayfalar görünür; asıl denetim sunucudadır (YG-988, YG-1113).
export function Panel({ ben, cikti }: { ben: Ben; cikti: () => void }) {
  const [sayfa, setSayfa] = useState<Sayfa>('ana'); const [ihlal, setIhlal] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'auto' }); }, [sayfa]); // CEO 14.12.2026: başka modüle geçince sayfa en üstten açılır
  const [veri, setVeri] = useState<BugunVeri | null>(null);
  const [hata, setHata] = useState('');
  const [araQ, setAraQ] = useState(''); const [acikDosya, setAcikDosya] = useState<string | null>(null);
  const lgm = ben.grup === 'LGM İç Rolü';
  const rolde = (l: readonly string[]) => ben.roller.some((r) => l.includes(r.rol_adi)); // MOD-1
  const yenile = useCallback(() => istek<BugunVeri>('/bugun').then((v) => { setVeri(v); setHata(''); }).catch((e) => setHata(e.message)), []);
  useEffect(() => { void yenile(); }, [yenile, sayfa]);
  const git = (s: Sayfa) => setSayfa(s);
  // CEO 15.12.2026: her sayfada bir önceki ekrana dönen "Geri" düğmesi; sayfa geçmişi yığında tutulur (ana sayfada düğme yok).
  const gecmis = useRef<Sayfa[]>([]); const onceki = useRef<Sayfa>(sayfa); const geriDonus = useRef(false);
  useEffect(() => { if (geriDonus.current) geriDonus.current = false; else if (onceki.current !== sayfa) { gecmis.current.push(onceki.current); if (gecmis.current.length > 30) gecmis.current.shift(); } onceki.current = sayfa; }, [sayfa]);
  const geri = () => { const s = gecmis.current.pop() ?? 'ana'; geriDonus.current = true; setSayfa(s); };
  // YG-1566, YG-1565: yat sahibi ve Yat Yetkilisi alt menüsü.
  const ysahip = ben.grup.startsWith('Bireysel') || ben.grup === 'Kurumsal Müşteri'; const [yyetkili, setYyetkili] = useState(false);
  useEffect(() => { if (ysahip) void istek<{ yetkili: unknown }>('/portal/ana').then((r) => setYyetkili(Boolean(r.yetkili))).catch(() => {}); }, [ysahip]);
  useEffect(() => { const f = (e: Event) => { setAraQ((e as CustomEvent<string>).detail); setSayfa('ara'); }; window.addEventListener('dosya-git', f); return () => window.removeEventListener('dosya-git', f); }, []); // YG-735
  // DGR-2 (CEO 16.12.2026): deneme senaryoları yalnız deneme ortamında; uç nokta üretimde 404 döner, menü öğesi o zaman görünmez.
  const [deneme, setDeneme] = useState<DenemeVeri | null>(null);
  useEffect(() => { void istek<DenemeVeri>('/deneme/senaryolar').then(setDeneme).catch(() => setDeneme(null)); }, []);
  useEffect(() => { const f = (e: Event) => setSayfa((e as CustomEvent<Sayfa>).detail); window.addEventListener('sayfa-git', f); return () => window.removeEventListener('sayfa-git', f); }, []); // YG-1628
  const menu: { s: Sayfa; ad: string; ik: string; izin?: string }[] = [
    { s: 'ana', ad: lgm ? 'Bugün' : 'Ana Sayfa', ik: '☀' },
    ...(ben.roller.some((r) => r.rol_adi === 'CEO' && (!r.atama_turu || r.atama_turu === 'Asıl' || r.atama_turu === 'Olağan')) ? [{ s: 'ceodiger' as Sayfa, ad: 'Diğer İşlerim', ik: '☰' }] : []), // CEO 18.12.2026: Bugün'den kalkan bölümler
    ...(ben.roller.some((r) => r.rol_adi === 'Saha Sorumlusu') ? [{ s: 'saha' as Sayfa, ad: 'Saha', ik: '⚓' }] : []), // YG-1609 (A23)
    ...(lgm ? [{ s: 'dosya' as Sayfa, ad: 'Dosyalar', ik: '▣' }, { s: 'nobet' as Sayfa, ad: 'Nöbet', ik: '✚' }, { s: 'acil' as Sayfa, ad: 'Acil', ik: '!' }] : []), // CEO 11.12.2026: Nöbet ve Acil ayrı
    ...(veri?.vekaletler.some((v) => ['Operasyon Müdürü', 'Teknik Müdür'].includes(v.rol)) ? [{ s: 'atama' as Sayfa, ad: 'Atama', ik: '⇢' }] : []), // YG-1583, YG-1587: yalnız vekâlette
    ...(rolde(KONU_ROLLERI.mali) ? [{ s: 'ticgosterge' as Sayfa, ad: 'Göstergeler ve Bütçe', ik: '▤' }] : []), // YG-1613, MOD-1
    ...(ben.roller.some((r) => ['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO'].includes(r.rol_adi)) ? [{ s: 'tickapanis' as Sayfa, ad: 'Tahsilat ve Kapanış', ik: '₺' }] : []), // YG-1613
    ...(lgm ? [{ s: 'ayarlar' as Sayfa, ad: 'Sistem Ayarları ve Parametreler', ik: '⚙' }] : []), // MOD-1: kataloglar ve sözlükler herkese açık
    ...(rolde(KONU_ROLLERI.bt) ? [{ s: 'bt' as Sayfa, ad: 'Bilgi Güvenliği ve BT', ik: '⚿' }] : []),
    ...(rolde(KONU_ROLLERI.hukuk) ? [{ s: 'hukuk' as Sayfa, ad: 'Hukuk, Uyum ve Denetim', ik: '§' }] : []),
    ...(lgm ? [{ s: 'yonetim' as Sayfa, ad: 'Yönetim ve Raporlar', ik: '▥' }] : []), // MOD-1: haritalar, veri kalitesi ve sahiplik herkese açık
    ...(rolde(KONU_ROLLERI.ik) ? [{ s: 'ik' as Sayfa, ad: 'İnsan Kaynakları ve İdari İşler', ik: '☺' }] : []),
    ...(rolde(KONU_ROLLERI.paydas) ? [{ s: 'paydas' as Sayfa, ad: 'Müşteri ve Paydaş', ik: '◎' }] : []),
    { s: 'sicil', ad: 'Firma Sicili', ik: '▦', izin: 'firma.kayit' },
    { s: 'roller', ad: 'Rol Kataloğu', ik: '▤', izin: 'rol_katalogu.goruntule' },
    { s: 'iz', ad: 'İşlem İzi', ik: '☰', izin: 'denetim_izi.goruntule' },
    { s: 'erisimrol', ad: 'Erişim ve Rol', ik: '⚿', izin: 'erisim.uygula' },
    { s: 'kurtarma', ad: 'Hesap Kurtarma', ik: '⚿', izin: 'hesap_kurtarma.ac' },
    ...(lgm ? [{ s: 'erisim' as Sayfa, ad: 'Erişim Talebi', ik: '＋' }, { s: 'vekalet' as Sayfa, ad: 'Vekâlet', ik: '⇄' }, { s: 'duyuru' as Sayfa, ad: 'Duyuru Yayımla', ik: '📣' }, { s: 'toplanti' as Sayfa, ad: 'Toplantılar', ik: '▦' }, { s: 'periyodik' as Sayfa, ad: 'Periyodik İşler', ik: '↻' }, { s: 'egitim' as Sayfa, ad: 'Eğitim ve Akademi', ik: '🎓' }, { s: 'simulasyon' as Sayfa, ad: 'Simülasyon', ik: '▶' }] : []),
    ...(ben.roller.some((r) => ['Hukuk ve Uyum Direktörü', 'Hukuk ve Uyum Uzmanı', 'Bilgi İşlem Müdürü', 'Bilgi İşlem Destek Sorumlusu', 'Sistem Yöneticisi', 'Genel Müdür Yardımcısı', 'CEO', 'Muhasebe ve Finans Müdürü', 'Ticari İşler Direktörü', 'Operasyon Müdürü', 'Teknik Müdür', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü'].includes(r.rol_adi)) ? [{ s: 'kvkk' as Sayfa, ad: 'KVKK ve Uyum', ik: '⚖' }] : []),
    ...(ben.roller.some((r) => r.rol_adi === 'Müşteri ve Paydaş İlişkileri Müdürü') ? [{ s: 'ek2' as Sayfa, ad: 'Sigortacı Yetkilileri ve Onay Adresleri', ik: '✉' }] : []),
    ...(ben.roller.some((r) => ['Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', 'Muhasebe ve Finans Yöneticisi', 'Muhasebe ve Finans Müdürü'].includes(r.rol_adi)) ? [{ s: 'tedodeme' as Sayfa, ad: 'Çözüm Ortağı ve Tedarikçi Ödemeleri', ik: '₺' }] : []),
    ...(ben.roller.some((r) => ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Müdürü', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü'].includes(r.rol_adi)) ? [{ s: 'teklifperf' as Sayfa, ad: 'Teklif Performansı', ik: '▤' }, { s: 'teklifgecis' as Sayfa, ad: 'Teklif Statü Geçişleri', ik: '▤' }] : []),
    ...(ben.roller.some((r) => ['CEO', 'Genel Müdür Yardımcısı', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü'].includes(r.rol_adi)) ? [{ s: 'eskalasyon' as Sayfa, ad: 'Beklemede Eskalasyonları', ik: '▤' }] : []),
    ...(ben.roller.some((r) => ['Müşteri ve Paydaş İlişkileri Müdürü', 'Ticari İşler Direktörü'].includes(r.rol_adi)) ? [{ s: 'sozsure' as Sayfa, ad: 'Sözleşme Şartları', ik: '⏱' }] : []),
    ...(ben.roller.some((r) => r.rol_adi === 'Teknik ve Operasyon Direktörü') ? [{ s: 'karnepar' as Sayfa, ad: 'Karne Parametreleri', ik: '⚙' }] : []),
    ...(ben.grup === 'İş Birliği Firması' ? [{ s: 'firmaisemri' as Sayfa, ad: 'İş Emirleri', ik: '▣' }, { s: 'gunluk' as Sayfa, ad: 'Günlük Kayıt', ik: '✎' }, { s: 'kartela' as Sayfa, ad: 'Fiyat Kartelası', ik: '▤' }] : []),
    ...(ben.grup === 'Tedarikçi' ? [{ s: 'tedsiparis' as Sayfa, ad: 'Siparişler', ik: '▣' }, { s: 'tedteklif' as Sayfa, ad: 'Teklifler', ik: '▤' }] : []),
    ...(ysahip ? [{ s: 'belgelerim' as Sayfa, ad: 'Belgelerim', ik: '▤' }, { s: 'yenitalep' as Sayfa, ad: 'Yeni Talep', ik: '＋' }] : []),
    { s: 'bildirim', ad: 'Bildirimler', ik: '🔔' },
    ...(deneme ? [{ s: 'deneme' as Sayfa, ad: 'Deneme Senaryoları', ik: '✓' }] : []), // DGR-2
    ...(ysahip && yyetkili ? [{ s: 'yetkilerim' as Sayfa, ad: 'Yetkilerim', ik: '✓' }] : []), // yat sahibinde Profil üst çubukta
    ...(ben.grup.startsWith('Broker') ? [{ s: 'yetkibelge' as Sayfa, ad: 'Yetki Belgeleri', ik: '▤' }] : []),
    ...(ben.grup === 'Kurumsal Müşteri' ? [{ s: 'kullanicilarim' as Sayfa, ad: 'Kullanıcılarım', ik: '▦' }] : []),
    ...(ben.grup === 'İş Birliği Firması' ? [{ s: 'kurum' as Sayfa, ad: 'Firma', ik: '▦' }] : ben.grup === 'Tedarikçi' || ben.grup.startsWith('Tesis') ? [{ s: 'kurum' as Sayfa, ad: 'Hesap', ik: '▦' }] : []),
  ];
  const b = veri?.okunmamisBildirim ?? 0;
  const icerik: Record<Sayfa, ReactNode> = {
    ceodiger: <Bugun ben={ben} veri={veri} hata={hata} yenile={yenile} diger />,
    ana: ben.grup.startsWith('Bireysel') || ben.grup === 'Kurumsal Müşteri' ? <YatSahibiAna ben={ben} /> : ben.grup === 'İş Birliği Firması' ? <><FirmaAna ben={ben} /><AcilDurumBolumu /></> : ben.grup.startsWith('Broker') ? <><BrokerAna /><SigortaAna ben={ben} /><AcilDurumBolumu /></> : ben.grup.startsWith('Sigorta') ? <><SigortaAna ben={ben} /><DosyaHaritasi /></> : ben.grup.startsWith('Tesis Yetkilisi') ? <><TesisAna ben={ben} /><AcilDurumBolumu /></> : ben.grup === 'Tedarikçi' ? <TedarikciAna ben={ben} /> : ben.roller.some((r) => r.rol_adi === 'Muhasebe Hizmeti') ? <><MuhasebeAna /><Bugun ben={ben} veri={veri} hata={hata} yenile={yenile} /></> : <Bugun ben={ben} veri={veri} hata={hata} yenile={yenile} />,
    bildirim: <Bildirimler yenile={yenile} />,
    deneme: deneme ? <DenemeSenaryolari veri={deneme} /> : null, // DGR-2
    belgelerim: <Belgelerim />,
    yenitalep: <YeniTalep bitti={() => git('ana')} />,
    yetkilerim: <YetkilerimSayfasi ben={ben} />,
    profil: <Profilim />,
    erisim: <ErisimTalebi />,
    erisimrol: <ErisimVeRol />,
    kurtarma: <HesapKurtarma />,
    vekalet: <VekaletSayfasi />,
    atama: <AtamaSayfasi />,
    saha: <SahaSorumlusu />,
    moduller: <Moduller />, // YG-1349
    ticgosterge: <><h1>Göstergeler ve Bütçe</h1><GostergelerButce /><MaliBolumler /></>,
    ayarlar: <SistemAyarlari />, bt: <BilgiGuvenligiBT />, hukuk: <HukukUyumDenetim />, yonetim: <YonetimRaporlar />, ik: <InsanKaynaklariIdari />, paydas: <MusteriPaydas />, // MOD-1
    tickapanis: <TahsilatKapanis />,
    mesaj: <Mesajlar lgm={lgm} yenile={() => void yenile()} />,
    duyuru: <DuyuruYayimla />,
    toplanti: <Toplantilar />,
    periyodik: <PeriyodikIslerSayfasi />, // CEO 11.12.2026
    egitim: <><h1>Eğitim ve Akademi</h1><Akademi /><Sertifikalarim /><DenemeDegerlendirme /></>,
    simulasyon: <><h1>Simülasyon</h1><EgitimSenaryolari /><CokluSimulasyon /><YzSenaryo /></>,
    dosya: <><Dosyalar ben={ben} acikDosya={acikDosya} acildi={() => setAcikDosya(null)} /><DosyaArsivi /></>,
    ara: lgm ? <AramaSonucu q={araQ} ac={(id) => { setAcikDosya(id); git('dosya'); }} /> : <KendiArama ben={ben} q={araQ} />,
    idari: <IdariIslemler ben={ben} />,
    kvkk: <KvkkEkrani />,
    ek2: <><SigortaEk2 /><SigortaHesaplari /><KurumsalTanim /></>, // SEK-1: sigortacı bölümleri bir arada, kurumsal müşteri tanımı sonda
    firmaisemri: <FirmaAna ben={ben} bolum="isemri" />,
    karnepar: <KarneParametreleri />,
    sozsure: <SozlesmeSureleri />,
    kartela: <KartelaGoruntule />,
    teklifperf: <TeklifPerformans />,
    teklifgecis: <TeklifStatuGecisleri />,
    eskalasyon: <BeklemedeEskalasyonlari />,
    gunluk: <GunlukSayfasi />,
    kullanicilarim: <Kullanicilarim />,
    yetkibelge: <YetkiBelgeleri />,
    tedodeme: <><TedarikciOdemeleri /><TevkifatListesi /></>,
    tedsiparis: <TedarikciAna ben={ben} bolum="siparis" />,
    tedteklif: <TedarikciAna ben={ben} bolum="teklif" />,
    kurum: <KurumHesap baslik={ben.grup === 'İş Birliği Firması' ? 'Firma' : 'Hesap'} />,
    sicil: <FirmaSicil ben={ben} />,
    nobet: <NobetAcil kisim="nobet" cizelge={ben.izinler.includes('nobet.hazirla')} izinli={ben.izinler.includes('ihbar.kaydet')} dosyaAc={(id) => { setAcikDosya(id); git('dosya'); }} />,
    acil: <NobetAcil kisim="acil" cizelge={false} izinli={ben.izinler.includes('ihbar.kaydet')} dosyaAc={(id) => { setAcikDosya(id); git('dosya'); }} />,
    yardim: <DestekSayfasi lgm={lgm} />, // YG-1409–1412, YG-1504
    roller: <><h1>Rol Kataloğu</h1><Tablo<Rol> yol="/yetki/roller" baslik={['Rol', 'Birim', 'Kademe', 'Ayrıcalıklı', 'İş Amacı', 'Sahip Rol', 'Gözden Geçirme']} satir={(r) => [r.rol_adi, r.rol_sahibi_birim, r.kademe, r.ayricalikli_rol ? 'Evet' : 'Hayır', r.is_amaci ?? '—', r.sahip_rol ?? '—', r.gozden_gecirme_ay ? `${r.gozden_gecirme_ay} ay` : '—']} /><IzinTanimlari />{ben.izinler.includes('rol_katalogu.duzenle') && <RolTanimi />}</>,
    iz: <><DenetimArama /><h1>İşlem İzi</h1><p className="not">Son 100 kayıt. Bu görüntüleme de kayda geçmiştir.</p><Tablo<Iz> yol="/denetim/izler" baslik={['Zaman', 'Kullanıcı', 'İşlem', 'Sonuç', 'Açıklama']} satir={(r) => [tarih(r.olay_zamani), r.aktor, r.eylem, r.sonuc, r.gerekce]} /></>,
  };
  return (
    <div className="kabuk">
      <header className="ust-satir">
        <img src="/lgm_yatay_tr.png" alt="LİMİT GLOBAL MARINE" />
        <div className="ust-sag">
          <RolOnizleme />{/* RL-1: yalnız deneme ortamında */}
          <Hatirlatma />{/* CEO 16.12.2026: süresi yaklaşan iş ve toplantı ekran ortasında hatırlatılır */}
          <ZorunluUyari />{/* CEO 16.12.2026: zorunlu alan boşken kapalı düğmeye basılınca uyarı */}
          <button className="hap" onClick={() => git('yardim')}>{lgm ? 'Yardım | BT Destek' : 'Yardım | LGM Merkez'}</button>
          <button className="cikis" onClick={() => void istek('/kimlik/cikis', {}).finally(() => { window.ReactNativeWebView?.postMessage(JSON.stringify({ tur: 'cikis' })); cikti(); })}>Çıkış</button>
        </div>
      </header>
      <div className="ara-satir">
        <input aria-label="Ara" placeholder={lgm ? 'Ara: Dosya No, Hasar Dosya No, Yat, Firma, Kişi' : 'Ara: Dosya No, Yat Adı'} onKeyDown={(e) => { const q = e.currentTarget.value.trim(); if (e.key === 'Enter' && q.length >= 2) { setAraQ(q); git('ara'); } }} />
        <div className="ara-bag">
          <button className="ust-bag" onClick={() => git('mesaj')}><span className="ub-simge" aria-hidden="true">✉</span> Mesajlar <em className={(veri?.okunmamisMesaj ?? 0) > 0 ? 'sayi dolu' : 'sayi'}>{veri?.okunmamisMesaj ?? 0}</em></button>
          {lgm && <button className="ust-bag" onClick={() => git('idari')}>İdari İşlemlerim</button>}
          <KuyrukGostergesi />
          <button className="ust-bag ub-uyari" onClick={() => setIhlal(!ihlal)}><span className="ub-simge" aria-hidden="true">⚠</span> Veri İhlali Bildir</button>
          <button className="ust-bag" onClick={() => git('profil')}><span className="ub-simge" aria-hidden="true">☺</span> Profil</button>
        </div>
      </div>
      {veri?.olaganustu && <div className="ood" role="alert">⚠ Olağanüstü Olay Dönemi · Başlangıç: {tarihSaat(veri.olaganustu)} · Süreler Askıdadır</div>}
      <div className="govde">
        <nav className="yan-menu">
          {menu.filter((m) => !m.izin || ben.izinler.includes(m.izin)).sort((x, z) => (x.s === 'ana' ? -1 : z.s === 'ana' ? 1 : x.ad.localeCompare(z.ad, 'tr'))).map((m) => ( /* CEO 11.12.2026: Bugün başta ve ayrı renkte, diğerleri harf sırasıyla */
            <button key={m.s} className={`${sayfa === m.s ? 'secili' : ''}${m.s === 'ana' ? ' ana-oge' : ''}`} onClick={() => git(m.s)}>
              <i aria-hidden="true" className="ms-kutu"><MenuSimge sayfa={m.s} /></i><span>{m.ad}</span>{m.s === 'bildirim' && b > 0 && <em className="sayi" aria-label={`${b} okunmamış`}>{b}</em>}
            </button>
          ))}
        </nav>
        <main>
          {sayfa !== 'ana' && <div className="geri-satir"><button type="button" className="btn2 kucuk geri-dugme" onClick={geri}>Geri</button></div>}
          {(() => { const isg = ben.roller.some((r) => r.rol_adi === 'İSG Sorumlusu'); const asil = ben.roller.filter((r) => r.rol_adi !== 'İSG Sorumlusu').map((r) => r.rol_adi); return isg && asil.length > 0 && <div className="not" role="note">İkiz Görev · İSG Sorumlusu · Asıl Rolünüz: <b>{[...new Set(asil)].join(', ')}</b></div>; })() /* YG-1670 */}
          {/* CEO 14.12.2026: Veri İhlali Bildir sayfa içine değil, arkası karartılmış ayrı pencerede açılır (Esc veya dışarı tıklama kapatır). */}
          {ihlal && <div className="perde" role="dialog" aria-modal="true" aria-label="Veri İhlali Bildir" onClick={(e) => { if (e.target === e.currentTarget) setIhlal(false); }} onKeyDown={(e) => { if (e.key === 'Escape') setIhlal(false); }}><div className="perde-kutu"><IhlalBildir kapat={() => setIhlal(false)} /></div></div>}{lgm && <IlkKullanimTuru />}<KayitCakismasi /><TakilanAdim /><DugmeAciklamalari /><SayfaAciklama key={sayfa} sayfa={sayfa} />{icerik[sayfa]}
          <footer><span className="ayrac" aria-hidden="true" /><img src="/yatonet.png" alt="YATONET 360" /></footer>
        </main>
      </div>
    </div>
  );
}

import { AnlikMesaj } from './AnlikMesaj';
import { IsBildirimKartlari, IsGittiIletisi } from './IsGonderim';
import { KULLANICI_USLUBU, uslupBelirle } from './Eksik';
import { DIS_USLUP } from './DurumSatiri';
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
import { cikisIstegi, istek, oturumuKes, type Ben } from './api';
import { ayrintiGeri } from './geriYakala';
import { DestekSayfasi } from './Destek';
import { Bildirimler, Bugun, type BugunVeri } from './Bugun';
import { AramaSonucu, Dosyalar } from './Dosya';
import { ErisimTalebi, ErisimVeRol } from './Erisim';
import { Profilim } from './Hesabim';
import { SigortaKullaniciKapatma } from './SigortaIhbar';
import { Belgelerim, YatSahibiAna, YeniTalep, YetkilerimSayfasi } from './Portal';
import { DenetimArama, IhlalBildir, KvkkEkrani } from './Kvkk';
import { FirmaAna, IdariIslemler, MuhasebeAna, NobetAcil, SigortaAna, SigortaEk2, KurumsalTanim, TedarikciOdemeleri, MaliBolumler, SistemAyarlari, BilgiGuvenligiBT, HukukUyumDenetim, YonetimRaporlar, InsanKaynaklariIdari, MusteriPaydas, DosyaArsivi } from './Ticari';
import { KarneParametreleri, FirmaSicil } from './Sicil';
import { SozlesmeSureleri } from './SozlesmeSureleri';
import { SigortaHesaplari, SigortaSirketiListesi } from './SigortaHesaplari';
import { TevkifatListesi } from './Tevkifat';
import { KartelaGoruntule } from './KartelaGoruntule';
import { KendiArama } from './KendiArama';
import { TeklifSayfasi } from './TeklifPerformans';
import { BeklemedeEskalasyonlari } from './TeklifIzleme';
import { GunlukSayfasi, Kullanicilarim, KurumHesap, TedarikciAna, TesisAna } from './Portallar';
import { BrokerAna, YetkiBelgeleri } from './Broker';
import { IsListeleri } from './IsGorunumu';
import { DugmeAciklamalari, IlkKullanimTuru, SayfaAciklama } from './Yonlendirme';
import { DuyuruYayimla, Mesajlar } from './Iletisim';
import { HesapKurtarma } from './Kurtarma';
import { Toplantilar } from './Toplanti';
import { VekaletSayfasi } from './Vekalet';
import { AtamaSayfasi } from './Atama';
import { TahsilatKapanis } from './TicariEkran';
import { Moduller } from './Moduller';
import { IzinTanimlari } from './IzinTanimlari';
import { DenemeSenaryolari, type DenemeVeri } from './DenemeSenaryolari';
import { damga, tarihSaat } from './bicim';
import { Hatirlatma } from './Hatirlatma';
import { ZorunluUyari } from './ZorunluUyari';
import { IslemKatalogu } from './IslemKatalogu';
import { FormKatalogu } from './FormKatalogu';
import { VeriSozlugu } from './VeriUyum';
import { DurumSozlugu } from './DurumSozlugu';
import { lgmMenusu, mfEkraniVar, vekaletRolAdlari, type MenuOgesi } from './menuKurgusu';
import { MF_SAYFALARI, MF_SEKMELERI, MF_TASINAN, MuhasebeFinansEkrani, mfHedefSayfa, mfKartlari, type MfSekme } from './MuhasebeFinans';
import { konumaGit, konumYonlendiriciKur } from './DosyaBag';
import { Talimat } from './BolumAciklama';
import { KapaliBolum, KonuKatla, MF_UZMANI, OturumBaglami } from './SiradakiAdim';
import { Bos } from './Bos';

// MOD-1, EKS-1 (CEO 19.12.2026): LGM iç rollerinin menü ve sayfa erişim kuralları menuKurgusu.ts dosyasındadır (KONU_ROLLERI dahil).
type Sayfa = 'dosyalarim' | 'ceodiger' | 'ayarlar' | 'bt' | 'hukuk' | 'yonetim' | 'ik' | 'paydas' | 'saha' | 'acil' | 'egitim' | 'simulasyon' | 'periyodik' | 'moduller' | 'atama' | 'ticgosterge' | 'tickapanis' | 'belgelerim' | 'yenitalep' | 'yetkilerim' | 'teklifgecis' | 'eskalasyon' | 'teklifperf' | 'kartela' | 'sozsure' | 'kvkk' | 'yetkibelge' | 'kullanicilarim' | 'gunluk' | 'karnepar' | 'firmaisemri' | 'ek2' | 'tedodeme' | 'tedsiparis' | 'tedteklif' | 'kurum' | 'ana' | 'bildirim' | 'roller' | 'iz' | 'profil' | 'mesaj' | 'idari' | 'yardim' | 'erisim' | 'erisimrol' | 'kurtarma' | 'vekalet' | 'duyuru' | 'toplanti' | 'dosya' | 'ara' | 'nobet' | 'sicil' | 'deneme' | 'kataloglar' | 'mfteklif' | 'mfodeme' | 'mftahsilat';
interface Rol { kimlik: string; rol_adi: string; rol_sahibi_birim: string; kademe: string; ayricalikli_rol: boolean; is_amaci: string | null; sahip_rol: string | null; gozden_gecirme_ay: number | null }
interface Iz { kimlik: string; olay_zamani: string; eylem: string; sonuc: string; gerekce: string | null; aktor: string | null }

const tarih = (s: string) => damga(s); // CEO 16.12.2026: saniyeli ve ayraçlı

/** YG-1638: telefonda her satır kart olur, her bilginin başında sütun adı yazar. */
/** CEO 11.12.2026: kısa içerikli sütun (zaman, tarih, sonuç, durum, tutar, no) içeriği kadar dar, açıklama sütunu kalan alanı alır. */
const sutunSinifi = (b: string) => (/^(Zaman|Tarih|Sonuç|Durum|Tutar|No|Numara|Sıra|Kod|Oran|Adet|Süre)$|Tarihi$|Zamanı$| No$/u.test(b) ? 'sut-dar' : /Açıklama|Ayrıntı|Not|Gerekçe|Konu|Özet/u.test(b) ? 'sut-genis' : undefined);
function Tablo<T>({ yol, baslik, satir, arama }: { yol: string; baslik: string[]; satir: (x: T) => (string | null)[]; arama?: string }) {
  const [d, setD] = useState<T[] | null>(null);
  const [h, setH] = useState(''); const [q, setQ] = useState(''); // EKSD-41 (CEO 22.12.2026): arama verilirse tablonun üstünde arama kutusu
  const qn = q.trim().toLocaleLowerCase('tr'); const suzulen = qn ? (d ?? []).filter((x) => satir(x).join(' ').toLocaleLowerCase('tr').includes(qn)) : (d ?? []);
  useEffect(() => { istek<T[]>(yol).then(setD).catch((e) => setH(e.message)); }, [yol]);
  const [sira, setSira] = useState<Sira>(null); // CEO 11.12.2026: sıralama tüm veride, sonra sayfalama
  const { parca, gezgin } = useSayfa(veriSirala(suzulen, sira, (x, i) => String(satir(x)[i] ?? ''))); // YG-1367
  if (h) return <div className="hata" role="alert">{h}</div>;
  if (!d) return null;
  return (<>
    {arama && <><label htmlFor="tb-ara">{arama}</label><input id="tb-ara" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></>}
    {arama && qn && suzulen.length === 0 ? <Bos m="Aramanıza uyan kayıt bulunmamaktadır." adim="Aramayı farklı bir sözcükle yeniden deneyiniz." /> : <div className="tablo"><STablo className="kartli" sira={sira} onSirala={setSira}>
      <thead><tr>{baslik.map((b) => <th key={b} className={sutunSinifi(b)}>{b}</th>)}</tr></thead>
      <tbody>{parca.map((x, i) => <tr key={i}>{satir(x).map((c, j) => <td key={j} data-ad={baslik[j]} className={sutunSinifi(baslik[j] ?? '')}>{c ?? '—'}</td>)}</tr>)}</tbody>
    </STablo>{gezgin}</div>}
  </>);
}


/** EKS-1 (CEO 19.12.2026): sol menüde olmayan, erişiminiz olan sayfalar İdari Talebim'de tek kutuda; hiçbir sayfa kaybolmaz. EKS-10: kutu kapalı başlar, talep seçimi öndedir. */
function DigerSayfalarim({ l, git }: { l: MenuOgesi[]; git: (s: string) => void }) {
  if (l.length === 0) return null;
  return <details className="ozet diger-sayfalar-kutu"><summary><span className="oz-bas">Görev Alanı Sayfaları</span><span className="oz-ek">{l.length} Sayfa</span></summary><Talimat b="Görev Alanı Sayfaları" />{/* Kurumsal Hizmetler sayfa başlığıyla ad tekrarı olmasın (CEO 01.01.2027) */}
    <div className="diger-sayfalar">{l.map((m) => <button key={m.s} type="button" className="ds-oge" onClick={() => git(m.s)}><i aria-hidden="true" className="ms-kutu"><MenuSimge sayfa={m.s} /></i><span className="my-uzun">{m.ad}</span><span className="my-kisa" aria-hidden="true">{menuKisaAd(m.ad)}</span></button>)}</div></details>;
}

/** K33 (CEO 11.12 tireyle bölme yok): telefon alt menüsünde dar sütuna sığmayan ad kelime ortasından bölünmez; telefonda kısa ad gösterilir (ekran okuyucu tam adı okur). */
const MENU_KISA: Record<string, string> = { 'Beklemede Eskalasyonları': 'Eskalasyon', 'Yönetim ve Raporlar': 'Raporlar', 'Teklif Performansı': 'Teklif', 'Deneme Senaryoları': 'Deneme', 'Göstergeler ve Bütçe': 'Göstergeler', 'Muhasebe ve Finans': 'Muhasebe', 'Nöbet ve Acil': 'Nöbet' };
const menuKisaAd = (ad: string) => MENU_KISA[ad] ?? (ad.split(' ve ')[0]!.split(' ').length > 1 && ad.length > 12 ? ad.split(' ')[0]! : ad);
// Menüde yalnız yetkili sayfalar görünür; asıl denetim sunucudadır (YG-988, YG-1113).
export function Panel({ ben, cikti }: { ben: Ben; cikti: () => void }) {
  KULLANICI_USLUBU.tur = uslupBelirle(ben.grup); // K32: eksik uyarılarının üslubu (dış kullanıcıda nazik)
  DIS_USLUP.dis = KULLANICI_USLUBU.tur !== 'ic'; // U2-035 (K37)
  // U2-033 (K37): sayfa yenilenince (F5) açık dosya aynı kalır; SCK-1: yalnız aynı kullanıcının kaydı okunur (aynı sekmede başka kullanıcı girince önceki kullanıcının dosyası açılmaz); tarayıcı geçmiş kaydındaki sayfa ve dosya kimliği okunur (yalnız Dosyalar sayfasındaki açık dosya).
  const yenilemeKaydi = (anahtar: 'dosya' | 'ihbar') => { try { const st = history.state as ({ yatonet?: boolean; sayfa?: string; kim?: string } & Record<string, unknown>) | null; const v = st?.[anahtar]; return st?.yatonet && st.kim === ben.kimlik && st.sayfa === 'dosya' && typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null; } catch { return null; } };
  const yenilemeDosya = yenilemeKaydi('dosya');
  // P-1 (KLC-1): açılış bekleyen ihbar ekranı (Açılış Kararı formu) da F5'te aynı kalır; SCK-1 gibi yalnız aynı kullanıcının kaydı okunur. Açık dosya varsa dosya önceliklidir.
  const yenilemeIhbar = yenilemeDosya ? null : yenilemeKaydi('ihbar');
  const [sayfa, setSayfa] = useState<Sayfa>(() => (yenilemeDosya || yenilemeIhbar ? 'dosya' as Sayfa : 'ana')); const [ihlal, setIhlal] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'auto' }); }, [sayfa]); // CEO 14.12.2026: başka modüle geçince sayfa en üstten açılır
  const [veri, setVeri] = useState<BugunVeri | null>(null);
  const [hata, setHata] = useState('');
  const [araQ, setAraQ] = useState(''); const [acikDosya, setAcikDosya] = useState<string | null>(() => yenilemeDosya);
  const lgm = ben.grup === 'LGM İç Rolü';
  const mobilDar = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(max-width: 760px)').matches); // U2-046 (K37): telefonda arama yer tutucusu kısa ("Ara"), tamamı ipucunda
  const yenile = useCallback(() => istek<BugunVeri>('/bugun').then((v) => { setVeri(v); setHata(''); }).catch((e) => setHata(e.message)), []);
  useEffect(() => { void yenile(); }, [yenile, sayfa]);
  const git = (s: Sayfa) => { if (s === sayfa) window.dispatchEvent(new Event('ayrinti-kapat')); setSayfa(s); }; // TST2-09: aynı menüye basınca açık ayrıntı kapanır
  // CEO 15.12.2026: her sayfada bir önceki ekrana dönen "Geri" düğmesi; sayfa geçmişi yığında tutulur (ana sayfada düğme yok).
  const gecmis = useRef<Sayfa[]>([]); const onceki = useRef<Sayfa>(sayfa); const geriDonus = useRef(false);
  useEffect(() => { if (geriDonus.current) geriDonus.current = false; else if (onceki.current !== sayfa) { gecmis.current.push(onceki.current); if (gecmis.current.length > 30) gecmis.current.shift(); } onceki.current = sayfa; }, [sayfa]);
  const geri = () => { if (!ayrintiGeri()) return; /* CEO 30.12.2026: açık ayrıntı önce kapanır */ const s = gecmis.current.pop() ?? 'ana'; geriDonus.current = true; setSayfa(s); };
  // TST-09: sayfa ve dosya gezinmesi tarayıcı geçmişine yazılır; tarayıcının Geri/İleri düğmesi uygulamadan çıkmaz, bir önceki ekrana döner.
  const tarihce = useRef({ ilk: true, pop: false }); const simdiki = useRef({ sayfa, araQ }); simdiki.current = { sayfa, araQ };
  useEffect(() => { const t = tarihce.current; try { if (t.ilk) { t.ilk = false; history.replaceState({ ...(yenilemeDosya ? { dosya: yenilemeDosya } : {}), ...(yenilemeIhbar ? { ihbar: yenilemeIhbar } : {}), yatonet: true, kim: ben.kimlik, sayfa, araQ }, ''); } else if (t.pop) t.pop = false; else history.pushState({ yatonet: true, kim: ben.kimlik, sayfa, araQ }, ''); } catch { /* geçmiş kapalı */ } }, [sayfa, araQ]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = (e: PopStateEvent) => { const st = e.state as { yatonet?: boolean; sayfa?: Sayfa; araQ?: string } | null; if (!st?.yatonet || !st.sayfa) return; if (st.sayfa === simdiki.current.sayfa && (st.araQ ?? '') === simdiki.current.araQ) return; /* TST2-08: yalnız ayrıntı değiştiyse sayfa yazılmaz */ tarihce.current.pop = true; geriDonus.current = true; setAraQ(st.araQ ?? ''); setSayfa(st.sayfa); }; window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f); }, []);
  // YG-1566, YG-1565: yat sahibi ve Yat Yetkilisi alt menüsü.
  const ysahip = ben.grup.startsWith('Bireysel') || ben.grup === 'Kurumsal Müşteri'; // K27: Yetkilerim ve Kullanıcılarım menüden ana ekranın Diğer bölümüne alındı; menü için ayrı /portal/ana isteği gerekmez
  // YG-735; CEO 30.12.2026: dosya numarasıyla gelen "Dosyaya Git" arama sayfasına değil doğrudan dosyaya gider (tek ve tam eşleşmede); eşleşme yoksa arama sonucu açılır.
  useEffect(() => { const f = (e: Event) => { const q = String((e as CustomEvent<string>).detail ?? '').trim(); setAraQ(q);
    if (lgm && /^LGM-\d{4}-\d{2}-\d{3,}/i.test(q)) { void istek<{ dosyalar: { kimlik: string; dosya_no: string }[] }>(`/ara?q=${encodeURIComponent(q)}`).then((r) => { const t = r.dosyalar.filter((d) => d.dosya_no.toLocaleUpperCase('tr-TR') === q.toLocaleUpperCase('tr-TR')); if (t.length === 1) { setAcikDosya(t[0]!.kimlik); setSayfa('dosya'); } else setSayfa('ara'); }).catch(() => setSayfa('ara')); return; }
    setSayfa('ara'); }; window.addEventListener('dosya-git', f); return () => window.removeEventListener('dosya-git', f); }, [lgm]);
  // DGR-2 (CEO 16.12.2026): deneme senaryoları yalnız deneme ortamında; uç nokta üretimde 404 döner, menü öğesi o zaman görünmez.
  const [deneme, setDeneme] = useState<DenemeVeri | null>(null);
  useEffect(() => { void istek<DenemeVeri>('/deneme/senaryolar').then(setDeneme).catch(() => setDeneme(null)); }, []);
  useEffect(() => { const f = (e: Event) => setSayfa((e as CustomEvent<Sayfa>).detail); window.addEventListener('sayfa-git', f); return () => window.removeEventListener('sayfa-git', f); }, []); // YG-1628
  // EKSD-22 (CEO 22.12.2026): dış kullanıcıda Veri İhlali Bildir Profil ve Yardım sayfalarındaki bağlantıdan aynı pencereyi açar.
  useEffect(() => { const f = () => setIhlal(true); window.addEventListener('ihlal-ac', f); return () => window.removeEventListener('ihlal-ac', f); }, []);
  const [bildirAcik, setBildirAcik] = useState(false);
  useEffect(() => { if (!bildirAcik) return undefined; const f = (e: MouseEvent) => { if (!(e.target instanceof Element && e.target.closest('.ub-menu'))) setBildirAcik(false); }; document.addEventListener('click', f); return () => document.removeEventListener('click', f); }, [bildirAcik]);
  // EKS-1 (CEO 19.12.2026): LGM sol menüsü yalnız rolün asıl işi; erişimi olan diğer sayfalar İdari Talebim altındaki "Diğer Sayfalarım" kutusunda.
  const lgmM = lgm ? lgmMenusu({ roller: ben.roller, izinler: ben.izinler, vekaletRolleri: vekaletRolAdlari(veri?.vekaletler) }) : { ana: [] as MenuOgesi[], idari: [] as MenuOgesi[] };
  // EKS-6 (CEO 19.12.2026): etkin rollerinden biri Muhasebe ve Finans Uzmanı olan kişide Bugün dört sekmeli Muhasebe ve Finans ekranıdır; sekmeler ayrı sayfa anahtarıdır (Geri ve bağlantılar için).
  const mf = lgm && mfEkraniVar({ roller: ben.roller, vekaletRolleri: vekaletRolAdlari(veri?.vekaletler) });
  useEffect(() => { konumYonlendiriciKur(mf ? mfHedefSayfa : null); return () => konumYonlendiriciKur(null); }, [mf]); // kart düğmesi eski sayfa yerine sekmeyi açar
  // SDE-3 A (CEO 01.01.2027, karar 106; EKS-6 değişti): Muhasebe ve Finans Uzmanı ikiz görev (veya vekâlet) ise ana ekran Bugün kalır, MF iş kartları Bugün'ün
  // Sıradaki İşlerim listesindedir; sol menüdeki tek "Muhasebe ve Finans" bağlantısı dört sekmeli ekranı açar. Asıl rolü MF olan kişide düzen değişmedi.
  const mfAsil = mf && ben.roller.some((r) => r.rol_adi === MF_UZMANI && (!r.atama_turu || r.atama_turu === 'Asıl' || r.atama_turu === 'Olağan'));
  const mfIkiz = mf && !mfAsil;
  const mfSekmesi = mf && MF_SAYFALARI.includes(sayfa) && (mfAsil || sayfa !== 'ana');
  const menu: { s: Sayfa; ad: string; ik: string; izin?: string }[] = [
    ...(lgm ? lgmM.ana.map((m) => ({ ...m, s: m.s as Sayfa })) : [{ s: 'ana' as Sayfa, ad: 'Ana Sayfa', ik: '☀' }]),
    ...(mfIkiz ? [{ s: 'mfteklif' as Sayfa, ad: 'Muhasebe ve Finans', ik: '₺' }] : []), // SDE-3
    // EKS-7 (CEO 19.12.2026): dış kullanıcı menüsü en çok 3–4 öğe. Firma iş emirleri ana sayfadaki tek listede (EKS-4); İş Emirleri menüsü kalktı.
    // K27: çözüm ortağında menü Ana Sayfa ve İşlerim; Günlük Kayıt, Fiyat Kartelası ve Firma ana ekranın Diğer bölümündedir (sayfalar ve eski bağlantılar çalışır).
    ...(ben.grup === 'İş Birliği Firması' ? [{ s: 'firmaisemri' as Sayfa, ad: 'İşlerim', ik: '▤' }] : []),
    // F5-D1 (CEO 27.12.2026): tedarikçinin Siparişler ve Teklifler menüleri kalktı; ikisi de Ana Sayfa'da tek ekrandır (eski tedsiparis ve tedteklif bağlantıları çalışır).
    // K27 (CEO 01.01.2027): dış kullanıcı menüsü en çok 3 öğe (Ana Sayfa, Dosyalarım/İşlerim; Profil üst çubukta). Belgelerim, Yetkilerim ve Kullanıcılarım ana ekranın Diğer bölümündedir; sayfalar ve eski bağlantılar çalışır.
    ...(ysahip ? [{ s: 'dosyalarim' as Sayfa, ad: 'Dosyalarım', ik: '▤' }] : []), // EKS-4: Yeni Talep menüsü kalktı; ana sayfadaki tek "Talep / Hasar Bildir" düğmesi aynı formu açar
    // EKS-7, EKS-1: Bildirimler tüm kullanıcılarda üst çubukta, tek dokunuş uzaklıkta.
    ...(deneme ? [{ s: 'deneme' as Sayfa, ad: 'Deneme Senaryoları', ik: '✓' }] : []), // DGR-2
    ...(ben.grup.startsWith('Broker') ? [{ s: 'yetkibelge' as Sayfa, ad: 'Yetki Belgeleri', ik: '▤' }] : []),
    ...(ben.grup === 'İş Birliği Firması' ? [] : ben.grup === 'Tedarikçi' || ben.grup.startsWith('Tesis') ? [{ s: 'kurum' as Sayfa, ad: 'Hesap', ik: '▦' }] : []),
  ];
  const b = veri?.okunmamisBildirim ?? 0;
  // EKS-3 (CEO 19.12.2026): büyük sayfalar bölümleri kişinin etkin rollerine (asıl, ikiz görev, vekâlet) göre süzer, bekleyen iş kartlarıyla rozetler.
  const oturum = { kullanici: ben.kimlik, roller: [...new Set([...ben.roller.map((r) => r.rol_adi), ...vekaletRolAdlari(veri?.vekaletler)])], kartlar: veri ? [...new Map([...veri.onay, ...veri.islem, ...veri.gorev, ...veri.iade, ...veri.sureUyarilari].map((k) => [k.kimlik, k])).values()] : [] };
  // EKS-6: Bugün sekmesi genel Bugün sayfasıdır; MF bölümleri kendi sekmesinde, boş ekranda İlk Adım işi bekleyen sekmeye götürür.
  const mfKl = mf ? mfKartlari(oturum.kartlar) : null;
  const mfIlk = mfKl ? MF_SEKMELERI.find((x) => x.s !== 'ana' && mfKl[x.s].length > 0) ?? MF_SEKMELERI[1]! : null;
  // GMYB-T15 (CEO 21.12.2026): Muhasebe ve Finans Uzmanı yalnız ikiz görevse Bugün sekmesindeki Yönlendirme satırı gösterilmez; sekme başlıklarındaki sayılar yeterlidir.
  const mfYalnizIkiz = ben.roller.some((r) => r.rol_adi === MF_UZMANI) && ben.roller.filter((r) => r.rol_adi === MF_UZMANI).every((r) => r.atama_turu === 'İkiz Görev');
  // GMYB-T4, T5 (CEO 21.12.2026): Bugün'den kalkan izleme bölümleri. İşler Dosyalar sayfasında, Operasyon Haritası Göstergeler ve Bütçe sayfasında (Genel Müdür Yardımcısı);
  // ekibin 7 Günlük Konum Planı Yönetim ve Raporlar sayfasında (Genel Müdür Yardımcısı ve CEO). Bölümlerin uç noktası ve yetki kuralı değişmedi.
  const gmy = lgm && oturum.roller.includes('Genel Müdür Yardımcısı'); const gmyCeo = gmy || (lgm && oturum.roller.includes('CEO'));
  // F5-M3 (CEO 27.12.2026): CEO'nun "Diğer İşlerim" menü öğesi kalktı. CEO Bugün'ü yalnız onayına gelen işleri gösterir (CEO 18.12.2026); onay dışı işler, rol
  // bölümleri, takvim ve onaya gönderilmiş kayıtlar aynı sayfanın altında kapalı "Diğer İşlerim" bölümündedir; başlıkta iş sayısı yazar.
  const ceoAsil = lgm && ben.roller.some((r) => r.rol_adi === 'CEO' && (!r.atama_turu || r.atama_turu === 'Asıl' || r.atama_turu === 'Olağan'));
  const ceoDigerSayi = ceoAsil && veri ? new Set([...veri.islem, ...veri.gorev, ...veri.iade, ...veri.gonderilmis, ...veri.sureUyarilari].filter((k) => !veri.onay.some((x) => x.kimlik === k.kimlik)).map((k) => k.kimlik)).size : 0;
  const bugunSayfasi = <><Bugun ben={ben} veri={veri} hata={hata} yenile={yenile} {...(mfIkiz ? { mf: true } : mf && mfIlk ? { mf: true, yonlendirme: mfYalnizIkiz ? undefined : MF_SEKMELERI[0]!.yonlendirme, ilkAdim: { metin: 'Teklif ve proforma, ödeme hazırlığı ve tahsilat işleriniz bu ekranın üstteki sekmelerindedir; işi bekleyen sekmenin başlığında sayı yazar.', dugme: `${mfIlk.ad} Sekmesini Aç`, git: () => git(mfIlk.s) } } : {})} />
    {ceoAsil && veri && <KapaliBolum b="Diğer İşlerim" id="bugun-diger-islerim" sayi={`${ceoDigerSayi} İş`}><Bugun ben={ben} veri={veri} hata={hata} yenile={yenile} diger /></KapaliBolum>}</>;
  const mfEkrani = (s: MfSekme) => <MuhasebeFinansEkrani sekme={s} git={(x) => git(x)} bugun={bugunSayfasi} yenile={() => void yenile()} />;
  const nobetAcil = <NobetAcil kisim="hepsi" cizelge={ben.izinler.includes('nobet.hazirla')} izinli={ben.izinler.includes('ihbar.kaydet')} ramakKala={lgm} dosyaAc={(id) => { setAcikDosya(id); git('dosya'); }} />;
  const icerik: Record<Sayfa, ReactNode> = {
    ceodiger: <Bugun ben={ben} veri={veri} hata={hata} yenile={yenile} diger />,
    ana: ben.grup.startsWith('Bireysel') || ben.grup === 'Kurumsal Müşteri' ? <YatSahibiAna ben={ben} /> : ben.grup === 'İş Birliği Firması' ? <FirmaAna ben={ben} /> /* K27: Destek ve Acil Durum ana ekranın Destek bölümünde */ : ben.grup.startsWith('Broker') ? <BrokerAna ben={ben} /> /* K28: acente ve tesiste de Acil Durum ana ekranın Destek bölümünde */ : ben.grup.startsWith('Sigorta') ? <SigortaAna ben={ben} /> /* F5-D2: eksper kendi ekranında; harita sigorta şirketi ekranında (Ticari.tsx) */ : ben.grup.startsWith('Tesis Yetkilisi') ? <TesisAna ben={ben} /> : ben.grup === 'Tedarikçi' ? <TedarikciAna ben={ben} /> : ben.roller.some((r) => r.rol_adi === 'Muhasebe Hizmeti') ? <MuhasebeAna ben={ben} veri={veri} ek={<Bugun ben={ben} veri={veri} hata={hata} yenile={yenile} />} /> : mfAsil ? mfEkrani('ana') : bugunSayfasi,
    mfteklif: mfEkrani('mfteklif'), // EKS-6: Muhasebe ve Finans sekmeleri
    mfodeme: mfEkrani('mfodeme'),
    mftahsilat: mfEkrani('mftahsilat'),
    bildirim: <Bildirimler yenile={yenile} />,
    deneme: deneme ? <DenemeSenaryolari veri={deneme} /> : null, // DGR-2
    belgelerim: <Belgelerim />,
    dosyalarim: ysahip ? <YatSahibiAna ben={ben} yalnizDosyalar /> : null, // K27: dış kullanıcının Dosyalarım sayfası (tamamlananlar dahil)
    yenitalep: <YeniTalep bitti={() => git('ana')} />,
    yetkilerim: <YetkilerimSayfasi ben={ben} />,
    profil: <Profilim roller={lgm || ben.roller.some((r) => r.rol_adi === 'Muhasebe Hizmeti') ? ben.roller : undefined} ek={ben.roller.some((r) => r.rol_adi === 'Sigorta Şirketi Kullanıcısı') ? <SigortaKullaniciKapatma /> : undefined} />, // GMYB-T6: Rollerim kutusu; EKSD-16: sigortacının hesap kapatma talebi Profil'de
    erisim: <ErisimTalebi />,
    erisimrol: <ErisimVeRol />,
    kurtarma: <HesapKurtarma />,
    vekalet: <VekaletSayfasi />,
    atama: <AtamaSayfasi />,
    saha: <SahaSorumlusu />,
    moduller: <Moduller />, // YG-1349
    ticgosterge: <MaliBolumler haric={[...(mf ? MF_TASINAN : []), ...(gmy ? [] : ['Operasyon Haritası'])]} />, // EKS-3: göstergeler ilk bölüm; EKS-6: MF ekranına taşınan bölümler MF Uzmanında burada tekrar edilmez; GMYB-T4
    ayarlar: <SistemAyarlari />, bt: <BilgiGuvenligiBT />, hukuk: <HukukUyumDenetim />, yonetim: <YonetimRaporlar haric={gmyCeo ? undefined : ['7 Günlük Konum Planı']} />, ik: <InsanKaynaklariIdari />, paydas: <MusteriPaydas />, // MOD-1
    tickapanis: <TahsilatKapanis />,
    mesaj: <Mesajlar lgm={lgm} yenile={() => void yenile()} />,
    duyuru: <DuyuruYayimla />,
    toplanti: <Toplantilar />,
    periyodik: <PeriyodikIslerSayfasi />, // CEO 11.12.2026
    egitim: <><h1>Eğitim ve Akademi</h1><Akademi /><Sertifikalarim /><DenemeDegerlendirme /></>,
    simulasyon: <><h1>Simülasyon</h1><EgitimSenaryolari /><CokluSimulasyon />{ben.roller.some((r) => r.rol_adi === 'İnsan Kaynakları Uzmanı') && <YzSenaryo />}</>, // DNT-12: YZ senaryo listesi yalnız İK Uzmanına açık (diğer rollerde 404 isteği gitmesin)
    dosya: <><Dosyalar ben={ben} acikDosya={acikDosya} acildi={() => setAcikDosya(null)} acikIhbar={yenilemeIhbar} />{gmy && <IsListeleri />}<DosyaArsivi /></>, // GMYB-T4: İşler Genel Müdür Yardımcısında Bugün yerine burada
    ara: lgm ? <AramaSonucu q={araQ} ac={(id) => { setAcikDosya(id); git('dosya'); }} /> : <KendiArama ben={ben} q={araQ} />,
    idari: <IdariIslemler ben={ben} git={(s) => git(s as Sayfa)} sayfalar={lgm ? <DigerSayfalarim l={lgmM.idari} git={(s) => git(s as Sayfa)} /> : null} />, // EKS-1, EKS-10: İdari Talebim
    kvkk: <KvkkEkrani />,
    kataloglar: <><h1>Kataloglar ve Sözlükler</h1><IslemKatalogu /><FormKatalogu /><VeriSozlugu /><DurumSozlugu /></>, // EKS12-T3: salt okunur; düzenleme düğmeleri yalnız sunucunun yetkili saydığı rolde çıkar
    ek2: <><SigortaEk2 /><SigortaSirketiListesi /><SigortaHesaplari /><KurumsalTanim /></>, // F5a-B2: sigorta şirketi listesi // SEK-1: sigortacı bölümleri bir arada, kurumsal müşteri tanımı sonda
    firmaisemri: <FirmaAna ben={ben} bolum="isemri" />,
    karnepar: <KarneParametreleri />,
    sozsure: <SozlesmeSureleri />,
    kartela: <KartelaGoruntule />,
    teklifperf: <TeklifSayfasi />,
    teklifgecis: <TeklifSayfasi />, // EKS-4: Teklif Statü Geçişleri, Teklif Performansı sayfasının bölümü; eski bağlantı aynı sayfayı açar
    eskalasyon: <BeklemedeEskalasyonlari />,
    gunluk: <GunlukSayfasi />,
    kullanicilarim: <Kullanicilarim />,
    yetkibelge: <YetkiBelgeleri />,
    tedodeme: mf ? mfEkrani('mfodeme') : <><TedarikciOdemeleri /><TevkifatListesi /></>, // EKS-6: MF Uzmanında Ödeme Hazırlığı sekmesi
    tedsiparis: <TedarikciAna ben={ben} bolum="siparis" />,
    tedteklif: <TedarikciAna ben={ben} bolum="teklif" />,
    kurum: <KurumHesap baslik={ben.grup === 'İş Birliği Firması' ? 'Firma' : 'Hesap'} tedarikciPortali={ben.grup === 'Tedarikçi' || ben.grup.startsWith('Tesis')} />, // EKSD-14 (CEO 22.12.2026): tedarikçi ve tesis hesabında fatura ve sipariş dili
    sicil: <FirmaSicil ben={ben} />,
    nobet: nobetAcil, // EKS-1: Nöbet ve Acil tek sayfa; eski "acil" bağlantıları da aynı sayfayı açar
    acil: nobetAcil,
    yardim: <DestekSayfasi lgm={lgm} />, // YG-1409–1412, YG-1504
    roller: <><h1>Rol Kataloğu</h1><Tablo<Rol> yol="/yetki/roller" baslik={['Rol', 'Birim', 'Kademe', 'Ayrıcalıklı', 'İş Amacı', 'Sahip Rol', 'Gözden Geçirme']} satir={(r) => [r.rol_adi, r.rol_sahibi_birim, r.kademe, r.ayricalikli_rol ? 'Evet' : 'Hayır', r.is_amaci ?? '—', r.sahip_rol ?? '—', r.gozden_gecirme_ay ? `${r.gozden_gecirme_ay} ay` : '—']} arama="Rol veya Birim Ara" /><KonuKatla b="İzinler ve Hak Türleri" n={0}><IzinTanimlari /></KonuKatla>{/* EKSD-41 (CEO 22.12.2026): rol listesi aramalı; izin tanımları kapalı kutuda */}{ben.izinler.includes('rol_katalogu.duzenle') && <RolTanimi />}</>,
    iz: <><DenetimArama /><h1>İşlem İzi</h1><p className="not">Son 100 kayıt. Bu görüntüleme de kayda geçmiştir.</p><Tablo<Iz> yol="/denetim/izler" baslik={['Zaman', 'Kullanıcı', 'İşlem', 'Sonuç', 'Açıklama']} satir={(r) => [tarih(r.olay_zamani), r.aktor, r.eylem, r.sonuc, r.gerekce]} /></>,
  };
  return (
    <div className="kabuk">
      <header className="ust-satir">
        <img src="/lgm_yatay_tr.png" alt="LİMİT GLOBAL MARINE" />
        <div className="ust-sag">
          {lgm && <RolOnizleme />}{/* RL-1: yalnız deneme ortamında; TST-22: dış kullanıcı ekranında gösterilmez */}<AnlikMesaj />{/* TPK-1 */}
          <Hatirlatma />{/* CEO 16.12.2026; SDE-2 (CEO 01.01.2027): ekran ortasında yalnız toplantı, iş hatırlatması sağ alttaki iş kartında */}
          <ZorunluUyari />{/* CEO 16.12.2026: zorunlu alan boşken kapalı düğmeye basılınca uyarı */}
          <button className="hap" onClick={() => git('yardim')}>{lgm ? 'Yardım | BT Destek' : 'Yardım | LGM Merkez'}</button>
          <button className="cikis" onClick={() => { oturumuKes(); /* P-6 (KLC-1): açık sayfaların istekleri hemen kesilir */ void cikisIstegi().finally(() => { window.ReactNativeWebView?.postMessage(JSON.stringify({ tur: 'cikis' })); cikti(); }); }}>Çıkış</button>
        </div>
      </header>
      <div className="ara-satir">
        <input aria-label="Ara" placeholder={mobilDar ? 'Ara' : lgm ? 'Ara: Dosya No, Hasar Dosya No, Yat, Firma, Kişi' : 'Ara: Dosya No, Yat Adı'} title={lgm ? 'Dosya No, Hasar Dosya No, Yat, Firma, Kişi' : 'Dosya No, Yat Adı'} onKeyDown={(e) => { const q = e.currentTarget.value.trim(); if (e.key === 'Enter' && q.length >= 2) { setAraQ(q); git('ara'); } }} />
        <div className="ara-bag">
          {/* EKSD-22, EKSD-35 (CEO 22.12.2026): telefonda üst çubuk tek satır simgedir; yazı yalnız geniş ekranda görünür, ad aria-label'dadır. */}
          <button className="ust-bag" aria-label="Bildirimler" onClick={() => git('bildirim')}><span className="ub-simge" aria-hidden="true">🔔</span><span className="ub-yazi"> Bildirimler</span> <em className={b > 0 ? 'sayi dolu' : 'sayi'} aria-label={`${b} okunmamış`}>{b}</em></button>{/* EKS-7, EKS-1: Bildirimler tüm kullanıcılarda üst çubukta */}
          <button className="ust-bag" aria-label="Mesajlar" onClick={() => git('mesaj')}><span className="ub-simge" aria-hidden="true">✉</span><span className="ub-yazi"> Mesajlar</span> <em className={(veri?.okunmamisMesaj ?? 0) > 0 ? 'sayi dolu' : 'sayi'}>{veri?.okunmamisMesaj ?? 0}</em></button>
          {lgm && <button className={`ust-bag${sayfa === 'idari' || lgmM.idari.some((m) => m.s === sayfa) ? ' secili' : ''}`} aria-label="Kurumsal Hizmetler" onClick={() => git('idari')}><span className="ub-simge" aria-hidden="true">▤</span><span className="ub-yazi"> Kurumsal Hizmetler</span></button>}{/* EKS-10 (CEO 19.12.2026): herkes için tek giriş; SDE-4 (CEO 01.01.2027): adı Kurumsal Hizmetler */}
          <KuyrukGostergesi />
          {/* EKSD-35 (CEO 22.12.2026): LGM personelinde Veri İhlali ve Ramak Kala tek "Bildir" menüsünde. EKSD-22: dış kullanıcıda Veri İhlali Bildir Profil ve Yardım sayfalarındadır. */}
          {lgm && <div className="ub-menu"><button type="button" className="ust-bag ub-uyari" aria-label="Bildir" aria-expanded={bildirAcik} onClick={() => setBildirAcik(!bildirAcik)}><span className="ub-simge" aria-hidden="true">⚠</span><span className="ub-yazi"> Bildir</span></button>
            {bildirAcik && <div className="ub-acilir" role="menu"><button type="button" role="menuitem" className="ust-bag ub-uyari" onClick={() => { setBildirAcik(false); setIhlal(true); }}><span className="ub-simge" aria-hidden="true">⚠</span> Veri İhlali Bildir</button>
              <button type="button" role="menuitem" className="ust-bag" onClick={() => { setBildirAcik(false); konumaGit('nobet', 'Ramak Kala Bildir'); }}><span className="ub-simge" aria-hidden="true">!</span> Ramak Kala Bildir</button>
              <button type="button" role="menuitem" className="ust-bag" onClick={() => { setBildirAcik(false); git('nobet'); }}><span className="ub-simge" aria-hidden="true">✚</span> Nöbetçiye Ulaş</button></div>}</div>}{/* F5-M1 (CEO 27.12.2026): Nöbet ve Acil sol menüde yalnız nöbet rotasında; nöbetçinin kim olduğu herkes için buradan tek dokunuş */}{/* GMYB-T13 (CEO 21.12.2026): form Nöbet ve Acil sayfasında */}
          <button className="ust-bag ub-profil" aria-label="Profil" onClick={() => git('profil')}><span className="ub-simge" aria-hidden="true">☺</span><span className={`ub-yazi${lgm ? "" : " ub-yazi-kalir"}`}> Profil</span></button>
        </div>
      </div>
      {veri?.olaganustu && <div className="ood" role="alert">⚠ Olağanüstü Olay Dönemi · Başlangıç: {tarihSaat(veri.olaganustu)} · Süreler Askıdadır</div>}
      <div className="govde">
        <nav className="yan-menu">
          {menu.filter((m) => !m.izin || ben.izinler.includes(m.izin)).sort((x, z) => (x.s === 'ana' ? -1 : z.s === 'ana' ? 1 : x.s === 'deneme' ? -1 : z.s === 'deneme' ? 1 : x.ad.localeCompare(z.ad, 'tr'))) /* DSG-1 (CEO 25.12.2026): Deneme Senaryoları Bugün'ün hemen altında */.map((m) => ( /* CEO 11.12.2026: Bugün başta ve ayrı renkte, diğerleri harf sırasıyla */
            <button key={m.s} aria-label={m.ad} className={`${sayfa === m.s || (m.s === 'ana' && mfSekmesi && mfAsil) || (m.s === 'mfteklif' && mfIkiz && mfSekmesi) ? 'secili' : ''}${m.s === 'ana' ? ' ana-oge' : ''}`} onClick={() => git(m.s)}>
              <i aria-hidden="true" className="ms-kutu"><MenuSimge sayfa={m.s} /></i><span className="my-uzun">{m.ad}</span><span className="my-kisa" aria-hidden="true">{menuKisaAd(m.ad)}</span>{/* K34: telefonda kısa ad (kelime bölünmez) */}{m.s === 'bildirim' && b > 0 && <em className="sayi" aria-label={`${b} okunmamış`}>{b}</em>}
            </button>
          ))}
        </nav>
        <main>
          <IsBildirimKartlari ben={ben} />{/* K35 (U1-021): main'in başında; masaüstünde sağ altta sabit, telefonda sayfanın üstünde akış içinde durur, hiçbir düğmeyi örtmez */}
          {sayfa !== 'ana' && !mfSekmesi && <div className="geri-satir"><button type="button" className="btn2 kucuk geri-dugme" onClick={geri}>Geri</button></div>}{/* EKSD-23 (CEO 22.12.2026): sayfa açıklamasının "?" simgesi sayfa başlığının yanındadır (SayfaAciklama başlığı bulur) */}
          {(() => { const isg = ben.roller.some((r) => r.rol_adi === 'Risk Uzmanı'); const asil = ben.roller.filter((r) => r.rol_adi !== 'Risk Uzmanı').map((r) => r.rol_adi); return isg && asil.length > 0 && <div className="not" role="note">İkiz Görev · Risk Uzmanı · Asıl Rolünüz: <b>{[...new Set(asil)].join(', ')}</b></div>; })() /* YG-1670 */}
          {/* CEO 14.12.2026: Veri İhlali Bildir sayfa içine değil, arkası karartılmış ayrı pencerede açılır (Esc veya dışarı tıklama kapatır). */}
          {ihlal && <div className="perde" role="dialog" aria-modal="true" aria-label="Veri İhlali Bildir" onClick={(e) => { if (e.target === e.currentTarget) setIhlal(false); }} onKeyDown={(e) => { if (e.key === 'Escape') setIhlal(false); }}><div className="perde-kutu"><IhlalBildir kapat={() => setIhlal(false)} /></div></div>}{lgm && <IlkKullanimTuru hesaptaBitti={Boolean(ben.ilkTurBitti)} />}<KayitCakismasi /><TakilanAdim /><IsGittiIletisi ben={ben} />{/* SDL-3 (CEO 31.12.2026): iş kime gitti; alıcıya sağ altta kalıcı bildirim */}<DugmeAciklamalari /><SayfaAciklama key={sayfa} sayfa={sayfa} /><OturumBaglami.Provider value={oturum}>{icerik[sayfa]}</OturumBaglami.Provider>
          <footer><span className="ayrac" aria-hidden="true" /><img src="/yatonet.png" alt="YATONET 360" /></footer>
        </main>
      </div>
    </div>
  );
}

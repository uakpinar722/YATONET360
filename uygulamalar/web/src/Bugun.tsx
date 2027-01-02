import { EksikBlok } from './Eksik';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { ResmiListeSecimi } from './ListeKutusu';
import { isCumlesi } from './isListesi';
import { Aciklama, ay } from './Aciklama';
import { OnayKoduYardim } from './DenemeKodu';
import { NedenBaglantisi } from './Neden';
import { Cubuklar, IlerlemeCubugu } from './Grafik';
import { STablo, durumRenk } from './SiraliTablo';
import { useSayfa } from './Sayfalama';
import { SonTarih, useSaat } from './SonTarih';
import { KontrolListesi } from './KontrolListesi';
import { ParcaliSatir, yz } from './ParcaliSatir';
import { kartOzetParcalari } from './metinSatir';
import { VardiyaTablosu } from './VardiyaTablosu';
import { WhatsappSablonlari } from './IletisimKutusu';
import { BelgeSec } from './Kalite';
import { KapasiteIstisnaKarar } from './KapasiteIstisnasi';
import { eur, tarih, tarihSaat, dosyaEt } from './bicim';
import { Fragment, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { istek, type Ben } from './api';
import { ihbarKartiMi, isKatmani, kartKarsilastir } from './kartSirasi';
import { DosyaHaritasi, IsListeleri, KonumPlani } from './IsGorunumu';
import { GozdenGecirmeler } from './YonetimTakip';
import { GelenIletiler } from './GelenIletiler';
import { PostaKutulari, IhbarTaslaklari } from './PostaKutulari';
import { RamakKalaBildirimleri } from './RamakKala';
import { SantralGorusmelerim } from './Santral';
import { DuyuruSeritleri } from './Serit';
import { PazarlamaIletileri } from './Pazarlama';
import { ButceKapanislari } from './RiskRezervi';
import { Bos } from './Bos';
import { Bolum, Talimat, SoruIpucu } from './BolumAciklama';
import { toplantiyaGit } from './Toplanti';
import { DosyaOzetAc, GitDugmesi, BolumeGit, DosyaBag, konumaGit, ihbaraGit, disAc } from './DosyaBag';
import { KART_HEDEFI } from './kartHedefleri';
import { MarkaModelToplu } from './MarkaModelToplu';
import { OnayaGonder } from './Dugme';
import { DurumSatiri } from './DurumSatiri';
import { basHarfBuyuk, isEmriAdli, kodsuz, ozetAdli } from './Yazim';
import { dugmeRenk } from './dugmeRenk';
import { Katilimcilar } from './Katilimcilar';
import { IlkOn, KapaliBolum, OturumBaglami, SifirGizle, SiradakiAdim, TekSatirBolum, bolumeGit, mfMakami, sayfayaGit, useIlkOn } from './SiradakiAdim';
import { OrtakKararAyrinti, OrtakKararYolu, type OrtakDurum } from './OrtakKarar';
import { asilIsSayfasi, vekaletRolAdlari } from './menuKurgusu';
import { SiradakiIslerim, type IsTuru, type SiraIsi } from './SiradakiIslerim';
import { DosyaNo, noBolme } from './DosyaNo';
export { Bos };

export interface Kart {
  kimlik: string; tur: string; kategori: string; baslik: string; ozet: string | null; nesne_turu?: string | null; nesne_kimligi?: string | null; dosya_no?: string | null; yat_adi?: string | null; oncelik: string; yaklasan?: boolean; son_zaman: string | null; sure_notu?: string | null; olusturma_zamani?: string; ortak_statu?: string; beklemede?: boolean; gecikmis?: boolean;
  kademe: number; kademe_sayisi: number; zincir_adlari?: string[] | null; durum: string; makam?: string; sonraki_rol?: string | null; hazirlayan_adi?: string | null; gerekce?: string | null; vekaleten?: boolean; arz_notlari?: string | null; kaynak_rol?: string | null;
  hatirlatma_zamani?: string | null; hatirlatan_rol?: string | null; sahip_rol_adi?: string | null; // ESK-1 A
  yukseltme?: boolean; // EKSD-33: kart kişiye yalnız gecikme yükseltmesiyle (üst rol) geldi
}
export interface BugunVeri {
  zincirde?: (Kart & { makam?: string })[]; onay: Kart[]; islem: Kart[]; gorev: Kart[]; iade: Kart[]; gonderilmis: Kart[]; sureUyarilari: Kart[];
  duyurular: { kimlik: string; baslik: string; govde: string | null; zorunlu: boolean; tur?: string; ek_belge_ref?: string | null; ek_surum?: number | null }[]; ozelGunler?: { ad: string; gun: string; tur: string }[]; olaganustu: string | null; okunmamisBildirim: number; okunmamisMesaj: number; toplantilar: { kimlik: string; tpl_kod: string; tpl_ad?: string | null; konu: string; baslangic: string; katilimci?: number }[]; baskanlik?: { kimlik: string; tpl_kod: string; tpl_ad?: string | null; konu: string; baslangic: string; kapanis_bekliyor: boolean; tutanak_var: boolean; katilimci: number }[]; tamamlanan?: { kimlik: string; tur: string; baslik: string; durum: string; kapanma_zamani: string }[]; takvim?: { zaman: string; baslik: string; tur: string; kart?: string; toplanti?: string }[]; vekaletler: { kimlik: string; bitis: string; asil: string; rol: string; hazirlik?: boolean }[];
}

const TZ = 'Europe/Istanbul';
const sonYazi = (s: string) => new Date(s).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ }).replace(',', '');

/** YG-1635: 5 güne kadar saat, üzeri gün. Süresi geçen kırmızı; renk yanıp sönmez. */
/** YG-224, K-139: tedarikçinin sistem erişimi yoksa siparişi hazırlayan ıslak imzalı kabul belgesini kaydeder. */
function SiparisIslakKabul({ kimlik, dosya }: { kimlik: string; dosya: string }) {
  const [g, setG] = useState(''); const [bl, setBl] = useState(''); const [ts, setTs] = useState(''); const [m, setM] = useState('');
  return <details><summary><span className="oz-bas">Tedarikçinin Sistem Erişimi Yok</span><span className="oz-ek">Islak İmzalı Kabul</span></summary><Talimat b="Tedarikçinin Sistem Erişimi Yok" />{m && <div className="not" role="status">{m}</div>}<BelgeSec ad="Islak İmzalı Sipariş Kabulü" bagTuru="Dosya" bagKimligi={dosya} deger={bl} sec={setBl} />
    <label htmlFor={`sik-t-${kimlik}`}>Taahhüt Edilen Teslim Tarihi</label><input id={`sik-t-${kimlik}`} type="date" value={ts} onChange={(e) => setTs(e.target.value)} />
    <label htmlFor={`sik-g-${kimlik}`}>Gerekçe</label><input id={`sik-g-${kimlik}`} value={g} onChange={(e) => setG(e.target.value)} />
    <button className="btn2 kucuk evet" disabled={!g.trim() || !bl || !ts} onClick={() => void istek(`/tedarik-siparisi/${kimlik}/islak-imza-kabul`, { gerekce: g.trim(), belge: bl, teslim: ts }).then(() => setM('Islak imzalı kabul kaydedildi.')).catch((e) => setM(e.message))}>Kabulü Kaydet</button></details>;
}

export function kalan(s: string, simdi = Date.now(), baslangic?: string): { yazi: string; sinif: string; yanip?: string } {
  const ms = new Date(s).getTime() - simdi;
  if (ms < 0) { const dk = Math.ceil(-ms / 60_000); return { yazi: dk >= 48 * 60 ? `${Math.floor(dk / 1440)} Gün ${Math.floor((dk % 1440) / 60)} Saat Geçti` : `${Math.floor(dk / 60)} Saat ${dk % 60} Dakika Geçti`, sinif: 'kirmizi', yanip: 'yanip-gecti' }; } // CEO 11.12.2026: 48 saati aşan gecikme gün ve saatle
  const yanip = ms <= 1_800_000 ? 'yanip-1' : ms <= 3_600_000 ? 'yanip-3' : ms <= 7_200_000 ? 'yanip-5' : undefined; // YG-1606
  if (yanip) return { ...kalanYazi(ms), yanip };
  const r = kalanYazi(ms, new Date(s), simdi);
  // YG-1755: kalan süre toplam sürenin dörtte birine inince sarı olur (kırmızı eşikleri aynen kalır).
  if (baslangic && r.sinif === 'gri') { const top = new Date(s).getTime() - new Date(baslangic).getTime(); if (top > 0 && ms <= top / 4) return { ...r, sinif: 'sari' }; }
  return r;
}
/** YG-1605: 120 saatin üzerinde gün sayısı İstanbul takvim günü değişiminde (00:00) bir azalır. */
const takvimGunu = (d: Date) => Date.parse(`${d.toLocaleDateString('sv-SE', { timeZone: TZ })}T00:00:00Z`) / 86_400_000;
function kalanYazi(ms: number, bitis?: Date, simdi = Date.now()): { yazi: string; sinif: string } {
  const saat = ms / 3_600_000;
  if (saat < 1) return { yazi: `${Math.max(1, Math.ceil(ms / 60_000))} Dakika Kaldı`, sinif: 'kirmizi' };
  if (saat <= 120) return { yazi: `${Math.ceil(saat)} Saat Kaldı`, sinif: saat <= 24 ? 'kirmizi' : 'gri' }; // YG-1755: sarı dörtte bir kuralıyla
  return { yazi: `${bitis ? takvimGunu(bitis) - takvimGunu(new Date(simdi)) : Math.ceil(saat / 24)} Gün Kaldı`, sinif: 'gri' };
}

const ONCELIK: Record<string, string> = { Kritik: 'kirmizi', 'Yüksek': 'turuncu', Normal: 'sari', 'Planlı': 'yesil' }; // YG-035 (K-153): Yüksek turuncu
export const Rozet = ({ s, c, y }: { s: string; c: string; y?: string }) => <em className={`rozet ${s}${y ? ` ${y}` : ''}`}>{c}</em>;
/** YG-1401: boş ekran kullanıcıya ilk adımı gösterir; sayfa verilirse düğme o sayfayı açar. */

/**
 * GMYB-T14 (CEO 21.12.2026): çok rollü kişide kartın hangi rolü adına geldiği küçük rozetle yazar (onay kartında bekleyen makam, işlem ve görev kartında
 * sahip veya üst rol). Bugün sayfası sağlar; bağlam yoksa (tek rollü kişi, başka ekran) rozet çıkmaz.
 */
const KartRolu = createContext<((k: Kart) => string | null) | null>(null);
/** EKSD-32 (CEO 22.12.2026): aynı türden ve aynı başlıklı tekrar eden kartlar tek kartta sayıyla (ör. 4 Gece); en acil olanı gösterilir, kapanınca sıradaki çıkar. */
const TekrarSayisi = createContext<ReadonlyMap<string, number>>(new Map());

/**
 * KRT-2 A (CEO 30.12.2026): kartın ikinci satırı tek satırlık özet (eksik bilgi, sigorta durumu, kısa özet tırnakta); uzun metin üç noktayla kesilir,
 * tam metin üzerine gelince (title) veya dokununca açılır. Rol, tekrar, beklemede, vekâlet ve öncelik rozetleri satırın başında küçük rozettir.
 */
function KartOzet({ k }: { k: Kart }) {
  // KRT-2 C (CEO 30.12.2026): noktalı tek özet satırı yerine 2. satırda yalnız özet (tırnakta, soluk italik, üç noktayla kesilir, tam metin üzerine gelince ve dokununca),
  // 3. satırda tek bilgili küçük çipler (sarı ⚠ eksik, gri sigorta, diğer anahtar bilgiler; en çok 3 çip). Rol, tekrar, vekâlet, beklemede ve öncelik rozetleri çip satırının başında.
  const rolu = useContext(KartRolu)?.(k) ?? null; const tekrar = useContext(TekrarSayisi).get(k.kimlik) ?? 0; const [ac, setAc] = useState(false);
  const parcalar = k.ozet ? kartOzetParcalari(ozetAdli(k.ozet) /* KOD-Ö1: özetteki kayıt ekleri de tür adıyla (parantezle; " · " özeti böler) */) : [];
  const ozet = parcalar.filter((x) => x.tur === 'ozet').map((x) => gosterimDuzeni(x.metin.replace(/^“|”$/g, ''))).join(' · ');
  const cipler = parcalar.filter((x) => x.tur !== 'ozet').slice(0, 3).map((x) => {
    if (x.tur === 'eksik') { const l = x.metin.replace(/^Eksik:\s*/u, '').split(', ').filter(Boolean); return { s: 'sari', c: `⚠ ${l.length} Eksik`, t: l.join(', '), l }; }
    return { s: x.tur === 'sigorta' ? 'gri' : 'lac', c: x.metin, t: x.metin, l: undefined as string[] | undefined };
  });
  const hat = k.hatirlatma_zamani && k.hatirlatan_rol && !k.yukseltme ? `${k.hatirlatan_rol} hatırlattı` : null; // ESK-1 A: sahibin kartında vurgulu not
  const rozet = tekrar > 1 || rolu || k.beklemede || k.vekaleten || hat || (k.oncelik && k.oncelik !== 'Normal');
  if (!ozet && !rozet && !cipler.length) return null;
  return <>
    {ozet && <div className={`kart-ozet${ac ? ' ko-acik' : ''}`}><span className="ko-metin ko-ozet" title={ozet} role="button" tabIndex={0} aria-expanded={ac} aria-label={`Kart özeti: ${ozet}`} onClick={() => setAc(!ac)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAc(!ac); } }}>“{ozet}”</span></div>}
    {/* NET-1 D (CEO 30.12.2026): eksik bilgi tek gruplu sarı blok: başlık ve madde işaretli alanlar aynı kutuda (en çok 3, sonra +n diğer); diğer bilgi çipleri ayrı satırda, nötr. */}
    {(() => { const e = cipler.find((x) => x.l)?.l ?? []; return e.length > 0 && <EksikBlok alanlar={e} />; })()}
    {(rozet || cipler.some((x) => !x.l)) && <div className="kart-cipler">
      {hat && <Rozet s="turuncu" c={hat} />}{tekrar > 1 && <Rozet s="kirmizi" c={`${tekrar} ${/Yedek/u.test(k.tur) ? 'Gece' : 'Kez'}`} />}{rolu && <Rozet s="lac kart-rol" c={rolu} />}{k.vekaleten && <Rozet s="gri" c="Vekâleten" />}{k.beklemede && <Rozet s="sari" c="Beklemede" />}{k.oncelik && k.oncelik !== 'Normal' && <Rozet s={ONCELIK[k.oncelik] ?? 'gri'} c={k.oncelik} />}
      {cipler.filter((x) => !x.l).map((x) => <span key={x.c} className={`kart-cip kc-${x.s}`} title={x.t}>{x.c}</span>)}
    </div>}
  </>;
}
/** KRT-2 C: tamamı büyük harfle yazılmış özet yalnız gösterimde cümle düzenine çevrilir (veri değişmez). */
// K35 (U1-023): rakam içeren sözcükler (dosya ve iş emri numaraları, LGM-2026-12-0166) küçültülmez.
// U2-044 (K37): para birimi ve kısaltmalar (EUR, TL, KDV…) küçültülmez ("5.390,00 eur" yazılmaz).
const KISALTMA = new Set(['EUR', 'TL', 'USD', 'GBP', 'KDV', 'LGM', 'IBAN', 'SGK', 'ISG', 'İSG']);
const gosterimDuzeni = (x: string) => (/\p{L}/u.test(x) && x === x.toLocaleUpperCase('tr') ? x.split(/(\s+)/).map((s, i) => (/\d/.test(s) || KISALTMA.has(s.replace(/[.,;:·]/g, '')) ? s : i === 0 ? s.charAt(0) + s.slice(1).toLocaleLowerCase('tr') : s.toLocaleLowerCase('tr'))).join('') : x);

/** KRT-2 A: başlık satırının sağında tek durum: gecikmişse kırmızı "⏱ n gün gecikti" (24 saatten azsa "n sa gecikti"), değilse "Son: gg.aa ss:dd"; son tarih yoksa hiçbiri. */
/** SDE-1: yalin verilirse "Son:" öneki yazılmaz (Sıradaki İşlerim listesinin Son Tarih sütunu). */
function KartSonDurum({ k, yalin = false }: { k: Kart; yalin?: boolean }) {
  useSaat(60_000);
  if (!k.son_zaman) return null;
  const t = new Date(k.son_zaman); if (Number.isNaN(t.getTime())) return null;
  const gecen = Date.now() - t.getTime(); const tam = sonYazi(k.son_zaman);
  if (k.gecikmis || gecen > 0) { const sa = Math.max(1, Math.floor(Math.max(gecen, 0) / 3_600_000)); const y = sa >= 24 ? `${Math.floor(sa / 24)} gün` : `${sa} sa`;
    return <span className="kart-son ks-gec" title={`Son Tarih: ${tam}${k.sure_notu ? ` · ${k.sure_notu}` : ''}`}><span aria-hidden="true">⏱ </span>{y} gecikti</span>; }
  const kisa = t.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: TZ }).replace(',', '');
  return <span className={`kart-son${-gecen <= 24 * 3_600_000 || k.yaklasan ? ' ks-yakin' : ''}`} title={`Son Tarih: ${tam}${k.sure_notu ? ` · ${k.sure_notu}` : ''}`}>{yalin ? kisa : <>Son: {kisa}</>}</span>;
}

function KartUst({ k, sayac = true }: { k: Kart; sayac?: boolean }) {
  // KRT-2 A (CEO 30.12.2026; KRT-1 düzenini değiştirir): 1. satır "dosya no · iş adı" sola yaslı, sağda tek durum (gecikme veya son tarih); Açık ve ayrı Gecikmiş rozeti yok.
  // 2. satır tek satırlık özet (KartOzet). Dosya numarası tıklanınca dosya özeti açılır (CEO 14.12.2026).
  const rozetler = sayac && k.son_zaman ? <span className="kart-durum"><KartSonDurum k={k} /></span> : null;
  return (
    <><span id={`kart-${k.kimlik}`} className="kart-capa" aria-hidden="true" />
      <div className="kart-bas">{(() => { const b = kartBaslik(k.baslik); const m = /^(LGM-\d{4}-\d{2}-\d{4})(?: · (.*))?$/.exec(b);
        return m ? <DosyaOzetAc no={m[1]!} ek={m[2] ?? null}>{rozetler}</DosyaOzetAc> : <div className="ust2"><b>{noBolme(b)}</b>{rozetler}</div>; })()}</div>
      <KartOzet k={k} />
    </>
  );
}

/** YG-1592, YG-1593: sipariş onayında sistem kontrolleri ve tutara göre son onay makamı. */
/** YG-1584: nöbet çizelgesi onay ekranı; vardiyalar ve kontroller. */
function NobetCizelgesiAyrinti({ id }: { id: string }) {
  const [v, setV] = useState<{ donem: string; surum: number; vardiyalar: { katman: string; ad_soyad: string; baslangic: string; bitis: string }[]; kontroller: { ad: string; sonuc: boolean; aciklama: string }[] } | null>(null); const [ac, setAc] = useState(false);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/is/${id}/nobet-cizelgesi`).then(setV).catch(() => setV(null)); }, [id]);
  if (!v) return null;
  const z = (x: string) => tarihSaat(x);
  return <div className="tam"><KontrolListesi etiket="Nöbet Çizelgesi Kontrolleri" kontroller={v.kontroller} olumsuz="hata" />
    <button className="btn2 kucuk" onClick={() => setAc(!ac)}>{ac ? 'Vardiyaları Gizle' : `Vardiyaları Göster (${v.vardiyalar.length})`}</button>
    {ac && <VardiyaTablosu satirlar={v.vardiyalar.map((x) => ({ katman: x.katman, kisi: x.ad_soyad, aralik: `${z(x.baslangic)} – ${z(x.bitis)}` }))} />}</div>;
}

function SiparisKontrolleri({ id }: { id: string }) {
  const [v, setV] = useState<{ kdvHaric: number; sonMakam: string | null; kontroller: { ad: string; sonuc: boolean; aciklama: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/is/${id}/siparis-kontrolleri`).then(setV).catch(() => setV(null)); }, [id]);
  if (!v) return null;
  return <><KontrolListesi etiket="Sipariş Kontrolleri" kontroller={v.kontroller} olumsuz="uyari" />{v.sonMakam && <div className="kart-meta"><span className="km"><em>Son Onay Makamı (Tutara Göre)</em>{v.sonMakam}</span></div>}</>;
}

/** YG-1389: tek karar ekranında risk bazlı kısa kontrol listesi; yalnız ilgili maddeler gösterilir. */
function KararKontrolleri({ id }: { id: string }) {
  const [v, setV] = useState<{ kontroller: { ad: string; sonuc: boolean; aciklama: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/is/${id}/karar-kontrolleri`).then(setV).catch(() => setV(null)); }, [id]);
  if (!v?.kontroller.length) return null;
  return <KontrolListesi etiket="Karar Kontrolleri" kontroller={v.kontroller} olumsuz="uyari" />;
}



/** YG-1637: ara kademe Onaya Gönder, son makam Onayla / Reddet; iade ve ret gerekçelidir. F4: keşif paketi ekranında parasal onay (üçüncü imza) aynı kartla verilir. */
/** K33 (U1-082): onay kartında karardan sonra kart kalkar; sonuç tek cümleyle bildirilir (ödeme talimatında ödemenin nereye geçtiği yazılır). */
function kararSonucu(k: Kart, karar: string): string {
  const ad = kartBaslik(k.baslik); const son = k.kademe_sayisi == null || k.kademe + 1 >= k.kademe_sayisi;
  if (karar === 'Onayla') return k.tur === 'Firma Ödeme Talimatı' && son ? `Ödeme talimatı onaylandı: ${ad}. Ödeme, Muhasebe ve Finans Uzmanının Ödeme Hazırlığı listesine geçti.` : son ? `Onaylandı: ${ad}.` : `Onayınız kaydedildi: ${ad}. Sıradaki onay makamına gitti.`;
  if (karar === 'Onaya Gönder') return `Kontrolünüz kaydedildi: ${ad}. Sıradaki onay makamına gitti.`;
  if (karar === 'Reddet') return `Reddedildi: ${ad}. Hazırlayana bildirildi.`;
  if (karar === 'Gerekçeyle İade Et') return `Gerekçeyle iade edildi: ${ad}. Hazırlayana bildirildi.`;
  return `Kaydedildi: ${ad}.`;
}
export function OnayKarti({ k, yenile }: { k: Kart; yenile: () => void }) {
  const [gerekce, setGerekce] = useState(''); const [acik, setAcik] = useState<'iade' | 'ret' | null>(null); const [hata, setHata] = useState(''); const [mesgul, setMesgul] = useState(false);
  const son = k.kademe === k.kademe_sayisi - 1;
  // EKS-6 (CEO 19.12.2026, R01): Muhasebe ve Finans Uzmanı onay vermez; kart MF Uzmanı makamındaysa son onay düğmeleri (Onayla, Reddet) gösterilmez.
  // Aynı kişinin başka bir makamındaki kartta (ör. Ticari İşler Direktörü vekâleti) düğmeler görünür. Sunucu kuralı değişmedi (EKS6-T1).
  const mfSon = son && mfMakami(k);
  // YG-1649: dış kullanıcı hesap kurtarmasında makam "Teyit Et" / "Gerekçeyle İade Et" kullanır.
  const teyit = k.tur === 'Hesap Kurtarma Teyidi';
  // EKS-8 (KLT-1): ortak kararda makamlar ayrışınca Genel Müdür Yardımcısına açılan karar kartı; iki makamın kararı kartta görünür, karar Onayla veya gerekçeli Reddet'tir.
  const anlasmazlik = ANLASMAZLIK_KARTLARI.includes(k.tur);
  const [kod, setKod] = useState(''); const [kodIste, setKodIste] = useState(false); // YG-222
  const [donus, setDonus] = useState(''); // YG-153
  // SDL-M2 (CEO 31.12.2026): banka hesabı onayında geri arama teyidi ayrı görev değil, bu kartta zorunlu alandır.
  const banka = k.tur === 'Banka Hesabı Onayı' && son; const [ga, setGa] = useState({ arananNumara: '', arananKisi: '', aramaZamani: '' });
  const ver = async (karar: string, g?: string) => {
    setHata(''); setMesgul(true);
    try { await istek(`/is/${k.kimlik}/karar`, { karar, gerekce: g, kod: kod || undefined, alanlar: banka && karar === 'Onayla' ? { ...ga, aramaZamani: ga.aramaZamani ? new Date(ga.aramaZamani).toISOString() : '' } : undefined, donulecekKademe: karar === 'Gerekçeyle İade Et' && donus !== '' ? Number(donus) : undefined }); window.dispatchEvent(new CustomEvent('anlik-ileti', { detail: { metin: kararSonucu(k, karar) } })); yenile(); } catch (e) { setHata((e as Error).message); setKodIste(/doğrulama kodunu/.test((e as Error).message)); setMesgul(false); }
  };
  return (
    <div className={`ozet kart-sol${k.gecikmis ? ' kart-gec' : ''}`}>
      <KartUst k={k} />
      <NedenBaglantisi tur={k.tur} />{/* YG-1387 */}
      {/* CEO 15.12.2026: onay kartından incelenecek kayda (rapor, teklif vb.) tek tuşla gidilir; kayıt dosya ekranında açılır. */}
      {kartDosyaNo(k) && <div className="dugmeler"><KayitDugmesi k={k} /></div>}
      <OnayYolu k={k} /><div className="kart-meta">{k.hazirlayan_adi && <span className="km"><em>Hazırlayan</em>{k.hazirlayan_adi}</span>}</div>{/* CEO 11.12.2026 */}
      {k.arz_notlari && <Aciklama>{`Önceki Onay Adımlarının Notları: ${ay(k.arz_notlari)}`}</Aciklama>}
      {k.tur === 'Tedarik Siparişi' ? <SiparisKontrolleri id={k.kimlik} /> : <KararKontrolleri id={k.kimlik} />}
      {k.tur === 'Nöbet Çizelgesi' && <NobetCizelgesiAyrinti id={k.kimlik} />}
      {anlasmazlik && k.nesne_kimligi && <OrtakKararAyrinti nesne={k.nesne_kimligi} />}
      {banka && !acik && <fieldset className="rol-secim"><legend>Geri Arama Teyidi (Zorunlu)</legend>
        <div className="yan"><label htmlFor={`ga-n-${k.kimlik}`}>Aranan Numara</label><input required id={`ga-n-${k.kimlik}`} inputMode="tel" value={ga.arananNumara} onChange={(e) => setGa({ ...ga, arananNumara: e.target.value })} />
        <label htmlFor={`ga-k-${k.kimlik}`}>Aranan Kişi</label><input required id={`ga-k-${k.kimlik}`} value={ga.arananKisi} onChange={(e) => setGa({ ...ga, arananKisi: e.target.value })} />
        <label htmlFor={`ga-z-${k.kimlik}`}>Arama Zamanı</label><input required id={`ga-z-${k.kimlik}`} type="datetime-local" value={ga.aramaZamani} onChange={(e) => setGa({ ...ga, aramaZamani: e.target.value })} /></div>
        <div className="not">Sicildeki kayıtlı numaradan arayınız; e-posta teyit yerine geçmez.</div></fieldset>}
      {hata && <div className="hata" role="alert">{hata}</div>}
      {kodIste && <><label htmlFor={`kd-${k.kimlik}`}>Doğrulama Kodu</label><input id={`kd-${k.kimlik}`} inputMode="numeric" autoComplete="one-time-code" value={kod} onChange={(e) => setKod(e.target.value)} /><OnayKoduYardim yaz={setKod} /></>}
      {acik ? (
        <div className="gerekce">
          <label htmlFor={`g${k.kimlik}`}>{acik === 'iade' ? 'İade Gerekçesi' : 'Red Gerekçesi'}</label>
          <textarea required id={`g${k.kimlik}`} rows={2} value={gerekce} onChange={(e) => setGerekce(e.target.value)} placeholder="[Gerekçe]" />
          {acik === 'iade' && k.kademe > 0 && <><label htmlFor={`dk-${k.kimlik}`}>Geri Dönülecek Aşama</label><select id={`dk-${k.kimlik}`} value={donus} onChange={(e) => setDonus(e.target.value)}><option value="">Hazırlayan (düzeltme için)</option>{Array.from({ length: k.kademe }, (_, n) => <option key={n} value={n}>{`${n + 1}. Adım · ${k.zincir_adlari?.[n] ?? 'Onay Makamı'}`}</option>)}</select></>}
          {acik === 'iade' && <div className="not">{donus === '' ? 'Kayıt, yazdığınız gerekçeyle hazırlayana düzeltilmek üzere geri döner.' : `Kayıt, gerekçenizle ${k.zincir_adlari?.[Number(donus)] ?? `${Number(donus) + 1}. adım`} makamına geri döner.`}</div>}
          <div className="dugmeler">
            <button className="btn hayir" disabled={mesgul || !gerekce.trim()} onClick={() => void ver(acik === 'iade' ? 'Gerekçeyle İade Et' : 'Reddet', gerekce)}>{acik === 'iade' ? 'Gerekçeyle İade Et' : 'Reddet'}</button>
            <button className="btn2" onClick={() => { setAcik(null); setGerekce(''); }}>Vazgeç</button>
          </div>
        </div>
      ) : (
        <>
          {!son && <div className="not">Gönderilecek: <b className="koyu">{k.sonraki_rol}</b></div>}
          {!son && <><label htmlFor={`an-${k.kimlik}`}>Not <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id={`an-${k.kimlik}`} value={gerekce} onChange={(e) => setGerekce(e.target.value)} /></>}
          {mfSon && <Aciklama>Bu kaydın onayı Direktör veya Genel Müdür Yardımcısındadır; Muhasebe ve Finans Uzmanı onay vermez.</Aciklama>}
          <div className="dugmeler">
            {mfSon ? null : son ? <button className="btn evet" disabled={mesgul || (banka && (!ga.arananNumara.trim() || !ga.arananKisi.trim() || !ga.aramaZamani))} onClick={() => void ver('Onayla')}>{teyit ? 'Teyit Et' : 'Onayla'}</button> : <button className="btn evet" disabled={mesgul} onClick={() => void ver('Onaya Gönder', gerekce.trim() || undefined)}>{k.tur === 'Masraf Fişi' ? 'Uygundur' : 'Onaya Gönder'}</button>}
            {son && !teyit && !mfSon && <button className="btn hayir" onClick={() => setAcik('ret')}>Reddet</button>}
            {!anlasmazlik && <button className="btn2 hayir" onClick={() => setAcik('iade')}>Gerekçeyle İade Et</button>}
          </div>
        </>
      )}
    </div>
  );
}

/** EKS-8: kalite_ortak.ts ANLASMAZLIK_KARTI ile aynı. */
const ANLASMAZLIK_KARTLARI = ['A Sınıfı Serbest Bırakma Anlaşmazlığı', 'Kritik Uygunsuzluk Kararı Anlaşmazlığı', 'A Sınıfı Serbest Bırakma Direktör Makamı Kararı']; // EKS8-T7: DEVIR_KARTI
/** KSF-2: yalnız kendi işlemiyle kapanan görev kartları (is_motoru.ts ISLEMLE_KAPANIR); Tamamlandı düğmesi gösterilmez, yönlendirme yazılır. */
const ISLEMLE_KAPANIR: Record<string, string> = { 'Keşif Paketi Kontrolü': 'Bu kart, keşif paketi onaylanınca ya da firmaya iade edilince kendiliğinden kapanır. Kontrole Git ile paketi açıp Onayla ya da Firmaya İade Et deyiniz.' /* K35 (U1-024) */, 'Keşif Planı Onayı': 'Bu kart, keşif planı onaylanınca kendiliğinden kapanır. Dosyanın Keşif bölümünde Planı Onayla düğmesini kullanınız.', /* U2-002 (K37): iş kartları işin kendisi yapılınca kapanır; elle Tamamlandı ile kapanırsa iş sahipsiz kalıyordu */ 'İşe Başlama Kontrolü': 'Bu kart, iş emrinde Başlanabilir ya da gerekçeyle Koşullu Başlanabilir seçilince kendiliğinden kapanır. İşe Başlamaya Git ile iş emrini açıp kararınızı veriniz.', 'Hakediş Doğrulama': 'Bu kart, hakediş doğrulanınca ya da gerekçeyle iade edilince kendiliğinden kapanır. Hakedişe Git ile hakedişi açıp Doğrula ya da Gerekçeyle İade Et deyiniz.', 'Teknik Kabul': 'Bu kart, Teknik Kabul verilince kendiliğinden kapanır. Teknik Kabule Git ile Teknik Kabul ekranını açınız.', 'Fatura ve Tahsilat': 'Bu kart, fatura ve tahsilat kaydedilip tahsilat tamamlanınca kendiliğinden kapanır. Faturaya Git ile Ödeme ve Fatura bölümünü açınız.', 'Firma Ödemesi': 'Bu kart, ödeme Ödendi olarak kaydedilince kendiliğinden kapanır. Ödemeye Git ile ödemeyi açınız.' };
/** U2-030 (K37): ZK-1 sonrası Zorluk Katsayısı Bekleyenler kapalı. */
const ZORLUK_BEKLEYENLER = false as boolean;
const INCELEME = ['Aylık İSG Göstergeleri', 'Aylık Destek İstatistiği', 'Haftalık Uygunsuzluk Süre Raporu', 'Firma Kapsama Raporu', 'Örnek Geri Yükleme Testi Sonucu', 'Ayrıcalıklı Erişim İncelemesi Sonucu', 'Üç Aylık Karne Özeti Sonucu']; // YG-1694: is_motoru.ts INCELEME_TURLERI
/** YG-442: kendi portalını kullanan sigortacı için paket indirilir, yükleme referansı kaydedilince görev kapanır. */
function SigortaPortalYukleme({ id, yenile }: { id: string; yenile: () => void }) {
  const [v, setV] = useState<{ teklif: string; dosya: string; teklif_no: string; portal_adresi: string | null } | null>(null); const [ref, setRef] = useState(''); const [m, setM] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>(`/is/${id}/sigorta-portal`).then(setV).catch(() => setV(null)); }, [id]);
  if (!v) return null;
  return <div className="tam">{m && <div className="hata" role="alert">{m}</div>}
    <div className="not"><a href={`/api/dosya/${v.dosya}/sigorta-portal-paketi?teklif=${v.teklif}`} target="_blank" rel="noreferrer">Portal Paketini İndir ({v.teklif_no})</a>{v.portal_adresi ? <> · <a href={v.portal_adresi} target="_blank" rel="noreferrer">Sigorta Portalı</a></> : null}</div>
    <label htmlFor={`spy-${id}`}>Portal Kayıt Referansı</label><input required id={`spy-${id}`} value={ref} onChange={(e) => setRef(e.target.value)} />
    <button className="btn2 kucuk birincil" disabled={!ref.trim()} onClick={() => void istek(`/dosya/${v.dosya}/sigorta-portal-yukleme`, { teklif: v.teklif, referans: ref }).then(yenile).catch((e) => setM((e as Error).message))}>Yüklemeyi Kaydet</button></div>;
}

/**
 * CEO 15.12.2026: "Kademe 1 / 2" yerine onay yolu rol adlarıyla adım adım gösterilir: tamamlanan adımlar onay işaretli, bekleyen adım vurgulu, sıradakiler gri.
 * Tüm onay kartlarında (Sıradaki İşlerim listesindeki Onay satırları, Onaya Gönderdiklerim) aynı bileşen kullanılır.
 */
function OnayYolu({ k }: { k: Kart }) {
  const adlar = k.zincir_adlari?.length ? k.zincir_adlari : Array.from({ length: k.kademe_sayisi }, (_, n) => `${n + 1}. Onay Makamı`);
  if (!adlar.length) return null;
  return <div className="onay-yolu"><span className="oy-et">Onay Yolu</span><ol>{adlar.map((a, n) => { const d = n < k.kademe ? 'tamam' : n === k.kademe ? 'simdi' : 'sirada';
    return <li key={n} className={`oy-${d}`}><span className="oy-no" aria-hidden="true">{d === 'tamam' ? '✓' : n + 1}</span><span>{a}{d === 'simdi' && <em> (Şu An Burada)</em>}{d === 'tamam' && <span className="gizli"> (Tamamlandı)</span>}</span></li>; })}</ol></div>;
}

/** CEO 15.12.2026: karttan ilgili kayda (rapor, teklif vb.) giden düğme; kayıt dosya ekranında açılır. duzenle: iade edilen kayıtta düzeltme için. */
function KayitDugmesi({ k, duzenle = false }: { k: Kart; duzenle?: boolean }) {
  const no = kartDosyaNo(k); if (!no) return null;
  const ad = /Rapor/.test(k.tur) ? 'Raporu' : /Teklif/.test(k.tur) ? 'Teklifi' : /Fiş/.test(k.tur) ? 'Fişi' : 'Kaydı';
  // U1-044 (K33): fiyat teklifi onayında düğme teklifin PDF'ini yeni sekmede açar (dosyaya gitmez).
  if (!duzenle && k.tur === 'Fiyat Teklifi' && k.nesne_turu === 'Teklif' && k.nesne_kimligi) return <a className="btn2" href={`/api/teklif/${k.nesne_kimligi}/onizleme`} target="_blank" rel="noreferrer">Teklifi Görüntüle</a>;
  return <button type="button" className="btn2" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: no }))}>{ad} {duzenle ? 'Düzenle' : 'Görüntüle'}</button>;
}

/** Dosya numarası taşımayan görev kartında işin yapıldığı Bugün bölümü (kart sahibi yanıtlar). */
const BOLUM_HEDEFI: Record<string, string> = { 'Şikâyet Teknik Görüş Talebi': 'Şikâyet Teknik Görüş Talepleri', 'İç Denetim Kanıt Talebi': 'Kanıt Talepleri', 'Eksik Kontrol Kayıtları': 'Eksik Kontrol Kayıtları', 'Kalite Verisi Doğrulama': 'Kalite Kontrol Listesi', 'Kalite Kontrol Listesi': 'Kalite Kontrol Listesi', 'Marka/Model Toplu Onayı': 'Marka/Model Toplu Onayı' };
/** Kart başlığındaki dosya numarası (LGM-YYYY-AA-NNNN); yoksa null. */
const kartDosyaNo = (k: Kart) => /^LGM-\d{4}-\d{2}-\d{4}/.exec(k.baslik)?.[0] ?? null;

/** KRT-1: kartın gerçek bir hedefi (sayfa, bölüm veya dosya) var mı; KartHedefDugmesi ile aynı kural. */
const kartHedefiVar = (k: Kart) => { if (INCELEME.includes(k.tur)) return false; const h = KART_HEDEFI[k.tur]; const no = kartDosyaNo(k) ?? k.dosya_no ?? null;
  return Boolean((k.nesne_turu === 'Talep' && k.nesne_kimligi && h?.[1] === 'Açılış Bekleyen İhbarlar') || (h && (h[0] !== 'dosya' || no)) || no || BOLUM_HEDEFI[k.tur]); };
/** CEO 16.12.2026: kartın işleminin yapılacağı yere götüren düğme (kart türüne göre sayfa ve bölüm; dosyalı işte dosyanın ilgili bölümü). */
/** U4 (K39): kartın hedefi düğmesiz işlev olarak; Sıradaki İşlerim satırının düğmesi kartı açmadan doğrudan işe gider (ara "Aç" adımı yok). */
export function kartHedefi(k: Kart): { ad: string; tikla: () => void } | null {
  if (INCELEME.includes(k.tur)) return null;
  const h = KART_HEDEFI[k.tur]; const no = kartDosyaNo(k) ?? k.dosya_no ?? null;
  // Talep henüz dosya değildir; arama yerine ihbar ekranı açılır.
  if (k.nesne_turu === 'Talep' && k.nesne_kimligi && h?.[1] === 'Açılış Bekleyen İhbarlar') return { ad: h[2], tikla: () => ihbaraGit(k.nesne_kimligi!) };
  if (h && (h[0] !== 'dosya' || no)) return { ad: h[2], tikla: () => { if (k.tur === 'Firma Ek İş Bildirdi') { try { sessionStorage.setItem('yatonet_ie_tur', 'KN'); sessionStorage.setItem('yatonet_ie_kapsam', (k.ozet ?? '').split(' · Ek kapsam')[0]!); } catch { /* depo kapalı */ } } /* TST2-17: kapsam firmanın ek iş açıklamasıyla gelir */ konumaGit(h[0], h[1], no); } }; // DMO-8: ek keşif iş emri türü hazır seçilir
  if (no) return { ad: 'Dosyaya Git', tikla: () => window.dispatchEvent(new CustomEvent('dosya-git', { detail: no })) };
  return null;
}
function KartHedefDugmesi({ k }: { k: Kart }) {
  const g = kartHedefi(k);
  if (g) return <button type="button" className="btn2 git" onClick={g.tikla}>{g.ad}</button>;
  if (!INCELEME.includes(k.tur) && BOLUM_HEDEFI[k.tur]) return <BolumeGit bolum={BOLUM_HEDEFI[k.tur]!}>İşlemi Yap</BolumeGit>;
  return null;
}

// K32 (U1-063, U1-067; SDL-4): zorunlu formlar hiçbir adımı bekletmez; Bugün'de "Bekleyen Formlar" satırı gösterilmez, durum Dosya sayfasındaki Zorunlu Formlar bölümündedir.

function IslemKarti({ k, yenile }: { k: Kart; yenile: () => void }) {
  const [hata, setHata] = useState(''); const [er, setEr] = useState<{ yeniSon: string; gerekce: string } | null>(null);
  return (
    <div className={`ozet kart-sol${k.gecikmis ? ' kart-gec' : ''}`}>
      <KartUst k={k} />
      {/* KRT-2 A: Vekâleten rozeti özet satırında. BGN-2: vekâlet verenin kişiye verilmiş kartı */}
      {hata && <div className="hata" role="alert">{hata}</div>}
      {k.tur === 'Sigorta Portalına Yükleme' && <SigortaPortalYukleme id={k.kimlik} yenile={yenile} />}
      {INCELEME.includes(k.tur) && <Aciklama>İncelediğiniz kayda geçer; gönderen kişiye bilgi gider.</Aciklama>}{ISLEMLE_KAPANIR[k.tur] && <div className="not">{ISLEMLE_KAPANIR[k.tur]}</div>}
      {/* CEO 15.12.2026: işlem gerektiren kartta işin yapılacağı yere götüren düğme. KRT-1 (CEO 24.12.2026): kartın altında tek eylem düğmesi (kartın gerçek hedefi); Tamamlandı ve Ertele sade bağlantı olarak sağda kalır. */}
      <div className="dugmeler kart-eylem">{INCELEME.includes(k.tur) ? <button className="btn2 evet" title="İncelediğiniz kayda geçer; gönderen kişiye bilgi gider." onClick={() => void istek(`/is/${k.kimlik}/karar`, { karar: 'İncelendi' }).then(yenile).catch((e) => setHata(e.message))}>İncelendi Olarak Kaydet</button> : kartHedefiVar(k) ? <KartHedefDugmesi k={k} /> : !ISLEMLE_KAPANIR[k.tur] && <button className="btn2 evet cerceve" onClick={() => void istek(`/is/${k.kimlik}/karar`, { karar: 'Tamamlandı' }).then(yenile).catch((e) => setHata(e.message))}>Tamamlandı</button>}<span className="kart-ikincil">{!INCELEME.includes(k.tur) && kartHedefiVar(k) && !ISLEMLE_KAPANIR[k.tur] && <button type="button" className="hayalet evet" onClick={() => void istek(`/is/${k.kimlik}/karar`, { karar: 'Tamamlandı' }).then(yenile).catch((e) => setHata(e.message))}>Tamamlandı</button>}<button type="button" className="hayalet ertele" aria-expanded={Boolean(er)} onClick={() => setEr(er ? null : { yeniSon: '', gerekce: '' })}>Ertele</button></span></div>
      {er && <div className="tam"><label htmlFor={`er-s-${k.kimlik}`}>Yeni Son Tarih</label><input required id={`er-s-${k.kimlik}`} type="datetime-local" value={er.yeniSon} onChange={(e) => setEr({ ...er, yeniSon: e.target.value })} /><label htmlFor={`er-g-${k.kimlik}`}>Gerekçe</label><input required id={`er-g-${k.kimlik}`} value={er.gerekce} onChange={(e) => setEr({ ...er, gerekce: e.target.value })} /><button className="btn2 kucuk birincil" disabled={!er.yeniSon || !er.gerekce.trim()} onClick={() => void istek(`/is/${k.kimlik}/ertele`, { yeniSon: new Date(er.yeniSon).toISOString(), gerekce: er.gerekce }).then(yenile).catch((e) => setHata(e.message))}>Ertelemeyi Kaydet</button></div>}
    </div>
  );
}

/** YG-1631: 7 günlük plan İK modülüyle dolar; o zamana kadar gün şeridi boş görünür. */
/** YG-1631: 7 günlük planlanan konum; veri kişinin konum planından (görev, izin, saha) gelir. */
/** YG-1369: çevrim dışı kayıt çakışmaları; süreç sahibi platform kaydını esas alır veya cihaz kaydını uygular. */
/** EKS-2: kutu, yüklediği kayıt sayısını Bugün sayfasının Sıradaki Adımınız kartına bildirir. */
const useBildir = (n: number, varsa?: (n: number) => void) => useEffect(() => { varsa?.(n); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

function CevrimDisiCakismalar() {
  const [l, setL] = useState<{ kimlik: string; gonderen: string; dosya_no: string | null; yat_adi?: string | null; zaman: string }[]>([]); const [n, setN] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/mobil/cakismalar').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (l.length === 0) return m ? <div className="not" role="status">{m}</div> : null;
  const karar = (k: string, karar: string) => void istek(`/mobil/cakisma/${k}/karar`, { karar, gerekce: n[k] ?? '' }).then(() => { setM('Karar kaydedildi.'); return yk(); }).catch((e) => setM(e.message));
  return <>{m && <div className="not" role="status">{m}</div>}{l.map((x) => <div key={x.kimlik} className="kart-sol" data-t="cevrim-disi-cakisma"><b>Çevrim Dışı Kayıt Çakışması · {x.dosya_no ? dosyaEt(x.dosya_no, x.yat_adi) : 'Saha'} · {x.gonderen}</b>
    <Aciklama>{`Kayıt ${ay(tarih(x.zaman))} tarihinde cihazdan geldi; platformdaki kayıt bu arada değişti.`}</Aciklama>
    <label htmlFor={`cd-${x.kimlik}`}>Gerekçe</label><input id={`cd-${x.kimlik}`} value={n[x.kimlik] ?? ''} onChange={(e) => setN({ ...n, [x.kimlik]: e.target.value })} />
    <div className="dugmeler"><button className="btn" disabled={!(n[x.kimlik] ?? '').trim()} onClick={() => karar(x.kimlik, 'Platform Kaydı Esas')}>Platform Kaydını Esas Al</button><button className="btn evet" disabled={!(n[x.kimlik] ?? '').trim()} onClick={() => karar(x.kimlik, 'Cihaz Kaydı Uygulansın')}>Cihaz Kaydını Uygula</button></div></div>)}</>;
}

/** YG-1582, YG-1586, YG-1587: yanıtsız kalıp size yükselen nöbet çağrısı; 15 dakikalık dönüş sayacıyla. */
function YukselenCagri({ varsa }: { varsa?: (n: number) => void }) {
  const [l, setL] = useState<{ kimlik: string; hat: string; arayan: string; telefon: string | null; ozet: string; sorumlu_rol: string; son_zaman: string }[]>([]); const [n, setN] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  useBildir(l.length, varsa);
  const yk = () => istek<typeof l>('/nobet/yukselen-cagrilarim').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (l.length === 0) return m ? <div className="not" role="status">{m}</div> : null;
  return <>{m && <div className="not" role="status">{m}</div>}{l.map((x) => { const kl = kalan(x.son_zaman); return <div key={x.kimlik} className="hata kart-sol" data-t="yukselen-cagri"><div className="ust2"><b>Yükselen Çağrı · {x.hat} Hattı · {x.arayan}</b><Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} /></div>
    <ParcaliSatir metin={`${yz(x.ozet)}${yz(x.telefon ? ` · ${x.telefon}` : '')} · Önceki katman yanıt vermedi; arayana dönmenizi rica ederiz.`} />
    <label htmlFor={`yc-${x.kimlik}`}>Görüşme Notu</label><input id={`yc-${x.kimlik}`} value={n[x.kimlik] ?? ''} onChange={(e) => setN({ ...n, [x.kimlik]: e.target.value })} />
    <div className="dugmeler"><button className="btn evet" disabled={!(n[x.kimlik] ?? '').trim()} onClick={() => void istek(`/nobet/cagri/${x.kimlik}/donus`, { not: n[x.kimlik] }).then(() => { setM('Dönüş kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Döndüm</button></div></div>; })}</>;
}

/**
 * YG-1584: olay yöneticisi olduğunuz açık olaylar; bilgilendirilecek makamlar hatırlatılır.
 * GMYB-T7 (CEO 21.12.2026): kart Acil başlığının altında ve kısadır: olay no, tür, dosya ve bilgilendirilecek makamlar; dosyalı olayda Dosyaya Git.
 * Devralınmamış olayda Olayı Devral düğmesi kartta; süreklilik seviyesi formu Süreklilik Seviyesi düğmesiyle açılır.
 */
type OlayKarti = { kimlik: string; olay_no: string; olay_turu: string; ozet: string; dosya_no: string | null; yat_adi?: string | null; bilgilendir: string[]; ben?: boolean; yonetici?: string | null; sureklilik_seviyesi?: string | null; seviyeler?: string[] };
function OlayYoneticisiKarti({ varsa }: { varsa?: (n: number) => void }) {
  const [l, setL] = useState<OlayKarti[]>([]); const [acik, setAcik] = useState<string | null>(null);
  useBildir(l.length, varsa);
  const yk = () => void istek<OlayKarti[]>('/olay/yoneticisi-oldugum').then(setL).catch(() => setL([]));
  useEffect(yk, []);
  if (l.length === 0) return null;
  return <>{l.map((x) => <div key={x.kimlik} className="hata kart-sol olay-kart" data-t="olay-yoneticisi"><div className="ust2"><b>Olay Yöneticisi: Siz · <span className="dno">{/^LGM-OL-\d+$/.test(x.olay_no) ? x.olay_no : x.olay_turu}</span></b>{/* U2-012 (K37): deneme ya da iç kodlu numara (DNM-…) yerine olay türü */}<Rozet s="kirmizi" c="Acil" /></div>
    {/* CEO 31.12.2026: acil olay kartı ferah: etiketler aynı sütunda, değerler hizalı; bilgilendirilecek makamlar çip */}
    <dl className="ozet-tanim olay-tanim">
      <div className="ot-satir"><dt>Olay Türü</dt><dd>{x.olay_turu}</dd></div>
      {x.dosya_no && <div className="ot-satir"><dt>Dosya</dt><dd>{dosyaEt(x.dosya_no, x.yat_adi)}</dd></div>}
      {x.sureklilik_seviyesi && <div className="ot-satir"><dt>Süreklilik Seviyesi</dt><dd>{x.sureklilik_seviyesi}</dd></div>}
      {x.bilgilendir.length > 0 && <div className="ot-satir"><dt>Bilgilendirilecek</dt><dd><span className="olay-makamlar">{x.bilgilendir.map((m) => <span key={m} className="rozet lac">{m}</span>)}</span></dd></div>}
    </dl>
    <div className="dugmeler">{x.dosya_no && <button type="button" className="btn2 kucuk git" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: x.dosya_no }))}>Dosyaya Git</button>}
      {x.ben && <button type="button" className="btn2 kucuk birincil cerceve" aria-expanded={acik === x.kimlik} onClick={() => setAcik(acik === x.kimlik ? null : x.kimlik)}>Süreklilik Seviyesi</button>}</div>
    {(!x.ben || acik === x.kimlik) && <OlayYonetimi x={x} yenile={yk} />}</div>)}</>;
}

/** YG-264: olayı devralma ve süreklilik seviyesi kaydı. */
function OlayYonetimi({ x, yenile }: { x: { kimlik: string; ben?: boolean; yonetici?: string | null; sureklilik_seviyesi?: string | null; seviyeler?: string[] }; yenile: () => void }) {
  const [s, setS] = useState(x.sureklilik_seviyesi ?? ''); const [m, setM] = useState('');
  const is = (p: Promise<unknown>) => void p.then(() => { setM('Kaydedildi.'); yenile(); }).catch((e) => setM((e as Error).message));
  return <>{m && <div className="not" role="status">{m}</div>}
    <ParcaliSatir metin={`Olay Yöneticisi: ${yz(x.yonetici ?? 'Devralınmadı')}${yz(x.sureklilik_seviyesi ? ` · Süreklilik Seviyesi: ${x.sureklilik_seviyesi}` : '')}`} />
    {!x.ben ? <button className="btn2 kucuk birincil" onClick={() => is(istek(`/olay/${x.kimlik}/devral`, {}))}>Olayı Devral</button>
      : <div className="dugmeler"><label htmlFor={`ss-${x.kimlik}`}>Süreklilik Seviyesi</label><select id={`ss-${x.kimlik}`} value={s} onChange={(e) => setS(e.target.value)}><option value="">Seçiniz</option>{(x.seviyeler ?? []).map((v) => <option key={v}>{v}</option>)}</select>
        <button className="btn2 kucuk birincil" disabled={!s || s === x.sureklilik_seviyesi} onClick={() => is(istek(`/olay/${x.kimlik}/sureklilik`, { seviye: s }))}>Seviyeyi Kaydet</button></div>}</>;
}

/** YG-1579, YG-246: size devredilen ve henüz onaylanmamış nöbet; açık olaylarla birlikte acil kartların üstünde. */
function NobetDevirKarti({ varsa }: { varsa?: (n: number) => void }) {
  const [l, setL] = useState<{ kimlik: string; devreden: string; acik_olaylar: string | null; kontrol_listesi: string[] | null }[]>([]); const [m, setM] = useState('');
  useBildir(l.length, varsa);
  const yk = () => istek<{ bekleyen: typeof l }>('/nobet/devir').then((r) => setL(r.bekleyen)).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (l.length === 0) return m ? <div className="not" role="status">{m}</div> : null;
  return <><Bolum b="Nöbet Devir Kaydı" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div key={x.kimlik} className="hata kart-sol" data-t="nobet-devir-karti"><div className="ust2"><b>{x.devreden} nöbeti size devretti</b><Rozet s="kirmizi" c="Nöbet" /></div>
      {x.acik_olaylar && <Aciklama>{`Açık Olaylar: ${ay(x.acik_olaylar)}`}</Aciklama>}
      {Array.isArray(x.kontrol_listesi) && x.kontrol_listesi.length > 0 && <Aciklama>{`Devredilen: ${ay(x.kontrol_listesi.join(', '))}`}</Aciklama>}
      <div className="dugmeler"><button className="btn evet" onClick={() => void istek(`/nobet/devir/${x.kimlik}/onayla`, {}).then(() => { setM('Nöbet devri onaylandı.'); return yk(); }).catch((e) => setM(e.message))}>Devraldım</button></div></div>)}</>;
}

/** GMYB-T3 (CEO 21.12.2026): Planlanan Konumum tek satır ("Bugün: Merkez Ofis · Yarın: Merkez Ofis"); tatil adı parantezde. */
export function KonumSeridi() { // KNM-1: Bugün sayfasında kullanılmaz
  const [p, setP] = useState<{ tarih: string; konum: string; tatil?: string | null }[]>([]);
  useEffect(() => { void istek<{ tarih: string; konum: string; tatil?: string | null }[]>('/konum-plani/ben').then(setP).catch(() => setP([])); }, []);
  if (!p.length) return null; // EKS-2 (CEO 19.12.2026): boş kutu görünmez; planı girilmemiş kişide şerit gösterilmez
  const gun = (n: number) => { const t = new Date(Date.now() + n * 86_400_000).toLocaleDateString('sv-SE', { timeZone: TZ }); const x = p.find((z) => z.tarih === t); return x ? `${x.konum}${x.tatil ? ` (${x.tatil})` : ''}` : '—'; };
  return <TekSatirBolum b="Planlanan Konumum">{`Bugün: ${gun(0)} · Yarın: ${gun(1)}`}</TekSatirBolum>;
}

/** YG-169: Direktör, GMY ve CEO, sırası gelmeyen işi gerekçeyle öne alabilir; atlanan kademeler bilgilenir. */
/** EKS-3 (CEO 20.12.2026): silsilede bekleyen aynı türden kayıtlar tek satırda sayıyla gruplanır (ör. "Bilgi Değişikliği · 5 Kayıt"); kayıtlar grup açılınca listelenir. */
/** SDE-1: Bugün'de silsile kayıtları Sıradaki İşlerim satırlarındadır; gruplu görünüm başka ekranlar için dışa açık kalır. */
export function SilsileGruplari({ l, yenile }: { l: (Kart & { makam?: string })[]; yenile: () => void }) {
  const gruplar = [...l.reduce((m, k) => m.set(k.tur, [...(m.get(k.tur) ?? []), k]), new Map<string, (Kart & { makam?: string })[]>())];
  return <>{gruplar.map(([tur, kl]) => <details key={tur} className="silsile-grup"><summary><span className="oz-bas">{kodsuz(tur)}</span><span className="oz-ek">{kl.length} Kayıt</span></summary>
    {kl.map((k) => <KademeAtla key={k.kimlik} k={k} yenile={yenile} />)}</details>)}</>;
}

function KademeAtla({ k, yenile }: { k: Kart & { makam?: string }; yenile: () => void }) {
  const [g, setG] = useState(''); const [h, setH] = useState('');
  // EKS-3 (CEO 20.12.2026): kayıt kapalı satırdır; Gerekçe alanı ve Kademeyi Atla düğmesi yalnız kayıt açılınca görünür.
  return <details className="kayit-satir"><summary><span className="oz-bas">{kodsuz(k.baslik)}</span><span className="oz-ek">Şu An: {k.makam}</span></summary>{h && <div className="hata" role="alert">{h}</div>}<label htmlFor={`ka-${k.kimlik}`}>Gerekçe</label><input required id={`ka-${k.kimlik}`} value={g} onChange={(e) => setG(e.target.value)} /><button className="btn2 ertele" disabled={!g.trim()} onClick={() => void istek(`/is/${k.kimlik}/karar`, { karar: 'Kademe Atla', gerekce: g }).then(yenile).catch((x) => setH((x as Error).message))}>Kademeyi Atla</button></details>;
}

/** EKS-2b (CEO 19.12.2026): kartların aciliyet sırası; gecikmiş, sonra öncelik, sonra en yakın son tarih. */
export const aciliyetSirasi = (l: Kart[]) => [...l].sort(kartKarsilastir); // BGN-1: eşitlikte yeni kart önce (kartSirasi.ts)

/**
 * EKS-2b (CEO 19.12.2026): aynı türden kayıtlar tek satırda "<Tür> · n Kayıt" olarak toplanır; satır açılınca en acil 3 kayıt görünür,
 * kalanı Tümünü Göster ile açılır. Tek kayıtlı tür satıra çevrilmez. Kapalı satırın kayıtları çizilmez (sayfa hafif kalır);
 * bildirimden veya Sıradaki Adımınız kartından gelinen kayıt "kart-ac" olayıyla grubunu açar.
 */
export function KayitGrubu<T>({ ad, l, ciz, kimlik, ek, acik = false }: { ad: string; l: T[]; ciz: (x: T) => ReactNode; kimlik?: (x: T) => string; ek?: ReactNode; acik?: boolean }) {
  const [ac, setAc] = useState(acik); const [tum, setTum] = useState(false);
  // GMY Bugün sadeleştirme (CEO 21.12.2026): grup, Sıradaki Adımınız kartı değişince onu izler. Sayfa açılırken acil kutular yüklenmeden seçilen ilk kart grubunu açık bırakıyordu; kart başka kutuya geçince grup kapanır (EKS-2b: yalnız gösterilen işin grubu açık).
  useEffect(() => { setAc(acik); }, [acik]);
  useEffect(() => {
    if (!kimlik) return undefined;
    const f = (e: Event) => { const id = (e as CustomEvent<string>).detail; if (l.some((x) => kimlik(x) === id)) { setAc(true); setTum(true); } };
    window.addEventListener('kart-ac', f); return () => window.removeEventListener('kart-ac', f);
  }, [l, kimlik]);
  if (l.length === 1) return <>{ciz(l[0]!)}</>;
  return <details className="silsile-grup kart-grup" data-sayi={l.length} open={ac} onToggle={(e) => setAc(e.currentTarget.open)}>
    <summary><span className="oz-bas">{ad}</span><span className="oz-ek">· {l.length} kayıt</span>{ek}</summary>
    {ac && <>{(tum ? l : l.slice(0, 3)).map(ciz)}
      {!tum && l.length > 3 && <div className="grup-tumu"><button type="button" className="btn2 kucuk" onClick={() => setTum(true)}>Tümünü Göster ({l.length})</button></div>}</>}
  </details>;
}

/** EKS-2b: kutudaki iş kartları kart türüne göre gruplanır; grup satırında gecikmiş ve kritik kayıt sayısı rozetle yazar. */
function KartGruplari({ l: l0, ciz, hedef, acik = false }: { l: Kart[]; ciz: (k: Kart) => ReactNode; hedef?: string | null; acik?: boolean }) {
  // EKSD-32: onay dışı kartlarda aynı tür ve başlık tekrarı tek kartta sayılır (onay kartları ayrı kayıt olduğundan birleşmez).
  const tekrar = new Map<string, number>(); const ilkler = new Map<string, Kart>(); const l: Kart[] = [];
  for (const k of aciliyetSirasi(l0)) { const a = k.kategori === 'onay' ? k.kimlik : `${k.tur}|${k.baslik}`; const i = ilkler.get(a); if (i) tekrar.set(i.kimlik, (tekrar.get(i.kimlik) ?? 1) + 1); else { ilkler.set(a, k); l.push(k); } }
  const gruplar = [...aciliyetSirasi(l).reduce((m, k) => { const t = kartBaslik(k.tur); return m.set(t, [...(m.get(t) ?? []), k]); }, new Map<string, Kart[]>())];
  return <TekrarSayisi.Provider value={tekrar}>{gruplar.map(([tur, kl]) => { const gec = kl.filter((k) => k.gecikmis).length; const kri = kl.filter((k) => k.oncelik === 'Kritik').length;
    return <KayitGrubu key={tur} ad={tur} l={kl} ciz={ciz} kimlik={kartKimligi} acik={acik || kl.some((k) => k.kimlik === hedef)}
      ek={<>{gec > 0 && <span className="oz-ek oz-kirmizi">· {gec} gecikmiş</span>}{kri > 0 && <span className="oz-ek oz-kirmizi">· {kri} kritik</span>}</>} />; })}</TekrarSayisi.Provider>;
}
const kartKimligi = (k: Kart) => k.kimlik;

/**
 * ESK-1 A (CEO 30.12.2026): Gecikmiş Dosya İşleri yalnız bilgidir (işlem kart sahibinde); ortak bilgi görünümüyle. Satırda Dosyaya Git (kartın hedef bölümü varsa oraya)
 * ve Sorumluya Hatırlat (kart başına 24 saatte bir; sonra "Hatırlatıldı (saat)") küçük bağlantılardır.
 */
/** SDE-1: ic verilirse kutu çizilmez; Sıradaki İşlerim satırı açılınca yalnız satırın düğmeleri (Dosyaya Git, Sorumluya Hatırlat) ve bilgi satırı görünür. */
function GecikmisDosyaIsleri({ l, id, ic = false }: { l: Kart[]; id?: string; ic?: boolean }) {
  const [h, setH] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const roller = [...new Set(l.map((k) => k.sahip_rol_adi).filter((x): x is string => Boolean(x)))];
  const saat = (z: string) => new Date(z).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: TZ }).replace(',', '');
  const git = (k: Kart) => { const no = kartDosyaNo(k) ?? k.dosya_no ?? null; const hd = KART_HEDEFI[k.tur]; if (no) { if (hd && hd[0] === 'dosya') konumaGit('dosya', hd[1], no); else window.dispatchEvent(new CustomEvent('dosya-git', { detail: no })); } };
  const hatirlat = (k: Kart) => { setM(''); void istek<{ hatirlatma: string }>(`/is/${k.kimlik}/hatirlat`, {}).then((r) => setH({ ...h, [k.kimlik]: r.hatirlatma })).catch((e) => { const z = (e as { hatirlatma?: string }).hatirlatma; if (z) setH({ ...h, [k.kimlik]: z }); setM((e as Error).message); }); };
  const govde = <>
    {m && <div className="hata" role="alert">{m}</div>}
    {/* Bugün sadeleştirme (CEO 30.12.2026): tablo yerine KRT-2 kartlarıyla aynı dilde sıkı satırlar: solda iş adı, altında "İşlem: rol" ve gecikme durumu; sağda Dosyaya Git ve Sorumluya Hatırlat. */}
    <ul className="gecikmis-satirlar">{l.map((k) => { const z = h[k.kimlik] ?? k.hatirlatma_zamani ?? null; const yeni = z && Date.now() - new Date(z).getTime() < 24 * 3_600_000;
      return <li key={k.kimlik} className="gs-satir"><div className="gs-govde"><b className="gs-baslik">{kartBaslik(k.baslik)}</b>
        <span className="gs-meta">{k.son_zaman && <SonTarih zaman={k.son_zaman} etiket="" kucuk />}{k.sahip_rol_adi && <span className="bilgi-islem">İşlem: {k.sahip_rol_adi}</span>}</span></div>
        <span className="gs-dugmeler"><button type="button" className="btn2 kucuk git" onClick={() => git(k)}>Dosyaya Git</button>{yeni ? <span className="bilgi-islem">Hatırlatıldı ({saat(z!)})</span> : <button type="button" className="btn2 kucuk ertele cerceve" aria-label={`Sorumluya hatırlat: ${kartBaslik(k.baslik)}`} onClick={() => hatirlat(k)}>Sorumluya Hatırlat</button>}</span></li>; })}</ul>
    <DurumSatiri tur="bilgi" bas="Bu işler süresinde tamamlanmadığı için size bildirildi." islem={roller.length === 1 ? roller[0] : 'kartın sorumlu rolü'}>İşlemi kartın sorumlusu yapar; Sorumluya Hatırlat ile öncelikli not gönderebilirsiniz.</DurumSatiri>
  </>;
  return ic ? govde : <KapaliBolum b="Gecikmiş Dosya İşleri" id={id} bilgi={roller.length === 1 ? roller[0] : 'kartın sorumlu rolü'} sayi={`${l.length} gecikmiş dosya işi`}>{govde}</KapaliBolum>;
}

/** EKS-6 (CEO 19.12.2026): Muhasebe ve Finans sekmelerinde o sekmenin iş kartları; Bugün sayfasındaki kartın aynısıdır (onay kartı onay, diğerleri işlem kartı). */
export function KartListesi({ l, yenile }: { l: Kart[]; yenile: () => void }) {
  return <KartGruplari l={l} ciz={(k) => (k.kategori === 'onay' ? <OnayKarti key={k.kimlik} k={k} yenile={yenile} /> : <IslemKarti key={k.kimlik} k={k} yenile={yenile} />)} />;
}

/** Sayfadaki iş kartına gider: kartın grubu kapalıysa açılır, kart görünene kadar beklenir, kaydırılır ve kısa süre vurgulanır. */
export function kartiGoster(id: string, bekle = 4000): void {
  const bas = Date.now();
  const dene = () => { const capa = document.getElementById(`kart-${id}`); if (!capa) window.dispatchEvent(new CustomEvent('kart-ac', { detail: id }));
    for (let d = capa?.parentElement?.closest('details') ?? null; d; d = d.parentElement?.closest('details') ?? null) d.open = true;
    const el = capa?.closest<HTMLElement>('.ozet') ?? null;
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('kart-vurgu'); setTimeout(() => el.classList.remove('kart-vurgu'), 2600); return; }
    if (Date.now() - bas < bekle) setTimeout(dene, 150); };
  setTimeout(dene, 60);
}

/**
 * EKS-2b (CEO 19.12.2026): birden çok rolü olan kişide her rolün Bugün bölümleri kendi panosunda toplanır. Pano kapalı başlar,
 * başlığında panodaki kayıt sayısı yazar; içinde gösterilecek kayıt yoksa pano hiç görünmez. Bölümler kendi verisini yükler, sayı panodaki kartlardan okunur.
 */
function RolPanosu({ rol, children }: { rol: string; children: ReactNode }) {
  const govde = useRef<HTMLDivElement>(null); const [n, setN] = useState(0); const [bos, setBos] = useState(true);
  useEffect(() => {
    const g = govde.current; if (!g) return undefined;
    const say = () => {
      const grup = [...g.querySelectorAll<HTMLElement>('.kart-grup')].reduce((t, e) => t + Number(e.dataset.sayi ?? 0), 0);
      const tek = [...g.querySelectorAll('.kart-sol')].filter((e) => !e.parentElement?.closest('.kart-sol, .kart-grup')).length;
      // GMYB-T11 (CEO 21.12.2026): panoya taşınan Gelen Kutusu ve Birim E-posta Kutuları bekleyen ileti sayısını data-pano-sayi ile bildirir; sayı pano başlığında görünür.
      const ileti = [...g.querySelectorAll<HTMLElement>('[data-pano-sayi]')].reduce((t, e) => t + Number(e.dataset.panoSayi ?? 0), 0);
      setN(grup + tek + ileti);
      setBos(![...g.children].some((e) => !e.matches('.bolum, .bolum-aciklama, .bos, .talimat, [role="status"]')));
    };
    say(); const m = new MutationObserver(say); m.observe(g, { childList: true, subtree: true }); return () => m.disconnect();
  }, []);
  return <details className={`katla rol-pano${n ? ' bekleyenli' : ''}`} hidden={bos || n === 0} data-rol={rol}>{/* İş 7: kayıt sayısı 0 olan pano görünmez */}
    <summary><span className="kt-ad">{rol}</span>{n > 0 && <em className="rozet kirmizi">{n} Kayıt</em>}</summary>
    <Talimat b="Rol Panosu" /><div className="rol-pano-govde" ref={govde}>{children}</div>
  </details>;
}

/**
 * İş 7 (CEO 01.01.2027): Bugün'ün altındaki eğitimler, rol panoları ve ortak bilgi bölümleri tek kapalı "Diğer Kayıtlar" bölümündedir. İçerideki alt başlıklar
 * (kendi kapalı kutuları) kalır; kayıt sayısı 0 olan kapalı bölüm ve pano görünmez (SifirGizle). Başlıkta görünen alt bölüm sayısı yazar; hiçbiri yoksa bölüm görünmez.
 * ac verilirse açık başlar (Sıradaki Adımınız eğitim veya atama bölümünü gösteriyorsa).
 */
function DigerKayitlar({ ac = false, children }: { ac?: boolean; children: ReactNode }) {
  const govde = useRef<HTMLDivElement>(null); const [n, setN] = useState(0);
  useEffect(() => {
    const g = govde.current; if (!g) return undefined;
    const say = () => setN([...g.children].filter((e) => (e.matches('details') && !(e as HTMLElement).hidden) || e.matches('.bolum, .tek-bilgi')).length);
    say(); const m = new MutationObserver(say); m.observe(g, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); return () => m.disconnect();
  }, []);
  return <div hidden={n === 0}><KapaliBolum b="Diğer Kayıtlar" id="bugun-diger-kayitlar" ac={ac} sayi={`${n} Bölüm`}><SifirGizle.Provider value><div className="diger-kayitlar" ref={govde}>{children}</div></SifirGizle.Provider></KapaliBolum></div>;
}

/**
 * EKS-6 (CEO 19.12.2026): mf verilirse (kişinin etkin rollerinden biri Muhasebe ve Finans Uzmanı) sayfa Muhasebe ve Finans ekranının Bugün sekmesidir:
 * MF bölümleri (kontrol uyarıları, kontrol bekleyenler, mali erken uyarılar, masraf belge kontrolü, tahsilat) konusunun sekmesinde durur; boş ekranda İlk Adım sekmelere yönlendirir.
 */
export function Bugun({ ben, veri: veri0, hata, yenile, diger = false, mf = false, ilkAdim, yonlendirme }: { ben: Ben; veri: BugunVeri | null; hata: string; yenile: () => void; diger?: boolean; mf?: boolean; ilkAdim?: { metin: string; dugme: string; git: () => void }; yonlendirme?: string }) {
  const lgm = ben.grup === 'LGM İç Rolü';
  const [dHata, setDHata] = useState('');
  const [acikDuyuru, setAcikDuyuru] = useState<Set<string>>(() => new Set()); // CEO 18.12.2026: uzun duyuru iki satır, Devamı ile açılır
  const [ara, setAra] = useState(''); // BGN-3 (CEO 18.12.2026): dosya no, yat adı veya kelimeyle kart süzme
  // EKS-2: kendi verisini yükleyen acil kutuların (nöbet devri, yükselen çağrı, olay yöneticisi) ve okunacak eğitimlerin sayısı Sıradaki Adımınız kartına bildirilir.
  const [ust, setUst] = useState<Record<string, number>>({});
  const bildir = (a: string) => (n: number) => setUst((u) => (u[a] === n ? u : { ...u, [a]: n }));
  if (hata) return <div className="hata" role="alert">{hata}</div>;
  if (!veri0) return null;
  { // TST-15: başlığı ve özeti boş (gösterecek içeriği olmayan) kart Bugün ekranında gösterilmez.
    const dolu = (k: Kart) => Boolean((k.baslik ?? '').trim() || (k.ozet ?? '').trim());
    veri0 = { ...veri0, onay: veri0.onay.filter(dolu), islem: veri0.islem.filter(dolu), gorev: veri0.gorev.filter(dolu), zincirde: veri0.zincirde?.filter(dolu) }; }
  // EKS-2 (CEO 19.12.2026): rolü ilgilendirmeyen kutu yüklenmez. Liste, kutunun uç noktasının sunucuda veri verdiği rollerdir (vekâlet edilen rol dahil).
  // DNT14-1 (DNT12-K3): liste API'deki ETKIN_ROL_ATAMASI kuralıyla aynıdır; yalnız hazırlık vekâleti rol sayılmaz (YG-1058), o rolün kutuları gösterilmez.
  const vekRoller = vekaletRolAdlari(veri0.vekaletler);
  const rolAdlari = [...ben.roller.map((r) => r.rol_adi), ...vekRoller];
  const rol = (...l: string[]) => rolAdlari.some((r) => l.includes(r));
  const ustKademe = ben.roller.some((r) => ['Müdür', 'Direktör'].includes(r.kademe) || r.rol_sahibi_birim === 'Üst Yönetim' || ['Genel Müdür Yardımcısı', 'CEO'].includes(r.rol_adi)); // yonetim_takip.ts gözden geçirmeler
  // CEO 18.12.2026: asıl CEO'nun ekranında yalnız onayına gelen işler; toplantı ve onay dışı işleri CEO Asistanı izler (CEO Ajandası).
  // CEO 18.12.2026: CEO ekranından kalkan bölümler soldaki "Diğer İşlerim" modülünde (diger) aynı öncelik sırasıyla görünür; onaya ilişkinler orada tekrarlanmaz.
  const ceo = !diger && ben.roller.some((r) => r.rol_adi === 'CEO' && (!r.atama_turu || r.atama_turu === 'Asıl' || r.atama_turu === 'Olağan'));
  const onayMi = (k: { kimlik: string }) => veri0.onay.some((x) => x.kimlik === k.kimlik);
  // F5-M3 (CEO 27.12.2026): diger, CEO'nun Bugün sayfasının altındaki "Diğer İşlerim" bölümüdür; bölüm kimlikleri üstteki CEO Bugün bölümleriyle çakışmasın diye eklidir.
  const sid = (x: string) => (diger ? x.replace('bugun-', 'bugun-diger-') : x);
  const veriTam: BugunVeri = ceo ? { ...veri0, islem: [], gorev: [], sureUyarilari: veri0.sureUyarilari.filter(onayMi) } : diger ? { ...veri0, onay: [], zincirde: undefined, sureUyarilari: veri0.sureUyarilari.filter((k) => !onayMi(k)) } : veri0;
  const aranan = ara.trim().toLocaleLowerCase('tr');
  const uyar = <T extends { baslik: string; ozet?: string | null; dosya_no?: string | null; yat_adi?: string | null }>(l: T[]) => l.filter((k) => `${k.baslik} ${k.ozet ?? ''} ${k.dosya_no ?? ''}`.toLocaleLowerCase('tr').includes(aranan));
  const veri: BugunVeri = aranan ? { ...veriTam, onay: uyar(veriTam.onay), islem: uyar(veriTam.islem), gorev: uyar(veriTam.gorev), iade: uyar(veriTam.iade), gonderilmis: uyar(veriTam.gonderilmis), sureUyarilari: uyar(veriTam.sureUyarilari), zincirde: veriTam.zincirde ? uyar(veriTam.zincirde) : veriTam.zincirde } : veriTam;
  const okudum = (id: string) => istek(`/duyuru/${id}/okudum`, {}).then(yenile).catch((e) => setDHata(e.message));
  // EKS-2b (CEO 19.12.2026): bir kart sayfada yalnız bir kez, en öncelikli kutusunda görünür (Acil > Onay > İşlem > Süre); sonraki kutular ve panolar aynı kartı yeniden listelemez.
  const gorulen = new Set<string>();
  const tekil = <T extends { kimlik: string }>(l: T[]) => l.filter((k) => !gorulen.has(k.kimlik) && Boolean(gorulen.add(k.kimlik)));
  // EKSD-33 (CEO 22.12.2026): CEO'ya gecikme yükseltmesiyle gelen dosya işleri iş kartı olarak değil "n gecikmiş dosya işi" özet satırıyla gelir; işlem sorumlu rolde kalır.
  const yukT = rol('CEO') && !aranan ? tekil([...veri.islem, ...veri.gorev].filter((k) => k.yukseltme && k.gecikmis && (k.dosya_no || /^LGM-\d{4}-\d{2}-\d{4}/.test(k.baslik)))) : [];
  const yukS = new Set(yukT.map((k) => k.kimlik));
  const acilKartlar = tekil([...veri.onay, ...veri.islem, ...veri.gorev].filter((k) => k.oncelik === 'Kritik'));
  const onayT = tekil(veri.onay); const zincirT = tekil(veri.zincirde ?? []);
  const islemT = ceo ? [] : tekil(veri.islem); const iadeT = ceo ? [] : tekil(veri.iade); const gorevT = ceo ? [] : tekil(veri.gorev);
  const sureT = tekil(veri.sureUyarilari);
  // Sıradaki Adımınız süre uyarısını, kart yukarıdaki bir kutuda gösterilse de sayar; düğme kartın bulunduğu kutuya götürür.
  const sureU = veri.sureUyarilari.filter((k, n, l) => !yukS.has(k.kimlik) && l.findIndex((x) => x.kimlik === k.kimlik) === n); const sureGec = sureU.filter((k) => k.son_zaman && +new Date(k.son_zaman) < Date.now()); const gonderilmisT = ceo ? [] : tekil(veri.gonderilmis);
  const duyurular = veri.duyurular.filter((d) => d.tur !== 'Özel Gün');
  const ozelGunVar = (veri.ozelGunler?.length ?? 0) > 0 || veri.duyurular.some((d) => d.tur === 'Özel Gün');
  // GMYB-T8 (CEO 21.12.2026): Kartlarda Ara yalnız sayfadaki iş kartı 10'u aştığında görünür ve tek satırdır.
  const kartSayisi = new Set([...veriTam.onay, ...veriTam.islem, ...veriTam.gorev, ...veriTam.iade, ...veriTam.gonderilmis, ...veriTam.sureUyarilari, ...(veriTam.zincirde ?? [])].map((k) => k.kimlik)).size;
  // TKV-1 (CEO 02.01.2027, karar 116): düğmenin adı "Kişisel Takvime Ekle" (eski adı arşivde: karar kaydı ve K39 raporu).
  const takvimeEkle = lgm && <> <a className="btn2 kucuk" href="/api/takvim/gorevlerim.ics" download title="Süreli işlerinizi ve toplantılarınızı kişisel takviminize ekler">Kişisel Takvime Ekle</a></>;
  // GMYB-T1, T2 (CEO 21.12.2026): toplantılar takvimdedir; sayfada kartı duran işin son zamanı takvimde tekrarlanmaz.
  const takvimL = lgm && !ceo && !aranan ? takvimSatirlari(veri, gorulen) : [];
  // EKS-2b: Kişisel Takvime Ekle, Süre Uyarıları kutusu boş kalınca (süreli işler yukarıdaki kutularda) Takvim başlığında, o da yoksa süreli işin gösterildiği ilk kutuda.
  // SDE-1 (CEO 01.01.2027): iş kutuları tek Sıradaki İşlerim listesinde; Kişisel Takvime Ekle süreli iş varsa listenin başlığında, yoksa Takvim başlığında.
  const takvimKutusu = sureT.length ? 'liste' : takvimL.length ? 'takvim' : sureU.length ? 'liste' : null;
  const kartGoster = (k: Kart) => (onayMi(k) ? <OnayKarti key={k.kimlik} k={k} yenile={yenile} /> : <IslemKarti key={k.kimlik} k={k} yenile={yenile} />);
  const ilkKart = (l: Kart[]) => aciliyetSirasi(l)[0]!;
  const ilk = (l: Kart[]) => { const b = kartBaslik(ilkKart(l).baslik); return /^(Form Bekleniyor|Onay Bekliyor): /u.test(b) ? isCumlesi(b, true).cumle : b; }; // SAD-1: teknik satır adı düz cümle
  // EKS-6 (CEO 19.12.2026, R01): bekleyen kayıtların hepsi Muhasebe ve Finans Uzmanı makamındaysa (masraf belge kontrolü) kutu "Kontrolünüzü Bekleyenler" adını alır; MF Uzmanı onay vermez.
  const kontrol = onayT.length > 0 && onayT.every(mfMakami);

  // EKS-2 (CEO 19.12.2026): Sıradaki Adımınız. Sizden beklenen en acil iş tek cümle ve tek düğmeyle; sıra Acil, Onay, İşlem, Süre, Duyuru.
  const ihbarT = [...islemT, ...gorevT].filter(ihbarKartiMi);
  const sirada: { metin: string; dugme: string; hedef: string; acil?: boolean; kart?: string } | null =
    (ust.devir ?? 0) > 0 ? { metin: 'Size devredilen nöbeti devralmanız bekleniyor. Açık olayları okuyup Devraldım deyiniz.', dugme: 'Nöbet Devrine Git', hedef: 'bugun-isler', acil: true }
    : (ust.cagri ?? 0) > 0 ? { metin: 'Size yükselen nöbet çağrısı var. Arayana dönüp görüşme notunu yazınız.', dugme: 'Çağrıya Git', hedef: 'bugun-isler', acil: true }
    : (ust.olay ?? 0) > 0 ? { metin: 'Olay yöneticisi olduğunuz açık olay var. Bilgilendirilecek makamları bilgilendiriniz.', dugme: 'Olaya Git', hedef: 'bugun-isler', acil: true }
    : acilKartlar.length > 0 ? { metin: `Kritik öncelikli ${acilKartlar.length} işiniz var. Önce bunu sonuçlandırınız: ${ilk(acilKartlar)}`, dugme: 'Acil İşe Git', hedef: 'bugun-isler', acil: true, kart: ilkKart(acilKartlar).kimlik }
    // K33 (uygulayıcı bildirimi 01.01.2027): açılış bekleyen ihbar, acil işten sonra her işin önündedir.
    : ihbarT.length > 0 ? { metin: `Açılış bekleyen ${ihbarT.length} ihbar var. Sıradaki: ${ilk(ihbarT)}`, dugme: 'İhbara Git', hedef: 'bugun-isler', kart: ilkKart(ihbarT).kimlik }
    // U2-004, U2-010 (K37): onay, işlem kartından daha alt katmandaysa (ör. erişim incelemesi paketi ile hakediş doğrulama) önce işlem kartı gelir.
    : onayT.length > 0 && (!islemT.length || isKatmani(ilkKart(onayT)) <= isKatmani(ilkKart(islemT))) ? (kontrol ? { metin: `Kontrolünüzü bekleyen ${onayT.length} kayıt var. Sıradaki: ${ilk(onayT)}`, dugme: 'Kontrole Git', hedef: 'bugun-isler', kart: ilkKart(onayT).kimlik } : { metin: `Onayınızı bekleyen ${onayT.length} kayıt var. Sıradaki: ${ilk(onayT)}`, dugme: 'Onaya Git', hedef: 'bugun-isler', kart: ilkKart(onayT).kimlik })
    : islemT.length > 0 ? { metin: `İşleminizi bekleyen ${islemT.length} kayıt var. Sıradaki: ${ilk(islemT)}`, dugme: 'İşleme Git', hedef: 'bugun-isler', kart: ilkKart(islemT).kimlik }
    // EKSD-28 (CEO 22.12.2026): süresi geçmiş iş "Süresi geçen" diye yazılır ve önce gelir. EKSD-26: Teknik Müdürde atama bekleyen dosyalar da Sıradaki Adımınızdadır.
    : sureGec.length > 0 ? { metin: `Süresi geçen ${sureGec.length} işiniz var${sureU.length > sureGec.length ? ` (süresi yaklaşan ${sureU.length - sureGec.length})` : ''}. En eskisi: ${ilk(sureGec)}`, dugme: 'Süre Uyarısına Git', hedef: 'bugun-isler', acil: true, kart: ilkKart(sureGec).kimlik }
    : (ust.atama ?? 0) > 0 ? { metin: `Teknik atama bekleyen ${ust.atama} dosya var${sureU.length ? `; ayrıca süresi yaklaşan ${sureU.length} işiniz var` : ''}. Atama Bekleyenler listesinden ekibi atayınız.`, dugme: 'Atamaya Git', hedef: 'bugun-atama' }
    : sureU.length > 0 ? { metin: `Süresi yaklaşan ${sureU.length} işiniz var. En yakını: ${ilk(sureU)}`, dugme: 'Süre Uyarısına Git', hedef: 'bugun-isler', kart: ilkKart(sureU).kimlik }
    : (ust.egitim ?? 0) > 0 ? { metin: `Okumanız gereken ${ust.egitim} eğitim var. Dersi okuyup katılım beyanınızı veriniz.`, dugme: 'Eğitime Git', hedef: 'bugun-egitim' }
    : iadeT.length > 0 ? { metin: `Onaya gönderdiğiniz ${iadeT.length} kayıt gerekçeyle iade edildi. Düzeltip yeniden gönderiniz.`, dugme: 'İadeye Git', hedef: 'bugun-iade', kart: ilkKart(iadeT).kimlik }
    : gorevT.length > 0 ? { metin: `Bugün için ${gorevT.length} göreviniz var. Sıradaki: ${ilk(gorevT)}`, dugme: 'Göreve Git', hedef: 'bugun-isler', kart: ilkKart(gorevT).kimlik }
    : null;
  const asil = asilIsSayfasi({ roller: ben.roller, izinler: ben.izinler });
  // Rol sırası: asıl rol, vekâlet ve ikiz görev; bir bölüm birden çok rolün ise bu sıradaki ilk rolün panosunda bir kez görünür.
  const rolSirasi = [...new Set([...ben.roller.filter((x) => !x.atama_turu || ['Asıl', 'Olağan'].includes(x.atama_turu)).map((x) => x.rol_adi), ...vekRoller, ...ben.roller.map((x) => x.rol_adi)])];
  const cokRol = rolSirasi.length > 1;
  const sahip = (r: string[]) => rolSirasi.find((x) => r.includes(x));
  // GMYB-T14 (CEO 21.12.2026): çok rollü kişide kartın geldiği rol; vekâlet rolü "Vekâleti", ikiz görev "(İkiz Görev)" ekiyle.
  const vekilRoller = new Set([...veri0.vekaletler.map((v) => v.rol), ...ben.roller.filter((x) => x.atama_turu === 'Geçici Vekil').map((x) => x.rol_adi)]);
  const ikizRoller = new Set(ben.roller.filter((x) => x.atama_turu === 'İkiz Görev').map((x) => x.rol_adi));
  const kartRolu = (k: Kart) => { const r = (onayMi(k) ? k.makam : k.kaynak_rol) ?? null; return !r ? null : vekilRoller.has(r) ? `${r} Vekâleti` : ikizRoller.has(r) ? `${r} (İkiz Görev)` : r; };
  // GMYB-T4, T5 (CEO 21.12.2026): İşler ve Operasyon Haritası Genel Müdür Yardımcısının, ekibin 7 Günlük Konum Planı Genel Müdür Yardımcısı ve CEO'nun Bugün sayfasında yoktur
  // (Dosyalar, Göstergeler ve Bütçe, Yönetim ve Raporlar sayfalarında). Kişinin Operasyon Müdürü veya Teknik Müdür rolü de varsa bölüm o rolün panosunda kalır.
  const OPTM = ['Operasyon Müdürü', 'Teknik Müdür'];
  const izlemeGmy = rol('Genel Müdür Yardımcısı') ? OPTM : null; const izlemeUst = rol('Genel Müdür Yardımcısı', 'CEO') ? OPTM : null;
  // GMYB-T11 (CEO 21.12.2026): Gelen Kutusu WhatsApp iletisini genel olarak gören rolün (Dosya Sorumlusu, Operasyon Müdürü) panosundadır; Birim E-posta Kutuları kutuya erişimi veren rolün panosunda.
  const GELEN = ['Dosya Sorumlusu', 'Operasyon Müdürü'];

  // EKS-2b (CEO 19.12.2026): rol bölümleri; r rolü verilmeyen bölüm ortaktır. Koşulu tutmayan bölüm listeye girmez (yüklenmez).
  const bolumler: { r: string[] | null; el: ReactNode }[] = ([
    [['CEO Asistanı'], <CeoAjandasi gizle={gorulen} />],
    [['Paydaş Yönetimi Uzmanı'], <AskiAcikIsler />],
    [['Paydaş Yönetimi Uzmanı'], <SuresiDolmusBelgeler />],
    [['Paydaş Yönetimi Uzmanı'], <SicilKalitesi />],
    [['Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü'], <DonemKartlari />],
    [null, <FirmaDenetimPlani />], // denetçi olarak atanan herkes görür
    [['Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü'], <KabulSistemi />], // K9C-K2 (YG-1650): dağıtımı (Paydaş Yönetimi Uzmanına Ata) Direktör yapar; Uzman listeyi izler, göstergeleri hazırlar
    [['Hukuk, Risk ve Uyum Direktörü'], <HukukGorusleri />],
    [['Teknik Müdür', 'Risk Uzmanı'], <BirimGorusleri />],
    [['Risk Uzmanı'], <IsgIsiDurdur />],
    [null, lgm && <SikayetTeknikGorusleri />],
    [null, lgm && <KanitTaleplerim />],
    [['Risk Uzmanı'], <OrneklemIncelemelerim />],
    [['Hukuk, Risk ve Uyum Direktörü', 'Hukuk ve Uyum Uzmanı'], <YurtDisiUygunluk />],
    [['Genel Müdür Yardımcısı'], <KabulItirazlari />],
    [['Muhasebe ve Finans Uzmanı'], !mf && <MaliKontrol />], // EKS-6: MF ekranında Tahsilat ve Mutabakat ile Ödeme Hazırlığı sekmelerinde
    [['Muhasebe ve Finans Uzmanı'], !mf && <SigortaTutarKontrol />], // EKS-6: MF ekranında Teklif ve Proforma sekmesinde
    [['Teknik ve Operasyon Direktörü'], <KapasiteIstisnaKarar />],
    [['Tedarik Uzmanı'], <TedarikGostergeleri />],
    [['Tedarik Uzmanı'], <KaynakRisk mudur={rol('Tedarik Uzmanı')} />],
    [['Operasyon Müdürü'], <MudurlukGostergeleri />],
    [['Hukuk, Risk ve Uyum Direktörü'], <EksikKontrolKayitlari />], // DNT-12: R01 denetimi Direktörde (API denetler); Kalite Uzmanı kendi kaydını denetlemez, 404 alıyordu
    [['Kalite Uzmanı'], <KaliteKontrolListesi />], // SDL-M9: veri doğrulama, eksik kayıt, uygunsuzluk süresi ve cihaz vadesi tek aylık listede
    [['Hukuk, Risk ve Uyum Direktörü', 'Kalite Uzmanı'], <OlayIzleme rkd={rol('Hukuk, Risk ve Uyum Direktörü')} km={rol('Kalite Uzmanı')} />],
    [['Operasyon Müdürü'], <OperasyonPano />],
    [['Operasyon Müdürü'], <MarkaModelToplu />], // SDL-M6: haftalık Marka/Model Toplu Onayı tek ekranda
    [['Teknik Müdür', 'Hukuk, Risk ve Uyum Direktörü', 'Genel Müdür Yardımcısı'], <SerbestBirakmaOnaylari />], // KLT-2 (a): Direktör yokken Genel Müdür Yardımcısı; boşsa bölüm görünmez
    [['Teknik Uzman'], <SahaDogrulamalari />],
    [['Teknik Müdür'], <TeknikPano varsa={bildir('atama')} />],
    [['Teknik Uzman'], <Raporlarim />],
    [['Kalite Uzmanı'], <KalitePano />],
    [['Kalite Uzmanı'], <KaliteTakvim />],
    [['Kalite Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', 'Teknik Müdür', 'Genel Müdür Yardımcısı'], <KritikUygunsuzlukAcil rkd={rol('Hukuk, Risk ve Uyum Direktörü')} />],
    [['Kalite Uzmanı'], <EksikKalitePlanlari />],
    [['Kalite Uzmanı'], <KalibrasyonEnvanteri />],
    [['Tedarik Uzmanı', 'Teknik ve Operasyon Direktörü'], <TedarikPano />],
    [['Tedarik Uzmanı'], <TedarikSorumlusuPano />],
    [['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü'], !mf && <MaliErkenUyarilar />], // EKS-6: MF ekranında Tahsilat ve Mutabakat sekmesinde
    [['Muhasebe ve Finans Uzmanı'], !mf && <MasrafBelgeKontrol yenile={yenile} />], // EKS-6: MF ekranında Ödeme Hazırlığı sekmesinde
    [['Ticari İşler Direktörü'], <EkipSureleri />], // EKS-6 (CEO 19.12.2026): Ekip kutusu MF Uzmanının ekranında yok; ekip süreleri Ticari İşler Direktöründe
    [['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü'], !mf && <TahsilatIzleme />], // EKS-6: MF ekranında Tahsilat ve Mutabakat sekmesinde
    [null, lgm && <HaftaVeGecmis veri={veri} gizle={gorulen} takvim={takvimL} ek={takvimKutusu === 'takvim' ? takvimeEkle : undefined} />],
    [rol(...GELEN) ? GELEN : null, lgm && <GelenIletiler />],
    ...(cokRol ? rolSirasi.map((x) => [[x], lgm && <PostaKutulari haric={['operasyon']} rolSirasi={rolSirasi} rol={x} />]) : []),
    [null, lgm && <PostaKutulari haric={['operasyon']} {...(cokRol ? { rolSirasi, rol: null } : {})} />],
    [lgm ? ['Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü'] : [], <WhatsappSablonlari />],
    [lgm ? ['Operasyon Müdürü', 'Dosya Sorumlusu'] : [], <IhbarTaslaklari />],
    [null, lgm && <SantralGorusmelerim />],
    [lgm ? ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'Strateji ve Paydaş İlişkileri Direktörü', 'Teknik ve Operasyon Direktörü', 'Bilgi İşlem Uzmanı'] : [], <DuyuruSeritleri />],
    [lgm ? ['Strateji ve Paydaş İlişkileri Direktörü', 'Müşteri ve Paydaş Gelişim Uzmanı'] : [], <PazarlamaIletileri />],
    [lgm ? ['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO', 'Operasyon Müdürü', 'Teknik ve Operasyon Direktörü'] : [], <ButceKapanislari />],
    [['Risk Uzmanı'], lgm && <RamakKalaBildirimleri />], // GMYB-T13: bildirim formu Nöbet ve Acil sayfasında; önlem bekleyen liste Risk Uzmanında kalır
    [null, lgm && ustKademe && <GozdenGecirmeler />],
    [izlemeGmy, lgm && <IsListeleri />],
    [izlemeUst, lgm && <KonumPlani />],
    [izlemeGmy, lgm && <DosyaHaritasi />],
  ] as [string[] | null, ReactNode][]).filter(([r, el]) => el && (!r || rol(...r))).map(([r, el]) => ({ r, el }));
  const acilUst = !aranan && lgm && ((ceo ? 0 : ust.olay ?? 0) + (ust.cagri ?? 0) > 0); // NBT-1: nöbet zincirinin son kademesi CEO; yükselen çağrı CEO'da da görünür

  // SDE-1 A (CEO 01.01.2027, karar 106): Acil, Onay, Silsile, İşlem, Görev, Süre ve Gecikmiş Dosya İşleri tek "Sıradaki İşlerim" listesinde.
  // Sıra: Sıradaki Adımınız kartının seçtiği iş ilk satırdır (kart ayrıca çizilmez); sonra Acil, sonra aciliyet (süresi geçen, öncelik, en yakın son tarih);
  // sizden işlem beklemeyen Silsile ve Gecikmiş Dosya İşleri (yalnız bilgi) en sonda. EKSD-32: onay dışı aynı tür ve başlıklı kartlar tek satırda sayıyla.
  const tekrarSay = new Map<string, number>();
  const isler: (SiraIsi & { k: Kart; sira: number })[] = (() => {
    const l: (SiraIsi & { k: Kart; sira: number })[] = []; const ilkler = new Map<string, Kart>();
    const dosyaYaz = (k: Kart) => { const no = kartDosyaNo(k) ?? k.dosya_no ?? null; return no ? <DosyaNo no={no} yat={k.yat_adi} /> : null; }; // DNY-1: dosya no yat adıyla
    const isAdi = (k: Kart) => { const b = kartBaslik(k.baslik).replace(/^LGM-\d{4}-\d{2}-\d{4}(-\S+)? · /u, (_t, s?: string) => (s ? `${s.slice(1)} · ` : '')); return /^(Form Bekleniyor|Onay Bekliyor): /u.test(b) ? isCumlesi(b, true).cumle : b; };
    const ekle = (kl: Kart[], tur: IsTuru, sira: number, icerik: (k: Kart) => ReactNode, dugme = 'Aç') => {
      for (const k of aciliyetSirasi(kl)) {
        const a = k.kategori === 'onay' || sira === 2 ? k.kimlik : `${k.tur}|${k.baslik}`; const i = ilkler.get(a);
        if (i) { tekrarSay.set(i.kimlik, (tekrarSay.get(i.kimlik) ?? 1) + 1); continue; }
        ilkler.set(a, k);
        // K33: açılış bekleyen ihbar 'İhbar' rozetiyle; ilk yanıtı verilmiş ihbarda (süre tamamlandı) son tarih yerine 'İlk Yanıt Verildi'
        const ihbar = ihbarKartiMi(k) && sira !== 0;
        l.push({ k, sira, anahtar: k.kimlik, tur: ihbar ? 'İhbar' : tur, dosya: dosyaYaz(k), is: isAdi(k), son: k.son_zaman ? <KartSonDurum k={k} yalin /> : <span className="si-yok">{ihbar ? 'İlk Yanıt Verildi' : 'Süresiz'}</span>, dugme, icerik: icerik(k), git: k.kategori !== 'onay' ? kartHedefi(k) ?? undefined : undefined /* U4 (K39): ara Aç adımı yok */ });
      }
    };
    ekle(acilKartlar, 'Acil', 0, (k) => <div className="acil-sar">{veri.onay.includes(k) ? <OnayKarti k={k} yenile={yenile} /> : <IslemKarti k={k} yenile={yenile} />}</div>);
    ekle(onayT, 'Onay', 1, (k) => <OnayKarti k={k} yenile={yenile} />, kontrol ? 'Kontrol Et' : 'İncele');
    ekle(islemT, 'İşlem', 1, (k) => <IslemKarti k={k} yenile={yenile} />);
    ekle(gorevT, 'Görev', 1, (k) => <IslemKarti k={k} yenile={yenile} />);
    ekle(sureT, 'Süre', 1, kartGoster);
    // Silsilenizde Bekleyenler: ara kademede bekleyen onay; satır açılınca şu an beklediği makam, Gerekçe ve Kademeyi Atla (EKS-3).
    // U2-032 (K37): sizden işlem beklemeyen silsile satırları Sıradaki İşlerim'e girmez; Takipteki Dosyalarım altında kapalı bilgi bölümündedir (Kademeyi Atla orada kalır, EKS-3).
    ekle(yukT, 'Süre', 2, (k) => <GecikmisDosyaIsleri l={[k]} ic />, 'Aç');
    const ilkId = sirada?.kart ?? null;
    return l.sort((a, b) => Number(b.anahtar === ilkId) - Number(a.anahtar === ilkId) || a.sira - b.sira || kartKarsilastir(a.k, b.k));
  })();
  for (const x of isler) { const n = tekrarSay.get(x.anahtar); if (n && n > 1) x.ek = <> <Rozet s="kirmizi" c={`${n} ${/Yedek/u.test(x.k.tur) ? 'Gece' : 'Kez'}`} /></>; }
  // Sıradaki Adımınız kartı listenin ilk satırıyla aynı işi gösteriyorsa kart çizilmez; ilk satır "Sıradaki İş" olarak belirgin ve açık gelir.
  // İş 7: acil satırı (nöbet devri, olay, yükselen çağrı) varsa listenin ilk satırı odur; Sıradaki Adımınız kartı yalnız ilk satır değilse görünür.
  const siradaListede = Boolean(acilUst) || (!ceo && !aranan && lgm && (ust.devir ?? 0) > 0) || Boolean(sirada?.kart && isler[0]?.anahtar === sirada.kart);
  const ozelGunMetni = [...veri.duyurular.filter((d) => d.tur === 'Özel Gün').map((d) => d.baslik), ...(veri.ozelGunler ?? []).map((x) => `${x.gun.slice(3)}.${x.gun.slice(0, 2)} ${x.ad} · ${x.tur}`)].join('; ');

  return (
    <KartRolu.Provider value={cokRol ? kartRolu : null}>
      {!diger && <>
      <h1 className="selam selam-ust">{/* CEO 18.12.2026: karşılama en üstte */}<span className="selam-hos">Hoş Geldiniz,</span> <span className="selam-ad">{ben.adSoyad}</span></h1>
      {!aranan && <div className="ust-bant">{/* CEO 18.12.2026: tarih-saat ve kur tek bantta; CEO 24.12.2026: karşılamanın hemen altında */}<BugunKutusu />{lgm && <KurSeridi />}</div>}
      {!diger && !aranan && <section id="bugun-duyuru">{/* CEO 24.12.2026: Duyuru Panosu tarih-kur şeridinin altında, Sıradaki Adımın üstünde; zorunlu duyuru panoda Okudum ile okunur */}
        {dHata && <div className="hata" role="alert">{dHata}</div>}
        <div className="izgara-ust">
          {/* U2-011 (K37): Sıradaki İşlerim ilk ekranda görünsün diye pano tek satıra daralmış gelir; okunması zorunlu duyuru varsa açık gelir (Okudum düğmesi görünür). Yeri CEO 24.12.2026 düzeniyle aynı. */}
          {duyurular.length > 0 && <details className="ozet duyuru" open={duyurular.some((d) => d.zorunlu)}>
            <summary><b className="pano-baslik">DUYURU PANOSU ({duyurular.length})</b>{!duyurular.some((d) => d.zorunlu) && <span className="not"> {duyurular[0]!.baslik}{duyurular.length > 1 ? ' ve diğerleri' : ''}</span>}</summary>{/* CEO 18.12.2026 */}
            {duyurular.map((d) => (
              <div key={d.kimlik} className="duyuru-satir">
                <div className="ust2"><span className="duyuru-baslik">{d.baslik}</span>{d.zorunlu && <Rozet s="kirmizi" c="Zorunlu" />}</div>
                {d.govde && <div className={`not duyuru-govde${acikDuyuru.has(d.kimlik) ? ' acik' : ''}`}>{d.govde}</div>}
                {d.govde && d.govde.length > 260 && <button type="button" className="baglanti duyuru-devam" onClick={() => setAcikDuyuru((s) => { const y = new Set(s); if (y.has(d.kimlik)) y.delete(d.kimlik); else y.add(d.kimlik); return y; })}>{acikDuyuru.has(d.kimlik) ? 'Kısalt' : 'Devamı'}</button>}
                {d.ek_belge_ref && d.ek_surum && <a className="not" href={`/api/belge/${d.ek_belge_ref}/surum/${d.ek_surum}/indir`}>Eki İndir</a>}
                {d.zorunlu && <div className="duyuru-okudum-alan">{/* CEO 18.12.2026: Zorunlu sağ üstte, Okudum metnin altında ortada */}<button className="btn2 kucuk evet duyuru-okudum" onClick={() => void okudum(d.kimlik)}>Okudum</button></div>}
              </div>
            ))}
          </details>}
        </div>
        {/* GMYB-T12 (CEO 21.12.2026): Özel Günler Duyuru Panosunun altında tek satır; doğum günü kaydı Profil sayfasında */}
        {ozelGunVar && <TekSatirBolum b="Özel Günler">{ozelGunMetni}</TekSatirBolum>}
      </section>}
      {!aranan && !siradaListede && (sirada
        ? <SiradakiAdim baslik="Sıradaki Adımınız" metin={sirada.metin} dugme={sirada.dugme} acil={sirada.acil} tikla={() => (sirada.kart ? kartiGoster(sirada.kart) : bolumeGit(sirada.hedef))} />
        : ilkAdim ? <SiradakiAdim baslik="Sıradaki Adımınız" bos metin="Şu an sizden beklenen bir iş bulunmamaktadır. Yeni bir iş geldiğinde burada görünür ve size bildirim gider." ilkAdim={ilkAdim.metin} dugme={ilkAdim.dugme} tikla={ilkAdim.git} />
        : <SiradakiAdim baslik="Sıradaki Adımınız" bos metin="Şu an sizden beklenen bir iş bulunmamaktadır. Yeni bir iş geldiğinde burada görünür ve size bildirim gider." ilkAdim={`Asıl işinizin sayfası ${asil.ad}. Oradan güncel kayıtlarınızı izleyebilirsiniz.`} dugme={`${asil.ad} Sayfasını Aç`} tikla={() => sayfayaGit(asil.s)} />)}
      {yonlendirme && !aranan && <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin={yonlendirme} />}
      </>}

      {(kartSayisi > 10 || aranan) && <div className="ozet bugun-ara">{/* BGN-3; GMYB-T8: yalnız 10'dan çok kartta, tek satır */}<label htmlFor={sid('bugun-ara')}>Kartlarda Ara</label><input id={sid('bugun-ara')} type="search" placeholder="Dosya no, yat adı veya kelime" value={ara} onChange={(e) => setAra(e.target.value)} />{aranan && <Aciklama>Arama sırasında yalnız eşleşen iş kartları gösterilir; paneller, toplantılar ve diğer bölümler arama temizlenince geri gelir.</Aciklama>}</div>}

      {/* SDE-1 A (CEO 01.01.2027, karar 106): iş kutuları tek Sıradaki İşlerim listesinde; İade Edilenler ve Onaya Gönderdiklerim ayrı kalır, boşsa görünmez. */}
      {/* İş 7 (CEO 01.01.2027): ayrı Acil kutusu kalktı; nöbet devri, olay yöneticisi (GMYB-T7) ve yükselen çağrı listenin en üstünde kırmızı Acil rozetli satırdır. */}
      <TekrarSayisi.Provider value={tekrarSay}>
        <SiradakiIslerim l={isler} id={sid('bugun-isler')} ilkAcik={!aranan} ek={takvimKutusu === 'liste' ? takvimeEkle : undefined} acil={[
          ...(!ceo && !aranan && lgm ? [{ anahtar: 'devir', n: ust.devir ?? 0, el: <NobetDevirKarti varsa={bildir('devir')} /> }] : []),
          ...(!aranan && lgm && !ceo && rol('Operasyon Müdürü', 'Risk Uzmanı', 'Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'Genel Müdür Yardımcısı') ? [{ anahtar: 'olay', n: ust.olay ?? 0, el: <OlayYoneticisiKarti varsa={bildir('olay')} /> }] : []),
          ...(!aranan && lgm && !diger ? [{ anahtar: 'cagri', n: ust.cagri ?? 0, el: <YukselenCagri varsa={bildir('cagri')} /> }] : []), /* F5-M3: yükselen çağrı CEO Bugün bölümünde bir kez */
        ]} />
      </TekrarSayisi.Provider>
      {lgm && !aranan && <TakiptekiDosyalarim />}
      {zincirT.length > 0 && <details className="ozet silsile-bilgi"><summary><b>Silsilenizde Bekleyenler ({zincirT.length})</b> <span className="not">Bilgi: onay sırası henüz sizde değil; gerekirse gerekçeyle Kademeyi Atla diyebilirsiniz.</span></summary>{/* U2-032 (K37) */}
        {aciliyetSirasi(zincirT).map((k) => <KademeAtla key={k.kimlik} k={k} yenile={yenile} />)}</details>}{/* TKP-1 A (CEO 01.01.2027): kart değil, salt bilgi listesi */}

      {!ceo && <section id={sid('bugun-islem')}>
        {iadeT.length > 0 && <><Bolum b="İade Edilenler" id={sid('bugun-iade')} />
          <KartGruplari l={iadeT} hedef={sirada?.kart} acik={Boolean(aranan)} ciz={(k) => (
            <div key={k.kimlik} className="ozet kart-sol">
              <KartUst k={k} sayac={false} />
              {k.gerekce && <div className="uyari"><b>İade Gerekçesi:</b> {k.gerekce}</div>}
              {/* CEO 15.12.2026: düzeltilecek kayda giden düğme; Yeniden Onaya Gönder standart yeşil, üstünde gönderilecek makam */}
              {k.zincir_adlari?.[0] && <div className="not">Gönderilecek: <b className="koyu">{k.zincir_adlari[0]}</b></div>}
              <div className="dugmeler"><KayitDugmesi k={k} duzenle /><button className="btn evet" onClick={() => void istek(`/is/${k.kimlik}/karar`, { karar: 'Yeniden Gönder' }).then(yenile).catch((e) => setDHata(e.message))}>Yeniden Onaya Gönder</button><button className="btn2 hayir" onClick={() => void istek(`/is/${k.kimlik}/karar`, { karar: 'Geri Çek' }).then(yenile).catch((e) => setDHata(e.message))}>Geri Çek</button></div>
            </div>
          )} /></>}
        {!aranan && lgm && <CevrimDisiCakismalar />}
      </section>}

      
      {/* GMYB-T6 (CEO 21.12.2026): Rollerim kutusu Profil sayfasında; Bugün'de yalnız vekâletin rolü ve bitiş tarihi tek satır */}
      {!aranan && !diger && veri.vekaletler.map((v) => <TekSatirBolum key={v.kimlik} b="Vekâlet">{`${v.rol} Vekâleti · Bitiş: ${v.bitis.split('-').reverse().join('.')}`}</TekSatirBolum>)}

      {/* İş 7 (CEO 01.01.2027): eğitimler, rol panoları ve ortak bilgi bölümleri tek kapalı "Diğer Kayıtlar" bölümünde; içeride alt başlıklar kalır, kayıt sayısı 0 olan görünmez. */}
      {!aranan && <DigerKayitlar ac={sirada?.hedef === 'bugun-egitim' || sirada?.hedef === 'bugun-atama'}>
      {/* GMYB-T16 (CEO 21.12.2026; CEO 14.12.2026 kararını değiştirir): eğitimler yerinde, kapalı başlar; başlıkta ders sayısı ve kırmızı zorunlu sayısı. Sıradaki Adımınız eğitimi gösterince açık */}
      {lgm && !diger && <OkunacakEgitimler varsa={bildir('egitim')} ac={sirada?.hedef === 'bugun-egitim'} />}
      {!ceo && <>
      {/* EKS-2b (CEO 19.12.2026): tek rollü kişide bölümler eskisi gibi alt alta; çok rollü kişide her rolün bölümleri kapalı rol panosunda, ortak bölümler altta */}
      {cokRol ? <>{rolSirasi.map((r) => { const l = bolumler.filter((e) => e.r && sahip(e.r) === r); return l.length ? <RolPanosu key={r} rol={r}>{l.map((e, n) => <Fragment key={n}>{e.el}</Fragment>)}</RolPanosu> : null; })}
        {bolumler.filter((e) => !e.r).map((e, n) => <Fragment key={n}>{e.el}</Fragment>)}</>
        : bolumler.map((e, n) => <Fragment key={n}>{e.el}</Fragment>)}
      </>}
      </DigerKayitlar>}

      {!ceo && !aranan && <>
      {/* GMYB-T1 (CEO 21.12.2026): Yaklaşan Toplantılar ayrı kutu değildir; toplantılar Takvim · 7 Gün içindedir */}
      {(veri.baskanlik?.length ?? 0) > 0 && <>{/* YG-1586: Toplantı Başkanlığı */}
        <Bolum b="Toplantı Başkanlığı" />
        {veri.baskanlik!.map((t) => <div key={t.kimlik} className="ozet kart-sol">
          <div className="ust2"><b>{noBolme(t.konu)}</b>{t.kapanis_bekliyor ? <Rozet s="sari" c={t.tutanak_var ? 'Kapanış Bekliyor' : 'Tutanak Bekliyor'} /> : <SonTarih zaman={t.baslangic} etiket="" kucuk />}</div>
          <ParcaliSatir parcalar={[t.tpl_ad ?? t.tpl_kod, t.kapanis_bekliyor ? 'Kararlar ve tutanak bekleniyor; toplantı kapatılmadı.' : 'Başkanı olduğunuz toplantı.']} />
          <div className="tpl-alt"><span /><Katilimcilar toplanti={t.kimlik} sayi={t.katilimci} /></div>
          {t.kapanis_bekliyor && <div className="dugmeler"><button type="button" className="btn2 kucuk git" onClick={() => toplantiyaGit(t.kimlik)}>Tutanağı Gir ve Kapat</button></div>}
        </div>)}</>}
      {/* KNM-1 (CEO 24.12.2026): Bugün sayfasında Planlanan Konumum şeridi gösterilmez; 7 günlük konum planı kendi ekranında kalır (K-157). */}
      </>}
      {/* GMY Bugün sadeleştirme (CEO 21.12.2026): izleme bölümü, sizden işlem beklemez; kapalı başlar, başlıkta kayıt sayısı */}
      {gonderilmisT.length > 0 && <KapaliBolum b="Onaya Gönderilmiş İşlemlerim" sayi={`${gonderilmisT.length} Kayıt`}>
        <KartGruplari l={gonderilmisT} ciz={(k) => (
          <div key={k.kimlik} className="ozet kart-sol">
            <div className="ust2"><b>{noBolme(kartBaslik(k.baslik))}</b><Rozet s="sari" c={`${k.makam ?? 'Onay Makamı'} Kontrolünde`} /></div>
            <OnayYolu k={k} />
            <div className="dugmeler"><KayitDugmesi k={k} /></div>
          </div>
        )} /></KapaliBolum>}
    </KartRolu.Provider>
  );
}

/** YG-1590: Yeni Malzeme Talepleri, Tedarik Uyarıları ve Siparişlerim. */
function TedarikSorumlusuPano() {
  const [v, setV] = useState<{ talepler: { kimlik: string; kayit_no: string; dosya_no: string | null; yat_adi?: string | null; oncelik: string }[]; siparisler: { kimlik: string; siparis_no: string; statu: string; tedarikci_kabul: string | null; teslim_tarihi: string; dosya_ref?: string | null; benim?: boolean; makam: string | null }[]; uyarilar: { siparis_no: string; tur: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/tedarik-sorumlusu-pano').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  return <>
    <Bolum b="Yeni Malzeme Talepleri" />
    {v.talepler.length === 0 ? <Bos m="Size atanmış yeni malzeme talebi bulunmamaktadır." adim="Size malzeme talebi atandığında burada görünür." /> : v.talepler.map((x) => <div key={x.kimlik} className={`ozet kart-sol${x.oncelik === 'Kritik' ? ' hata' : ''}`}><b>{x.kayit_no}{x.dosya_no ? ` · ${dosyaEt(x.dosya_no, x.yat_adi)}` : ''}</b><div><Rozet s={ONCELIK[x.oncelik] ?? 'gri'} c={x.oncelik} /></div><CikarCatismasi id={x.kimlik} /></div>)}
    <Bolum b="Tedarik Uyarıları" />
    {v.uyarilar.length === 0 ? <Bos m="Tedarik uyarısı bulunmamaktadır." adim="Siparişte gecikme veya eksik belge olduğunda burada uyarı görünür." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sipariş No</th><th>Uyarı</th></tr></thead><tbody>{v.uyarilar.map((u, i) => <tr key={i}><td className="sut-dar"><b>{u.siparis_no}</b></td><td><em className="rozet sari">{u.tur}</em></td></tr>)}</tbody></STablo></div>}
    <Bolum b="Siparişlerim" />
    {v.siparisler.length === 0 ? <Bos m="Açık siparişiniz bulunmamaktadır." adim="Sipariş açtığınızda teslim alınana kadar burada izlenir." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sipariş No</th><th>Durum</th><th>Tedarikçi Kabulü</th><th className="sut-dar">Teslim</th></tr></thead><tbody>{v.siparisler.map((s) => <tr key={s.kimlik}><td className="sut-dar"><b>{s.siparis_no}</b></td><td><em className={`rozet ${s.makam ? 'sari' : durumRenk(s.statu)}`}>{s.makam ? `${s.makam} Kontrolünde` : s.statu}</em></td><td>{s.tedarikci_kabul ?? '—'}{s.statu === 'Verildi' && !s.tedarikci_kabul && s.benim && s.dosya_ref && <SiparisIslakKabul kimlik={s.kimlik} dosya={s.dosya_ref} />}</td><td className="sut-dar">{s.teslim_tarihi.split('-').reverse().join('.')}</td></tr>)}</tbody></STablo></div>}
  </>;
}

/** YG-1592, YG-1593: Dağıtım Bekleyen Talepler (Tedarik Uzmanı seçimi, Onayla / Gerekçeyle İade Et) ve Ekip Uyarıları. */
function TedarikPano() {
  const [v, setV] = useState<{ bekleyen: { kimlik: string; kayit_no: string; dosya_no: string | null; yat_adi?: string | null; oncelik: string; son_zaman: string | null; cikar?: string | null }[]; uyarilar: { siparis_no: string; tur: string }[]; sorumlular: { kimlik: string; ad_soyad: string }[]; dagitir: boolean; supheli?: { kimlik: string; baslik: string; ozet: string | null }[] } | null>(null);
  const [sec, setSec] = useState<Record<string, string>>({}); const [iade, setIade] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/tedarik-pano').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (id: string, g: object, t: string) => void istek(`/tedarik/dagitim/${id}`, g).then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <>
    {(v.supheli?.length ?? 0) > 0 && <><Bolum b="Acil" />{/* YG-1594: şüpheli ürün */}
      {v.supheli!.map((x) => <div key={x.kimlik} className="ozet kart-sol hata"><div className="ust2"><b>{noBolme(x.baslik)}</b><Rozet s="kirmizi" c="Acil" /></div>{x.ozet && <div className="not">{x.ozet}</div>}
        <button className="btn hayir" onClick={() => void istek(`/malzeme-giris/${x.kimlik}/kullanimi-durdur`, {}).then(() => { setM('Ürünün kullanımı durduruldu ve karantinaya alındı.'); return yk(); }).catch((e) => setM(e.message))}>Kullanımı Durdur ve Karantinaya Al</button></div>)}</>}
    <Bolum b="Dağıtım Bekleyen Talepler" />{m && <div className="not" role="status">{m}</div>}
    {v.bekleyen.length === 0 ? <Bos m="Dağıtım bekleyen talep bulunmamaktadır." adim="Onaylanan malzeme talebi dağıtıma hazır olduğunda burada görünür. Malzeme talebi Dosya sayfasındaki Formlar bölümünden Teknik Malzeme Talebi olarak açılır." /* T3-151 */ /> : v.bekleyen.map((x) => { const kl = x.son_zaman ? kalan(x.son_zaman) : null; return <div key={x.kimlik} className={`ozet kart-sol${x.oncelik === 'Kritik' ? ' hata' : ''}`}><div className="ust2"><b><span className="dno">{x.kayit_no}</span>{x.dosya_no ? ` · $<DosyaNo no={x.dosya_no} yat={x.yat_adi} />` : ''}</b>{kl && <Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} />}</div><div><Rozet s={ONCELIK[x.oncelik] ?? 'gri'} c={x.oncelik} /></div>{x.cikar && <ParcaliSatir parcalar={[`Çıkar Çatışması → Yeniden Atama: ${x.cikar}`]} />}
      {v.dagitir && <><label htmlFor={`td-${x.kimlik}`}>Tedarik Uzmanı</label><select required id={`td-${x.kimlik}`} value={sec[x.kimlik] ?? ''} onChange={(e) => setSec({ ...sec, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{v.sorumlular.map((s) => <option key={s.kimlik} value={s.kimlik}>{s.ad_soyad}</option>)}</select>
        <label htmlFor={`ti-${x.kimlik}`}>İade Gerekçesi (Teknik Şart Eksikse)</label><input id={`ti-${x.kimlik}`} value={iade[x.kimlik] ?? ''} onChange={(e) => setIade({ ...iade, [x.kimlik]: e.target.value })} />
        <div className="dugmeler"><button className="btn evet" disabled={!sec[x.kimlik]} onClick={() => is(x.kimlik, { sorumlu: sec[x.kimlik] }, 'Talep atandı.')}>Onayla</button><button className="btn hayir" disabled={!(iade[x.kimlik] ?? '').trim()} onClick={() => is(x.kimlik, { iadeGerekcesi: iade[x.kimlik] }, 'Talep iade edildi.')}>Gerekçeyle İade Et</button></div></>}</div>; })}
    {v.supheli && <GeriCagirma />}
    <Bolum b="Ekip Uyarıları" />
    {v.uyarilar.length === 0 ? <Bos m="Ekip uyarısı bulunmamaktadır." adim="Ekibinizde süre aşımı veya eksik kayıt olduğunda burada uyarı görünür." /> : v.uyarilar.map((u, i) => <div key={i} className="ozet kart-sol"><b>{u.siparis_no}</b> · {u.tur}</div>)}
  </>;
}

/** YG-1685: Kritik Uygunsuzluk acil kartı ve Kontrol Noktalarım (H Bekletme, W Tanıklık, R Belge İnceleme). */
function KalitePano() {
  const [v, setV] = useState<{ noktalar: { kimlik: string; kontrol_noktasi_no: string; nokta_turu: string; kalem: string | null; kontrol_ozelligi: string; planlanan_zaman: string; sonuc: string | null; is_emri_no: string; dosya_no: string; yat_adi?: string | null; kabul_sinifi: string | null }[]; kritik: { kimlik: string; uygunsuzluk_no: string; dosya_no: string; yat_adi?: string | null; gercek_durum: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/kalite-pano').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const kod: Record<string, string> = { 'Bekletme': 'H', 'Tanıklık': 'W', 'Belge İnceleme': 'R' };
  return <>
    {v.kritik.map((u) => <div key={u.kimlik} className="hata kart-sol"><div className="ust2"><b>Kritik Uygunsuzluk · Kontrol Noktası Açık Kalır</b><Rozet s="kirmizi" c="Acil" /></div><ParcaliSatir metin={`${yz(u.dosya_no)} · ${yz(u.uygunsuzluk_no)} · ${yz(u.gercek_durum)}`} /><Aciklama>Karar seviyesi: Kalite Uzmanı ve Teknik Müdür.</Aciklama></div>)}
    <Bolum b="Kontrol Noktalarım" />
    {v.noktalar.length === 0 ? <Bos m="Açık kontrol noktanız bulunmamaktadır." adim="Dosyanıza kontrol noktası planlandığında burada görünür." /> : v.noktalar.map((n) => { const kl = kalan(n.planlanan_zaman); return <div key={n.kimlik} className="ozet kart-sol"><div className="ust2"><b><span className="dno">{n.kontrol_noktasi_no}</span> · {n.nokta_turu}{kod[n.nokta_turu] ? ` (${kod[n.nokta_turu]})` : ''}</b><Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} /></div><ParcaliSatir metin={`${yz(n.dosya_no)} · ${yz(n.is_emri_no)}${yz(n.kalem ? ` · ${n.kalem}` : '')} · ${yz(n.kontrol_ozelligi)}${yz(n.kabul_sinifi ? ` · Kabul Sınıfı ${n.kabul_sinifi}` : '')}${yz(n.sonuc ? ` · ${n.sonuc}` : '')}`} /></div>; })}
  </>;
}

/** YG-1686: A sınıfı serbest bırakma kartı; diğer makamın onay durumu satırıyla "Serbest Bırak" / "Gerekçeyle İade Et". */
/** YG-1430 (FR-SCL-002): Teknik Uzman firma branşını saha veya uzaktan doğrular; sonuç ve not branş yetkinliği kaydına yazılır. */
function SahaDogrulamalari() {
  type S = { kimlik: string; ana_brans: string; kapsama: string; bolge: string | null; sicil_no: string; ticari_unvan: string; adres: string | null; il: string | null; ilce: string | null; kurumsal_telefon: string | null };
  const [l, setL] = useState<S[] | null>(null); const [n, setN] = useState(0); const [f, setF] = useState<Record<string, { yontem: string; not: string }>>({}); const [m, setM] = useState('');
  useEffect(() => { void istek<{ kayitlar?: S[] }>('/saha-dogrulamalari').then((r) => setL(r.kayitlar ?? [])).catch(() => setL(null)); }, [n]);
  if (!l) return null;
  const d = (k: string) => f[k] ?? { yontem: 'Saha', not: '' };
  const ver = (k: string, sonuc: string) => void istek(`/brans-yetkinligi/${k}/saha-dogrulama`, { ...d(k), sonuc }).then(() => { setM('Saha doğrulaması kaydedildi.'); setN(n + 1); }).catch((e) => setM(e.message));
  return <><Bolum b="Saha Doğrulama" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Bekleyen saha doğrulaması bulunmamaktadır." adim="Firma branşı için saha doğrulaması istendiğinde burada görünür." /> : l.map((x) => <div key={x.kimlik} className="ozet kart-sol">
      <div className="ust2"><b><span className="dno">{x.sicil_no}</span> · {x.ticari_unvan}</b><Rozet s="sari" c={x.ana_brans} /></div>
      {/* CEO 15.12.2026: "Bölge" kapsama sözcüğü yazılmaz; yalnız diğer kapsamalar (Komşu, Mobil Ekip, Ulusal) ve yer bilgisi */}<ParcaliSatir metin={`${yz([x.kapsama === 'Bölge' ? null : x.kapsama, x.bolge, x.adres, x.ilce && x.il ? `${x.ilce} / ${x.il}` : x.il, x.kurumsal_telefon].filter((v, i, l) => v && l.indexOf(v) === i).join(' · '))}`} />
      <label htmlFor={`sd-y-${x.kimlik}`}>Yöntem</label><select id={`sd-y-${x.kimlik}`} value={d(x.kimlik).yontem} onChange={(e) => setF({ ...f, [x.kimlik]: { ...d(x.kimlik), yontem: e.target.value } })}><option>Saha</option><option>Uzaktan</option></select>
      <label htmlFor={`sd-n-${x.kimlik}`}>Doğrulama Notu</label><input id={`sd-n-${x.kimlik}`} value={d(x.kimlik).not} onChange={(e) => setF({ ...f, [x.kimlik]: { ...d(x.kimlik), not: e.target.value } })} />
      <div className="dugmeler"><button className="btn evet" disabled={!d(x.kimlik).not.trim()} onClick={() => ver(x.kimlik, 'Uygun Bulundu')}>Uygun</button>
        <button className="btn hayir" disabled={!d(x.kimlik).not.trim()} onClick={() => ver(x.kimlik, 'Uygun Değil')}>Uygun Değil</button></div>
    </div>)}</>;
}

function SerbestBirakmaOnaylari() {
  // EKS-8 (CEO 19.12.2026, KLT-1): kartta iki makamın kararı ve zamanı ortak karar şeridiyle görünür; düğmeler yalnız sıra kişinin makamındayken çıkar
  // (önceden kararını vermiş makam kartta yine "Serbest Bırak" görüyor, ikinci basışta 409 alıyordu). Gönderen kişi adıyla değil rolüyle yazılır.
  type K = { kimlik: string; kontrol_noktasi_no: string; nokta_turu: string; kontrol_ozelligi: string; kabul_olcutu: string; sonuc: string; kanit_belge_ref: string | null; kanit_surum: number | null; gonderen: string | null; is_emri_no: string; dosya_no: string; yat_adi?: string | null; ortakKarar: OrtakDurum; siraBende: boolean; gorevAyriligi: boolean };
  const [v, setV] = useState<K[] | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState(''); const [n, setN] = useState(0);
  useEffect(() => { void istek<{ kayitlar?: K[] }>('/serbest-birakma-onaylari').then((r) => setV(r.kayitlar ?? [])).catch(() => setV(null)); }, [n]);
  if (!v || (v.length === 0 && !m)) return null; // karar sonrası liste boşalsa da sonuç iletisi görünür
  const is = (id: string, yol: string, govde: object, mesaj: string | ((r: { serbest?: boolean }) => string)) => void istek<{ serbest?: boolean }>(`/kontrol-noktasi/${id}/${yol}`, govde).then((r) => { setM(typeof mesaj === 'string' ? mesaj : mesaj(r)); setN(n + 1); }).catch((e) => setM(e.message));
  const bekleme = (k: K) => { const devir = k.ortakKarar.makamlar.find((x) => x.adina && x.durum === 'Bekliyor')?.adina; return k.gorevAyriligi && devir ? `Bu noktayı onaya siz gönderdiğiniz veya teknik kabulü siz verdiğiniz için Hukuk, Risk ve Uyum Direktörü makamının kararı ${devir} makamına geçti. Sonuç size bildirilir.` : k.gorevAyriligi ? 'Bu noktayı onaya siz gönderdiğiniz veya teknik kabulü siz verdiğiniz için karar diğer yetkililerdedir.'
    : k.ortakKarar.sonuc === 'Üst Makamda' ? 'Makamlar farklı karar verdi; karar Genel Müdür Yardımcısında. Sonuç size bildirilir.'
    : `Kararınız kaydedildi; ${k.ortakKarar.sira.join(' ve ') || 'diğer makam'} kararı bekleniyor.`; };
  return <>
    <Bolum b="A Sınıfı Serbest Bırakma Onayları" />{m && <div className="not" role="status">{m}</div>}
    {v.map((k) => { const ust = k.ortakKarar.sonuc === 'Üst Makamda'; const diger = k.ortakKarar.makamlar.find((x) => x.durum === 'Onayladı');
      return <div key={k.kimlik} className="ozet kart-sol"><div className="ust2"><b><DosyaNo no={k.dosya_no} yat={k.yat_adi} /> · <span className="dno">{k.kontrol_noktasi_no}</span> · {k.nokta_turu}</b><Rozet s={k.siraBende ? 'sari' : ust ? 'turuncu' : 'gri'} c={k.siraBende ? 'Onayınızı Bekliyor' : ust ? 'Genel Müdür Yardımcısında' : 'Diğer Makam Bekleniyor'} /></div>
      <ParcaliSatir metin={`${yz(k.is_emri_no)} · ${yz(k.kontrol_ozelligi)} · Kabul ölçütü: ${yz(k.kabul_olcutu)}`} />
      <div className="not">Kalite Uzmanı sonucu: {k.sonuc}{k.gonderen ? ` · Gönderen: ${k.gonderen}` : ''}{k.kanit_belge_ref && k.kanit_surum ? <> · <a href={`/api/belge/${k.kanit_belge_ref}/surum/${k.kanit_surum}/indir`} target="_blank" rel="noreferrer">Kanıtı Aç</a></> : null}</div>
      <OrtakKararYolu d={k.ortakKarar} satirsiz={!k.siraBende} />
      {k.siraBende ? <>
        <label htmlFor={`sb-${k.kimlik}`}>İade Gerekçesi</label><input id={`sb-${k.kimlik}`} value={g[k.kimlik] ?? ''} onChange={(e) => setG({ ...g, [k.kimlik]: e.target.value })} />
        {diger && <Aciklama>{`${ay(diger.makam)} Serbest Bıraktı. Siz de Serbest Bırak derseniz nokta serbest kalır; gerekçeyle iade ederseniz makamlar ayrışır ve karar Genel Müdür Yardımcısına çıkar.`}</Aciklama>}
        <div className="dugmeler"><button className="btn evet" onClick={() => is(k.kimlik, 'serbest-birak', {}, (r) => r.serbest ? 'İki makam da Serbest Bırak dedi; kontrol noktası serbest bırakıldı ve sonraki iş adımı açıldı.' : 'Serbest bırakma kararınız kaydedildi; diğer makamın kararı bekleniyor.')}>Serbest Bırak</button>
          <button className="btn hayir" disabled={!(g[k.kimlik] ?? '').trim()} onClick={() => is(k.kimlik, 'iade', { gerekce: g[k.kimlik] }, diger ? 'Makamlar ayrıştı; karar Genel Müdür Yardımcısına gönderildi.' : 'Kalite Uzmanına gerekçeyle iade edildi.')}>Gerekçeyle İade Et</button></div>
      </> : <div className="not">{bekleme(k)}</div>}
    </div>; })}
  </>;
}

/** YG-1586, YG-1587: Gözetim Uyarıları ve Gözetim / Müdürlük Dosyaları (teknik rapor durumu). */
/** YG-1588, YG-867: muadil parça eşdeğerliği; onaylı listede olmayan muadil parça üretici eşdeğerlik belgesi veya klas onayıyla listeye eklenir. */
function MuadilEsdegerlik({ l }: { l: { dosya_no: string; yat_adi?: string | null; rapor_no: string; muadil: string; listede: boolean }[] }) {
  const [f, setF] = useState({ orijinal: '', muadil: '', dayanak: 'Üretici Eşdeğerlik Belgesi' }); const [m, setM] = useState('');
  return <><Bolum b="Muadil Parça Eşdeğerliği" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Yöntem raporlarında muadil parça bulunmamaktadır." adim="Yöntem raporunda muadil parça önerildiğinde eşdeğerlik incelemesi burada görünür." /> : l.map((x) => <div key={`${x.rapor_no}-${x.muadil}`} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.muadil)}</b><Rozet s={x.listede ? 'yesil' : 'sari'} c={x.listede ? 'Onaylı Listede' : 'Eşdeğerlik Bekliyor'} /></div><ParcaliSatir metin={`${yz(x.dosya_no)} · ${yz(x.rapor_no)}`} />
      {!x.listede && <button className="btn2 kucuk birincil" onClick={() => setF({ ...f, muadil: x.muadil })}>Listeye Ekle</button>}</div>)}
    <div className="yan"><label htmlFor="me-o">Orijinal Parça No</label><input id="me-o" value={f.orijinal} onChange={(e) => setF({ ...f, orijinal: e.target.value })} />
    <label htmlFor="me-m">Muadil Parça No</label><input id="me-m" value={f.muadil} onChange={(e) => setF({ ...f, muadil: e.target.value })} />
    <label htmlFor="me-d">Dayanak</label><select id="me-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })}><option>Üretici Eşdeğerlik Belgesi</option><option>Klas Onayı</option></select></div>
    <button className="btn2 kucuk birincil" disabled={!f.orijinal || !f.muadil} onClick={() => void istek('/onayli-parca', f).then(() => setM('Muadil parça onaylı listeye eklendi.')).catch((e: Error) => setM(e.message))}>Eşdeğerliği Kaydet</button></>;
}

/**
 * EKSD-26 (CEO 22.12.2026; GMYB-T düzeni): Atama Bekleyenler, Müdürlük Uyarıları ve Müdürlük Dosyaları kapalı ve sayılı başlar, açılınca ilk 10 kayıt + Tümünü Göster.
 * Atama bekleyen dosya sayısı Sıradaki Adımınız kartına bildirilir (varsa).
 */
function TeknikPano({ varsa }: { varsa?: (n: number) => void } = {}) {
  const [v, setV] = useState<{ dosyalar: { kimlik: string; dosya_no: string; oncelik: string; statu: string; yat_adi: string; rapor: string | null; gozetim_notu: string | null }[]; uyarilar: { dosya: string; dosya_no: string; yat_adi?: string | null; tur: string; ozet: string; oncelik?: string; hedef?: string | null; baslangic?: string | null; ikazlar?: { tur: string; zaman: string; alici: string }[] }[]; mudur: boolean; durdurulan?: { kimlik: string; dosya_no: string; yat_adi: string; neden: string | null }[]; yontem?: { kimlik: string; rapor_no: string; dosya_no: string; yat_adi: string; muadil_parcalar: string[]; son: string | null }[]; muadil?: { dosya_no: string; yat_adi?: string | null; rapor_no: string; muadil: string; listede: boolean }[]; zorluk?: { kimlik: string; dosya_no: string; yat_adi: string; son: string | null }[]; atar?: boolean; zorlukGirer?: boolean; kuyruk?: { kimlik: string; dosya_no: string; oncelik: string; yat_adi: string; son: string | null; eksik: string[] }[] } | null>(null); const [m, setM] = useState('');
  const [gn, setGn] = useState(0);
  useEffect(() => { void istek<NonNullable<typeof v>>('/teknik-pano').then(setV).catch(() => setV(null)); }, [gn]);
  const kuyrukT = useIlkOn(v?.kuyruk); const uyariT = useIlkOn(v?.uyarilar);
  useBildir(v?.mudur ? v.kuyruk?.length ?? 0 : 0, varsa);
  if (!v) return null;
  return <>
    {(v.durdurulan ?? []).map((d) => <div key={d.kimlik} className="hata kart-sol"><div className="ust2"><b>Karar Seviyesi: Siz · <DosyaNo no={d.dosya_no} yat={d.yat_adi} /></b><Rozet s="kirmizi" c="Acil" /></div><ParcaliSatir metin={`${yz(d.neden ?? 'İş durduruldu')} · GMY ve CEO bilgilendirildi; güvenli koşul doğrulanmadan iş yeniden başlatılmaz.`} /></div>)}
    {v.kuyruk && v.mudur && <KapaliBolum b="Atama Bekleyenler" id="bugun-atama" uyari={v.kuyruk.length > 0} sayi={`${v.kuyruk.length} Dosya`}>{v.kuyruk.length === 0 ? <Bos m="Teknik atama bekleyen dosya bulunmamaktadır." adim="Teknik atama bekleyen dosya olduğunda burada görünür." /> : kuyrukT.gorunen.map((k) => { const kl = k.son ? kalan(k.son) : null; return <div key={k.kimlik} className={`ozet kart-sol${k.oncelik === 'Kritik' ? ' hata' : ''}`}><DosyaOzetAc no={k.dosya_no} yat={k.yat_adi}>{kl && <Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} />}</DosyaOzetAc><div><Rozet s={ONCELIK[k.oncelik] ?? 'gri'} c={k.oncelik} /></div><ParcaliSatir parcalar={[`Atanacak: ${k.eksik.join(', ')}`]} />{v.atar && <div className="dugmeler"><GitDugmesi no={k.dosya_no} bolum="Dosya Ekibi">Atama Yap</GitDugmesi></div>}</div>; })}{kuyrukT.tumu}</KapaliBolum>}
    {/* U2-030 (K37): ZK-1 sonrası katsayı kendiliğinden yazıldığından Zorluk Katsayısı Bekleyenler listesi gösterilmez. */}
    {ZORLUK_BEKLEYENLER && v.zorluk && v.zorluk.length > 0 && <><Bolum b="Zorluk Katsayısı Bekleyenler" />{v.zorluk.map((k) => { const kl = k.son ? kalan(k.son) : null; return <div key={k.kimlik} className="ozet kart-sol"><DosyaOzetAc no={k.dosya_no} yat={k.yat_adi}>{kl && <Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} />}</DosyaOzetAc>{v.zorlukGirer && <div className="dugmeler"><GitDugmesi no={k.dosya_no} bolum="Zorluk Katsayısı">Zorluk Katsayısını Gir</GitDugmesi></div>}</div>; })}</>}{/* YG-1588 */}
    {v.yontem && v.mudur && <><Bolum b="Onarım Yöntem Raporu Onayı" />{v.yontem.length === 0 ? <Bos m="Onayınızı bekleyen onarım yöntem raporu bulunmamaktadır." adim="Firma onarım yöntem raporu gönderdiğinde onayınız için burada görünür." /> : v.yontem.map((r) => <div key={r.kimlik} className="ozet kart-sol"><div className="ust2"><b>{r.rapor_no} · <DosyaNo no={r.dosya_no} yat={r.yat_adi} /></b>{r.son && (() => { const kl = kalan(r.son); return <Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} />; })()}</div>
      <ParcaliSatir metin={`${yz(r.muadil_parcalar.length ? `Muadil parça: ${r.muadil_parcalar.join(', ')}` : 'Muadil parça yok')}`} /><BolumeGit bolum="Sıradaki İşlerim">Onay Kartına Git</BolumeGit><button className="btn2 kucuk birincil" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: r.dosya_no }))}>Dosyayı Aç</button></div>)}</>}
    {v.muadil && v.zorlukGirer && <MuadilEsdegerlik l={v.muadil} />}{/* YK-1: muadil listesine Teknik Müdür ekler */}
    <KapaliBolum b={v.mudur ? 'Müdürlük Uyarıları' : 'Gözetim Uyarıları'} uyari={v.uyarilar.length > 0} sayi={`${v.uyarilar.length} Uyarı`}>{m && <div className="not" role="status">{m}</div>}
    {v.uyarilar.length === 0 ? <Bos m="Gözetim uyarısı bulunmamaktadır." adim="Gözetiminizdeki dosyada süre aşımı olduğunda burada uyarı görünür." /> : uyariT.gorunen.map((u, i) => { const kl = u.hedef ? kalan(u.hedef, Date.now(), u.baslangic ?? undefined) : null; return <div key={i} className="ozet kart-sol">
      {/* SSU-1 (CEO 14.12.2026): hedef sayacı, öncelik, zorunluluk gerekçesi, gönderilen ikazlar ve atama düğmesi */}
      <DosyaOzetAc no={u.dosya_no} ek={u.tur}>{kl && <Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} />}</DosyaOzetAc>
      {u.oncelik && <div><Rozet s={ONCELIK[u.oncelik] ?? 'gri'} c={u.oncelik} /></div>}
      {u.hedef && <div><SonTarih zaman={u.hedef} gecikmis={new Date(u.hedef).getTime() < Date.now()} /></div>}
      <ParcaliSatir parcalar={[`Zorunluluk Gerekçesi: ${u.ozet}`]} />
      {(u.ikazlar ?? []).map((x) => <ParcaliSatir key={x.tur} parcalar={[`${x.tur}: ${tarihSaat(x.zaman)} · ${x.alici}`]} />)}
      {u.tur === 'Saha Koordinatörü Gerekiyor' && (u.ikazlar ?? []).length === 0 && <ParcaliSatir parcalar={['İkaz: Kalan süre dörtte bire inince Teknik Müdüre ön uyarı, süre aşılınca Teknik Müdüre ve Direktöre bildirim gider']} />}
      {v.atar && u.tur === 'Saha Koordinatörü Gerekiyor' && <div className="dugmeler"><GitDugmesi no={u.dosya_no} bolum="Dosya Ekibi">Atama Yap</GitDugmesi></div>}
      {!v.mudur && u.tur === 'Saha Koordinatörü Gerekiyor' && <button className="btn2 kucuk ertele" onClick={() => void istek(`/dosya/${u.dosya}/saha-sorumlusu-bildir`, {}).then(() => setM('Teknik Müdüre bildirildi.')).catch((e) => setM(e.message))}>Teknik Müdüre Bildir</button>}</div>; })}{uyariT.tumu}</KapaliBolum>
    <KapaliBolum b={v.mudur ? 'Teknik Müdürlük Dosyaları' : 'Teknik Gözetim Dosyaları'} sayi={`${v.dosyalar.length} Dosya`}>
    {v.dosyalar.length === 0 ? <Bos m="Gözetiminizde dosya bulunmamaktadır." adim="Gözetiminize dosya verildiğinde burada listelenir." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Öncelik</th><th>Teknik Rapor</th></tr></thead><tbody><IlkOn l={v.dosyalar} sutun={3} ciz={(d) => <tr key={d.kimlik}><td data-ad="Dosya"><DosyaBag no={d.dosya_no} yat={d.yat_adi} /></td><td data-ad="Öncelik"><Rozet s={ONCELIK[d.oncelik] ?? 'gri'} c={d.oncelik} /></td><td data-ad="Teknik Rapor">{d.rapor ?? '—'}</td></tr>} /></tbody></STablo></div>}</KapaliBolum>
    {!v.mudur && <GozetimNotu dosyalar={v.dosyalar} yenile={() => setGn(gn + 1)} />}
  </>;
}

/** YG-1582, YG-1586: haftalık gözetim notu; bu hafta not yazılmamış dosyalar sarı rozetle sayılır. */
function GozetimNotu({ dosyalar, yenile }: { dosyalar: { kimlik: string; dosya_no: string; yat_adi?: string | null; gozetim_notu: string | null }[]; yenile: () => void }) {
  const [s, setS] = useState(''); const [n, setN] = useState(''); const [m, setM] = useState('');
  if (dosyalar.length === 0) return null;
  const bekleyen = dosyalar.filter((d) => !d.gozetim_notu).length;
  return <><Bolum b="Haftalık Gözetim Notu" ek={bekleyen > 0 && <> <Rozet s="sari" c={`${bekleyen} Dosyada Bekleniyor`} /></>} />{m && <div className="not" role="status">{m}</div>}
    <div className="ozet"><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya</th><th>Gözetim Notu</th></tr></thead>
      <tbody>{dosyalar.map((d) => <tr key={d.kimlik}><td data-ad="Dosya" className="sut-dar"><b>{dosyaEt(d.dosya_no, d.yat_adi)}</b></td><td data-ad="Gözetim Notu">{d.gozetim_notu ?? <Rozet s="sari" c="Bu hafta not yazılmadı" />}</td></tr>)}</tbody></STablo></div>
      <label htmlFor="gn-d">Dosya</label><select required id="gn-d" value={s} onChange={(e) => { setS(e.target.value); setN(dosyalar.find((d) => d.kimlik === e.target.value)?.gozetim_notu ?? ''); }}><option value="">Seçiniz</option>{dosyalar.map((d) => <option key={d.kimlik} value={d.kimlik}>{dosyaEt(d.dosya_no, d.yat_adi)}</option>)}</select>
      <label htmlFor="gn-n">Gözetim Notu</label><textarea required id="gn-n" value={n} onChange={(e) => setN(e.target.value)} />
      <button className="btn2 kucuk birincil" disabled={!s || !n.trim()} onClick={() => void istek(`/dosya/${s}/gozetim-notu`, { notu: n }).then(() => { setM('Gözetim notu kaydedildi.'); setS(''); setN(''); yenile(); }).catch((e) => setM(e.message))}>Gözetim Notunu Kaydet</button></div></>;
}

/** YG-1582, YG-1583: Müdahale Gerekenler, Gözetim Dosyaları ve ekip kapasitesi (/25). */
function OperasyonPano() {
  const [v, setV] = useState<{ dosyalar: { kimlik: string; dosya_no: string; oncelik: string; statu: string; asama: string | null; yat_adi: string; dosya_sorumlusu: string | null; gozetim_notu: string | null }[]; mudur?: boolean; mudahale: { baslik: string; son_zaman: string | null; tur: string }[]; ekip: { ad: string; yuk: number; ust: number }[]; oneri: string | null; kuyruk?: { kimlik: string; dosya_no: string; oncelik: string; yat_adi: string; son: string | null; onerilen: string | null; onerilenKimlik?: string | null }[]; kapanis?: { kimlik: string; dosya_no: string; yat_adi: string; ozet_durumu: string | null; kosul_bitis: string | null; kalan_gun: number | null; acik: number | null }[] } | null>(null);
  const [gn, setGn] = useState(0);
  useEffect(() => { void istek<NonNullable<typeof v>>('/operasyon-pano').then(setV).catch(() => setV(null)); }, [gn]);
  // EKSD-25 (CEO 22.12.2026; GMYB-T düzeni): Atama Bekleyenler, Kapanış Bekleyenler, Müdahale Gerekenler ve Gözetim Dosyaları kapalı ve sayılı başlar, açılınca ilk 10 kayıt + Tümünü Göster.
  const kuyrukT = useIlkOn(v?.kuyruk); const kapanisT = useIlkOn(v?.kapanis); const mudahaleT = useIlkOn(v?.mudahale);
  if (!v) return null;
  return <>
    {v.kuyruk && <KapaliBolum b="Atama Bekleyenler" uyari={v.kuyruk.length > 0} sayi={`${v.kuyruk.length} Dosya`}>{v.kuyruk.length === 0 ? <Bos m="Atama bekleyen dosya bulunmamaktadır." adim="Yeni dosya açıldığında atama bekleyen dosya burada görünür." /> : kuyrukT.gorunen.map((k) => { const kl = k.son ? kalan(k.son) : null; return <div key={k.kimlik} className={`ozet kart-sol${k.oncelik === 'Kritik' ? ' hata' : ''}`}><DosyaOzetAc no={k.dosya_no} yat={k.yat_adi}>{kl && <Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} />}</DosyaOzetAc><div><Rozet s={ONCELIK[k.oncelik] ?? 'gri'} c={k.oncelik} /></div><AtamaIslem dosya={k.kimlik} dosyaNo={k.dosya_no} onerilen={k.onerilen ?? null} onerilenKimlik={k.onerilenKimlik ?? null} /></div>; })}{kuyrukT.tumu}</KapaliBolum>}
    {v.mudur && v.kapanis && <KapaliBolum b="Kapanış Bekleyenler" uyari={v.kapanis.some((k) => k.kalan_gun !== null && k.kalan_gun < 0)} sayi={`${v.kapanis.length} Dosya`}>{/* YG-1583 */}
      {v.kapanis.length === 0 ? <Bos m="Kapanış bekleyen dosya bulunmamaktadır." adim="Teknik kapanışı gelen dosya burada kapanış onayınızı bekler." /> : kapanisT.gorunen.map((k) => <div key={k.kimlik} className={`ozet kart-sol${k.kalan_gun !== null && k.kalan_gun < 0 ? ' hata' : ''}`}><DosyaOzetAc no={k.dosya_no} yat={k.yat_adi}><span className="ust2-rozetler">{k.ozet_durumu && <Rozet s={k.ozet_durumu === 'İade' ? 'kirmizi' : 'sari'} c={`Nihai Kapanış Özeti: ${k.ozet_durumu === 'Onayda' ? 'Onay Bekliyor' : 'İade Edildi'}`} />}{k.kosul_bitis && k.kalan_gun !== null && <Rozet s={k.kalan_gun < 0 ? 'kirmizi' : k.kalan_gun <= 5 ? 'sari' : 'gri'} y={k.kalan_gun < 0 ? 'yanip-gecti' : undefined} c={k.kalan_gun < 0 ? `${-k.kalan_gun} Gün Gecikti` : `${k.kalan_gun} Gün Kaldı`} />}</span></DosyaOzetAc>
        {k.kosul_bitis && <><div><Rozet s="sari" c="Koşullu Kabul" /><Rozet s="gri" c={`${k.acik} Açık İş`} /></div>{/* CEO 11.12.2026 */}
          <div><SonTarih zaman={k.kosul_bitis} gecikmis={k.kalan_gun !== null && k.kalan_gun < 0} /></div></>}</div>)}{kapanisT.tumu}</KapaliBolum>}
    <KapaliBolum b="Müdahale Gerekenler" uyari={v.mudahale.length > 0} sayi={`${v.mudahale.length} Konu`}>
    {v.mudahale.length === 0 ? <Bos m="Müdahale gerektiren konu bulunmamaktadır." adim="Süresi aşılan veya iade edilen konu olduğunda burada görünür." /> : mudahaleT.gorunen.map((x, i) => <div key={i} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.baslik)}</b><Rozet s="kirmizi" c={x.tur} /></div>{x.son_zaman && <div><SonTarih zaman={x.son_zaman} /></div>}</div>)}{mudahaleT.tumu}</KapaliBolum>
    <KapaliBolum b="Gözetim Dosyaları" sayi={`${v.dosyalar.length} Dosya`}>
    {v.dosyalar.length === 0 ? <Bos m="Gözetiminizde dosya bulunmamaktadır." adim="Gözetiminize dosya verildiğinde burada listelenir." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Öncelik</th><th>Durum</th><th>Dosya Sorumlusu</th></tr></thead><tbody><IlkOn l={v.dosyalar} sutun={4} ciz={(d) => <tr key={d.kimlik}><td data-ad="Dosya"><DosyaBag no={d.dosya_no} yat={d.yat_adi} /></td><td data-ad="Öncelik"><Rozet s={ONCELIK[d.oncelik] ?? 'gri'} c={d.oncelik} /></td><td data-ad="Durum">{d.statu}{d.asama ? ` · ${d.asama}` : ''}</td><td data-ad="Dosya Sorumlusu">{d.dosya_sorumlusu ?? '—'}</td></tr>} /></tbody></STablo></div>}</KapaliBolum>
    {!v.mudur && <GozetimNotu dosyalar={v.dosyalar} yenile={() => setGn(gn + 1)} />}
    <Bolum b="Ekip · Kapasite" />
    {/* CEO 11.12.2026: kişi başına doluluk çubuğu, yük ve yüzde; sırayla renkli satırlar */}
    <div className="kapasite-tablo">{v.ekip.map((e) => { const o = e.ust > 0 ? Math.min(100, Math.round((e.yuk / e.ust) * 100)) : 0; const d = e.yuk >= e.ust ? 'dolu' : e.yuk >= e.ust * 0.8 ? 'yakin' : 'bos';
      return <div key={e.ad} className="kp-satir"><span className="kp-ad">{e.ad}</span>
        <span className="kp-cubuk" role="progressbar" aria-valuenow={o} aria-valuemin={0} aria-valuemax={100} aria-label={`${e.ad} kapasite`}><span className={`kp-dolum kp-${d}`} style={{ width: `${o}%` }} /></span>
        <span className="kp-yuk">{e.yuk.toLocaleString('tr-TR')} / {e.ust}</span><span className={`kp-oran kp-${d}`}>%{o}</span>
        <span className="kp-rozet">{d === 'dolu' ? <Rozet s="kirmizi" c="Kapasite Dolu" /> : d === 'yakin' ? <Rozet s="sari" c="Kapasite %80" /> : null}</span></div>; })}
    </div>{v.oneri && <DurumSatiri tur="dikkat" bas={<>{v.oneri}</>} />}
    <KarneItirazlari />
  </>;
}

/** YG-1583: Ekip bölümünde karara bağlanacak personel karne itirazları (Kabul / Kısmi Kabul / Ret, gerekçeyle). */
function KarneItirazlari() {
  const [l, setL] = useState<{ kimlik: string; konu: string; donem: string; nihai_puan: string | null; ad_soyad: string }[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => void istek<typeof l>('/personel-karne/itiraz-bekleyen').then(setL).catch(() => setL([]));
  useEffect(yk, []);
  const karar = (id: string, k: string) => void istek(`/personel-karne/itiraz/${id}/karar`, { karar: k, gerekce: g[id] ?? '' }).then(() => { setM('Karar kaydedildi.'); yk(); }).catch((e) => setM((e as Error).message));
  return <><Bolum b="Ekip · Karne İtirazları" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Karara bağlanacak karne itirazı bulunmamaktadır." adim="Ekibinizden karne itirazı geldiğinde burada karara bağlarsınız." /> : l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b>{x.ad_soyad} · {x.donem}</b>{x.nihai_puan !== null && <Rozet s="sari" c={`Puan: ${x.nihai_puan}`} />}</div><div className="not">{x.konu}</div>
      <label htmlFor={`ki-${x.kimlik}`}>Gerekçe</label><input required id={`ki-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
      <div className="dugmeler">{['Kabul', 'Kısmi Kabul', 'Ret'].map((k) => <button key={k} className={k === 'Ret' ? 'btn hayir' : k === 'Kabul' ? 'btn evet' : 'btn2'} disabled={!(g[x.kimlik] ?? '').trim()} onClick={() => karar(x.kimlik, k)}>{k}</button>)}</div></div>)}</>;
}

/** YG-1592: atanan talepte çıkar çatışması bildirimi; talep Tedarik Uzmanına yeniden atamaya döner. */
function CikarCatismasi({ id }: { id: string }) {
  const [ac, setAc] = useState(false); const [a, setA] = useState(''); const [m, setM] = useState('');
  if (m) return <div className="not" role="status">{m}</div>;
  if (!ac) return <button className="btn2 kucuk ertele" onClick={() => setAc(true)}>Çıkar Çatışması Bildir</button>;
  return <div className="tam"><label htmlFor={`cc-${id}`}>Açıklama</label><input required id={`cc-${id}`} value={a} onChange={(e) => setA(e.target.value)} />
    <button className="btn2 kucuk ertele" disabled={!a.trim()} onClick={() => void istek(`/tedarik/dagitim/${id}/cikar-catismasi`, { aciklama: a }).then(() => setM('Talep yeniden atama için Tedarik Uzmanına döndü.')).catch((e) => setM(e.message))}>Bildir</button></div>;
}

/** YG-1593: geri çağırma taraması (Tedarik Uzmanı ve Müdür Yardımcısı). */
function GeriCagirma() {
  const [f, setF] = useState({ parca: '', urun: '', lot: '' }); const [l, setL] = useState<{ kimlik: string; kayit_no: string; lot_no: string; kabul_karari: string | null; urun_tanimi: string; uretici_parca_no: string; siparis_no: string; dosya_no: string; yat_adi?: string | null; dosya_durumu: string; tedarikci: string }[] | null>(null); const [h, setH] = useState('');
  const ara = () => { setH(''); void istek<NonNullable<typeof l>>(`/tedarik/geri-cagirma?${new URLSearchParams(f).toString()}`).then(setL).catch((e) => { setL(null); setH((e as Error).message); }); };
  return <details><summary>Geri Çağırma Taraması</summary><Talimat b="Geri Çağırma Taraması" />{h && <div className="hata" role="alert">{h}</div>}
    <label htmlFor="gc-p">Üretici Parça No</label><input id="gc-p" value={f.parca} onChange={(e) => setF({ ...f, parca: e.target.value })} />
    <label htmlFor="gc-u">Ürün Tanımı</label><input id="gc-u" value={f.urun} onChange={(e) => setF({ ...f, urun: e.target.value })} />
    <label htmlFor="gc-l">Lot No</label><input id="gc-l" value={f.lot} onChange={(e) => setF({ ...f, lot: e.target.value })} />
    <button className="btn2 kucuk birincil" onClick={ara}>Tara</button>
    {l && (l.length === 0 ? <Bos m="Etkilenen kayıt bulunmamaktadır." adim="Geri çağırma bildirimi için parça veya seri bilgisini girip Tara düğmesine basınız." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Sipariş</th><th>Ürün</th><th>Lot</th><th>Giriş Kararı</th></tr></thead><tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya">{dosyaEt(x.dosya_no, x.yat_adi)} · {x.dosya_durumu}</td><td data-ad="Sipariş">{x.siparis_no} · {x.tedarikci}</td><td data-ad="Ürün">{x.urun_tanimi} · {x.uretici_parca_no}</td><td data-ad="Lot">{x.lot_no}</td><td data-ad="Giriş Kararı">{x.kabul_karari ?? 'Kontrol Bekliyor'}</td></tr>)}</tbody></STablo></div>)}
  </details>;
}

/** YG-1585: Raporlarım (Teknik Uzman). */
function Raporlarim() {
  const [l, setL] = useState<{ kimlik: string; rapor_no: string; rapor_turu: string; dosya_no: string; yat_adi?: string | null; durum: string }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/raporlarim').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  return <><Bolum b="Raporlarım" />
    {l.length === 0 ? <Bos m="Kontrolde veya son 30 günde onaylanmış raporunuz bulunmamaktadır." adim="Kontrole gönderdiğiniz rapor burada sonuçlanana kadar izlenir." /> : l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.rapor_no)}</b><Rozet s={durumRenk(x.durum)} c={x.durum} /></div><ParcaliSatir metin={`${yz(x.rapor_turu)} · ${yz(x.dosya_no)}`} /></div>)}</>;
}

/** YG-1691, YG-1693: açık Kritik uygunsuzluklar (Acil, sayaçsız; karar seviyesi Hukuk, Risk ve Uyum Direktörü ve Teknik Müdür). */
/** EKS-8 (KLT-1): Kritik ve Emniyet işaretli uygunsuzluk kararı ortak karardır; kartta iki makamın durumu görünür, Teknik Müdür sırası geldiğinde Onayla / Reddet der. */
function KritikUygunsuzlukAcil({ rkd = false }: { rkd?: boolean }) {
  const [l, setL] = useState<{ kimlik: string; uygunsuzluk_no: string; dosya_no: string; yat_adi?: string | null; gercek_durum: string | null; statu: string; sinif: string; emniyet_isareti: boolean; direktor_sorumlu_birim?: string | null; direktor_hedef?: string | null; ortakKarar?: OrtakDurum; siraBende?: boolean }[]>([]);
  const [kr, setKr] = useState<Record<string, { birim: string; hedef: string; not: string }>>({}); const [m, setM] = useState('');
  const [tg, setTg] = useState<Record<string, string>>({}); const [ret, setRet] = useState<string | null>(null);
  const yk = () => istek<typeof l>('/kalite/kritik-uygunsuzluklar').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  const direktor = rkd; // YG-1694: Kararı Kaydet yalnız Hukuk, Risk ve Uyum Direktörü
  const ortak = (id: string, karar: string) => void istek(`/uygunsuzluk/${id}/ortak-karar`, { karar, gerekce: tg[id] || undefined }).then((r) => { setM((r as { sonuc?: string }).sonuc === 'Anlaşıldı' ? 'Ortak karar verildi; karar kayda işlendi.' : 'Kararınız kaydedildi; makamlar ayrıştığı için karar Genel Müdür Yardımcısına gönderildi.'); setRet(null); return yk(); }).catch((e) => setM(e.message));
  if (!l.length) return null;
  return <><Bolum b="Acil" />{l.map((u) => { const tmSira = Boolean(u.siraBende && u.ortakKarar?.sira.includes('Teknik Müdür')); const hruSira = Boolean(u.siraBende && u.ortakKarar?.sira.includes('Hukuk, Risk ve Uyum Direktörü'));
    return <div key={u.kimlik} className="ozet kart-sol hata"><div className="ust2"><b>{u.sinif === 'Kritik' ? 'Kritik Uygunsuzluk' : `${u.sinif} Uygunsuzluk`}{u.emniyet_isareti ? ' · Emniyet İşaretli' : ''} · <DosyaNo no={u.dosya_no} yat={u.yat_adi} /></b><Rozet s="kirmizi" c="Acil" /></div><ParcaliSatir metin={`${yz(u.uygunsuzluk_no)} · ${yz(u.statu)}${yz(u.gercek_durum ? ` · ${u.gercek_durum}` : '')}`} />
    {u.ortakKarar && <OrtakKararYolu d={u.ortakKarar} />}
    {hruSira && <div className="dugmeler"><span className="not">İlk adım: dosyanın Uygunsuzluklar bölümünde teknik tasarrufu seçip Kararı Teknik Müdüre Gönder deyiniz.</span><button className="btn2 git" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: u.dosya_no }))}>Dosyaya Git</button></div>}
    {tmSira && <div className="tam">{ret === u.kimlik ? <><label htmlFor={`ok-g-${u.kimlik}`}>Red Gerekçesi</label><textarea required id={`ok-g-${u.kimlik}`} rows={2} value={tg[u.kimlik] ?? ''} onChange={(e) => setTg({ ...tg, [u.kimlik]: e.target.value })} />
      <Aciklama>Reddederseniz makamlar ayrışır ve karar Genel Müdür Yardımcısına çıkar.</Aciklama>
      <div className="dugmeler"><button className="btn hayir" disabled={!(tg[u.kimlik] ?? '').trim()} onClick={() => ortak(u.kimlik, 'Reddet')}>Reddet</button><button className="btn2" onClick={() => setRet(null)}>Vazgeç</button></div></>
      : <div className="dugmeler"><button className="btn evet" onClick={() => ortak(u.kimlik, 'Onayla')}>Onayla</button><button className="btn hayir" onClick={() => setRet(u.kimlik)}>Reddet</button></div>}</div>}
    {direktor && <div className="tam">{u.direktor_sorumlu_birim && <ParcaliSatir metin={`Karar: ${yz(u.direktor_sorumlu_birim)} · Hedef ${yz(u.direktor_hedef?.split('-').reverse().join('.'))}`} />}<label htmlFor={`rk-b-${u.kimlik}`}>Sorumlu Birim</label><ResmiListeSecimi id={`rk-b-${u.kimlik}`} liste="LST_BIRIM" haric={['Operasyon Müdürlüğü', 'Teknik Müdürlük']} diger={false} deger={kr[u.kimlik]?.birim ?? ''} degis={(x) => setKr({ ...kr, [u.kimlik]: { ...(kr[u.kimlik] ?? { birim: '', hedef: '', not: '' }), birim: x } })} />{/* SEC-1 */}<label htmlFor={`rk-h-${u.kimlik}`}>Hedef Tarih</label><input id={`rk-h-${u.kimlik}`} type="date" value={kr[u.kimlik]?.hedef ?? ''} onChange={(e) => setKr({ ...kr, [u.kimlik]: { ...(kr[u.kimlik] ?? { birim: '', hedef: '', not: '' }), hedef: e.target.value } })} /><label htmlFor={`rk-n-${u.kimlik}`}>Not</label><input id={`rk-n-${u.kimlik}`} value={kr[u.kimlik]?.not ?? ''} onChange={(e) => setKr({ ...kr, [u.kimlik]: { ...(kr[u.kimlik] ?? { birim: '', hedef: '', not: '' }), not: e.target.value } })} /><button className="btn2 kucuk birincil" disabled={!kr[u.kimlik]?.birim?.trim() || !kr[u.kimlik]?.hedef} onClick={() => void istek(`/uygunsuzluk/${u.kimlik}/direktor-karar`, kr[u.kimlik]).then(() => { setM('Karar kaydedildi; Kalite Uzmanı ve Teknik Müdür bilgilendirildi.'); return yk(); }).catch((e) => setM(e.message))}>Kararı Kaydet</button></div>}</div>; })}{m && <div className="not" role="status">{m}</div>}</>;
}

/** YG-1690: iş emri açılan dosyada eksik kalite planı, kabul matrisi veya muayene ve test planı; "Eksikliği Bildir". */
function EksikKalitePlanlari() {
  const [l, setL] = useState<{ kimlik: string; dosya_no: string; yat_adi: string; plan_yok: boolean; matris_yok: boolean; itp_yok: boolean; bildirim: string | null }[] | null>(null); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/kalite/eksik-planlar').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  return <><Bolum b="Eksik Kalite Belgeleri" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="İş emri açılan dosyalarda eksik kalite belgesi bulunmamaktadır." adim="İş emri açılan dosyada kalite belgesi eksik kalırsa burada görünür." /> : <KayitGrubu ad="Eksik Kalite Belgesi" l={l} kimlik={(x) => x.kimlik} ciz={(x) => <div key={x.kimlik} className="ozet kart-sol"><DosyaOzetAc no={x.dosya_no} yat={x.yat_adi}>{x.bildirim && <Rozet s="gri" c={`Bildirildi ${new Date(x.bildirim).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })}`} />}</DosyaOzetAc>
      <Aciklama>{`Eksik: ${ay([x.plan_yok && 'Kalite Planı', x.matris_yok && 'Kabul Matrisi', x.itp_yok && 'Muayene ve Test Planı'].filter(Boolean).join(', '))}`}</Aciklama>
      <button className="btn2 kucuk ertele" onClick={() => void istek(`/dosya/${x.kimlik}/kalite-eksikligi-bildir`, {}).then(() => { setM('Eksiklik Teknik Uzman ve Teknik Müdüre bildirildi.'); return yk(); }).catch((e) => setM(e.message))}>Eksikliği Bildir</button></div>} />}</>;
}

/** YG-1651: firma başvurusu ön incelemesinde birim görüşü (Teknik Müdürlük, İSG); "Görüşü Gönder". */
function BirimGorusleri() {
  const [l, setL] = useState<{ kimlik: string; birim: string; ticari_unvan: string; kayit_rolu: string; isteyen: string }[]>([]); const [s, setS] = useState<Record<string, { sonuc: string; not: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/firma-birim-gorusu/bekleyen').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Firma Başvurusu Görüş Talepleri" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => { const v = s[x.kimlik] ?? { sonuc: '', not: '' }; return <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.ticari_unvan)}</b><Rozet s="gri" c={`${x.birim} · ${x.kayit_rolu}`} /></div><Aciklama>{`Talep eden: ${ay(x.isteyen)}`}</Aciklama>
      <label htmlFor={`bg-${x.kimlik}`}>Görüş</label><select required id={`bg-${x.kimlik}`} value={v.sonuc} onChange={(e) => setS({ ...s, [x.kimlik]: { ...v, sonuc: e.target.value } })}><option value="">Seçiniz</option><option>Uygun</option><option>Koşullu</option><option>Uygun Değil</option></select>
      <label htmlFor={`bn-${x.kimlik}`}>Gerekçe</label><input required id={`bn-${x.kimlik}`} value={v.not} onChange={(e) => setS({ ...s, [x.kimlik]: { ...v, not: e.target.value } })} />
      <button className="btn2 kucuk birincil" disabled={!v.sonuc || (v.sonuc !== 'Uygun' && !v.not.trim())} onClick={() => void istek(`/firma-birim-gorusu/${x.kimlik}/gonder`, v).then(() => { setM('Görüş talep edene gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Görüşü Gönder</button></div>; })}</>;
}

/** YG-1697 (A51-S6): Yurt Dışı Uygunluk Kontrolü (24 saat); sonuç teklif gönderimini açar. */
function YurtDisiUygunluk() {
  const [l, setL] = useState<{ kimlik: string; dosya_no: string; konum: string; yat_adi: string; son_zaman: string | null }[]>([]); const [f, setF] = useState<Record<string, { liman: boolean; calisma: boolean; gumruk: boolean; aciklama: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/yurt-disi-uygunluk/bekleyen').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Yurt Dışı Uygunluk Kontrolü" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => { const v = f[x.kimlik] ?? { liman: false, calisma: false, gumruk: false, aciklama: '' }; const s = (p: Partial<typeof v>) => setF({ ...f, [x.kimlik]: { ...v, ...p } }); const gonder = (sonuc: string) => void istek(`/dosya/${x.kimlik}/yurt-disi-uygunluk`, { ...v, sonuc }).then(() => { setM(`${x.dosya_no}: ${sonuc} kaydedildi; Dosya Sorumlusu bilgilendirildi.`); return yk(); }).catch((e) => setM(e.message));
      return <div key={x.kimlik} className="ozet kart-sol"><DosyaOzetAc no={x.dosya_no} yat={x.yat_adi}>{x.son_zaman && <SonTarih zaman={x.son_zaman} kucuk />}</DosyaOzetAc><div className="not">{x.konum}</div>
        <label><input type="checkbox" checked={v.liman} onChange={(e) => s({ liman: e.target.checked })} /> Liman ve Marina İzni</label>
        <label><input type="checkbox" checked={v.calisma} onChange={(e) => s({ calisma: e.target.checked })} /> Çalışma ve Giriş İzni</label>
        <label><input type="checkbox" checked={v.gumruk} onChange={(e) => s({ gumruk: e.target.checked })} /> Gümrük ve Geçici Kabul</label>
        <label htmlFor={`yu-a-${x.kimlik}`}>Açıklama</label><input required id={`yu-a-${x.kimlik}`} value={v.aciklama} onChange={(e) => s({ aciklama: e.target.value })} />
        <div className="dugmeler"><button className="btn2 kucuk evet" disabled={!(v.liman && v.calisma && v.gumruk)} onClick={() => gonder('Uygun')}>Uygun</button><button className="btn2 kucuk hayir cerceve" disabled={!v.aciklama.trim()} onClick={() => gonder('Uygun Değil')}>Uygun Değil</button></div></div>; })}</>;
}

/** CEO 11.12.2026: gösterge tablosu; ad, iki nokta, değer ve durum ayrı hizalı sütunlarda, satırlar sırayla renklenir; "Veri yok" bir kez yazılır. */
/** CEO 11.12.2026: atama bekleyen dosyada önerilen Dosya Sorumlusunu tek tıkla atama veya dosyayı açıp elle atama. */
function AtamaIslem({ dosya, dosyaNo, onerilen, onerilenKimlik }: { dosya: string; dosyaNo: string; onerilen: string | null; onerilenKimlik: string | null }) {
  const [mesgul, setMesgul] = useState(false); const [h, setH] = useState(''); const [tamam, setTamam] = useState('');
  const ata = async () => { setMesgul(true); setH(''); try { const r = await istek<{ uyari?: string | null }>(`/dosya/${dosya}/ekip`, { kullanici: onerilenKimlik, rol: 'Dosya Sorumlusu' }); setTamam(`${onerilen} Dosya Sorumlusu olarak atandı.${r.uyari ? ` ${r.uyari}` : ''}`); } catch (e) { setH((e as Error).message); } finally { setMesgul(false); } };
  return <>
    {onerilen ? <ParcaliSatir parcalar={[`Önerilen Dosya Sorumlusu: ${onerilen}`]} /> : <ParcaliSatir parcalar={['Önerilen Dosya Sorumlusu: Kapasitesi uygun başka Dosya Sorumlusu yok']} />}
    {h && <div className="hata" role="alert">{h}</div>}{tamam && <div className="basari" role="status">{tamam}</div>}
    <div className="dugmeler">{onerilenKimlik && !tamam && <button className="btn2 kucuk btn-olumlu" disabled={mesgul} onClick={() => void ata()}>Önerileni Ata</button>}
      <button className="btn2 kucuk birincil cerceve" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: dosyaNo }))}>Dosyayı Aç</button></div>
  </>;
}

/** CEO 11.12.2026: iş kartı başlıklarında her kelimenin baş harfi, açıklamalarda ilk harf büyük gösterilir (kayıt değişmez; e-posta gibi tireli kelime bölünmez). */
/**
 * TKP-1 A (CEO 01.01.2027, uygulayıcı bildirimi): izin listesiyle iş başkasındayken kişinin kendi dosyaları Bugün'den kayboluyordu. Sıradaki İşlerim'in altında kapalı,
 * açılabilir salt bilgi listesi: dosya sorumlusu, operasyon müdürü ya da ekipte olduğu açık dosyalar; iş kimde (SDL-3) ve kaç gündür bekliyor; en uzun bekleyen üstte.
 */
type TakipSatiri = { kimlik: string; dosyaNo: string; yat: string | null; asama: string | null; gun: number; isAdi: string | null; kimde: string | null };
function TakiptekiDosyalarim() {
  const [l, setL] = useState<TakipSatiri[] | null>(null);
  const [hata, setHata] = useState(''); // Y-02 (K38): liste yüklenemezse bölüm sessizce kaybolmaz; kısa uyarı ve Yeniden Dene görünür
  const yukle = () => { setHata(''); void istek<{ dosyalar: TakipSatiri[] }>('/is/takip').then((r) => setL(r.dosyalar)).catch((e: Error) => { setL(null); setHata(e.message || 'Liste yüklenemedi.'); }); };
  useEffect(yukle, []);
  if (hata) return <DurumSatiri tur="dikkat" bas="Takipteki Dosyalarım yüklenemedi">{hata} <button type="button" className="btn2 kucuk birincil cerceve" onClick={yukle}>Yeniden Dene</button></DurumSatiri>;
  if (!l || !l.length) return null;
  return <KapaliBolum b="Takipteki Dosyalarım" id="bugun-takip" sayi={`${l.length} Dosya`}>
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="sut-dar">Aşama</th><th>İş Kimde</th><th className="sut-dar">Bekliyor</th><th className="sut-dar" data-sirasiz><span className="gizli">Aç</span></th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><DosyaNo no={x.dosyaNo} yat={x.yat} kalin />{x.isAdi && <div className="not">{noBolme(kartBaslik(x.isAdi).replace(/^LGM-\d{4}-\d{2}-\d{4} · /, '') /* K38: ters bölüler eksikti, dosya no başlıktan düşmüyordu */)}</div>}</td>
        <td data-ad="Aşama" className="sut-dar">{x.asama ? <em className="rozet gri">{x.asama}</em> : '—'}</td>
        <td data-ad="İş Kimde">{x.kimde ?? 'Bekleyen iş yok'}</td>
        <td data-ad="Bekliyor" className="sut-dar">{x.gun === 0 ? 'Bugün' : `${x.gun} Gün`}</td>
        <td data-ad="Aç" className="sut-dar"><button type="button" className="btn2 kucuk birincil" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: x.dosyaNo }))}>Aç</button></td></tr>)}</tbody></STablo></div>
  </KapaliBolum>;
}

export const kartBaslik = (m: string) => basHarfBuyuk(kodsuz(isEmriAdli(m))); // İŞE-1 (CEO 02.01.2027): iş emri eki yerine tür adı; CEO 14.12.2026: bağlaçlar küçük; EKS3-T6 (CEO 20.12.2026): form ve belge kodu görüntüde gizli
export const ilkHarf = (m: string) => m.replace(/(^\s*|·\s+)(\p{L})/gu, (_t, o: string, h: string) => o + h.toLocaleUpperCase('tr-TR')); // açıklamanın ve her "·" sonrası parçanın ilk harfi
/** CEO 11.12.2026: gösterge adlarında her kelimenin baş harfi büyük (Türkçe kurala göre; parantez içi dahil). */
const basHarfler = (m: string) => basHarfBuyuk(m, true);
function GostergeTablosu({ satirlar }: { satirlar: { ad: string; deger: string | null; durum?: string | null; kirmizi?: boolean }[] }) {
  return <div className="gosterge-tablo" role="table">
    {satirlar.map((x) => <div key={x.ad} role="row" className={`gt-satir${x.kirmizi ? ' gt-kirmizi' : ''}`}>
      <span role="rowheader" className="gt-ad">{basHarfler(x.ad)}</span><span className="gt-iki" aria-hidden="true">:</span>
      <span role="cell" className={x.deger === null ? 'gt-deger gt-yok' : 'gt-deger'}>{x.deger ?? 'Veri yok'}</span>
      <span role="cell" className="gt-durum">{x.durum && !(x.deger === null && x.durum === 'Veri yok') && <span className="gt-rozet">{x.durum}</span>}</span>
    </div>)}
  </div>;
}

/** CEO 16.12.2026: gösterge kutularında grafik desteği; yüzde göstergeleri hedef işaretli halka grafikle. */
const hedefOku = (h: string) => { const m = /%\s*(\d+(?:[.,]\d+)?)/.exec(h); return m ? Number(m[1]!.replace(',', '.')) : undefined; };
function GostergeHalkalari({ l }: { l: { ad: string; oran: number | null; hedef?: number; kirmizi?: boolean; alt?: string }[] }) {
  if (!l.length) return null;
  // GRF-1 kalanı (CEO 30.12.2026): halka yerine hedef çizgili ince yatay çubuk; hedef ve alt bilgi çubuğun altında tek satır.
  return <div className="ilc-grup">{l.map((x) => <IlerlemeCubugu key={x.ad} et={x.ad} oran={x.oran === null ? null : Math.round(x.oran)} hedef={x.hedef} uyari={x.kirmizi ? 101 : x.hedef !== undefined ? x.hedef - 10 : undefined} aciklama={[x.hedef !== undefined ? `Hedef %${x.hedef}` : '', x.alt ?? ''].filter(Boolean).join(' · ') || 'Dönem içi oran.'} />)}</div>;
}

/** YG-1584: Operasyon Müdürü müdürlük göstergeleri (Cilt I §9; yönetim panosundaki birim göstergeleri). */
function MudurlukGostergeleri() {
  const [l, setL] = useState<{ kod: string; ad: string; deger: number | null; birim: string; durum: string; renk: string | null }[]>([]);
  useEffect(() => { void istek<{ cilt1: typeof l }>('/yonetim-panosu').then((r) => setL(r.cilt1)).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <><Bolum b="Müdürlük Göstergeleri" />
    <GostergeHalkalari l={l.filter((x) => x.birim === '%').map((x) => ({ ad: x.ad, oran: x.deger, kirmizi: x.renk === 'kirmizi' }))} />
    <GostergeTablosu satirlar={l.map((x) => ({ ad: x.ad, deger: x.deger === null ? null : `${String(x.deger).replace('.', ',')} ${x.birim}`, durum: x.durum, kirmizi: x.renk === 'kirmizi' }))} /></>;
}

/** YG-1671: Risk Uzmanının kanıt talepleri (yanıtlayan LGM personeli). */
function KanitTaleplerim() {
  const [l, setL] = useState<{ kimlik: string; konu: string; son_tarih: string; denetim_no: string }[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/ic-denetim-kanit-talebi/bana').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Kanıt Talepleri" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.denetim_no)}</b><SonTarih zaman={x.son_tarih} kucuk /></div><div className="not">{x.konu}</div>
      <label htmlFor={`kt-${x.kimlik}`}>Yanıtınız</label><textarea required id={`kt-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!g[x.kimlik]?.trim()} onClick={() => void istek(`/ic-denetim-kanit-talebi/${x.kimlik}/yanit`, { yanit: g[x.kimlik] }).then(() => { setM('Yanıt Risk Uzmanına iletildi.'); return yk(); }).catch((e) => setM(e.message))}>Yanıtla</button></div>)}</>;
}

/** YG-1671 (YG-808, ¶2218): atanmış örneklem dosyalarının incelemesi; FR-KLT-011 denetim bulguları alanı. */
function OrneklemIncelemelerim() {
  const [l, setL] = useState<{ donem: string; kimlik: string; dosya_no: string; yat_adi?: string | null }[]>([]); const [f, setF] = useState<Record<string, Record<string, string>>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/ic-denetim/orneklemim').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Dosya Örneklemi İncelemelerim" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => { const v = f[x.kimlik] ?? {}; const s = (k: string, d: string) => setF({ ...f, [x.kimlik]: { ...v, [k]: d } }); const gonder = (sonuc: string) => void istek(`/ic-denetim/orneklem/${x.donem}/${x.kimlik}/inceleme`, { sonuc, ...v }).then(() => { setM(`${x.dosya_no}: ${sonuc} kaydedildi.`); return yk(); }).catch((e) => setM(e.message));
      return <div key={`${x.donem}-${x.kimlik}`} className="ozet kart-sol"><b>{x.donem} · {dosyaEt(x.dosya_no, x.yat_adi)}</b><Aciklama>Kayıt geçerli sürüme, doğru iş paketine, yetkili kullanıcıya ve kaynak kanıta bağlı mı; sonradan tamamlanan kayıt işlem zamanından ayrılıyor mu.</Aciklama>
        <label htmlFor={`oi-s-${x.kimlik}`}>Bulgu Sınıfı</label><select required id={`oi-s-${x.kimlik}`} value={v.sinif ?? ''} onChange={(e) => s('sinif', e.target.value)}><option value="">Seçiniz</option>{['Gözlem', 'Minör', 'Majör', 'Kritik'].map((z) => <option key={z}>{z}</option>)}</select>
        <label htmlFor={`oi-k-${x.kimlik}`}>Kanıt</label><input required id={`oi-k-${x.kimlik}`} value={v.kanit ?? ''} onChange={(e) => s('kanit', e.target.value)} />
        <label htmlFor={`oi-r-${x.kimlik}`}>Sorumlu</label><input required id={`oi-r-${x.kimlik}`} value={v.sorumlu ?? ''} onChange={(e) => s('sorumlu', e.target.value)} />
        <label htmlFor={`oi-h-${x.kimlik}`}>Hedef Tarih</label><input required id={`oi-h-${x.kimlik}`} type="date" value={v.hedef ?? ''} onChange={(e) => s('hedef', e.target.value)} />
        <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => gonder('Uygun')}>Uygun</button><button className="btn2 kucuk birincil cerceve" disabled={!v.sinif || !v.kanit?.trim() || !v.sorumlu?.trim() || !v.hedef} onClick={() => gonder('Bulgulu')}>Bulguyla Kaydet</button></div></div>; })}</>;
}

/** YG-1593: tedarik müdürlük göstergeleri (son 90 gün). */
function TedarikGostergeleri() {
  const [l, setL] = useState<{ ad: string; deger: number | null; pay: number; payda: number; hedef: string }[]>([]);
  useEffect(() => { void istek<typeof l>('/tedarik/mudurluk-gostergeleri').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <><Bolum b="Müdürlük Göstergeleri (Son 90 Gün)" />
    <GostergeHalkalari l={l.map((x) => ({ ad: x.ad, oran: x.deger, hedef: hedefOku(x.hedef), alt: `${x.pay}/${x.payda}` }))} />
    <GostergeTablosu satirlar={l.map((x) => ({ ad: x.ad, deger: x.deger === null ? null : `%${String(x.deger).replace('.', ',')} (${x.pay}/${x.payda})`, durum: `Hedef ${x.hedef}` }))} /></>;
}

/** YG-1611: Kontrol Uyarıları ve Banka Eşleştirme (işlem bazında; hesap bakiyeleri YG-1080 gereği dört role kapalı). */
/** YG-1608, TZ-6: Kontrol Bekleyenler — sigorta onay tutarı onaylı teklifin KDV hariç toplamından farklıysa doğrulanır veya gerekçeyle iade edilir. */
export function SigortaTutarKontrol() {
  type K = { kimlik: string; dosya_no: string; yat_adi?: string | null; teklif_no: string; onaylanan_tutar_eur: string; teklif_kdv_haric_eur: string; onay_tarihi: string };
  const [l, setL] = useState<K[] | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState(''); const [iade, setIade] = useState<string | null>(null);
  const yk = () => istek<{ yetkili: boolean; kayitlar: K[] }>('/ticari/kontrol-bekleyenler').then((r) => setL(r.yetkili ? r.kayitlar : null)).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const karar = (id: string, k: string) => void istek(`/sigorta-onayi/${id}/tutar-kontrol`, { karar: k, gerekce: g[id] }).then(() => { setM(k === 'Doğrulandı' ? 'Tutar doğrulandı.' : 'Kayıt gerekçeyle iade edildi.'); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Kontrol Bekleyenler" />{m && <div className="not" role="status">{m}</div>}
    {/* EKSD-28 (CEO 22.12.2026): Sigorta Onay Tutarı kayıtları tabloda, ilk 10 satır + Tümünü Göster; her satırda Doğrulandı ve İade Et düğmesi, iade gerekçesi satırın altında açılır. */}
    {l.length === 0 ? <Bos m="Kontrol bekleyen kaydınız bulunmamaktadır." adim="Kontrolünüze kayıt gönderildiğinde burada görünür." /> : <><Aciklama>{`Sigorta Onay Tutarı · ${ay(l.length)} kayıt kontrolünüzü bekliyor.`}</Aciklama><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya No</th><th className="sut-dar">Teklif No</th><th className="tutar">Onay Tutarı</th><th className="tutar">Onaylı Teklif (KDV Hariç)</th><th className="tutar">Fark</th><th className="sut-dar">Onay Tarihi</th><th className="sut-dar" /></tr></thead>
      <tbody><IlkOn l={l} sutun={7} ciz={(x) => <Fragment key={x.kimlik}><tr><td data-ad="Dosya No" className="sut-dar"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Teklif No" className="sut-dar">{x.teklif_no}</td><td data-ad="Onay Tutarı" className="tutar">{eur(Number(x.onaylanan_tutar_eur))}</td><td data-ad="Onaylı Teklif (KDV Hariç)" className="tutar">{eur(Number(x.teklif_kdv_haric_eur))}</td>
        <td data-ad="Fark" className="tutar"><em className="rozet kirmizi">{eur(Number(x.onaylanan_tutar_eur) - Number(x.teklif_kdv_haric_eur))}</em></td><td data-ad="Onay Tarihi" className="sut-dar">{tarih(x.onay_tarihi)}</td>
        <td className="sut-dar sag-hiza"><div className="dugmeler"><button type="button" className="btn2 kucuk evet" onClick={() => karar(x.kimlik, 'Doğrulandı')}>Doğrulandı</button><button type="button" className="btn2 kucuk hayir cerceve" aria-expanded={iade === x.kimlik} onClick={() => setIade(iade === x.kimlik ? null : x.kimlik)}>İade Et</button></div></td></tr>
        {iade === x.kimlik && <tr><td colSpan={7}><label htmlFor={`stk-${x.kimlik}`}>İade Gerekçesi</label><input id={`stk-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
          <div className="dugmeler"><button type="button" className="btn2 kucuk hayir" disabled={!g[x.kimlik]?.trim()} onClick={() => karar(x.kimlik, 'Gerekçeyle İade Et')}>Gerekçeyle İade Et</button></div></td></tr>}</Fragment>} /></tbody></STablo></div></>}</>;
}

/** EKS-6 (CEO 19.12.2026): kisim verilirse yalnız o kısım çizilir; "odeme" ödeme listesi ön kontrolü (Ödeme Hazırlığı), "banka" eşleşmeyen banka hareketi ve kur uyuşmazlığı (Tahsilat ve Mutabakat). */
export function MaliKontrol({ kisim }: { kisim?: 'odeme' | 'banka' } = {}) {
  const [v, setV] = useState<{ eslesmeyen: { kimlik: string; tarih: string; yon: string; tutar_eur: string; aciklama: string }[]; kurUyusmazligi: { kimlik: string; belge_no: string; kur_tarihi: string; fatura_kuru: number; tcmb_kuru: number }[]; odemeListeleri?: { kimlik: string; liste_no: string }[] } | null>(null);
  const [ok, setOk] = useState<Record<string, { kalemler: { tur: string; belge: string; faturaNo: string | null; cari: string; vade: string; brut: number; mahsup: number; tutulan: number; net: number; uyarilar: string[] }[]; toplamNet: number }>>({});
  const [f, setF] = useState<Record<string, { t?: string; c?: string; n?: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/mali-kontrol').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  const ol = useIlkOn(v?.odemeListeleri); const kl = useIlkOn(v?.kurUyusmazligi); const el = useIlkOn(v?.eslesmeyen); // EKS-6: her listede ilk 10 (en eski önce)
  if (!v) return null;
  const es = (id: string) => void istek(`/mali-kontrol/eslestir/${id}`, { cariTuru: f[id]?.t ?? 'Müşteri', cari: f[id]?.c, not: f[id]?.n }).then(() => { setM('Hareket eşleştirildi.'); return yk(); }).catch((e) => setM(e.message));
  const odeme = kisim !== 'banka'; const banka = kisim !== 'odeme';
  return <><Bolum b={kisim === 'odeme' ? 'Ödeme Listesi Ön Kontrolü' : 'Kontrol Uyarıları'} />{m && <div className="not" role="status">{m}</div>}
    {banka && v.eslesmeyen.length + v.kurUyusmazligi.length === 0 && <Bos m="Kontrol uyarısı bulunmamaktadır." adim="Kontrol kurallarına uymayan kayıt olduğunda burada uyarı görünür." />}
    {kisim === 'odeme' && !(v.odemeListeleri ?? []).length && <Bos m="Ön kontrol bekleyen ödeme listesi bulunmamaktadır." adim="Onaya gönderilen ödeme listesi burada kalemleriyle kontrol edilir." />}
    {odeme && ol.gorunen.map((x) => <div key={x.kimlik} className="ozet kart-sol"><b>Ödeme Listesi Ön Kontrolü · {x.liste_no}</b>{/* YG-1611 */}
      {!ok[x.kimlik] ? <div className="dugmeler"><button className="btn2 kucuk" onClick={() => void istek<(typeof ok)[string]>(`/odeme-listesi/${x.kimlik}/on-kontrol`).then((r) => setOk({ ...ok, [x.kimlik]: r })).catch((e) => setM(e.message))}>Kalemleri Göster</button></div>
        : <>{ok[x.kimlik]!.kalemler.map((k, n) => <div key={n} className={k.uyarilar.length ? 'uyari' : 'soru'}><span>{k.tur} · {k.belge} · Fatura {k.faturaNo ?? '—'} · {k.cari} · Vade {tarih(k.vade)} · Brüt {eur(k.brut)} · Mahsup {eur(k.mahsup)} · Tutulan {eur(k.tutulan)} · Net {eur(k.net)}{k.uyarilar.length ? ` · ${k.uyarilar.join(', ')}` : ''}</span></div>)}<Aciklama>{`Toplam net: ${ay(eur(ok[x.kimlik]!.toplamNet))}`}</Aciklama></>}</div>)}{odeme && ol.tumu}
    {banka && kl.gorunen.map((x) => <div key={x.kimlik} className="uyari">Kur uyuşmazlığı · {x.belge_no} · {tarih(x.kur_tarihi)} · Fatura kuru {String(x.fatura_kuru).replace('.', ',')} · TCMB {String(x.tcmb_kuru).replace('.', ',')}</div>)}{banka && kl.tumu}
    {banka && el.gorunen.map((x) => <div key={x.kimlik} className="ozet kart-sol"><b>Eşleşmeyen banka hareketi · {tarih(x.tarih)} · {x.yon} · {String(x.tutar_eur).replace('.', ',')} EUR</b><div>{x.aciklama}</div>
      <label htmlFor={`mk-t-${x.kimlik}`}>Cari Türü</label><select id={`mk-t-${x.kimlik}`} value={f[x.kimlik]?.t ?? 'Müşteri'} onChange={(e) => setF({ ...f, [x.kimlik]: { ...f[x.kimlik], t: e.target.value } })}>{['Müşteri', 'Sigorta Şirketi', 'Çözüm Ortağı', 'Tedarikçi'].map((z) => <option key={z}>{z}</option>)}</select>
      <label htmlFor={`mk-c-${x.kimlik}`}>Cari Kaydı</label><input id={`mk-c-${x.kimlik}`} value={f[x.kimlik]?.c ?? ''} onChange={(e) => setF({ ...f, [x.kimlik]: { ...f[x.kimlik], c: e.target.value } })} />
      <label htmlFor={`mk-n-${x.kimlik}`}>Teyit Notu</label><input required id={`mk-n-${x.kimlik}`} value={f[x.kimlik]?.n ?? ''} onChange={(e) => setF({ ...f, [x.kimlik]: { ...f[x.kimlik], n: e.target.value } })} />
      <div className="dugmeler"><button className="btn2 kucuk birincil" disabled={!f[x.kimlik]?.c?.trim() || !f[x.kimlik]?.n?.trim()} onClick={() => es(x.kimlik)}>Eşleştir</button></div></div>)}{banka && el.tumu}</>;
}

/** YG-1662: firma kabul kararı itirazları; Kabul / Kısmi Kabul / Ret. */
function KabulItirazlari() {
  const [l, setL] = useState<{ kimlik: string; karar_asamasi: string; gerekce: string; ticari_unvan: string; son_zaman: string | null }[]>([]); const [f, setF] = useState<Record<string, { g?: string; k?: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/kurum-kabul-itirazlari').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  const karar = (id: string, k: string) => void istek(`/kurum-kabul-itirazi/${id}/karar`, { karar: k, gerekce: f[id]?.g, kabulEdilen: f[id]?.k }).then(() => { setM(`İtiraz kararı kaydedildi: ${k}.`); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Kabul Kararı İtirazları" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><b>{x.ticari_unvan} · {x.karar_asamasi} kararına itiraz</b><div>{x.gerekce}</div>{x.son_zaman && <Aciklama>{`Karar son tarihi: ${ay(tarih(x.son_zaman))}`}</Aciklama>}
      <label htmlFor={`ki-g-${x.kimlik}`}>Karar Gerekçesi</label><input required id={`ki-g-${x.kimlik}`} value={f[x.kimlik]?.g ?? ''} onChange={(e) => setF({ ...f, [x.kimlik]: { ...f[x.kimlik], g: e.target.value } })} />
      <label htmlFor={`ki-k-${x.kimlik}`}>Kabul Edilen Kısım (Kısmi Kabulde)</label><input id={`ki-k-${x.kimlik}`} value={f[x.kimlik]?.k ?? ''} onChange={(e) => setF({ ...f, [x.kimlik]: { ...f[x.kimlik], k: e.target.value } })} />
      <div className="dugmeler">{['Kabul', 'Kısmi Kabul', 'Ret'].map((k) => <button key={k} className={`btn2 kucuk ${dugmeRenk(String(k))}`} disabled={!f[x.kimlik]?.g?.trim() || (k === 'Kısmi Kabul' && !f[x.kimlik]?.k?.trim())} onClick={() => karar(x.kimlik, k)}>{k}</button>)}</div></div>)}</>;
}

/** YG-1594: Kaynak ve Risk (K4 tek kaynak, ikinci kaynak planı, muadil liste Mart/Eylül gözden geçirmesi); YG-784 tedarikçi karnesi. */
function KaynakRisk({ mudur }: { mudur: boolean }) {
  type V = { tekKaynak: { parca: string; urun: string; tedarikci: string; siparis: number; muadil: number; plan: string | null }[]; muadil: { son: { donem: string; aciklama: string; yapan: string } | null; sonraki: string; buDonemBekliyor: boolean }; supheli: number; tedarikciler: { kimlik: string; unvan: string; siparis: number; zamanindaOrani: number | null; kabulOrani: number | null; puan: number | null; esik: number | null; esikAlti: boolean }[] };
  const [v, setV] = useState<V | null>(null); const [p, setP] = useState<Record<string, string>>({}); const [a, setA] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<V>('/tedarik/kaynak-risk').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const y = (x: number | null) => (x === null ? 'Veri yok' : `%${String(x).replace('.', ',')}`);
  const donem = (x: string) => x.split('-').reverse().join('.');
  const plan = (parca: string) => void istek('/tedarik/kaynak-risk/plan', { parca, plan: p[parca] }).then(() => { setM(`${parca} için ikinci kaynak planı kaydedildi.`); return yk(); }).catch((e) => setM(e.message));
  const gg = () => void istek('/tedarik/muadil-gozden-gecirme', { aciklama: a }).then(() => { setM('Muadil liste gözden geçirmesi kaydedildi.'); setA(''); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>Kaynak ve Risk ({v.tekKaynak.filter((x) => !x.plan).length + v.tedarikciler.filter((x) => x.esikAlti).length + (v.muadil.buDonemBekliyor ? 1 : 0)})</summary><Talimat b="Kaynak ve Risk" />{m && <div className="not" role="status">{m}</div>}
    <Bolum b="Emniyet Kritik Parça Tek Kaynak Bağımlılığı (Son 24 Ay)" />
    {/* CEO 16.12.2026: anlaşılır ve estetik tablo; muadili olmayan parça kırmızı, planı olan yeşil rozetle */}
    {v.tekKaynak.length === 0 ? <Bos m="Tek tedarikçiden alınan Emniyet Kritik parça bulunmamaktadır." adim="Son 24 ayda tek tedarikçiden alınan Emniyet Kritik parça olduğunda burada gözden geçirmeniz istenir." /> : <>
      <div className="ozet-satirlar"><span><b>{v.tekKaynak.length}</b> parça tek kaynaklı</span><span><b>{v.tekKaynak.filter((x) => !x.plan).length}</b> parçanın ikinci kaynak planı yok</span><span><b>{v.tekKaynak.filter((x) => x.muadil === 0).length}</b> parçanın onaylı muadili yok</span></div>
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Parça</th><th>Tek Tedarikçi</th><th className="tutar">Sipariş</th><th className="tutar">Onaylı Muadil</th><th className="sut-genis">İkinci Kaynak Planı</th></tr></thead>
      <tbody>{v.tekKaynak.map((x) => <tr key={x.parca}>
        <td data-ad="Parça"><b>{x.urun}</b><div className="not">{x.parca}</div></td>
        <td data-ad="Tek Tedarikçi">{x.tedarikci}</td>
        <td data-ad="Sipariş" className="tutar">{x.siparis}</td>
        <td data-ad="Onaylı Muadil" className="tutar"><em className={`rozet ${x.muadil === 0 ? 'kirmizi' : 'yesil'}`}>{x.muadil === 0 ? 'Yok' : x.muadil}</em></td>
        <td data-ad="İkinci Kaynak Planı" className="sut-genis">{x.plan ? <><em className="rozet yesil">Planlandı</em> <span>{x.plan}</span></> : <div className="satir-form"><label htmlFor={`ik-${x.parca}`} className="gizli">İkinci Kaynak Planı</label><input id={`ik-${x.parca}`} placeholder="İkinci kaynak planını yazınız" value={p[x.parca] ?? ''} onChange={(e) => setP({ ...p, [x.parca]: e.target.value })} /><button type="button" className="btn2 kucuk birincil" disabled={!p[x.parca]?.trim()} onClick={() => plan(x.parca)}>Kaydet</button></div>}</td>
      </tr>)}</tbody></STablo></div></>}
    <Bolum b="Muadil Liste Gözden Geçirmesi (Mart / Eylül)" />
    {/* CEO 15.12.2026: açıklamalar etiketli satırlarla, estetik görünüm */}<ParcaliSatir parcalar={v.muadil.son ? [`Son Gözden Geçirme Dönemi: ${donem(v.muadil.son.donem)}`, `Gözden Geçiren: ${v.muadil.son.yapan}`, `Açıklama: ${v.muadil.son.aciklama}`, `Sonraki Dönem: ${donem(v.muadil.sonraki)}`] : ['Son Gözden Geçirme: Kayıt yok', `Sonraki Dönem: ${donem(v.muadil.sonraki)}`]} />
    {v.muadil.buDonemBekliyor && mudur && <div className="ozet kart-sol"><label htmlFor="mgg">Gözden Geçirme Sonucu</label><input required id="mgg" value={a} onChange={(e) => setA(e.target.value)} /><div className="dugmeler"><button className="btn2 kucuk birincil" disabled={!a.trim()} onClick={gg}>Gözden Geçirildi Olarak Kaydet</button></div></div>}
    <Bolum b="Tedarikçi Karnesi (Son 180 Gün)" />
    {v.supheli > 0 && <DurumSatiri tur="dikkat" bas={<>Açık şüpheli ürün bildirimi: {v.supheli}</>} />}
    {v.tedarikciler.length === 0 ? <Bos m="Son 180 günde teslim tarihi gelen sipariş bulunmamaktadır." adim="Teslim tarihi gelen sipariş oluştuğunda tedarikçi karnesi burada hesaplanır." /> : <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Tedarikçi</th><th className="tutar">Sipariş</th><th className="tutar">Zamanında Teslim</th><th className="tutar">Kabul</th><th className="sayi">Puan</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{v.tedarikciler.map((x) => <tr key={x.kimlik}><td data-ad="Tedarikçi"><b>{x.unvan}</b></td><td data-ad="Sipariş" className="tutar">{x.siparis}</td><td data-ad="Zamanında Teslim" className="tutar">{y(x.zamanindaOrani)}</td><td data-ad="Kabul" className="tutar">{y(x.kabulOrani)}</td><td data-ad="Puan" className="sayi">{x.puan === null ? '—' : String(x.puan).replace('.', ',')}</td><td data-ad="Durum" className="sut-dar">{x.puan === null ? <Rozet s="gri" c="Yetersiz veri (en az 3 sipariş)" /> : x.esikAlti ? <Rozet s="kirmizi" c={`Eşik (${x.esik}) altında`} /> : <Rozet s="yesil" c="Uygun" />}</td></tr>)}</tbody></STablo></div>}
  </details>;
}

/** YG-1685: Kalite Uzmanı takvimi (7 gün) ve Garanti Yeniden Doğrulama. */
function KaliteTakvim() {
  const [v, setV] = useState<{ olaylar: { kimlik: string; no: string; tur: string; zaman: string; dosya_no: string | null; yat_adi?: string | null }[]; garanti: { kimlik: string; kayit_no: string; dosya_no: string; yat_adi?: string | null }[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/kalite/takvim').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const z = (x: string) => { const d = new Date(x); const g = d.toLocaleDateString('tr-TR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'Europe/Istanbul' }); const s = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }); return `${g} · ${s}`; }; // CEO 16.12.2026: tarih ile saat arasında ayraç
  const dog = (id: string, sonuc: string) => void istek(`/garanti-sikayet/${id}/yeniden-dogrulama`, { sonuc, aciklama: g[id] }).then(() => { setM(`Garanti yeniden doğrulama: ${sonuc}.`); return yk(); }).catch((e) => setM(e.message));
  return <>{m && <div className="not" role="status">{m}</div>}
    {v.garanti.length > 0 && <><Bolum b="Garanti Yeniden Doğrulama" />{v.garanti.map((x) => <div key={x.kimlik} className="ozet kart-sol"><b>{x.kayit_no} · {dosyaEt(x.dosya_no, x.yat_adi)}</b><label htmlFor={`gd-${x.kimlik}`}>Açıklama</label><input required id={`gd-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} /><div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => dog(x.kimlik, 'Doğrulandı')}>Doğrulandı</button><button className="btn2 kucuk hayir cerceve" disabled={!g[x.kimlik]?.trim()} onClick={() => dog(x.kimlik, 'Doğrulanmadı')}>Doğrulanmadı</button></div></div>)}</>}
    <Bolum b="Takvim · 7 Gün" />{v.olaylar.length === 0 ? <Bos m="Önümüzdeki 7 günde kontrol noktası veya toplantı bulunmamaktadır." adim="Kontrol noktası veya toplantı planlandığında burada görünür." /> : <div className="ozet kart-sol"><div className="takvim-liste">{v.olaylar.map((x) => <div key={x.kimlik} className="tk-satir">{/* CEO 14.12.2026: genel takvimle aynı görünüm; dosyalı satırdan dosyaya git */}
      <span className="tk-saat">{z(x.zaman)}</span><span className="tk-tur">{x.tur}</span><span className="tk-baslik">{x.no}{x.dosya_no ? ` · ${dosyaEt(x.dosya_no, x.yat_adi)}` : ''}</span>
      {x.dosya_no ? <span className="tk-git"><GitDugmesi no={x.dosya_no}>Dosyaya Git</GitDugmesi></span> : <span />}</div>)}</div></div>}</>;
}

/** YG-1693: Olay İzleme · Günlük; Kalite Uzmanının kapsamlı kök neden önerisi; Hukuk, Risk ve Uyum Direktörünün yıllık Yönetim Gözden Geçirmesi. */
function OlayIzleme({ rkd, km }: { rkd: boolean; km: boolean }) {
  const [v, setV] = useState<{ uygunsuzluk: { kimlik: string; no: string; dosya_no: string; yat_adi?: string | null; sinif: string; emniyet_isareti: boolean; statu: string }[]; durdurma: { kimlik: string; dosya_no: string; yat_adi: string; konum: string }[]; cevre: { kimlik: string; dosya_no: string; yat_adi?: string | null; olay_turu: string }[] } | null>(null);
  const [f, setF] = useState<Record<string, string>>({}); const [se, setSe] = useState<Record<string, string[]>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/kalite/olay-izleme').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const SE = ['Firma', 'Yöntem', 'Malzeme', 'Eğitim', 'Prosedür', 'Kontrol Planı'];
  return <details><summary><span className="oz-bas">Olay İzleme</span><span className="oz-ek">Günlük ({v.uygunsuzluk.length + v.durdurma.length + v.cevre.length})</span></summary><Talimat b="Olay İzleme" />{m && <div className="not" role="status">{m}</div>}
    {v.durdurma.map((x) => <div key={x.kimlik} className="hata kart-sol">Emniyet Olayı · İş Durduruldu · {dosyaEt(x.dosya_no, x.yat_adi)} · {x.konum}</div>)}
    {v.cevre.map((x) => <div key={x.kimlik} className="soru"><span>Çevresel Olay · {dosyaEt(x.dosya_no, x.yat_adi)} · {x.olay_turu}</span></div>)}
    {v.uygunsuzluk.map((x) => <div key={x.kimlik} className="soru"><span>{x.sinif}{x.emniyet_isareti ? ' · Emniyet İşaretli' : ''} · {x.no} · {dosyaEt(x.dosya_no, x.yat_adi)} · {x.statu}</span>
      {km && <div className="tam"><div className="not">Kapsamlı Kök Neden Önerisi (tekrarda veya etkisiz düzeltici faaliyette)</div>{SE.map((s) => <label key={s}><input type="checkbox" checked={(se[x.kimlik] ?? []).includes(s)} onChange={(e) => setSe({ ...se, [x.kimlik]: e.target.checked ? [...(se[x.kimlik] ?? []), s] : (se[x.kimlik] ?? []).filter((z) => z !== s) })} /> {s}</label>)}
        <label htmlFor={`kk-o-${x.kimlik}`}>Öneri</label><input id={`kk-o-${x.kimlik}`} value={f[`o${x.kimlik}`] ?? ''} onChange={(e) => setF({ ...f, [`o${x.kimlik}`]: e.target.value })} /><label htmlFor={`kk-b-${x.kimlik}`}>Sorumlu Birim</label><ResmiListeSecimi id={`kk-b-${x.kimlik}`} liste="LST_BIRIM" haric={['Operasyon Müdürlüğü', 'Teknik Müdürlük']} diger={false} deger={f[`b${x.kimlik}`] ?? ''} degis={(y) => setF({ ...f, [`b${x.kimlik}`]: y })} />{/* SEC-1 */}<label htmlFor={`kk-h-${x.kimlik}`}>Hedef Tarih</label><input id={`kk-h-${x.kimlik}`} type="date" value={f[`h${x.kimlik}`] ?? ''} onChange={(e) => setF({ ...f, [`h${x.kimlik}`]: e.target.value })} />
        <OnayaGonder rol="Hukuk, Risk ve Uyum Direktörü" className="btn2 kucuk" onClick={() => void istek(`/uygunsuzluk/${x.kimlik}/kapsamli-kok-neden`, { sistemEtkisi: se[x.kimlik] ?? [], oneri: f[`o${x.kimlik}`], birim: f[`b${x.kimlik}`], hedef: f[`h${x.kimlik}`] }).then(() => setM('Öneri Hukuk, Risk ve Uyum Direktörü kararına gönderildi.')).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div>}</div>)}
    {rkd && <><Bolum b="Kalite ve İSG Yönetim Gözden Geçirmesi · Yıllık" />
      <label htmlFor="ygg-y">Yıl</label><input id="ygg-y" inputMode="numeric" value={f.yil ?? String(new Date().getFullYear())} onChange={(e) => setF({ ...f, yil: e.target.value })} />
      <label htmlFor="ygg-g">Girdiler</label><textarea id="ygg-g" value={f.girdiler ?? ''} onChange={(e) => setF({ ...f, girdiler: e.target.value })} /><label htmlFor="ygg-k">Kararlar</label><textarea id="ygg-k" value={f.kararlar ?? ''} onChange={(e) => setF({ ...f, kararlar: e.target.value })} /><label htmlFor="ygg-e">Eylemler</label><textarea id="ygg-e" value={f.eylemler ?? ''} onChange={(e) => setF({ ...f, eylemler: e.target.value })} />
      <button className="btn2 kucuk birincil" onClick={() => void istek('/kalite/yonetim-gozden-gecirme', { yil: Number(f.yil ?? new Date().getFullYear()), girdiler: f.girdiler, kararlar: f.kararlar, eylemler: f.eylemler }).then(() => setM('Gözden geçirme kaydedildi.')).catch((e) => setM(e.message))}>Gözden Geçirmeyi Kaydet</button></>}</details>;
}

/**
 * SDL-M9 (CEO 31.12.2026, karar 105): Kalite periyodik işleri tek "Kalite Kontrol Listesi"nde; süre aşımları ayrı kart değil, kırmızı satır (en üstte).
 * Kalite verisi satırında "Tamamlatma İste" (YG-1689) aynen; eksik kontrol kaydında düzeltme istemi Hukuk, Risk ve Uyum Direktöründedir.
 */
function KaliteKontrolListesi() {
  const [l, setL] = useState<{ kimlik: string; tur: string; no: string; dosya_no: string | null; aciklama: string; kirmizi: boolean; eylem: string | null; istendi: boolean }[] | null>(null); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/kalite/kontrol-listesi').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  return <><Bolum b="Kalite Kontrol Listesi" />{m && <div className="not" role="status">{m}</div>}
    {l.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>İş</th><th>Kayıt</th><th>Açıklama</th><th>İşlem</th></tr></thead>
      <tbody>{l.map((x) => <tr key={`${x.tur}-${x.kimlik}`} className={x.kirmizi ? 'gecikti' : undefined}><td data-ad="İş"><Rozet s={x.kirmizi ? 'kirmizi' : 'sari'} c={x.tur} /></td><td data-ad="Kayıt"><b>{x.no}</b>{x.dosya_no ? ` · ${x.dosya_no}` : ''}</td><td data-ad="Açıklama">{x.aciklama}</td>
        <td data-ad="İşlem">{x.istendi ? <Rozet s="gri" c="İstendi" /> : x.eylem === 'Tamamlatma İste' ? <button className="btn2 kucuk ertele" onClick={() => void istek(`/kalite/veri-dogrulama/${x.kimlik}/tamamlatma-iste`, {}).then(() => { setM('Tamamlatma istendi.'); return yk(); }).catch((e) => setM(e.message))}>Tamamlatma İste</button> : '—'}</td></tr>)}</tbody></STablo></div>
      : <Bos m="Bu ay açık kalite işi yok." adim="Kalite verisi sorunu, eksik kontrol kaydı, uygunsuzluk süresi veya kritik cihaz vadesi oluştuğunda burada satır olarak görünür; süresi geçenler kırmızıdır." />}</>;
}

/** YG-1689: Kalite Verisi Doğrulama (tamlık, tutarlılık, tekillik); gri sonuçlarda "Tamamlatma İste". SDL-M9: Kalite Uzmanı ekranında Kalite Kontrol Listesine katıldı. */
export function KaliteVeriDogrulama() {
  const [l, setL] = useState<{ kimlik: string; boyut: string; no: string; dosya_no: string; yat_adi?: string | null; sorun: string; sorumlu_adi: string | null; istendi: boolean }[]>([]); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/kalite/veri-dogrulama').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Kalite Verisi Doğrulama" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div key={`${x.boyut}-${x.kimlik}`} className="soru"><span>{x.boyut} · {x.no} · {dosyaEt(x.dosya_no, x.yat_adi)} · {x.sorun}{x.sorumlu_adi ? ` · ${x.sorumlu_adi}` : ''}</span>{x.istendi ? <Rozet s="gri" c="Tamamlatma İstendi" /> : x.sorumlu_adi && <button className="btn2 kucuk ertele" onClick={() => void istek(`/kalite/veri-dogrulama/${x.kimlik}/tamamlatma-iste`, {}).then(() => { setM('Tamamlatma istendi.'); return yk(); }).catch((e) => setM(e.message))}>Tamamlatma İste</button>}</div>)}</>;
}

/** YG-1687: Kayıt Disiplini · Eksik Kontrol Kayıtları; kontrolörden "Düzeltme İste". */
function EksikKontrolKayitlari() {
  const [l, setL] = useState<{ kimlik: string; tur: string; no: string; dosya_no: string; yat_adi?: string | null; eksik: string; kontrolor_adi: string | null; istendi: boolean }[]>([]); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/kalite/eksik-kontrol-kayitlari').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Eksik Kontrol Kayıtları" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b><span className="dno">{x.no}</span> · <DosyaNo no={x.dosya_no} yat={x.yat_adi} /></b><Rozet s={x.istendi ? 'gri' : 'sari'} c={x.istendi ? 'Düzeltme İstendi' : x.tur} /></div><ParcaliSatir metin={`${yz(x.eksik)} · Kontrolör: ${yz(x.kontrolor_adi ?? 'Atanmamış')}`} />
      {!x.istendi && x.kontrolor_adi && <button className="btn2 kucuk ertele" onClick={() => void istek(`/kalite/eksik-kontrol-kaydi/${x.kimlik}/duzeltme-iste`, {}).then(() => { setM('Düzeltme kontrolörden istendi.'); return yk(); }).catch((e) => setM(e.message))}>Düzeltme İste</button>}</div>)}</>;
}

/** YG-1701 (A53-Z1): şikâyette Teknik Müdürden istenen teknik görüş; onay kademesi değildir, "Görüşü Gönder". */
function SikayetTeknikGorusleri() {
  const [l, setL] = useState<{ kimlik: string; soru: string; kayit_no: string; dosya_no: string; yat_adi?: string | null; konu: string | null; isteyen: string }[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/sikayet-teknik-gorus/bekleyen').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Şikâyet Teknik Görüş Talepleri" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b><span className="dno">{x.kayit_no}</span> · <DosyaNo no={x.dosya_no} yat={x.yat_adi} /></b><Rozet s="gri" c="Teknik Görüş" /></div><ParcaliSatir metin={`${yz(x.konu ? `${x.konu} · ` : '')}İstenen: ${yz(x.soru)} · Talep eden: ${yz(x.isteyen)}`} />
      <label htmlFor={`stg-${x.kimlik}`}>Görüşünüz</label><textarea required id={`stg-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!g[x.kimlik]?.trim()} onClick={() => void istek(`/sikayet-teknik-gorus/${x.kimlik}/gonder`, { gorus: g[x.kimlik] }).then(() => { setM('Görüş şikâyet kaydına bağlandı ve talep edene gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Görüşü Gönder</button></div>)}</>;
}

/** YG-1670: Risk Uzmanı "İşi Durdur": ciddi ve yakın tehlikede sahadaki aktif işi durdurur; yeniden başlatma izni Teknik Müdürde. */
function IsgIsiDurdur() {
  const [l, setL] = useState<{ kimlik: string; dosya_no: string; yat_adi: string; konum: string; aktif: number; firmalar: string | null }[]>([]); const [n, setN] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/isg/sahadaki-isler').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  return <><Bolum b="İşi Durdur" />{m && <div className="not" role="status">{m}</div>}{l.length === 0 && <Bos m="Sahada aktif iş bulunmamaktadır." adim="Sahada aktif iş başladığında burada İşi Durdur seçeneği açılır." />}
    {l.map((x) => <div key={x.kimlik} className="ozet kart-sol"><DosyaOzetAc no={x.dosya_no} yat={x.yat_adi}><Rozet s="gri" c={`${x.aktif} aktif iş emri`} /></DosyaOzetAc><ParcaliSatir metin={`${yz(x.konum)}${yz(x.firmalar ? ` · ${x.firmalar}` : '')}`} />
      <label htmlFor={`isd-${x.kimlik}`}>Durdurma Nedeni (Ciddi ve Yakın Tehlike)</label><input required id={`isd-${x.kimlik}`} value={n[x.kimlik] ?? ''} onChange={(e) => setN({ ...n, [x.kimlik]: e.target.value })} />
      <button className="btn hayir kucuk" disabled={!n[x.kimlik]?.trim()} onClick={() => void istek(`/dosya/${x.kimlik}/is-durdur`, { neden: n[x.kimlik] }).then(() => { setM(`${x.dosya_no}: iş durduruldu; ilgililere anlık bildirim gönderildi. Yeniden başlatma izni Teknik Müdürdedir.`); return yk(); }).catch((e) => setM(e.message))}>İşi Durdur</button></div>)}</>;
}

/** YG-1697: firma kararı için hukuki görüş; onay kademesi değildir, "Görüşü Gönder". */
function HukukGorusleri() {
  const [l, setL] = useState<{ kimlik: string; ticari_unvan: string; oneri: string; isteyen: string }[]>([]); const [s, setS] = useState<Record<string, { gorus: string; not: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>('/firma-hukuk-gorusu/bekleyen').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length && !m) return null;
  return <><Bolum b="Hukuki Görüş Talepleri" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => { const v = s[x.kimlik] ?? { gorus: '', not: '' }; return <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.ticari_unvan)}</b><Rozet s="gri" c={`Öneri: ${x.oneri}`} /></div><Aciklama>{`Talep eden: ${ay(x.isteyen)}`}</Aciklama>
      <label htmlFor={`hg-${x.kimlik}`}>Görüş</label><select required id={`hg-${x.kimlik}`} value={v.gorus} onChange={(e) => setS({ ...s, [x.kimlik]: { ...v, gorus: e.target.value } })}><option value="">Seçiniz</option><option>Uygun</option><option>Koşullu</option><option>Uygun Değil</option></select>
      <label htmlFor={`hn-${x.kimlik}`}>Gerekçe</label><input required id={`hn-${x.kimlik}`} value={v.not} onChange={(e) => setS({ ...s, [x.kimlik]: { ...v, not: e.target.value } })} />
      <button className="btn2 kucuk birincil" disabled={!v.gorus || (v.gorus !== 'Uygun' && !v.not.trim())} onClick={() => void istek(`/firma-hukuk-gorusu/${x.kimlik}/gonder`, v).then(() => { setM('Görüş talep edene gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Görüşü Gönder</button></div>; })}</>;
}

/** YG-1648: Süresi Dolmuş Zorunlu Belge (Acil, aktif firmada). */
function SuresiDolmusBelgeler() {
  const [l, setL] = useState<{ kimlik: string; ticari_unvan: string; tur: string; gecerlilik_bitis: string; engelleyici: boolean }[]>([]);
  useEffect(() => { void istek<typeof l>('/sicil/suresi-dolmus-belgeler').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <><Bolum b="Acil" />{l.map((x) => <div key={x.kimlik} className="ozet kart-sol hata"><div className="ust2"><b>Süresi Dolmuş Zorunlu Belge · {x.ticari_unvan}</b><Rozet s="kirmizi" c="Acil" /></div>
    <ParcaliSatir metin={`${yz(x.tur)} · Bitiş: ${yz(x.gecerlilik_bitis.split('-').reverse().join('.'))}${yz(x.engelleyici ? ' · Yeni iş emri verilmez, hakediş ödemesi bekletilir.' : '')}`} /></div>)}</>;
}

/** YG-1648 (A36): Sicil Kalitesi — kayıt yıldönümü gözden geçirme paketi ve 12 aydır güncellenmeyen kayıtlar. */
function SicilKalitesi() {
  type P = { firma: string; ticari_unvan: string; sicil_no: string; son_zaman: string | null; gecerli_belge: number; dolan_belge: number; personel: number; tesis: number; ekipman: number; kullanilamaz_ekipman: number };
  const [v, setV] = useState<{ yildonumu: P[]; guncellenmeyen: { kimlik: string; ticari_unvan: string; sicil_no: string; guncelleme_zamani: string }[]; hazirlar: boolean } | null>(null);
  const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/sicil/kalite').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v || (!v.yildonumu.length && !v.guncellenmeyen.length)) return null;
  return <details><summary><span className="oz-bas">Sicil Kalitesi</span><span className="oz-ek">{v.yildonumu.length} yıldönümü · {v.guncellenmeyen.length} güncellenmeyen kayıt</span></summary><Talimat b="Sicil Kalitesi" />{m && <div className="not" role="status">{m}</div>}
    {v.yildonumu.map((x) => <div key={x.firma} className="ozet kart-sol"><div className="ust2"><b><span className="dno">{x.sicil_no}</span> · {x.ticari_unvan} · Kayıt Yıldönümü</b>{x.son_zaman && <SonTarih zaman={x.son_zaman} kucuk />}</div>
      <ParcaliSatir metin={`Belge: ${yz(x.gecerli_belge)} geçerli, ${yz(x.dolan_belge)} süresi dolmuş · Personel: ${yz(x.personel)} · Tesis: ${yz(x.tesis)} · Ekipman: ${yz(x.ekipman)} (${yz(x.kullanilamaz_ekipman)} kullanılamaz)`} />
      {v.hazirlar && <><label htmlFor={`yd-${x.firma}`}>Gözden Geçirme Değerlendirmesi</label><textarea required id={`yd-${x.firma}`} rows={2} value={g[x.firma] ?? ''} onChange={(e) => setG({ ...g, [x.firma]: e.target.value })} />
        <div className="dugmeler"><OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!g[x.firma]?.trim()} onClick={() => void istek(`/sicil/yildonumu/${x.firma}/onaya-gonder`, { degerlendirme: g[x.firma] }).then(() => { setM('Paket Strateji ve Paydaş İlişkileri Direktörüne gönderildi.'); yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div></>}</div>)}
    {v.guncellenmeyen.length > 0 && <><Bolum b="12 Aydır Güncellenmeyen Kayıtlar" /><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sicil No</th><th>Ticari Unvan</th><th className="sut-dar">Son Güncelleme</th></tr></thead>
      <tbody>{v.guncellenmeyen.map((x) => <tr key={x.kimlik}><td data-ad="Sicil No" className="sut-dar"><b>{x.sicil_no}</b></td><td data-ad="Ticari Unvan">{x.ticari_unvan}</td><td data-ad="Son Güncelleme" className="sut-dar">{tarih(x.guncelleme_zamani)}</td></tr>)}</tbody></STablo></div></>}
  </details>;
}

/** YG-1650 (A37): Dağıtım Bekleyen Başvurular ("Paydaş Yönetimi Uzmanına Ata", K9C-K2: Strateji ve Paydaş İlişkileri Direktörü), kabul sistemi aylık göstergeleri, yıllık iyileştirme önerisi (Uzman hazırlar, Direktör onaylar). */
function KabulSistemi() {
  type G = { ay: string; basvuru: number; on_inceleme: number; karar: number; onayli: number; kosullu: number; reddedildi: number; ort_gun: string | null; sure_asimi: number };
  const [v, setV] = useState<{ dagitim: { kimlik: string; sicil_no: string; ticari_unvan: string; kayit_rolu: string; olusturma_zamani: string; basvuru_kanali: string | null; beyan_teyidi: string | null; mukerrer_karari: string | null }[]; sorumlular: { kimlik: string; ad_soyad: string }[]; gostergeler: G[]; yillik: { yil: string; son_zaman: string | null } | null; aylik: { ay: string; son_zaman: string | null } | null; atar: boolean; hazirlar: boolean } | null>(null);
  const [s, setS] = useState<Record<string, string>>({}); const [oneri, setOneri] = useState(''); const [ad, setAd] = useState(''); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/firma/kabul-sistemi').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v) return null;
  return <details><summary><span className="oz-bas">Kabul Sistemi</span><span className="oz-ek">{v.dagitim.length} dağıtım bekleyen başvuru</span></summary><Talimat b="Kabul Sistemi" />{m && <div className="not" role="status">{m}</div>}
    {v.dagitim.length > 0 && <><Bolum b="Dağıtım Bekleyen Başvurular" />{v.dagitim.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b><span className="dno">{x.sicil_no}</span> · {x.ticari_unvan}</b><span className="not">{x.kayit_rolu} · {tarih(x.olusturma_zamani)}{x.basvuru_kanali ? ` · ${x.basvuru_kanali}` : ''}{x.beyan_teyidi ? ` · Beyan: ${x.beyan_teyidi}` : ''}{x.mukerrer_karari === 'Karar bekliyor' ? ' · Benzer kayıt: mükerrer kararı bekliyor' : ''}</span></div>
      {v.atar && <><label htmlFor={`da-${x.kimlik}`}>Paydaş Yönetimi Uzmanı</label><select required id={`da-${x.kimlik}`} value={s[x.kimlik] ?? ''} onChange={(e) => setS({ ...s, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{v.sorumlular.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad_soyad}</option>)}</select>
        <div className="dugmeler"><button className="btn2 kucuk birincil" disabled={!s[x.kimlik]} onClick={() => void istek(`/firma/${x.kimlik}/sicil-ata`, { kullanici: s[x.kimlik] }).then(() => { setM('Başvuru Paydaş Yönetimi Uzmanına atandı.'); yk(); }).catch((e) => setM(e.message))}>Paydaş Yönetimi Uzmanına Ata</button></div></>}</div>)}</>}
    <Bolum b="Aylık Göstergeler · Son 12 Ay" />
    <div className="tablo"><STablo className="kartli ortali-tablo"><thead><tr><th>Ay</th><th>Başvuru</th><th>Ön İnceleme</th><th>Karar</th><th>Onaylı</th><th>Koşullu Onaylı</th><th>Reddedildi</th><th>Ortalama Süre (Gün)</th><th>Süre Aşımı</th></tr></thead>
      <tbody>{v.gostergeler.map((x) => <tr key={x.ay}><td data-ad="Ay">{x.ay.split('-').reverse().join('.')}</td><td data-ad="Başvuru">{x.basvuru}</td><td data-ad="Ön İnceleme">{x.on_inceleme}</td><td data-ad="Karar">{x.karar}</td><td data-ad="Onaylı">{x.onayli}</td><td data-ad="Koşullu Onaylı">{x.kosullu}</td><td data-ad="Reddedildi">{x.reddedildi}</td><td data-ad="Ortalama Süre (Gün)">{x.ort_gun === null ? '---' : Number(x.ort_gun).toLocaleString('tr-TR')}</td><td data-ad="Süre Aşımı">{x.sure_asimi}</td></tr>)}</tbody></STablo></div>
    {v.aylik && v.hazirlar && <><Bolum b="Aylık Kabul Göstergeleri" ad={`${v.aylik.ay.split('-').reverse().join('.')} · Aylık Kabul Göstergeleri${v.aylik.son_zaman ? ` · Son Tarih: ${tarih(v.aylik.son_zaman)}` : ''}`} />
      <label htmlFor="kabul-aylik">Değerlendirme</label><textarea required id="kabul-aylik" rows={2} value={ad} onChange={(e) => setAd(e.target.value)} />
      <div className="dugmeler"><OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!ad.trim()} onClick={() => void istek('/firma/kabul-gostergeleri/onaya-gonder', { degerlendirme: ad }).then(() => { setM('Göstergeler Strateji ve Paydaş İlişkileri Direktörüne gönderildi.'); setAd(''); yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div></>}
    {v.yillik && <><Bolum b="Yıllık İyileştirme Önerisi" ad={`${v.yillik.yil} · Yıllık İyileştirme Önerisi${v.yillik.son_zaman ? ` · Son Tarih: ${tarih(v.yillik.son_zaman)}` : ''}`} />
      {v.hazirlar ? <><label htmlFor="kabul-oneri">İyileştirme Önerisi</label><textarea required id="kabul-oneri" rows={3} value={oneri} onChange={(e) => setOneri(e.target.value)} />
        <div className="dugmeler"><OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!oneri.trim()} onClick={() => void istek('/firma/kabul-iyilestirme', { oneri }).then(() => { setM('Öneri Strateji ve Paydaş İlişkileri Direktörüne gönderildi.'); setOneri(''); yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div></>
        : <DurumSatiri tur="bilgi" bas={"Paydaş Yönetimi Uzmanının önerisi bekleniyor"} />}</>}
  </details>;
}

/** YG-1654 (A38): Dönem Performans Kartları; risk derecesi yalnız öneri; üç dönem kademeli düşüşte öneri Paydaş Yönetimi Uzmanına. */
/** CEO 15.12.2026: üç aylık dönemin hangi ayları kapsadığı yazılır (ör. "Ekim–Aralık 2026 (01.10.2026 – 31.12.2026)"). */
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
function ucAylikAralik(son: string): string {
  const [y, a] = son.split('-').map(Number) as [number, number]; const bA = ((a - 3 + 12) % 12) + 1; const bY = a - 2 < 1 ? y - 1 : y;
  return `${AYLAR[bA - 1]}–${AYLAR[a - 1]} ${y} (01.${String(bA).padStart(2, '0')}.${bY} – ${son.split('-').reverse().join('.')})`;
}

function DonemKartlari() {
  type K = { kimlik: string; sicil_no: string; ticari_unvan: string; risk_derecesi: string | null; kapasite_is: number | null; donem_sonu: string; donem_puani: string | null; agirlikli_ortalama: string | null; uygunsuzluk_kesintisi: string; kapanan_dosya_sayisi: number; yetersiz_veri: boolean; acik_emniyet_uygunsuzlugu: boolean; risk_derecesi_onerisi: string; kalite_ortalamasi: string | null; sure_ortalamasi: string | null; maliyet_ortalamasi: string | null; iletisim_ortalamasi: string | null; uyum_ortalamasi: string | null; acik_duzeltici: number; denetim: number; kademeli_dusus: boolean; son: string; oneri_bekliyor: boolean };
  type I = { kimlik: string; sicil_no: string; ticari_unvan: string; kabul_karar_zamani: string; gun: number; is_emri: number; tamamlanan: number; acik_uygunsuzluk: number };
  const [v, setV] = useState<{ kartlar: K[]; ilkDonem: I[]; donem: string | null; ozetBekliyor: boolean; kayit: { zaman: string; ad_soyad: string } | null; kaydeder: boolean; oneriVerir: boolean } | null>(null); const [g, setG] = useState<Record<string, { oneri: string; gerekce: string }>>({}); const [m, setM] = useState(''); const [oz, setOz] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/firma/donem-kartlari').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v || (!v.kartlar.length && !v.ilkDonem.length)) return null;
  const s = (x: string | null) => (x === null ? '---' : Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 2 }));
  return <details><summary><span className="oz-bas">Dönem Performans Kartları</span><span className="oz-ek">{v.kartlar.length} firma{v.kartlar.some((x) => x.kademeli_dusus) ? ` · ${v.kartlar.filter((x) => x.kademeli_dusus).length} kademeli düşüş` : ''}</span></summary><Talimat b="Dönem Performans Kartları" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 15.12.2026: kartlar grafikle desteklenir — üstte risk önerisi ve puan dağılımı, her kartta puan halkası ve alt ortalamalar */}
    {v.kartlar.length > 0 && (() => { const say = (f: (x: K) => boolean) => v.kartlar.filter(f).length; const p = (x: K) => (x.yetersiz_veri || x.donem_puani === null ? null : Number(x.donem_puani));
      return <div className="grafik-kart"><div className="gk-sol"><div className="alt-baslik">Risk Derecesi Önerisi</div><Cubuklar veri={[{ et: 'Tercihli', deger: say((x) => x.risk_derecesi_onerisi === 'Tercihli'), renk: '#2E7D4F' }, { et: 'Standart', deger: say((x) => x.risk_derecesi_onerisi === 'Standart'), renk: '#1F3A66' }, { et: 'Yakın İzleme', deger: say((x) => x.risk_derecesi_onerisi === 'Yakın İzleme'), renk: '#C0392B' }]} /></div>
        <div className="gk-sol"><div className="alt-baslik">Dönem Puanı Dağılımı</div><Cubuklar veri={[{ et: '85 ve Üzeri', deger: say((x) => (p(x) ?? -1) >= 85), renk: '#2E7D4F' }, { et: '70–84', deger: say((x) => (p(x) ?? -1) >= 70 && (p(x) ?? 0) < 85), renk: '#C9861A' }, { et: '70 Altı', deger: say((x) => p(x) !== null && p(x)! < 70), renk: '#C0392B' }, { et: 'Yetersiz Veri', deger: say((x) => p(x) === null), renk: '#9A948A' }]} /></div></div>; })()}
    {v.kartlar.map((x) => { const f = g[x.kimlik] ?? { oneri: '', gerekce: '' }; return <div key={x.kimlik} className={x.acik_emniyet_uygunsuzlugu || x.kademeli_dusus ? 'ozet kart-sol hata' : 'ozet kart-sol'}>
      <div className="ust2"><b><span className="dno">{x.sicil_no}</span> · {x.ticari_unvan}</b><span className="ye-rozetler"><em className="rozet gri">Dönem Sonu {x.donem_sonu.split('-').reverse().join('.')}</em><em className="rozet sari">Değerlendirme Son Tarihi {tarih(x.son)}</em><SoruIpucu metin="Dönem kartı, dönem sonundan itibaren 10 iş günü içinde değerlendirilip kaydedilir." /></span></div>
      <ParcaliSatir metin={`Dönem Puanı: ${yz(x.yetersiz_veri ? 'Yetersiz Veri' : s(x.donem_puani))} · Dosya Performansı: ${yz(s(x.agirlikli_ortalama))} (${yz(x.kapanan_dosya_sayisi)} dosya) · Denetim: ${yz(x.denetim)} · Açık Düzeltici Faaliyet: ${yz(x.acik_duzeltici)} · Kapasite: ${yz(x.kapasite_is ?? '---')}${yz(x.acik_emniyet_uygunsuzlugu ? ' · Açık emniyet riski' : '')} · Risk Derecesi Önerisi: ${yz(x.risk_derecesi_onerisi)} (Mevcut: ${yz(x.risk_derecesi ?? '---')})`} />
      {!x.yetersiz_veri && x.donem_puani !== null && <div className="dk-grafik">
        <Cubuklar bicim={(d) => d.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} veri={([['Kalite', x.kalite_ortalamasi], ['Süre', x.sure_ortalamasi], ['Maliyet', x.maliyet_ortalamasi], ['İletişim', x.iletisim_ortalamasi], ['Uyum', x.uyum_ortalamasi]] as const).filter(([, d]) => d !== null).map(([et, d]) => ({ et, deger: Number(d), renk: Number(d) >= 85 ? '#2E7D4F' : Number(d) >= 70 ? '#1F3A66' : '#C0392B' }))} /><IlerlemeCubugu et="Dönem Puanı" oran={Math.round(Number(x.donem_puani))} hedef={85} uyari={70} aciklama="100 üzerinden dönem puanı · Hedef 85." /></div>}
      {x.kademeli_dusus && <ParcaliSatir metin={`Üç dönem kademeli düşüş${yz(x.oneri_bekliyor ? ' · Öneri Strateji ve Paydaş İlişkileri Direktörü Onayında' : '')}`} />}
      {x.kademeli_dusus && v.oneriVerir && !x.oneri_bekliyor && <><label htmlFor={`kd-o-${x.kimlik}`}>Öneri</label><select required id={`kd-o-${x.kimlik}`} value={f.oneri} onChange={(e) => setG({ ...g, [x.kimlik]: { ...f, oneri: e.target.value } })}><option value="">Seçiniz</option><option>Erken Denetim</option><option>Gelişim Görüşmesi</option></select>
        <label htmlFor={`kd-g-${x.kimlik}`}>Gerekçe</label><input required id={`kd-g-${x.kimlik}`} value={f.gerekce} onChange={(e) => setG({ ...g, [x.kimlik]: { ...f, gerekce: e.target.value } })} />
        <OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!f.oneri || !f.gerekce.trim()} onClick={() => void istek(`/firma/${x.kimlik}/kademeli-dusus-onerisi`, f).then(() => { setM('Öneri Strateji ve Paydaş İlişkileri Direktörüne gönderildi.'); yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></>}
    </div>; })}
    {v.donem && (v.kayit ? <ParcaliSatir metin={`Dönem kartları kaydedildi: ${yz(v.kayit.ad_soyad)} · ${yz(tarih(v.kayit.zaman))}`} />
      : v.kaydeder && <div className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => void istek('/firma/donem-kartlari/kaydet', { donem: v.donem }).then(() => { setM('Dönem kartları kaydedildi.'); yk(); }).catch((e) => setM(e.message))}>Dönem Kartlarını Kaydet</button></div>)}
    {v.donem && v.oneriVerir && <><Bolum b="Üç Aylık Karne Özeti" ad={`Üç Aylık Karne Özeti · ${ucAylikAralik(v.donem)}`} />
      {v.ozetBekliyor ? <DurumSatiri tur="bilgi" bas={"Özet Strateji ve Paydaş İlişkileri Direktörü Onayında"} /> : <><label htmlFor="karne-oz">Gözden Geçirme Değerlendirmesi</label><textarea required id="karne-oz" rows={2} value={oz} onChange={(e) => setOz(e.target.value)} />
        <div className="dugmeler"><OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!oz.trim()} onClick={() => void istek('/firma/karne-ozeti', { donem: v.donem, degerlendirme: oz }).then(() => { setM('Karne özeti Strateji ve Paydaş İlişkileri Direktörüne gönderildi.'); setOz(''); yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div></>}</>}
    {v.ilkDonem.length > 0 && <><Bolum b="İlk Dönem İzlemesi · Yeni Aktif Firmalar" />
    {/* CEO 15.12.2026: grafikle desteklenir — toplamlar, firmaların iş emri ve tamamlanma çubuğu */}
    {(() => { const top = (f: (x: I) => number) => v.ilkDonem.reduce((a, x) => a + f(x), 0); const ie = top((x) => x.is_emri), tm = top((x) => x.tamamlanan), au = top((x) => x.acik_uygunsuzluk);
      return <><div className="kpi-satiri">
        <div className="kpi"><div className="kpi-et">Yeni Aktif Firma</div><div className="kpi-deger">{v.ilkDonem.length}</div><div className="kpi-alt">Henüz dönem kartı oluşmamış</div></div>
        <div className="kpi kpi-brz"><div className="kpi-et">İş Emri</div><div className="kpi-deger">{ie}</div><div className="kpi-alt">Tamamlanan {tm} · %{ie ? Math.round((tm / ie) * 100) : 0}</div></div>
        <div className={`kpi ${au ? 'kpi-sari' : 'kpi-yesil'}`}><div className="kpi-et">Açık Uygunsuzluk</div><div className="kpi-deger">{au}</div><div className="kpi-alt">{v.ilkDonem.filter((x) => x.acik_uygunsuzluk).length} firmada</div></div></div>
        <div className="grafik-kart tek"><div className="alt-baslik">En Çok İş Emri Alan Yeni Firmalar</div><Cubuklar veri={[...v.ilkDonem].sort((a, b) => b.is_emri - a.is_emri).slice(0, 10).map((x) => ({ et: x.ticari_unvan, deger: x.is_emri, renk: x.acik_uygunsuzluk ? '#C9861A' : '#1F3A66' }))} /></div></>; })()}
    {v.ilkDonem.map((x) => <div key={x.kimlik} className={x.acik_uygunsuzluk ? 'ozet kart-sol hata' : 'ozet kart-sol'}><div className="ust2"><b><span className="dno">{x.sicil_no}</span> · {x.ticari_unvan}</b><span className="ye-rozetler"><em className="rozet gri">Kabul Tarihi {tarih(x.kabul_karar_zamani)}</em><em className="rozet sari">{x.gun} Gün (Kabulden İtibaren)</em></span></div>
      {/* CEO 15.12.2026: sayılar solda, tamamlanma oranı halkası sağda */}
      <div className="ilk-grafik"><ParcaliSatir metin={`İş Emri: ${yz(x.is_emri)} · Tamamlanan: ${yz(x.tamamlanan)} · Açık Uygunsuzluk: ${yz(x.acik_uygunsuzluk)}`} />
        <IlerlemeCubugu et="Tamamlanma" oran={x.is_emri > 0 ? Math.round((x.tamamlanan / x.is_emri) * 100) : null} aciklama="Tamamlanan iş emrinin toplam iş emrine oranı." /></div></div>)}</>}
  </details>;
}

/** YG-1654 (A38): Risk Esaslı Denetim Planı; ertelemede gerekçe ve yeni tarih; denetçi sonucu kaydeder. */
function FirmaDenetimPlani() {
  type P = { kimlik: string; tur: string; planlanan_tarih: string; durum: string; risk_gerekcesi: string; erteleme_sayisi: number; son_erteleme_gerekcesi: string | null; sonuc: string | null; sicil_no: string; ticari_unvan: string; denetci: string; benim: boolean };
  const [v, setV] = useState<{ planlar: P[]; riskli: { kimlik: string; sicil_no: string; ticari_unvan: string; neden: string }[]; turler: string[]; planlar_mi: boolean; program_mi: boolean } | null>(null);
  const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/firma-denetim-plani').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v || (!v.planlar.length && !v.riskli.length)) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); setG({}); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Risk Esaslı Denetim Planı</span><span className="oz-ek">{v.planlar.filter((x) => x.durum === 'Planlandı').length} planlı{v.riskli.length ? ` · ${v.riskli.length} denetim önerilen firma` : ''}</span></summary><Talimat b="Risk Esaslı Denetim Planı" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 15.12.2026: denetim önerilen firmalar sıralanabilir tabloda; nedenler rozet */}
    {v.riskli.length > 0 && <><div className="alt-baslik">Denetim Önerilen Firmalar</div><div className="tablo"><STablo className="kartli ortali-tablo"><thead><tr><th className="sut-dar">Sicil No</th><th>Firma</th><th>Öneri Nedeni</th></tr></thead>
      <tbody>{v.riskli.map((x) => <tr key={x.kimlik}><td data-ad="Sicil No" className="sut-dar"><b>{x.sicil_no}</b></td><td data-ad="Firma">{x.ticari_unvan}</td><td data-ad="Öneri Nedeni"><span className="ye-rozetler">{x.neden.split(', ').map((n) => <em key={n} className={/Yakın İzleme/.test(n) ? 'rozet kirmizi' : 'rozet sari'}>{n.replace(/^Dönem önerisi /, 'Dönem Önerisi: ').replace(/^Yakın İzleme$/, 'Mevcut Derece: Yakın İzleme')}</em>)}</span></td></tr>)}</tbody></STablo></div></>}
    {v.planlar.map((x) => <div key={x.kimlik} className="ozet kart-sol"><div className="ust2"><b><span className="dno">{x.sicil_no}</span> · {x.ticari_unvan} · {x.tur}</b><span className="not">{x.planlanan_tarih.split('-').reverse().join('.')} · {x.durum}</span></div>
      <ParcaliSatir metin={`Denetçi: ${yz(x.denetci)} · ${yz(x.risk_gerekcesi)}${yz(x.erteleme_sayisi ? ` · ${x.erteleme_sayisi} kez ertelendi: ${x.son_erteleme_gerekcesi}` : '')}${yz(x.sonuc ? ` · Sonuç: ${x.sonuc}` : '')}`} />
      {x.durum === 'Planlandı' && v.planlar_mi && <><label htmlFor={`fd-e-${x.kimlik}`}>Erteleme Gerekçesi</label><input id={`fd-e-${x.kimlik}`} value={g[`e${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`e${x.kimlik}`]: e.target.value })} />
        <label htmlFor={`fd-t-${x.kimlik}`}>Yeni Tarih</label><input id={`fd-t-${x.kimlik}`} type="date" value={g[`t${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk ertele cerceve" disabled={!g[`e${x.kimlik}`]?.trim() || !g[`t${x.kimlik}`]} onClick={() => is(istek(`/firma-denetim/${x.kimlik}/ertele`, { gerekce: g[`e${x.kimlik}`], yeniTarih: g[`t${x.kimlik}`] }), 'Denetim ertelendi.')}>Ertele</button></>}
      {x.durum === 'Planlandı' && x.benim && <><label htmlFor={`fd-s-${x.kimlik}`}>Denetim Sonucu</label><input id={`fd-s-${x.kimlik}`} value={g[`s${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`s${x.kimlik}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!g[`s${x.kimlik}`]?.trim()} onClick={() => is(istek(`/firma-denetim/${x.kimlik}/sonuc`, { sonuc: g[`s${x.kimlik}`] }), 'Denetim sonucu kaydedildi.')}>Sonucu Kaydet</button></>}
    </div>)}
    {v.program_mi && <><Bolum b="Yıllık Firma Denetim Programı Taslağı" />
      <label htmlFor="fdp-yil">Program Yılı</label><input required id="fdp-yil" inputMode="numeric" value={g.pyil ?? ''} onChange={(e) => setG({ ...g, pyil: e.target.value })} />
      <label htmlFor="fdp-a">Açıklama</label><textarea required id="fdp-a" rows={2} value={g.pa ?? ''} onChange={(e) => setG({ ...g, pa: e.target.value })} />
      <div className="dugmeler"><OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2 kucuk" disabled={!g.pyil || !g.pa?.trim()} onClick={() => void istek<{ cakisma: string[] }>('/firma-denetim-programi', { yil: Number(g.pyil), aciklama: g.pa }).then((r) => { setM(`Program Strateji ve Paydaş İlişkileri Direktörüne gönderildi.${r.cakisma.length ? ` Çakışma: ${r.cakisma.join('; ')}` : ' İç Denetim ile çakışma yok.'}`); setG({}); yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div></>}
  </details>;
}

/** YG-1654: Geçici Askıdaki Firmanın Açık Dosyaları (Acil, sayaçsız). */
function AskiAcikIsler() {
  const [l, setL] = useState<{ kimlik: string; ticari_unvan: string; is_emri_no: string; statu: string; dosya_no: string; yat_adi?: string | null; oneri: string; dosya_sorumlusu: string | null }[]>([]);
  useEffect(() => { void istek<typeof l>('/aski/acik-isler').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <><Bolum b="Acil" />{[...new Set(l.map((x) => x.ticari_unvan))].map((f) => <div key={f} className="ozet kart-sol hata"><div className="ust2"><b>Geçici Askıdaki Firmanın Açık Dosyaları · {f}</b><Rozet s="kirmizi" c="Acil" /></div>
    <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya</th><th className="sut-dar">İş Emri</th><th className="sut-dar">Statü</th><th>Öneri</th><th>Karar</th></tr></thead>
      <tbody>{l.filter((x) => x.ticari_unvan === f).map((x) => <tr key={x.kimlik}><td data-ad="Dosya" className="sut-dar"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="İş Emri" className="sut-dar">{x.is_emri_no}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em>{onaydaMi(x.statu) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Öneri">{x.oneri}</td><td data-ad="Karar">{x.dosya_sorumlusu ?? '—'}</td></tr>)}</tbody></STablo></div></div>)}</>;
}

/** YG-1691: Kalibrasyon Envanteri. */
function KalibrasyonEnvanteri() {
  const [l, setL] = useState<{ kimlik: string; ad: string; seri_no: string; gecerlilik_sonu: string; kalan_gun: number; kritik: boolean; ara_dogrulama_tarihi: string | null; durum: string; kalibrasyon_kurulusu: string | null }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/olcum-cihazi').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  const tr = (x: string) => x.split('-').reverse().join('.');
  const uyari = l.filter((x) => x.durum === 'Karantina' || x.kalan_gun <= 60).length;
  return <details><summary><span className="oz-bas">Kalibrasyon Envanteri</span><span className="oz-ek">{l.length} cihaz{uyari ? ` · ${uyari} uyarı` : ''}</span></summary><Talimat b="Kalibrasyon Envanteri" />
    {l.length === 0 ? <Bos m="Kayıtlı ölçüm cihazı bulunmamaktadır." adim="Ölçüm cihazını kalibrasyon belgesiyle kaydettiğinizde burada izlenir." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Cihaz</th><th>Seri No</th><th>Geçerlilik Sonu</th><th>Durum</th><th>Ara Doğrulama</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Cihaz">{x.ad}{x.kritik ? ' · Kritik' : ''}</td><td data-ad="Seri No">{x.seri_no}</td><td data-ad="Geçerlilik Sonu">{tr(x.gecerlilik_sonu)} {x.kalan_gun < 0 ? <Rozet s="kirmizi" c="Süresi Geçti" /> : x.kalan_gun <= 30 ? <Rozet s="kirmizi" c={`${x.kalan_gun} gün`} /> : x.kalan_gun <= 60 ? <Rozet s="sari" c={`${x.kalan_gun} gün`} /> : null}</td><td data-ad="Durum">{x.durum}</td><td data-ad="Ara Doğrulama">{x.kritik ? (x.ara_dogrulama_tarihi ? tr(x.ara_dogrulama_tarihi) : 'Kayıt yok') : '—'}</td></tr>)}</tbody></STablo></div>}
  </details>;
}

/** YG-1610: Masraf Belge Kontrolü; fiş ayrıntısı, "Uygundur" (sonraki makama) ve "Gerekçeyle İade Et". */
export function MasrafBelgeKontrol({ yenile }: { yenile: () => void }) {
  const oturum = useContext(OturumBaglami); // EKS-6: kartın makamı Bugün kartlarından okunur
  const mfSon = (id: string) => { const k = oturum?.kartlar.find((x) => x.kimlik === id); return k ? mfMakami(k) : false; };
  type F = { kimlik: string; kademe: number; kademe_sayisi: number; personel: string; masraf_turu: string; fis_tarihi: string; tutar_tl: string; kur: string; odenecek_eur: string; belge_turu: string; belge_ozeti: string; gorsel_var: boolean; istisna_gerekcesi: string | null };
  const [l, setL] = useState<F[] | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<F[]>('/masraf/belge-kontrol').then(setL).catch(() => setL(null));
  const { gorunen, tumu } = useIlkOn(l); // EKS-6: ilk 10 fiş (en eski önce)
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const ver = (x: F, karar: string, gerekce?: string) => void istek(`/is/${x.kimlik}/karar`, { karar, gerekce }).then(() => { setM(karar === 'Gerekçeyle İade Et' ? 'Fiş gerekçeyle iade edildi.' : 'Fiş uygun bulundu.'); void yk(); yenile(); }).catch((e) => setM(e.message));
  return <details><summary>Masraf Belge Kontrolü{l.length ? ` · ${l.length}` : ''}</summary><Talimat b="Masraf Belge Kontrolü" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Belge kontrolü bekleyen masraf fişi bulunmamaktadır." adim="Personel masraf fişi gönderdiğinde belge kontrolünüz için burada görünür." /> : gorunen.map((x) => { const son = x.kademe === x.kademe_sayisi - 1; return <div key={x.kimlik} className="ozet kart-sol">
      <div className="ust2"><b>{x.personel} · {x.masraf_turu}</b><Rozet s={x.gorsel_var ? 'yesil' : 'sari'} c={x.gorsel_var ? 'Görsel Var' : 'Görsel Yok'} /></div>
      <ParcaliSatir metin={`${yz(x.fis_tarihi.split('-').reverse().join('.'))} · ${yz(x.belge_turu)} ${yz(x.belge_ozeti)} · ${yz(Number(x.tutar_tl).toLocaleString('tr-TR', { minimumFractionDigits: 2 }))} TL (kur ${yz(x.kur)}) · Ödenecek ${yz(Number(x.odenecek_eur).toLocaleString('tr-TR', { minimumFractionDigits: 2 }))} EUR${yz(x.istisna_gerekcesi ? ` · İstisna: ${x.istisna_gerekcesi}` : '')}`} />
      <label htmlFor={`mb-${x.kimlik}`}>İade Gerekçesi</label><input id={`mb-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
      {son && mfSon(x.kimlik) && <Aciklama>Bu fişin onayı Direktör veya Genel Müdür Yardımcısındadır; Muhasebe ve Finans Uzmanı onay vermez.</Aciklama>}{/* EKS-6 (CEO 19.12.2026, R01) */}
      <div className="dugmeler">{!(son && mfSon(x.kimlik)) && <button className="btn evet" onClick={() => ver(x, son ? 'Onayla' : 'Onaya Gönder')}>{son ? 'Onayla' : 'Uygundur'}</button>}<button className="btn hayir" disabled={!(g[x.kimlik] ?? '').trim()} onClick={() => ver(x, 'Gerekçeyle İade Et', g[x.kimlik])}>Gerekçeyle İade Et</button></div></div>; })}{tumu}
  </details>;
}

/** YG-1613: Mali Erken Uyarılar (brüt katkı, bütçe aşımı, müşteri limiti, 15 günü geçen alacak). */
export function MaliErkenUyarilar() {
  const [l, setL] = useState<{ tur: string; baslik: string; ozet: string | null }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/mali-erken-uyarilar').then(setL).catch(() => setL(null)); }, []);
  const { gorunen, tumu } = useIlkOn(l); // EKS-6: ilk 10 uyarı
  if (!l || l.length === 0) return null; // EKSD-32 (CEO 22.12.2026): boş kutu görünmez (EKS-2)
  return <><Bolum b="Mali Erken Uyarılar" />
    {gorunen.map((x, i) => <div key={i} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.baslik)}</b><Rozet s="sari" c={x.tur} /></div>{x.ozet && <div className="not">{x.ozet}</div>}</div>)}{tumu}</>;
}

/** YG-1610: ekibin proforma ve fatura bilgisi süreleri. */
function EkipSureleri() {
  const [l, setL] = useState<{ kimlik: string; baslik: string; son: string }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/muhasebe-ekip-sureleri').then(setL).catch(() => setL(null)); }, []);
  if (!l || l.length === 0) return null; // EKSD-32: boş kutu görünmez
  return <><Bolum b="Ekip Süre Uyarıları" />
    {l.map((x) => { const kl = kalan(x.son); return <div key={`${x.kimlik}-${x.baslik}`} className="ozet kart-sol"><div className="ust2"><b>{noBolme(x.baslik)}</b><Rozet s={kl.sinif} y={kl.yanip} c={kl.yazi} /></div></div>; })}</>;
}

/** YG-546: 15. gün yazılı ihtarı; son ödeme tarihi ve gönderim kanalı Ticari İşler Direktörünce girilir, PDF yeni sekmede açılır. */
function IhtarUret({ fatura }: { fatura: string }) {
  const [son, setSon] = useState(''); const [kanal, setKanal] = useState('E-posta'); const [dil, setDil] = useState('tr'); const [m, setM] = useState('');
  const uret = async () => { setM(''); const r = await fetch(`/api/fatura/${fatura}/yazili-ihtar`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Yatonet': '1' }, credentials: 'same-origin', body: JSON.stringify({ son, kanal, dil }) });
    if (!r.ok) { setM(((await r.json().catch(() => ({}))) as { hata?: string }).hata ?? 'İhtar üretilemedi.'); return; } window.open(URL.createObjectURL(await r.blob()), '_blank'); setM('Yazılı ihtar üretildi ve kayda geçti.'); };
  return <details><summary>Yazılı İhtar Üret</summary><Talimat b="Yazılı İhtar Üret" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor={`ih-s-${fatura}`}>Son Ödeme Tarihi</label><input id={`ih-s-${fatura}`} type="date" value={son} onChange={(e) => setSon(e.target.value)} />
    <label htmlFor={`ih-k-${fatura}`}>Gönderim Kanalı</label><select id={`ih-k-${fatura}`} value={kanal} onChange={(e) => setKanal(e.target.value)}>{['E-posta', 'Posta', 'Noter', 'PDF (elden)'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor={`ih-d-${fatura}`}>Dil</label><select id={`ih-d-${fatura}`} value={dil} onChange={(e) => setDil(e.target.value)}><option value="tr">Türkçe</option><option value="en">İngilizce</option></select>
    <button className="btn2 kucuk birincil" disabled={!son} onClick={() => void uret()}>İhtarı Üret</button></details>;
}

/** YG-1608: vadesi geçen faturalar (gecikme günü, son takip basamağı, yazılı ihtar zamanı). */
export function TahsilatIzleme() {
  const [l, setL] = useState<{ kimlik: string; dosya_no: string; yat_adi?: string | null; fatura_no: string; muhatap: string; vade: string; kalan: number; gecikme: number; basamak: string | null; ihtar: string | null }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/tahsilat-izleme').then(setL).catch(() => setL(null)); }, []);
  const { gorunen, tumu } = useIlkOn(l && [...l].sort((a, b) => b.gecikme - a.gecikme)); // EKS-6: en çok geciken önce, ilk 10
  if (!l || l.length === 0) return null; // EKSD-32: boş kutu görünmez
  return <><Bolum b="Tahsilat" />
    {gorunen.map((x) => <div key={x.kimlik} className={`ozet kart-sol${x.gecikme >= 30 ? ' hata' : ''}`}>
      <div className="ust2"><b><DosyaNo no={x.dosya_no} yat={x.yat_adi} /> · <span className="dno">{x.fatura_no}</span></b><Rozet s={x.gecikme >= 15 ? 'kirmizi' : 'sari'} c={`${x.gecikme} Gün Gecikti`} /></div>
      <ParcaliSatir metin={`${yz(x.muhatap)} · Vade: ${yz(x.vade.split('-').reverse().join('.'))} · Kalan: ${yz(x.kalan.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))} EUR${yz(x.basamak ? ` · Takip: ${x.basamak}` : '')}${yz(x.ihtar ? ` · Yazılı İhtar: ${sonYazi(x.ihtar)}` : '')}`} />{x.gecikme >= 15 && x.muhatap !== 'Sigorta Şirketi' && <IhtarUret fatura={x.kimlik} />}</div>)}{tumu}</>;
}

type TakvimSatiri = NonNullable<BugunVeri['takvim']>[number];
/**
 * GMYB-T1, T2 (CEO 21.12.2026): takvim satırları. Yaklaşan toplantılar (son 1 saatte başlayan dahil) takvime eklenir; Bugün kutularında veya Planlı İşlerde
 * kartı duran işin "Son Zaman" satırı gösterilmez (iş kartta görünür).
 */
function takvimSatirlari(veri: BugunVeri, gizle: Set<string>): TakvimSatiri[] {
  const planli = new Set([...veri.islem, ...veri.gorev].filter((k) => k.oncelik === 'Planlı').map((k) => k.kimlik));
  const tk = (veri.takvim ?? []).filter((x) => !x.kart || !(gizle.has(x.kart) || planli.has(x.kart)));
  const var_ = new Set(tk.flatMap((x) => (x.toplanti ? [x.toplanti] : [])));
  const tpl = veri.toplantilar.filter((t) => !var_.has(t.kimlik)).map((t) => ({ zaman: t.baslangic, baslik: t.konu, tur: 'Toplantı', toplanti: t.kimlik }));
  return [...tk, ...tpl].sort((a, b) => Date.parse(a.zaman) - Date.parse(b.zaman));
}

/** YG-1579, YG-1585: Planlı İşler, 7 günlük Takvim (Bugün, Yarın, tarih ve gün adı) ve Son 72 Saatte Tamamlananlar. */
function HaftaVeGecmis({ veri, gizle, takvim, ek }: { veri: BugunVeri; gizle?: Set<string>; takvim: TakvimSatiri[]; ek?: ReactNode }) {
  const planli = [...veri.islem, ...veri.gorev].filter((k) => k.oncelik === 'Planlı' && !gizle?.has(k.kimlik)); // EKS-2b: Bugün kutularında gösterilen kart tekrarlanmaz
  const gun = (z: string) => new Date(z).toLocaleDateString('sv-SE', { timeZone: TZ });
  const bugunG = gun(new Date().toISOString()); const yarinG = gun(new Date(Date.now() + 86_400_000).toISOString());
  const etiket = (g: string) => g === bugunG ? 'Bugün' : g === yarinG ? 'Yarın' : new Date(`${g}T12:00:00Z`).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', weekday: 'long', timeZone: 'UTC' });
  // GMY Bugün sadeleştirme (CEO 21.12.2026, EKS6-T5): Planlı İşler ve tamamlananlarda ilk 10 kayıt, kalanı Tümünü Göster (n).
  const pl = useIlkOn(planli); const tm = useIlkOn(veri.tamamlanan);
  // GMYB-T1 (CEO 21.12.2026): takvimde bugün ve yarın açık (en çok 10 satır); kalan günler Tümünü Göster (n) ile açılır.
  const [tumTakvim, setTumTakvim] = useState(false);
  const gorunen = tumTakvim ? takvim : takvim.filter((x) => [bugunG, yarinG].includes(gun(x.zaman))).slice(0, 10);
  const gunler = [...new Set(gorunen.map((x) => gun(x.zaman)))];
  const tb = new Map(veri.toplantilar.map((t) => [t.kimlik, t]));
  return <>
    {/* EKS-2 (CEO 19.12.2026): boş kutu görünmez */}
    {planli.length > 0 && <Bolum b="Planlı İşler" />}
    {pl.gorunen.map((k) => <div key={`p-${k.kimlik}`} className="ozet kart-sol"><KartUst k={k} /></div>)}{pl.tumu}
    {/* GMYB-T1, T2 (CEO 21.12.2026): takvim açık; toplantılar burada, sayfada kartı duran işin son zamanı tekrarlanmaz; başlıkta kayıt sayısı ve Kişisel Takvime Ekle */}
    {takvim.length > 0 && <><Bolum b="Takvim · 7 Gün" ek={<><em className="rozet gri">{takvim.length} Kayıt</em>{ek}</>} />
    {gunler.length === 0 && <div className="ozet takvim-bos"><span className="not">Bugün ve yarın için takvim kaydınız yok; sonraki günler Tümünü Göster ile açılır.</span></div>}
    {gunler.map((g) => <div key={g} className="ozet kart-sol"><b>{etiket(g)}</b>
      <div className="takvim-liste">{gorunen.filter((x) => gun(x.zaman) === g).map((x, i) => <div key={i} className="tk-satir">{/* CEO 11.12.2026: saat · tür etiketi · başlık */}
        <span className="tk-saat">{new Date(x.zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })}</span><span className="tk-tur">{kartBaslik(x.tur)}</span><span className="tk-baslik">{(() => { const m = /^(Günlük|Haftalık|Aylık|Üç Aylık|Altı Aylık|Yıllık|Sezonluk) · (.+)$/.exec(x.baslik); // CEO 14.12.2026: dönem ifadesi rozette
          return m ? <><em className="rozet donem">{m[1]}</em> {kartBaslik(m[2]!)}</> : kartBaslik(x.baslik); })()}</span>
        {/* CEO 14.12.2026: takvim satırından ilgili yere: süreli iş kendi kartına (işlem düğmeleriyle), toplantı Toplantılar sayfasına */}
        {x.toplanti && tb.has(x.toplanti) && <Katilimcilar toplanti={x.toplanti} sayi={tb.get(x.toplanti)!.katilimci} />}
        {(x.kart || x.toplanti) && <button type="button" className="btn2 kucuk git tk-git" onClick={() => x.toplanti ? toplantiyaGit(x.toplanti) : kartiGoster(x.kart!)}>{x.toplanti ? 'Toplantıya Git' : 'İşe Git'}</button>}</div>)}</div></div>)}
    {!tumTakvim && takvim.length > gorunen.length && <div className="grup-tumu"><button type="button" className="btn2 kucuk" onClick={() => setTumTakvim(true)}>Tümünü Göster ({takvim.length})</button></div>}</>}
    {(veri.tamamlanan ?? []).length > 0 && <KapaliBolum b="Son 72 Saatte Tamamlananlar" sayi={`${veri.tamamlanan!.length} Kayıt`}>
    {tm.gorunen.map((k) => <div key={`t-${k.kimlik}`} className="ozet kart-sol"><div className="ust2"><b>{noBolme(k.baslik)}</b><Rozet s={durumRenk(k.durum)} c={k.durum} /></div><ParcaliSatir metin={`${yz(k.tur)} · ${yz(sonYazi(k.kapanma_zamani))}`} /></div>)}{tm.tumu}</KapaliBolum>}
  </>;
}

interface Bildirim { /** K35: işlem gerektiriyor */ islem?: boolean; kimlik: string; zaman: string; baslik: string; ozet: string | null; okunma_zamani: string | null; dosya_no?: string | null; yat_adi?: string | null; is_ref?: string | null; gorev_durumu?: string | null; tamamlandi?: boolean; kart_turu?: string | null; kart_bende?: boolean; dosya_erisimi?: boolean; /** U4-Y08 (K40): bekleyen onay talebi (yat sahibi vb.) */ onay_ref?: string | null }
/** EKSD-2 (CEO 22.12.2026): bildirim açıklamasındaki bağlantı metin olarak yazılmaz; "Bağlantıyı Aç" düğmesiyle verilir (telefonda uzun adres ekrandan taşmaz). */
const BAGLANTI = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/g;
const ozetBaglanti = (m: string) => ({ metin: m.replace(BAGLANTI, '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,;:])/g, '$1').replace(/:\./g, '.').trim(), bag: m.match(BAGLANTI)?.[0] ?? null });
/** CEO 11.12.2026: bildirimden ilgili iş kartına git; Bugün açılır, kart görünene kadar beklenir, kaydırılır ve kısa süre vurgulanır. */
function kartaGit(id: string): void {
  window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' }));
  kartiGoster(id); // EKS-2b: kart kapalı grupta veya Tümünü Göster arkasındaysa grup açılır
}

/** YG-1626: tarih-saatiyle, okunmamışlar önde. */
/** YG-1356: TCMB döviz satış kuru (bilgi amaçlı); kayıt yoksa tire. */
function KurSeridi() {
  const [l, setL] = useState<{ pb: string; kur: number; tarih: string; zaman: string | null }[]>([]);
  useEffect(() => { istek<{ pb: string; kur: number; tarih: string; zaman: string | null }[]>('/doviz-kurlari').then(setL).catch(() => setL([])); }, []);
  const [p, setP] = useState<{ pb: string; kur: number; zaman: string }[]>([]);
  useEffect(() => { istek<{ pb: string; kur: number; zaman: string }[]>('/piyasa-kurlari').then(setP).catch(() => setP([])); }, []); // YG-1324: hesaplarda kullanılmaz
  const k = (pb: string) => { const x = l.find((z) => z.pb === pb); return x ? x.kur.toLocaleString('tr-TR', { minimumFractionDigits: 4 }) : '—'; };
  const pk = (pb: string) => { const x = p.find((z) => z.pb === pb); return x ? x.kur.toLocaleString('tr-TR', { minimumFractionDigits: 4 }) : '—'; };
  // CEO 11.12.2026: döviz kodu ve değer ayrı renkte, kurlar tek satırda; kurun kendi TCMB tarihi altta (TCMB günün kurunu 15:30'da yayımlar).
  const satir = (f: (pb: string) => string) => <div className="kur-satir">{['EUR', 'USD', 'GBP'].map((pb) => <span key={pb} className="kur-kalem"><span className="kur-pb">{pb}</span><span className="kur-deger">{f(pb)}</span></span>)}</div>;
  return <div className="ozet kur" data-t="kur-seridi">
    <div className="kur-govde"><span className="kur-et" title="Bilgi amaçlıdır; hesaplarda işlem tarihinin kuru kullanılır.">TCMB Satış Kuru</span>{satir(k)}
      {p.length > 0 && <><div className="kur-alt">Piyasa (bilgi, hesaplarda kullanılmaz) · {new Date(p[0]!.zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })}</div>{satir(pk)}</>}</div>
  </div>;
}

/** CEO 11.12.2026: bugünün gün adı, tarihi ve saniyeli saati ayrı kutucukta, duyurunun solunda (her saniye yenilenir). */
function BugunKutusu() {
  const [simdi, setSimdi] = useState(() => new Date());
  useEffect(() => { const z = setInterval(() => setSimdi(new Date()), 1_000); return () => clearInterval(z); }, []);
  const IST = { timeZone: 'Europe/Istanbul' } as const;
  const gun = simdi.toLocaleDateString('tr-TR', { ...IST, weekday: 'long' }).replace(/^./, (h) => h.toLocaleUpperCase('tr-TR'));
  const tarih = simdi.toLocaleDateString('tr-TR', { ...IST, day: '2-digit', month: '2-digit', year: 'numeric' });
  const saat = simdi.toLocaleTimeString('tr-TR', { ...IST, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return <div className="kur-tarih bugun-kutu" aria-label={`Bugün ${gun} ${tarih} saat ${saat}`}><span className="kt-tarih">{tarih}</span><span className="kt-gun">{gun}</span><span className="kt-saat">{saat}</span></div>;
}

/** CEO 11.12.2026: bildirim türü başlıktan; simge ve renk türe göre. */
const bildirimTuru = (b: string) => (/^Süre Aşıldı|Gecik|Aşım|Aşıldı|Süresi Azaldı|Süresi Yaklaşıyor/u.test(b) ? 'sure' : /Onay/u.test(b) ? 'onay' : /Atandınız|Görev/u.test(b) ? 'gorev' : 'genel');
const BILDIRIM_SIMGE: Record<string, string> = { sure: 'M12 8v5l3 2M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9 2h6', onay: 'M5 12l4 4 10-10', gorev: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h5', genel: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4' };
/** KRT-2: fiyat teklifine bağlı bildirim (kart türü veya başlıktaki teklif numarası). */
const teklifBildirimi = (b: Bildirim) => b.kart_turu === 'Fiyat Teklifi' || /Fiyat Teklifi|-(FT|TK)\d{2}\b/.test(b.baslik);
export function Bildirimler({ yenile }: { yenile: () => void }) {
  const [l, setL] = useState<Bildirim[] | null>(null);
  const [hata, setHata] = useState(''); const [suz, setSuz] = useState<'tum' | 'yeni' | 'sure' | 'onay'>('tum'); const [sira, setSira] = useState<'yeni' | 'eski' | 'okunmamis' | 'tur'>('yeni');
  useEffect(() => { istek<Bildirim[]>('/bildirimler').then(setL).catch((e) => setHata(e.message)); }, []);
  const hepsi = () => istek('/bildirimler/okundu', {}).then(() => { yenile(); return istek<Bildirim[]>('/bildirimler'); }).then(setL).catch((e) => setHata(e.message));
  // EKSD-1 (CEO 22.12.2026): işi biten bildirim (sunucuda tamamlandi) okunmamış sayılmaz; "Yeni" yerine "Tamamlandı" rozetini taşır.
  const yeni = (b: Bildirim) => !b.okunma_zamani && !b.tamamlandi;
  // K35 (CEO 02.01.2027): işlem bekleyen ve yeni görülen bildirimler üstte; okunmuş bilgi ve biten işler "Geçmiş" altında kalır (silinmez).
  const gecmisMi = (b: Bildirim) => Boolean(b.tamamlandi || (b.okunma_zamani && !b.islem));
  const okunmamis = l?.filter(yeni).length ?? 0;
  const TUR_SIRA: Record<string, number> = { sure: 0, onay: 1, gorev: 2, genel: 3 };
  const gorunen = (l ?? []).filter((b) => suz === 'tum' || (suz === 'yeni' ? yeni(b) : bildirimTuru(b.baslik) === suz)).sort((x, z) => { // CEO 11.12.2026: sıralama seçeneği
    const zaman = +new Date(z.zaman) - +new Date(x.zaman);
    if (sira === 'eski') return -zaman;
    if (sira === 'okunmamis') return (yeni(x) ? 0 : 1) - (yeni(z) ? 0 : 1) || zaman;
    if (sira === 'tur') return (TUR_SIRA[bildirimTuru(x.baslik)] ?? 9) - (TUR_SIRA[bildirimTuru(z.baslik)] ?? 9) || zaman;
    return zaman; });
  const gecmis = gorunen.filter(gecmisMi);
  const { parca, gezgin } = useSayfa(gorunen.filter((b) => !gecmisMi(b)), 25);
  const kartCiz = (b: Bildirim) => { const t = bildirimTuru(b.baslik); const oz = b.ozet ? ozetBaglanti(ozetAdli(b.ozet) /* KOD-Ö1 */) : null; return (
        <div key={b.kimlik} className={`bd-kart bd-${t}${yeni(b) ? '' : ' okundu'}`}>
          <span className="bd-simge" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={BILDIRIM_SIMGE[t]} /></svg></span>
          <div className="bd-govde">
            <div className="bd-ust"><b>{kartBaslik(b.baslik)}</b>{b.tamamlandi ? <span className="rozet yesil">Tamamlandı</span> : !b.okunma_zamani && <span className="bd-yeni">Yeni</span>}</div>
            <div className="bd-zaman">{sonYazi(b.zaman)}</div>
            {oz?.metin && <div className="bd-ozet"><ParcaliSatir metin={ilkHarf(oz.metin)} /></div>}{/* CEO 14.12.2026: çok cümleli açıklama satır satır */}
            <div className="bd-alt"><span className="bd-baglar">
              {/* KRT-2 (CEO 24.12.2026): Onaya Git / İşe Git yalnız kart hâlâ kişide bekliyorsa; değilse yalnız Dosyayı Aç (fiyat teklifinde Teklif bölümüne), dosyayı görme yetkisi yoksa o da yok. */}
              {b.is_ref && !b.tamamlandi && b.kart_bende && <button type="button" className="btn2 kucuk btn-olumlu" onClick={() => kartaGit(b.is_ref!)}>{t === 'onay' ? 'Onaya Git' : 'İşe Git'}</button>}
              {b.onay_ref && !b.tamamlandi && !b.is_ref && <button type="button" className="btn2 kucuk btn-olumlu" onClick={() => disAc({ onay: b.onay_ref! })}>İncele ve Onayla</button>}{/* U4-Y08 (K40): onay kartında onay ekranına götüren düğme (Sıradaki İşiniz ile aynı ad) */}
              {oz?.bag && !b.tamamlandi && <a className="btn2 kucuk birincil" href={oz.bag} target="_blank" rel="noopener noreferrer">Bağlantıyı Aç</a>}
              {b.dosya_no && b.dosya_erisimi !== false && <button type="button" className="btn2 kucuk" onClick={() => (b.is_ref && !b.kart_bende && teklifBildirimi(b) ? konumaGit('dosya', 'Fiyat Teklifleri', b.dosya_no) : window.dispatchEvent(new CustomEvent('dosya-git', { detail: b.dosya_no })))}>Dosyayı Aç · {dosyaEt(b.dosya_no, b.yat_adi)}</button>}</span>
              <button type="button" className="bd-gizle" onClick={() => void istek(`/bildirim/${b.kimlik}/gizle`, {}).then(() => { yenile(); return istek<Bildirim[]>('/bildirimler'); }).then(setL).catch((e) => setHata(e.message))}>Gizle</button></div>
          </div>
        </div>); };
  const sayi = (k: typeof suz) => (l ?? []).filter((b) => k === 'tum' || (k === 'yeni' ? yeni(b) : bildirimTuru(b.baslik) === k)).length;
  return (
    <>
      <div className="bd-baslik"><h1>Bildirimler</h1>{okunmamis > 0 && <span className="rozet sari">{okunmamis} Okunmamış</span>}
        {okunmamis > 0 && <button className="btn2 kucuk birincil" onClick={() => void hepsi()}>Tümünü Okundu İşaretle</button>}</div>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {l?.length === 0 && <Bos m="Bildirim bulunmamaktadır." adim="Size bildirim gönderildiğinde burada görünür." sayfa="profil" etiket="Bildirim Tercihlerini Ayarla" />}
      {!!l?.length && <div className="bd-arac"><div className="bd-suzgec" role="tablist">{([['tum', 'Tümü'], ['yeni', 'Okunmamış'], ['sure', 'Süre Aşımı'], ['onay', 'Onay']] as const).map(([k, et]) => <button type="button" role="tab" key={k} aria-selected={suz === k} className={suz === k ? 'cs-oge secili' : 'cs-oge'} onClick={() => setSuz(k)}>{et} <b>{sayi(k)}</b></button>)}</div>
        <label className="bd-sira"><span>Sırala</span><select value={sira} onChange={(e) => setSira(e.target.value as typeof sira)}><option value="yeni">En Yeni</option><option value="eski">En Eski</option><option value="okunmamis">Önce Okunmamış</option><option value="tur">Türe Göre</option></select></label></div>}
      <div className="bd-liste">{parca.map(kartCiz)}</div>{gezgin}
      {gecmis.length > 0 && <details className="bd-gecmis"><summary>Geçmiş ({gecmis.length})</summary><div className="bd-liste">{gecmis.slice(0, 100).map(kartCiz)}</div></details>}{/* K35 */}
    </>
  );
}

/**
 * CEO 14.12.2026: okunmamış zorunlu ders ve kendi rol oryantasyonu Bugün sayfasının en üstünde. Dersler sonradan yayımlanınca mevcut hesabı
 * kilitlemez (YG-1396); bu bölüm okunana kadar görünür kalır. "Derse Git" Eğitim ve Akademi sayfasında dersi açar.
 */
type Ders = { kimlik: string; ad: string; tur: string; surum: number; degisiklik_notu: string | null; beyan: boolean; /** DRS-1 */ onceki_beyan?: boolean };
/** GMYB-T10 (CEO 21.12.2026): aynı türden rol dersleri tek satırda toplanır ("Rol Oryantasyonu · n Ders"); satır açılınca dersler görünür. Zorunlu dersler ayrı satırdadır. */
const DERS_GRUBU: Record<string, string> = { Oryantasyon: 'Rol Oryantasyonu', 'Rol Müfredatı': 'Rol Müfredatı' };
function OkunacakEgitimler({ varsa, ac = false }: { varsa?: (n: number) => void; ac?: boolean }) {
  const [l, setL] = useState<Ders[] | null>(null); const [grup, setGrup] = useState<Record<string, boolean>>({});
  useBildir(l?.length ?? 0, varsa);
  useEffect(() => { void istek<{ dersler: NonNullable<typeof l> }>('/akademi').then((v) => setL(v.dersler.filter((d) => !d.beyan && ['Zorunlu', 'Oryantasyon', 'Rol Müfredatı'].includes(d.tur)))).catch(() => setL(null)); }, []);
  if (!l || l.length === 0) return null;
  const git = (id: string) => {
    window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'egitim' }));
    let n = 0; const t = window.setInterval(() => { const el = document.getElementById(`ders-${id}`) as HTMLDetailsElement | null; if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); window.clearInterval(t); } else if (++n > 40) window.clearInterval(t); }, 150);
  };
  const zorunlu = l.filter((d) => d.tur === 'Zorunlu').length;
  const satir = (d: Ders) => <tr key={d.kimlik}><td data-ad="Ders"><b>{d.ad}</b>{d.degisiklik_notu && d.onceki_beyan /* DRS-1: dersi hiç okumamış kişiye "yeniden okuyunuz" yazılmaz */ && <div className="not ders-notu">{/* CEO 24.12.2026: etiket ve açıklama farklı renk ve yazımda */}<span className="dn-et">Güncelleme Notu</span> {d.degisiklik_notu}</div>}</td>
    <td data-ad="Tür" className="sut-dar"><em className={`rozet ${d.tur === 'Zorunlu' ? 'kirmizi' : 'mavi'}`}>{d.tur}</em></td><td data-ad="Sürüm" className="sut-dar">{d.surum}</td>
    <td className="sut-dar"><button type="button" className="btn2 kucuk git" onClick={() => git(d.kimlik)}>Derse Git</button></td></tr>;
  const gruplar = Object.keys(DERS_GRUBU).map((t) => [t, l.filter((d) => d.tur === t)] as const).filter(([, x]) => x.length > 0);
  type Oge = { d: Ders } | { t: string; x: readonly Ders[] };
  const ogeler: Oge[] = [...l.filter((d) => !DERS_GRUBU[d.tur]).map((d): Oge => ({ d })), ...gruplar.flatMap(([t, x]): Oge[] => (x.length > 1 ? [{ t, x }] : x.map((d) => ({ d }))))];
  const grupSatiri = (o: { t: string; x: readonly Ders[] }) => <Fragment key={`g-${o.t}`}>
    <tr className="ders-grup"><td colSpan={4}><button type="button" className="btn2 kucuk birincil" aria-expanded={Boolean(grup[o.t])} onClick={() => setGrup({ ...grup, [o.t]: !grup[o.t] })}>{`${DERS_GRUBU[o.t]} · ${o.x.length} Ders`}</button></td></tr>
    {grup[o.t] && o.x.map(satir)}</Fragment>;
  const ogeCiz = (o: Oge) => ('d' in o ? satir(o.d) : grupSatiri(o));
  // GMYB-T16 (CEO 21.12.2026): kutu kapalı başlar; başlıkta ders sayısı ve kırmızı zorunlu sayısı; Sıradaki Adımınız eğitimi gösterince açılır (ac).
  return <KapaliBolum b="Okumanız Gereken Eğitimler" id="bugun-egitim" ac={ac} uyari sayi={`${l.length} Ders`} ek={zorunlu > 0 && <em className="rozet kirmizi">{zorunlu} Zorunlu</em>}>
    <div className="ozet kart-sol acil-kart">
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Ders</th><th className="sut-dar">Tür</th><th className="sut-dar">Sürüm</th><th className="sut-dar" /></tr></thead>
        <tbody><IlkOn l={ogeler} sutun={4} ciz={ogeCiz} /></tbody></STablo></div></div></KapaliBolum>;
}

const konuAdi = (s: string) => s.replace(/^[A-ZÇĞİÖŞÜ]{1,3}\d{1,3}\s*·\s*/u, ''); // EKSD-34: "B4 · 2027 Bütçe: …" → "2027 Bütçe: …"
/** CEO 18.12.2026: CEO'nun toplantıları, kapanış bekleyen başkanlıkları ve onay dışı işleri; CEO Asistanı takip eder ve hatırlatır (salt okunur). */
function CeoAjandasi({ gizle }: { gizle?: Set<string> }) {
  const [v, setV] = useState<{ toplantilar: { kimlik: string; konu: string; baslangic: string }[]; baskanlik: { kimlik: string; konu: string; baslangic: string; tutanak_var: boolean }[]; isler: Kart[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/bugun/ceo-ajandasi').then(setV).catch(() => {}); }, []);
  const isler = (v?.isler ?? []).filter((k) => !gizle?.has(k.kimlik)); // EKS-2b: Bugün kutularında gösterilen kart burada tekrarlanmaz
  if (!v || isler.length + v.toplantilar.length + v.baskanlik.length === 0) return null; // EKS-2: boş kutu görünmez
  return <><Bolum b="CEO Ajandası" />
    <KartGruplari l={isler} ciz={(k) => <div key={k.kimlik} className="ozet kart-sol ajanda-satir"><KartUst k={k} /></div>} />
    {/* EKSD-34 (CEO 22.12.2026): toplantı adında iç kod (B1 · ) gösterilmez; telefonda tarih rozeti başlığın altına iner */}
    {v.baskanlik.map((t) => <div key={t.kimlik} className="ozet kart-sol ajanda-satir"><div className="ust2"><b>{noBolme(konuAdi(t.konu))}</b><Rozet s="sari" c={t.tutanak_var ? 'Kapanış Bekliyor' : 'Tutanak Bekliyor'} /></div><DurumSatiri tur="bilgi" bas={"CEO'nun başkanlığındaki toplantı; tutanak ve kapanış bekleniyor"} /></div>)}
    {v.toplantilar.map((t) => <div key={t.kimlik} className="ozet kart-sol ajanda-satir"><div className="ust2"><b>{noBolme(konuAdi(t.konu))}</b><SonTarih zaman={t.baslangic} etiket="" kucuk /></div></div>)}
  </>;
}

import { useEffect, useState, type ReactNode } from 'react';
import { DurumSatiri } from './DurumSatiri';
import { EksikSatiri } from './Eksik';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { YAZISMA_DOSYA } from './Iletisim';
import { TaslakNotu, taslakTemizle, taslakVar, useTaslakDurum } from './taslak'; // DMO-6
import { eur, miktar as miktarYaz, sayiOku, tarih, tarihSaat } from './bicim';
import { Bos } from './Bos';
import { SoruIpucu } from './BolumAciklama';
import { OrtakKararYolu, type OrtakDurum } from './OrtakKarar';
import { OnayKarti, type Kart } from './Bugun';
import { Blok } from './SiradakiAdim';
import { IslemAramaKutusu } from './IslemAramaKutusu';
import { FotografListesi } from './FotografListesi';
import { STablo, durumRenk } from './SiraliTablo';
import { kayitAdi, ozetAdli } from './Yazim';

/**
 * F2a (CEO 25.12.2026): keşif paketi. Firma keşif iş emrinin Rapor adımında Teknik Servis Raporunu ve Fiyat Teklifini tek ekranda birlikte gönderir;
 * LGM'de dosyanın Teknik Müdürü paketi kontrol eder, kabul ölçütlerini ve kalite kabul sınıfını yazar ve onaylar; Operasyon Müdürü yalnız görür (SDL-K11).
 * Firma kartela kaleminin yalnız maliyet bandını görür; LGM satış fiyatı ve katsayı firma ekranına hiç gelmez. Ekran sadeliği hayati kuraldır: tek yönlendirme cümlesi,
 * eksik varken pasif düğme ve neyin eksik olduğu yazılı.
 */
type Yap = (f: () => Promise<any>, t?: string) => Promise<any>;
/** FKL-K5 (CEO 28.12.2026): firma yalnız işlem adını, birimini ve fiyat aralığını görür; kod yalnız seçimin kimliğidir, ekranda gösterilmez; branş firmaya gelmez. */
type KartelaSonuc = { kod: string; islem: string; birim: string; bandAlt: number | null; bandUst: number | null };
/** KTR-1 (CEO 01.01.2027, karar 54): teklif kalem türleri; her ekranda bu adla ve bu sırayla görünür. */
/** K35: İstanbul saatine göre bugünün tarihi (YYYY-AA-GG). */
/** K35 (U1-037): sunucunun kalemlerden kendiliğinden yazdığı "Kalem: miktar birim" listesi mi? */
const otoOneri = (s: string | null | undefined) => Boolean(s && s.split('\n').every((x) => /^.+: [0-9.,]+ \S+/.test(x.trim())));
const bugunTr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });

export const KALEM_TURU = ['Onarım', 'Yenileme', 'Malzeme', 'İşçilik', 'Nakliye', 'Masraf'] as const;
export type KalemTuru = (typeof KALEM_TURU)[number];
/** KTR-1: kartela işi seçilince tür kendiliğinden gelir (saatlik iş İşçilik, diğerleri Onarım); firma değiştirebilir. */
const kartelaTuru = (birim: string): KalemTuru => (birim === 'saat' ? 'İşçilik' : 'Onarım');
/** KTR-1: malzeme, nakliye ve masraf iş (işlem) kalemi değildir; kartela önerisi ve "Kartelada Yok" işareti yalnız iş kalemlerindedir. */
const isKalemi = (t: KalemTuru | undefined) => !t || t === 'Onarım' || t === 'Yenileme' || t === 'İşçilik';
type Kalem = { kartela: string | null; aciklama: string; birim: string; miktar: string; fiyat: string; bandAlt: number | null; bandUst: number | null; /** KTR-1 */ tur?: KalemTuru };
type FirmaPaket = {
  durum: 'Hazırlanacak' | 'Kontrolde' | 'İade Edildi' | 'Onaylandı' | 'Yerine Geçti' | 'Eski Akış'; surum?: number; iadeGerekcesi?: string | null; sonZaman?: string; birimler?: string[]; resmiSor?: boolean;
  rapor?: { rapor_no: string; tarih: string; bulgular: string; onerilen_islemler: string; sure: number; firma_degerlendirmesi: string; resmi_onay_gerekir: boolean | null; fotograflar: string[] };
  kalemler?: { kartela: string | null; aciklama: string; miktar: number; birim: string; fiyat: number | null; tutar: number | null; bandAlt: number | null; bandUst: number | null; /** KTR-1 */ tur?: KalemTuru }[]; toplam?: number;
  /** TRF-1 */ raporKalemleri?: { kartela: string | null; aciklama: string; miktar: number; birim: string }[];
};
/** TRF-1: iki listede aynı kalemi tanıma (kartela kodu, yoksa açıklama ve birim). */
const anahtar = (k: { kartela: string | null; aciklama: string; birim: string }) => (k.kartela ? `k:${k.kartela}` : `a:${k.aciklama.trim().toLocaleLowerCase('tr')}|${k.birim}`);

const sayiYaz = (x: number) => String(x).replace('.', ',');
/** U2-001 (K37): kartela işlem kalemlerinin kod başına toplam miktarı (malzeme, nakliye ve masraf hariç). */
const kMiktar = (l: Kalem[]) => l.reduce((m, k) => (k.kartela && isKalemi(k.tur) ? m.set(k.kartela, Math.round(((m.get(k.kartela) ?? 0) + (sayiOku(k.miktar, false) || 0)) * 1000) / 1000) : m), new Map<string, number>());
/** FKL-K4 (CEO 28.12.2026): uyarı yalnız birim fiyat fiyat aralığının üst sınırını aştığında çıkar; alt sınırın altında uyarı yoktur. Gönderimi engellemez. */
export const ustSiniriAsar = (fiyat: number, bandUst: number | null) => bandUst !== null && Number.isFinite(fiyat) && fiyat > 0 && fiyat > bandUst;
/** U1-035 (K33): birim fiyat üst sınırı (sunucu teklif_kesif.ts BIRIM_FIYAT_UST ile aynı) ve bandın 3 katını aşan fiyatta daha belirgin, nazik uyarı (gönderimi engellemez). */
export const BIRIM_FIYAT_UST = 1_000_000;
export const bantKati = (fiyat: number, bandUst: number | null) => (bandUst && bandUst > 0 && Number.isFinite(fiyat) ? fiyat / bandUst : 0);
export function FiyatUyarisi({ fiyat, bandUst }: { fiyat: number; bandUst: number | null }) {
  if (Number.isFinite(fiyat) && fiyat > BIRIM_FIYAT_UST) return <div className="uyari" role="note">Birim fiyat en çok 1.000.000,00 EUR olabilir. Lütfen tutarı kontrol ediniz.</div>;
  const kat = bantKati(fiyat, bandUst);
  if (kat >= 3) return <div className="uyari" role="note">Birim fiyatınız fiyat aralığının üst sınırının yaklaşık {Math.floor(kat)} katı. Lütfen tutarı kontrol ediniz; doğruysa bu fiyatla gönderebilirsiniz.</div>;
  if (ustSiniriAsar(fiyat, bandUst)) return <div className="uyari" role="note">Birim fiyatınız fiyat aralığının üst sınırını aşıyor; doğruysa bu fiyatla gönderebilirsiniz.</div>;
  return null;
}
/** DMO-3: kalem satırında eksik alanlar (Diğer kalemde açıklama en az 3 harf ve birim; her kalemde miktar ve birim fiyat). */
/** U4-Y13 (K40): yazılmış ama sıfır ya da eksi miktarın nedeni alanın yanında yazar (çözüm ortağına saygılı ve net). */
const negatif = (m: string) => m.trim() !== '' && !(sayiOku(m, false) > 0);
const MIKTAR_NOTU = 'Miktar sıfırdan büyük olmalıdır; lütfen düzeltiniz.';
const kalemEksik = (k: Kalem) => ({ aciklama: !k.kartela && k.aciklama.trim().length < 3, birim: !k.kartela && !k.birim, miktar: !(sayiOku(k.miktar, false) > 0), fiyat: !(sayiOku(k.fiyat) > 0) || sayiOku(k.fiyat) > BIRIM_FIYAT_UST });
const tutarHesap = (k: Kalem) => { const m = sayiOku(k.miktar, false), f = sayiOku(k.fiyat); return Number.isFinite(m) && Number.isFinite(f) && m > 0 && f > 0 ? Math.round(m * f * 100) / 100 : null; };

/** KTR-1: Genel Toplamın kalem türüne göre ara toplamları (yalnız tutarı olan türler, karar 54 sırasıyla) tek küçük satırda. */
export function TurOzeti({ k }: { k: { tur: string; tutar: number }[] }) {
  const l = KALEM_TURU.map((t) => [t, Math.round(k.filter((x) => x.tur === t).reduce((a, x) => a + x.tutar, 0) * 100) / 100] as const).filter(([, v]) => v > 0);
  if (l.length < 2) return null;
  return <Aciklama>{`Ara Toplamlar: ${l.map(([t, v]) => `${t} ${eur(v)}`).join(' · ')}`}</Aciklama>;
}

// ISA-1 (CEO 29.12.2026): firma kartela araması ortak IslemAramaKutusu ile yapılır (kelime kelime, sırası önemsiz; fiyat aralığı; kod ve branş yok).

/**
 * DMO-3: Diğer (Kartelada Yok) satırına yazılan iş kartelada aynı adla bulunuyorsa satırın altında öneri çıkar; Kartelaya Geç satırı o kartela kalemine çevirir
 * (fiyat aralığıyla). Arama firma kartela ucundandır; kod ve branş gösterilmez (FKL-K5).
 */
function KartelaBenzeri({ isEmri, metin, gec }: { isEmri: string; metin: string; gec: (k: KartelaSonuc) => void }) {
  const [k, setK] = useState<KartelaSonuc | null>(null);
  useEffect(() => { const q = metin.trim(); if (q.length < 3) { setK(null); return; } const t = setTimeout(() => { void istek<KartelaSonuc[]>(`/firma-portal/is-emri/${isEmri}/kartela?q=${encodeURIComponent(q)}`).then((l) => setK(l[0] ?? null)).catch(() => setK(null)); }, 400); return () => clearTimeout(t); }, [metin, isEmri]);
  if (!k) return null;
  return <div className="not" role="note">Bu iş kartelada olabilir: <b>{k.islem}</b>{k.bandAlt !== null && k.bandUst !== null ? ` (Fiyat aralığı: ${eur(k.bandAlt)} – ${eur(k.bandUst)} / ${k.birim})` : ''} <button type="button" className="btn2 kucuk birincil" onClick={() => gec(k)}>Kartelaya Geç</button></div>;
}

/**
 * Firma ekranı (DMO-12 A, CEO 29.12.2026): iki adım. 1) Teknik Rapor: bulgular, değerlendirme, süre, fotoğraf ve işlem kalemleri (miktar; fiyat yok). 2) Fiyat Teklifi: Teknik Rapordaki
 * kalemler gelir, firma yalnız birim fiyat yazar (fiyat aralığı ve üst sınır uyarısı burada). Tek düğmeyle ikisi birlikte gönderilir; keşif iş emri Teknik Müdürün paket onayıyla tamamlanır (KOD-2, SDL-K11).
 * eski: paketten önce eski düzenle gönderilmiş raporda gösterilecek eski ekran. adimBildir: iş emri adım listesine hangi adımda olunduğunu bildirir.
 */
export function KesifPaketiFirma({ isEmri, yap, eski, dosya, adimBildir, kesifsiz = false }: { isEmri: string; yap: Yap; eski: ReactNode; /** OND-10 B */ dosya?: string; /** U5 (K40): keşifsiz izinli iş emri */ kesifsiz?: boolean; adimBildir?: (a: 'rapor' | 'fiyat' | 'gonderildi' | 'eski') => void }) {
  const TK = `kesif:${isEmri}`;
  const [adim, setAdim] = useTaslakDurum<'rapor' | 'fiyat'>(TK, 'adim', 'rapor');
  const [v, setV] = useState<FirmaPaket | null>(null);
  const [f, setF] = useTaslakDurum(TK, 'f', { tarih: '', bulgular: '', sure: '', degerlendirme: '', oneriler: '', resmi: '' });
  const [araMetin, setAraMetin] = useState(''); const [araMetin2, setAraMetin2] = useState(''); // ISA-1 (kancalar erken dönüşten önce)
  // TRF-1 (CEO 29.12.2026): Teknik Rapor kalemleri (kalemler) ve Fiyat Teklifi kalemleri (fiyatKalemleri) bağımsızdır. İlk geçişte rapor kalemleri teklife öneri olarak kopyalanır.
  const [kalemler, setKalemler] = useTaslakDurum<Kalem[]>(TK, 'kalemler', []); const [foto, setFoto] = useTaslakDurum<string[]>(TK, 'foto', []);
  const [fiyatKalemleri, setFiyatKalemleri] = useTaslakDurum<Kalem[]>(TK, 'fiyatKalemleri', []); const [ftKuruldu, setFtKuruldu] = useTaslakDurum(TK, 'ftKuruldu', false); const [ftKaynak, setFtKaynak] = useTaslakDurum<string[]>(TK, 'ftKaynak', []);
  /** U2-001 (K37): teklif kurulduğunda (ya da iade edilen paket yüklendiğinde) Teknik Rapordaki kartela kalemlerinin miktarı; rapordaki miktar sonradan değişirse teklife taşınır. */
  const [ftMiktar, setFtMiktar] = useTaslakDurum<Record<string, number>>(TK, 'ftMiktar', {});
  const yukle = () => istek<FirmaPaket>(`/firma-portal/is-emri/${isEmri}/kesif-paketi`).then((r) => {
    setV(r);
    // İade edilen paket aynı ekranda düzeltilir: önceki rapor, rapor kalemleri ve teklif kalemleri forma gelir.
    if (r.durum === 'İade Edildi' && r.rapor && !taslakVar(TK)) { // DMO-6: geri gelen taslak sunucu değerinin üstüne yazılmaz
      setF({ tarih: r.rapor.tarih, bulgular: r.rapor.bulgular, sure: String(r.rapor.sure), degerlendirme: r.rapor.firma_degerlendirmesi, oneriler: otoOneri(r.rapor.onerilen_islemler) ? '' : r.rapor.onerilen_islemler, /* K35 (U1-037): program kalem listesini yazdıysa alan boş gelir */ resmi: r.rapor.resmi_onay_gerekir === null ? '' : r.rapor.resmi_onay_gerekir ? 'Evet' : 'Hayır' });
      setFoto(r.rapor.fotograflar ?? []);
      const ft = (r.kalemler ?? []).map((k) => ({ kartela: k.kartela, aciklama: k.aciklama, birim: k.birim, miktar: sayiYaz(k.miktar), fiyat: k.fiyat === null ? '' : sayiYaz(k.fiyat), bandAlt: k.bandAlt, bandUst: k.bandUst, tur: k.tur ?? 'Onarım' }));
      const tr = r.raporKalemleri?.length ? r.raporKalemleri.map((k) => ({ kartela: k.kartela, aciklama: k.aciklama, birim: k.birim, miktar: sayiYaz(k.miktar), fiyat: '', bandAlt: ft.find((x) => x.kartela && x.kartela === k.kartela)?.bandAlt ?? null, bandUst: ft.find((x) => x.kartela && x.kartela === k.kartela)?.bandUst ?? null })) : ft.filter((k) => isKalemi(k.tur)).map((k) => ({ ...k, fiyat: '' }));
      setKalemler(tr); setFiyatKalemleri(ft); setFtKuruldu(true); setFtKaynak(tr.map(anahtar)); setFtMiktar(Object.fromEntries(kMiktar(tr)));
    }
  });
  useEffect(() => { void yap(yukle); }, [isEmri]);
  const duzenlenir0 = v ? v.durum === 'Hazırlanacak' || v.durum === 'İade Edildi' : true;
  useEffect(() => { adimBildir?.(v?.durum === 'Eski Akış' ? 'eski' : !duzenlenir0 ? 'gonderildi' : adim); }, [duzenlenir0, adim, v?.durum]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return null;
  if (v.durum === 'Eski Akış') return <>{eski}</>;
  const duzenlenir = duzenlenir0;
  if (!duzenlenir) return <Blok baslik="Teknik Rapor ve Fiyat Teklifi">
    <div className={v.durum === 'Onaylandı' ? 'not' : 'uyari'} role="status">{v.durum === 'Onaylandı' ? `Teknik Raporunuz ve Fiyat Teklifiniz (Rev.${v.surum}) LGM tarafından kabul edildi.` : `Teknik Raporunuz ve Fiyat Teklifiniz (Rev.${v.surum}) LGM kontrolündedir; LGM onayladığında keşif iş emri kendiliğinden tamamlanır.`}{v.durum !== 'Onaylandı' && <div>Bir yanlışınız varsa Dosya Sorumlusuna yazınız; gerekirse paket düzeltme için size iade edilir. {dosya && <button type="button" className="btn2 kucuk birincil cerceve" onClick={() => { try { sessionStorage.setItem(YAZISMA_DOSYA, dosya); } catch { /* depo kapalı */ } window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'mesaj' })); }}>Dosya Sorumlusuna Yaz</button>}</div>}{/* OND-10 B (CEO 29.12.2026): geri çekme yok, iade LGM'de */}</div>
    {v.rapor && <Aciklama>{`Rapor No: ${ay(v.rapor.rapor_no)} · İnceleme Tarihi: ${ay(tarih(v.rapor.tarih))} · Tahmini Süre: ${ay(v.rapor.sure)} İş Günü`}</Aciklama>}
    {(v.raporKalemleri ?? []).length > 0 && <><div className="alan-baslik">Teknik Rapor Kalemleri</div><div className="tablo"><STablo className="kartli"><thead><tr><th>Kalem</th><th className="sayi">Miktar</th><th className="sut-dar">Birim</th></tr></thead>
      <tbody>{(v.raporKalemleri ?? []).map((k, n) => <tr key={n}><td data-ad="Kalem"><b>{k.aciklama}</b>{!k.kartela && <div><em className="rozet turuncu">Kartelada Yok</em></div>}</td><td data-ad="Miktar" className="sayi">{miktarYaz(k.miktar)}</td><td data-ad="Birim" className="sut-dar">{k.birim}</td></tr>)}</tbody></STablo></div></>}
    <div className="alan-baslik">Fiyat Teklifi Kalemleri</div>
    <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Kalem</th><th className="sut-dar">Kalem Türü</th><th className="sayi">Miktar</th><th className="sut-dar">Birim</th><th className="tutar">Birim Fiyat (EUR)</th><th className="tutar">Tutar</th></tr></thead>
      <tbody>{(v.kalemler ?? []).map((k, n) => <tr key={n}><td data-ad="Kalem"><b>{k.aciklama}</b>{!k.kartela && isKalemi(k.tur) && <div><em className="rozet turuncu">Kartelada Yok</em></div>}</td><td data-ad="Kalem Türü" className="sut-dar">{k.tur ?? 'Onarım'}</td><td data-ad="Miktar" className="sayi">{miktarYaz(k.miktar)}</td><td data-ad="Birim" className="sut-dar">{k.birim}</td><td data-ad="Birim Fiyat (EUR)" className="tutar">{eur(k.fiyat)}</td><td data-ad="Tutar" className="tutar">{eur(k.tutar)}</td></tr>)}
        <tr><td data-ad="Kalem"><b>Genel Toplam</b></td><td /><td /><td /><td /><td data-ad="Tutar" className="tutar"><b>{eur(v.toplam ?? 0)}</b></td></tr></tbody></STablo></div>
    <TurOzeti k={(v.kalemler ?? []).map((k) => ({ tur: k.tur ?? 'Onarım', tutar: k.tutar ?? 0 }))} />
  </Blok>;

  // Teknik Rapor kalemleri (fiyatsız)
  const kartelaEkle = (x: KartelaSonuc) => setKalemler([...kalemler, { kartela: x.kod, aciklama: x.islem, birim: x.birim, miktar: '', fiyat: '', bandAlt: x.bandAlt, bandUst: x.bandUst }]);
  const digerEkle = () => { setKalemler([...kalemler, { kartela: null, aciklama: araMetin.trim(), birim: '', miktar: '', fiyat: '', bandAlt: null, bandUst: null }]); setAraMetin(''); };
  const degis = (n: number, a: Partial<Kalem>) => setKalemler(kalemler.map((k, i) => (i === n ? { ...k, ...a } : k)));
  const kartelayaGec = (n: number, x: KartelaSonuc) => degis(n, { kartela: x.kod, aciklama: x.islem, birim: x.birim, bandAlt: x.bandAlt, bandUst: x.bandUst });
  // Fiyat Teklifi kalemleri (bağımsız; ekle, çıkar, miktar ve birim fiyat)
  const ftEkle = (x: KartelaSonuc) => setFiyatKalemleri([...fiyatKalemleri, { kartela: x.kod, aciklama: x.islem, birim: x.birim, miktar: '', fiyat: '', bandAlt: x.bandAlt, bandUst: x.bandUst, tur: kartelaTuru(x.birim) }]);
  // KTR-1: Kalem Ekle kartela dışı satır açar (malzeme, nakliye, masraf veya kartelada olmayan iş); tür satırda seçilir.
  const ftDigerEkle = () => { setFiyatKalemleri([...fiyatKalemleri, { kartela: null, aciklama: araMetin2.trim(), birim: '', miktar: '', fiyat: '', bandAlt: null, bandUst: null, tur: 'Malzeme' }]); setAraMetin2(''); };
  const ftDegis = (n: number, a: Partial<Kalem>) => setFiyatKalemleri(fiyatKalemleri.map((k, i) => (i === n ? { ...k, ...a } : k)));
  const ftKartelayaGec = (n: number, x: KartelaSonuc) => ftDegis(n, { kartela: x.kod, aciklama: x.islem, birim: x.birim, bandAlt: x.bandAlt, bandUst: x.bandUst, tur: kartelaTuru(x.birim) });
  // U2-001 (K37): Teknik Rapordaki miktarı değişen kartela kalemi, teklifte tek satırsa ve teklif miktarı raporun önceki miktarıyla aynıysa yeni miktarla teklife taşınır.
  // TRF-1 gereği iki liste bağımsız kalır: firmanın teklifte bilerek farklı yazdığı miktar değiştirilmez, yalnız aşağıdaki notla gösterilir.
  const miktarlariTasi = (ft: Kalem[]) => { const rm = kMiktar(kalemler); return ft.map((k) => {
    if (!k.kartela || !isKalemi(k.tur) || !rm.has(k.kartela) || ft.filter((x) => x.kartela === k.kartela && isKalemi(x.tur)).length !== 1) return k;
    const once = ftMiktar[k.kartela]; const yeni = rm.get(k.kartela)!;
    return once !== undefined && once !== yeni && sayiOku(k.miktar, false) === once ? { ...k, miktar: sayiYaz(yeni) } : k; }); };
  const fiyataGec = () => { if (!ftKuruldu) { setFiyatKalemleri(kalemler.map((k) => ({ ...k, tur: k.kartela ? kartelaTuru(k.birim) : 'Onarım' }))); setFtKuruldu(true); setFtKaynak(kalemler.map(anahtar)); } else setFiyatKalemleri(miktarlariTasi(fiyatKalemleri)); setFtMiktar(Object.fromEntries(kMiktar(kalemler))); setAdim('fiyat'); };
  // U2-001: rapor ve teklif miktarı farklı kalan kartela kalemleri (bilgi; gönderimi durdurmaz, tek tıkla rapordaki miktar alınır).
  const rmSimdi = kMiktar(kalemler), fmSimdi = kMiktar(fiyatKalemleri);
  const farkliMiktar = ftKuruldu ? [...fmSimdi.keys()].filter((kod) => rmSimdi.has(kod) && rmSimdi.get(kod) !== fmSimdi.get(kod)) : [];
  const miktarlariRapordanAl = () => setFiyatKalemleri(fiyatKalemleri.map((k) => (k.kartela && farkliMiktar.includes(k.kartela) && isKalemi(k.tur) && fiyatKalemleri.filter((x) => x.kartela === k.kartela && isKalemi(x.tur)).length === 1 ? { ...k, miktar: sayiYaz(rmSimdi.get(k.kartela)!) } : k)));
  // Rapor sonradan değiştiyse teklifte olmayan yeni rapor kalemleri (teklifin üstüne yazılmaz; tek tıkla eklenir).
  const eksikRapor = ftKuruldu ? kalemler.filter((k) => !ftKaynak.includes(anahtar(k)) && !fiyatKalemleri.some((x) => anahtar(x) === anahtar(k))) : [];
  // U1-036 (K33): teklifteki kartela işlem kalemi Teknik Raporda da olmalı; rapordan çıkarılan kalem için gönderim, tek tıkla tekliften çıkarılana kadar bekler.
  const raporda = new Set(kalemler.map(anahtar));
  const rapordanCikan = ftKuruldu ? fiyatKalemleri.filter((k) => k.kartela && isKalemi(k.tur) && !raporda.has(anahtar(k))) : [];
  const cikanlariCikar = () => setFiyatKalemleri(fiyatKalemleri.filter((k) => !rapordanCikan.includes(k)));
  const eksikleriEkle = () => { setFiyatKalemleri([...fiyatKalemleri, ...eksikRapor.map((k) => ({ ...k, fiyat: '', tur: k.kartela ? kartelaTuru(k.birim) : 'Onarım' as KalemTuru }))]); setFtKaynak(kalemler.map(anahtar)); setFtMiktar(Object.fromEntries(kMiktar(kalemler))); };
  const toplam = Math.round(fiyatKalemleri.reduce((a, k) => a + (tutarHesap(k) ?? 0), 0) * 100) / 100;
  // Gönder düğmesi neyin eksik olduğunu yazar.
  // U2-035 (K37): çözüm ortağına emir kipi yerine ad öbeği ve rica başlığı ("… girmenizi rica ederiz").
  const raporEksik = [
    (f.tarih > bugunTr()) && 'inceleme tarihi (bugünden ileri olamaz)', !f.bulgular.trim() && 'bulgular', !(Number.isInteger(sayiOku(f.sure, false)) && sayiOku(f.sure, false) >= 1) && 'tahmini süre (iş günü)', !f.degerlendirme.trim() && 'firma değerlendirmesi',
    v.resmiSor && !f.resmi && 'resmî / klas onayı sorusu', !kalemler.length && 'en az bir işlem kalemi',
    // DMO-3: kalem eksikleri satır numarasıyla ve tek tek yazılır (API ile aynı dil).
    ...kalemler.flatMap((k, n) => [!k.kartela && kalemEksik(k).aciklama && `${n + 1}. kalemin açıklaması (en az 3 harf)`, !k.kartela && kalemEksik(k).birim && `${n + 1}. kalemin birimi`,
      kalemEksik(k).miktar && `${n + 1}. kalemin miktarı${negatif(k.miktar) ? ' (sıfırdan büyük olmalıdır)' : ''}`]),
  ].filter(Boolean) as string[];
  const fiyatEksik = [!fiyatKalemleri.length && 'Fiyat Teklifinde en az bir kalem', ...rapordanCikan.map((k) => `"${k.aciklama}" kalemi (Teknik Raporda yok; tekliften çıkarılması gerekir)`), ...fiyatKalemleri.flatMap((k, n) => [!k.kartela && kalemEksik(k).aciklama && `teklifin ${n + 1}. kaleminin açıklaması`, !k.kartela && kalemEksik(k).birim && `teklifin ${n + 1}. kaleminin birimi`,
    kalemEksik(k).miktar && `teklifin ${n + 1}. kaleminin miktarı${negatif(k.miktar) ? ' (sıfırdan büyük olmalıdır)' : ''}`, kalemEksik(k).fiyat && (sayiOku(k.fiyat) > BIRIM_FIYAT_UST ? `teklifin ${n + 1}. kaleminin birim fiyatı (en çok 1.000.000,00 EUR)` : `teklifin ${n + 1}. kaleminin birim fiyatı (EUR)`)])].filter(Boolean) as string[];
  const eksik = [...raporEksik, ...fiyatEksik];
  const fiyatta = adim === 'fiyat' && raporEksik.length === 0;
  const govde = (k: Kalem, fiyatli: boolean) => ({ ...(k.kartela ? { kartela: k.kartela } : { aciklama: k.aciklama.trim(), birim: k.birim }), miktar: sayiOku(k.miktar, false), ...(fiyatli ? { fiyat: sayiOku(k.fiyat), tur: k.tur ?? 'Onarım' } : {}) });
  const gonder = () => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/kesif-paketi`, {
    tarih: f.tarih || bugunTr(), bulgular: f.bulgular, sure: sayiOku(f.sure, false), degerlendirme: f.degerlendirme, oneriler: f.oneriler.trim() || undefined, resmiOnay: f.resmi ? f.resmi === 'Evet' : undefined, fotograflar: foto,
    raporKalemleri: kalemler.map((k) => govde(k, false)), kalemler: fiyatKalemleri.map((k) => govde(k, true)),
  }).then((x) => { taslakTemizle(TK); return x; }).then(yukle), 'Teknik Raporunuz ve Fiyat Teklifiniz LGM kontrolüne gönderildi; LGM onayladığında keşif iş emri kendiliğinden tamamlanır.');
  const birimSec = (k: Kalem, n: number, d: (n: number, a: Partial<Kalem>) => void, on: string) => <select aria-label={`${on}${n + 1}. Kalem Birimi`} title="Birim Seçiniz" className={`birim-sec${kalemEksik(k).birim ? ' eksik-alan' : ''}`} aria-invalid={kalemEksik(k).birim} value={k.birim} onChange={(e) => d(n, { birim: e.target.value })}><option value="">Birim Seçiniz</option>{(v.birimler ?? []).map((b) => <option key={b}>{b}</option>)}</select>;

  return <Blok baslik="Teknik Rapor ve Fiyat Teklifi">
    <TaslakNotu onek={TK} />{/* DMO-6 */}
    <div className="not">{fiyatta ? 'Rapordaki kalemler öneri olarak geldi. Her satırda Kalem Türünü seçiniz; malzeme, nakliye ve masrafı Kalem Ekle ile ekleyiniz. Rapor ve teklif tek düğmeyle birlikte gönderilir.' : kesifsiz ? 'Bu iş emrinde keşif yapılmaz; hasarla ilgili bildiğiniz bulguları yazınız, yapılacak işleri kartelada arayıp miktarını giriniz; ardından Fiyat Teklifine Geç deyiniz.' /* U5 (K40): keşifsiz iş emrinde keşif dili yok */ : 'Keşif bulgularınızı yazınız, yapılacak işleri kartelada arayıp miktarını giriniz; ardından Fiyat Teklifine Geç deyiniz.'}</div>
    {v.sonZaman && <Aciklama>{`Son Zaman: ${ay(tarihSaat(v.sonZaman))}`}</Aciklama>}
    {v.durum === 'İade Edildi' && <DurumSatiri tur="dikkat" bas={(v.iadeGerekcesi ?? '').startsWith('LGM revize teklif istedi') ? 'LGM revize teklif istedi' : 'LGM düzeltme istedi'}>{`${(v.iadeGerekcesi ?? '').replace(/^LGM revize teklif istedi:?\s*/, '').replace(/[.\s]+$/, '')}. Düzeltip yeniden göndermenizi rica ederiz.`}</DurumSatiri>}{/* K35 (U1-037): belirgin kutu, tek nokta */}
    <div className="alan-baslik">{fiyatta ? '1. Teknik Rapor ✓ · 2. Fiyat Teklifi' : '1. Teknik Rapor · 2. Fiyat Teklifi'}</div>
    {!fiyatta && <>
    <div className="yan"><label htmlFor="kp-t">İnceleme Tarihi</label><input id="kp-t" type="date" max={bugunTr()} value={f.tarih || bugunTr()} onChange={(e) => setF({ ...f, tarih: e.target.value })} />{/* K35 (U1-033): bugünden ileri seçilmez; boşsa bugün önerilir */}
      <label htmlFor="kp-s">Tahmini Süre (İş Günü)</label><input id="kp-s" inputMode="numeric" value={f.sure} onChange={(e) => setF({ ...f, sure: e.target.value })} /></div>
    <label htmlFor="kp-b">Bulgular</label><textarea id="kp-b" value={f.bulgular} onChange={(e) => setF({ ...f, bulgular: e.target.value })} />
    <label htmlFor="kp-d">Firma Değerlendirmesi</label><textarea id="kp-d" value={f.degerlendirme} onChange={(e) => setF({ ...f, degerlendirme: e.target.value })} />
    {v.resmiSor && <><label htmlFor="kp-r">İşlemler İçin Resmî / Klas Onayı Gerekir mi?</label><select id="kp-r" value={f.resmi} onChange={(e) => setF({ ...f, resmi: e.target.value })}><option value="">Seçiniz</option><option>Evet</option><option>Hayır</option></select></>}
    <FotografListesi id={`kp-foto-${isEmri}`} etiket="Teknik Rapor Fotoğrafları" degerler={foto} degis={setFoto} bagTuru="İş Emri" bagKimligi={isEmri} tur="İş Emri Kanıtı" kamera />{/* FOT-1 */}
    <label htmlFor="kp-o">Ek Açıklama <span className="istege-bagli">(İsteğe Bağlı)</span></label><textarea id="kp-o" placeholder="Kalemlerde yazmayan önerileriniz" value={f.oneriler} onChange={(e) => setF({ ...f, oneriler: e.target.value })} />
    <div className="alan-baslik">İşlem Kalemleri</div>
    <IslemAramaKutusu id={`kp-ara-${isEmri}`} etiket="Kartelada İşlem Ara" firmaIsEmri={isEmri} temizle deger={araMetin} degis={setAraMetin} sec={(x) => kartelaEkle({ kod: x.kod, islem: x.islem, birim: x.birim, bandAlt: x.bandAlt ?? null, bandUst: x.bandUst ?? null })} />
    <div className="dugmeler"><button type="button" className="btn2 kucuk ertele" onClick={digerEkle}>Diğer (Kartelada Yok)</button></div>
    {kalemler.length === 0 ? <Bos m="İşlem kalemi bulunmamaktadır." adim="Yapılacak işi kartelada arayıp seçiniz; kartelada yoksa Diğer (Kartelada Yok) ile ekleyiniz." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>Kalem</th><th className="sayi">Miktar</th><th>Birim</th><th /></tr></thead>
        <tbody>{kalemler.map((k, n) => <tr key={n}>
          <td data-ad="Kalem">{k.kartela ? <b>{k.aciklama}</b> : <><em className="rozet turuncu">Kartelada Yok</em><input aria-label={`${n + 1}. Kalem Açıklaması`} placeholder="Yapılacak İşin Açıklaması" className={kalemEksik(k).aciklama ? 'eksik-alan' : undefined} aria-invalid={kalemEksik(k).aciklama} value={k.aciklama} onChange={(e) => degis(n, { aciklama: e.target.value })} /><KartelaBenzeri isEmri={isEmri} metin={k.aciklama} gec={(x) => kartelayaGec(n, x)} /></>}</td>
          <td data-ad="Miktar" className="sayi"><input aria-label={`${n + 1}. Kalem Miktarı`} inputMode="decimal" className={kalemEksik(k).miktar ? 'eksik-alan' : undefined} value={k.miktar} onChange={(e) => degis(n, { miktar: e.target.value })} />{negatif(k.miktar) && <div className="not" role="note">{MIKTAR_NOTU}</div>}</td>
          <td data-ad="Birim">{k.kartela ? k.birim : birimSec(k, n, degis, '')}</td>
          <td data-ad="İşlem"><button type="button" className="btn2 kucuk hayir cerceve" onClick={() => setKalemler(kalemler.filter((_, i) => i !== n))}>Sil</button></td></tr>)}
          </tbody></STablo></div>}
    <EksikSatiri eksik={raporEksik} eylem="Fiyat Teklifine Geçilemez" />{/* Y-03 (K38): iş emri açılınca değil, yalnız gönderim denemesinde; kapalı düğmede sessiz not */}
    <button className="btn2 birincil" disabled={raporEksik.length > 0} onClick={fiyataGec}>Fiyat Teklifine Geç</button>
    </>}
    {fiyatta && <>
      <div className="dugmeler"><button type="button" className="btn2 kucuk ertele" onClick={() => setAdim('rapor')}>Teknik Rapora Dön</button></div>
      {rapordanCikan.length > 0 && <div className="uyari" role="status">Teknik Rapordan çıkardığınız {rapordanCikan.length} kalem Fiyat Teklifinde duruyor. <button type="button" className="btn2 kucuk birincil" onClick={cikanlariCikar}>Tekliften Çıkar</button></div>}
      {farkliMiktar.length > 0 && <div className="uyari" role="status">{farkliMiktar.length} kalemin Fiyat Teklifindeki miktarı Teknik Rapordaki miktardan farklı ({farkliMiktar.map((kod) => `${fiyatKalemleri.find((x) => x.kartela === kod)?.aciklama ?? kod}: rapor ${miktarYaz(rmSimdi.get(kod) ?? 0)}, teklif ${miktarYaz(fmSimdi.get(kod) ?? 0)}`).join(' · ')}). <button type="button" className="btn2 kucuk birincil" onClick={miktarlariRapordanAl}>Miktarları Rapordan Al</button></div>}{/* U2-001 */}
      {eksikRapor.length > 0 && <div className="uyari" role="status">Teknik Rapordaki kalemler değişti; Fiyat Teklifine eklemek istediklerinizi ekleyiniz. <button type="button" className="btn2 kucuk birincil" onClick={eksikleriEkle}>Eksik Kalemleri Ekle</button></div>}
      <IslemAramaKutusu id={`kp-ft-ara-${isEmri}`} etiket="Fiyat Teklifine Kalem Ekle" firmaIsEmri={isEmri} temizle deger={araMetin2} degis={setAraMetin2} sec={(x) => ftEkle({ kod: x.kod, islem: x.islem, birim: x.birim, bandAlt: x.bandAlt ?? null, bandUst: x.bandUst ?? null })} />
      <div className="kp-toplam" role="status">{fiyatKalemleri.length} kalem · Genel Toplam: <b>{eur(toplam)}</b></div>
      {fiyatKalemleri.length === 0 ? <Bos m="Fiyat Teklifinde kalem bulunmamaktadır." adim="Kartelada arayıp kalem ekleyiniz; kartelada olmayan iş, malzeme, nakliye veya masrafı Kalem Ekle ile ekleyiniz." />
      : <div className="tablo kp-ft"><STablo className="kartli dengeli"><thead><tr><th>Kalem</th><th className="sut-dar">Kalem Türü</th><th className="sayi">Miktar</th><th className="sut-dar">Birim</th><th className="tutar">Birim Fiyat (EUR)</th><th className="tutar">Tutar</th><th /></tr></thead>
        <tbody>{fiyatKalemleri.map((k, n) => <tr key={n}>
          <td data-ad="Kalem">{k.kartela ? <b>{k.aciklama}</b> : <>{isKalemi(k.tur) && <em className="rozet turuncu">Kartelada Yok</em>}<input aria-label={`Teklifin ${n + 1}. Kalem Açıklaması`} placeholder={k.tur === 'Malzeme' ? 'Malzeme Adı, Marka / Özellik' : isKalemi(k.tur) ? 'Yapılacak İşin Açıklaması' : 'Açıklama'} className={kalemEksik(k).aciklama ? 'eksik-alan' : undefined} value={k.aciklama} onChange={(e) => ftDegis(n, { aciklama: e.target.value })} />{isKalemi(k.tur) && <KartelaBenzeri isEmri={isEmri} metin={k.aciklama} gec={(x) => ftKartelayaGec(n, x)} />}</>}
            {k.bandAlt !== null && k.bandUst !== null && <Aciklama>{`Fiyat aralığı: ${ay(eur(k.bandAlt))} – ${ay(eur(k.bandUst))} / ${ay(k.birim)}`}</Aciklama>}
            <FiyatUyarisi fiyat={sayiOku(k.fiyat)} bandUst={k.bandUst} /></td>
          <td data-ad="Kalem Türü" className="sut-dar"><select aria-label={`Teklifin ${n + 1}. Kalem Türü`} value={k.tur ?? 'Onarım'} onChange={(e) => ftDegis(n, { tur: e.target.value as KalemTuru })}>{KALEM_TURU.map((t) => <option key={t}>{t}</option>)}</select></td>
          <td data-ad="Miktar" className="sayi"><input aria-label={`Teklifin ${n + 1}. Kalem Miktarı`} inputMode="decimal" className={kalemEksik(k).miktar ? 'eksik-alan' : undefined} value={k.miktar} onChange={(e) => ftDegis(n, { miktar: e.target.value })} />{negatif(k.miktar) && <div className="not" role="note">{MIKTAR_NOTU}</div>}</td>
          <td data-ad="Birim" className="sut-dar">{k.kartela ? k.birim : birimSec(k, n, ftDegis, 'Teklifin ')}</td>
          <td data-ad="Birim Fiyat (EUR)" className="tutar"><input aria-label={`Teklifin ${n + 1}. Kalem Birim Fiyatı (EUR)`} inputMode="decimal" className={kalemEksik(k).fiyat ? 'eksik-alan' : undefined} value={k.fiyat} onChange={(e) => ftDegis(n, { fiyat: e.target.value })} /></td>
          <td data-ad="Tutar" className="tutar">{eur(tutarHesap(k))}</td>
          <td data-ad="İşlem"><button type="button" className="btn2 kucuk hayir cerceve" tabIndex={-1} onClick={() => setFiyatKalemleri(fiyatKalemleri.filter((_, i) => i !== n))}>Sil</button></td></tr>)}
          <tr><td data-ad="Kalem"><b>Genel Toplam</b></td><td /><td /><td /><td /><td data-ad="Tutar" className="tutar"><b>{eur(toplam)}</b></td><td /></tr></tbody></STablo></div>}
      <div className="dugmeler"><button type="button" className="btn2 kucuk birincil cerceve" onClick={ftDigerEkle}>Kalem Ekle</button></div>
      <TurOzeti k={fiyatKalemleri.map((k) => ({ tur: k.tur ?? 'Onarım', tutar: tutarHesap(k) ?? 0 }))} />
      {/* BTN-3 (CEO 30.12.2026): düğme Teknik Rapor ve Fiyat Teklifi eksiklerinin tamamını bekler; gerekçe ikisini birlikte sayar. */}<EksikSatiri eksik={eksik} eylem="Gönderilemez" />{/* U4-Y04 (K39): Fiyat Teklifine geçişte gönderim denenmeden çift uyarı çıkmaz; sarı satır yalnız gönderim denemesinde, kapalı düğmede sessiz not (K38 kuralı) */}
      <button className="btn2 birincil" disabled={eksik.length > 0} onClick={gonder}>Teknik Rapor ve Fiyat Teklifini Gönder</button>
    </>}
  </Blok>;
}

type LgmSatir = { kimlik: string; satir_kodu: string; kartela_kodu: string | null; kartela_disi: boolean; ana_brans?: string | null; alt_brans?: string | null; tali_brans?: string | null; aciklama: string; miktar: number; birim: string; isin_niteligi: string; bedel_turu: string; /** KTR-1 */ kalem_turu?: string | null; satir_turu: string; teknik_pay: number; olculemez: boolean; kabul_olcutu: string | null; birim_fiyat_eur?: number; tutar?: number; aralik_disi: boolean | null };
type LgmPaket = { revizeIstenebilir?: boolean;
  paket: null | { kimlik: string; surum: number; durum: string; kabulSinifi: string | null; iadeGerekcesi: string | null; iadeRol: string | null; firmaToplam?: number; ortak: OrtakDurum; parasal?: { makam: string; durum: string; kart: string | null } | null; gecmis: { surum: number; durum: string; iade_gerekcesi: string | null; iade_zamani: string | null }[]; teklif: { kimlik?: string; teklif_no: string; statu: string } | null;
    rapor: { rapor_no: string; tarih: string; bulgular: string; onerilen_islemler: string; sure: number; firma_degerlendirmesi: string; resmi_onay_gerekir: boolean | null; fotograflar: { kimlik: string; ad: string }[]; firma: string }; /** TRF-1 */ raporKalemleri?: { kartela: string | null; aciklama: string; miktar: number; birim: string }[]; kalemFarki?: boolean; /** U2-001 */ miktarFarki?: { aciklama: string; rapor: number; teklif: number }[]; satirlar: LgmSatir[] };
  asgariSinif?: { sinif: string | null; neden: string | null }; birimler?: string[]; eskiCetvel: boolean; knVar: boolean; rollerim: string[]; fiyatGorur?: boolean; /** YNT-3 */ yontemRaporu?: boolean;
  /** F6a-K1: ek keşif paketinde önceden işaretlenmiş gizli hasar riski bağı; kod sistem alanıdır, ekranda yalnız metin görünür. */ risk?: { ekPaket: boolean; riskler: { kod: string; metin: string }[]; secili: string };
  /** KOD-5 */ izinUyarilari?: { satir: string; kalem: string; izin: string; yukumluluk: string }[];
};
const RISK_ACIKLAMA = 'Ek kapsam, ana teklif onaylanmadan önce keşif kaydında erişilemeyen alan veya teknik raporda ek inceleme gerektiren alan olarak işaretlenmiş riskten doğduysa o riski seçiniz; değilse Yeni Bulgu kalır. Seçilen riskten doğan ek iş, Teknik Uzmanın karnesindeki onay sonrası ilave iş oranında sayılmaz. Seçim değişirse iki onay yenilenir.';
// SDL-K11 (CEO 31.12.2026): paketi yalnız Teknik Müdür onaylar; Operasyon Müdürü paketi görür, onayı beklenmez. SDL-K12: parasal onay yalnız bant dışı kalemde veya eşik üstünde.
const KESIF_ORTAK_ACIKLAMA = 'Paketi Teknik Müdür onaylar; Operasyon Müdürü paketi görür, onayı beklenmez. Teknik Müdür onaylayınca LGM Teknik Raporu, kalite planı ve LGM fiyat teklifi kendiliğinden oluşur. Bant dışı kalem varsa veya teklif tutar eşiğini aşarsa parasal onay (Ticari İşler Direktörü, Genel Müdür Yardımcısı veya CEO) aynı kartta verilir; diğer durumda teklif kendiliğinden onaylanıp sigortaya gider.';

/** F4: parasal onay kartı (üçüncü imza) sıra bu kişideyse Bugün ekranındaki onay kartının aynısı olarak burada görünür. */
function ParasalImza({ kart, yenile }: { kart: string; yenile: () => void }) {
  const [k, setK] = useState<Kart | null>(null);
  const yk = () => istek<{ onay?: Kart[]; islem?: Kart[]; gorev?: Kart[] }>('/bugun').then((b) => setK([...(b.onay ?? [])].find((x) => x.kimlik === kart) ?? null)).catch(() => setK(null));
  useEffect(() => { void yk(); }, [kart]);
  return k ? <div className="tam"><b>Üçüncü İmza · Parasal Onay</b><OnayKarti k={k} yenile={() => { void yk(); yenile(); }} /></div> : null;
}

/** Satır düzeltme formu (açıklama, miktar, birim, nitelik, bedel türü, satır türü, teknik pay, ölçülemedi). Firmanın birim fiyatı değiştirilmez. */
function SatirDuzelt({ s, birimler, kaydet, vazgec }: { s: LgmSatir; birimler: string[]; kaydet: (g: Record<string, unknown>) => void; vazgec: () => void }) {
  const [g, setG] = useState({ aciklama: s.aciklama, miktar: miktarYaz(s.miktar), birim: s.birim, kalemTuru: (s.kalem_turu ?? 'Onarım') as string, tur: s.satir_turu, teknikPay: s.teknik_pay ? miktarYaz(s.teknik_pay) : '', olculemez: s.olculemez });
  const k = s.kimlik.slice(0, 8);
  return <div className="tam">
    <label htmlFor={`kd-a-${k}`}>Açıklama</label><input id={`kd-a-${k}`} value={g.aciklama} onChange={(e) => setG({ ...g, aciklama: e.target.value })} />
    <div className="yan"><label htmlFor={`kd-m-${k}`}>Miktar</label><input id={`kd-m-${k}`} inputMode="decimal" value={g.miktar} onChange={(e) => setG({ ...g, miktar: e.target.value })} />
      <label htmlFor={`kd-b-${k}`}>Birim</label><select id={`kd-b-${k}`} value={g.birim} onChange={(e) => setG({ ...g, birim: e.target.value })}>{[...new Set([g.birim, ...birimler])].map((b) => <option key={b}>{b}</option>)}</select></div>
    <div className="yan"><label htmlFor={`kd-kt-${k}`}>Kalem Türü</label><select id={`kd-kt-${k}`} value={g.kalemTuru} onChange={(e) => setG({ ...g, kalemTuru: e.target.value })}>{KALEM_TURU.map((x) => <option key={x}>{x}</option>)}</select>{/* KTR-1: nitelik ve bedel türü kalem türünden yazılır */}
      <label htmlFor={`kd-st-${k}`}>Satır Türü</label><select id={`kd-st-${k}`} value={g.tur} onChange={(e) => setG({ ...g, tur: e.target.value })}>{['Ana Kapsam', 'Opsiyon', 'Koşullu', 'Alternatif'].map((x) => <option key={x}>{x}</option>)}</select></div>
    <div className="yan"><label htmlFor={`kd-tp-${k}`}>Teknik Pay (Metraja Dahil Değil)</label><input id={`kd-tp-${k}`} inputMode="decimal" value={g.teknikPay} onChange={(e) => setG({ ...g, teknikPay: e.target.value })} />
      <label className="kutu"><input type="checkbox" checked={g.olculemez} onChange={(e) => setG({ ...g, olculemez: e.target.checked })} /><span>Ölçülemedi (Tahmini Miktar)</span></label></div>
    <div className="dugmeler"><button type="button" className="btn2 kucuk birincil" onClick={() => kaydet({ aciklama: g.aciklama, miktar: sayiOku(g.miktar, false), birim: g.birim, kalemTuru: g.kalemTuru, tur: g.tur, teknikPay: g.teknikPay ? sayiOku(g.teknikPay, false) : 0, olculemez: g.olculemez })}>Düzeltmeyi Kaydet</button><button type="button" className="btn2 kucuk" onClick={vazgec}>Vazgeç</button></div>
  </div>;
}

/**
 * LGM ekranı: Keşif Paketi · LGM Kontrolü ve Onay (Dosya sayfası). Eski "Kapsam ve Metraj Cetveli" bloğunun yerini alır; eski cetvel yolu (eskiCetvel) yalnız
 * paketsiz dosyada (yurt dışı, eski kayıt, keşif iş emri olmayan dosya) ve onaylı paket sonrasında ek iş ve revizyon için gösterilir.
 */
export function KesifPaketiKontrol({ id, eskiCetvel, yenile }: { id: string; eskiCetvel: ReactNode; yenile: () => unknown }) {
  const [rv, setRv] = useState<string | null>(null); // DMO-10 A: revize isteme gerekçesi (null: kapalı)
  const [v, setV] = useState<LgmPaket | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [olcut, setOlcut] = useState<Record<string, string>>({}); const [duzelt, setDuzelt] = useState<string | null>(null); const [iade, setIade] = useState<string | null>(null);
  const yukle = () => istek<LgmPaket>(`/dosya/${id}/kesif-paketi`).then(setV);
  useEffect(() => { void yukle().catch(() => setV(null)); }, [id]);
  const [yontem, setYontem] = useState(false); useEffect(() => { if (v) setYontem(Boolean(v.yontemRaporu)); }, [v?.yontemRaporu]); // eslint-disable-line react-hooks/exhaustive-deps
  const yap = async (f: () => Promise<any>, tamam?: string | ((r: any) => string)) => { setHata(''); setNot(''); try { const r = await f(); if (tamam) setNot(typeof tamam === 'function' ? tamam(r) : tamam); await yukle(); await yenile(); return r; } catch (x) { setHata((x as Error).message); } };
  if (!v) return null;
  const p = v.paket;
  const eski = v.eskiCetvel ? eskiCetvel : null; // BLM-Ö1 (CEO 02.01.2027, karar 122): Kapsam ve Metraj Cetveli koşullu bölümdür; gerekmiyorsa "Tüm Bölümleri Göster"de boş kutu olarak gösterilmez
  if (!p) return <>{v.knVar && <Blok baslik="Keşif Paketi · LGM Kontrolü ve Onay"><Bos m="Keşif paketi bulunmamaktadır." adim="Çözüm Ortağı Teknik Raporu ve Fiyat Teklifini gönderdiğinde paket burada açılır; Teknik Müdür kontrol edip onaylar." /></Blok>}{eski}</>;
  const kontrolde = p.durum === 'Kontrolde'; const yetkili = kontrolde && v.rollerim.includes('Teknik Müdür'); // SDL-K11
  const olcutGerekmez = (s: LgmSatir) => ['Malzeme', 'Nakliye', 'Masraf'].includes(s.kalem_turu ?? ''); // K32 (U1-039): malzeme, nakliye ve masraf ölçüt istemez
  const olcutsuz = p.satirlar.filter((s) => !s.kabul_olcutu?.trim() && !olcutGerekmez(s)).length;
  const benim = p.ortak.makamlar.find((m) => m.makam === 'Teknik Müdür');
  const eksik = [olcutsuz > 0 && `${olcutsuz} satırda Kabul Ölçütü`, !p.kabulSinifi && 'Kalite Kabul Sınıfı'].filter(Boolean) as string[];
  const satir = (g: Record<string, unknown>, tamam: string) => yap(() => istek(`/dosya/${id}/kesif-paketi/satir`, g), tamam);
  // T3-147: onay iletisi yalnız teklif karar beklerken görünür; teklif sonuçlandıktan sonra (Uygulama aşaması) kalıcı bildirim olarak durmaz.
  const yonlendirme = p.durum === 'Onaylandı' ? (p.teklif?.statu === 'Karar' ? '' : `Teknik Müdür onayladı; LGM Teknik Raporu, kalite planı${p.teklif ? ` ve ${kayitAdi(p.teklif.teklif_no) /* U6-Y03 (K42), KOD-Ö1 */} (${p.teklif.statu})` : ''} oluştu.`)
    : p.durum === 'İade Edildi' ? 'Paket gerekçeyle firmaya iade edildi; firma düzeltip yeni sürümle gönderir.'
    : p.ortak.sira.length ? 'Onay bekleniyor: Teknik Müdür. Kabul ölçütleri ve kalite kabul sınıfı tamamlanınca Teknik Müdür Onayla der.' : '';
  return <>
    <Blok baslik="Keşif Paketi · LGM Kontrolü ve Onay">
      {hata && <div className="hata" role="alert">{hata}</div>}{not && <div className="not" role="status">{not}</div>}
      <div className="not">Rev.{p.surum} · {p.rapor.firma} · Rapor No: {p.rapor.rapor_no} · <em className={`rozet ${durumRenk(p.durum)}`}>{p.durum === 'Kontrolde' ? 'LGM Kontrolünde' : p.durum}</em></div>
      {v.revizeIstenebilir && (rv === null ? <div className="dugmeler"><button className="btn2 kucuk ertele" onClick={() => setRv('')}>Firmadan Revize Teklif İste</button></div>
        : <div className="ozet"><label htmlFor={`rv-${id}`}>Revize Gerekçesi</label><input id={`rv-${id}`} required placeholder="Örnek: Boya kaleminin miktarı ve birim fiyatı yeniden değerlendirilmeli" value={rv} onChange={(e) => setRv(e.target.value)} />
          <Aciklama>Firmanın Rapor adımı önceki bilgilerle yeniden açılır; firma gönderince yeni sürüm Teknik Müdürün kontrol ve onayından geçer, fiyat teklifi kendiliğinden revize olur ve bekleyen müşteri onayı yeni sürümle yeniden gönderilir.</Aciklama>
          <div className="dugmeler"><button className="btn2 kucuk ertele" disabled={rv.trim().length < 5} onClick={() => void yap(() => istek(`/dosya/${id}/kesif-paketi/revize-iste`, { gerekce: rv.trim() }), 'Revize teklif firmadan istendi.').then(() => setRv(null))}>Revize İste</button><button type="button" className="btn2 kucuk" onClick={() => setRv(null)}>Vazgeç</button></div></div>)}{/* DMO-10 A */}
      <OrtakKararYolu d={p.ortak} satirsiz aciklama={KESIF_ORTAK_ACIKLAMA} etiket="Teknik Müdür Onayı" />{/* U2-030 (K37): SDL-K11 */}
      {/* F4 (CEO 26.12.2026, ADM-1 A): parasal onay (yalnız bant dışı kalem ya da eşik aşımında, SDL-K12) paket onay kartının ikinci imzasıdır; sıra kendisindeyse makam bu ekranda aynı kartla onaylar (ayrı ekran yok). */}
      {p.parasal?.kart && <ParasalImza kart={p.parasal.kart} yenile={() => { void yukle(); void yenile(); }} />}
      {yonlendirme && <div className="not" role="status">{yonlendirme}</div>}
      {/* KOD-5 (CEO 26.12.2026): izin yazısı gerektiren kapsam önceden bilgi uyarısıdır; onayı engellemez. */}
      {(v.izinUyarilari?.length ?? 0) > 0 && <div className="uyari" role="note"><b>İzin Yazısı Gerekecek:</b> onarım iş emri onayından önce izin yazısı gerekir.<ul>{v.izinUyarilari!.map((u, n) => <li key={n}>{u.satir} · {u.kalem}: {u.izin} ({u.yukumluluk})</li>)}</ul></div>}
      {p.durum === 'İade Edildi' && p.iadeGerekcesi && <DurumSatiri tur="dikkat" bas={<>İade Gerekçesi{p.iadeRol ? ` (${p.iadeRol})` : ''}: {p.iadeGerekcesi}</>} />}
      <details><summary>Çözüm Ortağı Teknik Raporu</summary>
        <div><b>İnceleme Tarihi:</b> {tarih(p.rapor.tarih)} · <b>Tahmini Süre:</b> {p.rapor.sure} İş Günü{p.rapor.resmi_onay_gerekir !== null ? ` · Resmî / Klas Onayı: ${p.rapor.resmi_onay_gerekir ? 'Gerekir' : 'Gerekmez'}` : ''}</div>
        <div><b>Bulgular:</b> {p.rapor.bulgular}</div><div><b>Firma Değerlendirmesi:</b> {p.rapor.firma_degerlendirmesi}</div><div><b>Ek Açıklama:</b> {p.rapor.onerilen_islemler}</div>
        {p.rapor.fotograflar.length > 0 && <div><b>Fotoğraflar:</b> {p.rapor.fotograflar.map((x) => x.ad).join(', ')}</div>}
        {(p.raporKalemleri ?? []).length > 0 && <><div className="alan-baslik">Teknik Rapor Kalemleri ({p.raporKalemleri!.length})</div><div className="tablo"><STablo className="kartli"><thead><tr><th>Kalem</th><th className="sayi">Miktar</th><th className="sut-dar">Birim</th></tr></thead>
          <tbody>{p.raporKalemleri!.map((k, n) => <tr key={n}><td data-ad="Kalem">{k.aciklama}{!k.kartela && <> <em className="rozet turuncu">Kartelada Yok</em></>}</td><td data-ad="Miktar" className="sayi">{miktarYaz(k.miktar)}</td><td data-ad="Birim" className="sut-dar">{k.birim}</td></tr>)}</tbody></STablo></div></>}
      </details>
      {/* TRF-1: rapor ve teklif kalemleri bağımsızdır; farklıysa kontrol eden fark etsin */}
      {p.kalemFarki && <div className="uyari" role="note">Fiyat teklifinde rapordan farklı kalemler var.</div>}
      {(p.miktarFarki ?? []).length > 0 && <div className="uyari" role="note">Teklifteki miktar Teknik Rapordakinden farklı: {(p.miktarFarki ?? []).map((m) => `${m.aciklama} (rapor ${miktarYaz(m.rapor)}, teklif ${miktarYaz(m.teklif)})`).join(' · ')}</div>}{/* U2-001 (K37) */}
      <div className="alan-baslik">Fiyat Teklifi Kalemleri ({p.satirlar.length}) ve Kabul Ölçütleri</div>
      {yetkili && <Aciklama>Kabul Ölçütü ölçü birimi değildir; işin hangi durumda tamam ve kabul edilmiş sayılacağını yazınız. Firmanın birim fiyatı burada değiştirilmez; düzeltmeleriniz kayda geçer.</Aciklama>}
      <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Satır</th><th>Kalem</th><th className="tutar">Miktar</th><th className="sut-dar">Birim</th>{v.fiyatGorur && <><th className="tutar">Firma Birim Fiyatı</th><th className="tutar">Tutar</th></>}<th>Kabul Ölçütü</th>{yetkili && <th>İşlem</th>}</tr></thead>
        <tbody>{p.satirlar.map((s) => <tr key={s.kimlik}>
          <td data-ad="Satır" className="sut-dar">{s.satir_kodu}</td>
          <td data-ad="Kalem">{/* FKL-K5: firmadan gelen kartelalı kalem LGM'de Ana / Alt / Tali Branş ve İşlem olarak görünür */}{s.ana_brans && <Aciklama>{`${ay(s.ana_brans)} / ${ay(s.alt_brans)} / ${ay(s.tali_brans)}`}</Aciklama>}<b>{s.aciklama}</b>{s.kartela_kodu && <div className="not">{s.kartela_kodu}</div>}<div>{s.kartela_disi && <em className="rozet turuncu">Kartela Dışı</em>}{s.aralik_disi && <em className="rozet kirmizi">Üst Sınırı Aşıyor</em>}{s.satir_turu !== 'Ana Kapsam' && <em className="rozet lac">{s.satir_turu}</em>}</div>
            <div className="not">Kalem Türü: {s.kalem_turu ?? s.isin_niteligi}{Number(s.teknik_pay) > 0 ? ` · Teknik Pay: ${miktarYaz(s.teknik_pay)} ${s.birim}` : ''}{s.olculemez ? ' · Tahmini Miktar' : ''}</div>
            {duzelt === s.kimlik && <SatirDuzelt s={s} birimler={v.birimler ?? []} vazgec={() => setDuzelt(null)} kaydet={(g) => void satir({ satir: s.kimlik, ...g }, 'Düzeltme kaydedildi.').then(() => setDuzelt(null))} />}</td>
          <td data-ad="Miktar" className="tutar">{miktarYaz(s.miktar)}</td><td data-ad="Birim" className="sut-dar">{s.birim}</td>
          {v.fiyatGorur && <><td data-ad="Firma Birim Fiyatı" className="tutar">{eur(s.birim_fiyat_eur)}</td><td data-ad="Tutar" className="tutar">{eur(s.tutar)}</td></>}
          <td data-ad="Kabul Ölçütü">{yetkili ? <><input aria-label={`${s.satir_kodu} Kabul Ölçütü`} placeholder="Örnek: Yüzey düz, 3 kat vernik, kabarma ve akıntı yok" value={olcut[s.kimlik] ?? s.kabul_olcutu ?? ''} onChange={(e) => setOlcut({ ...olcut, [s.kimlik]: e.target.value })} />
            {!s.kabul_olcutu?.trim() && !olcutGerekmez(s) && <em className="rozet kirmizi">Kabul Ölçütü Eksik</em>}
            <button type="button" className="btn2 kucuk birincil" disabled={!(olcut[s.kimlik] ?? '').trim() || (olcut[s.kimlik] ?? '').trim() === (s.kabul_olcutu ?? '')} onClick={() => void satir({ satir: s.kimlik, olcut: olcut[s.kimlik] }, 'Kabul ölçütü kaydedildi.')}>Kaydet</button></> : (s.kabul_olcutu ?? '—')}</td>
          {yetkili && <td data-ad="İşlem"><button type="button" className="btn2 kucuk ertele cerceve" onClick={() => setDuzelt(duzelt === s.kimlik ? null : s.kimlik)}>Düzenle</button></td>}
        </tr>)}
          {v.fiyatGorur && <tr><td data-ad="Satır" className="sut-dar" /><td data-ad="Kalem"><b>Firma Toplamı</b></td><td /><td /><td /><td data-ad="Tutar" className="tutar"><b>{eur(p.firmaToplam)}</b></td><td />{yetkili && <td />}</tr>}</tbody></STablo></div>
      <div className="yan"><label htmlFor="kp-ks">Kalite Kabul Sınıfı</label>
        {yetkili ? <select id="kp-ks" value={p.kabulSinifi ?? ''} onChange={(e) => void yap(() => istek(`/dosya/${id}/kesif-paketi/sinif`, { sinif: e.target.value }), 'Kalite kabul sınıfı kaydedildi.')}><option value="">Seçiniz</option>{['A', 'B', 'C', 'D'].map((x) => <option key={x} disabled={Boolean(v.asgariSinif?.sinif && x > v.asgariSinif.sinif)}>{x}</option>)}</select>
          : <span id="kp-ks">{p.kabulSinifi ?? '—'}</span>}</div>
      {/* F6a-K1 (CEO 28.12.2026, B): ek keşif paketi, ana teklif kararından önce işaretlenmiş gizli hasar riskine bağlanır; bağlı ek iş onay sonrası ilave iş oranında sayılmaz. Tek seçim; risk yoksa görünmez. */}
      {v.risk?.ekPaket && v.risk.riskler.length > 0 && (yetkili
        ? <div className="yan"><label htmlFor="kp-gr">Önceden İşaretlenen Gizli Hasar Riski<SoruIpucu etiket="Gizli Hasar Riski" metin={RISK_ACIKLAMA} /></label><select id="kp-gr" value={v.risk.secili} onChange={(e) => void yap(() => istek(`/dosya/${id}/kesif-paketi/risk`, { risk: e.target.value }), 'Gizli hasar riski bağı kaydedildi.')}><option value="">Yeni Bulgu (İşaretli Riskle İlgisi Yok)</option>{v.risk.riskler.map((x) => <option key={x.kod} value={x.kod}>{x.metin}</option>)}</select></div>
        : v.risk.secili ? <div className="not">Önceden İşaretlenen Gizli Hasar Riski: {v.risk.riskler.find((x) => x.kod === v.risk!.secili)?.metin}</div> : null)}
      {v.asgariSinif?.sinif && <Aciklama>{`Bu dosyada kabul sınıfı en az ${ay(v.asgariSinif.sinif)} olmalıdır (${ay(v.asgariSinif.neden)}).`}</Aciklama>}
      {/* YNT-3 (CEO 01.01.2027, A): Onarım Yöntem Raporu varsayılan Gerekmez; Teknik Müdür tek kutuyla ister, işaret onayla birlikte kaydedilir. */}
      {yetkili ? <label className="kutu"><input type="checkbox" checked={yontem} onChange={(e) => setYontem(e.target.checked)} /><span>Onarım yöntem raporu gerekli<SoruIpucu etiket="Onarım Yöntem Raporu" metin="İşaretlerseniz dosyanın Teknik Uzmanı Onarım Yöntem Raporunu hazırlar, siz onaylarsınız; onarım iş emri onaylı rapor gelene kadar bekler. İşaretlemezseniz rapor istenmez." /></span></label>
        : v.yontemRaporu ? <div className="not">Onarım yöntem raporu gerekli (Teknik Müdür işaretledi).</div> : null}
      {yetkili && <>
        {eksik.length > 0 && <DurumSatiri tur="dikkat" bas={"Onay için eksik bilgi var"} alanlar={eksik} />}
        <div className="dugmeler">
          <button className="btn2 evet" disabled={eksik.length > 0 || benim?.durum === 'Onayladı'} onClick={() => void yap(() => istek<{ durum: string; bekleyen: string | null; teklif?: { teklifNo: string; durum: string } | null; teklifNotu?: string | null }>(`/dosya/${id}/kesif-paketi/onay`, { yontemRaporu: yontem }),
            (r) => (r.durum === 'Onaylandı' ? `Paket onaylandı.${r.teklif ? ` ${ozetAdli(r.teklif.teklifNo) /* U6-Y03 (K42), KOD-Ö1: kod yerine tür adı */} ${r.teklif.durum === 'İç Onayda' ? 'oluştu ve parasal onaya gönderildi' : r.teklif.durum === 'Onaylı' ? 'oluştu ve onaylandı' : 'taslak olarak oluştu'}.` : ''}${r.teklifNotu ? ` Muhasebe ve Finans Uzmanına not: ${r.teklifNotu}` : ''}` : `Onayınız kaydedildi; ${r.bekleyen} onayı bekleniyor.`))}>{benim?.durum === 'Onayladı' ? 'Onayınız Kayıtlı' : 'Onayla'}</button>
          <button className="btn2 hayir cerceve" onClick={() => setIade(iade === null ? '' : null)}>Firmaya İade Et</button>
        </div>
        {iade !== null && <div className="tam"><label htmlFor="kp-ig">İade Gerekçesi</label><textarea id="kp-ig" value={iade} onChange={(e) => setIade(e.target.value)} />
          <button className="btn2 kucuk hayir" disabled={!iade.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/kesif-paketi/iade`, { gerekce: iade }), 'Paket gerekçeyle firmaya iade edildi.').then(() => setIade(null))}>İadeyi Gönder</button></div>}
      </>}
      {p.gecmis.length > 0 && <details><summary>Önceki Sürümler</summary>{p.gecmis.map((g) => <div key={g.surum}>Rev.{g.surum} · {g.durum}{g.iade_gerekcesi ? ` · İade Gerekçesi: ${g.iade_gerekcesi}` : ''}{g.iade_zamani ? ` · ${tarihSaat(g.iade_zamani)}` : ''}</div>)}</details>}
    </Blok>
    {eski}
  </>;
}

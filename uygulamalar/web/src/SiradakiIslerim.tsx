import { useEffect, useRef, useState, type ReactNode } from 'react';
import { noBolme } from './DosyaNo';
import { Bolum } from './BolumAciklama';

/**
 * SDE-1 A (CEO 01.01.2027, karar 106): Bugün sayfasındaki iş kutuları (Acil, Onayınızı Bekleyenler, Silsilenizde Bekleyenler, İşleminizi Bekleyenler,
 * Görevler ve Periyodik İşler, Süre Uyarıları, Gecikmiş Dosya İşleri) aciliyet sırasıyla tek "Sıradaki İşlerim" listesinde birleşir.
 * Her satır: tür rozeti, dosya no (yat adı), kısa iş adı, son tarih ve tek düğme. Düğme satırın altında işin kartını açar; kartın bütün düğmeleri
 * (onay, iade, işleme git, ertele) açılan kartta eskisi gibidir, hiçbir işlem kaybolmaz. İlk satır Sıradaki Adımınız kartının yerine geçer ve açık başlar.
 * Uzun listede ilk 10 satır görünür, kalanı Tümünü Göster ile açılır. Bildirimden veya takvimden gelinen kart "kart-ac" olayıyla satırını açar.
 */
export type IsTuru = 'Acil' | 'Onay' | 'İşlem' | 'Görev' | 'Süre' | 'İhbar'; // K33: açılış bekleyen ihbar kendi rozetiyle
export interface SiraIsi {
  /** Kart kimliği (kartiGoster ve kart-ac olayı bununla eşleşir). */
  anahtar: string; tur: IsTuru; /** DNY-1: dosya no yat adıyla (DosyaNo) */ dosya: ReactNode; is: string; son: ReactNode; ek?: ReactNode; dugme: string; icerik: ReactNode;
  /** U4 (K39): işin yapılacağı yer belliyse satırın düğmesi kartı açmadan doğrudan oraya gider; kartın diğer düğmeleri (ertele, hatırlat) küçük Ayrıntı düğmesiyle açılır. */
  git?: { ad: string; tikla: () => void };
}
const RENK: Record<IsTuru, string> = { Acil: 'kirmizi', Onay: 'lac', 'İşlem': 'mavi', 'Görev': 'gri', 'Süre': 'turuncu', 'İhbar': 'turuncu' };
const ILK = 10;
/**
 * İş 7 (CEO 01.01.2027): kendi verisini yükleyen acil kartlar (nöbet devri, olay yöneticisi, yükselen çağrı) ayrı Acil kutusunda değil listenin en üstünde
 * kırmızı Acil rozetli satırdır. Bileşen her zaman bağlı kalır (sayısını bildirir); sayı 0 iken satır gizlidir.
 */
export interface AcilSatir { anahtar: string; n: number; el: ReactNode }
/**
 * U6-Y01 (K42): telefonda acil kart (olay yöneticisi, nöbet devri, yükselen çağrı, kritik öncelikli iş) daraltılmış gelir: tek satır başlık ve Aç düğmesi;
 * kartın ayrıntısı ve düğmeleri Aç ile açılır. Böylece uzun acil kart ilk işi ilk ekranın dışına itmez. Masaüstünde kart eskisi gibi açıktır.
 */
const TELEFON = '(max-width: 560px)';
const telefonMu = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(TELEFON).matches);
function useTelefon() {
  const [t, setT] = useState(telefonMu);
  useEffect(() => { const m = window.matchMedia?.(TELEFON); if (!m) return undefined; const f = () => setT(m.matches); m.addEventListener?.('change', f); return () => m.removeEventListener?.('change', f); }, []);
  return t;
}

export function SiradakiIslerim({ l, id, ek, ilkAcik = true, acil = [] }: { l: SiraIsi[]; id: string; ek?: ReactNode; ilkAcik?: boolean; acil?: AcilSatir[] }) {
  const acilVar = acil.some((x) => x.n > 0); const ilkAcil = acil.find((x) => x.n > 0)?.anahtar;
  const telefon = useTelefon(); const [acilAcik, setAcilAcik] = useState<ReadonlySet<string>>(() => new Set());
  // U6-Y01 (K42): telefonda ilk satır kritik öncelikli (Acil) işse kendiliğinden açılmaz; satır tek başına görünür, kart Aç ile açılır.
  const ilkAnahtar = ilkAcik && !acil.some((x) => x.n > 0) && !(telefon && l[0]?.tur === 'Acil') ? l[0]?.anahtar ?? null : null;
  const [acik, setAcik] = useState<ReadonlySet<string>>(() => new Set(ilkAnahtar ? [ilkAnahtar] : []));
  const [tum, setTum] = useState(false);
  // Sıradaki iş değişince (kart sonuçlandı, yeni kart geldi) yeni ilk satır açık gelir; kullanıcının açtığı diğer satırlar açık kalır.
  // Sayfa yüklenirken acil kutular sonradan gelince ilk satır değişebilir; kendiliğinden açılan önceki satır kapanır (kullanıcının açtığı satır açık kalır).
  const oto = useRef<string | null>(ilkAnahtar);
  useEffect(() => {
    const once = oto.current; oto.current = ilkAnahtar;
    setAcik((s) => { const y = new Set(s); if (once && once !== ilkAnahtar) y.delete(once); if (ilkAnahtar) y.add(ilkAnahtar); return y; });
  }, [ilkAnahtar]);
  useEffect(() => {
    const f = (e: Event) => { const x = (e as CustomEvent<string>).detail; const n = l.findIndex((i) => i.anahtar === x); if (n < 0) return; if (n >= ILK) setTum(true); setAcik((s) => new Set([...s, x])); };
    window.addEventListener('kart-ac', f); return () => window.removeEventListener('kart-ac', f);
  }, [l]);
  if (!l.length && !acil.length) return null;
  const degistir = (x: string) => { if (x === oto.current) oto.current = null; setAcik((s) => { const y = new Set(s); if (y.has(x)) y.delete(x); else y.add(x); return y; }); };
  const gorunen = tum ? l : l.slice(0, ILK);
  return <section id={id} className="sira-isler" hidden={!l.length && !acilVar}>
    <Bolum b="Sıradaki İşlerim" ek={ek} />
    <ul className="si-liste" aria-label="Sıradaki İşlerim">
      <li className="si-satir si-baslik" aria-hidden="true"><span>Tür</span><span>Dosya ve İş</span><span>Son Tarih</span><span /></li>
      {acil.map((x) => { const dar = telefon && !acilAcik.has(x.anahtar);
        return <li key={x.anahtar} className={['si-satir', 'si-acil-satir', x.anahtar === ilkAcil && 'si-sirada', dar && 'si-acil-dar'].filter(Boolean).join(' ')} hidden={x.n === 0} data-tur="Acil">
        <span className="si-tur"><em className="rozet kirmizi">Acil</em></span>
        <div className="si-icerik si-acil-icerik">{x.anahtar === ilkAcil && <span className="si-et">Sıradaki İş</span>}{x.el}</div>
        {telefon && <button type="button" className={['btn2 kucuk birincil si-acil-ac', !dar && 'cerceve'].filter(Boolean).join(' ')} aria-expanded={!dar} onClick={() => setAcilAcik((s) => { const y = new Set(s); if (y.has(x.anahtar)) y.delete(x.anahtar); else y.add(x.anahtar); return y; })}>{dar ? 'Aç' : 'Kapat'}</button>}
      </li>; })}
      {gorunen.map((x, n) => { const a = acik.has(x.anahtar);
        return <li key={x.anahtar} id={`si-${x.anahtar}`} className={`si-satir${n === 0 && !acilVar ? ' si-sirada' : ''}${a ? ' si-acik' : ''}`} data-tur={x.tur}>
          <span className="si-tur"><em className={`rozet ${RENK[x.tur]}`}>{x.tur}</em></span>
          <span className="si-govde">{n === 0 && !acilVar && <span className="si-et">Sıradaki İş</span>}{x.dosya && <b className="si-dosya">{x.dosya}</b>}<span className="si-is">{noBolme(x.is)}{x.ek}</span></span>
          <span className="si-son">{x.son}</span>
          {x.git ? <span className="sil-dugme si-git"><button type="button" className="btn2 kucuk birincil" aria-label={`${x.git.ad}: ${x.is}`} onClick={x.git.tikla}>{x.git.ad}</button><button type="button" className="btn2 kucuk gezinme cerceve" aria-expanded={a} aria-label={`${a ? 'Ayrıntıyı Kapat' : 'Ayrıntı'}: ${x.is}`} onClick={() => degistir(x.anahtar)}>{a ? 'Kapat' : 'Ayrıntı'}</button></span>
            : <button type="button" className={`btn2 kucuk birincil sil-dugme${a ? ' cerceve' : ''}`} aria-expanded={a} aria-label={`${a ? 'Kapat' : x.dugme}: ${x.is}`} onClick={() => degistir(x.anahtar)}>{a ? 'Kapat' : x.dugme}</button>}
          {a && <div className="si-icerik">{x.icerik}</div>}
        </li>; })}
    </ul>
    {!tum && l.length > ILK && <div className="grup-tumu"><button type="button" className="btn2 kucuk birincil cerceve" onClick={() => setTum(true)}>Tümünü Göster ({l.length})</button></div>}
  </section>;
}

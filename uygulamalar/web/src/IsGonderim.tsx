import { useEffect, useRef, useState } from 'react';
import { oturumSinyali, type Ben } from './api';
import { dosyaEt } from './bicim';
import { isEmriAdli } from './Yazim';
import { disAc, ihbaraGit, konumaGit } from './DosyaBag';
import { KART_HEDEFI } from './kartHedefleri';
import { kartiGoster } from './Bugun';
import { SonTarih } from './SonTarih';

/**
 * SDL-3 (CEO 31.12.2026): "İş kime gitti?" görünürlüğü. Yeni basamak, onay ya da kontrol eklemez.
 * IsGittiIletisi: işlem başka makama iş gönderdiyse (yanıttaki gonderildi, api.ts 'is-gonderildi' olayı) ekranın altında birkaç saniye yeşil ileti.
 * IsBildirimKartlari: kişiye yeni iş düştüğünde sağ altta kalıcı bildirim kartı; × ile kapatılana kadar kalır (kapatılan kartlar tarayıcıda hatırlanır).
 * Kaynak: 20 saniyede bir GET /is/yeni (mevcut bildirim kayıtları; yoklama bekleme göstergesini tetiklememek için doğrudan fetch). Kişinin kendi işlemiyle kendi başka rolüne düşen iş (demo ikizliği) yanıttan gelir.
 */
export interface Gonderilen { rol: string; kisi: string | null; baslik: string; kart?: string; tur?: string; dosyaNo?: string | null; yat?: string | null; bende?: boolean; benimRolum?: string | null }
interface YeniIs { /** K35: dış kullanıcıda işlem bekleyen bildirim */ islem?: boolean; /** U2-003 (K37): onay kartı */ onay?: boolean; /** U2-005 (K37): dış kullanıcının bekleyen onayı */ onayTalebi?: string; kimlik: string; zaman: string; kart?: string; tur?: string; /** K32: kartın nesnesi ihbar (talep) ise kimliği */ talep?: string; baslik: string; dosyaNo: string | null; yat: string | null; gonderen?: { rol: string | null; ad: string | null } | null; digerRol?: string | null; /** SDE-2: süresi yaklaşan işin hatırlatması (son tarih) */ sonTarih?: string; /** K34: dış kullanıcıda açılacak iş emri ve dosya */ isEmri?: string | null; dosyaKimlik?: string | null }

const SURE_MS = 7000;
const YOKLAMA_MS = 20_000;
const GORUNEN = 3;
const DEPO = 'yatonet_is_bildirim_kapali';
/** Başlıktaki dosya numarası ayrı satırda yazıldığından başlıktan çıkarılır ("LGM-2026-11-0002 · Keşif İş Emri Onayı" → "Keşif İş Emri Onayı"). */
const isAdi = (b0: string) => { const b = isEmriAdli(b0); return b.replace(/^LGM-\d{4}-\d{2}-\d{4}(\s*\([^)]*\))?\s*·\s*/, '').trim() || b; }; // İŞE-1: iş emri eki yerine tür adı
const kime = (g: Gonderilen) => (g.kisi ? `${g.rol} (${g.kisi})` : g.rol);

const kapaliOku = (): string[] => { try { const l = JSON.parse(localStorage.getItem(DEPO) ?? '[]') as unknown; return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
const kapaliYaz = (l: string[]) => { try { localStorage.setItem(DEPO, JSON.stringify(l.slice(-300))); } catch { /* depolama kapalı */ } };

/** Bugün kartındaki düğmeyle aynı hedef: kart türünün sayfası ve bölümü, yoksa dosya, yoksa Bugün'deki kart. Dış kullanıcıda dosya ya da Bildirimler. */
function iseGit(x: YeniIs, lgm = true) {
  // K34 (U1-056): dış kullanıcıda kart arama sayfasına (çıkmaz) gitmez; çözüm ortağında iş emri, yat sahibinde dosya özeti, diğerlerinde ana ekran açılır.
  // U2-005 (K37): yat sahibinin onay bildirimi onay ekranını doğrudan açar.
  if (!lgm && x.onayTalebi && !x.isEmri) { disAc({ onay: x.onayTalebi }); return; }
  if (!lgm) { if (x.isEmri || x.dosyaKimlik) disAc({ isEmri: x.isEmri ?? null, dosya: x.dosyaKimlik ?? null }); else window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' })); return; }
  // U2-025 (K37): hatırlatmada kart türü gelmez; başlıktaki iş adı bir kart hedefine karşılık geliyorsa (ör. Fatura ve Tahsilat) hedef ekran doğrudan açılır.
  const tur = x.tur ?? Object.keys(KART_HEDEFI).filter((k) => isAdi(x.baslik).startsWith(k)).sort((a, b) => b.length - a.length)[0];
  if (x.sonTarih && x.kart && !(tur && KART_HEDEFI[tur]?.[0] === 'dosya')) { window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' })); kartiGoster(x.kart, 5000); return; } // SDE-2: hatırlatma Bugün'deki kartı açar
  // U2-003 (K37): onay kartı (ödeme talimatı, parasal onay vb.) onay düğmeleriyle Bugün'de açılır; sayfa ya da liste ekranına gitmez.
  if (x.onay && x.kart) { window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' })); kartiGoster(x.kart, 6000); return; }
  if (x.talep) { ihbaraGit(x.talep); return; } // K32: açılış kontrolü kartı ihbar ekranını doğrudan açar
  const h = tur ? KART_HEDEFI[tur] : undefined;
  // K32 (çift gezinme): kartın nesnesinden dosya bulunamazsa (fatura, keşif paketi, hakediş) başlıktaki dosya numarası kullanılır; düğme doğrudan işin bölümünü açar.
  const no = x.dosyaNo ?? /^LGM-\d{4}-\d{2}-\d{4}/.exec(x.baslik)?.[0] ?? null;
  if (h && (h[0] !== 'dosya' || no)) { konumaGit(h[0], h[1], no); return; }
  if (no) { window.dispatchEvent(new CustomEvent('dosya-git', { detail: no })); return; }
  if (x.kart) { window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'ana' })); kartiGoster(x.kart); return; }
  window.dispatchEvent(new CustomEvent('sayfa-git', { detail: 'bildirim' }));
}

/** K32 (U1-005): dış kullanıcıya iç rol ve iş adı gösterilmez; yalnız nazik teşekkür iletisi. */
export function IsGittiIletisi({ ben }: { ben?: Ben }) {
  const dis = Boolean(ben && ben.grup !== 'LGM İç Rolü');
  const [l, setL] = useState<(Gonderilen[] & { yol?: string; karar?: unknown }) | null>(null);
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<Gonderilen[] & { yol?: string; karar?: unknown }>).detail; if (Array.isArray(d) && d.length) setL(d); };
    window.addEventListener('is-gonderildi', f); return () => window.removeEventListener('is-gonderildi', f);
  }, []);
  useEffect(() => { if (!l) return undefined; const z = setTimeout(() => setL(null), SURE_MS + (l.length - 1) * 1500); return () => clearTimeout(z); }, [l]);
  if (!l) return null;
  // U5-Y10 (K40): çözüm ortağına (firma, tedarikçi) müşteri kalıbı değil saygılı ve net iş ortağı dili.
  const ortak = ben?.grup === 'İş Birliği Firması' || ben?.grup === 'Tedarikçi';
  // U6-Y04 (K42): müşteri (yat sahibi, sigorta) onay ya da karar verdiyse "talebiniz iletildi" değil onaya uygun nazik teşekkür.
  const kararMi = (l.yol ?? '').endsWith('/karar');
  const musteriMetni = kararMi ? (l.karar === 'Reddet' ? 'Kararınız iletildi; teşekkür ederiz.' : 'Onayınız için teşekkür ederiz.') : 'Teşekkür ederiz, talebiniz iletildi.';
  if (dis) return <div className="is-gitti" role="status" aria-live="polite" onClick={() => setL(null)}><span>{ortak ? 'İşleminiz LGM’ye iletildi; teşekkür ederiz.' : musteriMetni}</span></div>;
  return <div className="is-gitti" role="status" aria-live="polite" onClick={() => setL(null)}>
    {l.length === 1 ? <span>İş gitti: <b>{kime(l[0]!)}</b> · {isAdi(l[0]!.baslik)}</span>
      : <><span>İş gitti ({l.length}):</span><ul>{l.map((g, n) => <li key={n}><b>{kime(g)}</b> · {isAdi(g.baslik)}</li>)}</ul></>}
  </div>;
}

export function IsBildirimKartlari({ ben }: { ben: Ben }) {
  const lgm = ben.grup === 'LGM İç Rolü';
  const [l, setL] = useState<YeniIs[]>([]);
  const son = useRef<string | null>(null);
  const ekle = (yeni: YeniIs[]) => { const kapali = new Set(kapaliOku()); setL((o) => { const var0 = new Set(o.map((x) => x.kimlik)); const e = yeni.filter((x) => !var0.has(x.kimlik) && !kapali.has(x.kimlik)); return e.length ? [...e, ...o] : o; }); };
  useEffect(() => {
    let dur = false;
    const sor = () => { if (document.hidden) return; void fetch(`/api/is/yeni${son.current ? `?son=${encodeURIComponent(son.current)}` : ''}`, { credentials: 'same-origin', signal: oturumSinyali() /* P-6 */ }).then((y) => (y.ok ? y.json() as Promise<{ simdi: string; isler: YeniIs[] }> : Promise.reject(new Error(String(y.status))))).then((r) => { if (dur) return; son.current = r.simdi; ekle(r.isler); }).catch(() => { /* yoklama sessizdir; sonraki turda yeniden denenir */ }); };
    sor(); const z = setInterval(sor, YOKLAMA_MS);
    const g = () => { if (!document.hidden) sor(); }; document.addEventListener('visibilitychange', g);
    return () => { dur = true; clearInterval(z); document.removeEventListener('visibilitychange', g); };
  }, []);
  // Kendi işlemiyle kendi başka rolüne düşen iş: sunucu bu kişiye bildirim yazmaz; kart yanıttan oluşturulur.
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<Gonderilen[]>).detail; if (!Array.isArray(d)) return;
      ekle(d.filter((g) => g.bende && g.kart).map((g) => ({ kimlik: `kendi:${g.kart}:${g.rol}`, zaman: new Date().toISOString(), kart: g.kart, tur: g.tur, baslik: g.baslik, dosyaNo: g.dosyaNo ?? null, yat: g.yat ?? null, gonderen: null, digerRol: g.benimRolum ?? g.rol }))); };
    window.addEventListener('is-gonderildi', f); return () => window.removeEventListener('is-gonderildi', f);
  }, []);
  // SDE-2 A (CEO 01.01.2027): iş hatırlatması ekran ortasında değil burada, kalıcı kart olarak (Hatirlatma.tsx "is-hatirlatma" olayı); toplantı hatırlatması ortadaki kutuda kalır.
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<{ anahtar: string; baslik: string; zaman: string; kart?: string }[]>).detail; if (!Array.isArray(d)) return;
      ekle(d.map((x) => ({ kimlik: `hat:${x.anahtar}`, zaman: new Date().toISOString(), kart: x.kart, baslik: x.baslik, dosyaNo: /^LGM-\d{4}-\d{2}-\d{4}/.exec(x.baslik)?.[0] ?? null, yat: null, sonTarih: x.zaman }))); };
    window.addEventListener('is-hatirlatma', f); return () => window.removeEventListener('is-hatirlatma', f);
  }, []);
  const kapat = (id: string) => { kapaliYaz([...kapaliOku().filter((x) => x !== id), id]); setL((o) => o.filter((x) => x.kimlik !== id)); };
  // K33 (U1-021): işi biten (kartı kapanan) iş kendiliğinden listeden kalkar; yoklamayla aynı aralıkta sorulur.
  // K34: dış kullanıcıda da ilgili iş ya da onay bitince (iş emri kabulü, onay, fatura girişi, teslim) kart kalkar; sunucu işi biten bildirimleri döner.
  useEffect(() => {
    if (lgm) return undefined;
    const bl = l.map((x) => x.kimlik).filter((x) => /^[0-9a-f-]{36}$/i.test(x)); if (!bl.length) return undefined;
    const sor = () => void fetch('/api/is/acik', { method: 'POST', credentials: 'same-origin', signal: oturumSinyali() /* P-6 */, headers: { 'content-type': 'application/json', 'x-yatonet': '1' }, body: JSON.stringify({ bildirimler: bl }) })
      .then((y) => (y.ok ? y.json() as Promise<{ biten?: string[] }> : Promise.reject(new Error(String(y.status)))))
      .then((r) => { const biten = r.biten ?? []; if (biten.length) { kapaliYaz([...kapaliOku(), ...biten]); setL((o) => o.filter((x) => !biten.includes(x.kimlik))); } })
      .catch(() => { /* sessiz; sonraki turda yeniden */ });
    const z = setInterval(sor, YOKLAMA_MS); const ilk = setTimeout(sor, 3000); return () => { clearInterval(z); clearTimeout(ilk); };
  }, [l.map((x) => x.kimlik).join(','), lgm]);
  useEffect(() => {
    const kartlar = l.map((x) => x.kart).filter((x): x is string => Boolean(x && /^[0-9a-f-]{36}$/i.test(x)));
    if (!lgm || !kartlar.length) return undefined;
    const sor = () => void fetch('/api/is/acik', { method: 'POST', credentials: 'same-origin', signal: oturumSinyali() /* P-6 */, headers: { 'content-type': 'application/json', 'x-yatonet': '1' }, body: JSON.stringify({ kartlar }) })
      .then((y) => (y.ok ? y.json() as Promise<{ acik: string[] }> : Promise.reject(new Error(String(y.status)))))
      .then((r) => { const acik = new Set(r.acik); const biten = l.filter((x) => x.kart && kartlar.includes(x.kart) && !acik.has(x.kart)).map((x) => x.kimlik); if (biten.length) { kapaliYaz([...kapaliOku(), ...biten]); setL((o) => o.filter((x) => !biten.includes(x.kimlik))); } })
      .catch(() => { /* sessiz; sonraki turda yeniden */ });
    const z = setInterval(sor, YOKLAMA_MS); const ilk = setTimeout(sor, 3000); return () => { clearInterval(z); clearTimeout(ilk); };
  }, [l.map((x) => x.kimlik).join(','), lgm]);
  // K33 (U1-076, U1-021): masaüstünde tek, daraltılabilir yığın; yeni iş gelince 8 saniye açık kalır, sonra sağ altta küçük sayaç düğmesine iner (içerik örtülmez).
  // K35 (U1-021): telefonda rozet sayfanın üstünde akış içinde durur (yüzmez, düğme örtmez); liste kendiliğinden açılmaz, dokununca altında açılır.
  const [acik, setAcik] = useState(false); const enYeni = l[0]?.kimlik;
  // U2-005 (K37): dış kullanıcıda liste kendiliğinden açılmaz; sağ altta yalnız küçük sayaç durur, sayfadaki İndir düğmeleri örtülmez.
  useEffect(() => { if (!enYeni || !lgm || window.matchMedia?.('(max-width: 760px)').matches) return undefined; setAcik(true); const z = setTimeout(() => setAcik(false), 8000); return () => clearTimeout(z); }, [enYeni]);
  useEffect(() => { document.body.classList.toggle('ib-var', l.length > 0); return () => document.body.classList.remove('ib-var'); }, [l.length > 0]);
  // K35 (CEO 02.01.2027): dış kullanıcıda sayaç yalnız işlem bekleyen bildirimleri sayar; liste açılınca bilgi bildirimleri görülmüş (okunmuş) sayılır ve sonraki yoklamada kalkar.
  useEffect(() => { if (lgm || !acik) return; const bilgi = l.filter((x) => !x.islem).map((x) => x.kimlik); if (bilgi.length) void fetch('/api/bildirimler/gorulen', { method: 'POST', credentials: 'same-origin', signal: oturumSinyali() /* P-6 */, headers: { 'content-type': 'application/json', 'x-yatonet': '1' }, body: JSON.stringify({ kimlikler: bilgi }) }).catch(() => {}); }, [acik, lgm, l.map((x) => x.kimlik).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const islemSay = lgm ? l.length : l.filter((x) => x.islem).length; const sayac = islemSay || l.length;
  if (!l.length) return null;
  const etiket = lgm ? 'Yeni İş' : 'Yeni Bildirim';
  const baslikYaz = (x: YeniIs) => [isAdi(x.baslik), x.dosyaNo ? dosyaEt(x.dosyaNo, x.yat) : null].filter(Boolean).join(' · ');
  const fazla = l.length - GORUNEN;
  return <div className={`is-bildirim-yigin${acik ? ' acik' : ''}`}>
    <button type="button" className="ib-hap" aria-expanded={acik} onClick={() => setAcik(!acik)}>
      <span className="ib-sayac">{sayac}</span><span className="ib-hap-metin">{etiket}</span><span className="ib-hap-son">{baslikYaz(l[0]!)}</span><span className="ib-ok" aria-hidden="true">{acik ? '▾' : '▴'}</span></button>
    {acik && <div className="ib-liste">
      {l.slice(0, GORUNEN).map((x) => <div key={x.kimlik} className="is-bildirim" role="status" aria-live="polite">
        <div className="ib-ust"><span className="ib-etiket">{x.sonTarih ? 'Hatırlatma' : lgm ? 'Yeni İş' : 'Yeni Bildirim'}</span>
          <button type="button" className="ib-kapat" aria-label="Bildirimi Kapat" onClick={() => kapat(x.kimlik)}><span aria-hidden="true">×</span></button></div>
        <div className="ib-baslik">{isAdi(x.baslik)}</div>
        {x.dosyaNo && <div className="ib-satir ib-dosya">{dosyaEt(x.dosyaNo, x.yat)}</div>}
        {x.sonTarih && <div className="ib-satir"><SonTarih zaman={x.sonTarih} kucuk /></div>}
        {x.sonTarih ? null : x.digerRol ? <div className="ib-satir">Sizin diğer rolünüz: <b>{x.digerRol}</b></div>
          : lgm && <div className="ib-satir">Gönderen: {x.gonderen ? [x.gonderen.rol, x.gonderen.ad ? (x.gonderen.rol ? `(${x.gonderen.ad})` : x.gonderen.ad) : null] /* U1-022: rolsüz parantez yazılmaz */.filter(Boolean).join(' ') || 'LGM' : 'YATONET 360 (otomatik)'}</div>}
        <div className="ib-dugme"><button type="button" className="btn2 kucuk birincil" onClick={() => { setAcik(false); if (!lgm) kapat(x.kimlik); /* K34: dış kullanıcıda açılan bildirim görülmüş sayılır */ iseGit(x, lgm); }}>{lgm ? 'İşe Git' : x.onayTalebi && !x.isEmri ? 'İncele ve Onayla' : x.isEmri ? 'İş Emrini Aç' : x.dosyaKimlik ? 'Dosyayı Aç' : 'Ana Sayfaya Git'}</button></div>
      </div>)}
      {fazla > 0 && <button type="button" className="btn2 kucuk birincil cerceve ib-fazla" onClick={() => { setAcik(false); window.dispatchEvent(new CustomEvent('sayfa-git', { detail: lgm ? 'ana' : 'bildirim' })); }}>+{fazla} iş daha</button>}
    </div>}
  </div>;
}

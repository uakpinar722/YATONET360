import { Children, cloneElement, isValidElement, useState, type ReactElement, type ReactNode, type TableHTMLAttributes, Fragment } from 'react';

/**
 * CEO 11.12.2026: programdaki tabloların tamamında sıralama. Başlığa tıklanınca o sütuna göre artan, ikinci tıklamada azalan sıralar.
 * Hücre değeri öğe ağacından okunur (metin, Rozet "c", DosyaBag "no"); tarih (gg.aa.yyyy [ss:dd]), sayı ve tutar sayısal, metin Türkçe harf sırasıyla karşılaştırılır.
 * Satırlar React öğesi olarak yeniden sıralanır (DOM'a doğrudan dokunulmaz). thead / tbody bulunmayan veya boş başlıklı sütun sıralanmaz.
 */
type Oge = ReactElement<{ children?: ReactNode; [k: string]: unknown }>;
function metin(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(metin).join(' ');
  if (isValidElement(n)) { const p = (n as Oge).props; return [p.children !== undefined ? metin(p.children) : '', typeof p.c === 'string' ? p.c : '', typeof p.no === 'string' ? p.no : ''].join(' ').trim(); }
  return '';
}
const TARIH = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/;
function anahtar(s: string): { tur: 0 | 1 | 2; d: number | string } {
  const t = s.trim(); if (!t || t === '—' || t === '---') return { tur: 2, d: '' };
  const m = TARIH.exec(t); if (m) return { tur: 0, d: Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!, +(m[4] ?? 0), +(m[5] ?? 0)) };
  const sayi = /^[%€]?\s*-?[\d.]+(,\d+)?\s*(EUR|TL|%|Gün|Saat|dk|MB|kg|m)?$/iu.test(t) ? Number(t.replace(/[^\d,-]/g, '').replace(',', '.')) : NaN;
  if (!Number.isNaN(sayi)) return { tur: 0, d: sayi };
  return { tur: 1, d: t.toLocaleLowerCase('tr-TR') };
}
/** CEO 14.12.2026: öncelik sütunu harf sırasıyla değil ölçekle (K-153) sıralanır: Kritik, Yüksek, Normal, Planlı. */
const ONCELIK_SIRA = ['kritik', 'yüksek', 'normal', 'planlı'];
function karsilastir(a: string, b: string): number {
  const oa = ONCELIK_SIRA.indexOf(a.trim().toLocaleLowerCase('tr-TR')), ob = ONCELIK_SIRA.indexOf(b.trim().toLocaleLowerCase('tr-TR'));
  if (oa >= 0 && ob >= 0) return oa - ob;
  const x = anahtar(a), y = anahtar(b);
  if (x.tur !== y.tur) return x.tur - y.tur; // boş değerler sonda
  return typeof x.d === 'number' && typeof y.d === 'number' ? x.d - y.d : String(x.d).localeCompare(String(y.d), 'tr');
}

/** Sayfalı tabloda sıralama tüm veride yapılmalıdır: onSirala verilirse STablo satırları kendisi sıralamaz, sütun ve yönü üst bileşene bildirir. */
export type Sira = { i: number; yon: 1 | -1 } | null;
const anaSatir = (r: Oge): Oge | null => { const ilk = Children.toArray(r.props.children)[0] as Oge | undefined; return ilk && isValidElement(ilk) && ilk.type === 'tr' ? ilk : null; };
export function STablo({ children, onSirala, sira, ...p }: TableHTMLAttributes<HTMLTableElement> & { onSirala?: (s: Sira) => void; sira?: Sira }) {
  const [ic, setIc] = useState<Sira>(null); const s = onSirala ? (sira ?? null) : ic; const setS = (x: Sira) => (onSirala ? onSirala(x) : setIc(x));
  const parca = Children.toArray(children) as Oge[];
  const thead = parca.find((c) => isValidElement(c) && c.type === 'thead'); const tbody = parca.find((c) => isValidElement(c) && c.type === 'tbody');
  const baslikSatiri = thead ? (Children.toArray(thead.props.children)[0] as Oge | undefined) : undefined;
  const satirlar = tbody ? (Children.toArray(tbody.props.children) as Oge[]) : [];
  if (!thead || !tbody || !baslikSatiri || (satirlar.length < 2 && !onSirala) || !satirlar.every((r) => isValidElement(r) && (r.type === 'tr' || (r.type === Fragment && anaSatir(r) !== null)))) return <table {...p}>{children}</table>;
  const basliklar = Children.toArray(baslikSatiri.props.children) as Oge[];
  const yeniBaslik = cloneElement(baslikSatiri, {}, basliklar.map((th, i) => {
    const et = metin(th.props.children); if (!et) return th;
    const aktif = s?.i === i; const sonraki = () => setS(aktif ? { i, yon: (s!.yon * -1) as 1 | -1 } : { i, yon: 1 });
    return cloneElement(th, { key: th.key ?? i, className: `${(th.props.className as string | undefined) ?? ''} siralanir${aktif ? ' aktif' : ''}`.trim(), 'aria-sort': aktif ? (s!.yon === 1 ? 'ascending' : 'descending') : 'none', tabIndex: 0, title: `${et} sütununa göre sırala`,
      onClick: sonraki, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sonraki(); } } },
      <>{th.props.children}<span className="sira-ok" aria-hidden="true">{aktif ? (s!.yon === 1 ? ' ▲' : ' ▼') : ' ↕'}</span></>);
  }));
  // CEO 16.12.2026: satır ve altında açılan form satırı (Fragment) birlikte sıralanır; değer ilk satırdan okunur.
  const hucre = (r: Oge, i: number) => { const tr = r.type === Fragment ? anaSatir(r)! : r; return metin((Children.toArray(tr.props.children)[i] as ReactNode) ?? ''); };
  const sirali = s && !onSirala ? [...satirlar].sort((a, b) => karsilastir(hucre(a, s.i), hucre(b, s.i)) * s.yon) : satirlar;
  return <table {...p}>{parca.map((c) => (c === thead ? cloneElement(thead, { key: 'thead' }, yeniBaslik) : c === tbody ? cloneElement(tbody, { key: 'tbody' }, sirali) : c))}</table>;
}

/** CEO 15.12.2026: liste tablolarında durum rozeti rengi; anlamı açık olmayan değer lacivert (nötr) kalır. */
const YESIL = ['onaylandı', 'onaylı', 'kapandı', 'kapalı', 'tamamlandı', 'karşılandı', 'kabul', 'uygun', 'aktif', 'etkin', 'hazır', 'ödendi', 'teyitli', 'tanımlı', 'yürürlükte', 'serbest bırakıldı', 'doğrulandı', 'evet', 'var', 'sonuçlandı', 'tahsil edildi', 'mutabık'];
const SARI = ['bekliyor', 'bekleniyor', 'onayda', 'taslak', 'açık', 'talep', 'incelemede', 'kontrol bekliyor', 'koşullu kabul', 'sürüyor', 'değerlendirilmedi', 'yanıtsız', 'hazırlanıyor', 'işlemde', 'planlandı', 'gönderildi', 'teyit bekleniyor', 'kısmi kabul', 'kısmi'];
const KIRMIZI = ['reddedildi', 'ret', 'başarısız', 'gecikti', 'gecikmiş', 'karantina', 'etkin değil', 'eksik', 'eksik set', 'uygun değil', 'iptal', 'iptal edildi', 'süresi doldu', 'hata', 'iade edildi', 'tanımsız', 'kritik', 'hayır', 'bant dışı', 'itiraz edildi'];
export function durumRenk(d: string | null | undefined): string {
  const k = (d ?? '').trim().toLocaleLowerCase('tr-TR');
  return YESIL.includes(k) ? 'yesil' : SARI.includes(k) ? 'sari' : KIRMIZI.includes(k) ? 'kirmizi' : 'lac';
}

/** Tüm veriyi sütun değerine göre sıralar (sayfalı tablolar için); deger satırın i. sütun metnini verir. */
export function veriSirala<T>(l: T[], s: Sira, deger: (x: T, i: number) => string): T[] {
  return s ? [...l].sort((a, b) => karsilastir(deger(a, s.i), deger(b, s.i)) * s.yon) : l;
}

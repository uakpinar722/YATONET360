import { yerel } from './ceviri';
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
/**
 * CEO 18.12.2026: son sütun "İşlem" ise işlem alanı (form, gerekçe, düğmeler) kaydın altında tam genişlikte ayrı satıra iner;
 * diğer sütunlar rahatlar. İşlem hücresi boş olan kayıtta alt satır çıkmaz. Zebra, kayıt ve işlem satırı birlikte boyanır.
 */
/** TBL-S1: hücrede veri giriş alanı var mı. */
function girdiVar(n: ReactNode): boolean {
  if (Array.isArray(n)) return n.some(girdiVar);
  if (!isValidElement(n)) return false;
  const o = n as Oge; if (o.type === 'input' || o.type === 'select' || o.type === 'textarea') return true;
  return o.props.children !== undefined && girdiVar(o.props.children as ReactNode);
}
/** ISA-1: hücrede düğme var mı (button, btn2 sınıflı bağlantı; içeriği bilinmeyen bileşen düğme sayılır). */
function dugmeVar(n: ReactNode): boolean {
  if (Array.isArray(n)) return n.some(dugmeVar);
  if (!isValidElement(n)) return false;
  const o = n as Oge; const t = o.type;
  if (typeof t !== 'string') return t !== Fragment || dugmeVar(o.props.children as ReactNode);
  if (t === 'button' || (t === 'a' && /\bbtn2?\b/.test(String(o.props.className ?? '')))) return true;
  return o.props.children !== undefined && dugmeVar(o.props.children as ReactNode);
}
function islemAyir(baslikSatiri: Oge, satirlar: Oge[]): { baslik: Oge; satirlar: Oge[] } | null {
  const ths = Children.toArray(baslikSatiri.props.children) as Oge[]; const son = ths.length - 1;
  // TBL-S1 (CEO 24.12.2026): son sütun İşlem ya da veri girişi (input, select, textarea) içeriyorsa satırın altına ayrı satır olarak iner; başlığı etiket olur.
  const et = metin(ths[son]!.props.children).replace(/[↕▲▼]/g, '').trim();
  const sonHucre = (s: Oge) => { const tr = s.type === Fragment ? anaSatir(s) : s; return tr ? (Children.toArray(tr.props.children) as ReactNode[])[son] : undefined; };
  // ISA-1 (CEO 31.12.2026): başlığı boş veya "İşlem/İşlemler" olan son sütunda düğme varsa (tek ya da çok düğme) işlem de alt satıra iner; düğmeler yan yana, ortada.
  const dugmeSutunu = (et === '' || /^İşlem(ler)?$/u.test(et)) && satirlar.some((s) => dugmeVar(sonHucre(s)));
  if (son < 1 || (et !== 'İşlem' && !dugmeSutunu && !satirlar.some((s) => girdiVar(sonHucre(s))))) return null;
  const bol = (tr: Oge, cift: boolean, k: string): Oge[] => {
    const tds = Children.toArray(tr.props.children) as Oge[]; const td = tds[son];
    const cls = `${(tr.props.className as string | undefined) ?? ''}${cift ? ' cift' : ''}`;
    if (tds.length !== ths.length || !td || !isValidElement(td)) return [cloneElement(tr, { key: k, className: cls.trim() || undefined })];
    const ic = td.props.children; const bos = Children.toArray(ic).length === 0;
    const ana = cloneElement(tr, { key: k, className: `${cls} ${bos ? '' : 'islemli'}`.trim() || undefined }, tds.slice(0, son));
    return bos ? [ana] : [ana, <tr key={`${k}-islem`} className={`islem-satiri${cift ? ' cift' : ''}`}><td colSpan={son} data-ad="İşlem" className={(td.props.className as string | undefined) ?? undefined}><div className={`islem-ic${girdiVar(ic) ? '' : ' yalniz-dugme'}`}>{!/^İşlem(ler)?$/u.test(et) && et && <span className="islem-et">{et}</span>}{ic}</div></td></tr>];
  };
  const yeni = satirlar.flatMap((s, i) => {
    const cift = i % 2 === 1; const k = String(s.key ?? i);
    if (s.type === 'tr') return bol(s, cift, k);
    if (s.type === Fragment) { const parca = Children.toArray(s.props.children) as Oge[]; return parca.flatMap((x, j) => (j === 0 && isValidElement(x) && x.type === 'tr' ? bol(x, cift, `${k}-${j}`) : isValidElement(x) && x.type === 'tr' ? [cloneElement(x, { key: `${k}-${j}`, className: `${(x.props.className as string | undefined) ?? ''}${cift ? ' cift' : ''}`.trim() || undefined })] : [x])); }
    return [s];
  });
  return { baslik: cloneElement(baslikSatiri, {}, ths.slice(0, son)), satirlar: yeni };
}

/** DSY-S2 (CEO 24.12.2026): 8 ve daha çok satırlı tabloda başlık oklarına ek olarak "Sırala" kutusu; kendi sıralama kutusu olan ekran kutu={false} verir. */
const KUTU_ESIGI = 8;
/** TBL-1 (CEO 30.12.2026): bütün satırlarında değeri boş, "—", "–", "-" veya "---" olan sütun (başlık ve hücreler) gizlenir. Birleşik hücre (colSpan) veya alt satırlı (Fragment) tabloda dokunulmaz. */
const BOS = /^(|—|–|-|---)$/;
const ETKILESIMLI = new Set(['input', 'select', 'textarea', 'button']);
/** Hücre ağacında giriş alanı veya düğme var mı (yalnız doğrudan DOM öğeleri; bileşenler içeriği bilinmediği için dolu sayılır). */
function etkilesimli(n: ReactNode): boolean {
  if (Array.isArray(n)) return n.some(etkilesimli);
  if (!isValidElement(n)) return false;
  const t = (n as Oge).type; if (typeof t === 'string' ? ETKILESIMLI.has(t) : true) return true;
  return etkilesimli((n as Oge).props.children);
}
function bosSutunlariAt(baslik: Oge, satirlar: Oge[]): { baslik: Oge; satirlar: Oge[] } {
  if (!satirlar.length || satirlar.some((r) => !isValidElement(r) || r.type !== 'tr')) return { baslik, satirlar };
  const bh = Children.toArray(baslik.props.children) as Oge[]; const hucreler = satirlar.map((r) => Children.toArray(r.props.children) as Oge[]);
  if ([bh, ...hucreler].some((l) => l.some((c) => isValidElement(c) && Number((c as Oge).props.colSpan ?? 1) > 1)) || hucreler.some((l) => l.length !== bh.length)) return { baslik, satirlar };
  // CEO 31.12.2026: içinde giriş alanı (input, select, textarea, düğme) olan sütun boş sayılmaz (firma teklifindeki Miktar sütunu gizleniyordu).
  const bos = bh.map((_, i) => hucreler.every((l) => !etkilesimli(l[i]) && BOS.test(metin(l[i]).trim())));
  if (!bos.some(Boolean) || bos.every(Boolean)) return { baslik, satirlar };
  return { baslik: cloneElement(baslik, {}, bh.filter((_, i) => !bos[i])), satirlar: satirlar.map((r, n) => cloneElement(r, {}, hucreler[n]!.filter((_, i) => !bos[i]))) };
}
/** TBL-1: sıralama simgesi (↕) yalnız 5 satırdan uzun tablolarda; kısa listede sıralama anlamsızdır. */
const SIRALAMA_ESIGI = 5;
export function STablo({ children, onSirala, sira, kutu, bosSutunGizle = true, ...p }: TableHTMLAttributes<HTMLTableElement> & { onSirala?: (s: Sira) => void; sira?: Sira; kutu?: boolean; /** TBL-1: false verilirse boş sütun da gösterilir. */ bosSutunGizle?: boolean }) {
  const [ic, setIc] = useState<Sira>(null); const s = onSirala ? (sira ?? null) : ic; const setS = (x: Sira) => (onSirala ? onSirala(x) : setIc(x));
  const parca0 = Children.toArray(children) as Oge[];
  const parca = (() => { if (!bosSutunGizle) return parca0; const th0 = parca0.find((c) => isValidElement(c) && c.type === 'thead'); const tb0 = parca0.find((c) => isValidElement(c) && c.type === 'tbody'); const bs0 = th0 ? (Children.toArray(th0.props.children)[0] as Oge | undefined) : undefined;
    if (!th0 || !tb0 || !bs0) return parca0; const a = bosSutunlariAt(bs0, Children.toArray(tb0.props.children) as Oge[]); if (a.baslik === bs0) return parca0;
    return parca0.map((c) => (c === th0 ? cloneElement(th0, {}, a.baslik) : c === tb0 ? cloneElement(tb0, {}, a.satirlar) : c)); })();
  const thead = parca.find((c) => isValidElement(c) && c.type === 'thead'); const tbody = parca.find((c) => isValidElement(c) && c.type === 'tbody');
  const baslikSatiri = thead ? (Children.toArray(thead.props.children)[0] as Oge | undefined) : undefined;
  const satirlar = tbody ? (Children.toArray(tbody.props.children) as Oge[]) : [];
  const uygun = Boolean(thead && tbody && baslikSatiri) && satirlar.every((r) => isValidElement(r) && (r.type === 'tr' || (r.type === Fragment && anaSatir(r) !== null)));
  const islemli = (bs: Oge, ss: Oge[]) => { const a = islemAyir(bs, ss); return a ? { ...a, sinif: `${(p.className as string | undefined) ?? ''} islem-alt`.trim() } : { baslik: bs, satirlar: ss, sinif: p.className }; };
  if (!uygun || (satirlar.length <= SIRALAMA_ESIGI && !onSirala)) {
    if (!uygun || !thead || !tbody || !baslikSatiri) return <table {...p}>{children}</table>;
    const a = islemli(baslikSatiri, satirlar);
    return <table {...p} className={a.sinif}>{parca.map((c) => (c === thead ? cloneElement(thead, { key: 'thead' }, a.baslik) : c === tbody ? cloneElement(tbody, { key: 'tbody' }, a.satirlar) : c))}</table>;
  }
  if (!thead || !tbody || !baslikSatiri) return <table {...p}>{children}</table>;
  const basliklar = Children.toArray(baslikSatiri.props.children) as Oge[];
  const yeniBaslik = cloneElement(baslikSatiri, {}, basliklar.map((th, i) => {
    const et = metin(th.props.children); if (!et || (th.props as Record<string, unknown>)['data-sirasiz']) return th; // K27: data-sirasiz sütunu (ör. Aç düğmesi) sıralanmaz
    const aktif = s?.i === i; const sonraki = () => setS(aktif ? { i, yon: (s!.yon * -1) as 1 | -1 } : { i, yon: 1 });
    return cloneElement(th, { key: th.key ?? i, className: `${(th.props.className as string | undefined) ?? ''} siralanir${aktif ? ' aktif' : ''}`.trim(), 'aria-sort': aktif ? (s!.yon === 1 ? 'ascending' : 'descending') : 'none', tabIndex: 0, title: `${et} sütununa göre sırala`,
      onClick: sonraki, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sonraki(); } } },
      <>{th.props.children}<span className="sira-ok" aria-hidden="true">{aktif ? (s!.yon === 1 ? ' ▲' : ' ▼') : ' ↕'}</span></>);
  }));
  // CEO 16.12.2026: satır ve altında açılan form satırı (Fragment) birlikte sıralanır; değer ilk satırdan okunur.
  const hucre = (r: Oge, i: number) => { const tr = r.type === Fragment ? anaSatir(r)! : r; return metin((Children.toArray(tr.props.children)[i] as ReactNode) ?? ''); };
  const sirali = s && !onSirala ? [...satirlar].sort((a, b) => karsilastir(hucre(a, s.i), hucre(b, s.i)) * s.yon) : satirlar;
  const a = islemli(yeniBaslik, sirali);
  // U2-039 (K37): düğme sütunu (data-sirasiz, ör. Aç) sıralama listesinde de yer almaz ("Aç (Artan/Azalan)" kalktı).
  const secenek = basliklar.map((th, i) => ({ i, et: metin(th.props.children), sirasiz: Boolean((th.props as Record<string, unknown>)['data-sirasiz']) })).filter((x) => x.et && !x.sirasiz);
  const kutuVar = kutu !== false && satirlar.length >= KUTU_ESIGI && secenek.length > 0;
  const tablo = <table {...p} className={a.sinif}>{parca.map((c) => (c === thead ? cloneElement(thead, { key: 'thead' }, a.baslik) : c === tbody ? cloneElement(tbody, { key: 'tbody' }, a.satirlar) : c))}</table>;
  if (!kutuVar) return tablo;
  return <><label className="tablo-sirala"><span>Sırala</span><select value={s ? `${s.i}:${s.yon}` : ''} onChange={(e) => { const [i, y] = e.target.value.split(':').map(Number); setS(e.target.value ? { i: i!, yon: (y === -1 ? -1 : 1) } : null); }}>
    <option value="">Sıralama Seçiniz</option>{secenek.flatMap((x) => [<option key={`${x.i}:1`} value={`${x.i}:1`}>{`${yerel(x.et)} (${yerel('Artan')})`}</option>, <option key={`${x.i}:-1`} value={`${x.i}:-1`}>{`${yerel(x.et)} (${yerel('Azalan')})`}</option>])}</select></label>{tablo}</>; // P-4 (KLC-1): sütun adı ve yön İngilizce ekranda kütüphaneden
}

/** CEO 15.12.2026: liste tablolarında durum rozeti rengi; anlamı açık olmayan değer lacivert (nötr) kalır.
 *  CEO 30.12.2026: bütün durum rozetleri (kart, liste, rapor) bu renkleri kullanır; durum sözlüğündeki yaygın durumlar listelere eklendi. */
const YESIL = ['onaylandı', 'onaylı', 'kapandı', 'kapalı', 'tamamlandı', 'karşılandı', 'kabul', 'uygun', 'aktif', 'etkin', 'hazır', 'ödendi', 'teyitli', 'tanımlı', 'yürürlükte', 'serbest bırakıldı', 'doğrulandı', 'evet', 'var', 'sonuçlandı', 'tahsil edildi', 'mutabık',
  'uygulandı', 'yanıtlandı', 'verildi', 'işlendi', 'üretimde', 'teslim alındı', 'teslim edildi', 'kabul edildi', 'kesin', 'uzlaştırıldı', 'sağlandı', 'sipariş onaylandı', 'geçerli', 'kapatıldı',
  'yenilendi', 'eşleşti', 'yayında', 'tamam', 'ana kayda bağlandı', 'geçti', 'başarılı', 'imzalandı', 'teyit edildi', 'gönderim tamam'];
const SARI = ['bekliyor', 'bekleniyor', 'onayda', 'taslak', 'açık', 'talep', 'incelemede', 'kontrol bekliyor', 'koşullu kabul', 'sürüyor', 'değerlendirilmedi', 'yanıtsız', 'hazırlanıyor', 'işlemde', 'planlandı', 'gönderildi', 'teyit bekleniyor', 'kısmi kabul', 'kısmi',
  'onay bekliyor', 'onay bekleniyor', 'iç onayda', 'kontrolde', 'teyit bekliyor', 'doğrulama bekliyor', 'yanıt bekliyor', 'yanıtınız bekleniyor', 'ödeme bekliyor', 'yönlendirme bekliyor', 'kabul bekliyor',
  'idari işlerde', 'müdürde', 'görüşte', 'ik kontrolünde', 'tid onayında', 'ceo onayında', 'doğrulamada', 'sipariş onayında', 'hukuk görüşünde', 'hazırlık', 'raporda', 'veri bekleniyor',
  'yeni', 'önerildi', 'yenileme önerildi', 'ödeme talimatında', 'yönlendirildi', 'gelen talep', 'değişiklik var', 'kısmi teslim', 'sevk edildi', 'koşullu', 'koşullu onaylı', 'beklemede', 'kontrol ediliyor'];
const KIRMIZI = ['reddedildi', 'ret', 'başarısız', 'gecikti', 'gecikmiş', 'karantina', 'etkin değil', 'eksik', 'eksik set', 'uygun değil', 'iptal', 'iptal edildi', 'süresi doldu', 'hata', 'iade edildi', 'tanımsız', 'kritik', 'hayır', 'bant dışı', 'itiraz edildi',
  'askıda', 'geçici askıda', 'geçersiz', 'kayıp', 'durduruldu', 'iade', 'kabul edilmedi', 'süresi dolmuş', 'reddedilmiş', 'çıkarıldı', 'uygunsuz', 'açık bulgu'];
/** #8 (CEO 30.12.2026): dosya statüsü kendi renk sırasını korur: Kapalı gri, Teknik Kapalı lacivert (durumRenk Kapalı için yeşil verir). */
export const DOSYA_STATU_RENK: Record<string, string> = { 'Açılış Kontrolünde': 'mavi', Aktif: 'yesil', 'Kontrollü Askıda': 'sari', 'Teknik Kapalı': 'lac', Kapalı: 'gri' };
export const dosyaStatuRenk = (s: string | null | undefined): string => DOSYA_STATU_RENK[s ?? ''] ?? durumRenk(s);
export function durumRenk(d: string | null | undefined): string {
  const k = (d ?? '').trim().toLocaleLowerCase('tr-TR');
  return YESIL.includes(k) ? 'yesil' : SARI.includes(k) ? 'sari' : KIRMIZI.includes(k) ? 'kirmizi' : 'lac';
}

/** Tüm veriyi sütun değerine göre sıralar (sayfalı tablolar için); deger satırın i. sütun metnini verir. */
export function veriSirala<T>(l: T[], s: Sira, deger: (x: T, i: number) => string): T[] {
  return s ? [...l].sort((a, b) => karsilastir(deger(a, s.i), deger(b, s.i)) * s.yon) : l;
}

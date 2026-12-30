import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { belgeYukle } from './Kalite';
import { Aciklama, bolumBuyut } from './Aciklama';

/** Listede gösterilen bir fotoğraf: yüklenmiş belge kimliği (sunucu modu) veya seçilmiş dosya (yerel mod). Hatalı yüklemede dosya yeniden denemek için saklanır. */
type Oge = { anahtar: string; ad: string; url?: string; durum: 'yukleniyor' | 'tamam' | 'hata'; hata?: string; dosya?: File };

const FOTO_TURU = /^image\/(jpeg|png|heic)$/i; const FOTO_UZANTI = /\.(jpe?g|png|heic)$/i; // T3-006: sunucunun kabul ettiği türler
/** Seçilen dosya fotoğraf mı (tür veya uzantı). T3-006: talep veya kayıt oluşmadan önce denetlenir. */
export const fotografMi = (f: File) => FOTO_UZANTI.test(f.name) || (!/\.[a-z0-9]+$/i.test(f.name) && FOTO_TURU.test(f.type));

/**
 * FOT-1 (CEO 29.12.2026): ortak fotoğraf listesi; çoklu seçim, sırayla yükleme, dosya başına hata, aynı dosyada "Bu fotoğraf zaten eklendi" (TST2-03 aynı ad
 * numaralanır, aynı içerik 409). Sunucu modu: degerler/degis belge kimlikleridir (taslakta saklanır; çevrimdışı Günlük Kayıt kuyruğu üst bileşende). Yerel mod:
 * dosyalar/dosyalarDegis form gönderilene kadar cihazda tutulur.
 * FOT-2 (CEO 30.12.2026): kare küçük resimler (masaüstünde ~96 px, telefonda ~80 px) sarmalı ızgarada, köşede ×; kaldırma onay ister ve fotoğrafı yalnız bu
 * formdan çıkarır. Küçük resme dokununca büyük önizleme (yetkili belge adresi). Son hücre kesikli "+ Fotoğraf Ekle" kutusu: tıklayınca seçici açılır (çoklu),
 * masaüstünde sürükle-bırak; sınıra gelince kutu kalkar. Başlık "Fotoğraflar · n / sınır" ve isteğe bağlı aynı satırda kanal seçimi (ustEk). Altta tek satır
 * açıklama. Yüklenirken ilerleme, hatada kırmızı kenar, neden ve Tekrar Dene / Kaldır.
 */
export function FotografListesi(p: {
  id: string; etiket?: string; azami?: number; /** Daha önce eklenmiş ve listede gösterilmeyen fotoğraf sayısı (sayaç için). */ mevcut?: number; kamera?: boolean; kabul?: string;
  degerler?: string[]; degis?: (l: string[]) => void; yukle?: (f: File) => Promise<string>; bagTuru?: string; bagKimligi?: string; tur?: string;
  dosyalar?: File[]; dosyalarDegis?: (l: File[]) => void;
  /** Başlık satırında sağda (ör. "Fotoğrafın Geldiği Kanal" seçimi). */ ustEk?: ReactNode;
  /** false: eklenen fotoğraf bu ekrandan çıkarılamaz (× gösterilmez). */ kaldirilabilir?: boolean;
}) {
  const yerel = Boolean(p.dosyalarDegis); const kaldirilabilir = p.kaldirilabilir ?? true;
  const [meta, setMeta] = useState<Record<string, { ad: string; url?: string }>>({}); const [bekleyen, setBekleyen] = useState<Oge[]>([]); const [sor, setSor] = useState(''); const [not_, setNot] = useState('');
  const [onizle, setOnizle] = useState<Oge | null>(null); const [surukle, setSurukle] = useState(false);
  const degerRef = useRef<string[]>(p.degerler ?? []); degerRef.current = p.degerler ?? [];
  const dosyaRef = useRef<File[]>(p.dosyalar ?? []); dosyaRef.current = p.dosyalar ?? [];
  const yerelUrl = useRef(new Map<File, string>()); const secici = useRef<HTMLInputElement>(null);
  useEffect(() => () => { for (const u of yerelUrl.current.values()) URL.revokeObjectURL(u); }, []);
  const urlAl = (f: File) => { let u = yerelUrl.current.get(f); if (!u) { u = URL.createObjectURL(f); yerelUrl.current.set(f, u); } return u; };
  const sayi = (yerel ? dosyaRef.current.length : degerRef.current.length) + (p.mevcut ?? 0);
  const kalan = p.azami ? Math.max(0, p.azami - sayi) : Infinity;
  const yukleyici = p.yukle ?? ((f: File) => belgeYukle(f, p.bagTuru ?? 'Dosya', p.bagKimligi ?? '', { tur: p.tur ?? 'Saha Fotoğrafı' }));

  const tekYukle = async (f: File, anahtar: string) => {
    const url = urlAl(f);
    setBekleyen((b) => (b.some((x) => x.anahtar === anahtar) ? b.map((x) => (x.anahtar === anahtar ? { ...x, durum: 'yukleniyor' as const, hata: undefined } : x)) : [...b, { anahtar, ad: f.name, url, durum: 'yukleniyor', dosya: f }]));
    try {
      const kimlik = await yukleyici(f);
      if (degerRef.current.includes(kimlik)) setBekleyen((b) => b.map((x) => (x.anahtar === anahtar ? { ...x, durum: 'hata', hata: 'Bu fotoğraf zaten eklendi.', dosya: undefined } : x)));
      else { setMeta((m) => ({ ...m, [kimlik]: { ad: f.name, url } })); const yeni = [...degerRef.current, kimlik]; degerRef.current = yeni; p.degis!(yeni); setBekleyen((b) => b.filter((x) => x.anahtar !== anahtar)); }
    } catch (e) { setBekleyen((b) => b.map((x) => (x.anahtar === anahtar ? { ...x, durum: 'hata', hata: (e as Error).message || 'Fotoğraf yüklenemedi.' } : x))); }
  };
  const ekle = async (liste: File[]) => {
    setNot('');
    let l = liste; const fazla = Number.isFinite(kalan) && l.length > kalan;
    if (fazla) { l = l.slice(0, kalan); setNot(`En fazla ${p.azami} fotoğraf eklenebilir; ilk ${l.length} fotoğraf alındı.`); }
    const hatali = l.filter((f) => !fotografMi(f)); l = l.filter(fotografMi);
    if (hatali.length) setBekleyen((b) => [...b, ...hatali.map((f, n) => ({ anahtar: `h-${Date.now()}-${n}`, ad: f.name, durum: 'hata' as const, hata: 'Yalnız JPG, PNG veya HEIC fotoğraf eklenebilir.' }))]);
    if (yerel) { const yeni = l.filter((f) => !dosyaRef.current.some((x) => x.name === f.name && x.size === f.size)); if (yeni.length < l.length) setNot('Bu fotoğraf zaten eklendi.'); p.dosyalarDegis!([...dosyaRef.current, ...yeni]); return; }
    for (const f of l) await tekYukle(f, `y-${Date.now()}-${f.name}`); // sırayla yükle; biri hata verirse diğerleri sürer
  };
  const kaldir = (anahtar: string) => {
    setSor('');
    if (yerel) { p.dosyalarDegis!(dosyaRef.current.filter((f, n) => `d-${n}-${f.name}` !== anahtar)); return; }
    p.degis!(degerRef.current.filter((x) => x !== anahtar));
  };
  const ogeler: Oge[] = yerel
    ? dosyaRef.current.map((f, n) => ({ anahtar: `d-${n}-${f.name}`, ad: f.name, url: urlAl(f), durum: 'tamam' }))
    : degerRef.current.map((k, n) => ({ anahtar: k, ad: meta[k]?.ad ?? `Fotoğraf ${n + 1}`, url: meta[k]?.url ?? `/api/belge/${k}/surum/1/onizleme`, durum: 'tamam' }));
  const tumu = [...ogeler, ...bekleyen];
  const kabul = p.kabul ?? '.jpg,.jpeg,.png,.heic,image/jpeg,image/png,image/heic';
  const birak = (e: DragEvent<HTMLElement>) => { e.preventDefault(); setSurukle(false); const l = [...(e.dataTransfer?.files ?? [])]; if (l.length) void ekle(l); };
  const baslik = p.etiket ?? 'Fotoğraflar';
  return <div className="foto-listesi">
    <div className="fl-ust"><span className="alan-baslik fl-baslik" id={`${p.id}-b`}>{baslik.replace(/ \(İsteğe Bağlı\)$/, '')}{/ \(İsteğe Bağlı\)$/.test(baslik) && <span className="istege-bagli"> (İsteğe Bağlı)</span>} · {sayi}{p.azami ? ` / ${p.azami}` : ''}</span>{p.ustEk && <span className="fl-ust-ek">{p.ustEk}</span>}</div>
    <ul className="fl-izgara" aria-labelledby={`${p.id}-b`}>
      {tumu.map((o) => <li key={o.anahtar} className={`fl-kare${o.durum === 'hata' ? ' hata' : ''}${o.durum === 'yukleniyor' ? ' yukleniyor' : ''}`}>
        {o.url ? <button type="button" className="fl-resim" aria-label={`${o.ad} Fotoğrafını Büyüt`} onClick={() => setOnizle(o)}><img src={o.url} alt="" loading="lazy" /></button> : <span className="fl-yok" aria-hidden="true">!</span>}
        {o.durum === 'yukleniyor' && <span className="fl-ilerleme" role="status"><span className="fl-cubuk" aria-hidden="true" />Yükleniyor…</span>}
        {o.durum === 'tamam' && kaldirilabilir && (sor === o.anahtar
          ? <span className="fl-sor" role="group" aria-label="Kaldırma onayı"><b>Kaldırılsın mı?</b><button type="button" className="btn2 kucuk hayir cerceve" onClick={() => kaldir(o.anahtar)}>Kaldır</button><button type="button" className="btn2 kucuk" onClick={() => setSor('')}>Vazgeç</button></span>
          : <button type="button" className="fl-kaldir" aria-label={`${o.ad} Fotoğrafını Kaldır`} onClick={() => setSor(o.anahtar)}>×</button>)}
        {o.durum === 'hata' && <span className="fl-hata" role="alert"><span>{o.hata}</span><span className="fl-hata-dugme">{o.dosya && <button type="button" className="btn2 kucuk birincil" onClick={() => void tekYukle(o.dosya!, o.anahtar)}>Tekrar Dene</button>}<button type="button" className="btn2 kucuk hayir cerceve" onClick={() => setBekleyen((b) => b.filter((x) => x.anahtar !== o.anahtar))}>Kaldır</button></span></span>}
      </li>)}
      {kalan > 0 && <li className={`fl-kare fl-ekle-kutu${surukle ? ' surukle' : ''}`} onDragOver={(e) => { e.preventDefault(); setSurukle(true); }} onDragLeave={() => setSurukle(false)} onDrop={birak}>
        <button type="button" className="fl-ekle-dugme" onClick={() => secici.current?.click()} aria-label={`${baslik.replace(/ \(İsteğe Bağlı\)$/, '')}: Fotoğraf Ekle`}><span aria-hidden="true">+</span>Fotoğraf Ekle</button>
        <input ref={secici} id={`${p.id}-s`} className="fl-gizli" type="file" accept={kabul} multiple tabIndex={-1} aria-hidden="true" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) void ekle(l); }} />
      </li>}
      {kalan > 0 && p.kamera && <li className="fl-kare fl-ekle-kutu fl-kamera"><label htmlFor={`${p.id}-k`} className="fl-ekle-dugme"><span aria-hidden="true">📷</span>Fotoğraf Çek</label>
        <input id={`${p.id}-k`} className="fl-gizli" type="file" accept="image/jpeg,image/png,image/heic" capture="environment" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) void ekle(l); }} /></li>}
    </ul>
    <Aciklama className="fl-ipucu">{bolumBuyut(`JPG, PNG veya HEIC${p.azami ? ` · en fazla ${p.azami} fotoğraf` : ''}`)}</Aciklama>
    {not_ && <div className="not" role="status">{not_}</div>}
    {onizle && <div className="fl-onizleme" role="dialog" aria-modal="true" aria-label={`${onizle.ad} önizlemesi`} onClick={() => setOnizle(null)} onKeyDown={(e) => { if (e.key === 'Escape') setOnizle(null); }}>
      <img src={onizle.url} alt={onizle.ad} onClick={(e) => e.stopPropagation()} />
      <button type="button" className="btn2" autoFocus onClick={() => setOnizle(null)}>Kapat</button>
    </div>}
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import { belgeYukle } from './Kalite';

/** Listede gösterilen bir fotoğraf: yüklenmiş belge kimliği (sunucu modu) veya seçilmiş dosya (yerel mod). */
type Oge = { anahtar: string; ad: string; url?: string; durum: 'yukleniyor' | 'tamam' | 'hata'; hata?: string };

const FOTO_TURU = /^image\/(jpeg|png|heic)$/i; const FOTO_UZANTI = /\.(jpe?g|png|heic)$/i; // T3-006: sunucunun kabul ettiği türler
/** Seçilen dosya fotoğraf mı (tür veya uzantı). T3-006: talep veya kayıt oluşmadan önce denetlenir. */
export const fotografMi = (f: File) => FOTO_UZANTI.test(f.name) || (!/\.[a-z0-9]+$/i.test(f.name) && FOTO_TURU.test(f.type));

/**
 * FOT-1 (CEO 29.12.2026): ortak fotoğraf listesi. Birden çok fotoğraf tek seferde seçilebilir (multiple) veya tekrar eklenerek çoğaltılır; her dosya sırayla yüklenir,
 * hatalı dosya diğerlerini durdurmaz (hatası yanında yazar). Eklenenler küçük resimlerle, adlarıyla ve kaldır (×) düğmesiyle listelenir; kaldırma onay ister ve fotoğrafı
 * yalnız bu formdan çıkarır (depodan silinmez). Aynı dosya yeniden seçilirse "Bu fotoğraf zaten eklendi" yazar (TST2-03 aynı ad numaralanır, aynı içerik 409).
 * Sunucu modu: degerler/degis belge kimlikleridir (taslakta saklanır). Yerel mod: dosyalar/dosyalarDegis form gönderilene kadar cihazda tutulur.
 */
export function FotografListesi(p: {
  id: string; etiket?: string; azami?: number; /** Daha önce eklenmiş ve listede gösterilmeyen fotoğraf sayısı (sayaç için). */ mevcut?: number; kamera?: boolean; kabul?: string;
  degerler?: string[]; degis?: (l: string[]) => void; yukle?: (f: File) => Promise<string>; bagTuru?: string; bagKimligi?: string; tur?: string;
  dosyalar?: File[]; dosyalarDegis?: (l: File[]) => void;
}) {
  const yerel = Boolean(p.dosyalarDegis);
  const [meta, setMeta] = useState<Record<string, { ad: string; url?: string }>>({}); const [bekleyen, setBekleyen] = useState<Oge[]>([]); const [sor, setSor] = useState(''); const [not_, setNot] = useState('');
  const degerRef = useRef<string[]>(p.degerler ?? []); degerRef.current = p.degerler ?? [];
  const dosyaRef = useRef<File[]>(p.dosyalar ?? []); dosyaRef.current = p.dosyalar ?? [];
  const yerelUrl = useRef(new Map<File, string>());
  useEffect(() => () => { for (const u of yerelUrl.current.values()) URL.revokeObjectURL(u); }, []);
  const urlAl = (f: File) => { let u = yerelUrl.current.get(f); if (!u) { u = URL.createObjectURL(f); yerelUrl.current.set(f, u); } return u; };
  const sayi = (yerel ? dosyaRef.current.length : degerRef.current.length) + (p.mevcut ?? 0);
  const kalan = p.azami ? Math.max(0, p.azami - sayi) : Infinity;
  const yukleyici = p.yukle ?? ((f: File) => belgeYukle(f, p.bagTuru ?? 'Dosya', p.bagKimligi ?? '', { tur: p.tur ?? 'Saha Fotoğrafı' }));

  const ekle = async (liste: File[]) => {
    setNot('');
    let l = liste; const fazla = Number.isFinite(kalan) && l.length > kalan;
    if (fazla) { l = l.slice(0, kalan); setNot(`En fazla ${p.azami} fotoğraf eklenebilir; ilk ${l.length} fotoğraf alındı.`); }
    const hatali = l.filter((f) => !fotografMi(f)); l = l.filter(fotografMi);
    if (hatali.length) setBekleyen((b) => [...b, ...hatali.map((f, n) => ({ anahtar: `h-${Date.now()}-${n}`, ad: f.name, durum: 'hata' as const, hata: 'Yalnız JPG, PNG veya HEIC fotoğraf eklenebilir.' }))]);
    if (yerel) { const yeni = l.filter((f) => !dosyaRef.current.some((x) => x.name === f.name && x.size === f.size)); if (yeni.length < l.length) setNot('Bu fotoğraf zaten eklendi.'); p.dosyalarDegis!([...dosyaRef.current, ...yeni]); return; }
    for (const f of l) { // sırayla yükle; biri hata verirse diğerleri sürer
      const anahtar = `y-${Date.now()}-${f.name}`; const url = urlAl(f);
      setBekleyen((b) => [...b, { anahtar, ad: f.name, url, durum: 'yukleniyor' }]);
      try {
        const kimlik = await yukleyici(f);
        if (degerRef.current.includes(kimlik)) setBekleyen((b) => b.map((x) => (x.anahtar === anahtar ? { ...x, durum: 'hata', hata: 'Bu fotoğraf zaten eklendi.' } : x)));
        else { setMeta((m) => ({ ...m, [kimlik]: { ad: f.name, url } })); const yeni = [...degerRef.current, kimlik]; degerRef.current = yeni; p.degis!(yeni); setBekleyen((b) => b.filter((x) => x.anahtar !== anahtar)); }
      } catch (e) { setBekleyen((b) => b.map((x) => (x.anahtar === anahtar ? { ...x, durum: 'hata', hata: (e as Error).message } : x))); }
    }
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
  const dugme = sayi > 0 ? 'Başka Fotoğraf Ekle' : 'Fotoğraf Ekle';
  return <div className="foto-listesi">
    {p.etiket && <div className="alan-baslik">{p.etiket}{p.azami ? ` (${sayi} / ${p.azami})` : sayi ? ` (${sayi})` : ''}</div>}
    {tumu.length > 0 && <ul className="fl-liste">{tumu.map((o) => <li key={o.anahtar} className={`fl-oge${o.durum === 'hata' ? ' hata' : ''}`}>
      {o.url ? <img src={o.url} alt={o.ad} loading="lazy" /> : <span className="fl-yok" aria-hidden="true">!</span>}
      <span className="fl-ad" title={o.ad}>{o.ad}</span>
      {o.durum === 'yukleniyor' && <span className="fl-durum">Yükleniyor…</span>}
      {o.durum === 'hata' && <span className="fl-durum" role="alert">{o.hata}</span>}
      {o.durum === 'tamam' && (sor === o.anahtar
        ? <span className="fl-sor">Kaldırılsın mı? <button type="button" className="btn2 kucuk hayir" onClick={() => kaldir(o.anahtar)}>Kaldır</button><button type="button" className="btn2 kucuk ertele" onClick={() => setSor('')}>Vazgeç</button></span>
        : <button type="button" className="fl-kaldir" aria-label={`${o.ad} Fotoğrafını Kaldır`} onClick={() => setSor(o.anahtar)}>×</button>)}
      {o.durum === 'hata' && <button type="button" className="fl-kaldir" aria-label={`${o.ad} Satırını Kapat`} onClick={() => setBekleyen((b) => b.filter((x) => x.anahtar !== o.anahtar))}>×</button>}
    </li>)}</ul>}
    {kalan > 0 && <div className="fl-ekle">
      <label htmlFor={`${p.id}-s`} className="btn2 kucuk birincil fl-dugme">{dugme}</label>
      <input id={`${p.id}-s`} className="fl-gizli" type="file" accept={kabul} multiple onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) void ekle(l); }} />
      {p.kamera && <><label htmlFor={`${p.id}-k`} className="btn2 kucuk ertele fl-dugme">Fotoğraf Çek</label><input id={`${p.id}-k`} className="fl-gizli" type="file" accept="image/jpeg,image/png,image/heic" capture="environment" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) void ekle(l); }} /></>}
    </div>}
    <div className="not">Birden çok fotoğraf seçebilir veya tekrar ekleyerek çoğaltabilirsiniz. JPG, PNG veya HEIC.{p.azami ? ` En fazla ${p.azami} fotoğraf.` : ''}</div>
    {not_ && <div className="not" role="status">{not_}</div>}
  </div>;
}

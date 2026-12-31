import { useEffect, useState, type ReactNode } from 'react';
import { istek } from './api';
import { useSecimKutusu } from './secimKutusu';

type Model = { kimlik: string; model: string; boy_m: number | null; govde_malzemesi: string | null };

/**
 * CEO 17.12.2026: portaldan gelen yatta marka ve model boş kalıyordu; Teklif aşamasına geçiş markayı istediği için dosya ekranından da girilir.
 * Marka yazdıkça liste daralır, model markaya göre gelir; listede yoksa "Diğer" ile yazılır ve marka–model onayına düşer.
 */
/**
 * MRK-1 (CEO 18.12.2026): tarayıcının öneri kutusu (datalist) sonradan gelen listeyi göstermiyordu ve boş alanda marka çıkmıyordu.
 * Alana tıklayınca tüm markalar kaydırılabilir listede açılır, yazdıkça daralır; tıklanan marka seçilir. Listede yoksa "Listede Yok (Diğer)" kullanılır.
 */
/** YMM-K2 A (CEO 24.12.2026): seçim listesinde yalnız kaynakla doğrulanmış marka ve model bulunur; liste boşsa veya marka bulunamazsa kullanıcı Diğer'e yönlendirilir. */
export const MARKA_YONLENDIRME = "Marka ve model listesi kaynakla doğrulanarak dolduruluyor. Listede yoksa alttaki 'Elle Yaz' ile yazınız; kayıt Teknik Müdür onayına gider.";
export function MarkaAra({ id, deger, degis }: { id: string; deger: string; degis: (m: string) => void }) {
  const [l, setL] = useState<{ marka: string }[]>([]); const [yuklendi, setYuklendi] = useState(false); const [katalogBos, setKatalogBos] = useState(false);
  const [gecerli, setGecerli] = useState(deger); // ARM-1: son geçerli (listeden seçilmiş) marka; çıkışta geçersiz metin yerine bu döner
  const k = useSecimKutusu({ secenekler: l, ad: (m) => m.marka, metin: deger, gecerli, metinDegis: degis, sec: (m) => setGecerli(m.marka), temizle: () => setGecerli('') });
  useEffect(() => { void istek<{ marka: string }[]>('/yat/marka?q=').then((x) => setKatalogBos(x.length === 0)).catch(() => {}); }, []); // YMM-K2: doğrulanmış marka hiç yoksa yönlendirme baştan görünür
  useEffect(() => {
    const z = setTimeout(() => void istek<{ marka: string }[]>(`/yat/marka?q=${encodeURIComponent(deger.trim())}`).then((x) => { setL(x); setYuklendi(true); }).catch(() => {}), 150);
    return () => clearTimeout(z);
  }, [deger]);
  const liste = `${id}-liste`;
  return <div className="marka-ara" onBlur={k.kokBlur}>
    <input id={id} value={deger} onChange={(e) => { degis(e.target.value); k.setAcik(true); k.setEtkin(-1); }} onFocus={() => k.setAcik(true)} onClick={() => k.setAcik(true)} onKeyDown={k.onKeyDown}
      placeholder="Tıklayın veya yazmaya başlayın" autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={k.acik && l.length > 0} aria-controls={liste} aria-activedescendant={k.acik && k.etkin >= 0 ? `${liste}-${k.etkin}` : undefined} />
    {k.acik && l.length > 0 && <div id={liste} className="oneri-listesi" role="listbox" aria-label="Marka Önerileri">{l.map((m, n) => <button type="button" tabIndex={-1} id={`${liste}-${n}`} key={m.marka} className={`oneri${n === k.etkin ? ' etkin' : ''}`} role="option" aria-selected={m.marka === gecerli} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => k.setEtkin(n)} onClick={() => k.sec(m)}>{m.marka}</button>)}</div>}
    {(katalogBos || (k.acik && yuklendi && l.length === 0)) && <div className="not" role="note">{MARKA_YONLENDIRME}</div>}
  </div>;
}

export type MarkaGirdisi = { markaModelId?: string; markaDiger?: string; modelDiger?: string };
export const MARKA_YARDIM = "Marka listede yoksa 'Elle Yaz' ile adını yazınız; hiç bilinmiyorsa 'Bilinmiyor' seçiniz, Dosya sayfasından sonra tamamlanır.";
export const BILINMIYOR = 'Bilinmiyor';
export type KayitliMarka = { marka?: string | null; model?: string | null };

/**
 * MRK-3 (CEO 31.12.2026): "Marka veya model listede yok" ve "Marka / model bilinmiyor" düğmeleri ne yaptığı anlaşılmıyordu. Kutuların altında, aynı ızgarada
 * Marka sütunundan başlayan tek satırlık yönlendirme: "Listede bulamazsanız:" ve iki küçük düğme, "Elle Yaz" ve "Bilinmiyor". Elle yazarken ilk düğme "Listeden Seç" olur.
 * Davranış ve veri sözleşmesi aynıdır (markaModelId veya markaDiger + modelDiger).
 */
export function MarkaYonlendirme({ elle, elleYaz, listeyeDon, bilinmiyor }: { elle: boolean; elleYaz: () => void; listeyeDon: () => void; bilinmiyor: () => void }) {
  return <div className="mm-yonlendir" role="group" aria-label="Marka Listede Yoksa">
    <span className="mm-yon-et">{elle ? 'Marka ve modeli elle yazıyorsunuz; kayıt Teknik Müdür onayına gider.' : 'Listede bulamazsanız:'}</span>
    {elle ? <button type="button" className="secim-cip mm-dugme mm-d1" title="Marka ve modeli listeden seçmeye döner." onClick={listeyeDon}>Listeden Seç</button>
      : <button type="button" className="secim-cip mm-dugme mm-d1" title="Marka ve modeli kendiniz yazarsınız; kayıt Teknik Müdür onayına gider." onClick={elleYaz}>Elle Yaz</button>}
    <button type="button" className="secim-cip mm-dugme mm-d2" title="Marka ve model Bilinmiyor olarak kaydedilir; sonra Dosya sayfasından tamamlanır." onClick={bilinmiyor}>Bilinmiyor</button>
  </div>;
}
/** MRK-3: kayıtlı marka ve model etikete gömülmez; alanın üstünde ayrı bilgi satırı. */
export function KayitliMarkaSatiri({ k }: { k?: KayitliMarka }) {
  if (!k || (!k.marka && !k.model)) return null;
  return <div className="mm-kayitli" role="note">Kayıtlı: <span className="mm-k-et">Marka</span> {k.marka || 'Girilmedi'} · <span className="mm-k-et">Model</span> {k.model || 'Girilmedi'}</div>;
}

/**
 * MRK-1 (CEO 30.12.2026): marka ve model alanı (dosya açılışı ve Dosya sayfası Yat bölümü). "Listede yok (Diğer); bilinmiyorsa Bilinmiyor yazınız" onay kutusu
 * yerine satırın altında iki küçük seçenek: "Marka veya model listede yok" serbest kutuları açar (Listeye Dön ile geri), "Marka / model bilinmiyor" doğrudan
 * Bilinmiyor yazar ve çip olarak gösterir (Değiştir ile geri). Veri sözleşmesi aynı: markaModelId veya markaDiger + modelDiger.
 * MRK-2 (CEO 30.12.2026): Marka ve Model eşit genişlik ve yükseklikte iki eşit sütun; iki seçenek düğmesi aynı ızgarada, birincisi Markanın, ikincisi Modelin
 * altında, hücre genişliğinde, eşit boyda, ortalı yazıyla yumuşak dolgulu ikincil düğme; telefonda tek sütunda alt alta, tam genişlik.
 */
export function MarkaModelAlani({ id, deger, degis, mevcut, ucuncu }: { id: string; deger: MarkaGirdisi; degis: (g: MarkaGirdisi) => void; mevcut?: KayitliMarka; /** YTD-1: aynı satırın üçüncü alanı (ör. Yat Tipi); verilirse satır üç sütunlu. */ ucuncu?: ReactNode }) {
  const [marka, setMarka] = useState(''); const [modeller, setModeller] = useState<Model[]>([]); const [yok, setYok] = useState(false);
  const bilinmiyor = deger.markaDiger === BILINMIYOR && deger.modelDiger === BILINMIYOR;
  useEffect(() => {
    if (!marka.trim() || yok || bilinmiyor) { setModeller([]); return; }
    const z = setTimeout(() => void istek<{ marka: string }[]>(`/yat/marka?q=${encodeURIComponent(marka)}`).then((l) => {
      const es = l.find((m) => m.marka.toLocaleLowerCase('tr') === marka.toLocaleLowerCase('tr'));
      if (es) void istek<Model[]>(`/yat/model?marka=${encodeURIComponent(es.marka)}`).then(setModeller).catch(() => setModeller([])); else setModeller([]);
    }).catch(() => {}), 200);
    return () => clearTimeout(z);
  }, [marka, yok, bilinmiyor]);
  if (bilinmiyor) return <div className="marka-model">
    <div className="mm-cip"><span className="rozet gri">Marka / model: Bilinmiyor</span><button type="button" className="secim-cip" onClick={() => degis({})}>Değiştir</button></div>
    {ucuncu && <div className="form-uc">{ucuncu}</div>}
  </div>;
  return <div className="marka-model">
    <KayitliMarkaSatiri k={mevcut} />
    <div className={ucuncu ? 'form-uc mm-izgara' : 'mm-iki mm-izgara'}>
      {!yok ? <>
        <div><label htmlFor={`${id}-m`}>Marka</label><MarkaAra id={`${id}-m`} deger={marka} degis={(m) => { setMarka(m); degis({}); }} /></div>
        <div><label htmlFor={`${id}-o`}>Model</label><select id={`${id}-o`} value={deger.markaModelId ?? ''} disabled={!modeller.length} onChange={(e) => degis(e.target.value ? { markaModelId: e.target.value } : {})}>
          <option value="">{modeller.length ? 'Seçiniz' : 'Önce markayı seçiniz'}</option>
          {modeller.map((m) => <option key={m.kimlik} value={m.kimlik}>{m.model}{m.boy_m ? ` · ${String(m.boy_m).replace('.', ',')} m` : ''}</option>)}
        </select></div>
      </> : <>
        <div><label htmlFor={`${id}-dm`}>Marka (Listede Olmayan)</label><input id={`${id}-dm`} value={deger.markaDiger ?? ''} onChange={(e) => degis({ markaDiger: e.target.value, modelDiger: deger.modelDiger })} /></div>
        <div><label htmlFor={`${id}-do`}>Model (Listede Olmayan)</label><input id={`${id}-do`} value={deger.modelDiger ?? ''} onChange={(e) => degis({ markaDiger: deger.markaDiger, modelDiger: e.target.value })} /></div>
      </>}
      {/* MRK-2 / MRK-3 (CEO 31.12.2026): yönlendirme satırı kutularla aynı ızgarada (2. satır, Marka sütunundan başlar); Yat Tipi üçüncü sütunda kalır; telefonda yönlendirme kutuların hemen altında, Yat Tipi ondan sonra */}
      <MarkaYonlendirme elle={yok} listeyeDon={() => { setYok(false); degis({}); }} elleYaz={() => { setYok(true); setMarka(''); degis({}); }} bilinmiyor={() => { setYok(false); setMarka(''); degis({ markaDiger: BILINMIYOR, modelDiger: BILINMIYOR }); }} />
      {ucuncu}
    </div>
  </div>;
}
/** Marka ve model girdisi kaydedilebilir mi (liste modeli veya iki serbest metin). */
export const markaHazir = (g: MarkaGirdisi) => Boolean(g.markaModelId || (g.markaDiger?.trim() && g.modelDiger?.trim()));

export function YatMarka({ id, mevcut, gonder }: { id: string; mevcut?: KayitliMarka; gonder: (g: MarkaGirdisi) => void }) {
  const [g, setG] = useState<MarkaGirdisi>({});
  return <div className="yat-marka">
    <MarkaModelAlani id={`ym-${id}`} deger={g} degis={setG} mevcut={mevcut} />
    <button type="button" className="btn2 birincil" disabled={!markaHazir(g)} onClick={() => gonder(g.markaModelId ? { markaModelId: g.markaModelId } : { markaDiger: g.markaDiger!.trim(), modelDiger: g.modelDiger!.trim() })}>Marka ve Modeli Kaydet</button>
  </div>;
}

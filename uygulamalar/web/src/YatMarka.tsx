import { useEffect, useState, type ReactNode } from 'react';
import { istek } from './api';
import { useSecimKutusu } from './secimKutusu';

export type Model = { kimlik: string; model: string; boy_m: number | null; govde_malzemesi: string | null };

/**
 * CEO 17.12.2026: portaldan gelen yatta marka ve model boş kalıyordu; Teklif aşamasına geçiş markayı istediği için dosya ekranından da girilir.
 * Marka yazdıkça liste daralır, model markaya göre gelir; listede yoksa "Diğer" ile yazılır ve marka–model onayına düşer.
 */
/**
 * MRK-1 (CEO 18.12.2026): tarayıcının öneri kutusu (datalist) sonradan gelen listeyi göstermiyordu ve boş alanda marka çıkmıyordu.
 * Alana tıklayınca tüm markalar kaydırılabilir listede açılır, yazdıkça daralır; tıklanan marka seçilir.
 */
/** YMM-K2 A (CEO 24.12.2026): seçim listesinde yalnız kaynakla doğrulanmış marka ve model bulunur; liste boşsa veya marka bulunamazsa kullanıcı Diğer'e yönlendirilir. */
/** MRK-3 (CEO 31.12.2026): elle girilen marka ve model Operasyon Müdürünün onayıyla seçim listesine eklenir. */
export const MARKA_YONLENDIRME = "Marka ve model listesi kaynakla doğrulanarak dolduruluyor. Listede yoksa en alttaki 'Diğer' seçeneğiyle yazınız; kayıt Operasyon Müdürü onayına gider.";
export const BILINMIYOR = 'Bilinmiyor';
export const DIGER = 'Diğer';
type MarkaSecenegi = { marka: string; sabit?: boolean };
/**
 * MRK-3 (CEO 31.12.2026): yazdıkça daralan marka listesi; sabitler verilirse liste açıldığında en üstte "Bilinmiyor", en altta "Diğer" durur.
 * Boş hâlde yer tutucu "Seçiniz". sec, listeden (veya çıkışta tek tam eşleşmeyle) seçilen markayı bildirir.
 */
export function MarkaAra({ id, deger, degis, sec, sabitler, bilinmiyorYok = false }: { id: string; deger: string; degis: (m: string) => void; sec?: (m: string) => void; sabitler?: boolean; /** U5-Y03 (K40, YTB-3): hasar onarımı açılışında "Bilinmiyor" sunulmaz. */ bilinmiyorYok?: boolean }) {
  const [l, setL] = useState<MarkaSecenegi[]>([]); const [yuklendi, setYuklendi] = useState(false); const [katalogBos, setKatalogBos] = useState(false);
  const [gecerli, setGecerli] = useState(deger); // ARM-1: son geçerli (listeden seçilmiş) marka; çıkışta geçersiz metin yerine bu döner
  const secenekler: MarkaSecenegi[] = sabitler ? [...(bilinmiyorYok ? [] : [{ marka: BILINMIYOR, sabit: true }]), ...l.filter((m) => m.marka !== BILINMIYOR && m.marka !== DIGER), { marka: DIGER, sabit: true }] : l;
  const k = useSecimKutusu({ secenekler, ad: (m) => m.marka, metin: deger, gecerli, metinDegis: degis, sec: (m) => { setGecerli(m.marka); sec?.(m.marka); }, temizle: () => setGecerli('') });
  useEffect(() => { void istek<{ marka: string }[]>('/yat/marka?q=').then((x) => setKatalogBos(x.length === 0)).catch(() => {}); }, []); // YMM-K2: doğrulanmış marka hiç yoksa yönlendirme baştan görünür
  useEffect(() => {
    const q = deger.trim(); const ara = sabitler && (q === BILINMIYOR || q === DIGER) ? '' : q; // sabit seçenek seçiliyken liste daralmaz
    const z = setTimeout(() => void istek<{ marka: string }[]>(`/yat/marka?q=${encodeURIComponent(ara)}`).then((x) => { setL(x); setYuklendi(true); }).catch(() => {}), 150);
    return () => clearTimeout(z);
  }, [deger, sabitler]);
  const liste = `${id}-liste`;
  return <div className="marka-ara" onBlur={k.kokBlur}>
    <input id={id} value={deger} onChange={(e) => { degis(e.target.value); k.setAcik(true); k.setEtkin(-1); }} onFocus={() => k.setAcik(true)} onClick={() => k.setAcik(true)} onKeyDown={k.onKeyDown}
      placeholder="Seçiniz" autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={k.acik && secenekler.length > 0} aria-controls={liste} aria-activedescendant={k.acik && k.etkin >= 0 ? `${liste}-${k.etkin}` : undefined} />
    {k.acik && secenekler.length > 0 && <div id={liste} className="oneri-listesi" role="listbox" aria-label="Marka Önerileri">{secenekler.map((m, n) => <button type="button" tabIndex={-1} id={`${liste}-${n}`} key={`${m.sabit ? 's' : 'm'}-${m.marka}`} className={`oneri${m.sabit ? (m.marka === DIGER ? ' diger' : ' sabit') : ''}${n === k.etkin ? ' etkin' : ''}`} role="option" aria-selected={m.marka === gecerli} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => k.setEtkin(n)} onClick={() => k.sec(m)}>{m.marka}</button>)}</div>}
    {(katalogBos || (k.acik && yuklendi && l.length === 0)) && <div className="not" role="note">{MARKA_YONLENDIRME}</div>}
  </div>;
}

export type MarkaGirdisi = { markaModelId?: string; markaDiger?: string; modelDiger?: string };
export const MARKA_YARDIM = "Marka listede yoksa en alttaki 'Diğer' seçeneğiyle adını yazınız; hiç bilinmiyorsa en üstteki 'Bilinmiyor' seçeneğini seçiniz, Dosya sayfasından sonra tamamlanır.";
/** YTB-3 (CEO 02.01.2027): hasar onarımında marka-model ve tahrik dosya açılmadan girilir; "Bilinmiyor" ile açılmaz. */
export const MARKA_YARDIM_HASAR = "Hasar onarımında marka, model ve tahrik zorunludur; dosyayı açmadan giriniz, 'Bilinmiyor' ile dosya açılmaz. Marka listede yoksa en alttaki 'Diğer' seçeneğiyle marka ve model adını yazınız. Bilgiyi ruhsattan ya da kaptan veya yat sahibinden öğrenebilirsiniz.";
export type KayitliMarka = { marka?: string | null; model?: string | null };

/** MRK-3: kayıtlı marka ve model etikete gömülmez; alanın üstünde ayrı bilgi satırı. */
export function KayitliMarkaSatiri({ k }: { k?: KayitliMarka }) {
  if (!k || (!k.marka && !k.model)) return null;
  return <div className="mm-kayitli" role="note">Kayıtlı: <span className="mm-k-et">Marka</span> {k.marka || 'Girilmedi'} · <span className="mm-k-et">Model</span> {k.model || 'Girilmedi'}</div>;
}

type MarkaKipi = '' | 'liste' | 'diger' | 'bilinmiyor';
type Secim = { kip: MarkaKipi; metin: string; dMarka: string; model: string; dModel: string };
const MODEL_BILINMIYOR = '__bilinmiyor'; const MODEL_DIGER = '__diger';
const esitTr = (a: string, b: string) => a.trim().toLocaleLowerCase('tr') === b.trim().toLocaleLowerCase('tr');
/** Kayıtlı girdiden (taslak dönüşü dahil) başlangıç seçimini çıkarır. */
function baslangic(d: MarkaGirdisi, markaMetni: string): Secim {
  if (d.markaDiger === BILINMIYOR && d.modelDiger === BILINMIYOR) return { kip: 'bilinmiyor', metin: BILINMIYOR, dMarka: '', model: MODEL_BILINMIYOR, dModel: '' };
  if (d.markaModelId) return { kip: 'liste', metin: markaMetni, dMarka: '', model: d.markaModelId, dModel: '' };
  if (d.markaDiger !== undefined || d.modelDiger !== undefined) {
    const model = d.modelDiger === BILINMIYOR ? MODEL_BILINMIYOR : MODEL_DIGER; const dModel = d.modelDiger === BILINMIYOR ? '' : d.modelDiger ?? '';
    if (markaMetni && markaMetni !== DIGER && esitTr(markaMetni, d.markaDiger ?? '')) return { kip: 'liste', metin: markaMetni, dMarka: '', model, dModel };
    return { kip: 'diger', metin: DIGER, dMarka: d.markaDiger ?? '', model, dModel };
  }
  return { kip: '', metin: markaMetni, dMarka: '', model: '', dModel: '' };
}
/** Seçimden veri sözleşmesine: markaModelId veya markaDiger + modelDiger (Bilinmiyor dahil); eksik seçimde boş nesne. */
export function secimGirdisi(s: Secim): MarkaGirdisi {
  if (s.kip === 'bilinmiyor') return { markaDiger: BILINMIYOR, modelDiger: BILINMIYOR };
  if (s.kip === '' || !s.model) return s.kip === 'diger' ? { markaDiger: s.dMarka } : {};
  const ad = s.kip === 'liste' ? s.metin.trim() : s.dMarka;
  if (s.model === MODEL_BILINMIYOR) return { markaDiger: ad, modelDiger: BILINMIYOR };
  if (s.model === MODEL_DIGER) return { markaDiger: ad, modelDiger: s.dModel };
  return s.kip === 'liste' ? { markaModelId: s.model } : {};
}

/**
 * MRK-3 (CEO 31.12.2026): marka ve model seçimi (dosya Yat bölümü, dosya açılışı ve yeni ihbar formu; ortak bileşen).
 * Eski yönlendirme satırı ve ayrı düğmeleri kaldırıldı. Marka: yazdıkça daralan liste; en üstte "Bilinmiyor", doğrulanmış markalar, en altta "Diğer".
 * Model: açılır liste; "Seçiniz", "Bilinmiyor", markanın modelleri, en sonda "Diğer". "Diğer" seçilince altında zorunlu elle giriş kutusu açılır:
 * "Marka (Listede Olmayan)" / "Model (Listede Olmayan)". Veri sözleşmesi aynı: markaModelId veya markaDiger + modelDiger; Bilinmiyor = 'Bilinmiyor'.
 * Elle girilen değer Operasyon Müdürü onayıyla seçim listesine "Doğrulandı" olarak girer.
 * MRK-2: Marka, Model (ve verilirse Yat Tipi) aynı ızgarada eşit sütunlar; elle giriş kutuları kendi sütununun altında; telefonda tek sütun.
 */
export function MarkaModelAlani({ id, deger, degis, mevcut, ucuncu, markaMetni, markaMetniDegis, etiketOnek = '', modelSecildi, ilkMarkaMetni, zorunlu = false }: {
  id: string; deger: MarkaGirdisi; degis: (g: MarkaGirdisi) => void; mevcut?: KayitliMarka; /** YTD-1: aynı satırın üçüncü alanı (ör. Yat Tipi); verilirse satır üç sütunlu. */ ucuncu?: ReactNode;
  /** Taslakta saklanan marka metni (yeni ihbar); verilmezse bileşen kendisi tutar. */ markaMetni?: string; markaMetniDegis?: (m: string) => void;
  /** Etiket öneki (yeni ihbar formunda "3. "). */ etiketOnek?: string; /** Seçilen katalog modeli (boy ve gövde notu için). */ modelSecildi?: (m: Model | undefined) => void;
  /** U2-009 (K37): kayıtlı seçimin marka adı; kayıtlı marka ve model alanlarda dolu gelir. */ ilkMarkaMetni?: string;
  /** YTB-3 (CEO 02.01.2027): hasar onarımında açılış formunda marka-model zorunludur; etikette kırmızı yıldız. */ zorunlu?: boolean;
}) {
  const [ilk] = useState(() => baslangic(deger, markaMetni ?? ilkMarkaMetni ?? ''));
  const [icMetin, setIcMetin] = useState(ilk.metin); const metin = markaMetni ?? icMetin;
  const [kip, setKip] = useState<MarkaKipi>(ilk.kip); const [dMarka, setDMarka] = useState(ilk.dMarka);
  const [model, setModel] = useState(ilk.model); const [dModel, setDModel] = useState(ilk.dModel);
  const [modeller, setModeller] = useState<Model[]>([]);
  useEffect(() => {
    if (kip !== 'liste' || !metin.trim()) { setModeller([]); return; }
    const z = setTimeout(() => void istek<Model[]>(`/yat/model?marka=${encodeURIComponent(metin.trim())}`).then(setModeller).catch(() => setModeller([])), 150);
    return () => clearTimeout(z);
  }, [kip, metin]);
  const seciliModel = kip === 'liste' ? modeller.find((m) => m.kimlik === model) : undefined;
  useEffect(() => { modelSecildi?.(seciliModel); }, [seciliModel?.kimlik]); // eslint-disable-line react-hooks/exhaustive-deps
  const metinYaz = (m: string) => { setIcMetin(m); markaMetniDegis?.(m); };
  const durum: Secim = { kip, metin, dMarka, model, dModel };
  const yay = (s: Secim) => degis(secimGirdisi(s));
  const markaSec = (m: string) => {
    const k: MarkaKipi = m === BILINMIYOR ? 'bilinmiyor' : m === DIGER ? 'diger' : 'liste';
    const yeniModel = k === 'bilinmiyor' ? MODEL_BILINMIYOR : '';
    setKip(k); setModel(yeniModel); setDModel(''); if (k !== 'diger') setDMarka('');
    yay({ kip: k, metin: m, dMarka: k === 'diger' ? dMarka : '', model: yeniModel, dModel: '' });
  };
  const markaYaz = (m: string) => { metinYaz(m); if (kip !== '') { setKip(''); setModel(''); setDModel(''); degis({}); } };
  const elle = kip === 'diger' || (kip === 'liste' && model === MODEL_DIGER);
  return <div className="marka-model">
    <KayitliMarkaSatiri k={mevcut} />
    <div className={ucuncu ? 'form-uc mm-izgara' : 'mm-iki mm-izgara'}>
      <div className="mm-h-marka"><label htmlFor={`${id}-m`}>{etiketOnek}Marka{zorunlu && <span className="zorunlu-yildiz" aria-hidden="true"> *</span>}</label><MarkaAra id={`${id}-m`} deger={metin} sabitler bilinmiyorYok={zorunlu} sec={markaSec} degis={markaYaz} /></div>
      {kip === 'diger' && <div className="mm-h-dm"><label htmlFor={`${id}-dm`}>Marka (Listede Olmayan)<span className="zorunlu-yildiz" aria-hidden="true"> *</span></label><input id={`${id}-dm`} required value={dMarka} placeholder="Markayı yazınız" onChange={(e) => { setDMarka(e.target.value); yay({ ...durum, dMarka: e.target.value }); }} /></div>}
      <div className="mm-h-model"><label htmlFor={`${id}-o`}>Model</label><select id={`${id}-o`} value={model} disabled={kip === '' || kip === 'bilinmiyor'} onChange={(e) => { setModel(e.target.value); setDModel(''); yay({ ...durum, model: e.target.value, dModel: '' }); }}>
        {kip === '' ? <option value="">Önce markayı seçiniz</option> : kip === 'bilinmiyor' ? <option value={MODEL_BILINMIYOR}>{BILINMIYOR}</option> : <>
          <option value="">Seçiniz</option>
          {!zorunlu && <option value={MODEL_BILINMIYOR}>{BILINMIYOR}</option>}{/* U5-Y03 (K40, YTB-3): zorunluyken "Bilinmiyor" sunulmaz */}
          {modeller.map((m) => <option key={m.kimlik} value={m.kimlik}>{m.model}{m.boy_m ? ` · ${String(m.boy_m).replace('.', ',')} m` : ''}</option>)}
          <option value={MODEL_DIGER}>{DIGER}</option>
        </>}
      </select></div>
      {kip !== 'bilinmiyor' && kip !== '' && model === MODEL_DIGER && <div className="mm-h-dmo"><label htmlFor={`${id}-do`}>Model (Listede Olmayan)<span className="zorunlu-yildiz" aria-hidden="true"> *</span></label><input id={`${id}-do`} required value={dModel} placeholder="Modeli yazınız" onChange={(e) => { setDModel(e.target.value); yay({ ...durum, dModel: e.target.value }); }} /></div>}
      {ucuncu}{/* MRK-2: Yat Tipi kendiliğinden ilk satırın üçüncü hücresine yerleşir (Marka, Model ve elle giriş kutularının yeri CSS ile sabit) */}
    </div>
    {elle && <div className="not mm-onay-notu" role="note">Listede olmayan marka veya model, Operasyon Müdürü onaylayınca seçim listesine eklenir.</div>}
  </div>;
}
/** Marka ve model girdisi kaydedilebilir mi (liste modeli veya iki serbest metin). */
export const markaHazir = (g: MarkaGirdisi) => Boolean(g.markaModelId || (g.markaDiger?.trim() && g.modelDiger?.trim()));
/** U5-Y03 (K40, YTB-3, karar 118): hasar onarımı açılışında marka ve model bilinmeli; "Bilinmiyor" eksik sayılır. */
export const markaBilinir = (g: MarkaGirdisi) => markaHazir(g) && !esitTr(g.markaDiger ?? '', BILINMIYOR) && !esitTr(g.modelDiger ?? '', BILINMIYOR);

export function YatMarka({ id, mevcut, gonder }: { id: string; mevcut?: KayitliMarka; gonder: (g: MarkaGirdisi) => void }) {
  const [g, setG] = useState<MarkaGirdisi>({});
  return <div className="yat-marka">
    <MarkaModelAlani id={`ym-${id}`} deger={g} degis={setG} mevcut={mevcut} />
    <button type="button" className="btn2 birincil" disabled={!markaHazir(g)} onClick={() => gonder(g.markaModelId ? { markaModelId: g.markaModelId } : { markaDiger: g.markaDiger!.trim(), modelDiger: g.modelDiger!.trim() })}>Marka ve Modeli Kaydet</button>
  </div>;
}

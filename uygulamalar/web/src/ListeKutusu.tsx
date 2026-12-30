import { istek } from './api';
import { useEffect, useMemo, useState } from 'react';
import { useSecimKutusu } from './secimKutusu';
import { eslesmeSirasi } from './SigortaListesi';

/**
 * ARM-1 (CEO 30.12.2026): tarayıcı öneri kutusunun (datalist) yerine geçen ortak liste kutusu. Yazdıkça liste süzülür; ok tuşları, Enter ve Esc çalışır;
 * listeden seçilmeden çıkılırsa yazılan metin kalmaz (önceki değer döner veya boşalır), tek tam eşleşme kendiliğinden seçilir. Listede olmayan değer yalnız
 * en alttaki açık yol (ör. "Diğer (Listede Yok)") seçilince yazılır; bu durumda kutu serbest metin olur ve "Listeye Dön" ile listeye dönülür.
 */
export function ListeKutusu({ id, secenekler, deger, degis, digerEtiket, elle = false, elleDegis, sira, yerTutucu, elleYerTutucu }: {
  id: string; secenekler: readonly string[]; deger: string; degis: (x: string) => void;
  /** Listede olmayan değer için açık yol satırı; verilmezse yalnız listeden seçilir. */ digerEtiket?: string;
  elle?: boolean; elleDegis?: (b: boolean) => void;
  /** Eşleşme sırası (küçük önce, 9 ve üstü gösterilmez); verilmezse baştan, kelime başı, içeren. */ sira?: (ad: string, q: string) => number;
  yerTutucu?: string; elleYerTutucu?: string; /** Yalnız uyumluluk için; zorunluluk etiketteki * ve formun Eksik satırıyla gösterilir. */ zorunlu?: boolean;
}) {
  const [q, setQ] = useState(deger);
  useEffect(() => { setQ(deger); }, [deger]);
  const ara = q !== deger ? q : '';
  const sirala = sira ?? ((ad: string, x: string) => eslesmeSirasi(ad, x));
  const suz = useMemo(() => secenekler.filter((x) => sirala(x, ara) < (sira ? 9 : 3)).sort((x, z) => sirala(x, ara) - sirala(z, ara) || x.localeCompare(z, 'tr')).slice(0, 50), [secenekler, ara]); // eslint-disable-line react-hooks/exhaustive-deps
  const liste = digerEtiket ? [...suz, digerEtiket] : suz;
  const k = useSecimKutusu({ secenekler: liste, ad: (x) => x, metin: q, gecerli: deger, metinDegis: setQ, temizle: () => degis(''),
    sec: (x) => { if (x === digerEtiket) { setQ(''); degis(''); elleDegis?.(true); } else degis(x); } });
  const lid = `${id}-liste`;
  if (elle) return <div className="liste-kutusu">
    <input id={id} value={deger} placeholder={elleYerTutucu} autoComplete="off" onChange={(e) => degis(e.target.value)} />
    {elleDegis && <button type="button" className="secim-cip kucuk-bag" onClick={() => { degis(''); elleDegis(false); }}>Listeye Dön</button>}
  </div>;
  return <div className="liste-kutusu" onBlur={k.kokBlur}>
    <input id={id} value={q} autoComplete="off" placeholder={yerTutucu ?? 'Yazıp listeden seçiniz'} role="combobox" aria-autocomplete="list"
      aria-expanded={k.acik && liste.length > 0} aria-controls={lid} aria-activedescendant={k.acik && k.etkin >= 0 ? `${lid}-${k.etkin}` : undefined}
      onFocus={() => k.setAcik(true)} onClick={() => k.setAcik(true)} onKeyDown={k.onKeyDown} onChange={(e) => { setQ(e.target.value); k.setAcik(true); k.setEtkin(-1); }} />
    {k.acik && liste.length > 0 && <div id={lid} className="oneri-listesi lk-liste" role="listbox">{liste.map((x, n) => <button type="button" tabIndex={-1} key={x} id={`${lid}-${n}`} role="option" aria-selected={x === deger}
      className={`oneri${n === k.etkin ? ' etkin' : ''}${x === digerEtiket ? ' diger' : ''}`} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => k.setEtkin(n)} onClick={() => k.sec(x)}>{x}</button>)}</div>}
  </div>;
}

/** SEC-1: resmî değer listesi (deger_listesi) önbellekli okunur; liste gelmezse boş dizi. */
const LISTE_ONBELLEK = new Map<string, Promise<string[]>>();
export function useDegerListesi(kod: string) {
  const [l, setL] = useState<string[] | null>(null);
  useEffect(() => {
    let p = LISTE_ONBELLEK.get(kod);
    if (!p) { p = istek<{ deger: string }[]>(`/deger-listesi/${kod}`).then((x) => x.map((y) => y.deger)).catch(() => { LISTE_ONBELLEK.delete(kod); return []; }); LISTE_ONBELLEK.set(kod, p); }
    let gecerli = true; void p.then((x) => { if (gecerli) setL(x); }); return () => { gecerli = false; };
  }, [kod]);
  return l;
}

/**
 * SEC-1 (CEO 30.12.2026): resmî listesi olan alan serbest metin değil seçim kutusudur. Seçenekler resmî listeden (kaynaktan doğrudan) gelir; en altta "Diğer"
 * seçilirse altında kısa metin kutusu açılır ve yazılan metin değer olur. Liste okunamazsa alan serbest metin kalır (iş durmaz). Değer listede yoksa
 * (eski kayıt) "Diğer" seçili ve metin dolu görünür.
 */
export function ResmiListeSecimi({ id, liste, deger, degis, required, digerYerTutucu = 'Kısaca yazınız', diger = true, haric }: {
  id: string; liste: string; deger: string; degis: (x: string) => void; required?: boolean; digerYerTutucu?: string; /** false: yalnız listeden seçilir. */ diger?: boolean; /** Listede olup bu alanda seçilmeyecek değerler. */ haric?: string[];
}) {
  const zor = required ? { required: true } : {}; // etiket çağıran tarafta; özellik burada yayılır
  const ham = useDegerListesi(liste); const l = ham && haric ? ham.filter((x) => !haric.includes(x)) : ham; const [elle, setElle] = useState(false);
  if (l === null) return <select id={id} disabled><option>Liste yükleniyor.</option></select>;
  if (!l.length) return <input id={id} {...zor} value={deger} onChange={(e) => degis(e.target.value)} />;
  const digerde = diger && (elle || (deger !== '' && !l.includes(deger)));
  return <>
    <select id={id} {...zor} value={digerde ? '__diger' : deger} onChange={(e) => { if (e.target.value === '__diger') { setElle(true); degis(''); } else { setElle(false); degis(e.target.value); } }}>
      <option value="">Seçiniz</option>{l.map((x) => <option key={x}>{x}</option>)}{diger && <option value="__diger">Diğer</option>}
    </select>
    {digerde && <input id={`${id}-d`} aria-label="Diğer (Açıklama)" {...zor} placeholder={digerYerTutucu} value={deger} onChange={(e) => degis(e.target.value)} />}
  </>;
}

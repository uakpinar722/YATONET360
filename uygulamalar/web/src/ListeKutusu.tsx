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
  const suz = useMemo(() => secenekler.filter((x) => sirala(x, ara) < (sira ? 9 : 3)).sort((x, z) => sirala(x, ara) - sirala(z, ara) || x.localeCompare(z, 'tr')).slice(0, 500), [secenekler, ara]); // eslint-disable-line react-hooks/exhaustive-deps · CEO 31.12.2026: liste 50'de kesilmez (bayrakta bütün ülkeler)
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

/** LST-1: Türkçe büyük / küçük harf duyarsız eşleşme anahtarı ("TÜRKİYE" = "Türkiye", "istanbul" = "İstanbul"). */
const trAnahtar = (x: string) => x.trim().toLocaleUpperCase('tr').replace(/\s+/g, ' ');
const trBul = (l: readonly string[], x: string) => l.find((y) => trAnahtar(y) === trAnahtar(x));
const trSira = (ad: string, q: string) => { const r = eslesmeSirasi(ad, q); return r >= 3 ? 9 : r; }; // eşleşmeyen gösterilmez

/**
 * LST-1 (CEO 30.12.2026): yat bayrağı resmî ülke listesinden (LST_ULKE: ISO 3166-1, Dışişleri adları, GKRY, KKTC ve Kosova) aranarak seçilir; Türkiye en üstte,
 * diğerleri alfabetik. Listede olmayan bayrak "Diğer (Listede Yok)" ile yazılır. Eski serbest metin değer listedeki bir adla harf farkı dışında aynıysa o ad
 * seçili görünür (kayıt yeniden yazılmaz); değilse Diğer seçili ve metin dolu görünür. Liste okunamazsa alan serbest metin kalır.
 */
export function UlkeSecimi({ id, deger, degis, yerTutucu }: { id: string; deger: string; degis: (x: string) => void; yerTutucu?: string }) {
  const l = useDegerListesi('LST_ULKE'); const [elle, setElle] = useState(false);
  const sirali = useMemo(() => (l ? [...l.filter((x) => x === 'Türkiye'), ...l.filter((x) => x !== 'Türkiye')] : []), [l]);
  if (l === null) return <select id={id} disabled><option>Liste yükleniyor.</option></select>;
  if (!l.length) return <input id={id} value={deger} placeholder={yerTutucu} onChange={(e) => degis(e.target.value)} />;
  const es = trBul(sirali, deger);
  const sira = (ad: string, q: string) => { const r = eslesmeSirasi(ad, q); return r >= 3 ? 9 : r * 2 + (ad === 'Türkiye' ? 0 : 1); };
  return <ListeKutusu id={id} secenekler={sirali} deger={es ?? deger} degis={degis} digerEtiket="Diğer (Listede Yok)" elle={elle || (deger.trim() !== '' && !es)} elleDegis={setElle} sira={sira} yerTutucu={yerTutucu ?? 'Ülke adını yazıp listeden seçiniz'} elleYerTutucu="Bayrak ülkesini yazınız" />;
}

/** LST-1: il listesi ve ile göre ilçe listesi (GET /il-ilce, genele açık) önbellekli okunur. */
const IL_ONBELLEK = new Map<string, Promise<string[]>>();
function useIlIlce(il: string | null) {
  const anahtar = il === null ? '' : trAnahtar(il); const [l, setL] = useState<string[] | null>(null);
  useEffect(() => {
    if (il !== null && !anahtar) { setL([]); return; }
    let p = IL_ONBELLEK.get(anahtar);
    if (!p) { p = istek<{ iller?: string[]; ilceler?: string[] }>(il === null ? '/il-ilce' : `/il-ilce?il=${encodeURIComponent(il)}`).then((x) => x.iller ?? x.ilceler ?? []).catch(() => { IL_ONBELLEK.delete(anahtar); return []; }); IL_ONBELLEK.set(anahtar, p); }
    let gecerli = true; void p.then((x) => { if (gecerli) setL(x); }); return () => { gecerli = false; };
  }, [anahtar]); // eslint-disable-line react-hooks/exhaustive-deps
  return l;
}

/**
 * LST-1 (CEO 30.12.2026, K4, K5): adreste il, ardından yalnız o ilin ilçeleri listeden seçilir (T.C. İçişleri Bakanlığı Mülki İdare Envanteri; "İstanbul", "Kemalpaşa").
 * İl değişince ilçe boşalır. Yurt dışı veya listede olmayan değer "Diğer (Listede Yok)" ile yazılır; eski kayıttaki büyük harf ya da harf farkı listedeki adla eşleşir.
 */
export function IlIlceSecimi({ idIl, idIlce, il, ilce, degisIl, degisIlce, etiketIl = 'İl', etiketIlce = 'İlçe', zorunlu }: {
  idIl: string; idIlce: string; il: string; ilce: string; degisIl: (x: string) => void; degisIlce: (x: string) => void; etiketIl?: string; etiketIlce?: string; zorunlu?: boolean;
}) {
  const iller = useIlIlce(null); const [ilElle, setIlElle] = useState(false); const [ilceElle, setIlceElle] = useState(false);
  const ilEs = iller ? trBul(iller, il) : undefined;
  const ilceler = useIlIlce(ilEs ?? '');
  const ilceEs = ilceler ? trBul(ilceler, ilce) : undefined;
  const ilDiger = Boolean(iller?.length) && (ilElle || (il.trim() !== '' && !ilEs));
  const yaz = (k: string, e: string, d: string, f: (x: string) => void) => <><label htmlFor={k}>{e}</label><input id={k} required={zorunlu} value={d} onChange={(x) => f(x.target.value)} /></>;
  if (!iller?.length) return <>{yaz(idIl, etiketIl, il, degisIl)}{yaz(idIlce, etiketIlce, ilce, degisIlce)}</>; // liste okunamazsa serbest metin
  return <>
    <label htmlFor={idIl}>{etiketIl}</label>
    <ListeKutusu id={idIl} secenekler={iller} deger={ilEs ?? il} degis={(x) => { degisIl(x); if (trAnahtar(x) !== trAnahtar(il)) { degisIlce(''); setIlceElle(false); } }} digerEtiket="Diğer (Listede Yok)" elle={ilDiger} elleDegis={setIlElle} sira={trSira} yerTutucu="İl adını yazıp listeden seçiniz" elleYerTutucu="İl veya bölge adını yazınız" />
    <label htmlFor={idIlce}>{etiketIlce}</label>
    {ilDiger || !ilEs ? <input id={idIlce} required={zorunlu} value={ilce} disabled={!ilDiger && !ilEs} placeholder={!ilDiger && !ilEs ? 'Önce ili seçiniz' : 'İlçe adını yazınız'} onChange={(e) => degisIlce(e.target.value)} />
      : <ListeKutusu id={idIlce} secenekler={ilceler ?? []} deger={ilceEs ?? ilce} degis={degisIlce} digerEtiket="Diğer (Listede Yok)" elle={ilceElle || (ilce.trim() !== '' && Boolean(ilceler?.length) && !ilceEs)} elleDegis={setIlceElle} sira={trSira} yerTutucu="İlçe adını yazıp listeden seçiniz" elleYerTutucu="İlçe adını yazınız" />}
  </>;
}

/** LST-1: yalnız il seçimi (ilçesi olmayan adres alanları ve tek alan değişiklik talepleri). */
export function IlSecimi({ id, deger, degis }: { id: string; deger: string; degis: (x: string) => void }) {
  const l = useIlIlce(null); const [elle, setElle] = useState(false);
  if (!l?.length) return <input id={id} value={deger} onChange={(e) => degis(e.target.value)} />;
  const es = trBul(l, deger);
  return <ListeKutusu id={id} secenekler={l} deger={es ?? deger} degis={degis} digerEtiket="Diğer (Listede Yok)" elle={elle || (deger.trim() !== '' && !es)} elleDegis={setElle} sira={trSira} yerTutucu="İl adını yazıp listeden seçiniz" elleYerTutucu="İl veya bölge adını yazınız" />;
}
/** LST-1: verilen ilin ilçeleri arasından seçim; il listede yoksa serbest metin. */
export function IlceSecimi({ id, il, deger, degis }: { id: string; il: string; deger: string; degis: (x: string) => void }) {
  const l = useIlIlce(il || ''); const [elle, setElle] = useState(false);
  if (!l?.length) return <input id={id} value={deger} onChange={(e) => degis(e.target.value)} />;
  const es = trBul(l, deger);
  return <ListeKutusu id={id} secenekler={l} deger={es ?? deger} degis={degis} digerEtiket="Diğer (Listede Yok)" elle={elle || (deger.trim() !== '' && !es)} elleDegis={setElle} sira={trSira} yerTutucu="İlçe adını yazıp listeden seçiniz" elleYerTutucu="İlçe adını yazınız" />;
}

import { useEffect, useState } from 'react';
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
export const MARKA_YONLENDIRME = "Marka ve model listesi kaynakla doğrulanarak dolduruluyor. Listede yoksa 'Listede yok (Diğer)' kutusunu işaretleyip yazınız; kayıt Teknik Müdür onayına gider.";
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

export function YatMarka({ id, mevcut, gonder }: { id: string; mevcut: string; gonder: (g: { markaModelId?: string; markaDiger?: string; modelDiger?: string }) => void }) {
  const [marka, setMarka] = useState(''); const [, setMarkalar] = useState<{ marka: string }[]>([]); const [modeller, setModeller] = useState<Model[]>([]);
  const [modelId, setModelId] = useState(''); const [diger, setDiger] = useState(false); const [dMarka, setDMarka] = useState(''); const [dModel, setDModel] = useState('');
  useEffect(() => {
    if (!marka.trim() || diger) { setMarkalar([]); return; }
    void istek<{ marka: string }[]>(`/yat/marka?q=${encodeURIComponent(marka)}`).then((l) => {
      setMarkalar(l);
      const es = l.find((m) => m.marka.toLocaleLowerCase('tr') === marka.toLocaleLowerCase('tr'));
      if (es) { setModelId(''); void istek<Model[]>(`/yat/model?marka=${encodeURIComponent(es.marka)}`).then(setModeller).catch(() => {}); } else { setModeller([]); setModelId(''); }
    }).catch(() => {});
  }, [marka, diger]);
  const hazir = diger ? Boolean(dMarka.trim() && dModel.trim()) : Boolean(modelId);
  return <div className="yat-marka">
    <div className="iki-tarih">
      {!diger ? <>
        <div><label htmlFor={`ym-m-${id}`}>Marka{mevcut ? ` (Kayıtlı: ${mevcut})` : ''}</label>
          <MarkaAra id={`ym-m-${id}`} deger={marka} degis={setMarka} /></div>
        <div><label htmlFor={`ym-o-${id}`}>Model</label>
          <select id={`ym-o-${id}`} value={modelId} onChange={(e) => setModelId(e.target.value)} disabled={!modeller.length}>
            <option value="">{modeller.length ? 'Seçiniz' : 'Önce markayı seçiniz'}</option>
            {modeller.map((m) => <option key={m.kimlik} value={m.kimlik}>{m.model}{m.boy_m ? ` · ${String(m.boy_m).replace('.', ',')} m` : ''}</option>)}
          </select></div>
      </> : <>
        <div><label htmlFor={`ym-dm-${id}`}>Marka (Listede Yok)</label><input id={`ym-dm-${id}`} value={dMarka} onChange={(e) => setDMarka(e.target.value)} /></div>
        <div><label htmlFor={`ym-do-${id}`}>Model (Listede Yok)</label><input id={`ym-do-${id}`} value={dModel} onChange={(e) => setDModel(e.target.value)} /></div>
      </>}
    </div>
    <label className="kutu" htmlFor={`ym-d-${id}`}><input id={`ym-d-${id}`} type="checkbox" checked={diger} onChange={(e) => setDiger(e.target.checked)} /> Listede yok (Diğer); bilinmiyorsa "Bilinmiyor" yazınız</label>
    <button type="button" className="btn2 birincil" disabled={!hazir} onClick={() => gonder(diger ? { markaDiger: dMarka.trim(), modelDiger: dModel.trim() } : { markaModelId: modelId })}>Marka ve Modeli Kaydet</button>
  </div>;
}

import { useEffect, useState } from 'react';
import { istek } from './api';

type Model = { kimlik: string; model: string; boy_m: number | null; govde_malzemesi: string | null };

/**
 * CEO 17.12.2026: portaldan gelen yatta marka ve model boş kalıyordu; Teklif aşamasına geçiş markayı istediği için dosya ekranından da girilir.
 * Marka yazdıkça liste daralır, model markaya göre gelir; listede yoksa "Diğer" ile yazılır ve marka–model onayına düşer.
 */
export function YatMarka({ id, mevcut, gonder }: { id: string; mevcut: string; gonder: (g: { markaModelId?: string; markaDiger?: string; modelDiger?: string }) => void }) {
  const [marka, setMarka] = useState(''); const [markalar, setMarkalar] = useState<{ marka: string }[]>([]); const [modeller, setModeller] = useState<Model[]>([]);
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
          <input id={`ym-m-${id}`} list={`ym-ml-${id}`} value={marka} onChange={(e) => setMarka(e.target.value)} placeholder="Yazmaya başlayın" autoComplete="off" />
          <datalist id={`ym-ml-${id}`}>{markalar.map((m) => <option key={m.marka} value={m.marka} />)}</datalist></div>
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

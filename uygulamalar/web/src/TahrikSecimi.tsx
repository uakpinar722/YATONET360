import { useEffect, useState } from 'react';
import { istek } from './api';
import { DIGER_TAHRIK, tahrikEslestir } from './tahrik';
export { DIGER_TAHRIK, tahrikEksik, tahrikEslestir } from './tahrik';

/**
 * THR-1 (CEO 30.12.2026): tahrik türü resmî değer listesinden (LST_TAHRIK_TURU) seçilir. "Diğer" seçilince hemen altında zorunlu metin kutusu açılır ve
 * yazılan metin tahrik_turu alanına olduğu gibi kaydedilir. Kayıtlı değer listedeki bir değerle (büyük-küçük harf ve Türkçe harf farkı gözetilmeden) aynıysa o
 * seçili görünür; değilse (ör. "diesel") Diğer seçili ve metni korunmuş görünür. Veri yeniden yazılmaz.
 */
let LISTE: Promise<string[]> | null = null;
const listeAl = () => (LISTE ??= istek<{ deger: string }[]>('/deger-listesi/LST_TAHRIK_TURU').then((l) => l.map((x) => x.deger)).catch(() => { LISTE = null; return []; }));

export function TahrikSecimi({ id, deger, degis, digerBos, bilinmiyorYok = false }: { id: string; deger: string; degis: (x: string) => void; /** Diğer seçili ve metin boşken true. */ digerBos?: (b: boolean) => void; /** U5-Y03 (K40, YTB-3): hasar onarımı açılışında "Bilinmiyor" sunulmaz. */ bilinmiyorYok?: boolean }) {
  const [liste, setListe] = useState<string[]>([]); const [digerAcik, setDigerAcik] = useState(false);
  useEffect(() => { void listeAl().then(setListe); }, []);
  const e = tahrikEslestir(deger, liste); const secim = digerAcik && !deger.trim() ? DIGER_TAHRIK : e.secim;
  useEffect(() => { digerBos?.(secim === DIGER_TAHRIK && !deger.trim()); }, [secim, deger]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="tahrik-secimi">
    <select id={id} value={secim} onChange={(x) => { const v = x.target.value; if (v === DIGER_TAHRIK) { setDigerAcik(true); degis(''); } else { setDigerAcik(false); degis(v); } }}>
      <option value="">Seçiniz</option>
      {liste.filter((x) => !bilinmiyorYok || x.trim().toLocaleLowerCase('tr') !== 'bilinmiyor').map((x) => <option key={x} value={x}>{x}</option>)}
      {liste.length > 0 && e.secim === DIGER_TAHRIK && !liste.includes(DIGER_TAHRIK) && <option value={DIGER_TAHRIK}>{DIGER_TAHRIK}</option>}
    </select>
    {secim === DIGER_TAHRIK && <><label htmlFor={`${id}-d`}>Diğer Tahrik Türü</label>
      <input id={`${id}-d`} required value={secim === DIGER_TAHRIK ? (e.secim === DIGER_TAHRIK ? e.metin : '') : ''} aria-invalid={!deger.trim()} placeholder="Tahrik türünü yazınız" onChange={(x) => degis(x.target.value)} /></>}
  </div>;
}


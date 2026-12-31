import { createContext, useContext, type ReactNode } from 'react';
import { DurumSatiri } from './DurumSatiri';

/**
 * YG-1567: alan–değer satırı. YAN-1 (CEO 30.12.2026): art arda gelen alan–değer satırları duyarlı ızgaradır (geniş ekranda 3, orta ekranda 2, 390 px'te 1 sütun);
 * etiket değerin üstünde küçük gri; uzun değer (genis) tam satır. Boş değer düzenlenebilir bölümde soluk "Girilmedi" yazar, özet kartlarında (.ozet-kart, .oz-liste) gizlenir.
 */
const bosMu = (c: ReactNode) => c === null || c === undefined || c === false || (typeof c === 'string' && (!c.trim() || c.trim() === '—' || c.trim() === '-'));
/** CEO 31.12.2026: bosRozet verilen ızgarada boş değer soluk "Girilmedi" yerine Tamamlanacak Bilgiler deseniyle uyumlu sarı "Eksik" rozetidir. */
const BosRozet = createContext(false);
export const AD = ({ et, children, genis }: { et: string; children: ReactNode; genis?: boolean }) => {
  const rozet = useContext(BosRozet);
  const bos = bosMu(children);
  return <div className={`ad${genis ? ' ad-genis' : ''}${bos ? ' ad-bos' : ''}`}><span className="ad-et">{et}</span><span className="ad-ay">: </span><span className="ad-d">{bos ? (rozet ? <em className="rozet sari ad-eksik">Eksik</em> : <span className="ad-girilmedi">Girilmedi</span>) : children}</span></div>;
};

/**
 * YAN-1: alan–değer bloğu. Eksik alan varsa bloğun altında tek sarı satır: eksik alanlar madde (çip) olarak ve "Eksikleri Gir" düğmesi.
 */
export function AlanIzgara({ children, eksik, eksikGir, sinif, bosRozet = false }: { children: ReactNode; eksik?: string[]; eksikGir?: () => void; /** CEO 31.12.2026: ek görünüm sınıfı (ör. yat-kart) */ sinif?: string; bosRozet?: boolean }) {
  return <><BosRozet.Provider value={bosRozet}><div className={`ad-izgara${sinif ? ` ${sinif}` : ''}`}>{children}</div></BosRozet.Provider>
    {eksik && eksik.length > 0 && <DurumSatiri tur="dikkat" bas={`${eksik.length} bilgi girilmedi`} alanlar={eksik} dugme={eksikGir ? <button type="button" className="btn2 kucuk birincil" onClick={eksikGir}>Eksikleri Gir</button> : undefined} />}</>;
}

/**
 * OZT-1 (CEO 30.12.2026): özet kartlarının ortak tanım listesi. Kenarlıksız iki sütun (etiket · değer), isteğe bağlı grup başlıkları; boş değerli satır ve
 * satırı kalmayan grup yazılmaz ("—" görünmez). Telefonda etiket değerin üstünde.
 */
export type OzetSatiri = [string, ReactNode];
export type OzetGrubu = { baslik?: string; satirlar: OzetSatiri[] };
export function OzetTanim({ gruplar }: { gruplar: OzetGrubu[] }) {
  const g = gruplar.map((x) => ({ ...x, satirlar: x.satirlar.filter(([, v]) => !bosMu(v)) })).filter((x) => x.satirlar.length);
  if (!g.length) return null;
  return <dl className="ozet-tanim">{g.map((x, n) => <div key={x.baslik ?? n} className="ot-grup">
    {x.baslik && <div className="ot-grup-bas">{x.baslik}</div>}
    {x.satirlar.map(([a, v], i) => <div key={`${a}-${i}`} className="ot-satir"><dt>{a}</dt><dd>{v}</dd></div>)}
  </div>)}</dl>;
}

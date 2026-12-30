import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { istek } from './api';

/**
 * CEO 15.12.2026: haritalarda her işaretin üzerine gelince ne ifade ettiği bilgi kutusunda görünür; haritanın altında hangi şeklin
 * ve rengin neyi gösterdiği açıklama satırında yazılır. Altlık YATONET 360 sunucusundan gelir (dış harita servisi kullanılmaz).
 */
export type Altlik = { cerceve: { bati: number; guney: number; dogu: number; kuzey: number }; halkalar: { tr: boolean; n: [number, number][] }[]; kaynak: string };
export const HG = 900, HY = 420;

export function useAltlik() {
  const [a, setA] = useState<Altlik | null>(null);
  useEffect(() => { void istek<Altlik>('/harita/altlik').then(setA).catch(() => setA(null)); }, []);
  if (!a) return null;
  const c = a.cerceve; const k = Math.cos((((c.guney + c.kuzey) / 2) * Math.PI) / 180);
  const o = Math.min(HG / ((c.dogu - c.bati) * k), HY / (c.kuzey - c.guney));
  const px = (b: number) => (b - c.bati) * k * o; const py = (e: number) => (c.kuzey - e) * o;
  const yol = (n: [number, number][]) => `M${n.map(([b, e]) => `${px(b).toFixed(1)},${py(e).toFixed(1)}`).join('L')}Z`;
  const zemin = a.halkalar.map((h, i) => <path key={`z${i}`} d={yol(h.n)} fill={h.tr ? '#fff' : '#dde3ea'} stroke="#9aa6b2" strokeWidth={0.6} />);
  return { a, px, py, zemin };
}

export type Ipucu = { baslik: string; satirlar: string[] };
/** Bilgi kutusu: işaretin üzerine gelince imlecin yanında açılır. */
export function useIpucu() {
  const kap = useRef<HTMLDivElement>(null); const [t, setT] = useState<(Ipucu & { x: number; y: number }) | null>(null);
  const goster = (i: Ipucu) => (e: MouseEvent) => { const r = kap.current?.getBoundingClientRect(); if (r) setT({ ...i, x: e.clientX - r.left, y: e.clientY - r.top }); };
  const olay = (i: Ipucu) => ({ onMouseEnter: goster(i), onMouseMove: goster(i), onMouseLeave: () => setT(null), style: { cursor: 'pointer' } });
  const kutu = t && <div className="hr-ipucu" style={{ left: t.x, top: t.y, transform: `translate(${t.x > 560 ? 'calc(-100% - 14px)' : '14px'}, ${t.y > 250 ? 'calc(-100% - 10px)' : '10px'})` }} role="tooltip">
    <b>{t.baslik}</b>{t.satirlar.map((s) => <span key={s}>{s}</span>)}</div>;
  return { kap, olay, kutu };
}

export type SekilTuru = 'daire' | 'kare' | 'ucgen' | 'elmas' | 'arti' | 'halka' | 'kabarcik';
/** CEO 30.12.2026: kare ve elmas işaretler içi dolu (renk belirgin). Haritadaki işaret şekli; açıklama satırında da aynı şekil kullanılır. */
export function sekilCiz(tur: SekilTuru, x: number, y: number, renk: string, r = 5, ek: Record<string, unknown> = {}): ReactNode {
  if (tur === 'kare') return <rect x={x - r * 0.75} y={y - r * 0.75} width={r * 1.5} height={r * 1.5} fill={renk} stroke="#fff" strokeWidth={1} {...ek} />;
  if (tur === 'ucgen') return <polygon points={`${x},${y - r} ${x - r},${y + r * 0.8} ${x + r},${y + r * 0.8}`} fill={renk} stroke="#fff" strokeWidth={0.8} {...ek} />;
  if (tur === 'elmas') return <polygon points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`} fill={renk} stroke="#fff" strokeWidth={1} {...ek} />;
  if (tur === 'arti') return <path d={`M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}`} stroke={renk} strokeWidth={2} {...ek} />;
  if (tur === 'halka') return <circle cx={x} cy={y} r={r} fill="#fff" fillOpacity={0.4} stroke={renk} strokeWidth={2} {...ek} />;
  if (tur === 'kabarcik') return <circle cx={x} cy={y} r={r} fill={renk} fillOpacity={0.35} stroke={renk} {...ek} />;
  return <circle cx={x} cy={y} r={r} fill={renk} stroke="#fff" strokeWidth={1.2} {...ek} />;
}

export type LejantOgesi = { sekil: SekilTuru; renk: string; et: string; aciklama?: string; adet?: number };
/** Haritanın altındaki açıklama: şekil, ne olduğu, kısa açıklama ve adet. */
export function Lejant({ baslik, ogeler, gizli, degistir, katmanAcik, katmanDegistir }: { baslik?: string; ogeler: LejantOgesi[]; gizli?: string[]; degistir?: (et: string) => void; katmanAcik?: boolean; katmanDegistir?: () => void }) {
  if (!ogeler.length) return null;
  // CEO 15.12.2026: seçimli lejant — başlıktaki anahtar katmanı, öğe kutuları o öğeyi haritada açıp kapatır.
  const secimli = Boolean(degistir); const acik = katmanAcik ?? true;
  return <div className={`hr-lejant${acik ? '' : ' kapali'}`}>{baslik && (katmanDegistir ? <label className="hk-ust hr-lejant-baslik"><input type="checkbox" className="gizli" checked={acik} onChange={katmanDegistir} /><span className="hk-anahtar" aria-hidden="true"><span /></span><b>{baslik}</b></label> : <div className="hr-lejant-baslik">{baslik}</div>)}
    <div className="hr-lejant-ogeler">{ogeler.map((o) => { const secili = acik && !gizli?.includes(o.et); const ic = <><svg width={22} height={22} viewBox="0 0 22 22" aria-hidden="true">{sekilCiz(o.sekil, 11, 11, o.renk, 7)}</svg>
      <span><b>{o.et}</b>{o.aciklama && <small>{o.aciklama}</small>}</span>{o.adet !== undefined ? <em className="rozet gri hr-adet">{o.adet.toLocaleString('tr-TR')}</em> : <span />}</>;
      return secimli ? <label key={`${o.sekil}${o.renk}${o.et}`} className={['hr-lejant-oge', 'secimli', secili ? 'secili' : ''].join(' ').trim()}><input type="checkbox" checked={secili} onChange={() => { if (!acik && katmanDegistir) { katmanDegistir(); if (gizli?.includes(o.et)) degistir!(o.et); } else degistir!(o.et); }} />{ic}</label>
        : <div key={`${o.sekil}${o.renk}${o.et}`} className="hr-lejant-oge">{ic}</div>; })}</div></div>;
}

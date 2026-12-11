import type { ReactNode } from 'react';

/**
 * CEO 11.12.2026: gösterge sayfaları için dış kütüphanesiz SVG grafikler (YG-1336: tarayıcı dış servise bağlanmaz).
 * KpiKutu: özet sayı kutusu; Halka: yüzde ve hedef çizgili halka; Cubuklar: yatay çubuk grafik; Sutunlar: aylık sütun grafik; Doluluk: ince ilerleme çubuğu.
 */
export const RENK = { lac: '#16233F', brz: '#A6743E', yesil: '#2E7D4F', sari: '#C9861A', turuncu: '#E8711C', kirmizi: '#C0392B', gri: '#9AA3AD', mavi: '#2F6FD6' };

export function KpiKutu({ et, deger, alt, ton = 'lac' }: { et: string; deger: ReactNode; alt?: ReactNode; ton?: 'lac' | 'yesil' | 'sari' | 'kirmizi' | 'brz' }) {
  return <div className={`kpi kpi-${ton}`}><div className="kpi-et">{et}</div><div className="kpi-deger">{deger}</div>{alt && <div className="kpi-alt">{alt}</div>}</div>;
}

/** Yüzde halkası; hedef verilirse halka üzerinde hedef çizgisi; renk hedefe göre (altı sarı, çok altı kırmızı). */
export function Halka({ oran, hedef, uyari, et, boyut = 150 }: { oran: number | null; hedef?: number; uyari?: number; et?: string; boyut?: number }) {
  const r = 52, c = 2 * Math.PI * r; const o = Math.max(0, Math.min(100, oran ?? 0));
  const renk = oran === null ? RENK.gri : hedef === undefined || o >= hedef ? RENK.yesil : uyari !== undefined && o < uyari ? RENK.kirmizi : RENK.sari;
  const hA = hedef !== undefined ? (hedef / 100) * 2 * Math.PI - Math.PI / 2 : 0;
  return <svg className="halka" width={boyut} height={boyut} viewBox="0 0 140 140" role="img" aria-label={`${et ?? 'Oran'}: ${oran === null ? 'veri yok' : `%${o}`}${hedef !== undefined ? `, hedef %${hedef}` : ''}`}>
    <circle cx="70" cy="70" r={r} fill="none" stroke="#ECE6DC" strokeWidth="14" />
    {oran !== null && o > 0 && <circle cx="70" cy="70" r={r} fill="none" stroke={renk} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(o / 100) * c} ${c}`} transform="rotate(-90 70 70)" />}
    {hedef !== undefined && <line x1={70 + 42 * Math.cos(hA)} y1={70 + 42 * Math.sin(hA)} x2={70 + 64 * Math.cos(hA)} y2={70 + 64 * Math.sin(hA)} stroke={RENK.lac} strokeWidth="3" />}
    <text x="70" y={et ? 66 : 72} textAnchor="middle" dominantBaseline="central" fontSize="26" fontWeight="800" fill={RENK.lac}>{oran === null ? '—' : `%${o.toLocaleString('tr-TR')}`}</text>
    {et && (() => { const k = et.split(' '); const iki = et.length > 14 && k.length > 1; const y1 = k.slice(0, Math.ceil(k.length / 2)).join(' '); const y2 = k.slice(Math.ceil(k.length / 2)).join(' ');
      return iki ? <text x="70" y="90" textAnchor="middle" fontSize="10" fill="#6B7280"><tspan x="70">{y1}</tspan><tspan x="70" dy="12">{y2}</tspan></text> : <text x="70" y="92" textAnchor="middle" fontSize="11" fill="#6B7280">{et}</text>; })()}
  </svg>;
}

/** Yatay çubuk grafik; en büyük değer tam genişlik. */
export function Cubuklar({ veri, bicim = (x) => x.toLocaleString('tr-TR') }: { veri: { et: string; deger: number; renk?: string }[]; bicim?: (x: number) => string }) {
  const ust = Math.max(1, ...veri.map((x) => x.deger));
  return <div className="cubuklar">{veri.map((x) => <div key={x.et} className="cb-satir"><span className="cb-et">{x.et}</span>
    <span className="cb-iz"><span className="cb-dolum" style={{ width: `${(x.deger / ust) * 100}%`, background: x.renk ?? RENK.brz }} /></span><span className="cb-deger">{bicim(x.deger)}</span></div>)}</div>;
}

/** Aylık sütun grafik (12 ay); seçili ay vurgulu. */
export function Sutunlar({ veri, etiketler, bicim = (x) => x.toLocaleString('tr-TR'), vurgu }: { veri: number[]; etiketler: string[]; bicim?: (x: number) => string; vurgu?: number }) {
  const ust = Math.max(1, ...veri); const G = 480, Y = 150, w = G / veri.length;
  return <svg className="sutunlar" viewBox={`0 0 ${G} ${Y + 22}`} role="img" aria-label={veri.map((d, i) => `${etiketler[i]}: ${bicim(d)}`).join(', ')}>
    <line x1="0" y1={Y} x2={G} y2={Y} stroke="#DDD5C8" />
    {veri.map((d, i) => { const h = (d / ust) * (Y - 12); return <g key={i}><rect x={i * w + w * 0.18} y={Y - h} width={w * 0.64} height={h} rx="3" fill={i === vurgu ? RENK.lac : RENK.brz} opacity={d ? 1 : 0.25}><title>{`${etiketler[i]}: ${bicim(d)}`}</title></rect>
      <text x={i * w + w / 2} y={Y + 15} textAnchor="middle" fontSize="11" fill="#6B7280">{etiketler[i]}</text></g>; })}
  </svg>;
}

/** İnce doluluk çubuğu; %100 üstü kırmızı, %80 üstü sarı. */
export function Doluluk({ oran }: { oran: number | null }) {
  const o = oran ?? 0; const r = o > 100 ? RENK.kirmizi : o >= 80 ? RENK.sari : RENK.yesil;
  return <span className="doluluk" role="progressbar" aria-valuenow={o} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.min(100, o)}%`, background: oran === null ? RENK.gri : r }} /></span>;
}

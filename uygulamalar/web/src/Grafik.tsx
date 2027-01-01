import { useId, type ReactNode } from 'react';

/**
 * CEO 11.12.2026: gösterge sayfaları için dış kütüphanesiz SVG grafikler (YG-1336: tarayıcı dış servise bağlanmaz).
 * KpiKutu: özet sayı kutusu; Halka: yüzde ve hedef çizgili halka; Cubuklar: yatay çubuk grafik; Sutunlar: aylık sütun grafik; Doluluk: ince ilerleme çubuğu.
 */
export const RENK = { lac: '#16233F', brz: '#A6743E', yesil: '#2E7D4F', sari: '#C9861A', turuncu: '#E8711C', kirmizi: '#C0392B', gri: '#9AA3AD', mavi: '#2F6FD6' };

/** CEO 30.12.2026: oran verilirse kutunun altında hedef çizgili ince çubuk grafik. */
export function KpiKutu({ et, deger, alt, ton = 'lac', oran, hedef }: { et: string; deger: ReactNode; alt?: ReactNode; ton?: 'lac' | 'yesil' | 'sari' | 'kirmizi' | 'brz'; oran?: number | null; hedef?: number }) {
  const o = oran === undefined || oran === null ? null : Math.max(0, Math.min(100, oran));
  return <div className={`kpi kpi-${ton}`}><div className="kpi-et">{et}</div><div className="kpi-deger">{deger}</div>
    {oran !== undefined && <span className="kpi-cubuk" role="progressbar" aria-label={et} aria-valuemin={0} aria-valuemax={100} aria-valuenow={o ?? undefined}><span className="kpi-dolu" style={{ width: `${o ?? 0}%` }} />{hedef !== undefined && <span className="kpi-hedef" style={{ left: `${hedef}%` }} title={`Hedef %${hedef}`} />}</span>}
    {alt && <div className="kpi-alt">{alt}</div>}</div>;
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
  // GRF-1 (CEO 24.12.2026): tam genişlik, ızgara çizgileri ve eksen değerleri; sıfır olmayan sütunun üstünde kısa değer.
  const ust = Math.max(1, ...veri); const sol = 44, G = 720, Y = 190, ust2 = 22, w = (G - sol) / veri.length; const yk = (d: number) => Y - (d / ust) * (Y - ust2);
  const kisa = (d: number) => (d >= 1_000_000 ? `${(d / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mn` : d >= 1000 ? `${(d / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} bin` : d.toLocaleString('tr-TR', { maximumFractionDigits: 0 }));
  return <svg className="sutunlar" viewBox={`0 0 ${G} ${Y + 24}`} role="img" aria-label={veri.map((d, i) => `${etiketler[i]}: ${bicim(d)}`).join(', ')}>
    {[0, 0.5, 1].map((p) => <g key={p}><line x1={sol} y1={yk(ust * p)} x2={G} y2={yk(ust * p)} stroke={p ? '#EFE9DF' : '#DDD5C8'} /><text x={sol - 6} y={yk(ust * p) + 4} textAnchor="end" fontSize="11" fill="#8A93A0">{kisa(ust * p)}</text></g>)}
    {veri.map((d, i) => { const h = Y - yk(d); const x = sol + i * w; return <g key={i}><rect x={x + w * 0.2} y={Y - h} width={w * 0.6} height={h} rx="4" fill={i === vurgu ? RENK.lac : RENK.brz} opacity={d ? 1 : 0.25}><title>{`${etiketler[i]}: ${bicim(d)}`}</title></rect>
      {d > 0 && <text x={x + w / 2} y={Y - h - 6} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#16264A">{kisa(d)}</text>}
      <text x={x + w / 2} y={Y + 17} textAnchor="middle" fontSize="12" fill="#5B6573">{etiketler[i]}</text></g>; })}
  </svg>;
}

/** İnce doluluk çubuğu; %100 üstü kırmızı, %80 üstü sarı. */
export function Doluluk({ oran }: { oran: number | null }) {
  const o = oran ?? 0; const r = o > 100 ? RENK.kirmizi : o >= 80 ? RENK.sari : RENK.yesil;
  return <span className="doluluk" role="progressbar" aria-valuenow={o} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.min(100, o)}%`, background: oran === null ? RENK.gri : r }} /></span>;
}

/**
 * GRF-1 (CEO 30.12.2026): tek değerli ince yatay ilerleme çubuğu (halka gösterge yerine). Solda etiket, ortada çubuk, sağda büyük yüzde; altında bir satır gri açıklama.
 * Veri yoksa kesikli soluk iz, "Henüz veri yok" ve neyle dolduğu. Erişilebilirlik: role="progressbar", aria-valuenow/min/max; yüzde her zaman yazıyla da görünür.
 */
/** SDL-K13, RNK-2: ilerleme durumu rozeti anlam renginde; doğrulanmış ilerleme yeşil, firma beyanı turuncu. */
const beyanRenk = (d: string) => (d === 'Doğrulandı' ? 'yesil' : 'turuncu');
export function IlerlemeCubugu({ et, oran, aciklama, renk = 'lac', hedef, uyari, durum }: { et: string; oran: number | null; aciklama: string; /** SDL-K13: yüzdenin yanında "Firma Beyanı" veya "Doğrulandı" */ durum?: string | null; /** CEO 31.12.2026: deniz (deniz mavisi) ve brz (bronz) çubuğun izi de kendi açık tonunu taşır; aynı kutudaki iki çubuk %0’da da ayırt edilir. */ renk?: 'lac' | 'brz' | 'deniz'; /** GRF-1 kalanı: hedef verilirse çubukta hedef çizgisi ve renk hedefe göre (hedefte yeşil, altında sarı, uyarı eşiği altında kırmızı). */ hedef?: number; uyari?: number }) {
  const p = oran === null ? 0 : Math.max(0, Math.min(100, oran)); const kim = useId();
  const ton = hedef === undefined || oran === null ? renk : p >= hedef ? 'yesil' : uyari !== undefined && p < uyari ? 'kirmizi' : 'sari';
  return <div className={`ilc ilc-${ton}${oran === null ? ' bos' : ''}`}>
    <span className="ilc-et" id={kim}>{et}</span>
    <span className="ilc-iz" role="progressbar" aria-labelledby={kim} aria-valuemin={0} aria-valuemax={100} aria-valuenow={oran === null ? undefined : p} aria-valuetext={oran === null ? 'Henüz veri yok' : `%${String(p).replace('.', ',')}`}><span className="ilc-dolu" style={{ width: `${p}%` }} />{hedef !== undefined && <span className="ilc-hedef" style={{ left: `${Math.max(0, Math.min(100, hedef))}%` }} title={`Hedef %${hedef}`} />}</span>
    <b className="ilc-yuzde">{oran === null ? '—' : `%${String(p).replace('.', ',')}`}{oran !== null && durum && <> <em className={`rozet ${beyanRenk(durum)}`}>{durum}</em></>}</b>
    <small className="ilc-ack">{oran === null ? `Henüz veri yok. ${aciklama}` : p >= 100 ? 'Tamamlandı.' : aciklama}</small>
  </div>;
}

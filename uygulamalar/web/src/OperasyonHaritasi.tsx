import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

type Altlik = { cerceve: { bati: number; guney: number; dogu: number; kuzey: number }; halkalar: { tr: boolean; n: [number, number][] }[]; kaynak: string };
type Katman = { katman: string; kural: string | null; kaynak: string; zamanKisiti: string | null; acik: boolean; neden: string | null };
type Nokta = { enlem: number; boylam: number; [k: string]: unknown };
type V = { katmanlar: Katman[]; veri: Record<string, Nokta[]> };
const G = 900, Y = 420;
const RENK: Record<string, string> = { Kırmızı: '#d22d2d', Sarı: '#e0b100', Yeşil: '#36a852' };

/**
 * YG-809, YG-1336: katmanlı operasyon haritası. Altlık ve katman verisi YATONET 360 sunucusundan gelir; tarayıcı dış harita servisine bağlanmaz.
 * Katmanlar sekmelerle açılır; rolün görmediği ve zaman kısıtlı katman nedeniyle birlikte kapalı gösterilir.
 */
export function OperasyonHaritasi() {
  const [a, setA] = useState<Altlik | null>(null); const [v, setV] = useState<V | null>(null); const [secili, setSecili] = useState<string[]>(['Devam eden işler']); const [kart, setKart] = useState<Nokta | null>(null);
  useEffect(() => { void istek<Altlik>('/harita/altlik').then(setA).catch(() => setA(null)); void istek<V>('/operasyon-haritasi').then(setV).catch(() => setV(null)); }, []);
  if (!a || !v) return null;
  const c = a.cerceve; const k = Math.cos((((c.guney + c.kuzey) / 2) * Math.PI) / 180);
  const gen = (c.dogu - c.bati) * k, yuk = c.kuzey - c.guney; const o = Math.min(G / gen, Y / yuk);
  const px = (b: number) => (b - c.bati) * k * o; const py = (e: number) => (c.kuzey - e) * o;
  const yol = (n: [number, number][]) => `M${n.map(([b, e]) => `${px(b).toFixed(1)},${py(e).toFixed(1)}`).join('L')}Z`;
  const ac = (x: string) => setSecili(secili.includes(x) ? secili.filter((y) => y !== x) : [...secili, x]);
  const isaret = (katman: string, n: Nokta, i: number) => {
    const x = px(n.boylam), y = py(n.enlem); const t = (s: string) => <title>{s}</title>; const tik = () => setKart({ ...n, katman } as Nokta);
    if (katman === 'Devam eden işler') return <circle key={`d${i}`} cx={x} cy={y} r={5 + Math.min(12, Number(n.toplam))} fill="#2f6fd6" fillOpacity={0.35} stroke="#2f6fd6" onClick={tik}>{t(`${n.il}: ${n.toplam} iş · Kritik ${n.kritik} · Yüksek ${n.yuksek} · Beklemede ${n.beklemede}`)}</circle>;
    if (katman === 'İş Birliği Firmaları') return <circle key={`f${i}`} cx={x} cy={y} r={5} fill={String(n.renk)} stroke="#fff" onClick={tik}>{t(`${n.ad ?? n.etiket}`)}</circle>;
    if (katman === 'Bağlama noktaları') return <rect key={`b${i}`} x={x - 3} y={y - 3} width={6} height={6} fill="none" stroke="#1d3557" onClick={tik}>{t(`${n.ad} · ${n.tur}`)}</rect>;
    if (katman === 'Kapasite doluluğu') return <polygon key={`k${i}`} points={`${x},${y - 6} ${x - 6},${y + 5} ${x + 6},${y + 5}`} fill={RENK[String(n.renk)] ?? '#888'} onClick={tik}>{t(`${n.ad}: %${n.doluluk} (${n.aktifIs}/${n.kapasite})`)}</polygon>;
    if (katman === 'Süresi aşılan veya Beklemede dosyalar') return <circle key={`s${i}`} cx={x} cy={y} r={6} fill="none" stroke="#d22d2d" strokeWidth={2} onClick={tik}>{t(`${n.dosya_no} · ${n.statu}`)}</circle>;
    return <circle key={`p${i}`} cx={x} cy={y} r={4} fill="#6a3d9a" onClick={tik}>{t(`${n.ad}`)}</circle>;
  };
  return <details><summary>Operasyon Haritası</summary><Talimat b="Operasyon Haritası" />
    <div className="dugmeler" role="tablist">{v.katmanlar.map((x) => <button key={x.katman} role="tab" aria-selected={secili.includes(x.katman)} className={secili.includes(x.katman) ? 'btn kucuk' : 'btn2 kucuk'} disabled={!x.acik} title={x.neden ?? x.kaynak} onClick={() => ac(x.katman)}>{x.katman}{x.acik ? ` (${v.veri[x.katman]?.length ?? 0})` : ''}</button>)}</div>
    <svg viewBox={`0 0 ${G} ${Y}`} style={{ width: '100%', background: 'var(--zemin2, #eef3f8)', borderRadius: 8 }} role="img" aria-label="Operasyon haritası">
      {a.halkalar.map((h, i) => <path key={i} d={yol(h.n)} fill={h.tr ? 'var(--kart, #fff)' : 'var(--zemin3, #dde3ea)'} stroke="#9aa6b2" strokeWidth={0.6} />)}
      {secili.flatMap((s) => (v.veri[s] ?? []).map((n, i) => isaret(s, n, i)))}
    </svg>
    {kart && <div className="kart">{Object.entries(kart).filter(([x]) => !['enlem', 'boylam', 'kimlik', 'renk'].includes(x)).map(([x, d]) => <div key={x}><b>{x}</b>: {d === null ? '—' : String(d)}</div>)}</div>}
    {v.katmanlar.filter((x) => !x.acik).map((x) => <div className="not" key={x.katman}>{x.katman}: {x.neden}</div>)}
    <small>Altlık: {a.kaynak}. Harita YATONET 360 sunucusunda çizilir.</small></details>;
}

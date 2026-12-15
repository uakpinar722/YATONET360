import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { HG, HY, Lejant, sekilCiz, useAltlik, useIpucu, type Ipucu, type LejantOgesi } from './HaritaOrtak';

type Katman = { katman: string; kural: string | null; kaynak: string; zamanKisiti: string | null; acik: boolean; neden: string | null };
type Nokta = { enlem: number; boylam: number; [k: string]: unknown };
type V = { katmanlar: Katman[]; veri: Record<string, Nokta[]> };
const RENK: Record<string, string> = { Kırmızı: '#d22d2d', Sarı: '#e0b100', Yeşil: '#36a852' };
const S = (x: unknown) => (x === null || x === undefined || x === '' ? '—' : String(x));
const zaman = (x: unknown) => (x ? new Date(String(x)).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' }) : '—');

/** Katman başına işaret, bilgi kutusu ve açıklama satırı (CEO 15.12.2026). */
const KATMAN: Record<string, { ciz: (n: Nokta, x: number, y: number) => ReactNodeLike; bilgi: (n: Nokta) => Ipucu; lejant: (l: Nokta[]) => LejantOgesi[] }> = {
  'Devam eden işler': {
    ciz: (n, x, y) => sekilCiz('kabarcik', x, y, '#2f6fd6', 5 + Math.min(12, Number(n.toplam))),
    bilgi: (n) => ({ baslik: `${S(n.il)} · ${S(n.toplam)} Açık İş`, satirlar: [`Kritik: ${S(n.kritik)}`, `Yüksek: ${S(n.yuksek)}`, `Beklemede: ${S(n.beklemede)}`] }),
    lejant: (l) => [{ sekil: 'kabarcik', renk: '#2f6fd6', et: 'Devam Eden İşler', aciklama: 'İl bazında; daire büyüdükçe iş sayısı artar', adet: l.reduce((t, n) => t + Number(n.toplam ?? 0), 0) }],
  },
  'İş Birliği Firmaları': {
    ciz: (n, x, y) => sekilCiz('daire', x, y, String(n.renk), 5),
    bilgi: (n) => ({ baslik: S(n.ad ?? n.etiket), satirlar: [`Statü: ${S(n.etiket)}`] }),
    lejant: (l) => [...new Map(l.map((n) => [String(n.etiket), String(n.renk)])).entries()].map(([e, r]) => ({ sekil: 'daire' as const, renk: r, et: e, aciklama: 'İş birliği firması tesisi', adet: l.filter((n) => n.etiket === e).length })),
  },
  'Bağlama noktaları': {
    ciz: (_n, x, y) => sekilCiz('kare', x, y, '#1d3557', 4),
    bilgi: (n) => ({ baslik: S(n.ad), satirlar: [`Tür: ${S(n.tur)}`, ...(n.il ? [`İl: ${S(n.il)}`] : [])] }),
    lejant: (l) => [{ sekil: 'kare', renk: '#1d3557', et: 'Bağlama Noktası', aciklama: 'Marina, liman ve barınaklar', adet: l.length }],
  },
  'Kapasite doluluğu': {
    ciz: (n, x, y) => sekilCiz('ucgen', x, y, RENK[String(n.renk)] ?? '#888', 6),
    bilgi: (n) => ({ baslik: S(n.ad), satirlar: [`Doluluk: %${S(n.doluluk)}`, `Aktif İş / Kapasite: ${S(n.aktifIs)} / ${S(n.kapasite)}`] }),
    lejant: (l) => [['Yeşil', '%80 altı'], ['Sarı', '%80–99'], ['Kırmızı', '%100 ve üstü (dolu)']].map(([r, a]) => ({ sekil: 'ucgen' as const, renk: RENK[r!]!, et: `Kapasite ${r}`, aciklama: a, adet: l.filter((n) => n.renk === r).length })),
  },
  'Süresi aşılan veya Beklemede dosyalar': {
    ciz: (_n, x, y) => sekilCiz('halka', x, y, '#d22d2d', 6),
    bilgi: (n) => ({ baslik: S(n.dosya_no), satirlar: [`Statü: ${S(n.statu)}`, `Öncelik: ${S(n.oncelik)}`, `Sorumlu: ${S(n.sorumlu)}`, `Son İşlem: ${zaman(n.son_islem)}`] }),
    lejant: (l) => [{ sekil: 'halka', renk: '#d22d2d', et: 'Süresi Aşılan veya Beklemede Dosya', aciklama: 'Takip gerektiren dosya', adet: l.length }],
  },
  'Saha personeli': {
    ciz: (_n, x, y) => sekilCiz('daire', x, y, '#6a3d9a', 4),
    bilgi: (n) => ({ baslik: S(n.ad), satirlar: [...(n.dosya_no ? [`Dosya: ${S(n.dosya_no)}`] : []), `Son Konum: ${zaman(n.zaman)}`] }),
    lejant: (l) => [{ sekil: 'daire', renk: '#6a3d9a', et: 'Saha Personeli', aciklama: 'Son bildirilen konum', adet: l.length }],
  },
};
type ReactNodeLike = ReturnType<typeof sekilCiz>;
const VARSAYILAN = KATMAN['Saha personeli']!;

/**
 * YG-809, YG-1336: katmanlı operasyon haritası. Altlık ve katman verisi YATONET 360 sunucusundan gelir; tarayıcı dış harita servisine bağlanmaz.
 * Katmanlar sekmelerle açılır; rolün görmediği ve zaman kısıtlı katman nedeniyle birlikte kapalı gösterilir.
 * CEO 15.12.2026: işaretin üzerine gelince bilgi kutusu, altında şekil ve renk açıklaması; tıklanınca bilgi kartı.
 */
export function OperasyonHaritasi() {
  const [v, setV] = useState<V | null>(null); const [secili, setSecili] = useState<string[]>(['Devam eden işler']); const [kart, setKart] = useState<Ipucu | null>(null);
  const h = useAltlik(); const { kap, olay, kutu } = useIpucu();
  useEffect(() => { void istek<V>('/operasyon-haritasi').then(setV).catch(() => setV(null)); }, []);
  if (!h || !v) return null;
  const ac = (x: string) => setSecili(secili.includes(x) ? secili.filter((y) => y !== x) : [...secili, x]);
  const tanim = (k: string) => KATMAN[k] ?? VARSAYILAN;
  return <details><summary>Operasyon Haritası</summary><Talimat b="Operasyon Haritası" />
    <div className="dugmeler" role="tablist">{v.katmanlar.map((x) => <button key={x.katman} role="tab" aria-selected={secili.includes(x.katman)} className={secili.includes(x.katman) ? 'btn kucuk' : 'btn2 kucuk'} disabled={!x.acik} title={x.neden ?? x.kaynak} onClick={() => ac(x.katman)}>{x.katman}{x.acik ? ` (${v.veri[x.katman]?.length ?? 0})` : ''}</button>)}</div>
    <div className="hr-kap" ref={kap}>
      <svg viewBox={`0 0 ${HG} ${HY}`} className="hr-svg" role="img" aria-label="Operasyon haritası">
        {h.zemin}
        {secili.flatMap((s) => (v.veri[s] ?? []).map((n, i) => { const t = tanim(s); const b = t.bilgi(n); return <g key={`${s}${i}`} onClick={() => setKart(b)} {...olay({ ...b, satirlar: [...b.satirlar, 'Ayrıntı için tıklayınız'] })}>{t.ciz(n, h.px(n.boylam), h.py(n.enlem))}</g>; }))}
      </svg>
      {kutu}
    </div>
    {secili.length > 0 && <div className="hr-lejantlar">{secili.map((s) => <Lejant key={s} baslik={s} ogeler={tanim(s).lejant(v.veri[s] ?? [])} />)}</div>}
    {kart && <div className="hr-kart"><div className="hr-kart-ust"><b>{kart.baslik}</b><button type="button" className="btn2 kucuk" onClick={() => setKart(null)}>Kapat</button></div>{kart.satirlar.map((x) => <div key={x} className="hr-kart-satir">{x}</div>)}</div>}
    {v.katmanlar.filter((x) => !x.acik).map((x) => <div className="not" key={x.katman}>{x.katman}: {x.neden}</div>)}
    <small>Altlık: {h.a.kaynak}. Harita YATONET 360 sunucusunda çizilir.</small></details>;
}

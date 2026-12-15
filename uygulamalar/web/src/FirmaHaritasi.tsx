import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { HG, HY, Lejant, sekilCiz, useAltlik, useIpucu, type SekilTuru } from './HaritaOrtak';

type F = { kimlik: string; ad: string | null; il: string | null; enlem: number; boylam: number; renk: string; etiket: string; yakin: { ad: string; tur: string; km: number }[] };
type N = { ad: string; tur: string; enlem: number; boylam: number };
const NOKTA_RENK = '#1d3557';
/** Bağlama noktası türü → şekil (bilinen türler sabit, yeni tür sıradaki şekli alır). */
const SEKIL: Record<string, SekilTuru> = { 'Marina ve yat limanı': 'kare', 'Yerel liman ve barınak': 'elmas', 'Envanter noktası': 'arti', 'Proje aşamasında': 'halka' };
const SIRA: SekilTuru[] = ['kare', 'elmas', 'arti', 'halka'];
const sekil = (tur: string) => (SEKIL[tur] ??= SIRA[Object.keys(SEKIL).length % SIRA.length]!);
const km = (x: number) => `${x.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km`;

/** YG-364–366: firma haritası; statü rengi, bağlama noktası türü, en yakın noktalar; ad yalnız yetkili rollere. CEO 15.12.2026: altlık, bilgi kutusu ve açıklama satırı. */
export function FirmaHaritasi() {
  const [v, setV] = useState<{ adGorur: boolean; firmalar: F[]; noktalar: N[] } | null>(null); const [s, setS] = useState<F | null>(null); const [gF, setGF] = useState<string[]>([]); const [gN, setGN] = useState<string[]>([]); const [kF, setKF] = useState(true); const [kN, setKN] = useState(true);
  const ac = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const h = useAltlik(); const { kap, olay, kutu } = useIpucu();
  useEffect(() => { void istek<NonNullable<typeof v>>('/firma-haritasi').then(setV).catch(() => setV(null)); }, []);
  if (!v || (!v.firmalar.length && !v.noktalar.length)) return null;
  const firmaTur = [...new Map(v.firmalar.map((f) => [f.etiket, f.renk])).entries()];
  const noktaTur = [...new Set(v.noktalar.map((n) => n.tur))];
  return <details><summary><span className="oz-bas">Firma Haritası</span><span className="oz-ek">{v.firmalar.length} firma tesisi · {v.noktalar.length} bağlama noktası</span></summary><Talimat b="Firma Haritası" />
    <div className="hr-kap" ref={kap}>
      {h ? <svg viewBox={`0 0 ${HG} ${HY}`} className="hr-svg" role="img" aria-label="Firma haritası">
        {h.zemin}
        {kN && v.noktalar.filter((n) => !gN.includes(n.tur)).map((n, i) => <g key={`n${i}`} {...olay({ baslik: n.ad, satirlar: [`Bağlama noktası · ${n.tur}`] })}>{sekilCiz(sekil(n.tur), h.px(n.boylam), h.py(n.enlem), NOKTA_RENK, 4)}</g>)}
        {kF && v.firmalar.filter((f) => !gF.includes(f.etiket)).map((f) => <g key={f.kimlik} onClick={() => setS(f)} {...olay({ baslik: f.ad ?? f.etiket, satirlar: [f.etiket, ...(f.il ? [`İl: ${f.il}`] : []), ...(f.yakin[0] ? [`En yakın nokta: ${f.yakin[0].ad} (${km(f.yakin[0].km)})`] : []), 'Ayrıntı için tıklayınız'] })}>{sekilCiz('daire', h.px(f.boylam), h.py(f.enlem), f.renk, 6)}</g>)}
      </svg> : <div className="not">Harita altlığı yükleniyor.</div>}
      {kutu}
    </div>
    <div className="hr-lejantlar">
      <Lejant baslik="Firma Tesisleri (Renk Statüyü Gösterir)" ogeler={firmaTur.map(([e, r]) => ({ sekil: 'daire', renk: r, et: e, adet: v.firmalar.filter((f) => f.etiket === e).length }))} gizli={gF} degistir={(x) => setGF(ac(gF, x))} katmanAcik={kF} katmanDegistir={() => setKF(!kF)} />
      <Lejant baslik="Bağlama Noktaları (Şekil Türü Gösterir)" ogeler={noktaTur.map((t) => ({ sekil: sekil(t), renk: NOKTA_RENK, et: t, adet: v.noktalar.filter((n) => n.tur === t).length }))} gizli={gN} degistir={(x) => setGN(ac(gN, x))} katmanAcik={kN} katmanDegistir={() => setKN(!kN)} />
    </div>
    {s && <div className="hr-kart"><div className="hr-kart-ust"><b>{s.ad ?? s.etiket}</b><button type="button" className="btn2 kucuk" onClick={() => setS(null)}>Kapat</button></div>
      <div className="hr-kart-satir"><em className="rozet gri" style={{ borderLeft: '6px solid', borderLeftColor: s.renk }}>{s.etiket}</em>{s.il && <span>İl: {s.il}</span>}</div>
      {s.yakin.length > 0 && <><div className="alt-baslik">En Yakın Bağlama Noktaları</div><div className="tablo"><STablo className="kartli"><thead><tr><th>Nokta</th><th className="sut-dar">Tür</th><th className="tutar">Mesafe</th></tr></thead>
        <tbody>{s.yakin.map((n) => <tr key={n.ad}><td data-ad="Nokta">{n.ad}</td><td data-ad="Tür" className="sut-dar">{n.tur}</td><td data-ad="Mesafe" className="tutar">{km(n.km)}</td></tr>)}</tbody></STablo></div></>}</div>}</details>;
}

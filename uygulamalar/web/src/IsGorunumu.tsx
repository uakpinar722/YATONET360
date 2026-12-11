import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { istek } from './api';
import { DosyaBag } from './DosyaBag';
import { tarih } from './bicim';

type Is = { kimlik: string; is_emri_no?: string; siparis_no?: string; dosya_no: string; yat_adi: string; cozum_ortagi?: string | null; tedarikci?: string; brans?: string | null; sorumlu: string | null; baslangic?: string | null; hedef?: string | null; teslim_tarihi?: string; tamamlanma?: string | null; teslim_zamani?: string | null; gecikti?: boolean };
type L = { tur: string; tamamlanan: Is[]; devamEden: Is[]; planli: Is[]; ortalamaKesifDakika: number | null };
const t = (s?: string | null) => (s ? tarih(s.length === 10 ? `${s}T12:00:00` : s) : '');
/** CEO 11.12.2026: iş listeleri sütunlu tablo; sırayla renkli satırlar, geciken satır kırmızı tonlu. Boş sütun gösterilmez. */
function IsTablo({ l, tarihEt, tarihi }: { l: Is[]; tarihEt: string; tarihi: (x: Is) => string }) {
  const var_ = (f: (x: Is) => unknown) => l.some((x) => Boolean(f(x)));
  const isNo = var_((x) => x.is_emri_no || x.siparis_no); const firma = var_((x) => x.cozum_ortagi || x.tedarikci); const brans = var_((x) => x.brans); const sor = var_((x) => x.sorumlu); const tr = l.some((x) => tarihi(x));
  return <div className="tablo"><table className="is-tablo"><thead><tr><th>Dosya</th><th>Yat</th>{isNo && <th>İş Emri / Sipariş</th>}{firma && <th>Firma</th>}{brans && <th>Branş</th>}{sor && <th>Sorumlu</th>}{tr && <th>{tarihEt}</th>}</tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik} className={x.gecikti ? 'gecikti' : undefined}><td><DosyaBag no={x.dosya_no} /></td><td>{x.yat_adi}</td>{isNo && <td className="it-no">{x.is_emri_no ?? x.siparis_no ?? ''}</td>}{firma && <td>{x.cozum_ortagi ?? x.tedarikci ?? ''}</td>}{brans && <td>{x.brans ?? ''}</td>}{sor && <td>{x.sorumlu ?? ''}</td>}{tr && <td className="it-tarih">{tarihi(x) || '—'}{x.gecikti && <span className="rozet kirmizi">Gecikti</span>}</td>}</tr>)}</tbody></table></div>;
}
/** YG-814–818: Tamamlanan, Devam Eden ve Planlı İşler; tedarik kolunda siparişler. */
export function IsListeleri() {
  const [v, setV] = useState<L | null>(null);
  useEffect(() => { void istek<L>('/is-listeleri').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const s = v.tur === 'Sipariş';
  const belirli = v.planli.filter((x) => x.baslangic || x.teslim_tarihi); const belirsiz = v.planli.filter((x) => !x.baslangic && !x.teslim_tarihi);
  return <details><summary><span className="oz-bas">{s ? 'Siparişler' : 'İşler'}</span><span className="oz-ek">{v.devamEden.length} Devam Ediyor</span>{v.ortalamaKesifDakika ? <span className="oz-ek">Ortalama Keşif Süresi {v.ortalamaKesifDakika} dk</span> : null}</summary>
    <div className="bolum">{s ? 'Teslim Edilen Siparişler (Son 72 Saat)' : 'Tamamlanan İşler (Son 72 Saat)'}</div>{v.tamamlanan.length ? <IsTablo l={v.tamamlanan} tarihEt={s ? 'Teslim' : 'Tamamlanma'} tarihi={(x) => t(x.tamamlanma ?? x.teslim_zamani)} /> : <Bos m="Kayıt bulunmamaktadır." adim="Size iş atandığında burada görünür." />}
    <div className="bolum">{s ? 'Devam Eden Siparişler' : 'Devam Eden İşler'}</div>{v.devamEden.length ? <IsTablo l={v.devamEden} tarihEt="Hedef" tarihi={(x) => t(x.hedef ?? x.teslim_tarihi)} /> : <Bos m="Kayıt bulunmamaktadır." adim="Size iş atandığında burada görünür." />}
    <div className="bolum">{s ? 'Planlı Siparişler' : 'Planlı İşler'}</div>{belirli.length > 0 && <IsTablo l={belirli} tarihEt="Başlangıç" tarihi={(x) => t(x.baslangic ?? x.teslim_tarihi)} />}
    {belirsiz.length > 0 && <><div className="alt-baslik">Tarihi Belirsiz İşler</div><IsTablo l={belirsiz} tarihEt="" tarihi={() => ''} /></>}
    {!v.planli.length && <Bos m="Kayıt bulunmamaktadır." adim="Size iş atandığında burada görünür." />}</details>;
}

/** YG-812: 7 günlük planlanan konum tablosu. */
export function KonumPlani() {
  const [v, setV] = useState<{ kisiler: { kimlik: string; ad: string; ikiz?: boolean; gunler: { tarih: string; konum: string }[] }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/konum-plani').then(setV).catch(() => setV(null)); }, []);
  if (!v?.kisiler.length) return null;
  const bugun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const gunler = v.kisiler[0]!.gunler.map((g) => { const d = new Date(`${g.tarih}T12:00:00`); return { tarih: g.tarih, ad: d.toLocaleDateString('tr-TR', { weekday: 'long' }), gt: d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }), hs: [0, 6].includes(d.getDay()) }; });
  // CEO 11.12.2026: hücreler türe göre renkli rozet; bugün sütunu vurgulu; hafta sonu başlığı ayrı renk.
  const tur = (k: string) => (k === 'Merkez Ofis' ? 'kn-ofis' : k === 'Tatil' ? 'kn-tatil' : /izin|rapor/iu.test(k) ? 'kn-izin' : 'kn-saha');
  return <details><summary><span className="oz-bas">7 Günlük Konum Planı</span></summary><div className="tablo"><table className="konum-tablo"><thead><tr><th>Personel</th>{gunler.map((g) => <th key={g.tarih} className={`${g.tarih === bugun ? 'kn-bugun' : ''}${g.hs ? ' kn-hs' : ''}`}><span className="kn-gun">{g.ad}</span><span className="kn-tarih">{g.gt}</span></th>)}</tr></thead>
    <tbody>{v.kisiler.map((k) => <tr key={k.kimlik}><td className="kn-ad">{k.ad}{k.ikiz && <span className="rozet gri">İkiz Görev</span>}</td>{k.gunler.map((g) => <td key={g.tarih} className={g.tarih === bugun ? 'kn-bugun' : undefined}><span className={`kn-rozet ${tur(g.konum)}`}>{g.konum}</span></td>)}</tr>)}</tbody></table></div></details>;
}

type H = { bolgeler: { bolge: string; devamEden: number; beklemede: number; oncelik: Record<string, number> }[]; dosyalar: { kimlik: string; dosyaNo: string; statu: string; oncelik: string; sorumlu: string | null; sonIslem: string; hedef: string | null; bolge: string | null; enlem: number; boylam: number }[] };
const RENK: Record<string, string> = { Kritik: '#d22d2d', Yüksek: '#f08a24', Normal: '#2f6fd6', Planlı: '#8a8f96' };
type F = { firmalar: { kimlik: string; ad: string | null; enlem: number; boylam: number; renk?: string; etiket?: string }[]; noktalar: { ad: string; tur: string; enlem: number; boylam: number }[] };
/** YG-810, YG-811: dosya haritası; bölge özeti ve dosya özet kartı. YG-300: LGM personelinde katmanlı operasyon haritası (dosyalar, Çözüm Ortakları, bağlama noktaları). */
export function DosyaHaritasi() {
  const [v, setV] = useState<H | null>(null); const [b, setB] = useState<string | null>(null); const [f, setF] = useState<F | null>(null);
  const [k, setK] = useState({ dosya: true, firma: false, nokta: false });
  useEffect(() => { void istek<H>('/dosya-haritasi').then(setV).catch(() => setV(null)); void istek<F>('/firma-haritasi').then(setF).catch(() => setF(null)); }, []);
  if (!v || !v.bolgeler.length) return null;
  const E = [35.8, 42.2], B = [25.6, 45]; const W = 600, Hh = 260;
  const xy = (e: number, bo: number) => [((bo - B[0]!) / (B[1]! - B[0]!)) * W, Hh - ((e - E[0]!) / (E[1]! - E[0]!)) * Hh];
  const sec = v.bolgeler.find((x) => x.bolge === b);
  return <details><summary>{f ? 'Operasyon Haritası' : 'Dosya Haritası'}</summary>
    {f && <div className="tam">{([['dosya', 'Dosyalar'], ['firma', 'Çözüm Ortakları'], ['nokta', 'Bağlama Noktaları']] as const).map(([a, et]) => <label className="kutu" key={a}><input type="checkbox" checked={k[a]} onChange={(e) => setK({ ...k, [a]: e.target.checked })} /><span>{et}</span></label>)}</div>}
    <svg viewBox={`0 0 ${W} ${Hh}`} style={{ width: '100%', maxWidth: W, background: '#eef4fa' }} role="img" aria-label={f ? 'Operasyon haritası' : 'Dosya haritası'}>
      {f && k.nokta && f.noktalar.map((n, i) => { const [x, y] = xy(n.enlem, n.boylam) as [number, number]; return <rect key={`n${i}`} x={x - 2} y={y - 2} width={4} height={4} fill="#8a8f96"><title>{`${n.ad} · ${n.tur}`}</title></rect>; })}
      {f && k.firma && f.firmalar.map((x) => { const [px, py] = xy(x.enlem, x.boylam) as [number, number]; return <polygon key={`f${x.kimlik}`} points={`${px},${py - 6} ${px - 5},${py + 4} ${px + 5},${py + 4}`} fill={x.renk ?? '#A6743E'}><title>{`${x.ad ?? 'Çözüm Ortağı'}${x.etiket ? ` · ${x.etiket}` : ''}`}</title></polygon>; })}
      {k.dosya && v.dosyalar.map((d) => { const [x, y] = xy(d.enlem, d.boylam); return <circle key={d.kimlik} cx={x} cy={y} r={6} fill={RENK[d.oncelik] ?? '#2f6fd6'} onClick={() => setB(d.bolge)}><title>{`${d.dosyaNo} · ${d.statu} · ${d.oncelik}${d.sorumlu ? ` · ${d.sorumlu}` : ''} · Son işlem ${t(d.sonIslem)}${d.hedef ? ` · Hedef ${t(d.hedef)}` : ''}`}</title></circle>; })}</svg>
    <div className="tam">{v.bolgeler.map((x) => <button key={x.bolge} className="btn2 kucuk" onClick={() => setB(x.bolge)}>{x.bolge} ({x.devamEden})</button>)}</div>
    {sec && <div className="ozet"><b>{sec.bolge}</b> · Devam eden: {sec.devamEden} · Beklemede: {sec.beklemede} · {Object.entries(sec.oncelik).map(([k, n]) => `${k}: ${n}`).join(', ')}</div>}</details>;
}

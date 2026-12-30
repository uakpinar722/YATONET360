import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { istek } from './api';
import { tarih } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';

type Is = { kimlik: string; is_emri_no?: string; siparis_no?: string; dosya_no: string; yat_adi: string; cozum_ortagi?: string | null; tedarikci?: string; brans?: string | null; sorumlu: string | null; baslangic?: string | null; hedef?: string | null; teslim_tarihi?: string; tamamlanma?: string | null; teslim_zamani?: string | null; gecikti?: boolean };
type L = { tur: string; tamamlanan: Is[]; devamEden: Is[]; planli: Is[]; ortalamaKesifDakika: number | null };
const t = (s?: string | null) => (s ? tarih(s.length === 10 ? `${s}T12:00:00` : s) : '');
/** CEO 30.12.2026: dosya numarası tıklanmaz; açma en sağdaki Dosyayı Aç düğmesiyle, doğrudan dosyaya. CEO 11.12.2026: iş listeleri sütunlu tablo; sırayla renkli satırlar, geciken satır kırmızı tonlu. Boş sütun gösterilmez. */
function IsTablo({ l, tarihEt, tarihi }: { l: Is[]; tarihEt: string; tarihi: (x: Is) => string }) {
  const var_ = (f: (x: Is) => unknown) => l.some((x) => Boolean(f(x)));
  const isNo = var_((x) => x.is_emri_no || x.siparis_no); const firma = var_((x) => x.cozum_ortagi || x.tedarikci); const brans = var_((x) => x.brans); const sor = var_((x) => x.sorumlu); const tr = l.some((x) => tarihi(x));
  return <div className="tablo"><STablo className="is-tablo"><thead><tr><th>Dosya</th><th>Yat</th>{isNo && <th>İş Emri / Sipariş</th>}{firma && <th>Firma</th>}{brans && <th>Branş</th>}{sor && <th>Sorumlu</th>}{tr && <th>{tarihEt}</th>}<th className="it-ac"><span className="gizli">İşlem</span></th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik} className={x.gecikti ? 'gecikti' : undefined}><td data-ad="Dosya">{x.dosya_no}</td><td>{x.yat_adi}</td>{isNo && <td className="it-no" title={x.is_emri_no ?? x.siparis_no ?? ''}>{x.is_emri_no ?? x.siparis_no ?? ''}</td>}{firma && <td>{x.cozum_ortagi ?? x.tedarikci ?? ''}</td>}{brans && <td>{x.brans ?? ''}</td>}{sor && <td>{x.sorumlu ?? ''}</td>}{tr && <td className="it-tarih">{tarihi(x) || '—'}{x.gecikti && <span className="rozet kirmizi">Gecikti</span>}</td>}<td className="it-ac"><button type="button" className="btn2 kucuk git" onClick={() => window.dispatchEvent(new CustomEvent('dosya-git', { detail: x.dosya_no }))}>Dosyayı Aç</button></td></tr>)}</tbody></STablo></div>;
}
/** YG-814–818: Tamamlanan, Devam Eden ve Planlı İşler; tedarik kolunda siparişler. */
export function IsListeleri() {
  const [v, setV] = useState<L | null>(null);
  useEffect(() => { void istek<L>('/is-listeleri').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const s = v.tur === 'Sipariş';
  const belirli = v.planli.filter((x) => x.baslangic || x.teslim_tarihi); const belirsiz = v.planli.filter((x) => !x.baslangic && !x.teslim_tarihi);
  return <details><summary><span className="oz-bas">{s ? 'Siparişler' : 'İşler'}</span><span className="oz-ek">{v.devamEden.length} Devam Ediyor</span>{v.ortalamaKesifDakika ? <span className="oz-ek">Ortalama Keşif Süresi {v.ortalamaKesifDakika} dk</span> : null}</summary><Talimat b={s ? 'Tedarik Siparişleri' : 'İşler'} />
    <Bolum b={s ? 'Teslim Edilen Siparişler (Son 72 Saat)' : 'Tamamlanan İşler (Son 72 Saat)'} />{v.tamamlanan.length ? <IsTablo l={v.tamamlanan} tarihEt={s ? 'Teslim' : 'Tamamlanma'} tarihi={(x) => t(x.tamamlanma ?? x.teslim_zamani)} /> : <Bos m="Kayıt bulunmamaktadır." adim="Size iş atandığında burada görünür." />}
    <Bolum b={s ? 'Devam Eden Siparişler' : 'Devam Eden İşler'} />{v.devamEden.length ? <IsTablo l={v.devamEden} tarihEt="Hedef" tarihi={(x) => t(x.hedef ?? x.teslim_tarihi)} /> : <Bos m="Kayıt bulunmamaktadır." adim="Size iş atandığında burada görünür." />}
    <Bolum b={s ? 'Planlı Siparişler' : 'Planlı İşler'} />{belirli.length > 0 && <IsTablo l={belirli} tarihEt="Başlangıç" tarihi={(x) => t(x.baslangic ?? x.teslim_tarihi)} />}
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
  return <details><summary><span className="oz-bas">7 Günlük Konum Planı</span></summary><Talimat b="7 Günlük Konum Planı" /><div className="tablo"><STablo className="konum-tablo"><thead><tr><th>Personel</th>{gunler.map((g) => <th key={g.tarih} className={`${g.tarih === bugun ? 'kn-bugun' : ''}${g.hs ? ' kn-hs' : ''}`}><span className="kn-gun">{g.ad}</span><span className="kn-tarih">{g.gt}</span></th>)}</tr></thead>
    <tbody>{v.kisiler.map((k) => <tr key={k.kimlik}><td className="kn-ad">{k.ad}{k.ikiz && <span className="rozet gri">İkiz Görev</span>}</td>{k.gunler.map((g) => <td key={g.tarih} className={g.tarih === bugun ? 'kn-bugun' : undefined}><span className={`kn-rozet ${tur(g.konum)}`}>{g.konum}</span></td>)}</tr>)}</tbody></STablo></div></details>;
}

type H = { bolgeler: { bolge: string; devamEden: number; beklemede: number; oncelik: Record<string, number> }[]; dosyalar: { kimlik: string; dosyaNo: string; statu: string; oncelik: string; sorumlu: string | null; sonIslem: string; hedef: string | null; bolge: string | null; enlem: number; boylam: number }[] };
const RENK: Record<string, string> = { Kritik: '#d22d2d', Yüksek: '#E8711C', Normal: '#D4A20F', Planlı: '#2E7D4F' };
type F = { firmalar: { kimlik: string; ad: string | null; enlem: number; boylam: number; renk?: string; etiket?: string }[]; noktalar: { ad: string; tur: string; enlem: number; boylam: number }[] };
const NOKTA_RENKLERI: Record<string, string> = { Marina: '#1D3557', 'Liman ve Barınak': '#0F7C8C', 'Tersane/Çekek Yeri': '#A6743E', 'Proje Aşamasında': '#8A8378' };
const YEDEK_RENK = ['#6A4C93', '#2E7D4F', '#B34700'];
const noktaRengi = (t: string) => NOKTA_RENKLERI[t] ?? YEDEK_RENK[[...t].reduce((a, c) => a + c.charCodeAt(0), 0) % YEDEK_RENK.length]!;
/** YG-810, YG-811: dosya haritası; bölge özeti ve dosya özet kartı. YG-300: LGM personelinde katmanlı operasyon haritası (dosyalar, Çözüm Ortakları, bağlama noktaları). */
type Altlik = { cerceve: { bati: number; guney: number; dogu: number; kuzey: number }; halkalar: { tr: boolean; n: [number, number][] }[]; kaynak: string };
const ONCELIK_SIRA = ['Kritik', 'Yüksek', 'Normal', 'Planlı'];
/**
 * YG-810, YG-811, YG-300: dosya ve operasyon haritası. CEO 11.12.2026: altlık YATONET 360 sunucusundan (YG-1336; dış harita servisi yok),
 * aynı noktadaki dosyalar sayılı tek daire (en yüksek öncelik rengi), renk açıklaması katman düğmesi olarak, tıklayınca tam ekran, bölge özeti kartlarla.
 */
export function DosyaHaritasi({ ic = true }: { ic?: boolean } = {}) {
  const [v, setV] = useState<H | null>(null); const [b, setB] = useState<string | null>(null); const [f, setF] = useState<F | null>(null); const [a, setA] = useState<Altlik | null>(null);
  const [k, setK] = useState({ dosya: true, firma: true, nokta: true }); const [gizliOn, setGizliOn] = useState<string[]>([]); const [gizliFirma, setGizliFirma] = useState<string[]>([]); const [gizliNokta, setGizliNokta] = useState<string[]>([]); const [tam, setTam] = useState(false); // CEO 15.12.2026: katman ve öğe seçim kutuları
  // DNT-12: firma katmanı yalnız LGM iç rolüne açıktır; sigorta kullanıcısının haritasında /firma-haritasi isteği gönderilmez (404 vermesin).
  // DNT12-K2 (CEO 23.12.2026, A): altlık (kıyı çizgisi, kişisel veri yok) Sigorta kullanıcısına da açıldı; her durumda istenir.
  useEffect(() => { void istek<H>('/dosya-haritasi').then(setV).catch(() => setV(null)); void istek<Altlik>('/harita/altlik').then(setA).catch(() => setA(null)); if (ic) void istek<F>('/firma-haritasi').then(setF).catch(() => setF(null)); }, [ic]);
  useEffect(() => { if (!tam) return; const e = (x: KeyboardEvent) => { if (x.key === 'Escape') setTam(false); }; window.addEventListener('keydown', e); return () => window.removeEventListener('keydown', e); }, [tam]);
  if (!v || !v.bolgeler.length) return null;
  const c = a?.cerceve ?? { bati: 25.6, guney: 35.8, dogu: 45, kuzey: 42.2 }; const kc = Math.cos((((c.guney + c.kuzey) / 2) * Math.PI) / 180);
  const G = 900, Y = Math.round(((c.kuzey - c.guney) / ((c.dogu - c.bati) * kc)) * G); const o = G / ((c.dogu - c.bati) * kc);
  const px = (bo: number) => (bo - c.bati) * kc * o; const py = (e: number) => (c.kuzey - e) * o;
  const yol = (n: [number, number][]) => `M${n.map(([bo, e]) => `${px(bo).toFixed(1)},${py(e).toFixed(1)}`).join('L')}Z`;
  // Aynı noktadaki dosyalar tek dairede toplanır.
  const kume = new Map<string, { e: number; bo: number; l: H['dosyalar'] }>();
  for (const d of v.dosyalar.filter((x) => !gizliOn.includes(x.oncelik))) { const key = `${d.enlem.toFixed(3)},${d.boylam.toFixed(3)}`; const x = kume.get(key) ?? { e: d.enlem, bo: d.boylam, l: [] }; x.l.push(d); kume.set(key, x); }
  const enYuksek = (l: H['dosyalar']) => ONCELIK_SIRA.find((x) => l.some((d) => d.oncelik === x)) ?? 'Normal';
  const firmaRenkleri = [...new Map((f?.firmalar ?? []).map((x) => [x.renk ?? '#A6743E', x.etiket ?? 'Çözüm Ortağı'])).entries()];
  const harita = (buyuk: boolean) => <svg viewBox={`0 0 ${G} ${Y}`} className={buyuk ? 'hrt-svg hrt-buyuk' : 'hrt-svg'} role="img" aria-label={f ? 'Operasyon haritası' : 'Dosya haritası'} onClick={buyuk ? undefined : () => setTam(true)}>
    <rect width={G} height={Y} fill="#DCE8F2" />
    {a?.halkalar.map((h, i) => <path key={i} d={yol(h.n)} fill={h.tr ? '#FBF8F2' : '#ECE7DE'} stroke="#A9B4BF" strokeWidth={0.7} />)}
    {f && k.nokta && f.noktalar.filter((n) => !gizliNokta.includes(n.tur)).map((n, i) => <rect key={`n${i}`} x={px(n.boylam) - 3.5} y={py(n.enlem) - 3.5} width={7} height={7} fill={noktaRengi(n.tur)} stroke="#fff" strokeWidth={1}><title>{`${n.ad} · ${n.tur}`}</title></rect>)}
    {f && k.firma && f.firmalar.filter((x) => !gizliFirma.includes(x.etiket ?? 'Çözüm Ortağı')).map((x) => { const X = px(x.boylam), Yy = py(x.enlem); return <polygon key={`f${x.kimlik}`} points={`${X},${Yy - 7} ${X - 6},${Yy + 5} ${X + 6},${Yy + 5}`} fill={x.renk ?? '#A6743E'} stroke="#fff" strokeWidth={1}><title>{`${x.ad ?? 'Çözüm Ortağı'}${x.etiket ? ` · ${x.etiket}` : ''}`}</title></polygon>; })}
    {k.dosya && [...kume.values()].map((x, i) => { const X = px(x.bo), Yy = py(x.e); const r = 9 + Math.min(14, Math.sqrt(x.l.length) * 1.6); const on = enYuksek(x.l);
      return <g key={`d${i}`} className="hrt-kume" onClick={(e) => { e.stopPropagation(); setB(x.l[0]!.bolge); }}><circle cx={X} cy={Yy} r={r} fill={RENK[on]} fillOpacity={0.88} stroke="#fff" strokeWidth={2} />
        <text x={X} y={Yy} textAnchor="middle" dominantBaseline="central" fontSize={r > 14 ? 12 : 10.5} fontWeight={800} fill="#fff">{x.l.length}</text>
        <title>{`${x.l.length} dosya · ${ONCELIK_SIRA.map((p) => [p, x.l.filter((d) => d.oncelik === p).length] as const).filter(([, n]) => n).map(([p, n]) => `${p} ${n}`).join(', ')}`}</title></g>; })}
  </svg>;
  const ac = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  // CEO 15.12.2026: "Haritada Göster" paneli; her katman ayrı kart, başlıktaki anahtar katmanı, öğe çipleri o öğeyi açıp kapatır; sayılar yanında.
  const Cip = ({ acik, kapali, sembol, et, adet, degistir }: { acik: boolean; kapali?: boolean; sembol: ReactNode; et: string; adet?: number; degistir?: () => void }) =>
    <label className={`hk-cip${acik ? ' secili' : ''}${kapali ? ' pasif' : ''}${degistir ? '' : ' sabit'}`}>{degistir && <input type="checkbox" className="gizli" checked={acik} disabled={kapali} onChange={degistir} />}<span className="hk-isaret" aria-hidden="true">{acik ? '✓' : ''}</span>{sembol}<span className="hk-et">{et}</span>{adet !== undefined && <em className="hk-adet">{adet}</em>}</label>;
  const Kart = ({ acik, baslik, adet, degistir, children }: { acik: boolean; baslik: string; adet: number; degistir: () => void; children: ReactNode }) =>
    <fieldset className={`hk-kart${acik ? '' : ' kapali'}`}><legend className="gizli">{baslik}</legend><label className="hk-ust"><input type="checkbox" className="gizli" checked={acik} onChange={degistir} /><span className="hk-anahtar" aria-hidden="true"><span /></span><b>{baslik}</b><em className="hk-adet">{adet}</em></label><div className="hk-cipler">{children}</div></fieldset>;
  // CEO 15.12.2026: bağlama noktası türleri (Marina, Liman, Çekek Yeri …) ayrı çip ve ayrı renk.
  const noktaTurleri = [...new Set((f?.noktalar ?? []).map((n) => n.tur))].sort((a, b) => (Object.keys(NOKTA_RENKLERI).indexOf(a) + 99) % 99 - (Object.keys(NOKTA_RENKLERI).indexOf(b) + 99) % 99);
  const firmaListe = (firmaRenkleri.length ? firmaRenkleri : [['#A6743E', 'Çözüm Ortağı']]) as [string, string][];
  const aciklama = <div className="hrt-aciklama"><div className="hk-panel-baslik">Haritada Göster</div><div className="hk-kartlar">
    <Kart acik={k.dosya} baslik="Dosyalar" adet={v.dosyalar.length} degistir={() => setK({ ...k, dosya: !k.dosya })}>{ONCELIK_SIRA.map((o) => <Cip key={o} acik={k.dosya && !gizliOn.includes(o)} kapali={!k.dosya} sembol={<i className="hk-daire" style={{ background: RENK[o] }} />} et={o} adet={v.dosyalar.filter((d) => d.oncelik === o).length} degistir={() => setGizliOn(ac(gizliOn, o))} />)}</Kart>
    {f && <Kart acik={k.firma} baslik="Çözüm Ortakları" adet={f.firmalar.length} degistir={() => setK({ ...k, firma: !k.firma })}>{firmaListe.map(([rk, e]) => <Cip key={`${rk}${e}`} acik={k.firma && !gizliFirma.includes(e)} kapali={!k.firma} sembol={<i className="hk-ucgen" style={{ borderBottomColor: rk }} />} et={e} adet={f.firmalar.filter((x) => (x.etiket ?? 'Çözüm Ortağı') === e).length} degistir={() => setGizliFirma(ac(gizliFirma, e))} />)}</Kart>}
    {f && <Kart acik={k.nokta} baslik="Bağlama Noktaları" adet={f.noktalar.length} degistir={() => setK({ ...k, nokta: !k.nokta })}>{noktaTurleri.map((t) => <Cip key={t} acik={k.nokta && !gizliNokta.includes(t)} kapali={!k.nokta} sembol={<i className="hk-kare" style={{ borderColor: noktaRengi(t), background: noktaRengi(t) }} />} et={t} adet={f.noktalar.filter((n) => n.tur === t).length} degistir={() => setGizliNokta(ac(gizliNokta, t))} />)}</Kart>}
  </div></div>;
  return <details><summary><span className="oz-bas">{f ? 'Operasyon Haritası' : 'Dosya Haritası'}</span><span className="oz-ek">{v.dosyalar.length} Dosya Haritada</span></summary><Talimat b={f ? 'Operasyon Haritası' : 'Dosya Haritası'} />
    <div className="hrt-kutu" title="Tam ekran için tıklayınız">{harita(false)}<span className="hrt-ipucu">Tam Ekran İçin Tıklayınız</span></div>
    {aciklama}
    {tam && <div className="hrt-tam" role="dialog" aria-modal="true" aria-label="Harita tam ekran"><div className="hrt-tam-ust"><b>{f ? 'Operasyon Haritası' : 'Dosya Haritası'}</b><button type="button" className="btn2 kucuk" onClick={() => setTam(false)}>Kapat</button></div><div className="hrt-tam-harita">{harita(true)}</div>{aciklama}</div>}
    {/* CEO 11.12.2026: konumu eşleşmeyen dosyalar bölge değildir; ayrı, tam genişlikte ve açıklamalı gösterilir. */}
    {(() => { const bolgeler = v.bolgeler.filter((x) => x.bolge !== 'Konumu Eşleşmeyen'); const ky = v.bolgeler.find((x) => x.bolge === 'Konumu Eşleşmeyen'); return <>
      {bolgeler.length > 0 && <><div className="alt-baslik">Bölgeler</div>
        <div className="bolge-kartlari">{bolgeler.map((x) => <button type="button" key={x.bolge} className={`bolge-kart${b === x.bolge ? ' secili' : ''}`} aria-pressed={b === x.bolge} onClick={() => setB(b === x.bolge ? null : x.bolge)}>
          <span className="bk-ad">{x.bolge}</span><span className="bk-sayilar"><span><b>{x.devamEden.toLocaleString('tr-TR')}</b> Devam Eden</span><span><b>{x.beklemede.toLocaleString('tr-TR')}</b> Beklemede</span></span>
          <span className="bk-oncelik">{ONCELIK_SIRA.map((p) => <span key={p} className={`bk-on${x.oncelik[p] ? '' : ' sifir'}`}><i className="hk-daire" style={{ background: RENK[p] }} /><span>{p}</span><b>{(x.oncelik[p] ?? 0).toLocaleString('tr-TR')}</b></span>)}</span></button>)}</div></>}
      {ky && <div className="hrt-disarida" role="note"><div className="hd-ust"><b>Haritada Gösterilemeyen Dosyalar</b><span className="bk-sayilar"><span><b>{ky.devamEden.toLocaleString('tr-TR')}</b> Devam Eden</span><span><b>{ky.beklemede.toLocaleString('tr-TR')}</b> Beklemede</span></span>
        <span className="bk-oncelik">{ONCELIK_SIRA.filter((p) => ky.oncelik[p]).map((p) => <span key={p} className="bk-on" style={{ borderColor: RENK[p], color: RENK[p] }}>{p} {ky.oncelik[p]!.toLocaleString('tr-TR')}</span>)}</span></div>
        <div className="hd-metin">Bu dosyaların yeri (ör. Marmaris, Bodrum) ana verideki bir marina, liman veya çekek yeriyle eşleşmiyor ya da o noktanın koordinatı girilmemiş.</div>
        <div className="hd-adim"><span className="hd-et">Ne Yapılmalı</span> Bağlama noktasının enlem ve boylamı ana veriye girildiğinde dosyalar haritada kendiliğinden görünür.</div></div>}
    </>; })()}
  </details>;
}

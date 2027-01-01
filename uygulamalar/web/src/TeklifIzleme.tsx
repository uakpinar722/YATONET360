import { useEffect, useState } from 'react';
import { STablo, veriSirala, type Sira } from './SiraliTablo';
import { istek } from './api';
import { useSayfa } from './Sayfalama';
import { GitDugmesi } from './DosyaBag';
import { tarihSaat, dosyaEt } from './bicim';
import { IlkOn, SiradakiAdim } from './SiradakiAdim';
import { Bolum } from './BolumAciklama';
import { Bos } from './Bos';

const tarih = (x: string) => tarihSaat(x);

type G = { zaman: string; teklif_no: string; surum_no: number; teklif_muhatabi: string; dosya_no: string; yat_adi?: string | null; eski_statu: string | null; yeni_statu: string; karar: string | null };
/** YG-227: Teklif Statü Geçişi ekranı. gomulu: EKS-4 birleşik Teklif Performansı sayfasının bölümü (sayfa başlığı yazılmaz). */
export function TeklifStatuGecisleri({ gomulu = false, donem }: { gomulu?: boolean; donem?: string }) {
  const [dYerel, setD] = useState(() => new Date().toISOString().slice(0, 7)); const d = donem ?? dYerel; /* EKS4-T1: birleşik sayfada dönem sayfadan gelir */ const [v, setV] = useState<G[] | null>(null); const [m, setM] = useState('');
  // CEO 11.12.2026: sıralama seçeneği ve sayfalama.
  const [sira, setSira] = useState<'yeni' | 'eski' | 'dosya' | 'teklif' | 'karar'>('yeni');
  const KARAR_SIRA: Record<string, number> = { yesil: 0, sari: 1, turuncu: 2, kirmizi: 3, gri: 4 };
  const sirali = [...(v ?? [])].sort((x, z) => { const zaman = +new Date(z.zaman) - +new Date(x.zaman);
    if (sira === 'eski') return -zaman; if (sira === 'dosya') return x.dosya_no.localeCompare(z.dosya_no, 'tr') || zaman; if (sira === 'teklif') return x.teklif_no.localeCompare(z.teklif_no, 'tr') || x.surum_no - z.surum_no || zaman;
    if (sira === 'karar') return (x.karar ? KARAR_SIRA[kararRenk(x.karar)] ?? 4 : 9) - (z.karar ? KARAR_SIRA[kararRenk(z.karar)] ?? 4 : 9) || zaman; return zaman; });
  const [bs, setBs] = useState<Sira>(null); // başlığa tıklanınca seçim yerine başlık sırası, tüm veride
  const { parca, gezgin } = useSayfa(veriSirala(sirali, bs, (x, i) => [tarih(x.zaman), dosyaEt(x.dosya_no, x.yat_adi), `${x.teklif_no} Rev.${x.surum_no}`, x.teklif_muhatabi, x.eski_statu ?? '', x.yeni_statu, x.karar ?? ''][i] ?? ''), 50);
  useEffect(() => { void istek<{ gecisler: G[] }>(`/teklif-statu-gecisleri?donem=${d}`).then((x) => { setV(x.gecisler); setM(''); }).catch((e) => { setV(null); setM(e.message); }); }, [d]);
  return <>{!gomulu && <h1>Teklif Statü Geçişleri</h1>}{m && <div className="not" role="status">{m}</div>}
    <div className="arac-satiri">{donem === undefined && <div className="donem-secimi"><label htmlFor="tg-d">Dönem</label><input id="tg-d" type="month" value={d} onChange={(e) => setD(e.target.value)} /></div>}
      <div><label htmlFor="tg-s">Sırala</label><select id="tg-s" value={sira} onChange={(e) => setSira(e.target.value as typeof sira)}><option value="yeni">En Yeni</option><option value="eski">En Eski</option><option value="dosya">Dosya No</option><option value="teklif">Teklif No</option><option value="karar">Karara Göre</option></select></div></div>
    {v && (v.length ? <><div className="renk-aciklama-kutu"><div className="renk-aciklama"><b>Karar</b>{([['yesil', 'Tam Onay'], ['sari', 'Kısmi Onay'], ['kirmizi', 'Ret'], ['turuncu', 'Süre Dolumu']] as const).map(([r, e]) => <span key={e} className={`rozet karar-rozet ${r}`}>{e}</span>)}</div>
      <div className="renk-aciklama"><b>Statü</b>{['Taslak', 'İç Onayda', 'Onaylı', 'Gönderildi', 'Karar', 'Reddedildi', 'Süresi Doldu', 'Yerine Geçti'].map((e) => <span key={e} className={`rozet ${statuRenk(e)}`}>{e}</span>)}</div></div><div className="tablo"><STablo className="kartli" sira={bs} onSirala={setBs}><thead><tr><th>Tarih</th><th>Dosya No</th><th>Teklif</th><th>Muhatap</th><th>Önceki</th><th>Yeni</th><th>Karar</th></tr></thead>
      <tbody>{parca.map((x, n) => <tr key={n}><td data-ad="Tarih">{tarih(x.zaman)}</td><td data-ad="Dosya No">{dosyaEt(x.dosya_no, x.yat_adi)}</td><td data-ad="Teklif">{x.teklif_no} Rev.{x.surum_no}</td><td data-ad="Muhatap">{x.teklif_muhatabi}</td><td data-ad="Önceki">{x.eski_statu ? <span className={`rozet ${statuRenk(x.eski_statu)}`}>{x.eski_statu}</span> : '—'}</td><td data-ad="Yeni"><span className={`rozet ${statuRenk(x.yeni_statu)}`}>{x.yeni_statu}</span></td><td data-ad="Karar">{x.karar ? <span className={`rozet karar-rozet ${kararRenk(x.karar)}`}>{x.karar}</span> : '—'}</td></tr>)}</tbody></STablo>{gezgin}</div></> : <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Teklif statüsü değiştiğinde geçiş burada görünür.</div></div>)}</>;
}

type E = { dosya_no: string; yat_adi?: string | null; neden: string; olusturma_zamani: string; hedef_tarih: string | null; eskalasyon_zamani: string | null; gun45_karari: string | null; gun: number; sorumlu: string | null };
/** YG-227, YG-068: Beklemede Eskalasyonu ekranı. */
export function BeklemedeEskalasyonlari() {
  const [v, setV] = useState<E[] | null>(null); const [m, setM] = useState('');
  useEffect(() => { void istek<E[]>('/beklemede-eskalasyonlari').then(setV).catch((e) => setM(e.message)); }, []);
  // EKSD-30 (CEO 22.12.2026): başta 45. gün kararını bekleyen dosya sayısı; tabloda ? açıklaması ve rozet anlamı; ilk 10 kayıt; Dosya No tek satır, düğme sığar.
  const karar = (v ?? []).filter((x) => x.gun >= 45 && !x.gun45_karari).length;
  return <><h1>Beklemede Eskalasyonları</h1>{m && <div className="not" role="status">{m}</div>}
    {v && v.length > 0 && (karar > 0 ? <SiradakiAdim tekSatir acil baslik="Sıradaki Adım" metin={`45. gün kararı bekleyen ${karar} dosya var; kararı Operasyon Müdürü Bugün ekranındaki Sıradaki İşlerim listesinde 45. gün kartında verir.`} /> : <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin="45. gün kararı bekleyen dosya yok; Gün rozeti 10. ve 45. güne yaklaşan dosyaları gösterir." />)}
    {v && (v.length ? <>
      <Bolum b="Beklemede Eskalasyonları" />
      <div className="renk-aciklama"><b>Gün Rozeti</b><span className="rozet gri">10 Günden Az</span><span className="rozet turuncu">10. Gün Yükseltildi</span><span className="rozet kirmizi">45. Gün · Karar Bekleniyor</span><span className="rozet lac">Karar Verildi</span></div>
      <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya No</th><th>Neden</th><th className="sut-dar">Gün</th><th>Sorumlu</th><th className="sut-dar">Hedef Tarih</th><th className="sut-dar">10. Gün Yükseltmesi</th><th className="sut-dar">45. Gün</th><th>Sıradaki Adım</th><th className="sut-dar" /></tr></thead>
      <tbody><IlkOn l={v} sutun={9} ciz={(x) => <tr key={`${x.dosya_no}-${x.neden}-${x.olusturma_zamani}`}><td data-ad="Dosya No">{dosyaEt(x.dosya_no, x.yat_adi)}</td><td data-ad="Neden">{x.neden}</td><td data-ad="Gün"><span className={`rozet ${x.gun >= 45 ? 'kirmizi' : x.gun >= 10 ? 'turuncu' : 'gri'}`}>{x.gun} Gün</span></td><td data-ad="Sorumlu">{x.sorumlu ?? '—'}</td><td data-ad="Hedef Tarih">{x.hedef_tarih ? (() => { const gecti = x.hedef_tarih.slice(0, 10) < new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); return <span className={`rozet ${gecti ? 'kirmizi' : 'lac'}`}>{x.hedef_tarih.slice(0, 10).split('-').reverse().join('.')}{gecti ? ' · Geçti' : ''}</span>; })() : '—'}</td><td data-ad="10. Gün Yükseltmesi">{x.eskalasyon_zamani ? <span className="rozet turuncu">↑ {tarih(x.eskalasyon_zamani)}</span> : <span className="rozet gri">Yükseltilmedi</span>}</td><td data-ad="45. Gün">{x.gun45_karari ? <span className="rozet lac">{x.gun45_karari}</span> : x.gun >= 45 ? <span className="rozet kirmizi">Karar Bekleniyor</span> : <span className="rozet gri">{45 - x.gun} Gün Kaldı</span>}</td><td data-ad="Sıradaki Adım">{x.gun45_karari ? `Karar verildi: ${x.gun45_karari}.` : x.gun >= 45 ? 'Operasyon Müdürü 45. gün kararını verir.' : x.gun >= 10 ? 'Operasyon Müdürü izliyor.' : 'Dosya Sorumlusu engeli giderir.'}</td>
        <td className="sut-dar"><GitDugmesi no={x.dosya_no}>Dosyaya Git</GitDugmesi></td></tr>} /></tbody></STablo></div></> : <Bos m="Açık Beklemede işareti bulunmamaktadır." adim="Dosyada Beklemede işareti açıldığında burada izlenir." />)}</>;
}

/** CEO 11.12.2026: teklif kararı ve statüsü renk kodlu. */
const kararRenk = (k: string) => (/Tam Onay/u.test(k) ? 'yesil' : /Kısmi/u.test(k) ? 'sari' : /Ret|Red/u.test(k) ? 'kirmizi' : /Süre/u.test(k) ? 'turuncu' : 'gri');
const statuRenk = (x: string) => ({ Onaylı: 'yesil', Karar: 'lac', Gönderildi: 'mavi', 'İç Onayda': 'sari', Taslak: 'gri', 'Yerine Geçti': 'soluk', Reddedildi: 'kirmizi', 'Süresi Doldu': 'turuncu' } as Record<string, string>)[x] ?? 'gri';

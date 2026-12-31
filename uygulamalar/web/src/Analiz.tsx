import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { Bos } from './Bos';
import { tarihSaat } from './bicim';
import { istek } from './api';
import { DosyaBag } from './DosyaBag';
import { RaporAltbilgisi } from './RaporAltbilgisi';
import { Bolum, SoruIpucu, Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type O = { adet: number; medyan: number | null; p90: number | null; ortalama: number | null; gizli?: boolean };
type K = O & { grup: string };
type V = {
  filtre: { bas: string; son: string; kapsam: string }; uretim: string; asgariGrup: number;
  cevrim: { toplam: O; net: O }; kirilim: { hizmet: K[]; brans: K[]; oncelik: K[] };
  firma: { firma: string; dosya: number; endeks: number | null; durum: string }[] | null;
  egilim: { seri: { ay: string; acilan: number; kapanan: number; netMedyan: number | null }[]; kirilma: { ay: string; aciklama: string }[] };
  sapma: { dosyaNo: string; ilkPlan: number | null; onayliDegisiklik: number; degisiklikNedeni: string | null; fiili: number | null; aciklanamayan: number | null; sureSapmasiGun: number | null; onayliEkGun: number; beklenmeyenKosul: string | null }[];
};
const e = (x: number | null) => (x === null ? '—' : x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
/** YG-741, 746–748, 750, 756: süre analizi, kırılımlar, normalize firma karşılaştırması, eğilim ve sapma. */
export function Analiz() {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ bas: '', son: '' });
  const yk = () => istek<V>(`/analiz?bas=${f.bas}&son=${f.son}`).then((x) => { setV(x); setF({ bas: x.filtre.bas, son: x.filtre.son }); }).catch(() => setV(null));
  useEffect(() => { void yk(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return null;
  const tablo = (b: string, l: K[]) => <><div className="alt-baslik">{b}</div>{l.length === 0 ? <Bos m="Dönemde bu kırılımda kapanan dosya bulunmamaktadır." adim="Analiz dönemini genişleterek yeniden uygulayınız." /> : <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>{b}</th><th className="sayi">Dosya</th><th className="sayi">Medyan (Gün)</th><th className="sayi">%90'lık (Gün)</th><th className="sayi">Ortalama (Gün)</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.grup}><td data-ad={b}><b>{x.grup}</b></td><td data-ad="Dosya" className="sayi">{x.adet}</td><td data-ad="Medyan (Gün)" className="sayi">{x.gizli ? <em className="rozet gri">Küçük Grup, Değer Gösterilmez</em> : x.medyan ?? '—'}</td><td data-ad="%90'lık (Gün)" className="sayi">{x.gizli ? '—' : x.p90 ?? '—'}</td><td data-ad="Ortalama (Gün)" className="sayi">{x.gizli ? '—' : x.ortalama ?? '—'}</td></tr>)}</tbody></STablo></div>}</>;
  return <details><summary>Süre ve Sapma Analizi</summary><Talimat b="Süre ve Sapma Analizi" />
    {/* CEO 15.12.2026: dönem seçimi tek satırda; çevrim süresi kartlarda (medyan büyük, %90'lık ve ortalama altta) */}
    <div className="form-kutu"><div className="fk-baslik">Analiz Dönemi<SoruIpucu etiket="Analiz Kapsamı" metin={`Kapsam: ${v.filtre.kapsam}. Üretim: ${tarihSaat(v.uretim)}.`} /></div>{/* CEO 15.12.2026: kapsam satırı ? içinde */}
      <div className="an-donem"><div><label htmlFor="an-b">Başlangıç</label><input id="an-b" type="date" value={f.bas} onChange={(x) => setF({ ...f, bas: x.target.value })} /></div><div><label htmlFor="an-s">Bitiş</label><input id="an-s" type="date" value={f.son} onChange={(x) => setF({ ...f, son: x.target.value })} /></div><button className="btn2 kucuk btn-olumlu" onClick={() => void yk()}>Uygula</button></div>
</div>
    <Bolum b="Çevrim Süresi" />
    {/* CVR-1 (CEO 24.12.2026): çevrim süresi renkli kartlarda ve dağılım grafiğinde (medyan, ortalama, %90'lık aynı ölçekte); veri yoksa tek tıkla dönem genişletilir. */}
    {v.cevrim.net.adet === 0 && v.cevrim.toplam.adet === 0 ? <div className="cvr-bos"><b>Seçilen dönemde kapanan dosya yok.</b><span>Çevrim süresi kapanan dosyalardan hesaplanır. Daha uzun bir dönem seçerek yeniden bakınız.</span><button type="button" className="btn2 kucuk birincil" onClick={() => { const s = new Date(); const b = new Date(s.getTime() - 365 * 86_400_000); const t = (d: Date) => d.toISOString().slice(0, 10); setF({ bas: t(b), son: t(s) }); void istek<V>(`/analiz?bas=${t(b)}&son=${t(s)}`).then((x) => { setV(x); setF({ bas: x.filtre.bas, son: x.filtre.son }); }).catch(() => {}); }}>Son 12 Ayı Göster</button></div> : <>
    <div className="kpi-satiri">{([['Toplam Geçen Süre', 'Yetkili duraklamalar dahil', v.cevrim.toplam, 'mavi'], ['Net Çalışma Süresi', 'Duraklamalar hariç', v.cevrim.net, 'yesil']] as const).map(([et, alt, x, r]) => <div key={et} className={`kpi kpi-dolu ${r}`}><div className="kpi-et">{et}</div>
      {x.gizli ? <><div className="kpi-deger">{x.adet} Dosya</div><div className="kpi-alt">Küçük grup; değer gösterilmez</div></> : <><div className="kpi-deger">{x.medyan !== null ? `${x.medyan} Gün` : '—'}</div><div className="kpi-alt">Medyan · {alt}</div>
        <div className="an-alt"><span>%90'lık <b>{x.p90 ?? '—'}</b></span><span>Ortalama <b>{x.ortalama ?? '—'}</b></span><span>Dosya <b>{x.adet}</b></span></div></>}</div>)}</div>
    {(() => { const l = [['Toplam', v.cevrim.toplam, 'mavi'], ['Net', v.cevrim.net, 'yesil']] as const; const ust = Math.max(1, ...l.map(([, x]) => x.p90 ?? x.ortalama ?? x.medyan ?? 0)); const y = (n: number | null) => `${Math.min(100, ((n ?? 0) / ust) * 100)}%`;
      return <div className="cvr-grafik"><div className="cvr-baslik">Süre Dağılımı (Gün)<span className="cvr-lej"><i className="m" />Medyan<i className="o" />Ortalama<i className="p" />%90'lık</span></div>
        {l.map(([et, x, r]) => x.gizli ? null : <div key={et} className={`cvr-satir ${r}`}><span className="cvr-et">{et}</span><div className="cvr-iz"><span className="cvr-p" style={{ width: y(x.p90) }} /><span className="cvr-isaret m" style={{ left: y(x.medyan) }} title={`Medyan ${x.medyan ?? '—'}`} /><span className="cvr-isaret o" style={{ left: y(x.ortalama) }} title={`Ortalama ${x.ortalama ?? '—'}`} /></div><span className="cvr-deger">{x.medyan ?? '—'} / {x.ortalama ?? '—'} / {x.p90 ?? '—'}</span></div>)}
        <div className="cvr-olcek"><span>0</span><span>{Math.round(ust / 2)}</span><span>{Math.round(ust)}</span></div></div>; })()}</>}
    <Bolum b="Kırılımlar (Net Süre)" />{tablo('Hizmet türü', v.kirilim.hizmet)}{tablo('Branş', v.kirilim.brans)}{tablo('Öncelik', v.kirilim.oncelik)}
    {v.firma && <><Bolum b="Firma Karşılaştırması (İş Karışımına Göre Düzeltilmiş)" /><Aciklama>{`Endeks 1,0 = aynı branş ve öncelikteki dosyaların medyanı. En az ${ay(v.asgariGrup)} dosyası olmayan firma sıralanmaz.`}</Aciklama>
      {v.firma.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Firma</th><th className="sayi">Dosya</th><th className="tutar">Endeks</th></tr></thead>
        <tbody>{v.firma.map((x) => <tr key={x.firma}><td data-ad="Firma"><b>{x.firma}</b></td><td data-ad="Dosya" className="sayi">{x.dosya}</td><td data-ad="Endeks" className="tutar">{x.endeks !== null ? x.endeks.toLocaleString('tr-TR') : <em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>}</td></tr>)}</tbody></STablo></div>}</>}
    <Bolum b="Eğilim (Son 12 Ay)" />{v.egilim.seri.length > 0 && (() => {
      const ust = Math.max(1, ...v.egilim.seri.flatMap((x) => [x.acilan, x.kapanan]));
      const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
      const ayAd = (a: string) => { const [y, m] = a.split('-'); return `${AY[Number(m) - 1]} ${y}`; };
      const top = v.egilim.seri.reduce((t, x) => ({ a: t.a + x.acilan, k: t.k + x.kapanan }), { a: 0, k: 0 });
      {/* CEO 15.12.2026: özet kartları, ay adı, açılan/kapanan çubukları, net fark rozeti; aynı kırılma tek rozette sayıyla */}
      return <><div className="kpi-satiri"><div className="kpi"><div className="kpi-et">Açılan Dosya (12 Ay)</div><div className="kpi-deger">{top.a}</div></div><div className="kpi kpi-yesil"><div className="kpi-et">Kapanan Dosya (12 Ay)</div><div className="kpi-deger">{top.k}</div></div><div className={`kpi ${top.a - top.k > 0 ? 'kpi-sari' : 'kpi-yesil'}`}><div className="kpi-et">Birikim (Açılan − Kapanan)</div><div className="kpi-deger">{top.a - top.k > 0 ? '+' : ''}{top.a - top.k}</div></div></div>
        {/* EGL-1 (CEO 24.12.2026): 12 aylık açılan/kapanan sütun grafiği ve birikim çizgisi; tablo altta, sıralama kutusu yok. */}
        {(() => { const W = 640, H = 200, sol = 34, alt = 26, ust2 = 12, n = v.egilim.seri.length, gen = (W - sol - 8) / n, olc = (x: number) => H - alt - ((H - alt - ust2) * x) / ust; let bir = 0; const birikim = v.egilim.seri.map((x) => (bir += x.acilan - x.kapanan)); const bUst = Math.max(1, ...birikim.map(Math.abs)); const by = (x: number) => H - alt - ((H - alt - ust2) * Math.max(0, x)) / bUst;
          return <div className="egl-grafik"><div className="egl-baslik">Aylık Açılan ve Kapanan Dosya<span className="egl-lej"><i className="a" />Açılan<i className="k" />Kapanan<i className="b" />Birikim</span></div>
            <div className="egl-kap"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Aylık açılan ve kapanan dosya grafiği">
              {[0, 0.5, 1].map((p) => <g key={p}><line x1={sol} x2={W - 4} y1={olc(ust * p)} y2={olc(ust * p)} stroke="#ECE6DA" /><text x={sol - 6} y={olc(ust * p) + 4} textAnchor="end" fontSize="10" fill="#8A93A0">{Math.round(ust * p)}</text></g>)}
              {v.egilim.seri.map((x, i) => { const x0 = sol + i * gen + gen * 0.18, w = gen * 0.3; return <g key={x.ay}><rect x={x0} y={olc(x.acilan)} width={w} height={H - alt - olc(x.acilan)} rx="2" fill="#1F4E8C"><title>{`${ayAd(x.ay)} · Açılan ${x.acilan}`}</title></rect><rect x={x0 + w + 2} y={olc(x.kapanan)} width={w} height={H - alt - olc(x.kapanan)} rx="2" fill="#2E7D4F"><title>{`${ayAd(x.ay)} · Kapanan ${x.kapanan}`}</title></rect><text x={sol + i * gen + gen / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#5B6573">{ayAd(x.ay).slice(0, 3)}</text></g>; })}
              <polyline fill="none" stroke="#C46A12" strokeWidth="2" points={birikim.map((b, i) => `${sol + i * gen + gen / 2},${by(b)}`).join(' ')} />
              {birikim.map((b, i) => <circle key={i} cx={sol + i * gen + gen / 2} cy={by(b)} r="3" fill="#C46A12"><title>{`Birikim ${b}`}</title></circle>)}
            </svg></div></div>; })()}
        <div className="tablo"><STablo className="kartli egilim-tablo" kutu={false}><thead><tr><th className="sut-dar">Ay</th><th>Açılan ve Kapanan</th><th className="sut-dar">Net</th><th className="sut-dar">Medyan Süre (Gün)</th><th>Kırılma</th></tr></thead>
        <tbody>{v.egilim.seri.map((x) => { const kr = new Map<string, number>(); for (const k of v.egilim.kirilma.filter((k) => k.ay === x.ay)) kr.set(k.aciklama, (kr.get(k.aciklama) ?? 0) + 1); const net = x.acilan - x.kapanan;
          return <tr key={x.ay}><td data-ad="Ay" className="sut-dar"><b>{ayAd(x.ay)}</b></td>
            <td data-ad="Açılan ve Kapanan"><div className="eg-cubuklar"><div className="eg-cubuk"><span className="eg-et">Açılan</span><span className="eg-iz"><span className="eg-acilan" style={{ width: `${(x.acilan / ust) * 100}%` }} /></span><b>{x.acilan}</b></div><div className="eg-cubuk"><span className="eg-et">Kapanan</span><span className="eg-iz"><span className="eg-kapanan" style={{ width: `${(x.kapanan / ust) * 100}%` }} /></span><b>{x.kapanan}</b></div></div></td>
            <td data-ad="Net" className="sut-dar">{x.acilan || x.kapanan ? <em className={`rozet ${net > 0 ? 'sari' : net < 0 ? 'yesil' : 'gri'}`}>{net > 0 ? '+' : ''}{net}</em> : '—'}</td>
            <td data-ad="Medyan Süre (Gün)" className="sut-dar">{x.netMedyan ?? '—'}</td>
            <td data-ad="Kırılma">{kr.size ? <span className="ye-rozetler">{[...kr.entries()].map(([a, n]) => <em key={a} className="rozet sari">▲ {a}{n > 1 ? ` (${n})` : ''}</em>)}</span> : '—'}</td></tr>; })}</tbody></STablo></div></>; })()}
    <Bolum b="Maliyet ve Süre Sapması" />{v.sapma.length ? <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Dosya</th><th className="tutar">İlk Plan (EUR)</th><th className="tutar">Onaylı Değişiklik (EUR)</th><th className="tutar">Fiilî (EUR)</th><th className="tutar">Açıklanamayan (EUR)</th><th className="sayi">Süre Sapması (Gün)</th><th>Beklenmeyen Koşul</th></tr></thead>
      <tbody>{v.sapma.map((x) => <tr key={x.dosyaNo}><td data-ad="Dosya"><b><DosyaBag no={x.dosyaNo} /></b></td><td data-ad="İlk Plan (EUR)" className="tutar">{e(x.ilkPlan)}</td><td data-ad="Onaylı Değişiklik (EUR)" className="tutar">{e(x.onayliDegisiklik)}{x.degisiklikNedeni ? ` (${x.degisiklikNedeni})` : ''}</td><td data-ad="Fiilî (EUR)" className="tutar">{e(x.fiili)}</td><td data-ad="Açıklanamayan (EUR)" className="tutar">{x.aciklanamayan && Math.abs(x.aciklanamayan) > 0.005 ? <em className="rozet kirmizi">{e(x.aciklanamayan)}</em> : e(x.aciklanamayan)}</td><td data-ad="Süre Sapması (Gün)" className="sayi">{x.sureSapmasiGun ?? '—'} (Onaylı Ek Süre {x.onayliEkGun})</td><td data-ad="Beklenmeyen Koşul">{x.beklenmeyenKosul || '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Dönemde kapanan dosya bulunmamaktadır." adim="Dönem seçimini değiştirerek kapanmış dosyaların sapmasını görüntüleyiniz." />}
    <RaporAltbilgisi donem={`${v.filtre.bas.split('-').reverse().join('.')} – ${v.filtre.son.split('-').reverse().join('.')}`} suzgec={v.filtre.kapsam} zaman={v.uretim} /></details>;
}

/** YG-745: veri profilleme. */
export function VeriProfili() {
  const [t, setT] = useState('dosya'); const [v, setV] = useState<{ kayit: number; alanlar: { alan: string; doluluk: number | null; farkli: number; enKucuk: string | null; enBuyuk: string | null; bicimHata: number | null }[]; mukerrerAday: number | null; iliskiKopuklugu: { alan: string; hedef: string; kopuk: number }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/veri-profili/${t}`).then(setV).catch(() => setV(null)); }, [t]);
  if (!v) return null;
  return <details><summary>Veri Profilleme</summary><Talimat b="Veri Profilleme" /><label htmlFor="vp-t">Tablo</label><select id="vp-t" value={t} onChange={(x) => setT(x.target.value)}>{['dosya', 'yat', 'kurulus', 'taraf', 'musteri_faturasi'].map((x) => <option key={x}>{x}</option>)}</select>
    {/* CEO 14.12.2026: özet kutucuklar ve sıralanabilir alan tablosu; doluluk renkli */}
    <div className="kpi-satiri"><div className="kpi kpi-brz"><div className="kpi-et">Kayıt</div><div className="kpi-deger">{v.kayit.toLocaleString('tr-TR')}</div><div className="kpi-alt">Tablodaki kayıt sayısı.</div></div>
      {v.mukerrerAday !== null && <div className={`kpi ${v.mukerrerAday ? 'kpi-sari' : 'kpi-yesil'}`}><div className="kpi-et">Mükerrer Aday Grup</div><div className="kpi-deger">{v.mukerrerAday}</div><div className="kpi-alt">{v.mukerrerAday ? 'Kayıt birleştirme ekranında inceleyiniz.' : 'Mükerrer aday yok.'}</div></div>}
      {v.iliskiKopuklugu.map((k) => <div key={k.alan} className={`kpi ${k.kopuk ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">{k.alan} → {k.hedef}</div><div className="kpi-deger">{k.kopuk}</div><div className="kpi-alt">{k.kopuk ? 'Kopuk bağlantı; veri sahibine bildiriniz.' : 'Kopuk bağlantı yok.'}</div></div>)}</div>
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Alan</th><th className="sut-dar">Doluluk</th><th className="sut-dar sayi">Farklı Değer</th><th>Aralık</th><th className="sut-dar">Beklenmeyen Biçim</th></tr></thead>
      <tbody>{v.alanlar.map((a) => <tr key={a.alan}><td data-ad="Alan"><code>{a.alan}</code></td>
        <td data-ad="Doluluk" className="sut-dar">{a.doluluk === null ? '—' : <em className={`rozet ${a.doluluk === 100 ? 'yesil' : a.doluluk === 0 ? 'gri' : 'sari'}`}>%{a.doluluk}</em>}</td>
        <td data-ad="Farklı Değer" className="sut-dar sayi">{a.farkli.toLocaleString('tr-TR')}</td>
        <td data-ad="Aralık">{a.enKucuk ? `${a.enKucuk.slice(0, 10)} – ${a.enBuyuk?.slice(0, 10)}` : '—'}</td>
        <td data-ad="Beklenmeyen Biçim" className="sut-dar">{a.bicimHata === null ? '—' : a.bicimHata ? <em className="rozet kirmizi">{a.bicimHata}</em> : <em className="rozet yesil">0</em>}</td></tr>)}</tbody></STablo></div>
    <Aciklama>Doluluğu düşük alan, zorunlu olmayan veya henüz kullanılmayan alan olabilir; beklenmeyen biçim sayısı sıfırdan büyükse veri sahibi düzeltir.</Aciklama></details>;
}

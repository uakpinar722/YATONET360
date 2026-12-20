import { useEffect, useState } from 'react';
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
  const tablo = (b: string, l: K[]) => <><div className="alt-baslik">{b}</div>{l.length === 0 ? <Bos m="Dönemde bu kırılımda kapanan dosya bulunmamaktadır." adim="Analiz dönemini genişleterek yeniden uygulayınız." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>{b}</th><th className="tutar">Dosya</th><th className="tutar">Medyan (Gün)</th><th className="tutar">%90'lık (Gün)</th><th className="tutar">Ortalama (Gün)</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.grup}><td data-ad={b}><b>{x.grup}</b></td><td data-ad="Dosya" className="tutar">{x.adet}</td><td data-ad="Medyan (Gün)" className="tutar">{x.gizli ? <em className="rozet gri">Küçük Grup, Değer Gösterilmez</em> : x.medyan ?? '—'}</td><td data-ad="%90'lık (Gün)" className="tutar">{x.gizli ? '—' : x.p90 ?? '—'}</td><td data-ad="Ortalama (Gün)" className="tutar">{x.gizli ? '—' : x.ortalama ?? '—'}</td></tr>)}</tbody></STablo></div>}</>;
  return <details><summary>Süre ve Sapma Analizi</summary><Talimat b="Süre ve Sapma Analizi" />
    {/* CEO 15.12.2026: dönem seçimi tek satırda; çevrim süresi kartlarda (medyan büyük, %90'lık ve ortalama altta) */}
    <div className="form-kutu"><div className="fk-baslik">Analiz Dönemi<SoruIpucu etiket="Analiz Kapsamı" metin={`Kapsam: ${v.filtre.kapsam}. Üretim: ${tarihSaat(v.uretim)}.`} /></div>{/* CEO 15.12.2026: kapsam satırı ? içinde */}
      <div className="an-donem"><div><label htmlFor="an-b">Başlangıç</label><input id="an-b" type="date" value={f.bas} onChange={(x) => setF({ ...f, bas: x.target.value })} /></div><div><label htmlFor="an-s">Bitiş</label><input id="an-s" type="date" value={f.son} onChange={(x) => setF({ ...f, son: x.target.value })} /></div><button className="btn2 kucuk btn-olumlu" onClick={() => void yk()}>Uygula</button></div>
</div>
    <Bolum b="Çevrim Süresi" />
    <div className="kpi-satiri">{([['Toplam Geçen Süre', 'Yetkili duraklamalar dahil', v.cevrim.toplam], ['Net Çalışma Süresi', 'Duraklamalar hariç', v.cevrim.net]] as const).map(([et, alt, x]) => <div key={et} className="kpi"><div className="kpi-et">{et}</div>
      {x.gizli ? <><div className="kpi-deger">{x.adet} Dosya</div><div className="kpi-alt">Küçük grup; değer gösterilmez</div></> : <><div className="kpi-deger">{x.medyan !== null ? `${x.medyan} Gün` : '—'}</div><div className="kpi-alt">Medyan · {alt}</div>
        <div className="an-alt"><span>%90'lık <b>{x.p90 ?? '—'}</b></span><span>Ortalama <b>{x.ortalama ?? '—'}</b></span><span>Dosya <b>{x.adet}</b></span></div></>}</div>)}</div>
    {v.cevrim.net.adet === 0 && <div className="not">Seçilen dönemde kapanan dosya bulunmamaktadır; dönemi genişleterek yeniden deneyiniz.</div>}
    <Bolum b="Kırılımlar (Net Süre)" />{tablo('Hizmet türü', v.kirilim.hizmet)}{tablo('Branş', v.kirilim.brans)}{tablo('Öncelik', v.kirilim.oncelik)}
    {v.firma && <><Bolum b="Firma Karşılaştırması (İş Karışımına Göre Düzeltilmiş)" /><div className="not">Endeks 1,0 = aynı branş ve öncelikteki dosyaların medyanı. En az {v.asgariGrup} dosyası olmayan firma sıralanmaz.</div>
      {v.firma.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Firma</th><th className="tutar">Dosya</th><th className="tutar">Endeks</th></tr></thead>
        <tbody>{v.firma.map((x) => <tr key={x.firma}><td data-ad="Firma"><b>{x.firma}</b></td><td data-ad="Dosya" className="tutar">{x.dosya}</td><td data-ad="Endeks" className="tutar">{x.endeks !== null ? x.endeks.toLocaleString('tr-TR') : <em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>}</td></tr>)}</tbody></STablo></div>}</>}
    <Bolum b="Eğilim (Son 12 Ay)" />{v.egilim.seri.length > 0 && (() => {
      const ust = Math.max(1, ...v.egilim.seri.flatMap((x) => [x.acilan, x.kapanan]));
      const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
      const ayAd = (a: string) => { const [y, m] = a.split('-'); return `${AY[Number(m) - 1]} ${y}`; };
      const top = v.egilim.seri.reduce((t, x) => ({ a: t.a + x.acilan, k: t.k + x.kapanan }), { a: 0, k: 0 });
      {/* CEO 15.12.2026: özet kartları, ay adı, açılan/kapanan çubukları, net fark rozeti; aynı kırılma tek rozette sayıyla */}
      return <><div className="kpi-satiri"><div className="kpi"><div className="kpi-et">Açılan Dosya (12 Ay)</div><div className="kpi-deger">{top.a}</div></div><div className="kpi kpi-yesil"><div className="kpi-et">Kapanan Dosya (12 Ay)</div><div className="kpi-deger">{top.k}</div></div><div className={`kpi ${top.a - top.k > 0 ? 'kpi-sari' : 'kpi-yesil'}`}><div className="kpi-et">Birikim (Açılan − Kapanan)</div><div className="kpi-deger">{top.a - top.k > 0 ? '+' : ''}{top.a - top.k}</div></div></div>
        <div className="tablo"><STablo className="kartli egilim-tablo"><thead><tr><th className="sut-dar">Ay</th><th>Açılan ve Kapanan</th><th className="sut-dar">Net</th><th className="sut-dar">Medyan Süre (Gün)</th><th>Kırılma</th></tr></thead>
        <tbody>{v.egilim.seri.map((x) => { const kr = new Map<string, number>(); for (const k of v.egilim.kirilma.filter((k) => k.ay === x.ay)) kr.set(k.aciklama, (kr.get(k.aciklama) ?? 0) + 1); const net = x.acilan - x.kapanan;
          return <tr key={x.ay}><td data-ad="Ay" className="sut-dar"><b>{ayAd(x.ay)}</b></td>
            <td data-ad="Açılan ve Kapanan"><div className="eg-cubuklar"><div className="eg-cubuk"><span className="eg-et">Açılan</span><span className="eg-iz"><span className="eg-acilan" style={{ width: `${(x.acilan / ust) * 100}%` }} /></span><b>{x.acilan}</b></div><div className="eg-cubuk"><span className="eg-et">Kapanan</span><span className="eg-iz"><span className="eg-kapanan" style={{ width: `${(x.kapanan / ust) * 100}%` }} /></span><b>{x.kapanan}</b></div></div></td>
            <td data-ad="Net" className="sut-dar">{x.acilan || x.kapanan ? <em className={`rozet ${net > 0 ? 'sari' : net < 0 ? 'yesil' : 'gri'}`}>{net > 0 ? '+' : ''}{net}</em> : '—'}</td>
            <td data-ad="Medyan Süre (Gün)" className="sut-dar">{x.netMedyan ?? '—'}</td>
            <td data-ad="Kırılma">{kr.size ? <span className="ye-rozetler">{[...kr.entries()].map(([a, n]) => <em key={a} className="rozet sari">▲ {a}{n > 1 ? ` (${n})` : ''}</em>)}</span> : '—'}</td></tr>; })}</tbody></STablo></div></>; })()}
    <Bolum b="Maliyet ve Süre Sapması" />{v.sapma.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="tutar">İlk Plan (EUR)</th><th className="tutar">Onaylı Değişiklik (EUR)</th><th className="tutar">Fiilî (EUR)</th><th className="tutar">Açıklanamayan (EUR)</th><th className="tutar">Süre Sapması (Gün)</th><th>Beklenmeyen Koşul</th></tr></thead>
      <tbody>{v.sapma.map((x) => <tr key={x.dosyaNo}><td data-ad="Dosya"><b><DosyaBag no={x.dosyaNo} /></b></td><td data-ad="İlk Plan (EUR)" className="tutar">{e(x.ilkPlan)}</td><td data-ad="Onaylı Değişiklik (EUR)" className="tutar">{e(x.onayliDegisiklik)}{x.degisiklikNedeni ? ` (${x.degisiklikNedeni})` : ''}</td><td data-ad="Fiilî (EUR)" className="tutar">{e(x.fiili)}</td><td data-ad="Açıklanamayan (EUR)" className="tutar">{x.aciklanamayan && Math.abs(x.aciklanamayan) > 0.005 ? <em className="rozet kirmizi">{e(x.aciklanamayan)}</em> : e(x.aciklanamayan)}</td><td data-ad="Süre Sapması (Gün)" className="tutar">{x.sureSapmasiGun ?? '—'} (Onaylı Ek Süre {x.onayliEkGun})</td><td data-ad="Beklenmeyen Koşul">{x.beklenmeyenKosul || '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Dönemde kapanan dosya bulunmamaktadır." adim="Dönem seçimini değiştirerek kapanmış dosyaların sapmasını görüntüleyiniz." />}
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
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Alan</th><th className="sut-dar">Doluluk</th><th className="sut-dar">Farklı Değer</th><th>Aralık</th><th className="sut-dar">Beklenmeyen Biçim</th></tr></thead>
      <tbody>{v.alanlar.map((a) => <tr key={a.alan}><td data-ad="Alan"><code>{a.alan}</code></td>
        <td data-ad="Doluluk" className="sut-dar">{a.doluluk === null ? '—' : <em className={`rozet ${a.doluluk === 100 ? 'yesil' : a.doluluk === 0 ? 'gri' : 'sari'}`}>%{a.doluluk}</em>}</td>
        <td data-ad="Farklı Değer" className="sut-dar tutar">{a.farkli.toLocaleString('tr-TR')}</td>
        <td data-ad="Aralık">{a.enKucuk ? `${a.enKucuk.slice(0, 10)} – ${a.enBuyuk?.slice(0, 10)}` : '—'}</td>
        <td data-ad="Beklenmeyen Biçim" className="sut-dar">{a.bicimHata === null ? '—' : a.bicimHata ? <em className="rozet kirmizi">{a.bicimHata}</em> : <em className="rozet yesil">0</em>}</td></tr>)}</tbody></STablo></div>
    <div className="not">Doluluğu düşük alan, zorunlu olmayan veya henüz kullanılmayan alan olabilir; beklenmeyen biçim sayısı sıfırdan büyükse veri sahibi düzeltir.</div></details>;
}

import { useContext, useEffect, useState } from 'react';
import { OturumBaglami, bekleyenSayilari } from './SiradakiAdim';
import { istek } from './api';
import { Bos } from './Bos';
import { RaporAltbilgisi } from './RaporAltbilgisi';
import { sayiOku } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type C = { kod: string; ad: string; tablo: string; deger: number | null; birim: string; birimAdi: string; hedef: number | null; renk: 'yesil' | 'sari' | 'kirmizi' | null; durum: string; guven: string };
type V = { kapsam: string | string[]; hedefGirer: boolean; gostergeler: { kod: string; ad: string; deger: number; birim: string; birimAdi: string; uyari: boolean; esik?: number; kirilim?: { et: string; n: number }[]; soru?: string }[]; cilt1: C[] };
const RENK = { yesil: '#2e8540', sari: '#c79a00', kirmizi: '#c62828' };
const d = (v: number | null, b: string) => (v === null ? '—' : b === 'EUR' ? `${v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR` : b === '%' ? `%${v.toLocaleString('tr-TR')}` : `${v.toLocaleString('tr-TR')} ${b}`);
/** YG-758, YG-759: yönetim panosu; Cilt I §9 göstergeleri trafik ışığıyla, hedef ve eşik CEO/GMY girişiyle (§9.12). */
/** CEO 15.12.2026: göstergenin ayrıntısının izlendiği sayfa (Ayrıntıyı Gör). */
const AYRINTI: Record<string, string> = { acik: 'dosya', kritik: 'dosya', sure: 'dosya', garanti: 'dosya', beklemede: 'eskalasyon', onay: 'ana', butce: 'ticgosterge', tahsilat: 'tickapanis', firma: 'sicil' };

export function YonetimPanosu() {
  // EKS3-T4 (CEO 20.12.2026): pano yalnız CEO ve Genel Müdür Yardımcısı etkin rolünde (asıl, ikiz görev, vekâlet) açık başlar; diğer rollerde kapalıdır, bekleyen işi varsa açık başlar.
  const oturum = useContext(OturumBaglami);
  const acik = !oturum || oturum.roller.some((r) => r === 'CEO' || r === 'Genel Müdür Yardımcısı') || (bekleyenSayilari(oturum.kartlar, 'yonetim')['Yönetim Panosu'] ?? 0) > 0;
  const [v, setV] = useState<V | null>(null); const [h, setH] = useState<Record<string, string>>({}); const [hAcik, setHAcik] = useState<string | null>(null); /* PG-1 (CEO 24.12.2026): hedef ve eşik alanları yalnız Hedef Gir ile açılan satırda */ const [m, setM] = useState('');
  const yk = () => istek<V>('/yonetim-panosu').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const sayi = (x?: string) => (x ? sayiOku(x) : null);
  return <details open={acik}><summary><span className="oz-bas">Yönetim Panosu</span><span className="oz-ek">{Array.isArray(v.kapsam) ? v.kapsam.join(', ') : 'Tüm Birimler'}</span></summary><Talimat b="Yönetim Panosu" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 15.12.2026: göstergeler müdürlüğe göre gruplanmış kartlarda; uyarı veren gösterge kırmızı kenarlı ve üstte */}
    {(() => { const gruplar = [...new Set(v.gostergeler.map((x) => x.birimAdi))]; const uyarili = v.gostergeler.filter((x) => x.uyari).length;
      return <>{uyarili > 0 && <div className="hata yp-uyari" role="status">⚠ {uyarili} gösterge uyarı veriyor; kırmızı kartlardaki konuları ilgili müdürlükle takip ediniz.</div>}
        {gruplar.map((g) => <div key={g} className="yp-grup"><div className="alt-baslik">{g}</div>
          <div className="yp-kartlar">{v.gostergeler.filter((x) => x.birimAdi === g).sort((x, z) => Number(Boolean(z.uyari)) - Number(Boolean(x.uyari))).map((x) => <div key={x.kod} className={`kpi ${x.uyari ? 'kpi-kirmizi' : ''}`}>
            <div className="kpi-et">{x.ad}</div><div className="kpi-deger">{d(x.deger, x.birim === 'adet' ? 'adet' : x.birim)}</div>{x.uyari && <div className="kpi-alt"><em className="rozet kirmizi">Uyarı</em>{x.esik !== undefined && <span className="yp-esik">Eşik {x.esik}</span>}</div>}
            {/* CEO 15.12.2026: uyarıda neyin konuşulacağı — ilk 3 kalem ve soru */}
            {x.uyari && (x.kirilim?.length || x.soru) && <div className="yp-konu">{x.kirilim && x.kirilim.length > 0 && <><div className="yp-konu-et">En Çok Biriken</div><ol>{x.kirilim.map((k) => <li key={k.et}><span>{k.et}</span><b>{k.n.toLocaleString('tr-TR')}{x.birim === 'EUR' ? ' EUR' : ''}</b></li>)}</ol></>}{x.soru && <><div className="yp-konu-et">Konuşulacak Konu</div><p>{x.soru}</p></>}</div>}
            {AYRINTI[x.kod] && <div className="yp-ayrinti"><button type="button" className="btn2 kucuk" onClick={() => window.dispatchEvent(new CustomEvent('sayfa-git', { detail: AYRINTI[x.kod] }))}>Ayrıntıyı Gör</button></div>}</div>)}</div></div>)}</>; })()}
    <Bolum b="Performans Göstergeleri" />
    {v.cilt1.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tablo</th><th>Gösterge</th><th className="tutar">Değer</th><th className="tutar">Hedef</th><th className="sut-dar">Durum</th><th className="sut-dar">Güven</th><th>Birim</th>{v.hedefGirer && <th>İşlem</th>}</tr></thead>
    <tbody>{v.cilt1.map((x) => <tr key={x.kod}><td data-ad="Tablo" className="sut-dar"><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, marginRight: 6, background: x.renk ? RENK[x.renk] : '#b8c2cc' }} />{x.tablo}</td><td data-ad="Gösterge"><b>{x.ad}</b></td><td data-ad="Değer" className="tutar">{d(x.deger, x.birim)}</td><td data-ad="Hedef" className="tutar">{x.hedef !== null ? d(x.hedef, x.birim) : '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.renk ?? 'gri'}`}>{x.durum}</em></td><td data-ad="Güven" className="sut-dar">{x.guven !== 'Yeterli' && x.guven !== 'Veri yok' ? x.guven : '—'}</td><td data-ad="Birim">{x.birimAdi}</td>
      {v.hedefGirer && <td data-ad="İşlem">{hAcik !== x.kod ? <button type="button" className="btn2 kucuk birincil" onClick={() => setHAcik(x.kod)}>{x.hedef !== null ? 'Hedefi Değiştir' : 'Hedef Gir'}</button> : <div className="tam"><input aria-label={`${x.ad} hedef`} placeholder="Hedef" value={h[`h${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`h${x.kod}`]: e.target.value })} /><input aria-label={`${x.ad} uyarı eşiği`} placeholder="Uyarı" value={h[`u${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`u${x.kod}`]: e.target.value })} /><input aria-label={`${x.ad} kritik eşik`} placeholder="Kritik" value={h[`k${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`k${x.kod}`]: e.target.value })} /><input aria-label={`${x.ad} gerekçe`} placeholder="Gerekçe" value={h[`g${x.kod}`] ?? ''} onChange={(e) => setH({ ...h, [`g${x.kod}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" onClick={() => void istek('/gosterge/hedef', { kod: x.kod, hedef: sayi(h[`h${x.kod}`]), uyari: sayi(h[`u${x.kod}`]), kritik: sayi(h[`k${x.kod}`]), gerekce: h[`g${x.kod}`] }).then(() => { setM('Hedef kaydedildi.'); setHAcik(null); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button><button type="button" className="btn2 kucuk" onClick={() => setHAcik(null)}>Vazgeç</button></div>}</td>}</tr>)}</tbody></STablo></div>}
    <RaporAltbilgisi donem="Güncel" suzgec={Array.isArray(v.kapsam) ? v.kapsam.join(', ') : 'Tüm Birimler'} veri={v} /></details>;
}

/** YG-536: görev ve onay türüne göre süre, uyarı ve eskalasyon eşiği; tanımsız türde öncelik parametresi geçerlidir. */
export function GorevEsikleri() {
  type E = { tur: string; onay_sure_dk: number | null; uyari_once_dk: number | null; eskalasyon_saat: number | null; gerekce: string };
  const [v, setV] = useState<{ turler: string[]; esikler: E[] } | null>(null); const [m, setM] = useState('');
  const [f, setF] = useState({ tur: '', onay: '', uyari: '', esk: '', gerekce: '' });
  const yk = () => istek<NonNullable<typeof v>>('/gorev-esigi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const s = (x: string) => (x ? Number(x) : null);
  // CEO 15.12.2026: tür listeden seçilir; tanımlı eşikler tabloda; tanımlı tür seçilince mevcut değerler forma gelir.
  const sec = (tur: string) => { const x = v.esikler.find((e) => e.tur === tur); setF({ tur, onay: x?.onay_sure_dk != null ? String(x.onay_sure_dk) : '', uyari: x?.uyari_once_dk != null ? String(x.uyari_once_dk) : '', esk: x?.eskalasyon_saat != null ? String(x.eskalasyon_saat) : '', gerekce: '' }); };
  const tanimli = new Set(v.esikler.map((x) => x.tur));
  return <details><summary><span className="oz-bas">Görev Türü Eşikleri</span><span className="oz-ek">{v.esikler.length} tür tanımlı</span></summary><Talimat b="Görev Türü Eşikleri" />{m && <div className="not" role="status">{m}</div>}
    
    {v.esikler.length === 0 ? <Bos m="Tanımlı görev türü eşiği bulunmamaktadır." adim="Aşağıdan görev türünü seçip süreleri ve gerekçeyi girerek Kaydet deyiniz." />
      : <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Görev Türü</th><th className="tutar">Onay Süresi</th><th className="tutar">Uyarı</th><th className="tutar">Eskalasyon</th><th>Gerekçe</th><th className="sut-dar" /></tr></thead>
        <tbody>{v.esikler.map((x) => <tr key={x.tur}><td data-ad="Görev Türü"><b>{x.tur}</b></td><td data-ad="Onay Süresi" className="tutar">{x.onay_sure_dk != null ? `${x.onay_sure_dk} dk` : '—'}</td><td data-ad="Uyarı" className="tutar">{x.uyari_once_dk != null ? `${x.uyari_once_dk} dk önce` : '—'}</td><td data-ad="Eskalasyon" className="tutar">{x.eskalasyon_saat != null ? `${x.eskalasyon_saat} saat sonra` : '—'}</td><td data-ad="Gerekçe">{x.gerekce}</td>
          <td className="sut-dar"><button className="btn2 kucuk birincil cerceve" onClick={() => sec(x.tur)}>Değiştir</button></td></tr>)}</tbody></STablo></div>}
    <div className="form-kutu"><div className="fk-baslik">{f.tur && tanimli.has(f.tur) ? 'Eşiği Değiştir' : 'Yeni Eşik'}</div>
      <label htmlFor="ge-t">Görev Türü</label><select required id="ge-t" value={f.tur} onChange={(e) => sec(e.target.value)}><option value="">Seçiniz</option>{v.turler.map((x) => <option key={x} value={x}>{tanimli.has(x) ? `${x} (Eşiği Tanımlı)` : x}</option>)}</select>
      <div className="form-uc">
        <div><label htmlFor="ge-o">Onay Süresi (Dakika)</label><input id="ge-o" inputMode="numeric" value={f.onay} onChange={(e) => setF({ ...f, onay: e.target.value })} /></div>
        <div><label htmlFor="ge-u">Uyarı (Dolmadan, Dakika)</label><input id="ge-u" inputMode="numeric" value={f.uyari} onChange={(e) => setF({ ...f, uyari: e.target.value })} /></div>
        <div><label htmlFor="ge-e">Eskalasyon (Dolduktan, Saat)</label><input id="ge-e" inputMode="numeric" value={f.esk} onChange={(e) => setF({ ...f, esk: e.target.value })} /></div>
      </div>
      <label htmlFor="ge-g">Gerekçe</label><textarea required id="ge-g" className="metin-alani" rows={2} value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!f.tur.trim() || !f.gerekce.trim()} onClick={() => void istek('/gorev-esigi', { tur: f.tur, onaySureDk: s(f.onay), uyariOnceDk: s(f.uyari), eskalasyonSaat: s(f.esk), gerekce: f.gerekce }).then(() => { setM('Eşik kaydedildi.'); setF({ tur: '', onay: '', uyari: '', esk: '', gerekce: '' }); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button></div></div></details>;
}

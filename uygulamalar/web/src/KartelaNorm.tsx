import { useEffect, useState } from 'react';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Bos } from './Bos';
import { Talimat } from './BolumAciklama';
import { BolumeGit } from './DosyaBag';
import { STablo } from './SiraliTablo';

type K = { kod: string; islem: string; birim: string; iscilik_normu_saat: string | null; fire_orani: string | null };
/**
 * YG-860: işçilik normu ve fire oranı yalnız kartela verisindedir; belgelere yazılmaz.
 * CEO 15.12.2026: yürürlükteki sürüm değiştirilmez; giriş taslak sürümde yapılır. Taslak yoksa nasıl açılacağı yazılır; giriş kutuları yalnız düzenleme yetkilisine görünür.
 */
export function KartelaNorm() {
  const [q, setQ] = useState(''); const [v, setV] = useState<{ surum: string; taslak: boolean; duzenler: boolean; kalemler: K[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/kartela/norm?q=${encodeURIComponent(q)}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [q]);
  if (!v) return null;
  const sayi = (x: string | undefined) => (x ? sayiOku(x) : null);
  const giris = v.taslak && v.duzenler;
  return <details><summary><span className="oz-bas">Kartela İşçilik Normu ve Fire Oranı</span><span className="oz-ek">{v.surum} · {v.taslak ? 'Taslak' : 'Yürürlükte'}</span></summary><Talimat b="Kartela İşçilik Normu ve Fire Oranı" />{m && <div className="not" role="status">{m}</div>}
    {!v.taslak && <div className="uyari kn-bilgi"><b>{v.surum} yürürlükte; bu sürümde değer girilmez.</b> Norm ve fire yeni kartela taslağında girilir. {v.duzenler ? 'Kartela Maliyetleri bölümünde Taslak Sürüm Aç dediğinizde bu tabloda her kalemin yanında Saat, Fire ve Kaynak kutuları ile Kaydet düğmesi çıkar.' : 'Taslağı Ticari İşler Direktörü açar ve değerleri girer; siz bu tabloda izlersiniz.'}
      {v.duzenler && <div className="dugmeler"><BolumeGit bolum="Kartela Maliyetleri">Taslak Sürüm Açmaya Git</BolumeGit></div>}</div>}
    {v.taslak && !v.duzenler && <div className="not">Değerleri Ticari İşler Direktörü girer; siz bu tabloda izlersiniz.</div>}
    <label htmlFor="kn-q">Kalem Ara (Kod veya İşlem)</label><input id="kn-q" value={q} onChange={(e) => setQ(e.target.value)} />
    {v.kalemler.length === 0 ? <Bos m="Aramaya uyan kalem bulunmamaktadır." adim="Kalem kodunu veya işlem adını kısaltarak yeniden arayınız." />
      : <div className="tablo"><STablo className="kartli kn-tablo"><thead><tr><th className="sut-dar">Kod</th><th>İşlem</th><th className="sut-dar">Birim</th><th className="tutar">Norm (Saat)</th><th className="tutar">Fire</th>{giris && <th className="kn-giris-sut">Yeni Değer</th>}</tr></thead>
        <tbody>{v.kalemler.map((x) => <tr key={x.kod}><td data-ad="Kod" className="sut-dar"><b>{x.kod}</b></td><td data-ad="İşlem">{x.islem}</td><td data-ad="Birim" className="sut-dar">{x.birim}</td>
          <td data-ad="Norm (Saat)" className="tutar">{x.iscilik_normu_saat ?? <em className="rozet gri">Girilmedi</em>}</td><td data-ad="Fire" className="tutar">{x.fire_orani ? `%${x.fire_orani}` : <em className="rozet gri">Girilmedi</em>}</td>
          {giris && <td data-ad="Yeni Değer" className="kn-giris-sut"><div className="kn-giris">
            <input aria-label={`${x.kod} işçilik normu (saat)`} placeholder="Saat" inputMode="decimal" value={g[`n${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`n${x.kod}`]: e.target.value })} />
            <input aria-label={`${x.kod} fire oranı (%)`} placeholder="Fire %" inputMode="decimal" value={g[`f${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`f${x.kod}`]: e.target.value })} />
            <input aria-label={`${x.kod} kaynak`} placeholder="Kaynak" value={g[`k${x.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`k${x.kod}`]: e.target.value })} />
            <button className="btn2 kucuk btn-olumlu" disabled={!g[`k${x.kod}`]?.trim() || (!g[`n${x.kod}`] && !g[`f${x.kod}`])} onClick={() => void istek('/kartela/taslak/norm', { kod: x.kod, norm: sayi(g[`n${x.kod}`]), fire: sayi(g[`f${x.kod}`]), kaynak: g[`k${x.kod}`] }).then(() => { setM(`${x.kod} kaydedildi.`); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button>
          </div></td>}</tr>)}</tbody></STablo></div>}</details>;
}

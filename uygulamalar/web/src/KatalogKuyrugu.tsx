import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { dosyaEt } from './bicim';

export type KuyrukKalemi = { kimlik: string; dosya_ref: string; dosya_no: string; yat_adi?: string | null; aciklama: string; birim: string; durum: string; kartela_kodu: string | null; karar_gerekcesi: string | null; olusturma_zamani: string; oneri_islem: string | null };
/** YG-662: katalogda bulunmayan iş için açılan geçici kalemler katalog geliştirme kuyruğunda izlenir; Ticari İşler Direktörü gerekçeyle kataloğa almayabilir. */
export function KatalogKuyrugu() {
  const [l, setL] = useState<KuyrukKalemi[] | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState(''); const [tumu, setTumu] = useState(false);
  const yk = () => istek<KuyrukKalemi[]>(`/katalog-gelistirme${tumu ? '' : '?durum=Kuyrukta'}`).then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, [tumu]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l) return null;
  return <details><summary><span className="oz-bas">Katalog Geliştirme Kuyruğu</span><span className="oz-ek">{l.filter((x) => x.durum === 'Kuyrukta').length} kalem kart önerisi bekliyor</span></summary><Talimat b="Katalog Geliştirme Kuyruğu" />{m && <div className="not" role="status">{m}</div>}
    <label className="kutu"><input type="checkbox" checked={tumu} onChange={(e) => setTumu(e.target.checked)} /> Sonuçlananları da göster</label>
    {l.length === 0 && <div className="not">Kuyrukta kalem bulunmamaktadır.<div className="ilk-adim">İlk adım: Kapsamda katalogda olmayan kalem kaydedildiğinde burada görünür.</div></div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th>Açıklama</th><th className="sut-dar">Birim</th><th className="sut-dar">Durum</th><th>Öneri</th><th className="sut-dar">Kod</th><th>Gerekçe</th><th>İşlem</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Açıklama">{x.aciklama}</td><td data-ad="Birim" className="sut-dar">{x.birim}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Kuyrukta' ? 'sari' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Öneri">{x.oneri_islem || '—'}</td><td data-ad="Kod" className="sut-dar">{x.kartela_kodu || '—'}</td><td data-ad="Gerekçe">{x.karar_gerekcesi || '—'}</td><td data-ad="İşlem">
      {x.durum === 'Kuyrukta' && <><label htmlFor={`kk-${x.kimlik}`}>Kataloğa Almama Gerekçesi</label><input id={`kk-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!g[x.kimlik]?.trim()} onClick={() => void istek(`/katalog-gelistirme/${x.kimlik}/alinmadi`, { gerekce: g[x.kimlik] }).then(() => { setM('Kalem dosyaya özgü bırakıldı.'); return yk(); }).catch((e) => setM((e as Error).message))}>Kataloğa Alma</button></>}
    </td></tr>)}</tbody></STablo></div>}
  </details>;
}

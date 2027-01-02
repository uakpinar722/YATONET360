import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama, ay } from './Aciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { PdfBag } from './PdfBag';
import { istek } from './api';
import { BelgeSec } from './Kalite';

interface Madde { madde: string; kritik: boolean; sonuc: string | null; aciklama: string | null; kanit_tanimi: string | null; kanit_belge_ref: string | null }
interface Kayit { kimlik: string; kayitNo: string; kod: string; ad: string | null; statu: string; eksikler: string | null; hazirlayanBenim: boolean; maddeler: Madde[]; iptalGerekcesi?: string | null; iptalEdebilir?: boolean }

/** YG-685: kontrol listesi Evet / Hayır / Uygulanmaz; renkli durum tablosu PDF. */
export function KontrolListeleri({ dosya, kayitlar, yap, oneri }: { dosya: string; kayitlar: { kimlik: string; kayit_no: string; kontrol_listesi: string; statu: string }[]; yap: (f: () => Promise<any>, tamam?: string) => Promise<void>; /** Y-08 (K38): önerilen liste seçim kutusunda seçili gelir */ oneri?: string | null }) {
  const [kodlar, setKodlar] = useState<{ kod: string; ad: string | null }[]>([]); const [kod, setKod] = useState(oneri ?? '');
  const [acik, setAcik] = useState<Kayit | null>(null); const [ac, setAc] = useState<Record<string, string>>({}); const [kn, setKn] = useState<Record<string, string>>({}); const [eksik, setEksik] = useState(''); const [iptal, setIptal] = useState('');
  useEffect(() => { void istek<typeof kodlar>('/kontrol-listesi-kodlari').then(setKodlar).catch(() => setKodlar([])); }, []);
  const getir = (id: string) => void istek<Kayit>(`/kontrol-listesi/${id}`).then(setAcik).catch(() => setAcik(null));
  const yanit = (m: Madde, sonuc: string) => void yap(() => istek(`/kontrol-listesi/${acik!.kimlik}/madde`, { madde: m.madde, sonuc, aciklama: ac[m.madde] || undefined, kanit: kn[m.madde] || undefined })).then(() => getir(acik!.kimlik));
  const renk = (s: string | null) => (s === 'Evet' ? 'rozet' : s === 'Hayır' ? 'rozet kirmizi' : 'rozet gri');
  return <div className="tam">
    {kayitlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kayıt No</th><th className="sut-dar">Statü</th><th className="sut-dar" /></tr></thead>
    <tbody>{kayitlar.map((x) => <tr key={x.kimlik}><td data-ad="Kayıt No"><b>{x.kayit_no}</b> {/^[A-Z]{2}-[A-Z]{3}-\d{3}$/.test(x.kontrol_listesi) && <PdfBag kod={x.kontrol_listesi} id={x.kimlik} />}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em>{onaydaMi(x.statu) && <OnayBekleyen kimlik={x.kimlik} />}</td><td className="sut-dar"><div className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => getir(x.kimlik)}>Aç</button><a className="btn2 kucuk" href={`/api/kontrol-listesi/${x.kimlik}/pdf`} target="_blank" rel="noreferrer">Durum Tablosu</a></div></td></tr>)}</tbody></STablo></div>}
    <label htmlFor={`kl-k-${dosya}`}>Kontrol Listesi</label><select required id={`kl-k-${dosya}`} value={kod} onChange={(e) => setKod(e.target.value)}><option value="">Seçiniz</option>{kodlar.map((x) => <option key={x.kod} value={x.kod}>{x.kod}{x.ad ? ` · ${x.ad}` : ''}</option>)}</select>
    <button className="btn2 kucuk" disabled={!kod} onClick={() => void yap(() => istek<{ kimlik: string }>(`/dosya/${dosya}/kontrol-listesi`, { kod }).then((r) => getir(r.kimlik)), 'Kontrol listesi açıldı.')}>Kontrol Listesi Aç</button>
    {acik && <div className="tam"><b>{acik.kayitNo}{acik.ad ? ` · ${acik.ad}` : ''} · {acik.statu}</b>
      {acik.maddeler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Madde</th><th>Kanıt</th><th className="sut-dar">Sonuç</th><th>Açıklama</th>{acik.statu === 'Taslak' && <th>Yanıt</th>}</tr></thead>
      <tbody>{acik.maddeler.map((m) => <tr key={m.madde}><td data-ad="Madde"><b>{m.madde.replace(/^[A-Z]{2}-[A-Z]{3}-\d{3} \/ /, '')}</b>{m.kritik ? ' (kritik)' : ''}</td><td data-ad="Kanıt">{m.kanit_tanimi || '—'}</td><td data-ad="Sonuç" className="sut-dar"><span className={renk(m.sonuc)}>{m.sonuc ?? 'Yanıtsız'}</span></td><td data-ad="Açıklama">{m.aciklama || '—'}</td>
        {acik.statu === 'Taslak' && <td data-ad="Yanıt"><div className="tam">
          <label htmlFor={`kl-a-${m.madde}`}>Açıklama</label><input id={`kl-a-${m.madde}`} value={ac[m.madde] ?? ''} onChange={(e) => setAc({ ...ac, [m.madde]: e.target.value })} />
          {m.kanit_tanimi && <BelgeSec ad="Kanıt Belgesi" bagTuru="Dosya" bagKimligi={dosya} deger={kn[m.madde] ?? ''} sec={(x) => setKn({ ...kn, [m.madde]: x })} />}
          <div className="dugmeler">{['Evet', 'Hayır', 'Uygulanmaz'].map((s) => <button key={s} className={m.sonuc === s ? 'btn kucuk' : 'btn2 kucuk'} onClick={() => yanit(m, s)}>{s}</button>)}</div></div></td>}
      </tr>)}</tbody></STablo></div>}
      {acik.statu === 'Taslak' && !acik.hazirlayanBenim && <><label htmlFor="kl-e">Eksikler</label><input id="kl-e" value={eksik} onChange={(e) => setEksik(e.target.value)} />
        <button className="btn2 evet" onClick={() => void yap(() => istek(`/kontrol-listesi/${acik.kimlik}/tamamla`, { eksikler: eksik || undefined }), 'Kontrol listesi onaylandı.').then(() => getir(acik.kimlik))}>Kontrol Listesini Onayla</button></>}
      {acik.statu === 'İptal' && acik.iptalGerekcesi && <Aciklama>{`İptal Gerekçesi: ${ay(acik.iptalGerekcesi)}`}</Aciklama>}
      {/* S7: yanlış açılan taslak liste gerekçeyle iptal edilir; kayıt silinmez, Teslim kapısını kilitlemez */}
      {acik.iptalEdebilir && <div className="tam"><Aciklama>Liste yanlış açıldıysa gerekçe yazarak iptal ediniz. Kayıt silinmez; iptal edilen liste teslimi bekletmez.</Aciklama>
        <label htmlFor="kl-ig">İptal Gerekçesi</label><input id="kl-ig" maxLength={1000} value={iptal} onChange={(e) => setIptal(e.target.value)} />
        <button className="btn2 hayir" disabled={!iptal.trim()} onClick={() => void yap(() => istek(`/kontrol-listesi/${acik.kimlik}/iptal`, { gerekce: iptal.trim() }), 'Kontrol listesi iptal edildi.').then(() => { setIptal(''); getir(acik.kimlik); })}>Listeyi İptal Et</button></div>}
    </div>}
  </div>;
}

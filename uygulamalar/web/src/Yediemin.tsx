import { OnayaGonder } from './Dugme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { tarih } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

/** YG-104: yediemin talebi; LGM veya Çözüm Ortağı yalnız Hukuk, Risk ve Uyum Direktörü onayıyla yediemin olur. */
export function Yediemin({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; yediemin: string; ticari_unvan: string | null; dayanak: string; durum: string; olusturma_zamani: string }[] | null>(null); const [firmalar, setFirmalar] = useState<{ kimlik: string; ticari_unvan: string }[]>([]);
  const [f, setF] = useState({ yediemin: 'LGM', kurulus: '', dayanak: '' }); const [m, setM] = useState('');
  const [mi, setMi] = useState<{ kimlik: string; makam: string; islem: string; islem_tarihi: string; aciklama: string | null; kaydeden: string }[]>([]); const [mf, setMf] = useState({ makam: '', islem: '', tarih: '', aciklama: '' });
  const yk = () => istek<{ talepler: NonNullable<typeof l>; firmalar: typeof firmalar; makamIslemleri: typeof mi }>(`/dosya/${id}/yediemin`).then((r) => { setL(r.talepler); setFirmalar(r.firmalar); setMi(r.makamIslemleri ?? []); }).catch(() => setL(null));
  useEffect(() => { void yk(); }, [id]);
  if (!l) return null;
  return <details><summary>Yediemin ({l.length})</summary><Talimat b="Yediemin" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Yediemin</th><th>Firma</th><th className="sut-dar">Durum</th><th className="sut-dar">Tarih</th><th>Dayanak</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Yediemin"><b>{x.yediemin}</b></td><td data-ad="Firma">{x.ticari_unvan || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Tarih" className="sut-dar">{tarih(x.olusturma_zamani)}</td><td data-ad="Dayanak">{x.dayanak}</td></tr>)}</tbody></STablo></div>}
    <div className="ozet">
      <label htmlFor="ye-y">Yediemin Olacak Taraf</label><select id="ye-y" value={f.yediemin} onChange={(e) => setF({ ...f, yediemin: e.target.value })}><option>LGM</option><option>Çözüm Ortağı</option></select>
      {f.yediemin === 'Çözüm Ortağı' && <><label htmlFor="ye-k">Yediemin Çözüm Ortağı</label><select id="ye-k" value={f.kurulus} onChange={(e) => setF({ ...f, kurulus: e.target.value })}><option value="">Seçiniz</option>{firmalar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ticari_unvan}</option>)}</select></>}
      <label htmlFor="ye-d">Yediemin Dayanağı (Mahkeme veya İcra Kararı)</label><input id="ye-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} />
      <OnayaGonder rol="Hukuk, Risk ve Uyum Direktörü" className="btn2 kucuk" disabled={!f.dayanak.trim() || (f.yediemin === 'Çözüm Ortağı' && !f.kurulus)} onClick={() => void istek(`/dosya/${id}/yediemin`, { ...f, kurulus: f.kurulus || undefined }).then(() => { setM('Talep Hukuk, Risk ve Uyum Direktörü onayına gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder>
    </div>
    {/* YG-1446, YG-1505: yetkili makam işlemi; açık iş emrinin firmasına BLD-83 gider, Hukuk, Risk ve Uyum Direktörü değerlendirir. */}
    <Bolum b="Yetkili Makam İşlemleri" ad={`Yetkili Makam İşlemleri (${mi.length})`} />
    {mi.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">İşlem Tarihi</th><th>Makam</th><th>İşlem</th><th>Açıklama</th><th>Kaydeden</th></tr></thead>
    <tbody>{mi.map((x) => <tr key={x.kimlik}><td data-ad="İşlem Tarihi" className="sut-dar">{x.islem_tarihi.split('-').reverse().join('.')}</td><td data-ad="Makam"><b>{x.makam}</b></td><td data-ad="İşlem">{x.islem}</td><td data-ad="Açıklama">{x.aciklama || '—'}</td><td data-ad="Kaydeden">{x.kaydeden}</td></tr>)}</tbody></STablo></div>}
    <div className="ozet">
      <div className="yan"><label htmlFor="ym-m">Makam</label><input id="ym-m" value={mf.makam} onChange={(e) => setMf({ ...mf, makam: e.target.value })} />
      <label htmlFor="ym-i">İşlem</label><input id="ym-i" value={mf.islem} onChange={(e) => setMf({ ...mf, islem: e.target.value })} />
      <label htmlFor="ym-t">İşlem Tarihi</label><input id="ym-t" type="date" value={mf.tarih} onChange={(e) => setMf({ ...mf, tarih: e.target.value })} /></div>
      <label htmlFor="ym-a">Açıklama</label><input id="ym-a" value={mf.aciklama} onChange={(e) => setMf({ ...mf, aciklama: e.target.value })} />
      <button className="btn2 kucuk" disabled={!mf.makam.trim() || !mf.islem.trim() || !mf.tarih} onClick={() => void istek<{ bildirilenFirma: number }>(`/dosya/${id}/yetkili-makam-islemi`, { ...mf, aciklama: mf.aciklama || undefined }).then((r) => { setM(`Yetkili makam işlemi kaydedildi; ${r.bildirilenFirma ? `${r.bildirilenFirma} iş emrinin firmasına bildirildi, ` : ''}Hukuk, Risk ve Uyum Direktörüne değerlendirme görevi açıldı.`); setMf({ makam: '', islem: '', tarih: '', aciklama: '' }); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button>
    </div>
  </details>;
}

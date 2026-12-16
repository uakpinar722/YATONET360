import { useEffect, useState } from 'react';
import { OnayaGonder } from './Dugme';
import { isoZaman, tarihSaat } from './bicim';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { durumRenk } from './SiraliTablo';

type Serit = { kimlik: string; tur: string; metin_tr: string; metin_en: string | null; baslangic: string; bitis: string | null; durum: string; iade_gerekcesi: string | null; talep_eden: string };
const zaman = (z: string) => tarihSaat(z);

/** YG-1542: web sitesi duyuru şeridi; Direktör talep eder, Genel Müdür Yardımcısı onaylar, Bilgi Teknolojileri ve Firma Yönetimi yayımlar ve kaldırır. */
export function DuyuruSeritleri() {
  const [v, setV] = useState<{ talep: boolean; onay: boolean; yayin: boolean; turler: string[]; seritler: Serit[] } | null>(null);
  const [f, setF] = useState({ tur: 'Bayram', metinTr: '', metinEn: '', baslangic: '', bitis: '' }); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/duyuru-seritleri').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Web Sitesi Duyuru Şeridi</span><span className="oz-ek">Bekleyen {v.seritler.filter((x) => ['Onay Bekliyor', 'Onaylandı'].includes(x.durum)).length}</span></summary><Talimat b="Web Sitesi Duyuru Şeridi" />{m && <div className="not" role="status">{m}</div>}
    {v.seritler.length === 0 ? <div className="not">Şerit kaydı bulunmamaktadır.<div className="ilk-adim">İlk adım: Bayram veya planlı bakım duyurusu için şerit metnini talep ediniz.</div></div> : v.seritler.map((x) => <div key={x.kimlik} className="srt-kart">{/* CEO 16.12.2026: şerit kartı estetik ve anlaşılır */}
      <div className="srt-ust"><span className="srt-rozetler"><em className="rozet lac">{x.tur}</em><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></span>
        <span className="srt-aralik"><b>{zaman(x.baslangic)}</b>{x.bitis ? <> – <b>{zaman(x.bitis)}</b></> : <span className="not"> · bitiş yok</span>}</span></div>
      <div className="srt-metin"><span className="srt-dil">TR</span><span>{x.metin_tr}</span></div>
      {x.metin_en && <div className="srt-metin"><span className="srt-dil">EN</span><span>{x.metin_en}</span></div>}
      {x.iade_gerekcesi && <div className="uyari">İade Gerekçesi: {x.iade_gerekcesi}</div>}
      <div className="srt-alt"><span className="not">Talep Eden: <b>{x.talep_eden}</b></span>
      {v.onay && x.durum === 'Onay Bekliyor' && <div className="srt-karar"><button type="button" className="btn2 kucuk evet" onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/karar`, { onay: true }), 'Şerit onaylandı; yayım görevi açıldı.')}>Onayla</button>
        <label htmlFor={`dsr-g-${x.kimlik}`} className="gizli">İade Gerekçesi</label><input required id={`dsr-g-${x.kimlik}`} placeholder="İade gerekçesi" value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
        <button type="button" className="btn2 kucuk ertele" disabled={!g[x.kimlik]?.trim()} onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/karar`, { onay: false, gerekce: g[x.kimlik] }), 'Talep iade edildi.')}>Gerekçeyle İade Et</button></div>}
      {v.yayin && ['Onaylandı', 'Yayında'].includes(x.durum) && <div className="dugmeler">
        {x.durum === 'Onaylandı' && <button type="button" className="btn2 kucuk evet" onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/yayin`, { islem: 'Yayımlandı' }), 'Yayın kaydedildi.')}>Yayımlandı Olarak İşaretle</button>}
        <button type="button" className="btn2 kucuk hayir" onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/yayin`, { islem: 'Kaldırıldı' }), 'Kaldırma kaydedildi.')}>Kaldırıldı Olarak İşaretle</button></div>}
      </div>
    </div>)}
    {v.talep && <><Bolum b="Şerit Talebi" />
      {/* CEO 14.12.2026: tür ve tarihler yan yana; metinler çok satırlı */}
      <div className="yan"><label htmlFor="dsr-t">Tür</label><select id="dsr-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{v.turler.map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="dsr-b">Başlangıç</label><input id="dsr-b" type="datetime-local" value={f.baslangic} onChange={(e) => setF({ ...f, baslangic: e.target.value })} />
      <label htmlFor="dsr-s">Bitiş</label><input id="dsr-s" type="datetime-local" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div>
      <label htmlFor="dsr-m">Türkçe Metin</label><textarea className="metin-alani" id="dsr-m" maxLength={400} value={f.metinTr} onChange={(e) => setF({ ...f, metinTr: e.target.value })} />
      <label htmlFor="dsr-e">İngilizce Metin (Onaylı Çeviri)</label><textarea className="metin-alani" id="dsr-e" maxLength={400} value={f.metinEn} onChange={(e) => setF({ ...f, metinEn: e.target.value })} />
      <OnayaGonder rol="Genel Müdür Yardımcısı" type="button" className="btn2 kucuk" disabled={f.metinTr.trim().length < 5 || !f.baslangic} onClick={() => is(istek('/duyuru-seridi', { ...f, baslangic: isoZaman(f.baslangic), bitis: f.bitis ? new Date(f.bitis).toISOString() : undefined }), 'Talep Genel Müdür Yardımcısı onayına gönderildi.')}>Onaya Gönder</OnayaGonder></>}
  </details>;
}

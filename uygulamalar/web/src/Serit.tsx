import { useEffect, useState } from 'react';
import { OnayaGonder } from './Dugme';
import { isoZaman, tarihSaat } from './bicim';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { durumRenk } from './SiraliTablo';
import { EksikSatiri } from './Eksik';
import { BekleyenMakam, onaydaMi, useBekleyenMakam } from './BekleyenMakam';

type Serit = { kimlik: string; tur: string; tur_diger?: string | null; metin_tr: string; metin_en: string | null; baslangic: string; bitis: string | null; durum: string; iade_gerekcesi: string | null; talep_eden: string };
const zaman = (z: string) => tarihSaat(z);
/** SRT-D: Diğer türde yazılan ad görünür ad olur. */
const turAdi = (x: { tur: string; tur_diger?: string | null }) => (x.tur === 'Diğer' && x.tur_diger ? `Diğer: ${x.tur_diger}` : x.tur);

/** YG-1542: web sitesi duyuru şeridi; Direktör talep eder, Genel Müdür Yardımcısı onaylar, Ticari İşler Direktörlüğü yayımlar ve kaldırır. */
/** SRT-2 (CEO 24.12.2026): şerit türü ve durumu renkli; bitişsiz şerit Süresiz; iade gerekçesi yalnız İade Et ile açılır. */
const TUR_RENK: Record<string, string> = { 'Olağanüstü Olay': 'kirmizi', 'Resmî Tatil': 'mavi', Bayram: 'yesil', 'Planlı Bakım': 'sari' };
const DURUM_RENK: Record<string, string> = { 'Onay Bekliyor': 'sari', Onaylandı: 'yesil', Yayında: 'lac', Kaldırıldı: 'gri', 'İade Edildi': 'kirmizi' };
export function DuyuruSeritleri() {
  const [v, setV] = useState<{ talep: boolean; onay: boolean; yayin: boolean; turler: string[]; seritler: Serit[] } | null>(null);
  const [f, setF] = useState({ tur: 'Bayram', turDiger: '', metinTr: '', metinEn: '', baslangic: '', bitis: '' }); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState(''); const [iade, setIade] = useState<string | null>(null);
  const yk = () => void istek<NonNullable<typeof v>>('/duyuru-seritleri').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  const bm = useBekleyenMakam((v?.seritler ?? []).filter((x) => onaydaMi(x.durum)).map((x) => x.kimlik)); // ONB-1
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Web Sitesi Duyuru Şeridi</span><span className="oz-ek">Bekleyen {v.seritler.filter((x) => ['Onay Bekliyor', 'Onaylandı'].includes(x.durum)).length}</span></summary><Talimat b="Web Sitesi Duyuru Şeridi" />{m && <div className="not" role="status">{m}</div>}
    {v.seritler.length === 0 ? <div className="not">Şerit kaydı bulunmamaktadır.<div className="ilk-adim">İlk adım: Bayram veya planlı bakım duyurusu için şerit metnini talep ediniz.</div></div> : v.seritler.map((x) => <div key={x.kimlik} className={`srt-kart ${TUR_RENK[x.tur] ?? 'lac'}`}>{/* CEO 16.12.2026: şerit kartı estetik ve anlaşılır */}
      <div className="srt-ust"><span className="srt-rozetler"><em className={`rozet ${TUR_RENK[x.tur] ?? 'lac'}`}>{turAdi(x)}</em><em className={`rozet ${DURUM_RENK[x.durum] ?? durumRenk(x.durum)}`}>{x.durum}</em></span>
        <span className="srt-aralik"><b>{zaman(x.baslangic)}</b><span className="srt-ok" aria-hidden="true">→</span>{x.bitis ? <b>{zaman(x.bitis)}</b> : <span className="srt-suresiz">Süresiz</span>}</span></div>
      <div className="srt-metin"><span className="srt-dil">TR</span><span>{x.metin_tr}</span></div>
      {x.metin_en && <div className="srt-metin"><span className="srt-dil">EN</span><span>{x.metin_en}</span></div>}
      {x.iade_gerekcesi && <div className="uyari">İade Gerekçesi: {x.iade_gerekcesi}</div>}
      <div className="srt-alt"><span className="not">Talep Eden: <b>{x.talep_eden}</b></span>{onaydaMi(x.durum) && <BekleyenMakam m={bm[x.kimlik]} />}
      {v.onay && x.durum === 'Onay Bekliyor' && <div className="srt-karar"><button type="button" className="btn2 kucuk evet" onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/karar`, { onay: true }), 'Şerit onaylandı; yayım görevi açıldı.')}>Onayla</button>
        {iade !== x.kimlik ? <button type="button" className="btn2 kucuk ertele" onClick={() => setIade(x.kimlik)}>İade Et</button> : <><label htmlFor={`dsr-g-${x.kimlik}`} className="gizli">İade Gerekçesi</label><input required id={`dsr-g-${x.kimlik}`} placeholder="İade gerekçesi" value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
        <button type="button" className="btn2 kucuk ertele" disabled={!g[x.kimlik]?.trim()} onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/karar`, { onay: false, gerekce: g[x.kimlik] }), 'Talep iade edildi.')}>Gerekçeyle İade Et</button><button type="button" className="btn2 kucuk" onClick={() => setIade(null)}>Vazgeç</button></>}</div>}
      {v.yayin && ['Onaylandı', 'Yayında'].includes(x.durum) && <div className="dugmeler">
        {x.durum === 'Onaylandı' && <button type="button" className="btn2 kucuk evet" onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/yayin`, { islem: 'Yayımlandı' }), 'Yayın kaydedildi.')}>Yayımlandı Olarak İşaretle</button>}
        <button type="button" className="btn2 kucuk hayir cerceve" onClick={() => is(istek(`/duyuru-seridi/${x.kimlik}/yayin`, { islem: 'Kaldırıldı' }), 'Kaldırma kaydedildi.')}>Kaldırıldı Olarak İşaretle</button></div>}
      </div>
    </div>)}
    {v.talep && <><Bolum b="Şerit Talebi" />
      {/* CEO 14.12.2026: tür ve tarihler yan yana; metinler çok satırlı */}
      <div className="yan"><label htmlFor="dsr-t">Tür</label><select id="dsr-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{v.turler.map((x) => <option key={x}>{x}</option>)}</select>
      {f.tur === 'Diğer' && <><label htmlFor="dsr-d">Diğer Tür</label><input id="dsr-d" maxLength={60} placeholder="Türün adını yazınız" value={f.turDiger} onChange={(e) => setF({ ...f, turDiger: e.target.value })} /></>}
      <label htmlFor="dsr-b">Başlangıç</label><input id="dsr-b" type="datetime-local" value={f.baslangic} onChange={(e) => setF({ ...f, baslangic: e.target.value })} />
      <label htmlFor="dsr-s">Bitiş</label><input id="dsr-s" type="datetime-local" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div>
      <label htmlFor="dsr-m">Türkçe Metin</label><textarea className="metin-alani" id="dsr-m" maxLength={400} value={f.metinTr} onChange={(e) => setF({ ...f, metinTr: e.target.value })} />
      <label htmlFor="dsr-e">İngilizce Metin (Onaylı Çeviri)</label><textarea className="metin-alani" id="dsr-e" maxLength={400} value={f.metinEn} onChange={(e) => setF({ ...f, metinEn: e.target.value })} />
      <EksikSatiri eylem="Onaya gönderilemez" eksik={[f.tur === 'Diğer' && f.turDiger.trim().length < 3 && 'Diğer Tür (en az 3 karakter)', f.metinTr.trim().length < 5 && 'Türkçe Metin (en az 5 karakter)', !f.baslangic && 'Başlangıç'].filter((x): x is string => Boolean(x))} />
      <OnayaGonder rol="Genel Müdür Yardımcısı" type="button" className="btn2 kucuk" disabled={f.metinTr.trim().length < 5 || !f.baslangic || (f.tur === 'Diğer' && f.turDiger.trim().length < 3)} onClick={() => is(istek('/duyuru-seridi', { ...f, turDiger: f.tur === 'Diğer' ? f.turDiger : undefined, baslangic: isoZaman(f.baslangic), bitis: f.bitis ? new Date(f.bitis).toISOString() : undefined }), 'Talep Genel Müdür Yardımcısı onayına gönderildi.')}>Onaya Gönder</OnayaGonder></>}
  </details>;
}

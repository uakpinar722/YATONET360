import { useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { eur, sayiOku } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { Oncelik } from './Dosya';

interface Durum { durum: string; anlam: string; izinliGecisler: string[]; zorunluAciklama: boolean; sureDurur: boolean; bildirim: string | null; yetkiliRol: string | null }
interface Kural { kayitTuru: string; durumlar: Durum[]; beklemede: { neden: string; sayac: string; kosul: string; sayaciDurduran: string }[]; limitler: { makam: string; limitEur: number | null }[]; eskalasyon: { oncelik: string; onaySuresiDk: number; adimlar: { adim: string; dakika: number }[] }[] }
interface TurKurali { tur: string; oncelik: string; kaynak: string; esikGerekcesi: string | null; onay: { hedefSureDk: number | null; adimlar: { adim: string; dakika: number; alici: string }[] }; gorev: { eskalasyonSaat: number }; duraklama: { olaganustu: string }; iade: string; vekalet: string }
interface Denetim { izinli: boolean; hatalar: string[]; uyarilar: string[]; sureDurur: boolean; limit: { yeterli: boolean; makam: string } | null; cevrim?: { tutar: number; paraBirimi: string; eur: number; kurTarihi: string } | null }

const sure = (dk: number) => (dk >= 60 && dk % 60 === 0 ? `${dk / 60} saat` : dk >= 60 ? `${Math.floor(dk / 60)} saat ${dk % 60} dakika` : `${dk} dakika`);

/** YG-1366: iş kuralları katmanının görünümü; durum geçişleri, Beklemede, onay limitleri ve eskalasyon tek yerden okunur, geçiş kaydetmeden denetlenir. */
export function IsKurallari() {
  const [tur, setTur] = useState('dosya'); const [v, setV] = useState<Kural | null>(null); const [h, setH] = useState('');
  const [g, setG] = useState({ eski: '', yeni: '', aciklama: '', tutar: '', pb: 'EUR' }); const [d, setD] = useState<Denetim | null>(null);
  const getir = () => { setD(null); istek<Kural>(`/is-kurali/${encodeURIComponent(tur.trim())}`).then((x) => { setV(x); setH(''); }).catch((e: Error) => { setV(null); setH(e.message); }); };
  const denetle = () => void istek<Denetim>('/is-kurali/denetle', { kayitTuru: v!.kayitTuru, eski: g.eski, yeni: g.yeni, aciklama: g.aciklama, tutar: g.tutar ? sayiOku(g.tutar) : undefined, paraBirimi: g.pb }).then(setD).catch((e: Error) => setH(e.message));
  const [it, setIt] = useState({ tur: '', oncelik: 'Normal' }); const [tk, setTk] = useState<TurKurali | null>(null);
  const turGetir = () => void istek<TurKurali>(`/is-kurali/is-turu/${encodeURIComponent(it.tur.trim())}?oncelik=${encodeURIComponent(it.oncelik)}`).then((x) => { setTk(x); setH(''); }).catch((e: Error) => setH(e.message));
  return <details><summary>İş Kuralları</summary><Talimat b="İş Kuralları" />
    <div className="soru"><span><label htmlFor="ik-tur">Kayıt Türü</label><input id="ik-tur" value={tur} onChange={(e) => setTur(e.target.value)} /></span><button className="btn2 kucuk" disabled={!tur.trim()} onClick={getir}>Kuralları Göster</button></div>
    {h && <div className="hata" role="alert">{h}</div>}
    {/* YG-537: iş türünün hedef süre, uyarı, eskalasyon, duraklama, iade ve vekâlet kuralı */}
    <div className="soru"><span><label htmlFor="ik-it">İş Türü</label><input id="ik-it" placeholder="Fiyat Teklifi Onayı" value={it.tur} onChange={(e) => setIt({ ...it, tur: e.target.value })} /></span>
      <span><label htmlFor="ik-on">Öncelik</label><select id="ik-on" value={it.oncelik} onChange={(e) => setIt({ ...it, oncelik: e.target.value })}>{['Kritik', 'Yüksek', 'Normal', 'Planlı'].map((x) => <option key={x}>{x}</option>)}</select></span>
      <button className="btn2 kucuk birincil" disabled={!it.tur.trim()} onClick={turGetir}>İş Türü Kuralı</button></div>
    {tk && <div className="ozet"><Bolum b="İş Türü Kuralı" ad={<>{tk.tur} · <Oncelik o={tk.oncelik} /> · {tk.kaynak}</>} />
      {tk.onay.hedefSureDk !== null && <div>Onay süresi {sure(tk.onay.hedefSureDk)}: {tk.onay.adimlar.map((a) => `${a.adim} ${sure(a.dakika)} (${a.alici})`).join(' → ')}</div>}
      <div>Görevde süre dolunca sorumluya, {tk.gorev.eskalasyonSaat} saat sonra karar merciine bildirim.</div>
      <div>{tk.duraklama.olaganustu} Beklemede işareti nedenleri "dosya" kayıt türünün kurallarında listelenir.</div><div>{tk.iade}</div><div>{tk.vekalet}</div>
      {tk.esikGerekcesi && <Aciklama>{`Eşik gerekçesi: ${ay(tk.esikGerekcesi)}`}</Aciklama>}</div>}
    {v && <>
      <Bolum b="Durum Geçişleri" ad={`Durum Geçişleri · ${v.kayitTuru}`} />
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Durum</th><th>İzinli Geçişler</th><th>Açıklama</th><th>Süre</th><th>Yetkili Rol</th></tr></thead>
        <tbody>{v.durumlar.map((x) => <tr key={x.durum}><td data-ad="Durum">{x.durum}</td><td data-ad="İzinli Geçişler">{x.izinliGecisler.join(', ') || '---'}</td><td data-ad="Açıklama">{x.zorunluAciklama ? 'Zorunlu' : 'İsteğe Bağlı'}</td><td data-ad="Süre">{x.sureDurur ? 'Durur' : 'İşler'}</td><td data-ad="Yetkili Rol">{x.yetkiliRol ?? '---'}</td></tr>)}</tbody></STablo></div>
      <Bolum b="Geçişi Denetle" />
      <div className="soru">
        <span><label htmlFor="ik-eski">Mevcut Durum</label><select id="ik-eski" value={g.eski} onChange={(e) => setG({ ...g, eski: e.target.value })}><option value="">Seçiniz</option>{v.durumlar.map((x) => <option key={x.durum}>{x.durum}</option>)}</select></span>
        <span><label htmlFor="ik-yeni">Yeni Durum</label><select id="ik-yeni" value={g.yeni} onChange={(e) => setG({ ...g, yeni: e.target.value })}><option value="">Seçiniz</option>{v.durumlar.map((x) => <option key={x.durum}>{x.durum}</option>)}</select></span>
        <span><label htmlFor="ik-ack">Açıklama</label><input id="ik-ack" value={g.aciklama} onChange={(e) => setG({ ...g, aciklama: e.target.value })} /></span>
        <span><label htmlFor="ik-tutar">Tutar (KDV Hariç)</label><input id="ik-tutar" inputMode="decimal" placeholder="1.234,56" value={g.tutar} onChange={(e) => setG({ ...g, tutar: e.target.value })} /></span>
        <span><label htmlFor="ik-pb">Para Birimi</label><select id="ik-pb" value={g.pb} onChange={(e) => setG({ ...g, pb: e.target.value })}>{['EUR', 'TL', 'USD', 'GBP'].map((x) => <option key={x}>{x}</option>)}</select></span>
        <button className="btn2 kucuk birincil" disabled={!g.eski || !g.yeni} onClick={denetle}>Denetle</button>
      </div>
      {d && <div className={d.izinli ? 'not' : 'hata'} role="status">{d.izinli ? 'Geçiş izinlidir.' : d.hatalar.join(' ')}{d.uyarilar.length > 0 && ` ${d.uyarilar.join(' ')}`}{d.sureDurur && ' Bu durumda süre sayacı durur.'}{d.cevrim && ` ${d.cevrim.tutar.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${d.cevrim.paraBirimi} = ${d.cevrim.eur.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} EUR (TCMB satış, ${new Date(`${d.cevrim.kurTarihi}T00:00:00`).toLocaleDateString('tr-TR')}).`}{d.limit && ` Onay: ${d.limit.yeterli ? 'tutar limitinizdedir' : `tutar limitinizi aşar; onay makamı ${d.limit.makam}`}.`}</div>}
      {v.beklemede.length > 0 && <><Bolum b="Beklemede İşareti" /><div className="tablo"><STablo className="kartli"><thead><tr><th>Neden</th><th className="sut-dar">Sayaç</th></tr></thead>
        <tbody>{v.beklemede.map((x) => <tr key={x.neden}><td data-ad="Neden"><b>{x.neden}</b></td><td data-ad="Sayaç" className="sut-dar"><em className="rozet lac">{x.sayac}</em></td></tr>)}</tbody></STablo></div><Aciklama>{`${ay(v.beklemede[0]!.kosul)}. Sayacı durduran işareti ${ay(v.beklemede[0]!.sayaciDurduran)} koyar.`}</Aciklama></>}
      <Bolum b="Onay Limitleri" />{v.limitler.map((x) => <div key={x.makam}>{x.makam}: {x.limitEur === null ? 'Limitsiz' : eur(x.limitEur)}</div>)}
      <Bolum b="Onay Süresi ve Üst Kademeye Geçiş" />{v.eskalasyon.map((x) => <div key={x.oncelik}><Oncelik o={x.oncelik} />: {sure(x.onaySuresiDk)} · {x.adimlar.map((a) => `${a.adim} ${sure(a.dakika)}`).join(' → ')}</div>)}
    </>}
  </details>;
}

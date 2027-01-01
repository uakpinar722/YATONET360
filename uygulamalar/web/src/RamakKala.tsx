import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { tarihSaat } from './bicim';
import { DosyaNo } from './DosyaNo';

type Bildirim = { kimlik: string; faaliyet: string; aciklama: string; zaman: string; bildiren: string; dosya_no: string | null; yat_adi?: string | null; onlem: string | null; sorumlu: string | null; onlem_hedef_tarihi: string | null; onlem_atama_zamani: string | null; son: string };
const zaman = (z: string) => tarihSaat(z);

/**
 * Cilt I Tablo 9.7: ramak kala bildirimi (cezalandırıcı değildir); her LGM personeli bildirir.
 * GMYB-T13 (CEO 21.12.2026): form Bugün sayfasında değil, Nöbet ve Acil sayfasındadır; üst çubuktaki Ramak Kala Bildir bağlantısı bu bölümü açar.
 */
export function RamakKalaFormu() {
  const [f, setF] = useState({ faaliyet: '', aciklama: '' }); const [m, setM] = useState('');
  return <><Bolum b="Ramak Kala Bildir" />
    <div className="ozet">
      {m && <div className="not" role="status">{m}</div>}
      <label htmlFor="rk-f">Faaliyet (Ne Yapılırken)</label><input id="rk-f" value={f.faaliyet} onChange={(e) => setF({ ...f, faaliyet: e.target.value })} />
      <label htmlFor="rk-a">Ne Oldu</label><textarea id="rk-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <button type="button" className="btn2 kucuk ertele" disabled={!f.faaliyet.trim() || !f.aciklama.trim()} onClick={() => void istek('/ramak-kala', f).then(() => { setM('Bildiriminiz alındı; teşekkür ederiz.'); setF({ faaliyet: '', aciklama: '' }); }).catch((e) => setM(e.message))}>Bildir</button>
    </div></>;
}

/**
 * Risk Uzmanı 120 saat içinde önlem faaliyeti atar. GMYB-T13 (CEO 21.12.2026): önlem bekleyen bildirim listesi Risk Uzmanının Bugün sayfasında kalır;
 * kapalı satırın başlığında önlem bekleyen bildirim sayısı yazar. Liste uç noktası yalnız Risk Uzmanına açıktır; diğer rolde bölüm görünmez.
 */
export function RamakKalaBildirimleri() {
  const [m, setM] = useState('');
  const [v, setV] = useState<{ bildirimler: Bildirim[]; kisiler: { kimlik: string; ad_soyad: string }[] } | null>(null);
  const [a, setA] = useState<Record<string, { onlem: string; sorumlu: string; hedefTarih: string }>>({});
  const yk = () => void istek<NonNullable<typeof v>>('/ramak-kala').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v) return null;
  const ata = (id: string) => void istek(`/ramak-kala/${id}/onlem`, a[id]).then(() => { setM('Önlem atandı.'); yk(); }).catch((e) => setM(e.message));
  const bekleyen = v.bildirimler.filter((x) => !x.onlem).length;
  return (
    <details><summary><span className="oz-bas">Ramak Kala Bildirimleri</span><span className="oz-ek">Önlem Bekleyen {bekleyen}</span></summary><Talimat b="Ramak Kala Bildirimleri" />
      {m && <div className="not" role="status">{m}</div>}
      {v.bildirimler.length === 0 ? <div className="not">Bildirim bulunmamaktadır.<div className="ilk-adim">İlk adım: Gelen ramak kala bildirimlerine 120 saat içinde önlem faaliyeti atayınız.</div></div> : v.bildirimler.map((x) => {
        const d = a[x.kimlik] ?? { onlem: '', sorumlu: '', hedefTarih: '' };
        return <div key={x.kimlik} className="kart"><div className="not">{zaman(x.zaman)} · {x.bildiren}{x.dosya_no ? <> · <DosyaNo no={x.dosya_no} yat={x.yat_adi} /></> : ''} · {x.faaliyet}</div><div>{x.aciklama}</div>
          {x.onlem ? <Aciklama>{`Önlem: ${ay(x.onlem)} · ${ay(x.sorumlu)} · Hedef ${ay(x.onlem_hedef_tarihi?.split('-').reverse().join('.'))}`}</Aciklama> : <>
            <div className={new Date(x.son) < new Date() ? 'hata' : 'not'}>Önlem atama süresi: {zaman(x.son)}</div>
            <label htmlFor={`rk-o-${x.kimlik}`}>Önlem Faaliyeti</label><input id={`rk-o-${x.kimlik}`} value={d.onlem} onChange={(e) => setA({ ...a, [x.kimlik]: { ...d, onlem: e.target.value } })} />
            <label htmlFor={`rk-s-${x.kimlik}`}>Sorumlu</label><select id={`rk-s-${x.kimlik}`} value={d.sorumlu} onChange={(e) => setA({ ...a, [x.kimlik]: { ...d, sorumlu: e.target.value } })}><option value="">Seçiniz</option>{v.kisiler.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad_soyad}</option>)}</select>
            <label htmlFor={`rk-h-${x.kimlik}`}>Hedef Tarih</label><input id={`rk-h-${x.kimlik}`} type="date" value={d.hedefTarih} onChange={(e) => setA({ ...a, [x.kimlik]: { ...d, hedefTarih: e.target.value } })} />
            <button type="button" className="btn2 kucuk birincil" disabled={!d.onlem.trim() || !d.sorumlu || !d.hedefTarih} onClick={() => ata(x.kimlik)}>Önlemi Ata</button></>}
        </div>; })}
    </details>
  );
}

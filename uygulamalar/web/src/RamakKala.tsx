import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';

type Bildirim = { kimlik: string; faaliyet: string; aciklama: string; zaman: string; bildiren: string; dosya_no: string | null; onlem: string | null; sorumlu: string | null; onlem_hedef_tarihi: string | null; onlem_atama_zamani: string | null; son: string };
const zaman = (z: string) => new Date(z).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

/** Cilt I Tablo 9.7: ramak kala bildirimi (cezalandırıcı değildir); İSG Sorumlusu 120 saat içinde önlem faaliyeti atar. */
export function RamakKala() {
  const [f, setF] = useState({ faaliyet: '', aciklama: '' }); const [m, setM] = useState('');
  const [v, setV] = useState<{ bildirimler: Bildirim[]; kisiler: { kimlik: string; ad_soyad: string }[] } | null>(null);
  const [a, setA] = useState<Record<string, { onlem: string; sorumlu: string; hedefTarih: string }>>({});
  const yk = () => void istek<NonNullable<typeof v>>('/ramak-kala').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  const ata = (id: string) => void istek(`/ramak-kala/${id}/onlem`, a[id]).then(() => { setM('Önlem atandı.'); yk(); }).catch((e) => setM(e.message));
  return (
    <details><summary>Ramak Kala{v ? ` · Önlem Bekleyen ${v.bildirimler.filter((x) => !x.onlem).length}` : ''}</summary><Talimat b="Ramak Kala" />
      {m && <div className="not" role="status">{m}</div>}
      <label htmlFor="rk-f">Faaliyet (Ne Yapılırken)</label><input id="rk-f" value={f.faaliyet} onChange={(e) => setF({ ...f, faaliyet: e.target.value })} />
      <label htmlFor="rk-a">Ne Oldu</label><textarea id="rk-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <button type="button" className="btn2 kucuk" disabled={!f.faaliyet.trim() || !f.aciklama.trim()} onClick={() => void istek('/ramak-kala', f).then(() => { setM('Bildiriminiz alındı; teşekkür ederiz.'); setF({ faaliyet: '', aciklama: '' }); yk(); }).catch((e) => setM(e.message))}>Bildir</button>
      {v && <>
        <Bolum b="Ramak Kala Bildirimleri" />
        {v.bildirimler.length === 0 ? <div className="not">Bildirim bulunmamaktadır.<div className="ilk-adim">İlk adım: Gelen ramak kala bildirimlerine 120 saat içinde önlem faaliyeti atayınız.</div></div> : v.bildirimler.map((x) => {
          const d = a[x.kimlik] ?? { onlem: '', sorumlu: '', hedefTarih: '' };
          return <div key={x.kimlik} className="kart"><div className="not">{zaman(x.zaman)} · {x.bildiren}{x.dosya_no ? ` · ${x.dosya_no}` : ''} · {x.faaliyet}</div><div>{x.aciklama}</div>
            {x.onlem ? <div className="not">Önlem: {x.onlem} · {x.sorumlu} · Hedef {x.onlem_hedef_tarihi?.split('-').reverse().join('.')}</div> : <>
              <div className={new Date(x.son) < new Date() ? 'hata' : 'not'}>Önlem atama süresi: {zaman(x.son)}</div>
              <label htmlFor={`rk-o-${x.kimlik}`}>Önlem Faaliyeti</label><input id={`rk-o-${x.kimlik}`} value={d.onlem} onChange={(e) => setA({ ...a, [x.kimlik]: { ...d, onlem: e.target.value } })} />
              <label htmlFor={`rk-s-${x.kimlik}`}>Sorumlu</label><select id={`rk-s-${x.kimlik}`} value={d.sorumlu} onChange={(e) => setA({ ...a, [x.kimlik]: { ...d, sorumlu: e.target.value } })}><option value="">Seçiniz</option>{v.kisiler.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad_soyad}</option>)}</select>
              <label htmlFor={`rk-h-${x.kimlik}`}>Hedef Tarih</label><input id={`rk-h-${x.kimlik}`} type="date" value={d.hedefTarih} onChange={(e) => setA({ ...a, [x.kimlik]: { ...d, hedefTarih: e.target.value } })} />
              <button type="button" className="btn2 kucuk" disabled={!d.onlem.trim() || !d.sorumlu || !d.hedefTarih} onClick={() => ata(x.kimlik)}>Önlemi Ata</button></>}
          </div>; })}
      </>}
    </details>
  );
}

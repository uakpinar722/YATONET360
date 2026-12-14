import { useEffect, useState } from 'react';
import { isoZaman } from './bicim';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

type Kayit = { kimlik: string; tur: string; gercek_zaman: string; giris_zamani: string; aciklama: string; giren: string; olay: string | null };
const zaman = (z: string) => new Date(z).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

/** YG-1283: sistem kesintisinde telefon ve e-postayla yürütülen iş, sistem açılınca dosyaya gerçek zamanıyla işlenir. */
export function KesintiKayitlari({ dosya }: { dosya: string }) {
  const [v, setV] = useState<{ turler: string[]; kayitlar: Kayit[] } | null>(null); const [f, setF] = useState({ tur: '', gercekZaman: '', aciklama: '' }); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>(`/dosya/${dosya}/kesinti-kayitlari`).then(setV).catch(() => setV(null));
  useEffect(yk, [dosya]);
  if (!v) return null;
  const kaydet = () => void istek(`/dosya/${dosya}/kesinti-kaydi`, { ...f, gercekZaman: isoZaman(f.gercekZaman) }).then(() => { setM('Kayıt dosyaya işlendi.'); setF({ tur: '', gercekZaman: '', aciklama: '' }); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Kesinti Dönemi Kayıtları</span><span className="oz-ek">{v.kayitlar.length}</span></summary><Talimat b="Kesinti Dönemi Kayıtları" />{m && <div className="not" role="status">{m}</div>}
    {v.kayitlar.length === 0 ? <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Sistem kesintisi sırasında telefon veya e-postayla yaptığınız işi gerçekleştiği zamanla işleyiniz.</div></div>
      : v.kayitlar.map((x) => <div key={x.kimlik} className="not">{zaman(x.gercek_zaman)} · {x.tur} · {x.aciklama} · {x.giren} (giriş {zaman(x.giris_zamani)}){x.olay ? ` · Kesinti: ${x.olay}` : ''}</div>)}
    <div className="yan"><label htmlFor="kes-t">Tür</label><select id="kes-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option value="">Seçiniz</option>{v.turler.map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="kes-z">Gerçekleştiği Zaman</label><input id="kes-z" type="datetime-local" value={f.gercekZaman} onChange={(e) => setF({ ...f, gercekZaman: e.target.value })} /></div>
    <label htmlFor="kes-a">Ne Yapıldı</label><textarea id="kes-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <button type="button" className="btn2 kucuk" disabled={!f.tur || !f.gercekZaman || f.aciklama.trim().length < 5} onClick={kaydet}>Dosyaya İşle</button>
  </details>;
}

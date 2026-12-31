import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { Bos } from './Bos';
import { STablo } from './SiraliTablo';

type Satir = { marka: string; model: string; yat_sayisi: number; yatlar: string[]; kendi: boolean };
type Secim = { islem: '' | 'Ekle' | 'Düzelt'; yeniMarka: string; yeniModel: string };

/**
 * SDL-M6 (CEO 31.12.2026, karar 105): elle yazılan marka ve model hemen geçerlidir; Operasyon Müdürü haftalık "Marka/Model Toplu Onayı" ile hepsini
 * tek ekranda listeye ekler (Ekle) ya da düzeltilmiş adla ekler (Düzelt). Kendi girdiği ad için satır kilitlidir (başka Operasyon Müdürü onaylar).
 */
export function MarkaModelToplu() {
  const [l, setL] = useState<Satir[] | null>(null); const [s, setS] = useState<Record<string, Secim>>({}); const [m, setM] = useState('');
  const yk = () => istek<{ satirlar: Satir[] }>('/yat/marka-model/toplu').then((r) => setL(r.satirlar)).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const a = (x: Satir) => `${x.marka}|${x.model}`;
  const sec = (x: Satir) => s[a(x)] ?? { islem: '', yeniMarka: x.marka, yeniModel: x.model };
  const yaz = (x: Satir, d: Partial<Secim>) => setS({ ...s, [a(x)]: { ...sec(x), ...d } });
  const secilen = l.filter((x) => !x.kendi && sec(x).islem);
  const herkesiEkle = () => setS(Object.fromEntries(l.filter((x) => !x.kendi).map((x) => [a(x), { ...sec(x), islem: sec(x).islem || 'Ekle' }])));
  const kaydet = () => void istek<{ islenen: number }>('/yat/marka-model/toplu', { satirlar: secilen.map((x) => ({ marka: x.marka, model: x.model, islem: sec(x).islem, ...(sec(x).islem === 'Düzelt' ? { yeniMarka: sec(x).yeniMarka, yeniModel: sec(x).yeniModel } : {}) })) })
    .then((r) => { setM(`${r.islenen} marka/model listeye eklendi.`); setS({}); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Marka/Model Toplu Onayı" />{m && <div className="not" role="status">{m}</div>}
    {l.length ? <><div className="tablo"><STablo className="kartli"><thead><tr><th>Marka</th><th>Model</th><th className="sayi">Yat</th><th>İşlem</th></tr></thead>
      <tbody>{l.map((x) => { const v = sec(x); return <tr key={a(x)}><td data-ad="Marka"><b>{x.marka}</b></td><td data-ad="Model">{x.model}</td><td data-ad="Yat" className="sayi" title={x.yatlar.join(', ')}>{x.yat_sayisi}</td>
        <td data-ad="İşlem">{x.kendi ? <span className="not">Bu adı siz girdiniz; başka Operasyon Müdürü onaylar.</span> : <div className="tam">
          <select aria-label={`${x.marka} ${x.model} işlemi`} value={v.islem} onChange={(e) => yaz(x, { islem: e.target.value as Secim['islem'] })}><option value="">Bekleteyim</option><option value="Ekle">Listeye Ekle</option><option value="Düzelt">Düzelterek Ekle</option></select>
          {v.islem === 'Düzelt' && <><input aria-label="Doğru Marka" value={v.yeniMarka} onChange={(e) => yaz(x, { yeniMarka: e.target.value })} /><input aria-label="Doğru Model" value={v.yeniModel} onChange={(e) => yaz(x, { yeniModel: e.target.value })} /></>}</div>}</td></tr>; })}</tbody></STablo></div>
      <div className="dugmeler"><button type="button" className="btn2" onClick={herkesiEkle}>Tümünü Listeye Ekle Olarak İşaretle</button><button type="button" className="btn2 birincil" disabled={!secilen.length} onClick={kaydet}>Seçilenleri Kaydet ({secilen.length})</button></div></>
      : <Bos m="Listeye eklenecek marka/model yok." adim="Dosyalarda Diğer ile elle yazılan marka ve modeller burada toplanır; her pazartesi tek kart düşer." />}</>;
}

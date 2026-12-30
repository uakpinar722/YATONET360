import { useEffect, useState } from 'react';
import { istek } from './api';

let durum: Promise<{ imzalama: boolean; dogrulama: boolean }> | null = null;
type Kayit = { talepler: { durum: string; sonuc_zamani: string | null }[]; dogrulamalar: { sonuc: string; imzaci: string | null; zaman: string }[] };

/** YG-1334, YG-1335: belgeyi e-imzaya gönderme ve belgedeki e-imzayı doğrulama; bağlantı tanımlı değilse görünmez. */
export function EImza({ belge }: { belge: string }) {
  const [d, setD] = useState<{ imzalama: boolean; dogrulama: boolean } | null>(null); const [k, setK] = useState<Kayit | null>(null); const [m, setM] = useState('');
  const yk = () => istek<Kayit>(`/belge/${belge}/e-imza`).then(setK).catch(() => setK(null));
  useEffect(() => { durum ??= istek<{ imzalama: boolean; dogrulama: boolean }>('/e-imza/durum').catch(() => ({ imzalama: false, dogrulama: false })); void durum.then((x) => { setD(x); if (x.imzalama || x.dogrulama) void yk(); }); }, [belge]);
  if (!d || (!d.imzalama && !d.dogrulama)) return null;
  const son = k?.talepler[0]; const dg = k?.dogrulamalar[0];
  const yap = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <div className="dugmeler">
    {d.imzalama && son?.durum !== 'Bekliyor' && <button className="btn2 kucuk birincil" onClick={() => yap(istek(`/belge/${belge}/e-imza`, {}), 'Belge e-imzaya gönderildi.')}>E-imzaya Gönder</button>}
    {son && <span className="not">E-imza: {son.durum}</span>}
    {d.dogrulama && <button className="btn2 kucuk evet cerceve" onClick={() => yap(istek(`/belge/${belge}/e-imza-dogrula`, {}), 'İmza doğrulandı.')}>İmzayı Doğrula</button>}
    {dg && <span className={dg.sonuc === 'Geçerli' ? 'not' : 'uyari'}>İmza: {dg.sonuc}{dg.imzaci ? ` · ${dg.imzaci}` : ''}</span>}
    {m && <span className="not" role="status">{m}</span>}
  </div>;
}

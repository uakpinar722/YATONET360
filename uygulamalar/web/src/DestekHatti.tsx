import { useEffect, useState } from 'react';
import { istek } from './api';

let HAT: Promise<string | null> | null = null;
/** 7/24 Destek Hattı numarası (Şirket Bilgileri); girilmemişse null. Oturumsuz uç noktadan bir kez okunur. */
export const destekHattiAl = () => (HAT ??= fetch('/api/destek-hatti').then((r) => (r.ok ? r.json() : { telefon: null })).then((j: { telefon: string | null }) => j.telefon).catch(() => null));

/** YG-1567: Destek Hattı düğmesi beyaz telefon simgesiyle; numara girilmeden düğme çıkmaz (numara uydurulmaz). */
export function DestekHattiDugmesi({ dil = 'tr' }: { dil?: 'tr' | 'en' }) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => { void destekHattiAl().then(setT); }, []);
  if (!t) return null;
  return <a className="btn destek-dugme" href={`tel:${t.replace(/\s/g, '')}`}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" /></svg>
    {dil === 'en' ? '24/7 Support Line' : '7/24 Destek Hattı'} {t}</a>;
}

type Alan = { anahtar: string; ad: string; ornek: string; deger: string | null };
/** TN-23: Şirket Bilgileri; LGM personeli görür, yalnız CEO girer. Girilen Destek Hattı M8 bloğunu ve düğmeyi kendiliğinden açar. */
export function SirketBilgileri() {
  const [v, setV] = useState<{ duzenler: boolean; alanlar: Alan[] } | null>(null); const [d, setD] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/sirket-bilgisi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <div className="blok"><div className="bolum">Şirket Bilgileri</div>{m && <div className="not" role="status">{m}</div>}
    {v.alanlar.map((a) => <div key={a.anahtar} className="soru"><span>{a.ad}: {a.deger ?? 'Girilmedi'}</span>
      {v.duzenler && <span><label htmlFor={`sb-${a.anahtar}`} className="gizli-etiket">{a.ad}</label><input id={`sb-${a.anahtar}`} placeholder={a.ornek} value={d[a.anahtar] ?? ''} onChange={(e) => setD({ ...d, [a.anahtar]: e.target.value })} />
        <button className="btn2 kucuk" disabled={!d[a.anahtar]} onClick={() => void istek('/sirket-bilgisi', { anahtar: a.anahtar, deger: d[a.anahtar] }).then(() => { setM(`${a.ad} kaydedildi.`); setD({ ...d, [a.anahtar]: '' }); HAT = null; return yk(); }).catch((e: Error) => setM(e.message))}>Kaydet</button></span>}</div>)}</div>;
}

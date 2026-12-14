import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

let HAT: Promise<string | null> | null = null;
/** 7/24 Destek Hattı numarası (Şirket Bilgileri); girilmemişse null. Oturumsuz uç noktadan bir kez okunur. */
export const destekHattiAl = () => (HAT ??= fetch('/api/destek-hatti').then((r) => (r.ok ? r.json() : { telefon: null })).then((j: { telefon: string | null }) => j.telefon).catch(() => null));

/** DH-1 (CEO 10.12.2026): 7/24 Destek Hattı "+90 552 446 0 546" yazılır; son grup (546) ekranda "LGM" ile dönüşümlü görünür. Ekran okuyucu tam numarayı okur;
 * hareket azaltma tercihinde numara sabit kalır. Metin ve SMS'te düz numara kullanılır. */
export function DestekNumarasi({ t }: { t: string }) {
  const i = t.trimEnd().lastIndexOf(' ');
  if (i < 0) return <>{t}</>;
  return <span className="lgm-numara" aria-label={t}><span aria-hidden="true">{t.slice(0, i + 1)}<span className="lgm-don"><span className="lgm-don-sayi">{t.slice(i + 1)}</span><span className="lgm-don-yazi">LGM</span></span></span></span>;
}

/** YG-1567: Destek Hattı düğmesi beyaz telefon simgesiyle; numara girilmeden düğme çıkmaz (numara uydurulmaz). */
export function DestekHattiDugmesi({ dil = 'tr' }: { dil?: 'tr' | 'en' }) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => { void destekHattiAl().then(setT); }, []);
  if (!t) return null;
  return <a className="btn destek-dugme" href={`tel:${t.replace(/\s/g, '')}`}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" /></svg>
    <span className="dh-et">{dil === 'en' ? '24/7 Support Line' : '7/24 Destek Hattı'}</span><span className="dh-no"><DestekNumarasi t={t} /></span></a>;
}

type Alan = { anahtar: string; ad: string; ornek: string; deger: string | null };
/** TN-23: Şirket Bilgileri; LGM personeli görür, yalnız CEO girer. Girilen Destek Hattı M8 bloğunu ve düğmeyi kendiliğinden açar. */
export function SirketBilgileri() {
  const [v, setV] = useState<{ duzenler: boolean; alanlar: Alan[] } | null>(null); const [d, setD] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/sirket-bilgisi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <div className="blok"><Bolum b="Şirket Bilgileri" />{m && <div className="not" role="status">{m}</div>}
    {v.alanlar.map((a) => <div key={a.anahtar} className="soru"><span>{a.ad}: {a.deger ?? 'Girilmedi'}</span>
      {v.duzenler && <span><label htmlFor={`sb-${a.anahtar}`} className="gizli-etiket">{a.ad}</label><input id={`sb-${a.anahtar}`} placeholder={a.ornek} value={d[a.anahtar] ?? ''} onChange={(e) => setD({ ...d, [a.anahtar]: e.target.value })} />
        <button className="btn2 kucuk" disabled={!d[a.anahtar]} onClick={() => void istek('/sirket-bilgisi', { anahtar: a.anahtar, deger: d[a.anahtar] }).then(() => { setM(`${a.ad} kaydedildi.`); setD({ ...d, [a.anahtar]: '' }); HAT = null; return yk(); }).catch((e: Error) => setM(e.message))}>Kaydet</button></span>}</div>)}</div>;
}

type Hesap = { kimlik: string; banka: string; para_birimi: string; iban: string; swift: string | null; aktif: boolean };
/** HSP-1 (CEO 10.12.2026): LGM banka hesapları; fiyat teklifi belgesinin altında ve ödeme yazılarında gösterilir. LGM personeli görür, CEO SWIFT ve etkinliği düzenler, hesap ekler. */
export function BankaHesaplari() {
  const [v, setV] = useState<{ duzenler: boolean; hesaplar: Hesap[] } | null>(null); const [m, setM] = useState(''); const [sw, setSw] = useState<Record<string, string>>({});
  const [y, setY] = useState({ banka: '', paraBirimi: 'EUR', iban: '', swift: '' });
  const yk = () => istek<NonNullable<typeof v>>('/lgm-banka-hesaplari').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const kaydet = (g: object, not: string) => void istek('/lgm-banka-hesabi', g).then(() => { setM(not); return yk(); }).catch((e: Error) => setM(e.message));
  const ib = (i: string) => i.replace(/(.{4})/g, '$1 ').trim();
  return <div className="blok"><Bolum b="Banka Hesapları" />{m && <div className="not" role="status">{m}</div>}
    {v.hesaplar.map((h) => <div key={h.kimlik} className="soru"><span>{h.banka} · {h.para_birimi} · {ib(h.iban)} · SWIFT: {h.swift ?? 'Girilmedi'}{h.aktif ? '' : ' · Kullanım dışı'}</span>
      {v.duzenler && <span><label htmlFor={`bh-${h.kimlik}`} className="gizli-etiket">SWIFT Kodu</label><input id={`bh-${h.kimlik}`} placeholder="SWIFT" value={sw[h.kimlik] ?? ''} onChange={(e) => setSw({ ...sw, [h.kimlik]: e.target.value })} />
        <button className="btn2 kucuk" disabled={!sw[h.kimlik]} onClick={() => kaydet({ kimlik: h.kimlik, swift: sw[h.kimlik] }, 'SWIFT kodu kaydedildi.')}>Kaydet</button>
        <button className="btn2 kucuk" onClick={() => kaydet({ kimlik: h.kimlik, aktif: !h.aktif }, h.aktif ? 'Hesap kullanım dışı bırakıldı.' : 'Hesap kullanıma alındı.')}>{h.aktif ? 'Kullanım Dışı Bırak' : 'Kullanıma Al'}</button></span>}</div>)}
    {v.duzenler && <div className="soru"><span>Yeni Hesap</span><span>
      <label htmlFor="bh-banka" className="gizli-etiket">Banka</label><input id="bh-banka" placeholder="Banka" value={y.banka} onChange={(e) => setY({ ...y, banka: e.target.value })} />
      <label htmlFor="bh-pb" className="gizli-etiket">Para Birimi</label><select id="bh-pb" value={y.paraBirimi} onChange={(e) => setY({ ...y, paraBirimi: e.target.value })}>{['EUR', 'USD', 'GBP', 'TL'].map((p) => <option key={p}>{p}</option>)}</select>
      <label htmlFor="bh-iban" className="gizli-etiket">IBAN</label><input id="bh-iban" placeholder="TR.." value={y.iban} onChange={(e) => setY({ ...y, iban: e.target.value })} />
      <label htmlFor="bh-sw" className="gizli-etiket">SWIFT Kodu</label><input id="bh-sw" placeholder="SWIFT" value={y.swift} onChange={(e) => setY({ ...y, swift: e.target.value })} />
      <button className="btn2 kucuk" disabled={!y.banka.trim() || !y.iban.trim()} onClick={() => kaydet({ banka: y.banka, paraBirimi: y.paraBirimi, iban: y.iban, swift: y.swift || undefined }, 'Hesap eklendi.')}>Hesap Ekle</button></span></div>}
  </div>;
}

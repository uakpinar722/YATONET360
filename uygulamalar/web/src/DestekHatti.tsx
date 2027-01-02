import { useEffect, useState } from 'react';
import { etkinDil } from './ceviri';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';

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
/** K45 yürüyüşü: dil verilmezse etkin ekran dili (önceden hep 'tr'; İngilizce dış ana sayfada düğme "7/24 Destek Hattı" kalıyordu). Giriş ekranı kendi seçimini verir. */
export function DestekHattiDugmesi({ dil = etkinDil() }: { dil?: 'tr' | 'en' }) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => { void destekHattiAl().then(setT); }, []);
  if (!t) return null;
  return <a className="btn destek-dugme" href={`tel:${t.replace(/\s/g, '')}`}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" /></svg>
    <span className="dh-et">{dil === 'en' ? '24/7 Support Line' : '7/24 Destek Hattı'}</span><span className="dh-no"><DestekNumarasi t={t} /></span></a>;
}

type Alan = { anahtar: string; ad: string; ornek: string; deger: string | null; sahip?: string; duzenler?: boolean };
/** TN-23: Şirket Bilgileri; LGM personeli görür, yalnız CEO girer. Girilen Destek Hattı M8 bloğunu ve düğmeyi kendiliğinden açar. */
export function SirketBilgileri() {
  const [v, setV] = useState<{ duzenler: boolean; alanlar: Alan[] } | null>(null); const [d, setD] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/sirket-bilgisi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  // VSH-1 (CEO 14.12.2026): her bilgiyi sahibi birim girer; CEO dahil diğer roller görür. Tablo, sahip satırda yazılır.
  return <div className="blok"><Bolum b="Şirket Bilgileri" />{m && <div className="not" role="status">{m}</div>}
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Bilgi</th><th>Değer</th><th className="sut-dar">Sahibi</th><th /></tr></thead>
      <tbody>{v.alanlar.map((a) => <tr key={a.anahtar}>
        <td data-ad="Bilgi"><b>{a.ad}</b></td>
        <td data-ad="Değer">{a.deger ?? <em className="rozet sari">Girilmedi</em>}</td>
        <td data-ad="Sahibi" className="sut-dar">{a.sahip ? <em className="rozet lac">{a.sahip}</em> : '—'}</td>
        <td>{a.duzenler && <div className="mp-yeni"><label htmlFor={`sb-${a.anahtar}`} className="gizli-etiket">{a.ad}</label><input id={`sb-${a.anahtar}`} placeholder={a.ornek} value={d[a.anahtar] ?? ''} onChange={(e) => setD({ ...d, [a.anahtar]: e.target.value })} />
          <button className="btn2 kucuk evet" disabled={!d[a.anahtar]} onClick={() => void istek('/sirket-bilgisi', { anahtar: a.anahtar, deger: d[a.anahtar] }).then(() => { setM(`${a.ad} kaydedildi.`); setD({ ...d, [a.anahtar]: '' }); HAT = null; return yk(); }).catch((e: Error) => setM(e.message))}>Kaydet</button></div>}</td>
      </tr>)}</tbody></STablo></div></div>;
}

type Hesap = { kimlik: string; banka: string; para_birimi: string; iban: string; swift: string | null; aktif: boolean };
/** HSP-1 (CEO 10.12.2026): LGM banka hesapları; fiyat teklifi belgesinin altında ve ödeme yazılarında gösterilir. LGM personeli görür; SWIFT, etkinlik ve yeni hesabı Ticari İşler Direktörlüğü girer (VSH-1). */
export function BankaHesaplari() {
  const [v, setV] = useState<{ duzenler: boolean; sahip?: string; hesaplar: Hesap[] } | null>(null); const [m, setM] = useState(''); const [sw, setSw] = useState<Record<string, string>>({});
  const [y, setY] = useState({ banka: '', paraBirimi: 'EUR', iban: '', swift: '' });
  const yk = () => istek<NonNullable<typeof v>>('/lgm-banka-hesaplari').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const kaydet = (g: object, not: string) => void istek('/lgm-banka-hesabi', g).then(() => { setM(not); return yk(); }).catch((e: Error) => setM(e.message));
  const ib = (i: string) => i.replace(/(.{4})/g, '$1 ').trim();
  return <div className="blok"><Bolum b="Banka Hesapları" />{m && <div className="not" role="status">{m}</div>}
    {/* VSH-1: hesapları Ticari İşler Direktörlüğü düzenler; tablo, durum rozette. */}
    {v.sahip && <Aciklama>{`Hesapları ${ay(v.sahip)} girer ve düzenler; diğer roller görüntüler.`}</Aciklama>}
    <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Banka</th><th className="sut-dar">Para Birimi</th><th>IBAN</th><th className="sut-dar">SWIFT</th><th className="sut-dar">Durum</th>{v.duzenler && <th />}</tr></thead>
      <tbody>{v.hesaplar.map((h) => <tr key={h.kimlik}>
        <td data-ad="Banka" className="sut-dar"><b>{h.banka}</b></td>
        <td data-ad="Para Birimi" className="sut-dar"><em className="rozet lac">{h.para_birimi}</em></td>
        <td data-ad="IBAN">{ib(h.iban)}</td>
        <td data-ad="SWIFT" className="sut-dar">{h.swift ?? <em className="rozet sari">Girilmedi</em>}</td>
        <td data-ad="Durum" className="sut-dar">{h.aktif ? <em className="rozet yesil">Kullanımda</em> : <em className="rozet gri">Kullanım Dışı</em>}</td>
        {v.duzenler && <td><div className="mp-yeni"><label htmlFor={`bh-${h.kimlik}`} className="gizli-etiket">SWIFT Kodu</label><input id={`bh-${h.kimlik}`} placeholder="SWIFT" value={sw[h.kimlik] ?? ''} onChange={(e) => setSw({ ...sw, [h.kimlik]: e.target.value })} />
          <button className="btn2 kucuk evet" disabled={!sw[h.kimlik]} onClick={() => kaydet({ kimlik: h.kimlik, swift: sw[h.kimlik] }, 'SWIFT kodu kaydedildi.')}>Kaydet</button>
          <button className="btn2 kucuk" onClick={() => kaydet({ kimlik: h.kimlik, aktif: !h.aktif }, h.aktif ? 'Hesap kullanım dışı bırakıldı.' : 'Hesap kullanıma alındı.')}>{h.aktif ? 'Kullanım Dışı Bırak' : 'Kullanıma Al'}</button></div></td>}
      </tr>)}</tbody></STablo></div>
    {/* CEO 15.12.2026: yeni hesap formu başlıklı kutuda, etiketler görünür, kısa alanlar yan yana */}
    {v.duzenler && <div className="form-kutu"><div className="fk-baslik">Yeni Banka Hesabı</div>
      <div className="form-iki">
        <div><label htmlFor="bh-banka">Banka</label><input required id="bh-banka" value={y.banka} onChange={(e) => setY({ ...y, banka: e.target.value })} /></div>
        <div><label htmlFor="bh-pb">Para Birimi</label><select id="bh-pb" value={y.paraBirimi} onChange={(e) => setY({ ...y, paraBirimi: e.target.value })}>{['EUR', 'USD', 'GBP', 'TL'].map((p) => <option key={p}>{p}</option>)}</select></div>
        <div><label htmlFor="bh-iban">IBAN</label><input required id="bh-iban" placeholder="TR00 0000 0000 0000 0000 0000 00" value={y.iban} onChange={(e) => setY({ ...y, iban: e.target.value })} /></div>
        <div><label htmlFor="bh-sw">SWIFT Kodu <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="bh-sw" value={y.swift} onChange={(e) => setY({ ...y, swift: e.target.value })} /></div>
      </div>
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!y.banka.trim() || !y.iban.trim()} onClick={() => kaydet({ banka: y.banka, paraBirimi: y.paraBirimi, iban: y.iban, swift: y.swift || undefined }, 'Hesap eklendi.')}>Hesap Ekle</button></div></div>}
  </div>;
}

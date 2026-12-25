import { useEffect, useState } from 'react';
import { istek } from './api';

type Hesap = { e_posta: string; ad_soyad: string; kullanici_grubu: string; roller: string | null };

/** Kullanıcı grubunun ekranda gösterilen adı ve sırası (CEO 16.12.2026: yat sahibi, acente, çözüm ortağı, LGM personeli…). */
const GRUP: [string, string][] = [
  ['LGM İç Rolü', 'LGM Personeli'], ['Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'Yat Sahibi ve Yetkilisi (Acente Dahil)'], ['İş Birliği Firması', 'Çözüm Ortağı'],
  ['Tedarikçi', 'Tedarikçi'], ['Tesis Yetkilisi (Marina, Tersane, Çekek Sahası)', 'Tesis (Marina, Tersane, Çekek)'], ['Sigorta Şirketi / Eksper', 'Sigorta ve Eksper'], ['Kurumsal Müşteri', 'Kurumsal Müşteri'],
];

/**
 * DGR-1 (CEO 16.12.2026): deneme ortamında SMS ve doğrulama kodu olmadan hazır deneme kişileriyle giriş.
 * Sunucu yalnız deneme ortamında ve erişim kodu tanımlıysa açar; üretimde bu bölüm hiç görünmez.
 */
export function DenemeGirisi({ girdi }: { girdi: () => void }) {
  const [l, setL] = useState<Hesap[] | null>(null); const [kod, setKod] = useState(() => { try { return localStorage.getItem('yatonet-deneme-kodu') ?? ''; } catch { return ''; } });
  const [hata, setHata] = useState(''); const [mesgul, setMesgul] = useState('');
  useEffect(() => { void istek<{ acik: boolean; hesaplar: Hesap[] }>('/deneme/giris').then((x) => setL(x.acik ? x.hesaplar : null)).catch(() => setL(null)); }, []);
  if (!l?.length) return null;
  const gir = async (e: string) => {
    setHata(''); setMesgul(e);
    try { await istek('/deneme/giris', { kod, eposta: e }); try { localStorage.setItem('yatonet-deneme-kodu', kod); } catch { /* tarayıcı depolaması kapalı */ } girdi(); }
    catch (x) { setHata((x as Error).message); setMesgul(''); }
  };
  const gruplar = [...GRUP, ...[...new Set(l.map((x) => x.kullanici_grubu))].filter((g) => !GRUP.some(([k]) => k === g)).map((g) => [g, g] as [string, string])];
  return <details className="deneme-giris" open>
    <summary>Deneme Girişi (SMS ve Doğrulama Kodu Olmadan)</summary>
    <p className="dg-not">Bu bölüm yalnız deneme ortamında görünür. Erişim kodunu bir kez yazın, ardından denemek istediğiniz kişiye tıklayın. Girişten sonra sol menünün başındaki <b>Deneme Senaryoları</b> sayfasında o kişinin senaryo adımları listelenir.</p>
    <label htmlFor="dg-kod">Deneme Erişim Kodu</label><input id="dg-kod" type="password" autoComplete="off" value={kod} onChange={(e) => setKod(e.target.value)} />
    {hata && <div className="hata" role="alert">{hata}</div>}
    {gruplar.map(([g, ad]) => { const h = l.filter((x) => x.kullanici_grubu === g); return h.length > 0 && <div key={g} className="dg-grup"><div className="dg-baslik">{ad}</div>
      <div className="dg-kisiler">{h.map((x) => <button key={x.e_posta} type="button" className="dg-kisi" disabled={!kod || Boolean(mesgul)} onClick={() => void gir(x.e_posta)}>
        <b>{x.ad_soyad.replace(/^Deneme /, '')}</b>{x.roller && <small>{x.roller.split(', ').slice(0, 3).join(', ')}{x.roller.split(', ').length > 3 ? ` ve ${x.roller.split(', ').length - 3} rol daha` : ''}</small>}{mesgul === x.e_posta && <small>Giriş yapılıyor…</small>}</button>)}</div></div>; })}
  </details>;
}

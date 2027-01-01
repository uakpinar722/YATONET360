import { useEffect, useState } from 'react';
import { istek } from './api';
import { STablo } from './SiraliTablo';
import { Bolum } from './BolumAciklama';

type Izin = { tur: 'Kamera' | 'Konum'; verildi: boolean; zaman: string | null; aydinlatma: { kod: string; surum: string; baslik: string; metin: string } | null };
declare global { interface Window { ReactNativeWebView?: { postMessage: (m: string) => void } } }

/** Mobil uygulamada mı (YG-487 köprü)? */
export const mobilde = () => typeof window !== 'undefined' && Boolean(window.ReactNativeWebView);
const izinleriAl = () => istek<{ izinler: Izin[] }>('/mobil/izin').then((r) => r.izinler);

/** MB-2, YG-500: izin istenmeden önce onaylı aydınlatma metni gösterilir; "İzin Ver" ile kayıt, "İzin Verme" ile vazgeçilir. */
function Aydinlatma({ i, bitti }: { i: Izin; bitti: (verildi: boolean) => void }) {
  const [m, setM] = useState('');
  if (!i.aydinlatma) return <div className="hata">Aydınlatma metni bulunamadı; izin şimdilik istenemiyor.</div>;
  return <div className="ozet aydinlatma" role="dialog" aria-label={i.aydinlatma.baslik}><b>{i.aydinlatma.baslik}</b><p>{i.aydinlatma.metin}</p>{m && <div className="hata">{m}</div>}
    <div className="dugmeler"><button className="btn evet" onClick={() => void istek('/mobil/izin', { tur: i.tur, aydinlatmaGosterildi: true }).then(() => bitti(true)).catch((e: Error) => setM(e.message))}>İzin Ver</button>
      <button className="btn2 hayir" onClick={() => bitti(false)}>İzin Verme</button></div></div>;
}

/** Hesabım: kamera ve konum izinlerinin durumu; aydınlatmayı okuyup izin verme ve geri alma. */
/** K28: gomulu iken (dış profildeki Tercihler kutusunda) ayrı numaralı kutu çizilmez; alt başlık olarak görünür. */
export function IzinYonetimi({ gomulu = false }: { gomulu?: boolean } = {}) {
  const [l, setL] = useState<Izin[] | null>(null); const [ac, setAc] = useState<string | null>(null); const [m, setM] = useState('');
  const yk = () => izinleriAl().then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l?.length) return null;
  return <div className={gomulu ? undefined : 'blok'}>{gomulu ? <h2 className="ara">Uygulama İzinleri</h2> : <Bolum b="Uygulama İzinleri" />}{m && <div className="hata" role="alert">{m}</div>}
    {/* CEO 14.12.2026: estetik tablo, renkli satırlar; durum rozette, işlem sağ sütunda. */}
    <div className="tablo"><STablo className="kartli dar-tablo"><thead><tr><th>İzin</th><th className="sut-dar">Durum</th><th className="sut-dar" /></tr></thead>
      <tbody>{l.map((i) => <tr key={i.tur}>
        <td data-ad="İzin"><b>{i.tur} İzni</b></td>
        <td data-ad="Durum" className="sut-dar">{i.verildi ? <em className="rozet yesil">Verildi · {new Date(i.zaman!).toLocaleDateString('tr-TR')}</em> : <em className="rozet sari">Verilmedi</em>}</td>
        <td className="sut-dar">{i.verildi ? <button className="btn2 kucuk hayir" onClick={() => { setM(''); void istek('/mobil/izin', { tur: i.tur, ver: false }).then(yk).catch((e) => setM(e.message)); }}>İzni Geri Al</button>
          : <button className="btn2 kucuk birincil" onClick={() => setAc(i.tur)}>Bilgilendirmeyi Oku ve İzin Ver</button>}</td></tr>)}</tbody></STablo></div>
    {l.map((i) => ac === i.tur && <Aydinlatma key={i.tur} i={i} bitti={() => { setAc(null); void yk(); }} />)}</div>;
}

/** Yönlendirmeli fotoğraf ve saha konumu öncesi izin kapısı: izin yoksa aydınlatma gösterilir, verilince çocuk düğme kullanılabilir. */
export function IzinKapisi({ tur, children }: { tur: 'Kamera' | 'Konum'; children: React.ReactNode }) {
  const [i, setI] = useState<Izin | null | undefined>(undefined); const [goster, setGoster] = useState(false);
  const yk = () => izinleriAl().then((l) => setI(l.find((x) => x.tur === tur) ?? null)).catch(() => setI(null));
  useEffect(() => { void yk(); }, [tur]);
  if (i === undefined) return null;
  if (!i || i.verildi) return <>{children}</>;
  return goster ? <Aydinlatma i={i} bitti={(v) => { setGoster(false); if (v) void yk(); }} /> : <button className="btn2 kucuk" onClick={() => setGoster(true)}>{tur === 'Kamera' ? 'Fotoğraf Çek' : 'Konumumu Kaydet'}</button>;
}

/** YG-505: mobil uygulamada parmak izi veya yüz tanımayla açılış; doğrulama kodunun yerine geçmez, oturum açıkken uygulamayı yeniden açmayı kolaylaştırır. */
export function BiyometrikGiris() {
  const [m, setM] = useState('');
  if (!mobilde()) return null;
  const gonder = (ac: boolean) => { window.ReactNativeWebView!.postMessage(JSON.stringify({ tur: 'biyometrik', ac })); setM(ac ? 'Biyometrik açılış cihazınızda etkinleştiriliyor.' : 'Biyometrik açılış kapatıldı.'); };
  return <div className="blok"><Bolum b="Biyometrik Açılış" />
    <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => gonder(true)}>Etkinleştir</button><button className="btn2 kucuk" onClick={() => gonder(false)}>Kapat</button></div>{m && <div className="not" role="status">{m}</div>}</div>;
}

/** YG-500: saha konumu yalnız mobil uygulamada ve izinle, kullanıcı düğmeye dokununca alınır. */
export function SahaKonumu({ dosya }: { dosya: string }) {
  const [m, setM] = useState('');
  if (!mobilde()) return null;
  return <IzinKapisi tur="Konum"><button className="btn2 kucuk birincil" onClick={() => { window.ReactNativeWebView!.postMessage(JSON.stringify({ tur: 'konum', dosya })); setM('Konumunuz kaydediliyor.'); }}>Konumumu Kaydet</button>{m && <span className="not" role="status"> {m}</span>}</IzinKapisi>;
}

import { useEffect, useState } from 'react';
import { istek } from './api';

type Ozet = { kod: string; yeni: number; cevapsiz: number; en_eski: string | null; son_esitleme: string | null; baglanti_hatasi: boolean; tam: boolean; yonetici: boolean };
type Oneri = { kimlik: string; dosyaNo: string };
export type GelenPosta = { kimlik: string; gonderen: string; gonderen_adi: string | null; gonderen_turu: string; konu: string | null; metin: string | null; ekler: { ad: string; red: string | null }[]; alinma_zamani: string; oncelik: string; kritik_sozcuk: string | null; guvenlik_olayi: boolean; durum: string; aktarim_son_zamani: string; yanitlandi: boolean; oneriler: Oneri[]; gecikti: boolean };
const zaman = (z: string) => new Date(z).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

/** Tek e-posta satırı: dosyaya aktarma (önerilen dosya düğmesi veya dosya no) ve gerekçeyle kapatma. */
export function PostaSatiri({ x, yenile, mesaj }: { x: GelenPosta; yenile: () => void; mesaj: (m: string) => void }) {
  const [no, setNo] = useState(''); const [gerekce, setGerekce] = useState('');
  const aktar = (g: { dosya?: string; dosyaNo?: string }) => void istek<{ sureAsimi: boolean }>(`/gelen-eposta/${x.kimlik}/aktar`, g).then((r) => { mesaj(r.sureAsimi ? 'E-posta dosyaya aktarıldı (aktarım süresi geçmişti).' : 'E-posta ve ekleri dosyaya aktarıldı.'); yenile(); }).catch((e) => mesaj(e.message));
  const talimat = (dosya: string) => void istek<{ dosya: string }>(`/gelen-eposta/${x.kimlik}/aktar`, { dosya }) // YG-108
    .then((r) => istek(`/dosya/${r.dosya}/talimat`, { kanal: 'E-posta', tur: 'Talimat', gonderen: x.gonderen, zaman: x.alinma_zamani, metin: `${x.konu ?? ''}\n${x.metin ?? ''}`.trim() || '[içerik]' }))
    .then(() => { mesaj('E-posta dosyaya aktarıldı ve talimat olarak kaydedildi.'); yenile(); }).catch((e) => mesaj(e.message));
  const kapat = () => void istek(`/gelen-eposta/${x.kimlik}/kapat`, { gerekce }).then(() => { mesaj('E-posta kapatıldı.'); yenile(); }).catch((e) => mesaj(e.message));
  return (
    <div className={`kart${x.oncelik === 'Kritik' || x.guvenlik_olayi ? ' kritik' : ''}`}>
      <div className="not">E-posta · {zaman(x.alinma_zamani)} · {x.gonderen_adi ? `${x.gonderen_adi} <${x.gonderen}>` : x.gonderen} · {x.gonderen_turu} · {x.oncelik}{x.guvenlik_olayi ? ' · Güvenlik olayı' : ''}{x.yanitlandi ? ' · Yanıtlandı' : ' · Cevapsız'} · {x.durum}{x.gecikti ? ' · Süre geçti' : ''}</div>
      <div><strong>{x.konu || '(konusuz)'}</strong></div>
      {x.metin && <div className="ozet">{x.metin.slice(0, 600)}</div>}
      {x.ekler.length > 0 && <div className="not">Ekler: {x.ekler.map((e) => (e.red ? `${e.ad} (alınmadı: ${e.red})` : e.ad)).join(', ')}</div>}
      {x.durum === 'Bekliyor' && <>
        {x.oneriler.map((d) => <span key={d.kimlik}><button type="button" onClick={() => aktar({ dosya: d.kimlik })}>{d.dosyaNo} Dosyasına Aktar</button><button type="button" className="btn2 kucuk" onClick={() => talimat(d.kimlik)}>{d.dosyaNo} · Talimat Olarak Kaydet</button></span>)}
        <label htmlFor={`ep-no-${x.kimlik}`}>Dosya No</label><input id={`ep-no-${x.kimlik}`} value={no} onChange={(e) => setNo(e.target.value)} />
        <button type="button" disabled={!no.trim()} onClick={() => aktar({ dosyaNo: no })}>Aktar</button>
        <label htmlFor={`ep-g-${x.kimlik}`}>Kapatma Gerekçesi</label><input id={`ep-g-${x.kimlik}`} value={gerekce} onChange={(e) => setGerekce(e.target.value)} />
        <button type="button" disabled={!gerekce.trim()} onClick={kapat}>Dosya İşi Değil · Kapat</button>
      </>}
    </div>
  );
}

function KutuListesi({ kod, yonetici }: { kod: string; yonetici: boolean }) {
  const [l, setL] = useState<GelenPosta[]>([]); const [cevapsiz, setCevapsiz] = useState(false); const [m, setM] = useState('');
  const yk = () => void istek<GelenPosta[]>(`/eposta-kutusu/${kod}${cevapsiz ? '?cevapsiz=1' : ''}`).then(setL).catch(() => setL([]));
  useEffect(yk, [kod, cevapsiz]);
  return (
    <div>
      {yonetici && <label><input type="checkbox" checked={cevapsiz} onChange={(e) => setCevapsiz(e.target.checked)} /> Yalnız cevapsız e-postalar</label>}
      {m && <div className="not" role="status">{m}</div>}
      {l.length === 0 ? <div className="not">Bekleyen e-posta bulunmamaktadır.<div className="ilk-adim">İlk adım: Kutuya gelen e-posta burada görünür; dosyaya aktarınız veya dosya işi değilse gerekçeyle kapatınız.</div></div> : l.map((x) => <PostaSatiri key={x.kimlik} x={x} yenile={yk} mesaj={setM} />)}
    </div>
  );
}

/** YG-1538, YG-1668: kişinin birim e-posta kutuları; yeni, cevapsız ve en eski bekleyen özetiyle. Salt okunur kutuda liste açılmaz. */
export function PostaKutulari({ haric = [] }: { haric?: string[] }) {
  const [l, setL] = useState<Ozet[]>([]); const [acik, setAcik] = useState('');
  useEffect(() => void istek<Ozet[]>('/eposta-kutulari').then(setL).catch(() => setL([])), []);
  const g = l.filter((x) => !haric.includes(x.kod) || !x.tam);
  if (g.length === 0) return null;
  return (
    <div>
      <div className="bolum">Birim E-posta Kutuları</div>
      <div className="ozet">{g.map((x) => (
        <div key={x.kod}>
          <strong>{x.kod}@</strong> · Yeni: {x.yeni} · Cevapsız: {x.cevapsiz} · En eski: {x.en_eski ? zaman(x.en_eski) : '—'}{x.baglanti_hatasi ? ' · Bağlantı hatası' : ''}{!x.son_esitleme ? ' · Bağlantı kurulmadı' : ''}{!x.tam ? ' · Salt okunur' : ''}
          {x.tam && <button type="button" className="btn2 kucuk" onClick={() => setAcik(acik === x.kod ? '' : x.kod)}>{acik === x.kod ? 'Kapat' : 'Aç'}</button>}
          {acik === x.kod && <KutuListesi kod={x.kod} yonetici={x.yonetici} />}
        </div>
      ))}</div>
    </div>
  );
}

/** YG-568: dosyaya aktarılmış e-postalar; alındığı ve aktarıldığı saat ayrı gösterilir. */
export function DosyaPostalari({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; kutu: string; gonderen: string; konu: string | null; metin: string | null; alinma_zamani: string; aktarim_zamani: string | null; aktaran: string | null }[]>([]);
  useEffect(() => void istek<typeof l>(`/dosya/${id}/epostalar`).then(setL).catch(() => setL([])), [id]);
  if (l.length === 0) return null;
  return (
    <div>
      <div className="bolum">E-postalar</div>
      <div className="ozet">{l.map((x) => <div key={x.kimlik}><div className="not">{x.kutu}@ · Alındı {zaman(x.alinma_zamani)} · Aktarıldı {x.aktarim_zamani ? zaman(x.aktarim_zamani) : '—'}{x.aktaran ? ` · ${x.aktaran}` : ''} · {x.gonderen}</div><div><strong>{x.konu || '(konusuz)'}</strong></div>{x.metin && <div>{x.metin.slice(0, 600)}</div>}</div>)}</div>
    </div>
  );
}

import { Bos } from './Bos';
import { Aciklama, ay } from './Aciklama';
import { Blok } from './SiradakiAdim';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { tarihSaat } from './bicim';

type Mesaj = { kimlik: string; zaman: string; metin: string; lgm: boolean; gonderen: string; oncelik?: string; bekleyen_oncelik?: string | null; tehlike?: boolean; yanit_son?: string | null; yanitlandi_zamani?: string | null; dis_taraf_ref?: string; taraf?: string; ek_belge_ref?: string | null; ek_ad?: string | null; konum?: string | null; kanal?: string };
type Veri = { yazabilir: boolean; yanitBekleyen?: number; taraflar?: { kimlik: string; ad_soyad: string }[]; mesajlar: Mesaj[] };
const zaman = (z: string) => tarihSaat(z);

/** YG-1663, YG-1666: dosyaya bağlı yazışma. Dış taraf yalnız kendi yazışmasını görür; LGM tarafı rolle görünür. Gönderen öncelik seçmez. */
/** belgeListesi (K27): dış kullanıcı ekranı ek seçeneklerini kendi görebildiği belgelerden verir; verilirse LGM belge listesi uç noktası çağrılmaz (yat sahibinde 404 dönüyordu). */
/** kisa (K27, dış kullanıcı dosya ayrıntısı): son 3 mesaj görünür; form "Mesaj Yaz" ile açılır; konum alanı yoktur (konum yalnız Acil Durum Bildir akışında). */
export function DosyaYazismasi({ id, ic, dosyaSorumlusu, belgeListesi, kisa = false }: { id: string; ic?: boolean; dosyaSorumlusu?: boolean; belgeListesi?: { kimlik: string; ad: string }[]; kisa?: boolean }) {
  const [yaz, setYaz] = useState(false); const [tumu, setTumu] = useState(false);
  const [v, setV] = useState<Veri | null>(null); const [metin, setMetin] = useState(''); const [taraf, setTaraf] = useState(''); const [m, setM] = useState('');
  const [onc, setOnc] = useState<Record<string, { oncelik: string; gerekce: string }>>({});
  // YG-1664: ek (dosyaya yüklenmiş fotoğraf, video, ses, belge) ve konum.
  const [ek, setEk] = useState(''); const [konum, setKonum] = useState(''); const [belgeler, setBelgeler] = useState<{ kimlik: string; ad: string }[]>([]);
  useEffect(() => { if (belgeListesi) { setBelgeler(belgeListesi); return; } void istek<{ kimlik: string; ad: string }[]>(`/belge?bagTuru=Dosya&bagKimligi=${id}`).then((l) => setBelgeler(Array.isArray(l) ? l : [])).catch(() => setBelgeler([])); }, [id, belgeListesi?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const yk = () => void istek<Veri>(`/dosya/${id}/yazisma`).then(setV).catch(() => setV(null));
  useEffect(yk, [id]);
  if (!v) return null;
  const liste0 = ic && taraf ? v.mesajlar.filter((x) => x.dis_taraf_ref === taraf) : v.mesajlar;
  const liste = kisa && !tumu ? liste0.slice(-3) : liste0;
  const gonder = () => void istek(`/dosya/${id}/yazisma`, { metin, taraf: ic ? taraf : undefined, ek: ek || undefined, konum: konum || undefined }).then(() => { setMetin(''); setEk(''); setKonum(''); setM('Mesajınız gönderildi.'); yk(); }).catch((e) => setM(e.message));
  const konumAl = () => navigator.geolocation?.getCurrentPosition((p) => setKonum(`${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`), () => setM('Konum alınamadı.'));
  return (
    <Blok anahtar="Dosya Yazışması" baslik={`Dosya Yazışması${ic && v.yanitBekleyen ? ` · Yanıt Bekleyen: ${v.yanitBekleyen}` : ''}`} sade><div>
      {ic && !v.yazabilir && <Aciklama>Dosyaya atanmadığınız için yazışmayı salt okunur izlersiniz.</Aciklama>}
      {ic && (v.taraflar?.length ?? 0) > 0 && <><label htmlFor={`dy-t-${id}`}>Dış Taraf</label><select required id={`dy-t-${id}`} value={taraf} onChange={(e) => setTaraf(e.target.value)}><option value="">Tümü</option>{v.taraflar!.map((t) => <option key={t.kimlik} value={t.kimlik}>{t.ad_soyad}</option>)}</select>{v.yazabilir && !taraf && <Aciklama>Yazmak için kime yazacağınızı seçiniz; Tümü seçiliyken yalnız mesajlar listelenir.</Aciklama>}</>}{/* TST2-15 */}
      <div className="ozet">{liste.length === 0 ? (kisa ? <p className="dis-bos-metin">Henüz mesajınız bulunmuyor. Dilerseniz aşağıdaki düğmeyle bize yazabilirsiniz.</p> : <Bos m="Mesaj bulunmamaktadır." adim={ic ? 'Dosya tarafına mesajı aşağıdaki alandan yazıp gönderiniz.' : "LGM'ye mesajınızı aşağıdaki alana yazıp gönderiniz."} />) : liste.map((x) => <div key={x.kimlik}>
        <div className="not">{zaman(x.zaman)} · {x.gonderen}{ic && x.taraf ? ` · ${x.taraf}` : ''}{ic && x.oncelik ? ` · ${x.oncelik}${x.bekleyen_oncelik ? ` (Düşürme onayda: ${x.bekleyen_oncelik})` : ''}` : ''}{ic && !x.lgm && !x.yanitlandi_zamani && x.yanit_son ? ` · Yanıt son: ${zaman(x.yanit_son)}` : ''}</div>
        <div>{x.metin}</div>
        {x.ek_belge_ref && <Aciklama>{`Ek: ${ay(x.ek_ad ?? 'Belge')}`}</Aciklama>}{x.konum && <div className="not">Konum: <a href={`https://www.openstreetmap.org/?mlat=${x.konum.split(',')[0]}&mlon=${x.konum.split(',')[1]}`} target="_blank" rel="noreferrer">{x.konum}</a></div>}{ic && x.kanal && x.kanal !== 'Program' && <Aciklama>{`Kanal: ${ay(x.kanal)}`}</Aciklama>}
        {ic && dosyaSorumlusu && x.oncelik && !x.bekleyen_oncelik && <span><label htmlFor={`dy-o-${x.kimlik}`}>Öncelik</label><select id={`dy-o-${x.kimlik}`} value={onc[x.kimlik]?.oncelik ?? x.oncelik} onChange={(e) => setOnc({ ...onc, [x.kimlik]: { oncelik: e.target.value, gerekce: onc[x.kimlik]?.gerekce ?? '' } })}>{['Kritik', 'Yüksek', 'Normal', 'Planlı'].map((o) => <option key={o}>{o}</option>)}</select>
          <label htmlFor={`dy-g-${x.kimlik}`}>Gerekçe (Düşürmede Zorunlu)</label><input id={`dy-g-${x.kimlik}`} value={onc[x.kimlik]?.gerekce ?? ''} onChange={(e) => setOnc({ ...onc, [x.kimlik]: { oncelik: onc[x.kimlik]?.oncelik ?? x.oncelik!, gerekce: e.target.value } })} />
          <button className="btn2 kucuk" disabled={!onc[x.kimlik] || onc[x.kimlik]!.oncelik === x.oncelik} onClick={() => void istek<{ durum?: string }>(`/dosya-yazismasi/${x.kimlik}/oncelik`, onc[x.kimlik]).then((r) => { setM(r.durum ? 'Öncelik düşürme Operasyon Müdürü onayına gönderildi.' : 'Öncelik yükseltildi.'); yk(); }).catch((e) => setM(e.message))}>Önceliği Kaydet</button></span>}
      </div>)}</div>
      {kisa && !tumu && liste0.length > 3 && <div className="dugmeler"><button type="button" className="btn2 birincil cerceve" onClick={() => setTumu(true)}>Tüm Mesajlar ({liste0.length})</button></div>}
      {kisa && v.yazabilir && !yaz && <div className="dugmeler"><button type="button" className="btn2 birincil" onClick={() => setYaz(true)}>Mesaj Yaz</button></div>}
      {v.yazabilir && (!kisa || yaz) && <>
        <label htmlFor={`dy-m-${id}`}>Mesaj</label><textarea required id={`dy-m-${id}`} rows={3} maxLength={4000} value={metin} onChange={(e) => setMetin(e.target.value)} />
        <Aciklama>Acil durumlarda lütfen Acil Durum düğmesini kullanınız. Gönderilen mesaj silinemez ve düzeltilemez; mesaj onay yerine geçmez.</Aciklama>
        {belgeler.length > 0 && <><label htmlFor={`dy-e-${id}`}>Ek (Dosyadaki Fotoğraf, Video, Ses veya Belge)</label><select id={`dy-e-${id}`} value={ek} onChange={(e) => setEk(e.target.value)}><option value="">Ek yok</option>{belgeler.map((b) => <option key={b.kimlik} value={b.kimlik}>{b.ad}</option>)}</select></>}
        {!kisa && <><label htmlFor={`dy-k-${id}`}>Konum (Enlem, Boylam)</label><input id={`dy-k-${id}`} value={konum} onChange={(e) => setKonum(e.target.value)} /><button type="button" className="btn2 kucuk birincil" onClick={konumAl}>Konumumu Ekle</button></>}
        <button className="btn2 kucuk birincil" disabled={(!metin.trim() && !ek && !konum) || (ic && !taraf)} onClick={gonder}>Gönder</button>
      </>}
      {m && <div className="not" role="status">{m}</div>}
    </div></Blok>
  );
}

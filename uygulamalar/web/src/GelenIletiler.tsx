import { useEffect, useState } from 'react';
import { istek } from './api';
import { PostaSatiri, type GelenPosta } from './PostaKutulari';
import { Bolum } from './BolumAciklama';
import { Oncelik } from './Dosya';
import { tarihSaat } from './bicim';
import { useIlkOn } from './SiradakiAdim';

type Oneri = { kimlik: string; dosyaNo: string };
type Ileti = { kimlik: string; gonderen: string; gonderen_turu: string; icerik_turu: string; metin: string | null; konum: string | null; medya_adi: string | null; alinma_zamani: string; oncelik: string; kritik_sozcuk: string | null; durum: string; aktarim_son_zamani: string; otomatik_yanit: string | null; oneriler: Oneri[]; gecikti: boolean };
type DosyaIletisi = { kimlik: string; gonderen: string; gonderen_turu: string; icerik_turu: string; metin: string | null; konum: string | null; medya_adi: string | null; alinma_zamani: string; aktarim_zamani: string | null; aktaran: string | null };
const zaman = (z: string) => tarihSaat(z);
const icerik = (x: { icerik_turu: string; metin: string | null; konum: string | null; medya_adi: string | null }) => [x.icerik_turu !== 'Metin' ? `[${x.icerik_turu}${x.medya_adi ? `: ${x.medya_adi}` : ''}]` : '', x.metin ?? '', x.konum ? `Konum: ${x.konum}` : ''].filter(Boolean).join(' ');

type Filtre = 'Tümü' | 'Kritik' | 'Süresi Geçen' | 'WhatsApp' | 'E-posta';

/**
 * YG-012, YG-566, YG-567, YG-1579: Gelen Kutusu. Kurumsal WhatsApp iletileri ve operasyon@ e-postaları sayılı filtrelerle;
 * her satırda kanal, gönderen, zaman, özet, durum ve işlem düğmeleri. "Hangi dosya?" sorusu da buradan yanıtlanır.
 */
export function GelenIletiler() {
  const [l, setL] = useState<Ileti[] | null>(null); const [ep, setEp] = useState<GelenPosta[]>([]); const [no, setNo] = useState<Record<string, string>>({}); const [m, setM] = useState(''); const [f, setF] = useState<Filtre>('Tümü');
  const yk = () => {
    void istek<{ iletiler: Ileti[] }>('/gelen-iletiler').then((v) => setL(v.iletiler)).catch(() => setL([]));
    void istek<GelenPosta[]>('/eposta-kutusu/operasyon').then(setEp).catch(() => setEp([]));
  };
  useEffect(yk, []);
  const wa = l ?? [];
  const kritik = (x: { oncelik: string }) => x.oncelik === 'Kritik';
  const sayi: Record<Filtre, number> = { 'Tümü': wa.length + ep.length, 'Kritik': wa.filter(kritik).length + ep.filter(kritik).length, 'Süresi Geçen': wa.filter((x) => x.gecikti).length + ep.filter((x) => x.gecikti).length, 'WhatsApp': wa.length, 'E-posta': ep.length };
  const waGoster = wa.filter((x) => f === 'Tümü' || f === 'WhatsApp' || (f === 'Kritik' && kritik(x)) || (f === 'Süresi Geçen' && x.gecikti));
  const epGoster = ep.filter((x) => f === 'Tümü' || f === 'E-posta' || (f === 'Kritik' && kritik(x)) || (f === 'Süresi Geçen' && x.gecikti));
  // GMY Bugün sadeleştirme (CEO 21.12.2026, EKS6-T5): ilk 10 ileti (kritik ve süresi yaklaşan önce; sunucu sırası), kalanı Tümünü Göster (n). Filtre sayıları tüm listeyi sayar.
  const { gorunen, tumu } = useIlkOn<{ wa?: Ileti; ep?: GelenPosta }>([...waGoster.map((x) => ({ wa: x })), ...epGoster.map((x) => ({ ep: x }))]);
  if (wa.length + ep.length === 0) return null;
  const aktar = (id: string, g: { dosya?: string; dosyaNo?: string }) => void istek<{ sureAsimi: boolean }>(`/gelen-ileti/${id}/aktar`, g).then((r) => { setM(r.sureAsimi ? 'İleti dosyaya aktarıldı (aktarım süresi geçmişti).' : 'İleti dosyaya aktarıldı.'); yk(); }).catch((e) => setM(e.message));
  // YG-108: Talimat Kaydı gelen kutusundan; ileti dosyaya aktarılır ve özgün metniyle talimat kaydı açılır.
  const talimat = (x: Ileti, dosya: string) => void istek<{ dosya: string }>(`/gelen-ileti/${x.kimlik}/aktar`, { dosya })
    .then((r) => istek(`/dosya/${r.dosya}/talimat`, { kanal: 'WhatsApp', tur: 'Talimat', gonderen: `+${x.gonderen}`, zaman: x.alinma_zamani, metin: icerik(x) || '[içerik]' }))
    .then(() => { setM('İleti dosyaya aktarıldı ve talimat olarak kaydedildi.'); yk(); }).catch((e) => setM(e.message));
  // GMYB-T11 (CEO 21.12.2026): çok rollü kişide kutu rol panosundadır; bekleyen ileti sayısı data-pano-sayi ile pano başlığına yazar.
  return (
    <div data-pano-sayi={sayi['Tümü']}>
      <Bolum b="Gelen Kutusu" ad={`Gelen Kutusu · ${sayi['Tümü']}`} />
      <div className="dugmeler">{(Object.keys(sayi) as Filtre[]).map((k) => <button key={k} type="button" className={`btn2 kucuk${f === k ? ' secili' : ''}`} aria-pressed={f === k} onClick={() => setF(k)}>{k} ({sayi[k]})</button>)}</div>
      {m && <div className="not" role="status">{m}</div>}
      {gorunen.flatMap((g) => (g.wa ? [g.wa] : [])).map((x) => (
        <div key={x.kimlik} className={`kart${x.oncelik === 'Kritik' ? ' kritik' : ''}`}>
          <div className="not">WhatsApp · {zaman(x.alinma_zamani)} · +{x.gonderen} · {x.gonderen_turu} · <Oncelik o={x.oncelik} />{x.kritik_sozcuk ? ` · "${x.kritik_sozcuk}"` : ''} · {x.durum} · Aktarım son: {zaman(x.aktarim_son_zamani)}{x.gecikti ? ' · Süre geçti' : ''}</div>
          {x.durum === 'Dosya Sorusu' && <div><strong>Hangi dosya?</strong></div>}
          <div>{icerik(x)}</div>
          {x.oneriler.map((d) => <span key={d.kimlik}><button type="button" onClick={() => aktar(x.kimlik, { dosya: d.kimlik })}>{d.dosyaNo} Dosyasına Aktar</button><button type="button" className="btn2 kucuk" onClick={() => talimat(x, d.kimlik)}>{d.dosyaNo} · Talimat Olarak Kaydet</button></span>)}
          <label htmlFor={`gi-${x.kimlik}`}>Dosya No</label>
          <input id={`gi-${x.kimlik}`} value={no[x.kimlik] ?? ''} onChange={(e) => setNo({ ...no, [x.kimlik]: e.target.value })} />
          <button type="button" disabled={!no[x.kimlik]?.trim()} onClick={() => aktar(x.kimlik, { dosyaNo: no[x.kimlik] })}>Aktar</button>
        </div>
      ))}
      {gorunen.flatMap((g) => (g.ep ? [g.ep] : [])).map((x) => <PostaSatiri key={x.kimlik} x={x} yenile={yk} mesaj={setM} />)}{tumu}
    </div>
  );
}

/** YG-566: dosyaya aktarılmış WhatsApp iletileri; alındığı ve aktarıldığı saat ayrı gösterilir (YG-012). */
export function DosyaWhatsappIletileri({ id }: { id: string }) {
  const [l, setL] = useState<DosyaIletisi[]>([]);
  useEffect(() => void istek<DosyaIletisi[]>(`/dosya/${id}/whatsapp-iletileri`).then(setL).catch(() => setL([])), [id]);
  if (l.length === 0) return null;
  return (
    <div>
      <Bolum b="WhatsApp İletileri" />
      <div className="ozet">{l.map((x) => <div key={x.kimlik}><div className="not">Alındı {zaman(x.alinma_zamani)} · Aktarıldı {x.aktarim_zamani ? zaman(x.aktarim_zamani) : '—'}{x.aktaran ? ` · ${x.aktaran}` : ' · Sistem'} · +{x.gonderen} · {x.gonderen_turu}</div><div>{icerik(x)}</div></div>)}</div>
    </div>
  );
}

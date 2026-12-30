import { useEffect, useState } from 'react';
import { istek } from './api';
import { PostaSatiri, kutulariAl, type GelenPosta } from './PostaKutulari';
import { STablo } from './SiraliTablo';
import { KayitSecici } from './KayitSecici';
import { Bolum } from './BolumAciklama';
import { Oncelik } from './Dosya';
import { tarihSaat, dosyaEt } from './bicim';
import { useIlkOn } from './SiradakiAdim';

type Oneri = { kimlik: string; dosyaNo: string; yat?: string | null };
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
    // EKSD-43 (CEO 22.12.2026): operasyon@ kutusu yalnız kutuya tam erişimi olan kişide okunur; erişimsiz kişide deneme isteği (404) atılmaz.
    void kutulariAl().then((k) => (k.some((x) => x.kod === 'operasyon' && x.tam) ? istek<GelenPosta[]>('/eposta-kutusu/operasyon') : [])).then(setEp).catch(() => setEp([]));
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
      {/* EKSD-37 (CEO 22.12.2026): WhatsApp iletileri tablo satırı (Kanal, Zaman, Gönderen, Öncelik, Mesaj); mesaj bir kez yazılır; dosya aramalı seçim kutusuyla seçilir (EKS4-T3), Aktar birincil düğmedir. */}
      {(() => { const wl = gorunen.flatMap((g) => (g.wa ? [g.wa] : [])); return wl.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kanal</th><th className="sut-dar">Zaman</th><th>Gönderen</th><th className="sut-dar">Öncelik</th><th>Mesaj</th><th>Dosyaya Aktar</th></tr></thead>
        <tbody>{wl.map((x) => <tr key={x.kimlik} className={x.oncelik === 'Kritik' ? 'kritik' : undefined}>
          <td data-ad="Kanal" className="sut-dar">WhatsApp</td>
          <td data-ad="Zaman" className="sut-dar">{zaman(x.alinma_zamani)}{x.gecikti && <> <em className="rozet kirmizi">Süre Geçti</em></>}</td>
          <td data-ad="Gönderen">+{x.gonderen} · {x.gonderen_turu}</td>
          <td data-ad="Öncelik" className="sut-dar"><Oncelik o={x.oncelik} /></td>
          <td data-ad="Mesaj">{x.durum === 'Dosya Sorusu' && <b>Hangi dosya? </b>}{icerik(x)}</td>
          <td data-ad="Dosyaya Aktar">{x.oneriler.map((d) => <div key={d.kimlik} className="dugmeler"><button type="button" className="btn2 kucuk birincil" onClick={() => aktar(x.kimlik, { dosya: d.kimlik })}>{dosyaEt(d.dosyaNo, d.yat)} Dosyasına Aktar</button><button type="button" className="btn2 kucuk ertele" onClick={() => talimat(x, d.kimlik)}>Talimat Olarak Kaydet</button></div>)}
            <label htmlFor={`gi-${x.kimlik}`}>Dosya</label><KayitSecici id={`gi-${x.kimlik}`} deger={no[x.kimlik] ?? ''} sec={(d) => setNo({ ...no, [x.kimlik]: d })} ara={(q) => istek<{ dosyalar: { dosya_no: string; yat_adi: string }[] }>(`/ara?q=${encodeURIComponent(q)}`).then((r) => r.dosyalar.map((d) => ({ deger: d.dosya_no, ad: `${d.dosya_no} · ${d.yat_adi}` })))} bos={{ m: 'Dosya bulunamadı.', adim: 'Dosya numarasını veya yat adını yazınız.' }} ipucu="Dosya No veya Yat Adı" />
            <button type="button" className="btn2 kucuk birincil" disabled={!no[x.kimlik]?.trim()} onClick={() => aktar(x.kimlik, { dosyaNo: no[x.kimlik] })}>Aktar</button></td>
        </tr>)}</tbody></STablo></div>; })()}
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

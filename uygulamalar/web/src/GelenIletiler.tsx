import { useEffect, useState } from 'react';
import { istek } from './api';

type Oneri = { kimlik: string; dosyaNo: string };
type Ileti = { kimlik: string; gonderen: string; gonderen_turu: string; icerik_turu: string; metin: string | null; konum: string | null; medya_adi: string | null; alinma_zamani: string; oncelik: string; kritik_sozcuk: string | null; durum: string; aktarim_son_zamani: string; otomatik_yanit: string | null; oneriler: Oneri[]; gecikti: boolean };
type DosyaIletisi = { kimlik: string; gonderen: string; gonderen_turu: string; icerik_turu: string; metin: string | null; konum: string | null; medya_adi: string | null; alinma_zamani: string; aktarim_zamani: string | null; aktaran: string | null };
const zaman = (z: string) => new Date(z).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
const icerik = (x: { icerik_turu: string; metin: string | null; konum: string | null; medya_adi: string | null }) => [x.icerik_turu !== 'Metin' ? `[${x.icerik_turu}${x.medya_adi ? `: ${x.medya_adi}` : ''}]` : '', x.metin ?? '', x.konum ? `Konum: ${x.konum}` : ''].filter(Boolean).join(' ');

/** YG-012, YG-566, YG-567: kurumsal WhatsApp gelen kutusu. Önerilen dosya düğmeyle, diğerleri dosya numarasıyla aktarılır; "Hangi dosya?" sorusu da buradan yanıtlanır. */
export function GelenIletiler() {
  const [l, setL] = useState<Ileti[] | null>(null); const [no, setNo] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => void istek<{ iletiler: Ileti[] }>('/gelen-iletiler').then((v) => setL(v.iletiler)).catch(() => setL(null));
  useEffect(yk, []);
  if (!l || l.length === 0) return null;
  const aktar = (id: string, g: { dosya?: string; dosyaNo?: string }) => void istek<{ sureAsimi: boolean }>(`/gelen-ileti/${id}/aktar`, g).then((r) => { setM(r.sureAsimi ? 'İleti dosyaya aktarıldı (aktarım süresi geçmişti).' : 'İleti dosyaya aktarıldı.'); yk(); }).catch((e) => setM(e.message));
  return (
    <div>
      <div className="bolum">WhatsApp Gelen Kutusu · {l.length}</div>
      {m && <div className="not" role="status">{m}</div>}
      {l.map((x) => (
        <div key={x.kimlik} className={`kart${x.oncelik === 'Kritik' ? ' kritik' : ''}`}>
          <div className="not">{zaman(x.alinma_zamani)} · +{x.gonderen} · {x.gonderen_turu} · {x.oncelik}{x.kritik_sozcuk ? ` · "${x.kritik_sozcuk}"` : ''} · Aktarım son: {zaman(x.aktarim_son_zamani)}{x.gecikti ? ' · Süre geçti' : ''}</div>
          {x.durum === 'Dosya Sorusu' && <div><strong>Hangi dosya?</strong></div>}
          <div>{icerik(x)}</div>
          {x.oneriler.map((d) => <button key={d.kimlik} type="button" onClick={() => aktar(x.kimlik, { dosya: d.kimlik })}>{d.dosyaNo} Dosyasına Aktar</button>)}
          <label htmlFor={`gi-${x.kimlik}`}>Dosya No</label>
          <input id={`gi-${x.kimlik}`} value={no[x.kimlik] ?? ''} onChange={(e) => setNo({ ...no, [x.kimlik]: e.target.value })} />
          <button type="button" disabled={!no[x.kimlik]?.trim()} onClick={() => aktar(x.kimlik, { dosyaNo: no[x.kimlik] })}>Aktar</button>
        </div>
      ))}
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
      <div className="bolum">WhatsApp İletileri</div>
      <div className="ozet">{l.map((x) => <div key={x.kimlik}><div className="not">Alındı {zaman(x.alinma_zamani)} · Aktarıldı {x.aktarim_zamani ? zaman(x.aktarim_zamani) : '—'}{x.aktaran ? ` · ${x.aktaran}` : ' · Sistem'} · +{x.gonderen} · {x.gonderen_turu}</div><div>{icerik(x)}</div></div>)}</div>
    </div>
  );
}

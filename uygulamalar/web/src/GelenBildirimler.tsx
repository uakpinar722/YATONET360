import { STablo } from './SiraliTablo';
import { Bolum } from './BolumAciklama';
import { Bos } from './Bos';

export type GelenBildirim = { kimlik: string; konu: string; metin: string | null; zaman: string | null; okunmadi?: boolean; teslim_kanali?: string | null };

/**
 * SGB-1 (CEO 29.12.2026): dış kullanıcının (sigorta şirketi, eksper) Gelen Bildirimleri. Gönderilen her yazı burada tarih, konu ve kısa metinle görünür;
 * e-posta adresi olmasa da yazı kaybolmaz. Okunmamış olanlar rozetle işaretlenir.
 */
export function GelenBildirimler({ l, bos }: { l: GelenBildirim[]; bos?: string }) {
  const tarih = (x: string | null) => (x ? new Date(x).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' }) : '—');
  return <>
    <Bolum b="Gelen Bildirimler" />
    {l.length === 0 ? <Bos m="Gelen bildirim bulunmamaktadır." adim={bos ?? 'Size gönderilen yazılar ve bildirimler burada tarih sırasıyla listelenir.'} />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th>Konu</th><th>Metin</th></tr></thead>
        <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Tarih" className="sut-dar">{tarih(x.zaman)}</td>
          <td data-ad="Konu"><b>{x.konu}</b>{x.okunmadi && <> <em className="rozet sari">Yeni</em></>}{x.teslim_kanali === 'Yalnız Portal' && <div className="ince">Yalnız portala iletildi</div>}</td>
          <td data-ad="Metin" className="uzun-metin">{x.metin ?? ''}</td></tr>)}</tbody></STablo></div>}
  </>;
}

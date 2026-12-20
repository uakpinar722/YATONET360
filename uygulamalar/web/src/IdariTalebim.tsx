import { useEffect, useState } from 'react';
import { istek } from './api';
import { eur, tarih } from './bicim';
import { Bolum } from './BolumAciklama';
import { Bos } from './Bos';
import { STablo, durumRenk } from './SiraliTablo';
import { TALEP_DEGISTI } from './CeoAdina';

type Talep = { tur: string; no: string | null; ozet: string; tutar_eur: string | null; durum: string; zaman: string; bekledigi: string | null };

/**
 * EKS-10 (CEO 19.12.2026): İdari Talebim sayfasındaki tek "Taleplerim" tablosu. Kişinin tüm idari talepleri tür, no, konu, durum ve
 * talebin beklediği makamla (rol adı) tek listede; önce açık talepler. Veri GET /idari-talebim; CEO adına seçimi açıkken CEO'nun kayıtları.
 */
export function Taleplerim({ adina, yenile = 0 }: { adina: boolean; yenile?: number }) {
  const [l, setL] = useState<Talep[] | null>(null); const [n, setN] = useState(0);
  useEffect(() => { const f = () => setN((x) => x + 1); window.addEventListener(TALEP_DEGISTI, f); return () => window.removeEventListener(TALEP_DEGISTI, f); }, []);
  useEffect(() => { void istek<{ talepler: Talep[] }>(`/idari-talebim${adina ? '?adina=CEO' : ''}`).then((r) => setL(r.talepler)).catch(() => setL(null)); }, [adina, yenile, n]);
  if (!l) return null;
  return <><Bolum b="İdari Taleplerim" ad="Taleplerim" />
    {l.length === 0 ? <Bos m="Henüz talebiniz bulunmamaktadır." adim="Yukarıdan talep türünü seçip formu doldurunuz; gönderdiğiniz talep burada görünür." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th className="sut-dar">No</th><th>Konu</th><th className="sut-dar">Durum</th><th>Nerede Bekliyor</th><th className="sut-dar">Tarih</th></tr></thead>
        <tbody>{l.map((x, i) => <tr key={i}><td data-ad="Tür" className="sut-dar"><b>{x.tur}</b></td><td data-ad="No" className="sut-dar">{x.no ?? '—'}</td><td data-ad="Konu">{x.ozet}{x.tutar_eur !== null ? ` · ${eur(x.tutar_eur)}` : ''}</td>
          <td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Nerede Bekliyor">{x.bekledigi ?? '—'}</td><td data-ad="Tarih" className="sut-dar">{tarih(x.zaman)}</td></tr>)}</tbody></STablo></div>}</>;
}

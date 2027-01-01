import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { istek, type Ben } from './api';
import { dosyaEt } from './bicim';
import { disAc } from './DosyaBag';
import { STablo, durumRenk } from './SiraliTablo';

type S = { kimlik: string; dosya_no: string; yat_adi?: string; hasar_no?: string | null; is_emri_no?: string; siparis_no?: string; statu?: string };

/** YG-1374: LGM dışı kullanıcıda arama yalnız kendi kayıtlarında; Çözüm Ortağı ve tedarikçide hasar dosya numarası aranmaz ve gösterilmez. */
export function KendiArama({ ben, q }: { ben: Ben; q: string }) {
  const [l, setL] = useState<S[] | null>(null); const [h, setH] = useState('');
  const yol = ben.grup.startsWith('Sigorta') ? '/sigorta/ara' : ben.grup === 'İş Birliği Firması' ? '/firma-portal/ara' : ben.grup === 'Tedarikçi' ? '/tedarikci-portal/ara' : '/portal/ara';
  const firma = ben.grup === 'İş Birliği Firması'; const tedarikci = ben.grup === 'Tedarikçi'; const musteri = yol === '/portal/ara';
  useEffect(() => { setL(null); void istek<S[]>(`${yol}?q=${encodeURIComponent(q)}`).then(setL).catch((e) => setH(e.message)); }, [q, yol]);
  return <><h1>Arama: {q}</h1>{h && <div className="hata" role="alert">{h}</div>}
    {l && (l.length === 0 ? <Bos m="Sonuç bulunamadı." adim="Aramayı farklı bir sözcükle veya kayıt numarasıyla yeniden deneyiniz." />
      /* K34 (U1-056): sonuç satırı tablo; çözüm ortağında iş emrini, yat sahibinde dosyayı açan düğme (düz metin çıkmazı kalktı) */
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>Kayıt</th>{firma || tedarikci ? null : <th>Hasar Dosya No</th>}<th className="sut-dar">Durum</th><th className="sut-dar" data-sirasiz><span className="gizli">Aç</span></th></tr></thead>
        <tbody>{l.map((x) => { const ac = firma && x.is_emri_no ? () => disAc({ isEmri: x.kimlik }) : musteri ? () => disAc({ dosya: x.kimlik }) : null;
          return <tr key={x.kimlik}><td data-ad="Kayıt"><b>{x.is_emri_no ?? x.siparis_no ?? dosyaEt(x.dosya_no, x.yat_adi)}</b>{x.is_emri_no || x.siparis_no ? <div className="dis-ust">{dosyaEt(x.dosya_no, x.yat_adi)}</div> : null}</td>
            {firma || tedarikci ? null : <td data-ad="Hasar Dosya No">{x.hasar_no ?? ''}</td>}
            <td data-ad="Durum" className="sut-dar">{x.statu ? <em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em> : '—'}</td>
            <td data-ad="Aç" className="sut-dar">{ac && <button type="button" className="btn2 kucuk birincil" onClick={ac}>{firma ? 'İş Emrini Aç' : 'Dosyayı Aç'}</button>}</td></tr>; })}</tbody></STablo></div>)}</>;
}

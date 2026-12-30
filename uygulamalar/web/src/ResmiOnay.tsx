import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { IslemAramaKutusu } from './IslemAramaKutusu';

type Satir = { kimlik: string; teklif_no: string; sira_no: number; kartela_kodu: string; aciklama: string; resmi_onay_karari: string | null };

/** YG-1441: etiketli teklif işlemleri; dosya ekibindeki Teknik Uzman Gerekli / Gerekmez işaretler. */
export function ResmiOnayIsaretleri({ dosya }: { dosya: string }) {
  const [l, setL] = useState<Satir[]>([]); const [m, setM] = useState('');
  const yk = () => istek<Satir[]>(`/dosya/${dosya}/resmi-onay`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [dosya]);
  if (!l.length) return null;
  const isaretle = (k: string, karar: string) => void istek(`/teklif-kalemi/${k}/resmi-onay`, { karar }).then(() => { setM('Karar kaydedildi.'); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Resmî / Klas Onayı Gerekebilir" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Teklif No</th><th className="sut-dar">Sıra</th><th className="sut-dar">Kartela Kodu</th><th>Açıklama</th><th className="sut-dar">Resmî Onay</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Teklif No"><b>{x.teklif_no}</b></td><td data-ad="Sıra" className="sut-dar">{x.sira_no}</td><td data-ad="Kartela Kodu" className="sut-dar">{x.kartela_kodu}</td><td data-ad="Açıklama">{x.aciklama}</td><td data-ad="Resmî Onay" className="sut-dar"><em className={`rozet ${x.resmi_onay_karari === 'Gerekli' ? 'sari' : x.resmi_onay_karari ? 'gri' : 'sari'}`}>{x.resmi_onay_karari ?? 'Değerlendirilmedi'}</em></td><td className="sut-dar">
      <button className="btn2 kucuk evet" onClick={() => isaretle(x.kimlik, 'Gerekli')}>Gerekli</button><button className="btn2 kucuk evet" onClick={() => isaretle(x.kimlik, 'Gerekmez')}>Gerekmez</button></td></tr>)}</tbody></STablo></div>}</>;
}

/** YG-1441: Teknik Müdür kartela işlemlerine "resmî / klas onayı gerekebilir" etiketini koyar veya kaldırır. */
export function KartelaResmiEtiket() {
  const [l, setL] = useState<{ kod: string; islem: string }[] | null>(null); const [kod, setKod] = useState(''); const [metin, setMetin] = useState(''); /* ISA-1 */ const [secAd, setSecAd] = useState(''); /* ARM-1 */ const [m, setM] = useState('');
  const yk = () => istek<{ kod: string; islem: string }[]>('/kartela/resmi-onay').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const yap = (etiket: boolean, k = kod.trim()) => void istek(`/kartela/${encodeURIComponent(k)}/resmi-onay`, { etiket }).then(() => { setM(etiket ? 'Etiket eklendi.' : 'Etiket kaldırıldı.'); setKod(''); setMetin(''); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Resmî / Klas Onayı Etiketi" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 15.12.2026: etiketli işlemler sıralanabilir tabloda; etiket ekleme başlıklı kutuda, kod ve düğme yan yana */}
    {l.length === 0 ? <Bos m="Etiketli işlem bulunmamaktadır." adim="Resmî veya klas onayı gereken işlemi aşağıda kartela aramasıyla seçip Etiketle deyiniz." />
      : <><p className="ince">{l.length} işlem etiketli</p><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kartela Kodu</th><th>İşlem</th><th className="sut-dar">Etiket</th><th className="sut-dar" /></tr></thead>
        <tbody>{l.map((x) => <tr key={x.kod}><td data-ad="Kartela Kodu" className="sut-dar"><b>{x.kod}</b></td><td data-ad="İşlem">{x.islem}</td><td data-ad="Etiket" className="sut-dar"><em className="rozet sari">Onay Gerekebilir</em></td>
          <td className="sut-dar"><button className="btn2 kucuk hayir" onClick={() => yap(false, x.kod)}>Etiketi Kaldır</button></td></tr>)}</tbody></STablo></div></>}
    <div className="form-kutu"><div className="fk-baslik">Yeni Etiket</div>
{/* EKS4-T3-KR1 (CEO 21.12.2026): kod yazmak yerine mevcut kartela aramasıyla seçim; forma kartela kodu gider */}
      <IslemAramaKutusu id="ro-k" etiket="Kartela İşlemi" deger={metin} degis={(t) => { setMetin(t); if (t !== secAd) setKod(''); }} sec={(k) => { setKod(k.kod); setSecAd(k.islem); }} />
      <div className="ro-yeni"><button className="btn2 kucuk btn-olumlu" disabled={!kod.trim()} onClick={() => yap(true)}>Etiketle</button></div></div></>;
}

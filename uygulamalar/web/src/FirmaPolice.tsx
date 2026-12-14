import { useEffect, useState } from 'react';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';

type S = { kimlik: string; ticari_unvan: string; sicil_no: string; bitis: string | null; limit_eur: string | null; durum: string; tavsiye: boolean };

/** YG-1471: eksik, düşük ve süresi dolan firma poliçeleri; gözetim ve muhafaza tavsiyedir, ağa kabul şartı değildir. */
export function PoliceListesi() {
  const [l, setL] = useState<S[] | null>(null); const [f, setF] = useState({ brans: '', limit: '' }); const [m, setM] = useState('');
  useEffect(() => { void istek<S[]>('/firma/police-listesi').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  const sorunlu = l.filter((x) => x.durum !== 'Uygun' || x.tavsiye);

  // CEO 14.12.2026: tablo; durum ve tavsiye rozet, hatırlatma düğmesi satırda; branş limiti formu yan yana.
  const DR: Record<string, string> = { Eksik: 'kirmizi', 'Süresi Dolmuş': 'kirmizi', Düşük: 'sari', Uygun: 'yesil' };
  return <><Bolum b="Firma Poliçe Listesi" />{m && <div className="not" role="status">{m}</div>}
    <div className="not">Poliçesi eksik, düşük veya süresi dolan firmalar listelenir. Gözetim ve muhafaza tavsiyesi ağa kabul şartı değildir; Firma Hatırlatma firmaya poliçesini güncellemesini hatırlatır.</div>
    {sorunlu.length === 0 ? <Bos m="Poliçe sorunu olan firma bulunmamaktadır." adim="Poliçesi eksik, düşük veya süresi dolan firma olduğunda burada listelenir." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Firma</th><th className="sut-dar">Durum</th><th className="tutar">Limit (EUR)</th><th className="sut-dar">Bitiş</th><th>Tavsiye</th><th className="sut-dar" /></tr></thead>
      <tbody>{sorunlu.map((x) => <tr key={x.kimlik}><td data-ad="Firma"><b>{x.ticari_unvan}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${DR[x.durum] ?? 'gri'}`}>{x.durum}</em></td>
        <td data-ad="Limit (EUR)" className="tutar">{x.limit_eur ? Number(x.limit_eur).toLocaleString('tr-TR', { minimumFractionDigits: 2 }) : '—'}</td><td data-ad="Bitiş" className="sut-dar">{x.bitis ? x.bitis.split('-').reverse().join('.') : '—'}</td>
        <td data-ad="Tavsiye">{x.tavsiye ? <em className="rozet sari">Gözetim ve Muhafaza Tavsiyesi</em> : '—'}</td>
        <td className="sut-dar"><button className="btn2 kucuk" onClick={() => void istek(`/firma/${x.kimlik}/police-hatirlat`, {}).then(() => setM(`${x.ticari_unvan}: hatırlatma gönderildi.`)).catch((e) => setM(e.message))}>Firma Hatırlatma</button></td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="fp-b">Branş</label><input required id="fp-b" value={f.brans} onChange={(e) => setF({ ...f, brans: e.target.value })} /><label htmlFor="fp-l">Asgari Limit (EUR)</label><input required id="fp-l" inputMode="decimal" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} /></div>
    <button className="btn2 kucuk" disabled={!f.brans.trim() || !f.limit} onClick={() => void istek('/firma/police-brans-limit', { brans: f.brans, limit: sayiOku(f.limit) }).then(() => { setM('Limit kaydedildi.'); setF({ brans: '', limit: '' }); return istek<S[]>('/firma/police-listesi').then(setL); }).catch((e) => setM(e.message))}>Branş Limiti Kaydet</button></>;
}

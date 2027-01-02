import { Blok } from './SiradakiAdim';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { useState } from 'react';
import { STablo, dosyaStatuRenk } from './SiraliTablo';
import { istek } from './api';
import { dosyaEt } from './bicim';

type Gecmis = { kimlik: string; dosya_no: string; yat_adi?: string | null; bildirim_tarihi: string | null; kisa_teknik_tanim: string | null; statu: string; kapanma_nedeni: string | null; raporlar: { kimlik: string; raporNo: string; tur: string }[] };

/** YG-095: aynı yatın önceki dosyaları ve onaylı teknik raporları. */
export function YatGecmisi({ dosya }: { dosya: string }) {
  const [l, setL] = useState<Gecmis[] | null>(null); const [m, setM] = useState('');
  return <Blok baslik="Yatın Onarım Geçmişi" sade>{m && <div className="not" role="status">{m}</div>}
    <button className="btn2 kucuk" onClick={() => void istek<Gecmis[]>(`/dosya/${dosya}/yat-gecmisi`).then(setL).catch((e) => setM(e.message))}>Geçmişi Göster</button>
    {l && <div className="ozet">{l.length === 0 && <div className="not">Bu yat için önceki dosya bulunmamaktadır.<div className="ilk-adim">İlk adım: Bu yat için kapanan dosyalar burada geçmiş olarak görünür.</div></div>}{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya No</th><th className="sut-dar">Bildirim Tarihi</th><th>Kısa Teknik Tanım</th><th className="sut-dar">Statü</th><th>Kapanma Nedeni</th><th>Raporlar</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Dosya No" className="sut-dar"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Bildirim Tarihi" className="sut-dar">{x.bildirim_tarihi ? x.bildirim_tarihi.split('-').reverse().join('.') : '—'}</td><td data-ad="Kısa Teknik Tanım">{(x.kisa_teknik_tanim ?? '').split(/\s·\s(?=(?:Bildirim Türü|Sigorta Durumu)\s*:)/u)[0] || '—' /* U2-041 (K41): iç ekler yazılmaz */}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${dosyaStatuRenk(x.statu)}`}>{x.statu}</em>{onaydaMi(x.statu) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Kapanma Nedeni">{x.kapanma_nedeni || '—'}</td><td data-ad="Raporlar">{x.raporlar.length ? x.raporlar.map((r) => r.raporNo).join(', ') : '—'}</td></tr>)}</tbody></STablo></div>}</div>}</Blok>;
}

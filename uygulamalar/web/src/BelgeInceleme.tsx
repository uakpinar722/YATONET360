import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type B = { kimlik: string; ad: string; belge_turu: string; bag_turu: string; inceleme_sonucu: string | null; inceleme_notu: string | null; gecerlilik_bitis: string | null };

/** YG-1440: teknik personel dosya ve yat belgelerini inceler, Uygun / Eksik işaretler. */
export function BelgeInceleme({ dosya }: { dosya: string }) {
  const [v, setV] = useState<{ teknik: boolean; belgeler: B[] } | null>(null); const [not, setNot] = useState<Record<string, string>>({}); const [gb, setGb] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>(`/dosya/${dosya}/belge-inceleme`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v?.teknik || !v.belgeler.length) return null;
  const isle = (b: string, sonuc: string) => void istek(`/dosya/${dosya}/belge/${b}/inceleme`, { sonuc, not: not[b] || undefined, gecerlilikBitis: gb[b] || undefined }).then(() => { setM('İnceleme kaydedildi.'); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Belge İncelemesi" /><div className="ozet">{m && <div className="not" role="status">{m}</div>}
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Belge</th><th className="sut-dar">Tür</th><th className="sut-dar">Bağ</th><th className="sut-dar">Sonuç</th><th>Not</th><th className="sut-dar">Geçerlilik</th><th>İnceleme</th></tr></thead>
    <tbody>{v.belgeler.map((b) => <tr key={b.kimlik}><td data-ad="Belge"><b>{b.ad}</b></td><td data-ad="Tür" className="sut-dar">{b.belge_turu}</td><td data-ad="Bağ" className="sut-dar">{b.bag_turu === 'Yat' ? 'Yat Kaydı' : 'Dosya'}</td><td data-ad="Sonuç" className="sut-dar"><em className={`rozet ${b.inceleme_sonucu === 'Uygun' ? 'yesil' : b.inceleme_sonucu === 'Eksik' ? 'kirmizi' : b.inceleme_sonucu ? 'lac' : 'sari'}`}>{b.inceleme_sonucu ?? 'İncelenmedi'}</em></td><td data-ad="Not">{b.inceleme_notu || '—'}</td><td data-ad="Geçerlilik" className="sut-dar">{b.gecerlilik_bitis ? b.gecerlilik_bitis.split('-').reverse().join('.') : '—'}</td><td data-ad="İnceleme">
      <span className="tam"><label htmlFor={`bi-${b.kimlik}`}>Not</label><input required id={`bi-${b.kimlik}`} value={not[b.kimlik] ?? ''} onChange={(e) => setNot({ ...not, [b.kimlik]: e.target.value })} />
        <label htmlFor={`bg-${b.kimlik}`}>Geçerlilik Bitişi (Varsa)</label><input id={`bg-${b.kimlik}`} type="date" value={gb[b.kimlik] ?? ''} onChange={(e) => setGb({ ...gb, [b.kimlik]: e.target.value })} />
        <button className="btn2 kucuk evet" onClick={() => isle(b.kimlik, 'Uygun')}>Belge Uygun</button><button className="btn hayir kucuk" disabled={!not[b.kimlik]?.trim()} onClick={() => isle(b.kimlik, 'Eksik')}>Belge Eksik</button></span></td></tr>)}</tbody></STablo></div></div></>;
}

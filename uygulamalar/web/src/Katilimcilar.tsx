import { useState } from 'react';
import { istek } from './api';
import { durumRenk } from './SiraliTablo';

type K = { kimlik: string; ad_soyad: string; katilim: string | null; vekil_durumu: string | null; vekil: string | null };

/** CEO 16.12.2026: toplantı kutusunda katılımcı sayısına basınca katılımcılar (katılım durumu ve vekiliyle) açılır; yeniden basınca kapanır. */
export function Katilimcilar({ toplanti, sayi }: { toplanti: string; sayi?: number }) {
  const [l, setL] = useState<K[] | null>(null); const [acik, setAcik] = useState(false); const [hata, setHata] = useState('');
  const ac = () => {
    if (acik) { setAcik(false); return; }
    setAcik(true); setHata('');
    if (!l) void istek<{ katilimcilar: K[] }>(`/toplanti/${toplanti}`).then((t) => setL(t.katilimcilar)).catch((e) => setHata((e as Error).message));
  };
  return <>
    <button type="button" className="lnk katilimci-ac" aria-expanded={acik} onClick={ac}>{sayi !== undefined ? `${sayi} Katılımcı` : 'Katılımcılar'} {acik ? '▴' : '▾'}</button>
    {acik && <div className="katilimci-liste">
      {hata && <div className="hata" role="alert">{hata}</div>}
      {!l && !hata && <div className="not">Yükleniyor…</div>}
      {l && l.length === 0 && <div className="not">Katılımcı eklenmemiş.</div>}
      {l && l.length > 0 && <ul>{l.map((k) => <li key={k.kimlik}><b>{k.ad_soyad}</b>
        {k.katilim ? <em className={`rozet ${durumRenk(k.katilim)}`}>{k.katilim}</em> : <span />}
        <span className="not">{k.vekil ? `Vekil: ${k.vekil}${k.vekil_durumu ? ` (${k.vekil_durumu})` : ''}` : ''}</span></li>)}</ul>}
    </div>}
  </>;
}

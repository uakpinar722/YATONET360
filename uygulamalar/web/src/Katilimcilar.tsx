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
    <button type="button" className={`katilimci-ac${acik ? ' acik' : ''}`} aria-expanded={acik} onClick={ac}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 0-3.9-4.9A4 4 0 0 1 16 11zM8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-7 1.7-7 4v3h14v-3c0-2.3-3.7-4-7-4zm8 0c-.4 0-.8 0-1.3.1 1.4.9 2.3 2.2 2.3 3.9v3h6v-3c0-2.3-3.7-4-7-4z" /></svg>
      <span>{sayi !== undefined ? `${sayi} Katılımcı` : 'Katılımcılar'}</span><span className="ka-ok" aria-hidden="true">{acik ? '▴' : '▾'}</span></button>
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

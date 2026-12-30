import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Talimat } from './BolumAciklama';

type S = { muhatap: string; sure_saat: string | null; dayanak: string | null };

/** YG-277, TZ-3: seçilen resmî muhatabın bildirim süresi; girilmemişse uyarı. Hukuk, Risk ve Uyum Direktörü süreyi ve dayanağını girer. */
export function ResmiBildirimSuresi({ muhatap }: { muhatap: string }) {
  const [v, setV] = useState<{ duzenler: boolean; sureler: S[] } | null>(null); const [f, setF] = useState({ saat: '', dayanak: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/acil/resmi-bildirim-sureleri').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  const s = v?.sureler.find((x) => x.muhatap === muhatap);
  if (!v || !s) return null;
  return <>
    {s.sure_saat ? <Aciklama>{`Resmî bildirim süresi: ${ay(String(s.sure_saat).replace('.', ','))} saat · Dayanak: ${ay(s.dayanak)}`}</Aciklama> : <div className="uyari">{muhatap} için resmî bildirim süresi parametresi bekleniyor (Hukuk, Risk ve Uyum Direktörü girer). Bildirim kaydını yine tutunuz.</div>}
    {v.duzenler && <details><summary>Süreyi Gir ({muhatap})</summary><Talimat b="Resmî Bildirim Süresi" />
      <div className="yan"><label htmlFor="rbs-s">Süre (Saat)</label><input id="rbs-s" inputMode="decimal" value={f.saat} onChange={(e) => setF({ ...f, saat: e.target.value })} />
      <label htmlFor="rbs-d">Mevzuat Dayanağı</label><input id="rbs-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} /></div>
      <button className="btn2 kucuk birincil" disabled={!f.saat || !f.dayanak.trim()} onClick={() => void istek('/acil/resmi-bildirim-suresi', { muhatap, saat: sayiOku(f.saat, false), dayanak: f.dayanak }).then(() => { setM('Süre kaydedildi.'); return yk(); }).catch((e) => setM(e.message))}>Kaydet</button>
      {m && <div className="not" role="status">{m}</div>}
    </details>}
  </>;
}

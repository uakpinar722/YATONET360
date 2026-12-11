import { useEffect, useState } from 'react';
import { heceli } from './hece';

type Rehber = { baslik: string; adimlar: string[]; web: string; guvenlik: string; yardim: string | null };

/** "iPhone / iPad: …" gibi kısa platform önekini ayırır; onaylı metin değişmez, yalnız önek kalın gösterilir. */
const onekAyir = (a: string): [string | null, string] => { const i = a.indexOf(': '); return i > 0 && i <= 18 ? [a.slice(0, i), a.slice(i + 2)] : [null, a]; };
const ADRES = /(https?:\/\/\S+?)(?=[\s,;]|$)/;

/** YG-491 (RHB-01): onaylı TR/EN kurulum rehberi. CEO 11.12.2026: sunuş yeniden düzenlendi; metinler iki yana yaslı, adres ve iletişim bilgileri ayrı satırda. */
export function KurulumRehberi({ dil, kapat }: { dil: 'tr' | 'en'; kapat: () => void }) {
  const [v, setV] = useState<Rehber | null>(null);
  useEffect(() => { void fetch(`/api/kurulum-rehberi?dil=${dil}`).then((r) => r.json()).then(setV).catch(() => setV(null)); }, [dil]);
  if (!v) return null;
  const [webOnce, adres, webSonra] = (() => { const m = v.web.match(ADRES); return m ? [v.web.slice(0, m.index), m[1]!, v.web.slice(m.index! + m[1]!.length)] : [v.web, null, '']; })();
  const yardim = v.yardim ? (() => { const i = v.yardim.indexOf(':'); return { et: v.yardim.slice(0, i), ogeler: v.yardim.slice(i + 1).replace(/\.\s*$/, '').split(' / ').map((x) => x.trim()).filter(Boolean) }; })() : null;
  return (
    <section className="rehber" lang={dil} data-t="kurulum-rehberi" aria-labelledby="rehber-baslik">
      <header className="rehber-bas">
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path d="M17 1H7a2 2 0 0 0-2 2v18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2zm0 18H7V5h10zm-4 3h-2v-1h2z" /></svg>
        <h2 id="rehber-baslik">{v.baslik}</h2>
      </header>
      <ol className="rehber-adim">
        {v.adimlar.map((a, n) => { const [onek, metin] = onekAyir(a); return (
          <li key={a}><span className="rehber-no" aria-hidden="true">{n + 1}</span><p>{onek && <b>{onek}: </b>}{heceli(metin, dil)}</p></li>); })}
      </ol>
      <div className="rehber-kutu"><p>{heceli(webOnce, dil)}{adres && <a className="rehber-adres" href={adres} target="_blank" rel="noreferrer">{adres.replace(/^https?:\/\//, '')}</a>}{heceli(webSonra, dil)}</p></div>
      {yardim && <div className="rehber-kutu rehber-yardim"><b>{yardim.et}</b>
        <span className="rehber-iletisim">{yardim.ogeler.map((x) => <a key={x} className="rehber-bag" href={x.includes('@') ? `mailto:${x}` : `tel:${x.replace(/\s/g, '')}`}>{x}</a>)}</span></div>}
      <div className="rehber-guvenlik" role="note">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5zm-1 15-4-4 1.41-1.41L11 13.17l5.59-5.59L18 9z" /></svg>
        <p>{heceli(v.guvenlik, dil)}</p>
      </div>
      <div className="rehber-son"><button type="button" className="btn2 kucuk" onClick={kapat}>{dil === 'tr' ? 'Kapat' : 'Close'}</button></div>
    </section>
  );
}

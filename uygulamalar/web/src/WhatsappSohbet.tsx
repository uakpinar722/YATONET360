import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

type Ileti = { zaman: string; yazan: string | null; metin: string };
type Aktarim = { kimlik: string; dosya_adi: string; mesaj_sayisi: number; ilk_zaman: string; son_zaman: string; zaman: string; aktaran: string; mesajlar: Ileti[] };
type Onizleme = { mesajSayisi: number; ilk: string; son: string; yazanlar: string[]; ornek: Ileti[] };
const tsi = (z: string) => new Date(z).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
const yerel = (z: string) => z.slice(0, 16).replace(/^(\d{4})-(\d{2})-(\d{2})T/, '$3.$2.$1 '); // dökümdeki telefon saati

/** YG-501: WhatsApp "Sohbeti dışa aktar" dökümü dosyaya aktarılır; yazan ve saat korunur. Dosya seç → Aktar (iki dokunuş). */
export function WhatsappSohbet({ dosya }: { dosya: string }) {
  const [l, setL] = useState<Aktarim[] | null>(null); const [f, setF] = useState<File | null>(null); const [on, setOn] = useState<Onizleme | null>(null);
  const [m, setM] = useState(''); const [acik, setAcik] = useState<string | null>(null);
  const yk = () => void istek<Aktarim[]>(`/dosya/${dosya}/whatsapp-sohbet`).then(setL).catch(() => setL(null));
  useEffect(yk, [dosya]);
  const gonder = async (x: File, onizleme: boolean) => {
    const r = await fetch(`/api/dosya/${dosya}/whatsapp-sohbet?${new URLSearchParams({ dosya: x.name, ...(onizleme ? { onizleme: '1' } : {}) })}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Yatonet': '1' }, body: x, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.hata ?? 'Döküm aktarılamadı.'); return j;
  };
  const sec = (x: File | undefined) => { setM(''); setOn(null); setF(x ?? null); if (x) gonder(x, true).then(setOn).catch((e) => setM((e as Error).message)); };
  const aktar = () => { if (f) gonder(f, false).then((r) => { setM(`${r.mesajSayisi} ileti dosyaya aktarıldı.`); setF(null); setOn(null); yk(); }).catch((e) => setM((e as Error).message)); };
  if (!l) return null;
  return <div>
    <Bolum b="WhatsApp Sohbeti" />
    <div className="not">WhatsApp'ta sohbeti açıp "Sohbeti dışa aktar" → "Medya olmadan" ile aldığınız .txt dosyasını seçiniz. Her iletinin yazanı ve saati korunur.</div>
    <label htmlFor={`wa-${dosya}`}>Sohbet Dökümü (.txt)</label><input id={`wa-${dosya}`} type="file" accept=".txt,text/plain" onChange={(e) => sec(e.target.files?.[0])} />
    {on && <div className="ozet">{on.mesajSayisi} ileti · {yerel(on.ilk)} – {yerel(on.son)} · {on.yazanlar.join(', ')}
      {on.ornek.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Yazan</th><th>İleti</th></tr></thead>
        <tbody>{on.ornek.map((x, i) => <tr key={i}><td data-ad="Zaman" className="sut-dar"><b>{yerel(x.zaman)}</b></td><td data-ad="Yazan">{x.yazan ?? 'WhatsApp'}</td><td data-ad="İleti">{x.metin.slice(0, 120)}</td></tr>)}</tbody></STablo></div>}
      <div className="dugmeler"><button className="btn" onClick={aktar}>Aktar</button></div></div>}
    {m && <div className="not" role="status">{m}</div>}
    {l.map((a) => <div className="ozet" key={a.kimlik}>
      <button className="btn2 kucuk" onClick={() => setAcik(acik === a.kimlik ? null : a.kimlik)}>{a.dosya_adi} · {a.mesaj_sayisi} ileti</button> {tsi(a.ilk_zaman)} – {tsi(a.son_zaman)} · Aktaran: {a.aktaran}
      {acik === a.kimlik && a.mesajlar.map((x, i) => <div key={i} style={{ whiteSpace: 'pre-wrap' }}>{tsi(x.zaman)} · <b>{x.yazan ?? 'WhatsApp'}</b>: {x.metin}</div>)}
    </div>)}
  </div>;
}

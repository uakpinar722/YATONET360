import { useEffect, useState } from 'react';
import { OnayaGonder } from './Dugme';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';

type Ileti = { kimlik: string; konu: string; metin_tr: string; metin_en: string | null; kanallar: string[]; durum: string; gonderim_zamani: string | null; giden: number; engellenen: number };

/** YG-559, YG-484: pazarlama iletisi; CEO onayından sonra yalnız ticari ileti onayı olanlara gider, onaysızlar engellenir; her iletide ret bağlantısı vardır. */
export function PazarlamaIletileri() {
  // BLD-K2 (CEO 22.12.2026): WhatsApp pazarlama kanalı, Meta onaylı pazarlama şablonu tanımlanana kadar seçilemez; açık kanalları sunucu bildirir.
  const [kn, setKn] = useState<{ kanallar: string[]; whatsappKapali: boolean }>({ kanallar: ['SMS', 'E-posta'], whatsappKapali: true });
  useEffect(() => { void istek<{ kanallar: string[]; whatsappKapali: boolean }>('/pazarlama-kanallari').then(setKn).catch(() => undefined); }, []);
  const [l, setL] = useState<Ileti[] | null>(null); const [f, setF] = useState({ konu: '', metinTr: '', metinEn: '', kanallar: [] as string[] }); const [m, setM] = useState('');
  const yk = () => void istek<Ileti[]>('/pazarlama-iletileri').then(setL).catch(() => setL(null));
  useEffect(yk, []);
  if (!l) return null;
  const is = (p: Promise<unknown>, t: (r: unknown) => string) => void p.then((r) => { setM(t(r)); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Pazarlama İletileri</span><span className="oz-ek">{l.length}</span></summary><Talimat b="Pazarlama İletileri" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <div className="not">İleti bulunmamaktadır.<div className="ilk-adim">İlk adım: İleti metnini yazıp CEO onayına gönderiniz; onaydan sonra yalnız ticari ileti onayı verenlere gider.</div></div> : l.map((x) => <div key={x.kimlik} className="kart">
      <div className="not">{x.konu} · {x.kanallar.join(', ')} · {x.durum}{x.durum === 'Gönderildi' ? ` · Giden ${x.giden} · Engellenen ${x.engellenen}` : ''}</div><div>{x.metin_tr}</div>
      {x.durum === 'Onaylandı' && <button type="button" className="btn2 kucuk birincil" onClick={() => is(istek(`/pazarlama-iletisi/${x.kimlik}/gonder`, {}), (r) => { const v = r as { kuyruk: number; engel: number }; return `${v.kuyruk} gönderim kuyruğa alındı; ${v.engel} onaysız gönderim engellendi.`; })}>Gönder</button>}</div>)}
    <Bolum b="Yeni İleti" />
    <label htmlFor="pz-k">Konu</label><input id="pz-k" value={f.konu} onChange={(e) => setF({ ...f, konu: e.target.value })} />
    <label htmlFor="pz-t">Türkçe Metin</label><textarea id="pz-t" maxLength={1000} value={f.metinTr} onChange={(e) => setF({ ...f, metinTr: e.target.value })} />
    <label htmlFor="pz-e">İngilizce Metin (Onaylı Çeviri)</label><textarea id="pz-e" maxLength={1000} value={f.metinEn} onChange={(e) => setF({ ...f, metinEn: e.target.value })} />
    {kn.kanallar.map((k) => <label key={k} className="kutu"><input type="checkbox" checked={f.kanallar.includes(k)} onChange={(e) => setF({ ...f, kanallar: e.target.checked ? [...f.kanallar, k] : f.kanallar.filter((x) => x !== k) })} /><span>{k}</span></label>)}
    {kn.whatsappKapali && <div className="not">WhatsApp pazarlama kanalı, Meta onaylı pazarlama şablonu tanımlanana kadar kapalıdır.</div>}
    <OnayaGonder rol="CEO" type="button" className="btn2 kucuk" disabled={f.konu.trim().length < 3 || f.metinTr.trim().length < 10 || !f.kanallar.length} onClick={() => is(istek('/pazarlama-iletisi', f), () => { setF({ konu: '', metinTr: '', metinEn: '', kanallar: [] }); return 'İleti CEO onayına gönderildi.'; })}>Onaya Gönder</OnayaGonder>
  </details>;
}

import { useEffect, useState } from 'react';
import { istek } from './api';
import { eur } from './bicim';
import { Bolum } from './BolumAciklama';

type T = { kimlik: string; talep_no: string; konu: string; durum: string; tedarikci: string | null; siparis_tutar_eur: string | null };

/** YG-1619: idari talep; ihtiyaç onayı silsileyle, parasal onay sipariş aşamasında. */
export function IdariTalep() {
  const [v, setV] = useState<{ sorumlu: boolean; acabilir?: boolean; limitler?: { tid: number | null; gmy: number | null }; talepler: T[] } | null>(null); const [f, setF] = useState({ konu: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/idari-talep').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  // IDT-1 (CEO 14.12.2026): CEO idari talep açmaz; kendisine gelenleri silsileyle (Onayınızı Bekleyenler) onaylar.
  if (v.acabilir === false && !v.sorumlu && v.talepler.length === 0) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="İdari Talepler" />{m && <div className="not" role="status">{m}</div>}
    {/* DNT-98: limitler Mali Parametreler'den gelir; metin parametreyle çelişmez. */}
    <div className="not">İhtiyaç onayı silsilenizde verilir; parasal onay sipariş aşamasında tutara göre verilir: {eur(v.limitler?.tid ?? 5000)}'ya kadar Ticari İşler Direktörü, {eur(v.limitler?.gmy ?? 10000)}'ya kadar Genel Müdür Yardımcısı, üzeri CEO.</div>
    {v.talepler.map((x) => { return <div className="soru" key={x.kimlik}><span>{x.talep_no} · {x.konu} · {x.durum}</span>
      </div>; })}
    {v.acabilir !== false && <><label htmlFor="it-k">Talep Konusu</label><input required id="it-k" value={f.konu} onChange={(e) => setF({ ...f, konu: e.target.value })} />
    <label htmlFor="it-g">Gerekçe</label><input required id="it-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    <button className="btn2 kucuk" disabled={!f.konu.trim() || !f.gerekce.trim()} onClick={() => is(istek('/idari-talep', f).then(() => setF({ konu: '', gerekce: '' })), 'Talep açıldı.')}>Talep Aç</button></>}</>;
}

import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Bolum } from './BolumAciklama';

const OLCUT = [['oncelik', 'Öncelik'], ['brans', 'Branş Sayısı'], ['kabulSinifi', 'Kabul Sınıfı'], ['tutarBandi', 'Tutar Bandı'], ['erisim', 'Erişim ve Lokasyon'], ['gizliHasar', 'Gizli Hasar']] as const;
type Duzey = 'Düşük' | 'Orta' | 'Yüksek';
type V = { katsayi: string; revize: boolean; girildi: boolean; oneri: { olcutler: Record<string, Duzey>; katsayi: number } | null; duzeyler: Duzey[] };
/** TN-3: katsayı = 0,8 + 0,1 × toplam puan (Düşük 0, Orta 1, Yüksek 2). */
const formul = (o: Record<string, string>) => Math.round((0.8 + 0.1 * OLCUT.reduce((t, [a]) => t + Math.max(0, ['Düşük', 'Orta', 'Yüksek'].indexOf(o[a] ?? 'Düşük')), 0)) * 100) / 100;
const iki = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2 });

/** YG-964, YG-965: Teknik Müdür zorluk katsayısını girer; gerekçeyle bir kez revize eder. */
export function ZorlukKatsayisi({ dosya }: { dosya: string }) {
  const [v, setV] = useState<V | null>(null); const [k, setK] = useState(''); const [o, setO] = useState<Record<string, string>>({}); const [g, setG] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<V>(`/dosya/${dosya}/zorluk`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  // TN-3: sistem önerisi ölçüt düzeylerini ve katsayıyı önceden doldurur; Teknik Müdür değiştirebilir.
  useEffect(() => { if (v?.oneri && !Object.keys(o).length) { setO(v.oneri.olcutler); setK(iki(v.oneri.katsayi)); } }, [v]);
  if (!v) return null;
  const f = formul(o); const farkli = k !== '' && Math.abs(sayiOku(k, false) - f) > 0.001;
  const kapali = v.girildi && v.revize;
  return <div className="blok"><Bolum b="Zorluk Katsayısı" ad={`Zorluk Katsayısı: ${Number(v.katsayi).toLocaleString('tr-TR', { minimumFractionDigits: 2 })}`} />{m && <div className="not" role="status">{m}</div>}
    {!kapali && <><label htmlFor="zk-k">Katsayı (0,8–2,0)</label><input required id="zk-k" inputMode="decimal" value={k} onChange={(e) => setK(e.target.value)} />
      {OLCUT.map(([a, et]) => <span key={a}><label htmlFor={`zk-${a}`}>{et}</label><select id={`zk-${a}`} value={o[a] ?? ''} onChange={(e) => { const y = { ...o, [a]: e.target.value }; setO(y); setK(iki(formul(y))); }}><option value="">Seçiniz</option>{v.duzeyler.map((d) => <option key={d}>{d}</option>)}</select></span>)}
      <Aciklama>{`Sistem önerisi: ${ay(v.oneri ? iki(v.oneri.katsayi) : '—')} · Seçilen düzeylere göre: ${ay(iki(f))} (Düşük 0, Orta 1, Yüksek 2 puan; katsayı = 0,80 + 0,10 × puan)`}</Aciklama>
      {(v.girildi || farkli) && <><label htmlFor="zk-g">{v.girildi ? 'Revize Gerekçesi' : 'Farklı Katsayı Gerekçesi'}</label><input id="zk-g" value={g} onChange={(e) => setG(e.target.value)} /></>}
      <button className="btn2 kucuk" disabled={!k} onClick={() => void istek(`/dosya/${dosya}/zorluk`, { katsayi: sayiOku(k, false), olcutler: o, gerekce: g || undefined }).then(() => { setM('Zorluk katsayısı kaydedildi.'); setK(''); setG(''); return yk(); }).catch((e) => setM(e.message))}>{v.girildi ? 'Revize Et' : 'Kaydet'}</button></>}</div>;
}

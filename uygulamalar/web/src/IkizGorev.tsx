import { useEffect, useState } from 'react';
import { istek } from './api';

type Atama = { kimlik: string; rol_adi: string; rol_sahibi_birim: string; atama_turu: string; ad_soyad: string; benim: boolean; baslangic: string; bagli: string | null };
type Devir = { kimlik: string; rol_adi: string; eski: string; yeni: string | null; neden: string; durum: string; kalem: number };
type V = { yonetici: boolean; uygular: boolean; atamalar: Atama[]; devirler: Devir[] };

/**
 * ROL-1, ROL-2 (CEO 10.12.2026): ikiz görev ve geçici vekille yürüyen roller. Kişi kendi rollerini, CEO, GMY ve Direktörler tamamını görür.
 * Rolün asıl sahibi atanınca ikiz görev kendiliğinden kapanır; açık işler "Rol Devri" göreviyle aktarılır.
 */
export function IkizGorevler() {
  const [v, setV] = useState<V | null>(null); const [m, setM] = useState('');
  const yk = () => istek<V>('/ikiz-gorev').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v || (!v.atamalar.length && !v.devirler.length && !v.uygular)) return null;
  const uygula = () => void istek<{ atanan: string[]; atlanan: string[]; eksikKisi: string[] }>('/ikiz-gorev/uygula', {}).then((r) => {
    setM(`${r.atanan.length} rol atandı, ${r.atlanan.length} rol atlandı.${r.eksikKisi.length ? ` Sahibi bulunamayan asıl rol: ${r.eksikKisi.join(', ')}` : ''}`); void yk();
  }).catch((e: Error) => setM(e.message));
  return <details open={v.atamalar.some((a) => a.benim)}><summary>İkiz Görevler{v.atamalar.length ? ` · ${v.atamalar.length}` : ''}</summary>
    {m && <div className="not" role="status">{m}</div>}
    <div className="not">Geçici Vekil ve İkiz Görev rolleri, rolün asıl sahibi atanınca kendiliğinden kapanır; açık işler Rol Devri göreviyle aktarılır.</div>
    {v.atamalar.map((a) => <div className="soru" key={a.kimlik}><span>{v.yonetici ? `${a.ad_soyad} · ` : ''}{a.rol_adi} · {a.atama_turu}{a.bagli ? ` · Bağlı: ${a.bagli}` : ''}</span></div>)}
    {v.devirler.length > 0 && <><div className="bolum">Rol Devirleri</div>
      {v.devirler.map((d) => <div className="soru" key={d.kimlik}><span>{d.rol_adi} · {d.eski} → {d.yeni ?? '---'} · {d.durum}{d.kalem ? ` · ${d.kalem} açık kalem` : ''}</span></div>)}</>}
    {v.uygular && <button className="btn2 kucuk" onClick={uygula}>İkiz Görev Planını Uygula</button>}
  </details>;
}

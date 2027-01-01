import { useEffect, useState } from 'react';
import { istek } from './api';

type R = { e_posta: string; rol_adi: string; birim: string | null };

/**
 * RL-1 (CEO 16.12.2026): deneme ortamında üst satırda "Rolü Önizle" seçimi; seçilen rolün tek rollü önizleme hesabına geçilir ve ekran yalnız o rolün gördüğü gibi açılır.
 * Yalnız deneme hesabıyla oturum açıkken ve deneme ortamında görünür (sunucu başka durumda 404 döner).
 */
export function RolOnizleme() {
  const [v, setV] = useState<{ roller: R[]; onizlemede: boolean } | null>(null); const [hata, setHata] = useState('');
  useEffect(() => { void istek<{ roller: R[]; onizlemede: boolean }>('/deneme/roller').then(setV).catch(() => setV(null)); }, []);
  if (!v?.roller.length) return null;
  const birimler = [...new Set(v.roller.map((x) => x.birim ?? 'Diğer'))];
  const sec = (e: string) => { if (!e) return; setHata(''); void istek('/deneme/rol-onizle', { eposta: e }).then(() => window.location.reload()).catch((x) => setHata((x as Error).message)); };
  // K34: telefonda seçim kutusu "R(" diye kesiliyordu; dar ekranda göz simgesine iner, seçim kutusu simgenin üstünde görünmez durur (dokununca liste açılır).
  return <span className="rol-onizle" title={hata || (v.onizlemede ? 'Başka Rolü Önizle' : 'Rolü Önizle')}>
    <svg className="ro-simge" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="3.2" fill="currentColor" /></svg>
    <label htmlFor="rol-onizle" className="gizli">Rolü Önizle</label>
    <select id="rol-onizle" value="" onChange={(e) => sec(e.target.value)} title={hata || undefined}>
      <option value="">{v.onizlemede ? 'Başka Rolü Önizle' : 'Rolü Önizle'}</option>
      {birimler.map((b) => <optgroup key={b} label={b}>{v.roller.filter((x) => (x.birim ?? 'Diğer') === b).map((x) => <option key={x.e_posta} value={x.e_posta}>{x.rol_adi}</option>)}</optgroup>)}
    </select>
  </span>;
}

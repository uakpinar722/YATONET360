import { useEffect, useState } from 'react';
import { bekleyenDinle } from './api';

/** YG-1634: işlem 5 saniyeyi aşarsa logo sıfırdan çizilerek gelir; bitince kapanır, altında hiç çıkmaz. */
export function Bekleme() {
  const [acik, setAcik] = useState(false);
  useEffect(() => {
    let z: number | undefined;
    return bekleyenDinle((n) => {
      if (n > 0 && z === undefined) z = window.setTimeout(() => setAcik(true), 5000);
      if (n === 0) { if (z !== undefined) { clearTimeout(z); z = undefined; } setAcik(false); }
    });
  }, []);
  const [yukleme, setYukleme] = useState(''); // YG-496: parçalı yüklemenin ilerlemesi ve Wi-Fi beklemesi
  useEffect(() => { const d = (e: Event) => setYukleme(String((e as CustomEvent).detail ?? '')); window.addEventListener('yukleme-durumu', d); return () => window.removeEventListener('yukleme-durumu', d); }, []);
  if (yukleme) return <div className="not" role="status" style={{ position: "fixed", bottom: 12, left: 16, right: 16, zIndex: 50 }}>{yukleme}</div>;
  if (!acik) return null;
  return <div className="bekleme" role="status" aria-label="İşlem sürüyor"><img src="/lgm_yatay_tr.png" alt="" /></div>;
}

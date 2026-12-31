import { useEffect, useRef } from 'react';

/**
 * CEO 30.12.2026: üstteki "Geri" düğmesi yalnız bir adım geri gider. Sayfa içinde bir ayrıntı (dosya, iş emri, ihbar, toplantı vb.) açıksa önce o kapanır,
 * sayfa değişmez. Panel "Geri"ye basılınca iptal edilebilir 'ayrinti-geri' olayı yayar; açık ayrıntılar yığında tutulur ve yalnız en son açılan kapanır
 * (iç içe ayrıntıda her basış bir katman geri gider).
 */
const yigin: { kapat: () => void }[] = [];
if (typeof window !== 'undefined') {
  window.addEventListener('ayrinti-geri', (e) => {
    const ust = yigin[yigin.length - 1];
    if (!ust) return;
    e.preventDefault(); ust.kapat();
  });
}

export function useGeriYakala(acik: boolean, kapat: () => void) {
  const fn = useRef(kapat); fn.current = kapat;
  useEffect(() => {
    if (!acik) return;
    const kayit = { kapat: () => fn.current() };
    yigin.push(kayit);
    return () => { const i = yigin.lastIndexOf(kayit); if (i >= 0) yigin.splice(i, 1); };
  }, [acik]);
}

/** Panel tarafı: açık ayrıntı olayı yakaladıysa false döner (sayfa değişmez). */
export const ayrintiGeri = () => window.dispatchEvent(new Event('ayrinti-geri', { cancelable: true }));

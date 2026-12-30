import { useEffect } from 'react';

/**
 * CEO 30.12.2026: üstteki "Geri" düğmesi yalnız bir adım geri gider. Sayfa içinde bir ayrıntı (toplantı, kayıt vb.) açıksa önce o kapanır,
 * sayfa değişmez. Panel "Geri"ye basılınca iptal edilebilir 'ayrinti-geri' olayı yayar; açık ayrıntısı olan ekran olayı yakalayıp kendini kapatır.
 */
export function useGeriYakala(acik: boolean, kapat: () => void) {
  useEffect(() => {
    if (!acik) return;
    const f = (e: Event) => { e.preventDefault(); kapat(); };
    window.addEventListener('ayrinti-geri', f);
    return () => window.removeEventListener('ayrinti-geri', f);
  }, [acik, kapat]);
}

/** Panel tarafı: açık ayrıntı olayı yakaladıysa false döner (sayfa değişmez). */
export const ayrintiGeri = () => window.dispatchEvent(new Event('ayrinti-geri', { cancelable: true }));

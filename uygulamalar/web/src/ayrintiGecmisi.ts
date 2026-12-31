import { useEffect, useRef } from 'react';
import { useGeriYakala } from './geriYakala';

/**
 * TST2-08 (29.12.2026): dosya ve iş emri ayrıntısının açılışı tarayıcı geçmişine yazılır. Tarayıcının Geri düğmesi ayrıntıyı kapatıp listeye döner,
 * İleri yeniden açar. anahtar: geçmiş kaydındaki alan adı (ör. "dosya", "isEmri"). Sayfa geçmişi (Panel) aynı kayıtta tutulur; burada yalnız alan eklenir.
 * TST2-09: menüden aynı sayfaya basılınca "ayrinti-kapat" olayı yayınlanır; açık ayrıntı kapanır.
 */
export function useAyrintiGecmisi(anahtar: string, acik: string | null, ac: (id: string) => void, kapat: () => void): void {
  const onceki = useRef<string | null>(acik); const popta = useRef(false);
  const fn = useRef({ ac, kapat }); fn.current = { ac, kapat };
  useGeriYakala(Boolean(acik), () => fn.current.kapat()); // CEO 30.12.2026: Panel Geri önce açık ayrıntıyı kapatır
  useEffect(() => {
    if (popta.current) { popta.current = false; onceki.current = acik; return; }
    if (acik && acik !== onceki.current) {
      try { history.pushState({ ...(history.state ?? {}), [anahtar]: acik }, ''); } catch { /* geçmiş kapalı */ }
    }
    onceki.current = acik;
  }, [acik, anahtar]);
  useEffect(() => {
    const f = (e: PopStateEvent) => {
      const id = ((e.state ?? {}) as Record<string, unknown>)[anahtar] as string | undefined ?? null;
      if (id === onceki.current) return;
      popta.current = true;
      if (id) fn.current.ac(id); else fn.current.kapat();
    };
    const k = () => { if (onceki.current) fn.current.kapat(); };
    window.addEventListener('popstate', f); window.addEventListener('ayrinti-kapat', k);
    return () => { window.removeEventListener('popstate', f); window.removeEventListener('ayrinti-kapat', k); };
  }, [anahtar]);
}

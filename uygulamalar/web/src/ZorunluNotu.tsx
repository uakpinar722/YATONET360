import { useEffect, useRef, useState } from 'react';
import { Aciklama } from './Aciklama';

/**
 * ZOR-2 (CEO 30.12.2026): kırmızı * işaretinin anlamı "* işaretli alanlar zorunludur." cümlesiyle yazılır (Aciklama biçiminde, kutunun başında).
 * Kendiliğinden çalışır: bulunduğu kutuda (üst öğe) zorunlu etiket (label + [required] veya Zorunlu yıldızı) varsa uygun sayılır, yoksa hiçbir şey çizmez.
 * Kutu içinde kendi notu olan alt kutunun alanları üst kutuya sayılmaz. Talimat (her kutudaki ?) ve Blok bileşenleri bunu kendiliğinden taşır.
 * ZOR-3 (uygulayıcı bildirimi, 01.01.2027): not SAYFADA BİR KEZ görünür. Uygun notlar arasında belge sırasındaki ilki çizilir, diğerleri boş kalır
 * (firma sayfası ve dosya ayrıntısı gibi çok kutulu sayfalarda her kutuda tekrar etmez). Bir not uygunluğunu değiştirince diğerleri yeniden bakar.
 */
const SECICI = 'label + :is(input, select, textarea)[required], .zorunlu-yildiz';
const OLAY = 'zorunlu-notu-degisti';
export function ZorunluNotu({ metin = '* işaretli alanlar zorunludur.' }: { metin?: string }) {
  const ref = useRef<HTMLDivElement>(null); const [goster, setGoster] = useState(false);
  useEffect(() => {
    const not = ref.current; const kap = not?.parentElement; if (!not || !kap) return;
    kap.setAttribute('data-zk', '1');
    const sirala = () => {
      // Sayfadaki uygun notlardan belge sırasında ilki olan çizilir.
      const ilk = [...document.querySelectorAll('.zorunlu-notu[data-uygun="1"]')].find((x) => !x.closest('details:not([open])')); // kapalı kutudaki not sayılmaz
      setGoster(ilk === not);
    };
    const bak = () => {
      const kilk = kap.querySelector(':scope > .zorunlu-notu');
      const uygun = kilk === not && [...kap.querySelectorAll(SECICI)].some((el) => el.parentElement?.closest('[data-zk]') === kap && !el.closest('.zorunlu-notu'));
      const once = not.getAttribute('data-uygun') === '1';
      if (uygun !== once) { if (uygun) not.setAttribute('data-uygun', '1'); else not.removeAttribute('data-uygun'); window.dispatchEvent(new Event(OLAY)); }
      sirala();
    };
    bak();
    const mo = new MutationObserver(bak); mo.observe(kap, { childList: true, subtree: true, attributes: true, attributeFilter: ['required', 'data-zk'] });
    window.addEventListener(OLAY, sirala); document.addEventListener('toggle', sirala, true);
    return () => { mo.disconnect(); window.removeEventListener(OLAY, sirala); document.removeEventListener('toggle', sirala, true); kap.removeAttribute('data-zk'); if (not.getAttribute('data-uygun') === '1') { not.removeAttribute('data-uygun'); window.dispatchEvent(new Event(OLAY)); } };
  }, []);
  return <div ref={ref} className="zorunlu-notu">{goster && <Aciklama etiket="Not">{metin}</Aciklama>}</div>;
}

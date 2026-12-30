import { useEffect, useRef, useState } from 'react';
import { Aciklama } from './Aciklama';

/**
 * ZOR-2 (CEO 30.12.2026): kırmızı * işaretinin anlamı her form bloğunda bir kez yazılır: "* işaretli alanlar zorunludur." (Aciklama biçiminde, bloğun başında).
 * Kendiliğinden çalışır: bulunduğu kutuda (üst öğe) zorunlu etiket (label + [required] veya Zorunlu yıldızı) varsa görünür, yoksa hiçbir şey çizmez.
 * Kutu içinde kendi notu olan alt kutunun alanları üst kutuya sayılmaz; böylece aynı ekranda not tekrarlanmaz ve koşullu zorunlulukta (ör. Teknik Uzman ataması
 * için gerekli Boy ve Gövde) alt kutunun kendi cümlesi geçerli olur. Talimat (her kutudaki ?) ve Blok bileşenleri bunu kendiliğinden taşır.
 */
const SECICI = 'label + :is(input, select, textarea)[required], .zorunlu-yildiz';
export function ZorunluNotu({ metin = '* işaretli alanlar zorunludur.' }: { metin?: string }) {
  const ref = useRef<HTMLDivElement>(null); const [goster, setGoster] = useState(false);
  useEffect(() => {
    const kap = ref.current?.parentElement; if (!kap) return;
    kap.setAttribute('data-zk', '1');
    const bak = () => {
      // Bu kutuda başka (önceki) bir not varsa yalnız ilki çizilir.
      const ilk = kap.querySelector(':scope > .zorunlu-notu');
      setGoster(ilk === ref.current && [...kap.querySelectorAll(SECICI)].some((el) => el.parentElement?.closest('[data-zk]') === kap && !el.closest('.zorunlu-notu')));
    };
    bak();
    const mo = new MutationObserver(bak); mo.observe(kap, { childList: true, subtree: true, attributes: true, attributeFilter: ['required', 'data-zk'] });
    return () => { mo.disconnect(); kap.removeAttribute('data-zk'); };
  }, []);
  return <div ref={ref} className="zorunlu-notu">{goster && <Aciklama etiket="Not">{metin}</Aciklama>}</div>;
}

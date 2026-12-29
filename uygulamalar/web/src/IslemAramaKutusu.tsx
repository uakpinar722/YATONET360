import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { istek } from './api';
import { SoruIpucu } from './BolumAciklama';
import { eur } from './bicim';

/** Arama sonucu. kod yalnız seçimin kimliğidir, ekranda gösterilmez; LGM'de alt_brans küçük gri yazıyla, firmada fiyat aralığı görünür (FKL-K5). */
export type IslemSonucu = { kod: string; islem: string; birim: string; alt_brans?: string; sik?: number; bandAlt?: number | null; bandUst?: number | null };

const IPUCU_LGM = 'Yapılacak işi kendi kelimelerinizle yazınız; kelimelerin sırası, kısaltma ve Türkçe harf farkı önemli değildir (Örnek: "perv sök"). Kartela kodunu da yazabilirsiniz. Listeden seçerseniz açıklama ve birim kartelaya bağlanır; kartelada yoksa yazdığınız metin "Kartelada Yok" satırı olur.';
const IPUCU_FIRMA = 'Yapılacak işi kendi kelimelerinizle yazınız; kelimelerin sırası, kısaltma ve Türkçe harf farkı önemli değildir (Örnek: "perv sök"). Listede işlemin birimi ve fiyat aralığı görünür. Kartelada yoksa Diğer (Kartelada Yok) ile ekleyiniz.';

/**
 * ISA-1 (CEO 29.12.2026): tek akıllı işlem arama kutusu. 2 harften sonra 250 ms beklemeyle öneri; kendi açılır listesi (datalist değil), ok tuşları, Enter, Esc
 * ve dokunma; ARIA combobox/listbox. Firma: /firma-portal/is-emri/:id/kartela (fiyat aralığı; kod ve branş yok). LGM: /kartela/ara (branş küçük gri yazı; kod
 * gösterilmez, kodla da aranır). Seçim sec() ile bildirilir; serbest metin deger/degis ile üst bileşende kalır.
 */
export function IslemAramaKutusu({ id, etiket, deger, degis, sec, firmaIsEmri, temizle = false, yerTutucu }: {
  id: string; etiket: string; deger: string; degis: (metin: string) => void; sec: (k: IslemSonucu) => void;
  /** Verilirse firma araması (fiyat aralığıyla); verilmezse LGM araması. */ firmaIsEmri?: string;
  /** Seçimden sonra kutu boşalır (firma kalem ekleme). */ temizle?: boolean; yerTutucu?: string;
}) {
  const [l, setL] = useState<IslemSonucu[]>([]); const [acik, setAcik] = useState(false); const [etkin, setEtkin] = useState(-1);
  const yazdi = useRef(false); const liste = `${useId()}-liste`;
  useEffect(() => {
    const q = deger.trim();
    if (q.length < 2 || !yazdi.current) { setL([]); setAcik(false); return; }
    const u = firmaIsEmri ? `/firma-portal/is-emri/${firmaIsEmri}/kartela?q=${encodeURIComponent(q)}` : `/kartela/ara?q=${encodeURIComponent(q)}`;
    const t = setTimeout(() => { void istek<IslemSonucu[]>(u).then((r) => { setL(r); setAcik(true); setEtkin(r.length ? 0 : -1); }).catch(() => setL([])); }, 250);
    return () => clearTimeout(t);
  }, [deger, firmaIsEmri]);
  const sec2 = (k: IslemSonucu) => { yazdi.current = false; setAcik(false); setL([]); setEtkin(-1); degis(temizle ? '' : k.islem); sec(k); };
  const tus = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { setAcik(false); return; }
    if (!acik || !l.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setEtkin((n) => (n + 1) % l.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setEtkin((n) => (n <= 0 ? l.length - 1 : n - 1)); }
    else if (e.key === 'Enter' && etkin >= 0 && l[etkin]) { e.preventDefault(); sec2(l[etkin]!); }
  };
  const aralik = (x: IslemSonucu) => (x.bandAlt != null && x.bandUst != null ? `Fiyat aralığı: ${eur(x.bandAlt)} – ${eur(x.bandUst)} / ${x.birim}` : '');
  return <div className="iak">
    <label htmlFor={id}>{etiket} <SoruIpucu metin={firmaIsEmri ? IPUCU_FIRMA : IPUCU_LGM} etiket="Arama Nasıl Yapılır" /></label>
    <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={acik && l.length > 0} aria-controls={liste} aria-activedescendant={acik && etkin >= 0 ? `${liste}-${etkin}` : undefined}
      autoComplete="off" placeholder={yerTutucu ?? 'İşlemi Yazınız (Örnek: Perv Sök)'} value={deger} onKeyDown={tus}
      onChange={(e) => { yazdi.current = true; degis(e.target.value); }} onBlur={() => setTimeout(() => setAcik(false), 150)} onFocus={() => { if (l.length) setAcik(true); }} />
    {acik && l.length > 0 && <ul className="iak-liste" id={liste} role="listbox" aria-label={`${etiket} Önerileri`}>
      {l.map((x, n) => <li key={x.kod} id={`${liste}-${n}`} role="option" aria-selected={n === etkin} className={`iak-oge${n === etkin ? ' etkin' : ''}`}
        onMouseDown={(e) => e.preventDefault()} onClick={() => sec2(x)} onMouseEnter={() => setEtkin(n)}>
        <b>{x.islem}</b><span className="iak-birim">{firmaIsEmri ? (aralik(x) || x.birim) : x.birim}</span>
        {!firmaIsEmri && x.alt_brans && <small className="iak-brans">{x.alt_brans}{x.sik ? ' · sık kullanılan' : ''}</small>}
      </li>)}
    </ul>}
    {acik && deger.trim().length >= 2 && l.length === 0 && <div className="not">Kartelada bulunamadı; yazdığınız metin Kartelada Yok satırı olarak eklenebilir.</div>}
  </div>;
}

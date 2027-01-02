import { useEffect, useId, useRef, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { SoruIpucu } from './BolumAciklama';
import { eur } from './bicim';
import { useSecimKutusu } from './secimKutusu';

/** Arama sonucu. kod yalnız seçimin kimliğidir, ekranda gösterilmez; LGM'de alt_brans küçük gri yazıyla, firmada fiyat aralığı görünür (FKL-K5). */
export type IslemSonucu = { kod: string; islem: string; birim: string; alt_brans?: string; sik?: number; bandAlt?: number | null; bandUst?: number | null };

const IPUCU_LGM = 'Yapılacak işi kendi kelimelerinizle yazınız; kelimelerin sırası, kısaltma ve Türkçe harf farkı önemli değildir (Örnek: "perv sök"). Kartela kodunu da yazabilirsiniz. Listeden seçerseniz açıklama ve birim kartelaya bağlanır; kartelada yoksa yazdığınız metin "Kartelada Yok" satırı olur.';
/** U2-014 (K37): kartela koduna benzeyen metin (ör. BOYA-01.01.03-03). */
const KOD_GIBI = /^[A-ZÇĞİÖŞÜ]{2,}-?\d{2}[.\d-]*$/iu;
const IPUCU_FIRMA = 'Yapılacak işi kendi kelimelerinizle yazınız; kelimelerin sırası, kısaltma ve Türkçe harf farkı önemli değildir (Örnek: "perv sök"). Listede işlemin birimi ve fiyat aralığı görünür. Kartelada yoksa Diğer (Kartelada Yok) ile ekleyiniz.';

/**
 * ISA-1 (CEO 29.12.2026): tek akıllı işlem arama kutusu. 2 harften sonra 250 ms beklemeyle öneri; kendi açılır listesi (datalist değil), ok tuşları, Enter, Esc
 * ve dokunma; ARIA combobox/listbox. Firma: /firma-portal/is-emri/:id/kartela (fiyat aralığı; kod ve branş yok). LGM: /kartela/ara (branş küçük gri yazı; kod
 * gösterilmez, kodla da aranır). Seçim sec() ile bildirilir; serbest metin deger/degis ile üst bileşende kalır.
 */
export function IslemAramaKutusu({ id, etiket, deger, degis, sec, firmaIsEmri, temizle = false, yerTutucu, serbest = false }: {
  id: string; etiket: string; deger: string; degis: (metin: string) => void; sec: (k: IslemSonucu) => void;
  /** Verilirse firma araması (fiyat aralığıyla); verilmezse LGM araması. */ firmaIsEmri?: string;
  /** Seçimden sonra kutu boşalır (firma kalem ekleme). */ temizle?: boolean; yerTutucu?: string;
  /** ARM-1: yazılan metin "Kartelada Yok" satırı olarak kullanılabilir (açık yol); verilmezse seçimsiz çıkışta metin temizlenir. */ serbest?: boolean;
}) {
  const [l, setL] = useState<IslemSonucu[]>([]); const [gecerli, setGecerli] = useState('');
  const yazdi = useRef(false); const liste = `${useId()}-liste`;
  useEffect(() => {
    const q = deger.trim();
    if (q.length < 2 || !yazdi.current) { setL([]); sk.setAcik(false); return; }
    const u = firmaIsEmri ? `/firma-portal/is-emri/${firmaIsEmri}/kartela?q=${encodeURIComponent(q)}` : `/kartela/ara?q=${encodeURIComponent(q)}`;
    const t = setTimeout(() => { void istek<IslemSonucu[]>(u).then((r) => { setL(r); sk.setAcik(true); setEtkin(r.length ? 0 : -1); }).catch(() => setL([])); }, 250);
    return () => clearTimeout(t);
  }, [deger, firmaIsEmri]);
  // ARM-1 (CEO 30.12.2026): ortak seçim kutusu davranışı; seçimsiz çıkışta (odak kaybı, Esc) metin temizlenir veya son seçim geri gelir, tek tam eşleşme kendiliğinden seçilir.
  const sk = useSecimKutusu({ secenekler: l, ad: (x) => x.islem, metin: deger, gecerli, metinDegis: degis, serbest, temizle: () => setGecerli(''),
    sec: (k) => { yazdi.current = false; setL([]); if (temizle) { degis(''); setGecerli(''); } else setGecerli(k.islem); sec(k); } });
  const acik = sk.acik, etkin = sk.etkin, setEtkin = sk.setEtkin; const sec2 = sk.sec;
  const tus = sk.onKeyDown;
  const aralik = (x: IslemSonucu) => (x.bandAlt != null && x.bandUst != null ? `Fiyat aralığı: ${eur(x.bandAlt)} – ${eur(x.bandUst)} / ${x.birim}` : '');
  return <div className="iak" onBlur={sk.kokBlur}>
    <label htmlFor={id}>{etiket} <SoruIpucu metin={firmaIsEmri ? IPUCU_FIRMA : IPUCU_LGM} etiket="Arama Nasıl Yapılır" /></label>
    <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={acik && l.length > 0} aria-controls={liste} aria-activedescendant={acik && etkin >= 0 ? `${liste}-${etkin}` : undefined}
      autoComplete="off" placeholder={yerTutucu ?? 'İşlemi Yazınız (Örnek: Perv Sök)'} value={deger} onKeyDown={tus}
      onChange={(e) => { yazdi.current = true; degis(e.target.value); }} onFocus={() => { if (l.length) sk.setAcik(true); }} />
    {acik && l.length > 0 && <ul className="iak-liste" id={liste} role="listbox" aria-label={`${etiket} Önerileri`}>
      {l.map((x, n) => <li key={x.kod} id={`${liste}-${n}`} role="option" aria-selected={n === etkin} className={`iak-oge${n === etkin ? ' etkin' : ''}`}
        onMouseDown={(e) => e.preventDefault()} onClick={() => sec2(x)} tabIndex={-1} onMouseEnter={() => setEtkin(n)}>
        <b>{x.islem}</b><span className="iak-birim">{firmaIsEmri ? (aralik(x) || x.birim) : x.birim}</span>
        {!firmaIsEmri && x.alt_brans && <small className="iak-brans">{x.alt_brans}{x.sik ? ' · sık kullanılan' : ''}</small>}
      </li>)}
    </ul>}
    {/* U2-014 (K37): firmada kodla arama yoktur (FKL-K5); kod yazılırsa bant dışı kaleme yönlendirmek yerine işin adıyla aranması rica edilir. */}
    {acik && deger.trim().length >= 2 && l.length === 0 && (firmaIsEmri && KOD_GIBI.test(deger.trim()) ? <div className="uyari" role="note">Kartelada kodla arama yapılmamaktadır. Lütfen işin adını yazarak arayınız (Örnek: eski boya sökümü); işlem listede çıkar.</div>
      : <Aciklama>{`Kartelada bulunamadı; ${ay(serbest ? 'yazdığınız metin Kartelada Yok satırı olarak eklenebilir.' : 'Diğer (Kartelada Yok) ile ekleyiniz.')}`}</Aciklama>)}
  </div>;
}

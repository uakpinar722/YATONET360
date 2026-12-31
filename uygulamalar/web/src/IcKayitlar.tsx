import { Blok } from './SiradakiAdim';
import { useEffect, useState } from 'react';
import { istek } from './api';

type Kayit = { tur: string; kod: string; nesne: string; etiket: string; zaman: string };

/**
 * YG-1364: iç kayıtlar (Hasar İhbar ve İlk Kayıt, Ön Değerlendirme Raporu, Değişiklik Kaydı) ayrı belge olarak açılmaz; dosya ekranında listelenir.
 * A4 çıktı yalnız istenince (arşiv, denetim veya talep) üretilir ve dosyaya eklenmez; arşiv devrinde resmî sürüm olarak bağlanır.
 */
export function IcKayitlar({ dosya }: { dosya: string }) {
  const [l, setL] = useState<Kayit[] | null>(null);
  useEffect(() => { void istek<Kayit[]>(`/dosya/${dosya}/ic-kayitlar`).then(setL).catch(() => setL(null)); }, [dosya]);
  if (!l || l.length === 0) return null;
  // BLS-1 (CEO 31.12.2026): satır kart görünümünde: solda belge adı kalın, altında küçük gri "kod · (sürüm/no) · tarih"; en sağda PDF simgeli "A4 Çıktı".
  // Dosya no sayfada zaten yazdığı için satırda tekrar edilmez.
  return <Blok baslik="İç Kayıtlar" sade><ul className="belge-kartlar">
    {l.map((k) => { const alt = [k.kod, /^LGM-\d{4}-\d{2}-\d{4}$/.test(k.etiket) ? null : k.etiket, k.zaman ? new Date(k.zaman).toLocaleDateString('tr-TR') : null].filter(Boolean).join(' · ');
      return <li key={`${k.kod}-${k.nesne}`} className="belge-kart"><div className="bk-govde"><b className="bk-ad">{k.tur}</b><small className="bk-alt">{alt}</small></div>
        <div className="bk-islem"><a className="bk-dugme bk-pdf" href={`/api/dosya/${dosya}/ic-kayit/${k.kod}/${k.nesne}`} target="_blank" rel="noreferrer" title="A4 çıktıyı yeni sekmede PDF olarak açar"><PdfMini /><span>A4 Çıktı</span></a></div></li>; })}
  </ul></Blok>;
}

/** BLS-1: satır içi küçük PDF simgesi (IndirmeIzgara BelgeSimge ile aynı renk ve biçim). */
export function PdfMini() {
  return <svg className="bk-simge" width="14" height="17" viewBox="0 0 30 36" aria-hidden="true"><path d="M3 1h17l7 7v25a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z" fill="#fff" stroke="currentColor" strokeWidth="2.4" /><rect x="3" y="18" width="24" height="12" rx="2" fill="currentColor" /></svg>;
}

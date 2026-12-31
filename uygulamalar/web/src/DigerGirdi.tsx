import { digerEksik } from './bicim';
import { EksikSatiri } from './Eksik';

/**
 * DGR-1 (CEO 30.12.2026, #3b): açılır listede "Diğer" seçilince hemen altında zorunlu açıklama kutusu açılır (3–60 karakter);
 * boş veya kısa kaldıkça eksik satırı görünür. Diğer dışındaki seçimde hiçbir şey çizilmez. Örnek: Duyuru Şeridi (0699).
 */
export function DigerGirdi({ id, secim, deger, degis, ad, satirsiz }: { id: string; secim: string | null | undefined; deger: string; degis: (v: string) => void; ad: string; /** Formun kendi eksik satırı varsa (eksik oraya eklenir) */ satirsiz?: boolean }) {
  if (secim !== 'Diğer') return null;
  return <>
    <label htmlFor={id}>{ad} (Diğer)</label>
    <input id={id} required maxLength={60} placeholder="Kısaca yazınız (3–60 karakter)" value={deger} onChange={(e) => degis(e.target.value)} />
    {!satirsiz && digerEksik(secim, deger) && <EksikSatiri eylem="Kaydedilemez" eksik={[`${ad} (Diğer) açıklaması`]} />}
  </>;
}

import type { ReactNode } from 'react';

/**
 * DRM-1 A (CEO 30.12.2026): programın ortak durum satırı. Dört tür:
 * - tamam: yeşil, ✓; kullanıcının yapacağı bir şey yok.
 * - bilgi: soğuk mavi-gri, ⓘ, BİLGİ etiketi ve isteğe bağlı "· İşlem: <rol>"; yalnız bilgi, işlem başka yerde (ESK-1 A).
 * - dikkat: sarı, ⚠; kullanıcının yapacağı iş var, düğme taşır.
 * - engel: kırmızı, ⛔; işlem engelli, düğme taşır.
 * Her satır kalın bir ilk cümle, ardından normal açıklama ve isteğe bağlı düğmedir. Simge aria-hidden; anlam renge değil metne dayanır.
 * Bir işlemin hata yanıtı bu bileşenle değil mevcut hata uyarısıyla (role=alert) gösterilir.
 */
export type DurumTuru = 'tamam' | 'bilgi' | 'dikkat' | 'engel';
const SIMGE: Record<DurumTuru, string> = { tamam: '✓', bilgi: 'ⓘ', dikkat: '⚠', engel: '⛔' };
const OKUNUR: Record<DurumTuru, string> = { tamam: 'Tamam', bilgi: 'Bilgi', dikkat: 'Dikkat', engel: 'Engel' };

export function DurumSatiri({ tur, bas, children, islem, dugme, className }: { tur: DurumTuru; bas: ReactNode; children?: ReactNode; islem?: string | null; dugme?: ReactNode; className?: string }) {
  return <div className={`durum-satiri ds-${tur}${className ? ` ${className}` : ''}`} role={tur === 'engel' ? 'alert' : 'status'}>
    <span className="ds-simge" aria-hidden="true">{SIMGE[tur]}</span>
    <div className="ds-govde">
      {tur === 'bilgi' ? <em className="bilgi-etiket">Bilgi</em> : <span className="gizli">{OKUNUR[tur]}: </span>}
      <b className="ds-bas">{bas}</b>{islem && <span className="bilgi-islem"> · İşlem: {islem}</span>}{children ? <> <span className="ds-metin">{children}</span></> : null}
      {dugme && <div className="ds-dugme">{dugme}</div>}
    </div>
  </div>;
}

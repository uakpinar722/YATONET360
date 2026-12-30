import type { ReactNode } from 'react';
import { bolumBuyut } from './metinSatir';
export { bolumBuyut } from './metinSatir';

/**
 * IPC-1 (CEO 30.12.2026): alanların ve kutuların altındaki küçük açıklama satırlarının ortak bileşeni. Başta ayrı yazı biçiminde kısa etiket ("Açıklama:",
 * gerektiğinde "Not:" veya "Örnek:"), ardından soluk gövde metni; sola yaslı, iki yana yaslanmaz, alanın altında tutarlı boşluk.
 * Gövde metin olarak verilirse her cümle ve " · " ile ayrılan her parça büyük harfle başlatılır (bolumBuyut).
 */
export function Aciklama({ etiket = 'Açıklama', children, className }: { etiket?: 'Açıklama' | 'Not' | 'Örnek'; children: ReactNode; className?: string }) {
  return <div className={`aciklama${className ? ` ${className}` : ''}`}><span className="ack-etiket">{etiket}:</span> <span className="ack-govde">{typeof children === 'string' ? bolumBuyut(children) : children}</span></div>;
}


/** IPC-1: açıklama şablonunda değişken değeri; boş (null, undefined, false) yazılmaz. */
export const ay = (v: unknown) => (v === null || v === undefined || v === false ? '' : String(v));

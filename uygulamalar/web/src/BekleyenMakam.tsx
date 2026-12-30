import { useEffect, useState } from 'react';
import { istek } from './api';

/** ONB-1 (CEO 30.12.2026): onay durumundaki kayıtlarda kimden beklendiği yazılır ("Onaylayacak: Genel Müdür Yardımcısı (Ad Soyad)"). */
export const ONAY_DURUMLARI = ['Onay Bekliyor', 'Onayda', 'İç Onayda', 'Kontrol Bekliyor', 'Kontrolde', 'Onay Bekleniyor', 'TİD Onayında', 'CEO Onayında', 'Sipariş Onayında'];
export const onaydaMi = (d: string | null | undefined) => ONAY_DURUMLARI.includes(d ?? '');

/** Verilen kayıtların bekleyen makamı (açık iş kartından); kimlikler değişince yeniden okunur. */
export function useBekleyenMakam(kimlikler: string[]): Record<string, string> {
  const [m, setM] = useState<Record<string, string>>({});
  const anahtar = [...new Set(kimlikler)].sort().join(',');
  useEffect(() => {
    if (!anahtar) { setM({}); return; }
    void istek<Record<string, string>>(`/is/bekleyen-makam?nesne=${anahtar}`).then(setM).catch(() => setM({}));
  }, [anahtar]);
  return m;
}

export function BekleyenMakam({ m, etiket = 'Onaylayacak' }: { m: string | undefined; etiket?: string }) {
  return m ? <span className="not bekleyen-makam">{etiket}: <b>{m}</b></span> : null;
}

/** Satır içinde tek kayıt için: aynı ekrandaki istekler 30 ms içinde tek çağrıda toplanır (liste başına bir istek). */
const bekleyen = new Map<string, ((m: string | undefined) => void)[]>();
let zamanlayici: ReturnType<typeof setTimeout> | null = null;
function topluOku() {
  zamanlayici = null; const is = new Map(bekleyen); bekleyen.clear();
  const l = [...is.keys()];
  for (let i = 0; i < l.length; i += 200) {
    const parca = l.slice(i, i + 200);
    void istek<Record<string, string>>(`/is/bekleyen-makam?nesne=${parca.join(',')}`).then((m) => parca.forEach((k) => is.get(k)!.forEach((f) => f(m[k])))).catch(() => parca.forEach((k) => is.get(k)!.forEach((f) => f(undefined))));
  }
}
export function OnayBekleyen({ kimlik, etiket = 'Onaylayacak' }: { kimlik: string; etiket?: string }) {
  const [m, setM] = useState<string | undefined>();
  useEffect(() => {
    let canli = true; const f = (x: string | undefined) => { if (canli) setM(x); };
    bekleyen.set(kimlik, [...(bekleyen.get(kimlik) ?? []), f]);
    if (!zamanlayici) zamanlayici = setTimeout(topluOku, 30);
    return () => { canli = false; };
  }, [kimlik]);
  return <BekleyenMakam m={m} etiket={etiket} />;
}

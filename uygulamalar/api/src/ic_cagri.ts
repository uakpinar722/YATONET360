import { istekBaglami } from './denetim.js';

/**
 * U2-007 (K37): uç işlevlerinin iç çağrı kaydı (ödeme talimatı, iş emri). Önceden modül düzeyinde tek değişkende tutuluyordu; aynı süreçte ikinci bir sunucu
 * örneği kurulunca (saatlik Sistem Öz Denetimi kendi veritabanıyla sunucu kurar ve işi bitince havuzunu kapatır) değişken o örneğin kapalı havuzuna bağlı kalıyordu.
 * Demoda Dosya C'de ödeme talimatı bu yüzden kendiliğinden hazırlanamadı ("Cannot use a pool after calling end on the pool").
 * Kayıt artık veritabanı havuzuna göre tutulur: istek içinde isteğin sunucu örneğinin kaydı, istek dışında (zamanlayıcı) verilen havuzun kaydı, o da yoksa ilk kurulan
 * sunucunun (ana uygulama) kaydı kullanılır. Sunucu kapanınca kendi kaydı silinir.
 */
type Islev = (...a: never[]) => unknown;
const kayit = new Map<string, Map<object, Islev>>();
const ilk = new Map<string, { havuz: object; f: Islev }>();

export function icCagriKaydet(ad: string, havuz: object, f: Islev): void {
  let m = kayit.get(ad); if (!m) kayit.set(ad, (m = new Map()));
  m.set(havuz, f);
  if (!ilk.has(ad)) ilk.set(ad, { havuz, f });
}

/** Sunucu kapanınca çağrılır (sunucu.ts onClose): o havuzun kayıtları silinir; ilk kayıt o havuzunsa kalan ilk kayıt yerine geçer. */
export function icCagriSil(havuz: object): void {
  for (const [ad, m] of kayit) {
    m.delete(havuz);
    if (ilk.get(ad)?.havuz === havuz) { const e = m.entries().next().value as [object, Islev] | undefined; if (e) ilk.set(ad, { havuz: e[0], f: e[1] }); else ilk.delete(ad); }
  }
}

export function icCagri<T extends Islev>(ad: string, havuz?: object | null): T | null {
  const m = kayit.get(ad);
  const st = istekBaglami.getStore() as { havuz?: object } | undefined;
  return ((st?.havuz && m?.get(st.havuz)) ?? (havuz && m?.get(havuz)) ?? ilk.get(ad)?.f ?? null) as T | null;
}

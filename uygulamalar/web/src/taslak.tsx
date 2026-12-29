import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { aktifKullanici } from './api';

/**
 * DMO-6 (CEO 28.12.2026): "Programda bir geriye gidildiğinde yazılan tüm bilgiler siliniyor." Gönderilmemiş form bilgisi, kullanıcı başka bölüme veya sayfaya geçip
 * (uygulama içi gezinme ya da tarayıcının Geri/İleri düğmesi) döndüğünde yerinde durur. Taslak bu sekmenin oturum deposunda (sessionStorage) kullanıcı + form öneki +
 * alan adıyla tutulur; başarılı gönderimde ve Vazgeç'te temizlenir. Parola, kod, kimlik numarası, IBAN gibi hassas alanlar taslağa yazılmaz; dosya yükleme alanları
 * taslak dışıdır. Depo kapalıysa (gizli pencere, engelli site verisi) form olağan çalışır, yalnız taslak tutulmaz.
 */
const ON = 'yatonet_taslak:';
/** TST-10: son kullanıcı girişi (klavye, seçim, tıklama) zamanı; program kendiliğinden doldurduğunda taslak yazılmaz. */
let sonGirdi = 0;
if (typeof window !== 'undefined') for (const t of ['input', 'change']) window.addEventListener(t, (e) => { if (e.isTrusted) sonGirdi = Date.now(); }, true);
const HASSAS = /parola|sifre|şifre|^kod$|Kod$|tckn|kimlikNo|kimlik_no|iban|kartNo|cvv|belirtec/i;
const anahtar = (onek: string, alan: string) => `${ON}${aktifKullanici() ?? '-'}:${onek}:${alan}`;
const oku = (k: string): string | null => { try { return sessionStorage.getItem(k); } catch { return null; } };
const yaz = (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* depo kapalı: taslak tutulmaz */ } };

/**
 * useState gibi çalışır; değer taslak deposunda saklanır. onek null ise (ör. kayıt kimliği henüz yok) yalnız bellekte tutulur.
 * Değer başlangıç değerine dönerse taslak silinir (boş form taslak sayılmaz).
 */
export function useTaslakDurum<T>(onek: string | null, alan: string, ilk: T): [T, Dispatch<SetStateAction<T>>] {
  const kapali = !onek || HASSAS.test(alan);
  const ilkRef = useRef(ilk); const acilis = useRef(Date.now()); const yuklenen = useRef(onek);
  const [v, setV] = useState<T>(() => {
    if (kapali) return ilk;
    const s = oku(anahtar(onek!, alan)); if (s === null) return ilk;
    try { return JSON.parse(s) as T; } catch { return ilk; }
  });
  // TST-E: aynı bileşen başka kayda geçince (ör. firma başka iş emrini açınca) önek değişir; o kaydın taslağı yüklenir, önceki kaydın değeri yeni kayda yazılmaz.
  useEffect(() => {
    if (yuklenen.current === onek) return;
    yuklenen.current = onek; acilis.current = Date.now();
    const s = kapali ? null : oku(anahtar(onek!, alan));
    let x: T = ilkRef.current; if (s !== null) { try { x = JSON.parse(s) as T; } catch { /* bozuk taslak */ } }
    setV(x);
  }, [onek, alan, kapali]);
  useEffect(() => {
    if (kapali || yuklenen.current !== onek) return;
    const k = anahtar(onek!, alan);
    if (JSON.stringify(v) === JSON.stringify(ilkRef.current)) { yaz(k, null); return; }
    if (sonGirdi > acilis.current) yaz(k, JSON.stringify(v)); // TST-10: yalnız kullanıcı bu formu açtıktan sonra giriş yaptıysa
  }, [v, kapali, onek, alan]);
  useEffect(() => {
    const f = (e: Event) => { if ((e as CustomEvent<string>).detail === onek) setV(ilkRef.current); };
    window.addEventListener('taslak-temizle', f); return () => window.removeEventListener('taslak-temizle', f);
  }, [onek]);
  return [v, setV];
}

/** Bu form öneki için saklı taslak var mı. */
export function taslakVar(onek: string | null): boolean {
  if (!onek) return false;
  const bas = `${ON}${aktifKullanici() ?? '-'}:${onek}:`;
  try { for (let i = 0; i < sessionStorage.length; i++) if (sessionStorage.key(i)?.startsWith(bas)) return true; } catch { return false; }
  return false;
}

/** Form taslağını siler ve formun alanlarını başlangıç değerine döndürür (başarılı gönderim ve Vazgeç). */
export function taslakTemizle(onek: string | null): void {
  if (!onek) return;
  const bas = `${ON}${aktifKullanici() ?? '-'}:${onek}:`;
  try { const l: string[] = []; for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); if (k?.startsWith(bas)) l.push(k); } l.forEach((k) => sessionStorage.removeItem(k)); } catch { /* depo kapalı */ }
  window.dispatchEvent(new CustomEvent('taslak-temizle', { detail: onek }));
}

/** Taslak geri geldiğinde formun üstünde tek satırlık sade not ve Temizle düğmesi. */
export function TaslakNotu({ onek }: { onek: string | null }) {
  const [var0, setVar] = useState(() => taslakVar(onek));
  useEffect(() => { const f = (e: Event) => { if ((e as CustomEvent<string>).detail === onek) setVar(false); }; window.addEventListener('taslak-temizle', f); return () => window.removeEventListener('taslak-temizle', f); }, [onek]);
  if (!var0) return null;
  return <div className="not" role="status">Kaydedilmemiş bilgileriniz geri getirildi · <button type="button" className="btn2 kucuk" onClick={() => taslakTemizle(onek)}>Temizle</button></div>;
}

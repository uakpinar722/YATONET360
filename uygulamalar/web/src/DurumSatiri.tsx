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
/** U2-035 (K37): oturumdaki kullanıcı dış kullanıcı mı (Panel ve bağlantıyla açılan onay ekranı yazar). */
export const DIS_USLUP = { dis: false };

/** NET-1 B: alan adını ekran etiketi biçiminde yazar (kelime başları büyük; ve, ile, veya küçük; kısaltmalar korunur). */
const KUCUK_KELIME = new Set(['ve', 'ile', 'veya', 'ya', 'da', 'de', 'için', 'ki', 'vb']);
// U2-035 (K37): parantez içindeki ek açıklama olduğu gibi kalır ("(en Çok …)" yazılmaz).
export const etiketDuzeni = (x: string) => { let parantez = false; return x.trim().split(/\s+/).map((k, n) => { const ic = parantez || k.startsWith('('); parantez = ic && !k.includes(')'); if (ic && n > 0) return k;
  return n > 0 && KUCUK_KELIME.has(k.toLocaleLowerCase('tr')) ? k.toLocaleLowerCase('tr') : /^[A-ZÇĞİÖŞÜ]{2,}$/u.test(k) ? k : k.charAt(0).toLocaleUpperCase('tr') + k.slice(1); }).join(' '); };

/**
 * NET-1 B (CEO 30.12.2026): bütün türlerde daha belirgin görünüm: yuvarlak rozet içinde büyük simge, biraz daha koyu zemin, 4 px sol vurgu, türün koyu tonunda kalın ilk satır.
 * alanlar verilirse eksik alanlar 2. satırda küçük çipler olarak (ekran etiketi biçiminde) gösterilir; açıklama 3. satırda tam cümlelerle; düğme masaüstünde sağda, telefonda altta.
 * DSB-1 (CEO 31.12.2026): açıklama metni olan satırda düğme metne değmesin diye metnin altına, sola hizalı ayrı satıra iner (ds-dugme-altta); yalnız kısa ilk cümle varsa sağda kalır.
 */
export function DurumSatiri({ tur, bas, children, islem, dugme, className, alanlar, cipTikla, sabit = false }: { /** U4-Y05 (K39): sayfanın kalıcı bilgi satırı; role=note, anlık ileti olarak gösterilmez (yalnız işlem sonucu gösterilir). */ sabit?: boolean; tur: DurumTuru; bas: ReactNode; children?: ReactNode; islem?: string | null; dugme?: ReactNode; className?: string; alanlar?: string[]; /** DSB-1 (CEO 31.12.2026): verilirse eksik alan çipine basınca o alana gidilir. */ cipTikla?: (x: string) => void }) {
  // U2-035 (K37): müşteri ve çözüm ortağı ekranında kırmızı "Engel" başlığı ve ⛔ yerine nazik dikkat görünümü (anlam metindedir).
  if (tur === 'engel' && DIS_USLUP.dis) tur = 'dikkat';
  return <div className={`durum-satiri ds-${tur}${dugme ? ' ds-dugmeli' : ''}${dugme && children ? ' ds-dugme-altta' : ''}${className ? ` ${className}` : ''}`} role={sabit ? 'note' : tur === 'engel' ? 'alert' : 'status'}>
    <span className="ds-simge" aria-hidden="true">{SIMGE[tur]}</span>
    <div className="ds-govde">
      <div className="ds-ust">{tur === 'bilgi' ? <em className="bilgi-etiket">Bilgi</em> : <span className="gizli">{OKUNUR[tur]}: </span>}<b className="ds-bas">{bas}</b>{islem && <span className="bilgi-islem"> · İşlem: {islem}</span>}</div>
      {alanlar && alanlar.length > 0 && <ul className="ds-cipler" aria-label="Eksik alanlar">{alanlar.map((x) => <li key={x} className="ds-cip">{cipTikla ? <button type="button" className="ds-cip-git" title="Bu alana git" onClick={() => cipTikla(x)}>{etiketDuzeni(x)}</button> : etiketDuzeni(x)}</li>)}</ul>}
      {children ? <div className="ds-metin">{children}</div> : null}
    </div>
    {dugme && <div className="ds-dugme">{dugme}</div>}
  </div>;
}

/**
 * DRM-1 (CEO 30.12.2026): işlem sonucu iletisi tek satırlık durum satırıdır: başarı yeşil tamam, hata kırmızı engel. Hata iletisi hataIletisi ile işaretlenir
 * (görünmez ayraç); işaretsiz ileti başarıdır. Boşsa hiçbir şey çizilmez.
 */
const HATA_ISARETI = '\u2063';
export const hataIletisi = (e: unknown) => HATA_ISARETI + (e instanceof Error ? e.message : String(e));
export function SonucSatiri({ m, hata, uyari }: { m?: string | null; /** Ayrı tutulan hata metni (Mesaj bileşenleri). */ hata?: string | null; /** Sunucunun uyarısı (ör. eksik bilgi): sarı dikkat satırı, yeşil tamam değil. */ uyari?: string | null }) {
  if (hata) return <DurumSatiri tur="engel" bas={hata} />;
  if (uyari) return <DurumSatiri tur="dikkat" bas={uyari} />;
  if (!m) return null;
  const h = m.startsWith(HATA_ISARETI);
  return <DurumSatiri tur={h ? 'engel' : 'tamam'} bas={h ? m.slice(1) : m} />;
}

import { useEffect, useState } from 'react';
import { istek } from './api';
import { tarihSaat } from './bicim';
import { SoruIpucu } from './BolumAciklama';
import { kodsuz } from './Yazim';

/**
 * EKS-8 (CEO 19.12.2026, KLT-1): ortak karar şeridi. "Onay Yolu" deseniyle iki makamın (Teknik Müdür; Hukuk, Risk ve Uyum Direktörü) kararı,
 * karar zamanı ve sıranın hangi makamda olduğu gösterilir; makamlar farklı karar verirse Genel Müdür Yardımcısı adımı eklenir. Kişi adı yazılmaz, rol yazılır.
 */
export type MakamKarari = 'Bekliyor' | 'Onayladı' | 'Reddetti' | 'İade Etti';
export interface MakamDurumu { makam: string; durum: MakamKarari; zaman: string | null; gerekce: string | null; onerilen: string | null; vekaleten: boolean; sira: boolean; adina?: string | null }
export interface OrtakDurum { konu: string; tur: number; sirali: boolean; makamlar: MakamDurumu[]; ust: MakamDurumu | null; anlasmazlik: boolean; sonuc: string; sira: string[] }

export const ORTAK_KARAR_ACIKLAMA = 'Bu karar Teknik Müdür ile Hukuk, Risk ve Uyum Direktörünün ortak kararıdır. Şeritte her makamın kararı (Bekliyor, Onayladı, Reddetti, İade Etti) ve zamanı görünür; turuncu adım sıranın bulunduğu makamdır. İki makam farklı karar verirse karar Genel Müdür Yardımcısına çıkar ve sonuç size bildirilir.';

const sinif = (m: MakamDurumu) => (m.durum === 'Onayladı' ? 'tamam' : m.durum === 'Bekliyor' ? (m.sira ? 'simdi' : 'sirada') : 'ret');
/** EKS8-T7 (CEO 20.12.2026): Direktör makamının kararı görev ayrılığı nedeniyle üst makama geçtiyse makam etiketinde yazılır. */
export const makamEtiketi = (m: MakamDurumu) => (m.adina ? (m.durum === 'Bekliyor' ? `${m.makam} (Karar ${m.adina} Makamında)` : `${m.makam} (${m.adina} Kararıyla)`) : m.makam);
const isaret = (m: MakamDurumu, n: number) => (m.durum === 'Onayladı' ? '✓' : m.durum === 'Reddetti' ? '✗' : m.durum === 'İade Etti' ? '↩' : String(n + 1));

/** Şeridin altındaki tek satırlık yönlendirme: kimin karar vereceği veya sonucun ne olduğu. */
export function ortakKararSatiri(d: OrtakDurum): string {
  switch (d.sonuc) {
    case 'Anlaşıldı': return d.konu === 'A Sınıfı Serbest Bırakma' ? 'İki makam Serbest Bırak dedi; nokta serbest bırakıldı.' : 'İki makam aynı kararı verdi; karar kayda işlendi.';
    case 'Üst Makamda': return `Makamlar farklı karar verdi; karar ${d.sira[0] ?? 'Genel Müdür Yardımcısı'} makamında. Sonuç size bildirilir.`;
    case 'Üst Makam Onayladı': return `${d.ust?.makam ?? 'Genel Müdür Yardımcısı'} kararı onayladı; karar kayda işlendi.`;
    case 'Üst Makam Reddetti': return d.konu === 'A Sınıfı Serbest Bırakma' ? `${d.ust?.makam ?? 'Genel Müdür Yardımcısı'} reddetti; nokta gerekçeyle Kalite Uzmanına döndü.` : `${d.ust?.makam ?? 'Genel Müdür Yardımcısı'} reddetti; Hukuk, Risk ve Uyum Direktörü yeni karar önerir.`;
    case 'İade Edildi': return 'Kayıt gerekçeyle Kalite Uzmanına iade edildi; yeniden onaya gönderildiğinde yeni tur başlar.';
    default: return d.sirali ? `Sıra: ${d.sira.join(', ')}. Önce Hukuk, Risk ve Uyum Direktörü kararı önerir, ardından Teknik Müdür onaylar veya gerekçeyle reddeder.` : `Sıra: ${d.sira.join(' ve ')}. İki makam birbirinden bağımsız karar verir; ikisi de Serbest Bırak deyince nokta serbest kalır.`;
  }
}

/** satirsiz: kart kendi yönlendirme satırını gösteriyorsa şeridin altındaki satır yazılmaz (tekrar olmasın). */
/** aciklama: ? açıklaması (F2a, CEO 25.12.2026: keşif paketinde Operasyon Müdürü ile Teknik Müdürün ortak onayı). */
/** etiket: şeridin başlığı (U2-030, K37: keşif paketinde onay yalnız Teknik Müdürün olduğundan "Teknik Müdür Onayı"). */
export function OrtakKararYolu({ d, satirsiz = false, aciklama = ORTAK_KARAR_ACIKLAMA, etiket = 'Ortak Karar' }: { d: OrtakDurum; satirsiz?: boolean; aciklama?: string; etiket?: string }) {
  const adimlar = [...d.makamlar, ...(d.ust ? [d.ust] : [])];
  const oneri = d.makamlar.find((m) => m.onerilen)?.onerilen;
  const gerekceler = adimlar.filter((m) => m.gerekce);
  return <div className="ortak-karar">
    <div className="onay-yolu"><span className="oy-et">{etiket}</span><ol>{adimlar.map((m, n) => {
      const s = sinif(m);
      return <li key={m.makam} className={`oy-${s}${!d.sirali && n === 1 ? ' oy-birlikte' : ''}`}><span className="oy-no" aria-hidden="true">{isaret(m, n)}</span>
        <span>{makamEtiketi(m)}: {m.durum}{m.vekaleten && !m.adina ? ' (Vekâleten)' : ''}{m.zaman ? ` · ${tarihSaat(m.zaman)}` : ''}{m.sira && <em> (Sıra Bu Makamda)</em>}</span></li>; })}</ol>
      <SoruIpucu metin={aciklama} etiket={`${etiket} hakkında açıklama`} /></div>
    {oneri && <div className="not">{d.sonuc === 'Anlaşıldı' || d.sonuc === 'Üst Makam Onayladı' ? 'Verilen Karar:' : 'Önerilen Karar:'} <b className="koyu">{oneri}</b></div>}
    {gerekceler.map((m) => <div key={`g-${m.makam}`} className="not">{m.makam} Gerekçesi: {kodsuz(m.gerekce ?? '')}</div>)}
    {!satirsiz && <div className="not" role="status">{ortakKararSatiri(d)}</div>}
  </div>;
}

/** Genel Müdür Yardımcısının anlaşmazlık kartında kaydın kısa bilgisi ve iki makamın kararı. */
export function OrtakKararAyrinti({ nesne }: { nesne: string }) {
  const [v, setV] = useState<{ konu: string; no: string; dosyaNo: string; isEmriNo: string | null; ozet: string; olcut: string; sonuc: string | null; sinif: string; durum: OrtakDurum } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/ortak-karar/${nesne}`).then(setV).catch(() => setV(null)); }, [nesne]);
  if (!v) return null;
  const a = v.konu === 'A Sınıfı Serbest Bırakma';
  const devir = a && v.durum.makamlar.some((m) => m.adina && m.durum === 'Bekliyor'); // EKS8-T7: kart Direktör makamı adına karar kartıdır
  return <div className="tam">
    <div className="not"><b className="koyu">{kodsuz(v.no)}</b> · {v.sinif === 'A' ? 'A Sınıfı Kontrol Noktası' : `${v.sinif} Uygunsuzluk`} · {kodsuz(v.ozet)}{a && v.sonuc ? ` · Kalite Uzmanı sonucu: ${v.sonuc}` : ''}</div>
    <OrtakKararYolu d={v.durum} satirsiz />
    <div className="not">{devir ? 'Noktayı onaya gönderen veya teknik kabulü veren Hukuk, Risk ve Uyum Direktörü olduğu için bu makamın kararını görev ayrılığı gereği siz veriyorsunuz. Onaylarsanız makam adına Serbest Bırak kaydedilir; Teknik Müdür de Serbest Bırak derse nokta serbest kalır. Reddederseniz makam adına gerekçeli iade kaydedilir.' : a ? 'Onaylarsanız nokta serbest bırakılır. Reddederseniz nokta gerekçenizle Kalite Uzmanına döner.' : 'Onaylarsanız Hukuk, Risk ve Uyum Direktörünün önerdiği karar kayda işlenir. Reddederseniz öneri uygulanmaz; Direktör yeni karar önerir.'}</div>
  </div>;
}

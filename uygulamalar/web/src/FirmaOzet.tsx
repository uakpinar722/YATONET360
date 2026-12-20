import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';

type R = Record<string, string | number | boolean | null>;
/** EKS9-T5: karar bekleyen statü önerisi (hazırlayanın rolüyle; kişi adı verilmez). */
export type BekleyenOneri = { oneri: { asama: string | null; ag: string | null; risk: string | null }; gerekce: string; hazirlayanRol: string | null; kararMakami: string | null; zaman: string; kendiOnerisi: boolean };
type V = { kimlik: R; bekleyenOneri: BekleyenOneri | null; sozlesmeler: R[]; branslar: R[]; belgeler: R[]; tesisler: R[]; kapasite: R[]; sayilar: R };

/** YG-346: firma ana kayıt görünümü — tüm ilişkiler tek özet. */
export function FirmaOzet({ id, yenile = 0, yuklendi }: { id: string; yenile?: number; yuklendi?: (b: BekleyenOneri | null) => void }) {
  const [v, setV] = useState<V | null>(null);
  useEffect(() => { setV(null); yuklendi?.(null); void istek<V>(`/firma/${id}/ozet`).then((r) => { setV(r); yuklendi?.(r.bekleyenOneri ?? null); }).catch(() => setV(null)); }, [id]);
  useEffect(() => { if (yenile) void istek<V>(`/firma/${id}/ozet`).then((r) => { setV(r); yuklendi?.(r.bekleyenOneri ?? null); }).catch(() => {}); }, [yenile]);
  if (!v) return null;
  const k = v.kimlik; const s = v.sayilar; const tr = (x: unknown) => (x ? String(x).split('-').reverse().join('.') : '---');
  const liste = (b: string, l: R[], f: (x: R) => string) => <><Bolum b={`Firma Ana Kaydı · ${b}`} ad={b} />{l.length ? l.map((x, n) => <div key={n}>{f(x)}</div>) : <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: İlgili kayıt oluştuğunda burada görünür.</div></div>}</>;
  return <details className="ozet" open><summary>Firma Ana Kaydı</summary><Talimat b="Firma Ana Kaydı" />
    <div>{k.sicil_no} · {k.kayit_rolu} · {k.kayit_asamasi} · Ağ: {k.ag_statusu ?? '---'}{k.risk_derecesi ? ` · Risk: ${k.risk_derecesi}` : ''}</div>
    <div>{k.il ?? '---'}{k.ilce ? `/${k.ilce}` : ''}{k.ilce_teyitli ? ' (ilçe teyitli)' : ''}{k.hizmet_kumesi ? ` · Hizmet kümesi: ${k.hizmet_kumesi}` : ''}{k.acil_hizmet_verir ? ' · Acil hizmet verir' : ''}</div>
    <div>Personel: {s.personel} (kritik {s.kritik_personel}) · Kullanıcı: {s.kullanici} · Ekipman: {s.ekipman}{Number(s.ekipman_suresi_dolan) ? ` (süresi dolan ${s.ekipman_suresi_dolan})` : ''} · İş emri: {s.acik_is_emri} açık / {s.toplam_is_emri} toplam</div>
    {liste('Sözleşmeler', v.sozlesmeler, (x) => `${x.sozlesme_turu} · ${tr(x.yururluk)}${x.bitis ? ` – ${tr(x.bitis)}` : ''} · ${x.durum}`)}
    {liste('Branş Yetkinlikleri', v.branslar, (x) => `${x.ana_brans} · ${x.kapsama}${x.bolge ? ` · ${x.bolge}` : ''} · ${x.durum}`)}
    {liste('Belgeler', v.belgeler, (x) => `${x.tur} · ${tr(x.gecerlilik_bitis)}${x.suresi_dolmus ? ' · Süresi dolmuş' : ''}`)}
    {liste('Tesisler', v.tesisler, (x) => `${x.tesis_kodu} · ${x.ad}${x.il ? ` · ${x.il}${x.ilce ? `/${x.ilce}` : ''}` : ''}${x.aktif ? '' : ' · Pasif'}`)}
    {liste('Kapasite', v.kapasite, (x) => `${x.ana_brans} · ${x.gorev_sinifi ?? 'Tüm sınıflar'} · ${x.tesis ?? 'Tüm yerler'} · ${x.es_zamanli_is} eş zamanlı iş`)}
  </details>;
}

import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { OzetTanim, type OzetSatiri } from './AlanDeger';
import { DurumSatiri } from './DurumSatiri';
import { durumRenk } from './SiraliTablo';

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
  const k = v.kimlik; const s = v.sayilar; const tr = (x: unknown) => (x ? String(x).split('-').reverse().join('.') : '');
  const yer = (il: unknown, ilce: unknown) => [il, ilce].filter(Boolean).join('/');
  // OZT-1 (CEO 30.12.2026): firma özet kartı dosya ve ihbar özetiyle aynı dilde: üstte hizmet özeti alıntı satırı, iki rozet (ağ statüsü ve kayıt aşaması),
  // kenarlıksız gruplu iki sütunlu tanım listesi; boş değer ve kaydı olmayan grup yazılmaz ("—" yok), kaydı olmayan gruplar tek Bilgi satırında sayılır.
  const alinti = k.hizmet_kumesi ? String(k.hizmet_kumesi) : [k.kayit_rolu, yer(k.il, k.ilce)].filter(Boolean).join(', ');
  const listeler: [string, R[], (x: R) => OzetSatiri][] = [
    ['Sözleşmeler', v.sozlesmeler, (x) => [String(x.sozlesme_turu), [[tr(x.yururluk), tr(x.bitis)].filter(Boolean).join(' – '), x.durum].filter(Boolean).join(' · ')]],
    ['Branş Yetkinlikleri', v.branslar, (x) => [String(x.ana_brans), [x.kapsama, x.bolge, x.durum].filter(Boolean).join(' · ')]],
    ['Belgeler', v.belgeler, (x) => [String(x.tur), [x.gecerlilik_bitis && `Geçerlilik: ${tr(x.gecerlilik_bitis)}`, x.suresi_dolmus && 'Süresi dolmuş'].filter(Boolean).join(' · ') || 'Geçerlilik tarihi yok']],
    ['Tesisler', v.tesisler, (x) => [String(x.tesis_kodu), [x.ad, yer(x.il, x.ilce), !x.aktif && 'Pasif'].filter(Boolean).join(' · ')]],
    ['Kapasite', v.kapasite, (x) => [String(x.ana_brans), [x.gorev_sinifi ?? 'Tüm sınıflar', x.tesis ?? 'Tüm yerler', `${x.es_zamanli_is} eş zamanlı iş`].join(' · ')]],
  ];
  const bosGrup = listeler.filter(([, l]) => !l.length).map(([b]) => b);
  return <details className="ozet" open><summary>Firma Ana Kaydı</summary><Talimat b="Firma Ana Kaydı" />
    <div className="ihb-ozet">
      {alinti && <blockquote className="ihb-alinti">“{alinti}”</blockquote>}
      <div className="ihb-ust">{k.ag_statusu && <em className={`rozet ${durumRenk(String(k.ag_statusu))}`}>Ağ: {k.ag_statusu}</em>}{k.kayit_asamasi && <em className={`rozet ${durumRenk(String(k.kayit_asamasi))}`}>{k.kayit_asamasi}</em>}</div>
      <OzetTanim gruplar={[
        { baslik: 'Kayıt', satirlar: [['Sicil No', k.sicil_no], ['Kayıt Rolü', k.kayit_rolu], ['Risk Derecesi', k.risk_derecesi], ['Konum', k.il ? `${yer(k.il, k.ilce)}${k.ilce_teyitli ? ' (İlçe teyitli)' : ''}` : null], ['Acil Hizmet', k.acil_hizmet_verir ? 'Verir' : null]] },
        { baslik: 'Kaynaklar', satirlar: [['Personel', `${s.personel} (Kritik ${s.kritik_personel})`], ['Kullanıcı', String(s.kullanici)], ['Ekipman', `${s.ekipman}${Number(s.ekipman_suresi_dolan) ? ` (Süresi dolan ${s.ekipman_suresi_dolan})` : ''}`], ['İş Emri', `${s.acik_is_emri} açık / ${s.toplam_is_emri} toplam`]] },
        ...listeler.filter(([, l]) => l.length).map(([b, l, f]) => ({ baslik: b, satirlar: l.map(f) })),
      ]} />
      {bosGrup.length > 0 && <DurumSatiri tur="bilgi" bas={`Kaydı olmayan: ${bosGrup.join(', ')}`}>İlgili kayıt oluştuğunda burada görünür.</DurumSatiri>}
    </div>
  </details>;
}

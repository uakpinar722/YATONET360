import { AD } from './AlanDeger';
import { OnayaGonder } from './Dugme';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { Oncelik } from './Dosya';

type V = { formlar: { kod: string; ad: string; var: boolean }[]; arsivlenebilir: boolean; ozetDurum: string | null; ozetYenilenir: boolean; kapali: boolean; oncelik: string; hedef: string | null; teslim: string | null; sureler: { duraklama_saat?: number; tur: string; hedef: string; tamamlanma: string | null }[]; ilkSeferde: { n: number; k: number }; uygunsuzluk: { sinif: string; n: number }[]; memnuniyet: string | null; kayit: { sapma_nedeni: string; denetim_sinifi: string | null; denetim_bulgulari: string; firma_karne_etkisi: string; durum: string } | null; duzenleyebilir: boolean };
const z = (x: string | null) => (x ? new Date(x).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const t = (x: string | null) => (x ? x.split('-').reverse().join('.') : '—');

/** YG-785, YG-786: FR-KLT-011 Dosya Performans Değerlendirmesi. */
export function DosyaPerformans({ dosya }: { dosya: string }) {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ sapma: '', sinif: '', bulgular: '', etki: '' }); const [m, setM] = useState(''); const [bi, setBi] = useState({ bilgiIadesi: '', aciklama: '' }); // YG-645
  const yk = () => istek<V>(`/dosya/${dosya}/performans`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v?.kapali) return null;
  const A = (k: keyof typeof f, et: string) => <><label htmlFor={`dp-${k}`}>{et}</label><input id={`dp-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return <div className="blok"><Bolum b="Dosya Performans Değerlendirmesi" />{m && <div className="not" role="status">{m}</div>}
    <div className="ozet"><AD et="Öncelik"><Oncelik o={v.oncelik} /></AD>{v.sureler.map((x) => <div key={x.tur}>{x.tur} · Hedef: {z(x.hedef)} · Gerçekleşen: {z(x.tamamlanma)}{x.duraklama_saat ? ` · Duraklama: ${String(x.duraklama_saat).replace('.', ',')} saat` : ''}</div>)}<div>Teslim · Hedef: {t(v.hedef)} · Gerçekleşen: {t(v.teslim)}</div><div>İlk Seferde Kabul: {v.ilkSeferde.k} / {v.ilkSeferde.n}</div><div>Uygunsuzluk: {v.uygunsuzluk.length ? v.uygunsuzluk.map((x) => `${x.sinif} ${x.n}`).join(' · ') : 'Yok'}</div><AD et="Müşteri Memnuniyet Puanı">{v.memnuniyet ?? '—'}</AD><AD et="Nihai Kapanış Özeti">{v.ozetDurum ?? '—'}</AD>{v.formlar.filter((x) => !x.var).length > 0 && <div>Eksik Zorunlu Form: {v.formlar.filter((x) => !x.var).map((x) => `${x.kod} ${x.ad}`).join(' · ')}</div>}
      {v.kayit && <><AD et="Durum">{v.kayit.durum}</AD><AD et="Sapma Nedeni">{v.kayit.sapma_nedeni}</AD><AD et="Denetim Bulguları">{v.kayit.denetim_bulgulari}</AD><AD et="Firma Karnesine Etki">{v.kayit.firma_karne_etkisi}</AD></>}</div>
    {v.arsivlenebilir && <><label htmlFor="dp-bi">Üçüncü Taraftan Alınan Bilgi</label><select id="dp-bi" value={bi.bilgiIadesi} onChange={(e) => setBi({ ...bi, bilgiIadesi: e.target.value })}><option value="">Seçiniz</option>{['Üçüncü Taraf Bilgisi Yok', 'İade Edildi', 'İmha Edildi', 'Saklama Süresince Tutulacak'].map((x) => <option key={x}>{x}</option>)}</select>
      {(bi.bilgiIadesi === 'İade Edildi' || bi.bilgiIadesi === 'İmha Edildi') && <><label htmlFor="dp-bia">İade veya İmha Edilen Bilgi ve Muhatap</label><input id="dp-bia" value={bi.aciklama} onChange={(e) => setBi({ ...bi, aciklama: e.target.value })} /></>}</>}
    {v.arsivlenebilir && <button className="btn2 kucuk" disabled={!bi.bilgiIadesi} onClick={() => void istek(`/dosya/${dosya}/arsivle`, { bilgiIadesi: bi.bilgiIadesi, aciklama: bi.aciklama || undefined }).then(() => { setM('Dosya arşive devredildi.'); return yk(); }).catch((e) => setM(e.message))}>Arşive Devret</button>}
    {v.ozetYenilenir && <OnayaGonder rol="Operasyon Yöneticisi" className="btn2 kucuk" onClick={() => void istek(`/dosya/${dosya}/kapanis-ozeti/yeniden`, {}).then(() => { setM('Nihai Kapanış Özeti yeniden onaya gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Özeti Yeniden Onaya Gönder</OnayaGonder>}
    {v.duzenleyebilir && (!v.kayit || v.kayit.durum === 'İade') && <>{A('sapma', 'Sapma Nedeni')}{A('sinif', 'Denetim Bulgusu Sınıfı')}{A('bulgular', 'Denetim Bulguları')}{A('etki', 'Firma Karnesine Etki')}<OnayaGonder rol="Kalite Müdürü" className="btn2 kucuk" disabled={!f.sapma.trim() || !f.bulgular.trim() || !f.etki.trim()} onClick={() => void istek(`/dosya/${dosya}/performans`, f).then(() => { setM('Değerlendirme onaya gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></>}</div>;
}

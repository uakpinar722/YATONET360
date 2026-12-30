import { Blok } from './SiradakiAdim';
import { Aciklama, ay } from './Aciklama';
import { AD } from './AlanDeger';
import { eur, sayiOku, dosyaEt } from './bicim';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';

type B = { temelCizgi: number; guncelButce: number; gerceklesen: number; acikTaahhut: number; bitisTahmini: number; bekleyenDegisiklik: number; rezervOrani: number; rezerv: number; rezervKullanilan: number; rezervKalan: number };
type V = { butce: B | null; talepAcabilir: boolean; talepler: { kimlik: string; tur: string; tutar_eur: string | null; yeni_oran: string | null; durum: string }[] };

/** YG-862, YG-863: dosya iç bütçesi ve risk rezervi; tutarlar yalnız maliyet görebilen rollere görünür. */
export function RiskRezervi({ dosya }: { dosya: string }) {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ tur: 'Kullanım', tutar: '', oran: '', gerekce: '' }); const [m, setM] = useState('');
  const yk = () => istek<V>(`/dosya/${dosya}/risk-rezervi`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, [dosya]);
  if (!v || (!v.butce && !v.talepAcabilir)) return null;
  const b = v.butce;
  const gonder = () => void istek(`/dosya/${dosya}/risk-rezervi`, { tur: f.tur, gerekce: f.gerekce, tutar: f.tur === 'Kullanım' ? f.tutar.replace(',', '.') : undefined, oran: f.tur === 'Kullanım' ? undefined : sayiOku(f.oran, false) / 100 }).then(() => { setM('Talep onaya gönderildi.'); setF({ ...f, tutar: '', oran: '', gerekce: '' }); return yk(); }).catch((e) => setM(e.message));
  return <Blok baslik="İç Bütçe ve Risk Rezervi" sade>{m && <div className="not" role="status">{m}</div>}
    {b && <div className="ozet"><AD et="Temel Çizgi">{eur(b.temelCizgi)}</AD><AD et="Güncel Bütçe">{eur(b.guncelButce)}</AD><AD et="Gerçekleşen">{eur(b.gerceklesen)}</AD><AD et="Açık Taahhüt">{eur(b.acikTaahhut)}</AD><AD et="Bitiş Tahmini">{eur(b.bitisTahmini)}</AD><AD et="Bekleyen Değişiklik (kesinleşmedi)">{eur(b.bekleyenDegisiklik)}</AD><div>Risk Rezervi (%{(b.rezervOrani * 100).toLocaleString('tr-TR')}): {eur(b.rezerv)} · Kullanılan: {eur(b.rezervKullanilan)} · Kalan: {eur(b.rezervKalan)}</div></div>}
    <div className="ozet">{v.talepler.map((x) => <div key={x.kimlik}>{x.tur}{b && x.tutar_eur ? ` · ${eur(Number(x.tutar_eur))}` : ''}{x.yeni_oran ? ` · %${(Number(x.yeni_oran) * 100).toLocaleString('tr-TR')}` : ''} · {x.durum}</div>)}</div>
    {v.talepAcabilir && <>
      <label htmlFor="rr-t">Talep Türü</label><select id="rr-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option>Kullanım</option><option>Oran Değişikliği</option></select>
      {f.tur === 'Kullanım' ? <><label htmlFor="rr-u">Tutar (EUR)</label><input id="rr-u" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /></> : <><label htmlFor="rr-o">Yeni Oran (%)</label><input id="rr-o" inputMode="decimal" value={f.oran} onChange={(e) => setF({ ...f, oran: e.target.value })} /></>}
      <label htmlFor="rr-g">Gerekçe</label><input required id="rr-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!f.gerekce.trim()} onClick={gonder}>Risk Rezervi Talebi Aç</button></>}</Blok>;
}

type Kapanis = { dosya_no: string; yat_adi?: string | null; butce: number; bitis: number; sapma: number; oran: number; teknik: string | null; mali: string | null; kilitli: boolean; sapma_nedeni_turu: string | null; sapma_nedeni: string | null };
/** KR-16, YG-961: kapanan dosyaların bütçe görüntüsü; ±%5 dışı sapmalar önce, neden türüyle (dış neden karnede ayrı); onaylı teklifi olmadığı için bütçesi olmayan dosyalar ayrıca. */
export function ButceKapanislari() {
  const [v, setV] = useState<{ kapanislar: Kapanis[]; butcesiz: string[]; nedenGirer: boolean } | null>(null);
  const [f, setF] = useState<Record<string, { tur: string; aciklama: string }>>({}); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/dosya-butce-kapanislari').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v) return null;
  const t = (x: string | null) => (x ? x.split('-').reverse().join('.') : '—');
  const kaydet = (no: string) => void istek('/dosya-butce-kapanisi/neden', { dosyaNo: no, ...f[no] }).then(() => { setM('Sapma nedeni kaydedildi.'); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Kapanan Dosya Bütçeleri</span><span className="oz-ek">±%5 Dışı {v.kapanislar.filter((x) => Math.abs(x.oran) > 5).length}</span></summary><Talimat b="Kapanan Dosya Bütçeleri" />{m && <div className="not" role="status">{m}</div>}
    {v.kapanislar.length === 0 ? <div className="not">Kapanış bütçesi bulunmamaktadır.<div className="ilk-adim">İlk adım: Dosya teknik kapanınca bütçe görüntüsü kendiliğinden yazılır.</div></div>
      : v.kapanislar.map((x) => { const d = f[x.dosya_no] ?? { tur: '', aciklama: '' }; return <div key={x.dosya_no} className={Math.abs(x.oran) > 5 && x.sapma_nedeni_turu !== 'Dış Neden' ? 'uyari' : 'not'}>
        {dosyaEt(x.dosya_no, x.yat_adi)} · Bütçe {eur(x.butce)} · Bitiş {eur(x.bitis)} · Sapma {eur(x.sapma)} (%{String(x.oran).replace('.', ',')}) · Teknik {t(x.teknik)} · Mali {t(x.mali)}{x.kilitli ? ' · Kilitli' : ''}{x.sapma_nedeni_turu ? ` · ${x.sapma_nedeni_turu}: ${x.sapma_nedeni}` : ''}
        {v.nedenGirer && Math.abs(x.oran) > 5 && !x.sapma_nedeni_turu && <span><label htmlFor={`bn-t-${x.dosya_no}`}>Neden Türü</label><select id={`bn-t-${x.dosya_no}`} value={d.tur} onChange={(e) => setF({ ...f, [x.dosya_no]: { ...d, tur: e.target.value } })}><option value="">Seçiniz</option><option>İç Neden</option><option>Dış Neden</option></select>
          <label htmlFor={`bn-a-${x.dosya_no}`}>Açıklama</label><input id={`bn-a-${x.dosya_no}`} value={d.aciklama} onChange={(e) => setF({ ...f, [x.dosya_no]: { ...d, aciklama: e.target.value } })} />
          <button type="button" className="btn2 kucuk birincil" disabled={!d.tur || d.aciklama.trim().length < 5} onClick={() => kaydet(x.dosya_no)}>Kaydet</button></span>}</div>; })}
    {v.butcesiz.length > 0 && <Aciklama>{`Onaylı teklifi olmadığı için bütçe görüntüsü yazılamayan kapanmış dosyalar: ${ay(v.butcesiz.join(', '))}`}</Aciklama>}
  </details>;
}

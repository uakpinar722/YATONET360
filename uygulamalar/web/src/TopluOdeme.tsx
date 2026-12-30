import { eur, sayiOku, dosyaEt } from './bicim';
import { Aciklama, ay } from './Aciklama';
import { useEffect, useState } from 'react';
import { useIlkOn } from './SiradakiAdim';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type F = { kimlik: string; fatura_no: string | null; proforma_no: string; dosya_no: string; yat_adi?: string | null; toplam_eur: string; tahsil_edilen_eur: string };
type V = { sigortacilar: string[]; faturalar: F[]; odemeler: { kimlik: string; sigortaci_adi: string; toplam_eur: string; tarih: string; banka_referansi: string }[] };
const sayi = (x: string) => sayiOku(x);

/** YG-902: sigortacının toplu ödemesi dağılım bildirimiyle faturalara dağıtılır. */
export function TopluOdeme() {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ sigortaci: '', tarih: '', referans: '', bildirim: '' }); const [d, setD] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = (s = f.sigortaci) => istek<V>(`/sigorta-toplu-odeme?sigortaci=${encodeURIComponent(s)}`).then(setV).catch(() => setV(null));
  useEffect(() => { void yk(''); }, []);
  const { gorunen, tumu } = useIlkOn(v?.faturalar); // EKS-6: ilk 10 fatura
  if (!v) return null;
  const toplam = Object.values(d).reduce((t, x) => t + (sayi(x) || 0), 0);
  const kaydet = () => void istek('/sigorta-toplu-odeme', { ...f, toplam: Math.round(toplam * 100) / 100, dagilim: Object.entries(d).filter(([, x]) => sayi(x) > 0).map(([fatura, x]) => ({ fatura, tutar: sayi(x) })) }).then(() => { setM('Toplu ödeme dosyalara dağıtıldı.'); setD({}); setF({ ...f, referans: '', bildirim: '' }); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Sigorta Toplu Ödemesi" />{m && <div className="not" role="status">{m}</div>}
    <div className="yan"><label htmlFor="tp-s">Sigorta Şirketi</label><select required id="tp-s" value={f.sigortaci} onChange={(e) => { setF({ ...f, sigortaci: e.target.value }); setD({}); void yk(e.target.value); }}><option value="">Seçiniz</option>{v.sigortacilar.map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="tp-t">Ödeme Tarihi</label><input required id="tp-t" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} />
    <label htmlFor="tp-r">Banka Referansı</label><input required id="tp-r" value={f.referans} onChange={(e) => setF({ ...f, referans: e.target.value })} /></div>
    <label htmlFor="tp-b">Dağılım Bildirimi No</label><input required id="tp-b" value={f.bildirim} onChange={(e) => setF({ ...f, bildirim: e.target.value })} />
    {v.faturalar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="sut-dar">Fatura / Proforma No</th><th className="tutar">Kalan</th><th>Dağıtılan Tutar (EUR)</th></tr></thead>
    <tbody>{gorunen.map((x) => { const kalan = Number(x.toplam_eur) - Number(x.tahsil_edilen_eur); return <tr key={x.kimlik}><td data-ad="Dosya"><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b></td><td data-ad="Fatura / Proforma No" className="sut-dar">{x.fatura_no ?? x.proforma_no}</td><td data-ad="Kalan" className="tutar">{eur(kalan)}</td><td data-ad="Dağıtılan Tutar (EUR)"><label htmlFor={`tp-${x.kimlik}`}>Dağıtılan Tutar (EUR)</label><input id={`tp-${x.kimlik}`} inputMode="decimal" value={d[x.kimlik] ?? ''} onChange={(e) => setD({ ...d, [x.kimlik]: e.target.value })} /></td></tr>; })}</tbody></STablo></div>}{tumu}
    {f.sigortaci && <Aciklama>{`Dağılım Toplamı: ${ay(eur(toplam))}`}</Aciklama>}
    <button className="btn2 kucuk" disabled={!f.sigortaci || !f.tarih || !f.referans.trim() || !f.bildirim.trim() || !(toplam > 0)} onClick={kaydet}>Dosyalara Dağıt</button></>;
}

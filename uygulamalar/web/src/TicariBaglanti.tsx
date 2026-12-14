import { useEffect, useState } from 'react';
import { istek } from './api';
import { sayiOku, tarih } from './bicim';
import { Talimat } from './BolumAciklama';

type Yap = (f: () => Promise<any>, tamam?: string) => Promise<void> | void;
const eur = (n: number) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;

/** YG-1318, YG-1321: muhasebe programından veya e-fatura entegratöründen gelen fatura bilgisi; Ticari Sorumlu kontrol edip tek düğmeyle işler (kur sistemce). */
export function MuhasebeGelenFatura({ fatura, yap }: { fatura: string; yap: Yap }) {
  const [g, setG] = useState<{ kaynak: string; no: string; tarih: string; ettn: string | null; pdf: string | null; gelis: string } | null>(null);
  useEffect(() => { void istek<{ gelen: typeof g }>(`/fatura/${fatura}/gelen-bilgi`).then((r) => setG(r.gelen)).catch(() => setG(null)); }, [fatura]);
  if (!g) return null;
  return <div className="not">{g.kaynak}: Fatura {g.no} · {tarih(g.tarih)}{g.ettn ? ` · ETTN ${g.ettn}` : ''} · {g.pdf ? 'PDF ekli' : 'PDF yok'}
    {g.pdf && <button className="btn2 kucuk" onClick={() => void yap(() => istek(`/fatura/${fatura}/bilgi`, { no: g.no, tarih: g.tarih, pdf: g.pdf, gelis: g.gelis }), 'Fatura bilgisi kaydedildi.')}>Gelen Bilgiyle Kaydet</button>}</div>;
}

type Ob = { kimlik: string; fatura_ref: string | null; tutar_eur: string; alici: string; baglanti: string | null; durum: string; odenen_eur: string | null; komisyon_eur: string | null; islem_no: string | null };
/** YG-903, YG-1323: ödeme bağlantısı (sanal POS, 3D Secure) ve POS tahsilatında kart komisyonu; banka/ödeme kuruluşu seçilene kadar görünmez (yalnız havale). */
export function OdemeBaglantisi({ fatura, yap }: { fatura: string; yap: Yap }) {
  const [acik, setAcik] = useState(false); const [l, setL] = useState<Ob[]>([]); const [p, setP] = useState({ tutar: '', komisyon: '', tarih: '' });
  const yk = () => istek<Ob[]>('/odeme-baglantisi').then((x) => setL(x.filter((o) => o.fatura_ref === fatura))).catch(() => setL([]));
  useEffect(() => { void istek<{ acik: boolean }>('/odeme-baglantisi/durum').then((r) => { setAcik(r.acik); if (r.acik) void yk(); }).catch(() => setAcik(false)); }, [fatura]);
  if (!acik) return null;
  const bugun = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  const sayi = (x: string) => sayiOku(x);
  return <>
    <button className="btn2 kucuk" onClick={() => void yap(() => istek('/odeme-baglantisi', { fatura }).then(yk), 'Ödeme bağlantısı oluşturuldu; müşteriye iletiniz.')}>Ödeme Bağlantısı Oluştur</button>
    {l.map((o) => <div className="soru" key={o.kimlik}><span>{eur(Number(o.tutar_eur))} · {o.alici} · {o.durum}{o.baglanti && o.durum === 'Oluşturuldu' ? ` · ${o.baglanti}` : ''}{o.odenen_eur ? ` · Ödenen ${eur(Number(o.odenen_eur))}` : ''}{o.komisyon_eur ? ` · Komisyon ${eur(Number(o.komisyon_eur))}` : ''}</span>
      {o.durum === 'Ödendi' && <button className="btn2 kucuk" onClick={() => void yap(() => istek('/tahsilat', { fatura, odemeBaglantisi: o.kimlik, tarih: bugun }).then(yk), 'Tahsilat kaydedildi.')}>Tahsilatı Kaydet</button>}</div>)}
    <label htmlFor={`pos-t-${fatura}`}>POS Tutarı (EUR)</label><input id={`pos-t-${fatura}`} inputMode="decimal" value={p.tutar} onChange={(e) => setP({ ...p, tutar: e.target.value })} />
    <label htmlFor={`pos-k-${fatura}`}>Kart Komisyonu (EUR)</label><input id={`pos-k-${fatura}`} inputMode="decimal" value={p.komisyon} onChange={(e) => setP({ ...p, komisyon: e.target.value })} />
    <label htmlFor={`pos-d-${fatura}`}>Tahsilat Tarihi</label><input id={`pos-d-${fatura}`} type="date" value={p.tarih} onChange={(e) => setP({ ...p, tarih: e.target.value })} />
    <button className="btn2 kucuk" disabled={!p.tutar || !p.tarih} onClick={() => void yap(() => istek('/tahsilat', { fatura, kanal: 'POS', tutar: sayi(p.tutar), tarih: p.tarih, kartKomisyonu: p.komisyon ? sayi(p.komisyon) : undefined }), 'POS tahsilatı kaydedildi.')}>POS Tahsilatı</button>
  </>;
}

/** YG-766: sigorta faturasının kur farkı faturası; muhasebe programından gelir veya Ticari Sorumlu girer; RP-TIC-001'de gösterilir. */
export function KurFarkiFaturasi({ fatura, yap }: { fatura: string; yap: Yap }) {
  const [l, setL] = useState<{ fatura_no: string; tarih: string; tutar_tl: string; kaynak: string }[]>([]); const [f, setF] = useState({ no: '', tarih: '', tl: '' });
  const yk = () => istek<typeof l>(`/fatura/${fatura}/kur-farki-faturalari`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [fatura]);
  const sayi = (x: string) => sayiOku(x);
  return <details><summary>Kur Farkı Faturası{l.length ? ` (${l.length})` : ''}</summary><Talimat b="Kur Farkı Faturası" />
    {l.map((x) => <div className="soru" key={x.fatura_no}><span>{x.fatura_no} · {tarih(x.tarih)} · {Number(x.tutar_tl).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL · {x.kaynak}</span></div>)}
    <label htmlFor={`kf-n-${fatura}`}>Kur Farkı Faturası No</label><input id={`kf-n-${fatura}`} value={f.no} onChange={(e) => setF({ ...f, no: e.target.value })} />
    <label htmlFor={`kf-t-${fatura}`}>Fatura Tarihi</label><input id={`kf-t-${fatura}`} type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} />
    <label htmlFor={`kf-tl-${fatura}`}>Tutar (TL)</label><input id={`kf-tl-${fatura}`} inputMode="decimal" value={f.tl} onChange={(e) => setF({ ...f, tl: e.target.value })} />
    <button className="btn2 kucuk" disabled={!f.no || !f.tarih || !f.tl} onClick={() => void yap(() => istek(`/fatura/${fatura}/kur-farki-faturasi`, { no: f.no, tarih: f.tarih, tutarTl: sayi(f.tl) }).then(() => { setF({ no: '', tarih: '', tl: '' }); return yk(); }), 'Kur farkı faturası kaydedildi.')}>Kur Farkı Faturasını Kaydet</button>
  </details>;
}

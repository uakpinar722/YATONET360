import { useEffect, useState } from 'react';
import { istek } from './api';
import { sayiOku, tarih } from './bicim';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type Yap = (f: () => Promise<any>, tamam?: string) => Promise<void> | void;
const eur = (n: number) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;

/** YG-1318, YG-1321: muhasebe programından veya e-fatura entegratöründen gelen fatura bilgisi; Muhasebe ve Finans Uzmanı kontrol edip tek düğmeyle işler (kur sistemce). */
export function MuhasebeGelenFatura({ fatura, yap }: { fatura: string; yap: Yap }) {
  const [g, setG] = useState<{ kaynak: string; no: string; tarih: string; ettn: string | null; pdf: string | null; gelis: string } | null>(null);
  useEffect(() => { void istek<{ gelen: typeof g }>(`/fatura/${fatura}/gelen-bilgi`).then((r) => setG(r.gelen)).catch(() => setG(null)); }, [fatura]);
  if (!g) return null;
  return <div className="not">{g.kaynak}: Fatura {g.no} · {tarih(g.tarih)}{g.ettn ? ` · ETTN ${g.ettn}` : ''} · {g.pdf ? 'PDF ekli' : 'PDF yok'}
    {g.pdf && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/fatura/${fatura}/bilgi`, { no: g.no, tarih: g.tarih, pdf: g.pdf, gelis: g.gelis }), 'Fatura bilgisi kaydedildi.')}>Gelen Bilgiyle Kaydet</button>}</div>;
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
    <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek('/odeme-baglantisi', { fatura }).then(yk), 'Ödeme bağlantısı oluşturuldu; müşteriye iletiniz.')}>Ödeme Bağlantısı Oluştur</button>
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="tutar">Tutar</th><th>Alıcı</th><th className="sut-dar">Durum</th><th>Bağlantı</th><th className="tutar">Ödenen</th><th className="tutar">Komisyon</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((o) => <tr key={o.kimlik}><td data-ad="Tutar" className="tutar">{eur(Number(o.tutar_eur))}</td><td data-ad="Alıcı"><b>{o.alici}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(o.durum)}`}>{o.durum}</em></td><td data-ad="Bağlantı">{o.baglanti && o.durum === 'Oluşturuldu' ? o.baglanti : '—'}</td><td data-ad="Ödenen" className="tutar">{o.odenen_eur ? eur(Number(o.odenen_eur)) : '—'}</td><td data-ad="Komisyon" className="tutar">{o.komisyon_eur ? eur(Number(o.komisyon_eur)) : '—'}</td><td className="sut-dar">
      {o.durum === 'Ödendi' && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek('/tahsilat', { fatura, odemeBaglantisi: o.kimlik, tarih: bugun }).then(yk), 'Tahsilat kaydedildi.')}>Tahsilatı Kaydet</button>}</td></tr>)}</tbody></STablo></div>}
    <label htmlFor={`pos-t-${fatura}`}>POS Tutarı (EUR)</label><input id={`pos-t-${fatura}`} inputMode="decimal" value={p.tutar} onChange={(e) => setP({ ...p, tutar: e.target.value })} />
    <label htmlFor={`pos-k-${fatura}`}>Kart Komisyonu (EUR)</label><input id={`pos-k-${fatura}`} inputMode="decimal" value={p.komisyon} onChange={(e) => setP({ ...p, komisyon: e.target.value })} />
    <label htmlFor={`pos-d-${fatura}`}>Tahsilat Tarihi</label><input id={`pos-d-${fatura}`} type="date" value={p.tarih} onChange={(e) => setP({ ...p, tarih: e.target.value })} />
    <button className="btn2 kucuk birincil" disabled={!p.tutar || !p.tarih} onClick={() => void yap(() => istek('/tahsilat', { fatura, kanal: 'POS', tutar: sayi(p.tutar), tarih: p.tarih, kartKomisyonu: p.komisyon ? sayi(p.komisyon) : undefined }), 'POS tahsilatı kaydedildi.')}>POS Tahsilatı</button>
  </>;
}

/**
 * KUR-Ö1 (CEO 02.01.2027, karar 127; 19.10.2026 kararı, KFF-1, K-132, TM-1): kur farkı faturası hiçbir müşteriye kesilmez; "Kur Farkı Faturası" formu ekrandan kaldırıldı.
 * Karardan önce kaydedilmiş kur farkı faturaları silinmez; faturanın satırında yalnız okunur arşiv listesi olarak görünür (kayıt yoksa hiçbir şey çizilmez).
 * Elle giriş ucu (410) ve muhasebe aktarımı kapalı kalır (ticari_baglanti.ts KUR_FARKI_FATURASI_KAPALI).
 */
export function KurFarkiArsivi({ fatura }: { fatura: string }) {
  const [l, setL] = useState<{ fatura_no: string; tarih: string; tutar_tl: string; kaynak: string }[]>([]);
  useEffect(() => { void istek<typeof l>(`/fatura/${fatura}/kur-farki-faturalari`).then(setL).catch(() => setL([])); }, [fatura]);
  if (!l.length) return null;
  return <details><summary>Kur Farkı Faturaları (Arşiv, {l.length})</summary><Talimat b="Kur Farkı Faturaları (Arşiv)" />
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Fatura No</th><th className="sut-dar">Tarih</th><th className="tutar">Tutar (TL)</th><th>Kaynak</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.fatura_no}><td data-ad="Fatura No"><b>{x.fatura_no}</b></td><td data-ad="Tarih" className="sut-dar">{tarih(x.tarih)}</td><td data-ad="Tutar (TL)" className="tutar">{Number(x.tutar_tl).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td data-ad="Kaynak">{x.kaynak}</td></tr>)}</tbody></STablo></div>
  </details>;
}

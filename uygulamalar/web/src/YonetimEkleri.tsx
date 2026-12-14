import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { tarih } from './bicim';
import { istek } from './api';
import { DosyaBag } from './DosyaBag';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type V = {
  donem: string;
  yogunlasma: { donem: string; toplamEur: number; ilk1: number; ilk3: number; ilkMusteriler: { muhatap: string; pay: number }[]; uyari: string[] };
  kayip: { yat_adi: string; son_kapanis: string; dosya: number }[];
  kademe: { baslik: string; yapan: string; gerekce: string | null; zaman: string }[];
  teklif: { gonderilen: number; onaylanan: number; oran: number | null; ucAylik: number | null; hedef: number; uyari: boolean };
  mali: { ortalamaIsGunu: number | null; hedef: number; asan: { dosyaNo: string; isGunu: number; acik: boolean }[] };
  markaModel: { onayli: M[]; onayBekleyen: M[] };
};
type M = { marka: string; model: string; dosya: number; hizmetTurleri: Record<string, number>; branslar: Record<string, number> };
const t = (x: number) => x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dag = (r: Record<string, number>) => Object.entries(r).map(([k, n]) => `${k}: ${n}`).join(', ');
/** YG-764, 769, 770, 779, 781, 1462, 1536: yönetim raporu ekleri. */
export function YonetimEkleri() {
  const n = new Date(); const [d, setD] = useState(new Date(Date.UTC(n.getFullYear(), n.getMonth() - 1, 1)).toISOString().slice(0, 7)); const [v, setV] = useState<V | null>(null);
  useEffect(() => { void istek<V>(`/yonetim-ekleri?donem=${d}`).then(setV).catch(() => setV(null)); }, [d]);
  if (!v) return null;
  const mm = (l: M[]) => l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Marka / Model</th><th className="tutar">Dosya</th><th>Hizmet Türleri</th><th>Branş</th></tr></thead>
    <tbody>{l.map((x) => <tr key={`${x.marka}${x.model}`}><td data-ad="Marka / Model"><b>{x.marka} {x.model}</b></td><td data-ad="Dosya" className="tutar">{x.dosya}</td><td data-ad="Hizmet Türleri">{dag(x.hizmetTurleri)}</td><td data-ad="Branş">{dag(x.branslar)}</td></tr>)}</tbody></STablo></div>;
  return <details><summary><span className="oz-bas">Yönetim Raporu Ekleri</span><span className="oz-ek">{v.donem}</span></summary><Talimat b="Yönetim Raporu Ekleri" /><label htmlFor="ye-d">Dönem</label><input id="ye-d" type="month" value={d} onChange={(e) => setD(e.target.value)} />
    <div className="bolum">Müşteri Yoğunlaşması ({v.yogunlasma.donem})</div><div className={v.yogunlasma.uyari.length ? 'soru hata' : 'soru'}><span>Ciro {t(v.yogunlasma.toplamEur)} EUR · İlk müşteri %{v.yogunlasma.ilk1} · İlk üç müşteri %{v.yogunlasma.ilk3}{v.yogunlasma.uyari.length ? ` · ${v.yogunlasma.uyari.join('; ')}` : ''}</span></div>
    {v.yogunlasma.ilkMusteriler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Müşteri</th><th className="tutar">Pay</th></tr></thead>
    <tbody>{v.yogunlasma.ilkMusteriler.map((x) => <tr key={x.muhatap}><td data-ad="Müşteri"><b>{x.muhatap}</b></td><td data-ad="Pay" className="tutar">%{x.pay}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Teklif Dönüşümü" /><div className={v.teklif.uyari ? 'soru hata' : 'soru'}><span>Dönem: {v.teklif.onaylanan}/{v.teklif.gonderilen}{v.teklif.oran !== null ? ` · %${v.teklif.oran}` : ''} · Üç aylık ortalama: {v.teklif.ucAylik !== null ? `%${v.teklif.ucAylik}` : '—'} · Hedef en az %{v.teklif.hedef}</span></div>
    <Bolum b="Teknik Bitişten Mali Kapanışa" /><div className="soru"><span>Ortalama {v.mali.ortalamaIsGunu ?? '—'} iş günü · Hedef en çok {v.mali.hedef} iş günü</span></div>
    {v.mali.asan.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="tutar">İş Günü</th><th className="sut-dar">Mali Kapanış</th></tr></thead>
    <tbody>{v.mali.asan.map((x) => <tr key={x.dosyaNo}><td data-ad="Dosya"><b><DosyaBag no={x.dosyaNo} /></b></td><td data-ad="İş Günü" className="tutar"><em className="rozet kirmizi">{x.isGunu}</em></td><td data-ad="Mali Kapanış" className="sut-dar">{x.acik ? <em className="rozet sari">Mali Kapanış Bekliyor</em> : '—'}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Kademe Atlamaları" />{v.kademe.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tarih</th><th>Başlık</th><th>Yapan</th><th>Gerekçe</th></tr></thead>
    <tbody>{v.kademe.map((x, i) => <tr key={i}><td data-ad="Tarih" className="sut-dar">{tarih(x.zaman)}</td><td data-ad="Başlık"><b>{x.baslik}</b></td><td data-ad="Yapan">{x.yapan}</td><td data-ad="Gerekçe">{x.gerekce || '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Dönemde kademe atlaması bulunmamaktadır." adim="Dönemde onay kademesi atlandığında burada gerekçesiyle görünür." />}
    <Bolum b="Sisteme Dönmeyen Yatlar" />{v.kayip.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Yat</th><th className="sut-dar">Son Kapanış</th><th className="tutar">Dosya</th></tr></thead>
    <tbody>{v.kayip.map((x) => <tr key={x.yat_adi}><td data-ad="Yat"><b>{x.yat_adi}</b></td><td data-ad="Son Kapanış" className="sut-dar">{x.son_kapanis.split('-').reverse().join('.')}</td><td data-ad="Dosya" className="tutar">{x.dosya}</td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Son kapanışından 12 ay geçip yeni dosyası açılmayan yat olduğunda burada görünür." />}
    <Bolum b="Marka/Model Bazında Hasar" />{mm(v.markaModel.onayli)}
    {v.markaModel.onayBekleyen.length > 0 && <><div className="not">"Diğer" ile girilip onay bekleyen kayıtlar</div>{mm(v.markaModel.onayBekleyen)}</>}</details>;
}

/** YG-808: iç denetim örneklemi. */
export function IcDenetimOrneklem() {
  const [l, setL] = useState<{ donem: string; kimlik: string; dosya_no: string; havuz: number; denetci: string | null }[] | null>(null);
  const [dl, setDl] = useState<{ kimlik: string; ad_soyad: string }[]>([]); const [sec, setSec] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/ic-denetim/orneklem').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); void istek<typeof dl>('/ic-denetim/denetciler').then(setDl).catch(() => setDl([])); }, []);
  if (!l) return null;
  // YG-1672: Denetçiye Ata (yalnız İç Denetim Müdürüne denetçi listesi gelir)
  return <details><summary>İç Denetim Örneklemi</summary><Talimat b="İç Denetim Örneklemi" />{m && <div className="not" role="status">{m}</div>}{l.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dönem</th><th>Dosya</th><th className="tutar">Havuz</th><th>Denetçi</th></tr></thead>
    <tbody>{l.map((x) => <tr key={`${x.donem}-${x.kimlik}`}><td data-ad="Dönem" className="sut-dar">{x.donem}</td><td data-ad="Dosya"><b><DosyaBag no={x.dosya_no} /></b></td><td data-ad="Havuz" className="tutar">{x.havuz}</td><td data-ad="Denetçi">{x.denetci || (dl.length > 0 ? null : '—')}
    {!x.denetci && dl.length > 0 && <div className="tam"><label htmlFor={`od-${x.kimlik}`}>Denetçi</label><select required id={`od-${x.kimlik}`} value={sec[x.kimlik] ?? ''} onChange={(e) => setSec({ ...sec, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{dl.map((d) => <option key={d.kimlik} value={d.kimlik}>{d.ad_soyad}</option>)}</select>
      <button className="btn2 kucuk" disabled={!sec[x.kimlik]} onClick={() => void istek('/ic-denetim/orneklem/ata', { donem: x.donem, dosya: x.kimlik, denetci: sec[x.kimlik] }).then(() => { setM('Dosya denetçiye atandı.'); return yk(); }).catch((e) => setM(e.message))}>Denetçiye Ata</button></div>}</td></tr>)}</tbody></STablo></div> : <Bos m="Örneklem bulunmamaktadır." adim="Örneklem her dönem kapanan dosyalardan kendiliğinden seçilir; Denetçiye Ata ile dağıtılır." />}</details>;
}

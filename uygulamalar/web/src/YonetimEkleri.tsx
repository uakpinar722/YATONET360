import { useEffect, useState } from 'react';
import { Aciklama } from './Aciklama';
import { Bos } from './Bos';
import { tarih } from './bicim';
import { istek } from './api';
import { DosyaBag } from './DosyaBag';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { Cubuklar, IlerlemeCubugu } from './Grafik';

type V = {
  donem: string; esik: { ilk1: number; ilk3: number; donusumHedef: number; donusumUyari: number; maliHedef: number; maliUyari: number };
  yogunlasma: { donem: string; toplamEur: number; ilk1: number; ilk3: number; ilkMusteriler: { muhatap: string; pay: number }[]; uyari: string[] };
  kayip: { yat_adi: string; son_kapanis: string; dosya: number }[];
  kademe: { baslik: string; yapan: string; gerekce: string | null; zaman: string }[];
  teklif: { gonderilen: number; onaylanan: number; oran: number | null; ucAylik: number | null; hedef: number; uyari: boolean };
  mali: { ortalamaIsGunu: number | null; hedef: number; asan: { dosyaNo: string; isGunu: number; acik: boolean }[] };
  markaModel: { onayli: M[]; onayBekleyen: M[] };
};
type M = { marka: string; model: string; dosya: number; hizmetTurleri: Record<string, number>; branslar: Record<string, number> };
const t = (x: number) => x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dag = (r: Record<string, number>) => <span className="ye-rozetler">{Object.entries(r).map(([k, n]) => <em key={k} className="rozet gri">{k === '—' || !k ? 'Belirtilmemiş' : k} · {n}</em>)}</span>;
/** YG-764, 769, 770, 779, 781, 1462, 1536: yönetim raporu ekleri. */
export function YonetimEkleri() {
  const n = new Date(); const [d, setD] = useState(new Date(Date.UTC(n.getFullYear(), n.getMonth() - 1, 1)).toISOString().slice(0, 7)); const [v, setV] = useState<V | null>(null);
  useEffect(() => { void istek<V>(`/yonetim-ekleri?donem=${d}`).then(setV).catch(() => setV(null)); }, [d]);
  if (!v) return null;
  // CEO 15.12.2026: onaylı ve onay bekleyen marka/model tek tabloda (sütunlar aynı hizada), durum rozette; dağılımlar rozet.
  const mmSatir = [...v.markaModel.onayli.map((x) => ({ ...x, bekliyor: false })), ...v.markaModel.onayBekleyen.map((x) => ({ ...x, bekliyor: true }))];
  const mm = mmSatir.length > 0 && <div className="tablo"><STablo className="kartli ye-mm"><thead><tr><th>Marka / Model</th><th className="sut-dar">Durum</th><th className="tutar">Dosya</th><th>Hizmet Türleri</th><th>Branş</th></tr></thead>
    <tbody>{mmSatir.map((x) => <tr key={`${x.bekliyor}${x.marka}${x.model}`}><td data-ad="Marka / Model"><b>{x.marka} {x.model}</b></td><td data-ad="Durum" className="sut-dar">{x.bekliyor ? <em className="rozet sari">Onay Bekliyor</em> : <em className="rozet yesil">Onaylı</em>}</td><td data-ad="Dosya" className="tutar">{x.dosya}</td><td data-ad="Hizmet Türleri">{dag(x.hizmetTurleri)}</td><td data-ad="Branş">{dag(x.branslar)}</td></tr>)}</tbody></STablo></div>;
  const e = v.esik; const yo = v.yogunlasma;
  const donusumTon = v.teklif.oran === null ? '' : v.teklif.oran >= e.donusumHedef ? 'kpi-yesil' : v.teklif.oran >= e.donusumUyari ? 'kpi-sari' : 'kpi-kirmizi';
  const maliTon = v.mali.ortalamaIsGunu === null ? '' : v.mali.ortalamaIsGunu <= e.maliHedef ? 'kpi-yesil' : v.mali.ortalamaIsGunu <= e.maliUyari ? 'kpi-sari' : 'kpi-kirmizi';
  return <details><summary><span className="oz-bas">Yönetim Raporu Ekleri</span><span className="oz-ek">{v.donem}</span></summary><Talimat b="Yönetim Raporu Ekleri" /><label htmlFor="ye-d">Dönem</label><input id="ye-d" type="month" value={d} onChange={(e) => setD(e.target.value)} />
    {/* CEO 15.12.2026: oranlar kartlarda; renk yalnız tanımlı eşiklerden (yoğunlaşma %${e.ilk1}/%${e.ilk3}, dönüşüm hedefi ve uyarı, mali kapanış hedefi ve uyarı) */}
    <Bolum b="Müşteri Yoğunlaşması" /><p className="ince">Dönem: {yo.donem}</p>
    <div className="kpi-satiri">
      <div className="kpi"><div className="kpi-et">Ciro</div><div className="kpi-deger">{t(yo.toplamEur)} EUR</div><div className="kpi-alt">Son 12 ay</div></div>
      <div className={`kpi ${yo.ilk1 > e.ilk1 ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">İlk Müşterinin Payı</div><div className="kpi-deger">%{yo.ilk1}</div><div className="kpi-alt">Eşik en çok %{e.ilk1}{yo.ilk1 > e.ilk1 ? ' · Eşik Aşıldı' : ''}</div></div>
      <div className={`kpi ${yo.ilk3 > e.ilk3 ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">İlk Üç Müşterinin Payı</div><div className="kpi-deger">%{yo.ilk3}</div><div className="kpi-alt">Eşik en çok %{e.ilk3}{yo.ilk3 > e.ilk3 ? ' · Eşik Aşıldı' : ''}</div></div>
    </div>
    {yo.ilkMusteriler.length > 0 && <div className="grafik-kart tek"><Cubuklar bicim={(x) => `%${x.toLocaleString('tr-TR')}`} veri={yo.ilkMusteriler.map((x) => ({ et: x.muhatap, deger: x.pay, renk: '#1F3A66' }))} /></div>}
    <Bolum b="Teklif Dönüşümü" />
    <div className="kpi-satiri">
      <div className={`kpi ${donusumTon}`}><div className="kpi-et">Dönem Dönüşümü</div><div className="kpi-deger">{v.teklif.oran !== null ? `%${v.teklif.oran}` : '—'}</div><div className="kpi-alt">{v.teklif.onaylanan} onaylanan / {v.teklif.gonderilen} gönderilen teklif</div></div>
      <div className="kpi"><div className="kpi-et">Üç Aylık Ortalama</div><div className="kpi-deger">{v.teklif.ucAylik !== null ? `%${v.teklif.ucAylik}` : '—'}</div><div className="kpi-alt">Son üç dönem</div></div>
      <div className="kpi kpi-brz"><div className="kpi-et">Hedef</div><div className="kpi-deger">%{e.donusumHedef}</div><div className="kpi-alt">En az; %{e.donusumUyari} altı uyarı</div></div>
    </div>
    {/* CEO 30.12.2026: Teklif Dönüşümü grafikli: hedef çizgili iki ilerleme çubuğu ve gönderilen–onaylanan çubukları */}
    <div className="grafik-kart dikey"><div className="gk-sol"><div className="ilc-grup">
      <IlerlemeCubugu et="Dönem Dönüşümü" oran={v.teklif.oran} hedef={e.donusumHedef} uyari={e.donusumUyari} aciklama={`Hedef %${e.donusumHedef}; %${e.donusumUyari} altı uyarı`} />
      <IlerlemeCubugu et="Üç Aylık Ortalama" oran={v.teklif.ucAylik} hedef={e.donusumHedef} uyari={e.donusumUyari} aciklama="Son üç dönemin ortalaması" /></div></div>
      <div className="gk-sag"><Cubuklar veri={[{ et: 'Gönderilen', deger: v.teklif.gonderilen, renk: '#1F3A66' }, { et: 'Onaylanan', deger: v.teklif.onaylanan, renk: '#2E7D4F' }]} /></div></div>
    <Bolum b="Teknik Bitişten Mali Kapanışa" />
    <div className="kpi-satiri">
      <div className={`kpi ${maliTon}`}><div className="kpi-et">Ortalama Süre</div><div className="kpi-deger">{v.mali.ortalamaIsGunu !== null ? `${v.mali.ortalamaIsGunu} İş Günü` : '—'}</div><div className="kpi-alt">{v.mali.ortalamaIsGunu === null ? 'Dönemde teknik bitişi olan dosya yok' : 'Teknik bitişten mali kapanışa'}</div></div>
      <div className="kpi kpi-brz"><div className="kpi-et">Hedef</div><div className="kpi-deger">{e.maliHedef} İş Günü</div><div className="kpi-alt">En çok; {e.maliUyari} iş günü üstü uyarı</div></div>
      <div className={`kpi ${v.mali.asan.length ? 'kpi-kirmizi' : 'kpi-yesil'}`}><div className="kpi-et">Hedefi Aşan Dosya</div><div className="kpi-deger">{v.mali.asan.length}</div><div className="kpi-alt">{v.mali.asan.length ? 'Aşağıdaki tabloda' : 'Yok'}</div></div>
    </div>
    {v.mali.asan.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="tutar">İş Günü</th><th className="sut-dar">Mali Kapanış</th></tr></thead>
    <tbody>{v.mali.asan.map((x) => <tr key={x.dosyaNo}><td data-ad="Dosya"><b><DosyaBag no={x.dosyaNo} /></b></td><td data-ad="İş Günü" className="tutar"><em className="rozet kirmizi">{x.isGunu}</em></td><td data-ad="Mali Kapanış" className="sut-dar">{x.acik ? <em className="rozet sari">Mali Kapanış Bekliyor</em> : '—'}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Kademe Atlamaları" />{v.kademe.length ? <div className="tablo"><STablo className="kartli kademe-tablo"><thead><tr><th className="sut-dar">Tarih</th><th>Başlık</th><th>Yapan</th><th>Gerekçe</th></tr></thead>
    <tbody>{v.kademe.map((x, i) => <tr key={i}><td data-ad="Tarih" className="sut-dar">{tarih(x.zaman)}</td><td data-ad="Başlık"><b>{x.baslik}</b></td><td data-ad="Yapan">{x.yapan}</td><td data-ad="Gerekçe">{x.gerekce || '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Dönemde kademe atlaması bulunmamaktadır." adim="Dönemde onay kademesi atlandığında burada gerekçesiyle görünür." />}
    <Bolum b="Sisteme Dönmeyen Yatlar" />{v.kayip.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Yat</th><th className="sut-dar">Son Kapanış</th><th className="tutar">Dosya</th></tr></thead>
    <tbody>{v.kayip.map((x) => <tr key={x.yat_adi}><td data-ad="Yat"><b>{x.yat_adi}</b></td><td data-ad="Son Kapanış" className="sut-dar">{x.son_kapanis.split('-').reverse().join('.')}</td><td data-ad="Dosya" className="tutar">{x.dosya}</td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Son kapanışından 12 ay geçip yeni dosyası açılmayan yat olduğunda burada görünür." />}
    <Bolum b="Marka/Model Bazında Hasar" />{mm || <Bos m="Dönemde marka/model kaydı bulunmamaktadır." adim="Dosyalarda yatın marka ve modeli girildiğinde burada dağılım oluşur." />}
    {v.markaModel.onayBekleyen.length > 0 && <Aciklama>"Onay Bekliyor" satırları "Diğer" ile girilip ana veriye eklenmeyi bekleyen marka/modellerdir.</Aciklama>}</details>;
}

/** YG-808: iç denetim örneklemi. */
export function IcDenetimOrneklem() {
  const [l, setL] = useState<{ donem: string; kimlik: string; dosya_no: string; havuz: number; denetci: string | null }[] | null>(null);
  const [dl, setDl] = useState<{ kimlik: string; ad_soyad: string }[]>([]); const [sec, setSec] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/ic-denetim/orneklem').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); void istek<typeof dl>('/ic-denetim/denetciler').then(setDl).catch(() => setDl([])); }, []);
  if (!l) return null;
  // YG-1672: Denetçiye Ata (yalnız Risk Uzmanına denetçi listesi gelir)
  return <details><summary>İç Denetim Örneklemi</summary><Talimat b="İç Denetim Örneklemi" />{m && <div className="not" role="status">{m}</div>}{l.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dönem</th><th>Dosya</th><th className="tutar">Havuz</th><th>Denetçi</th></tr></thead>
    <tbody>{l.map((x) => <tr key={`${x.donem}-${x.kimlik}`}><td data-ad="Dönem" className="sut-dar">{x.donem}</td><td data-ad="Dosya"><b><DosyaBag no={x.dosya_no} /></b></td><td data-ad="Havuz" className="tutar">{x.havuz}</td><td data-ad="Denetçi">{x.denetci || (dl.length > 0 ? null : '—')}
    {!x.denetci && dl.length > 0 && <div className="tam"><label htmlFor={`od-${x.kimlik}`}>Denetçi</label><select required id={`od-${x.kimlik}`} value={sec[x.kimlik] ?? ''} onChange={(e) => setSec({ ...sec, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{dl.map((d) => <option key={d.kimlik} value={d.kimlik}>{d.ad_soyad}</option>)}</select>
      <button className="btn2 kucuk birincil" disabled={!sec[x.kimlik]} onClick={() => void istek('/ic-denetim/orneklem/ata', { donem: x.donem, dosya: x.kimlik, denetci: sec[x.kimlik] }).then(() => { setM('Dosya denetçiye atandı.'); return yk(); }).catch((e) => setM(e.message))}>Denetçiye Ata</button></div>}</td></tr>)}</tbody></STablo></div> : <Bos m="Örneklem bulunmamaktadır." adim="Örneklem her dönem kapanan dosyalardan kendiliğinden seçilir; Denetçiye Ata ile dağıtılır." />}</details>;
}

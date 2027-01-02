import { useEffect, useState, type ReactNode } from 'react';
import { DisGeri, Sarmal } from './DisAna';
import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { EksikSatiri, eksikAlanlar } from './Eksik';
import { AD, AlanIzgara } from './AlanDeger';
import { GelenBildirimler, type GelenBildirim } from './GelenBildirimler';
import { STablo, durumRenk } from './SiraliTablo';
import { Bos } from './Bos';
import { istek } from './api';
import { eur, sayiOku, tarih, dosyaEt } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';

const BOS = { hasarNo: '', policeNo: '', yatAdi: '', konum: '', ozet: '', sahipAd: '', sahipTel: '', yetkili: '', hizmet: '', yetkiSiniri: '', onayKanali: 'YATONET 360' };

/** YG-438, YG-446: sigorta şirketi kullanıcısının hasar ihbarı (Sigorta Görevlendirmesi); hasar dosya no zorunlu, poliçe no isteğe bağlı. */
export function SigortaIhbar({ sonra, acik = false }: { sonra: () => void; acik?: boolean }) { // EKS-7: ana sayfadaki düğmeyle açık gelir
  const [f, setF] = useState(BOS); const [m, setM] = useState(''); const [ac, setAc] = useState(acik);
  // CEO 31.12.2026: zorunlu alanlar yıldızlı; gönder düğmesinin üstünde hangi bilginin eksik olduğu yazar (düğme sessizce kapalı kalmaz)
  const A = (k: keyof typeof BOS, et: string, z = false) => <div><label htmlFor={`si-${k}`}>{et}{z && <span className="zorunlu-yildiz" aria-hidden="true"> *</span>}</label><input id={`si-${k}`} required={z} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  const eksik = eksikAlanlar([{ ad: 'Hasar Dosya No', id: 'si-hasarNo', dolu: Boolean(f.hasarNo.trim()) }, { ad: 'Yat Adı', id: 'si-yatAdi', dolu: Boolean(f.yatAdi.trim()) }, { ad: 'Yatın Bulunduğu Yer', id: 'si-konum', dolu: Boolean(f.konum.trim()) }, { ad: 'Olay Özeti', id: 'si-ozet', dolu: Boolean(f.ozet.trim()) }]);
  return <details className="ozet" open={ac} onToggle={(e) => setAc((e.target as HTMLDetailsElement).open)}><summary>Hasar İhbarı / Görevlendirme</summary><Talimat b="Hasar İhbarı / Görevlendirme" /><SonucSatiri m={m} />
    <div className="form-iki">{A('hasarNo', 'Hasar Dosya No', true)}{A('policeNo', 'Poliçe No (Varsa)')}{A('yatAdi', 'Yat Adı', true)}{A('konum', 'Yatın Bulunduğu Yer', true)}</div>
    <label htmlFor="si-ozet">Olay Özeti<span className="zorunlu-yildiz" aria-hidden="true"> *</span></label><textarea required id="si-ozet" value={f.ozet} onChange={(e) => setF({ ...f, ozet: e.target.value })} />
    <div className="form-iki">{A('hizmet', 'İstenen Hizmet')}{A('yetkili', 'Dosya Yetkilisi (Ad, Telefon)')}</div>
    <div className="yan"><label htmlFor="si-ys">Dosya Yetkilisinin Yetki Sınırı (EUR, Varsa)</label><input id="si-ys" inputMode="decimal" value={f.yetkiSiniri} onChange={(e) => setF({ ...f, yetkiSiniri: e.target.value })} />
    <label htmlFor="si-ok">Onay Kanalı</label><select id="si-ok" value={f.onayKanali} onChange={(e) => setF({ ...f, onayKanali: e.target.value })}><option>YATONET 360</option><option>Sözleşmede Tanımlı Kurumsal E-posta</option></select></div>
    <div className="form-iki">{A('sahipAd', 'Yat Sahibi Adı (Varsa)')}{A('sahipTel', 'Yat Sahibi Telefonu (Varsa)')}</div>
    <EksikSatiri eksik={eksik.map((x) => x.ad)} eylem="İhbar gönderilemez" alanlar={eksik} />
    <button className="btn2 birincil" disabled={eksik.length > 0} onClick={() => void istek<{ talepNo: string }>('/sigorta/gorevlendirme', { ...f, yetkiSiniri: f.yetkiSiniri ? sayiOku(f.yetkiSiniri) : undefined }).then((r) => { setM(`İhbarınız ${r.talepNo} numarasıyla alındı.`); setF(BOS); sonra(); }).catch((e) => setM(hataIletisi(e)))}>İhbarı Gönder</button></details>;
}

type Rapor = { kimlik: string; donem: string; kesim_tarihi: string; itiraz_son: string | null; durum: string; satirlar: { kimlik: string; dosya_no: string; yat_adi?: string | null; fatura_no: string; acik_bakiye: string; itiraz_edildi: boolean; mutabik: boolean }[] };
/** YG-1571: Raporlar; aylık mutabakat raporu ve itiraz süresi içinde satır bazında "İtiraz Et". */
export function SigortaMutabakat({ gomulu = false }: { gomulu?: boolean } = {}) {
  const [l, setL] = useState<Rapor[] | null>(null); const [n, setN] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<Rapor[]>('/sigorta/mutabakat').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const bugun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  return <Sarmal gomulu={gomulu} baslik="Aylık Mutabakat Raporları" ozet={<span className="oz-bas">Aylık Mutabakat Raporları</span>}><SonucSatiri m={m} />
    {l.length === 0 ? <Bos m="Gönderilmiş mutabakat raporu bulunmamaktadır." adim="Aylık mutabakat raporu gönderildiğinde burada görünür." /> : l.map((r) => <div key={r.kimlik}><b>{r.donem} · {r.durum}{r.itiraz_son ? ` · İtiraz Son: ${r.itiraz_son.split('-').reverse().join('.')}` : ''}</b>
      {r.satirlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya</th><th className="sut-dar">Fatura No</th><th className="tutar">Açık Bakiye (EUR)</th><th className="sut-dar">Durum</th><th>İtiraz</th></tr></thead>
      <tbody>{r.satirlar.map((s) => <tr key={s.kimlik}><td data-ad="Dosya"><b>{dosyaEt(s.dosya_no, s.yat_adi)}</b></td><td data-ad="Fatura No" className="sut-dar">{s.fatura_no}</td><td data-ad="Açık Bakiye (EUR)" className="tutar">{Number(s.acik_bakiye).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td data-ad="Durum" className="sut-dar">{s.itiraz_edildi ? <em className="rozet kirmizi">İtiraz Edildi</em> : s.mutabik ? <em className="rozet yesil">Mutabık</em> : '—'}</td><td data-ad="İtiraz">
        {!s.itiraz_edildi && !s.mutabik && r.itiraz_son && r.itiraz_son >= bugun && <div className="tam"><label htmlFor={`sm-${s.kimlik}`}>İtiraz Notu</label><input id={`sm-${s.kimlik}`} value={n[s.kimlik] ?? ''} onChange={(e) => setN({ ...n, [s.kimlik]: e.target.value })} />
          <button className="btn hayir" disabled={!(n[s.kimlik] ?? '').trim()} onClick={() => void istek(`/mutabakat-satiri/${s.kimlik}/itiraz`, { not: n[s.kimlik] }).then(() => { setM('İtirazınız kaydedildi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>İtiraz Et</button></div>}</td></tr>)}</tbody></STablo></div>}</div>)}</Sarmal>;
}

/** YG-446: sigorta kullanıcısı dosyadaki talimat değişikliğini portaldan bildirir; Talimat ve Karar Kayıtlarına yetkili kaynak olarak düşer. */
export function SigortaTalimat({ dosyalar, acik = false }: { dosyalar: { kimlik: string; ad: string }[]; acik?: boolean }) { // EKS-7: ana sayfadaki düğmeyle açık gelir
  const [d, setD] = useState(''); const [x, setX] = useState(''); const [m, setM] = useState('');
  if (!dosyalar.length) return null;
  return <details open={acik || undefined}><summary>Talimat Değişikliği Bildir</summary><Talimat b="Talimat Değişikliği Bildir" /><SonucSatiri m={m} />
    <label htmlFor="st-d">Dosya</label><select id="st-d" value={d} onChange={(e) => setD(e.target.value)}><option value="">Seçiniz</option>{dosyalar.map((z) => <option key={z.kimlik} value={z.kimlik}>{z.ad}</option>)}</select>
    <label htmlFor="st-m">Talimat Değişikliği</label><textarea id="st-m" rows={2} value={x} onChange={(e) => setX(e.target.value)} />
    <button className="btn2 kucuk birincil" disabled={!d || !x.trim()} onClick={() => void istek(`/sigorta/dosya/${d}/talimat-degisikligi`, { metin: x }).then(() => { setM('Talimat değişikliğiniz iletildi.'); setX(''); }).catch((e) => setM(hataIletisi(e)))}>Gönder</button></details>;
}

type DosyaAyrinti = { /** SGB-1 */ bildirimler?: GelenBildirim[]; dosyaNo: string; hasarNo: string | null; policeNo: string | null; yat: string; durum: string; ilerleme: number; asamalar: { ad: string; tarih: string | null }[]; teklifler: { kimlik: string; teklif_no: string; surum_no: number; teklif_turu: string; statu: string; karar: string | null; genel_toplam_eur: string; onaylayan?: string | null }[]; raporlar: { kimlik: string; rapor_no: string; rapor_turu: string }[]; kapanisOzeti?: string | null };
/** YG-438: dosyanın salt okunur ayrıntısı; aşama tarihleri, gönderilmiş teklifler ve onaylı raporlar. Firma adı ve maliyet görünmez. */
export function SigortaDosyaAyrinti({ dosyalar, secili, id, geri, ekler }: { dosyalar: { kimlik: string; ad: string }[]; secili?: { id: string; n: number }; /** K27: id verilirse ayrıntı ayrı ekran olarak açılır (seçim kutusu yok, S1-057) */ id?: string; geri?: () => void; ekler?: ReactNode }) {
  const [d, setD] = useState(''); const [v, setV] = useState<DosyaAyrinti | null>(null); const [m, setM] = useState(''); const [ac, setAc] = useState(false);
  useEffect(() => { if (secili?.id) { setD(secili.id); setAc(true); } }, [secili?.id, secili?.n]); // EKSD-16: tablodaki Aç düğmesi
  useEffect(() => { setV(null); setM(''); if (d) void istek<DosyaAyrinti>(`/sigorta/dosya/${d}`).then(setV).catch((e) => setM(hataIletisi(e))); }, [d]);
  useEffect(() => { if (id) setD(id); }, [id]);
  if (!dosyalar.length && !id) return null;
  const ic = <><SonucSatiri hata={m} />
    {!id && <><label htmlFor="sda-d">Dosya</label><select id="sda-d" value={d} onChange={(e) => setD(e.target.value)}><option value="">Seçiniz</option>{dosyalar.map((z) => <option key={z.kimlik} value={z.kimlik}>{z.ad}</option>)}</select></>}
    {v && <>
      {/* YAN-1 (CEO 30.12.2026): dosya bilgisi noktalı tek satır yerine alan–değer ızgarasında (3 / 2 / 1 sütun). */}
      <AlanIzgara><AD et="Dosya No">{dosyaEt(v.dosyaNo, v.yat)}</AD><AD et="Durum">{v.durum}</AD><AD et="Hasar Dosya No">{v.hasarNo}</AD><AD et="Poliçe No">{v.policeNo}</AD><AD et="İlerleme">%{v.ilerleme}</AD></AlanIzgara>
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Aşama</th><th>Tarih</th></tr></thead><tbody>{v.asamalar.filter((a) => a.tarih).map((a) => <tr key={a.ad}><td data-etiket="Aşama">{a.ad}</td><td data-etiket="Tarih">{tarih(a.tarih!)}</td></tr>) /* U6-Y05 (K42): boş tarih satırı yok */}</tbody></STablo></div>
      <Bolum b="Teklifler" />
      {v.teklifler.length === 0 ? <Bos m="Gönderilmiş teklif bulunmamaktadır." adim="Dosyanız için teklif gönderildiğinde burada onayınıza sunulur." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Teklif No</th><th className="sut-dar">Tür</th><th className="sut-dar">Statü</th><th className="sut-dar">Karar</th><th className="sut-dar">Onaylayan</th><th className="tutar">Genel Toplam</th></tr></thead>
        <tbody>{v.teklifler.map((x) => <tr key={x.kimlik}><td data-ad="Teklif No"><b>{x.teklif_no}{x.surum_no > 1 ? ` · Revizyon ${x.surum_no}` : ''}</b></td><td data-ad="Tür" className="sut-dar">{x.teklif_turu}</td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(x.statu)}`}>{x.statu}</em></td><td data-ad="Karar" className="sut-dar">{x.karar ? <em className={`rozet ${durumRenk(x.karar)}`}>{x.karar}</em> : '—'}</td><td data-ad="Onaylayan" className="sut-dar">{x.onaylayan ?? '—'}</td><td data-ad="Genel Toplam" className="tutar">{eur(x.genel_toplam_eur)}</td></tr>)}</tbody></STablo></div>}
      <Bolum b="Teknik Raporlar" />{/* S1-058: aylık mutabakattan ayrışsın */}
      {v.raporlar.length === 0 ? <Bos m="Onaylı rapor bulunmamaktadır." adim="Teknik rapor onaylandığında burada görünür. Ek rapor ihtiyacınızı Dosya Sorumlusuna iletmenizi rica ederiz." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Rapor No</th><th>Rapor Türü</th></tr></thead>
        <tbody>{v.raporlar.map((x) => <tr key={x.kimlik}><td data-ad="Rapor No"><b><a href={`/api/sigorta/rapor/${x.kimlik}`} target="_blank" rel="noreferrer">{x.rapor_no}</a></b></td><td data-ad="Rapor Türü">{x.rapor_turu}</td></tr>)}</tbody></STablo></div>}
      <GelenBildirimler l={v.bildirimler ?? []} bos="Bu dosya için size gönderilen yazılar burada listelenir." />{/* SGB-1 */}
      {v.kapanisOzeti && <><Bolum b="Kapanış Özeti" /><div className="soru"><span>Dosya kapanmıştır. <a href={`/api/sigorta/kapanis-ozeti/${v.kapanisOzeti}`} target="_blank" rel="noreferrer">Nihai Kapanış Özeti (PDF)</a></span></div></>}
    </>}
  </>;
  if (id) return <div className="dis-ana"><DisGeri geri={geri ?? (() => undefined)} baslik={v ? dosyaEt(v.dosyaNo, v.yat) : 'Dosya Ayrıntısı'} />{ekler}{ic}</div>;
  return <details open={ac} onToggle={(e) => setAc(e.currentTarget.open)}><summary>Dosya Ayrıntısı</summary><Talimat b="Dosya Ayrıntısı" />{ic}</details>;
}

/** YG-446: şirketteki bir kullanıcının hesabının kapatılması talebi; Müşteri ve Paydaş Gelişim Uzmanı değerlendirir. */
export function SigortaKullaniciKapatma() {
  const [l, setL] = useState<{ kimlik: string; ad_soyad: string }[]>([]); const [f, setF] = useState({ kullanici: '', gerekce: '' }); const [m, setM] = useState('');
  useEffect(() => { void istek<{ kullanicilar: { kimlik: string; ad_soyad: string }[] }>('/sigorta/kullanicilarim').then((r) => setL(r.kullanicilar)).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <details><summary>Kullanıcı Hesabı Kapatma Talebi</summary><Talimat b="Kullanıcı Hesabı Kapatma Talebi" /><SonucSatiri m={m} />
    <label htmlFor="sk-k">Kullanıcı</label><select id="sk-k" value={f.kullanici} onChange={(e) => setF({ ...f, kullanici: e.target.value })}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select>
    <label htmlFor="sk-g">Gerekçe</label><input id="sk-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    <button className="btn2 kucuk birincil" disabled={!f.kullanici || !f.gerekce.trim()} onClick={() => void istek('/sigorta/kullanici-kapatma-talebi', f).then(() => { setM('Talebiniz iletildi.'); setF({ kullanici: '', gerekce: '' }); }).catch((e) => setM(hataIletisi(e)))}>Talep Gönder</button></details>;
}

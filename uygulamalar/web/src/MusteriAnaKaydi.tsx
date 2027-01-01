import { AD } from './AlanDeger';
import { noBolme } from './DosyaNo';
import { Bos } from './Bos';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { eur, tarih } from './bicim';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type Ara = { taraf_no: string; unvan_ad_soyad: string; musteri_turu: string | null; telefon: string | null };
type K = Record<string, string | number | boolean | null | string[]>;
interface V { kimlik: K; acikAlacakEur: number; faturalar: K[]; sozlesmeler: K[]; yetkiBelgeleri: K[]; yetkililer: K[]; yatlar: K[]; dosyalar: K[] }
const SEKME = ['Kimlik', 'Açık Alacak', 'Sözleşmeler', 'Yetki Belgeleri', 'Yatlar', 'Yat Kullanım Takvimi', 'Dosyalar'] as const;

/** YG-106: Yat Kullanım Takvimi (12 ay); sistem satırları ve Dosya Sorumlusunun girdiği dönemler; iş ile kullanım çakışması uyarısı. */
function YatTakvimi({ yatlar }: { yatlar: K[] }) {
  type T = { yat: string; kislamaYeri: string | null; donemler: { kimlik: string; tur: string; baslangic: string; bitis: string; konum: string | null; aciklama: string | null; giren: string }[]; sistem: { tur: string; baslangic: string | null; bitis: string; aciklama: string | null }[]; uyarilar: string[]; turler: string[] };
  const [yat, setYat] = useState(String(yatlar[0]?.kimlik ?? '')); const [v, setV] = useState<T | null>(null); const [f, setF] = useState({ tur: 'Kullanım', baslangic: '', bitis: '', konum: '', aciklama: '' }); const [m, setM] = useState('');
  const yk = (id = yat) => { if (id) void istek<T>(`/yat/${id}/kullanim-takvimi`).then(setV).catch((e) => setM(e.message)); };
  useEffect(() => yk(), [yat]);
  if (!yatlar.length) return <div className="bos">Yat yok.</div>;
  const ar = (a: string | null, b: string) => (a && a !== b ? `${tarih(a)} – ${tarih(b)}` : tarih(b));
  return <>{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="yt-y">Yat</label><select id="yt-y" value={yat} onChange={(e) => setYat(e.target.value)}>{yatlar.map((x) => <option key={String(x.kimlik)} value={String(x.kimlik)}>{String(x.yat_adi)}</option>)}</select>
    {v && <>
      {v.uyarilar.map((x, n) => <div key={n} className="uyari">{x}</div>)}
      {v.kislamaYeri && <AD et="Kışlama yeri">{v.kislamaYeri}</AD>}
      {v.sistem.length + v.donemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Aralık</th><th className="sut-dar">Tür</th><th>Açıklama</th><th className="sut-dar">Kaynak</th></tr></thead>
      <tbody>{[...v.sistem.map((x) => ({ ...x, el: false })), ...v.donemler.map((x) => ({ tur: x.tur, baslangic: x.baslangic, bitis: x.bitis, aciklama: [x.konum, x.aciklama, x.giren].filter(Boolean).join(' · '), el: true }))]
        .sort((a, b) => (a.baslangic ?? a.bitis).localeCompare(b.baslangic ?? b.bitis)).map((x, n) => <tr key={n}><td data-ad="Aralık" className="sut-dar">{ar(x.baslangic, x.bitis)}</td><td data-ad="Tür" className="sut-dar"><b>{x.tur}</b></td><td data-ad="Açıklama">{x.aciklama || '—'}</td><td data-ad="Kaynak" className="sut-dar">{x.el ? '—' : <em className="rozet gri">Sistem</em>}</td></tr>)}</tbody></STablo></div>}
      <div className="ozet">
        <label htmlFor="yt-t">Dönem Türü</label><select id="yt-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{v.turler.map((x) => <option key={x}>{x}</option>)}</select>
        <div className="iki-tarih"><div><label htmlFor="yt-b">Başlangıç</label><input id="yt-b" type="date" value={f.baslangic} onChange={(e) => setF({ ...f, baslangic: e.target.value })} /></div><div><label htmlFor="yt-e">Bitiş</label><input id="yt-e" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div></div>
        <label htmlFor="yt-k">Konum</label><input id="yt-k" value={f.konum} onChange={(e) => setF({ ...f, konum: e.target.value })} />
        <label htmlFor="yt-a">Açıklama</label><input id="yt-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!f.baslangic || !f.bitis} onClick={() => void istek(`/yat/${yat}/kullanim-donemi`, f).then(() => { setM('Dönem kaydedildi.'); yk(); }).catch((e) => setM(e.message))}>Dönemi Kaydet</button>
      </div>
    </>}
  </>;
}

/** YG-106: Müşteri Ana Kaydı; arama, kimlik ve vergi bilgileri, açık alacak, sözleşmeler, yetki belgeleri, yatlar ve dosyalar. */
export function MusteriAnaKaydi() {
  const [q, setQ] = useState(''); const [aradi, setAradi] = useState(false); const [l, setL] = useState<Ara[]>([]); const [v, setV] = useState<V | null>(null); const [s, setS] = useState<(typeof SEKME)[number]>('Kimlik'); const [h, setH] = useState('');
  const ac = (no: string) => { setH(''); void istek<V>(`/taraf/${encodeURIComponent(no)}/ana-kayit`).then((r) => { setV(r); setS('Kimlik'); }).catch((e) => setH(e.message)); };
  const satir = (et: string, d: unknown) => (d === null || d === undefined || d === '' ? null : <div key={et}><b>{et}:</b> {Array.isArray(d) ? d.join(', ') : String(d)}</div>);
  const k = v?.kimlik;
  return <details><summary>Müşteri Ana Kaydı</summary><Talimat b="Müşteri Ana Kaydı" />{h && <div className="hata" role="alert">{h}</div>}
    {/* CEO 15.12.2026: arama kutusu ve düğme aynı satırda; sonuçlar sıralanabilir tabloda */}
    <form className="arama-satiri" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) void istek<Ara[]>(`/taraf/ara?q=${encodeURIComponent(q.trim())}`).then((x) => { setL(x); setAradi(true); }).catch((er) => setH(er.message)); }}>
      <div><label htmlFor="ma-q">Müşteri Ara</label><input id="ma-q" type="search" placeholder="Ad Soyad, Unvan, Vergi No veya TCKN" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <button type="submit" className="btn2 birincil" disabled={q.trim().length < 2}>Ara</button></form>
    {aradi && l.length === 0 && <Bos m="Aramanıza uyan müşteri bulunmamaktadır." adim="Adın veya unvanın bir bölümünü, ya da vergi numarası veya TCKN'nin tamamını yazarak yeniden arayınız." />}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Müşteri</th><th className="sut-dar">Taraf No</th><th className="sut-dar">Müşteri Türü</th><th className="sut-dar" /></tr></thead>
      <tbody>{l.map((x) => <tr key={x.taraf_no}><td data-ad="Müşteri"><b>{x.unvan_ad_soyad}</b></td><td data-ad="Taraf No" className="sut-dar">{x.taraf_no}</td><td data-ad="Müşteri Türü" className="sut-dar">{x.musteri_turu ? <em className="rozet gri">{x.musteri_turu}</em> : '—'}</td><td className="sut-dar"><button className="btn2 kucuk birincil" onClick={() => ac(x.taraf_no)}>Aç</button></td></tr>)}</tbody></STablo></div>}
    {v && k && <div className="ozet">
      <div className="ust2"><b>{noBolme(String(k.unvan_ad_soyad))}</b><span className="ye-rozetler"><em className="rozet gri">{String(k.taraf_no)}</em>{k.musteri_turu ? <em className="rozet lac">{String(k.musteri_turu)}</em> : null}{k.pasif ? <em className="rozet kirmizi">Pasif</em> : null}</span></div>
      <div className="dugmeler">{SEKME.map((x) => <button key={x} className={x === s ? 'btn kucuk' : 'btn2 kucuk'} onClick={() => setS(x)}>{x}</button>)}</div>
      {s === 'Kimlik' && <>{[['Kişi Türü', k.kisi_turu], ['Müşteri Türü', k.musteri_turu], ['TCKN', k.tckn], ['Vergi Dairesi', k.vergi_dairesi], ['Vergi No', k.vergi_no], ['MERSİS No', k.mersis_no], ['KEP Adresi', k.kep_adresi], ['Adres', [k.adres, k.il, k.ulke].filter(Boolean).join(', ')], ['Telefon', k.telefon], ['E-posta', k.eposta], ['Kurumsal Onay E-postası', k.kurumsal_onay_epostasi], ['Tarama Sonucu', k.tarama_sonucu]].map(([a, b]) => satir(String(a), b))}</>}
      {s === 'Açık Alacak' && <><div><b>Açık Alacak (sistemce, KDV dahil):</b> {eur(v.acikAlacakEur)}</div>{v.faturalar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Fatura No</th><th className="sut-dar">Dosya No</th><th className="tutar">Açık Tutar</th><th className="sut-dar">Vade</th><th className="sut-dar">Durum</th></tr></thead><tbody>{v.faturalar.map((f, n) => <tr key={n}><td data-ad="Fatura No" className="sut-dar"><b>{String(f.fatura_no ?? f.proforma_no)}</b></td><td data-ad="Dosya No" className="sut-dar">{String(f.dosya_no)}</td><td data-ad="Açık Tutar" className="tutar">{eur(Number(f.toplam_eur) - Number(f.tahsil_edilen_eur))}</td><td data-ad="Vade" className="sut-dar">{tarih(f.vade as string | null)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(String(f.durum))}`}>{String(f.durum)}</em></td></tr>)}</tbody></STablo></div>}</>}
      {s === 'Sözleşmeler' && (v.sozlesmeler.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sözleşme No</th><th>Sözleşme Türü</th><th className="sut-dar">Yürürlük</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Durum</th></tr></thead><tbody>{v.sozlesmeler.map((x, n) => <tr key={n}><td data-ad="Sözleşme No" className="sut-dar"><b>{String(x.sozlesme_no ?? 'Numarasız')}</b></td><td data-ad="Sözleşme Türü">{String(x.sozlesme_turu)}</td><td data-ad="Yürürlük" className="sut-dar">{tarih(x.yururluk as string)}</td><td data-ad="Bitiş" className="sut-dar">{x.bitis ? tarih(x.bitis as string) : '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(String(x.durum))}`}>{String(x.durum)}</em></td></tr>)}</tbody></STablo></div> : <div className="bos">Sözleşme kaydı yok.</div>)}
      {s === 'Yetki Belgeleri' && <>{v.yetkiBelgeleri.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dosya No</th><th>Yetki Dayanağı Türü</th><th>Belge Düzenleyen</th><th className="sut-dar">Belge Tarihi</th><th className="sut-dar">Geçerlilik Bitişi</th></tr></thead><tbody>{v.yetkiBelgeleri.map((x, n) => <tr key={n}><td data-ad="Dosya No" className="sut-dar"><b>{String(x.dosya_no)}</b></td><td data-ad="Yetki Dayanağı Türü">{String(x.yetki_dayanagi_turu)}</td><td data-ad="Belge Düzenleyen">{String(x.belge_duzenleyen)}</td><td data-ad="Belge Tarihi" className="sut-dar">{tarih(x.belge_tarihi as string)}</td><td data-ad="Geçerlilik Bitişi" className="sut-dar">{x.gecerlilik_bitisi ? tarih(x.gecerlilik_bitisi as string) : '—'}</td></tr>)}</tbody></STablo></div>}{v.yetkililer.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>Rol</th><th className="sut-dar">Belge Durumu</th><th className="sut-dar">Bitiş Tarihi</th></tr></thead><tbody>{v.yetkililer.map((x, n) => <tr key={`y${n}`}><td data-ad="Ad Soyad"><b>{String(x.ad_soyad)}</b></td><td data-ad="Rol">{String(x.rol)}</td><td data-ad="Belge Durumu" className="sut-dar"><em className={`rozet ${durumRenk(String(x.belge_durumu))}`}>{String(x.belge_durumu)}</em></td><td data-ad="Bitiş Tarihi" className="sut-dar">{x.bitis_tarihi ? tarih(x.bitis_tarihi as string) : '—'}</td></tr>)}</tbody></STablo></div>}{!v.yetkiBelgeleri.length && !v.yetkililer.length && <div className="bos">Yetki belgesi yok.</div>}</>}
      {s === 'Yatlar' && (v.yatlar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Yat Adı</th><th>Tür</th><th>Bayrak</th><th className="tutar">Tam Boy</th><th className="sayi">Açık Dosya</th></tr></thead><tbody>{v.yatlar.map((x, n) => <tr key={n}><td data-ad="Yat Adı"><b>{String(x.yat_adi)}</b></td><td data-ad="Tür">{x.tur ? String(x.tur) : '—'}</td><td data-ad="Bayrak">{x.bayrak ? String(x.bayrak) : '—'}</td><td data-ad="Tam Boy" className="tutar">{x.tam_boy_m ? `${String(x.tam_boy_m).replace('.', ',')} m` : '—'}</td><td data-ad="Açık Dosya" className="sayi">{String(x.acik_dosya)}</td></tr>)}</tbody></STablo></div> : <div className="bos">Kayıtlı yat yok.</div>)}
      {s === 'Yat Kullanım Takvimi' && <YatTakvimi yatlar={v.yatlar} />}
      {s === 'Dosyalar' && (v.dosyalar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Dosya No</th><th className="sut-dar">Statü</th></tr></thead><tbody>{v.dosyalar.map((x, n) => <tr key={n}><td data-ad="Dosya No"><b>{String(x.dosya_no)}</b></td><td data-ad="Statü" className="sut-dar"><em className={`rozet ${durumRenk(String(x.statu))}`}>{String(x.statu)}</em></td></tr>)}</tbody></STablo></div> : <div className="bos">Dosya yok.</div>)}
    </div>}
  </details>;
}

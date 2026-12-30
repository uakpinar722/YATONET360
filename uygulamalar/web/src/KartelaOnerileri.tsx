import { useEffect, useState } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { eur, sayiOku } from './bicim';
import { Bos } from './Bos';

/**
 * FKL-K6 (CEO 28.12.2026): Diğer (Kartelada Yok) kalemlerine program ana, alt ve tali branş önerir; Operasyon Müdürü ve Teknik Müdür ortak onaylar, onaylanan kalem
 * kartelaya işlenir. Yürüyen işlerden ayrıdır. Ekran sade: her öneri bir kart; önerilen branş hazır seçili, değiştirmek isteyen listeden seçer.
 */
type Brans = { ana: string; alt: string; tali: string };
type Oneri = {
  kuyruk: string | null; oneri: string | null; dosya_no: string; aciklama: string; birim: string; durum: string; oneriler: (Brans & { puan: number })[]; maliyet_onerisi_eur: string | null; maliyet_kaynagi: string | null;
  ana_brans: string | null; alt_brans: string | null; tali_brans: string | null; islem: string | null; oneri_birim: string | null; maliyet_eur: string | null; om_onay: boolean; tm_onay: boolean; dosyalar?: string[];
};
type Yanit = { oneriler: Oneri[]; branslar: Brans[]; birimler?: string[]; rollerim: string[] };
const anahtar = (b: Brans) => `${b.ana}|${b.alt}|${b.tali}`;

function OneriKarti({ o, branslar, birimler, yetkili, yap }: { o: Oneri; branslar: Brans[]; birimler: string[]; yetkili: boolean; yap: (yol: string, g: object, tamam: string) => void }) {
  const ilk = o.ana_brans ? { ana: o.ana_brans, alt: o.alt_brans!, tali: o.tali_brans! } : o.oneriler[0] ?? null;
  const [b, setB] = useState(ilk ? anahtar(ilk) : ''); const [islem, setIslem] = useState(o.islem ?? o.aciklama); const [birim, setBirim] = useState(() => { const b0 = o.oneri_birim ?? o.birim; return birimler.includes(b0) ? b0 : ''; }); // DMO-5: birim yalnız listeden
  const [maliyet, setMaliyet] = useState(o.maliyet_eur ?? o.maliyet_onerisi_eur ?? ''); const [gerekce, setGerekce] = useState(''); const [ret, setRet] = useState(false);
  const secili = branslar.find((x) => anahtar(x) === b) ?? o.oneriler.find((x) => anahtar(x) === b);
  const kimlik = { kuyruk: o.kuyruk ?? undefined, oneri: o.oneri ?? undefined };
  const onerilen = new Set(o.oneriler.map(anahtar));
  return <div className="kart-oneri">
    <div><b>{o.aciklama}</b> · <span className="not">{(o.dosyalar?.length ?? 1) > 1 ? `${o.dosyalar!.length} dosyada geçti: ${o.dosyalar!.join(', ')}` : o.dosya_no}</span></div>
    <Aciklama>{`Onay: Operasyon Müdürü ${ay(o.om_onay ? '✓' : 'bekleniyor')} · Teknik Müdür ${ay(o.tm_onay ? '✓' : 'bekleniyor')}`}</Aciklama>
    {yetkili ? <>
      <label htmlFor={`ko-b-${o.kuyruk ?? o.oneri}`}>Ana / Alt / Tali Branş</label>
      <select id={`ko-b-${o.kuyruk ?? o.oneri}`} value={b} onChange={(e) => setB(e.target.value)}><option value="">Seçiniz</option>
        {o.oneriler.length > 0 && <optgroup label="Program Önerisi">{o.oneriler.map((x) => <option key={anahtar(x)} value={anahtar(x)}>{x.ana} / {x.alt} / {x.tali}</option>)}</optgroup>}
        <optgroup label="Tüm Branşlar">{branslar.filter((x) => !onerilen.has(anahtar(x))).map((x) => <option key={anahtar(x)} value={anahtar(x)}>{x.ana} / {x.alt} / {x.tali}</option>)}</optgroup></select>
      <div className="yan"><label htmlFor={`ko-i-${o.kuyruk ?? o.oneri}`}>İşlem Adı</label><input id={`ko-i-${o.kuyruk ?? o.oneri}`} value={islem} onChange={(e) => setIslem(e.target.value)} />
        <label htmlFor={`ko-br-${o.kuyruk ?? o.oneri}`}>Birim</label><select id={`ko-br-${o.kuyruk ?? o.oneri}`} value={birim} onChange={(e) => setBirim(e.target.value)}><option value="">Birim Seçiniz</option>{birimler.map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor={`ko-m-${o.kuyruk ?? o.oneri}`}>Maliyet (EUR)</label><input id={`ko-m-${o.kuyruk ?? o.oneri}`} inputMode="decimal" value={maliyet} onChange={(e) => setMaliyet(e.target.value)} /></div>
      {o.maliyet_onerisi_eur && <div className="not">Maliyet önerisi: {eur(o.maliyet_onerisi_eur)}{o.maliyet_kaynagi ? ` · ${o.maliyet_kaynagi}` : ''}</div>}
      <div className="dugmeler">
        <button type="button" className="btn2 kucuk evet" disabled={!secili || !islem.trim() || !birim || islem.trim().toLocaleLowerCase('tr') === birim.toLocaleLowerCase('tr') || !(sayiOku(String(maliyet)) > 0)} onClick={() => yap('/kartela-onerileri/onay', { ...kimlik, ana: secili!.ana, alt: secili!.alt, tali: secili!.tali, islem, birim, maliyet: sayiOku(String(maliyet)) }, 'Onayınız kaydedildi.')}>Onayla</button>
        <button type="button" className="btn2 kucuk hayir cerceve" onClick={() => setRet(!ret)}>Reddet</button></div>
      {ret && <><label htmlFor={`ko-g-${o.kuyruk ?? o.oneri}`}>Ret Gerekçesi</label><input id={`ko-g-${o.kuyruk ?? o.oneri}`} value={gerekce} onChange={(e) => setGerekce(e.target.value)} />
        <button type="button" className="btn2 kucuk hayir" disabled={!gerekce.trim()} onClick={() => yap('/kartela-onerileri/ret', { ...kimlik, gerekce }, 'Öneri reddedildi; kalem dosyada Kartela Dışı kalır.')}>Reddi Kaydet</button></>}
    </> : ilk && <Aciklama>{`Program önerisi: ${ay(ilk.ana)} / ${ay(ilk.alt)} / ${ay(ilk.tali)}`}</Aciklama>}
  </div>;
}

export function KartelaOnerileri() {
  const [v, setV] = useState<Yanit | null>(null); const [m, setM] = useState(''); const [hata, setHata] = useState('');
  const yk = () => istek<Yanit>('/kartela-onerileri').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const yetkili = v.rollerim.length > 0;
  const yap = (yol: string, g: object, tamam: string) => { setM(''); setHata(''); void istek<{ kod?: string | null }>(yol, g).then((r) => { setM(r?.kod ? `İki makam onayladı; kalem kartelaya ${r.kod} koduyla eklendi.` : tamam); return yk(); }).catch((e) => setHata((e as Error).message)); };
  return <>
    {m && <div className="not" role="status">{m}</div>}{hata && <div className="hata" role="alert">{hata}</div>}
    {v.oneriler.length === 0 ? <Bos m="Onay bekleyen kartela önerisi bulunmamaktadır." adim="Çözüm Ortağı veya LGM bir işi Diğer (Kartelada Yok) ile girdiğinde öneri burada görünür." />
      : v.oneriler.map((o) => <OneriKarti key={o.kuyruk ?? o.oneri} o={o} branslar={v.branslar} birimler={v.birimler ?? []} yetkili={yetkili} yap={yap} />)}
    <div className="dugmeler">
      <a className="btn2 kucuk" href="/api/kartela-disa-aktarim?tur=lgm" download>Kartela (Excel)</a>
      <a className="btn2 kucuk" href="/api/kartela-disa-aktarim?tur=lgm&yeni=1" download>Programda Eklenen Kalemler (Excel)</a>
      <a className="btn2 kucuk" href="/api/kartela-disa-aktarim?tur=cozum" download>Çözüm Ortağı Listesi (Excel)</a></div>
  </>;
}

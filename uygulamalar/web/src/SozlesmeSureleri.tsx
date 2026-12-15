import { useEffect, useState } from 'react';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Bos } from './Bos';
import { Bolum } from './BolumAciklama';
import { Oncelik } from './Dosya';
import { STablo } from './SiraliTablo';

type S = { kimlik: string; sigortaci_adi: string | null; kurum: string | null; tur: string; oncelik: string; saat: number };
type Kurum = { kimlik: string; unvan: string };
const TARAF = ['Sigorta Şirketi', 'Kurumsal Müşteri'];
const tarafRozet = (sigortaci: string | null) => <em className={`rozet ${sigortaci ? 'lac' : 'brz'}`}>{sigortaci ? 'Sigorta Şirketi' : 'Kurumsal Müşteri'}</em>;

/** Sözleşme tarafı seçimi: sigorta şirketi adı yazılır, kurumsal müşteri listeden seçilir. */
function TarafSecimi({ on, f, setF, kurumlar }: { on: string; f: { taraf: string; sigortaci: string; kurum: string }; setF: (x: { taraf: string; sigortaci: string; kurum: string }) => void; kurumlar: Kurum[] }) {
  return <div className="form-iki">
    <div><label htmlFor={`${on}-t`}>Sözleşme Tarafı</label><select id={`${on}-t`} value={f.taraf} onChange={(e) => setF({ ...f, taraf: e.target.value })}>{TARAF.map((x) => <option key={x}>{x}</option>)}</select></div>
    {f.taraf === 'Sigorta Şirketi' ? <div><label htmlFor={`${on}-s`}>Sigorta Şirketi</label><input id={`${on}-s`} value={f.sigortaci} onChange={(e) => setF({ ...f, sigortaci: e.target.value })} /></div>
      : <div><label htmlFor={`${on}-k`}>Kurumsal Müşteri</label><select id={`${on}-k`} value={f.kurum} onChange={(e) => setF({ ...f, kurum: e.target.value })}><option value="">Seçiniz</option>{kurumlar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.unvan}</option>)}</select></div>}
  </div>;
}

/**
 * YG-147: sigorta şirketi veya kurumsal müşteri sözleşmesindeki taahhüt süreleri (Müşteri ve Paydaş İlişkileri Müdürü, Ticari İşler Direktörü).
 * CEO 15.12.2026: sayfa yalnız süre değil, sözleşmede kararlaştırılan ticari şartları (taahhüt süresi, tahsilat vadesi, keşif bedeli) toplar; adı "Sözleşme Şartları".
 */
export function SozlesmeSureleri() {
  const [l, setL] = useState<S[]>([]); const [k, setK] = useState<Kurum[]>([]); const [m, setM] = useState('');
  const [f, setF] = useState({ taraf: 'Sigorta Şirketi', sigortaci: '', kurum: '', tur: 'İlk Yanıt', oncelik: 'Normal', saat: '' });
  const yk = () => istek<S[]>('/sozlesme-hedef-sureleri').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); void istek<Kurum[]>('/kurumsal-kurumlar').then(setK).catch(() => setK([])); }, []);
  const kaydet = () => void istek('/sozlesme-hedef-suresi', { sigortaci: f.taraf === 'Sigorta Şirketi' ? f.sigortaci : undefined, kurum: f.taraf === 'Kurumsal Müşteri' ? f.kurum : undefined, tur: f.tur, oncelik: f.oncelik, saat: sayiOku(f.saat, false) }).then(() => { setM('Süre kaydedildi.'); setF({ ...f, saat: '' }); return yk(); }).catch((e) => setM(e.message));
  return <>
    <h1>Sözleşme Şartları</h1>
    <p className="ince">Sigorta şirketi ve kurumsal müşteri sözleşmelerinde kararlaştırılan ticari şartlar: hizmet taahhüt süreleri, tahsilat vadesi ve keşif bedeli. Sistem süre sayaçlarını, fatura vadesini ve keşif bedeli proformasını bu değerlerle hesaplar.</p>
    <Bolum b="Sözleşme Taahhüt Süreleri" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Tanımlı taahhüt süresi bulunmamaktadır." adim="Aşağıdaki formla sözleşme tarafını, süre türünü, önceliği ve saati girip Süreyi Kaydet deyiniz." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>Sözleşme Tarafı</th><th className="sut-dar">Taraf Türü</th><th className="sut-dar">Süre Türü</th><th className="sut-dar">Öncelik</th><th className="tutar">Taahhüt</th></tr></thead>
        <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Sözleşme Tarafı"><b>{x.sigortaci_adi ?? x.kurum}</b></td><td data-ad="Taraf Türü" className="sut-dar">{tarafRozet(x.sigortaci_adi)}</td><td data-ad="Süre Türü" className="sut-dar">{x.tur}</td><td data-ad="Öncelik" className="sut-dar"><Oncelik o={x.oncelik} /></td><td data-ad="Taahhüt" className="tutar">{Number(x.saat).toLocaleString('tr-TR')} Saat</td></tr>)}</tbody></STablo></div>}
    <div className="form-kutu"><div className="fk-baslik">Taahhüt Süresi Tanımla</div>
      <TarafSecimi on="ss" f={f} setF={(x) => setF({ ...f, ...x })} kurumlar={k} />
      <div className="form-uc">
        <div><label htmlFor="ss-r">Süre Türü</label><select id="ss-r" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['İlk Yanıt', 'Keşif', 'Teklif'].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="ss-o">Öncelik</label><select id="ss-o" value={f.oncelik} onChange={(e) => setF({ ...f, oncelik: e.target.value })}>{['Kritik', 'Yüksek', 'Normal', 'Planlı'].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="ss-h">Taahhüt Süresi (Saat)</label><input required id="ss-h" inputMode="decimal" value={f.saat} onChange={(e) => setF({ ...f, saat: e.target.value })} /></div>
      </div>
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!f.saat || !(f.taraf === 'Sigorta Şirketi' ? f.sigortaci.trim() : f.kurum)} onClick={kaydet}>Süreyi Kaydet</button></div></div>
    <OdemeVadesi kurumlar={k} />
    <KesifBedeli /></>;
}

/** YG-1487: sigorta şirketiyle Ek-1 keşif bedeli mutabakatı; keşif bedeli proforması bu tutarla hazırlanır. */
function KesifBedeli() {
  const [l, setL] = useState<{ sigortaci_adi: string; tutar: number; dayanak: string }[]>([]); const [m, setM] = useState(''); const [f, setF] = useState({ sigortaci: '', tutar: '', dayanak: '' });
  const yk = () => istek<typeof l>('/sigorta-kesif-bedelleri').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  const kaydet = () => void istek('/sigorta-kesif-bedeli', { sigortaci: f.sigortaci, tutar: sayiOku(f.tutar), dayanak: f.dayanak }).then(() => { setM('Keşif bedeli kaydedildi.'); setF({ sigortaci: '', tutar: '', dayanak: '' }); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Keşif Bedeli" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Kayıtlı keşif bedeli bulunmamaktadır; keşif bedeli proformada elle girilir." adim="Sigorta şirketiyle mutabık kalınan keşif bedelini aşağıdaki formla kaydediniz." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>Sigorta Şirketi</th><th className="tutar">Keşif Bedeli</th><th>Dayanak</th></tr></thead>
        <tbody>{l.map((x) => <tr key={x.sigortaci_adi}><td data-ad="Sigorta Şirketi"><b>{x.sigortaci_adi}</b></td><td data-ad="Keşif Bedeli" className="tutar">{x.tutar.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR</td><td data-ad="Dayanak">{x.dayanak}</td></tr>)}</tbody></STablo></div>}
    <div className="form-kutu"><div className="fk-baslik">Keşif Bedeli Kaydet</div>
      <div className="form-uc">
        <div><label htmlFor="kb-s">Sigorta Şirketi</label><input id="kb-s" value={f.sigortaci} onChange={(e) => setF({ ...f, sigortaci: e.target.value })} /></div>
        <div><label htmlFor="kb-t">Keşif Bedeli (EUR)</label><input id="kb-t" inputMode="decimal" value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /></div>
        <div><label htmlFor="kb-d">Dayanak</label><input id="kb-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} /></div>
      </div>
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!f.sigortaci.trim() || !f.tutar || !f.dayanak.trim()} onClick={kaydet}>Keşif Bedelini Kaydet</button></div></div></>;
}

type V = { kimlik: string; sigortaci_adi: string | null; kurum: string | null; gun: number; dayanak: string };
/** YG-900: sigorta şirketinin ödeme günü (en çok 30 gün) ve kurumsal müşteri sözleşme vadesi; fatura vadesi buradan hesaplanır. */
function OdemeVadesi({ kurumlar }: { kurumlar: Kurum[] }) {
  const [l, setL] = useState<V[]>([]); const [m, setM] = useState(''); const [f, setF] = useState({ taraf: 'Sigorta Şirketi', sigortaci: '', kurum: '', gun: '', dayanak: '' });
  const yk = () => istek<V[]>('/sozlesme-odeme-vadeleri').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  const kaydet = () => void istek('/sozlesme-odeme-vadesi', { sigortaci: f.taraf === 'Sigorta Şirketi' ? f.sigortaci : undefined, kurum: f.taraf === 'Kurumsal Müşteri' ? f.kurum : undefined, gun: Number(f.gun), dayanak: f.dayanak }).then(() => { setM('Ödeme vadesi kaydedildi.'); setF({ ...f, gun: '', dayanak: '' }); return yk(); }).catch((e) => setM(e.message));
  return <><Bolum b="Tahsilat Vadesi" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <Bos m="Kayıtlı vade bulunmamaktadır; sigortada 30 gün, diğer müşterilerde fatura günü uygulanır." adim="Sözleşmede farklı vade varsa aşağıdaki formla kaydediniz." />
      : <div className="tablo"><STablo className="kartli"><thead><tr><th>Sözleşme Tarafı</th><th className="sut-dar">Taraf Türü</th><th className="tutar">Vade</th><th>Dayanak</th></tr></thead>
        <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Sözleşme Tarafı"><b>{x.sigortaci_adi ?? x.kurum}</b></td><td data-ad="Taraf Türü" className="sut-dar">{tarafRozet(x.sigortaci_adi)}</td><td data-ad="Vade" className="tutar">{x.gun} Gün</td><td data-ad="Dayanak">{x.dayanak}</td></tr>)}</tbody></STablo></div>}
    <div className="form-kutu"><div className="fk-baslik">Tahsilat Vadesi Tanımla</div>
      <TarafSecimi on="ov" f={f} setF={(x) => setF({ ...f, ...x })} kurumlar={kurumlar} />
      <div className="form-iki">
        <div><label htmlFor="ov-g">Vade (Fatura Tarihinden Gün)</label><input required id="ov-g" inputMode="numeric" value={f.gun} onChange={(e) => setF({ ...f, gun: e.target.value })} /></div>
        <div><label htmlFor="ov-d">Dayanak</label><input required id="ov-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} /></div>
      </div>
      <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!f.gun || !f.dayanak.trim() || !(f.taraf === 'Sigorta Şirketi' ? f.sigortaci.trim() : f.kurum)} onClick={kaydet}>Vadeyi Kaydet</button></div></div></>;
}

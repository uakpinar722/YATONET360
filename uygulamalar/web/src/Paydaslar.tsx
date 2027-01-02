import { virgulle } from './ceviri';
import { useEffect, useState } from 'react';
import { IlSecimi } from './ListeKutusu';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

type Kayit = { kimlik: string; paydas_no: string; tur: string; unvan: string; sigorta_tsb_kodu: string | null; kisi_turu: string; vergi_no: string | null; yetkili_ad: string | null; yetkili_gorev: string | null; telefon: string | null; eposta: string | null; adres: string | null; il: string | null; notlar: string | null; durum: string; eksikler: string[] };
type Veri = { turler: string[]; sigortaSirketleri: { tsb_kodu: string; tam_unvan: string }[]; kayitlar: Kayit[]; tamlik: number | null };
const BOS = { tur: '', unvan: '', sigorta_tsb_kodu: '', kisi_turu: 'Tüzel kişi', vergi_no: '', yetkili_ad: '', yetkili_gorev: '', telefon: '', eposta: '', adres: '', il: '', notlar: '', durum: 'Aktif' };

/** YG-1698: CRM Paydaş Kayıtları (A52 Paydaşlar). Tür ayrı; sigorta şirketinde tam kurumsal unvan listeden gelir; zorunlu alan tamlığı gösterilir. */
export function Paydaslar() {
  const [v, setV] = useState<Veri | null>(null); const [f, setF] = useState<Record<string, string>>(BOS); const [kimlik, setKimlik] = useState(''); const [m, setM] = useState('');
  const yk = () => void istek<Veri>('/paydaslar').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v) return null;
  const alan = (k: string, et: string) => <><label htmlFor={`pd-${k}`}>{et}</label><input id={`pd-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  const kaydet = () => void istek<{ eksikler: string[] }>('/paydas', { ...f, kimlik: kimlik || undefined }).then((r) => { setM(r.eksikler.length ? `Kaydedildi; eksik zorunlu alan: ${virgulle(r.eksikler)}.` : 'Paydaş kaydı kaydedildi.'); setF(BOS); setKimlik(''); yk(); }).catch((e) => setM(e.message));
  return (
    <div>
      <Bolum b="Paydaş Kayıtları" ad={`Paydaş Kayıtları${v.tamlik !== null ? ` · Kayıt tamlığı %${String(v.tamlik).replace('.', ',')}` : ''}`} />
      {m && <div className="not" role="status">{m}</div>}
      <label htmlFor="pd-tur">Paydaş Türü</label><select id="pd-tur" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option value="">Seçiniz</option>{v.turler.map((t) => <option key={t}>{t}</option>)}</select>
      {f.tur === 'Sigorta Şirketi'
        ? <><label htmlFor="pd-sg">Sigorta Şirketi</label><select id="pd-sg" value={f.sigorta_tsb_kodu} onChange={(e) => setF({ ...f, sigorta_tsb_kodu: e.target.value })}><option value="">Seçiniz</option>{v.sigortaSirketleri.map((s) => <option key={s.tsb_kodu} value={s.tsb_kodu}>{s.tam_unvan}</option>)}</select></>
        : <><label htmlFor="pd-kt">Kişi Türü</label><select id="pd-kt" value={f.kisi_turu} onChange={(e) => setF({ ...f, kisi_turu: e.target.value })}><option>Tüzel kişi</option><option>Gerçek kişi</option></select>{alan('unvan', f.kisi_turu === 'Gerçek kişi' ? 'Ad Soyad' : 'Unvan')}</>}
      {alan('vergi_no', 'Vergi Numarası')}{alan('yetkili_ad', 'Yetkili Kişi')}{alan('yetkili_gorev', 'Yetkilinin Görevi')}{alan('telefon', 'Telefon')}{alan('eposta', 'E-posta')}<label htmlFor="pd-il">İl</label><IlSecimi id="pd-il" deger={f.il ?? ''} degis={(x) => setF((o) => ({ ...o, il: x }))} />{/* LST-1 */}{alan('adres', 'Adres')}{alan('notlar', 'Not')}
      {kimlik && <><label htmlFor="pd-d">Durum</label><select id="pd-d" value={f.durum} onChange={(e) => setF({ ...f, durum: e.target.value })}><option>Aktif</option><option>Pasif</option></select></>}
      <div className="dugmeler"><button type="button" className="btn2 birincil" disabled={!f.tur} onClick={kaydet}>Paydaş Kaydını Kaydet</button>{kimlik && <button type="button" className="btn2" onClick={() => { setF(BOS); setKimlik(''); }}>Vazgeç</button>}</div>
      <div className="ozet">{v.kayitlar.length === 0 ? <>Paydaş kaydı bulunmamaktadır.<div className="ilk-adim">İlk adım: Türü seçip unvanı veya adı soyadı, kişi türünü, telefon veya e-postayı ve ili yazarak ilk paydaş kaydını açınız.</div></> : v.kayitlar.map((x) => (
        <div key={x.kimlik}>
          <strong>{x.paydas_no}</strong> · {x.tur} · {x.unvan} · {x.durum}{x.eksikler.length ? <span className="uyari"> · Eksik: {virgulle(x.eksikler)}</span> : ' · Tam'}
          <button type="button" className="btn2 kucuk" onClick={() => { setKimlik(x.kimlik); setF(Object.fromEntries(Object.keys(BOS).map((k) => [k, String((x as Record<string, unknown>)[k] ?? '')]))); }}>Düzenle</button>
        </div>
      ))}</div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';
import { tarihSaat, dosyaEt } from './bicim';

const zaman = (z: string) => tarihSaat(z);

/** YG-1665, YG-1686: dosyadaki kişiyi kurumsal santralden arar (kullanıcının dahilisi çalar, ardından kişi aranır); görüşme ve kayıt dosyaya bağlanır. */
export function AraDugmesi({ dosya, taraf, telefon }: { dosya: string; taraf: string; telefon: string | null }) {
  const [m, setM] = useState('');
  if (!telefon) return null;
  const ara = () => void istek<{ kayit: boolean }>(`/dosya/${dosya}/santral-cagri`, { taraf })
    .then((r) => setM(r.kayit ? 'Dahiliniz çalıyor; açınca kişi aranacak. Açılışta "Görüşmemiz kayıt altına alınmaktadır." deyiniz.' : 'Dahiliniz çalıyor; bu numarada kayıt alınmaz.'))
    .catch((e) => setM(e.message));
  return <><button type="button" className="btn2 kucuk birincil" onClick={ara}>Ara</button>{m && <span className="not" role="status"> {m}</span>}</>;
}

/** YG-263: Acil Çağrı Aç ekranı son gelen aramanın numarasını ve saatini santralden alır. */
export function SonGelenAramalar({ sec }: { sec: (numara: string, zaman: string) => void }) {
  const [l, setL] = useState<{ kimlik: string; numara: string; baslangic: string; dosya_no: string | null; yat_adi?: string | null }[]>([]);
  useEffect(() => { void istek<typeof l>('/santral/son-gelen-aramalar').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <div className="not">Son gelen aramalar: {l.map((x) => <button type="button" key={x.kimlik} className="btn2 kucuk" onClick={() => sec(x.numara, x.baslangic)}>{x.numara} · {zaman(x.baslangic)}{x.dosya_no ? ` · ${dosyaEt(x.dosya_no, x.yat_adi)}` : ''}</button>)}</div>;
}

type Gorusme = { kimlik: string; yon: string; numara: string; baslangic: string; bitis: string | null; kayit_alinir: boolean; istisna_nedeni: string | null; kayit_durduruldu: boolean; dosya_no: string | null; yat_adi?: string | null; kayit_bagli: boolean };
const durum = (x: Gorusme) => (x.istisna_nedeni ? `Kayıt alınmadı (${x.istisna_nedeni})` : x.kayit_durduruldu ? 'Kayıt durduruldu (itiraz)' : x.kayit_bagli ? 'Kayıt dosyada' : x.bitis ? 'Kayıt bekleniyor' : 'Görüşme sürüyor');

/** YG-1510: süren görüşmede karşı taraf itiraz ederse kayıt durdurulur; dosyası belirsiz kayıtlı görüşme Dosya Sorumlusunca dosyaya bağlanır. */
export function SantralGorusmelerim() {
  const [l, setL] = useState<Gorusme[] | null>(null); const [b, setB] = useState<{ kimlik: string; numara: string; baslangic: string }[]>([]);
  const [no, setNo] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const [gt, setGt] = useState<Record<string, { ozet: string; hasar: boolean }>>({});
  // YG-1553: kayıtsız numaradan gelen görüşmeden tek adımda Gelen Talep; hasar içerikliyse Operasyona.
  const talep = (id: string) => void istek<{ talepNo: string; rol: string }>(`/santral/cagri/${id}/gelen-talep`, gt[id]).then((r) => { setM(`${r.talepNo} açıldı; ${r.rol} görevine düştü.`); yk(); }).catch((e) => setM(e.message));
  const yk = () => { void istek<Gorusme[]>('/santral/gorusmelerim').then(setL).catch(() => setL(null)); void istek<typeof b>('/santral/dosyasiz-gorusmeler').then(setB).catch(() => setB([])); };
  useEffect(yk, []);
  if (!l || (!l.length && !b.length)) return null;
  const durdur = (id: string) => void istek(`/santral/cagri/${id}/kaydi-durdur`, {}).then(() => { setM('Kayıt durduruldu; görüşme sürüyor. Görüşme özetini dosyaya giriniz.'); yk(); }).catch((e) => setM(e.message));
  const bagla = (id: string) => void istek(`/santral/cagri/${id}/dosya`, { dosyaNo: no[id] }).then(() => { setM('Görüşme dosyaya bağlandı.'); yk(); }).catch((e) => setM(e.message));
  return <details><summary>Santral Görüşmelerim{b.length ? ` · Dosyası Belirsiz ${b.length}` : ''}</summary><Talimat b="Santral Görüşmelerim" />{m && <div className="not" role="status">{m}</div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Yön</th><th>Numara</th><th className="sut-dar">Zaman</th><th className="sut-dar">Dosya</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Yön" className="sut-dar"><em className="rozet lac">{x.yon}</em></td><td data-ad="Numara"><b>{x.numara}</b></td><td data-ad="Zaman" className="sut-dar">{zaman(x.baslangic)}</td><td data-ad="Dosya" className="sut-dar">{x.dosya_no || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.kayit_bagli ? 'yesil' : x.istisna_nedeni || x.kayit_durduruldu ? 'gri' : 'sari'}`}>{durum(x)}</em></td><td data-ad="İşlem">
      {!x.bitis && x.kayit_alinir && !x.kayit_durduruldu && <button type="button" className="btn2 kucuk hayir" onClick={() => durdur(x.kimlik)}>Kaydı Durdur (İtiraz)</button>}
      {x.yon === 'Gelen' && !x.dosya_no && <span><label htmlFor={`gt-${x.kimlik}`}>Görüşme Özeti (Gelen Talep)</label><input id={`gt-${x.kimlik}`} value={gt[x.kimlik]?.ozet ?? ''} onChange={(e) => setGt({ ...gt, [x.kimlik]: { ozet: e.target.value, hasar: gt[x.kimlik]?.hasar ?? false } })} />
        <label className="kutu"><input type="checkbox" checked={gt[x.kimlik]?.hasar ?? false} onChange={(e) => setGt({ ...gt, [x.kimlik]: { ozet: gt[x.kimlik]?.ozet ?? '', hasar: e.target.checked } })} /><span>Hasar, arıza veya acil</span></label>
        <button type="button" className="btn2 kucuk birincil" disabled={(gt[x.kimlik]?.ozet.trim().length ?? 0) < 5} onClick={() => talep(x.kimlik)}>Gelen Talep Aç</button></span>}</td></tr>)}</tbody></STablo></div>}
    {b.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Numara</th><th className="sut-dar">Zaman</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{b.map((x) => <tr key={x.kimlik}><td data-ad="Numara"><b>{x.numara}</b></td><td data-ad="Zaman" className="sut-dar">{zaman(x.baslangic)}</td><td data-ad="Durum" className="sut-dar"><em className="rozet sari">Dosyası Belirsiz</em></td><td data-ad="İşlem">
      <label htmlFor={`sg-${x.kimlik}`}>Dosya No</label><input id={`sg-${x.kimlik}`} value={no[x.kimlik] ?? ''} onChange={(e) => setNo({ ...no, [x.kimlik]: e.target.value })} />
      <button type="button" className="btn2 kucuk birincil" disabled={!no[x.kimlik]?.trim()} onClick={() => bagla(x.kimlik)}>Dosyaya Bağla</button></td></tr>)}</tbody></STablo></div>}
  </details>;
}

/** Santral dahili numaraları; Bilgi İşlem rolleri tanımlar. */
export function SantralDahilileri() {
  const [v, setV] = useState<{ dahililer: { kullanici_ref: string; ad_soyad: string; dahili: string }[]; kisiler: { kimlik: string; ad_soyad: string }[] } | null>(null);
  const [f, setF] = useState({ kullanici: '', dahili: '' }); const [m, setM] = useState('');
  const yk = () => void istek<NonNullable<typeof v>>('/santral/dahililer').then(setV).catch(() => setV(null));
  useEffect(yk, []);
  if (!v) return null;
  const kaydet = () => void istek('/santral/dahili', f).then(() => { setM('Dahili kaydedildi.'); setF({ kullanici: '', dahili: '' }); yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Santral Dahilileri</span><span className="oz-ek">{v.dahililer.length}</span></summary><Talimat b="Santral Dahilileri" />{m && <div className="not" role="status">{m}</div>}
    {v.dahililer.length === 0 ? <div className="not">Dahili tanımlı değil.<div className="ilk-adim">İlk adım: Santral hesabındaki dahili numaraları kişilere tanımlayınız.</div></div> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Dahili</th><th>Ad Soyad</th></tr></thead>
      <tbody>{v.dahililer.map((x) => <tr key={x.kullanici_ref}><td data-ad="Dahili" className="sut-dar"><b>{x.dahili}</b></td><td data-ad="Ad Soyad">{x.ad_soyad}</td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="sdh-k">Kişi</label><select id="sdh-k" value={f.kullanici} onChange={(e) => setF({ ...f, kullanici: e.target.value })}><option value="">Seçiniz</option>{v.kisiler.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad_soyad}</option>)}</select>
    <label htmlFor="sdh-d">Dahili</label><input id="sdh-d" inputMode="numeric" value={f.dahili} onChange={(e) => setF({ ...f, dahili: e.target.value })} /></div>
    <button type="button" className="btn2 kucuk birincil" disabled={!f.kullanici || !f.dahili.trim()} onClick={kaydet}>Kaydet</button>
  </details>;
}

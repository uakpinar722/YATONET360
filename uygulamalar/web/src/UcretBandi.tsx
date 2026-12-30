import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { istek } from './api';
import { sayiOku } from './bicim';
import { Bolum, Talimat } from './BolumAciklama';
import { KayitSecici, personelOge } from './KayitSecici';
import { STablo, durumRenk } from './SiraliTablo';

const tutar = (x: number) => x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type V = { asgari: number | null; yetkiVerir: boolean; bantlar: { rol: string; rol_adi: string; alt_tl: string; ust_tl: string }[]; yetkililer: { kimlik: string; ad_soyad: string }[] };
type Tk = { kimlik: string; aday_adi: string; rol_adi: string; brut_tl?: string; bant_disi: boolean; durum: string };
/** YG-1082: ücret bandı ve ücret teklifi; sınırlar yalnız yetkiliye görünür. */
export function UcretBandi() {
  const [v, setV] = useState<V | null>(null); const [tk, setTk] = useState<Tk[] | null>(null); const [roller, setRoller] = useState<{ kimlik: string; rol_adi: string }[]>([]);
  const [f, setF] = useState({ rol: '', alt: '', ust: '' }); const [t, setT] = useState({ aday: '', rol: '', brut: '', gerekce: '' }); const [yk, setYk] = useState(''); const [m, setM] = useState('');
  const yukle = () => { void istek<V>('/ucret-bandi').then(setV).catch(() => setV(null)); void istek<Tk[]>('/ucret-teklifi').then(setTk).catch(() => setTk(null)); };
  useEffect(() => { yukle(); void istek<{ kimlik: string; rol_adi: string }[]>('/ucret-teklifi/roller').then(setRoller).catch(() => setRoller([])); }, []);
  const [pl, setPl] = useState<{ kimlik: string; ad_soyad: string; roller: string[] }[] | null>(null); // EKS4-T3: yetki verilecek personel listesi
  useEffect(() => { if (v?.yetkiVerir) void istek<NonNullable<typeof pl>>('/ucret-bandi/personel').then(setPl).catch(() => setPl([])); }, [v?.yetkiVerir]);
  if (!v && !tk) return null;
  const is = (p: Promise<unknown>, s: string) => void p.then((r) => { setM((r as { durum?: string }).durum === 'CEO Onayında' ? 'Ücret bant dışındadır; CEO onayına gönderildi.' : s); yukle(); }).catch((e) => setM(e.message));
  const rolSec = (id: string, d: string, k: (x: string) => void) => <select id={id} value={d} onChange={(e) => k(e.target.value)}><option value="">Seçiniz</option>{(roller.length ? roller : v?.bantlar.map((b) => ({ kimlik: b.rol, rol_adi: b.rol_adi })) ?? []).map((r) => <option key={r.kimlik} value={r.kimlik}>{r.rol_adi}</option>)}</select>;
  return <details><summary>Ücret Bandı ve Teklifleri</summary><Talimat b="Ücret Bandı ve Teklifleri" />{m && <div className="not" role="status">{m}</div>}
    {v && <><div className="not">Asgari Ücret (Brüt): {v.asgari === null ? 'İnsan Kaynakları Uzmanı girmedi' : `${tutar(v.asgari)} TL`}</div>
      {v.bantlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Rol</th><th className="tutar">Alt Sınır (TL)</th><th className="tutar">Üst Sınır (TL)</th></tr></thead>
      <tbody>{v.bantlar.map((b) => <tr key={b.rol}><td data-ad="Rol"><b>{b.rol_adi}</b></td><td data-ad="Alt Sınır (TL)" className="tutar">{tutar(Number(b.alt_tl))}</td><td data-ad="Üst Sınır (TL)" className="tutar">{tutar(Number(b.ust_tl))}</td></tr>)}</tbody></STablo></div>}
      {/* UB-1 (CEO 24.12.2026): bant formu başlıklı kutuda, alanlar yan yana. */}<fieldset className="form-kutu"><legend className="fk-baslik">Ücret Bandı Tanımla</legend><div className="form-uc"><div><label htmlFor="ub-r">Rol</label>{rolSec('ub-r', f.rol, (x) => setF({ ...f, rol: x }))}</div><div><label htmlFor="ub-a">Alt Sınır (TL)</label><input id="ub-a" inputMode="decimal" value={f.alt} onChange={(e) => setF({ ...f, alt: e.target.value })} /></div><div><label htmlFor="ub-u">Üst Sınır (TL)</label><input id="ub-u" inputMode="decimal" value={f.ust} onChange={(e) => setF({ ...f, ust: e.target.value })} /></div></div>
      <button className="btn2 kucuk birincil" onClick={() => is(istek('/ucret-bandi', { rol: f.rol, alt: sayiOku(f.alt), ust: sayiOku(f.ust) }), 'Bant kaydedildi.')}>Bandı Kaydet</button></fieldset>
      {v.yetkiVerir && <><div className="not">Bandı Görebilenler: {v.yetkililer.map((x) => x.ad_soyad).join(', ') || 'Yok'}</div><label htmlFor="ub-y">Personel</label><KayitSecici id="ub-y" deger={yk} sec={setYk} secenekler={pl?.map(personelOge) ?? null} bos={{ m: 'Seçilebilecek personel bulunmamaktadır.', adim: 'Personelin hesabı açılınca burada listelenir; İnsan Kaynakları Uzmanına başvurunuz.' }} /><button className="btn2 kucuk evet" disabled={!yk} onClick={() => is(istek('/ucret-bandi/yetki', { kullanici: yk }), 'Yetki verildi.')}>Yetki Ver</button><button className="btn2 kucuk hayir" disabled={!yk} onClick={() => is(istek('/ucret-bandi/yetki', { kullanici: yk, kaldir: true }), 'Yetki kaldırıldı.')}>Yetkiyi Kaldır</button></>}</>}
    {tk && <><Bolum b="Ücret Teklifleri" />{tk.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Aday</th><th>Rol</th><th className="tutar">Brüt (TL)</th><th className="sut-dar">Bant</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{tk.map((x) => <tr key={x.kimlik}><td data-ad="Aday"><b>{x.aday_adi}</b></td><td data-ad="Rol">{x.rol_adi}</td><td data-ad="Brüt (TL)" className="tutar">{x.brut_tl ? tutar(Number(x.brut_tl)) : '—'}</td><td data-ad="Bant" className="sut-dar">{x.bant_disi ? <em className="rozet kirmizi">Bant Dışı</em> : '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td></tr>)}</tbody></STablo></div>}
      <fieldset className="form-kutu"><legend className="fk-baslik">Ücret Teklifi Hazırla</legend><div className="form-uc"><div><label htmlFor="ut-a">Aday</label><input id="ut-a" value={t.aday} onChange={(e) => setT({ ...t, aday: e.target.value })} /></div><div><label htmlFor="ut-r">Rol</label>{rolSec('ut-r', t.rol, (x) => setT({ ...t, rol: x }))}</div><div><label htmlFor="ut-b">Brüt Ücret (TL)</label><input id="ut-b" inputMode="decimal" value={t.brut} onChange={(e) => setT({ ...t, brut: e.target.value })} /></div></div><label htmlFor="ut-g">Gerekçe (Bant Dışıysa)</label><input id="ut-g" value={t.gerekce} onChange={(e) => setT({ ...t, gerekce: e.target.value })} />
      <button className="btn2 kucuk birincil" onClick={() => is(istek('/ucret-teklifi', { ...t, brut: sayiOku(t.brut) }), 'Teklif kaydedildi.')}>Teklifi Kaydet</button></fieldset></>}</details>;
}

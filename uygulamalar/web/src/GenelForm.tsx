import { useEffect, useState } from 'react';
import { Aciklama } from './Aciklama';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { STablo, durumRenk } from './SiraliTablo';

type Alan = { teknik: string; alan: string; tip: string; zorunlu: boolean; kosul: string | null; secenekler?: { id: string; etiket: string }[]; coklu?: boolean; enFazla?: number; aciklama: string };
type Tanim = { kod: string; ad: string; surum: number; onaylayan: string | null; alanlar: Alan[]; onceden?: Record<string, { deger: unknown; kaynak: string }> };
type Kayit = { kimlik: string; kayit_no: string; form_kodu: string; ad: string; form_surumu: number; durum: string; iade_nedeni: string | null; veriler: Record<string, unknown>; benim?: boolean; kontrol?: string | null };
const GIRDI: Record<string, string> = { Tarih: 'date', 'Tarih-saat': 'datetime-local', 'Tam sayı': 'number', Ondalık: 'number', Para: 'number', Yüzde: 'number' };

/** YG-632: ayrı tablosu olmayan Ek II araçlarının ekranı alan sözlüğünden üretilir. */
export function GenelForm({ dosya, isEmri }: { dosya?: string; isEmri?: string }) {
  const bag = isEmri ? `isEmri=${isEmri}` : dosya ? `dosya=${dosya}` : '';
  const [araclar, setAraclar] = useState<{ kod: string; ad: string }[]>([]); const [l, setL] = useState<Kayit[]>([]);
  const [kod, setKod] = useState(''); const [t, setT] = useState<Tanim | null>(null); const [v, setV] = useState<Record<string, unknown>>({}); const [duzelt, setDuzelt] = useState<string | null>(null); const [m, setM] = useState('');
  const yk = () => void istek<Kayit[]>(`/form-kaydi?${bag}`).then(setL).catch(() => setL([]));
  useEffect(() => { void istek<{ kod: string; ad: string }[]>(`/form-genel${bag ? '' : '?dosyasiz=1'}`).then(setAraclar).catch(() => setAraclar([])); yk(); }, [bag]); // eslint-disable-line react-hooks/exhaustive-deps
  const ac = (k: string, kayit?: Kayit) => { setKod(k); setM(''); setDuzelt(kayit?.kimlik ?? null); setV(kayit?.veriler ?? {}); if (k) void istek<Tanim>(`/form/${k}/tanim?${bag}`).then((x) => { setT(x); if (!kayit) setV(Object.fromEntries(Object.entries(x.onceden ?? {}).map(([a, o]) => [a, o.deger]))); }).catch((e) => { setT(null); setM(hataIletisi(e)); }); else setT(null); };
  // T3-126: kayıt sonrası ileti formu kapatan ac('') tarafından siliniyordu; ileti form kapandıktan sonra yazılır ve sonraki adımı söyler.
  const kaydet = () => { const kontrollu = Boolean(t?.onaylayan && t.onaylayan !== '—'); void (duzelt ? istek(`/form-kaydi/${duzelt}`, { veriler: v }) : istek('/form-kaydi', { kod, ...(isEmri ? { isEmri } : dosya ? { dosya } : {}), veriler: v }))
    .then(() => { ac(''); setM(kontrollu ? 'Form kaydedildi. Göndermek için listedeki kaydın Kontrole Gönder düğmesine basınız.' : 'Form kaydedildi. Onaylamak için listedeki kaydın Kontrole Gönder düğmesine basınız.'); yk(); }).catch((e) => setM(hataIletisi(e))); };
  const gonder = (id: string) => void istek<{ durum: string; gonderilecek?: string }>(`/form-kaydi/${id}/gonder`, {}).then((r) => { setM(r.gonderilecek ? `Form kontrole gönderildi; onay ${r.gonderilecek} makamındadır.` : 'Form onaylandı.'); yk(); }).catch((e) => setM(hataIletisi(e)));
  if (!araclar.length && !l.length) return null;
  const alan = (a: Alan) => {
    const id = `gf-${a.teknik}`; const d = v[a.teknik];
    const set = (x: unknown) => setV({ ...v, [a.teknik]: x });
    let g;
    if (a.secenekler && a.coklu) g = <div id={id}>{a.secenekler.map((s) => <label className="kutu" key={s.id}><input type="checkbox" checked={Array.isArray(d) && d.includes(s.id)} onChange={(e) => set(e.target.checked ? [...(Array.isArray(d) ? d : []), s.id] : (Array.isArray(d) ? d : []).filter((x) => x !== s.id))} /><span>{s.etiket}</span></label>)}</div>;
    else if (a.secenekler && (a.tip !== 'Referans' || a.secenekler.length)) g = <select id={id} value={String(d ?? '')} onChange={(e) => set(e.target.value)}><option value="">Seçiniz</option>{a.secenekler.map((s) => <option key={s.id} value={s.id}>{s.etiket}</option>)}</select>;
    else if (a.tip === 'Uzun metin') g = <textarea id={id} maxLength={a.enFazla} value={String(d ?? '')} onChange={(e) => set(e.target.value)} />;
    else g = <input id={id} type={GIRDI[a.tip] ?? 'text'} value={String(d ?? '')} onChange={(e) => set(e.target.value)} />;
    const on = !duzelt ? t?.onceden?.[a.teknik] : undefined; // YG-1358
    return <div key={a.teknik}><label htmlFor={id}>{a.alan}{a.zorunlu ? ' *' : ''}</label>{g}{a.kosul && <small>{a.kosul}</small>}{on && <small>Önceden dolduruldu: {on.kaynak}</small>}</div>;
  };
  const dis = Boolean(isEmri); // EKS-5 (CEO 19.12.2026): dış kullanıcıya (firma) form kodu ve teknik ad gösterilmez; işin adı yazılır
  // T3-126, T3-153: iç kullanıcıda da başlık "Formlar", seçenek ve form adı kodsuz; bölüm anahtarı (data-bolum) kart hedefleri ve talimat için eskisi gibi kalır.
  return <details><summary data-bolum={dis ? undefined : 'Sözlükten Üretilen Formlar'}><span className="oz-bas">{dis ? 'İş Emri Formları' : 'Formlar'}</span><span className="oz-ek">{l.length} kayıt</span></summary><Talimat b={dis ? 'İş Emri Formları' : 'Sözlükten Üretilen Formlar'} /><SonucSatiri m={m} />
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kayıt No</th><th>Form</th><th className="sut-dar">Sürüm</th><th className="sut-dar">Durum</th><th>İade Nedeni</th><th className="sut-dar" /></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Kayıt No"><b>{x.kayit_no}</b></td><td data-ad="Form">{x.ad}</td><td data-ad="Sürüm" className="sut-dar">R{x.form_surumu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Onaylı' ? 'yesil' : x.durum === 'Açık' ? 'sari' : x.iade_nedeni ? 'kirmizi' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="İade Nedeni">{x.iade_nedeni || '—'}</td><td className="sut-dar">
      <a className="lnk" href={`/api/form-kaydi/${x.kimlik}/pdf`} download>PDF</a>{/* YG-665 */}
      {x.durum === 'Açık' && x.benim && <div className="dugmeler"><button className="btn2 kucuk birincil cerceve" onClick={() => ac(x.form_kodu, x)}>Düzenle</button><button className="btn2 kucuk" onClick={() => gonder(x.kimlik)}>{x.kontrol && x.kontrol !== '—' ? `Kontrole Gönder (${x.kontrol})` : 'Kontrole Gönder'}</button></div>}</td></tr>)}</tbody></STablo></div>}
    <label htmlFor="gf-kod">Yeni Form</label><select id="gf-kod" value={duzelt ? '' : kod} onChange={(e) => ac(e.target.value)}><option value="">Seçiniz</option>{araclar.map((a) => <option key={a.kod} value={a.kod}>{a.ad}</option>)}</select>
    {t && <div className="izgara"><b>{t.ad}</b>{!duzelt && Object.keys(t.onceden ?? {}).length > 0 && <Aciklama>Bazı alanlar önceki kayıt ve dosya verisinden doldurulmuştur; kontrol ederek kaydediniz.</Aciklama>}{t.alanlar.map(alan)}
      <div className="not">{t.onaylayan && t.onaylayan !== '—' ? `Gönderilecek: ${t.onaylayan}` : 'Kontrol gerektirmez; gönderilince onaylı olur.'}</div>
      <button className="btn kucuk" onClick={kaydet}>{duzelt ? 'Düzeltmeyi Kaydet' : 'Kaydet'}</button></div>}</details>;
}

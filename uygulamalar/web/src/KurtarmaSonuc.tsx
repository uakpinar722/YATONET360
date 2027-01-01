import { useEffect, useState } from 'react';
import { Aciklama } from './Aciklama';
import { OnayaGonder } from './Dugme';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { dosyaEt } from './bicim';

type O = { kimlik: string; dosya_no: string; yat_adi?: string | null; hizmet_turu: string };
type V = { satirlar: string[]; degerler: Record<string, string>; durum: string | null; iade: string | null };

/** YG-644, YG-275: hizmet sağlayıcı sonuç tutanağı ve resmî talimat kaydı. */
export function KurtarmaSonucFirma({ secili }: { secili?: string } = {}) { // K27: secili verilirse Kurtarma İşlerim içinde, seçim kutusu ve ayrı kutu olmadan
  const [l, setL] = useState<O[]>([]); const [s, setS] = useState(''); const [v, setV] = useState<V | null>(null); const [f, setF] = useState<Record<string, string>>({}); const [t, setT] = useState(''); const [m, setM] = useState('');
  useEffect(() => { void istek<O[]>('/firma-portal/kurtarma').then(setL).catch(() => setL([])); }, []);
  const yk = (id: string) => istek<V>(`/firma-portal/kurtarma/${id}/sonuc`).then((x) => { setV(x); setF(x.degerler); }).catch((e) => setM(e.message));
  useEffect(() => { if (secili) { setS(secili); setV(null); void yk(secili); } }, [secili]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l.length) return null;
  const acik = v && (!v.durum || v.durum === 'İade');
  const ic = <>{m && <div className="not" role="status">{m}</div>}
    {!secili && <><label htmlFor="ks-o">Operasyon</label><select id="ks-o" value={s} onChange={(e) => { setS(e.target.value); setV(null); if (e.target.value) void yk(e.target.value); }}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{dosyaEt(x.dosya_no, x.yat_adi)} · {x.hizmet_turu}</option>)}</select></>}
    {v && <><div>Durum: {v.durum ?? 'Girilmedi'}{v.iade ? ` · İade: ${v.iade}` : ''}</div>
      <label htmlFor="ks-t">Resmî Talimat (Sahil Güvenlik, Liman)</label><input required id="ks-t" value={t} onChange={(e) => setT(e.target.value)} /><button className="btn2 kucuk birincil" disabled={!t.trim()} onClick={() => void istek(`/firma-portal/kurtarma/${s}/talimat`, { metin: t }).then(() => { setT(''); setM('Talimat kaydedildi.'); return yk(s); }).catch((e) => setM(e.message))}>Talimatı Kaydet</button>
      {v.satirlar.map((a, n) => <span key={a}><label htmlFor={`ks-${n}`}>{a}</label><input id={`ks-${n}`} disabled={!acik} value={f[a] ?? ''} onChange={(e) => setF({ ...f, [a]: e.target.value })} /></span>)}
      {acik && <button className="btn2 kucuk birincil" onClick={() => void istek(`/firma-portal/kurtarma/${s}/sonuc`, { degerler: f }).then(() => { setM('Tutanak kontrole gönderildi.'); return yk(s); }).catch((e) => setM(e.message))}>Kontrole Gönder</button>}</>}</>;
  return secili ? <div className="kurtarma-parca"><h3 className="alt-baslik">Operasyon Sonuç Tutanağı</h3>{ic}</div> : <details><summary>Operasyon Sonuç Tutanağı</summary><Talimat b="Operasyon Sonuç Tutanağı" />{ic}</details>;
}

type E1 = { kaydeder?: boolean; satirlar: string[]; oneri: Record<string, string>; surumler: { kimlik: string; surum: number; durum: string; veriler: Record<string, string> }[] };
/** YG-645: Ek-1 Operasyonel İş Emri ve Onay Formu (FR-OPS-008, kurtarma bölümü); Dosya Sorumlusu hazırlar, Operasyon Müdürü onaylar. */
export function KurtarmaEk1({ dosya }: { dosya: string }) {
  const [ops, setOps] = useState<{ kimlik: string; hizmet_turu: string }[]>([]); const [s, setS] = useState(''); const [v, setV] = useState<E1 | null>(null); const [f, setF] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  useEffect(() => { void istek<{ kimlik: string; hizmet_turu: string }[]>(`/dosya/${dosya}/kurtarma`).then(setOps).catch(() => setOps([])); }, [dosya]);
  const yk = (id: string) => istek<E1>(`/kurtarma/${id}/ek1`).then((x) => { setV(x); setF(x.oneri); }).catch((e) => setM(e.message));
  if (!ops.length) return null;
  return <details><summary data-bolum="Kurtarma Ek-1 İş Emri">Kurtarma Operasyonel İş Emri</summary><Talimat b="Kurtarma Ek-1 İş Emri" />{m && <div className="not" role="status">{m}</div>}
    <label htmlFor="e1-o">Operasyon</label><select id="e1-o" value={s} onChange={(e) => { setS(e.target.value); setV(null); if (e.target.value) void yk(e.target.value); }}><option value="">Seçiniz</option>{ops.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.hizmet_turu}</option>)}</select>
    {v && <>{v.surumler.map((x) => <div key={x.kimlik}>Rev.{x.surum} · {x.durum}</div>)}
      {v.satirlar.map((a, n) => <span key={a}><label htmlFor={`e1-${n}`}>{a}</label><input id={`e1-${n}`} disabled={n === 0 || !v.kaydeder} value={f[a] ?? ''} onChange={(e) => setF({ ...f, [a]: e.target.value })} /></span>)}
      {v.kaydeder && <><Aciklama>İlgili olmayan satıra "Uygulanmaz" yazınız. Değişiklik yeni sürüm olarak yeniden onaya gider.</Aciklama>
      <OnayaGonder rol="Operasyon Müdürü" className="btn2 kucuk" onClick={() => void istek<{ surum: number }>(`/kurtarma/${s}/ek1`, { degerler: f }).then((r) => { setM(`Operasyonel iş emri Rev.${r.surum} Operasyon Müdürü onayına gönderildi.`); return yk(s); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></>}</>}</details>;
}

/** Hizmet sağlayıcı onaylı Ek-1 iş emrini görür ve kabul eder. */
export function KurtarmaEk1Firma({ secili }: { secili?: string } = {}) { // K27: secili verilirse Kurtarma İşlerim içinde, seçim kutusu ve ayrı kutu olmadan
  const [l, setL] = useState<O[]>([]); const [s, setS] = useState(''); const [v, setV] = useState<{ surum: number; durum: string; veriler: Record<string, string> } | null>(null); const [m, setM] = useState('');
  useEffect(() => { void istek<O[]>('/firma-portal/kurtarma').then(setL).catch(() => setL([])); }, []);
  const yk = (id: string) => istek<typeof v>(`/firma-portal/kurtarma/${id}/ek1`).then(setV).catch((e) => setM(e.message));
  useEffect(() => { if (secili) { setS(secili); setV(null); void yk(secili); } }, [secili]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l.length) return null;
  const ic = <>{/* EKS-5: dış kullanıcıya form eki kodu (Ek-1) yazılmaz */}{m && <div className="not" role="status">{m}</div>}
    {!secili && <><label htmlFor="e1f-o">Operasyon</label><select id="e1f-o" value={s} onChange={(e) => { setS(e.target.value); setV(null); if (e.target.value) void yk(e.target.value); }}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{dosyaEt(x.dosya_no, x.yat_adi)} · {x.hizmet_turu}</option>)}</select></>}
    {s && !v && <div className="not">Onaylı iş emri henüz yoktur.</div>}
    {v && <><div className="ozet">{Object.entries(v.veriler).map(([a, d]) => <div key={a}>{a}: {d}</div>)}</div><div>Rev.{v.surum} · {v.durum}</div>
      {v.durum === 'Onaylandı' && <button className="btn2 kucuk evet" onClick={() => void istek(`/firma-portal/kurtarma/${s}/ek1/kabul`, {}).then(() => { setM('İş emri kabul edildi.'); return yk(s); }).catch((e) => setM(e.message))}>Kabul Ediyorum</button>}</>}</>;
  return secili ? <div className="kurtarma-parca"><h3 className="alt-baslik">Kurtarma İş Emri</h3>{ic}</div> : <details><summary>Kurtarma İş Emri</summary><Talimat b="Kurtarma İş Emri" />{ic}</details>;
}

type K = { kimlik: string; hizmet_turu: string; veriler: Record<string, string>; durum: string; kontrol_eder?: boolean; yatSahibiNushasi: { baslik: string; satirlar: [string, string][] }[]; uyarilar: string[]; yaralanma: boolean; ysGonderimBekliyor?: boolean; ysGonderilebilir?: boolean };
/** Dosya Sorumlusu sonuç tutanağını kontrol eder. YG-2086 KLN-2: yat sahibi nüshasının önizlemesi; Ek Hizmet / Ek Süre Kaydı onayda yazılır (tutarsız);
 *  fiyat, tutar veya sigorta kapsamı uyarısında metin düzeltilmez, tutanak gerekçeyle iade edilir; yaralanmada resmî tutanak numarası istenir; boş, "Yok" veya "-" kabul edilmez (KLN2-K3). */
export function KurtarmaSonucKontrol({ dosya }: { dosya: string }) {
  const [l, setL] = useState<K[]>([]); const [g, setG] = useState(''); const [ek, setEk] = useState(''); const [rb, setRb] = useState(''); const [m, setM] = useState('');
  const yk = () => istek<K[]>(`/dosya/${dosya}/kurtarma-sonuc`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [dosya]);
  if (!l.length) return null;
  const is = (id: string, karar: string) => void istek(`/kurtarma/${id}/sonuc-kontrol`, { karar, gerekce: g || undefined, ekHizmet: ek || undefined, resmiBildirim: rb || undefined }).then(() => { setM('Karar kaydedildi.'); setG(''); setEk(''); setRb(''); return yk(); }).catch((e) => setM(e.message));
  return <details><summary data-bolum="Operasyon Sonuç Tutanağı Kontrolü">Operasyon Sonuç Tutanağı</summary><Talimat b="Operasyon Sonuç Tutanağı Kontrolü" />{m && <div className="not" role="status">{m}</div>}
    {l.map((x) => { const kontrol = x.durum === 'Kontrolde' && x.kontrol_eder; return <div key={x.kimlik}><div className="ozet"><div>{x.hizmet_turu} · {x.durum}</div>{Object.entries(x.veriler).map(([a, d]) => <div key={a}>{a}: {d}</div>)}</div>
      {kontrol && <><Bolum b="Yat Sahibi Nüshası Önizlemesi" /><div className="ozet" data-t="ys-onizleme">{x.yatSahibiNushasi.map((b) => <div key={b.baslik}><strong>{b.baslik}</strong>{b.satirlar.map(([a, d]) => <div key={a}>{a}: {d || '---'}</div>)}</div>)}</div>
        {x.uyarilar.length > 0 && <div className="uyari" role="alert" data-t="ys-uyari">Tutanakta yat sahibi nüshasına yazılamayan fiyat, tutar, sigorta kapsamı ifadesi ya da hizmet sağlayıcının adı vardır; metni düzeltemezsiniz, tutanağı gerekçeyle hizmet sağlayıcıya iade ediniz.{x.uyarilar.map((u) => <div key={u}>{u}</div>)}</div>}
        <label htmlFor={`kk-ek-${x.kimlik}`}>Ek Hizmet / Ek Süre Kaydı</label><input required id={`kk-ek-${x.kimlik}`} value={ek} placeholder='Tutar yazılmaz; yoksa "Yok"' onChange={(e) => setEk(e.target.value)} />
        {x.yaralanma && <><label htmlFor={`kk-rb-${x.kimlik}`}>Resmî Bildirim Kaydı</label><input required id={`kk-rb-${x.kimlik}`} value={rb} placeholder="Resmî tutanak numarasını yazınız" onChange={(e) => setRb(e.target.value)} /></>}
        <label htmlFor={`kk-${x.kimlik}`}>İade Gerekçesi</label><input required id={`kk-${x.kimlik}`} value={g} onChange={(e) => setG(e.target.value)} /><button className="btn2 kucuk evet" disabled={x.uyarilar.length > 0 || !ek.trim() || (x.yaralanma && !rb.trim())} onClick={() => is(x.kimlik, 'Onayla')}>Onayla</button><button className="btn2 kucuk hayir" disabled={!g.trim()} onClick={() => is(x.kimlik, 'İade')}>Gerekçeyle İade Et</button></>}
      {/* DNT-Ö7 (CEO 22.12.2026): vefat işaretli dosyada nüsha üretilir, gönderilmez; mirasçı veya temsilci kaydedilince Dosya Sorumlusu gönderir. DNT-Ö12: alıcı temsilcinin e-postasıdır. */}
      {x.ysGonderimBekliyor && <div className="not" data-t="ys-bekliyor">Vefat işaretli dosya: yat sahibi nüshası üretildi, gönderilmedi. Bilgilendirme temsilcinin e-posta adresine gider.{x.ysGonderilebilir ? '' : ' Mirasçı veya temsilci e-posta adresiyle kaydedilince gönderebilirsiniz.'}</div>}
      {x.ysGonderilebilir && <button className="btn2 kucuk birincil" onClick={() => void istek(`/kurtarma/${x.kimlik}/yat-sahibi-nushasi/gonder`, {}).then(() => { setM('Bilgilendirme temsilcinin e-posta adresine gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Gönder</button>}</div>; })}</details>;
}

/** S1-043 (K27): firmanın kurtarma işi tek kutuda; operasyon bir kez seçilir, iş emri ve sonuç tutanağı aynı yerde (önceden iki ayrı kutu ve iki seçim). */
export function KurtarmaIslerimFirma() {
  const [l, setL] = useState<O[]>([]); const [s, setS] = useState('');
  useEffect(() => { void istek<O[]>('/firma-portal/kurtarma').then((x) => { setL(x); if (x.length === 1) setS(x[0]!.kimlik); }).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <>{l.length > 1 && <><label htmlFor="ki-o">Operasyon</label><select id="ki-o" value={s} onChange={(e) => setS(e.target.value)}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{dosyaEt(x.dosya_no, x.yat_adi)} · {x.hizmet_turu}</option>)}</select></>}
    {l.length === 1 && <p><b>{dosyaEt(l[0]!.dosya_no, l[0]!.yat_adi)}</b> · {l[0]!.hizmet_turu}</p>}
    {s && <><KurtarmaEk1Firma secili={s} /><KurtarmaSonucFirma secili={s} /></>}</>;
}

import { useEffect, useState } from 'react';
import { tarihSaat } from './bicim';
import { istek } from './api';
import { Talimat } from './BolumAciklama';
import { KayitSecici, personelOge } from './KayitSecici';
import type { ZsOge } from './ZenginSecim';
import { STablo, durumRenk } from './SiraliTablo';

type V = { yonetir: boolean; kanallar: string[]; kesintiler: { kimlik: string; tur: string; neden: string; baslangic: string; durum: string; referans: number; bagsiz: number }[]; referanslarim: { kimlik: string; referans: string; durum: string }[] };
/** EKS4-T3: ana dosya seçimi; Dosyalar listesindeki aramayla aynı uç, yalnız kullanıcının görebildiği dosyalar (dosya no ve yat adı). */
const dosyaAra = (q: string) => istek<{ kimlik: string; dosya_no: string; yat_adi: string }[]>(`/dosya?kapsam=tum${q ? `&ara=${encodeURIComponent(q)}` : ''}`).then((l): ZsOge[] => l.slice(0, 50).map((d) => ({ deger: d.kimlik, ad: d.dosya_no, etiketler: [d.yat_adi] })));
const TEST: [string, string][] = [['temsiliIsAkisi', 'Temsilî İş Akışı'], ['veriGuncelligi', 'Veri Güncelliği'], ['yetki', 'Yetki'], ['belge', 'Belge'], ['bildirim', 'Bildirim'], ['entegrasyon', 'Entegrasyon']];
/**
 * YG-1368, YG-1284: kesinti ve platform dışı işlem düzeni; geçici referansların sisteme geri girişi.
 * EKS-4 (CEO 19.12.2026): kesinti bilgisi tek yerde. yonetim: kesinti açma, referans üretme ve kapatma yalnız Bilgi Güvenliği ve BT sayfasında
 * (sunucuda yöneten roller: Bilgi İşlem Uzmanı, Ticari İşler Direktörü). kisisel: kişiye üretilen geçici referansların sisteme geri girişi yalnız İdari Talebim'de.
 */
export function Kesinti({ kapsam }: { kapsam: 'yonetim' | 'kisisel' }) {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/kesinti').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  const [pl, setPl] = useState<{ kimlik: string; ad_soyad: string; roller: string[] }[] | null>(null); // EKS4-T3: referans sorumlusu listesi (yalnız kesintiyi yönetene)
  useEffect(() => { if (kapsam === 'yonetim' && v?.yonetir) void istek<NonNullable<typeof pl>>('/kesinti/personel').then(setPl).catch(() => setPl([])); }, [kapsam, v?.yonetir]);
  if (!v || (kapsam === 'yonetim' ? !v.yonetir : !v.referanslarim.length)) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then((r) => { setM((r as { referanslar?: string[] }).referanslar ? `Referanslar: ${(r as { referanslar: string[] }).referanslar.join(', ')}` : t); return yk(); }).catch((e) => setM(e.message));
  const al = (k: string, et: string, tip = 'text') => <span key={k}><label htmlFor={`ks-${k}`}>{et}</label><input id={`ks-${k}`} type={tip} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></span>;
  if (kapsam === 'kisisel') return <details><summary><span className="oz-bas">Geçici Referanslarım</span><span className="oz-ek">{v.referanslarim.length}</span></summary><Talimat b="Geçici Referanslarım" />{m && <div className="not" role="status">{m}</div>}
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Referans</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{v.referanslarim.map((r) => <tr key={r.kimlik}><td data-ad="Referans"><b>{r.referans}</b></td><td data-ad="Durum" className="sut-dar"><em className="rozet sari">Sisteme Geri Girilmedi</em></td><td data-ad="İşlem"><div className="tam">
      <label htmlFor={`gk-${r.kimlik}`}>Kanal</label><select id={`gk-${r.kimlik}`} value={g[`k${r.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`k${r.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{v.kanallar.map((x) => <option key={x}>{x}</option>)}</select>
      {al(`y${r.kimlik}`, 'Yetkili Kişi')}{al(`o${r.kimlik}`, 'Asgari Veri Özeti')}{al(`s${r.kimlik}`, 'Saklama Yeri')}<span><label htmlFor={`ks-d${r.kimlik}`}>Ana Dosya</label><KayitSecici id={`ks-d${r.kimlik}`} deger={g[`d${r.kimlik}`] ?? ''} sec={(x) => setG({ ...g, [`d${r.kimlik}`]: x })} ara={dosyaAra} bos={{ m: 'Seçilebilecek dosya bulunmamaktadır.', adim: 'Dosya no veya yat adını yazarak arayınız.' }} /></span>{al(`z${r.kimlik}`, 'İşlem Zamanı', 'datetime-local')}
      <button className="btn2 kucuk birincil" onClick={() => is(istek(`/gecici-referans/${r.kimlik}/geri-giris`, { kanal: g[`k${r.kimlik}`], yetkili: g[`y${r.kimlik}`], ozet: g[`o${r.kimlik}`], saklama: g[`s${r.kimlik}`], dosya: g[`d${r.kimlik}`], zaman: g[`z${r.kimlik}`] ? new Date(g[`z${r.kimlik}`]!).toISOString() : undefined }), 'Sisteme geri girildi.')}>Sisteme Gir</button></div></td></tr>)}</tbody></STablo></div></details>;
  return <details><summary>Kesinti ve Platform Dışı İşlem</summary><Talimat b="Kesinti ve Platform Dışı İşlem" />{m && <div className="not" role="status">{m}</div>}
    {v.kesintiler.length === 0 ? <div className="not">Açık veya geçmiş kesinti kaydı bulunmamaktadır.<div className="ilk-adim">İlk adım: Sistem kesintisi başladığında Tür, Neden ve Kapsam girip Aç deyiniz; Onaylı İstisna Ticari İşler Direktörünün onayıyla açılır.</div></div> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tür</th><th>Neden</th><th className="sut-dar">Başlangıç</th><th className="sut-dar">Durum</th><th className="tutar">Referans</th><th className="tutar">Bağsız</th><th>İşlem</th></tr></thead>
      <tbody>{v.kesintiler.map((k) => <tr key={k.kimlik}><td data-ad="Tür" className="sut-dar"><b>{k.tur}</b></td><td data-ad="Neden">{k.neden}</td><td data-ad="Başlangıç" className="sut-dar">{tarihSaat(k.baslangic)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${k.durum === 'Açık' ? 'kirmizi' : durumRenk(k.durum)}`}>{k.durum}</em></td><td data-ad="Referans" className="tutar">{k.referans}</td><td data-ad="Bağsız" className="tutar">{k.bagsiz || '—'}</td><td data-ad="İşlem">
      {k.durum === 'Açık' && <div className="tam"><span><label htmlFor={`ks-rs${k.kimlik}`}>Referans Sorumlusu</label><KayitSecici id={`ks-rs${k.kimlik}`} deger={g[`rs${k.kimlik}`] ?? ''} sec={(x) => setG({ ...g, [`rs${k.kimlik}`]: x })} secenekler={pl?.map(personelOge) ?? null} bos={{ m: 'Seçilebilecek personel bulunmamaktadır.', adim: 'Personelin hesabı açılınca burada listelenir; İnsan Kaynakları Uzmanına başvurunuz.' }} /></span>{al(`ra${k.kimlik}`, 'Adet')}<button className="btn2 kucuk birincil" onClick={() => is(istek(`/kesinti/${k.kimlik}/referans`, { sorumlu: g[`rs${k.kimlik}`], adet: Number(g[`ra${k.kimlik}`]) }), '')}>Geçici Referans Üret</button>
        {TEST.map(([t, et]) => <label key={t}><input type="checkbox" checked={g[`t${t}${k.kimlik}`] === '1'} onChange={(e) => setG({ ...g, [`t${t}${k.kimlik}`]: e.target.checked ? '1' : '' })} /> {et} Başarılı</label>)}
        <button className="btn2 kucuk evet" onClick={() => is(istek(`/kesinti/${k.kimlik}/kapat`, { normallesme: Object.fromEntries(TEST.map(([t]) => [t, g[`t${t}${k.kimlik}`] === '1' ? 'Başarılı' : 'Yapılmadı'])) }), 'Kesinti kapandı.')}>Kesintiyi Kapat</button></div>}</td></tr>)}</tbody></STablo></div>}
      <label htmlFor="ks-tur">Tür</label><select id="ks-tur" value={g.tur ?? 'Kesinti'} onChange={(e) => setG({ ...g, tur: e.target.value })}><option>Kesinti</option><option>Onaylı İstisna</option></select>{al('neden', 'Neden')}{al('kapsam', 'Kapsam')}
      <button className="btn2 kucuk birincil" onClick={() => is(istek('/kesinti', { tur: g.tur ?? 'Kesinti', neden: g.neden, kapsam: g.kapsam }), 'Kayıt açıldı.')}>Aç</button></details>;
}

import { useEffect, useState } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { tarih } from './bicim';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { dugmeRenk } from './dugmeRenk';
import { KayitSecici } from './KayitSecici';
import type { ZsOge } from './ZenginSecim';

type A = { kimlik: string; alarm_no: string; ad: string; onem: string; etkilenen: string; olay_sayisi: number; beklenen_eylem: string; durum: string };
type K = { kod: string; ad: string; esik: string; pencere_dk: number; onem: string; istisna_bitis: string | null; istisna_gerekce: string | null };
type C = { kimlik: string; kapsam: string; gerekce: string; durum: string; kisisel_veri: boolean; ad_soyad: string };
type V = { karar: boolean; kirCamMakam?: string; alarmlar: A[]; kurallar: K[]; kirCam: C[] };

/** EKS4-T3 (CEO 20.12.2026): tedbirin hedef kullanıcısı ad soyadla aranıp seçilir; forma kullanıcının kimliği gider. */
const kullaniciAra = (q: string) => istek<{ kimlik: string; ad_soyad: string; kullanici_grubu: string; hesap_durumu: string; roller: string[] }[]>(`/guvenlik/hedef-kullanicilar?q=${encodeURIComponent(q)}`)
  .then((l): ZsOge[] => l.map((x) => ({ deger: x.kimlik, ad: x.ad_soyad, etiketler: [...(x.roller.length ? x.roller : [x.kullanici_grubu]), ...(x.hesap_durumu === 'Aktif' ? [] : [x.hesap_durumu])] })));

/** YG-1190–1194: güvenlik alarmları, tedbir, kural istisnası ve acil erişim. */
export function Guvenlik() {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [t, setT] = useState({ tur: 'Oturum Sonlandırma', hedef: '', sure: '24', dondur: 'Dosya' }); const [kc, setKc] = useState({ kapsam: '', gerekce: '', kisiselVeri: false }); const [m, setM] = useState('');
  const yk = () => istek<V>('/guvenlik').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, x: string) => void p.then(() => { setM(x); return yk(); }).catch((e) => setM(e.message));
  const kullaniciHedef = t.tur === 'Oturum Sonlandırma' || t.tur === 'Erişim Askıya Alma' || (t.tur === 'Kayıt Dondurma' && t.dondur === 'Kullanıcı');
  const G = (k: string, et: string) => <><label htmlFor={`gv-${k}`}>{et}</label><input id={`gv-${k}`} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></>;
  return <><Bolum b="Güvenlik Alarmları" />{m && <div className="not" role="status">{m}</div>}
    {v.alarmlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Alarm No</th><th>Ad</th><th className="sut-dar">Önem</th><th>Etkilenen</th><th className="tutar">Olay</th><th className="sut-dar">Durum</th><th>Beklenen Eylem</th><th>İşlem</th></tr></thead>
    <tbody>{v.alarmlar.map((a) => <tr key={a.kimlik}><td data-ad="Alarm No"><b>{a.alarm_no}</b></td><td data-ad="Ad">{a.ad}</td><td data-ad="Önem" className="sut-dar"><em className={`rozet ${durumRenk(a.onem)}`}>{a.onem}</em></td><td data-ad="Etkilenen">{a.etkilenen}</td><td data-ad="Olay" className="tutar">{a.olay_sayisi}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(a.durum)}`}>{a.durum}</em>{onaydaMi(a.durum) && <OnayBekleyen kimlik={a.kimlik} />}</td><td data-ad="Beklenen Eylem">{a.beklenen_eylem}</td><td data-ad="İşlem">
      {a.durum !== 'Kapalı' && <div className="tam">{['Kabul', 'İnceleme'].map((d) => <button key={d} className={`btn2 kucuk ${dugmeRenk(String(d))}`} onClick={() => is(istek(`/guvenlik/alarm/${a.kimlik}/adim`, { adim: d }), `${d} kaydedildi.`)}>{d}</button>)}{G(`n-${a.kimlik}`, 'Not / Gerekçe')}<button className="btn2 kucuk" disabled={!g[`n-${a.kimlik}`]?.trim()} onClick={() => is(istek(`/guvenlik/alarm/${a.kimlik}/adim`, { adim: 'Kapanış', not: g[`n-${a.kimlik}`] }), 'Alarm kapatıldı.')}>Kapat</button>
        {v.karar && <><label htmlFor={`gv-t-${a.kimlik}`}>Tedbir</label><select id={`gv-t-${a.kimlik}`} value={t.tur} onChange={(e) => setT({ ...t, tur: e.target.value, hedef: '' })}>{['Oturum Sonlandırma', 'Erişim Askıya Alma', 'Anahtar İptali', 'Bağlantı Sınırlama', 'Kayıt Dondurma'].map((x) => <option key={x}>{x}</option>)}</select>{t.tur === 'Kayıt Dondurma' && <><label htmlFor={`gv-d-${a.kimlik}`}>Dondurulacak Kayıt</label><select id={`gv-d-${a.kimlik}`} value={t.dondur} onChange={(e) => setT({ ...t, dondur: e.target.value, hedef: '' })}><option>Dosya</option><option>Kullanıcı</option></select></>}{kullaniciHedef ? <><label htmlFor={`gv-h-${a.kimlik}`}>Hedef Kullanıcı</label><KayitSecici id={`gv-h-${a.kimlik}`} deger={t.hedef} sec={(x) => setT({ ...t, hedef: x })} ara={kullaniciAra} bos={{ m: 'Seçilebilecek kullanıcı bulunmamaktadır.', adim: 'Kullanıcının adını veya soyadını yazarak arayınız.' }} /></> : <><label htmlFor={`gv-h-${a.kimlik}`}>{({ 'Anahtar İptali': 'Hizmet Hesabı Adı', 'Bağlantı Sınırlama': 'Bağlantı Adresi' } as Record<string, string>)[t.tur] ?? 'Dosya No'}</label><input id={`gv-h-${a.kimlik}`} value={t.hedef} onChange={(e) => setT({ ...t, hedef: e.target.value })} /></>}{t.tur === 'Bağlantı Sınırlama' && <><label htmlFor={`gv-s-${a.kimlik}`}>Süre (Saat)</label><input id={`gv-s-${a.kimlik}`} type="number" min={1} max={720} value={t.sure} onChange={(e) => setT({ ...t, sure: e.target.value })} /></>}<button className="btn2 kucuk evet" disabled={!g[`n-${a.kimlik}`]?.trim()} onClick={() => is(istek(`/guvenlik/alarm/${a.kimlik}/tedbir`, { tur: t.tur, hedef: t.hedef || undefined, sure: t.tur === 'Bağlantı Sınırlama' ? Number(t.sure) : undefined, gerekce: g[`n-${a.kimlik}`] }), 'Tedbir kaydedildi.')}>Tedbir Uygula</button></>}</div>}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Alarm Kuralları" />{/* CEO 16.12.2026: kural, tetikleme koşulu ve önem ayrı sütunlarda; önem renkli */}
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Kural</th><th>Alarm Ne Zaman Çalar</th><th className="sut-dar">Önem</th><th>İstisna</th></tr></thead>
      <tbody>{v.kurallar.map((k) => { const ist = k.istisna_bitis && new Date(k.istisna_bitis) > new Date(); return <tr key={k.kod}>
        <td data-ad="Kural"><b>{k.ad}</b></td>
        <td data-ad="Alarm Ne Zaman Çalar">{k.pencere_dk} dakika içinde <b>{k.esik}</b> {Number(k.esik) === 1 ? 'olayda' : 'veya daha fazla olayda'}</td>
        <td data-ad="Önem" className="sut-dar"><em className={`rozet ${k.onem === 'Yüksek' || k.onem === 'Kritik' ? 'kirmizi' : k.onem === 'Orta' ? 'turuncu' : 'gri'}`}>{k.onem}</em></td>
        <td data-ad="İstisna">{ist ? <><em className="rozet sari">{tarih(k.istisna_bitis!)} tarihine kadar</em> <span className="not">{k.istisna_gerekce}</span></> : <span className="not">Yok</span>}</td>
      </tr>; })}</tbody></STablo></div>
    {/* K9C-K5 (YG-1646; CEO 23.12.2026, A): acil erişim talebini Ticari İşler Direktörü onaylar (API makamı); Bilgi İşlem Uzmanına Onayla düğmesi ve veri sahibi onayı alanı gösterilmez. */}
    <Bolum b="Acil Erişim" />{v.kirCam.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>Kapsam</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{v.kirCam.map((c) => <tr key={c.kimlik}><td data-ad="Ad Soyad"><b>{c.ad_soyad}</b></td><td data-ad="Kapsam">{c.kapsam}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(c.durum)}`}>{c.durum}</em>{onaydaMi(c.durum) && <OnayBekleyen kimlik={c.kimlik} />}</td><td data-ad="İşlem">{c.durum === 'Talep' && v.karar && <button className="btn2 kucuk evet" onClick={() => is(istek(`/guvenlik/kir-cam/${c.kimlik}/onay`, { veriSahibiOnayi: c.kisisel_veri ? g[`vs-${c.kimlik}`] : undefined }), 'Acil erişim onaylandı.')}>Onayla</button>}{c.durum === 'Talep' && v.karar && c.kisisel_veri && G(`vs-${c.kimlik}`, 'Veri Sahibi Onayı')}{c.durum === 'Aktif' && <>{G(`in-${c.kimlik}`, 'Bağımsız İnceleme Notu')}<button className="btn2 kucuk evet" disabled={!g[`in-${c.kimlik}`]?.trim()} onClick={() => is(istek(`/guvenlik/kir-cam/${c.kimlik}/kapat`, { sirYenilendi: true, inceleme: g[`in-${c.kimlik}`] }), 'Acil erişim kapatıldı.')}>Parola Değiştirildi, Erişimi Kapat</button></>}</td></tr>)}</tbody></STablo></div>}
    <label htmlFor="kc-k">Acil Erişim Kapsamı</label><input required id="kc-k" value={kc.kapsam} onChange={(e) => setKc({ ...kc, kapsam: e.target.value })} /><label htmlFor="kc-g">Gerekçe</label><input required id="kc-g" value={kc.gerekce} onChange={(e) => setKc({ ...kc, gerekce: e.target.value })} /><label><input type="checkbox" checked={kc.kisiselVeri} onChange={(e) => setKc({ ...kc, kisiselVeri: e.target.checked })} /> Kişisel Veriye Dokunuyor</label><button className="btn2 kucuk" disabled={!kc.kapsam.trim() || !kc.gerekce.trim()} onClick={() => is(istek('/guvenlik/kir-cam', kc).then(() => setKc({ kapsam: '', gerekce: '', kisiselVeri: false })), 'Acil erişim talep edildi.')}>{`Acil Erişim Talep Et (${v.kirCamMakam ?? 'Bilgi İşlem Uzmanı'})`}</button></>;
}

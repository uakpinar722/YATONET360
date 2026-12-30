import { useEffect, useState, type FormEvent } from 'react';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { IlIlceSecimi } from './ListeKutusu';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { TarafSecici } from './KayitSecici';
import { Talimat } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { dugmeRenk } from './dugmeRenk';
import { firmaVergiNoGecerli } from './bicim';

const TURLER = ['Sigorta Şirketi', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Kurumsal Müşteri', 'Marina / Tersane / Çekek Sahası', 'Tedarikçi'];
const EN: Record<string, string> = { 'Sigorta Şirketi': 'Insurance Company', 'Sigorta Brokeri': 'Insurance Broker', 'Sigorta Acentesi': 'Insurance Agency', 'Kurumsal Müşteri': 'Corporate Client', 'Marina / Tersane / Çekek Sahası': 'Marina / Shipyard / Haul-out Yard', 'Tedarikçi': 'Supplier' };
// Teşekkür metni onaylı G-1 s3a seçeneğinden türetilmiştir (V-388).
const T = {
  tr: { b: 'Kurumsal İletişim Talebi', tur: 'Kurum Türü', kurum: 'Kurum Adı', ad: 'Ad Soyad', ep: 'E-posta', tel: 'Telefon', mesaj: 'Mesajınız', gonder: 'Gönder', geri: '← Geri', tamam: 'Talebiniz alınmıştır; ekibimiz sizinle iletişime geçecek ve hesabınızı açacaktır.' },
  en: { b: 'Corporate Contact Request', tur: 'Organization Type', kurum: 'Organization Name', ad: 'Full Name', ep: 'E-mail', tel: 'Telephone', mesaj: 'Your Message', gonder: 'Send', geri: '← Back', tamam: 'Your request has been received; our team will contact you and open your account.' },
};

/** YG-1556: Hesap Oluştur → kurumsal iletişim talebi (herkese açık). */
// YG-1560: Çözüm Ortağı başvurusu aynı formla alınır; teşekkür metni onaylı G-1 s2a seçeneğinden türetilmiştir.
const BASVURU = { tr: { b: 'Çözüm Ortağı Başvurusu', kurum: 'Firma Unvanı', tamam: 'Başvurunuz alınmıştır; değerlendirme sonucu size bildirilecek, onaylandığında hesabınız açılacaktır.' }, en: { b: 'Solution Partner Application', kurum: 'Company Name', tamam: 'Your application has been received; you will be notified of the result and your account will be opened upon approval.' } };
export function KurumTalebiFormu({ dil, geri, basvuru = false }: { dil: 'tr' | 'en'; geri: () => void; basvuru?: boolean }) {
  const t = basvuru ? { ...T[dil], ...BASVURU[dil] } : T[dil]; const [f, setF] = useState({ kurumTuru: basvuru ? 'Çözüm Ortağı Adayı' : TURLER[0]!, kurumAdi: '', adSoyad: '', eposta: '', telefon: '', mesaj: '' }); const [h, setH] = useState(''); const [ok, setOk] = useState(false);
  const gonder = (e: FormEvent) => { e.preventDefault(); setH(''); void istek('/iletisim/kurum-talebi', f).then(() => setOk(true)).catch((x) => setH((x as Error).message)); };
  const al = (k: keyof typeof f, l: string, tip = 'text') => <><label htmlFor={`kt-${k}`}>{l}</label><input id={`kt-${k}`} type={tip} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return <div><h2>{t.b}</h2>{h && <div className="hata" role="alert">{h}</div>}
    {ok ? <div className="not orta" role="status">{t.tamam}</div> : <form onSubmit={gonder}>
      {!basvuru && <><label htmlFor="kt-tur">{t.tur}</label><select id="kt-tur" value={f.kurumTuru} onChange={(e) => setF({ ...f, kurumTuru: e.target.value })}>{TURLER.map((x) => <option key={x} value={x}>{dil === 'en' ? EN[x] : x}</option>)}</select></>}
      {al('kurumAdi', t.kurum)}{al('adSoyad', t.ad)}{al('eposta', t.ep, 'email')}{al('telefon', t.tel, 'tel')}{al('mesaj', t.mesaj)}
      <button className="btn">{t.gonder}</button></form>}
    <button type="button" className="btn2 kucuk gezinme" onClick={geri}>{t.geri}</button></div>;
}

/** YG-1648 (A36): C-1 Çözüm Ortağı Başvurusu sihirbazı; beş adım, açıldığında sicil numarası alır ve Paydaş Yönetimi Uzmanının dağıtımına düşer. */
const SH = {
  tr: { adim: 'Adım', ileri: 'İleri', onceki: 'Önceki', gonder: 'Başvuruyu Gönder', a: ['Firma', 'Adres', 'Firma Yetkilisi', 'Hizmet', 'Özet'], rol: 'Başvuru Türü', roller: { 'Çözüm Ortağı': 'Çözüm Ortağı', 'Tedarikçi': 'Tedarikçi' } as Record<string, string>, unvan: 'Ticari Unvan', vkn: 'Vergi No / TC Kimlik No (Şahıs İşletmesi)', vd: 'Vergi Dairesi', mersis: 'MERSİS No (varsa)', il: 'İl', ilce: 'İlçe', adres: 'Adres', konum: 'Konum Türü', yetkili: 'Ad Soyad', ep: 'E-posta', tel: 'Telefon', brans: 'Ana Branş', bolge: 'Hizmet Bölgeleri (virgülle)', calisan: 'Çalışan Sayısı', sec: 'Seçiniz' },
  en: { adim: 'Step', ileri: 'Next', onceki: 'Previous', gonder: 'Submit Application', a: ['Company', 'Address', 'Company Representative', 'Services', 'Summary'], rol: 'Application Type', roller: { 'Çözüm Ortağı': 'Solution Partner', 'Tedarikçi': 'Supplier' } as Record<string, string>, unvan: 'Company Name', vkn: 'Tax No / Turkish ID No (Sole Proprietorship)', vd: 'Tax Office', mersis: 'MERSIS No (if any)', il: 'Province', ilce: 'District', adres: 'Address', konum: 'Location Type', yetkili: 'Full Name', ep: 'E-mail', tel: 'Telephone', brans: 'Main Discipline', bolge: 'Service Regions (comma separated)', calisan: 'Number of Employees', sec: 'Select' },
};
export function BasvuruSihirbazi({ dil, geri }: { dil: 'tr' | 'en'; geri: () => void }) {
  const t = SH[dil]; const b = BASVURU[dil];
  const [s, setS] = useState<{ branslar: string[]; konumTurleri: string[] } | null>(null); const [n, setN] = useState(0); const [h, setH] = useState(''); const [ok, setOk] = useState(false);
  const [f, setF] = useState({ rol: 'Çözüm Ortağı', unvan: '', vergiNo: '', vergiDairesi: '', mersis: '', il: '', ilce: '', adres: '', konumTuru: '', yetkili: '', eposta: '', telefon: '', anaBrans: '', bolgeler: '', calisan: '' });
  useEffect(() => { void istek<NonNullable<typeof s>>('/iletisim/cozum-ortagi-basvurusu').then(setS).catch((x) => setH((x as Error).message)); }, []);
  const al = (k: keyof typeof f, l: string, tip = 'text') => <><label htmlFor={`bs-${k}`}>{l}</label><input id={`bs-${k}`} type={tip} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  const sec = (k: keyof typeof f, l: string, l2: string[], ad: (x: string) => string = (x) => x) => <><label htmlFor={`bs-${k}`}>{l}</label><select id={`bs-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">{t.sec}</option>{l2.map((x) => <option key={x} value={x}>{ad(x)}</option>)}</select></>;
  const tam = [f.rol && f.unvan.trim() && firmaVergiNoGecerli(f.vergiNo.trim()) && f.vergiDairesi.trim(), f.il.trim() && f.ilce.trim() && f.adres.trim() && f.konumTuru, f.yetkili.trim() && f.eposta.includes('@') && f.telefon.replace(/\D/g, '').length >= 10, f.anaBrans, true][n];
  const gonder = (e: FormEvent) => { e.preventDefault(); if (n < 4) { setN(n + 1); return; } setH(''); void istek('/iletisim/cozum-ortagi-basvurusu', { ...f, mersis: f.mersis || undefined, calisan: f.calisan ? Number(f.calisan) : undefined }).then(() => setOk(true)).catch((x) => setH((x as Error).message)); };
  return <div><h2>{b.b}</h2>{h && <div className="hata" role="alert">{h}</div>}
    {ok ? <div className="not orta" role="status">{b.tamam}</div> : s && <form onSubmit={gonder}>
      <Aciklama>{`${ay(t.adim)} ${ay(n + 1)}/5 · ${ay(t.a[n])}`}</Aciklama>
      {n === 0 && <>{sec('rol', t.rol, ['Çözüm Ortağı', 'Tedarikçi'], (x) => t.roller[x]!)}{al('unvan', t.unvan)}{al('vergiNo', t.vkn)}{al('vergiDairesi', t.vd)}{al('mersis', t.mersis)}</>}
      {n === 1 && <><IlIlceSecimi idIl="bs-il" idIlce="bs-ilce" etiketIl={t.il} etiketIlce={t.ilce} il={f.il} ilce={f.ilce} degisIl={(x) => setF((o) => ({ ...o, il: x }))} degisIlce={(x) => setF((o) => ({ ...o, ilce: x }))} />{/* LST-1 */}{al('adres', t.adres)}{sec('konumTuru', t.konum, s.konumTurleri)}</>}
      {n === 2 && <>{al('yetkili', t.yetkili)}{al('eposta', t.ep, 'email')}{al('telefon', t.tel, 'tel')}</>}
      {n === 3 && <>{sec('anaBrans', t.brans, s.branslar)}{al('bolgeler', t.bolge)}{al('calisan', t.calisan)}</>}
      {n === 4 && <div className="ozet">{[[t.rol, t.roller[f.rol]], [t.unvan, f.unvan], [t.vkn, f.vergiNo], [t.vd, f.vergiDairesi], [t.adres, `${f.adres}, ${f.ilce} / ${f.il}`], [t.konum, f.konumTuru], [t.a[2], `${f.yetkili} · ${f.eposta} · ${f.telefon}`], [t.brans, f.anaBrans], [t.bolge, f.bolgeler]].map(([k, v]) => <div key={k} className="not">{k}: {v || '---'}</div>)}</div>}
      <div className="dugmeler">{n > 0 && <button type="button" className={`btn2 ${dugmeRenk(String(t.onceki))}`} onClick={() => setN(n - 1)}>{t.onceki}</button>}<button className="btn" disabled={!tam}>{n < 4 ? t.ileri : t.gonder}</button></div>
    </form>}
    <button type="button" className="btn2 kucuk gezinme" onClick={geri}>{T[dil].geri}</button></div>;
}

type Talep = { kimlik: string; talep_no: string; kurum_turu: string; kurum_adi: string; ad_soyad: string; e_posta: string; telefon: string | null; mesaj: string | null; durum: string; yonlenen: string | null; not_metni: string | null };
/** YG-1556: Paydaş Yönetimi Uzmanı yönlendirir; yönlendirilen birim görüşüp davet eder veya kapatır. */
export function KurumTalepleri() {
  const [v, setV] = useState<{ yonlendirir: boolean; karar?: boolean; mpmTurleri?: string[]; sigortaSirketleri?: { tsb_kodu: string; tam_unvan: string }[]; roller: { kimlik: string; rol_adi: string }[]; talepler: Talep[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/kurum-talebi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <details><summary>Kurumsal İletişim Talepleri ({v.talepler.filter((x) => x.durum === 'Yeni').length} yeni)</summary><Talimat b="Kurumsal İletişim Talepleri" />{m && <div className="not" role="status">{m}</div>}
    {v.talepler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Talep No</th><th className="sut-dar">Kurum Türü</th><th>Kurum</th><th>Ad Soyad</th><th>E-posta</th><th className="sut-dar">Telefon</th><th>Mesaj</th><th className="sut-dar">Durum</th><th>Yönlenen</th><th>Not</th><th>İşlem</th></tr></thead>
    <tbody>{v.talepler.map((x) => <tr key={x.kimlik}><td data-ad="Talep No"><b>{x.talep_no}</b></td><td data-ad="Kurum Türü" className="sut-dar"><em className="rozet lac">{x.kurum_turu}</em></td><td data-ad="Kurum">{x.kurum_adi}</td><td data-ad="Ad Soyad">{x.ad_soyad}</td><td data-ad="E-posta">{x.e_posta}</td><td data-ad="Telefon" className="sut-dar">{x.telefon || '—'}</td><td data-ad="Mesaj">{x.mesaj || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Yeni' ? 'sari' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Yönlenen">{x.yonlenen || '—'}</td><td data-ad="Not">{x.not_metni || '—'}</td><td data-ad="İşlem">
      {(x.durum === 'Yeni' || x.durum === 'Yönlendirildi') && <div className="tam"><label htmlFor={`kn-${x.kimlik}`}>Not</label><input required id={`kn-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
        {v.yonlendirir && <><label htmlFor={`kr-${x.kimlik}`}>Birim</label><select id={`kr-${x.kimlik}`} value={g[`r${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`r${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{v.roller.map((r) => <option key={r.kimlik} value={r.kimlik}>{r.rol_adi}</option>)}</select><button className="btn2 kucuk birincil" onClick={() => is(istek(`/kurum-talebi/${x.kimlik}/yonlendir`, { rol: g[`r${x.kimlik}`], not: g[x.kimlik] }), 'Talep yönlendirildi.')}>Yönlendir</button></>}
        {v.mpmTurleri?.includes(x.kurum_turu) ? (v.karar && <>{/* YG-1701 (A53-S1) */}
          <label htmlFor={`kk-${x.kimlik}`}>Karar</label><select id={`kk-${x.kimlik}`} value={g[`k${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`k${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option><option>Hesap Açılsın</option><option>Hesap Açılmasın</option></select>
          {g[`k${x.kimlik}`] === 'Hesap Açılsın' && x.kurum_turu === 'Sigorta Şirketi' && <><label htmlFor={`kt-${x.kimlik}`}>Sigorta Şirketi</label><select id={`kt-${x.kimlik}`} value={g[`t${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`t${x.kimlik}`]: e.target.value })}><option value="">Seçiniz</option>{v.sigortaSirketleri?.map((s) => <option key={s.tsb_kodu} value={s.tsb_kodu}>{s.tam_unvan}</option>)}</select><label htmlFor={`kd-${x.kimlik}`}>Yetkilendirme Yazısı (Tarih ve Sayı)</label><input id={`kd-${x.kimlik}`} value={g[`d${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`d${x.kimlik}`]: e.target.value })} /></>}
          {g[`k${x.kimlik}`] === 'Hesap Açılsın' && x.kurum_turu === 'Kurumsal Müşteri' && <><label htmlFor={`kf-${x.kimlik}`}>Kurumsal Müşteri</label><TarafSecici id={`kf-${x.kimlik}`} deger={g[`f${x.kimlik}`] ?? ''} sec={(d) => setG({ ...g, [`f${x.kimlik}`]: d })} yol="/kurum-talebi/taraf/ara" bos={{ m: 'Kurumu tanımlanmamış kurumsal müşteri kaydı bulunmamaktadır.', adim: 'Müşteri kaydının türü Kurumsal Müşteri olmalıdır; kurum daha önce tanımlandıysa yeni kullanıcıyı kurum yetkilisi ekler.' }} /><label htmlFor={`ks-${x.kimlik}`}>Onay Sınırı (EUR)</label><input id={`ks-${x.kimlik}`} inputMode="decimal" value={g[`s${x.kimlik}`] ?? ''} onChange={(e) => setG({ ...g, [`s${x.kimlik}`]: e.target.value })} /></>}
          <button className="btn2 kucuk birincil" disabled={!g[`k${x.kimlik}`] || !g[x.kimlik]?.trim()} onClick={() => is(istek(`/kurum-talebi/${x.kimlik}/karar`, { karar: g[`k${x.kimlik}`], gorusme: g[x.kimlik], tsbKodu: g[`t${x.kimlik}`], dayanak: g[`d${x.kimlik}`], tarafNo: g[`f${x.kimlik}`], ek2Siniri: g[`s${x.kimlik}`] ? Number(g[`s${x.kimlik}`]!.replace(/\./g, '').replace(',', '.')) : undefined }), g[`k${x.kimlik}`] === 'Hesap Açılsın' ? 'Karar kaydedildi; davet kurum yetkilisine gönderildi.' : 'Karar kaydedildi.')}>Kararı Kaydet</button></>)
          : <><button className="btn2 kucuk evet" onClick={() => is(istek(`/kurum-talebi/${x.kimlik}/sonuc`, { durum: 'Davet Edildi', not: g[x.kimlik] }), 'Kaydedildi.')}>Davet Edildi</button><button className="btn2 kucuk" onClick={() => is(istek(`/kurum-talebi/${x.kimlik}/sonuc`, { durum: 'Kapatıldı', not: g[x.kimlik] }), 'Kaydedildi.')}>Kapat</button></>}</div>}</td></tr>)}</tbody></STablo></div>}</details>;
}

type GT = { kimlik: string; talep_no: string; kanal: string; konu: string; ad_soyad: string; e_posta: string | null; telefon: string | null; mesaj: string; dosya_no: string | null; durum: string; yonlenen_rol: string | null };
/** YG-1554: Gelen Talepler; konuya göre yönlendirilir, "Diğer" Strateji ve Paydaş İlişkileri Direktörlüğünce birime yönlendirilir. */
export function GelenTalepler() {
  const [v, setV] = useState<{ roller: string[]; yonlendirir?: boolean; hasarKonulari?: string[]; talepler: GT[] } | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/gelen-talepler').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <details className="ozet"><summary><span className="oz-bas">Gelen Talepler</span><span className="oz-ek">{v.talepler.filter((x) => x.durum === 'Yönlendirme bekliyor').length} yönlendirme bekliyor</span></summary><Talimat b="Gelen Talepler" />{m && <div className="not" role="status">{m}</div>}
    {v.talepler.length === 0 && <div className="not">Gelen talep bulunmamaktadır.<div className="ilk-adim">İlk adım: Kurumsal müşteri talep gönderdiğinde burada görünür.</div></div>}
    {v.talepler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Talep No</th><th className="sut-dar">Kanal</th><th>Konu</th><th className="sut-dar">Durum</th><th>Yönlenen Rol</th><th>Gönderen</th><th className="sut-dar">Dosya</th><th>Mesaj</th><th>İşlem</th></tr></thead>
    <tbody>{v.talepler.map((x) => <tr key={x.kimlik}><td data-ad="Talep No"><b>{x.talep_no}</b></td><td data-ad="Kanal" className="sut-dar">{x.kanal}</td><td data-ad="Konu">{x.konu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Yönlenen Rol">{x.yonlenen_rol || '—'}</td><td data-ad="Gönderen">{x.ad_soyad}<br /><small>{x.e_posta ?? ''}{x.telefon ? ` · ${x.telefon}` : ''}</small></td><td data-ad="Dosya" className="sut-dar">{x.dosya_no || '—'}</td><td data-ad="Mesaj"><small>{x.mesaj}</small></td><td data-ad="İşlem">
      {!v.yonlendirir && v.hasarKonulari?.includes(x.konu) && x.yonlenen_rol !== 'Operasyon Müdürü' && <div className="tam"><button className="btn2 kucuk birincil" onClick={() => void istek(`/gelen-talep/${x.kimlik}/operasyona-aktar`, {}).then(() => { setM('Talep Operasyon Müdürüne aktarıldı.'); return yk(); }).catch((e) => setM(e.message))}>Operasyona Aktar</button></div>}
      {v.yonlendirir && <div className="tam"><label htmlFor={`gt-${x.kimlik}`}>Yönlendirilecek Birim</label><select required id={`gt-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })}><option value="">Seçiniz</option>{v.roller.map((r) => <option key={r}>{r}</option>)}</select>
        <button className="btn2 kucuk" disabled={!g[x.kimlik]} onClick={() => void istek(`/gelen-talep/${x.kimlik}/yonlendir`, { rol: g[x.kimlik] }).then(() => { setM('Talep yönlendirildi.'); return yk(); }).catch((e) => setM(e.message))}>{g[x.kimlik] ? `${g[x.kimlik]}na Gönder` : 'Gönder'}</button></div>}</td></tr>)}</tbody></STablo></div>}</details>;
}

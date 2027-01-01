import { OnayaGonder } from './Dugme';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { useEffect, useState, type ReactNode } from 'react';
import { istek } from './api';
import { RolSecici } from './KayitSecici';
import { YardimIcerigi } from './Yardim';
import { Bolum } from './BolumAciklama';

type D = { kimlik: string; ad: string; tur: string; icerik: string; surum: number; degisiklik_notu: string | null; beyan: boolean };
type V = { ik: boolean; dersler: D[]; izleme: { kimlik: string; ad: string; surum: number; beyan: number; hedef: number }[]; roller?: string[] };

/** YG-937, YG-938, YG-943: ders listesi, okudum ve katılım beyanı; imza alınmaz. */
/** CEO 15.12.2026: periyot rozetleri sıklığa göre renkli (günlük en sıcak, yıllık en soğuk). */
const PERIYOT_SINIF: Record<string, string> = { Günlük: 'gun', Haftalık: 'hafta', Aylık: 'ay', '3 Aylık': 'ceyrek', '6 Aylık': 'yari', Yıllık: 'yil', Sezonluk: 'sezon', 'Olaya Bağlı': 'olay' };

export function Akademi() {
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ ad: '', tur: 'Zorunlu', icerik: '', roller: [] as string[] }); const [rvTur, setRvTur] = useState<'İçerik Değişikliği' | 'Editoryal Düzeltme'>('İçerik Değişikliği'); const [rv, setRv] = useState({ ders: '', icerik: '', degisiklik: '' }); const [m, setM] = useState('');
  const yk = () => istek<V>('/akademi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  return <>{/* CEO 15.12.2026: boş "Akademi" başlığı kaldırıldı; sayfa başlığı yeterli */}{m && <div className="not" role="status">{m}</div>}
    <YardimIcerigi yalnizVideo videoBasligi="Rol Videoları" />{/* YG-1502: rol videoları Akademide de */}
    {v.dersler.length === 0 && <Bos m="Rolünüze tanımlı ders bulunmamaktadır." adim="İnsan Kaynakları rolünüze ders tanımladığında burada görünür; dersi okuyup katılım beyanı verirsiniz." />}
    {/* CEO 15.12.2026: Zorunlu Eğitimler (zorunlu, oryantasyon, rol müfredatı) ve işle ilgili geliştirici Seçimli Eğitimler ayrı tablolarda */}
    {([['Zorunlu Eğitimler', v.dersler.filter((d) => d.tur !== 'Seçimli')], ['Seçimli Eğitimler', v.dersler.filter((d) => d.tur === 'Seçimli')]] as const).map(([baslik, l]) => l.length > 0 && <div key={baslik} className="ders-grup"><Bolum b={baslik} />
      <div className="ders-tablo-baslik" aria-hidden="true"><span>Rol</span><span>Eğitim</span><span>Tür</span></div>
      {l.map((d) => <details key={d.kimlik} id={`ders-${d.kimlik}`}><summary>{/* CEO 15.12.2026: rol, ders adı ve tür farklı renkte; tamamlanma rozeti */}{(() => { const [rol, ...ders] = d.ad.split(' · '); return <span className="ders-baslik">{ders.length ? <><b className="db-rol">{rol}</b><span className="db-ad">{ders.join(' · ')}</span></> : <><b className="db-rol">{d.tur === 'Seçimli' ? 'Tüm Roller' : 'Tüm Personel'}</b><span className="db-ad">{rol}</span></>}{/* CEO 15.12.2026: tür yalnız Zorunlu veya Seçimli */}{d.tur === 'Seçimli' ? <em className="rozet lac">Seçimli</em> : <em className="rozet sari">Zorunlu</em>}{d.beyan && <em className="rozet yesil">Tamamlandı</em>}</span>; })()}</summary>{d.degisiklik_notu && <p><b>Güncelleme Notu:</b> {d.degisiklik_notu}</p>}<DersIcerigi metin={d.icerik} />{!d.beyan && <button className="btn2 kucuk evet" onClick={() => is(istek(`/akademi/ders/${d.kimlik}/beyan`, {}), 'Beyanınız kaydedildi.')}>Okudum, Katıldım</button>}</details>)}</div>)}
    {v.ik && <><div className="ozet">{v.izleme.map((x) => <div key={x.kimlik}>{x.ad} · Sürüm {x.surum} · {x.beyan} / {x.hedef}</div>)}</div>
      <div className="yan"><label htmlFor="ak-a">Ders Adı</label><input required id="ak-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
      <label htmlFor="ak-t">Tür</label><select id="ak-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option>Zorunlu</option><option>Oryantasyon</option><option>Rol Müfredatı</option><option>Saha Oryantasyonu</option><option>Seçimli</option></select>
      </div>
      <label htmlFor="ak-r">Roller (Seçilmezse Tüm Personel)</label><RolSecici id="ak-r" degerler={f.roller} sec={(l) => setF({ ...f, roller: l })} roller={v.roller ?? null} />
      <label htmlFor="ak-i">İçerik</label><textarea required id="ak-i" rows={4} value={f.icerik} onChange={(e) => setF({ ...f, icerik: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={!f.ad.trim() || !f.icerik.trim()} onClick={() => is(istek('/akademi/ders', { ad: f.ad, tur: f.tur, icerik: f.icerik, roller: f.roller }).then(() => setF({ ad: '', tur: 'Zorunlu', icerik: '', roller: [] })), 'Ders eklendi.')}>Ders Ekle</button>
      <label htmlFor="ak-rv">Revize Edilecek Ders</label><select required id="ak-rv" value={rv.ders} onChange={(e) => setRv({ ...rv, ders: e.target.value })}><option value="">Seçiniz</option>{v.izleme.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select>
      <label htmlFor="ak-ri">Yeni İçerik</label><textarea required id="ak-ri" rows={3} value={rv.icerik} onChange={(e) => setRv({ ...rv, icerik: e.target.value })} />
      {/* DRS-1 A (karar 115): editoryal düzeltme sürüm yükseltmez ve yeniden beyan istemez; içerik değişikliği yeni sürümdür */}
      <fieldset className="secenekler"><legend>Değişiklik Türü</legend>{(['İçerik Değişikliği', 'Editoryal Düzeltme'] as const).map((t) => <label key={t}><input type="radio" name="ak-rt" checked={rvTur === t} onChange={() => setRvTur(t)} /> {t}{t === 'Editoryal Düzeltme' ? ' (ekran adı, yazım; yeniden beyan istenmez)' : ' (yeni sürüm; personel yeniden okuyup beyan verir)'}</label>)}</fieldset>
      {rvTur === 'İçerik Değişikliği' && <><label htmlFor="ak-rd">Güncelleme Notu</label><input required id="ak-rd" value={rv.degisiklik} onChange={(e) => setRv({ ...rv, degisiklik: e.target.value })} /></>}
      <button className="btn2 kucuk evet" disabled={!rv.ders || !rv.icerik.trim() || (rvTur === 'İçerik Değişikliği' && !rv.degisiklik.trim())} onClick={() => is(istek(`/akademi/ders/${rv.ders}/revize`, { icerik: rv.icerik, degisiklik: rv.degisiklik, tur: rvTur }).then(() => setRv({ ders: '', icerik: '', degisiklik: '' })), rvTur === 'Editoryal Düzeltme' ? 'Düzeltme kaydedildi; sürüm değişmedi.' : 'Revizyon yayımlandı.')}>{rvTur === 'Editoryal Düzeltme' ? 'Düzeltmeyi Kaydet' : 'Revizyonu Yayımla'}</button></>}</>;
}

/** YG-936: personelin rolüne düşen periyodik iş takvimi; tarihli işler tarih sırasıyla, olaya bağlı işler ayrıca. */
/** YG-936: sertifika kayıtları (Akademi dersleri, simülasyon başarıları, dış sertifikalar); İK dış sertifika girer. */
export function Sertifikalarim() {
  const [l, setL] = useState<{ veren: string; tur: string; ad: string; tarih: string; gecerlilik_bitis: string | null }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/akademi/sertifikalar').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  const t = (x: string) => x.split('-').reverse().join('.');
  return <>{/* CEO 15.12.2026: sertifikalar fark edilir başlık altında */}<Bolum b="Sertifikalarım" ad={`Sertifikalarım (${l.length})`} />{l.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Sertifika</th><th className="sut-dar">Tür</th><th>Veren</th><th className="sut-dar">Tarih</th><th className="sut-dar">Geçerlilik</th></tr></thead>
    <tbody>{l.map((x, n) => <tr key={n}><td data-ad="Sertifika"><b>{x.ad}</b></td><td data-ad="Tür" className="sut-dar"><em className="rozet lac">{x.tur}</em></td><td data-ad="Veren">{x.veren}</td><td data-ad="Tarih" className="sut-dar">{t(x.tarih)}</td><td data-ad="Geçerlilik" className="sut-dar">{x.gecerlilik_bitis ? t(x.gecerlilik_bitis) : '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Kayıt bulunmamaktadır." adim="Aldığınız eğitimin sertifikasını İnsan Kaynaklarına iletiniz; kaydedildiğinde burada görünür ve geçerlilik süresi yaklaşınca hatırlatılır." />}</>;
}

export function PeriyodikTakvimim() {
  const [l, setL] = useState<{ kimlik: string; ad: string; sahip_rol: string; periyot_turu: string; sonraki_tarih: string | null; aktif: boolean; sahibim: boolean }[] | null>(null);
  useEffect(() => { void istek<{ isler: NonNullable<typeof l> }>('/periyodik-isler').then((r) => setL(r.isler.filter((x) => x.sahibim && x.aktif))).catch(() => setL(null)); }, []);
  if (!l) return null;
  const tarihli = l.filter((x) => x.sonraki_tarih).sort((a, c) => a.sonraki_tarih!.localeCompare(c.sonraki_tarih!)); const olay = l.filter((x) => !x.sonraki_tarih);
  // CEO 11.12.2026: sıralanabilir tablo; tarih rozeti yakınlığa göre renkli (geçti kırmızı, 7 gün içinde sarı); olaya bağlı işler ayrı.
  const bugun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); const hafta = new Date(Date.now() + 7 * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  return <><Bolum b="Periyodik İş Takvimim" />
    {l.length === 0 ? <Bos m="Rolünüze tanımlı periyodik iş bulunmamaktadır." adim="Rolünüze periyodik iş tanımlandığında burada tarihleriyle görünür." /> : <>
      {tarihli.length > 0 && <div className="tablo"><STablo><thead><tr><th className="sut-dar">Tarih</th><th>İş</th><th className="sut-dar">Periyot</th><th>Sahibi</th></tr></thead>
        <tbody>{tarihli.map((x) => { const t = x.sonraki_tarih!; const gecti = t < bugun; return <tr key={x.kimlik} className={gecti ? 'gecikti' : undefined}>
          <td className="sut-dar"><span className={`rozet ${gecti ? 'kirmizi' : t <= hafta ? 'sari' : 'lac'}`}>{t.split('-').reverse().join('.')}</span>{gecti && <span className="rozet kirmizi">Tarihi Geçti</span>}</td>
          <td><b className="pt-ad">{x.ad}</b></td><td className="sut-dar"><span className={`rozet periyot p-${PERIYOT_SINIF[x.periyot_turu] ?? 'diger'}`}>{x.periyot_turu}</span></td><td>{x.sahip_rol}</td></tr>; })}</tbody></STablo></div>}
      {olay.length > 0 && <><div className="alt-baslik">Olaya Bağlı İşler</div><div className="pi-bilgi olay-liste">{olay.map((x) => <span key={x.kimlik}><b className="pt-ad">{x.ad}</b> <i>{x.sahip_rol}</i></span>)}</div></>}
    </>}</>;
}

type B = { personel: string; bitis: string; ad: string; sonraki: string | null };
/** YG-970: deneme süresi değerlendirmesini ilk amir hazırlar. */
export function DenemeDegerlendirme() {
  const [l, setL] = useState<B[]>([]); const [f, setF] = useState<Record<string, { oneri: string; notlar: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<B[]>('/deneme/bekleyen').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  if (!l.length) return null;
  return <><Bolum b="Deneme Süresi Değerlendirmeleri" />{m && <div className="not" role="status">{m}</div>}
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Personel</th><th className="sut-dar">Bitiş</th><th>Değerlendirme</th></tr></thead>
    <tbody>{l.map((x) => { const a = f[x.personel] ?? { oneri: 'Devam', notlar: '' }; return <tr key={x.personel}><td data-ad="Personel"><b>{x.ad}</b></td><td data-ad="Bitiş" className="sut-dar">{x.bitis.split('-').reverse().join('.')}</td><td data-ad="Değerlendirme"><div className="tam"><label htmlFor={`dn-o-${x.personel}`}>Öneri</label><select id={`dn-o-${x.personel}`} value={a.oneri} onChange={(e) => setF({ ...f, [x.personel]: { ...a, oneri: e.target.value } })}><option>Devam</option><option>Sonlandırma</option></select><label htmlFor={`dn-n-${x.personel}`}>Değerlendirme Notu</label><input required id={`dn-n-${x.personel}`} value={a.notlar} onChange={(e) => setF({ ...f, [x.personel]: { ...a, notlar: e.target.value } })} />{x.sonraki ? <OnayaGonder rol={x.sonraki} className="btn2 kucuk" disabled={!a.notlar.trim()} onClick={() => void istek(`/deneme/${x.personel}/hazirla`, a).then(() => { setM('Değerlendirme silsileye gönderildi.'); return yk(); }).catch((e) => setM(e.message))} />
      : <button className="btn2 kucuk evet" disabled={!a.notlar.trim()} onClick={() => void istek(`/deneme/${x.personel}/hazirla`, a).then(() => { setM('Değerlendirme sonuçlandı.'); return yk(); }).catch((e) => setM(e.message))}>Onayla</button>}</div></td></tr>; })}</tbody></STablo></div></>;
}

/** EGT-1: ders metni "## Başlık", "- madde" ve boş satırla ayrılmış paragraflardan oluşur. */
function DersIcerigi({ metin }: { metin: string }) {
  const parca: ReactNode[] = []; let madde: string[] = [];
  const kapat = () => { if (madde.length) { parca.push(<ul key={parca.length}>{madde.map((x, j) => <li key={j}>{x}</li>)}</ul>); madde = []; } };
  for (const x of metin.split('\n').map((z) => z.trim()).filter(Boolean)) {
    if (x.startsWith('- ')) { madde.push(x.slice(2)); continue; }
    kapat();
    parca.push(x.startsWith('## ') ? <h4 key={parca.length}>{x.slice(3)}</h4> : <p key={parca.length}>{x}</p>);
  }
  kapat();
  return <div className="ders-icerik">{parca}</div>;
}

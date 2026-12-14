import { OnayaGonder } from './Dugme';
import { KontrolListesi } from './KontrolListesi';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type E = { kimlik: string; ad: string; gonderen_sistem: string; alan_sistem: string; bilgi_sinifi: string; siklik: string; durum: string };
const ALAN: [string, string][] = [['ad', 'Bağlantı Adı'], ['gonderen', 'Gönderen Sistem'], ['alan', 'Alan Sistem'], ['kayitSahibi', 'Kayıt Sahibi'], ['tetikleyici', 'Tetikleyici'], ['siklik', 'Sıklık'], ['hataSorumlusu', 'Hata Sorumlusu'], ['hizmetBeklentisi', 'Hizmet Beklentisi'], ['amac', 'Veri Paylaşım Amacı']];
const ASKI: [string, string][] = [['aciklama', 'Açıklama'], ['etkilenen', 'Etkilenen İşler'], ['geciciYontem', 'Geçici Yöntem'], ['kullaniciBildirimi', 'Kullanıcı Bildirimi'], ['olcut', 'Yeniden Açma Ölçütü']];
/** YG-1296, YG-1306: entegrasyon tanımı, üretime açma onayı, askıya alma ve yeniden açma. */
export function Entegrasyonlar() {
  const [v, setV] = useState<{ hazirlar: boolean; siniflar: string[]; kayitlar: E[] } | null>(null); const [f, setF] = useState<Record<string, string>>({ bilgiSinifi: 'Kurumsal' }); const [a, setA] = useState<Record<string, string>>({ neden: 'Güvenlik Olayı' }); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/entegrasyon').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, t: string) => void p.then(() => { setM(t); return yk(); }).catch((e) => setM(e.message));
  // CEO 14.12.2026: tablo; her durumda sıradaki adım ve işlem düğmesi.
  const SIRADAKI: Record<string, string> = {
    Taslak: 'Sağlayıcı hesabı açılıp bağlantı bilgisi ortam dosyasına girilince üretime açma onayına gönderiniz (Sağlayıcı Bağlantıları bölümüne bakınız).',
    Onayda: 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü ile Hukuk ve Uyum Direktörünün onayı bekleniyor.',
    Üretimde: 'Bağlantı çalışıyor. Güvenlik olayı veya ciddi veri uyuşmazlığında askıya alınız.',
    İncelemede: 'Bağlantı incelemede; sonuç bekleniyor.',
    Askıda: 'Yeniden açma ölçütü karşılanınca gerekçesiyle yeniden açınız.',
    Kapalı: 'Bağlantı kullanım dışı.',
  };
  const RENK: Record<string, string> = { Taslak: 'gri', Onayda: 'mavi', Üretimde: 'yesil', İncelemede: 'sari', Askıda: 'kirmizi', Kapalı: 'gri' };
  const SINIF_RENK: Record<string, string> = { 'Kamuya Açık': 'yesil', Kurumsal: 'mavi', Gizli: 'sari', Kritik: 'kirmizi' };
  const acik = a.acik ?? '';
  return <details><summary><span className="oz-bas">Entegrasyonlar</span><span className="oz-ek">{v.kayitlar.length} bağlantı · {v.kayitlar.filter((x) => x.durum === 'Üretimde').length} üretimde</span></summary><Talimat b="Entegrasyonlar" />{m && <div className="not" role="status">{m}</div>}
    <div className="not">Her bağlantı onaylı ve askıda değilse çalışır. Sıradaki adım sütunu ne yapılacağını gösterir.</div>
    <div className="tablo"><STablo className="kartli"><thead><tr><th>Bağlantı</th><th>Yön</th><th className="sut-dar">Bilgi Sınıfı</th><th className="sut-dar">Sıklık</th><th className="sut-dar">Durum</th><th>Sıradaki Adım</th><th className="sut-dar" /></tr></thead>
      <tbody>{v.kayitlar.map((x) => <tr key={x.kimlik}>
        <td data-ad="Bağlantı"><b>{x.ad}</b></td>
        <td data-ad="Yön">{x.gonderen_sistem} → {x.alan_sistem}</td>
        <td data-ad="Bilgi Sınıfı" className="sut-dar"><em className={`rozet ${SINIF_RENK[x.bilgi_sinifi] ?? 'gri'}`}>{x.bilgi_sinifi}</em></td>
        <td data-ad="Sıklık" className="sut-dar">{x.siklik}</td>
        <td data-ad="Durum" className="sut-dar"><em className={`rozet ${RENK[x.durum] ?? 'gri'}`}>{x.durum}</em></td>
        <td data-ad="Sıradaki Adım">{SIRADAKI[x.durum] ?? '—'}</td>
        <td className="sut-dar">{v.hazirlar && x.durum === 'Taslak' && <button className="btn2 kucuk evet" onClick={() => is(istek(`/entegrasyon/${x.kimlik}/onaya-gonder`, {}), 'Bağlantı üretime açma onayına gönderildi.')}>Onaya Gönder</button>}
          {v.hazirlar && x.durum === 'Üretimde' && <button className="btn2 kucuk ertele" onClick={() => setA({ ...a, acik: acik === x.kimlik ? '' : x.kimlik })}>Askıya Al</button>}
          {x.durum === 'Askıda' && <button className="btn2 kucuk evet" onClick={() => setA({ ...a, acik: acik === x.kimlik ? '' : x.kimlik })}>Yeniden Aç</button>}</td>
      </tr>)}</tbody></STablo></div>
    {v.kayitlar.filter((x) => x.kimlik === acik && x.durum === 'Üretimde').map((x) => <div key={x.kimlik} className="ozet kart-sol"><b>{x.ad} · Askıya Alma</b>
      <div className="yan"><label htmlFor={`ea-n-${x.kimlik}`}>Askı Nedeni</label><select id={`ea-n-${x.kimlik}`} value={a.neden} onChange={(e) => setA({ ...a, neden: e.target.value })}><option>Güvenlik Olayı</option><option>Ciddi Veri Uyuşmazlığı</option></select></div>
      {ASKI.map(([k, et]) => <span key={k}><label htmlFor={`ea-${k}-${x.kimlik}`}>{et}</label><input id={`ea-${k}-${x.kimlik}`} value={a[k] ?? ''} onChange={(e) => setA({ ...a, [k]: e.target.value })} /></span>)}
      <button className="btn2 kucuk ertele" onClick={() => is(istek(`/entegrasyon/${x.kimlik}/askiya-al`, a), 'Bağlantı askıya alındı.')}>Askıya Al</button></div>)}
    {v.kayitlar.filter((x) => x.kimlik === acik && x.durum === 'Askıda').map((x) => <div key={x.kimlik} className="ozet kart-sol"><b>{x.ad} · Yeniden Açma</b>
      <label htmlFor={`eo-${x.kimlik}`}>Ölçüt Karşılandı Gerekçesi</label><input id={`eo-${x.kimlik}`} value={a[`o${x.kimlik}`] ?? ''} onChange={(e) => setA({ ...a, [`o${x.kimlik}`]: e.target.value })} />
      <button className="btn2 kucuk evet" onClick={() => is(istek(`/entegrasyon/${x.kimlik}/yeniden-ac`, { olcutKarsilandi: true, gerekce: a[`o${x.kimlik}`] }), 'Bağlantı yeniden açıldı.')}>Yeniden Aç</button></div>)}
    {v.hazirlar && <details><summary>Yeni Bağlantı Tanımı</summary><Talimat b="Yeni Bağlantı Tanımı" />
      <div className="yan">{ALAN.slice(0, 3).map(([k, et]) => <span key={k}><label htmlFor={`en-${k}`}>{et}</label><input id={`en-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></span>)}</div>
      <div className="yan">{ALAN.slice(3, 6).map(([k, et]) => <span key={k}><label htmlFor={`en-${k}`}>{et}</label><input id={`en-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></span>)}</div>
      <div className="yan">{ALAN.slice(6, 8).map(([k, et]) => <span key={k}><label htmlFor={`en-${k}`}>{et}</label><input id={`en-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></span>)}
        <label htmlFor="en-bs">Bilgi Sınıfı</label><select id="en-bs" value={f.bilgiSinifi} onChange={(e) => setF({ ...f, bilgiSinifi: e.target.value })}>{v.siniflar.map((x) => <option key={x}>{x}</option>)}</select></div>
      {ALAN.slice(8).map(([k, et]) => <span key={k}><label htmlFor={`en-${k}`}>{et}</label><textarea className="metin-alani" id={`en-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></span>)}
      <OnayaGonder rol="Bilgi Teknolojileri ve Firma Yönetimi Direktörü" className="btn2 kucuk" onClick={() => is(istek('/entegrasyon', f), 'Tanım onaya gönderildi.')}>Onaya Gönder</OnayaGonder></details>}
  </details>;
}

/** YG-1309: karantinadaki entegrasyon kayıtları; yetkili karar ve gerekçeyle elle uzlaştırır (en yeni zaman damgası kendiliğinden doğru sayılmaz). */
export function EntegrasyonKarantina() {
  const [l, setL] = useState<{ kimlik: string; ad: string; dis_kimlik: string | null; beklenen_sonuc: string | null; hata: string | null; olusturma_zamani: string }[] | null>(null); const [g, setG] = useState<Record<string, { karar: string; gerekce: string }>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/entegrasyon/karantina').then(setL).catch(() => setL(null));
  useEffect(() => { void yk(); }, []);
  if (!l) return null;
  const al = (id: string) => g[id] ?? { karar: '', gerekce: '' };
  return <details><summary><span className="oz-bas">Entegrasyon Karantinası</span><span className="oz-ek">{l.length}</span></summary><Talimat b="Entegrasyon Karantinası" />{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 && <div className="not">Karantinada kayıt bulunmamaktadır.<div className="ilk-adim">İlk adım: Hatalı entegrasyon kaydı karantinaya alındığında burada uzlaştırılır.</div></div>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad</th><th className="sut-dar">Dış Kimlik</th><th>Hata</th><th>Beklenen</th><th>Uzlaştırma</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Ad"><b>{x.ad}</b></td><td data-ad="Dış Kimlik" className="sut-dar">{x.dis_kimlik || '—'}</td><td data-ad="Hata">{x.hata ? <em className="rozet kirmizi">{x.hata}</em> : '—'}</td><td data-ad="Beklenen">{x.beklenen_sonuc || '—'}</td><td data-ad="Uzlaştırma">
      <div className="tam"><label htmlFor={`ek-k-${x.kimlik}`}>Karar</label><select id={`ek-k-${x.kimlik}`} value={al(x.kimlik).karar} onChange={(e) => setG({ ...g, [x.kimlik]: { ...al(x.kimlik), karar: e.target.value } })}><option value="">Seçiniz</option>{['Sistem Kaydı Doğru', 'Karşı Kayıt Doğru', 'Elle Düzeltildi', 'Geçersiz'].map((k) => <option key={k}>{k}</option>)}</select>
        <label htmlFor={`ek-g-${x.kimlik}`}>Gerekçe</label><input id={`ek-g-${x.kimlik}`} value={al(x.kimlik).gerekce} onChange={(e) => setG({ ...g, [x.kimlik]: { ...al(x.kimlik), gerekce: e.target.value } })} />
        <button className="btn2 kucuk" disabled={!al(x.kimlik).karar || !al(x.kimlik).gerekce.trim()} onClick={() => void istek(`/entegrasyon/kayit/${x.kimlik}/uzlastir`, al(x.kimlik)).then(() => { setM('Kayıt uzlaştırıldı.'); return yk(); }).catch((e) => setM(e.message))}>Uzlaştırmayı Kaydet</button></div></td></tr>)}</tbody></STablo></div>}</details>;
}

type Denetim = { alanAdi: string; gonderen: string; gondericiAdi: string; spf: { var: boolean; kayit: string | null; saglayici: boolean | null }; dkim: { secici: string | null; var: boolean }; dmarc: { var: boolean; politika: string | null }; tamam: boolean };
/** Sağlayıcı bağlantıları (kod hazır; hesap bilgisi ortam dosyasına girilince çalışır) ve gönderim alan adı SPF/DKIM/DMARC denetimi (YG-1327). */
export function SaglayiciBaglantilari() {
  const [v, setV] = useState<{ saglayicilar: { ad: string; gerekce: string; anahtarlar: string[]; tanimli: boolean }[]; epostaAlanAdi: Denetim | null } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/entegrasyon/saglayicilar').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const d = v.epostaAlanAdi; const isaret = (x: boolean) => (x ? '✓' : '✗');
  return <details><summary><span className="oz-bas">Sağlayıcı Bağlantıları</span><span className="oz-ek">Tanımsız {v.saglayicilar.filter((x) => !x.tanimli).length}</span></summary><Talimat b="Sağlayıcı Bağlantıları" />
    <KontrolListesi etiket="Sağlayıcı Bağlantıları" olumsuz="uyari" kontroller={v.saglayicilar.map((x) => ({ ad: x.ad, sonuc: x.tanimli, aciklama: x.tanimli ? x.gerekce : `${x.gerekce} · Ortam dosyasına girilecek: ${x.anahtarlar.join(', ')}` }))} />
    <Bolum b="Gönderim Alan Adı" />
    {!d ? <div className="not">Alan adı tanımlı değil.<div className="ilk-adim">İlk adım: Kurumsal e-posta sağlayıcı hesabı açılınca EPOSTA_ALAN_ADI ve DKIM seçicisini ortam dosyasına giriniz.</div></div> : <div className={d.tamam ? 'not' : 'uyari'}>
      {d.gondericiAdi} &lt;{d.gonderen}&gt;<br />{isaret(d.spf.var)} SPF{d.spf.saglayici === false ? ' (sağlayıcı içermiyor)' : ''} · {isaret(d.dkim.var)} DKIM{d.dkim.secici ? ` (${d.dkim.secici})` : ' (seçici tanımsız)'} · {isaret(Boolean(d.dmarc.politika && d.dmarc.politika !== 'none'))} DMARC{d.dmarc.politika ? ` (p=${d.dmarc.politika})` : ''}</div>}
  </details>;
}

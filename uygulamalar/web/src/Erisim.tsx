import { useEffect, useState, type FormEvent } from 'react';
import { noBolme } from './DosyaNo';
import { Aciklama, ay } from './Aciklama';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { istek } from './api';
import { Bolum } from './BolumAciklama';

interface Secenekler { kullanicilar: { kimlik: string; ad_soyad: string }[]; roller: { kimlik: string; rol_adi: string; rol_sahibi_birim: string; ayricalikli_rol: boolean; veri_sahibi: boolean; onay_makami?: string | null }[] }
interface Talep { kimlik: string; talep_asamasi: string; sure_sonu: string; kullanici: string; rol: string }
interface Daraltma { kimlik: string; donem: string; kullanici: string; rol: string; gerekce: string | null; karar_veren: string | null; karar_zamani: string | null }
interface Uygulanacak { kimlik: string; sure_sonu: string; kapsam: string; is_gerekcesi: string; kullanici: string; rol: string; onaylayan: string; kendi: boolean; cakisma: string | null; asama?: string; ikinci_onaylayan?: string | null; ikinciOnayGerekir?: boolean; ikinciOnayMakami?: string | null; ikinciOnayIsOnayindan?: boolean }

const gun = (s: string) => s.split('-').reverse().join('.');
const ASAMA: Record<string, string> = { 'İş Onayı': 'Birim Onayında', 'Teknik Atama': 'Bilgi İşlem Uzmanında', Bildirim: 'Tamamlandı', Reddedildi: 'Reddedildi', 'İade Edildi': 'İade Edildi' };

/** YG-1040: erişim yalnız tekil kayıtla açılır; rol açılır listeden seçilir (YG-1008). */
export function ErisimTalebi() {
  const [s, setS] = useState<Secenekler | null>(null);
  const [l, setL] = useState<Talep[]>([]);
  const [f, setF] = useState({ kullanici: '', rol: '', gerekce: '', kapsam: '', sureSonu: '', veriSahibi: '' }); const [kisisel, setKisisel] = useState(false);
  const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const yukle = () => istek<Talep[]>('/erisim/taleplerim').then(setL);
  useEffect(() => { istek<Secenekler>('/erisim/secenekler').then(setS).catch((e) => setHata(e.message)); void yukle(); }, []);
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); setHata(''); setNot('');
    try {
      const r = await istek<{ kimlik: string }>('/erisim/talep', { ...f, kisiselVeri: kisisel, veriSahibi: kisisel ? f.veriSahibi : undefined });
      setNot(`${r.kimlik} numaralı talebiniz birim onayına gönderilmiştir.`);
      setF({ kullanici: '', rol: '', gerekce: '', kapsam: '', sureSonu: '', veriSahibi: '' }); setKisisel(false); void yukle();
    } catch (x) { setHata((x as Error).message); }
  };
  const d = (a: keyof typeof f, v: string) => setF({ ...f, [a]: v });
  return (
    <>
      <h1>Erişim Talebi</h1>
      {!s && hata && <div className="hata" role="alert">{hata}</div>}
      {s && (
        <form className="ozet" onSubmit={(e) => void gonder(e)}>
          <label htmlFor="et-k">Erişim Verilecek Kullanıcı</label>
          <select required id="et-k" value={f.kullanici} onChange={(e) => d('kullanici', e.target.value)}><option value="">Seçiniz</option>{s.kullanicilar.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad_soyad}</option>)}</select>
          <label htmlFor="et-r">Talep Edilen Rol</label>
          <select required id="et-r" value={f.rol} onChange={(e) => d('rol', e.target.value)}><option value="">Seçiniz</option>{s.roller.map((r) => <option key={r.kimlik} value={r.kimlik}>{r.rol_adi}</option>)}</select>
          <label htmlFor="et-g">Görev ve İş Gerekçesi</label>
          <textarea required id="et-g" rows={2} value={f.gerekce} onChange={(e) => d('gerekce', e.target.value)} />
          <label htmlFor="et-c">Kapsam</label>
          <textarea required id="et-c" rows={2} value={f.kapsam} onChange={(e) => d('kapsam', e.target.value)} />
          <label htmlFor="et-s">Talep Edilen Süre Sonu</label>
          <input required id="et-s" type="date" value={f.sureSonu} onChange={(e) => d('sureSonu', e.target.value)} />
          {s.roller.find((r) => r.kimlik === f.rol)?.ayricalikli_rol && <Aciklama>Ayrıcalıklı (yönetim) rolü: yalnız kişinin yönetim hesabına verilir.</Aciklama>}
          <label><input type="checkbox" checked={kisisel} onChange={(e) => setKisisel(e.target.checked)} /> Erişim kişisel veri içerir</label>
          {kisisel && <><label htmlFor="et-v">Veri Sahibi Birim</label><select required id="et-v" value={f.veriSahibi} onChange={(e) => d('veriSahibi', e.target.value)}><option value="">Seçiniz</option>{s.roller.filter((r) => r.veri_sahibi).map((r) => <option key={r.kimlik} value={r.kimlik}>{r.rol_adi}</option>)}</select></>}
          {hata && <div className="hata" role="alert">{hata}</div>}
          {not && <div className="basari">{not}</div>}
          <button className="btn" disabled={!f.kullanici || !f.rol || !f.gerekce.trim() || !f.kapsam.trim() || !f.sureSonu || (kisisel && !f.veriSahibi)}>{s.roller.find((r) => r.kimlik === f.rol)?.onay_makami ? `Talebi Gönder (${s.roller.find((r) => r.kimlik === f.rol)?.onay_makami})` : 'Talebi Gönder'}</button>
        </form>
      )}
      <Bolum b="Taleplerim" />
      {l.length === 0 ? <Bos m="Erişim talebiniz bulunmamaktadır." adim="Yeni erişim için talep formunu doldurup Talebi Gönder düğmesine basınız." /> : (
        <div className="tablo"><STablo className="kartli">
          <thead><tr><th>Talep No</th><th>Kullanıcı</th><th>Rol</th><th>Bitiş</th><th>Durum</th></tr></thead>
          <tbody>{l.map((t) => <tr key={t.kimlik}><td data-ad="Talep No">{t.kimlik}</td><td data-ad="Kullanıcı">{t.kullanici}</td><td data-ad="Rol">{t.rol}</td><td data-ad="Bitiş">{gun(t.sure_sonu)}</td><td data-ad="Durum">{ASAMA[t.talep_asamasi] ?? t.talep_asamasi}</td></tr>)}</tbody>
        </STablo></div>
      )}
    </>
  );
}

/** YG-1644: erişim incelemesinde verilen daraltma kararını uygulayan Bilgi İşlem Uzmanı "Uygulandı Olarak Bildir" der; kararı verene "Uygulandı" bildirimi gider. */
function ErisimDaraltma() {
  const [l, setL] = useState<Daraltma[] | null>(null); const [m, setM] = useState(''); const [h, setH] = useState('');
  const yukle = () => istek<Daraltma[]>('/erisim-inceleme/daraltma').then(setL).catch(() => setL(null));
  useEffect(() => { void yukle(); }, []);
  if (!l) return null;
  const bildir = (id: string) => { setM(''); setH(''); void istek(`/erisim-inceleme/kalem/${id}/uygulandi`, {}).then(() => { setM('Daraltma uygulandı olarak kaydedildi; kararı verene bildirim gönderildi.'); return yukle(); }).catch((e) => setH((e as Error).message)); };
  return <>
    <Bolum b="Uygulanacak Erişim Daraltmaları" />
    {h && <div className="hata" role="alert">{h}</div>}{m && <div className="basari" role="status">{m}</div>}
    {l.length === 0 && <Bos m="Uygulanacak erişim daraltması bulunmamaktadır." adim="Erişim incelemesinde Daralt kararı verildiğinde uygulamanız için burada görünür." />}
    {l.map((x) => <div key={x.kimlik} className="ozet kart-sol">
      <div className="ust2"><b>{noBolme(x.kullanici)}</b> · {x.rol}</div>
      <div className="not">Dönem: {x.donem}{x.karar_veren && <> · Karar: {x.karar_veren}</>}</div>
      {x.gerekce && <Aciklama>{`Gerekçe: ${ay(x.gerekce)}`}</Aciklama>}
      <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => bildir(x.kimlik)}>Uygulandı Olarak Bildir</button></div>
    </div>)}
  </>;
}

/** A33-2: onaylı talepler; kendi hesabına yetki engellidir. */
export function ErisimVeRol() {
  const [l, setL] = useState<Uygulanacak[] | null>(null);
  const [hata, setHata] = useState(''); const [not, setNot] = useState(''); const [risk, setRisk] = useState<Record<string, { sahip: string; gerekce: string; telafi: string; yenidenInceleme: string }>>({});
  const yukle = () => istek<Uygulanacak[]>('/erisim/uygulanacak').then(setL).catch((e) => setHata(e.message));
  useEffect(() => { void yukle(); }, []);
  const uygula = async (id: string) => {
    setHata(''); setNot('');
    try {
      const rk = risk[id]; const r = await istek<{ izinDogrulandi?: boolean; ikinciOnay?: boolean; makam?: string }>(`/erisim/${id}/uygula`, rk ? { riskKabulu: rk } : {});
      setNot(r.ikinciOnay ? (r.makam === 'Genel Müdür Yardımcısı' ? `${id} Genel Müdür Yardımcısının ikinci onayına gönderildi; onaylandığında bildirim alır ve talebi uygularsınız.` : r.makam === 'Ticari İşler Direktörü' ? `${id} Ticari İşler Direktörünün ikinci onayına gönderildi; onaylandığında bildirim alır ve talebi uygularsınız.` : `${id} ikinci onaya gönderildi; onaylandığında bildirim alır ve talebi uygularsınız.`) : r.izinDogrulandi ? `${id} uygulanmış, gerçek yetki onay kaydıyla karşılaştırılmıştır; kullanıcıya bildirim gönderilmiştir.` : `${id} uygulandı ancak yetki doğrulanamadı; kaydı kontrol ediniz.`);
      void yukle();
    } catch (x) { setHata((x as Error).message); }
  };
  return (
    <>
      <h1>Erişim ve Rol</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {not && <div className="basari">{not}</div>}
      <Bolum b="Uygulanacak Onaylı Talepler" />
      {l?.length === 0 && <Bos m="Uygulanacak onaylı talep bulunmamaktadır." adim="Erişim talebi onaylandığında uygulamanız için burada görünür." />}
      {l?.map((t) => (
        <div key={t.kimlik} className="ozet kart-sol">
          <div className="ust2"><b>{noBolme(t.kimlik)}</b></div>
          <Aciklama>{`${ay(t.kullanici)} · ${ay(t.rol)} · Bitiş: ${ay(gun(t.sure_sonu))}`}</Aciklama>
          <Aciklama>{`Kapsam: ${ay(t.kapsam)}`}</Aciklama>
          <Aciklama>{`Gerekçe: ${ay(t.is_gerekcesi)}`}</Aciklama>
          <Aciklama>{`Onaylayan: ${ay(t.onaylayan)}`}</Aciklama>
          {t.ikinci_onaylayan && <Aciklama>{`İkinci Onay: ${ay(t.ikinci_onaylayan)}`}</Aciklama>}
          {t.asama === 'İkinci Onay' && <div><em className="rozet sari">{t.ikinciOnayMakami === 'Genel Müdür Yardımcısı' ? <>Genel Müdür Yardımcısının İkinci Onayı Bekleniyor</> : t.ikinciOnayMakami === 'Ticari İşler Direktörü' ? <>Ticari İşler Direktörünün İkinci Onayı Bekleniyor</> : <>İkinci Onay Bekleniyor</>}</em></div>}
          {t.ikinciOnayGerekir && t.asama !== 'İkinci Onay' && (t.ikinciOnayIsOnayindan
            ? <div className="uyari">İş onayını Ticari İşler Direktörü verdiğinden yetki değişikliği önce Genel Müdür Yardımcısının ikinci onayına gider, onaydan sonra uygularsınız.</div>
            : t.ikinciOnayMakami === 'Genel Müdür Yardımcısı'
            ? <div className="uyari">Bilgi İşlem Uzmanı adımını Ticari İşler Direktörü yürüttüğünden yetki değişikliği önce Genel Müdür Yardımcısının ikinci onayına gider.</div>
            : <div className="uyari">Bilgi İşlem Uzmanının yaptığı yetki değişikliği önce Ticari İşler Direktörünün ikinci onayına gider, onaydan sonra uygularsınız.</div>)}
          {t.cakisma && <div className="uyari"><b>Çakışan Rol:</b> {t.cakisma}</div>}
          {t.cakisma && (() => { const v = risk[t.kimlik] ?? { sahip: '', gerekce: '', telafi: '', yenidenInceleme: '' }; const d = (x: Partial<typeof v>) => setRisk({ ...risk, [t.kimlik]: { ...v, ...x } }); return <>
            <label htmlFor={`rk-s-${t.kimlik}`}>Risk Kabulü Sahibi</label><input id={`rk-s-${t.kimlik}`} value={v.sahip} onChange={(e) => d({ sahip: e.target.value })} />
            <label htmlFor={`rk-g-${t.kimlik}`}>Gerekçe</label><input id={`rk-g-${t.kimlik}`} value={v.gerekce} onChange={(e) => d({ gerekce: e.target.value })} />
            <label htmlFor={`rk-t-${t.kimlik}`}>Telafi Kontrolü</label><input id={`rk-t-${t.kimlik}`} value={v.telafi} onChange={(e) => d({ telafi: e.target.value })} />
            <label htmlFor={`rk-y-${t.kimlik}`}>Yeniden İnceleme</label><input id={`rk-y-${t.kimlik}`} type="date" value={v.yenidenInceleme} onChange={(e) => d({ yenidenInceleme: e.target.value })} /></>; })()}
          {t.kendi && <div className="uyari">Kendi hesabınıza yetki tanımlayamazsınız.</div>}
          <div className="dugmeler"><button className="btn" disabled={t.kendi || t.asama === 'İkinci Onay'} onClick={() => void uygula(t.kimlik)}>{t.ikinciOnayGerekir && t.asama !== 'İkinci Onay' ? <>İkinci Onaya Gönder</> : <>Uygula ve Kullanıcıya Bildir</>}</button></div>
        </div>
      ))}
      <ErisimDaraltma />
    </>
  );
}

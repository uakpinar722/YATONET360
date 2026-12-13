import { useEffect, useState } from 'react';
import { isoZaman } from './bicim';
import { istek } from './api';
import { BelgeSec } from './Kalite';

const ERISIM = ['Kaptan Gözetiminde', 'Yat Sahibi Gözetiminde', 'Yetkili Temsilci Gözetiminde', 'Marina Refakatinde'];
const saat = (x: string) => new Date(x).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

interface Kayit { yapilan_islem: string; kullanilan_kaynak: string; risk_son_durum: string; devam_onerisi: string; erisim_sekli: string; tanik_adi: string; tanik_gorevi: string; giris_zamani: string; cikis_zamani: string; once?: number; sonra?: number; once_fotograflar?: string[]; sonra_fotograflar?: string[]; is_emri_no?: string; firma?: string }

const Ozet = ({ k }: { k: Kayit }) => <>
  <div><b>Yapılan İşlem:</b> {k.yapilan_islem}</div><div><b>Kullanılan Kaynak:</b> {k.kullanilan_kaynak}</div><div><b>Riskin Son Durumu:</b> {k.risk_son_durum}</div>
  <div><b>Devam Önerisi:</b> {k.devam_onerisi}</div>
  <div><b>Tanıklı Erişim:</b> {k.erisim_sekli} · {k.tanik_adi} ({k.tanik_gorevi}) · {saat(k.giris_zamani)} – {saat(k.cikis_zamani)}</div>
  <div className="not">Fotoğraf: öncesi {k.once ?? k.once_fotograflar?.length ?? 0}, sonrası {k.sonra ?? k.sonra_fotograflar?.length ?? 0}</div>
</>;

/** YG-274: sağlayıcının AC iş emri sonuç kaydı (portal); bir kez girilir, sonra yalnız görüntülenir. */
export function AcilSonucFirma({ isEmri, yap }: { isEmri: string; yap: (f: () => Promise<unknown>, m?: string) => Promise<unknown> }) {
  const [k, setK] = useState<Kayit | null | undefined>(undefined);
  const [f, setF] = useState({ yapilanIslem: '', kaynak: '', risk: '', oneri: '', erisimSekli: '', tanikAdi: '', tanikGorevi: '', giris: '', cikis: '' });
  const [once, setOnce] = useState<string[]>([]); const [sonra, setSonra] = useState<string[]>([]);
  const yukle = () => istek<{ kayit: Kayit | null }>(`/firma-portal/is-emri/${isEmri}/acil-sonuc`).then((r) => setK(r.kayit)).catch(() => setK(null));
  useEffect(() => { void yukle(); }, [isEmri]);
  if (k === undefined) return null;
  if (k) return <><div className="bolum">Acil Müdahale Sonuç Kaydı</div><div className="ozet"><Ozet k={k} /></div></>;
  const tamam = f.yapilanIslem.trim() && f.kaynak.trim() && f.risk.trim() && f.oneri && f.erisimSekli && f.tanikAdi.trim() && f.tanikGorevi.trim() && f.giris && f.cikis && once.length && sonra.length;
  const alan = (ad: keyof typeof f, etiket: string, tur = 'text') => <><label htmlFor={`as-${ad}`}>{etiket}</label><input required id={`as-${ad}`} type={tur} value={f[ad]} onChange={(e) => setF({ ...f, [ad]: e.target.value })} /></>;
  return <>
    <div className="bolum">Acil Müdahale Sonuç Kaydı</div>
    <div className="ozet">
      <div className="not">Müdahaleyi bitirince yaptığınız işlemi, fotoğrafları ve riskin son durumunu giriniz; devam veya kapatma kararını LGM nöbetçisi verir.</div>
      {alan('yapilanIslem', 'Yapılan İşlem')}{alan('kaynak', 'Kullanılan Kaynak (Ekip, Ekipman, Malzeme)')}{alan('risk', 'Riskin Son Durumu')}
      <label htmlFor="as-oneri">Devam Önerisi</label><select required id="as-oneri" value={f.oneri} onChange={(e) => setF({ ...f, oneri: e.target.value })}><option value="">Seçiniz</option><option>Esas Onarıma Devam</option><option>Kapatılabilir</option></select>
      <BelgeSec ad="Müdahale Öncesi Fotoğraf" bagTuru="İş Emri" bagKimligi={isEmri} deger="" sec={(x) => setOnce([...once, x])} />{once.length > 0 && <div className="not">Öncesi: {once.length} fotoğraf</div>}
      <BelgeSec ad="Müdahale Sonrası Fotoğraf" bagTuru="İş Emri" bagKimligi={isEmri} deger="" sec={(x) => setSonra([...sonra, x])} />{sonra.length > 0 && <div className="not">Sonrası: {sonra.length} fotoğraf</div>}
      <label htmlFor="as-erisim">Yata Erişim</label><select required id="as-erisim" value={f.erisimSekli} onChange={(e) => setF({ ...f, erisimSekli: e.target.value })}><option value="">Seçiniz</option>{ERISIM.map((x) => <option key={x}>{x}</option>)}</select>
      {f.erisimSekli === 'Marina Refakatinde' && <div className="not">Kaptan yokken yata marina görevlisinin refakatinde girilir; refakatçinin adını ve görevini yazınız.</div>}
      {alan('tanikAdi', 'Tanık / Refakatçi Adı')}{alan('tanikGorevi', 'Tanığın Görevi')}
      <div className="iki-tarih"><div>{alan('giris', 'Yata Giriş', 'datetime-local')}</div><div>{alan('cikis', 'Yattan Çıkış', 'datetime-local')}</div></div>
      <button className="btn2" disabled={!tamam} onClick={() => void yap(() => istek(`/firma-portal/is-emri/${isEmri}/acil-sonuc`, { ...f, giris: isoZaman(f.giris), cikis: isoZaman(f.cikis), once, sonra }), 'Sonuç kaydı gönderildi.').then(yukle)}>Sonuç Kaydını Gönder</button>
    </div>
  </>;
}

/** LGM tarafı: dosyadaki sağlayıcı acil sonuç kayıtları; acil kapanış kararına girdi olur. */
export function AcilSonucListesi({ dosya }: { dosya: string }) {
  const [l, setL] = useState<Kayit[]>([]);
  useEffect(() => { void istek<{ kayitlar: Kayit[] }>(`/acil/${dosya}/saglayici-sonuc`).then((r) => setL(r.kayitlar)).catch(() => setL([])); }, [dosya]);
  if (!l.length) return null;
  return <><div className="bolum">Sağlayıcı Acil Sonuç Kaydı</div>{l.map((k, n) => <div key={n} className="ozet"><div><b>{k.is_emri_no} · {k.firma}</b></div><Ozet k={k} /></div>)}</>;
}

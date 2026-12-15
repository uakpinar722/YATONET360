import { OnayaGonder } from './Dugme';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { AraDuraklar, YerSecimi } from './YerSecimi';
import { RotaOzeti, useRota } from './Rota';
import { Bolum, Talimat } from './BolumAciklama';
import { useCeoAdina } from './CeoAdina';

/** YG-948: talep ekranında yıllık izin hakkı ve kalan bakiye. */
export function IzinBakiyesi() {
  const [v, setV] = useState<{ yil: number; hak: number; kullanilan: number; kalan: number } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/izin/bakiye').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  // CEO 15.12.2026: bakiye üç küçük kartta
  return <div className="iz-bakiye"><div><span>{v.yil} Yıllık İzin Hakkı</span><b>{v.hak} Gün</b></div><div><span>Kullanılan</span><b>{v.kullanilan} Gün</b></div><div className={v.kalan > 0 ? 'kalan' : 'bitti'}><span>Kalan</span><b>{v.kalan} Gün</b></div></div>;
}

/** YG-922: Saha Sorumlusu dışındaki personel özel araç kullanımını yolculuktan önce birim amirinin onayına sunar. */
export function OzelAracOnayi() {
  const [f, setF] = useState({ tarih: '', cikis: '', varis: '', gerekce: '' }); const [duraklar, setDuraklar] = useState<string[]>([]); const [m, setM] = useState(''); const { adina, ek } = useCeoAdina(); // CEO-1
  // CEO 15.12.2026: güzergâh çıkış, ara duraklar ve varıştan oluşur; yerler sözlükten seçilir.
  const guzergah = [f.cikis, ...duraklar.filter(Boolean), f.varis].filter(Boolean).join(' → ');
  const rota = useRota([f.cikis, ...duraklar, f.varis].filter(Boolean).length >= 2 && f.cikis && f.varis ? [f.cikis, ...duraklar.filter(Boolean), f.varis] : []); // SYH-1A
  return <><Bolum b="Özel Araç Kullanımı Ön Onayı" /><div className="ozet">{m && <div className="not" role="status">{m}</div>}
    <div className="form-uc"><div><label htmlFor="oa-t">Yolculuk Tarihi</label><input required id="oa-t" type="date" value={f.tarih} onChange={(e) => setF({ ...f, tarih: e.target.value })} /></div>
    <YerSecimi id="oa-c" et="Çıkış Yeri" zorunlu deger={f.cikis} sec={(x) => setF({ ...f, cikis: x })} /><YerSecimi id="oa-v" et="Varış Yeri" zorunlu deger={f.varis} sec={(x) => setF({ ...f, varis: x })} /></div>
    <AraDuraklar on="oa" l={duraklar} setL={setDuraklar} />
    <RotaOzeti r={rota} />
    <label htmlFor="oa-r">Gerekçe</label><input required id="oa-r" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    <OnayaGonder rol={adina ? 'CEO' : 'Birim Amiriniz'} className="btn2" disabled={!f.tarih || !f.cikis || !f.varis || !f.gerekce.trim()} onClick={() => void istek('/ozel-arac-onayi', { tarih: f.tarih, guzergah, gerekce: f.gerekce, mesafeKm: rota?.hizmet ? rota.km : undefined, gecisTl: rota?.hizmet ? rota.gecisTl : undefined, ...ek }).then(() => { setM(adina ? 'CEO adına talep CEO\'nun onayına gönderildi.' : 'Talebiniz birim amirinizin onayına gönderildi.'); setF({ tarih: '', cikis: '', varis: '', gerekce: '' }); setDuraklar([]); }).catch((e) => setM(e.message))}>Onaya Gönder</OnayaGonder></div></>;
}

/** YG-976: personel istifasını kendisi bildirir; bildirim zamanı kayda geçer, İnsan Kaynaklarına görev düşer. */
export function IstifaBildirimi() {
  const [f, setF] = useState({ sonGun: '', aciklama: '' }); const [m, setM] = useState(''); const [ac, setAc] = useState(false);
  return <details className="ozet" open={ac} onToggle={(e) => setAc((e.target as HTMLDetailsElement).open)}><summary>İstifa Bildirimi</summary><Talimat b="İstifa Bildirimi" />{m && <div className="not" role="status">{m}</div>}
    <div className="not">Bildiriminizin zamanı kayda geçer ve İnsan Kaynaklarına iletilir. Ayrılış işlemleri için imzalı istifa dilekçeniz İnsan Kaynaklarınca ayrıca alınır.</div>
    <label htmlFor="is-s">İstenen Son İş Günü</label><input id="is-s" type="date" value={f.sonGun} onChange={(e) => setF({ ...f, sonGun: e.target.value })} />
    <label htmlFor="is-a">Açıklama</label><input id="is-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <button className="btn hayir" onClick={() => void istek('/istifa-bildirimi', { sonGun: f.sonGun || undefined, aciklama: f.aciklama || undefined }).then(() => { setM('İstifa bildiriminiz İnsan Kaynaklarına iletildi.'); setF({ sonGun: '', aciklama: '' }); }).catch((e) => setM(e.message))}>İstifamı Bildir</button></details>;
}

/** YG-946: evlilik, doğum ve vefat haberi yalnız çalışanın kendi talebiyle LGM personeline duyurulur. */
export function HaberDuyurusu() {
  const [f, setF] = useState({ tur: 'Evlilik', aciklama: '' }); const [m, setM] = useState('');
  return <details className="ozet"><summary>Haberimi Duyur</summary><Talimat b="Haberimi Duyur" />{m && <div className="not" role="status">{m}</div>}
    <div className="not">Haberiniz yalnız sizin talebinizle ve yalnız LGM personeline 7 gün süreyle duyurulur.</div>
    <label htmlFor="hd-t">Haber Türü</label><select id="hd-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Evlilik', 'Doğum', 'Vefat'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="hd-a">Paylaşmak İstediğiniz Not</label><input id="hd-a" maxLength={500} value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <button className="btn2" onClick={() => void istek('/haber-duyurusu', { tur: f.tur, aciklama: f.aciklama || undefined }).then(() => { setM('Haberiniz duyuruldu.'); setF({ tur: 'Evlilik', aciklama: '' }); }).catch((e) => setM(e.message))}>Duyur</button></details>;
}

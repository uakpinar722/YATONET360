import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { tarih } from './bicim';
import { istek } from './api';
import { Bolum, Talimat } from './BolumAciklama';
import { Oncelik } from './Dosya';
import { STablo } from './SiraliTablo';

type K = { kod: string; ad: string; sahip_rol: string; yetkili_kaynak: string; kalite_boyutlari: string[]; esik_yuzde: string; olcum_donemi: string; duzeltme_sorumlusu: string };
type Ku = { kod: string; surum: number; ad: string; amac: string; kume_ref: string; kaynak: string; kontrol_zamani: string; boyut: string; etki: string; esik: number; istisna: string | null; sahip_rol: string; yururluk: string; acik: number };
type H = { kimlik: string; kural_kod: string; ad: string; aciklama: string; boyut: string; etki: string; oncelik: string; ilk_gorulme: string };
/** YG-1249, 1252, 1254, 1255: veri kümeleri, veri yaşı, kalite kuralları ve öncelikli veri hataları. */
export function VeriKalitesi() {
  const [v, setV] = useState<{ kumeler: K[]; yasKurallari: { kod: string; alan: string; azami_gun: number; yeniden_dogrulama_gun: number; aciklama: string }[]; kurallar: Ku[]; hatalar: H[]; yonetir: boolean; sahipOldugu: string[] } | null>(null);
  const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof v>>('/veri-kalitesi').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (p: Promise<unknown>, s: string) => void p.then(() => { setM(s); setG({}); return yk(); }).catch((e) => setM(e.message));
  return <details><summary><span className="oz-bas">Veri Kalitesi</span><span className="oz-ek">{v.hatalar.length} açık hata</span></summary><Talimat b="Veri Kalitesi" />{m && <div className="not" role="status">{m}</div>}
    <Bolum b="Veri Kümeleri" />{v.kumeler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Veri Kümesi</th><th>Sahip</th><th>Kaynak</th><th>Boyutlar</th><th className="tutar">Eşik</th><th className="sut-dar">Ölçüm Dönemi</th><th>Düzeltme</th></tr></thead>
      <tbody>{v.kumeler.map((k) => <tr key={k.kod}><td data-ad="Veri Kümesi"><b>{k.ad}</b></td><td data-ad="Sahip">{k.sahip_rol}</td><td data-ad="Kaynak">{k.yetkili_kaynak}</td><td data-ad="Boyutlar">{k.kalite_boyutlari.join(', ')}</td><td data-ad="Eşik" className="tutar">%{Number(k.esik_yuzde).toLocaleString('tr-TR')}</td><td data-ad="Ölçüm Dönemi" className="sut-dar">{k.olcum_donemi}</td><td data-ad="Düzeltme">{k.duzeltme_sorumlusu}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Veri Yaşı" />{v.yasKurallari.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>Açıklama</th><th className="tutar">En Çok (Gün)</th><th className="tutar">Yeniden Doğrulama (Gün)</th></tr></thead>
      <tbody>{v.yasKurallari.map((k) => <tr key={k.kod}><td data-ad="Kod" className="sut-dar"><b>{k.kod}</b></td><td data-ad="Açıklama">{k.aciklama}</td><td data-ad="En Çok (Gün)" className="tutar">{k.azami_gun}</td><td data-ad="Yeniden Doğrulama (Gün)" className="tutar">{k.yeniden_dogrulama_gun}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Kalite Kuralları" />{v.kurallar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kod</th><th>Ad</th><th className="sut-dar">Sürüm</th><th className="sut-dar">Boyut</th><th>Etki</th><th>Kaynak</th><th className="sut-dar">Kontrol Zamanı</th><th className="tutar">Eşik</th><th className="tutar">Açık</th><th>Sahip</th><th>İstisna</th>{v.yonetir && <th>İşlem</th>}</tr></thead>
      <tbody>{v.kurallar.map((k) => <tr key={k.kod}><td data-ad="Kod" className="sut-dar"><b>{k.kod}</b></td><td data-ad="Ad">{k.ad}<br /><small>{k.amac}</small></td><td data-ad="Sürüm" className="sut-dar">{k.surum} ({k.yururluk.split('-').reverse().join('.')})</td><td data-ad="Boyut" className="sut-dar">{k.boyut}</td><td data-ad="Etki">{k.etki}</td><td data-ad="Kaynak">{k.kaynak}</td><td data-ad="Kontrol Zamanı" className="sut-dar">{k.kontrol_zamani}</td><td data-ad="Eşik" className="tutar">{k.esik}</td><td data-ad="Açık" className="tutar">{k.acik > k.esik ? <em className="rozet kirmizi">{k.acik}</em> : k.acik}</td><td data-ad="Sahip">{k.sahip_rol}</td><td data-ad="İstisna">{k.istisna || '—'}</td>
      {v.yonetir && <td data-ad="İşlem"> && <div className="tam"><label htmlFor={`vk-e-${k.kod}`}>Eşik</label><input id={`vk-e-${k.kod}`} type="number" value={g[`e${k.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`e${k.kod}`]: e.target.value })} /><label htmlFor={`vk-i-${k.kod}`}>İstisna</label><input id={`vk-i-${k.kod}`} value={g[`i${k.kod}`] ?? ''} onChange={(e) => setG({ ...g, [`i${k.kod}`]: e.target.value })} />
        <button className="btn2 kucuk birincil" onClick={() => is(istek(`/kalite-kurali/${k.kod}`, { esik: g[`e${k.kod}`] ? Number(g[`e${k.kod}`]) : undefined, istisna: g[`i${k.kod}`] }), 'Kuralın yeni sürümü kaydedildi.')}>Yeni Sürüm</button></div></td>}</tr>)}</tbody></STablo></div>}
    <Bolum b="Açık Veri Hataları" />{v.hatalar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Öncelik</th><th>Kural</th><th>Açıklama</th><th className="sut-dar">Boyut</th><th>Etki</th><th className="sut-dar">İlk Görülme</th>{v.sahipOldugu.length > 0 && <th>İşlem</th>}</tr></thead>
      <tbody>{v.hatalar.map((h) => <tr key={h.kimlik}><td data-ad="Öncelik" className="sut-dar"><Oncelik o={h.oncelik} /></td><td data-ad="Kural"><b>{h.kural_kod}</b> {h.ad}</td><td data-ad="Açıklama">{h.aciklama}</td><td data-ad="Boyut" className="sut-dar">{h.boyut}</td><td data-ad="Etki">{h.etki}</td><td data-ad="İlk Görülme" className="sut-dar">{tarih(h.ilk_gorulme)}</td>
      {v.sahipOldugu.length > 0 && <td data-ad="İşlem"><div className="tam"><label htmlFor={`vh-${h.kimlik}`}>İstisna Gerekçesi</label><input id={`vh-${h.kimlik}`} value={g[h.kimlik] ?? ''} onChange={(e) => setG({ ...g, [h.kimlik]: e.target.value })} /><button className="btn2 kucuk ertele" onClick={() => is(istek(`/veri-hatasi/${h.kimlik}/istisna`, { gerekce: g[h.kimlik] }), 'İstisna kaydedildi.')}>İstisna</button></div></td>}</tr>)}</tbody></STablo></div> : <Bos m="Açık veri hatası bulunmamaktadır." adim="Veri kalitesi kuralına uymayan kayıt olduğunda burada görünür." />}</details>;
}

/** YG-998: modül ve veri kümesi sahipliği rolle tanımlanır; görev değişiminde CEO veya GMY sahipliği, açık işleri ve istenirse izinleri devreder. */
export function SahiplikDevri() {
  type V = { yonetir: boolean; moduller: { modul: string; sahip: string }[]; veriKumeleri: { kod: string; ad: string; sahip: string }[]; devirler: { eski: string; yeni: string; gerekce: string; sayilar: Record<string, number>; zaman: string }[]; sifatlar?: { sistemSahibi: string; surecSahipleri: { surec: string; sahip: string }[]; veriSahipleri: { veri: string; sahip: string }[]; nobetciler: { katman: string; kisi: string | null }[] } };
  const [v, setV] = useState<V | null>(null); const [m, setM] = useState('');
  const [f, setF] = useState({ eskiRol: '', yeniRol: '', gerekce: '', izinler: false }); const [md, setMd] = useState({ modul: '', sahipRol: '' });
  const yk = () => istek<V>('/sahiplik').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <details><summary>Sahiplik ve Devir</summary><Talimat b="Sahiplik ve Devir" />{m && <div className="not" role="status">{m}</div>}
    {v.sifatlar && <><Bolum b="Sıfat Rolleri" />{/* YG-1011, YG-1028 */}
      <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sıfat</th><th>Kapsam</th><th>Kişi</th></tr></thead>
      <tbody><tr key="sistem"><td data-ad="Sıfat" className="sut-dar"><em className="rozet lac">Sistem Sahibi</em></td><td data-ad="Kapsam">—</td><td data-ad="Kişi"><b>{v.sifatlar.sistemSahibi}</b></td></tr>
      {v.sifatlar.surecSahipleri.map((x) => <tr key={`s-${x.surec}`}><td data-ad="Sıfat" className="sut-dar"><em className="rozet lac">Süreç Sahibi</em></td><td data-ad="Kapsam">{x.surec}</td><td data-ad="Kişi"><b>{x.sahip}</b></td></tr>)}
      {v.sifatlar.veriSahipleri.map((x) => <tr key={`v-${x.veri}`}><td data-ad="Sıfat" className="sut-dar"><em className="rozet lac">Veri Sahibi</em></td><td data-ad="Kapsam">{x.veri}</td><td data-ad="Kişi"><b>{x.sahip}</b></td></tr>)}
      {v.sifatlar.nobetciler.map((x) => <tr key={`n-${x.katman}`}><td data-ad="Sıfat" className="sut-dar"><em className="rozet lac">Nöbetçi</em></td><td data-ad="Kapsam">{x.katman}</td><td data-ad="Kişi">{x.kisi ? <b>{x.kisi}</b> : <em className="rozet sari">Yürürlükte Nöbet Yok</em>}</td></tr>)}</tbody></STablo></div></>}
    <Bolum b="Modüller" />{v.moduller.length === 0 && <Bos m="Modül sahipliği tanımlanmamıştır." adim="Modül sahibini Sahipliği Kaydet ile tanımlayınız." />}{/* CEO 15.12.2026: modül ve veri kümesi sahipleri tabloda */}{v.moduller.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Modül</th><th>Sahip</th></tr></thead><tbody>{v.moduller.map((x) => <tr key={x.modul}><td data-ad="Modül"><b>{x.modul}</b></td><td data-ad="Sahip"><em className="rozet lac">{x.sahip}</em></td></tr>)}</tbody></STablo></div>}
    <Bolum b="Veri Kümeleri" />{v.veriKumeleri.length === 0 ? <Bos m="Veri kümesi tanımlanmamıştır." adim="Veri kümesi sahibini aşağıdaki formla kaydediniz." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Veri Kümesi</th><th>Veri Sahibi</th></tr></thead><tbody>{v.veriKumeleri.map((x) => <tr key={x.kod}><td data-ad="Veri Kümesi"><b>{x.ad}</b></td><td data-ad="Veri Sahibi"><em className="rozet lac">{x.sahip}</em></td></tr>)}</tbody></STablo></div>}
    {v.yonetir && <>
      <div className="yan"><label htmlFor="sh-m">Modül</label><input required id="sh-m" value={md.modul} onChange={(e) => setMd({ ...md, modul: e.target.value })} />
      <label htmlFor="sh-r">Sahip Rol</label><input required id="sh-r" value={md.sahipRol} onChange={(e) => setMd({ ...md, sahipRol: e.target.value })} /></div>
      <button className="btn2 kucuk birincil" disabled={!md.modul.trim() || !md.sahipRol.trim()} onClick={() => void istek('/sahiplik/modul', md).then(() => { setM('Modül sahipliği kaydedildi.'); setMd({ modul: '', sahipRol: '' }); return yk(); }).catch((e) => setM(e.message))}>Sahipliği Kaydet</button>
      <Bolum b="Görev Değişiminde Devir" />
      <div className="yan"><label htmlFor="sh-e">Eski Rol</label><input required id="sh-e" value={f.eskiRol} onChange={(e) => setF({ ...f, eskiRol: e.target.value })} />
      <label htmlFor="sh-y">Yeni Rol</label><input required id="sh-y" value={f.yeniRol} onChange={(e) => setF({ ...f, yeniRol: e.target.value })} /></div>
      <label htmlFor="sh-g">Gerekçe</label><input required id="sh-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
      <label className="kutu"><input type="checkbox" checked={f.izinler} onChange={(e) => setF({ ...f, izinler: e.target.checked })} /><span>Eski Rolün İzinlerini de Ekle</span></label>
      <button className="btn2 kucuk" disabled={!f.eskiRol.trim() || !f.yeniRol.trim() || !f.gerekce.trim()} onClick={() => void istek<{ sayilar: Record<string, number> }>('/sahiplik/devir', f).then((r) => { setM(`Devredildi: ${Object.entries(r.sayilar).map(([k, n]) => `${k} ${n}`).join(', ')}`); setF({ eskiRol: '', yeniRol: '', gerekce: '', izinler: false }); return yk(); }).catch((e) => setM(e.message))}>Devret</button></>}
    {v.devirler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Eski Rol</th><th>Yeni Rol</th><th>Gerekçe</th></tr></thead>
      <tbody>{v.devirler.map((x, i) => <tr key={i}><td data-ad="Zaman" className="sut-dar"><b>{tarih(x.zaman)}</b></td><td data-ad="Eski Rol">{x.eski}</td><td data-ad="Yeni Rol">{x.yeni}</td><td data-ad="Gerekçe">{x.gerekce}</td></tr>)}</tbody></STablo></div>}</details>;
}

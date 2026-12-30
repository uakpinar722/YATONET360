import { Blok } from './SiradakiAdim';
import { Aciklama } from './Aciklama';
import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { damga } from './bicim';

type T = { kimlik: string; taraf_rolu: string; kisi_adi_soyadi: string; yetki_kaydi: boolean; dogrulama: { yontem: string; zaman: string } | null };

/** YG-415: teslim bildiriminden önce yetkili alıcı doğrulaması. */
export function TeslimAlici({ dosya }: { dosya: string }) {
  const [l, setL] = useState<T[]>([]); const [f, setF] = useState({ alici: '', yontem: 'Kimlik Belgesi', aciklama: '' }); const [m, setM] = useState('');
  const yk = () => istek<T[]>(`/dosya/${dosya}/teslim-alicilari`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [dosya]);
  // YK-2 (CEO 15.12.2026): taraf ekleme formu yalnız ekleme yetkisi olana (Dosya Sorumlusu, Operasyon Müdürü ve üstü)
  const [ekler, setEkler] = useState(false); const [t, setT] = useState({ rol: 'Yat Sahibi', adSoyad: '', telefon: '', eposta: '', kurulusUnvani: '', sifat: '' });
  useEffect(() => { void istek<{ ekler: boolean }>(`/dosya/${dosya}/taraf-ekleme`).then((x) => setEkler(x.ekler)).catch(() => setEkler(false)); }, [dosya]);
  const tarafForm = ekler && <fieldset className="form-kutu"><legend className="fk-baslik">Taraf Ekle</legend>
    <div className="form-uc"><div><label htmlFor="tf-r">Taraf Rolü</label><select id="tf-r" value={t.rol} onChange={(e) => setT({ ...t, rol: e.target.value })}><option>Yat Sahibi</option><option>Yetkili Temsilci</option></select></div>
      <div><label htmlFor="tf-a">Ad Soyad</label><input required id="tf-a" value={t.adSoyad} onChange={(e) => setT({ ...t, adSoyad: e.target.value })} /></div>
      <div><label htmlFor="tf-s">Sıfatı <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="tf-s" value={t.sifat} onChange={(e) => setT({ ...t, sifat: e.target.value })} /></div></div>
    <div className="form-uc"><div><label htmlFor="tf-t">Telefon</label><input id="tf-t" type="tel" value={t.telefon} onChange={(e) => setT({ ...t, telefon: e.target.value })} /></div>
      <div><label htmlFor="tf-e">E-posta</label><input id="tf-e" type="email" value={t.eposta} onChange={(e) => setT({ ...t, eposta: e.target.value })} /></div>
      <div><label htmlFor="tf-k">Kuruluş Unvanı <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="tf-k" value={t.kurulusUnvani} onChange={(e) => setT({ ...t, kurulusUnvani: e.target.value })} /></div></div>
    {t.rol === 'Yetkili Temsilci' && <Aciklama>Yetkili temsilci, yetki kaydı doğrulanmadan teslim alıcısı olarak onaylanamaz.</Aciklama>}
    <div className="dugmeler"><button className="btn2 birincil" disabled={t.adSoyad.trim().length < 3 || (!t.telefon.trim() && !t.eposta.trim())} onClick={() => void istek(`/dosya/${dosya}/taraf-ekle`, t).then(() => { setM(`${t.rol} dosyaya eklendi.`); setT({ rol: 'Yat Sahibi', adSoyad: '', telefon: '', eposta: '', kurulusUnvani: '', sifat: '' }); return yk(); }).catch((e) => setM(e.message))}>Tarafı Ekle</button></div></fieldset>;
  return <Blok baslik="Yetkili Alıcı Doğrulaması" sade><div className="ozet">{m && <div className="not" role="status">{m}</div>}{tarafForm}
    {l.length === 0 ? <div className="not">Dosyada yat sahibi veya yetkili temsilci kaydı bulunmamaktadır.<div className="ilk-adim">{ekler ? 'İlk adım: Yat sahibini veya yetkili temsilciyi aşağıdaki Taraf Ekle alanından ekleyiniz.' : 'Yat sahibi veya yetkili temsilci dosyaya taraf olarak kaydedildiğinde teslim alıcısı burada doğrulanır.'}</div></div> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Taraf Rolü</th><th>Ad Soyad</th><th className="sut-dar">Yetki Kaydı</th><th>Doğrulama</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Taraf Rolü" className="sut-dar"><b>{x.taraf_rolu}</b></td><td data-ad="Ad Soyad">{x.kisi_adi_soyadi}</td><td data-ad="Yetki Kaydı" className="sut-dar">{x.taraf_rolu === 'Yetkili Temsilci' && !x.yetki_kaydi ? <em className="rozet kirmizi">Yetki kaydı yok</em> : '—'}</td><td data-ad="Doğrulama">{x.dogrulama ? <><em className="rozet yesil">Doğrulandı</em> {x.dogrulama.yontem}, {damga(x.dogrulama.zaman)}</> : <em className="rozet sari">Doğrulanmadı</em>}</td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="ta-a">Teslim Alacak Kişi</label><select required id="ta-a" value={f.alici} onChange={(e) => setF({ ...f, alici: e.target.value })}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.taraf_rolu} · {x.kisi_adi_soyadi}</option>)}</select>
    <label htmlFor="ta-y">Alıcı Doğrulama Yöntemi</label><select id="ta-y" value={f.yontem} onChange={(e) => setF({ ...f, yontem: e.target.value })}>{['Kimlik Belgesi', 'Yetki Belgesi', 'Portal Hesabı', 'Kayıtlı Telefonla Geri Arama'].map((x) => <option key={x}>{x}</option>)}</select></div>
    <label htmlFor="ta-n">Doğrulama Açıklaması</label><input id="ta-n" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <button className="btn2 kucuk evet" disabled={!f.alici} onClick={() => void istek(`/dosya/${dosya}/teslim-alici-dogrula`, f).then(() => { setM('Teslim alıcısı doğrulandı.'); setF({ alici: '', yontem: 'Kimlik Belgesi', aciklama: '' }); return yk(); }).catch((e) => setM(e.message))}>Alıcıyı Doğrula</button></div></Blok>;
}

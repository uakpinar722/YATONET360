import { useEffect, useState } from 'react';
import { STablo } from './SiraliTablo';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { BolumeGit } from './DosyaBag';

type T = { kimlik: string; taraf_rolu: string; kisi_adi_soyadi: string; yetki_kaydi: boolean; dogrulama: { yontem: string; zaman: string } | null };

/** YG-415: teslim bildiriminden önce yetkili alıcı doğrulaması. */
export function TeslimAlici({ dosya }: { dosya: string }) {
  const [l, setL] = useState<T[]>([]); const [f, setF] = useState({ alici: '', yontem: 'Kimlik Belgesi', aciklama: '' }); const [m, setM] = useState('');
  const yk = () => istek<T[]>(`/dosya/${dosya}/teslim-alicilari`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [dosya]);
  return <><Bolum b="Yetkili Alıcı Doğrulaması" /><div className="ozet">{m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <div className="not">Dosyada yat sahibi veya yetkili temsilci kaydı bulunmamaktadır.<div className="ilk-adim">İlk adım: Yat sahibini veya yetkili temsilciyi dosyanın Taraflar bölümünden ekleyiniz.</div><BolumeGit bolum="Taraflar">Taraflara Git</BolumeGit></div> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Taraf Rolü</th><th>Ad Soyad</th><th className="sut-dar">Yetki Kaydı</th><th>Doğrulama</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Taraf Rolü" className="sut-dar"><b>{x.taraf_rolu}</b></td><td data-ad="Ad Soyad">{x.kisi_adi_soyadi}</td><td data-ad="Yetki Kaydı" className="sut-dar">{x.taraf_rolu === 'Yetkili Temsilci' && !x.yetki_kaydi ? <em className="rozet kirmizi">Yetki kaydı yok</em> : '—'}</td><td data-ad="Doğrulama">{x.dogrulama ? <><em className="rozet yesil">Doğrulandı</em> {x.dogrulama.yontem}, {new Date(x.dogrulama.zaman).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}</> : <em className="rozet sari">Doğrulanmadı</em>}</td></tr>)}</tbody></STablo></div>}
    <div className="yan"><label htmlFor="ta-a">Teslim Alacak Kişi</label><select required id="ta-a" value={f.alici} onChange={(e) => setF({ ...f, alici: e.target.value })}><option value="">Seçiniz</option>{l.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.taraf_rolu} · {x.kisi_adi_soyadi}</option>)}</select>
    <label htmlFor="ta-y">Alıcı Doğrulama Yöntemi</label><select id="ta-y" value={f.yontem} onChange={(e) => setF({ ...f, yontem: e.target.value })}>{['Kimlik Belgesi', 'Yetki Belgesi', 'Portal Hesabı', 'Kayıtlı Telefonla Geri Arama'].map((x) => <option key={x}>{x}</option>)}</select></div>
    <label htmlFor="ta-n">Doğrulama Açıklaması</label><input id="ta-n" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
    <button className="btn2 kucuk" disabled={!f.alici} onClick={() => void istek(`/dosya/${dosya}/teslim-alici-dogrula`, f).then(() => { setM('Teslim alıcısı doğrulandı.'); setF({ alici: '', yontem: 'Kimlik Belgesi', aciklama: '' }); return yk(); }).catch((e) => setM(e.message))}>Alıcıyı Doğrula</button></div></>;
}

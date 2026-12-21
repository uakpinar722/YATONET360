import { useEffect, useState } from 'react';
import { istek } from './api';
import { tarih } from './bicim';
import { Bos } from './Bos';
import { Talimat } from './BolumAciklama';
import { STablo } from './SiraliTablo';

type Atama = { kimlik: string; hesap: string; takma_ad: string; gorunen_ad: string; baslangic: string; bitis: string | null; durum: string; ad_soyad: string };

/**
 * YG-3045 (ORG R01 e-posta, CEO 19.12.2026): numaralı kurumsal e-posta hesapları (lgm1@ …), personele atanan ad.soyad@ takma adı ve görünen ad, hesap–kişi
 * atama geçmişi. Bilgi İşlem Uzmanı atar ve sonlandırır (devirden önce kutu arşivlenip boşaltılır); Ticari İşler Direktörü görür.
 */
export function EpostaHesaplari() {
  const [v, setV] = useState<{ yonetir: boolean; aktif: Atama[]; gecmis: Atama[]; personeller: { kimlik: string; ad_soyad: string }[] } | null>(null);
  const [f, setF] = useState({ hesap: '', personel: '', takmaAd: '', gorunenAd: '' }); const [m, setM] = useState('');
  const [son, setSon] = useState<string | null>(null); const [teyit, setTeyit] = useState(false);
  const [iz, setIz] = useState({ hesap: '', tarih: '' }); const [kim, setKim] = useState<Atama[] | null>(null);
  const yukle = () => void istek<NonNullable<typeof v>>('/eposta-hesabi').then(setV).catch(() => setV(null));
  useEffect(yukle, []);
  if (!v) return null;
  const hata = (e: Error) => setM(e.message);
  const hucre = (x: Atama) => <><td data-ad="Hesap"><b>{x.hesap}</b></td><td data-ad="Personel">{x.ad_soyad}</td><td data-ad="İş E-postası">{x.takma_ad} · {x.gorunen_ad}</td><td data-ad="Dönem" className="sut-dar">{tarih(x.baslangic)} – {x.bitis ? tarih(x.bitis) : 'Devam ediyor'}</td></>;
  const satir = (x: Atama) => <tr key={x.kimlik}>{hucre(x)}</tr>;
  return <details open><summary>E-posta Hesapları</summary><Talimat b="E-posta Hesapları" />{m && <div className="not" role="status">{m}</div>}
    {v.yonetir && <div className="ozet">
      <div className="yan"><label htmlFor="eh-h">Numaralı Hesap</label><input required id="eh-h" placeholder="lgm1@" value={f.hesap} onChange={(e) => setF({ ...f, hesap: e.target.value })} />
        <label htmlFor="eh-p">Personel</label><select required id="eh-p" value={f.personel} onChange={(e) => { const p = v.personeller.find((x) => x.kimlik === e.target.value); setF({ ...f, personel: e.target.value, gorunenAd: f.gorunenAd || p?.ad_soyad || '' }); }}><option value="">Seçiniz</option>{v.personeller.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select></div>
      <div className="yan"><label htmlFor="eh-t">Takma Ad</label><input required id="eh-t" placeholder="ad.soyad@" value={f.takmaAd} onChange={(e) => setF({ ...f, takmaAd: e.target.value })} />
        <label htmlFor="eh-g">Görünen Ad</label><input required id="eh-g" value={f.gorunenAd} onChange={(e) => setF({ ...f, gorunenAd: e.target.value })} /></div>
      <button className="btn2 kucuk birincil" disabled={!f.hesap.trim() || !f.personel || !f.takmaAd.trim() || !f.gorunenAd.trim()} onClick={() => { setM(''); void istek('/eposta-hesabi', f).then(() => { setM('Hesap personele atandı; gönderim takma addan yapılır.'); setF({ hesap: '', personel: '', takmaAd: '', gorunenAd: '' }); yukle(); }).catch(hata); }}>Hesabı Ata</button>
    </div>}
    {v.aktif.length === 0 ? <Bos m="Kullanımda e-posta hesabı bulunmamaktadır." adim={v.yonetir ? 'Numaralı hesabı, personeli, takma adı ve görünen adı girip Hesabı Ata deyiniz.' : 'Bilgi İşlem Uzmanı hesap atadığında burada görünür.'} />
      : <STablo className="tablo kartli"><thead><tr><th>Hesap</th><th>Personel</th><th>İş E-postası</th><th>Dönem</th>{v.yonetir && <th>İşlem</th>}</tr></thead><tbody>{v.aktif.map((x) => <tr key={x.kimlik}>{hucre(x)}{v.yonetir && <td data-ad="İşlem">{son === x.kimlik ? <>
        <label className="kutu"><input type="checkbox" checked={teyit} onChange={(e) => setTeyit(e.target.checked)} /><span>Kutu arşivlendi ve boşaltıldı, takma ad kaldırıldı</span></label>
        <div className="dugmeler"><button className="btn2 kucuk hayir" disabled={!teyit} onClick={() => { setM(''); void istek(`/eposta-hesabi/${x.kimlik}/sonlandir`, { arsivTeyidi: true }).then(() => { setM('Atama sonlandı; hesap yeni personele atanabilir.'); setSon(null); setTeyit(false); yukle(); }).catch(hata); }}>Atamayı Sonlandır</button><button className="btn2 kucuk" onClick={() => { setSon(null); setTeyit(false); }}>Vazgeç</button></div></>
        : <button className="btn2 kucuk ertele" onClick={() => { setSon(x.kimlik); setTeyit(false); }}>Devret veya Kapat</button>}</td>}</tr>)}</tbody></STablo>}
    <details className="katla"><summary><span className="kt-ad">Atama Geçmişi</span></summary>
      {v.gecmis.length === 0 ? <Bos m="Sona eren atama bulunmamaktadır." adim="Bir hesabın ataması sonlandığında başlangıç ve bitişiyle burada görünür." />
        : <STablo className="tablo kartli"><thead><tr><th>Hesap</th><th>Personel</th><th>İş E-postası</th><th>Dönem</th></tr></thead><tbody>{v.gecmis.map(satir)}</tbody></STablo>}
      <div className="yan"><label htmlFor="eh-ih">Hesap</label><input id="eh-ih" placeholder="lgm1@" value={iz.hesap} onChange={(e) => setIz({ ...iz, hesap: e.target.value })} />
        <label htmlFor="eh-it">Tarih</label><input id="eh-it" type="date" value={iz.tarih} onChange={(e) => setIz({ ...iz, tarih: e.target.value })} /></div>
      <button className="btn2 kucuk git" disabled={!iz.hesap.trim() || !iz.tarih} onClick={() => { setM(''); void istek<Atama[]>(`/eposta-hesabi/kim?hesap=${encodeURIComponent(iz.hesap.trim())}&tarih=${iz.tarih}`).then(setKim).catch(hata); }}>Kimde Olduğunu Göster</button>
      {kim && (kim.length === 0 ? <div className="not">Bu tarihte hesap kimseye atanmış değildi.</div> : <div className="not">{kim.map((x) => `${x.ad_soyad} · ${x.takma_ad} · ${tarih(x.baslangic)} – ${x.bitis ? tarih(x.bitis) : 'Devam ediyor'}`).join(' / ')}</div>)}
    </details>
  </details>;
}

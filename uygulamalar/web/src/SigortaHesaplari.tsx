import { useEffect, useState } from 'react';
import { SonucSatiri, hataIletisi } from './DurumSatiri';
import { isoZaman } from './bicim';
import { istek } from './api';
import { Bolum } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { Bos } from './Bos';
import { IlkOn } from './SiradakiAdim'; // EKSD-27: ilk 10 kayıt

type H = { kimlik: string; ad_soyad: string; e_posta: string; hesap_durumu: string; sigortaci_adi: string; tsb_kodu: string | null };

/**
 * F5a-B2 (CEO 27.12.2026, A): sigorta şirketi listesi. Dosya açılışında listede olmayan ad yazılınca Müşteri ve Paydaş Gelişim Uzmanına "Sigorta Şirketini Listeye Ekle"
 * kartı düşer; şirket burada TSB kodu ve MERSİS unvanıyla eklenince kart kendiliğinden kapanır ve açık dosyalardaki aynı ad tam unvanla eşlenir.
 */
export function SigortaSirketiListesi() {
  type S = { tsb_kodu: string; kisa_ad: string; tam_unvan: string; mersis_teyit_tarihi: string | null; durum: string; kurumsal_posta?: string | null };
  const [l, setL] = useState<S[]>([]); const [m, setM] = useState(''); const bos = { tsbKodu: '', kisaAd: '', tamUnvan: '', mersisUnvani: '', teyitTarihi: '', genelEposta: '' }; const [f, setF] = useState(bos);
  const yk = () => istek<S[]>('/sigorta-sirketleri').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  const ekle = () => void istek<{ kapananKart?: number; eslenenDosya?: number }>('/sigorta-sirketi', f).then((r) => { setM(`Listeye eklendi.${r.kapananKart ? ' Bekleyen iş kapandı.' : ''}${r.eslenenDosya ? ` ${r.eslenenDosya} dosyada ad eşlendi.` : ''}`); setF(bos); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <><Bolum b="Sigorta Şirketi Listesi" /><SonucSatiri m={m} />
    {l.length === 0 ? <Bos m="Sigorta şirketi kaydı bulunmamaktadır." adim="Aşağıdaki formla TSB kodu ve MERSİS unvanıyla ekleyiniz." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">TSB Kodu</th><th>Kısa Ad</th><th>Tam Unvan</th><th>Genel E-posta</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody><IlkOn l={l} sutun={5} ciz={(x) => <tr key={x.tsb_kodu}><td data-ad="TSB Kodu" className="sut-dar">{x.tsb_kodu}</td><td data-ad="Kısa Ad"><b>{x.kisa_ad}</b></td><td data-ad="Tam Unvan">{x.tam_unvan}</td><td data-ad="Genel E-posta">{x.kurumsal_posta ?? '—'}</td>
        <td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td></tr>} /></tbody></STablo></div>}
    <div className="yan"><label htmlFor="ss-k">TSB Kodu (4 Hane)</label><input required id="ss-k" inputMode="numeric" maxLength={4} value={f.tsbKodu} onChange={(e) => setF({ ...f, tsbKodu: e.target.value.replace(/\D/g, '') })} />
    <label htmlFor="ss-a">Kısa Ad</label><input required id="ss-a" value={f.kisaAd} onChange={(e) => setF({ ...f, kisaAd: e.target.value })} />
    <label htmlFor="ss-t">Teyit Tarihi</label><input required id="ss-t" type="date" value={f.teyitTarihi} onChange={(e) => setF({ ...f, teyitTarihi: e.target.value })} /></div>
    <div className="yan"><label htmlFor="ss-u">Tam Unvan</label><input required id="ss-u" value={f.tamUnvan} onChange={(e) => setF({ ...f, tamUnvan: e.target.value })} />
    <label htmlFor="ss-m">MERSİS Unvanı</label><input required id="ss-m" value={f.mersisUnvani} onChange={(e) => setF({ ...f, mersisUnvani: e.target.value })} /></div>
    <label htmlFor="ss-e">Genel E-posta <span className="istege-bagli">(İsteğe Bağlı; dosyada adres yoksa yazılar buraya gider)</span></label><input id="ss-e" type="email" value={f.genelEposta} onChange={(e) => setF({ ...f, genelEposta: e.target.value })} />
    <button className="btn2 birincil" disabled={!/^\d{4}$/.test(f.tsbKodu) || !f.kisaAd.trim() || !f.tamUnvan.trim() || !f.mersisUnvani.trim() || !f.teyitTarihi} onClick={ekle}>Listeye Ekle</button></>;
}

/** YG-453: sigorta şirketinin yazılı yetkilendirdiği kişiye portal hesabı açılır; ayrılış veya görev değişikliği bildirilince hesap kapanır. */
export function SigortaHesaplari() {
  const [l, setL] = useState<H[]>([]); const [s, setS] = useState<{ tsb_kodu: string; tam_unvan: string; durum: string }[]>([]); const [m, setM] = useState('');
  const [f, setF] = useState({ tsbKodu: '', ad: '', eposta: '', telefon: '', dayanak: '' }); const [k, setK] = useState({ id: '', tur: 'Ayrılış', kanal: 'E-posta', zaman: '' });
  const yk = () => istek<H[]>('/sigorta-kullanicilar').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); void istek<typeof s>('/sigorta-sirketleri').then((x) => setS(x.filter((y) => y.durum === 'Aktif'))).catch(() => setS([])); }, []);
  const ac = () => void istek('/sigorta-kullanici', { ...f, telefon: f.telefon || undefined }).then(() => { setM('Hesap açıldı; davet e-postası gönderildi.'); setF({ tsbKodu: '', ad: '', eposta: '', telefon: '', dayanak: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)));
  const kapat = () => void istek(`/dis-kullanici/${k.id}/ayrilis-bildirimi`, { tur: k.tur, kanal: k.kanal, bildirimZamani: isoZaman(k.zaman) }).then(() => { setM('Hesap kapatıldı.'); setK({ id: '', tur: 'Ayrılış', kanal: 'E-posta', zaman: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <><Bolum b="Sigorta Portalı Hesapları" /><SonucSatiri m={m} />
    {/* CEO 14.12.2026: tablo; sicil bağı ve hesap durumu rozet, işlemler satırda */}
    
    {l.length === 0 ? <Bos m="Sigorta portalı hesabı bulunmamaktadır." adim="Sigorta şirketi kullanıcısı hesap açtığında burada görünür." /> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Sigorta Şirketi</th><th className="sut-dar">Sicil</th><th>Kullanıcı</th><th>E-posta</th><th className="sut-dar">Hesap</th><th className="sut-dar" /></tr></thead>
      <tbody><IlkOn l={l} sutun={6} ciz={(x) => <tr key={x.kimlik}><td data-ad="Sigorta Şirketi"><b>{x.sigortaci_adi}</b></td>
        <td data-ad="Sicil" className="sut-dar">{x.tsb_kodu ? <em className="rozet yesil">Bağlı</em> : <em className="rozet sari">Bağlı Değil</em>}</td>
        <td data-ad="Kullanıcı">{x.ad_soyad}</td><td data-ad="E-posta">{x.e_posta}</td>
        <td data-ad="Hesap" className="sut-dar"><em className={`rozet ${durumRenk(x.hesap_durumu)}`}>{x.hesap_durumu}</em></td>
        <td className="sut-dar">{!x.tsb_kodu && f.tsbKodu && <button className="btn2 kucuk evet" onClick={() => void istek(`/sigorta-kullanici/${x.kimlik}/bagla`, { tsbKodu: f.tsbKodu }).then(() => { setM('Kullanıcı seçili şirket kaydına bağlandı.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Seçili Şirkete Bağla</button>}
          {x.hesap_durumu !== 'Kapalı' && <button className="btn2 kucuk" onClick={() => setK({ ...k, id: x.kimlik })}>Kapat</button>}</td></tr>} /></tbody></STablo></div>}
    {k.id && <div className="ozet"><div>Hesap kapatma: {l.find((x) => x.kimlik === k.id)?.ad_soyad}</div>
      <div className="yan"><label htmlFor="sh-kt">Bildirim Türü</label><select id="sh-kt" value={k.tur} onChange={(e) => setK({ ...k, tur: e.target.value })}>{['Ayrılış', 'Görev Değişikliği'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="sh-kk">Bildirim Kanalı</label><select id="sh-kk" value={k.kanal} onChange={(e) => setK({ ...k, kanal: e.target.value })}>{['E-posta', 'Telefon', 'Yazı'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="sh-kz">Bildirim Zamanı</label><input required id="sh-kz" type="datetime-local" value={k.zaman} onChange={(e) => setK({ ...k, zaman: e.target.value })} /></div>
      <button className="btn hayir" disabled={!k.zaman} onClick={kapat}>Hesabı Kapat</button></div>}
    <div className="yan"><label htmlFor="sh-s">Hesap Açılacak Sigorta Şirketi</label><select required id="sh-s" value={f.tsbKodu} onChange={(e) => setF({ ...f, tsbKodu: e.target.value })}><option value="">Seçiniz</option>{s.map((x) => <option key={x.tsb_kodu} value={x.tsb_kodu}>{x.tam_unvan}</option>)}</select>
    <label htmlFor="sh-a">Hesap Sahibi Ad Soyad</label><input required id="sh-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
    <label htmlFor="sh-e">Hesap Sahibi E-posta</label><input required id="sh-e" type="email" value={f.eposta} onChange={(e) => setF({ ...f, eposta: e.target.value })} /></div>
    <div className="yan"><label htmlFor="sh-t">Hesap Sahibi Telefon</label><input id="sh-t" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} />
    <label htmlFor="sh-d">Yetkilendirme Yazısı (Tarih / Sayı)</label><input required id="sh-d" value={f.dayanak} onChange={(e) => setF({ ...f, dayanak: e.target.value })} /></div>
    <button className="btn2 birincil" disabled={!f.tsbKodu || !f.ad.trim() || !f.eposta.trim() || !f.dayanak.trim()} onClick={ac}>Hesap Aç</button></>;
}

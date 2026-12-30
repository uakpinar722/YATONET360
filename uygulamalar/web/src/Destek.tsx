import { Blok } from './SiradakiAdim';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama } from './Aciklama';
import { Bos } from './Bos';
import { turYenidenBaslat } from './Yonlendirme';
import { OnayaGonder } from './Dugme';
import { STablo, durumRenk } from './SiraliTablo';
import { sayiOku, tarihSaat, dosyaEt } from './bicim';
import { Moduller } from './Moduller';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { RolKarti, YardimIcerigi } from './Yardim';
import { Bolum } from './BolumAciklama';

type Talep = { kimlik: string; talep_no: string; tur: string; seviye: string; durum: string; belirti: string; yanit_son: string; cozum_son: string | null; kullaniciya_sonuc: string | null; dosya_no: string | null; yat_adi?: string | null };
const zaman = (s: string | null) => (s ? tarihSaat(s) : '-');

/** YG-1504: dosya veya iş emri ekranından açılan talep o dosyaya bağlanır ve dosyanın Dosya Sorumlusuna düşer. */
export function DosyaDestek({ dosya }: { dosya: string }) {
  const [b, setB] = useState(''); const [m, setM] = useState('');
  return <Blok baslik="Bu Dosya İçin Destek Talebi" sade>{m && <div className="not" role="status">{m}</div>}
    <label htmlFor={`dd-${dosya}`}>Destek Talebi Açıklaması</label><input required id={`dd-${dosya}`} value={b} onChange={(e) => setB(e.target.value)} />
    <button className="btn2 kucuk" disabled={!b.trim()} onClick={() => void istek<{ talepNo: string }>('/destek', { tur: 'Soru', belirti: b.trim(), dosya }).then((r) => { setM(`${r.talepNo} açıldı.`); setB(''); }).catch((e) => setM(e.message))}>Talep Aç</button></Blok>;
}

/** YG-1409–1412, YG-1504: Yardım | BT Destek / LGM Merkez; talep açma, taleplerim, BT çözüm kaydı ve kullanıcı doğrulaması. */
export function DestekSayfasi({ lgm }: { lgm: boolean }) {
  const [f, setF] = useState({ tur: 'Hata', belirti: '', etki: '', beklenen: '', ekran: '', etkilenen: '1', sistemKullanilamiyor: false, kritikSurec: false, guvenlik: false, veriButunlugu: false, musteriMali: false });
  const [l, setL] = useState<Talep[]>([]); const [bt, setBt] = useState<Talep[] | null>(null); const [m, setM] = useState(''); const [son, setSon] = useState<string | null>(null); const [eg, setEg] = useState(''); const [ug, setUg] = useState<Record<string, string>>({});
  const [cz, setCz] = useState<Record<string, { yapilan: string; degisen: string; dogrulama: string; sonuc: string }>>({});
  const yk = () => { void istek<Talep[]>('/destek').then(setL).catch(() => setL([])); if (lgm) void istek<Talep[]>('/destek?hepsi=1').then(setBt).catch(() => setBt(null)); };
  useEffect(() => { yk(); }, []);
  const is = (u: string, g: object, ok: string) => void istek(u, g).then(() => { setM(ok); yk(); }).catch((e) => setM(e.message));
  const K = (k: 'sistemKullanilamiyor' | 'kritikSurec' | 'guvenlik' | 'veriButunlugu' | 'musteriMali', et: string) => <label className="kutu"><input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /><span>{et}</span></label>;
  const c = (id: string) => cz[id] ?? { yapilan: '', degisen: '', dogrulama: '', sonuc: '' };
  return <><h1>{lgm ? 'Yardım | BT Destek' : 'Yardım | LGM Merkez'}</h1>{lgm && <button className="btn2 kucuk birincil" onClick={turYenidenBaslat}>İlk Kullanım Turunu Yeniden Başlat</button>}{lgm && <Moduller gomulu />}{m && <div className="not" role="status">{m}</div>}
    <YardimIcerigi />{/* YG-1502, YG-1503, YG-1581 */}
    <RolKarti />{/* YG-628, YG-1397 */}
    <Bolum b="Yeni Talep" />
    {/* EKSD-21 (CEO 22.12.2026): dış kullanıcının formu üç alandır: Konu, Açıklama ve isteğe bağlı ekran görüntüsü. Etki sınıflandırmasını LGM tarafı yapar; sunucu eksik alanları varsayılanla doldurur. */}
    {!lgm && <>
    <label htmlFor="ds-t">Konu</label><select id="ds-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Hata', 'Soru', 'Öneri'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="ds-b">Açıklama</label><textarea required id="ds-b" rows={3} placeholder="Sorunu veya sorunuzu kısaca yazınız" value={f.belirti} onChange={(e) => setF({ ...f, belirti: e.target.value })} />
    <Aciklama>Ekran görüntüsünü talebi gönderdikten sonra bu alanda ekleyebilirsiniz (isteğe bağlı).</Aciklama>
    <button className="btn2 birincil" disabled={!f.belirti.trim()} onClick={() => void istek<{ kimlik: string; talepNo: string; seviye: string }>('/destek', { tur: f.tur, belirti: f.belirti.trim() }).then((r) => { setM(`${r.talepNo} açıldı.`); setSon(r.kimlik); setEg(''); setF({ ...f, belirti: '' }); yk(); }).catch((e) => setM(e.message))}>Talep Gönder</button>
    </>}
    {lgm && <>
    <label htmlFor="ds-t">Talep Türü</label><select id="ds-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Hata', 'Öneri', 'Soru'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="ds-b">Kısa Açıklama</label><input required id="ds-b" value={f.belirti} onChange={(e) => setF({ ...f, belirti: e.target.value })} />
    <div className="yan"><label htmlFor="ds-e">Ekran veya İşlem</label><input id="ds-e" value={f.ekran} onChange={(e) => setF({ ...f, ekran: e.target.value })} />
    <label htmlFor="ds-k">Etkisi</label><input id="ds-k" value={f.etki} onChange={(e) => setF({ ...f, etki: e.target.value })} />
    <label htmlFor="ds-y">Beklenen Sonuç</label><input id="ds-y" value={f.beklenen} onChange={(e) => setF({ ...f, beklenen: e.target.value })} /></div>
    {f.tur === 'Hata' && <>
      <label htmlFor="ds-n">Etkilenen Kullanıcı veya İş Sayısı</label><input id="ds-n" inputMode="numeric" value={f.etkilenen} onChange={(e) => setF({ ...f, etkilenen: e.target.value })} />
      {K('sistemKullanilamiyor', 'Sistem kullanılamıyor')}{K('kritikSurec', 'Kritik süreç durdu')}{K('guvenlik', 'Güvenlik olayı')}{K('veriButunlugu', 'Veri hatalı veya kayıp')}{K('musteriMali', 'Müşteriyi veya ödemeyi etkiliyor')}</>}
    <button className="btn2" disabled={!f.belirti.trim()} onClick={() => void istek<{ kimlik: string; talepNo: string; seviye: string }>('/destek', { ...f, etkilenen: sayiOku(f.etkilenen) || 1 }).then((r) => { setM(`${r.talepNo} açıldı (${r.seviye}).`); setSon(r.kimlik); setEg(''); setF({ ...f, belirti: '', etki: '', beklenen: '', ekran: '' }); yk(); }).catch((e) => setM(e.message))}>Talep Gönder</button>
    </>}
    {son && <BelgeSec ad="Ekran Görüntüsü (isteğe bağlı)" bagTuru="Destek Talebi" bagKimligi={son} deger={eg} sec={(x) => { setEg(x); void istek(`/destek/${son}/ekran-goruntusu`, { belge: x }).then(() => setM('Ekran görüntüsü eklendi.')).catch((e) => setM(e.message)); }} />}
    {!lgm && <><Bolum b="Veri İhlali Bildir" />{/* EKSD-22 (CEO 22.12.2026): dış kullanıcıda üst çubuk yerine Yardım ve Profil sayfalarında */}
      <div className="ozet"><Aciklama>Kişisel verilerinizin izinsiz görüldüğünü, kaybolduğunu veya değiştirildiğini düşünüyorsanız bildiriniz; bildiriminiz Bilgi İşlem Uzmanı ile Hukuk, Risk ve Uyum Direktörüne iletilir.</Aciklama>
        <button type="button" className="btn2 ertele" onClick={() => window.dispatchEvent(new Event('ihlal-ac'))}>Veri İhlali Bildir</button></div></>}
    <Bolum b="Taleplerim" />
    <div className="ozet">{l.length === 0 && <Bos m="Kayıt bulunmamaktadır." adim="Sorununuzu Talep Gönder ile iletiniz." />}{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Talep No</th><th className="sut-dar">Seviye</th><th className="sut-dar">Tür</th><th className="sut-dar">Durum</th><th>Belirti</th><th>Sonuç</th><th className="sut-dar">İşlem</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Talep No" className="sut-dar"><b>{x.talep_no}</b></td><td data-ad="Seviye" className="sut-dar">{x.seviye}</td><td data-ad="Tür" className="sut-dar">{x.tur}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Belirti">{x.belirti}</td><td data-ad="Sonuç">{x.kullaniciya_sonuc || '—'}</td>
        <td data-ad="İşlem" className="sut-dar">{x.durum === 'Çözüldü' ? <><button className="btn2 kucuk evet" onClick={() => is(`/destek/${x.kimlik}/dogrula`, { sonuc: 'Çözüldü' }, 'Talep kapatıldı.')}>Çözüldü</button><button className="btn2 kucuk hayir" onClick={() => is(`/destek/${x.kimlik}/dogrula`, { sonuc: 'Sorun Sürüyor' }, 'Talep yeniden incelenecek.')}>Sorun Sürüyor</button></> : '—'}</td></tr>)}</tbody></STablo></div>}</div>
    {bt && bt.length > 0 && <><Bolum b="Kuyruk Özeti" />{/* YG-1641: seviyeye göre açık talep ve en yakın süre */}
      <div className="ozet">{['D1', 'D2', 'D3', 'D4'].map((sv) => { const s = bt.filter((x) => x.seviye === sv); const en = s.map((x) => x.yanit_son).sort()[0]; return <div key={sv}>{sv} · {s.length} açık talep{en ? ` · En yakın yanıt: ${zaman(en)}` : ''}</div>; })}</div></>}
    {bt && <><Bolum b="Açık Destek Talepleri" />
      <div className="ozet">{bt.length === 0 && <Bos m="Kayıt bulunmamaktadır." adim="Kullanıcılar destek talebi gönderdiğinde burada görünür." />}{bt.map((x) => <div key={x.kimlik}><div>{x.talep_no} · {x.seviye} · {x.durum}{x.dosya_no ? ` · ${dosyaEt(x.dosya_no, x.yat_adi)}` : ''} · {x.belirti} · Yanıt: {zaman(x.yanit_son)} · Çözüm: {zaman(x.cozum_son)}</div>
        {x.durum !== 'Çözüldü' && <>{(['yapilan', 'degisen', 'dogrulama', 'sonuc'] as const).map((k) => <span key={k}><label htmlFor={`dc-${k}-${x.kimlik}`}>{{ yapilan: 'Yapılan İşlem', degisen: 'Değişen Kayıt veya Sürüm', dogrulama: 'Doğrulama Yöntemi', sonuc: 'Kullanıcıya Bildirilen Sonuç' }[k]}</label><input id={`dc-${k}-${x.kimlik}`} value={c(x.kimlik)[k]} onChange={(e) => setCz({ ...cz, [x.kimlik]: { ...c(x.kimlik), [k]: e.target.value } })} /></span>)}
          <button className="btn2 kucuk birincil" onClick={() => is(`/destek/${x.kimlik}/cozum`, c(x.kimlik), 'Çözüm kaydedildi; kullanıcı doğrulaması bekleniyor.')}>Çözümü Kaydet</button>
          <label htmlFor={`du-${x.kimlik}`}>Üst Kademe Gerekçesi</label><input id={`du-${x.kimlik}`} value={ug[x.kimlik] ?? ''} onChange={(e) => setUg({ ...ug, [x.kimlik]: e.target.value })} />
          {/* YG-2530 (CEO 23.12.2026): düğme gerçek alıcıyı yazar; Destek Eskalasyonu görevi Ticari İşler Direktörüne açılır (destek.ts, /destek/:id/ust-kademe). */}
          <OnayaGonder rol="Ticari İşler Direktörü" className="btn2 kucuk" disabled={!(ug[x.kimlik] ?? '').trim()} onClick={() => is(`/destek/${x.kimlik}/ust-kademe`, { gerekce: ug[x.kimlik] }, 'Talep Ticari İşler Direktörüne gönderildi.')}>Ticari İşler Direktörüne Gönder</OnayaGonder></>}</div>)}</div></>}</>;
}

import { useEffect, useState } from 'react';
import { Bos } from './Bos';
import { tarihSaat } from './bicim';
import { istek } from './api';
import { Bolum, Talimat, SoruIpucu } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';

type T = { kod: string; surum: number; ad: string; tur: string; sahip_rol: string; amac: string; kaynak: string; pay: string; payda: string | null; dahil: string | null; haric: string | null; zaman_boyutu: string; kesim: string; birim: string; yuvarlama: string; siklik: string; hassasiyet: string; beklenen_eylem: string | null; yururluk: string; surum_sayisi: number; son_basarili: { bitis: string; satir: number | null } | null; son_hata: string | null; planli: { surum: number; yururluk: string; not: string; etki: string }[] | null };
type V = { tabloAdlari?: Record<string, string>; tanimlar: T[]; duzenler: boolean; dagitim: { kimlik: string; kod: string; ad_soyad: string; amac: string; bitis: string; durum: string; cikis_nedeni: string | null }[]; yayinlar: { kimlik: string; kod: string; surum: number; donem: string; durum: string; gerekce: string | null; etkilenen_kararlar: string | null; dogru: string | null }[]; hedefGecmisi: { kod: string; hedef: string | null; uyari_esigi: string | null; kritik_esik: string | null; gerekce: string; ad_soyad: string | null; zaman: string }[]; kisiler: { kimlik: string; ad_soyad: string }[] };
const zt = (s: string) => tarihSaat(s);
/** YG-734–740, 742, 744, 751–754, 757: rapor ve gösterge kataloğu. */
/** CEO 15.12.2026: saat dilimi kodu yerine "Türkiye Saati"; teknik ad sadeleştirme. */
const kesimYaz = (k: string) => k.replace(/,?\s*Europe\/Istanbul/g, ' (Türkiye Saati)').replace(/^(.)/, (c) => c.toLocaleUpperCase('tr'));
const sade = (x: string) => x.trim().split('_').map((w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1)).join(' ');

export function RaporKatalogu() {
  const [v, setV] = useState<V | null>(null); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<V>('/rapor-katalogu').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  // RK-2 (CEO 24.12.2026): ad baş harfleri büyük; ölçü adın tekrarıysa ya da sorguysa yerine amaç yazılır; henüz hesaplanmayan gösterge ne zaman dolacağını söyler.
  const basHarf = (s: string) => s.split(' ').map((w) => (/^(ve|ile|veya|en|ay|gün)$/.test(w) ? w : w.replace(/^([(]?)(\p{Ll})/u, (_m, a: string, h: string) => a + h.toLocaleUpperCase('tr')))).join(' ');
  const olcuAyni = (t: T) => !t.pay || /\bselect\b/i.test(t.pay) || t.pay.trim().toLocaleLowerCase('tr') === t.ad.trim().toLocaleLowerCase('tr');
  const is = (p: Promise<unknown>, s: string) => void p.then(() => { setM(s); return yk(); }).catch((e) => setM(e.message));
  const al = (k: string, et: string, tip = 'text') => <span key={k}><label htmlFor={`rk-${k}`}>{et}</label><input id={`rk-${k}`} type={tip} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></span>;
  const sec = (k: string, et: string, l: string[]) => <span key={k}><label htmlFor={`rk-${k}`}>{et}</label><select id={`rk-${k}`} value={g[k] ?? ''} onChange={(e) => setG({ ...g, [k]: e.target.value })}><option value="">Seçiniz</option>{l.map((x) => <option key={x}>{x}</option>)}</select></span>;
  const adi = (k: string) => v.tanimlar.find((t) => t.kod === k)?.ad ?? k;
  const duzenle = (t: T) => setG({ kod: t.kod, ad: t.ad, tur: t.tur, sahipRol: t.sahip_rol, amac: t.amac, kaynak: t.kaynak, pay: t.pay, payda: t.payda ?? '', dahil: t.dahil ?? '', haric: t.haric ?? '', zamanBoyutu: t.zaman_boyutu, kesim: t.kesim, birim: t.birim, yuvarlama: t.yuvarlama, siklik: t.siklik, hassasiyet: t.hassasiyet, beklenenEylem: t.beklenen_eylem ?? '' });
  return <details><summary><span className="oz-bas">Rapor ve Gösterge Kataloğu</span><span className="oz-ek">{v.tanimlar.length} tanım</span></summary><Talimat b="Rapor ve Gösterge Kataloğu" />{m && <div className="not" role="status">{m}</div>}
    {/* CEO 15.12.2026: her tanım kartta; başlıkta ad ve rozetler, tanım etiketli ızgarada, son çalışma durumu altta; rapor kodu ekranda gösterilmez */}
    <div className="rk-kartlar">{v.tanimlar.map((t) => <div className={`rk-kart${t.son_hata ? ' hata' : ''}`} key={t.kod}>
      <div className="rk-ust"><div><b className="rk-ad">{basHarf(t.ad)}</b><div className="rk-alt">Sürüm {t.surum} · Yürürlük {t.yururluk.split('-').reverse().join('.')} · Sahip: {t.sahip_rol}</div></div>
        <div className="rk-sag"><span className="ye-rozetler"><em className="rozet lac">{t.tur}</em><em className="rozet gri">{t.siklik}</em>{t.hassasiyet === 'Hassas' ? <em className="rozet sari">Hassas</em> : <em className="rozet gri">{t.hassasiyet}</em>}</span>{v.duzenler && <button className="btn2 kucuk birincil" onClick={() => duzenle(t)}>Yeni Sürüm</button>}</div></div>
      {/* CEO 15.12.2026: tanım üç bilgi kutusunda; kapsam yeşil/kırmızı çip; kaynak Türkçe ad çipleri; beklenen eylem vurgulu */}
      <div className="rk-bilgiler">
        <div className="rk-bilgi"><span className="rk-et">{olcuAyni(t) ? 'Amaç' : 'Ölçü'}</span><span>{olcuAyni(t) ? (t.amac || '—') : t.pay === t.payda || !t.payda ? t.pay : `${t.pay} / ${t.payda}`}</span></div>
        <div className="rk-bilgi"><span className="rk-et">Birim ve Yuvarlama</span><span>{t.birim} · {t.yuvarlama}</span></div>
        <div className="rk-bilgi"><span className="rk-et">Zaman ve Kesim</span><span>{t.zaman_boyutu} Tarihi · {kesimYaz(t.kesim)}</span></div>
      </div>
      {(t.dahil || t.haric) && <div className="rk-satir"><span className="rk-et">Kapsam</span><span className="ye-rozetler">{t.dahil?.split(/;\s*/).filter(Boolean).map((x, i) => <em key={`d${i}-${x}`} className="rozet yesil">✓ {x}</em>)}{t.haric?.split(/;\s*/).filter(Boolean).map((x, i) => <em key={`h${i}-${x}`} className="rozet kirmizi">✕ {x}</em>)}</span></div>}
      <div className="rk-satir"><span className="rk-et">Kaynak Kayıtlar</span><span className="ye-rozetler">{/* RK-1 (CEO 24.12.2026): kaynak bir sorguysa sorgu gösterilmez; yalnız okunduğu kayıt türleri adıyla yazılır. */}{(/\bselect\b/i.test(t.kaynak) ? [...new Set([...t.kaynak.matchAll(/\b(?:from|join)\s+([a-z_]+)/gi)].map((m) => m[1]!.toLowerCase()))] : t.kaynak.split(/,\s*/).filter(Boolean)).map((x, i) => <em key={`${i}-${x}`} className="rozet gri">{v.tabloAdlari?.[x.trim()] ?? sade(x)}</em>)}</span></div>
      {t.beklenen_eylem && <div className="rk-eylem"><span className="rk-et">Beklenen Eylem</span><p>{t.beklenen_eylem}</p></div>}
      <div className="rk-durum">{t.son_hata ? <em className="rozet kirmizi">Son Çalışma Başarısız · {zt(t.son_hata)}</em> : t.son_basarili ? <em className="rozet yesil">Son Başarılı Çalışma · {zt(t.son_basarili.bitis)}{t.son_basarili.satir !== null ? ` · ${t.son_basarili.satir} Satır` : ''}</em> : <><em className="rozet gri">Henüz Hesaplanmadı</em><span className="rk-ilk">İlk değer {t.siklik === 'Anlık' ? 'ilgili kayıt oluştuğunda' : 'dönem sonunda'} hesaplanır.</span></>}
        {t.planli?.map((pl) => <span key={pl.surum}><em className="rozet sari">Sürüm {pl.surum} · {pl.yururluk.split('-').reverse().join('.')} tarihinde yürürlüğe girecek</em><SoruIpucu metin={`${pl.not} · Karşılaştırma etkisi: ${pl.etki}`} /></span>)}</div>
    </div>)}</div>
    {v.duzenler && <div className="form-kutu"><div className="fk-baslik">{g.ad && g.kod ? `${g.ad} · Yeni Sürüm` : 'Yeni Tanım'}</div>
      <div className="form-iki">{al('ad', 'Ad')}{al('kod', 'Kod')}{sec('tur', 'Tür', ['Rapor', 'Gösterge'])}{al('sahipRol', 'Sahip Rol')}</div>
      {al('amac', 'Amaç')}{al('kaynak', 'Kaynak Kayıtlar')}
      <div className="form-iki">{al('pay', 'Ölçü / Pay')}{al('payda', 'Payda')}{al('dahil', 'Dahil Koşullar')}{al('haric', 'Hariç Koşullar')}</div>
      <div className="form-uc">{sec('zamanBoyutu', 'Zaman Boyutu', ['Kayıt', 'Fiilî Olay', 'Onay', 'Kapanış', 'Fatura'])}{al('kesim', 'Kesim Zamanı')}{al('birim', 'Birim')}{al('yuvarlama', 'Yuvarlama')}{sec('siklik', 'Sıklık', ['Anlık', 'Günlük', 'Aylık'])}{sec('hassasiyet', 'Hassasiyet', ['Genel', 'Hassas'])}</div>
      {al('beklenenEylem', 'Beklenen Yönetim Eylemi')}{al('testKaniti', 'Örnek Kayıtlarla Test Kanıtı')}
      <div className="form-uc">{al('yururluk', 'Yürürlük', 'date')}{al('degisiklikNotu', 'Değişiklik Notu')}{al('karsilastirmaEtkisi', 'Karşılaştırma Etkisi')}</div>
      <div className="dugmeler sag"><button className="btn2 kucuk" onClick={() => setG({})}>Temizle</button><button className="btn2 kucuk btn-olumlu" onClick={() => is(istek('/rapor-tanimi', g), 'Tanım kaydedildi.')}>Kaydet</button></div></div>}
    <Bolum b="Dağıtım Listesi" />{v.dagitim.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Rapor</th><th>Alıcı</th><th>Amaç</th><th className="sut-dar">Bitiş</th><th className="sut-dar">Durum</th><th className="sut-dar" /></tr></thead>
    <tbody>{v.dagitim.map((x) => <tr key={x.kimlik}><td data-ad="Rapor"><b>{adi(x.kod)}</b></td><td data-ad="Alıcı">{x.ad_soyad}</td><td data-ad="Amaç">{x.amac}</td><td data-ad="Bitiş" className="sut-dar">{x.bitis.split('-').reverse().join('.')}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Aktif' ? 'yesil' : 'gri'}`}>{x.durum}</em>{x.cikis_nedeni ? ` (${x.cikis_nedeni})` : ''}</td><td className="sut-dar">
      {v.duzenler && x.durum === 'Aktif' && <button className="btn2 kucuk hayir" onClick={() => is(istek(`/rapor-dagitim/${x.kimlik}/cikar`, {}), 'Alıcı çıkarıldı.')}>Çıkar</button>}</td></tr>)}</tbody></STablo></div>}
    {v.duzenler && <div className="tam"><span><label htmlFor="rk-dKod">Rapor</label><select id="rk-dKod" value={g.dKod ?? ''} onChange={(e) => setG({ ...g, dKod: e.target.value })}><option value="">Seçiniz</option>{v.tanimlar.map((t) => <option key={t.kod} value={t.kod}>{t.ad}</option>)}</select></span><span><label htmlFor="rk-dKisi">Alıcı</label><select id="rk-dKisi" value={g.dKisi ?? ''} onChange={(e) => setG({ ...g, dKisi: e.target.value })}><option value="">Seçiniz</option>{v.kisiler.map((k) => <option key={k.kimlik} value={k.kimlik}>{k.ad_soyad}</option>)}</select></span>{al('dAmac', 'Amaç')}{al('dBitis', 'Bitiş', 'date')}
      <button className="btn2 kucuk birincil" onClick={() => is(istek('/rapor-dagitim', { kod: g.dKod, kullanici: g.dKisi, amac: g.dAmac, bitis: g.dBitis }), 'Alıcı eklendi.')}>Ekle</button></div>}
    <Bolum b="Yayınlar" />{v.yayinlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Rapor</th><th className="sut-dar">Sürüm</th><th className="sut-dar">Dönem</th><th className="sut-dar">Durum</th><th>Gerekçe</th><th>Etkilenen Kararlar</th><th className="sut-dar">Doğru Sürüm</th><th>İşlem</th></tr></thead>
    <tbody>{v.yayinlar.map((x) => <tr key={x.kimlik}><td data-ad="Rapor"><b>{adi(x.kod)}</b></td><td data-ad="Sürüm" className="sut-dar">{x.surum}</td><td data-ad="Dönem" className="sut-dar">{x.donem}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${x.durum === 'Geri Çağrıldı' ? 'kirmizi' : x.durum === 'Yayımlandı' ? 'yesil' : durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Gerekçe">{x.gerekce || '—'}</td><td data-ad="Etkilenen Kararlar">{x.etkilenen_kararlar || '—'}</td><td data-ad="Doğru Sürüm" className="sut-dar">{x.dogru || '—'}</td><td data-ad="İşlem">
      {v.duzenler && x.durum === 'Yayımlandı' && <div className="tam">{al(`gg${x.kimlik}`, 'Geri Çağırma Gerekçesi')}{al(`ek${x.kimlik}`, 'Etkilenen Kararlar')}<button className="btn2 kucuk birincil" onClick={() => is(istek(`/rapor-yayini/${x.kimlik}/geri-cagir`, { gerekce: g[`gg${x.kimlik}`], etkilenenKararlar: g[`ek${x.kimlik}`] }), 'Rapor geri çağrıldı; dağıtım listesine bildirildi.')}>Geri Çağır</button></div>}</td></tr>)}</tbody></STablo></div>}
    <Bolum b="Hedef ve Eşik Değişiklikleri" />{v.hedefGecmisi.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th className="sut-dar">Kod</th><th className="tutar">Hedef</th><th className="tutar">Uyarı</th><th className="tutar">Kritik</th><th>Gerekçe</th><th>Yapan</th></tr></thead>
      <tbody>{v.hedefGecmisi.map((x, i) => <tr key={i}><td data-ad="Zaman" className="sut-dar">{zt(x.zaman)}</td><td data-ad="Kod" className="sut-dar"><b>{x.kod}</b></td><td data-ad="Hedef" className="tutar">{x.hedef ?? '—'}</td><td data-ad="Uyarı" className="tutar">{x.uyari_esigi ?? '—'}</td><td data-ad="Kritik" className="tutar">{x.kritik_esik ?? '—'}</td><td data-ad="Gerekçe">{x.gerekce}</td><td data-ad="Yapan">{x.ad_soyad || '—'}</td></tr>)}</tbody></STablo></div> : <Bos m="Değişiklik bulunmamaktadır." adim="Gösterge hedefi değiştirildiğinde geçmişi burada görünür." />}</details>;
}

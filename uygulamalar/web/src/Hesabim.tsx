import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek, wifiBekleAyarla, wifiBekleSecili } from './api';
import { BiyometrikGiris, IzinYonetimi } from './Izinler';
import { OnayYetkisi } from './Nitelik';
import { IkizGorevler } from './IkizGorev';
import { GorevTanimim } from './Memnuniyet';
import { STablo } from './SiraliTablo';
import { tarihSaat } from './bicim';
import { hatirlatmaAyariAc } from './Hatirlatma';
import { Bolum } from './BolumAciklama';
import { Blok } from './SiradakiAdim';
import { DogumGunum } from './OzelGunler';

/** Parola yenileme bağlantısından açılan ekran (YG-1156). Metinler G-2 parola adımıyla aynıdır. */
export function ParolaYenile({ belirtec, bitti }: { belirtec: string; bitti: () => void }) {
  const [p1, setP1] = useState(''); const [p2, setP2] = useState('');
  const [hata, setHata] = useState(''); const [tamam, setTamam] = useState(false); const [mesgul, setMesgul] = useState(false);
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); setHata(''); setMesgul(true);
    try { await istek('/kimlik/parola-yenile', { belirtec, parola: p1 }); history.replaceState(null, '', location.pathname); setTamam(true); }
    catch (x) { setHata((x as Error).message); } finally { setMesgul(false); }
  };
  return (
    <div className="ilk"><div className="ilk-kart">
      <div className="ilk-bas"><img src="/lgm_yatay_tr.png" alt="LİMİT GLOBAL MARINE" /></div>
      <div className="ilk-ic">
        {tamam ? (<>
          <h2>Parolanız Yenilenmiştir</h2>
          <div className="basari">✔ Yeni parolanızla giriş yapabilirsiniz. Girişte doğrulama kodu yine istenecektir.</div>
          <button className="btn" onClick={bitti}>Giriş Ekranına Dön</button>
        </>) : (
          <form onSubmit={(e) => void gonder(e)}>
            <h2>Yeni Parola Belirleyiniz</h2>
            <Aciklama>Parolanız en az 12 karakterden oluşmalıdır. Güvenliğiniz için, sızdırıldığı bilinen parolalar sistem tarafından kabul edilmemektedir.</Aciklama>
            <label htmlFor="y1">Parola</label>
            <input id="y1" type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />
            <Aciklama>{`${ay([...p1].length >= 12 ? '✔' : '○')} En Az 12 Karakter`}</Aciklama>
            <label htmlFor="y2">Parolayı Tekrar Giriniz</label>
            <input id="y2" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />
            {p2 && <div className="not">{p1 === p2 ? '✔ Parolalar eşleşmektedir.' : '✖ Parolalar eşleşmemektedir.'}</div>}
            {hata && <div className="hata" role="alert">{hata}</div>}
            <button className="btn" disabled={mesgul || [...p1].length < 12 || p1 !== p2}>Parolamı Yenile</button>
            <button type="button" className="btn2 kucuk gezinme" onClick={bitti}>← Giriş Ekranı</button>
          </form>
        )}
      </div>
      <div className="ilk-dip"><span className="ayrac" aria-hidden="true" /><img src="/yatonet.png" alt="YATONET 360" /></div>
    </div></div>
  );
}

interface Izin { tur: string; amac: string | null; kanal: string | null; verildi: boolean }
interface Profil { adSoyad: string; ePosta: string | null; telefon: string | null; dil: 'tr' | 'en'; kanal: string; dis: boolean; izinler: Izin[]; iletisimGecmisi: { tur: string; deger: string; baslangic: string; bitis: string }[] }

const izinAdi = (z: Izin) => z.amac ?? z.kanal ?? z.tur.replace('Özel gün – ', '');

/** A1-5 ve YG-1627: kişisel bilgiler, dil, parola, izinler. */
/** ROL-1 (CEO 11.12.2026): kişinin rolleri tek kutuda Asıl Görev, Geçici Vekil ve İkiz Görev başlıklarıyla; boş başlık gösterilmez. GMYB-T6 (CEO 21.12.2026): kutu Bugün yerine Profil sayfasındadır. */
export function RollerKutusu({ roller }: { roller: { kimlik: string; rol_adi: string; atama_turu?: string | null }[] }) {
  const gruplar: [string, string, typeof roller][] = [
    ['Asıl Görev', 'asil', roller.filter((r) => !r.atama_turu || r.atama_turu === 'Asıl' || r.atama_turu === 'Olağan')],
    ['Geçici Vekil', 'vekil', roller.filter((r) => r.atama_turu === 'Geçici Vekil')],
    ['İkiz Görev', 'ikiz', roller.filter((r) => r.atama_turu === 'İkiz Görev')],
  ];
  if (!roller.length) return null;
  return <div className="ozet roller-kutu" aria-label="Rollerim">
    {gruplar.filter(([, , l]) => l.length).map(([ad, tur, l]) => (
      <div key={tur} className={`rk-grup rk-${tur}`}>
        <div className="rk-baslik">{ad}<span className="rk-sayi">{l.length}</span></div>
        <div className="rk-liste">{l.map((r) => <span key={r.kimlik} className="rk-rol">{r.rol_adi}</span>)}</div>
      </div>))}
  </div>;
}

/** roller: LGM personeli ve muhasebe hizmeti kullanıcısında Rollerim kutusu (GMYB-T6); doğum günü kaydı rıza veren LGM personelinde (GMYB-T12). */
export function Profilim({ roller, ek }: { roller?: { kimlik: string; rol_adi: string; atama_turu?: string | null }[]; ek?: ReactNode } = {}) {
  const [p, setP] = useState<Profil | null>(null); const [wifi, setWifi] = useState(wifiBekleSecili);
  const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [ep, setEp] = useState({ yeni: '', parola: '', kod: '' }); const [tl, setTl] = useState({ yeni: '', kod: '' }); // OND-06
  const [kapat, setKapat] = useState(false); const [eski, setEski] = useState(''); const [yeni, setYeni] = useState('');
  const yukle = () => istek<Profil>('/profil').then(setP).catch((e) => setHata(e.message));
  useEffect(() => { void yukle(); }, []);
  const yap = async (f: () => Promise<unknown>, n: string) => {
    setHata(''); setNot('');
    try { await f(); setNot(n); await yukle(); } catch (e) { setHata((e as Error).message); }
  };
  if (!p) return hata ? <div className="hata" role="alert">{hata}</div> : null;
  const amac = p.izinler.filter((z) => z.amac), kanal = p.izinler.filter((z) => z.kanal), ozel = p.izinler.filter((z) => !z.amac && !z.kanal);
  const kutu = (z: Izin) => (
    <label key={izinAdi(z)} className="kutu">
      <input type="checkbox" checked={z.verildi} onChange={(e) => {
        const ver = e.target.checked;
        // İşaret anında değişir; sunucu reddederse yeniden yükleme eski haline döndürür.
        setP((o) => o && { ...o, izinler: o.izinler.map((x) => (x === z ? { ...x, verildi: ver } : x)) });
        void yap(() => istek('/profil/izin', { tur: z.tur, amac: z.amac, kanal: z.kanal, ver }), 'İzin tercihiniz kaydedilmiştir.').then(() => { void yukle(); });
      }} />
      <span>{izinAdi(z)}</span>
    </label>
  );
  // S2-034 (K28): dış kullanıcı profili üç kutudur: Bilgilerim (iletişim ve değiştirme), Tercihler (dil, bildirim kanalı, hatırlatma, dosya yükleme, izinler)
  // ve Hesap Güvenliği (parola, hatırlanan cihazlar, veri ihlali, hesabı kapatma). LGM personelinde sayfa düzeni değişmez. S2-035: seçili dil ve kanal ✓ ile gösterilir.
  if (p.dis) return (
    <div className="profil-dis">
      <h1>Profil</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {not && <div className="basari">{not}</div>}
      <Blok baslik="Bilgilerim">
      <div className="ozet"><dl>
        <dt>Ad Soyad</dt><dd>{p.adSoyad}</dd>
        <dt>E-posta</dt><dd>{p.ePosta ?? '—'}</dd>
        <dt>Cep Telefonu</dt><dd>{p.telefon ?? '—'}</dd>
      </dl></div>
      {p.iletisimGecmisi.length > 0 && <>
        <h2 className="ara">Önceki İletişim Bilgileri</h2>
        <Aciklama>Bildirimler yalnız güncel bilgilerinize gönderilir; önceki bilgiler geçmiş kayıtlarda kanıt olarak korunur.</Aciklama>
        {p.iletisimGecmisi.map((x) => <div key={`${x.tur}${x.deger}${x.bitis}`}>{x.tur}: {x.deger} · {x.baslangic} – {x.bitis}</div>)}
      </>}
      <h2 className="ara">E-posta Değiştir</h2>
      <div className="yan"><label htmlFor="ep-y">Yeni E-posta</label><input required id="ep-y" type="email" value={ep.yeni} onChange={(e) => setEp({ ...ep, yeni: e.target.value })} />
      <label htmlFor="ep-p">Parolanız</label><input id="ep-p" type="password" value={ep.parola} onChange={(e) => setEp({ ...ep, parola: e.target.value })} /></div>
      <button className="btn2 birincil" aria-label="E-posta İçin Kod Gönder" disabled={!ep.yeni} onClick={() => void yap(() => istek('/profil/eposta-talep', { yeni: ep.yeni, parola: ep.parola }), 'Doğrulama kodu yeni adresinize gönderildi.')}>Kod Gönder</button>
      <label htmlFor="ep-k">Doğrulama Kodu</label><input id="ep-k" inputMode="numeric" value={ep.kod} onChange={(e) => setEp({ ...ep, kod: e.target.value })} />
      <button className="btn2 evet" aria-label="E-posta Kodunu Doğrula" disabled={ep.kod.length !== 6} onClick={() => void yap(() => istek('/profil/eposta-onay', { kod: ep.kod }), 'E-posta adresiniz değiştirildi.')}>Doğrula</button>
      {p.dis && <>{/* OND-06: dış kullanıcı telefonunu SMS koduyla değiştirir; telefonla giriş yapıyorsa kullanıcı adı da güncellenir */}
        <h2 className="ara">Cep Telefonu Değiştir</h2>
        <div className="yan"><label htmlFor="tl-y">Yeni Cep Telefonu</label><input id="tl-y" type="tel" placeholder="+90 5xx xxx xx xx" value={tl.yeni} onChange={(e) => setTl({ ...tl, yeni: e.target.value })} /></div>
        <button className="btn2 birincil" aria-label="Telefon İçin Kod Gönder" disabled={!tl.yeni.trim()} onClick={() => void yap(() => istek('/profil/telefon-talep', { yeni: tl.yeni }), 'Doğrulama kodu yeni numaranıza SMS ile gönderildi.')}>Kod Gönder</button>
        <label htmlFor="tl-k">SMS Kodu</label><input id="tl-k" inputMode="numeric" value={tl.kod} onChange={(e) => setTl({ ...tl, kod: e.target.value })} />
        <button className="btn2 evet" aria-label="Telefon Kodunu Doğrula" disabled={tl.kod.length !== 6} onClick={() => void yap(() => istek('/profil/telefon-onay', { kod: tl.kod }).then(() => setTl({ yeni: '', kod: '' })), 'Cep telefonunuz değiştirildi. Telefonla giriş yapıyorsanız bundan sonra yeni numaranızı kullanınız.')}>Doğrula</button>
      </>}
      </Blok>
      <Blok baslik="Tercihler">
      <h2 className="ara">Dil</h2>
      <div className="satir2">
        {(['tr', 'en'] as const).map((d) => (
          <button key={d} type="button" aria-pressed={p.dil === d} className={`secenek orta${p.dil === d ? ' secili-kart' : ''}`} onClick={() => void yap(() => istek('/profil/dil', { dil: d }).then((r) => { setTimeout(() => location.reload(), 700); return r; }), 'Dil tercihiniz kaydedilmiştir.')}><b>{p.dil === d && <span aria-hidden="true">✓ </span>}{d === 'tr' ? 'Türkçe' : 'English'}</b></button>
        ))}
      </div>

      {p.dis && (<>
        <h2 className="ara">Bildirim Kanalı</h2>
        <Aciklama>İş bildirimleriniz seçtiğiniz kanaldan iletilir; bu bildirimler kapatılamaz. Onay kodları her zaman SMS ile gönderilir.</Aciklama>
        <div className="satir2">
          {['E-posta', 'SMS', 'WhatsApp'].map((k) => (
            <button key={k} type="button" aria-pressed={p.kanal === k} className={`secenek orta${p.kanal === k ? ' secili-kart' : ''}`} onClick={() => void yap(() => istek('/profil/kanal', { kanal: k }), 'Kanal tercihiniz kaydedilmiştir.')}><b>{p.kanal === k && <span aria-hidden="true">✓ </span>}{k}</b></button>
          ))}
        </div>
      </>)}

      <h2 className="ara">Hatırlatma</h2>{/* CEO 16.12.2026 */}
      <Aciklama>Süresi yaklaşan işleriniz ve toplantılarınız ekranın ortasında hatırlatılır. Hatırlatmayı kapatabilir, toplantıdan ve işin son tarihinden ne kadar önce hatırlatılacağını seçebilirsiniz.</Aciklama>
      <button type="button" className="btn2" onClick={hatirlatmaAyariAc}>Hatırlatma Ayarları</button>

      <h2 className="ara">Dosya Yükleme</h2>{/* YG-496 */}
      <label className="kutu"><input type="checkbox" checked={wifi} onChange={(e) => { wifiBekleAyarla(e.target.checked); setWifi(e.target.checked); }} /><span>Büyük dosyaları mobil veride gönderme; Wi-Fi bağlantısını bekle</span></label>
      <Aciklama>Bu tercih yalnız bu cihazda geçerlidir. Kesilen yükleme, aynı dosya yeniden seçildiğinde kaldığı yerden sürer.</Aciklama>

      {(p.dis ? p.izinler.length > 0 : ozel.length > 0) && (<>
        <h2 className="ara">İzinlerim</h2>
        <Aciklama>Bu izinler isteğe bağlıdır; dilediğiniz an tek adımda geri alabilirsiniz.</Aciklama>
        {ozel.map(kutu)}
        {/* CEO 14.12.2026: pazarlama amaçları ve ticari ileti kanalları yalnız dış kullanıcılar içindir (YG-1207, YG-1208); personelde özel gün rızaları kalır. */}
        {p.dis && amac.length > 0 && <label>İşleme Amaçları</label>}{p.dis && amac.map(kutu)}
        {p.dis && kanal.length > 0 && <label>Ticari İleti Kanalları</label>}
        {p.dis && kanal.length > 0 && <div className="kanallar">{kanal.map(kutu)}</div>}
      </>)}

        <IzinYonetimi gomulu />{/* MB-2: kamera ve konum izni */}
      </Blok>
      <Blok baslik="Hesap Güvenliği">
      <h2 className="ara">Parola Değiştir</h2>
      <form className="dar-form" onSubmit={(e) => { e.preventDefault(); void yap(async () => { await istek('/kimlik/parola', { eski, yeni }); setEski(''); setYeni(''); }, 'Parolanız değiştirilmiştir.'); }}>
        <label htmlFor="pe">Mevcut Parola</label>
        <input required id="pe" type="password" autoComplete="current-password" value={eski} onChange={(e) => setEski(e.target.value)} />
        <label htmlFor="py">Yeni Parola</label>
        <input id="py" type="password" autoComplete="new-password" value={yeni} onChange={(e) => setYeni(e.target.value)} />
        <Aciklama>{`${ay([...yeni].length >= 12 ? '✔' : '○')} En Az 12 Karakter`}</Aciklama>
        <button className="btn" disabled={!eski || [...yeni].length < 12}>Parolamı Değiştir</button>
        <Aciklama>Parola değişince hatırlanan cihazlar da unutulur; bu cihazlarda yeniden doğrulama kodu sorulur.</Aciklama>
      </form>
        <HatirlananCihazlar />{/* BH-1 */}<BiyometrikGiris />{/* YG-505 */}
      {/* EKSD-22 (CEO 22.12.2026): dış kullanıcıda Veri İhlali Bildir üst çubukta değil, Profil ve Yardım sayfalarındadır; aynı bildirim penceresini açar. */}
      {p.dis && <>
        <h2 className="ara">Veri İhlali Bildir</h2>
        <Aciklama>Kişisel verilerinizin izinsiz görüldüğünü, kaybolduğunu veya değiştirildiğini düşünüyorsanız bildiriniz; bildiriminiz Bilgi İşlem Uzmanı ile Hukuk, Risk ve Uyum Direktörüne iletilir.</Aciklama>
        <button type="button" className="btn2 ertele" onClick={() => window.dispatchEvent(new Event('ihlal-ac'))}>Veri İhlali Bildir</button>
      </>}
      {ek}
      {p.dis && <>
        <h2 className="ara">Hesabımı Kapat</h2>
        <Aciklama>Hesabınız kapatılır; dosya kayıtları yasal saklama süresince korunur.</Aciklama>
        <label className="kutu"><input type="checkbox" checked={kapat} onChange={(e) => setKapat(e.target.checked)} /><span>Hesabımın kapatılacağını anladım.</span></label>
        <button className="btn hayir" disabled={!kapat} onClick={() => void yap(() => istek('/hesabim/kapatma-talebi', { onay: true }).then(() => { window.location.reload(); }), 'Hesabınız kapatıldı.')}>Hesabımı Kapat</button>
      </>}
      </Blok>
    </div>
  );
  return (
    <>
      <h1>Profil</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {not && <div className="basari">{not}</div>}
      <div className="ozet"><dl>
        <dt>Ad Soyad</dt><dd>{p.adSoyad}</dd>
        <dt>E-posta</dt><dd>{p.ePosta ?? '—'}</dd>
        <dt>Cep Telefonu</dt><dd>{p.telefon ?? '—'}</dd>
      </dl></div>
      {roller && roller.length > 0 && <><Bolum b="Rollerim" /><RollerKutusu roller={roller} /></>}
      {!p.dis && <DogumGunum />}{/* EKSD-43 (CEO 22.12.2026): personel bölümleri dış kullanıcıda istek atılmadan gizlenir */}
      {p.iletisimGecmisi.length > 0 && <>
        <h2 className="ara">Önceki İletişim Bilgileri</h2>
        <Aciklama>Bildirimler yalnız güncel bilgilerinize gönderilir; önceki bilgiler geçmiş kayıtlarda kanıt olarak korunur.</Aciklama>
        {p.iletisimGecmisi.map((x) => <div key={`${x.tur}${x.deger}${x.bitis}`}>{x.tur}: {x.deger} · {x.baslangic} – {x.bitis}</div>)}
      </>}

      <h2 className="ara">Dil</h2>
      <div className="satir2">
        {(['tr', 'en'] as const).map((d) => (
          <button key={d} type="button" aria-pressed={p.dil === d} className={`secenek orta${p.dil === d ? ' secili-kart' : ''}`} onClick={() => void yap(() => istek('/profil/dil', { dil: d }).then((r) => { setTimeout(() => location.reload(), 700); return r; }), 'Dil tercihiniz kaydedilmiştir.')}><b>{p.dil === d && <span aria-hidden="true">✓ </span>}{d === 'tr' ? 'Türkçe' : 'English'}</b></button>
        ))}
      </div>

      {p.dis && (<>
        <h2 className="ara">Bildirim Kanalı</h2>
        <Aciklama>İş bildirimleriniz seçtiğiniz kanaldan iletilir; bu bildirimler kapatılamaz. Onay kodları her zaman SMS ile gönderilir.</Aciklama>
        <div className="satir2">
          {['E-posta', 'SMS', 'WhatsApp'].map((k) => (
            <button key={k} type="button" aria-pressed={p.kanal === k} className={`secenek orta${p.kanal === k ? ' secili-kart' : ''}`} onClick={() => void yap(() => istek('/profil/kanal', { kanal: k }), 'Kanal tercihiniz kaydedilmiştir.')}><b>{p.kanal === k && <span aria-hidden="true">✓ </span>}{k}</b></button>
          ))}
        </div>
      </>)}

      <h2 className="ara">Hatırlatma</h2>{/* CEO 16.12.2026 */}
      <Aciklama>Süresi yaklaşan işleriniz ve toplantılarınız ekranın ortasında hatırlatılır. Hatırlatmayı kapatabilir, toplantıdan ve işin son tarihinden ne kadar önce hatırlatılacağını seçebilirsiniz.</Aciklama>
      <button type="button" className="btn2" onClick={hatirlatmaAyariAc}>Hatırlatma Ayarları</button>

      <h2 className="ara">Dosya Yükleme</h2>{/* YG-496 */}
      <label className="kutu"><input type="checkbox" checked={wifi} onChange={(e) => { wifiBekleAyarla(e.target.checked); setWifi(e.target.checked); }} /><span>Büyük dosyaları mobil veride gönderme; Wi-Fi bağlantısını bekle</span></label>
      <Aciklama>Bu tercih yalnız bu cihazda geçerlidir. Kesilen yükleme, aynı dosya yeniden seçildiğinde kaldığı yerden sürer.</Aciklama>

      {(p.dis ? p.izinler.length > 0 : ozel.length > 0) && (<>
        <h2 className="ara">İzinlerim</h2>
        <Aciklama>Bu izinler isteğe bağlıdır; dilediğiniz an tek adımda geri alabilirsiniz.</Aciklama>
        {ozel.map(kutu)}
        {/* CEO 14.12.2026: pazarlama amaçları ve ticari ileti kanalları yalnız dış kullanıcılar içindir (YG-1207, YG-1208); personelde özel gün rızaları kalır. */}
        {p.dis && amac.length > 0 && <label>İşleme Amaçları</label>}{p.dis && amac.map(kutu)}
        {p.dis && kanal.length > 0 && <label>Ticari İleti Kanalları</label>}
        {p.dis && kanal.length > 0 && <div className="kanallar">{kanal.map(kutu)}</div>}
      </>)}

      {/* EKSD-22 (CEO 22.12.2026): dış kullanıcıda Veri İhlali Bildir üst çubukta değil, Profil ve Yardım sayfalarındadır; aynı bildirim penceresini açar. */}
      {p.dis && <>
        <h2 className="ara">Veri İhlali Bildir</h2>
        <Aciklama>Kişisel verilerinizin izinsiz görüldüğünü, kaybolduğunu veya değiştirildiğini düşünüyorsanız bildiriniz; bildiriminiz Bilgi İşlem Uzmanı ile Hukuk, Risk ve Uyum Direktörüne iletilir.</Aciklama>
        <button type="button" className="btn2 ertele" onClick={() => window.dispatchEvent(new Event('ihlal-ac'))}>Veri İhlali Bildir</button>
      </>}
      {ek}
      {p.dis && <>
        <h2 className="ara">Hesabımı Kapat</h2>
        <Aciklama>Hesabınız kapatılır; dosya kayıtları yasal saklama süresince korunur.</Aciklama>
        <label className="kutu"><input type="checkbox" checked={kapat} onChange={(e) => setKapat(e.target.checked)} /><span>Hesabımın kapatılacağını anladım.</span></label>
        <button className="btn hayir" disabled={!kapat} onClick={() => void yap(() => istek('/hesabim/kapatma-talebi', { onay: true }).then(() => { window.location.reload(); }), 'Hesabınız kapatıldı.')}>Hesabımı Kapat</button>
      </>}
      <h2 className="ara">E-posta Değiştir</h2>
      <div className="yan"><label htmlFor="ep-y">Yeni E-posta</label><input required id="ep-y" type="email" value={ep.yeni} onChange={(e) => setEp({ ...ep, yeni: e.target.value })} />
      <label htmlFor="ep-p">Parolanız</label><input id="ep-p" type="password" value={ep.parola} onChange={(e) => setEp({ ...ep, parola: e.target.value })} /></div>
      <button className="btn2 birincil" aria-label="E-posta İçin Kod Gönder" disabled={!ep.yeni} onClick={() => void yap(() => istek('/profil/eposta-talep', { yeni: ep.yeni, parola: ep.parola }), 'Doğrulama kodu yeni adresinize gönderildi.')}>Kod Gönder</button>
      <label htmlFor="ep-k">Doğrulama Kodu</label><input id="ep-k" inputMode="numeric" value={ep.kod} onChange={(e) => setEp({ ...ep, kod: e.target.value })} />
      <button className="btn2 evet" aria-label="E-posta Kodunu Doğrula" disabled={ep.kod.length !== 6} onClick={() => void yap(() => istek('/profil/eposta-onay', { kod: ep.kod }), 'E-posta adresiniz değiştirildi.')}>Doğrula</button>
      {p.dis && <>{/* OND-06: dış kullanıcı telefonunu SMS koduyla değiştirir; telefonla giriş yapıyorsa kullanıcı adı da güncellenir */}
        <h2 className="ara">Cep Telefonu Değiştir</h2>
        <div className="yan"><label htmlFor="tl-y">Yeni Cep Telefonu</label><input id="tl-y" type="tel" placeholder="+90 5xx xxx xx xx" value={tl.yeni} onChange={(e) => setTl({ ...tl, yeni: e.target.value })} /></div>
        <button className="btn2 birincil" aria-label="Telefon İçin Kod Gönder" disabled={!tl.yeni.trim()} onClick={() => void yap(() => istek('/profil/telefon-talep', { yeni: tl.yeni }), 'Doğrulama kodu yeni numaranıza SMS ile gönderildi.')}>Kod Gönder</button>
        <label htmlFor="tl-k">SMS Kodu</label><input id="tl-k" inputMode="numeric" value={tl.kod} onChange={(e) => setTl({ ...tl, kod: e.target.value })} />
        <button className="btn2 evet" aria-label="Telefon Kodunu Doğrula" disabled={tl.kod.length !== 6} onClick={() => void yap(() => istek('/profil/telefon-onay', { kod: tl.kod }).then(() => setTl({ yeni: '', kod: '' })), 'Cep telefonunuz değiştirildi. Telefonla giriş yapıyorsanız bundan sonra yeni numaranızı kullanınız.')}>Doğrula</button>
      </>}
      <h2 className="ara">Parola Değiştir</h2>
      <form className="dar-form" onSubmit={(e) => { e.preventDefault(); void yap(async () => { await istek('/kimlik/parola', { eski, yeni }); setEski(''); setYeni(''); }, 'Parolanız değiştirilmiştir.'); }}>
        <label htmlFor="pe">Mevcut Parola</label>
        <input required id="pe" type="password" autoComplete="current-password" value={eski} onChange={(e) => setEski(e.target.value)} />
        <label htmlFor="py">Yeni Parola</label>
        <input id="py" type="password" autoComplete="new-password" value={yeni} onChange={(e) => setYeni(e.target.value)} />
        <Aciklama>{`${ay([...yeni].length >= 12 ? '✔' : '○')} En Az 12 Karakter`}</Aciklama>
        <button className="btn" disabled={!eski || [...yeni].length < 12}>Parolamı Değiştir</button>
        <Aciklama>Parola değişince hatırlanan cihazlar da unutulur; bu cihazlarda yeniden doğrulama kodu sorulur.</Aciklama>
      </form>
      <HatirlananCihazlar />{/* BH-1 */}
      {!p.dis && <GorevTanimim />}{/* YG-1627: LGM personelinde Görev Tanımım */}
      <IzinYonetimi />{/* MB-2: kamera ve konum izni */}<BiyometrikGiris />{/* YG-505 */}
      {!p.dis && <OnayYetkisi />}{/* YAP-2 */}
      {!p.dis && <IkizGorevler />}{/* ROL-1 */}{/* CEO 14.12.2026: Şirket Bilgileri ve LGM Banka Hesapları Sistem Ayarları ve Parametreler sayfasında */}
    </>
  );
}

/** BH-1 (CEO 14.12.2026): "Bu cihazı 30 gün hatırla" ile hatırlanan cihazlar; kullanıcı tek tek veya hepsini unutturur. */
function HatirlananCihazlar() {
  const [l, setL] = useState<{ kimlik: string; olusturma_zamani: string; son_kullanim_zamani: string | null; son_gecerlilik: string; kaynak_adres: string | null }[] | null>(null);
  const [m, setM] = useState('');
  const yk = () => istek<NonNullable<typeof l>>('/kimlik/hatirlanan-cihazlar').then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, []);
  const unut = (kimlik?: string) => void istek<{ iptal: number }>('/kimlik/hatirlanan-cihazlar/unut', kimlik ? { kimlik } : {}).then((x) => { setM(x.iptal ? 'Cihaz unutuldu; o cihazda yeniden doğrulama kodu sorulur.' : 'Hatırlanan cihaz yok.'); return yk(); }).catch((e: Error) => setM(e.message));
  if (!l) return null;
  return <>
    <h2 className="ara">Hatırlanan Cihazlar</h2>
    <Aciklama>Girişte “Bu cihazı 30 gün hatırla” işaretlenen cihazlarda yalnız parola sorulur. Tanımadığınız bir cihaz görürseniz unutturunuz ve parolanızı değiştiriniz.</Aciklama>
    {m && <div className="not" role="status">{m}</div>}
    {l.length === 0 ? <div className="not">Hatırlanan cihaz yok.</div> : <>
      <div className="tablo"><STablo className="kartli"><thead><tr><th>Hatırlama Tarihi</th><th>Son Kullanım</th><th>Geçerlilik Sonu</th><th>Adres</th><th /></tr></thead>
        <tbody>{l.map((c) => <tr key={c.kimlik}>
          <td data-ad="Hatırlama Tarihi">{tarihSaat(c.olusturma_zamani)}</td>
          <td data-ad="Son Kullanım">{c.son_kullanim_zamani ? tarihSaat(c.son_kullanim_zamani) : '—'}</td>
          <td data-ad="Geçerlilik Sonu">{tarihSaat(c.son_gecerlilik)}</td>
          <td data-ad="Adres">{c.kaynak_adres ?? '—'}</td>
          <td><button type="button" className="btn2 kucuk hayir" onClick={() => unut(c.kimlik)}>Unut</button></td>
        </tr>)}</tbody></STablo></div>
      <button type="button" className="btn2 hayir" onClick={() => unut()}>Tüm Cihazları Unut</button>
    </>}
  </>;
}

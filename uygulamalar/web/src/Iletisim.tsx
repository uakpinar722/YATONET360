import { useEffect, useState, type FormEvent } from 'react';
import { Aciklama, ay } from './Aciklama';
import { STablo } from './SiraliTablo';
import { Bos } from './Bos';
import { istek } from './api';
import { belgeYukle } from './Kalite';
import { Bolum } from './BolumAciklama';
import { tarihSaat, dosyaEt } from './bicim';
import { DosyaYazismasi } from './DosyaYazismasi';

// CEO 14.12.2026: alıcı listesi roldür; parantezde rolü o sırada yürüten personel. Yürüteni olmayan rol en altta, seçilemez.
interface Kisi { rol: string; kimlik: string | null; ad_soyad: string | null }
interface Mesaj { kimlik: string; zaman: string; metin: string; okunma_zamani: string | null; benden: boolean; gonderen: string; alici: string; karsi: string }
interface Yayim { kimlik: string; baslik: string; zorunlu: boolean; kapsam: string; durum: string; yayim_zamani: string; okuyan: number; hedef: number }
const saat = (s: string) => tarihSaat(s);
const KAPSAM_AD: Record<string, string> = { LGM: 'LGM Personeli', Dış: 'Dış Kullanıcılar', Tümü: 'Tümü' };

/** OND-03/04: dış kullanıcının Mesajlar sayfası: bağlı olduğu dosyalar ve seçilen dosyanın Dosya Yazışması (okuma, yanıt, soru). */
export const YAZISMA_DOSYA = 'yatonet_yazisma_dosya';
function DisMesajlar({ yenile }: { yenile: () => void }) {
  const [l, setL] = useState<{ dosya: string; dosya_no: string; yat_adi: string; son_zaman: string | null; okunmamis: number }[] | null>(null);
  const [secili, setSecili] = useState(() => { try { const x = sessionStorage.getItem(YAZISMA_DOSYA) ?? ''; sessionStorage.removeItem(YAZISMA_DOSYA); return x; } catch { return ''; } });
  useEffect(() => { void istek<NonNullable<typeof l>>('/mesaj/dis-yazismalar').then((x) => { setL(x); if (!secili && x.length === 1) setSecili(x[0]!.dosya); }).catch(() => setL([])); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (secili) { const t = setTimeout(yenile, 800); return () => clearTimeout(t); } return undefined; }, [secili]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l) return <h1>Mesajlar</h1>;
  return <><h1>Mesajlar</h1><Bolum b="Dosya Yazışmalarım" />
    {l.length === 0 ? <Bos m="Yazışma yapılabilecek dosyanız bulunmamaktadır." adim="Dosyanız açıldığında veya size iş emri verildiğinde dosyanın yazışması burada görünür." />
      : <>{l.length > 1 && <Aciklama>Yazışmasını açmak istediğiniz dosyayı seçiniz.</Aciklama>}
        {l.map((x) => <button key={x.dosya} type="button" className={`secenek orta${secili === x.dosya ? ' secili-kart' : ''}`} onClick={() => setSecili(x.dosya)}><b>{dosyaEt(x.dosya_no, x.yat_adi)}</b>{x.okunmamis > 0 && <em className="rozet kirmizi">{x.okunmamis} yeni</em>}<span>{x.son_zaman ? `Son mesaj: ${saat(x.son_zaman)}` : 'Henüz mesaj yok'}</span></button>)}
        {secili && <DosyaYazismasi key={secili} id={secili} />}</>}
  </>;
}

/** YG-1663: İç Mesaj LGM personeli içindir; mesaj silinmez, düzeltilmez. Dosya Yazışması dosya modülüyle gelir. */
export function Mesajlar({ lgm, yenile }: { lgm: boolean; yenile: () => void }) {
  const [kisiler, setKisiler] = useState<Kisi[]>([]); const [liste, setListe] = useState<Mesaj[]>([]);
  const [secili, setSecili] = useState(''); const [satir, setSatir] = useState(''); const [metin, setMetin] = useState(''); const [hata, setHata] = useState('');
  const yukle = () => istek<Mesaj[]>('/mesaj/ic').then(setListe).catch((e) => setHata(e.message));
  useEffect(() => { if (lgm) { void istek<Kisi[]>('/mesaj/kisiler').then(setKisiler).catch((e) => setHata(e.message)); void yukle(); } }, [lgm]);
  useEffect(() => {
    if (!secili || !liste.some((m) => m.karsi === secili && !m.benden && !m.okunma_zamani)) return;
    void istek('/mesaj/ic/okundu', { karsi: secili }).then(() => { yenile(); return yukle(); }).catch((e) => setHata(e.message));
  }, [secili, liste]);
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); setHata('');
    try { await istek('/mesaj/ic', { alici: secili, metin }); setMetin(''); await yukle(); } catch (x) { setHata((x as Error).message); }
  };
  if (!lgm) return <DisMesajlar yenile={yenile} />;
  const konusma = liste.filter((m) => m.karsi === secili).reverse();
  const karsilar = [...new Set(liste.map((m) => m.karsi))];
  const ad = (k: string) => kisiler.find((x) => x.kimlik === k)?.ad_soyad ?? liste.find((m) => m.karsi === k && !m.benden)?.gonderen ?? liste.find((m) => m.karsi === k)?.alici ?? '';
  return (
    <>
      <h1>Mesajlar</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      <Bolum b="İç Mesaj" />
      {karsilar.map((k) => {
        const n = liste.filter((m) => m.karsi === k && !m.benden && !m.okunma_zamani).length;
        return <button key={k} type="button" className={`secenek orta${secili === k ? ' secili-kart' : ''}`} onClick={() => { setSecili(k); const x = kisiler.find((z) => z.kimlik === k); setSatir(x ? `${x.rol}|${k}` : ''); }}><b>{ad(k)}</b>{n > 0 && <em className="sayi">{n}</em>}</button>;
      })}
      <form className="ozet" onSubmit={(e) => void gonder(e)}>
        <label htmlFor="m-k">Kime</label>
        <select required id="m-k" value={satir} onChange={(e) => { setSatir(e.target.value); setSecili(e.target.value.split('|')[1] ?? ''); }}><option value="">Seçiniz</option>{kisiler.map((k) => <option key={`${k.rol}|${k.kimlik ?? ''}`} value={`${k.rol}|${k.kimlik ?? ''}`} disabled={!k.kimlik}>{k.rol} ({k.ad_soyad ?? 'Atanmamış'})</option>)}</select>
        {konusma.map((m) => <div key={m.kimlik} className="not"><b>{m.benden ? 'Siz' : m.gonderen}</b> · {saat(m.zaman)}{m.benden && m.okunma_zamani ? ' · Okundu' : ''}<br />{m.metin}</div>)}
        <label htmlFor="m-m">Mesaj</label>
        <textarea required id="m-m" rows={3} maxLength={4000} value={metin} onChange={(e) => setMetin(e.target.value)} />
        <Aciklama>Acil durumlarda lütfen Acil Durum düğmesini kullanınız. Gönderilen mesaj silinemez ve düzeltilemez.</Aciklama>
        <button className="btn" disabled={!secili || !metin.trim()}>Gönder</button>
      </form>
    </>
  );
}

/** YG-560, YG-561: LGM içi duyuruyu Müdür ve üstü yayımlar; dış kapsamlı duyuru bir üst kademenin onayına gider; CEO onaysızdır. SNR-K1: Uzman taslağı Direktörün onayına gönderir. SNR-K4: Uzmanın dış duyurusu Direktörden sonra Genel Müdür Yardımcısının onayına gider. */
export function DuyuruYayimla() {
  const [yetki, setYetki] = useState<{ kapsamlar: string[]; onaysiz: string[]; onaylayan?: string; disOnaylayan?: string } | null>(null); const [liste, setListe] = useState<Yayim[]>([]);
  const [baslik, setBaslik] = useState(''); const [govde, setGovde] = useState(''); const [kapsam, setKapsam] = useState(''); const [zorunlu, setZorunlu] = useState(false); const [bitis, setBitis] = useState('');
  const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [dTur, setDTur] = useState('Genel'); const [dTurAciklama, setDTurAciklama] = useState(''); // YG-563
  const [hedef, setHedef] = useState<{ gruplar: string[]; roller: string[]; birimler: string[]; bolgeler: string[] }>({ gruplar: [], roller: [], birimler: [], bolgeler: [] }); // YG-560
  const [yb, setYb] = useState(''); const [bEn, setBEn] = useState(''); const [gEn, setGEn] = useState('');
  // CEO 11.12.2026: dil başta seçilir; tek dilde yazılan metin öbür dile otomatik çevrilir, kişi kontrol edip düzeltir.
  const [dil, setDil] = useState<'TR' | 'EN' | 'İkisi'>('TR'); const [cevriliyor, setCevriliyor] = useState(''); const [ceviriHata, setCeviriHata] = useState('');
  const cevir = async (metin: string, hedef: 'TR' | 'EN', yaz: (x: string) => void, alan: string) => {
    if (!metin.trim()) return; setCevriliyor(alan); setCeviriHata('');
    try { yaz((await istek<{ ceviri: string }>('/yz/ceviri', { metin, hedef, baglam: 'duyuru' })).ceviri); } catch (e) { setCeviriHata(`Otomatik çeviri yapılamadı: ${(e as Error).message} Çeviriyi elle yazınız.`); } finally { setCevriliyor(''); }
  };
  const [ek, setEk] = useState<File | null>(null); // YG-560
  const [secenek, setSecenek] = useState<{ gruplar: string[]; roller: string[]; birimler: string[]; bolgeler: string[] }>({ gruplar: [], roller: [], birimler: [], bolgeler: [] });
  const yukle = () => istek<Yayim[]>('/duyuru/yayimlarim').then(setListe).catch((e) => setHata(e.message));
  useEffect(() => { void istek<{ kapsamlar: string[]; onaysiz: string[]; onaylayan?: string; disOnaylayan?: string; gruplar?: string[]; roller?: string[]; birimler?: string[]; bolgeler?: string[] }>('/duyuru/yetkim').then((y) => { setYetki(y); setKapsam(y.kapsamlar[0] ?? ''); setSecenek({ gruplar: y.gruplar ?? [], roller: y.roller ?? [], birimler: y.birimler ?? [], bolgeler: y.bolgeler ?? [] }); }).catch((e) => setHata(e.message)); void yukle(); }, []);
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); setHata(''); setNot('');
    try {
      const r = await istek<{ kimlik: string; durum: string }>('/duyuru', { baslik, govde, kapsam, zorunlu, bitis: bitis || undefined, tur: dTur, turAciklamasi: dTur === 'Diğer' ? dTurAciklama : undefined, hedefGruplar: hedef.gruplar, hedefRoller: hedef.roller, hedefBirimler: hedef.birimler, hedefBolgeler: hedef.bolgeler, yayinBaslangic: yb || undefined, baslikEn: bEn || undefined, govdeEn: gEn || undefined });
      if (ek) await istek(`/duyuru/${r.kimlik}/ek`, { belge: await belgeYukle(ek, 'Duyuru', r.kimlik) });
      setNot(r.durum === 'Yayında' ? 'Duyuru yayımlanmıştır.' : 'Duyuru onaya gönderilmiştir.');
      setBaslik(''); setGovde(''); setZorunlu(false); setBitis(''); setDTur('Genel'); setHedef({ gruplar: [], roller: [], birimler: [], bolgeler: [] }); setYb(''); setBEn(''); setGEn(''); await yukle();
    } catch (x) { setHata((x as Error).message); }
  };
  return (
    <>
      <h1>Duyuru Yayımla</h1>
      {hata && <div className="hata" role="alert">{hata}</div>}
      {not && <div className="basari">{not}</div>}
      {yetki && yetki.kapsamlar.length === 0 && <Bos m="Duyuru hazırlama yetkiniz bulunmamaktadır." adim="Duyuruyu Uzman ve üstü roller hazırlar; duyuru isteğinizi bağlı olduğunuz yöneticiye iletiniz." />}
      {yetki && yetki.kapsamlar.length > 0 && (
        <form className="ozet" onSubmit={(e) => void gonder(e)}>
          <fieldset className="dil-secimi"><legend>Duyuru Dili</legend>
            {([['TR', 'Türkçe'], ['EN', 'İngilizce'], ['İkisi', 'Türkçe ve İngilizce']] as const).map(([d, et]) => <label key={d} className={dil === d ? 'ds-oge secili' : 'ds-oge'}><input type="radio" name="d-dil" checked={dil === d} onChange={() => setDil(d)} />{et}</label>)}
          </fieldset>
          {dil !== 'İkisi' && <Aciklama>{`${ay(dil === 'TR' ? 'Türkçe yazdığınız metin İngilizceye' : 'İngilizce yazdığınız metin Türkçeye')} otomatik çevrilir; yayımlamadan önce çeviriyi kontrol ediniz.`}</Aciklama>}
          <div className={dil === 'EN' ? 'dil-bloklari ters' : 'dil-bloklari'}>
          <div className={dil === 'EN' ? 'dil-blok ceviri' : 'dil-blok'}>
            <div className="db-baslik">Türkçe{dil === 'EN' && <span className="rozet sari">Otomatik Çeviri · Kontrol Ediniz</span>}</div>
            <label htmlFor="d-b">Başlık</label>
            <input required id="d-b" value={baslik} onChange={(e) => setBaslik(e.target.value)} onBlur={() => { if (dil === 'TR') void cevir(baslik, 'EN', setBEn, 'bEn'); }} />
            <label htmlFor="d-g">Metin</label>
            <textarea id="d-g" rows={4} value={govde} onChange={(e) => setGovde(e.target.value)} onBlur={() => { if (dil === 'TR') void cevir(govde, 'EN', setGEn, 'gEn'); }} />
          </div>
          <div className={dil === 'TR' ? 'dil-blok ceviri' : 'dil-blok'}>
            <div className="db-baslik">İngilizce{dil === 'TR' && <span className="rozet sari">Otomatik Çeviri · Kontrol Ediniz</span>}</div>
            <label htmlFor="d-be">İngilizce Başlık</label>
            <input id="d-be" value={bEn} onChange={(e) => setBEn(e.target.value)} onBlur={() => { if (dil === 'EN') void cevir(bEn, 'TR', setBaslik, 'baslik'); }} />
            <label htmlFor="d-ge">İngilizce Metin</label>
            <textarea id="d-ge" rows={4} value={gEn} onChange={(e) => setGEn(e.target.value)} onBlur={() => { if (dil === 'EN') void cevir(gEn, 'TR', setGovde, 'govde'); }} />
          </div>
          </div>
          {cevriliyor && <div className="not" role="status">Çevriliyor…</div>}{ceviriHata && <div className="uyari" role="alert">{ceviriHata}</div>}
          {/* CEO 14.12.2026: kısa alanlar yan yana */}
          <div className="yan"><label htmlFor="d-t">Duyuru Türü</label>
          <select id="d-t" value={dTur} onChange={(e) => setDTur(e.target.value)}><option value="Genel">Genel Duyuru</option><option value="Özel Gün">Özel Gün Kutlaması</option><option value="Diğer">Diğer</option></select>
          <label htmlFor="d-k">Hedef Kitle</label>
          <select id="d-k" value={kapsam} onChange={(e) => setKapsam(e.target.value)}>{yetki.kapsamlar.map((k) => <option key={k} value={k}>{KAPSAM_AD[k]}</option>)}</select></div>
          {dTur === 'Diğer' && <><label htmlFor="d-ta">Duyuru Türü Açıklaması</label><input required id="d-ta" maxLength={120} value={dTurAciklama} onChange={(e) => setDTurAciklama(e.target.value)} placeholder="Duyurunun türünü yazınız" /></>}{/* CEO 11.12.2026 */}
          <div className="not">{yetki.onaysiz.includes(kapsam) ? 'Bu duyuru doğrudan yayımlanır.' : yetki.onaylayan ? `Bu duyuru ${(kapsam !== 'LGM' && yetki.disOnaylayan) || yetki.onaylayan} onayladıktan sonra yayımlanır. Onaya Gönder ile iletiniz; sonucu Duyurularım tablosunda izleyiniz.` : 'Bu duyuru bir üst kademenin onayından sonra yayımlanır.'}</div>
          {([['gruplar', 'Kullanıcı Grubu'], ['roller', 'Rol'], ['birimler', 'Birim'], ['bolgeler', 'Bölge (Yalnız Kuruluş Kullanıcıları)']] as const).map(([k, l]) => secenek[k].length > 0 && <div key={k}>
            <CokluSecim kimlik={`d-h-${k}`} baslik={`Hedef ${l} (Seçilmezse Tümü)`} secenekler={secenek[k]} secili={hedef[k]} degis={(l2) => setHedef({ ...hedef, [k]: l2 })} /></div>)}
          <div className="yan"><label htmlFor="d-yb">Yayın Başlangıcı <span className="istege-bagli">(İsteğe Bağlı)</span></label>
          <input id="d-yb" type="date" value={yb} onChange={(e) => setYb(e.target.value)} />
          <label htmlFor="d-s">Bitiş Tarihi <span className="istege-bagli">(İsteğe Bağlı)</span></label>
          <input id="d-s" type="date" value={bitis} onChange={(e) => setBitis(e.target.value)} />
          <label htmlFor="d-ek">Ek <span className="istege-bagli">(İsteğe Bağlı)</span></label>
          <input id="d-ek" type="file" onChange={(e) => setEk(e.target.files?.[0] ?? null)} /></div>
          <label className="kutu"><input type="checkbox" checked={zorunlu} onChange={(e) => setZorunlu(e.target.checked)} /><span>Okunması Zorunlu</span></label>
          <button className="btn" disabled={!baslik.trim()}>{yetki.onaysiz.includes(kapsam) ? 'Yayımla' : 'Onaya Gönder'}</button>
        </form>
      )}
      <Bolum b="Duyurularım" />
      {liste.length === 0 && <Bos m="Duyuru bulunmamaktadır." adim="Yayımlanan duyurular burada görünür; zorunlu okumalar onayınızı bekler." />}
      {liste.length > 0 && (
        <div className="tablo"><STablo className="kartli">
          <thead><tr><th>Başlık</th><th>Hedef Kitle</th><th>Durum</th><th>Okunma</th></tr></thead>
          <tbody>{liste.map((d) => (
            <tr key={d.kimlik}><td data-ad="Başlık">{d.baslik}</td><td data-ad="Hedef Kitle">{KAPSAM_AD[d.kapsam] ?? d.kapsam}</td><td data-ad="Durum">{d.durum}</td><td data-ad="Okunma">{d.okuyan} / {d.hedef}</td></tr>
          ))}</tbody>
        </STablo></div>
      )}
    </>
  );
}

/** CEO 11.12.2026: çoklu seçim (Ctrl ile seçilen liste yerine) tıklanınca işaretlenen seçenek ızgarası; uzun listede arama, seçili sayısı ve temizle. */
function CokluSecim({ kimlik, baslik, secenekler, secili, degis }: { kimlik: string; baslik: string; secenekler: string[]; secili: string[]; degis: (l: string[]) => void }) {
  const [q, setQ] = useState('');
  const n = (x: string) => x.toLocaleLowerCase('tr-TR');
  const gorunen = q ? secenekler.filter((x) => n(x).includes(n(q))) : secenekler;
  return <fieldset className="coklu-secim" id={kimlik}><legend>{baslik}</legend>
    <div className="cs-ust">{secenekler.length > 12 && <input aria-label={`${baslik} içinde ara`} placeholder="Ara" value={q} onChange={(e) => setQ(e.target.value)} />}
      <span className="cs-sayi">{secili.length ? `${secili.length} Seçili` : 'Tümü'}</span>{secili.length > 0 && <button type="button" className="baglanti" onClick={() => degis([])}>Temizle</button>}</div>
    <div className="cs-izgara">{gorunen.map((x) => { const s = secili.includes(x); return <button type="button" key={x} className={s ? 'cs-oge secili' : 'cs-oge'} aria-pressed={s} onClick={() => degis(s ? secili.filter((y) => y !== x) : [...secili, x])}>{s && <span aria-hidden="true">✓ </span>}{x}</button>; })}</div>
  </fieldset>;
}

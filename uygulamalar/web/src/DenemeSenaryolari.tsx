import { useEffect, useState, type ClipboardEvent } from 'react';
import { Aciklama, ay } from './Aciklama';
import { istek } from './api';
import { Bolum, SoruIpucu } from './BolumAciklama';

/** CEO 16.12.2026: senaryo kodu ekranda yazılmaz; ortak akışın sırası açık metinle anlatılır. */
const ORTAK_AKIS = 'Bu senaryo, farklı deneme kişilerinin sırayla yaptığı ortak hasar akışının bir adımıdır: 1. Yat Sahibi hasarı bildirir; mülkiyet beyanını aynı formda verir. 2. Genel Müdür Yardımcısı ihbarı kontrol edip dosyayı açar; dosya ekibini, yat değerini ve keşif firmasını tek formda girer, keşif iş emri firmaya kendiliğinden gider. 3. Yat Sahibi mülkiyet beyanını ayrıca onaylar (yalnız ihbarı başkası verdiyse). 4. Yat değeri ve keşif iş emri formda girilmediyse tamamlanır (gerekirse). 5. Çözüm Ortağı keşif iş emrini kabul eder ve keşif tarihini girer. 6. Çözüm Ortağı Teknik Raporunu ve Fiyat Teklifini gönderir. 7. Teknik ve Operasyon Direktörü (Teknik Müdür) keşif paketini onaylar. 8. Ticari İşler Direktörü teklife parasal onay verir (yalnız bant dışı kalem ya da eşik aşımında). 9. Teklif sigortaya ve eksperine kendiliğinden gider; Genel Müdür Yardımcısı gönderimi izler. 10. Sigorta Eksperi teklifi onaylar. 11. Onarım iş emri onaylı teklif içindeyse onaysız firmaya gider (aşarsa Teknik ve Operasyon Direktörü ile Ticari İşler Direktörü onaylar). 12. Çözüm Ortağı onarım iş emrini kabul eder ve işe başlar. Önceki sıradaki senaryo tamamlanmadan bu senaryonun ekranları boş görünebilir.';
import { Bos } from './Bos';
import { STablo, durumRenk } from './SiraliTablo';
import { tarihSaat } from './bicim';

/**
 * DGR-2 (CEO 16.12.2026): deneme senaryoları program içindedir. Deneme kişisi kendi senaryolarını görür, adımları işaretler ve bir adımda
 * karşılaştığı sorunu ekran görüntüsüyle bildirir; bildirim CEO'ya gider. Yalnız deneme ortamında görünür (uç nokta üretimde yoktur).
 */
type Senaryo = { kod: string; ad: string; zincir?: string; adimlar: string[]; beklenen: string };
export type DenemeKisi = { id: string; ad: string; grup: string; eposta: string; giris: string; senaryolar: Senaryo[] };
export type DenemeVeri = { senaryolar: DenemeKisi[]; tumu: boolean; ceo: boolean };
type Sorun = { kimlik: string; sorun_no: string; senaryo_kod: string; senaryo_ad?: string; kisi?: string; adim_no: number; aciklama: string; bildiren: string; durum: string; durum_notu: string | null; olusturma_zamani: string; gorsel_var: boolean };

const ANAHTAR = 'yatonet-deneme-senaryo-isaretleri';
const AZAMI = 5 * 1024 * 1024;
const TURLER = ['image/png', 'image/jpeg', 'image/webp'];
const isaretOku = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(ANAHTAR) ?? '{}') as Record<string, boolean>; } catch { return {}; } };
const isaretYaz = (v: Record<string, boolean>) => { try { localStorage.setItem(ANAHTAR, JSON.stringify(v)); } catch { /* tarayıcı depolaması kapalı */ } };
const zaman = (z: string) => tarihSaat(z);
const dosyaOku = (f: Blob) => new Promise<string>((c, r) => { const o = new FileReader(); o.onload = () => c(String(o.result)); o.onerror = () => r(new Error('Ekran görüntüsü okunamadı.')); o.readAsDataURL(f); });

/** Adımın altında açılan sorun formu; ekran görüntüsü dosyadan seçilir veya panodan yapıştırılır (Ctrl + V). */
function SorunFormu({ kod, adim, kapat }: { kod: string; adim: number; kapat: () => void }) {
  const [aciklama, setAciklama] = useState(''); const [gorsel, setGorsel] = useState<string | null>(null);
  const [hata, setHata] = useState(''); const [sonuc, setSonuc] = useState(''); const [gidiyor, setGidiyor] = useState(false);
  const al = async (f: Blob | null | undefined) => {
    if (!f) return;
    if (!TURLER.includes(f.type)) { setHata('Ekran görüntüsü PNG, JPEG veya WEBP olmalıdır.'); return; }
    if (f.size > AZAMI) { setHata('Ekran görüntüsü en çok 5 MB olabilir.'); return; }
    try { setGorsel(await dosyaOku(f)); setHata(''); } catch (e) { setHata((e as Error).message); }
  };
  const yapistir = (e: ClipboardEvent<HTMLDivElement>) => { const o = [...e.clipboardData.items].find((x) => x.kind === 'file' && TURLER.includes(x.type)); if (o) { e.preventDefault(); void al(o.getAsFile()); } };
  const gonder = () => {
    setGidiyor(true); setHata('');
    istek<{ sorunNo: string }>('/deneme/sorun', { senaryoKod: kod, adimNo: adim, aciklama: aciklama.trim(), ...(gorsel ? { gorsel } : {}) })
      .then((r) => { setSonuc(`Sorun ${r.sorunNo} olarak CEO'ya iletildi.`); setAciklama(''); setGorsel(null); })
      .catch((e) => setHata(e.message)).finally(() => setGidiyor(false));
  };
  if (sonuc) return <div className="ds-form"><div className="basari" role="status">{sonuc}</div><div className="dugmeler"><button type="button" className="btn2 kucuk hayir" onClick={kapat}>Kapat</button></div></div>;
  return (
    <div className="ds-form" onPaste={yapistir}>
      <Bolum b="Deneme Sorunu Bildir" ad={`Sorun Bildir · ${kod} · ${adim}. Adım`} />
      <label htmlFor={`ds-a-${kod}-${adim}`}>Açıklama</label>
      <textarea className="metin-alani" id={`ds-a-${kod}-${adim}`} required maxLength={4000} value={aciklama} placeholder="Beklediğinizi ve gördüğünüzü bir cümleyle yazınız." onChange={(e) => setAciklama(e.target.value)} />
      <label htmlFor={`ds-g-${kod}-${adim}`}>Ekran Görüntüsü</label>
      <input id={`ds-g-${kod}-${adim}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void al(e.target.files?.[0])} />
      <Aciklama>Görüntüyü dosyadan seçebilir veya bu alana tıklayıp panodan yapıştırabilirsiniz (Ctrl + V). En çok 5 MB.</Aciklama>
      {gorsel && <div className="ds-onizleme"><img src={gorsel} alt="Ekran görüntüsü ön izlemesi" /><button type="button" className="btn2 kucuk hayir" onClick={() => setGorsel(null)}>Görüntüyü Kaldır</button></div>}
      {hata && <div className="hata" role="alert">{hata}</div>}
      <div className="dugmeler">
        <button type="button" className="btn2 kucuk birincil" disabled={gidiyor || aciklama.trim().length < 5} onClick={gonder}>Gönder (CEO)</button>
        <button type="button" className="btn2 kucuk" onClick={kapat}>Vazgeç</button>
      </div>
    </div>
  );
}

function SenaryoKarti({ s, isaret, degistir }: { s: Senaryo; isaret: Record<string, boolean>; degistir: (k: string) => void }) {
  const [form, setForm] = useState<number | null>(null);
  const yapilan = s.adimlar.filter((_, i) => isaret[`${s.kod}:${i + 1}`]).length;
  return (
    <div className="ozet ds-kart">
      <div className="ds-bas"><b>{s.ad}</b>{s.zincir && <><span className="rozet sari">{s.zincir}</span><SoruIpucu etiket="Ortak Akış" metin={ORTAK_AKIS} /></>}<span className={`rozet ${yapilan === s.adimlar.length ? 'yesil' : 'gri'}`}>{yapilan}/{s.adimlar.length}</span></div>
      <ol className="ds-adimlar">
        {s.adimlar.map((a, i) => { const n = i + 1; const k = `${s.kod}:${n}`; return (
          <li key={k}>
            <div className="ds-adim">
              <input type="checkbox" id={`ds-${k}`} checked={Boolean(isaret[k])} onChange={() => degistir(k)} />
              <label htmlFor={`ds-${k}`}><span className="ds-no">{n}.</span> {a}</label>
              <button type="button" className="btn2 kucuk ertele" aria-expanded={form === n} onClick={() => setForm(form === n ? null : n)}>Sorun Bildir</button>
            </div>
            {form === n && <SorunFormu kod={s.kod} adim={n} kapat={() => setForm(null)} />}
          </li>
        ); })}
      </ol>
      <div className="ds-beklenen"><b>Beklenen Sonuç</b><span>{s.beklenen}</span></div>
    </div>
  );
}

/** CEO'ya özel: bildirilen sorunlar; görüntü indirilir, durum işlenir. */
function BildirilenSorunlar() {
  const [v, setV] = useState<{ sorunlar: Sorun[]; gecisler: Record<string, string[]> } | null>(null);
  const [h, setH] = useState(''); const [m, setM] = useState(''); const [sec, setSec] = useState<Record<string, { durum: string; not: string }>>({});
  const yk = () => void istek<NonNullable<typeof v>>('/deneme/sorunlar').then((x) => { setV(x); setH(''); }).catch((e) => setH(e.message));
  useEffect(yk, []);
  const kaydet = (x: Sorun) => { const s = sec[x.kimlik]; if (!s?.durum) return; istek(`/deneme/sorun/${x.kimlik}/durum`, { durum: s.durum, not: s.not.trim() || undefined }).then(() => { setM(`${x.sorun_no} ${s.durum} olarak kaydedildi.`); setSec({ ...sec, [x.kimlik]: { durum: '', not: '' } }); yk(); }).catch((e) => setM(e.message)); };
  return (
    <>
      <Bolum b="Bildirilen Deneme Sorunları" />
      {h && <div className="hata" role="alert">{h}</div>}
      {m && <div className="not" role="status">{m}</div>}
      {v && (v.sorunlar.length === 0 ? <Bos m="Bildirilen deneme sorunu bulunmamaktadır." adim="Deneme kişileri bir adımda Sorun Bildir düğmesine bastığında sorun burada ve bildirimlerinizde görünür." /> : (
        <div className="tablo"><STablo className="kartli">
          <thead><tr><th className="sut-dar">No</th><th>Senaryo / Adım</th><th className="sut-genis">Açıklama</th><th>Bildiren</th><th className="sut-dar">Tarih</th><th className="sut-dar">Durum</th><th>Görsel</th><th>İşlem</th></tr></thead>
          <tbody>{v.sorunlar.map((x) => { const g = v.gecisler[x.durum] ?? []; const s = sec[x.kimlik] ?? { durum: '', not: '' }; return (
            <tr key={x.kimlik}>
              <td data-ad="No" className="sut-dar">{x.sorun_no}</td>
              <td data-ad="Senaryo / Adım">{x.senaryo_ad ?? 'Senaryo'} · {x.adim_no}. Adım{x.kisi && <div className="not">{x.kisi}</div>}</td>
              <td data-ad="Açıklama" className="sut-genis">{x.aciklama}{x.durum_notu && <Aciklama>{`Not: ${ay(x.durum_notu)}`}</Aciklama>}</td>
              <td data-ad="Bildiren">{x.bildiren}</td>
              <td data-ad="Tarih" className="sut-dar">{zaman(x.olusturma_zamani)}</td>
              <td data-ad="Durum" className="sut-dar"><span className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</span></td>
              <td data-ad="Görsel">{x.gorsel_var ? <a href={`/api/deneme/sorun/${x.kimlik}/gorsel`}>Görsel İndir</a> : '—'}</td>
              <td data-ad="İşlem">{g.length === 0 ? '—' : <div className="ds-islem">
                <select aria-label={`${x.sorun_no} Yeni Durum`} value={s.durum} onChange={(e) => setSec({ ...sec, [x.kimlik]: { ...s, durum: e.target.value } })}><option value="">Durum Seçiniz</option>{g.map((d) => <option key={d}>{d}</option>)}</select>
                <input aria-label={`${x.sorun_no} Not`} placeholder="Not" value={s.not} maxLength={2000} onChange={(e) => setSec({ ...sec, [x.kimlik]: { ...s, not: e.target.value } })} />
                <button type="button" className="btn2 kucuk birincil" disabled={!s.durum} onClick={() => kaydet(x)}>Kaydet</button>
              </div>}</td>
            </tr>
          ); })}</tbody>
        </STablo></div>
      ))}
    </>
  );
}

export function DenemeSenaryolari({ veri }: { veri: DenemeVeri }) {
  const [isaret, setIsaret] = useState<Record<string, boolean>>(isaretOku);
  // DS-S1 (CEO 25.12.2026): tüm senaryoları gören hesapta kutu "Seçiniz" ile başlar; kişi seçilince senaryolar açılır.
  const [kisiId, setKisiId] = useState(veri.tumu ? '' : veri.senaryolar[0]?.id ?? '');
  const degistir = (k: string) => { const y = { ...isaret, [k]: !isaret[k] }; if (!y[k]) delete y[k]; setIsaret(y); isaretYaz(y); };
  const kisi = veri.senaryolar.find((k) => k.id === kisiId) ?? (veri.tumu ? undefined : veri.senaryolar[0]);
  const temizle = () => { if (!kisi) return; const y = Object.fromEntries(Object.entries(isaret).filter(([k]) => !kisi.senaryolar.some((s) => k.startsWith(`${s.kod}:`)))); setIsaret(y); isaretYaz(y); };
  return (
    <>
      <h1>Deneme Senaryoları</h1>
      <GidenIletiler />
      <Bolum b="Deneme Senaryolarım" ek={veri.tumu ? <select className="ds-kisi-sec" aria-label="Deneme Kişisi" value={kisi?.id ?? ''} onChange={(e) => setKisiId(e.target.value)}><option value="" disabled>Deneme Kişisi Seçiniz</option>{veri.senaryolar.map((k) => <option key={k.id} value={k.id}>{k.grup} · {k.ad}</option>)}</select> : undefined} />
      {veri.tumu && !kisi ? <Bos m="Deneme kişisi seçilmedi." adim="Başlıktaki kutudan denemek istediğiniz kişiyi seçiniz; o kişinin senaryo adımları burada açılır." /> : !kisi ? <Bos m="Bu hesap için deneme senaryosu bulunmamaktadır." adim="Giriş sayfasındaki Deneme Girişi bölümünden senaryosu tanımlı bir deneme kişisiyle giriş yapınız ya da üst satırdaki Rolü Önizle seçimini kullanınız." /> : <>
        <div className="ozet"><dl><dt>Deneme Kişisi</dt><dd>{kisi.ad}</dd><dt>Giriş</dt><dd>{kisi.giris}</dd></dl>
          <Aciklama>Adımı tamamladıkça işaretleyiniz; işaretler yalnız bu tarayıcıda saklanır. Beklenmeyen bir şey görürseniz o adımdaki Sorun Bildir düğmesiyle ekran görüntüsünü ekleyip gönderiniz.</Aciklama>
          <div className="dugmeler"><button type="button" className="btn2 kucuk" onClick={temizle}>İşaretleri Temizle</button></div></div>
        {kisi.senaryolar.map((s) => <SenaryoKarti key={s.kod} s={s} isaret={isaret} degistir={degistir} />)}
      </>}
      {veri.ceo && <BildirilenSorunlar />}
    </>
  );
}

/** DNM-5 (CEO 18.12.2026): deneme hesaplarına giden son e-posta iletileri; onay kodunu buradan alırsınız. */
function GidenIletiler() {
  const [l, setL] = useState<{ zaman: string; alici: string; metin: string; kanal: string }[] | null>(null); const [hata, setHata] = useState('');
  const yukle = () => istek<NonNullable<typeof l>>('/deneme/giden-iletiler').then((x) => { setL(x); setHata(''); }).catch((e) => setHata((e as Error).message));
  useEffect(() => { void yukle(); const z = setInterval(() => void yukle(), 15_000); return () => clearInterval(z); }, []);
  const kod = (m: string) => /([0-9]{6})/.exec(m)?.[1];
  return <>
    <Bolum b="Giden İletiler (Onay Kodları)" ek={<button type="button" className="btn2 kucuk birincil cerceve" onClick={() => void yukle()}>Yenile</button>} />
    {hata && <div className="hata" role="alert">{hata}</div>}
    {l && l.length === 0 && <Bos m="Deneme hesaplarına giden ileti bulunmamaktadır." adim="Onay ekranında Kodu E-postayla Gönder'e bastığınızda kod birkaç saniye içinde burada görünür." />}
    {/* GI-1 (CEO 24.12.2026): sade ileti tablosu; zaman ve alıcı tek satır, kod yalnız varsa rozetle. */}
    {l && l.length > 0 && (() => { const kodlu = l.some((x) => kod(x.metin)); return <div className="tablo gi-tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Alıcı</th>{kodlu && <th className="sut-dar">Kod</th>}<th>İleti</th></tr></thead>
      <tbody>{l.map((x, i) => <tr key={`${x.zaman}-${i}`}><td data-ad="Zaman" className="gi-zaman">{tarihSaat(x.zaman)}</td><td data-ad="Alıcı" className="gi-alici" title={x.alici}><span className="gi-rol">{x.alici.replace(/@deneme.yatonet.local$/, '').toLocaleUpperCase('tr')}</span></td>{kodlu && <td data-ad="Kod">{kod(x.metin) ? <em className="rozet lac gi-kod">{kod(x.metin)}</em> : null}</td>}<td data-ad="İleti">{(() => { const i = x.metin.indexOf(': '); const tur = i > 0 && i <= 32 ? x.metin.slice(0, i).replace(/ · .*$/, '') : null; const govde = tur ? x.metin.slice(i + 2) : x.metin; return <span className="gi-ileti">{tur && <em className={`rozet ${/^Onayland/.test(tur) ? 'yesil' : /^Yeni İş/.test(tur) ? 'sari' : /Hatırlat/.test(tur) ? 'mavi' : /Red|İade/.test(tur) ? 'kirmizi' : 'lac'}`}>{tur}</em>}<span>{govde}</span></span>; })()}</td></tr>)}</tbody></STablo></div>; })()}
  </>;
}

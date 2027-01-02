import { virgulle } from './ceviri';
import { TestSuphesi } from './TestSuphesi';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { IlIlceSecimi } from './ListeKutusu';
import { SonucSatiri } from './DurumSatiri';
import { ListeKutusu } from './ListeKutusu';
/** Firma sicil belgesi türleri (sunucudaki sicil belgesi kurallarıyla aynı adlar). */
const SICIL_BELGE_TURLERI = ['Sorumluluk Sigortası', 'Gözetimdeki Yat Sigortası', 'SGK Borcu Yoktur Yazısı', 'Vergi Borcu Yoktur Yazısı', 'Temsil ve İmza Yetkisi Belgesi'] as const;
import { Aciklama, ay } from './Aciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { VardiyaTablosu } from './VardiyaTablosu';
import { Bos } from './Bos';
import { OnayaGonder } from './Dugme';
import { AdFarki } from './AdFarki';
import { AdayTemas } from './ArsivFirma';
import { sayiOku, tarih, isoZaman, tarihSaat, firmaVergiNoGecerli } from './bicim';
import { AnaVeriEslemesi, AnaVeriMukerrer, KayitBirlestirme } from './AnaVeri';
import { TesisBilgi } from './BaglamaNoktasi';
import { useContext, useEffect, useState } from 'react';
import { useIlkOn } from './SiradakiAdim';
import { OturumBaglami, SiradakiAdim, bekleyenSayilari } from './SiradakiAdim';
import { BelgeSec } from './Kalite';
import { VeriDuzeltme } from './VeriDuzeltme';
import { FirmaOzet, type BekleyenOneri } from './FirmaOzet';
import { FirmaBrans } from './FirmaBrans';
import { istek, type Ben } from './api';
import { TarafSecici } from './KayitSecici';
import { SoruIpucu, Bolum, Talimat } from './BolumAciklama';
import { EksikSatiri, eksikAlanlar, ilkEksigeGit, type EksikAlan } from './Eksik';

interface Firma { kimlik: string; sicil_no: string; ticari_unvan: string; kayit_rolu: string; kayit_rolleri?: string[]; yurt_disi_firma?: boolean; kayit_asamasi: string; ag_statusu: string; uzun_sure_guncellenmemis?: boolean }

/** YG-344, YG-354, YG-928: firma sicili; IBAN karantinada başlar, geri arama ve iki onayla geçerli olur. */
/** KYR-1 (CEO 15.12.2026): kayıt rolleri ve renkleri; durum rozetleri. */
const KAYIT_ROLLERI = ['Çözüm Ortağı', 'Tedarikçi', 'Tesis'];
const ROL_RENK: Record<string, string> = { 'Çözüm Ortağı': 'lac', Tedarikçi: 'mavi', Tesis: 'gri' };
const ASAMA_RENK: Record<string, string> = { Onaylı: 'yesil', 'Koşullu Onaylı': 'sari', Aday: 'gri', 'Başvuru': 'mavi', 'İncelemede': 'mavi', Reddedildi: 'kirmizi' };
const AG_RENK: Record<string, string> = { Aktif: 'yesil', Kısıtlı: 'sari', 'Geçici Askıda': 'turuncu', Askıda: 'turuncu', Pasif: 'gri', Çıkarıldı: 'kirmizi' };
const SICIL = ['Paydaş Yönetimi Uzmanı'];
export function FirmaSicil({ ben }: { ben: Ben }) {
  const oturum = useContext(OturumBaglami);
  const [l, setL] = useState<Firma[]>([]); const [hata, setHata] = useState(''); const [not_, setNot] = useState('');
  const [yeni, setYeni] = useState({ unvan: '', rol: 'Çözüm Ortağı', ekRoller: [] as string[], mersis: '', telefon: '', vergiNo: '' }); const [secili, setSecili] = useState('');
  const [belge, setBelge] = useState({ tur: '', bitis: '', limit: '', gozetim: false }); const [belgeElle, setBelgeElle] = useState(false); const [iban, setIban] = useState('');
  const [aday, setAday] = useState(false); const [arsiv, setArsiv] = useState(false);
  const [bo, setBo] = useState<BekleyenOneri | null>(null); const [yn, setYn] = useState(0); // EKS9-T5: karar bekleyen statü önerisi
  const yukle = (a = aday, r = arsiv) => istek<Firma[]>(`/firma/sicil${r ? '?arsiv=1' : a ? '?aday=1' : ''}`).then(setL);
  useEffect(() => { void yukle().catch((x) => setHata((x as Error).message)); }, []);
  const yap = async (f: () => Promise<unknown>, t: string) => { setHata(''); setNot(''); try { await f(); setNot(t); setYn((n) => n + 1); await yukle(); } catch (x) { setHata((x as Error).message); } };
  const onay = ben.izinler.includes('firma.onay');
  const kayit = ben.izinler.includes('firma.kayit'); // EKS-9: yalnız karar veren Direktör kayıt formlarını görmez; listeyi, firmayı ve karar düğmelerini görür
  const sf = l.find((f) => f.kimlik === secili);
  const rl = ben.roller.map((r) => r.rol_adi); // YK-1: alt bölümlerin formları kayıt uçlarının rol denetimiyle gösterilir
  // EKSD-31 (CEO 22.12.2026): unvan veya sicil no araması, ilk 10 kayıt (kalanı Tümünü Göster), satırda tek durum rozeti.
  const [ara, setAra] = useState(''); const q = ara.trim().toLocaleLowerCase('tr');
  const suzulen = q ? l.filter((f) => `${f.ticari_unvan} ${f.sicil_no}`.toLocaleLowerCase('tr').includes(q)) : l;
  const { gorunen, tumu } = useIlkOn(suzulen);
  const sicilci = rl.some((x) => SICIL.includes(x)); // EKSD-43: ana veri bölümleri yalnız sunucunun açtığı rolde yüklenir (deneme isteği atılmaz)
  return (
    <>
      <h1>Firma Sicili</h1>
      {(() => { const n = Object.values(bekleyenSayilari(oturum?.kartlar ?? [], 'sicil')).reduce((a, x) => a + x, 0); return n > 0 // EKS-3: tek satır yönlendirme
        ? <SiradakiAdim tekSatir acil baslik="Sıradaki Adım" metin={`Firma sicilinde ${n} iş sizi bekliyor; Bugün sayfasındaki kartın düğmesi sizi ilgili firmaya götürür.`} />
        : kayit ? <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin="Kayıtlar listesinden firmayı Seç ile açınız; yeni firma için Yeni Kayıt bölümünü açınız." />
        : <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin="Paydaş Yönetimi Uzmanının önerdiği statü kararları Bugün sayfanızdadır; firmayı buradan Seç ile inceleyebilirsiniz." />; })()}
      <SonucSatiri hata={hata} m={not_} />
      {sicilci && <AnaVeriMukerrer />}
      {sicilci && <AnaVeriEslemesi />}
      <KayitBirlestirme />
      <label><input type="checkbox" checked={aday} onChange={(e) => { setAday(e.target.checked); void yukle(e.target.checked); }} /> Aday Havuzunu Göster</label>
      <label><input type="checkbox" checked={arsiv} onChange={(e) => { setArsiv(e.target.checked); void yukle(aday, e.target.checked); }} /> Arşivi Göster (Çıkarılan, Pasif ve Reddedilen Kayıtlar)</label>
      {/* EKS-3 (CEO 19.12.2026): yeni kayıt formu kapalı açılır kutuda; liste ve seçili firma öne çıkar. */}
      {kayit && <details className="katla" id="bolum-yeni-kayit"><summary><span className="kt-ad">Yeni Kayıt</span></summary><Talimat b="Yeni Kayıt" />
      <div className="ozet">
        <div className="yan"><label htmlFor="fs-u">Ticari Unvan</label><input id="fs-u" value={yeni.unvan} onChange={(e) => setYeni({ ...yeni, unvan: e.target.value })} />
        <label htmlFor="fs-r">Kayıt Rolü</label><select id="fs-r" value={yeni.rol} onChange={(e) => setYeni({ ...yeni, rol: e.target.value, ekRoller: yeni.ekRoller.filter((y) => y !== e.target.value) })}>{KAYIT_ROLLERI.map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="fs-v">Vergi No / TC Kimlik No (Şahıs İşletmesi)</label><input id="fs-v" inputMode="numeric" maxLength={11} value={yeni.vergiNo} onChange={(e) => setYeni({ ...yeni, vergiNo: e.target.value.replace(/D/g, '') })} />{yeni.vergiNo && !firmaVergiNoGecerli(yeni.vergiNo) && <div className="eksik-satiri" role="status">Vergi No 10 haneli, şahıs işletmesinde TC Kimlik No 11 hanelidir; numarayı kontrol ediniz.</div>}
        <label htmlFor="fs-m">MERSİS No</label><input id="fs-m" inputMode="numeric" value={yeni.mersis} onChange={(e) => setYeni({ ...yeni, mersis: e.target.value })} /></div>
        {/* KYR-1 (CEO 15.12.2026): ana rolün yanında ek roller (ör. hem Çözüm Ortağı hem Tedarikçi) */}
        <fieldset className="rol-secim"><legend>Ek Kayıt Rolleri (Varsa)</legend>{KAYIT_ROLLERI.filter((x) => x !== yeni.rol).map((x) => <label key={x}><input type="checkbox" checked={yeni.ekRoller.includes(x)} onChange={(e) => setYeni({ ...yeni, ekRoller: e.target.checked ? [...yeni.ekRoller, x] : yeni.ekRoller.filter((y) => y !== x) })} />{x}</label>)}</fieldset>
        <label htmlFor="fs-t">Kurumsal Telefon</label><input id="fs-t" type="tel" value={yeni.telefon} onChange={(e) => setYeni({ ...yeni, telefon: e.target.value })} />
        <button className="btn2" onClick={() => void yap(async () => { const r = await istek<{ benzerKayit: number }>('/firma', { ...yeni, vergiNo: yeni.vergiNo || undefined, mersis: yeni.mersis || undefined, telefon: yeni.telefon || undefined }); if (r.benzerKayit) setTimeout(() => setNot(`Kayıt açıldı. Benzer ${r.benzerKayit} kayıt bulundu; mükerrer kararı bekliyor.`)); }, 'Kayıt açıldı.')}>Kayıt Aç</button>
      </div></details>}
      {sicilci && <AdFarki />}
      {sicilci && <TestSuphesi />}
      <Bolum b="Kayıtlar" />
      {aday && !arsiv && <Aciklama>Aday havuzundaki kayıtlar doğrulanmamıştır ("Doğrulanmadı"); firmayla son temastan 1 yıl sonra imha listesine alınır. Aday bilgisi yalnız sicil işleri için kullanılır, dışarıya verilmez.</Aciklama>}
      {l.length === 0 && (kayit ? <Bos m="Kayıt bulunmamaktadır." adim="Yeni firma kaydını Kayıt Aç ile başlatınız." /> : <Bos m="Kayıt bulunmamaktadır." adim="Firma kayıtlarını Paydaş Yönetimi Uzmanı açar." />)}
      {l.length > 0 && <><label htmlFor="fs-ara">Unvan veya Sicil No ile Ara</label><input id="fs-ara" type="search" value={ara} onChange={(e) => setAra(e.target.value)} /></>}
      {l.length > 0 && suzulen.length === 0 && <Bos m="Aramanıza uyan firma bulunmamaktadır." adim="Unvanın bir bölümünü veya sicil numarasını yazınız." />}
      {suzulen.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Sicil No</th><th>Unvan</th><th>Rol</th><th>Durum</th><th /></tr></thead><tbody>{gorunen.map((f) => <tr key={f.kimlik}><td data-ad="Sicil No">{f.sicil_no}</td><td data-ad="Unvan">{f.ticari_unvan}</td><td data-ad="Rol"><span className="ye-rozetler">{(f.kayit_rolleri ?? [f.kayit_rolu]).map((x) => <em key={x} className={`rozet ${ROL_RENK[x] ?? 'gri'}`}>{x}</em>)}</span></td><td data-ad="Durum"><span className="ye-rozetler">{/* CEO 15.12.2026: kayıt aşaması ve ağ statüsü renkli; EKSD-31: onaylı firmada tek rozet ağ statüsüdür (Koşullu Onaylı öneki korunur) */}{['Onaylı', 'Koşullu Onaylı'].includes(f.kayit_asamasi) && f.ag_statusu ? <em className={`rozet ${AG_RENK[f.ag_statusu] ?? 'gri'}`}>{f.kayit_asamasi === 'Koşullu Onaylı' ? `Koşullu Onaylı · ${f.ag_statusu}` : f.ag_statusu}</em> : <em className={`rozet ${ASAMA_RENK[f.kayit_asamasi] ?? 'gri'}`}>{f.kayit_asamasi === 'Aday' ? 'Aday · Doğrulanmadı' : f.kayit_asamasi}</em>}{f.uzun_sure_guncellenmemis && <em className="rozet turuncu">Uzun Süre Güncellenmemiş</em>}</span></td><td data-ad="İşlem"><button className="btn2 kucuk birincil" onClick={() => setSecili(f.kimlik)}>Seç</button></td></tr>)}</tbody></STablo>{tumu}</div>}
      {secili && <>
        <Bolum b="Seçili Firma" ad={l.find((f) => f.kimlik === secili)?.ticari_unvan} />
        <FirmaOzet id={secili} yenile={yn} yuklendi={setBo} />
        {kayit && <FirmaYetkiliHesabi id={secili} />}
        {kayit && sf && ['Onaylı', 'Koşullu Onaylı'].includes(sf.kayit_asamasi) && ['Aktif', 'Kısıtlı'].includes(sf.ag_statusu) && <AcilGeciciAski id={secili} yap={yap} />}
        {rl.some((x) => SICIL.includes(x)) && (() => { const f = l.find((x) => x.kimlik === secili); if (!f) return null; /* MC-9 */
          return <label className="kutu" htmlFor={`yd-f-${f.kimlik}`}><input id={`yd-f-${f.kimlik}`} type="checkbox" checked={Boolean(f.yurt_disi_firma)} onChange={(e) => void yap(() => istek(`/firma/${f.kimlik}/yurt-disi`, { yurtDisi: e.target.checked }), 'Yurt dışı bilgisi kaydedildi.')} /><span>Yurt dışında yerleşik firma (Türkiye'deki işinde hakedişi KDV-2 beyanı gerektirir)</span></label>; })()}
        {rl.some((x) => SICIL.includes(x)) && (() => { const f = l.find((x) => x.kimlik === secili); if (!f) return null; const ek = (f.kayit_rolleri ?? [f.kayit_rolu]).filter((x) => x !== f.kayit_rolu);
          return <fieldset className="rol-secim"><legend>Kayıt Rolleri · Ana Rol: {f.kayit_rolu} <SoruIpucu etiket="Kayıt Rolleri" metin="Firma ana rolünün yanında ek rol taşıyabilir. Ek rol işaretlenince firma o rolün ekranlarında ve listelerinde de görünür. Ek rol, o role bağlı açık iş varken kaldırılamaz: Çözüm Ortağında açık iş emri, Tedarikçide açık sipariş veya yanıt bekleyen teklif talebi, Tesiste yanıt bekleyen tesis talebi veya tesiste bulunan açık dosyalı yat." /></legend>{KAYIT_ROLLERI.filter((x) => x !== f.kayit_rolu).map((x) => <label key={x}><input type="checkbox" checked={ek.includes(x)} onChange={(e) => void yap(() => istek(`/firma/${f.kimlik}/kayit-rolleri`, { ekRoller: e.target.checked ? [...ek, x] : ek.filter((y) => y !== x) }), `${x} rolü ${e.target.checked ? 'eklendi' : 'kaldırıldı'}.`)} />{x}</label>)}</fieldset>; })()}
        <div className="ozet">
          <SicilKarne id={secili} />
          <KararOnerisi id={secili} yap={yap} sicil={ben.roller.some((r) => r.rol_adi === 'Paydaş Yönetimi Uzmanı')} asama={sf?.kayit_asamasi} />
          {/* EKS9-T5 (CEO 21.12.2026, R01): Uzman önerir ve görüşleri toplar; Direktör yalnız kararını bekleyen konuyu görür. */}
          {kayit && sf && ['Başvuru', 'İncelemede'].includes(sf.kayit_asamasi) && <GorusIste id={secili} yap={yap} />}
          {sf && ['Onaylı', 'Koşullu Onaylı'].includes(sf.kayit_asamasi) && ben.roller.some((r) => r.rol_adi === 'Paydaş Yönetimi Uzmanı') && <StatuOnerisi id={secili} yap={yap} bekleyen={bo} />}
          {onay && sf && <DirektorKarari id={secili} yap={yap} asama={sf.kayit_asamasi} bekleyen={bo} />}
          {kayit && <><label htmlFor="fs-b">Belge Türü</label>{/* ARM-1 (CEO 30.12.2026): belge türü ortak liste kutusundan; listede olmayan tür yalnız "Diğer (Listede Yok)" ile yazılır. */}<ListeKutusu id="fs-b" secenekler={SICIL_BELGE_TURLERI} deger={belge.tur} degis={(x) => setBelge({ ...belge, tur: x })} digerEtiket="Diğer (Listede Yok)" elle={belgeElle} elleDegis={setBelgeElle} elleYerTutucu="Belge türünü yazınız" />
          <AdayTemas id={secili} />
          <AcilBirimFiyat id={secili} yap={yap} />
          {rl.some((x) => SICIL.includes(x)) && <OnKayit id={secili} yap={yap} />}
          <label htmlFor="fs-t">Geçerlilik Bitişi</label><input id="fs-t" type="date" value={belge.bitis} onChange={(e) => setBelge({ ...belge, bitis: e.target.value })} />
          {/sigorta/i.test(belge.tur) && <><label htmlFor="fs-l">Poliçe Limiti (EUR)</label><input id="fs-l" inputMode="decimal" value={belge.limit} onChange={(e) => setBelge({ ...belge, limit: e.target.value })} /><label><input type="checkbox" checked={belge.gozetim} onChange={(e) => setBelge({ ...belge, gozetim: e.target.checked })} /> Gözetim ve Muhafazadaki Yat Dahil</label></>}
          <button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma/${secili}/belge`, { tur: belge.tur, bitis: belge.bitis || undefined, policeLimit: /sigorta/i.test(belge.tur) && belge.limit ? sayiOku(belge.limit) : undefined, gozetim: /sigorta/i.test(belge.tur) ? belge.gozetim : undefined }), 'Belge kaydedildi.')}>Belge Kaydet</button>
          <label htmlFor="fs-i">IBAN</label><input id="fs-i" value={iban} onChange={(e) => setIban(e.target.value)} />
          <button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma/${secili}/iban`, { iban }), 'IBAN karantinaya alındı; teyit bekliyor.')}>IBAN Ekle</button></>}
          <FirmaSozlesme id={secili} yap={yap} rl={rl} />
          {l.find((f) => f.kimlik === secili)?.kayit_rolu === 'Çözüm Ortağı' && <a className="btn2" href={`/api/firma/${secili}/cerceve-ek1`} target="_blank" rel="noreferrer">Firma Bilgileri ve Ön Yeterlilik Kontrol Listesi (Sicilden)</a>}{/* YG-1430 */}
          <FirmaTesis id={secili} yap={yap} yazar={rl.some((x) => SICIL.includes(x))} tesisRolu={l.find((f) => f.kimlik === secili)?.kayit_rolu === 'Tesis'} />
          <FirmaEkipman id={secili} yap={yap} yazar={rl.some((x) => x === 'Paydaş Yönetimi Uzmanı' || x === 'Paydaş Yönetimi Uzmanı')} />
          <FirmaKapasite id={secili} yap={yap} yazar={rl.some((x) => SICIL.includes(x))} />
          <FirmaBrans id={secili} yap={yap} kayit={kayit && !['Başvuru', 'İncelemede'].includes(sf?.kayit_asamasi ?? '')} onay={onay} />{/* SDL-M1: başvuruda branş Başvuruyu Karara Bağla bölümünde işaretlenir */}
          <VeriDuzeltme nesneTuru="Kuruluş" nesne={secili} baslik="Firma Kaydında Düzeltme Talebi" />
        </div>
      </>}
    </>
  );
}

/**
 * COS-3 A (CEO 30.12.2026): firmanın ilk portal kullanıcısı (Firma Yetkilisi) Firma Sicilinden açılır. Firmanın kullanıcıları aynı kutuda listelenir;
 * hesap yalnız Çözüm Ortağı rolündeki, Onaylı veya Aktif firmaya açılır (sunucu denetler, neden yazılır). Davet iletisi kişinin e-postasına gider.
 */
function FirmaYetkiliHesabi({ id }: { id: string }) {
  type V = { kullanicilar: { kimlik: string; ad_soyad: string | null; e_posta: string; hesap_durumu: string; giris_yapti: boolean; roller: string | null }[]; acilabilir: boolean; neden: string | null };
  const [v, setV] = useState<V | null>(null); const [f, setF] = useState({ ad: '', eposta: '', tel: '' }); const [m, setM] = useState(''); const [h, setH] = useState(''); const [ac, setAc] = useState(false);
  const yk = () => istek<V>(`/firma/${id}/yetkili-hesaplar`).then(setV).catch(() => setV(null));
  useEffect(() => { setF({ ad: '', eposta: '', tel: '' }); setM(''); setH(''); setAc(false); void yk(); }, [id]);
  if (!v) return null;
  const alanlar: EksikAlan[] = [{ ad: 'Ad Soyad', id: 'fy-ad', dolu: Boolean(f.ad.trim()) }, { ad: 'E-posta', id: 'fy-ep', dolu: Boolean(f.eposta.trim()) }];
  const eksik = eksikAlanlar(alanlar).map((a) => a.ad);
  const gonder = () => {
    setM(''); setH('');
    if (ilkEksigeGit(alanlar)) { setH(`Eksik: ${virgulle(eksik)}.`); return; }
    void istek(`/firma/${id}/yetkili-hesap`, { adSoyad: f.ad, eposta: f.eposta, telefon: f.tel || undefined })
      .then(() => { setM(`${f.ad.trim()} için Firma Yetkilisi hesabı açıldı; ilk giriş bağlantısı ${f.eposta.trim()} adresine gönderildi (7 gün geçerli).`); setF({ ad: '', eposta: '', tel: '' }); setAc(false); return yk(); })
      .catch((e) => setH((e as Error).message));
  };
  return <>
    <Bolum b="Firma Kullanıcıları" />
    <SonucSatiri m={m} /><SonucSatiri hata={h} />
    {v.kullanicilar.length ? <div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol</th><th className="sut-dar">Durum</th></tr></thead>
      <tbody>{v.kullanicilar.map((k) => <tr key={k.kimlik}><td data-ad="Ad Soyad">{k.ad_soyad ?? '—'}</td><td data-ad="E-posta">{k.e_posta}</td><td data-ad="Rol">{k.roller ?? '—'}</td>
        <td data-ad="Durum" className="sut-dar"><em className={`rozet ${k.hesap_durumu !== 'Aktif' ? 'gri' : k.giris_yapti ? 'yesil' : 'sari'}`}>{k.hesap_durumu !== 'Aktif' ? k.hesap_durumu : k.giris_yapti ? 'Aktif' : 'İlk Giriş Bekleniyor'}</em></td></tr>)}</tbody></STablo></div>
      : <Bos m="Firmanın portal kullanıcısı bulunmamaktadır." adim={v.acilabilir ? 'Firma Yetkilisi Hesabı Aç ile ilk kullanıcıyı açınız.' : v.neden ?? ''} />}
    {!v.acilabilir && v.kullanicilar.length > 0 && v.neden && <div className="not">{v.neden}</div>}
    {v.acilabilir && !ac && <button className="btn2 birincil" onClick={() => setAc(true)}>Firma Yetkilisi Hesabı Aç</button>}
    {v.acilabilir && ac && <div className="ozet">
      <div className="form-ipucu">Hesap açılınca ilk giriş bağlantısı kişinin e-posta adresine gider.</div>
      <div className="yan"><label htmlFor="fy-ad">Ad Soyad</label><input id="fy-ad" required maxLength={120} value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
        <label htmlFor="fy-ep">E-posta</label><input id="fy-ep" type="email" required value={f.eposta} onChange={(e) => setF({ ...f, eposta: e.target.value })} />
        <label htmlFor="fy-tel">Telefon <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="fy-tel" type="tel" value={f.tel} onChange={(e) => setF({ ...f, tel: e.target.value })} /></div>
      <EksikSatiri eksik={eksik} eylem="Hesap açılamaz" alanlar={alanlar} />
      <div className="dugmeler"><button className="btn2 birincil" onClick={gonder}>Hesabı Aç ve Davet Gönder</button><button className="btn2" onClick={() => setAc(false)}>Vazgeç</button></div>
    </div>}
  </>;
}

/** YG-1650 (A37): ön inceleme, kanıta bağlı puanlama ve karar önerisi (YG-360: Paydaş Yönetimi Uzmanı hazırlar, Strateji ve Paydaş İlişkileri Direktörü karar verir). */
type Yap = (f: () => Promise<unknown>, t: string) => Promise<void>;
const AG_SECENEK = ['Aktif', 'Kısıtlı', 'Geçici Askıda', 'Askıda', 'Çıkarıldı'];
const RISK_SECENEK = ['Tercihli', 'Standart', 'Yakın İzleme'];

/** YG-360: ağ statüsü ve risk derecesi değişikliğini Paydaş Yönetimi Uzmanı önerir; Strateji ve Paydaş İlişkileri Direktörü karar verir. */
function StatuOnerisi({ id, yap, bekleyen }: { id: string; yap: Yap; bekleyen: BekleyenOneri | null }) {
  const [f, setF] = useState({ ag: '', risk: '', gerekce: '', plan: '' });
  useEffect(() => { setF({ ag: '', risk: '', gerekce: '', plan: '' }); }, [id]);
  if (bekleyen) return <Aciklama>Bu firma için karar bekleyen statü önerisi vardır; karar verilince yeni öneri gönderebilirsiniz.</Aciklama>;
  return <>
    <label htmlFor={`sk-a-${id}`}>Ağ Statüsü</label><select id={`sk-a-${id}`} value={f.ag} onChange={(e) => setF({ ...f, ag: e.target.value })}><option value="">Değişmez</option>{AG_SECENEK.map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor={`sk-r-${id}`}>Risk Derecesi</label><select id={`sk-r-${id}`} value={f.risk} onChange={(e) => setF({ ...f, risk: e.target.value })}><option value="">Değişmez</option>{RISK_SECENEK.map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor={`sk-g-${id}`}>Gerekçe</label><input required id={`sk-g-${id}`} value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    {/* EKS9-K1: karar kartta verildiğinde açık işlerin planı öneriyle gider. */}
    {(f.ag === 'Askıda' || f.ag === 'Çıkarıldı') && <><label htmlFor={`sk-p-${id}`}>Açık Dosya Planı (Devir, Tamamlatma veya Durdurma)</label><input id={`sk-p-${id}`} value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} /></>}
    <div className="dugmeler"><button className="btn2" disabled={!f.gerekce.trim() || (!f.ag && !f.risk)} onClick={() => void yap(() => istek(`/firma/${id}/statu-onerisi`, { ag: f.ag || undefined, risk: f.risk || undefined, gerekce: f.gerekce, acikDosyaPlani: f.plan || undefined }), 'Statü önerisi karar makamına gönderildi.')}>{`Statü Önerisi Gönder (${'Strateji ve Paydaş İlişkileri Direktörü'})`}</button></div>
  </>;
}

/** EKS9-T5 (CEO 21.12.2026): Paydaş Yönetimi Uzmanı karar önerisini hazırlarken Hukuk, Teknik ve İSG görüşlerini ister; görüş onay kademesi değildir. */
function GorusIste({ id, yap }: { id: string; yap: Yap }) {
  const [oneri, setOneri] = useState('Koşullu Onaylı');
  return <details className="katla"><summary><span className="kt-ad">Görüş İste</span></summary><Talimat b="Görüş İste" />
    <div className="yan"><label htmlFor={`gi-o-${id}`}>Olumsuz Öneri</label><select id={`gi-o-${id}`} value={oneri} onChange={(e) => setOneri(e.target.value)}><option>Koşullu Onaylı</option><option>Reddedildi</option></select></div>
    <div className="dugmeler">
      <button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma/${id}/hukuk-gorusu`, { oneri }), 'Hukuk ve Uyum görüşü istendi.')}>Hukuk Görüşü İste (Hukuk, Risk ve Uyum Direktörü)</button>
      <button className="btn2 birincil cerceve" onClick={() => void yap(() => istek(`/firma/${id}/birim-gorusu`, { birim: 'Teknik Müdürlük' }), 'Teknik Müdürlük görüşü istendi.')}>Teknik Görüş İste (Teknik Müdür)</button>
      <button className="btn2 birincil cerceve" onClick={() => void yap(() => istek(`/firma/${id}/birim-gorusu`, { birim: 'İSG' }), 'İSG görüşü istendi.')}>İSG Görüşü İste (Risk Uzmanı)</button>
    </div></details>;
}

/** EKS9-T5 (CEO 21.12.2026): Strateji ve Paydaş İlişkileri Direktörü yalnız kararını bekleyen konuyu görür (statü önerisi, ağa kabul); kalıcı askı ve çıkarma kapalı bölümdedir (K-228). */
function DirektorKarari({ id, yap, asama, bekleyen }: { id: string; yap: Yap; asama: string; bekleyen: BekleyenOneri | null }) {
  const [f, setF] = useState({ ag: '', risk: '', gerekce: '', plan: '' });
  const [a, setA] = useState({ ag: '', gerekce: '', plan: '' });
  useEffect(() => { setF({ ag: bekleyen?.oneri.ag ?? '', risk: bekleyen?.oneri.risk ?? '', gerekce: '', plan: '' }); }, [id, bekleyen]);
  useEffect(() => { setA({ ag: '', gerekce: '', plan: '' }); }, [id]);
  const kabulBekler = asama === 'İncelemede';
  const kayitli = ['Onaylı', 'Koşullu Onaylı'].includes(asama);
  const plan = (v: string, s: (x: string) => void, ag: string, on: string) => (ag === 'Askıda' || ag === 'Çıkarıldı') && <><label htmlFor={on}>Açık Dosya Planı (Devir, Tamamlatma veya Durdurma)</label><input id={on} value={v} onChange={(e) => s(e.target.value)} /></>;
  const o = bekleyen?.oneri;
  return <>
    {bekleyen && <div className="ozet kart-sol">
      <b>Kararınızı Bekleyen Statü Önerisi</b>
      <div>Öneri: {[o?.asama && `Aşama: ${o.asama}`, o?.ag && `Ağ Statüsü: ${o.ag}`, o?.risk && `Risk Derecesi: ${o.risk}`].filter(Boolean).join(' · ') || '---'}</div>
      <div>Öneri Gerekçesi: {bekleyen.gerekce || '---'}</div>
      <Aciklama>{`Hazırlayan: ${ay(bekleyen.hazirlayanRol ?? '---')} · ${ay(tarihSaat(bekleyen.zaman))}`}</Aciklama>
      {/* EKS9-K1 (CEO 21.12.2026): öneri onay kartıyla gelir; kart olduğu gibi onaylanabilir veya reddedilebilir, değer değiştirmek için form kullanılır. */}
      {!bekleyen.kendiOnerisi && <Aciklama>Öneriyi olduğu gibi Bugün sayfanızdaki karttan onaylayabilir veya reddedebilirsiniz; değerleri değiştirmek için aşağıdaki formu kullanınız.</Aciklama>}
      {bekleyen.kendiOnerisi ? <Aciklama>{`Bu öneriyi siz hazırladınız; görev ayrılığı gereği kararı karttan ${ay(bekleyen.kararMakami ?? 'başka bir yetkili')} verir.`}</Aciklama> : <>
        <div className="yan"><label htmlFor={`dk-a-${id}`}>Ağ Statüsü</label><select id={`dk-a-${id}`} value={f.ag} onChange={(e) => setF({ ...f, ag: e.target.value })}><option value="">Değişmez</option>{AG_SECENEK.map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor={`dk-r-${id}`}>Risk Derecesi</label><select id={`dk-r-${id}`} value={f.risk} onChange={(e) => setF({ ...f, risk: e.target.value })}><option value="">Değişmez</option>{RISK_SECENEK.map((x) => <option key={x}>{x}</option>)}</select></div>
        <label htmlFor={`dk-g-${id}`}>Karar Gerekçesi</label><input required id={`dk-g-${id}`} value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
        {plan(f.plan, (x) => setF({ ...f, plan: x }), f.ag, `dk-p-${id}`)}
        <EksikSatiri eylem="Statü kararı kaydedilemez" eksik={[!f.gerekce.trim() && 'Karar Gerekçesi', !f.ag && !f.risk && !o?.asama && 'Ağ Statüsü veya Risk Derecesi'].filter((x): x is string => Boolean(x))} /><div className="dugmeler"><button className="btn2 birincil" disabled={!f.gerekce.trim() || (!f.ag && !f.risk && !o?.asama)} onClick={() => void yap(() => istek(`/firma/${id}/statu`, { asama: o?.asama ?? undefined, ag: f.ag || undefined, risk: f.risk || undefined, gerekce: f.gerekce, acikDosyaPlani: f.plan || undefined }), 'Statü kararı kaydedildi.')}>Statü Kararını Kaydet</button></div>
      </>}
    </div>}
    {/* EKS9-K3 (CEO 21.12.2026): ağa kabul kararı yalnız Firma Karar Önerisi kartından verilir; bu ekranda kabul düğmesi yoktur. */}
    {kabulBekler && <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin="Ağa kabul kararı Bugün sayfanızdaki karar kartından verilir." />}
    {!bekleyen && !kabulBekler && <SiradakiAdim tekSatir bos baslik="Yönlendirme" metin="Bu firma için kararınızı bekleyen öneri yok." />}
    {kayitli && <details className="katla"><summary><span className="kt-ad">Askıya Alma veya Ağdan Çıkarma</span></summary><Talimat b="Askıya Alma veya Ağdan Çıkarma" />
      <label htmlFor={`dk-xa-${id}`}>Ağ Statüsü</label><select required id={`dk-xa-${id}`} value={a.ag} onChange={(e) => setA({ ...a, ag: e.target.value })}><option value="">Seçiniz</option>{['Geçici Askıda', 'Askıda', 'Çıkarıldı'].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor={`dk-xg-${id}`}>Karar Gerekçesi</label><input required id={`dk-xg-${id}`} value={a.gerekce} onChange={(e) => setA({ ...a, gerekce: e.target.value })} />
      {plan(a.plan, (x) => setA({ ...a, plan: x }), a.ag, `dk-xp-${id}`)}
      <div className="dugmeler"><button className="btn hayir" disabled={!a.ag || !a.gerekce.trim()} onClick={() => void yap(() => istek(`/firma/${id}/statu`, { ag: a.ag, gerekce: a.gerekce, acikDosyaPlani: a.plan || undefined }), 'Statü kararı kaydedildi.')}>Kararı Kaydet</button></div>
    </details>}
  </>;
}

/** EKS-9 (CEO 19.12.2026; YG-1659, K-178): acil güvenlik gerektiren durumda Paydaş Yönetimi Uzmanı geçici askıyı derhâl uygular; karar Direktörün teyidine gider. */
function AcilGeciciAski({ id, yap }: { id: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void> }) {
  const [ac, setAc] = useState(false); const [g, setG] = useState('');
  useEffect(() => { setAc(false); setG(''); }, [id]);
  if (!ac) return <div className="dugmeler"><button className="btn hayir" onClick={() => setAc(true)}>Acil Güvenlik: Geçici Askıya Al</button></div>;
  return <div className="ozet kart-sol hata">
    <div>Firma hemen geçici askıya alınır; karar Strateji ve Paydaş İlişkileri Direktörünün teyidine gider.</div>
    <label htmlFor={`aga-g-${id}`}>Acil Güvenlik Gerekçesi</label><input required id={`aga-g-${id}`} value={g} onChange={(e) => setG(e.target.value)} />
    <div className="dugmeler"><button className="btn hayir" disabled={!g.trim()} onClick={() => void yap(() => istek(`/firma/${id}/acil-gecici-aski`, { gerekce: g }), 'Firma geçici askıya alındı; teyit Strateji ve Paydaş İlişkileri Direktörüne gönderildi.').then(() => setAc(false))}>Geçici Askıya Al</button><button className="btn2" onClick={() => setAc(false)}>Vazgeç</button></div>
  </div>;
}

function KararOnerisi({ id, yap, sicil, asama }: { id: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void>; sicil: boolean; asama?: string }) {
  type O = { kimlik: string; oneri: string; kapsama: string | null; puanlar: { baslik: string; puan: number; kanit: string }[]; gerekce: string; durum: string; hazirlayan: string; makam: string | null };
  const [v, setV] = useState<{ asama: string; son: string | null; oneriler: O[]; hazirlar: boolean; oneriTurleri: string[]; kapsamalar: string[]; branslar: string[]; isaretli: string[] } | null>(null);
  const [f, setF] = useState({ oneri: '', kapsama: '', gerekce: '', puanlar: '', son: '' });
  const [br, setBr] = useState<string[]>([]); // SDL-M1: branşlar karar önerisiyle aynı ekranda işaretlenir
  const yk = () => void istek<NonNullable<typeof v>>(`/firma/${id}/karar-onerisi`).then((x) => { setV(x); setBr(x.isaretli ?? []); }).catch(() => setV(null));
  useEffect(yk, [id]);
  const puanlar = f.puanlar.split('\n').map((s) => s.split('|').map((x) => x.trim())).filter((x) => x[0]).map(([baslik, puan, kanit]) => ({ baslik, puan: Number(puan), kanit }));
  return <>
    {sicil && asama === 'Başvuru' && <button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma/${id}/on-incelemeye-gonder`, {}), 'Başvuru Paydaş Yönetimi Uzmanına ön incelemeye gönderildi.').then(yk)}>Ön İncelemeye Gönder (Paydaş Yönetimi Uzmanı)</button>}
    {v && <>
      {v.asama === 'İncelemede' && <Bolum b="Başvuruyu Karara Bağla" />}{/* SDL-M1: ön inceleme, branşlar ve karar önerisi tek ekranda, tek onay */}
      {v.son && v.asama === 'İncelemede' && <Aciklama>{`Karara sunma son tarihi: ${ay(tarih(v.son))}`}</Aciklama>}
      {v.oneriler.map((x) => <div key={x.kimlik} className="not">Karar Önerisi: {x.oneri}{x.kapsama ? ` · ${x.kapsama}` : ''} · {x.durum === 'Onayda' && x.makam ? `${x.makam} Kontrolünde` : x.durum} · Hazırlayan: {x.hazirlayan}{x.puanlar.length ? ` · ${x.puanlar.map((p) => `${p.baslik} ${p.puan}`).join(', ')}` : ''}</div>)}
      {v.hazirlar && v.asama === 'İncelemede' && !v.oneriler.some((x) => x.durum === 'Onayda') && <>
        <label htmlFor={`ko-o-${id}`}>Karar Önerisi</label><select required id={`ko-o-${id}`} value={f.oneri} onChange={(e) => setF({ ...f, oneri: e.target.value })}><option value="">Seçiniz</option>{v.oneriTurleri.map((x) => <option key={x}>{x}</option>)}</select>
        {(f.oneri === 'Onaylı' || f.oneri === 'Koşullu Onaylı') && <><label htmlFor={`ko-k-${id}`}>Kapsama Türü</label><select id={`ko-k-${id}`} value={f.kapsama} onChange={(e) => setF({ ...f, kapsama: e.target.value })}><option value="">Seçiniz</option>{v.kapsamalar.map((x) => <option key={x}>{x}</option>)}</select></>}
        {(f.oneri === 'Onaylı' || f.oneri === 'Koşullu Onaylı') && <fieldset className="rol-secim"><legend>Branşlar (Seviye Ölçütlerden Kendiliğinden)</legend>{v.branslar.map((x) => <label key={x}><input type="checkbox" checked={br.includes(x)} onChange={(e) => setBr(e.target.checked ? [...br, x] : br.filter((y) => y !== x))} /> {x}</label>)}</fieldset>}
        {f.oneri === 'Koşullu Onaylı' && <><label htmlFor={`ko-s-${id}`}>Koşulların Son Tarihi</label><input id={`ko-s-${id}`} type="date" value={f.son} onChange={(e) => setF({ ...f, son: e.target.value })} /></>}{/* EKS9-K3: kabul kartta verilir; koşul son tarihi öneriyle gider */}
        <label htmlFor={`ko-p-${id}`}>Puanlama (Her Satır: Başlık | Puan 1–5 | Kanıt)</label><textarea id={`ko-p-${id}`} rows={3} value={f.puanlar} onChange={(e) => setF({ ...f, puanlar: e.target.value })} />
        <label htmlFor={`ko-g-${id}`}>Öneri Gerekçesi</label><input required id={`ko-g-${id}`} value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
        <OnayaGonder rol="Strateji ve Paydaş İlişkileri Direktörü" className="btn2" disabled={!f.oneri || !f.gerekce.trim() || (f.oneri === 'Koşullu Onaylı' && !f.son) || ((f.oneri === 'Onaylı' || f.oneri === 'Koşullu Onaylı') && !br.length)} onClick={() => void yap(() => istek(`/firma/${id}/karar-onerisi`, { oneri: f.oneri, kapsama: f.kapsama || undefined, gerekce: f.gerekce, kosulSonTarih: f.oneri === 'Koşullu Onaylı' ? f.son : undefined, puanlar, branslar: br }), 'Karar önerisi ve branşlar Strateji ve Paydaş İlişkileri Direktörünün tek onayına gönderildi.').then(() => { setF({ oneri: '', kapsama: '', gerekce: '', puanlar: '', son: '' }); yk(); })}>Onaya Gönder</OnayaGonder></>}
    </>}
  </>;
}

/** YG-928: giren kişi teyit edemez; e-posta teyit sayılmaz. Yetkisiz kullanıcıya bölüm görünmez. */
const PARAMETRE: Record<string, string> = { kabul: 'Kalite: Kabul başlangıç puanı', kosullu_kabul: 'Kalite: Koşullu Kabul başlangıç puanı', ret: 'Kalite: Ret başlangıç puanı', ilk_sefer: 'Kalite: İlk seferde kabul edilmeme kesintisi', majoer: 'Kalite: Majör uygunsuzluk kesintisi', minoer: 'Kalite: Minör uygunsuzluk kesintisi', basarisiz_test: 'Kalite: Başarısız test kesintisi', garanti: 'Kalite: Garanti çağrısı kesintisi', tol_kritik: 'Süre: Kritik tolerans (%)', tol_yuksek: 'Süre: Yüksek tolerans (%)', tol_normal: 'Süre: Normal tolerans (%)', tol_planli: 'Süre: Planlı tolerans (%)', tol_belirsiz: 'Süre: Teşhisi belirsiz ek tolerans (%)', sure_asim: 'Süre: Aşım başına kesinti', maliyet_1: 'Maliyet: Birinci bant sınırı (%)', maliyet_1_puan: 'Maliyet: Birinci bant sonu puanı', maliyet_2: 'Maliyet: İkinci bant sınırı (%)', yanit_kritik: 'İletişim: Kritik yanıt hedefi (saat)', yanit_yuksek: 'İletişim: Yüksek yanıt hedefi (saat)', yanit_normal: 'İletişim: Normal yanıt hedefi (saat)', yanit_planli: 'İletişim: Planlı yanıt hedefi (saat)', isg: 'Uyum: İSG ihlali kesintisi', prosedur: 'Uyum: Prosedür sapması kesintisi', denetim_majoer: 'Uyum: Denetim Majör bulgu kesintisi', denetim_minoer: 'Uyum: Denetim Minör bulgu kesintisi', eksik_belge: 'Uyum: Eksik belge kesintisi', kesinti_kritik: 'Dönem: Kritik uygunsuzluk kesintisi', kesinti_emniyet: 'Dönem: Emniyet işaretli uygunsuzluk kesintisi', agirlik_kritik: 'Dönem: Kritik ağırlığı', agirlik_yuksek: 'Dönem: Yüksek ağırlığı', agirlik_normal: 'Dönem: Normal ağırlığı', agirlik_planli: 'Dönem: Planlı ağırlığı', esik_tercihli: 'Risk: Tercihli eşiği', esik_standart: 'Risk: Standart eşiği', asgari_dosya: 'Dönem: Asgari dosya sayısı' };
/** Etiketin her kelimesinin baş harfi büyük; bağlaçlar küçük (CEO kuralı). */
const BAGLAC = new Set(['ve', 'veya', 'ile', 'ya', 'da', 'de', 'ki', 'için']);
const basHarfler = (t: string) => t.split(' ').map((w, i) => (i > 0 && BAGLAC.has(w.toLocaleLowerCase('tr')) ? w.toLocaleLowerCase('tr') : w.charAt(0).toLocaleUpperCase('tr') + w.slice(1))).join(' ');
/** YG-795: T&O Direktörü önerir, GMY görüşü ve CEO onayıyla ertesi gün yürürlüğe girer; geçmiş puanlar yeniden hesaplanmaz. */
export function KarneParametreleri() {
  const [v, setV] = useState<{ yururlukte: { surum: number; deger: Record<string, number> }; onayda: { surum: number } | null } | null>(null); const [d, setD] = useState<Record<string, string>>({}); const [ger, setGer] = useState(''); const [hata, setHata] = useState(''); const [not_, setNot] = useState('');
  const yukle = () => istek<NonNullable<typeof v>>('/karne-parametre').then((r) => { setV(r); setD(Object.fromEntries(Object.entries(r.yururlukte.deger).map(([k, x]) => [k, String(x)]))); }).catch((x) => setHata((x as Error).message));
  useEffect(() => { void yukle(); }, []);
  return (
    <>
      <h1>Karne Parametreleri</h1>
      <SonucSatiri hata={hata} m={not_} />
      {v && <div className="ozet">
        <div className="ye-rozetler"><em className="rozet yesil">Yürürlükteki Sürüm {v.yururlukte.surum}</em>{v.onayda && <em className="rozet sari">Onayda: Sürüm {v.onayda.surum}</em>}</div>
        {/* CEO 15.12.2026: parametreler alanına göre gruplu, kısa alanlar yan yana; etiketler baş harfi büyük */}
        {(() => { const gruplar = new Map<string, string[]>(); for (const k of Object.keys(v.yururlukte.deger)) { const g = (PARAMETRE[k] ?? k).split(':')[0]!.trim(); gruplar.set(g, [...(gruplar.get(g) ?? []), k]); }
          return [...gruplar.entries()].map(([g, l]) => <fieldset key={g} className="form-kutu kp-grup"><legend className="fk-baslik">{g}</legend><div className="kp-izgara">{l.map((k) => <div key={k}><label htmlFor={`kp-${k}`}>{basHarfler((PARAMETRE[k] ?? k).split(':').slice(1).join(':').trim() || k)}</label><input id={`kp-${k}`} inputMode="decimal" value={d[k] ?? ''} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></div>)}</div></fieldset>); })()}
        <label htmlFor="kp-g">Gerekçe</label><input required id="kp-g" value={ger} onChange={(e) => setGer(e.target.value)} />
        <EksikSatiri eylem="Kaydedilemez" eksik={[!ger.trim() && 'Gerekçe', Boolean(v.onayda) && 'Onaydaki Önceki Değişikliğin Sonuçlanması'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!ger.trim() || Boolean(v.onayda)} onClick={() => { setHata(''); setNot(''); void istek('/karne-parametre', { gerekce: ger, deger: Object.fromEntries(Object.entries(d).map(([k, x]) => [k, sayiOku(x, false)])) }).then(() => { setNot('Öneri Genel Müdür Yardımcısı görüşüne gönderildi.'); setGer(''); return yukle(); }).catch((x) => setHata((x as Error).message)); }}>Değişikliği Öner (Genel Müdür Yardımcısı)</button>
      </div>}
    </>
  );
}

/** YG-794: öneri yalnız burada görünür; nihai risk derecesini yetkili rol verir. */
// EKS9-T5: risk derecesi önerisi bilgi amaçlıdır; değişikliği Uzman statü önerisiyle sunar, Direktör o öneride karar verir.
function SicilKarne({ id }: { id: string }) {
  const [v, setV] = useState<{ donem: { donem_puani: string | null; yetersiz_veri: boolean; kapanan_dosya_sayisi: number; risk_derecesi_onerisi: string; acik_emniyet_uygunsuzlugu: boolean } | null } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>(`/firma/${id}/karne`).then(setV).catch(() => setV(null)); }, [id]);
  if (!v?.donem) return null;
  const d = v.donem;
  return <div><div>Karne: {d.yetersiz_veri ? 'Yetersiz veri' : Number(d.donem_puani).toLocaleString('tr-TR')} · {d.kapanan_dosya_sayisi} dosya · Risk Derecesi Önerisi: {d.risk_derecesi_onerisi}{d.acik_emniyet_uygunsuzlugu ? ' · ⚠ Açık Emniyet Uygunsuzluğu' : ''}</div></div>;
}

export function IbanTeyit() {
  const [l, setL] = useState<{ kimlik: string; ticari_unvan: string; iban: string; teyit_eder?: boolean }[]>([]); const [k, setK] = useState<Record<string, string>>({}); const [hata, setHata] = useState('');
  const yukle = () => istek<typeof l>('/banka-hesabi/bekleyen').then(setL).catch(() => setL([]));
  const { gorunen, tumu } = useIlkOn(l); // EKS-6: ilk 10 hesap
  useEffect(() => { void yukle(); }, []);
  if (!l.length && !hata) return null;
  return (
    <>
      <Bolum b="IBAN Teyidi" />
      <div className="ozet">
        <SonucSatiri hata={hata} />
        {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Firma</th><th>IBAN</th><th>Teyit</th></tr></thead>
        <tbody>{gorunen.map((x) => <tr key={x.kimlik}><td data-ad="Firma"><b>{x.ticari_unvan}</b></td><td data-ad="IBAN">{x.iban}</td><td data-ad="Teyit">{x.teyit_eder === false ? 'Girenden başka yetkili teyit eder.' : <><label htmlFor={`ib-${x.kimlik}`}>Teyit Kanalı</label><input id={`ib-${x.kimlik}`} value={k[x.kimlik] ?? ''} onChange={(e) => setK({ ...k, [x.kimlik]: e.target.value })} /><button className="btn2 kucuk evet" onClick={() => { setHata(''); void istek(`/banka-hesabi/${x.kimlik}/teyit`, { kanal: k[x.kimlik] }).then(yukle).catch((e) => setHata((e as Error).message)); }}>Teyit Et</button></>}</td></tr>)}</tbody></STablo></div>}{tumu}
      </div>
    </>
  );
}

/** YG-263: aylık nöbet çizelgesi; Operasyon Müdürü onaylar. Dönem başından en az 10 gün önce yayımlanır. */
export function NobetCizelge() {
  const [ad, setAd] = useState<{ kimlik: string; ad_soyad: string; katmanlar: string[] }[]>([]); const [donem, setDonem] = useState(''); const [v, setV] = useState({ katman: 'Dosya Sorumlusu', kullanici: '', baslangic: '', bitis: '' });
  const [l, setL] = useState<(typeof v)[]>([]); const [deg, setDeg] = useState(false); const [hata, setHata] = useState(''); const [not_, setNot] = useState('');
  useEffect(() => { void istek<typeof ad>('/nobet/adaylar').then(setAd).catch((x) => setHata((x as Error).message)); }, []);
  return (
    <>
      <Bolum b="Nöbet Çizelgesi" />
      <div className="ozet">
        <SonucSatiri hata={hata} m={not_} />
        <div className="yan"><label htmlFor="nb-d">Dönem (YYYY-AA)</label><input id="nb-d" value={donem} onChange={(e) => setDonem(e.target.value)} />
        <label htmlFor="nb-k">Katman</label><select id="nb-k" value={v.katman} onChange={(e) => setV({ ...v, katman: e.target.value, kullanici: '' })}>{['Dosya Sorumlusu', 'Teknik Uzman', 'BT'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="nb-u">Kişi</label><select required id="nb-u" value={v.kullanici} onChange={(e) => setV({ ...v, kullanici: e.target.value })}><option value="">Seçiniz</option>{ad.filter((x) => x.katmanlar.includes(v.katman)).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select></div>
        <div className="iki-tarih"><div><label htmlFor="nb-b">Başlangıç</label><input required id="nb-b" type="datetime-local" value={v.baslangic} onChange={(e) => setV({ ...v, baslangic: e.target.value })} /></div><div><label htmlFor="nb-s">Bitiş</label><input required id="nb-s" type="datetime-local" value={v.bitis} onChange={(e) => setV({ ...v, bitis: e.target.value })} /></div></div>
        <EksikSatiri eylem="Vardiya eklenemez" eksik={[!v.kullanici && 'Kişi', !v.baslangic && 'Başlangıç', !v.bitis && 'Bitiş'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!v.kullanici || !v.baslangic || !v.bitis} onClick={() => setL([...l, v])}>Vardiya Ekle</button>
        {/^\d{4}-\d{2}$/.test(donem) && <button className="btn2" onClick={() => { setHata(''); void istek<{ vardiyalar: { katman: string; kullanici: string; baslangic: string; bitis: string }[]; gec: boolean; hazirlayan: string } | null>(`/nobet/teknik-taraf?donem=${donem}`).then((t) => { if (!t) { setNot('Bu dönem için teknik taraf iletilmemiştir.'); return; } const yerel = (z: string) => new Date(new Date(z).getTime() + 3 * 3_600_000).toISOString().slice(0, 16); setL([...l, ...t.vardiyalar.map((x) => ({ katman: x.katman, kullanici: x.kullanici, baslangic: yerel(x.baslangic), bitis: yerel(x.bitis) }))]); setNot(`Teknik taraf eklendi (${t.vardiyalar.length} vardiya · ${t.hazirlayan}${t.gec ? ' · süresinden sonra iletildi' : ''}).`); }).catch((x) => setHata((x as Error).message)); }}>Teknik Tarafı Ekle</button>}
        <VardiyaTablosu satirlar={l.map((x) => { const t = (s: string) => tarihSaat(s); return { katman: x.katman, kisi: ad.find((a) => a.kimlik === x.kullanici)?.ad_soyad ?? '—', aralik: `${t(x.baslangic)} – ${t(x.bitis)}` }; })} />
        <label className="kutu"><input type="checkbox" checked={deg} onChange={(e) => setDeg(e.target.checked)} /><span>Yayımlanmış Çizelgede Değişiklik</span></label>
        <OnayaGonder rol="Operasyon Müdürü" className="btn2" disabled={!l.length} onClick={() => { setHata(''); setNot(''); void istek('/nobet/cizelge', { donem, degisiklik: deg, vardiyalar: l.map((x) => ({ ...x, baslangic: isoZaman(x.baslangic), bitis: isoZaman(x.bitis) })) }).then(() => { setNot('Çizelge onaya gönderildi.'); setL([]); }).catch((x) => setHata((x as Error).message)); }}>Çizelgeyi Onaya Gönder</OnayaGonder>
      </div>
    </>
  );
}

/** YG-923: imzalı nüsha ve birlikte imza olmadan sözleşme yürürlüğe girmez; YG-915 haciz ihbarı Hukuk, Risk ve Uyum Direktörünce girilir. */
function FirmaSozlesme({ id, yap, rl }: { id: string; yap: (f: () => Promise<unknown>, m: string) => Promise<void>; rl: string[] }) {
  const sicil = rl.some((x) => SICIL.includes(x)); const sozlesmeci = sicil || rl.includes('Genel Müdür Yardımcısı');
  const [hz, setHz] = useState({ no: '', teblig: '', cevapSon: '' }); const [aS, setAS] = useState(''); const [se, setSe] = useState({ marka: '', kapasite: '', taraf: '', ilce: '' }); const [kq, setKq] = useState({ ad: '', belge: '', belgeBitis: '', police: '', policeBitis: '' }); const [ag, setAg] = useState('');
  const [l, setL] = useState<{ kimlik: string; sozlesme_turu: string; yururluk: string; bitis: string | null; durum: string }[]>([]); const [f, setF] = useState({ tur: 'İş Birliği Firması Çerçeve Sözleşmesi', yururluk: '', bitis: '' }); const [bl, setBl] = useState(''); const [imza, setImza] = useState(false);
  const yukle = () => istek<typeof l>(`/firma/${id}/sozlesme`).then(setL).catch(() => setL([]));
  useEffect(() => { void yukle(); }, [id]);
  return (<>
    {sozlesmeci && <><div className="yan"><label htmlFor="sz-t">Sözleşme Türü</label><select id="sz-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['İş Birliği Firması Çerçeve Sözleşmesi', 'Tedarikçi', 'Tedarik', 'Marina', 'Kurtarma', 'Teknik Uzmanlık', 'Ekipman Kiralama'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="sz-y">Yürürlük Tarihi</label><input required id="sz-y" type="date" value={f.yururluk} onChange={(e) => setF({ ...f, yururluk: e.target.value })} />
    <label htmlFor="sz-b">Sözleşme Bitişi</label><input id="sz-b" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div>
    <EksikSatiri eylem="Sözleşme taslağı açılamaz" eksik={[!f.yururluk && 'Yürürlük Tarihi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!f.yururluk} onClick={() => void yap(() => istek(`/firma/${id}/sozlesme`, { tur: f.tur, yururluk: f.yururluk, bitis: f.bitis || undefined }).then(yukle), 'Sözleşme taslağı açıldı.')}>Sözleşme Taslağı Aç</button></>}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Sözleşme Türü</th><th className="sut-dar">Yürürlük</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
    <tbody>{l.map((s) => <tr key={s.kimlik}><td data-ad="Sözleşme Türü"><b>{s.sozlesme_turu}</b></td><td data-ad="Yürürlük" className="sut-dar">{s.yururluk.split('-').reverse().join('.')}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(s.durum)}`}>{s.durum}</em>{onaydaMi(s.durum) && <OnayBekleyen kimlik={s.kimlik} />}</td><td data-ad="İşlem">
      {s.durum === 'Taslak' && sozlesmeci && <div className="tam"><BelgeSec ad={`İmzalı Nüsha ${s.sozlesme_turu}`} bagTuru="Kuruluş" bagKimligi={id} deger={bl} sec={setBl} tur="Sözleşme" belgeTarihi={s.yururluk} kabul=".pdf,.doc,.docx,.xlsx,.jpg,.jpeg,.png" /><label><input type="checkbox" checked={imza} onChange={(e) => setImza(e.target.checked)} /> Birlikte imza tamamlandı</label><button className="btn2 kucuk evet" disabled={!bl || !imza} onClick={() => void yap(() => istek(`/sozlesme/${s.kimlik}/yururluk`, { belge: bl, birlikteImza: imza }).then(yukle), 'Sözleşme yürürlüğe girdi.')}>Yürürlüğe Al</button></div>}
    </td></tr>)}</tbody></STablo></div>}
    {sicil && <><div className="yan"><label htmlFor="se-i">İlçe Teyit Kaynağı (Vergi Levhası, Ticaret Sicili, Saha Ziyareti Vb.)</label><input id="se-i" value={se.ilce} onChange={(e) => setSe({ ...se, ilce: e.target.value })} />
    <label htmlFor="se-m">Yetkili Servis Markası</label><input id="se-m" value={se.marka} onChange={(e) => setSe({ ...se, marka: e.target.value })} />
    <label htmlFor="se-k">İş Kapasitesi</label><input id="se-k" inputMode="numeric" value={se.kapasite} onChange={(e) => setSe({ ...se, kapasite: e.target.value })} /></div>
    <label htmlFor="se-t">Çıkar Çatışması Olan Müşteri</label><TarafSecici id="se-t" deger={se.taraf} sec={(d) => setSe({ ...se, taraf: d })} yol={`/firma/${id}/cikar-taraf/ara`} temizlenir />
    <button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma/${id}/sicil-ek`, { ilceTeyitKaynagi: se.ilce || undefined, marka: se.marka || undefined, kapasite: Number(se.kapasite) || undefined, cikarTaraf: se.taraf || undefined }), 'Sicil bilgisi kaydedildi.')}>Sicil Bilgisini Kaydet</button>
    <div className="yan"><label htmlFor="kq-a">Kaptan Adı</label><input required id="kq-a" value={kq.ad} onChange={(e) => setKq({ ...kq, ad: e.target.value })} />
    <label htmlFor="kq-b">Yeterlilik Belgesi</label><input id="kq-b" value={kq.belge} onChange={(e) => setKq({ ...kq, belge: e.target.value })} />
    <label htmlFor="kq-bb">Belge Geçerliliği</label><input required id="kq-bb" type="date" value={kq.belgeBitis} onChange={(e) => setKq({ ...kq, belgeBitis: e.target.value })} /></div>
    <div className="yan"><label htmlFor="kq-p">Mesleki Sorumluluk Poliçesi</label><input id="kq-p" value={kq.police} onChange={(e) => setKq({ ...kq, police: e.target.value })} />
    <label htmlFor="kq-pb">Poliçe Bitişi</label><input required id="kq-pb" type="date" value={kq.policeBitis} onChange={(e) => setKq({ ...kq, policeBitis: e.target.value })} /></div>
    <EksikSatiri eylem="Kaptan eklenemez" eksik={[!kq.ad.trim() && 'Kaptan Adı', !kq.belgeBitis && 'Belge Geçerliliği', !kq.policeBitis && 'Poliçe Bitişi'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!kq.ad.trim() || !kq.belgeBitis || !kq.policeBitis} onClick={() => void yap(() => istek(`/firma/${id}/kaptan`, kq), 'Kaptan kaydedildi.')}>Kaptan Ekle</button></>}
    {rl.includes('Paydaş Yönetimi Uzmanı') && <><label htmlFor="ka-g">Kalıcı Askı Gerekçesi</label><input required id="ka-g" value={ag} onChange={(e) => setAg(e.target.value)} /><button className="btn hayir" disabled={!ag.trim()} onClick={() => void yap(() => istek(`/firma/${id}/kalici-aski-onerisi`, { gerekce: ag }), 'Görüşler istendi.')}>Kalıcı Askı Öner (Teknik Müdür, Hukuk, Risk ve Uyum Direktörü)</button></>}
    {sicil && <><label htmlFor="ac-s">Acil Arama Sırası</label><input required id="ac-s" inputMode="numeric" value={aS} onChange={(e) => setAS(e.target.value)} />
    <EksikSatiri eylem="Acil hizmet verilemez" eksik={[!aS && 'Acil Arama Sırası'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!aS} onClick={() => void yap(() => istek(`/firma/${id}/acil-bilgi`, { hizmetVerir: true, aramaSirasi: Number(aS) }), 'Firma acil hizmet verir olarak kaydedildi.')}>Acil Hizmet Ver</button></>}
    {rl.includes('Hukuk, Risk ve Uyum Direktörü') && <><div className="yan"><label htmlFor="hz-n">Haciz İhbarname No</label><input required id="hz-n" value={hz.no} onChange={(e) => setHz({ ...hz, no: e.target.value })} />
    <label htmlFor="hz-t">Tebliğ Zamanı</label><input required id="hz-t" type="datetime-local" value={hz.teblig} onChange={(e) => setHz({ ...hz, teblig: e.target.value })} />
    <label htmlFor="hz-c">Cevap Son Günü</label><input required id="hz-c" type="date" value={hz.cevapSon} onChange={(e) => setHz({ ...hz, cevapSon: e.target.value })} /></div>
    <button className="btn hayir" disabled={!hz.no.trim() || !hz.teblig || !hz.cevapSon} onClick={() => void yap(() => istek(`/firma/${id}/haciz-ihbari`, hz), 'Firma carisi bloke edildi.')}>Haciz İhbarını Kaydet</button></>}
  </>);
}

/** YG-344: FR-SCL-001 ön kayıt alanları. */
function OnKayit({ id, yap }: { id: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void> }) {
  const [f, setF] = useState({ mersis: '', mahalle: '', konumTuru: '', yetkili: '', tali: '', bolgeler: '', calisan: '', referanslar: '' }); const [bn, setBn] = useState(''); const [nl, setNl] = useState<{ kimlik: string; ad: string; il: string | null }[]>([]);
  useEffect(() => { if (f.konumTuru === 'Bağlama Noktası' && !nl.length) void istek<typeof nl>('/baglama-noktalari').then(setNl).catch(() => setNl([])); }, [f.konumTuru, nl.length]);
  const A = (k: keyof typeof f, et: string) => <><label htmlFor={`ok-${k}`}>{et}</label><input id={`ok-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  const dizi = (x: string) => (x.trim() ? x.split(',').map((s) => s.trim()).filter(Boolean) : undefined); const bos = (x: string) => x.trim() || undefined;
  return <>{A('mersis', 'MERSİS No')}{A('mahalle', 'Mahalle')}<label htmlFor="ok-konumTuru">Konum Türü</label><select id="ok-konumTuru" value={f.konumTuru} onChange={(e) => setF({ ...f, konumTuru: e.target.value })}><option value="">Seçiniz</option>{['Bağlama Noktası', 'Tersane Bölgesi', 'Sanayi Sitesi', 'Organize Sanayi Bölgesi', 'Serbest Bölge', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select>{f.konumTuru === 'Bağlama Noktası' && <><label htmlFor="ok-bn">Bağlama Noktası</label><select id="ok-bn" value={bn} onChange={(e) => setBn(e.target.value)}><option value="">Seçiniz</option>{nl.map((n) => <option key={n.kimlik} value={n.kimlik}>{n.ad}{n.il ? ` · ${n.il}` : ''}</option>)}</select></>}{A('yetkili', 'Yetkili Kişi')}{A('tali', 'Tali Branşlar (Virgülle)')}{A('bolgeler', 'Hizmet Bölgeleri (Virgülle)')}{A('calisan', 'Çalışan Sayısı')}{A('referanslar', 'Referanslar')}<button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma/${id}/on-kayit`, { baglamaNoktasi: bos(bn), mersis: bos(f.mersis), mahalle: bos(f.mahalle), konumTuru: bos(f.konumTuru), yetkili: bos(f.yetkili), taliBranslar: dizi(f.tali), bolgeler: dizi(f.bolgeler), calisan: f.calisan ? Number(f.calisan) : undefined, referanslar: bos(f.referanslar) }), 'Ön kayıt bilgileri kaydedildi.')}>Ön Kaydı Kaydet</button></>;
}

/** YG-533: firma ekipmanı bakım ve kalibrasyon geçerliliği; süresi geçen kullanılamaz görünür. */
/** TSK-1, YG-010: firmaya bağlı tesis/şube; kod sicil numarasına -Tnn eki. YG-348: yerleşim türüne göre alanlar açılır ve zorunlu olur; bölge il-ilçeden türetilir. */
type TesisSatiri = { kimlik: string; tesis_kodu: string; ad: string; adres: string | null; mahalle: string | null; il: string | null; ilce: string | null; bolge: string | null; hizmet_kumesi: string | null; yerlesim_turu: string | null; konum_turu: string | null; kullanim_dayanagi: string | null; tesis_sinifi: string | null; gecici_saha: boolean; mobil_ekip_cikis_noktasi: boolean; kapali_alan_m2: string | null; acik_alan_m2: string | null; malik_isletmeci: string | null; azami_boy_m: string | null; hassas_konum: boolean; enlem: number | null; boylam: number | null; konum_dogrulugu: string | null; aktif: boolean };
const BOS_TESIS = { ad: '', yerlesim: '', konumTuru: '', adres: '', mahalle: '', il: '', ilce: '', kullanimDayanagi: '', tesisSinifi: '', kapaliAlan: '', acikAlan: '', enlem: '', boylam: '', konumDogrulugu: '', malikIsletmeci: '', azamiBoy: '', geciciSaha: false, mobilEkip: false, hassasKonum: false };
const sayiYaz = (x: string) => (x.trim() === '' ? undefined : sayiOku(x, false)); // ölçü ve koordinat
function FirmaTesis({ id, yap, yazar, tesisRolu }: { id: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void>; yazar: boolean; tesisRolu?: boolean }) {
  const [l, setL] = useState<TesisSatiri[]>([]); const [f, setF] = useState(BOS_TESIS); const [duz, setDuz] = useState('');
  const [sec, setSec] = useState<{ yerlesim: string[]; konum: string[]; dayanak: string[]; sinif: string[] }>({ yerlesim: [], konum: [], dayanak: [], sinif: [] });
  const yk = () => istek<typeof l>(`/firma/${id}/tesis`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); void istek<typeof sec>('/firma-tesis/secenekler').then(setSec).catch(() => {}); }, [id]);
  const tt = f.yerlesim === 'Teknik Tesis'; const kap = ['Şube', 'Teknik Tesis', 'Depo/Sevk'].includes(f.yerlesim);
  const A = (k: 'ad' | 'adres' | 'mahalle' | 'il' | 'ilce' | 'kapaliAlan' | 'acikAlan' | 'enlem' | 'boylam' | 'konumDogrulugu' | 'malikIsletmeci' | 'azamiBoy', et: string, zorunlu = true) => <><label htmlFor={`ft-${k}`}>{et}</label><input required={zorunlu} id={`ft-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  const S = (k: 'yerlesim' | 'konumTuru' | 'kullanimDayanagi' | 'tesisSinifi', et: string, l2: string[]) => <><label htmlFor={`ft-${k}`}>{et}</label><select required id={`ft-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">Seçiniz</option>{l2.map((x) => <option key={x}>{x}</option>)}</select></>;
  const K = (k: 'geciciSaha' | 'mobilEkip' | 'hassasKonum', et: string) => <label className="kutu"><input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /><span>{et}</span></label>;
  const govde = { ...f, kapaliAlan: sayiYaz(f.kapaliAlan), acikAlan: sayiYaz(f.acikAlan), enlem: sayiYaz(f.enlem), boylam: sayiYaz(f.boylam), azamiBoy: sayiYaz(f.azamiBoy) };
  const duzenle = (x: TesisSatiri) => { setDuz(x.kimlik); const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
    setF({ ad: x.ad, yerlesim: s(x.yerlesim_turu), konumTuru: s(x.konum_turu), adres: s(x.adres), mahalle: s(x.mahalle), il: s(x.il), ilce: s(x.ilce), kullanimDayanagi: s(x.kullanim_dayanagi), tesisSinifi: s(x.tesis_sinifi), kapaliAlan: s(x.kapali_alan_m2), acikAlan: s(x.acik_alan_m2), enlem: s(x.enlem), boylam: s(x.boylam), konumDogrulugu: s(x.konum_dogrulugu), malikIsletmeci: s(x.malik_isletmeci), azamiBoy: s(x.azami_boy_m), geciciSaha: x.gecici_saha, mobilEkip: x.mobil_ekip_cikis_noktasi, hassasKonum: x.hassas_konum }); };
  const kaydet = () => void yap(() => (duz ? istek(`/firma-tesis/${duz}/yerlesim`, govde) : istek(`/firma/${id}/tesis`, govde)).then(() => { setF(BOS_TESIS); setDuz(''); return yk(); }), duz ? 'Tesis bilgisi güncellendi.' : 'Tesis kaydedildi.');
  return <><Bolum b="Tesisler ve Şubeler" /><div className="ozet">{l.length === 0 && <div className="not">Kayıt bulunmamaktadır.<div className="ilk-adim">{yazar ? 'İlk adım: Tesis veya şubeyi Bilgileri Düzenle ile ekleyiniz.' : 'Firmanın tesis ve şubeleri sicil biriminin kaydıyla burada listelenir.'}</div></div>}{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Tesis Kodu</th><th>Ad</th><th>Yerleşim Türü</th><th>İl / İlçe</th><th>Bölge</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead><tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Tesis Kodu" className="sut-dar"><b>{x.tesis_kodu}</b></td><td data-ad="Ad">{x.ad}</td><td data-ad="Yerleşim Türü">{x.yerlesim_turu || <em className="rozet sari">Yerleşim bilgisi eksik</em>}</td><td data-ad="İl / İlçe">{x.il ? `${x.il}${x.ilce ? ` / ${x.ilce}` : ''}` : '—'}</td><td data-ad="Bölge">{x.bolge ? `${x.bolge}${x.hizmet_kumesi ? ` (${x.hizmet_kumesi})` : ''}` : '—'}</td><td data-ad="Durum" className="sut-dar"><span className="ye-rozetler">{x.hassas_konum && <em className="rozet sari">Hassas Konum</em>}{x.aktif ? <em className="rozet yesil">Aktif</em> : <em className="rozet gri">Pasif</em>}</span></td><td data-ad="İşlem">{yazar && <button className="btn2 kucuk birincil cerceve" onClick={() => duzenle(x)}>Bilgileri Düzenle</button>} <TesisBilgi kimlik={x.kimlik} /></td></tr>)}</tbody></STablo></div>}</div>
    {yazar && <>{duz && <div className="not">Seçili tesisin bilgileri düzenleniyor. <button className="btn2 kucuk gezinme" onClick={() => { setDuz(''); setF(BOS_TESIS); }}>Vazgeç</button></div>}
    {!duz && A('ad', 'Tesis Adı')}
    {S('yerlesim', 'Yerleşim Türü', sec.yerlesim)}{S('konumTuru', 'Konum Türü', sec.konum)}
    {A('adres', 'Açık Adres')}{A('mahalle', 'Mahalle')}<IlIlceSecimi idIl="ft-il" idIlce="ft-ilce" il={f.il} ilce={f.ilce} degisIl={(x) => setF((o) => ({ ...o, il: x }))} degisIlce={(x) => setF((o) => ({ ...o, ilce: x }))} zorunlu />{/* LST-1 */}
    {kap && S('kullanimDayanagi', 'Kullanım Dayanağı', sec.dayanak)}
    {tt && <>{S('tesisSinifi', 'Tesis / Çalışma Ortamı Sınıfı', sec.sinif)}{A('kapaliAlan', 'Kapalı Alan (m²)')}{A('acikAlan', 'Açık Alan (m²)')}</>}
    {K('geciciSaha', 'Geçici Saha')}{K('mobilEkip', 'Mobil Ekip Çıkış Noktası')}
    {A('enlem', 'Enlem', tt || f.mobilEkip)}{A('boylam', 'Boylam', tt || f.mobilEkip)}{(f.enlem.trim() || f.boylam.trim()) ? A('konumDogrulugu', 'Konum Doğruluk Düzeyi') : null}
    {K('hassasKonum', 'Hassas Güvenlik Konumu (genel kullanıcıya gösterilmez)')}
    {tesisRolu && <>{A('malikIsletmeci', 'Malik / İşletmeci')}{A('azamiBoy', 'Yat Kabul Azami Boy (m)')}</>}
    <button className="btn2" disabled={(!duz && !f.ad.trim()) || !f.yerlesim || !f.konumTuru} onClick={kaydet}>{duz ? 'Tesis Bilgisini Kaydet' : 'Tesis Ekle'}</button></>}</>;
}

function FirmaEkipman({ id, yap, yazar }: { id: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void>; yazar: boolean }) {
  const [l, setL] = useState<{ kimlik: string; ad: string; seri_no: string; bakim_bitis: string | null; kalibrasyon_bitis: string | null; kullanilabilir: boolean }[]>([]); const [f, setF] = useState({ ad: '', seri: '', bakim: '', kalibrasyon: '' });
  const yk = () => istek<typeof l>(`/firma/${id}/ekipman`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [id]);
  const A = (k: keyof typeof f, et: string, tip = 'text') => <><label htmlFor={`fe-${k}`}>{et}</label><input id={`fe-${k}`} type={tip} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return <><Bolum b="Ekipman" /><div className="ozet">{l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Ekipman Adı</th><th className="sut-dar">Seri No</th><th className="sut-dar">Bakım Son Tarihi</th><th className="sut-dar">Kalibrasyon Son Tarihi</th><th className="sut-dar">Durum</th></tr></thead><tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="Ekipman Adı"><b>{x.ad}</b></td><td data-ad="Seri No" className="sut-dar">{x.seri_no}</td><td data-ad="Bakım Son Tarihi" className="sut-dar">{x.bakim_bitis ? x.bakim_bitis.split('-').reverse().join('.') : '—'}</td><td data-ad="Kalibrasyon Son Tarihi" className="sut-dar">{x.kalibrasyon_bitis ? x.kalibrasyon_bitis.split('-').reverse().join('.') : '—'}</td><td data-ad="Durum" className="sut-dar">{x.kullanilabilir ? <em className="rozet yesil">Kullanılabilir</em> : <em className="rozet kirmizi">Süresi geçti, kullanılamaz</em>}</td></tr>)}</tbody></STablo></div>}</div>
    {yazar && <>{A('ad', 'Ekipman Adı')}{A('seri', 'Seri No')}{A('bakim', 'Bakım Son Tarihi', 'date')}{A('kalibrasyon', 'Kalibrasyon Son Tarihi', 'date')}
    <button className="btn2 birincil" onClick={() => void yap(() => istek(`/firma/${id}/ekipman`, { ad: f.ad, seri: f.seri, bakim: f.bakim || undefined, kalibrasyon: f.kalibrasyon || undefined }).then(() => { setF({ ad: '', seri: '', bakim: '', kalibrasyon: '' }); return yk(); }), 'Ekipman kaydedildi.')}>Ekipman Kaydet</button></>}</>;
}

/** YG-309: branş, görev sınıfı ve tesis bazında eş zamanlı iş kapasitesi (boş sınıf: tüm sınıflar; boş tesis: tüm yerler). */
function FirmaKapasite({ id, yap, yazar }: { id: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void>; yazar: boolean }) {
  const [l, setL] = useState<{ ana_brans: string; gorev_sinifi: string | null; tesis: string | null; es_zamanli_is: number; aktif: number }[]>([]); const [ts, setTs] = useState<{ kimlik: string; ad: string }[]>([]);
  const [f, setF] = useState({ brans: '', sinif: '', tesis: '', adet: '' });
  const yk = () => istek<typeof l>(`/firma/${id}/kapasite`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); void istek<{ kimlik: string; ad: string }[]>(`/firma/${id}/tesis`).then(setTs).catch(() => setTs([])); }, [id]);
  return <><Bolum b="Eş Zamanlı İş Kapasitesi" />
    <div className="ozet">{l.length === 0 ? <div className="not">Kapasite girilmemiştir.</div> : <div className="tablo"><STablo className="kartli"><thead><tr><th>Ana Branş</th><th>Görev Sınıfı</th><th>Tesis</th><th className="sayi">Aktif / Eş Zamanlı İş</th><th className="sut-dar">Durum</th></tr></thead><tbody>{l.map((x, n) => <tr key={n}><td data-ad="Ana Branş"><b>{x.ana_brans}</b></td><td data-ad="Görev Sınıfı">{x.gorev_sinifi ?? 'Tüm sınıflar'}</td><td data-ad="Tesis">{x.tesis ?? 'Tüm yerler'}</td><td data-ad="Aktif / Eş Zamanlı İş" className="sayi">{x.aktif} / {x.es_zamanli_is}</td><td data-ad="Durum" className="sut-dar">{x.aktif >= x.es_zamanli_is ? <em className="rozet kirmizi">Kapasite dolu</em> : <em className="rozet yesil">Uygun</em>}</td></tr>)}</tbody></STablo></div>}</div>
    {yazar && <><div className="yan"><label htmlFor="fk-b">Ana Branş</label><input required id="fk-b" value={f.brans} onChange={(e) => setF({ ...f, brans: e.target.value })} />
    <label htmlFor="fk-s">Görev Sınıfı</label><select id="fk-s" value={f.sinif} onChange={(e) => setF({ ...f, sinif: e.target.value })}><option value="">Tüm sınıflar</option>{['G1', 'G2', 'G3', 'G4'].map((x) => <option key={x}>{x}</option>)}</select>
    <label htmlFor="fk-t">Tesis</label><select id="fk-t" value={f.tesis} onChange={(e) => setF({ ...f, tesis: e.target.value })}><option value="">Tüm yerler</option>{ts.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select></div>
    <label htmlFor="fk-a">Eş Zamanlı İş Sayısı</label><input id="fk-a" inputMode="numeric" value={f.adet} onChange={(e) => setF({ ...f, adet: e.target.value })} />
    <button className="btn2" disabled={!f.brans.trim() || !(Number(f.adet) > 0)} onClick={() => void yap(() => istek(`/firma/${id}/kapasite`, { brans: f.brans, sinif: f.sinif || undefined, tesis: f.tesis || undefined, adet: Number(f.adet) }).then(() => { setF({ brans: '', sinif: '', tesis: '', adet: '' }); return yk(); }), 'Kapasite kaydedildi.')}>Kapasiteyi Kaydet</button></>}</>;
}

/** YG-244, YG-1587: nöbet çizelgesinin teknik tarafı (branş nöbetleri, Nöbetçi Teknik Uzman; NBT-1); Teknik Müdür hazırlar, dönem başından en az 25 gün önce Operasyon Müdürüne iletir. */
export function NobetTeknikTaraf() {
  const [ad, setAd] = useState<{ kimlik: string; ad_soyad: string; katmanlar: string[] }[] | null>(null); const [donem, setDonem] = useState('');
  const [v, setV] = useState({ katman: 'Teknik Uzman', kullanici: '', baslangic: '', bitis: '', brans: '' }); const [l, setL] = useState<(typeof v)[]>([]); const [hata, setHata] = useState(''); const [not_, setNot] = useState('');
  useEffect(() => { void istek<NonNullable<typeof ad>>('/nobet/teknik-adaylar').then(setAd).catch(() => setAd(null)); }, []);
  if (!ad) return null;
  return (
    <>
      <Bolum b="Nöbet Çizelgesi · Teknik Taraf" />
      <div className="ozet">
        <SonucSatiri hata={hata} m={not_} />
        
        <div className="yan"><label htmlFor="nt-d">Dönem</label><input id="nt-d" type="month" value={donem} onChange={(e) => setDonem(e.target.value)} />
        <label htmlFor="nt-u">Kişi</label><select required id="nt-u" value={v.kullanici} onChange={(e) => setV({ ...v, kullanici: e.target.value })}><option value="">Seçiniz</option>{ad.filter((x) => x.katmanlar.includes(v.katman)).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select></div>
        <label htmlFor="nt-b">Branş</label><input id="nt-b" value={v.brans} onChange={(e) => setV({ ...v, brans: e.target.value })} />
        <div className="iki-tarih"><div><label htmlFor="nt-bs">Başlangıç</label><input required id="nt-bs" type="datetime-local" value={v.baslangic} onChange={(e) => setV({ ...v, baslangic: e.target.value })} /></div><div><label htmlFor="nt-bt">Bitiş</label><input required id="nt-bt" type="datetime-local" value={v.bitis} onChange={(e) => setV({ ...v, bitis: e.target.value })} /></div></div>
        <EksikSatiri eylem="Vardiya eklenemez" eksik={[!v.kullanici && 'Kişi', !v.baslangic && 'Başlangıç', !v.bitis && 'Bitiş'].filter((x): x is string => Boolean(x))} /><button className="btn2 birincil" disabled={!v.kullanici || !v.baslangic || !v.bitis} onClick={() => setL([...l, v])}>Vardiya Ekle</button>
        {/* CEO 15.12.2026: eklenen vardiyalar tabloda; gönderim standart Onaya Gönder düğmesiyle (Gönderilecek: rol) */}
        {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Nöbet</th><th>Kişi</th><th className="sut-dar">Başlangıç</th><th className="sut-dar">Bitiş</th></tr></thead><tbody>{l.map((x, n) => <tr key={n}><td data-ad="Nöbet"><b>{`Branş Nöbeti${x.brans ? ` (${x.brans})` : ''}`}</b></td><td data-ad="Kişi">{ad.find((a) => a.kimlik === x.kullanici)?.ad_soyad}</td><td data-ad="Başlangıç" className="sut-dar">{x.baslangic.split('T')[0]!.split('-').reverse().join('.')} {x.baslangic.split('T')[1]}</td><td data-ad="Bitiş" className="sut-dar">{x.bitis.split('T')[0]!.split('-').reverse().join('.')} {x.bitis.split('T')[1]}</td></tr>)}</tbody></STablo></div>}
        <div className="dugmeler"><OnayaGonder rol="Operasyon Müdürü" disabled={!l.length} onClick={() => { setHata(''); setNot(''); void istek<{ gec: boolean }>('/nobet/teknik-taraf', { donem, vardiyalar: l.map((x) => ({ ...x, baslangic: isoZaman(x.baslangic), bitis: isoZaman(x.bitis) })) }).then((r) => { setNot(r.gec ? 'Teknik taraf iletildi; süresinden sonra iletildiği kayda geçti.' : 'Teknik taraf Operasyon Müdürüne iletildi.'); setL([]); }).catch((x) => setHata((x as Error).message)); }}>Onaya Gönder</OnayaGonder></div>
      </div>
    </>
  );
}

/** YG-1473: Çözüm Ortağının acil birim fiyatları (çıkış, ekip-saat, ekipman); ekip-saat kartela bandı dışındaysa gerekçe. Müşteriye ve kartelaya gösterilmez. */
function AcilBirimFiyat({ id, yap }: { id: string; yap: (f: () => Promise<unknown>, t: string) => Promise<void> }) {
  const [v, setV] = useState<{ fiyat: { cikis_eur: string; ekip_saat_eur: string; ekipman_eur: string } | null; ekipSaatBandi: { alt: number; ust: number } | null } | null>(null);
  const [f, setF] = useState({ cikis: '', ekipSaat: '', ekipman: '', gerekce: '' });
  const yk = () => istek<NonNullable<typeof v>>(`/firma/${id}/acil-birim-fiyat`).then((r) => { setV(r); if (r.fiyat) setF({ cikis: r.fiyat.cikis_eur, ekipSaat: r.fiyat.ekip_saat_eur, ekipman: r.fiyat.ekipman_eur, gerekce: '' }); }).catch(() => setV(null));
  useEffect(() => { void yk(); }, [id]);
  if (!v) return null;
  const n = (x: string) => sayiOku(x);
  return <details><summary>Acil Birim Fiyatları</summary><Talimat b="Acil Birim Fiyatları" />
    {v.ekipSaatBandi && <Aciklama>{`Ekip-saat kartela bandı: ${ay(v.ekipSaatBandi.alt.toLocaleString('tr-TR', { minimumFractionDigits: 2 }))}–${ay(v.ekipSaatBandi.ust.toLocaleString('tr-TR', { minimumFractionDigits: 2 }))} EUR`}</Aciklama>}
    <div className="yan"><label htmlFor="af-c">Çıkış (EUR)</label><input id="af-c" inputMode="decimal" value={f.cikis} onChange={(e) => setF({ ...f, cikis: e.target.value })} />
    <label htmlFor="af-e">Ekip-Saat (EUR)</label><input id="af-e" inputMode="decimal" value={f.ekipSaat} onChange={(e) => setF({ ...f, ekipSaat: e.target.value })} />
    <label htmlFor="af-k">Ekipman (EUR)</label><input id="af-k" inputMode="decimal" value={f.ekipman} onChange={(e) => setF({ ...f, ekipman: e.target.value })} /></div>
    <label htmlFor="af-g">Bant Dışı Gerekçe</label><input id="af-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/firma/${id}/acil-birim-fiyat`, { cikis: n(f.cikis), ekipSaat: n(f.ekipSaat), ekipman: f.ekipman ? n(f.ekipman) : 0, gerekce: f.gerekce || undefined }).then(yk), 'Acil birim fiyatları kaydedildi.')}>Kaydet</button></details>;
}

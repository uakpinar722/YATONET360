import { AD } from './AlanDeger';
import { DigerGirdi } from './DigerGirdi';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { DurumSatiri, SonucSatiri, hataIletisi } from './DurumSatiri';
import { STablo, veriSirala, durumRenk, type Sira } from './SiraliTablo';
import { ParcaliSatir } from './ParcaliSatir';
import { SonTarih } from './SonTarih';
import { useSayfa } from './Sayfalama';
import { Bos } from './Bos';
import { BilgiSinifiPolitikasi } from './Nitelik';
import { useContext, useEffect, useState } from 'react';
import { IlkOn, KonuSayfasi, OturumBaglami, bekleyenSayilari, useIlkOn } from './SiradakiAdim';
import { damga, sayiOku, tarih, tarihSaat, digerAd, digerEksik } from './bicim';
import { istek } from './api';
import { BelgeSec } from './Kalite';
import { OlayKayitlari, SaglayiciMatrisi } from './DosyaEk';
import { Bolum, Talimat } from './BolumAciklama';
import { basHarfBuyuk } from './Yazim';
import { dugmeRenk } from './dugmeRenk';

const OLAY = ['Yanlış alıcıya e-posta', 'Açık paylaşım bağlantısı', 'Kayıp çıktı', 'Yetkisiz görüntüleme', 'Cihaz kaybı veya çalınması', 'Teknik güvenlik olayı', 'Diğer'];
const HAK = ['İşlenip işlenmediğini öğrenme', 'İşlenmişse bilgi talep etme', 'Amacını ve amaca uygun kullanımı öğrenme', 'Aktarıldığı üçüncü kişileri bilme', 'Düzeltme isteme', 'Silme veya yok etme isteme', 'Düzeltme/silmenin üçüncü kişilere bildirilmesi', 'Otomatik analiz sonucuna itiraz', 'Zararın giderilmesi', 'Pazarlama onayını geri alma'];

function useYap() {
  const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const yap = async (f: () => Promise<unknown>, tamam: string) => { setHata(''); setNot(''); try { await f(); setNot(tamam); } catch (e) { setHata((e as Error).message); } };
  const Mesaj = () => <SonucSatiri hata={hata} m={not} />; // DRM-1: hata kırmızı engel, sonuç yeşil tamam
  return { yap, Mesaj };
}

/** YG-1201: her ekrandan erişilir. */
export function IhlalBildir({ kapat }: { kapat: () => void }) {
  const [kt, setKt] = useState('');
  const { yap, Mesaj } = useYap(); const [t, setT] = useState(OLAY[0]!); const [td, setTd] = useState(''); const [o, setO] = useState('');
  return <div className="ozet"><b>⚠ Veri İhlali Bildir</b><Mesaj />
    <label htmlFor="vi-t">Olay Türü</label><select id="vi-t" value={t} onChange={(e) => setT(e.target.value)}>{OLAY.map((x) => <option key={x}>{x}</option>)}</select><DigerGirdi id="vi-td" secim={t} deger={td} degis={setTd} ad="Olay Türü" />
    <label htmlFor="vi-o">Kısa Açıklama</label><textarea required id="vi-o" value={o} onChange={(e) => setO(e.target.value)} />
    <label htmlFor="ih-kt">Karşı Taraf (Verisi Etkilenen Firma veya Kurum, Varsa)</label><input id="ih-kt" value={kt} onChange={(e) => setKt(e.target.value)} />
    <div className="dugmeler"><button className="btn2 ertele" disabled={!o.trim() || digerEksik(t, td)} onClick={() => void yap(() => istek('/veri-ihlali', { olayTuru: t, olayTuruDiger: td, ozet: o, karsiTaraf: kt || undefined }).then(() => { setO(''); setKt(''); setTd(''); }), 'Bildiriminiz Bilgi İşlem Uzmanı ile Hukuk, Risk ve Uyum Direktörüne iletildi.')}>Bildir</button><button className="btn2 hayir cerceve" onClick={kapat}>Kapat</button></div>
  </div>;
}

type Ihlal = { kimlik: string; olay_no: string; ozet: string; olay_turu: string; olay_turu_diger?: string | null; ogrenme_zamani: string; ust_yonetim_bilgi_zamani: string | null; bulgu_surumu: number; bildirim_karari: string | null; kurul_bildirim_zamani: string | null; durum: string };
type Basvuru = { kimlik: string; basvuru_no: string; basvuran_ad_soyad: string; son_yanit_tarihi: string; kimlik_dogrulandi: boolean; karar: string | null; durum: string; arama_sonucu: Record<string, number> | null };
type Liste = { kimlik: string; yil: number; imha_donemi: string; durum: string; kalemler: { kimlik: string; grup: string; ozet: string; durum: string; sorumlu_unvan: string }[] };

function kalan(z: string) { const s = (new Date(z).getTime() + 72 * 3_600_000 - Date.now()) / 3_600_000; return s < 0 ? '72 saat aşıldı' : `${Math.floor(s)} saat kaldı`; }

/** YG-1027 */
function RizaKayitlari() {
  const [l, setL] = useState<{ kimlik: string; ad_soyad: string; riza_turu: string; amac: string | null; kanal: string | null; durum: string; kaynak: string }[]>([]);
  useEffect(() => { void istek<typeof l>('/riza-kayitlari').then(setL).catch(() => {}); }, []);
  if (!l.length) return null;
  return <><Bolum b="Rıza ve Ticari İleti Kayıtları" /><div className="tablo"><STablo className="kartli"><thead><tr><th>Ad Soyad</th><th>Rıza Türü</th><th>Amaç</th><th className="sut-dar">Kanal</th><th className="sut-dar">Durum</th><th>Kaynak</th></tr></thead>
    <tbody><IlkOn l={l} sutun={6} ciz={(x) => <tr key={x.kimlik}><td data-ad="Ad Soyad"><b>{x.ad_soyad}</b></td><td data-ad="Rıza Türü">{x.riza_turu}</td><td data-ad="Amaç">{x.amac || '—'}</td><td data-ad="Kanal" className="sut-dar">{x.kanal || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="Kaynak">{x.kaynak}</td></tr>} /></tbody></STablo></div></>;
}

/** YG-1187: amaç ve dönemle arama. */
export function DenetimArama() {
  const { yap, Mesaj } = useYap(); const [f, setF] = useState({ amac: '', baslangic: '', bitis: '', eylem: '', tablo: '', nesne: '' }); const [v, setV] = useState<{ izler: { kimlik: string; olay_zamani: string; eylem: string; aktor: string | null; gerekce: string | null }[]; degisiklikler: { kimlik: string; zaman: string; tablo: string; nesne: string | null; aktor: string | null; degisen: object }[]; goruntulemeler?: { kimlik: string; zaman: string; yol: string; aktor: string | null; hizmet: string | null; amac: string | null; bilgi_sinifi: string }[] } | null>(null);
  return <><Bolum b="Amaçlı Denetim Araması" /><Mesaj />
    <label htmlFor="dn-a">Amaç</label><input required id="dn-a" value={f.amac} onChange={(e) => setF({ ...f, amac: e.target.value })} />
    <div className="iki-tarih"><div><label htmlFor="dn-b">Başlangıç</label><input required id="dn-b" type="date" value={f.baslangic} onChange={(e) => setF({ ...f, baslangic: e.target.value })} /></div><div><label htmlFor="dn-s">Bitiş</label><input required id="dn-s" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /></div></div>
    <label htmlFor="dn-e">Eylem</label><input id="dn-e" value={f.eylem} onChange={(e) => setF({ ...f, eylem: e.target.value })} /><label htmlFor="dn-t">Tablo</label><input id="dn-t" value={f.tablo} onChange={(e) => setF({ ...f, tablo: e.target.value })} /><label htmlFor="dn-n">Kayıt Kimliği (Teknik İnceleme İçin)</label><input id="dn-n" value={f.nesne} onChange={(e) => setF({ ...f, nesne: e.target.value.trim() })} />
    <button className="btn2" disabled={!f.amac.trim() || !f.baslangic || !f.bitis} onClick={() => void yap(() => istek<NonNullable<typeof v>>(`/denetim/arama?${new URLSearchParams(f).toString()}`).then(setV), 'Arama kayda geçti.')}>Ara</button>
    {v && v.izler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Olay Zamanı</th><th>Aktör</th><th>Eylem</th><th>Gerekçe</th></tr></thead>
      <tbody>{v.izler.slice(0, 100).map((x) => <tr key={x.kimlik}><td data-ad="Olay Zamanı" className="sut-dar"><b>{damga(x.olay_zamani)}</b></td><td data-ad="Aktör">{x.aktor ?? 'Sistem'}</td><td data-ad="Eylem">{x.eylem}</td><td data-ad="Gerekçe">{x.gerekce || '—'}</td></tr>)}</tbody></STablo></div>}
    {v && v.degisiklikler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Aktör</th><th className="sut-dar">Tablo</th><th>Değişen Alanlar</th></tr></thead>
      <tbody>{v.degisiklikler.slice(0, 100).map((x) => <tr key={x.kimlik}><td data-ad="Zaman" className="sut-dar"><b>{damga(x.zaman)}</b></td><td data-ad="Aktör">{x.aktor ?? 'Sistem'}</td><td data-ad="Tablo" className="sut-dar">{x.tablo}</td><td data-ad="Değişen Alanlar">{JSON.stringify(x.degisen).slice(0, 300)}</td></tr>)}</tbody></STablo></div>}
    {(v?.goruntulemeler ?? []).length > 0 && <Bolum b="Görüntülemeler" />}{/* YG-1109 */}
    {(v?.goruntulemeler ?? []).length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Zaman</th><th>Aktör</th><th>Yol</th><th>Hizmet</th><th>Amaç</th><th className="sut-dar">Bilgi Sınıfı</th></tr></thead>
      <tbody>{(v?.goruntulemeler ?? []).slice(0, 100).map((x) => <tr key={`g-${x.kimlik}`}><td data-ad="Zaman" className="sut-dar"><b>{damga(x.zaman)}</b></td><td data-ad="Aktör">{x.aktor ?? '—'}</td><td data-ad="Yol">{x.yol}</td><td data-ad="Hizmet">{x.amac ? x.hizmet : '—'}</td><td data-ad="Amaç">{x.amac || '—'}</td><td data-ad="Bilgi Sınıfı" className="sut-dar">{x.amac ? x.bilgi_sinifi : '—'}</td></tr>)}</tbody></STablo></div>}</>;
}

/** YG-1546, YG-1547: görev, kanıt, doğrulama. */
function UyumGorevleri() {
  const { yap, Mesaj } = useYap(); const [l, setL] = useState<{ kimlik: string; ad: string; nesne_turu?: string; konu?: string | null; son_tarih: string; sorumlu_rol: string; dogrulayan_rol: string; gerekli_kanit: string; durum: string; kanit_yukler?: boolean; dogrular?: boolean; renk?: string }[]>([]); const [b, setB] = useState<Record<string, string>>({});
  const yk = () => istek<typeof l>('/uyum-gorevleri').then(setL);
  useEffect(() => { void yk().catch(() => {}); }, []);
  const ilk = useIlkOn(l); // EKSD-24: ilk 10 görev
  if (!l.length) return null;
  return <><Bolum b="Uyum Görevleri" /><Mesaj />{ilk.gorunen.map((x) => <div className="ozet kart-sol uyum-kart" key={x.kimlik}>{/* CEO 11.12.2026 */}
    <div className="ust2"><b>{basHarfBuyuk(x.ad)}{x.konu ? ` · ${x.konu}` : ''}</b><em className={`rozet ${x.renk ?? 'gri'}`}>{x.renk === 'kirmizi' ? 'Gecikti' : x.renk === 'sari' ? 'Süresi Yaklaşıyor' : 'Süresi Var'}</em></div>
    <div className="uk-bilgi"><SonTarih zaman={x.son_tarih} gecikmis={x.renk === 'kirmizi'} /><span className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</span>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</div>
    {/* CEO 14.12.2026: kim yükler, kim doğrular ve sıradaki adım açık yazılır */}
    <AD et="Konu">{x.nesne_turu === 'Fatura No' ? 'Fatura' : (x.nesne_turu ?? '—')}{x.konu ? ` · ${x.konu}` : ''}</AD>
    <AD et="Sorumlu">{x.sorumlu_rol}</AD>
    <AD et="Doğrulayan">{x.dogrulayan_rol}</AD>
    <ParcaliSatir parcalar={[`Gerekli Kanıt: ${x.gerekli_kanit}`, `Sıradaki Adım: ${x.durum === 'Açık' ? 'Kanıt dosyasını seçip Kanıtı Kaydet ile yükleyiniz; ardından doğrulayan rol kapatır.' : 'Doğrulayan rol kanıtı inceleyip Doğrula ve Kapat ile kapatır.'}`]} />
    <div className="uk-kanit">{x.durum === 'Açık' && x.kanit_yukler && <><BelgeSec ad="Uyum Kanıtı" bagTuru="Uyum Görevi" bagKimligi={x.kimlik} deger={b[x.kimlik] ?? ''} sec={(z: string) => setB({ ...b, [x.kimlik]: z })} /><button className="btn2 kucuk birincil" disabled={!b[x.kimlik]} onClick={() => void yap(() => istek(`/uyum-gorevi/${x.kimlik}/kanit`, { belge: b[x.kimlik] }).then(yk), 'Kanıt yüklendi.')}>Kanıtı Kaydet</button></>}{x.durum === 'Kanıt Yüklendi' && x.dogrular && <button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/uyum-gorevi/${x.kimlik}/dogrula`, {}).then(yk), 'Görev kapatıldı.')}>Doğrula ve Kapat</button>}</div></div>)}{ilk.tumu}</>;
}

/** YG-1544: VERBİS eşik kontrolü; önceki yılın ortalama çalışan sayısı ve bilanço toplamı eşiklerle; bilanço Muhasebe ve Finans Uzmanınca girilir. */
function VerbisEsik() {
  const [v, setV] = useState<{ yil: number; ortalamaCalisan: number; bilancoTl: number | null; calisanEsigi: number; bilancoEsigi: number; asildi: boolean } | null>(null); const [tl, setTl] = useState(''); const [m, setM] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>('/verbis-esik').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const sayi = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <><Bolum b="VERBİS Eşik Kontrolü" ad={`VERBİS Eşik Kontrolü · ${v.yil}`} /><SonucSatiri m={m} />
    {/* CEO 11.12.2026: değer ve eşik karşılaştırmalı çubuklar, sonuç bandı, bilanço girişi kutuda */}
    <div className={v.asildi ? 'verbis-sonuc asildi' : 'verbis-sonuc'} role="status"><b>{v.asildi ? 'Eşik Aşıldı · VERBİS Kaydı Zorunlu' : 'Eşik Aşılmadı · VERBİS Kaydı Gerekmiyor'}</b><span>{v.asildi ? 'Ölçütlerden en az biri eşiği geçtiği için VERBİS kaydı görevi açıldı.' : 'İki ölçüt de eşiğin altında.'}</span></div>
    <div className="verbis-olcut">{[{ et: 'Ortalama Çalışan Sayısı', deger: v.ortalamaCalisan, esik: v.calisanEsigi, yazi: v.ortalamaCalisan.toLocaleString('tr-TR'), esikYazi: v.calisanEsigi.toLocaleString('tr-TR') }, { et: 'Yıllık Bilanço Toplamı', deger: v.bilancoTl, esik: v.bilancoEsigi, yazi: v.bilancoTl === null ? 'Girilmedi' : `${sayi(v.bilancoTl)} TL`, esikYazi: `${sayi(v.bilancoEsigi)} TL` }].map((o) => {
      const oran = o.deger === null ? null : Math.round((o.deger / o.esik) * 100); const asti = oran !== null && oran >= 100;
      return <div key={o.et} className="vo-kart"><div className="vo-ust"><span className="vo-et">{o.et}</span><span className={`rozet ${oran === null ? 'gri' : asti ? 'kirmizi' : 'yesil'}`}>{oran === null ? 'Veri Yok' : asti ? 'Eşik Aşıldı' : 'Eşik Altında'}</span></div>
        <div className="vo-deger">{o.yazi}</div><div className="vo-cubuk"><span style={{ width: `${Math.min(100, oran ?? 0)}%` }} className={asti ? 'asti' : ''} /></div><div className="vo-esik">Eşik: {o.esikYazi}{oran !== null && ` · %${oran.toLocaleString('tr-TR')}`}</div></div>; })}</div>
    <div className="form-kutu"><div className="fk-baslik">Yıllık Bilanço Toplamı</div>
    <label htmlFor="vb-tl">Bilanço Toplamı (TL)</label><input required id="vb-tl" inputMode="decimal" value={tl} onChange={(e) => setTl(e.target.value)} />
    <div className="dugmeler sag"><button className="btn2 kucuk btn-olumlu" disabled={!tl} onClick={() => void istek<NonNullable<typeof v>>('/yillik-bilanco', { yil: v.yil, toplamTl: sayiOku(tl) }).then((r) => { setV(r); setTl(''); setM('Bilanço toplamı kaydedildi.'); }).catch((e) => setM(hataIletisi(e)))}>Bilanço Toplamını Kaydet</button></div></div></>;
}

/** YG-1000: hizmet hesabı envanteri; envantere girmemiş hizmet hesapları ayrıca listelenir. */
function HizmetHesaplari() {
  type H = { kullanici_ref: string; ad_soyad: string; sahip: string; amac: string; anahtar_turu: string; anahtar_bitis: string; calisma_zamani: string; entegrasyon: string | null; durum: string; askiya_alma_nedeni: string | null };
  const [v, setV] = useState<{ kayitlar: H[]; kayitsiz: { kimlik: string; ad_soyad: string }[] } | null>(null); const [m, setM] = useState('');
  const bos = { hesap: '', sahipRol: '', amac: '', eristigiVeri: '', anahtarTuru: 'API Anahtarı', anahtarBitis: '', kaynakAdres: '', calismaZamani: '', kapanisYontemi: '' };
  const [f, setF] = useState(bos);
  const yk = () => istek<NonNullable<typeof v>>('/hizmet-hesabi-envanteri').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const A: [keyof typeof bos, string][] = [['sahipRol', 'Sahip Rol'], ['amac', 'Amaç'], ['eristigiVeri', 'Eriştiği Veri'], ['anahtarBitis', 'Anahtar Bitişi (YYYY-AA-GG)'], ['kaynakAdres', 'Kaynak Adres'], ['calismaZamani', 'Çalışma Zamanı'], ['kapanisYontemi', 'Kapanış Yöntemi']];
  return <><Bolum b="Hizmet Hesapları" /><SonucSatiri m={m} />
    {v.kayitlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Hesap</th><th>Sahip</th><th>Amaç</th><th className="sut-dar">Anahtar Türü</th><th className="sut-dar">Anahtar Bitişi</th><th>Çalışma Zamanı</th><th>Entegrasyon</th><th className="sut-dar">Durum</th><th>Askıya Alma Nedeni</th></tr></thead>
      <tbody><IlkOn l={v.kayitlar} sutun={9} ciz={(x) => <tr key={x.kullanici_ref}><td data-ad="Hesap"><b>{x.ad_soyad}</b></td><td data-ad="Sahip">{x.sahip}</td><td data-ad="Amaç">{x.amac}</td><td data-ad="Anahtar Türü" className="sut-dar">{x.anahtar_turu}</td><td data-ad="Anahtar Bitişi" className="sut-dar">{tarih(x.anahtar_bitis)}</td><td data-ad="Çalışma Zamanı">{x.calisma_zamani}</td><td data-ad="Entegrasyon">{x.entegrasyon || '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em></td><td data-ad="Askıya Alma Nedeni">{x.askiya_alma_nedeni || '—'}</td></tr>} /></tbody></STablo></div>}
    {v.kayitsiz.length > 0 && <DurumSatiri tur="dikkat" bas="Envantere kaydedilmemiş hizmet hesabı var">{v.kayitsiz.map((x) => x.ad_soyad).join(', ')}.</DurumSatiri>}
    {v.kayitsiz.length > 0 && <div className="ozet">
      <div className="yan"><label htmlFor="hh-h">Hesap</label><select required id="hh-h" value={f.hesap} onChange={(e) => setF({ ...f, hesap: e.target.value })}><option value="">Seçiniz</option>{v.kayitsiz.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad_soyad}</option>)}</select>
      <label htmlFor="hh-a">Anahtar Türü</label><select id="hh-a" value={f.anahtarTuru} onChange={(e) => setF({ ...f, anahtarTuru: e.target.value })}><option value="API Anahtarı">Entegrasyon Anahtarı</option><option>Sertifika</option></select></div>
      {A.map(([k, l]) => <div key={k}><label htmlFor={`hh-${k}`}>{l}</label><input id={`hh-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>)}
      <button className="btn2 kucuk birincil" disabled={!f.hesap} onClick={() => void istek('/hizmet-hesabi-envanteri', f).then(() => { setM('Hizmet hesabı envantere kaydedildi.'); setF(bos); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Kaydet</button></div>}</>;
}

/** YG-510: role göre tekrar sıklığı, sessiz saat ve birleştirme; Kritik bildirim etkilenmez. */
function BildirimKurallari() {
  type K = { rol: string; tekrar_dakika: number | null; sessiz_baslangic: string | null; sessiz_bitis: string | null; birlestir: boolean };
  const [v, setV] = useState<{ roller: string[]; kurallar: K[] } | null>(null); const [m, setM] = useState('');
  const [f, setF] = useState({ rol: '', tekrar: '', bas: '', bit: '', birlestir: false });
  const yk = () => istek<NonNullable<typeof v>>('/bildirim-kurali').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <><Bolum b="Bildirim Kuralları" /><SonucSatiri m={m} />
    
    {v.kurallar.map((x) => <div className="ozet" key={x.rol}>{x.rol} · Tekrar: {x.tekrar_dakika ? `${x.tekrar_dakika} dk` : '—'} · Sessiz Saat: {x.sessiz_baslangic ? `${x.sessiz_baslangic}–${x.sessiz_bitis}` : '—'} · Birleştirme: {x.birlestir ? 'Evet' : 'Hayır'}</div>)}
    <div className="yan"><label htmlFor="bk-r">Rol</label><select required id="bk-r" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}><option value="">Seçiniz</option>{v.roller.map((r) => <option key={r}>{r}</option>)}</select>
    <label htmlFor="bk-t">Tekrar Süresi (Dakika)</label><input id="bk-t" inputMode="numeric" value={f.tekrar} onChange={(e) => setF({ ...f, tekrar: e.target.value })} />
    <label htmlFor="bk-b">Sessiz Saat Başlangıcı (SS:DD)</label><input id="bk-b" value={f.bas} onChange={(e) => setF({ ...f, bas: e.target.value })} /></div>
    <label htmlFor="bk-s">Sessiz Saat Bitişi (SS:DD)</label><input id="bk-s" value={f.bit} onChange={(e) => setF({ ...f, bit: e.target.value })} />
    <label className="kutu"><input type="checkbox" checked={f.birlestir} onChange={(e) => setF({ ...f, birlestir: e.target.checked })} /><span>Bekleyen İletilerle Birleştir</span></label>
    <button className="btn2 kucuk birincil" disabled={!f.rol} onClick={() => void istek('/bildirim-kurali', { rol: f.rol, tekrarDakika: f.tekrar ? Number(f.tekrar) : null, sessizBaslangic: f.bas || null, sessizBitis: f.bit || null, birlestir: f.birlestir }).then(() => { setM('Bildirim kuralı kaydedildi.'); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Kaydet</button></>;
}

/** YG-1309: başarısız gönderimler; kök neden ve gerekçeyle düzeltilip yeniden çalıştırılır. */
function BasarisizGonderimler() {
  type G = { kimlik: string; kanal: string; konu: string; hedef: string; deneme: number; son_hata: string | null; kok_neden: string | null; dosya_no: string | null; yeniden: number };
  const [v, setV] = useState<{ kokNedenler: string[]; satirlar: G[] } | null>(null); const [m, setM] = useState('');
  const [s, setS] = useState(''); const [f, setF] = useState({ hedef: '', kokNeden: '', gerekce: '' });
  const yk = () => istek<NonNullable<typeof v>>('/gonderim/basarisiz').then(setV).catch(() => setV(null));
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  return <><Bolum b="Başarısız Gönderimler" /><SonucSatiri m={m} />{v.satirlar.length === 0 && <Bos m="Başarısız gönderim bulunmamaktadır." adim="Dış ileti gönderilemediğinde burada görünür; düzeltip yeniden çalıştırırsınız." />}
    {v.satirlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Kanal</th><th>Konu</th><th>Hedef</th><th className="sut-dar">Dosya No</th><th>Kök Neden</th><th>Son Hata</th><th className="tutar">Yeniden Çalıştırma</th><th>İşlem</th></tr></thead>
      <tbody><IlkOn l={v.satirlar} sutun={8} ciz={(x) => <tr key={x.kimlik}><td data-ad="Kanal" className="sut-dar"><b>{x.kanal}</b></td><td data-ad="Konu">{x.konu}</td><td data-ad="Hedef">{x.hedef}</td><td data-ad="Dosya No" className="sut-dar">{x.dosya_no || '—'}</td><td data-ad="Kök Neden">{x.kok_neden ?? <em className="rozet kirmizi">Kök neden belirlenmedi</em>}</td><td data-ad="Son Hata">{x.son_hata || '—'}</td><td data-ad="Yeniden Çalıştırma" className="tutar">{x.yeniden || '—'}</td>
      <td data-ad="İşlem">{s === x.kimlik ? <div>
        <div className="yan"><label htmlFor="bg-h">Hedef (Değişmeyecekse Boş Bırakınız)</label><input id="bg-h" value={f.hedef} onChange={(e) => setF({ ...f, hedef: e.target.value })} />
        <label htmlFor="bg-k">Kök Neden</label><select required id="bg-k" value={f.kokNeden} onChange={(e) => setF({ ...f, kokNeden: e.target.value })}><option value="">Seçiniz</option>{v.kokNedenler.map((k) => <option key={k}>{k}</option>)}</select></div>
        <label htmlFor="bg-g">Gerekçe</label><input required id="bg-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
        <button className="btn2 kucuk birincil" disabled={!f.kokNeden || !f.gerekce.trim()} onClick={() => void istek(`/gonderim/${x.kimlik}/yeniden`, f).then(() => { setM('Gönderim yeniden kuyruğa alındı.'); setS(''); setF({ hedef: '', kokNeden: '', gerekce: '' }); return yk(); }).catch((e) => setM(hataIletisi(e)))}>Yeniden Çalıştır</button></div>
        : <> <button className="btn2 kucuk birincil" onClick={() => { setS(x.kimlik); setF({ hedef: '', kokNeden: x.kok_neden ?? '', gerekce: '' }); }}>Düzenle ve Yeniden Çalıştır</button></>}</td></tr>} /></tbody></STablo></div>}</>;
}

/** YG-1316: zamanlanmış işlerin son çalışması; gecikme, çakışma ve hata görünür. */
function ZamanlanmisIsler() {
  type Z = { ad: string; etki: string; son_bitis: string | null; son_sure_ms: number | null; son_hata: string | null; cakisma_sayisi: number; gecikti: boolean };
  const [l, setL] = useState<Z[] | null>(null);
  useEffect(() => { void istek<Z[]>('/zamanlanmis-isler').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  return <><Bolum b="Zamanlanmış İşler" />{l.length === 0 && <Bos m="Çalışma kaydı bulunmamaktadır." adim="Zamanlanmış işler çalıştıkça çalışma kayıtları burada görünür." />}
    {l.map((x) => <div className={x.gecikti || x.son_hata ? 'hata' : 'ozet'} key={x.ad}>{x.ad} · Son Bitiş: {x.son_bitis ? tarihSaat(x.son_bitis) : '—'}{x.son_sure_ms !== null ? ` · ${(x.son_sure_ms / 1000).toLocaleString('tr-TR')} sn` : ''}{x.gecikti ? ' · Gecikti' : ''}{x.cakisma_sayisi ? ` · Çakışma: ${x.cakisma_sayisi}` : ''}{x.son_hata ? ` · Hata: ${x.son_hata}` : ''}
      {(x.gecikti || x.son_hata) && <AD et="Etkilenen çıktılar">{x.etki}</AD>}</div>)}</>;
}

/** YG-1354: arka plan işleri; sürenler önce, etkilenen kayıt ve hata özetiyle. */
function ArkaPlanIsleri() {
  type A = { kimlik: string; tur: string; kaynak: string; baslatan: string | null; baslangic: string; bitis: string | null; sonuc: string; etkilenen_kayit: number | null; hata: string | null };
  const [l, setL] = useState<A[] | null>(null);
  useEffect(() => { void istek<A[]>('/arka-plan-isleri').then(setL).catch(() => setL(null)); }, []);
  if (!l) return null;
  return <><Bolum b="Arka Plan İşleri" />{l.length === 0 && <Bos m="İş kaydı bulunmamaktadır." adim="Arka planda çalışan işler burada sonucuyla görünür." />}
    {l.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>İş</th><th className="sut-dar">Sonuç</th><th className="sut-dar">Başlangıç</th><th className="sut-dar">Bitiş</th><th className="tutar">Kayıt</th><th>Başlatan</th></tr></thead>
      <tbody><IlkOn l={l} sutun={6} ciz={(x) => <tr key={x.kimlik}><td>{x.tur}{x.hata ? <div className="not eksi">{x.hata}</div> : null}</td><td className="sut-dar"><em className={`rozet ${durumRenk(x.sonuc)}`}>{x.sonuc === 'Sürüyor' ? 'İşlem Sürüyor' : x.sonuc}</em></td><td className="sut-dar">{tarihSaat(x.baslangic)}</td><td className="sut-dar">{x.bitis ? tarihSaat(x.bitis) : '—'}</td><td className="tutar">{x.etkilenen_kayit ?? '—'}</td><td>{x.baslatan ?? '—'}</td></tr>} /></tbody></STablo></div>}</>;
}

/** YG-1276, YG-1642, YG-1645: yedek kayıtları, başarısız yedeği olay kaydına bağlama ve geri yükleme testi kaydı. */
function Yedekler() {
  type V = { yedekler: { kimlik: string; tur: string; baslangic: string; durum: string; hata: string | null; satir_sayisi: string | null; olay_no: string | null }[]; testler: { tur: string; sonuc: string; kabul: string | null; zaman: string }[] };
  const [v, setV] = useState<V | null>(null); const [m, setM] = useState('');
  const [f, setF] = useState({ tur: 'Örnek Kayıt', surecSinifi: 'Kritik', iliski: false, butunluk: false, entegrasyon: false, ornekAkis: false, kurtarma: '', kayip: '', kayitTutarli: false, belge: false, yetki: false, not: '' });
  const yk = () => istek<V>('/yedekler').then(setV).catch(() => {});
  useEffect(() => { void yk(); }, []);
  if (!v) return null;
  const is = (yol: string, g: object, t: (r: any) => string) => void istek(yol, g).then((r) => { setM(t(r)); return yk(); }).catch((e) => setM(hataIletisi(e)));
  return <><Bolum b="Yedekler" /><SonucSatiri m={m} />{v.yedekler.length === 0 && <Bos m="Yedek kaydı bulunmamaktadır." adim="Otomatik yedek alındığında burada kaydı görünür." />}
    {v.yedekler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Başlangıç</th><th className="sut-dar">Tür</th><th className="sut-dar">Durum</th><th>Hata</th><th className="sut-dar">Olay</th></tr></thead>
      <tbody><IlkOn l={v.yedekler} sutun={5} ciz={(x) => { const sorun = x.durum === 'Başarısız' || x.durum === 'Eksik Set'; return <tr key={x.kimlik}><td className="sut-dar">{tarihSaat(x.baslangic)}</td><td className="sut-dar">{x.tur}</td><td className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td>{x.hata ?? '—'}</td>
        <td className="sut-dar">{x.olay_no ?? (sorun ? <button className="btn2 kucuk birincil" onClick={() => is(`/yedek/${x.kimlik}/olay-bagla`, {}, (r) => `Olay kaydı açıldı: ${r.olayNo}`)}>Olay Kaydına Bağla</button> : '—')}</td></tr>; }} /></tbody></STablo></div>}
    <Bolum b="Geri Yükleme Testleri" />
    {v.testler.length === 0 && <Bos m="Geri yükleme testi kaydı bulunmamaktadır." adim="Aşağıdaki formla ilk geri yükleme testini kaydediniz." />}
    {v.testler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Tür</th><th className="sut-dar">Sonuç</th><th>Kabul</th><th className="sut-dar">Tarih</th></tr></thead>
      <tbody>{v.testler.map((x, i) => <tr key={i}><td>{x.tur}</td><td className="sut-dar"><em className={`rozet ${durumRenk(x.sonuc)}`}>{x.sonuc}</em></td><td>{x.kabul || '—'}</td><td className="sut-dar">{tarih(x.zaman)}</td></tr>)}</tbody></STablo></div>}
    <div className="ozet">
      <div className="yan"><label htmlFor="gy-tur">Test Türü</label><select id="gy-tur" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{['Örnek Kayıt', 'Tam Sistem', 'Felaket Tatbikatı'].map((d) => <option key={d}>{d}</option>)}</select>
      <label htmlFor="gy-k">Kurtarma Süresi (Dakika)</label><input id="gy-k" inputMode="numeric" value={f.kurtarma} onChange={(e) => setF({ ...f, kurtarma: e.target.value })} />
      <label htmlFor="gy-v">Veri Kaybı Süresi (Dakika)</label><input id="gy-v" inputMode="numeric" value={f.kayip} onChange={(e) => setF({ ...f, kayip: e.target.value })} /></div>
      <label className="kutu"><input type="checkbox" checked={f.kayitTutarli} onChange={(e) => setF({ ...f, kayitTutarli: e.target.checked })} /><span>Kayıt Sayıları Tutarlı</span></label>
      <label className="kutu"><input type="checkbox" checked={f.belge} onChange={(e) => setF({ ...f, belge: e.target.checked })} /><span>Belgelere Erişiliyor</span></label>
      <label className="kutu"><input type="checkbox" checked={f.yetki} onChange={(e) => setF({ ...f, yetki: e.target.checked })} /><span>Yetkiler Tutarlı</span></label>
      <label className="kutu"><input type="checkbox" checked={f.iliski} onChange={(e) => setF({ ...f, iliski: e.target.checked })} /><span>İlişkiler Tutarlı</span></label>
      <label className="kutu"><input type="checkbox" checked={f.butunluk} onChange={(e) => setF({ ...f, butunluk: e.target.checked })} /><span>Bütünlük Özeti Uyuşuyor</span></label>
      <label className="kutu"><input type="checkbox" checked={f.entegrasyon} onChange={(e) => setF({ ...f, entegrasyon: e.target.checked })} /><span>Entegrasyonlar Çalışıyor</span></label>
      <label className="kutu"><input type="checkbox" checked={f.ornekAkis} onChange={(e) => setF({ ...f, ornekAkis: e.target.checked })} /><span>Örnek İş Akışı Başarılı</span></label>
      <label htmlFor="gy-s">Süreç Sınıfı</label><select id="gy-s" value={f.surecSinifi} onChange={(e) => setF({ ...f, surecSinifi: e.target.value })}>{['Kritik', 'Önemli', 'Destek'].map((d) => <option key={d}>{d}</option>)}</select>
      <label htmlFor="gy-n">Not</label><input id="gy-n" value={f.not} onChange={(e) => setF({ ...f, not: e.target.value })} />
      <button className="btn2 kucuk birincil" disabled={f.kurtarma === '' || f.kayip === ''} onClick={() => is('/geri-yukleme-testi', { ...f, kurtarma: sayiOku(f.kurtarma, false), kayip: sayiOku(f.kayip, false) }, (r) => `Test kaydedildi: ${r.sonuc}${f.tur === 'Örnek Kayıt' ? '' : ' · onay kartı açıldı'}`)}>Testi Kaydet</button>
    </div></>;
}

/** YG-1224: kayıt türlerinin saklama grubuna bağlanışı; grubu belirlenmemiş kişisel veri taşıyan kayıt türleri ayrı listelenir. */
function SaklamaKapsami() {
  const [v, setV] = useState<{ ozet: Record<string, number>; kayitlar: { tablo: string; grup: string | null; dayanak: string }[] } | null>(null);
  useEffect(() => { void istek<NonNullable<typeof v>>('/kvkk/saklama-kapsami').then(setV).catch(() => setV(null)); }, []);
  if (!v) return null;
  const bekleyen = v.kayitlar.filter((x) => x.dayanak === 'Karar Bekliyor');
  // CEO 11.12.2026: özet rozetleri, arama ve sayfalı tablo.
  return <details><summary><span className="oz-bas">Saklama Kapsamı</span><span className="oz-ek">{v.kayitlar.length} Kayıt Türü</span>{bekleyen.length > 0 && <span className="oz-ek">{bekleyen.length} Karar Bekliyor</span>}</summary><Talimat b="Saklama Kapsamı" />
    <div className="ozet-rozetler">{Object.entries(v.ozet).map(([k, n]) => <span key={k} className="or-oge"><span>{k}</span><b>{n.toLocaleString('tr-TR')}</b></span>)}</div>
    {bekleyen.length > 0 && <DurumSatiri tur="dikkat" bas="Saklama grubu karar bekliyor">{bekleyen.map((x) => x.tablo).join(', ')}.</DurumSatiri>}
    <KapsamTablosu l={v.kayitlar.filter((x) => x.grup)} />
  </details>;
}

/** YG-1224: saklama planı (KVKK-07 süreleri; iş amacı KVKK-06 VERBİS işleme amaçlarından, bilgi sınıfı). */
function SaklamaPlani() {
  const [l, setL] = useState<{ kod: string; grup: string; is_amaci: string | null; bilgi_sinifi: string | null; sure_ay: number | null; baslangic_olayi: string; sorumlu_unvan: string | null; imha_yontemi: string }[]>([]);
  useEffect(() => { void istek<typeof l>('/kvkk/saklama-plani').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  const sure = (a: number | null) => (a === null ? 'Süre kayıtta' : a % 12 === 0 ? `${a / 12} yıl` : `${a} ay`);
  // CEO 11.12.2026: saklama planı sütunlu tablo; amaç veri grubunun altında, bilgi sınıfı renkli rozet.
  const SINIF: Record<string, string> = { Kritik: 'kirmizi', Gizli: 'turuncu', Kurumsal: 'lac', Genel: 'gri' };
  return <details><summary><span className="oz-bas">Saklama Planı</span><span className="oz-ek">{l.length} Veri Grubu</span></summary><Talimat b="Saklama Planı" />
    <div className="tablo"><STablo className="saklama-tablo"><thead><tr><th className="sut-dar">Kod</th><th>Veri Grubu</th><th className="sut-dar">Süre</th><th>Başlangıç</th><th className="sut-dar">Bilgi Sınıfı</th><th className="sut-dar">İmha</th><th>Sorumlu</th></tr></thead>
      <tbody>{l.map((x) => <tr key={x.kod}><td className="sut-dar"><b className="kod">{x.kod}</b></td><td><div>{x.grup}</div>{x.is_amaci && <div className="alt-not">Amaç: {x.is_amaci}</div>}</td><td className="sut-dar"><b>{sure(x.sure_ay)}</b></td><td>{x.baslangic_olayi}</td>
        <td className="sut-dar">{x.bilgi_sinifi ? <span className={`rozet ${SINIF[x.bilgi_sinifi] ?? 'gri'}`}>{x.bilgi_sinifi}</span> : '—'}</td><td className="sut-dar">{x.imha_yontemi}</td><td>{x.sorumlu_unvan ?? '—'}</td></tr>)}</tbody></STablo></div></details>;
}

/**
 * EKSD-24 (CEO 22.12.2026; EKS-3 konu sayfası düzeni): KVKK ve Uyum sayfası KonuSayfasi ile kurulur. Başta tek satır Sıradaki Adım veya Yönlendirme,
 * bölümler kapalı; bekleyen işi olan bölüm (açık veri ihlali, incelemedeki başvuru veya bu sayfaya düşen iş kartı) "n Bekleyen" rozetiyle açık başlar.
 * Yalnız rolün okuma uç noktası açık olan bölümler listelenir; uzun listelerde ilk 10 kayıt (EKS6-T5).
 */
const HUD = 'Hukuk, Risk ve Uyum Direktörü', HUU = 'Hukuk ve Uyum Uzmanı', BIU = 'Bilgi İşlem Uzmanı', GMY = 'Genel Müdür Yardımcısı', TID = 'Ticari İşler Direktörü', MFU = 'Muhasebe ve Finans Uzmanı';
export function KvkkEkrani() {
  const { yap, Mesaj } = useYap(); const [y, setY] = useState<{ ihlal: boolean; hud: boolean; uzman: boolean } | null>(null); const [iv, setIv] = useState<Ihlal[]>([]); const [bs, setBs] = useState<Basvuru[]>([]); const [il, setIl] = useState<Liste[]>([]); const [m, setM] = useState<Record<string, string>>({}); const [f, setF] = useState({ ad: '', iletisim: '', kanal: 'KEP', yanitKanali: '', talep: HAK[0]!, alinma: '' });
  const sec = (k: string) => m[k] ?? ''; const yz = (k: string, v: string) => setM({ ...m, [k]: v });
  const yukle = (r = y) => { if (!r) return; if (r.ihlal) void istek<Ihlal[]>('/veri-ihlali').then(setIv).catch(() => {}); if (r.hud || r.uzman) { void istek<Basvuru[]>('/kvkk-basvuru').then(setBs).catch(() => {}); void istek<Liste[]>('/imha-listesi').then(setIl).catch(() => {}); } };
  useEffect(() => { void istek<NonNullable<typeof y>>('/kvkk/yetki').then((r) => { setY(r); yukle(r); }).catch(() => {}); }, []);
  const [elle, setElle] = useState<Record<string, { gerekli: string[]; sec: string[] }>>({}); // YG-1220
  const c = useContext(OturumBaglami); const ivIlk = useIlkOn(iv);
  if (!y) return null;
  const is = (yol: string, g: object, t: string) => void yap(() => istek(yol, g).then(() => yukle()), t);
  const kart = c ? bekleyenSayilari(c.kartlar, 'kvkk') : {};
  const yerel: Record<string, number> = { 'Veri İhlali Kayıtları': iv.filter((v) => v.durum === 'Açık').length, 'İlgili Kişi Başvuruları': bs.filter((a) => a.durum === 'İncelemede').length };
  const bek: Record<string, number> = { ...kart }; for (const [k, n] of Object.entries(yerel)) bek[k] = Math.max(bek[k] ?? 0, n);
  const ihlaller = <>{iv.length === 0 && <Bos m="Kayıt bulunmamaktadır." adim="Veri ihlali şüphesi bildirildiğinde burada değerlendirmeye açılır." />}
      {ivIlk.gorunen.map((v) => { const sureli = v.durum === 'Açık' && !v.kurul_bildirim_zamani && v.bildirim_karari !== 'Bildirim Gerekmez'; const saat = (new Date(v.ogrenme_zamani).getTime() + 72 * 3_600_000 - Date.now()) / 3_600_000;
        const ton = !sureli ? 'gri' : saat < 0 ? 'kirmizi' : saat < 24 ? 'turuncu' : 'sari'; // CEO 11.12.2026: 72 saatlik bildirim süresine göre renk
        return <div className={`ozet kart-sol ihlal-kart ik-${ton}`} key={v.kimlik}>
        <div className="ust2"><span className="ik-ust"><b className="ik-no">{v.olay_no}</b><span className="rozet lac">{digerAd(v.olay_turu, v.olay_turu_diger)}</span><span className={`rozet ${durumRenk(v.durum)}`}>{v.durum}</span>{onaydaMi(v.durum) && <OnayBekleyen kimlik={v.kimlik} />}{v.bildirim_karari && <span className={`rozet ${durumRenk(v.bildirim_karari)}`}>{v.bildirim_karari}</span>}</span>
          {sureli && <span className={`rozet ${ton === 'sari' ? 'sari' : 'kirmizi'}`}>⚠ {kalan(v.ogrenme_zamani).replace(/^(\d+) saat kaldı$/, '$1 Saat Kaldı').replace('72 saat aşıldı', '72 Saat Aşıldı')}</span>}</div>
        <div className="ik-ozet">{v.ozet}</div>
        {v.durum === 'Açık' && y.hud && <div className="tam">
          {!v.ust_yonetim_bilgi_zamani && <button className="btn2 kucuk evet" onClick={() => is(`/veri-ihlali/${v.kimlik}/degerlendir`, {}, 'Üst yönetim bilgilendirildi.')}>Değerlendirmeyi Başlat</button>}
          <label htmlFor={`b-${v.kimlik}`}>Bildirim Gerekmez Gerekçesi</label><input id={`b-${v.kimlik}`} value={sec(`b${v.kimlik}`)} onChange={(e) => yz(`b${v.kimlik}`, e.target.value)} />
          <div className="dugmeler"><button className="btn2 kucuk birincil" onClick={() => is(`/veri-ihlali/${v.kimlik}/bildirim-karari`, { karar: 'Bildirilecek' }, 'Karar kaydedildi.')}>Kurula Bildirilecek</button><button className="btn2 kucuk evet cerceve" disabled={!sec(`b${v.kimlik}`).trim()} onClick={() => is(`/veri-ihlali/${v.kimlik}/bildirim-karari`, { karar: 'Bildirim Gerekmez', gerekce: sec(`b${v.kimlik}`) }, 'Karar kaydedildi.')}>Bildirim Gerekmez</button></div>
          <label htmlFor={`g-${v.kimlik}`}>Gecikme Gerekçesi (72 Saat Aşıldıysa)</label><input id={`g-${v.kimlik}`} value={sec(`g${v.kimlik}`)} onChange={(e) => yz(`g${v.kimlik}`, e.target.value)} />
          <button className="btn2 kucuk evet" onClick={() => is(`/veri-ihlali/${v.kimlik}/kurul-bildirimi`, { zaman: new Date().toISOString(), gecikme: sec(`g${v.kimlik}`) || undefined }, 'Kurul bildirimi kaydedildi.')}>Kurula Bildirildi</button>
          <button className="btn2 kucuk evet" onClick={() => is(`/veri-ihlali/${v.kimlik}/ilgili-kisi-bildirimi`, { zaman: new Date().toISOString() }, 'Kaydedildi.')}>İlgili Kişilere Bildirildi</button>
        </div>}
      </div>; })}{ivIlk.tumu}</>;
  const basvurular = <>
      {y.uzman && <>
        <div className="yan"><label htmlFor="kb-a">Başvuran</label><input required id="kb-a" value={f.ad} onChange={(e) => setF({ ...f, ad: e.target.value })} />
        <label htmlFor="kb-i">İletişim</label><input id="kb-i" value={f.iletisim} onChange={(e) => setF({ ...f, iletisim: e.target.value })} />
        <label htmlFor="kb-k">Başvuru Kanalı</label><select id="kb-k" value={f.kanal} onChange={(e) => setF({ ...f, kanal: e.target.value })}>{['KEP', 'Yazılı başvuru (adres)', 'Sistemde kayıtlı e-posta'].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div className="yan"><label htmlFor="kb-y">Güvenli Yanıt Kanalı</label><input id="kb-y" value={f.yanitKanali} onChange={(e) => setF({ ...f, yanitKanali: e.target.value })} />
        <label htmlFor="kb-t">Talep Türü</label><select id="kb-t" value={f.talep} onChange={(e) => setF({ ...f, talep: e.target.value })}>{HAK.map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="kb-d">Alınma Tarihi</label><input required id="kb-d" type="date" value={f.alinma} onChange={(e) => setF({ ...f, alinma: e.target.value })} /></div>
        <button className="btn2 birincil" disabled={!f.ad.trim() || !f.alinma} onClick={() => is('/kvkk-basvuru', { ...f, talepler: [f.talep] }, 'Başvuru kaydedildi.')}>Başvuruyu Kaydet</button></>}
      {bs.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Başvuru No</th><th>Başvuran</th><th className="sut-dar">Son Yanıt</th><th className="sut-dar">Durum</th><th className="sut-dar">Karar</th><th>İşlem</th></tr></thead>
      <tbody><IlkOn l={bs} sutun={6} ciz={(a) => <tr key={a.kimlik}><td data-ad="Başvuru No"><b className="koyu">{a.basvuru_no}</b></td><td data-ad="Başvuran">{a.basvuran_ad_soyad}</td><td data-ad="Son Yanıt" className="sut-dar">{a.son_yanit_tarihi}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(a.durum)}`}>{a.durum}</em>{onaydaMi(a.durum) && <OnayBekleyen kimlik={a.kimlik} />}</td><td data-ad="Karar" className="sut-dar">{a.karar ? <em className={`rozet ${durumRenk(a.karar)}`}>{a.karar}</em> : '—'}</td><td data-ad="İşlem">
        {y.uzman && a.durum === 'İncelemede' && <div className="tam">
          {!a.kimlik_dogrulandi && <button className="btn2 kucuk evet" onClick={() => is(`/kvkk-basvuru/${a.kimlik}/dogrula`, {}, 'Kimlik doğrulandı.')}>Kimlik Doğrulandı</button>}
          <label htmlFor={`t-${a.kimlik}`}>Arama Terimi (Ad, Telefon, E-posta)</label><input id={`t-${a.kimlik}`} value={sec(`t${a.kimlik}`)} onChange={(e) => yz(`t${a.kimlik}`, e.target.value)} />
          <button className="btn2 kucuk" disabled={sec(`t${a.kimlik}`).length < 3} onClick={() => void yap(() => istek<{ elleGerekli: string[] }>(`/kvkk-basvuru/${a.kimlik}/arama`, { terim: sec(`t${a.kimlik}`) }).then((r) => { setElle({ ...elle, [a.kimlik]: { gerekli: r.elleGerekli, sec: [] } }); yukle(); }), 'Arama tamamlandı; elle kontrol edilecek kaynakları işaretleyiniz.')}>Veri Ara</button>
          {elle[a.kimlik] && <>{elle[a.kimlik]!.gerekli.map((x) => <label className="kutu" key={x}><input type="checkbox" checked={elle[a.kimlik]!.sec.includes(x)} onChange={(e) => { const s = elle[a.kimlik]!.sec; setElle({ ...elle, [a.kimlik]: { ...elle[a.kimlik]!, sec: e.target.checked ? [...s, x] : s.filter((z) => z !== x) } }); }} /><span>{x} elle kontrol edildi</span></label>)}
            <button className="btn2 kucuk birincil" disabled={elle[a.kimlik]!.sec.length === 0} onClick={() => is(`/kvkk-basvuru/${a.kimlik}/arama`, { terim: sec(`t${a.kimlik}`), elleKontrol: elle[a.kimlik]!.sec }, 'Elle kontroller kaydedildi.')}>Elle Kontrolleri Kaydet</button></>}
          {a.arama_sonucu && <div>{Object.entries(a.arama_sonucu).map(([k, n]) => `${k}: ${n}`).join(' · ')}</div>}
          <label htmlFor={`g2-${a.kimlik}`}>Karar Gerekçesi</label><input id={`g2-${a.kimlik}`} value={sec(`k${a.kimlik}`)} onChange={(e) => yz(`k${a.kimlik}`, e.target.value)} />
          <div className="dugmeler">{['Kabul', 'Kısmi Kabul', 'Ret'].map((x) => <button key={x} className={`btn2 kucuk ${dugmeRenk(String(x))}`} disabled={!sec(`k${a.kimlik}`).trim()} onClick={() => is(`/kvkk-basvuru/${a.kimlik}/karar`, { karar: x, gerekce: sec(`k${a.kimlik}`) }, 'Karar onaya gönderildi.')}>{x}</button>)}</div>
        </div>}
      </td></tr>} /></tbody></STablo></div>}</>;
  const imha = <>
      {il.length === 0 && <Bos m="İmha listesi bulunmamaktadır; listeler Ocak ve Temmuz aylarında oluşur." adim="İmha listeleri Ocak ve Temmuz aylarında kendiliğinden oluşur; başvuru üzerine imha için Başvuruyu Kaydet bölümünü kullanınız." />}
      {il.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Dönem</th><th className="sut-dar">Durum</th><th className="tutar">Kayıt</th><th>Kalemler</th></tr></thead>
      <tbody><IlkOn l={il} sutun={4} ciz={(l) => <tr key={l.kimlik}><td data-ad="Dönem"><b className="koyu">{l.yil} {l.imha_donemi}</b></td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(l.durum)}`}>{l.durum}</em>{onaydaMi(l.durum) && <OnayBekleyen kimlik={l.kimlik} />}</td><td data-ad="Kayıt" className="tutar">{l.kalemler.filter((x) => x.durum === 'Listede').length}</td><td data-ad="Kalemler"><div className="tam">
        {l.kalemler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Grup</th><th>Özet</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
          <tbody><IlkOn l={l.kalemler} sutun={4} ciz={(x) => <tr key={x.kimlik}><td data-ad="Grup"><b>{x.grup}</b></td><td data-ad="Özet">{x.ozet}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(x.durum)}`}>{x.durum}</em>{onaydaMi(x.durum) && <OnayBekleyen kimlik={x.kimlik} />}</td><td data-ad="İşlem">{x.durum === 'Listede' && l.durum !== 'Onayda' && l.durum !== 'Uygulandı' ? <><input aria-label="Çıkarma Gerekçesi" value={sec(`c${x.kimlik}`)} onChange={(e) => yz(`c${x.kimlik}`, e.target.value)} /><button className="btn2 kucuk hayir" disabled={!sec(`c${x.kimlik}`).trim()} onClick={() => is(`/imha-kalemi/${x.kimlik}/cikar`, { gerekce: sec(`c${x.kimlik}`) }, 'Listeden çıkarıldı.')}>Listeden Çıkar</button></> : '—'}</td></tr>} /></tbody></STablo></div>}
        {y.uzman && l.durum === 'Hazırlanıyor' && <button className="btn2 kucuk birincil" onClick={() => is(`/imha-listesi/${l.kimlik}/birime-gonder`, {}, 'Birim kontrolüne gönderildi.')}>Birim Kontrolüne Gönder</button>}
      </div></td></tr>} /></tbody></STablo></div>}</>;
  const KVK = [HUD, HUU];
  return <KonuSayfasi baslik="KVKK ve Uyum" sayfa="kvkk" bekleyen={bek} ust={<Mesaj />} yonlendirme="Bölüm başlığına basarak açınız; yalnız rolünüzün görebildiği KVKK, saklama ve uyum bölümleri listelenir." bolumler={[
    { b: 'Veri İhlali Kayıtları', el: ihlaller, roller: y.ihlal ? undefined : [] },
    { b: 'İlgili Kişi Başvuruları', el: basvurular, roller: y.hud || y.uzman ? undefined : [] },
    { b: 'Uyum Görevleri', el: <UyumGorevleri /> },
    { b: 'İmha Listeleri', el: imha, roller: y.hud || y.uzman ? undefined : [] },
    { b: 'Rıza ve Ticari İleti Kayıtları', el: <RizaKayitlari />, roller: KVK },
    { b: 'Saklama Planı', el: <SaklamaPlani /> },
    { b: 'Saklama Kapsamı', el: <SaklamaKapsami /> },
    { b: 'Bilgi Sınıfı Politikası', el: <BilgiSinifiPolitikasi /> },
    { b: 'VERBİS Eşik Kontrolü', el: <VerbisEsik />, roller: [HUD, GMY, 'CEO', MFU] },
    { b: 'Sağlayıcı ve Sözleşme Matrisi', el: <SaglayiciMatrisi />, roller: [TID, HUD, BIU] },
    { b: 'Kesinti ve Olay Kayıtları', el: <OlayKayitlari />, roller: [BIU, HUD, 'CEO', GMY, TID] },
    { b: 'Yedekler', el: <Yedekler />, roller: [BIU] },
    { b: 'Zamanlanmış İşler', el: <ZamanlanmisIsler />, roller: [BIU] },
    { b: 'Arka Plan İşleri', el: <ArkaPlanIsleri />, roller: [BIU] },
    { b: 'Başarısız Gönderimler', el: <BasarisizGonderimler />, roller: [BIU] },
    { b: 'Bildirim Kuralları', el: <BildirimKurallari />, roller: [BIU] },
    { b: 'Hizmet Hesapları', el: <HizmetHesaplari />, roller: [BIU] },
  ]} />;
}

/** CEO 11.12.2026: saklama kapsamı tablosu; kayıt türü veya grupta arama, sayfalı. */
function KapsamTablosu({ l }: { l: { tablo: string; grup: string | null; dayanak: string }[] }) {
  const [q, setQ] = useState(''); const n = (x: string) => x.toLocaleLowerCase('tr-TR');
  const s = q ? l.filter((x) => n(`${x.tablo} ${x.grup ?? ''} ${x.dayanak}`).includes(n(q))) : l;
  const [sira, setSira] = useState<Sira>(null); const { parca, gezgin } = useSayfa(veriSirala(s, sira, (x, i) => [x.tablo, x.grup ?? '', x.dayanak][i] ?? ''));
  return <><input className="tablo-ara" aria-label="Kayıt türü veya saklama grubu ara" placeholder="Kayıt türü, saklama grubu veya dayanak ara" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="tablo"><STablo sira={sira} onSirala={setSira}><thead><tr><th>Kayıt Türü</th><th className="sut-dar">Saklama Grubu</th><th className="sut-dar">Dayanak</th></tr></thead>
      <tbody>{parca.map((x) => <tr key={x.tablo}><td><code className="tablo-adi">{x.tablo}</code></td><td className="sut-dar"><b className="kod">{x.grup}</b></td><td className="sut-dar"><span className="rozet gri">{x.dayanak}</span></td></tr>)}</tbody></STablo>{gezgin}</div></>;
}

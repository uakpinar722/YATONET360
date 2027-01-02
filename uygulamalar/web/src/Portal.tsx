import { yerel } from './ceviri';
import { EksikSatiri, KULLANICI_USLUBU } from './Eksik';
import { IndirmeIzgara } from './Indirme';
import { DIS_USLUP, DurumSatiri, SonucSatiri, hataIletisi } from './DurumSatiri';
import { Aciklama, ay } from './Aciklama';
import { mobilde } from './Izinler';
import { FotografListesi } from './FotografListesi';
import { STablo, durumRenk } from './SiraliTablo';
import { AD } from './AlanDeger';
import { Bos } from './Bos';
import { DestekHattiDugmesi } from './DestekHatti';
import { eur as eurB, guvenliAdres, miktar, sayiOku, tarih, tarihSaat, dosyaEt } from './bicim';
import { useEffect, useState, type FormEvent } from 'react';
import { useAyrintiGecmisi } from './ayrintiGecmisi';
import { belgeGonder, istek, type Ben } from './api';
import { TaslakNotu, taslakTemizle, useTaslakDurum } from './taslak'; // TST-E
import { DIGER_YER, useYerAdlari, yerEslesme } from './YerListesi';
import { ListeKutusu } from './ListeKutusu';
import { KurumsalFilo } from './KurumsalFilo';
import { BelgeSec } from './Kalite';
import { PazarlamaSorusu } from './PazarlamaSorusu';
import { DosyaYazismasi } from './DosyaYazismasi';
import { Bolum, Talimat } from './BolumAciklama';
import { SonTarih } from './SonTarih';
import { dugmeRenk } from './dugmeRenk';
import { SiradakiAdim, bolumeGit, sayfayaGit } from './SiradakiAdim';
import { DestekBolumu, DigerBolum, DisAnaKabi, DisGeri, DosyaListesi, SiradakiIsiniz, type DisIs, type DisSatir } from './DisAna';
import { basHarfBuyuk, kayitAdi } from './Yazim';
import { disAc, useDisHedef } from './DosyaBag';
import { BOS_BEYAN, MulkiyetAlanlari, beyanGovdesi, type MulkiyetBeyani } from './MulkiyetAlanlari'; // SDL-K7

interface Kart { kimlik: string; dosyaNo: string; yat: string; durum: string; renk: string; ilerleme?: number; dosyaSorumlusu?: string | null; sonrakiAdim?: string; sizdenBeklenen?: string | null; /** U2-005 */ bekleyenOnay?: string | null }
interface OnayKart { kimlik: string; baslik: string; belge_adi: string; dosya_no: string | null; yat_adi?: string | null }
interface Yetkili { rol: string; sahip_ad: string; belge_durumu: string; ust_limit_eur: string | null; bitis_tarihi: string | null; odeme_yetkisi: boolean }
interface Ana { yetkili: Yetkili | null; kurumYetkilisi?: boolean; onaylar: (OnayKart & { ony_kod?: string })[]; dosyalar: Kart[]; talepler: Kart[] }
interface OnayEkran { baslik: string; metin: string; dugme: string; kutular: { ad: string; zorunlu?: boolean }[]; formTuru: string | null; durum: string; epostaKodu: boolean; telefonSonu: string | null; kodKanali?: string | null; dosyaNo: string | null; onyKod: string; dil?: string; secenekler?: { kimlik: string; ad: string }[] | null; /** U2-006 (K37), Y-01 (K38) */ belgeler?: { ad: string; hazir: boolean; hazirlaniyor?: boolean }[] }

/** S2-004 (K27): belge adında iç kod ve dosya no gösterilmez (ör. "… LGM-2026-12-0166-YO02", "FR-ONR-001-01"); dosya no ayrı sütunda yat adıyla yazılır. */
export const belgeAdi = (ad: string) => ad.replace(/\s*\bLGM-\d{4}-\d{2}-\d{3,}(?:-[A-Z0-9]+)*/g, '').replace(/\s*\b[A-Z]{2,}(?:-[A-Z]{2,})+-\d{2,}(?:-\d{2,})*\b/g, '').replace(/\s*[—–-]\s*$/, '').trim() || ad;
const Durum = ({ k }: { k: Kart }) => <span className={`m-durum m-${k.renk === 'kırmızı' ? 'k' : k.renk === 'sarı' ? 's' : k.renk === 'gri' ? 'g' : 'y'}`}>{k.durum}</span>;

const renkSinifi = (r: string) => (r === 'kırmızı' ? 'kirmizi' : r === 'sarı' ? 'sari' : r === 'gri' ? 'gri' : 'yesil');

/**
 * YG-1565: A1 Yat Sahibi Ana Ekranı. K27 (CEO 01.01.2027): dört bölüm; Sıradaki İşiniz (onaylar, acil erişim izni ve dosyalarda sizden beklenen işler tek listede),
 * Dosyalarım (açık dosyalar ve bildirimler; yeni talep veya hasar bildirimi başlıktaki düğmede), Destek (7/24 Destek Hattı ve Acil Durum) ve Diğer
 * (Belgelerim, Yetkilerim, Yetkililerim, filo paneli, toplantılar; boşsa görünmez). Durum sayıları, rol satırı, Yatlarım ve Hızlı İşlemler kalktı (aynı bilgi tekrarıydı).
 * yalnizDosyalar: menüdeki Dosyalarım sayfası; tamamlananlar dahil tüm dosyalar.
 */
/** P-2 (KLC-1): tamamlanmış onayın nazik metni (yat sahibi tarafı). */
const onayBittiMetni = (durum?: string | null) => (durum === 'Onaylandı' ? 'Onayınız alınmıştır. Değerli onayınız için teşekkür ederiz.' : durum === 'Reddedildi' ? 'Kararınız alınmıştır. Teşekkür ederiz.' : 'Bu onay isteği artık açık değildir. Sorunuz olursa Dosya Sorumlunuz size memnuniyetle yardımcı olur.');
/** U4-Y08 (K39): açık onay talebinin kimliği sekme oturumunda (sessionStorage) tutulur; argümansız çağrı okur, null siler. Depolama kapalıysa sessizce geçer. */
function onayHatirla(id?: string | null): string | null {
  try { if (id === undefined) return sessionStorage.getItem('yatonet_ys_onay'); if (id) sessionStorage.setItem('yatonet_ys_onay', id); else sessionStorage.removeItem('yatonet_ys_onay'); } catch { /* depolama kapalı */ }
  return null;
}
export function YatSahibiAna({ ben, yalnizDosyalar = false }: { ben: Ben; yalnizDosyalar?: boolean }) {
  const [v, setV] = useState<Ana | null>(null); const [hata, setHata] = useState(''); const [form, setForm] = useState(false); const [acik, setAcik] = useState<string | null>(null); const [onay, setOnay] = useState<string | null>(null);
  const [acikTalep, setAcikTalep] = useState<string | null>(null); const [yetkiliSayisi, setYetkiliSayisi] = useState(0); const [toplantiSayisi, setToplantiSayisi] = useState(0);
  const yukle = () => istek<Ana>('/portal/ana').then(setV).catch((e) => setHata(e.message));
  useEffect(() => { void yukle(); void istek<unknown[]>('/portal/yetkililerim').then((l) => setYetkiliSayisi(l.length)).catch(() => {}); void istek<unknown[]>('/portal/toplantilarim').then((l) => setToplantiSayisi(l.length)).catch(() => {}); }, []);
  const anaya = () => { setAcik(null); setAcikTalep(null); setForm(false); setOnay(null); onayHatirla(null); void yukle(); window.scrollTo({ top: 0 }); }; // iş bitince ana ekran ve sıradaki iş
  // U4-Y08 (K39): açık onay ekranı sekme oturumunda hatırlanır; sayfa yenilenince (F5) ana sayfaya değil aynı onay ekranına dönülür (bağlantı yeniden açılır).
  // P-2 (KLC-1): tamamlanmış onaya dönülünce (geri tuşu, F5, eski bildirim) hata yerine nazik bilgi satırı; onay ekranı yeniden açılmaz.
  const [onayBitti, setOnayBitti] = useState('');
  const onayAc = (id: string) => void istek<{ belirtec?: string; tamamlandi?: boolean; durum?: string }>(`/portal/onay/${id}/ac`, {}).then((r) => { if (r.tamamlandi || !r.belirtec) { onayHatirla(null); setHata(''); setOnayBitti(onayBittiMetni(r.durum)); return; } onayHatirla(id); setOnayBitti(''); setForm(false); setAcik(null); setAcikTalep(null); setOnay(r.belirtec); window.scrollTo({ top: 0 }); }).catch((e) => { onayHatirla(null); setHata(e.message); });
  useEffect(() => { const id = onayHatirla(); if (id) onayAc(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // U2-005 (K37): onay bildiriminin ve dosyadaki Sıradaki Adım'ın düğmesi onay ekranını doğrudan açar (dosya sayfasına ya da ana sayfaya uğramadan).
  useDisHedef('onay', onayAc, !yalnizDosyalar);
  useDisHedef('dosya', (id) => { setForm(false); setOnay(null); setAcikTalep(null); setAcik(id); window.scrollTo({ top: 0 }); }, !yalnizDosyalar); // K34 (U1-056): bildirim kartı ve arama sonucu dosya özetini doğrudan açar
  // U1-007: bildirim formu, dosya özeti, onay ve bildirim ayrıntısı tarayıcı geçmişine yazılır; Geri önceki ekrana döner (kancalar erken dönüşten önce).
  useAyrintiGecmisi('ysForm', form ? 'yeni' : null, () => { setAcik(null); setAcikTalep(null); setOnay(null); setForm(true); }, anaya);
  useAyrintiGecmisi('ysDosya', acik, (id) => { setForm(false); setOnay(null); setAcikTalep(null); setAcik(id); }, anaya);
  useAyrintiGecmisi('ysOnay', onay, (id) => { setForm(false); setAcik(null); setAcikTalep(null); setOnay(id); }, anaya);
  useAyrintiGecmisi('ysTalep', acikTalep, (id) => { setForm(false); setAcik(null); setOnay(null); setAcikTalep(id); }, anaya);
  if (onay) return <OnayEkrani key={onay} /* U5-Y01 (K40): başka onaya ya da dosyaya geçince ekran kendi durumuyla açılır */ belirtec={onay} gomulu geri={anaya} kararVerildi={() => onayHatirla(null)} />;
  if (form) return <HasarBildirimi bitti={anaya} />;
  if (acik) return <DosyaOzeti key={acik} id={acik} geri={anaya} />;
  if (acikTalep && v) { const t = v.talepler.find((x) => x.kimlik === acikTalep); return <><DisGeri geri={anaya} baslik={t ? dosyaEt(t.dosyaNo, t.yat) : 'Bildiriminiz'} /><TalepAyrintisi key={acikTalep} id={acikTalep} acik kapat={anaya} /></>; }
  const ac = onayAc;
  const acilOnaylar = v?.onaylar.filter((o) => o.ony_kod === 'ONY-30') ?? []; const onaylar = v?.onaylar.filter((o) => o.ony_kod !== 'ONY-30') ?? [];
  const dosyalar = v?.dosyalar ?? []; const acikDosyalar = dosyalar.filter((k) => k.renk !== 'gri'); const tamamlanan = dosyalar.filter((k) => k.renk === 'gri');
  // Sıradaki İşiniz: aciliyet sırası acil erişim izni, onaylar, dosyada sizden beklenen iş (sunucu yazar).
  const isler: DisIs[] = [
    ...acilOnaylar.map((o) => ({ anahtar: o.kimlik, dosyaNo: o.dosya_no, yat: o.yat_adi, acil: true, beklenen: 'yatınıza erişim ve kurtarma için izninizi rica ediyoruz.', dugme: 'İzni İncele', tikla: () => bolumeGit('acil-erisim') })),
    ...onaylar.map((o) => ({ anahtar: o.kimlik, dosyaNo: o.dosya_no, yat: o.yat_adi, beklenen: `${yerel(o.belge_adi)} için onayınızı rica ediyoruz.`, dugme: 'İncele ve Onayla', tikla: () => ac(o.kimlik) })),
    ...acikDosyalar.filter((k) => k.sizdenBeklenen && !onaylar.some((o) => o.dosya_no === k.dosyaNo)).map(/* K35 (U1-068): bekleyen onayı olan dosya ikinci satır olarak yazılmaz; tek iş, tek satır */(k) => ({ anahtar: `d-${k.kimlik}`, dosyaNo: k.dosyaNo, yat: k.yat, beklenen: k.sizdenBeklenen!, dugme: 'Dosyayı Aç', tikla: () => setAcik(k.kimlik) })),
  ];
  const satir = (k: Kart): DisSatir => ({ anahtar: k.kimlik, dosyaNo: k.dosyaNo, yat: k.yat, durum: k.durum, renk: renkSinifi(k.renk), cumle: k.sonrakiAdim ?? null, ac: () => setAcik(k.kimlik) });
  const talepSatirlari: DisSatir[] = (v?.talepler ?? []).map((k) => ({ anahtar: k.kimlik, dosyaNo: k.dosyaNo, yat: k.yat, durum: k.durum, renk: renkSinifi(k.renk), cumle: 'Bildiriminiz alındı; dosyanız açılınca burada görünecektir.', ac: () => setAcikTalep(k.kimlik) }));
  const yeniTalep = { ad: 'Yeni Talep veya Hasar Bildir', tikla: () => setForm(true) }; // K27: iş yokken Sıradaki İşiniz kartının birincil düğmesi, iş varken Dosyalarım listesinin altında ikincil düğme
  const limitAsan = (v as { limitAsan?: { kimlik: string; belge_adi: string | null; dosya_no: string | null; yat_adi?: string | null; tutar_eur: string }[] } | null)?.limitAsan ?? [];
  if (yalnizDosyalar) return <div className="dis-ana"><h1>Dosyalarım</h1><SonucSatiri hata={hata} />
    {v && <DosyaListesi satirlar={[...talepSatirlari, ...dosyalar.map(satir)]} altDugme={yeniTalep} bos="Henüz bir dosyanız bulunmuyor. Bir talebiniz veya hasar bildiriminiz olduğunda aşağıdaki düğmeyi kullanabilirsiniz; dosyanız açılınca burada görünecektir." />}</div>;
  return (
    <DisAnaKabi ad={ben.adSoyad}>
      <SonucSatiri hata={hata} />
      {onayBitti && <div className="not" role="status">{onayBitti}</div>}
      {v && <SiradakiIsiniz isler={isler} bos="Şu an sizden beklenen bir işlem bulunmuyor. Teşekkür ederiz." bosDugme={yeniTalep}
        ek={<><div id="acil-erisim">{acilOnaylar.map((o) => <AcilErisimKarti key={o.kimlik} o={o} bitti={() => void yukle()} />)}</div>{/* YG-1566: acil erişim kartı Sıradaki İşiniz'in hemen altında */}
          {limitAsan.map((x) => <div className="not" key={x.kimlik} role="note">{x.belge_adi ?? 'Onay'}{x.dosya_no ? ` · ${dosyaEt(x.dosya_no, x.yat_adi)}` : ''}: tek işlem üst limitinizi aştığı için onay yat sahibinden rica edilecektir.</div>)}{/* YG-1449 */}
          <PazarlamaSorusu ben={ben} /></>} />}
      {v && <DosyaListesi satirlar={[...talepSatirlari, ...acikDosyalar.map(satir)]} altDugme={isler.length ? yeniTalep : null}
        bos={tamamlanan.length ? 'Devam eden dosyanız bulunmuyor. Tamamlanan dosyalarınızı aşağıdaki düğmeyle görebilirsiniz.' : 'Henüz bir dosyanız bulunmuyor. Dosyanız açılınca burada görünecektir.'}
        alt={tamamlanan.length > 0 && <button type="button" className="btn2 birincil cerceve" onClick={() => sayfayaGit('dosyalarim')}>Tamamlanan Dosyalarım ({tamamlanan.length})</button>} />}{/* EKSD-4: garanti talebi tamamlanan dosyanın içinden iletilir */}
      <DestekBolumu yardim="Sorularınız için 7/24 Destek Hattımızı arayabilirsiniz. Dilerseniz dosyanızı açıp Dosya Yazışması bölümünden de bize yazabilirsiniz." acil={<AcilDugmesi sade />} />
      <DigerBolum ogeler={[
        { ad: 'Belgelerim', git: () => sayfayaGit('belgelerim') },
        v?.kurumYetkilisi && { ad: 'Kullanıcılarım', git: () => sayfayaGit('kullanicilarim') }, // EKSD-6: yalnız kurum yetkilisinde
        v?.yetkili && { ad: 'Yetkilerim', icerik: <Yetkilerim ben={ben} y={v.yetkili} yenile={() => void yukle()} basliksiz /> },
        yetkiliSayisi > 0 && { ad: 'Yetkililerim', icerik: <YetkiliAtama basliksiz /> },
        ben.grup === 'Kurumsal Müşteri' && { ad: 'Filo ve Cari Hesap', icerik: <KurumsalFilo /> },
        toplantiSayisi > 0 && { ad: 'Toplantılarım', icerik: <PortalToplantilar basliksiz /> },
      ]} />
    </DisAnaKabi>
  );
}

/** YG-1658: konum 10 dakikada bir iletilir; izin yoksa yatın kayıtlı konumu; kullanıcı her an durdurabilir. */
/** YG-1408: dış katılımcının toplantıları (dosya, zaman, görüşme bağlantısı). */
export function PortalToplantilar({ basliksiz = false }: { basliksiz?: boolean }) {
  const [l, setL] = useState<{ kimlik: string; konu: string; baslangic: string; sure_dk: number; gorusme_baglantisi: string | null; dosya_no: string | null; yat_adi?: string | null }[]>([]);
  useEffect(() => { void istek<typeof l>('/portal/toplantilarim').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <>{!basliksiz && <Bolum b="Toplantılarım" />}{l.map((t) => <div key={t.kimlik} className="ozet kart-sol"><b>{t.konu}</b><div className="not">{t.dosya_no ? `${dosyaEt(t.dosya_no, t.yat_adi)} · ` : ''}{+new Date(t.baslangic) > Date.now() - 30 * 60_000 ? <SonTarih zaman={t.baslangic} etiket="" kucuk /> : tarihSaat(t.baslangic)} · {t.sure_dk} dk{t.gorusme_baglantisi ? <> · <a href={guvenliAdres(t.gorusme_baglantisi)} target="_blank" rel="noreferrer">Görüşmeye Katıl</a></> : ''}</div></div>)}</>;
}

/** YG-1566, YG-1565: Belgelerim; dosyalarınızın yürürlükteki belgeleri. S1-040, S2-004 (K27): tablo, dosyaya göre gruplu ve yeniden eskiye; adda iç kod yok. */
export function Belgelerim() {
  const [l, setL] = useState<{ kimlik: string; ad: string; surum_no: number; dosya_no: string; yat_adi: string; olusturma_zamani?: string }[] | null>(null);
  useEffect(() => { void istek<NonNullable<typeof l>>('/portal/belgelerim').then(setL).catch(() => setL([])); }, []);
  const gruplar = [...new Set((l ?? []).map((b) => b.dosya_no))].sort((a, b) => b.localeCompare(a));
  return <div className="dis-ana"><h1>Belgelerim</h1><Bolum b="Belgelerim" ad="Dosyalarınızın Belgeleri" />
    {l === null ? null : l.length === 0 ? <div className="ozet dis-bos"><p>Henüz bir belgeniz bulunmuyor. Dosyanıza eklenen ve size gönderilen belgeler burada listelenecektir.</p></div>
      : gruplar.map((g) => { const bl = l.filter((b) => b.dosya_no === g).sort((a, b) => String(b.olusturma_zamani ?? '').localeCompare(String(a.olusturma_zamani ?? ''))); return <details key={g} className="katla" open={gruplar.length === 1}><summary><span className="kt-ad">{dosyaEt(g, bl[0]!.yat_adi)}</span><em className="rozet gri">{bl.length} Belge</em></summary>
        {/* IND-1, K32: dosya başına belgeler ortak indirme ızgarasında (biçim renkli düğme; tarih düğmenin ipucunda) */}
        <IndirmeIzgara ogeler={bl.map((b) => ({ ad: belgeAdi(b.ad), href: `/api/belge/${b.kimlik}/surum/${b.surum_no}/indir`, bicim: /\.docx?$/i.test(b.ad) ? 'word' : /\.(xlsx?|csv)$/i.test(b.ad) ? 'excel' : 'pdf', title: b.olusturma_zamani ? `Tarih: ${tarih(b.olusturma_zamani)}` : undefined }))} /></details>; })}</div>;
}

/** YG-1566, YG-1565: Talep / Hasar Bildir; ana ekrandaki tek formla aynı (yetkili, yat sahibi adına gönderir). EKS-4: menüde ayrıca yer almaz. */
export function YeniTalep({ bitti }: { bitti: () => void }) {
  return <HasarBildirimi bitti={bitti} />;
}

/** YG-1566: Yetkilerim sayfası (ana ekrandaki blokla birebir aynı). */
export function YetkilerimSayfasi({ ben }: { ben: Ben }) {
  const [v, setV] = useState<Ana | null>(null);
  const yukle = () => istek<Ana>('/portal/ana').then(setV).catch(() => setV(null));
  useEffect(() => { void yukle(); }, []);
  return v?.yetkili ? <Yetkilerim ben={ben} y={v.yetkili} yenile={() => void yukle()} /> : <Bos m="Yetki kaydınız bulunmamaktadır." adim="Yat yetkilisi olarak tanımlandığınızda yetki kaydınız burada görünür." />;
}

/** YG-1656: A1, A2, A3, A6, A7 ve A8 ana ekranlarında her zaman görünen Acil Durum bölümü. */
/** EKS-7 (CEO 19.12.2026): sayfa sonunda kısa kırmızı kutu (112 uyarısı, 112'yi Ara, Acil Durum Bildir); form düğmeyle aynı alanlar ve kurallarla açılır. */
export function AcilDurumBolumu() {
  return <><PortalToplantilar /><Bolum b="Acil Durum" />
    <AcilDugmesi /><DestekHattiDugmesi /></>;
}

/** sade (K27): Destek bölümünde kapalıyken yalnız "Acil Durum Bildir" düğmesi (112 notu bölümde); form açılınca 112 uyarısı ve alanlar görünür. */
export function AcilDugmesi({ sade = false }: { sade?: boolean } = {}) {
  const TUR = ['Can Güvenliği', 'Su Alma veya Batma', 'Yangın', 'Sürüklenme veya Bağlama Tehlikesi', 'Kirlilik', 'Diğer'];
  const [f, setF] = useState({ tur: TUR[1]!, yatAdi: '', konum: '', aciklama: '' }); const [t, setT] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [hata, setHata] = useState('');
  const [foto, setFoto] = useState<File | null>(null); // YG-1656: isteğe bağlı fotoğraf
  const [ac, setAc] = useState(false); // EKS-7: form Acil Durum Bildir ile açılır
  const gonder = async () => {
    setHata('');
    try {
      const r = await istek<{ talep: string; talepNo: string; uyari112: string }>('/portal/acil', f);
      setMsg(`${r.talepNo} · ${r.uyari112}`); setT(r.talep);
      if (foto) {
        const q = new URLSearchParams({ ad: foto.name, tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: r.talep, kaynak: 'Sistem', dosya: foto.name });
        const y = await belgeGonder(q, foto);
        if (!y.ok) setMsg(`${r.talepNo} · ${r.uyari112} · Fotoğraf eklenemedi; nöbetçimiz sizi arayacaktır.`);
      }
    } catch (e) { setHata((e as Error).message); }
  };
  useEffect(() => {
    if (!t) return;
    const gonder = () => {
      const yolla = (g: object) => void istek<{ durdu: boolean }>(`/portal/acil/${t}/konum`, g).then((r) => { if (r.durdu) { setT(null); setMsg('Konum gönderimi durduruldu.'); } }).catch(() => {});
      if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => yolla({ enlem: p.coords.latitude, boylam: p.coords.longitude }), () => yolla({})); else yolla({});
    };
    gonder(); const z = setInterval(gonder, 600_000);
    // YG-1658: mobil uygulamada ekran kapalıyken de gönderim sürer (arka plan konumu, imzalı belirteçle).
    if (mobilde()) void istek<{ belirtec: string }>(`/portal/acil/${t}/konum-belirteci`, {}).then((r) => window.ReactNativeWebView!.postMessage(JSON.stringify({ tur: 'acil-konum-basla', belirtec: r.belirtec }))).catch(() => {});
    return () => clearInterval(z);
  }, [t]);
  const u112 = <div className="hata" role="alert" data-t="uyari-112"><b>Acil durumlarda lütfen önce 112&apos;yi arayınız.</b> <a className="btn hayir" href="tel:112">112&apos;yi Ara</a></div>; // YG-1657
  if (t) return <div className="ozet">{u112}<div>{msg}</div>{!mobilde() && <Aciklama>Konumunuzun iletilmesi için lütfen bu sayfayı açık tutunuz.</Aciklama>}<button className="btn2 hayir" onClick={() => void istek(`/portal/acil/${t}/konum-durdur`, {}).then(() => { window.ReactNativeWebView?.postMessage(JSON.stringify({ tur: 'acil-konum-durdur' })); setT(null); setMsg('Konum gönderimi durduruldu.'); }).catch((e) => setMsg(e.message))}>Konum Göndermeyi Durdur</button></div>;
  if (!ac && sade) return <><SonucSatiri m={msg} /><button type="button" className="btn hayir dis-acil-dugme" onClick={() => setAc(true)}>Acil Durum Bildir</button></>;
  if (!ac) return <div className="ozet acil-kutu">{u112}{msg && <div>{msg}</div>}<button className="btn hayir" onClick={() => setAc(true)}>Acil Durum Bildir</button></div>;
  return (
    <div className="ozet acil-kutu">
      {u112}
      <DurumSatiri tur="dikkat" bas={"Yat su alıyor, sürükleniyor, yangın sonrası durum varsa veya bağlama emniyeti tehlikedeyse hemen arayınız"}>Acil durumlarda lütfen önce 112'yi arayınız.</DurumSatiri>
      <SonucSatiri hata={hata} />{msg && <div>{msg}</div>}
      <div className="yan"><label htmlFor="pa-t">Acil Durum Türü</label><select id="pa-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{TUR.map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="pa-y">Yat</label><input required id="pa-y" value={f.yatAdi} onChange={(e) => setF({ ...f, yatAdi: e.target.value })} /></div>
      <label htmlFor="pa-k">Konum</label><input required id="pa-k" value={f.konum} onChange={(e) => setF({ ...f, konum: e.target.value })} />
      <label htmlFor="pa-a">{f.tur === 'Diğer' ? 'Kısaca Belirtiniz' : 'Açıklama'}</label><input required id="pa-a" value={f.aciklama} onChange={(e) => setF({ ...f, aciklama: e.target.value })} />
      <label htmlFor="pa-f">Fotoğraf <span className="istege-bagli">(İsteğe Bağlı)</span></label><input id="pa-f" type="file" accept="image/jpeg,image/png,image/heic" capture="environment" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
      <Aciklama>Acil Durum düğmesini kullandığınızda cihazınızın konumu Aydınlatma Metnimizde açıklandığı şekilde işlenir; konum izni vermezseniz yatın kayıtlı konumu iletilir.</Aciklama>
      <button className="btn hayir" disabled={!f.yatAdi.trim() || !f.konum.trim() || (f.tur === 'Diğer' && !f.aciklama.trim())} onClick={() => void gonder()}>Acil Durum</button>
      <button type="button" className="btn2 kucuk" onClick={() => setAc(false)}>Vazgeç</button>
    </div>
  );
}

/** YG-482: parça bazında seçim; sigortalıda önce sigorta talimatı. */
function SokulenParcalar({ id }: { id: string }) {
  const [l, setL] = useState<{ kimlik: string; parca_adi: string; secim: string | null; son_tarih: string }[]>([]); const [h, setH] = useState('');
  const yukle = () => istek<typeof l>(`/dosya/${id}/sokulen-parca`).then(setL).catch(() => {});
  useEffect(() => { void yukle(); }, [id]);
  if (!l.length) return null;
  return <><Bolum b="Sökülen Parçalar" /><div className="ozet"><SonucSatiri hata={h} />{l.map((p) => <div key={p.kimlik}><label htmlFor={`sp-${p.kimlik}`}>{p.parca_adi} · Son Tarih: {p.son_tarih.split('-').reverse().join('.')}</label><select id={`sp-${p.kimlik}`} value={p.secim ?? ''} onChange={(e) => { setH(''); void istek(`/sokulen-parca/${p.kimlik}/secim`, { secim: e.target.value }).then(yukle).catch((x) => setH(x.message)); }}><option value="">Seçiniz</option>{['İade', 'Montaj', 'Süreli Bekletme', 'Hurda-Bertaraf'].map((x) => <option key={x}>{x}</option>)}</select></div>)}</div></>;
}

/** YG-458: portaldan garanti talebi. */
function GarantiTalebi({ id }: { id: string }) {
  const [b, setB] = useState(''); const [m, setM] = useState('');
  return <div className="ozet"><SonucSatiri m={m} /><label htmlFor="gt-b">Sorunu Kısaca Yazınız</label><input required id="gt-b" value={b} onChange={(e) => setB(e.target.value)} /><button className="btn2 birincil" disabled={!b.trim()} onClick={() => void istek(`/portal/dosya/${id}/garanti-talebi`, { belirti: b }).then(() => { setB(''); setM('Talebiniz Dosya Sorumlunuza iletildi.'); }).catch((x) => setM(hataIletisi(x)))}>Garanti Talebi Gönder</button></div>;
}

/** YG-1449, ONY-16: yat sahibinin Bilgi Paylaşım İzni; yalnız seçilen taraflar, her zaman güncellenir. */
function BilgiPaylasimIzni({ id, basliksiz = false }: { id: string; basliksiz?: boolean }) {
  const [v, setV] = useState<{ baslik: string; metin: string; dugme: string; secenekler: string[]; secili: string[] } | null>(null); const [sec, setSec] = useState<string[]>([]); const [m, setM] = useState('');
  useEffect(() => { void istek<NonNullable<typeof v>>(`/portal/dosya/${id}/bilgi-paylasim`).then((r) => { setV(r); setSec(r.secili); }).catch(() => setV(null)); }, [id]);
  if (!v) return null;
  return <>{!basliksiz && <Bolum b="Bilgi Paylaşım İzni" ad={v.baslik} />}<div className="ozet"><SonucSatiri m={m} /><p>{v.metin}</p>
    {v.secenekler.map((x) => <label className="kutu" key={x}><input type="checkbox" checked={sec.includes(x)} onChange={(e) => setSec(e.target.checked ? [...sec, x] : sec.filter((z) => z !== x))} /><span>{x}</span></label>)}
    <button className={`btn2 ${dugmeRenk(String(v.dugme))}`} onClick={() => void istek(`/portal/dosya/${id}/bilgi-paylasim`, { taraflar: sec }).then(() => setM('Paylaşım izniniz kaydedildi.')).catch((h) => setM(hataIletisi(h)))}>{basHarfBuyuk(v.dugme)}</button>{/* EKSD-5 (CEO 22.12.2026): düğme başlık yazımıyla */}</div></>;
}

/** YG-108: portaldan iptal veya devir talebi; Dosya Sorumlusuna iletilir. */
function IptalDevirTalebi({ id, acik = false }: { id: string; acik?: boolean }) {
  const [ac, setAc] = useState(acik); const [f, setF] = useState({ tur: 'İptal', gerekce: '', devralan: '' }); const [m, setM] = useState('');
  if (!ac) return <button className="btn2 kucuk hayir cerceve" onClick={() => setAc(true)}>İptal veya Devir Talebi</button>;
  return <div className="ozet"><SonucSatiri m={m} />
    <label htmlFor="idt-t">Talep Türü</label><select id="idt-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}><option>İptal</option><option>Devir</option></select>
    <label htmlFor="idt-g">Gerekçe</label><input required id="idt-g" value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} />
    {f.tur === 'Devir' && <><label htmlFor="idt-d">Devralacak Taraf</label><input id="idt-d" value={f.devralan} onChange={(e) => setF({ ...f, devralan: e.target.value })} /></>}
    <button className="btn2 birincil" disabled={!f.gerekce.trim()} onClick={() => void istek(`/portal/dosya/${id}/iptal-devir-talebi`, f).then(() => setM('Talebiniz Dosya Sorumlunuza iletildi.')).catch((x) => setM(hataIletisi(x)))}>Talebi Gönder</button></div>;
}

function DosyaOzeti({ id, geri }: { id: string; geri: () => void }) {
  const [bilgi, setBilgi] = useState(''); const [tumBelge, setTumBelge] = useState(false);
  const [d, setD] = useState<(Kart & { muvafakat?: { baslik: string; metin: string } | null; beklemeNotu?: string | null; tahmini_teslim_tarihi?: string | null; cayma?: boolean; belgeler: { kimlik: string; ad: string; surum_no: number; olusturma_zamani?: string }[]; fotograflar?: { kimlik: string; aciklama: string; onay_zamani: string }[]; kapsamOzeti?: { satir_kodu: string; aciklama: string; miktar: string; birim: string }[]; faturalar: { kimlik: string; fatura_no: string; fatura_tarihi: string | null; toplam_eur: string; toplam_tl: string | null; durum: string }[]; teslim: { teslime_hazir_zamani: string | null; kalan_gun: number | null } | null; teklifler: { teklif_no: string; surum_no: number; teklif_turu: string; bildirilen_sure_gun?: number | null; statu: string; karar: string | null; genel_toplam_eur: string; kalemler: { sira_no: number; aciklama: string; miktar: string; birim: string; tutar_eur: string }[] }[] }) | null>(null); const [hata, setHata] = useState('');
  useEffect(() => { void istek<NonNullable<typeof d>>(`/portal/dosya/${id}`).then(setD).catch((e) => setHata(e.message)); }, [id]);
  if (!d) return hata ? <div className="hata" role="alert">{hata}</div> : null;
  // K27 (CEO 01.01.2027): dosya ayrıntısı sade ve kısa; sıra: Sıradaki Adım, Durum ve Dosya Sorumlusu, Onaylı Kapsam ve Teklif (kapalı özet), Belgeler, Yazışma, Diğer.
  // Sökülen parça seçimi, fatura ve garanti talebi yalnız varsa görünür. Cayma düğmesi yasal hak olduğundan görünür kalır. Bilgi Paylaşım İzni ile İptal veya Devir Talebi seyrek gerekir; Diğer'dedir.
  const teklifDurumu = (t: { statu: string; karar: string | null }) => (t.karar === 'Tam Onay' ? 'Onaylandı' : t.karar ?? (t.statu === 'Karar' ? 'Kararınız Bekleniyor' : t.statu));
  const kapsamVar = (d.kapsamOzeti?.length ?? 0) > 0 || d.teklifler.length > 0 || Boolean(d.muvafakat);
  const sonTeklif = d.teklifler[d.teklifler.length - 1];
  const belgeSatirlari = [
    { anahtar: 'ilerleme', ad: 'İlerleme Raporu', tarih: 'Güncel', adres: `/api/portal/dosya/${id}/ilerleme-raporu`, dugme: 'İndir' }, // YG-460
    ...d.belgeler.map((b) => ({ anahtar: `${b.kimlik}-${b.surum_no}`, ad: belgeAdi(b.ad), tarih: b.olusturma_zamani ? tarih(b.olusturma_zamani) : '', adres: `/api/belge/${b.kimlik}/surum/${b.surum_no}/indir`, dugme: 'İndir' })),
    ...(d.fotograflar ?? []).map((f) => ({ anahtar: f.kimlik, ad: f.aciklama, tarih: tarih(f.onay_zamani), adres: `/api/portal/fotograf/${f.kimlik}`, dugme: 'Aç' })),
  ];
  return (
    <div className="dis-ana">
      <DisGeri geri={geri} baslik={dosyaEt(d.dosyaNo, d.yat)} />
      {d.sonrakiAdim && <SiradakiAdim tekSatir bos={!d.bekleyenOnay} baslik="Sıradaki Adım" metin={d.sonrakiAdim} {...(d.bekleyenOnay ? { dugme: 'İncele ve Onayla', tikla: () => disAc({ onay: d.bekleyenOnay! }) } : {})} />}{/* U2-005 (K37) */}
      <SonucSatiri m={bilgi} />
      <div className="ozet"><AD et="Durum"><Durum k={d} /></AD>{d.dosyaSorumlusu && <AD et="Dosya Sorumlunuz">{d.dosyaSorumlusu}</AD>}{d.tahmini_teslim_tarihi && <AD et="Tahmini Teslim Tarihi">{d.tahmini_teslim_tarihi.split('-').reverse().join('.')}</AD>}</div>
      {d.teslim?.teslime_hazir_zamani && <DurumSatiri tur="dikkat" bas={"Yatınız teslime hazırdır"}>Teslim için kalan gün: {d.teslim.kalan_gun}. Bu süreden sonraki barınma giderinin tarafınıza ait olacağını hatırlatmak isteriz.</DurumSatiri>}
      {d.cayma && !bilgi && <button className="btn2 kucuk ertele" onClick={() => void istek<{ kimlik: string }>(`/portal/dosya/${id}/cayma`, {}).then(() => setBilgi('Cayma bildiriminiz hazırlandı; onayınızı ana sayfadaki Sıradaki İşiniz bölümünde rica ediyoruz.')).catch((e) => setHata(e.message))}>Cayma Hakkımı Kullanmak İstiyorum</button>}{/* yasal hak; görünür kalır */}
      <SokulenParcalar id={id} />
      {kapsamVar && <details className="katla dis-ozet-kutu"><summary><span className="kt-ad">Onaylı Kapsam ve Teklif</span>{sonTeklif && <em className={`rozet ${durumRenk(teklifDurumu(sonTeklif))}`}>{teklifDurumu(sonTeklif)} · {eurB(sonTeklif.genel_toplam_eur)}</em>}</summary><Talimat b="Onaylı Kapsam ve Teklif" />
        {d.beklemeNotu && <div className="not" role="note">{d.beklemeNotu}</div>}
        {d.muvafakat && <div className="not" role="note"><b>{d.muvafakat.baslik}</b> · {d.muvafakat.metin}</div>}{/* YG-1449 */}
        {d.teklifler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Teklif</th><th className="sut-dar">Tahmini Onarım Süresi</th><th className="tutar">Genel Toplam</th><th className="sut-dar">Durum</th></tr></thead><tbody>{d.teklifler.map((t) => <tr key={t.teklif_no + t.surum_no}><td data-ad="Teklif"><b title={t.teklif_no}>{kayitAdi(t.teklif_no) /* KOD-Ö1: numara ipucunda */}</b>{t.surum_no > 1 ? ` · Revizyon ${t.surum_no}` : ''}</td><td data-ad="Tahmini Onarım Süresi" className="sut-dar">{t.bildirilen_sure_gun ? `${t.bildirilen_sure_gun} İş Günü` : '—'}</td><td data-ad="Genel Toplam" className="tutar">{eurB(t.genel_toplam_eur)}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(teklifDurumu(t))}`}>{teklifDurumu(t)}</em></td></tr>)}</tbody></STablo></div>}
        {(d.kapsamOzeti?.length ?? 0) > 0 && <><h3 className="alt-baslik">Onaylı Kapsam</h3><ul className="dis-kompakt">{d.kapsamOzeti!.map((s) => <li key={s.satir_kodu}><span className="dk-ad">{s.aciklama}</span><span className="dk-ek">{miktar(s.miktar)} {s.birim}</span></li>)}</ul></>}{/* YG-055 */}
        {d.teklifler.filter((t) => t.kalemler.length > 0).map((t) => <div key={`k-${t.teklif_no}-${t.surum_no}`}><h3 className="alt-baslik">Teklif Kalemleri · {kayitAdi(t.teklif_no) /* KOD-Ö1 */}{t.surum_no > 1 ? ` · Revizyon ${t.surum_no}` : ''}</h3><ul className="dis-kompakt">{t.kalemler.map((k) => <li key={k.sira_no}><span className="dk-ad">{k.aciklama}<small> · {miktar(k.miktar)} {k.birim}</small></span><span className="dk-ek">{eurB(k.tutar_eur)}</span></li>)}</ul></div>)}
      </details>}
      {d.faturalar.length > 0 && <><Bolum b="Faturalar" /><div className="ozet"><div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Fatura No</th><th className="sut-dar">Fatura Tarihi</th><th className="tutar">Toplam (EUR)</th><th className="tutar">Toplam (TL)</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead><tbody>{d.faturalar.map((f) => <tr key={f.fatura_no}><td data-ad="Fatura No" className="sut-dar"><b>{f.fatura_no}</b></td><td data-ad="Fatura Tarihi" className="sut-dar">{f.fatura_tarihi ? f.fatura_tarihi.split('-').reverse().join('.') : '—'}</td><td data-ad="Toplam (EUR)" className="tutar">{eurB(f.toplam_eur)}</td><td data-ad="Toplam (TL)" className="tutar">{f.toplam_tl ? `${f.toplam_tl} TL` : '—'}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(f.durum)}`}>{f.durum}</em></td><td data-ad="İşlem"><FaturaItiraz id={f.kimlik} /></td></tr>)}</tbody></STablo></div></div></>}
      {d.renk === 'gri' && <><Bolum b="Garanti Talebi" /><GarantiTalebi id={id} /></>}{/* EKSD-4 (CEO 22.12.2026): garanti talebi yalnız teslimden (tamamlanan dosya) sonra */}
      <Bolum b="Belgeler ve Fotoğraflar" />{/* S1-040: belge, ilerleme raporu ve fotoğraflar tek kompakt listede; 5'ten fazlası Tümünü Gör ile */}
      <div className="ozet"><ul className="dis-kompakt">{(tumBelge ? belgeSatirlari : belgeSatirlari.slice(0, 5)).map((b) => <li key={b.anahtar}><span className="dk-ad">{b.ad}{b.tarih && <small> · {b.tarih}</small>}</span><a className="btn2 kucuk birincil cerceve" href={b.adres}>{b.dugme}</a></li>)}</ul>
        {!tumBelge && belgeSatirlari.length > 5 && <div className="dugmeler"><button type="button" className="btn2 birincil cerceve" onClick={() => setTumBelge(true)}>Tümünü Gör ({belgeSatirlari.length})</button></div>}</div>
      <DosyaYazismasi id={id} kisa belgeListesi={d.belgeler.map((b) => ({ kimlik: b.kimlik, ad: belgeAdi(b.ad) }))} />{/* S2-041: dış kullanıcıda ek listesi dosyanın portal belgelerinden (LGM belge listesi uç noktası 404 dönüyordu); son 3 mesaj, form Mesaj Yaz ile açılır */}
      <DigerBolum ogeler={[
        { ad: 'Bilgi Paylaşım İzni', icerik: <BilgiPaylasimIzni id={id} basliksiz /> }, // YG-1449, ONY-16
        { ad: 'İptal veya Devir Talebi', icerik: <IptalDevirTalebi id={id} acik /> },
      ]} />
    </div>
  );
}

/** YG-011, YG-1562: kısa form; bu form acil durumlar için değildir. Fotoğraf isteğe bağlı, en fazla 5. */
function HasarBildirimi({ bitti }: { bitti: () => void }) {
  const [tur, setTur] = useState<'Hasar' | 'Talep'>('Hasar'); // EKS-4: bildirim türü formun içinde seçilir
  // TST-E: gönderilmemiş bildirim, başka sayfaya geçip dönünce yerinde durur.
  const TK = 'portal:hasar'; const [yat, setYat] = useTaslakDurum(TK, 'yat', ''); const [yer, setYer] = useTaslakDurum(TK, 'yer', ''); const [ozet, setOzet] = useTaslakDurum(TK, 'ozet', ''); const [sigorta, setSigorta] = useTaslakDurum(TK, 'sigorta', 'Bilinmiyor'); const [sg, setSg] = useTaslakDurum(TK, 'sg', ''); const [hn, setHn] = useTaslakDurum(TK, 'hn', ''); const [fotolar, setFotolar] = useState<File[]>([]); const [yerElle, setYerElle] = useTaslakDurum(TK, 'yerElle', false); const yerler = useYerAdlari(); // ARM-1
  const [hata, setHata] = useState(''); const [no, setNo] = useState(''); const [tekrar, setTekrar] = useState(false); /* U1-006 */ const [gidiyor, setGidiyor] = useState(false); const [fotoHata, setFotoHata] = useState<string[]>([]);
  const [yatlar, setYatlar] = useState<{ kimlik: string; ad: string; konum: string | null; sigorta: string | null; sigortaci: string | null; beyan: { mulkiyet: string; takyidat: string[]; lehtar: string } | null }[]>([]); // K35: kayıtlı yatlar
  useEffect(() => { void istek<typeof yatlar>('/portal/yatlarim').then(setYatlar).catch(() => setYatlar([])); }, []);
  const yatSec = (id: string) => { const x = yatlar.find((y) => y.kimlik === id); if (!x) { setYat(''); return; } setYat(x.ad); if (x.konum) { setYer(x.konum); setYerElle(!yerler.includes(x.konum)); } if (x.sigorta) setSigorta(x.sigorta); if (x.sigortaci) setSg(x.sigortaci); if (x.beyan) setBey({ ...BOS_BEYAN, ...x.beyan }); };
  const [bey, setBey] = useState<MulkiyetBeyani>(BOS_BEYAN); // SDL-K7: mülkiyet beyanı bildirimle birlikte verilir; ayrı onay adımı açılmaz
  // T3-005: talep oluştuysa fotoğraf hatası olsa da "Bildiriminiz Alındı" ekranına geçilir (taslak silinir, ikinci basış mükerrer talep açmaz); eklenemeyen fotoğraflar orada yazılır.
  const gonder = async (e: FormEvent) => {
    e.preventDefault(); if (gidiyor) return; setHata(''); setFotoHata([]); setGidiyor(true);
    try {
      const r = await istek<{ kimlik: string; talepNo: string; tekrar?: boolean }>('/portal/ihbar', { tur, yatAdi: yat, konum: yer, ozet, sigorta, sigortaci: sg, hasarNo: hn, beyan: beyanGovdesi(bey) });
      const eklenemeyen: string[] = [];
      for (const f of fotolar) {
        const q = new URLSearchParams({ ad: f.name, tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: r.kimlik, kaynak: 'Sistem', dosya: f.name });
        const y = await belgeGonder(q, f).catch(() => null);
        if (!y?.ok) eklenemeyen.push(f.name);
      }
      setFotoHata(eklenemeyen); setTekrar(Boolean(r.tekrar)); setNo(r.talepNo); taslakTemizle(TK);
    } catch (x) { setHata((x as Error).message); } finally { setGidiyor(false); }
  };
  const formEksik = [!yat.trim() && 'Yatın Adı', !yer.trim() && 'Yatın Bulunduğu Yer', !ozet.trim() && 'Olay Özeti', !bey.mulkiyet && 'Mülkiyet Türü', bey.mulkiyet && !bey.takyidat.length && 'Yat Üzerindeki Kısıtlamalar'].filter(Boolean) as string[]; // T3-027; SDL-K7
  if (no) return (
    <div className="ozet">
      <h1>Bildiriminiz Alındı</h1>
      <div>{tekrar ? 'Bu bildiriminizi birkaç dakika önce almıştık; yeni kayıt açılmadı. Teşekkür ederiz.' : 'Kaydınız oluşturulmuştur.'}</div><div><b>Talep No: {no}</b></div>{/* U1-006 (K35) */}
      {fotoHata.length > 0 && <DurumSatiri tur="dikkat" bas={<>Eklenemeyen fotoğraf: {fotoHata.join(', ')}</>}>Talep ayrıntısından yeniden ekleyebilirsiniz (JPG, PNG veya HEIC).</DurumSatiri>}{/* T3-005 */}
      <div>Dosya Sorumlumuz sizinle iletişime geçecektir. Durum değişikliklerini bu uygulamadan ve bildirimlerle takip edebilirsiniz.</div>
      <button className="btn" onClick={bitti}>Ana Ekrana Git</button>
    </div>
  );
  return (
    <form className="ozet" onSubmit={(e) => void gonder(e)}>
      <h1>Talep / Hasar Bildirimi</h1><TaslakNotu onek={TK} />
      <DurumSatiri tur="dikkat" bas={"Bu form acil durumlar için değildir"}>Acil durumda 7/24 Destek Hattını arayınız.</DurumSatiri>
      <SonucSatiri hata={hata} />
      <label htmlFor="h-t">Bildirim Türü</label><select id="h-t" value={tur} onChange={(e) => setTur(e.target.value as 'Hasar' | 'Talep')}><option value="Hasar">Hasar</option><option value="Talep">Bakım veya Diğer Talep</option></select>
      {yatlar.length > 0 && <><label htmlFor="h-ys">Yatımı Seç <span className="istege-bagli">(İsteğe Bağlı)</span></label><select id="h-ys" value={yatlar.find((x) => x.ad === yat)?.kimlik ?? ''} onChange={(e) => yatSec(e.target.value)}><option value="">Başka bir yat</option>{yatlar.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select>
        <Aciklama>Kayıtlı yatınızı seçerseniz yer, sigorta ve mülkiyet bilgileri önceki bildiriminizden dolu gelir; dilerseniz değiştirebilirsiniz.</Aciklama></>}{/* K35 */}
      <div className="yan"><label htmlFor="h-y">Yatın Adı</label><input required id="h-y" value={yat} onChange={(e) => setYat(e.target.value)} />
      <label htmlFor="h-b">Yatın Bulunduğu Yer<span className="zorunlu-yildiz" aria-hidden="true"> *</span></label><ListeKutusu id="h-b" zorunlu secenekler={yerler} sira={yerEslesme} deger={yer} degis={setYer} digerEtiket={DIGER_YER} elle={yerElle} elleDegis={setYerElle} yerTutucu="Marina veya liman adını yazıp seçiniz" elleYerTutucu="Yerin adını yazınız" />{/* TST-17: yat sahibi formunda da konum önerisi */}</div>
      <label htmlFor="h-o">{tur === 'Hasar' ? 'Olay Özeti' : 'Talebinizin Özeti'}</label><textarea required id="h-o" rows={4} value={ozet} onChange={(e) => setOzet(e.target.value)} />
      <FotografListesi id="h-f" etiket="Fotoğraflar (İsteğe Bağlı)" azami={5} kamera dosyalar={fotolar} dosyalarDegis={setFotolar} />{/* FOT-1 */}
      <label htmlFor="h-s">Sigorta Durumu</label><select id="h-s" value={sigorta} onChange={(e) => setSigorta(e.target.value)}>{["Türkiye'de Sigortalı", 'Yurt Dışında Sigortalı', 'Sigortasız', 'Bilinmiyor'].map((x) => <option key={x}>{x}</option>)}</select>
      {sigorta === "Türkiye'de Sigortalı" && <><label htmlFor="h-sg">Sigorta Şirketi</label><input id="h-sg" value={sg} onChange={(e) => setSg(e.target.value)} /><label htmlFor="h-hn">Hasar Dosya Numarası</label><input id="h-hn" value={hn} onChange={(e) => setHn(e.target.value)} /></>}
      <fieldset className="form-kutu"><legend className="fk-baslik">Mülkiyet ve Yat Üzerindeki Kısıtlamalar</legend>{/* SDL-K7 (CEO 31.12.2026) */}
        <Aciklama>Yatın mülkiyetini ve üzerindeki kısıtları seçiniz. Bildir ve Onayla ile beyanınız YATONET 360 beyanı olarak kaydedilir; ayrıca onay istenmez.</Aciklama>
        <MulkiyetAlanlari onek="h-mb" b={bey} degis={setBey} /></fieldset>
      <EksikSatiri eksik={formEksik} eylem="Bildirim gönderilemez" />
      <button className="btn" disabled={formEksik.length > 0 || gidiyor}>{gidiyor ? 'Gönderiliyor…' : 'Bildir ve Onayla'}</button>
      <button type="button" className="btn2 kucuk gezinme" onClick={bitti}>Vazgeç</button>
    </form>
  );
}

/** YG-1433, YG-1448, YG-1507: bağlantı açılınca metin, varsa kutular, tek düğme ve kod. Uygulama kurmak gerekmez. */
export function OnayEkrani({ belirtec, gomulu, geri, kararVerildi }: { belirtec: string; gomulu?: boolean; geri?: () => void; /** P-2 (KLC-1): karar kaydedilince (ör. F5 geri yüklemesi silinir) */ kararVerildi?: () => void }) {
  if (!gomulu) { KULLANICI_USLUBU.tur = 'musteri'; DIS_USLUP.dis = true; } // U2-035 (K37): bağlantıyla açılan onay ekranı müşteri tarafıdır; nazik üslup
  const [tkr, setTkr] = useState('Kabul'); const [cek, setCek] = useState('');
  const [t, setT] = useState<OnayEkran | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState(''); const [kutu, setKutu] = useState<Record<string, boolean>>({}); const [kod, setKod] = useState(''); const [son, setSon] = useState<{ durum: string; onayKodu: string } | null>(null);
  const [secMalik, setSecMalik] = useState(''); // YG-1463
  const [bey, setBey] = useState<MulkiyetBeyani>(BOS_BEYAN); // YG-476, YG-103; SDL-K7: alanlar ortak bileşende
  useEffect(() => { void istek<OnayEkran>(`/onay/${belirtec}`).then(setT).catch((e) => setHata(e.message)); }, [belirtec]);
  // U2-006 (K37): onaya sunulan belge henüz hazır değilse onay düğmesi bekler; ekran 5 saniyede bir sorar, belge hazır olunca düğme açılır ve Görüntüle bağlantısı gelir.
  // Y-01 (K38): düğme yalnız belge gerçekten üretilirken bekler (sunucu ekran açılırken belgeyi üretir); üretilemeyen belge onayı kilitlemez, yalnız bağlantı yerine not görünür.
  const hazirlanan = (t?.belgeler ?? []).filter((x) => !x.hazir && (x.hazirlaniyor ?? true)).map((x) => x.ad);
  const acilamayan = (t?.belgeler ?? []).filter((x) => !x.hazir && x.hazirlaniyor === false).map((x) => x.ad);
  useEffect(() => { if (!hazirlanan.length || t?.durum !== 'Bekliyor') return undefined; const z = setInterval(() => void istek<OnayEkran>(`/onay/${belirtec}`).then((y) => setT((o) => (o ? { ...o, belgeler: y.belgeler } : y))).catch(() => {}), 5000); return () => clearInterval(z); }, [hazirlanan.join('|'), t?.durum, belirtec]); // eslint-disable-line react-hooks/exhaustive-deps
  const kodIste = async (kanal: string) => { setHata(''); setNot(''); try { await istek(`/onay/${belirtec}/kod`, { kanal }); setNot(kanal === 'E-posta' ? 'Kod e-posta adresinize gönderilmiştir.' : `Kod ••${t?.telefonSonu ?? ''} ile biten telefonunuza gönderilmiştir.`); } catch (x) { setHata((x as Error).message); void istek<OnayEkran>(`/onay/${belirtec}`).then(setT).catch(() => {}); } };
  const karar = async () => { setHata(''); try { setSon(await istek<{ durum: string; onayKodu: string }>(`/onay/${belirtec}/karar`, { kod, kutular: kutu, form: t?.formTuru === 'Teslim Kararı' ? { teslimKarar: tkr, cekince: cek } : t?.formTuru === 'Yetkili Malik Seçimi' ? { malik: secMalik } : t?.formTuru ? beyanGovdesi(bey) ?? { mulkiyet: '' } : undefined })); } catch (x) { setHata((x as Error).message); } };
  useEffect(() => { if (son) kararVerildi?.(); }, [son]); // eslint-disable-line react-hooks/exhaustive-deps
  const tumKutu = (t?.kutular ?? []).every((k) => !k.zorunlu || kutu[k.ad]);
  // DNT-129: yat sahibi teklifi portalda reddedebilir (önceden tek düğme vardı; ret yalnız ıslak imzayla girilebiliyordu). K-172: ret kesindir, dosya Müşteri Vazgeçti ile kapanışa gider.
  const teklifOnayi = ['ONY-23', 'ONY-25', 'ONY-26'].includes(t?.onyKod ?? ''); const [retTeyit, setRetTeyit] = useState(false);
  const reddet = async () => { setHata(''); try { setSon(await istek<{ durum: string; onayKodu: string }>(`/onay/${belirtec}/karar`, { kod, karar: 'Reddet', kutular: {} })); } catch (x) { setHata((x as Error).message); } };
  const icerik = !t ? (hata ? <div className="hata" role="alert">{hata}</div> : null) : son ? (
    <div className="ozet"><h2>{son.durum === 'Reddedildi' ? 'Kararınız Alınmıştır' : 'Onayınız Alınmıştır'}</h2><div>Onay Kodu: <b>{son.onayKodu}</b></div><div>Değerli onayınız için teşekkür ederiz.</div>{geri && <button className="btn" onClick={geri}>Ana Sayfaya Dön</button>}</div>
  ) : t.durum === 'Onaylandı' || t.durum === 'Reddedildi' ? ( /* P-2 (KLC-1): verilmiş onaya geri dönülünce uyarı değil teşekkür görünümü */
    <div className="ozet"><h2>{t.durum === 'Reddedildi' ? 'Kararınız Alınmıştır' : 'Onayınız Alınmıştır'}</h2>{t.dosyaNo && <Aciklama>{`Dosya No: ${ay(t.dosyaNo)}`}</Aciklama>}<div>{t.durum === 'Reddedildi' ? 'Kararınız için teşekkür ederiz.' : 'Değerli onayınız için teşekkür ederiz.'}</div>{geri && <button className="btn" onClick={geri}>Ana Sayfaya Dön</button>}</div>
  ) : t.durum !== 'Bekliyor' ? (
    <div className="ozet"><h2>{t.baslik}</h2><DurumSatiri tur="dikkat" bas={<>Bu onay artık açık değildir ({t.durum})</>} />{geri && <button className="btn" onClick={geri}>Ana Sayfaya Dön</button>}</div>
  ) : (
    <div className="ozet">
      <h2>{t.baslik}</h2>
      {t.dosyaNo && <Aciklama>{`Dosya No: ${ay(t.dosyaNo)}`}</Aciklama>}
      <OnayMetni metin={t.metin} belirtec={belirtec} hazirlanan={hazirlanan} acilamayan={acilamayan} />{/* YG-1507 */}
      {t.formTuru === 'Teslim Kararı' && <>
        <label htmlFor="o-tk">Teslim Kararı</label><select id="o-tk" value={tkr} onChange={(e) => setTkr(e.target.value)}><option value="Kabul">Kabul</option><option value="Koşullu Kabul">Koşullu Kabul (çekinceli)</option></select>
        {tkr === 'Koşullu Kabul' && <><label htmlFor="o-c">Çekince</label><input id="o-c" value={cek} onChange={(e) => setCek(e.target.value)} /></>}
      </>}
      {t.formTuru === 'Yetkili Malik Seçimi' && <><label htmlFor="o-ym">{t.dil === 'en' ? 'Authorised Owner' : 'Yetkili Malik'}</label><select id="o-ym" value={secMalik} onChange={(e) => setSecMalik(e.target.value)}><option value="">{t.dil === 'en' ? 'Select' : 'Seçiniz'}</option>{(t.secenekler ?? []).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ad}</option>)}</select></>}
      {t.formTuru === 'Mülkiyet Beyanı' && <MulkiyetAlanlari onek="o" b={bey} degis={setBey} en={t.dil === 'en'} />}
      {t.kutular.map((k) => <label className="kutu" key={k.ad}><input type="checkbox" checked={Boolean(kutu[k.ad])} onChange={(e) => setKutu((o) => ({ ...o, [k.ad]: e.target.checked }))} /><span>{k.ad}</span></label>)}
      {/* S4: düğme kanaldan bağımsız "Onaylıyorum"; kodun gittiği gerçek kanal bu bilgi satırında yazılır */}
      {not ? <div className="not" role="status">{not}</div> : t.kodKanali && <div className="not" role="status">{t.kodKanali === 'E-posta Kodu' ? 'Kod e-posta adresinize gönderilmiştir.' : `Kod ••${t.telefonSonu ?? ''} ile biten telefonunuza gönderilmiştir.`}</div>}
      <SonucSatiri hata={hata} />
      {/* Şüphe 2 (KLC-1): telefonu kayıtlı olmayan alıcıya SMS düğmesi gösterilmez; kod e-postayla istenir, kısa ve nazik not düşülür */}
      {t.telefonSonu ? <button type="button" className="btn2 birincil" onClick={() => void kodIste('SMS')}>SMS Kodu Gönder</button>
        : <div className="not" role="note">{t.epostaKodu ? 'Kayıtlı bir telefon numaranız bulunmadığından doğrulama kodunuzu e-posta adresinize göndereceğiz.' : 'Kayıtlı bir telefon numaranız ve e-posta adresiniz bulunmadığından kodu gönderemiyoruz. Dosya Sorumlunuz size memnuniyetle yardımcı olacaktır.'}</div>}
      {t.epostaKodu && <button type="button" className={t.telefonSonu ? 'btn2 kucuk birincil cerceve' : 'btn2 birincil'} onClick={() => void kodIste('E-posta')}>Kodu E-postayla Gönder</button>}
      <label htmlFor="o-k">Doğrulama Kodu</label><input id="o-k" inputMode="numeric" value={kod} onChange={(e) => setKod(e.target.value)} />
      {hazirlanan.length > 0 && <div className="not" role="status">{hazirlanan.join(' ve ')} hazırlanmaktadır; hazır olduğunda bu ekranda görüntüleyip onayınızı verebilirsiniz.</div>}{/* U2-006 */}
      {/* U4 (K39): kapalı onay düğmesinin yanında kısa ve nazik yönlendirme */}<EksikSatiri eksik={[!tumKutu && 'Onay Kutuları', kod.length !== 6 && 'Doğrulama Kodu (6 Hane)'].filter((x): x is string => Boolean(x))} />
      <button className="btn" disabled={!tumKutu || kod.length !== 6 || hazirlanan.length > 0} onClick={() => void karar()}>{hazirlanan.length > 0 ? 'Belge Hazırlanıyor…' : t.dugme}</button>
      {teklifOnayi && <div className="kutu-grup">
        <Aciklama>Teklifi reddetmeniz kesin karardır; dosyanız kapanışa gider. Teklifte değişiklik istiyorsanız reddetmeden önce Dosya Sorumlunuzla görüşünüz.</Aciklama>
        <label className="kutu" htmlFor="o-ret"><input id="o-ret" type="checkbox" checked={retTeyit} onChange={(e) => setRetTeyit(e.target.checked)} /><span>Teklifi kabul etmiyorum</span></label>
        <button type="button" className="btn2 hayir" disabled={!retTeyit || kod.length !== 6} onClick={() => void reddet()}>Teklifi Reddet</button></div>}
      {geri && <button type="button" className="btn2 kucuk gezinme" onClick={geri}>Vazgeç</button>}
    </div>
  );
  if (gomulu) return icerik;
  return <div className="ilk"><div className="ilk-kart"><div className="ilk-bas"><img src="/lgm_yatay_tr.png" alt="LİMİT GLOBAL MARINE" /></div><div className="ilk-ic">{icerik}</div><div className="ilk-dip"><span className="ayrac" aria-hidden="true" /><img src="/yatonet.png" alt="YATONET 360" /></div></div></div>;
}

/** YG-1507: onaylı beyan metni yapılandırılmış gösterilir; "Onayınıza sunulan belgeler" bağlantılı liste, "Bilmeniz gereken önemli hususlar" numaralı maddeler. Metin değiştirilmez. */
/** YG-1566: acil yata erişim izni kırmızı acil kartı; "İzin Ver" (yeşil) / "İzin Verme" (kırmızı), karar SMS koduyla verilir. */
function AcilErisimKarti({ o, bitti }: { o: { kimlik: string; dosya_no: string | null; yat_adi?: string | null }; bitti: () => void }) {
  const [b, setB] = useState<string | null>(null); const [t, setT] = useState<OnayEkran | null>(null); const [karar, setKarar] = useState<'Onayla' | 'Reddet' | null>(null);
  const [kod, setKod] = useState(''); const [kutu, setKutu] = useState<Record<string, boolean>>({}); const [not, setNot] = useState(''); const [hata, setHata] = useState('');
  const sec = async (k: 'Onayla' | 'Reddet') => {
    setHata('');
    try {
      const r = b ?? (await istek<{ belirtec?: string }>(`/portal/onay/${o.kimlik}/ac`, {})).belirtec; if (!r) { bitti(); return; } setB(r); // P-2 (KLC-1): karar verilmişse kart yenilenir
      const e = t ?? await istek<OnayEkran>(`/onay/${r}`); setT(e);
      const eposta = !e.telefonSonu && e.epostaKodu; // Şüphe 2 (KLC-1): telefonu kayıtlı değilse kod e-postayla gider
      await istek(`/onay/${r}/kod`, { kanal: eposta ? 'E-posta' : 'SMS' }); setKarar(k); setNot(eposta ? 'Kayıtlı bir telefon numaranız bulunmadığından doğrulama kodu e-posta adresinize gönderilmiştir.' : `Doğrulama kodu ••${e.telefonSonu ?? ''} ile biten telefonunuza gönderilmiştir.`);
    } catch (x) { setHata((x as Error).message); }
  };
  const gonder = async () => { setHata(''); try { await istek(`/onay/${b}/karar`, { kod, karar, kutular: kutu }); bitti(); } catch (x) { setHata((x as Error).message); } };
  const eksik = karar === 'Onayla' && (t?.kutular ?? []).some((k) => k.zorunlu && !kutu[k.ad]);
  return <div className="hata" role="alert"><b>⚠ Acil: Yata Erişim İzni</b>{o.dosya_no ? ` · ${dosyaEt(o.dosya_no, o.yat_adi)}` : ''}
    <div>Acil müdahale için ekibin yata erişmesine izin vermeniz istenmektedir.</div>
    {!karar ? <div className="dugmeler"><button className="btn evet" onClick={() => void sec('Onayla')}>İzin Ver</button><button className="btn hayir" onClick={() => void sec('Reddet')}>İzin Verme</button></div> : <>
      {t && <OnayMetni metin={t.metin} />}
      {karar === 'Onayla' && t?.kutular.map((k) => <label className="kutu" key={k.ad}><input type="checkbox" checked={Boolean(kutu[k.ad])} onChange={(e) => setKutu({ ...kutu, [k.ad]: e.target.checked })} /><span>{k.ad}</span></label>)}
      <SonucSatiri m={not} />
      <label htmlFor={`ak-${o.kimlik}`}>Doğrulama Kodu</label><input id={`ak-${o.kimlik}`} inputMode="numeric" autoComplete="one-time-code" value={kod} onChange={(e) => setKod(e.target.value)} />
      <div className="dugmeler"><button className={`btn ${karar === 'Onayla' ? 'evet' : 'hayir'}`} disabled={!kod.trim() || eksik} onClick={() => void gonder()}>{karar === 'Onayla' ? 'İzin Ver' : 'İzin Verme'}</button>
        <button className="btn2" onClick={() => { setKarar(null); setKod(''); setNot(''); }}>Vazgeç</button></div></>}
    {hata && <div>{hata}</div>}
  </div>;
}

/** K32 (U1-070): "Belge Adı <adres>" biçimindeki bağlantı, onay bağlantısıyla o belgenin PDF'ini açar (adres site kökü olsa da). */
function OnayMetni({ metin, belirtec, hazirlanan = [], acilamayan = [] }: { metin: string; belirtec?: string; /** U2-006 */ hazirlanan?: string[]; /** Y-01 (K38) */ acilamayan?: string[] }) {
  const BAS_B = /Onayınıza sunulan belgeler:|Documents submitted for your approval:/i; const BAS_H = /Bilmeniz gereken önemli hususlar:|Important points you should know:/i;
  const baglanti = (s: string) => { const p = s.split(/(https?:\/\/\S+)/g); return p.map((x, i) => { if (!/^https?:\/\//.test(x)) return x; const ad = (p[i - 1] ?? '').split(/[;:]/).pop()!.trim(); const href = belirtec && ad ? `/api/onay/${belirtec}/belge?ad=${encodeURIComponent(ad)}` : x.replace(/[.,;)]+$/, ''); if (belirtec && hazirlanan.includes(ad)) return <span key={i} className="not">Hazırlanıyor…</span>; if (belirtec && acilamayan.includes(ad)) return <span key={i} className="not">Şu anda görüntülenemiyor; dilerseniz Dosya Sorumlunuzdan rica edebilirsiniz.</span>; return <a key={i} href={href} target="_blank" rel="noopener noreferrer">Görüntüle</a>; }); };
  return <>{metin.split('\n').filter(Boolean).map((p, i) => {
    const b = BAS_B.exec(p); const h = BAS_H.exec(p);
    if (!b && !h) return <p key={i}>{baglanti(p)}</p>;
    const ilk = b ? p.slice(0, b.index) : p.slice(0, h!.index);
    const belgeKismi = b ? p.slice(b.index + b[0].length, h && h.index > b.index ? h.index : undefined) : '';
    const husus = h ? p.slice(h.index + h[0].length) : ''; const kutuIx = husus.search(/Kutu 1:|Box 1:/);
    const maddeler = (kutuIx >= 0 ? husus.slice(0, kutuIx) : husus).split(/\(\d\)\s*/).map((x) => x.trim()).filter(Boolean);
    return <div key={i}>{ilk.trim() && <p>{baglanti(ilk.trim())}</p>}
      {b && <><b>{b[0].replace(':', '')}</b><ul>{belgeKismi.split(';').map((x) => x.trim().replace(/\.$/, '')).filter(Boolean).map((x, n) => <li key={n}>{baglanti(x)}</li>)}</ul></>}
      {h && <><b>{h[0].replace(':', '')}</b><ol>{maddeler.map((x, n) => <li key={n}>{x}</li>)}</ol></>}</div>;
  })}</>;
}

/** Y1: Yat Sahibi Kaydı: telefon, kod, bilgiler. Koşul, aydınlatma ve izin adımları kayıt sonrası ilk giriş akışında gelir. */
/** YG-1566: metinler A2 taslağından. */
function Yetkilerim({ ben, y, yenile, basliksiz = false }: { ben: Ben; y: Yetkili; yenile: () => void; basliksiz?: boolean }) {
  const [b, setB] = useState(''); const [h, setH] = useState('');
  return <>
    {!basliksiz && <Bolum b="Yetkilerim" />}
    <div className="ozet">{y.sahip_ad} adına yapabileceğiniz işlemler aşağıda gösterilmiştir.
      {y.belge_durumu === 'Geçerli' ? <div>Yetki Belgesi Geçerli{y.ust_limit_eur ? ` · Üst Limit: ${eurB(y.ust_limit_eur)}` : ''}{y.bitis_tarihi ? ` · Bitiş: ${y.bitis_tarihi}` : ''}{!y.odeme_yetkisi && <div><b>Ödeme ve Onay Yetkisi: Yok</b> · Onay işlemleri yat sahibine gönderilir.</div>}<div>Yetki sınırınızı aşan veya yetki belgenizde yer almayan işlemler yat sahibinin onayına iletilir.</div></div>
        : y.belge_durumu === 'Kontrolde' ? <div>Yetki belgeniz kontrol edilmektedir.</div>
        : <><div><b>Yetki Belgesi Bekleniyor</b></div><div>Yetki belgeniz sisteme ulaşana kadar dosyaları, teknik raporu ve fiyat teklifini görüntüleyebilirsiniz; onay veremezsiniz. Onay işlemleri yat sahibine gönderilir.</div><div>Vekâletname, yetki yazısı veya yat yönetim sözleşmesi (PDF ya da fotoğraf).</div>
          <SonucSatiri hata={h} /><BelgeSec ad="Yetki Belgesi" tur="Yetki Belgesi" bagTuru="Yat Yetkilisi" bagKimligi={ben.kimlik} deger={b} sec={setB} /><button className="btn2 birincil" disabled={!b} onClick={() => void istek('/yetkilerim/belge', { belge: b }).then(yenile).catch((e) => setH(e.message))}>Yetki Belgesi Yükle</button></>}
    </div>
  </>;
}

export function YatSahibiKayit({ bitti, geri, yetkili }: { bitti: () => void; geri: () => void; yetkili?: boolean }) {
  const [yt, setYt] = useState({ rol: '', sahipAd: '', sahipTelefon: '+90', sahipEposta: '' });
  const [adim, setAdim] = useState<'tel' | 'kod'>('tel'); const [tel, setTel] = useState('+90'); const [kod, setKod] = useState(''); const [ad, setAd] = useState(''); const [ep, setEp] = useState(''); const [hata, setHata] = useState('');
  const kodAl = async (e: FormEvent) => { e.preventDefault(); setHata(''); try { await istek('/kayit/kod', { telefon: tel }); setAdim('kod'); } catch (x) { setHata((x as Error).message); } };
  const tamam = async (e: FormEvent) => { e.preventDefault(); setHata(''); try { await istek('/kayit/tamamla', { telefon: tel, kod, ad, eposta: ep || undefined, yetkili: yetkili ? { ...yt, sahipEposta: yt.sahipEposta || undefined } : undefined }); bitti(); } catch (x) { setHata((x as Error).message); } };
  return (
    <div>
      <h2>{yetkili ? 'Yat Sahibi Adına İşlem Yapıyorum' : 'Yat Sahibi Kaydı'}</h2>
      <SonucSatiri hata={hata} />
      {adim === 'tel' ? (
        <form onSubmit={(e) => void kodAl(e)}>
          <Aciklama>Doğrulama kodu almak için cep telefonu numaranızı giriniz.</Aciklama>
          <label htmlFor="y-t">Telefon</label><input id="y-t" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} />
          <button className="btn">SMS Kodu Gönder</button>
        </form>
      ) : (
        <form onSubmit={(e) => void tamam(e)}>
          <div className="yan"><label htmlFor="y-k">Doğrulama Kodu</label><input id="y-k" inputMode="numeric" value={kod} onChange={(e) => setKod(e.target.value)} />
          <label htmlFor="y-a">Ad Soyad</label><input required id="y-a" value={ad} onChange={(e) => setAd(e.target.value)} />
          <label htmlFor="y-e">E-posta</label><input id="y-e" type="email" value={ep} onChange={(e) => setEp(e.target.value)} /></div>
          <Aciklama>Teklif ve belgeleriniz PDF olarak bu adrese de gönderilecektir.</Aciklama>
          {yetkili && <>
            <label htmlFor="yy-r">Yat Sahibine Göre Rolünüz</label><select required id="yy-r" value={yt.rol} onChange={(e) => setYt({ ...yt, rol: e.target.value })}><option value="">Seçiniz</option>{['Yatın Kaptanı', 'Yat Sahibinin Yetkili Temsilcisi', 'Yat Yönetim Şirketi / İşletmeci', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Yat Brokeri', 'Diğer'].map((x) => <option key={x}>{x}</option>)}</select>
            <Aciklama>Adına işlem yaptığınız yat sahibinin bilgilerini giriniz. Yat sahibine bilgilendirme mesajı gönderilecektir.</Aciklama>
            <div className="yan"><label htmlFor="yy-a">Yat Sahibinin Adı Soyadı / Unvanı</label><input required id="yy-a" value={yt.sahipAd} onChange={(e) => setYt({ ...yt, sahipAd: e.target.value })} />
            <label htmlFor="yy-t">Yat Sahibinin Cep Telefonu</label><input id="yy-t" inputMode="tel" value={yt.sahipTelefon} onChange={(e) => setYt({ ...yt, sahipTelefon: e.target.value })} />
            <label htmlFor="yy-e">Yat Sahibinin E-postası</label><input id="yy-e" type="email" value={yt.sahipEposta} onChange={(e) => setYt({ ...yt, sahipEposta: e.target.value })} /></div>
            <Aciklama>Yetki belgesi olmadan talep açabilir ve dosyayı izleyebilirsiniz. Teklif onayı gibi işlemler yalnız yetki belgesinde yazılı kapsam, tutar ve süre içinde yapılabilir.</Aciklama>
          </>}
          <button className="btn" disabled={kod.length !== 6 || !ad.trim() || (yetkili && (!yt.rol || !yt.sahipAd.trim()))}>Hesabımı Oluştur</button>
        </form>
      )}
      <button type="button" className="btn2 kucuk gezinme" onClick={geri}>← Geri</button>
    </div>
  );
}

/** YG-887: kalem, tutar ve gerekçe; itiraz edilmeyen kısım ödenince teslim yapılır. */
function FaturaItiraz({ id }: { id: string }) {
  const [ac, setAc] = useState(false); const [f, setF] = useState({ kalem: '', tutar: '', gerekce: '' }); const [m, setM] = useState('');
  if (!ac) return <button className="btn2 kucuk ertele cerceve" onClick={() => setAc(true)}>İtiraz Et</button>;
  return <><label htmlFor={`fi-k-${id}`}>İtiraz Edilen Kalem</label><input id={`fi-k-${id}`} value={f.kalem} onChange={(e) => setF({ ...f, kalem: e.target.value })} /><label htmlFor={`fi-t-${id}`}>Tutar (EUR)</label><input id={`fi-t-${id}`} value={f.tutar} onChange={(e) => setF({ ...f, tutar: e.target.value })} /><label htmlFor={`fi-g-${id}`}>Gerekçe</label><input id={`fi-g-${id}`} value={f.gerekce} onChange={(e) => setF({ ...f, gerekce: e.target.value })} /><button className="btn2 kucuk ertele" onClick={() => void istek(`/fatura/${id}/itiraz`, { kalem: f.kalem, gerekce: f.gerekce, tutar: sayiOku(f.tutar) }).then(() => setM('İtirazınız alındı; yanıt bekleniyor.')).catch((e) => setM(hataIletisi(e)))}>İtirazı Gönder</button><SonucSatiri m={m} /></>;
}

/** YG-1070, ONY-14: sizi yat sahibi gösteren yetkililer; atama SMS kodlu ekranda onaylanır. */
function YetkiliAtama({ basliksiz = false }: { basliksiz?: boolean }) {
  const [l, setL] = useState<{ kullanici_ref: string; rol: string; ad_soyad: string; belge_durumu: string; ust_limit_eur: string | null; bitis_tarihi: string | null }[]>([]); const [ac, setAc] = useState(''); const [f, setF] = useState({ yatlar: '', limit: '', bitis: '', odeme: false, bilgi: false }); const [m, setM] = useState('');
  useEffect(() => { void istek<typeof l>('/portal/yetkililerim').then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return <>{!basliksiz && <Bolum b="Yetkililerim" />}<SonucSatiri m={m} />{l.map((y) => <div className="ozet" key={y.kullanici_ref}><div>{y.ad_soyad} · {y.rol} · {y.belge_durumu}{y.ust_limit_eur !== null ? ` · ${eurB(y.ust_limit_eur)}` : ''}{y.bitis_tarihi ? ` · Bitiş: ${y.bitis_tarihi.split('-').reverse().join('.')}` : ''}</div>{ac === y.kullanici_ref ? <><label htmlFor="ya-y">Kapsadığı Yatlar (Virgülle)</label><input id="ya-y" value={f.yatlar} onChange={(e) => setF({ ...f, yatlar: e.target.value })} /><label htmlFor="ya-l">Tek İşlem Üst Limiti (EUR){y.rol === 'Yatın Kaptanı' ? ' · Boşsa Sıfır' : ''}</label><input id="ya-l" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} /><label htmlFor="ya-b">Bitiş Tarihi</label><input id="ya-b" type="date" value={f.bitis} onChange={(e) => setF({ ...f, bitis: e.target.value })} /><label className="kutu"><input type="checkbox" checked={f.odeme} onChange={(e) => setF({ ...f, odeme: e.target.checked })} /><span>Ödeme Yetkisi (limit girilirse)</span></label><label className="kutu"><input type="checkbox" checked={f.bilgi} onChange={(e) => setF({ ...f, bilgi: e.target.checked })} /><span>Bilgi Paylaşım İzni</span></label><button className="btn2 kucuk evet" onClick={() => void istek(`/portal/yetkili/${y.kullanici_ref}/atama`, { yatlar: f.yatlar.split(',').map((s) => s.trim()).filter(Boolean), islemler: ['ONY-23', 'ONY-25', 'ONY-27'], limit: f.limit ? sayiOku(f.limit) : undefined, bitis: f.bitis, odeme: f.odeme, bilgi: f.bilgi }).then(() => { setAc(''); setM('Atama, onayınız için Sıradaki İşiniz listesine eklendi.'); }).catch((e) => setM(hataIletisi(e)))}>Atamayı Onaya Gönder</button></> : <button className="btn2 kucuk birincil" onClick={() => setAc(y.kullanici_ref)}>Yetki Ata</button>}</div>)}</>;
}

/** OND-12: dosya açılmadan önceki bildirimin ayrıntısı; fotoğraf ekleme (5 sınırı) ve Bildirimden Vazgeç. */
function TalepAyrintisi({ id, acik = false, kapat }: { id: string; acik?: boolean; kapat?: () => void }) {
  const [ac, setAc] = useState(acik); const [v, setV] = useState<{ ozet: string; konum: string; fotolar: string[]; fotoEklenebilir: number; vazgecildi: boolean } | null>(null);
  const [n, setN] = useState(''); const [m, setM] = useState(''); const [h, setH] = useState(''); const [yeniFoto, setYeniFoto] = useState<string[]>([]);
  const yk = () => void istek<NonNullable<typeof v>>(`/portal/talep/${id}`).then(setV).catch((e) => setH((e as Error).message));
  useEffect(() => { if (acik) yk(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ac) return <button type="button" className="btn2 kucuk" onClick={() => { setAc(true); yk(); }}>Ayrıntı</button>;
  if (!v) return h ? <div className="hata" role="alert">{h}</div> : null;
  // FOT-1: talebe ek fotoğraflar birden çok seçilebilir; her biri ayrı yüklenir, hata yanında yazar.
  const fotoYukle = async (f: File) => { setH(''); const q = new URLSearchParams({ ad: f.name, tur: 'Hasar Fotoğrafı', bagTuru: 'Talep', bagKimligi: id, kaynak: 'Sistem', dosya: f.name }); const r = await belgeGonder(q, f); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(r.status === 409 ? 'Bu fotoğraf zaten eklendi.' : (j.hata ?? 'Fotoğraf eklenemedi.')); return j.belge as string; };
  return <div className="ozet"><SonucSatiri m={m} /><SonucSatiri hata={h} />
    <div><b>Bildiriminiz:</b> {v.ozet}</div><div><b>Yer:</b> {v.konum}</div>
    <div><b>Fotoğraflar:</b> {v.fotolar.length ? v.fotolar.join(', ') : 'Yok'}</div>
    {v.fotoEklenebilir > 0 && !v.vazgecildi && <FotografListesi id={`ta-f-${id}`} etiket="Fotoğraflar" azami={5} mevcut={v.fotolar.length} kamera degerler={yeniFoto} degis={(l) => { setYeniFoto(l); setM('Fotoğraf eklendi.'); yk(); }} yukle={fotoYukle} />}
    {v.vazgecildi ? <div className="not">Vazgeçme bildiriminiz alındı; talebiniz LGM tarafından kapatılacaktır.</div> : <>
      <label htmlFor={`ta-v-${id}`}>Vazgeçme Nedeni</label><input id={`ta-v-${id}`} value={n} onChange={(e) => setN(e.target.value)} />
      <button className="btn2 kucuk hayir" disabled={n.trim().length < 3} onClick={() => void istek(`/portal/talep/${id}/vazgec`, { neden: n.trim() }).then(() => { setM('Vazgeçme bildiriminiz LGM\'ye iletildi.'); yk(); }).catch((e) => setH((e as Error).message))}>Bildirimden Vazgeç</button></>}
    <button type="button" className="btn2 kucuk" onClick={() => (kapat ? kapat() : setAc(false))}>{kapat ? 'Ana Sayfaya Dön' : 'Kapat'}</button></div>;
}

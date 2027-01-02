import { EksikSatiri } from './Eksik';
import { Aciklama, ay } from './Aciklama';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bos } from './Bos';
import { KontrolListeleri } from './KontrolListeleri';
import { Blok } from './SiradakiAdim';
import { belgeYukle } from './Kalite';
import { isEmriAdi } from './Yazim';

/**
 * F4 (CEO 26.12.2026, GNL-1): Teknik Kabul. Kontrol listesi ve nihai kabul ayrı adım değildir; teknik kabul adımına katılır.
 * Teknik Uzman bu ekranda kontrol listesini doldurur ve iş emrine Teknik Kabul Ver der; program iş emrini kapatır ve dosyayı Kontrol aşamasına geçirir.
 * Ardından dosyanın Teknik Müdürü (listeyi o doldurduysa Hukuk, Risk ve Uyum Direktörü) tek Onayla ile kontrol listesini, garantiyi (tanımsızsa önerilen 12 ay) ve
 * nihai kabulü kesinleştirir; dosya Teslim aşamasına kendiliğinden geçer. Ekran sadeliği hayati kuraldır: sıradaki adım tek cümle, eksik varsa düğme pasif.
 */
type IsEmri = { kimlik: string; is_emri_no: string; is_emri_turu: string; statu: string; teknik_kabul_sonucu: string | null; tehlikeli_atik: boolean; atik_belgesi: boolean };
type Liste = { kimlik: string; kayitNo: string; kod: string; statu: string; benim: boolean; maddeler: { madde: string; sonuc: string | null }[] };
type V = { asama: string; isEmirleri: IsEmri[]; kontrolListeleri: Liste[]; nihaiKabul: boolean; onayBekliyor: boolean; kabulVerir: boolean; onaylar: boolean; garanti: { tanimli: boolean | null; sureAy: number | null; kapsam: string | null; kendiliginden: boolean; onerilenAy: number }; /** K32 */ onerilenListe?: string; acikGereklilik?: { kimlik: string; km_no: string | null; gereklilik: string }[] };
type Madde = { madde: string; sonuc: string | null; kritik?: boolean; kanit_tanimi?: string | null; kanit_belge_ref?: string | null };
const GARANTI_KAYNAGI = ['İşçilik', 'Firma Tedariki', 'Üretici', 'Müşteri Tedariki'];

export function TeknikKabul({ id, yenile }: { id: string; yenile: () => unknown }) {
  const [v, setV] = useState<V | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [kaynak, setKaynak] = useState('İşçilik'); const [eksikler, setEksikler] = useState('');
  const [tumuEvet, setTumuEvet] = useState(true); const [fotolar, setFotolar] = useState<File[]>([]); // K32: tek adım teknik kabul
  // U2-031 (K37): önerilen kontrol listesi iç koduyla (KL-TEK-001) değil adıyla yazılır.
  const [klAd, setKlAd] = useState<Record<string, string>>({});
  useEffect(() => { void istek<{ kod: string; ad: string | null }[]>('/kontrol-listesi-kodlari').then((l) => setKlAd(Object.fromEntries(l.filter((x) => x.ad).map((x) => [x.kod, x.ad!])))).catch(() => setKlAd({})); }, []);
  const yukle = () => istek<V>(`/dosya/${id}/teknik-kabul`).then(setV).catch(() => setV(null));
  useEffect(() => { void yukle(); }, [id]);
  const yap = async (f: () => Promise<unknown>, tamam?: string) => { setHata(''); setNot(''); try { await f(); if (tamam) setNot(tamam); await yukle(); await yenile(); return true; } catch (x) { setHata((x as Error).message); return false; } };
  if (!v || !v.isEmirleri.length) return null; // BLM-Ö1 (CEO 02.01.2027, karar 122): veri yokken bu koşullu bölüm "Tüm Bölümleri Göster"de boş kutu olarak gösterilmez
  const bekleyen = v.isEmirleri.filter((e) => e.statu === 'Tamamlandı' && !['Kabul', 'Koşullu Kabul', 'Paket Kabulü'].includes(e.teknik_kabul_sonucu ?? ''));
  const taslak = v.kontrolListeleri.filter((x) => x.statu === 'Taslak');
  const yanitsiz = taslak.reduce((a, x) => a + x.maddeler.filter((m) => !m.sonuc).length, 0);
  const listeVar = v.kontrolListeleri.some((x) => x.statu !== 'İptal');
  const kanitGerekir = (v.acikGereklilik?.length ?? 0) > 0;
  const hayir = taslak.some((x) => x.maddeler.some((m) => m.sonuc === 'Hayır'));
  const siradaki = v.nihaiKabul ? `Teknik kabul tamamlandı; nihai kabul kayıtlı.${v.garanti.tanimli ? ` Garanti: ${v.garanti.sureAy} ay${v.garanti.kendiliginden ? ' (önerilen değerle kendiliğinden)' : ''}.` : ''}`
    // Y-08 (K38): yönlendirme tek adımı söyler; "Tüm maddeler Evet" işaretliyken önerilen liste Teknik Kabul Ver ile kendiliğinden açılır ve yanıtsız maddeler Evet olur.
    : bekleyen.length ? (v.kabulVerir ? (tumuEvet && (v.onerilenListe || listeVar) ? `${kanitGerekir && !fotolar.length ? 'Kanıt fotoğrafını seçip ' : ''}Teknik Kabul Ver deyiniz${!listeVar ? '; önerilen kontrol listesi açılır ve maddeler Evet işaretlenir' : yanitsiz ? `; yanıtsız ${yanitsiz} madde Evet işaretlenir` : ''}.`
      : !listeVar ? 'Önce kontrol listesini açıp maddeleri yanıtlayınız; sonra Teknik Kabul Ver deyiniz.' : yanitsiz ? `Kontrol listesinde ${yanitsiz} madde yanıt bekliyor; yanıtlayıp Teknik Kabul Ver deyiniz.` : 'Kontrol listesi doldu; Teknik Kabul Ver deyiniz.') : 'Firma işi bitirdi; Teknik Uzmanın teknik kabulü bekleniyor.')
    : v.onayBekliyor ? (v.onaylar ? 'Kontrol listesini inceleyip Onayla deyiniz; liste, garanti ve nihai kabul tek onayla kesinleşir, dosya Teslim aşamasına geçer.' : 'Teknik kabul verildi; Teknik Müdürün tek onayı bekleniyor.')
    // T3-147: iş emrinin durumuna göre sıradaki adım (Başlangıç Kontrolündeki işte teknik kabul henüz söz konusu değildir).
    : v.isEmirleri.some((e) => e.statu === 'Başlangıç Kontrolünde') ? 'İşe başlama kontrolü bekleniyor; iş başlayıp firma işi bitirince teknik kabul burada verilir.'
    : v.isEmirleri.some((e) => e.statu === 'Durduruldu') ? 'İş durduruldu; Teknik Müdür yeniden başlatınca iş sürer, firma işi bitirince teknik kabul burada verilir.'
    : v.isEmirleri.some((e) => e.statu === 'Aktif') ? 'İş sürüyor; firma İş Tamamlandı bildirince teknik kabul burada verilir.'
    : 'Firma işi bitirince teknik kabul burada verilir.';
  /**
   * K32 (CEO 01.01.2027, tıklama azaltma; U1-064, U1-065, U1-092): tek düğmeyle teknik kabul. Liste açık değilse önerilen kontrol listesi açılır; "Tüm maddeler Evet" işaretliyse
   * yanıtsız maddeler Evet olur (yalnız istisnalar listede tek tek değiştirilir); seçilen fotoğraflar tek alandan yüklenir, kanıt isteyen maddelere ve kanıt bekleyen kalite planı
   * gerekliliklerine bağlanır (bir fotoğraf birden çok satıra bağlanabilir); ardından Teknik Kabul Ver. Sunucu kuralları (kritik madde kanıtı, görev ayrılığı) aynen geçerlidir.
   */
  // K33: seçilen fotoğraflar ekran yenilendikten sonra temizlenir; önce temizlenince eski iş emri satırı bir an 'Teknik kabul verilemez: kanıt fotoğrafı' gösteriyordu.
  const tekAdim = async (e: IsEmri) => { if (await yap(async () => {
    const kanitlar: string[] = []; for (const f of fotolar) kanitlar.push(await belgeYukle(f, 'Dosya', id, { belgeTarihi: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) }));
    let liste = taslak[0]?.kimlik;
    if (!listeVar && v.onerilenListe) liste = (await istek<{ kimlik: string }>(`/dosya/${id}/kontrol-listesi`, { kod: v.onerilenListe })).kimlik;
    if (liste && tumuEvet) {
      const k = await istek<{ maddeler: Madde[] }>(`/kontrol-listesi/${liste}`);
      for (const m of k.maddeler.filter((x) => !x.sonuc)) await istek(`/kontrol-listesi/${liste}/madde`, { madde: m.madde, sonuc: 'Evet', kanit: (m.kanit_tanimi || m.kritik) && !m.kanit_belge_ref ? kanitlar[0] : undefined });
    }
    if (kanitlar.length) for (const [n, g] of (v.acikGereklilik ?? []).entries()) await istek(`/gereklilik/${g.kimlik}/kanit`, { belge: kanitlar[n % kanitlar.length], durum: 'Karşılandı' });
    await istek(`/is-emri/${e.kimlik}/teknik-kabul`, { sonuc: 'Kabul', garantiKaynagi: v.garanti.tanimli ? kaynak : undefined });
  }, 'Teknik kabul verildi; iş emri kapandı.')) setFotolar([]); };
  return <Blok baslik="Teknik Kabul">
    {hata && <div className="hata" role="alert">{hata}</div>}{not && <div className="not" role="status">{not}</div>}
    <div className="not" role="status"><b>Sıradaki Adım:</b> {siradaki}</div>
    {(v.kabulVerir && bekleyen.length > 0) || taslak.length > 0 || v.onaylar
      ? <KontrolListeleri dosya={id} oneri={listeVar ? null : v.onerilenListe ?? null} kayitlar={v.kontrolListeleri.map((x) => ({ kimlik: x.kimlik, kayit_no: x.kayitNo, kontrol_listesi: x.kod, statu: x.statu }))} yap={async (f, t) => { await yap(f, t); }} />
      : !listeVar && !v.nihaiKabul && <Bos m="Kontrol listesi henüz açılmadı." adim="Firma işi bitirince Teknik Uzman bu ekranda kontrol listesini açar ve doldurur." />}
    {v.kabulVerir && bekleyen.map((e) => <div key={e.kimlik} className="soru">
      <span>{isEmriAdi(e.is_emri_no) /* İŞE-1 */} · Firma işi bitirdi</span>
      {v.garanti.tanimli && <><label htmlFor={`tk-gk-${e.kimlik}`}>Garanti Kaynağı</label><select id={`tk-gk-${e.kimlik}`} value={kaynak} onChange={(x) => setKaynak(x.target.value)}>{GARANTI_KAYNAGI.map((k) => <option key={k}>{k}</option>)}</select></>}
      {!listeVar && v.onerilenListe && <Aciklama>{`Kontrol listesi: ${ay(klAd[v.onerilenListe] ?? 'Teknik Branş Kontrol Listesi')} (işin branşına göre önerildi). Başka liste gerekiyorsa yukarıdan seçip açabilirsiniz.`}</Aciklama>}
      <label className="kutu"><input type="checkbox" checked={tumuEvet} onChange={(x) => setTumuEvet(x.target.checked)} /><span>Tüm maddeler Evet (istisnaları listede tek tek değiştiriniz)</span></label>
      <label htmlFor={`tk-f-${e.kimlik}`}>Kanıt Fotoğrafları {kanitGerekir ? '' : <span className="istege-bagli">(İsteğe Bağlı)</span>}</label>
      <input id={`tk-f-${e.kimlik}`} type="file" accept="image/*,application/pdf" multiple onChange={(x) => setFotolar([...(x.target.files ?? [])])} />
      {kanitGerekir && <Aciklama>{`Kalite planında kanıt bekleyen ${v.acikGereklilik!.length} gereklilik var; seçtiğiniz fotoğraflar bunlara bağlanır (bir fotoğraf birden çok gerekliliğe bağlanabilir).`}</Aciklama>}
      <div className="dugmeler"><button className="btn2 evet" disabled={(!listeVar && !v.onerilenListe) || (!tumuEvet && yanitsiz > 0) || (kanitGerekir && !fotolar.length)} onClick={() => void tekAdim(e)}>Teknik Kabul Ver</button></div>
      <EksikSatiri eksik={[...(!listeVar && !v.onerilenListe ? ['kontrol listesi'] : []), ...(!tumuEvet && yanitsiz > 0 ? [`${yanitsiz} madde yanıtı`] : []), ...(kanitGerekir && !fotolar.length ? ['kanıt fotoğrafı'] : [])]} eylem="Teknik kabul verilemez" />
    </div>)}
    {v.onaylar && <div className="tam">
      {hayir && <><label htmlFor="tk-e">Eksikler (Hayır Yanıtlı Maddeler İçin)</label><input id="tk-e" value={eksikler} onChange={(x) => setEksikler(x.target.value)} /></>}
      {v.garanti.tanimli === null && <Aciklama>{`Garanti tanımlı değil; onayla önerilen ${ay(v.garanti.onerilenAy)} ay garanti kendiliğinden tanımlanır (Dosya Sorumlusu onaydan önce değiştirebilir).`}</Aciklama>}
      <div className="dugmeler"><button className="btn2 evet" disabled={yanitsiz > 0 || (hayir && !eksikler.trim())} onClick={() => void yap(() => istek(`/dosya/${id}/teknik-kabul-onayi`, { eksikler: eksikler.trim() || undefined }), 'Onaylandı: kontrol listesi, garanti ve nihai kabul kesinleşti; dosya Teslim aşamasında.')}>Onayla</button></div>
    </div>}
  </Blok>;
}

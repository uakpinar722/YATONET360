import { EksikSatiri } from './Eksik';
import { Aciklama, ay } from './Aciklama';
import { useEffect, useState } from 'react';
import { istek } from './api';
import { Bos } from './Bos';
import { KontrolListeleri } from './KontrolListeleri';
import { Blok } from './SiradakiAdim';

/**
 * F4 (CEO 26.12.2026, GNL-1): Teknik Kabul. Kontrol listesi ve nihai kabul ayrı adım değildir; teknik kabul adımına katılır.
 * Teknik Uzman bu ekranda kontrol listesini doldurur ve iş emrine Teknik Kabul Ver der; program iş emrini kapatır ve dosyayı Kontrol aşamasına geçirir.
 * Ardından dosyanın Teknik Müdürü (listeyi o doldurduysa Hukuk, Risk ve Uyum Direktörü) tek Onayla ile kontrol listesini, garantiyi (tanımsızsa önerilen 12 ay) ve
 * nihai kabulü kesinleştirir; dosya Teslim aşamasına kendiliğinden geçer. Ekran sadeliği hayati kuraldır: sıradaki adım tek cümle, eksik varsa düğme pasif.
 */
type IsEmri = { kimlik: string; is_emri_no: string; is_emri_turu: string; statu: string; teknik_kabul_sonucu: string | null; tehlikeli_atik: boolean; atik_belgesi: boolean };
type Liste = { kimlik: string; kayitNo: string; kod: string; statu: string; benim: boolean; maddeler: { madde: string; sonuc: string | null }[] };
type V = { asama: string; isEmirleri: IsEmri[]; kontrolListeleri: Liste[]; nihaiKabul: boolean; onayBekliyor: boolean; kabulVerir: boolean; onaylar: boolean; garanti: { tanimli: boolean | null; sureAy: number | null; kapsam: string | null; kendiliginden: boolean; onerilenAy: number } };
const GARANTI_KAYNAGI = ['İşçilik', 'Firma Tedariki', 'Üretici', 'Müşteri Tedariki'];

export function TeknikKabul({ id, yenile }: { id: string; yenile: () => unknown }) {
  const [v, setV] = useState<V | null>(null); const [hata, setHata] = useState(''); const [not, setNot] = useState('');
  const [kaynak, setKaynak] = useState('İşçilik'); const [eksikler, setEksikler] = useState('');
  const yukle = () => istek<V>(`/dosya/${id}/teknik-kabul`).then(setV).catch(() => setV(null));
  useEffect(() => { void yukle(); }, [id]);
  const yap = async (f: () => Promise<unknown>, tamam?: string) => { setHata(''); setNot(''); try { await f(); if (tamam) setNot(tamam); await yukle(); await yenile(); } catch (x) { setHata((x as Error).message); } };
  if (!v || !v.isEmirleri.length) return null;
  const bekleyen = v.isEmirleri.filter((e) => e.statu === 'Tamamlandı' && !['Kabul', 'Koşullu Kabul', 'Paket Kabulü'].includes(e.teknik_kabul_sonucu ?? ''));
  const taslak = v.kontrolListeleri.filter((x) => x.statu === 'Taslak');
  const yanitsiz = taslak.reduce((a, x) => a + x.maddeler.filter((m) => !m.sonuc).length, 0);
  const listeVar = v.kontrolListeleri.some((x) => x.statu !== 'İptal');
  const hayir = taslak.some((x) => x.maddeler.some((m) => m.sonuc === 'Hayır'));
  const siradaki = v.nihaiKabul ? `Teknik kabul tamamlandı; nihai kabul kayıtlı.${v.garanti.tanimli ? ` Garanti: ${v.garanti.sureAy} ay${v.garanti.kendiliginden ? ' (önerilen değerle kendiliğinden)' : ''}.` : ''}`
    : bekleyen.length ? (v.kabulVerir ? (!listeVar ? 'Önce kontrol listesini açıp maddeleri yanıtlayınız; sonra Teknik Kabul Ver deyiniz.' : yanitsiz ? `Kontrol listesinde ${yanitsiz} madde yanıt bekliyor; yanıtlayıp Teknik Kabul Ver deyiniz.` : 'Kontrol listesi doldu; Teknik Kabul Ver deyiniz.') : 'Firma işi bitirdi; Teknik Uzmanın teknik kabulü bekleniyor.')
    : v.onayBekliyor ? (v.onaylar ? 'Kontrol listesini inceleyip Onayla deyiniz; liste, garanti ve nihai kabul tek onayla kesinleşir, dosya Teslim aşamasına geçer.' : 'Teknik kabul verildi; Teknik Müdürün tek onayı bekleniyor.')
    // T3-147: iş emrinin durumuna göre sıradaki adım (Başlangıç Kontrolündeki işte teknik kabul henüz söz konusu değildir).
    : v.isEmirleri.some((e) => e.statu === 'Başlangıç Kontrolünde') ? 'İşe başlama kontrolü bekleniyor; iş başlayıp firma işi bitirince teknik kabul burada verilir.'
    : v.isEmirleri.some((e) => e.statu === 'Durduruldu') ? 'İş durduruldu; Teknik Müdür yeniden başlatınca iş sürer, firma işi bitirince teknik kabul burada verilir.'
    : v.isEmirleri.some((e) => e.statu === 'Aktif') ? 'İş sürüyor; firma İş Tamamlandı bildirince teknik kabul burada verilir.'
    : 'Firma işi bitirince teknik kabul burada verilir.';
  return <Blok baslik="Teknik Kabul">
    {hata && <div className="hata" role="alert">{hata}</div>}{not && <div className="not" role="status">{not}</div>}
    <div className="not" role="status"><b>Sıradaki Adım:</b> {siradaki}</div>
    {(v.kabulVerir && bekleyen.length > 0) || taslak.length > 0 || v.onaylar
      ? <KontrolListeleri dosya={id} kayitlar={v.kontrolListeleri.map((x) => ({ kimlik: x.kimlik, kayit_no: x.kayitNo, kontrol_listesi: x.kod, statu: x.statu }))} yap={(f, t) => yap(f, t)} />
      : !listeVar && !v.nihaiKabul && <Bos m="Kontrol listesi henüz açılmadı." adim="Firma işi bitirince Teknik Uzman bu ekranda kontrol listesini açar ve doldurur." />}
    {v.kabulVerir && bekleyen.map((e) => <div key={e.kimlik} className="soru">
      <span>{e.is_emri_no} · Firma işi bitirdi</span>
      {v.garanti.tanimli && <><label htmlFor={`tk-gk-${e.kimlik}`}>Garanti Kaynağı</label><select id={`tk-gk-${e.kimlik}`} value={kaynak} onChange={(x) => setKaynak(x.target.value)}>{GARANTI_KAYNAGI.map((k) => <option key={k}>{k}</option>)}</select></>}
      <div className="dugmeler"><button className="btn2 evet" disabled={!listeVar || yanitsiz > 0} onClick={() => void yap(() => istek(`/is-emri/${e.kimlik}/teknik-kabul`, { sonuc: 'Kabul', garantiKaynagi: v.garanti.tanimli ? kaynak : undefined }), 'Teknik kabul verildi; iş emri kapandı.')}>Teknik Kabul Ver</button></div>
      <EksikSatiri eksik={!listeVar ? ['kontrol listesi'] : yanitsiz > 0 ? [`${yanitsiz} madde yanıtı`] : []} eylem="Teknik kabul verilemez" />
    </div>)}
    {v.onaylar && <div className="tam">
      {hayir && <><label htmlFor="tk-e">Eksikler (Hayır Yanıtlı Maddeler İçin)</label><input id="tk-e" value={eksikler} onChange={(x) => setEksikler(x.target.value)} /></>}
      {v.garanti.tanimli === null && <Aciklama>{`Garanti tanımlı değil; onayla önerilen ${ay(v.garanti.onerilenAy)} ay garanti kendiliğinden tanımlanır (Dosya Sorumlusu onaydan önce değiştirebilir).`}</Aciklama>}
      <div className="dugmeler"><button className="btn2 evet" disabled={yanitsiz > 0 || (hayir && !eksikler.trim())} onClick={() => void yap(() => istek(`/dosya/${id}/teknik-kabul-onayi`, { eksikler: eksikler.trim() || undefined }), 'Onaylandı: kontrol listesi, garanti ve nihai kabul kesinleşti; dosya Teslim aşamasında.')}>Onayla</button></div>
    </div>}
  </Blok>;
}

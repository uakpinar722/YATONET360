import { DurumSatiri } from './DurumSatiri';
import { EksikSatiri } from './Eksik';
import { IndirmeIzgara } from './Indirme';
import { OnayBekleyen, onaydaMi } from './BekleyenMakam';
import { Aciklama } from './Aciklama';
import { Blok } from './SiradakiAdim';
import { AD } from './AlanDeger';
import { YzOneriler } from './YzOneriler';
import { PdfBag } from './PdfBag';
import { IsEmriSec } from './IsEmriBag';
import { OnayaGonder } from './Dugme';
import { useEffect, useState, type ReactNode } from 'react';
import { belgeGonder, istek } from './api';
import { useTaslakDurum } from './taslak';
import type { KuyrukKalemi } from './KatalogKuyrugu';
import { miktar, sayiOku } from './bicim';
import { Bolum, SoruIpucu } from './BolumAciklama';
import { STablo, durumRenk } from './SiraliTablo';
import { dugmeRenk } from './dugmeRenk';
import { OrtakKararYolu, type OrtakDurum } from './OrtakKarar';

export async function belgeYukle(f: File, bagTuru: string, bagKimligi: string, ek: { tur?: string; belgeTarihi?: string; mevcut?: () => void } = {}): Promise<string> {
  const q = new URLSearchParams({ ad: f.name, tur: ek.tur ?? (bagTuru === 'İş Emri' ? 'İş Emri Kanıtı' : 'Dosya Belgesi'), bagTuru, bagKimligi, kaynak: 'Elden', dosya: f.name, ...(ek.belgeTarihi ? { belgeTarihi: ek.belgeTarihi } : {}) });
  const r = await belgeGonder(q, f);
  const j = await r.json().catch(() => ({}));
  if (!r.ok && r.status === 409 && j.mevcut && j.belge) { ek.mevcut?.(); return j.belge; } // TST-08; U1-066: kullanıcıya bildirilir: aynı belge yeniden seçilince var olan sürüm seçilir
  if (!r.ok) throw new Error(j.hata ?? 'Yükleme tamamlanamadı.');
  return j.belge;
}

/** Kanıt seçimi: kullanıcı dosya seçer, sistem kimliği tutar; kullanıcıya kimlik gösterilmez. */
/** YG-136: kontrol noktası adları tek biçimde: Bekletme (H), Tanıklık (W), Belge İnceleme (R). */
const NOKTA_KODU: Record<string, string> = { Bekletme: 'H', Tanıklık: 'W', 'Belge İnceleme': 'R' };
export const noktaAdi = (t: string) => NOKTA_KODU[t] ? `${t} (${NOKTA_KODU[t]})` : t;

/** KRT-1A (CEO 15.12.2026): malzeme kritik sınıfları; ekranda ad yazılır, kayıtta kod (K1–K4) tutulur. */
export const KRITIK_SINIF: [string, string, string][] = [['K1', 'Genel Sarf', 'risk yok'], ['K2', 'Standart Teknik Malzeme', 'genel teknik malzeme'], ['K3', 'Kalite Kritik', 'performans veya garantiyi etkiler; sertifika ve giriş kontrolü'], ['K4', 'Emniyet Kritik', 'can, yapı, su geçirmezlik, yangın, elektrik; sertifika, giriş kontrolü ve lot izlenebilirliği']];
export const kritikSinifAdi = (k: string | null | undefined) => KRITIK_SINIF.find((x) => x[0] === k)?.[1] ?? k ?? '—';

export function BelgeSec({ ad, etiket, bagTuru, bagKimligi, deger, sec, kabul = '.pdf,.jpg,.jpeg,.png', tur, belgeTarihi }: { ad: string; /** TST-40: görünen etiket (ad yalnız alan kimliği için) */ etiket?: string; bagTuru: string; bagKimligi: string; deger: string; sec: (x: string) => void; kabul?: string; tur?: string; belgeTarihi?: string }) {
  const [h, setH] = useState(''); const [mevcut, setMevcut] = useState(false);
  const kimlik = `b-${ad.replace(/\s/g, '')}-${bagKimligi.slice(0, 6)}`;
  return (
    <>
      <label htmlFor={kimlik}>{etiket ?? ad}</label>
      <input id={kimlik} type="file" accept={kabul} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setH(''); setMevcut(false); void belgeYukle(f, bagTuru, bagKimligi, { tur, belgeTarihi, mevcut: () => setMevcut(true) }).then(sec).catch((x) => setH((x as Error).message)); } }} />
      {deger && <div className="not">{mevcut ? 'Bu dosya zaten yüklüydü; yüklü olanı kullandık.' : 'Dosya yüklendi.'}</div>}
      {h && <div className="hata" role="alert">{h}</div>}
    </>
  );
}

// EKS-3: Blok ortak bileşendir (SiradakiAdim.tsx); dosya ayrıntısında kapalı açılır kutu olur, başka yerde eskisi gibi başlık ve kutudur.
const SINIF = ['Kritik', 'Majör', 'Minör', 'Gözlem'];
const KAYNAK = ['Saha gözlemi', 'Ölçüm', 'Ara kontrol', 'Test', 'Doküman incelemesi', 'Malzeme kabulü', 'Taraf bildirimi'];
const TASARRUF = ['Olduğu Gibi Kabul', 'Düzeltme', 'Yeniden İşleme', 'Ayırma/Karantina', 'İade/Değişim', 'Ret/Hurda'];
const GRUP = ['Gövde ve Yapısal', 'Makine ve Tahrik', 'Elektrik/Elektronik', 'Tesisat ve Yardımcı', 'Seyir ve Haberleşme', 'İç Mekân ve Donanım', 'Arayüz / Bütünleşik'];
const SONUC = ['Başarılı', 'Koşullu', 'Başarısız', 'Geçersiz', 'Engellendi'];
/** YG-286: kalite.ts TEST_EK_ALANLARI ile aynı. */
const TEST_EK: Record<string, [string, string][]> = { 'Gövde ve Yapısal': [['personelYetkinligi', 'NDT Personel Yetkinliği']], 'Tesisat ve Yardımcı': [['testSemasi', 'Test Sınırı ve Şeması'], ['devreStatusu', 'Kapanış ve Devre Statüsü']], 'Elektrik/Elektronik': [['devreStatusu', 'Kapanış ve Devre Statüsü']], 'Seyir ve Haberleşme': [['devreStatusu', 'Kapanış ve Devre Statüsü']], 'Makine ve Tahrik': [['denemeProfili', 'Deneme Profili'], ['isletimKisiti', 'İşletim Kısıtı']] };
const KM = 'Hukuk, Risk ve Uyum Direktörü'; const KK = 'Kalite Uzmanı'; // EKS-8: sunucudaki KM ile aynı (R01: eski Kalite Müdürünün kararları Direktörde)
const SERBEST: Record<string, string[]> = { A: ['Teknik Müdür', KM], B: ['Teknik Uzman', KK], C: [KK], D: ['Teknik Uzman'] }; // sunucudaki SERBEST_ROLLERI ile aynı

interface KaliteV {
  planlar: { kimlik: string; surum: number; kabul_sinifi: string; ozet: string; durum: string; risk_seviyesi?: string | null; teknik_kaynak?: string | null; sorumluluklar?: string | null; kaynaklar?: string | null; kontrol_duzeni?: string | null; kayit_teslim?: string | null; degisiklik_gerekcesi?: string | null }[];
  gereklilikler: { kimlik: string; km_no?: string | null; gereklilik: string; dogrulama: string; durum: string }[];
  uygunsuzluklar: { kimlik: string; uygunsuzluk_no: string; sinif: string; emniyet_isareti: boolean; gercek_durum: string; tasarruf_karari: string | null; statu: string; firma_yaniti: string | null; ortakKarar?: OrtakDurum | null }[];
  kesifPaketi?: boolean;
  kontrolNoktalari: { kimlik: string; kontrol_noktasi_no: string; nokta_turu: string; kontrol_ozelligi: string; sonuc: string | null; serbest_birakma_zamani: string | null; onaya_gonderme_zamani: string | null; iade_gerekcesi: string | null; sinif: string | null; ortakKarar?: OrtakDurum | null }[];
  testler: { kimlik: string; test_no: string; test_grubu: string; kabul_olcutu: string; sonuc: string | null; durum: string; sonuc_girer?: boolean; kontrol_eder?: boolean; karar_verir?: boolean; yenilenir?: boolean; amac_kapsam?: string; yontem?: string; durdurma_kosulu?: string }[]; testPlanlar?: boolean; direktorYerine?: boolean;
  acikIsler: { kimlik: string; tanim: string; hedef_tarih: string; kapanis_zamani: string | null }[]; nihaiKabulEngeli?: string | null;
}

/** F2a (CEO 25.12.2026): keşif paketli dosyada kalite planı formu kapalı açılır kutudadır (yalnız revizyon için). */
const PlanFormu = ({ kapali, children }: { kapali: boolean; children: ReactNode }) => (kapali ? <details><summary>Kalite Planı Revizyonu</summary>{children}</details> : <>{children}</>);

/** YG-288, YG-283, YG-286, YG-383, YG-401: dosya içinde kalite planı, uygunsuzluk, kontrol noktası, test ve nihai kabul. */
export function KaliteBolumu({ id, roller }: { id: string; roller: string[] }) {
  const [v, setV] = useState<KaliteV | null>(null); const [hata, setHata] = useState(''); const [not_, setNot] = useState('');
  const yukle = () => istek<KaliteV>(`/dosya/${id}/kalite`).then(setV);
  useEffect(() => { void yukle().catch((e) => setHata((e as Error).message)); }, [id]);
  const yap = async (f: () => Promise<unknown>, tamam?: string) => { setHata(''); setNot(''); try { await f(); if (tamam) setNot(tamam); await yukle(); } catch (x) { setHata((x as Error).message); } };
  const [p, setP] = useState({ sinif: 'C', ozet: '', gereklilik: '', dogrulama: '', risk: '', teknikKaynak: '', kaynaklar: '', kontrolDuzeni: '', kayitTeslim: '', gerekce: '' });
  const [n, setN] = useState({ kaynak: KAYNAK[0]!, yer: '', olcut: '', durum: '', sinif: 'Minör', emniyet: false, belge: '' });
  const [ks, setKs] = useState<Record<string, { karar: string; kanit: string }>>({});
  const [kn, setKn] = useState({ problem: '', dogrudan: '', katki: '', bariyer: '', kokNeden: '', tekrar: '' });
  const T0 = { grup: GRUP[0]!, amac: '', yontem: '', olcut: '', durdurma: '', onceki: '' };
  const [t, setT] = useState(T0); const [tIe, setTIe] = useState('');
  const [ts, setTs] = useTaslakDurum<Record<string, { sonuc: string; gerekce: string; ham: string; dis: string; ek?: Record<string, string> }>>(`testler:${id}`, 'ts', {}); // TST-E: girilen test sonuçları geri dönüşte korunur
  const [ak, setAk] = useState<Record<string, string>>({}); // DNT-145
  const [gk, setGk] = useState<Record<string, string>>({});
  const [kat, setKat] = useState<Record<string, string>>({}); // DNT-162
  const [ie, setIe] = useState<{ kimlik: string; is_emri_no: string; statu: string; teknik_kabul?: string | null }[]>([]); const [kpk, setKpk] = useState<Record<string, string>>({});
  const [kp, setKp] = useState({ isEmri: '', tur: 'Bekletme', ozellik: '', olcut: '', zaman: '', eksperKlas: false, davetliler: '' }); const [kk, setKk] = useState({ isEmri: '', bitis: '', tanim: '', etki: '', hedef: '', bedel: '', sorumlu: '', mali: '', garanti: '', guvenlik: '', musteri: '' });
  useEffect(() => { void istek<{ isEmirleri: typeof ie }>(`/dosya/${id}/teklifler`).then((r) => setIe(r.isEmirleri)).catch(() => {}); }, [id, v]);
  if (!v) return null;
  const kalite = roller.includes(KM) || roller.includes(KK);
  // YK-1: kontrol noktası sonucunu sınıfın serbest bırakma rolü girer (Kalite Uzmanı yokken Kalite Uzmanı vekâleten; son denetim sunucuda).
  const serbestBirakir = (s?: string | null) => { const g = SERBEST[s ?? 'D'] ?? []; return g.some((r) => roller.includes(r)) || (g.includes(KK) && roller.includes('Hukuk, Risk ve Uyum Direktörü')); };
  const teknik = roller.some((r) => ['Teknik Uzman', 'Teknik Müdür', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü'].includes(r));
  return (
    <>
      {hata && <div className="hata" role="alert">{hata}</div>}{not_ && <div className="not" role="status">{not_}</div>}
      <Blok baslik="Kalite Planı">
        {v.planlar.length === 0 && <div className="not">Onaylı kalite planı olmadan onarım işi başlatılamaz.</div>}
        {v.planlar.map((x) => <details key={x.kimlik}><summary>Rev.{x.surum} · {x.kabul_sinifi} Sınıfı · Risk {x.risk_seviyesi ?? '---'} · {x.durum}</summary>
          {([['Kapsam', x.ozet], ['Risk Seviyesi', x.risk_seviyesi], ['Teknik Kaynak', x.teknik_kaynak], ['Sorumluluklar', x.sorumluluklar], ['Kaynaklar', x.kaynaklar], ['Kontrol Düzeni', x.kontrol_duzeni], ['Kayıt ve Teslim', x.kayit_teslim], ['Revizyon Gerekçesi', x.degisiklik_gerekcesi]] as [string, string | null][]).map(([a, d]) => <div key={a}><b>{a}:</b> {d || '---'}</div>)}</details>)}
        {v.gereklilikler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Km No</th><th>Gereklilik</th><th>Doğrulama</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
        <tbody>{v.gereklilikler.map((g) => <tr key={g.kimlik}><td data-ad="Km No" className="sut-dar">{g.km_no || '—'}</td><td data-ad="Gereklilik"><b>{g.gereklilik}</b></td><td data-ad="Doğrulama">{g.dogrulama}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(g.durum)}`}>{g.durum}</em>{onaydaMi(g.durum) && <OnayBekleyen kimlik={g.kimlik} />}</td><td data-ad="İşlem">{g.durum !== 'Karşılandı' && teknik && <>
          <BelgeSec ad="Gereklilik Kanıtı" bagTuru="Dosya" bagKimligi={id} deger={gk[g.kimlik] ?? ''} sec={(k) => setGk({ ...gk, [g.kimlik]: k })} />
          <button className="btn2 kucuk evet" disabled={!gk[g.kimlik]} onClick={() => void yap(() => istek(`/gereklilik/${g.kimlik}/kanit`, { belge: gk[g.kimlik], durum: 'Karşılandı' }))}>Karşılandı</button></>}</td></tr>)}</tbody></STablo></div>}
        {/* F2a (CEO 25.12.2026): keşif paketli dosyada plan, Teknik Müdürün onayıyla kendiliğinden oluşur (SDL-K11); bu form yalnız revizyon içindir. */}
        {teknik && v.kesifPaketi && <Aciklama>Bu dosyada kalite planı, keşif paketinin Teknik Müdür onayıyla kabul sınıfı ve kalem ölçütlerinden kendiliğinden oluşur. Değişiklik gerekirse Kalite Planı Revizyonu bölümünü kullanınız.</Aciklama>}
        {teknik && <PlanFormu kapali={Boolean(v.kesifPaketi)}>
          <label htmlFor="p-s">Kabul Sınıfı</label><select id="p-s" value={p.sinif} onChange={(e) => setP({ ...p, sinif: e.target.value })}>{['A', 'B', 'C', 'D'].map((x) => <option key={x}>{x}</option>)}</select>
          <label htmlFor="p-o">Plan Özeti</label><input id="p-o" value={p.ozet} onChange={(e) => setP({ ...p, ozet: e.target.value })} />
          <div className="yan"><label htmlFor="p-r">Risk Seviyesi</label><select id="p-r" value={p.risk} onChange={(e) => setP({ ...p, risk: e.target.value })}><option value="">Seçiniz</option>{['Düşük', 'Orta', 'Yüksek', 'Kritik'].map((x) => <option key={x}>{x}</option>)}</select>
          <label htmlFor="p-t">Teknik Kaynak</label><input id="p-t" placeholder="Standart, üretici kılavuzu, klas kuralı" value={p.teknikKaynak} onChange={(e) => setP({ ...p, teknikKaynak: e.target.value })} />
          <label htmlFor="p-k">Kaynaklar</label><input id="p-k" placeholder="Ekip, ekipman, malzeme" value={p.kaynaklar} onChange={(e) => setP({ ...p, kaynaklar: e.target.value })} /></div>
          <div className="yan"><label htmlFor="p-kd">Kontrol Düzeni</label><input id="p-kd" placeholder="Bekleme ve tanık noktaları" value={p.kontrolDuzeni} onChange={(e) => setP({ ...p, kontrolDuzeni: e.target.value })} />
          <label htmlFor="p-kt">Kayıt ve Teslim</label><input id="p-kt" value={p.kayitTeslim} onChange={(e) => setP({ ...p, kayitTeslim: e.target.value })} /></div>
          {v.planlar.length > 0 && <><label htmlFor="p-rg">Revizyon Gerekçesi</label><input id="p-rg" value={p.gerekce} onChange={(e) => setP({ ...p, gerekce: e.target.value })} /></>}
          <div className="yan"><label htmlFor="p-g">Gereklilik</label><input id="p-g" value={p.gereklilik} onChange={(e) => setP({ ...p, gereklilik: e.target.value })} />
          <label htmlFor="p-d">Doğrulama Yöntemi</label><input id="p-d" value={p.dogrulama} onChange={(e) => setP({ ...p, dogrulama: e.target.value })} /></div>
          <OnayaGonder rol="Teknik Müdür" className="btn2" onClick={() => void yap(() => istek(`/dosya/${id}/kalite-plani`, { sinif: p.sinif, ozet: p.ozet, risk: p.risk, teknikKaynak: p.teknikKaynak, kaynaklar: p.kaynaklar, kontrolDuzeni: p.kontrolDuzeni, kayitTeslim: p.kayitTeslim, gerekce: p.gerekce || undefined, gereklilikler: [{ gereklilik: p.gereklilik, dogrulama: p.dogrulama }] }), 'Kalite planı onaya gönderildi.')}>Kalite Planını Onaya Gönder</OnayaGonder>
        </PlanFormu>}
      </Blok>
      <Blok baslik="Uygunsuzluklar">
        {v.uygunsuzluklar.length === 0 && <div className="not">Uygunsuzluk bulunmamaktadır.<div className="ilk-adim">İlk adım: Kontrolde uygunsuzluk bulunduğunda Uygunsuzluk Aç ile kaydediniz.</div></div>}
        {v.uygunsuzluklar.map((u) => { const a = ks[u.kimlik] ?? { karar: 'Düzeltme', kanit: '' }; const bt = Boolean((ks[u.kimlik] as { bt?: boolean } | undefined)?.bt); return (
          <div className="soru" key={u.kimlik}>
            <PdfBag kod="FR-KLT-008" id={u.kimlik} /><span>{u.uygunsuzluk_no} · {u.sinif}{u.emniyet_isareti ? ' · Emniyet' : ''} · {u.statu}{u.tasarruf_karari ? ` · ${u.tasarruf_karari}` : ''}{(u as { tasarruf_vekaleten?: boolean }).tasarruf_vekaleten ? ' · Vekâleten' : ''}</span>
            <div>{u.gercek_durum}</div>{u.firma_yaniti && <AD et="Firma Yanıtı">{u.firma_yaniti}</AD>}
            {u.ortakKarar && u.statu !== 'Kapalı' && <>{/* EKS-8 (KLT-1): Kritik ve Emniyet işaretlide karar Teknik Müdür ile Hukuk, Risk ve Uyum Direktörünün ortak kararıdır */}
              <OrtakKararYolu d={u.ortakKarar} />
              {u.ortakKarar.tur === 0 && <div className="ilk-adim">İlk adım: Hukuk, Risk ve Uyum Direktörü teknik tasarrufu seçip Kararı Teknik Müdüre Gönder der; Teknik Müdür onaylayınca karar kayda işlenir.</div>}
              {roller.includes('Teknik Müdür') && u.ortakKarar.sira.includes('Teknik Müdür') && <OrtakKararTm id={u.kimlik} yap={yap} />}
              {v.direktorYerine && !kalite && u.ortakKarar.sira.includes(KM) && <>{/* KAT4-T1 (CEO 21.12.2026), KLT-2 (a): Direktör yokken Direktör makamının kararını Genel Müdür Yardımcısı verir */}
                <Aciklama>Hukuk, Risk ve Uyum Direktörü görevde olmadığından Direktör makamının kararı size düşmüştür; kararınız Vekâleten işaretlenir.</Aciklama>
                <label htmlFor={`tg-${u.kimlik}`}>Teknik Tasarruf</label><select id={`tg-${u.kimlik}`} value={a.karar} onChange={(e) => setKs({ ...ks, [u.kimlik]: { ...a, karar: e.target.value } })}>{TASARRUF.filter((x) => u.sinif !== 'Kritik' || x !== 'Olduğu Gibi Kabul').map((x) => <option key={x}>{x}</option>)}</select>
                <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/uygunsuzluk/${u.kimlik}/tasarruf`, { karar: a.karar }), 'Karar Teknik Müdürün onayına gönderildi.')}>Kararı Teknik Müdüre Gönder</button>
              </>}
            </>}
            {kalite && u.statu !== 'Kapalı' && <>
              {(!u.ortakKarar || roller.includes(KM)) && <>{/* EKS-8: Kritik ve Emniyet işaretlide teknik tasarrufu Hukuk, Risk ve Uyum Direktörü önerir (sunucu kuralı değişmedi) */}
              <label htmlFor={`t-${u.kimlik}`}>Teknik Tasarruf</label><select id={`t-${u.kimlik}`} value={a.karar} onChange={(e) => setKs({ ...ks, [u.kimlik]: { ...a, karar: e.target.value } })}>{TASARRUF.filter((x) => u.sinif !== 'Kritik' || x !== 'Olduğu Gibi Kabul').map((x) => <option key={x}>{x}</option>)}</select>
              <label className="kutu"><input type="checkbox" checked={bt} onChange={(e) => setKs({ ...ks, [u.kimlik]: { ...a, bt: e.target.checked } as typeof a })} /><span>Bağımsızlık teyidi: bu işte hazırlayan veya uygulayan değilim (kontrol Kalite Uzmanı yokken size düştüyse, Vekâleten)</span></label>{/* YG-1688 */}
              <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/uygunsuzluk/${u.kimlik}/tasarruf`, { karar: a.karar, bagimsizlikTeyidi: bt || undefined }), u.ortakKarar ? 'Karar Teknik Müdürün onayına gönderildi.' : undefined)}>{u.ortakKarar ? 'Kararı Teknik Müdüre Gönder' : 'Kararı Kaydet'}</button></>}
              {(u.sinif === 'Kritik' || u.sinif === 'Majör') && <>
                {(['problem', 'dogrudan', 'katki', 'bariyer', 'kokNeden', 'tekrar'] as const).map((k) => <input key={k} aria-label={{ problem: 'Problem Tanımı', dogrudan: 'Doğrudan Neden', katki: 'Katkı Faktörleri', bariyer: 'Bariyer Analizi', kokNeden: 'Kök Neden', tekrar: 'Tekrar Olasılığı' }[k]} placeholder={{ problem: 'Problem Tanımı', dogrudan: 'Doğrudan Neden', katki: 'Katkı Faktörleri', bariyer: 'Bariyer Analizi', kokNeden: 'Kök Neden', tekrar: 'Tekrar Olasılığı' }[k]} value={kn[k]} onChange={(e) => setKn({ ...kn, [k]: e.target.value })} />)}
                <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/uygunsuzluk/${u.kimlik}/kok-neden`, kn), 'Kök neden kaydedildi.')}>Kök Nedeni Kaydet</button>
              </>}
              <BelgeSec ad="Kapanış Kanıtı" bagTuru="Dosya" bagKimligi={id} deger={a.kanit} sec={(k) => setKs({ ...ks, [u.kimlik]: { ...a, kanit: k } })} />
              <button className="btn2 kucuk evet" disabled={!a.kanit} onClick={() => void yap(() => istek(`/uygunsuzluk/${u.kimlik}/kapat`, { sonuc: 'Uygun', kanit: a.kanit, bagimsizlikTeyidi: bt || undefined }))}>Doğrula ve Kapat</button>
            </>}
          </div>
        ); })}
        <div className="yan"><label htmlFor="n-k">Tespit Kaynağı</label><select id="n-k" value={n.kaynak} onChange={(e) => setN({ ...n, kaynak: e.target.value })}>{KAYNAK.map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="n-y">Yer ve Nitelik</label><input id="n-y" value={n.yer} onChange={(e) => setN({ ...n, yer: e.target.value })} />
        <label htmlFor="n-o">Dayanak Ölçüt</label><input id="n-o" value={n.olcut} onChange={(e) => setN({ ...n, olcut: e.target.value })} /></div>
        <div className="yan"><label htmlFor="n-d">Gerçek Durum</label><input id="n-d" value={n.durum} onChange={(e) => setN({ ...n, durum: e.target.value })} />
        <label htmlFor="n-s">Sınıf</label><select id="n-s" value={n.sinif} onChange={(e) => setN({ ...n, sinif: e.target.value })}>{SINIF.map((x) => <option key={x}>{x}</option>)}</select></div>
        <label className="kutu"><input type="checkbox" checked={n.emniyet} onChange={(e) => setN({ ...n, emniyet: e.target.checked })} /><span>Emniyeti Etkiliyor</span></label>
        <BelgeSec ad="Uygunsuzluk Kanıtı" bagTuru="Dosya" bagKimligi={id} deger={n.belge} sec={(k) => setN({ ...n, belge: k })} />
        <button className="btn2 ertele" disabled={!n.belge} onClick={() => void yap(() => istek(`/dosya/${id}/uygunsuzluk`, n), 'Uygunsuzluk açıldı.')}>Uygunsuzluk Aç</button>
      </Blok>
      <Blok baslik="Kontrol Noktaları">
        {v.kontrolNoktalari.length === 0 && <div className="not">Kontrol noktası bulunmamaktadır.<div className="ilk-adim">İlk adım: Kalite planı onaylandığında kontrol noktaları burada görünür.</div></div>}
        {v.kontrolNoktalari.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kontrol Noktası</th><th>Nokta Türü</th><th>Kontrol Özelliği</th><th className="sut-dar">Durum</th><th>İşlem</th></tr></thead>
        <tbody>{v.kontrolNoktalari.map((k) => { const a = kpk[k.kimlik] ?? ''; const d = k.serbest_birakma_zamani ? 'Serbest Bırakıldı' : k.onaya_gonderme_zamani ? (k.ortakKarar?.sonuc === 'Üst Makamda' ? 'Genel Müdür Yardımcısında' : 'Onayda') : k.sonuc ?? 'Bekliyor'; return <tr key={k.kimlik}><td data-ad="Kontrol Noktası"><b>{k.kontrol_noktasi_no}</b> <PdfBag kod="FR-KLT-001" id={k.kimlik} /></td><td data-ad="Nokta Türü">{noktaAdi(k.nokta_turu)}</td><td data-ad="Kontrol Özelliği">{k.kontrol_ozelligi}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${k.onaya_gonderme_zamani && !k.serbest_birakma_zamani ? 'sari' : durumRenk(d)}`}>{d}</em></td><td data-ad="İşlem">{k.ortakKarar && <OrtakKararYolu d={k.ortakKarar} />}{/* EKS-8 (KLT-1) */}{k.iade_gerekcesi && !k.onaya_gonderme_zamani && !k.serbest_birakma_zamani && <span className="not">İade gerekçesi: {k.iade_gerekcesi}</span>}{!k.serbest_birakma_zamani && !k.onaya_gonderme_zamani && (serbestBirakir(k.sinif) || (k.sinif === 'A' && (roller.includes(KK) || roller.includes('Kalite Uzmanı')))) && <>{/* DNT-162: A sınıfında Kalite Uzmanı onaya gönderir veya olumsuz sonucu kaydeder */}
          {['Bekletme', 'Tanıklık'].includes(k.nokta_turu) && <><label htmlFor={`kat-${k.kimlik}`}>Davetli Katılımı</label><select id={`kat-${k.kimlik}`} value={kat[k.kimlik] ?? ''} onChange={(e) => setKat({ ...kat, [k.kimlik]: e.target.value })}><option value="">Seçiniz</option>{['Katıldı', 'Feragat', 'Ertelendi', 'Katılmadı – kanıtla ilerlendi'].map((x) => <option key={x}>{x}</option>)}</select></>}{/* DNT-162 (YG-553): katılmadıysa planlanan zamandan 2 saat sonra kanıtla ilerlenir */}
          <BelgeSec ad="Kontrol Kanıtı" bagTuru="Dosya" bagKimligi={id} deger={a} sec={(x) => setKpk({ ...kpk, [k.kimlik]: x })} />
          <div className="dugmeler">{/* YG-1686: A sınıfında olumlu sonuç Kalite Uzmanınca Teknik Müdür ve Hukuk, Risk ve Uyum Direktörüne onaya gönderilir (KLT-1) */}{k.sinif === 'A' && roller.includes(KK) && <OnayaGonder rol="Teknik Müdür ve Hukuk, Risk ve Uyum Direktörü" className="btn2 kucuk" disabled={!a} onClick={() => void yap(() => istek(`/kontrol-noktasi/${k.kimlik}/onaya-gonder`, { sonuc: 'Uygun', kanit: a, katilim: kat[k.kimlik] || undefined }), 'Serbest bırakma onaya gönderildi.')} />}{(k.sinif === 'A' ? ['Düzeltme gerekli', 'Reddedildi'] : ['Uygun', 'Düzeltme gerekli', 'Reddedildi']).map((s) => <button key={s} className={`btn2 kucuk ${dugmeRenk(String(s))}`} disabled={!a} onClick={() => void yap(() => istek(`/kontrol-noktasi/${k.kimlik}/sonuc`, { sonuc: s, kanit: a, katilim: kat[k.kimlik] || undefined }))}>{s}</button>)}</div></>}</td></tr>; })}</tbody></STablo></div>}
        {teknik && ie.length > 0 && <>
          <div className="yan"><label htmlFor="kp-e">İş Emri</label><select required id="kp-e" value={kp.isEmri} onChange={(e) => setKp({ ...kp, isEmri: e.target.value })}><option value="">Seçiniz</option>{ie.map((x) => <option key={x.kimlik} value={x.kimlik}>{x.is_emri_no}</option>)}</select>
          <label htmlFor="kp-t">Nokta Türü</label><select id="kp-t" value={kp.tur} onChange={(e) => setKp({ ...kp, tur: e.target.value })}>{['Bekletme', 'Tanıklık', 'Belge İnceleme', 'Gözetim', 'Uygulayıcı Öz Kontrolü', 'Bağımsız Doğrulama'].map((x) => <option key={x} value={x}>{noktaAdi(x)}</option>)}</select>
          <label htmlFor="kp-o">Kontrol Özelliği</label><input id="kp-o" value={kp.ozellik} onChange={(e) => setKp({ ...kp, ozellik: e.target.value })} /></div>
          <div className="yan"><label htmlFor="kp-k">Kabul Ölçütü (Ölçülebilir)</label><input id="kp-k" value={kp.olcut} onChange={(e) => setKp({ ...kp, olcut: e.target.value })} />
          <label htmlFor="kp-z">Planlanan Zaman</label><input id="kp-z" type="datetime-local" value={kp.zaman} onChange={(e) => setKp({ ...kp, zaman: e.target.value })} /></div>
          <label className="kutu"><input type="checkbox" checked={kp.eksperKlas} onChange={(e) => setKp({ ...kp, eksperKlas: e.target.checked })} /><span>Eksper veya Klas Katılacak</span></label>
          {['Bekletme', 'Tanıklık'].includes(kp.tur) && <><label htmlFor="kp-d">Davet Edilenler (Taraf ve Kişi)</label><input required id="kp-d" value={kp.davetliler} onChange={(e) => setKp({ ...kp, davetliler: e.target.value })} /></>}{/* YG-329 */}
          <button className="btn2 birincil" disabled={!kp.isEmri} onClick={() => void yap(() => istek(`/is-emri/${kp.isEmri}/kontrol-noktasi`, { tur: kp.tur, ozellik: kp.ozellik, olcut: kp.olcut, zaman: kp.zaman && new Date(kp.zaman).toISOString(), eksperKlas: kp.eksperKlas, davetliler: kp.davetliler || undefined }), 'Kontrol noktası eklendi.')}>Kontrol Noktası Ekle</button>
          <button className="btn2 birincil" disabled={!kp.isEmri} onClick={() => void yap(() => istek(`/is-emri/${kp.isEmri}/izin-gerekli`, { gerekli: true }), 'Bu iş emrinde çalışma izni belgesi zorunlu oldu.')}>Çalışma İzni Zorunlu</button>
        </>}
      </Blok>
      {roller.some((r) => r === 'Teknik Uzman' || r === 'Sorumlu Teknik Uzman (Koordinatör)') && ie.some((x) => x.statu === 'Tamamlandı' && !x.teknik_kabul) && <Blok baslik="Koşullu Kabul">
        <Aciklama>Yalnız Minör açık işlerde verilir; bitiş en geç 30 gündür.</Aciklama>
        <div className="yan"><label htmlFor="kk-e">İş Emri</label><select required id="kk-e" value={kk.isEmri} onChange={(e) => setKk({ ...kk, isEmri: e.target.value })}><option value="">Seçiniz</option>{ie.filter((x) => x.statu === 'Tamamlandı').map((x) => <option key={x.kimlik} value={x.kimlik}>{x.is_emri_no}</option>)}</select>
        <label htmlFor="kk-b">Koşul Bitişi</label><input id="kk-b" type="date" value={kk.bitis} onChange={(e) => setKk({ ...kk, bitis: e.target.value })} />
        <label htmlFor="kk-t">Açık İş</label><input id="kk-t" value={kk.tanim} onChange={(e) => setKk({ ...kk, tanim: e.target.value })} /></div>
        <div className="yan"><label htmlFor="kk-i">Etki</label><input id="kk-i" value={kk.etki} onChange={(e) => setKk({ ...kk, etki: e.target.value })} />
        <label htmlFor="kk-h">Hedef Tarih</label><input id="kk-h" type="date" value={kk.hedef} onChange={(e) => setKk({ ...kk, hedef: e.target.value })} />
        <label htmlFor="kk-so">Madde Sorumlusu</label><input id="kk-so" value={kk.sorumlu} onChange={(e) => setKk({ ...kk, sorumlu: e.target.value })} /></div>
        {(['mali', 'garanti', 'guvenlik', 'musteri'] as const).map((x) => <span key={x}><label htmlFor={`kk-${x}`}>{{ mali: 'Mali Etki', garanti: 'Garanti Etkisi', guvenlik: 'Güvenlik Etkisi', musteri: 'Müşteri Etkisi' }[x]} (Yoksa "Yok")</label><input id={`kk-${x}`} value={kk[x]} onChange={(e) => setKk({ ...kk, [x]: e.target.value })} /></span>)}
        <label htmlFor="kk-bd">Açık İş Bedeli (EUR)</label><input required id="kk-bd" inputMode="decimal" value={kk.bedel ?? ''} onChange={(e) => setKk({ ...kk, bedel: e.target.value })} />
        <button className="btn2 evet" disabled={!kk.isEmri || !kk.bedel} onClick={() => void yap(() => istek(`/is-emri/${kk.isEmri}/kosullu-kabul`, { bitis: kk.bitis, kalemler: [{ tanim: kk.tanim, etki: kk.etki, hedef: kk.hedef, sorumlu: kk.sorumlu || undefined, bedel: sayiOku(kk.bedel) /* T3-238 */ }], etkiler: { mali: kk.mali, garanti: kk.garanti, guvenlik: kk.guvenlik, musteri: kk.musteri } }), 'Koşullu kabul kaydedildi.')}>Koşullu Kabul Ver</button>
      </Blok>}
      <Blok baslik="Testler">
        {v.testler.map((x) => { const a = ts[x.kimlik] ?? { sonuc: 'Başarılı', gerekce: '', ham: '', dis: '' }; const ekA = TEST_EK[x.test_grubu] ?? []; const ekD = a.ek ?? {}; return (
          <div className="soru" key={x.kimlik}>
            <PdfBag kod="FR-KLT-004" id={x.kimlik} /><span>{x.test_no} · {x.test_grubu} · Ölçüt: {x.kabul_olcutu} · {x.durum}{x.sonuc ? ` · ${x.sonuc}` : ''}</span>
            {x.sonuc && <IndirmeIzgara ogeler={[{ ad: 'Test Kaydı (Sigorta İsterse)', href: `/api/test/${x.kimlik}/pdf`, bicim: 'pdf', yeniSekme: true }]} />}
            {x.durum === 'Planlandı' && x.sonuc_girer && <>
              <label htmlFor={`ts-${x.kimlik}`}>Sonuç</label><select id={`ts-${x.kimlik}`} value={a.sonuc} onChange={(e) => setTs({ ...ts, [x.kimlik]: { ...a, sonuc: e.target.value } })}>{SONUC.map((s) => <option key={s}>{s}</option>)}</select>
              <label htmlFor={`td-${x.kimlik}`}>Dış Rapor Sonucu (Varsa)</label><select id={`td-${x.kimlik}`} value={a.dis} onChange={(e) => setTs({ ...ts, [x.kimlik]: { ...a, dis: e.target.value, sonuc: ({ Uygun: 'Başarılı', 'Uygun Değil': 'Başarısız', Belirlenemedi: 'Geçersiz' } as Record<string, string>)[e.target.value] ?? a.sonuc } })}><option value="">Yok</option><option>Uygun</option><option>Uygun Değil</option><option>Belirlenemedi</option></select>
              <label htmlFor={`tg-${x.kimlik}`}>Gerekçe</label><input id={`tg-${x.kimlik}`} value={a.gerekce} onChange={(e) => setTs({ ...ts, [x.kimlik]: { ...a, gerekce: e.target.value } })} />
              <BelgeSec ad="Ham Veri" bagTuru="Dosya" bagKimligi={id} deger={a.ham} sec={(k) => setTs({ ...ts, [x.kimlik]: { ...a, ham: k } })} />
              {ekA.map(([k, ad]) => <span key={k}><label htmlFor={`te-${k}-${x.kimlik}`}>{ad}</label><textarea required id={`te-${k}-${x.kimlik}`} maxLength={2000} value={ekD[k] ?? ''} onChange={(e) => setTs({ ...ts, [x.kimlik]: { ...a, ek: { ...ekD, [k]: e.target.value } } })} /></span>)}{/* YG-286 */}
              <button className="btn2 kucuk birincil" disabled={!a.ham || ekA.some(([k]) => !(ekD[k] ?? '').trim())} onClick={() => void yap(() => istek(`/test/${x.kimlik}/sonuc`, { sonuc: a.sonuc, gerekce: a.gerekce, hamVeri: a.ham, disRapor: a.dis || undefined, ek: ekD }))}>Sonucu Kaydet</button>
            </>}
            {x.durum === 'Kontrolde' && x.kontrol_eder && <button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/test/${x.kimlik}/kontrol`, {}))}>Kontrol Ettim</button>}
            {x.durum === 'Kararda' && x.karar_verir && <button className="btn2 kucuk birincil" onClick={() => void yap(() => istek(`/test/${x.kimlik}/karar`, {}))}>Kararı Ver</button>}
            {x.yenilenir && v.testPlanlar && <button type="button" className="btn2 kucuk birincil" onClick={() => { setT({ grup: x.test_grubu, amac: x.amac_kapsam ?? '', yontem: x.yontem ?? '', olcut: x.kabul_olcutu, durdurma: x.durdurma_kosulu ?? '', onceki: x.kimlik }); window.setTimeout(() => document.getElementById('kt-a')?.focus(), 50); }}>Yeniden Test Planla</button>}{/* T3-221 */}
          </div>
        ); })}
        {v.testPlanlar && <>
          {t.onceki && <div className="not" role="status">Yeniden test: {v.testler.find((x) => x.kimlik === t.onceki)?.test_no} yerine yeni numarayla açılır; grup değiştirilemez. <button type="button" className="btn2 kucuk" onClick={() => setT(T0)}>Vazgeç</button></div>}
          {/* T3-215: kimlikler bölüm önekli (kt-) */}
          <label htmlFor="kt-g">Test Grubu</label><select id="kt-g" disabled={Boolean(t.onceki)} value={t.grup} onChange={(e) => setT({ ...t, grup: e.target.value })}>{GRUP.map((x) => <option key={x}>{x}</option>)}</select>
          <label htmlFor="kt-a">Amaç ve Kapsam</label><input id="kt-a" value={t.amac} onChange={(e) => setT({ ...t, amac: e.target.value })} />
          <div className="yan"><label htmlFor="kt-y">Yöntem</label><input id="kt-y" value={t.yontem} onChange={(e) => setT({ ...t, yontem: e.target.value })} />
          <label htmlFor="kt-o">Kabul Ölçütü (Test Sonrası Değişmez)</label><input id="kt-o" value={t.olcut} onChange={(e) => setT({ ...t, olcut: e.target.value })} />
          <label htmlFor="kt-d">Durdurma Koşulu</label><input id="kt-d" value={t.durdurma} onChange={(e) => setT({ ...t, durdurma: e.target.value })} /></div>
          <IsEmriSec dosya={id} deger={tIe} degisti={setTIe} kimlik="kt-ie" />
          <EksikSatiri eylem="Test planı kaydedilemez" eksik={[!t.amac.trim() && 'Amaç ve Kapsam', !t.yontem.trim() && 'Yöntem', !t.olcut.trim() && 'Kabul Ölçütü', !t.durdurma.trim() && 'Durdurma Koşulu'].filter(Boolean) as string[]} />
          <button className="btn2 birincil" disabled={!t.amac.trim() || !t.yontem.trim() || !t.olcut.trim() || !t.durdurma.trim()} onClick={() => void yap(() => istek(`/dosya/${id}/test`, { ...t, onceki: t.onceki || undefined, isEmri: tIe || undefined }).then((r) => { setT(T0); setTIe(''); return r; }), t.onceki ? 'Yeniden test planlandı.' : 'Test planlandı.')}>{t.onceki ? 'Yeniden Testi Planla' : 'Testi Planla'}</button>{/* T3-218: kayıttan sonra form temizlenir */}
        </>}
      </Blok>
      <KosulUzatma id={id} ds={roller.includes('Dosya Sorumlusu')} />
      {/* DNT-145: açık iş kalemi kanıt belgesiyle kapatılır (önceden yalnız listeleniyordu; nihai kabul açık iş varken verilemediği için dosya kilitleniyordu) */}
      {v.acikIsler.length > 0 && <Blok baslik="Açık İşler">{v.acikIsler.map((x) => <div key={x.kimlik} className="soru"><span>{x.tanim} · Hedef: {x.hedef_tarih.split('-').reverse().join('.')} · {x.kapanis_zamani ? 'Kapalı' : 'Açık'}</span>
        {!x.kapanis_zamani && <><BelgeSec ad="Açık İş Kapanış Kanıtı" bagTuru="Dosya" bagKimligi={id} deger={ak[x.kimlik] ?? ''} sec={(k) => setAk({ ...ak, [x.kimlik]: k })} />
          <button className="btn2 kucuk evet" disabled={!ak[x.kimlik]} onClick={() => void yap(() => istek(`/acik-is/${x.kimlik}/kapat`, { kanit: ak[x.kimlik] }), 'Açık iş kapatıldı; yat sahibine bildirildi.')}>Açık İşi Kapat</button></>}</div>)}</Blok>}
      {(roller.includes(KM) || roller.includes('Teknik Müdür')) && <div className="yan">{/* S1: nihai kabul Kontrol aşamasında ve teknik kabulden sonra; koşul sağlanmadan düğme pasif, nedeni yanında */}<button className="btn2 evet" disabled={Boolean(v.nihaiKabulEngeli)} onClick={() => void yap(() => istek(`/dosya/${id}/nihai-kabul`, {}), 'Nihai kabul kaydedildi; garanti başladı.')}>Nihai Kabul</button>{v.nihaiKabulEngeli && <span className="not">{v.nihaiKabulEngeli}</span>}</div>}
    </>
  );
}

interface Siparisler { /** SDL-M4: dosyanın kontrol ekibi teslimi tek düğmeyle alır */ teslimAlir?: boolean; siparisler: { kimlik: string; siparis_no: string; statu: string; kdv_haric_eur: string; ticari_unvan: string; portalsiz?: boolean; faturalar?: string | null; tedarikci_kabul?: string | null; tedarikci_red_gerekcesi?: string | null }[]; girisler: { kimlik: string; kayit_no: string; siparis_ref: string; miktar: string; lot_no: string; kabul_karari: string | null; benim: boolean; kararVerir?: boolean }[];
  /** T3-149: bekletme yeri seçenekleri (dosyanın firmaları ve sipariş tedarikçileri). */ bekletmeYerleri?: { kimlik: string; ticari_unvan: string; tur: string }[];
  /** T3-132: giriş kaydında seçilecek sipariş satırları ve kalan miktar. */ kalemler?: { siparis_ref: string; satir_no: number; urun_tanimi: string; uretici_parca_no: string; miktar: string; birim: string; kalan: string }[] }

/** YG-823, YG-404, YG-1589: sipariş Tedarik Uzmanından onay zincirine gider; giriş kontrolünü Saha Koordinatörü, yoksa Teknik Uzman yapar. */
/** YG-1692: koşullu kabul süresi; Dosya Sorumlusu gerekçeyle bir kez 15 gün uzatma talep eder (Gönderilecek: Hukuk, Risk ve Uyum Direktörü). */
function KosulUzatma({ id, ds }: { id: string; ds: boolean }) {
  const [l, setL] = useState<{ kimlik: string; is_emri_no: string | null; kosul_bitis: string; uzatildi: boolean; talep: string | null }[]>([]); const [g, setG] = useState<Record<string, string>>({}); const [m, setM] = useState('');
  const yk = () => istek<typeof l>(`/dosya/${id}/kosullu-kabuller`).then(setL).catch(() => setL([]));
  useEffect(() => { void yk(); }, [id]);
  if (!l.length) return null;
  return <Blok baslik="Koşullu Kabul Süresi">{m && <div className="not" role="status">{m}</div>}<div className="tablo"><STablo className="kartli"><thead><tr><th>İş Emri</th><th className="sut-dar">Koşul Bitişi</th><th className="sut-dar">Uzatma</th><th className="sut-dar">Uzatma Talebi</th><th>İşlem</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.kimlik}><td data-ad="İş Emri"><b>{x.is_emri_no ?? 'Dosya'}</b></td><td data-ad="Koşul Bitişi" className="sut-dar">{x.kosul_bitis.split('-').reverse().join('.')}</td><td data-ad="Uzatma" className="sut-dar">{x.uzatildi ? <em className="rozet yesil">Uzatıldı</em> : '—'}</td><td data-ad="Uzatma Talebi" className="sut-dar">{x.talep === 'Bekliyor' ? <em className="rozet sari">Hukuk, Risk ve Uyum Direktörünün Kararında</em> : x.talep === 'Reddedildi' ? <em className="rozet kirmizi">Reddedildi</em> : '—'}</td><td data-ad="İşlem">
    {ds && !x.uzatildi && x.talep !== 'Bekliyor' && <div className="tam"><div className="not">Gönderilecek: Hukuk, Risk ve Uyum Direktörü</div><label htmlFor={`ku-${x.kimlik}`}>Uzatma Gerekçesi</label><input id={`ku-${x.kimlik}`} value={g[x.kimlik] ?? ''} onChange={(e) => setG({ ...g, [x.kimlik]: e.target.value })} />
      <button className="btn2 kucuk ertele" disabled={!(g[x.kimlik] ?? '').trim()} onClick={() => void istek(`/kabul/${x.kimlik}/uzatma-talebi`, { gerekce: g[x.kimlik] }).then(() => { setM('Uzatma talebi Hukuk, Risk ve Uyum Direktörüne gönderildi.'); return yk(); }).catch((e) => setM(e.message))}>Uzatma Talep Et (Hukuk, Risk ve Uyum Direktörü)</button></div>}</td></tr>)}</tbody></STablo></div></Blok>;
}

interface TedarikciTeklifi { kimlik: string; talep_no: string; durum: string; gecerlilik: string | null; kurulus_ref: string; ticari_unvan: string; kalemler: { urun_tanimi: string; uretici_parca_no: string | null; miktar: string; birim: string; birim_fiyat_eur: string | null }[] }

export function TedarikBolumu({ id, roller }: { id: string; roller: string[] }) {
  const [f, setF] = useState({ dil: 'Türkçe', tedarikci: '', teklifRef: '', kullanim: '', teslimTarihi: '', teslimYeri: '', olcut: '', gerekce: '', tanim: '', parcaNo: '', miktar: '1', birim: 'adet', bedel: '' });
  const [v, setV] = useState<Siparisler | null>(null); const [ted, setTed] = useState<{ kimlik: string; ticari_unvan: string; engel: string | null }[]>([]);
  // T3-154: yanıtlanmış ve geçerli tedarikçi teklifi seçilince tedarikçi, teklif no ve kalemler tekliften dolar; bedel değişmez, miktar teklifi aşamaz.
  const [tl, setTl] = useState<TedarikciTeklifi[]>([]); const [talep, setTalep] = useState(''); const [kl, setKl] = useState<{ tanim: string; parcaNo: string; miktar: string; azami: number; birim: string; bedel: number }[]>([]);
  // T3-132: giriş formu her sipariş için ayrı tutulur (bir siparişe yazılan lot diğerinde görünmez); satır seçilir.
  const [gm, setGm] = useState<Record<string, { satir: string; lot: string; irsaliye: string; miktar: string; bekletmeYeri: string; sonKullanma: string }>>({}); const [fa, setFa] = useState({ no: '', tarih: '', tutar: '' }); const [tf, setTf] = useState({ no: '', tarih: '', tutar: '', belge: '' });
  const [hata, setHata] = useState(''); const [not_, setNot] = useState('');
  const ts = roller.includes('Tedarik Uzmanı');
  // YK-1: üçlü eşleştirmeyi kayıt ucundaki rol listesi kaydeder (Muhasebe ve Finans rolleri, Tedarik Uzmanı).
  const eslestirir = roller.some((r) => ['Muhasebe ve Finans Uzmanı', 'Tedarik Uzmanı'].includes(r));
  const tym = roller.includes('Tedarik Uzmanı'); // DNT-Ö4: portalsız tedarikçinin faturası
  const yukle = () => istek<Siparisler>(`/dosya/${id}/siparisler`).then(setV);
  useEffect(() => { void yukle().catch(() => {}); if (ts) { void istek<typeof ted>('/firma/uygunluk?rol=Tedarikçi').then(setTed).catch(() => {}); void istek<TedarikciTeklifi[]>(`/dosya/${id}/teklif-talepleri`).then(setTl).catch(() => {}); } }, [id]);
  const yap = (p: Promise<unknown>, t: string) => { setHata(''); setNot(''); void p.then(() => { setNot(t); return yukle(); }).catch((x) => setHata((x as Error).message)); };
  if (!v || (!ts && !v.siparisler.length)) return null;
  // T3-108: sipariş teslim tarihi bugün veya sonrası seçilir.
  const yaz = (k: keyof typeof f, ad: string, tur = 'text') => <><label htmlFor={`sp-${k}`}>{ad}</label><input id={`sp-${k}`} type={tur} min={tur === 'date' ? new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) : undefined} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  const sayi = (x: string) => sayiOku(x);
  return (
    <Blok baslik="Tedarik">
      {hata && <div className="hata" role="alert">{hata}</div>}{not_ && <div className="not" role="status">{not_}</div>}
      {v.siparisler.map((s) => (
        <div className="soru" key={s.kimlik}>
          <span>{s.siparis_no} · {s.ticari_unvan} · {s.statu === 'Verildi' && s.tedarikci_kabul === 'Ret' ? 'Tedarikçi Kabul Etmedi' : s.statu}</span>
          {/* T3-132: tedarikçi kabul etmediğinde gerekçe ve çıkış yolu: sipariş iptal edilir, başka tedarikçiye yeni sipariş hazırlanır. */}
          {s.statu === 'Verildi' && s.tedarikci_kabul === 'Ret' && <div className="hata" role="alert">Tedarikçi siparişi kabul etmedi. Gerekçe: {s.tedarikci_red_gerekcesi || '—'}.{ts ? ' Siparişi iptal edip aşağıdaki formla başka tedarikçiye yeni sipariş hazırlayınız.' : ''}
            {ts && <div className="dugmeler"><button className="btn2 kucuk hayir cerceve" onClick={() => { if (window.confirm(`${s.siparis_no} siparişi iptal edilsin mi? Sipariş yeniden açılmaz; yeni sipariş hazırlarsınız.`)) yap(istek(`/siparis/${s.kimlik}/iptal`, {}), 'Sipariş iptal edildi. Başka tedarikçiye yeni sipariş hazırlayabilirsiniz.'); }}>Siparişi İptal Et</button></div>}</div>}
          {(ts || v.teslimAlir) && ['Verildi', 'Kısmi Teslim'].includes(s.statu) && s.tedarikci_kabul !== 'Ret' && (() => {
            const kl = (v.kalemler ?? []).filter((k) => k.siparis_ref === s.kimlik && Number(k.kalan) > 0);
            const g = gm[s.kimlik] ?? { satir: kl.length === 1 ? String(kl[0]!.satir_no) : '', lot: '', irsaliye: '', miktar: '', bekletmeYeri: '', sonKullanma: '' };
            const setG = (x: typeof g) => setGm({ ...gm, [s.kimlik]: x });
            if (!kl.length) return <div className="not">Bütün satırların girişi yapılmıştır; kararı bekleyen girişler aşağıdaki tabloda.</div>;
            return <>
            <label htmlFor={`g-s-${s.kimlik}`}>Sipariş Satırı</label><select id={`g-s-${s.kimlik}`} value={g.satir} onChange={(e) => setG({ ...g, satir: e.target.value })}><option value="">Seçiniz</option>{kl.map((k) => <option key={k.satir_no} value={k.satir_no}>{k.satir_no}. {k.urun_tanimi} · {k.uretici_parca_no} · Kalan {miktar(k.kalan)} {k.birim}</option>)}</select>
            <label htmlFor={`g-l-${s.kimlik}`}>Lot No</label><input id={`g-l-${s.kimlik}`} value={g.lot} onChange={(e) => setG({ ...g, lot: e.target.value })} />
            <label htmlFor={`g-i-${s.kimlik}`}>İrsaliye No</label><input id={`g-i-${s.kimlik}`} value={g.irsaliye} onChange={(e) => setG({ ...g, irsaliye: e.target.value })} />
            <label htmlFor={`g-m-${s.kimlik}`}>Teslim Miktarı</label><input id={`g-m-${s.kimlik}`} inputMode="decimal" value={g.miktar} onChange={(e) => setG({ ...g, miktar: e.target.value })} />
            <label htmlFor={`g-y-${s.kimlik}`}>Bekletme Yeri</label><select id={`g-y-${s.kimlik}`} value={g.bekletmeYeri} onChange={(e) => setG({ ...g, bekletmeYeri: e.target.value })}><option value="">Seçiniz</option>{(v.bekletmeYerleri ?? []).map((x) => <option key={x.kimlik} value={x.kimlik}>{x.ticari_unvan} ({x.tur})</option>)}</select>
            <label htmlFor={`g-sk-${s.kimlik}`}>Son Kullanma Tarihi (Raf Ömrü Varsa)</label><input id={`g-sk-${s.kimlik}`} type="date" value={g.sonKullanma} onChange={(e) => setG({ ...g, sonKullanma: e.target.value })} />
            <button className="btn2 kucuk birincil" disabled={!g.satir} onClick={() => yap(istek(`/siparis/${s.kimlik}/giris`, { satir: Number(g.satir), lot: g.lot, irsaliye: g.irsaliye, miktar: sayi(g.miktar), bekletmeYeri: g.bekletmeYeri, sonKullanma: g.sonKullanma || undefined }).then(() => setGm((m) => { const n = { ...m }; delete n[s.kimlik]; return n; })), 'Giriş kaydı teknik kontrole gönderildi.')}>{v.teslimAlir ? 'Kontrole Bırak' : 'Teknik Kontrole Gönder (Saha Koordinatörü veya Teknik Uzman)'}</button>
            {v.teslimAlir && <button className="btn2 kucuk btn-olumlu" disabled={!g.satir} onClick={() => yap(istek(`/siparis/${s.kimlik}/giris`, { satir: Number(g.satir), lot: g.lot, irsaliye: g.irsaliye, miktar: sayi(g.miktar), bekletmeYeri: g.bekletmeYeri, sonKullanma: g.sonKullanma || undefined, karar: 'Kabul' }).then(() => setGm((m) => { const n = { ...m }; delete n[s.kimlik]; return n; })), 'Malzeme teslim alındı ve teknik kontrolde kabul edildi.')}>Teslim Al ve Kabul Et</button>}{/* SDL-M4: teknik kontrol teslimde tek düğme */}
          </>; })()}
          {s.faturalar && <span className="ipucu">Tedarikçi Faturası: {s.faturalar}</span>}
          {tym && s.portalsiz && ['Verildi', 'Kısmi Teslim', 'Teslim Alındı'].includes(s.statu) && <fieldset className="rol-secim"><legend>Tedarikçi Faturası (Portal Kullanıcısı Olmayan Tedarikçi) <SoruIpucu etiket="Tedarikçi Faturası" metin="Tedarikçinin portal kullanıcısı olmadığından faturasını siz girersiniz. Faturayı dosyaya yükleyip seçiniz; fatura no, tarih ve KDV hariç EUR tutarı faturadaki gibi yazınız. Ödeme için muhasebe ayrıca üçlü eşleştirme yapar." /></legend>
            <div className="iki-tarih"><div><label htmlFor={`tf-n-${s.kimlik}`}>Fatura No</label><input id={`tf-n-${s.kimlik}`} value={tf.no} onChange={(e) => setTf({ ...tf, no: e.target.value })} /></div><div><label htmlFor={`tf-t-${s.kimlik}`}>Fatura Tarihi</label><input id={`tf-t-${s.kimlik}`} type="date" value={tf.tarih} onChange={(e) => setTf({ ...tf, tarih: e.target.value })} /></div></div>
            <label htmlFor={`tf-u-${s.kimlik}`}>KDV Hariç Tutar (EUR)</label><input id={`tf-u-${s.kimlik}`} inputMode="decimal" value={tf.tutar} onChange={(e) => setTf({ ...tf, tutar: e.target.value })} />
            <BelgeSec ad="Tedarikçi Faturası" bagTuru="Dosya" bagKimligi={id} deger={tf.belge} sec={(k) => setTf({ ...tf, belge: k })} />
            <button className="btn2 kucuk birincil" disabled={!tf.no.trim() || !tf.tarih || !tf.tutar || !tf.belge} onClick={() => yap(istek(`/siparis/${s.kimlik}/tedarikci-faturasi`, { no: tf.no, tarih: tf.tarih, tutar: sayi(tf.tutar), belge: tf.belge }).then(() => setTf({ no: '', tarih: '', tutar: '', belge: '' })), 'Tedarikçi faturası kaydedildi; muhasebe üçlü eşleştirmeyi yapacak.')}>Faturayı Kaydet</button>
          </fieldset>}
          {eslestirir && ['Kısmi Teslim', 'Teslim Alındı'].includes(s.statu) && <>
            <div className="iki-tarih"><div><label htmlFor={`fa-n-${s.kimlik}`}>Tedarikçi Fatura No</label><input id={`fa-n-${s.kimlik}`} value={fa.no} onChange={(e) => setFa({ ...fa, no: e.target.value })} /></div><div><label htmlFor={`fa-t-${s.kimlik}`}>Fatura Tarihi</label><input id={`fa-t-${s.kimlik}`} type="date" value={fa.tarih} onChange={(e) => setFa({ ...fa, tarih: e.target.value })} /></div></div>
            <label htmlFor={`fa-u-${s.kimlik}`}>KDV Hariç Tutar (EUR)</label><input id={`fa-u-${s.kimlik}`} inputMode="decimal" value={fa.tutar} onChange={(e) => setFa({ ...fa, tutar: e.target.value })} />
            <button className="btn2 kucuk" onClick={() => { setHata(''); setNot(''); void istek<{ sonuc: string }>(`/siparis/${s.kimlik}/eslestirme`, { no: fa.no, tarih: fa.tarih, tutar: sayi(fa.tutar) }).then((r) => setNot(`Eşleştirme: ${r.sonuc}`)).catch((x) => setHata((x as Error).message)); }}>Üçlü Eşleştir</button>
          </>}
        </div>
      ))}
      {v.girisler.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th>Kayıt No</th><th className="sut-dar">Lot</th><th className="sayi">Miktar</th><th className="sut-dar">Kabul Kararı</th><th>İşlem</th></tr></thead>
      <tbody>{v.girisler.map((m) => <tr key={m.kimlik}><td data-ad="Kayıt No"><b>{m.kayit_no}</b></td><td data-ad="Lot" className="sut-dar">{m.lot_no}</td><td data-ad="Miktar" className="sayi">{miktar(m.miktar)}</td><td data-ad="Kabul Kararı" className="sut-dar"><em className={`rozet ${durumRenk(m.kabul_karari ?? 'Kontrol Bekliyor')}`}>{m.kabul_karari ?? 'Kontrol Bekliyor'}</em></td><td data-ad="İşlem">{/* Statik 22, 25: karantinadaki üründe Teknik ve Operasyon Direktörü de karar verir (Karantina seçeneği yok) */}{(m.kararVerir ?? (m.benim && !m.kabul_karari)) && <div className="dugmeler">{['Kabul', 'Koşullu Kabul', 'Karantina', 'Ret', 'İade Edildi'].filter((k) => !(m.kabul_karari === 'Karantina' && k === 'Karantina')).map((k) => <button key={k} className={`btn2 kucuk ${dugmeRenk(String(k))}`} onClick={() => yap(istek(`/malzeme-giris/${m.kimlik}/karar`, { karar: k }), 'Karar kaydedildi.')}>{k}</button>)}</div>}
        {(m.kabul_karari === 'Kabul' || m.kabul_karari === 'Koşullu Kabul') && <SupheliBildir id={m.kimlik} yap={yap} />}</td></tr>)}</tbody></STablo></div>}
      {ts && <>
        {(() => { const bugunT = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }); const sec = tl.filter((t) => t.durum === 'Yanıtlandı' && (!t.gecerlilik || t.gecerlilik >= bugunT) && t.kalemler.every((k) => k.birim_fiyat_eur !== null));
          return <><label htmlFor="sp-tt">Tedarikçi Teklifi <SoruIpucu etiket="Tedarikçi Teklifi" metin="Sistemden istenip yanıtlanan, geçerliliği süren teklifi seçiniz; tedarikçi, teklif no ve kalemler tekliften dolar. Teklif sistem dışında alındıysa Sistem Dışı Teklif seçip bilgileri elle yazınız." /></label>
          <select id="sp-tt" value={talep} onChange={(e) => { const t = sec.find((x) => x.kimlik === e.target.value); setTalep(t?.kimlik ?? ''); setKl(t ? t.kalemler.map((k) => ({ tanim: k.urun_tanimi, parcaNo: k.uretici_parca_no ?? '', miktar: String(Number(k.miktar)).replace('.', ','), azami: Number(k.miktar), birim: k.birim, bedel: Number(k.birim_fiyat_eur) })) : []); if (t) setF({ ...f, tedarikci: t.kurulus_ref, teklifRef: t.talep_no }); }}>
            <option value="">{sec.length ? 'Sistem Dışı Teklif (Elle Yazılır)' : 'Yanıtlanmış teklif yok; Sistem Dışı Teklif (Elle Yazılır)'}</option>{sec.map((t) => <option key={t.kimlik} value={t.kimlik}>{t.talep_no} · {t.ticari_unvan}</option>)}</select></>; })()}
        <div className="yan"><label htmlFor="sp-ted">Tedarikçi</label><select id="sp-ted" disabled={Boolean(talep)} value={f.tedarikci} onChange={(e) => setF({ ...f, tedarikci: e.target.value })}><option value="">Seçiniz</option>{ted.map((x) => <option key={x.kimlik} value={x.kimlik} disabled={Boolean(x.engel)}>{x.ticari_unvan}{x.engel ? ` · ${x.engel}` : ''}</option>)}</select>
        <label htmlFor="sp-dil">Sipariş Dili</label><select id="sp-dil" value={f.dil} onChange={(e) => setF({ ...f, dil: e.target.value })}>{['Türkçe', 'İngilizce'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="sp-ks">Kritik Sınıf</label><select id="sp-ks" value={(f as Record<string, string>).kritikSinif ?? ''} onChange={(e) => setF({ ...f, kritikSinif: e.target.value } as typeof f)}><option value="">Seçiniz</option>{KRITIK_SINIF.map(([k, ad, ac]) => <option key={k} value={k}>{ad} ({ac})</option>)}</select></div>
        {['K3', 'K4'].includes((f as Record<string, string>).kritikSinif ?? '') && <><label htmlFor="sp-bs">Belge ve Giriş Kontrolü Şartları (Sertifika, Uygunluk Belgesi, Giriş Kontrolü)</label><input id="sp-bs" value={(f as Record<string, string>).belgeSartlari ?? ''} onChange={(e) => setF({ ...f, belgeSartlari: e.target.value } as typeof f)} /></>}
        {!talep && yaz('teklifRef', 'Tedarikçi Teklif No')}{yaz('kullanim', 'Nihai Kullanım Yeri')}{yaz('teslimTarihi', 'Teslim Tarihi', 'date')}{yaz('teslimYeri', 'Teslim Yeri')}{yaz('olcut', 'Kabul Ölçütü')}{yaz('gerekce', 'Seçim Gerekçesi')}
        {!talep && <>{yaz('tanim', 'Ürün')}{yaz('parcaNo', 'Üretici Parça No')}{yaz('miktar', 'Sipariş Miktarı')}{yaz('birim', 'Birim')}{yaz('bedel', 'Birim Bedel (EUR)')}</>}
        {talep && <div className="tablo"><STablo className="kartli dengeli"><thead><tr><th>Ürün</th><th>Üretici Parça No</th><th className="sayi">Sipariş Miktarı</th><th className="sut-dar">Birim</th><th className="tutar">Birim Bedel (EUR)</th></tr></thead>
          <tbody>{kl.map((k, n) => <tr key={n}><td data-ad="Ürün"><b>{k.tanim}</b></td><td data-ad="Üretici Parça No"><input aria-label={`${n + 1}. Kalem Üretici Parça No`} value={k.parcaNo} onChange={(e) => setKl(kl.map((x, m) => (m === n ? { ...x, parcaNo: e.target.value } : x)))} /></td>
            <td data-ad="Sipariş Miktarı" className="sayi"><input aria-label={`${n + 1}. Kalem Sipariş Miktarı`} inputMode="decimal" value={k.miktar} onChange={(e) => setKl(kl.map((x, m) => (m === n ? { ...x, miktar: e.target.value } : x)))} /><span className="ipucu">Teklif: {miktar(k.azami)}</span></td>
            <td data-ad="Birim" className="sut-dar">{k.birim}</td><td data-ad="Birim Bedel (EUR)" className="tutar">{k.bedel.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}</td></tr>)}</tbody></STablo></div>}
        {!talep && f.tedarikci && f.tanim && <button className="btn2 birincil" onClick={() => yap(istek(`/dosya/${id}/teklif-talebi`, { tedarikci: f.tedarikci, sonZaman: new Date(Date.now() + 48 * 3_600_000).toISOString(), kalemler: [{ tanim: f.tanim, parcaNo: f.parcaNo || undefined, miktar: sayi(f.miktar), birim: f.birim }] }), 'Teklif talebi tedarikçiye gönderildi (48 saat); yanıt gelince bu formda Tedarikçi Teklifi listesinden seçip onaya gönderiniz.')}>Teklif İste</button>}{/* SDL-M4: teklif talebi ve sipariş tek form */}
        <OnayaGonder rol="Ticari İşler Direktörü (eşik üstünde tutara göre makam)" className="btn2" onClick={() => yap(istek(`/dosya/${id}/siparis`, talep ? { ...f, talep, kalemler: kl.filter((k) => (sayi(k.miktar) ?? 0) > 0).map((k) => ({ tanim: k.tanim, parcaNo: k.parcaNo, miktar: sayi(k.miktar), birim: k.birim, bedel: k.bedel })) } : { ...f, kalemler: [{ tanim: f.tanim, parcaNo: f.parcaNo, miktar: sayi(f.miktar), birim: f.birim, bedel: sayi(f.bedel) }] }).then(() => { setTalep(''); setKl([]); }), 'Sipariş onaya gönderildi.')}>Siparişi Onaya Gönder</OnayaGonder>
      </>}
    </Blok>
  );
}

interface YatDegeriV { durum: string; deger: string | null; dayanak: string | null; ekPolice: string | null; girebilir: boolean; rollerim: string[]; policeYukler?: boolean }

/**
 * YDG-2 (CEO 29.12.2026): yat değerini yalnız Operasyon Müdürü (atanmış, vekil veya ikiz görevli) dayanağıyla girer; değer hemen kesinleşir. Kaydedince sonuç satırı
 * görünür ve form kapanır; Yat Değerini Düzenle formu dolu olarak yeniden açar (değişiklik denetim izine yazılır). Diğer yetkililer değeri salt okunur görür.
 */
export function YatDegeriBolumu({ id }: { id: string }) {
  const [v, setV] = useState<YatDegeriV | null>(null); const [deger, setDeger] = useState(''); const [dayanak, setDayanak] = useState(''); const [hata, setHata] = useState('');
  const [duzenle, setDuzenle] = useState(false); const [sonuc, setSonuc] = useState('');
  const yukle = () => istek<YatDegeriV>(`/dosya/${id}/yat-degeri`).then(setV);
  const [police, setPolice] = useState(''); // CEO 31.12.2026: dosyaya özel ek poliçe belgesi (Hukuk, Risk ve Uyum Direktörü yükler)
  useEffect(() => { void yukle().catch(() => setV(null)); }, [id]);
  if (!v) return null;
  const para = (x: string | number) => `${Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;
  const kesin = v.durum === 'Kesin' && v.deger !== null;
  const formAcik = v.girebilir && (!kesin || duzenle);
  const kaydet = () => { setHata(''); const n = sayiOku(deger); void istek(`/dosya/${id}/yat-degeri`, { deger: n, dayanak }).then(() => { setSonuc(`Yat değeri kaydedildi: ${para(n)} (Dayanak: ${dayanak.trim()})`); setDuzenle(false); return yukle(); }).catch((x) => setHata((x as Error).message)); };
  return (
    <Blok baslik="Yat Değeri">
      {hata && <div className="hata" role="alert">{hata}</div>}
      {sonuc && !formAcik && <div className="basari" role="status">{sonuc}</div>}
      {kesin ? <div>Yat Değeri: <b className="koyu">{para(v.deger!)}</b>{v.dayanak ? ` · Dayanak: ${v.dayanak}` : ''}{v.ekPolice ? ` · Ek Poliçe: ${v.ekPolice}` : ''}</div>
        : <div className="not">{v.girebilir ? 'Yat değerini dayanağıyla giriniz; girdiğiniz değer kesinleşir. Değer girilmeden teklif gönderilemez ve iş emri verilemez.' : 'Yat değerini dosyanın Operasyon Müdürü girer.'}</div>}
      {v.girebilir && kesin && !duzenle && <button className="btn2 kucuk ertele" onClick={() => { setDeger(String(v.deger).replace('.', ',')); setDayanak(v.dayanak ?? ''); setSonuc(''); setDuzenle(true); }}>Yat Değerini Düzenle</button>}
      {formAcik && <>
        <div className="yan"><label htmlFor="yd-d">Yat Değeri (EUR)</label><input id="yd-d" inputMode="decimal" value={deger} onChange={(e) => setDeger(e.target.value)} />
        <label htmlFor="yd-g">Dayanak</label><input id="yd-g" value={dayanak} onChange={(e) => setDayanak(e.target.value)} /></div>
        <div className="dugmeler"><button className="btn2 birincil" disabled={!deger.trim() || !dayanak.trim()} onClick={kaydet}>Yat Değerini Kaydet</button>
          {duzenle && <button className="btn2 kucuk" onClick={() => setDuzenle(false)}>Vazgeç</button>}</div>
      </>}
      {kesin && v.ekPolice === 'Gerekli – bekleniyor' && (v.policeYukler ? <div className="ek-police">
        <DurumSatiri tur="dikkat" bas="Dosyaya Özel Ek Poliçe Bekleniyor">Yat değeri, şirket poliçesinin olay başı limitini aşıyor. Ek poliçe belgesini yükleyip kaydedince onarım iş emri verilebilir.</DurumSatiri>
        <BelgeSec ad="Ek Poliçe" etiket="Ek Poliçe Belgesi" bagTuru="Dosya" bagKimligi={id} deger={police} sec={setPolice} tur="Sigorta Poliçesi" />
        <div className="dugmeler"><button className="btn2 birincil" disabled={!police} onClick={() => { setHata(''); void istek(`/dosya/${id}/ek-police`, { belge: police }).then(() => { setSonuc('Ek poliçe kaydedildi; iş emri engeli kalktı.'); setPolice(''); return yukle(); }).catch((x) => setHata((x as Error).message)); }}>Ek Poliçeyi Kaydet</button></div>
      </div> : <div className="not">Dosyaya özel ek poliçe bekleniyor; belgeyi Hukuk, Risk ve Uyum Direktörü yükler.</div>)}
    </Blok>
  );
}

interface Gonderim { /** SGB-1 */ adresYok?: boolean; kimlik: string; tur: string; alici: string; konu: string; metin: string | null; durum: string; benimBirinci: boolean; ekler: string[]; onizleme: boolean; alicilar?: string[] | null; /** SDL-K1: kendiliğinden gönderildi, bu ana kadar geri çekilebilir */ geriCekmeSon?: string }

/** K-241: sigortaya giden her ileti ve belge, son gönderenin iki ayrı teyidiyle çıkar. İkinci düğme metin görüldükten sonra açılır. */
export function SigortaEposta({ id, eposta, ek3, duzenler, yenile }: { id: string; eposta: string | null; ek3: string | null; duzenler: boolean; yenile: () => unknown }) {
  const [v, setV] = useState(''); const [hata, setHata] = useState(''); const [ac, setAc] = useState(false); const [e3, setE3] = useState(ek3 ?? '');
  const kaydet = () => { setHata(''); void istek(`/dosya/${id}/sigorta-eposta`, { eposta: v }).then(() => { setAc(false); setV(''); return yenile(); }).catch((x) => setHata((x as Error).message)); };
  return (
    <div>
      {/* SGE-1 (CEO 31.12.2026): etiket ve değer alan–değer satırı biçiminde, Değiştir satırın en sağında. */}
      {eposta ? <div className="ad-satir-dugmeli"><AD et="Sigorta E-postası">{eposta}</AD>{duzenler && <button type="button" className="btn2 kucuk birincil cerceve" aria-expanded={ac} onClick={() => setAc(!ac)}>Değiştir</button>}</div> : <span className="uyari">⚠ Sigorta şirketinin e-posta adresi bekleniyor. {duzenler && <button className="btn2 kucuk birincil" onClick={() => setAc(!ac)}>Adres Gir</button>}</span>}
      {!duzenler && ek3 && <div className="ad-satir-dugmeli"><AD et="Dosyaya Özel Onay Yetkilisi">{ek3}</AD></div>}
      {duzenler && <div><label htmlFor={`sg3-${id}`}>Dosyaya Özel Onay Yetkilisi</label><input id={`sg3-${id}`} type="email" value={e3} onChange={(e) => setE3(e.target.value)} /><button className="btn2 kucuk evet" disabled={e3.trim() === (ek3 ?? '')} onClick={() => { setHata(''); void istek(`/dosya/${id}/ek3-onay-yetkilisi`, { eposta: e3 }).then(() => yenile()).catch((x) => setHata((x as Error).message)); }}>Onay Yetkilisini Kaydet</button></div>}
      {ac && duzenler && <div><label htmlFor={`sge-${id}`}>Sigorta E-postası</label><input required id={`sge-${id}`} type="email" value={v} onChange={(e) => setV(e.target.value)} /><button className="btn2 kucuk birincil" disabled={!v.trim()} onClick={kaydet}>Kaydet</button></div>}
      {hata && <div className="hata" role="alert">{hata}</div>}
    </div>
  );
}

export function SigortaGonderimBolumu({ id }: { id: string }) {
  const [l, setL] = useState<Gonderim[]>([]); const [hata, setHata] = useState(''); const [hazir, setHazir] = useState<Record<string, boolean>>({}); const [baglanti, setBaglanti] = useState(''); const [iptal, setIptal] = useState<Record<string, string>>({});
  const yukle = () => istek<Gonderim[]>(`/sigorta-gonderim?dosya=${id}&geriCek=1`).then(setL).catch((x) => setHata((x as Error).message));
  useEffect(() => { void yukle(); const f = () => void yukle(); window.addEventListener('sigorta-gonderim', f); return () => window.removeEventListener('sigorta-gonderim', f); }, [id]);
  const ac = (k: string) => setTimeout(() => setHazir((h) => ({ ...h, [k]: true })), 2100);
  useEffect(() => { for (const g of l) if (g.durum === 'Birinci Teyit' && !hazir[g.kimlik]) ac(g.kimlik); }, [l]);
  const teyit = (g: Gonderim, adim: number) => { setHata(''); void istek<{ baglanti?: string }>(`/sigorta-gonderim/${g.kimlik}/teyit`, { adim }).then((r) => { if (r.baglanti) setBaglanti(r.baglanti); return yukle(); }).catch((x) => setHata((x as Error).message)); };
  if (!l.length && !baglanti && !hata) return null; // BLM-Ö1 (CEO 02.01.2027, karar 122): veri yokken bu koşullu bölüm "Tüm Bölümleri Göster"de boş kutu olarak gösterilmez
  return (
    <Blok baslik="Dış Gönderim Teyidi">{/* AÇ-6 (CEO 26.12.2026): eski adı Sigortaya Gönderim Teyidi */}
      {hata && <div className="hata" role="alert">{hata}</div>}
      {baglanti && <div className="not" role="status">Paylaşım Bağlantısı: {baglanti}</div>}
      {l.map((g) => (
        <div className="soru" key={g.kimlik}>
          <span>{/^BLD-\d/.test(g.tur) ? <b className="koyu">{g.konu}</b> : <><b className="koyu">{g.tur}</b> · {g.konu}</>}</span>{/* T3-026: iç şablon kodu gösterilmez */}
          {g.adresYok && <div className="uyari" role="note">Sigortanın e-posta adresi yok; yazı yalnız sigorta portalına düşecek. Adresi Dosya sayfasından ekleyiniz. <button type="button" className="btn2 kucuk git" onClick={() => { const el = document.getElementById(`sge-${id}`); el?.scrollIntoView({ block: 'center' }); (el as HTMLInputElement | null)?.focus(); }}>Adrese Git</button></div>}{/* SGB-1, T3-009 */}
          <AD et="Alıcı">{g.alicilar?.length ? `${g.alicilar.join(' ve ')} · ` : ''}{g.alici}</AD>{/* F2b: alıcılar (Sigorta / Eksper) */}
          {g.ekler.length > 0 && <AD et="Ekler">{g.ekler.join(' · ')}</AD>}
          {g.onizleme && <div><a href={`/api/sigorta-gonderim/${g.kimlik}/onizleme`} target="_blank" rel="noreferrer">Teklif PDF Önizleme</a></div>}
          {/* SDL-K1 (CEO 31.12.2026): şablon yazı kendiliğinden gitti; süre içinde gerekçeyle Geri Çek. */}
          {g.durum === 'Gönderildi' && g.geriCekmeSon && <>
            <DurumSatiri tur="bilgi" bas={<>Kendiliğinden gönderildi. {new Date(g.geriCekmeSon).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })} saatine kadar geri çekebilirsiniz.</>} />
            <label htmlFor={`sgg-${g.kimlik}`}>Geri Çekme Gerekçesi</label><input required id={`sgg-${g.kimlik}`} value={iptal[g.kimlik] ?? ''} onChange={(e) => setIptal({ ...iptal, [g.kimlik]: e.target.value })} />
            <button className="btn2 kucuk ertele" disabled={!iptal[g.kimlik]?.trim()} onClick={() => { setHata(''); void istek(`/sigorta-gonderim/${g.kimlik}/geri-cek`, { gerekce: iptal[g.kimlik] }).then(yukle).catch((x) => setHata((x as Error).message)); }}>Geri Çek</button>
          </>}
          {g.durum === 'Teyit Bekliyor' && <button className="btn2 kucuk evet" onClick={() => teyit(g, 1)}>Birinci Teyit: İçeriği Gördüm</button>}
          {g.durum === 'Birinci Teyit' && <>
            {g.metin && <div className="ozet">{g.metin}</div>}
            {g.benimBirinci ? <button className="btn" disabled={!hazir[g.kimlik]} onClick={() => teyit(g, 2)}>{g.alicilar?.includes('Eksper') ? 'İkinci Teyit: Gönder' : 'İkinci Teyit: Sigortaya Gönder'}</button> : <Aciklama>Birinci teyidi başka kişi verdi; ikinci teyidi o kişi verir.</Aciklama>}
          </>}
          {g.durum !== 'Gönderildi' && <><label htmlFor={`sgi-${g.kimlik}`}>Vazgeçme Gerekçesi</label><input required id={`sgi-${g.kimlik}`} value={iptal[g.kimlik] ?? ''} onChange={(e) => setIptal({ ...iptal, [g.kimlik]: e.target.value })} />
          <button className="btn2 kucuk" disabled={!iptal[g.kimlik]?.trim()} onClick={() => { setHata(''); void istek(`/sigorta-gonderim/${g.kimlik}/iptal`, { gerekce: iptal[g.kimlik] }).then(yukle).catch((x) => setHata((x as Error).message)); }}>Vazgeç</button></>}
        </div>
      ))}
    </Blok>
  );
}

/** F2a (CEO 25.12.2026): keşif paketli dosyada rapor formu kapalı açılır kutudadır (yalnız Ek Teknik Rapor için). */
const RaporFormu = ({ kapali, children }: { kapali: boolean; children: ReactNode }) => (kapali ? <details><summary>Ek Teknik Rapor Yaz</summary>{children}</details> : <>{children}</>);
interface RaporV { kesifPaketi?: boolean; raporlar: { kimlik: string; rapor_no: string; rapor_turu: string; durum: string; kademe: number | null; kademe_sayisi: number | null; surum?: number; revizyon_nedeni?: string | null; onceki_surum?: string | null }[]; firmaRaporu: { rapor_no: string; bulgular: string; onerilen_islemler: string; malzeme_ihtiyaci: string | null; tahmini_sure_gun: number; firma_degerlendirmesi: string } | null; oneri: { bulgular: string; oneriler: string; analiz: string; incelenen?: string } | null }
const RAPOR_ALAN: [string, string][] = [['kapsam', 'Görevlendirme Kapsamı'], ['incelenen', 'İncelenen Alan'], ['saha', 'Saha Koşulları'], ['yontem', 'Yöntem ve Ölçüt'], ['bulgular', 'Bulgular'], ['acikSorular', 'Açık Sorular'], ['analiz', 'Analiz ve Risk'], ['oneriler', 'Öneriler'], ['uzmanlik', 'Uzmanlık Sınırı']];

/** YG-200, YG-280: firma girdisi forma kendiliğinden gelir; Teknik Uzman düzeltir. Firma raporu dışa giden rapora yazılmaz. */
export function RaporBolumu({ id, rollerim }: { id: string; rollerim: string[] }) {
  const [v, setV] = useState<RaporV | null>(null); const [f, setF] = useState<Record<string, string>>({ tur: 'İlk Rapor' }); const [hata, setHata] = useState(''); const [not_, setNot] = useState('');
  const [ko, setKo] = useState({ ana: '', alt: '', tali: '', islem: '', birim: 'adet', maliyet: '', gerekce: '', kuyruk: '' }); const [kuyruk, setKuyruk] = useState<KuyrukKalemi[]>([]);
  useEffect(() => { void istek<KuyrukKalemi[]>(`/dosya/${id}/katalog-gelistirme`).then(setKuyruk).catch(() => setKuyruk([])); }, [id, v]); // YG-662
  const yukle = () => istek<RaporV>(`/dosya/${id}/teknik-rapor`).then((r) => { setV(r); if (r.oneri) setF((x) => ({ bulgular: r.oneri!.bulgular, oneriler: r.oneri!.oneriler, analiz: r.oneri!.analiz, ...(r.oneri!.incelenen ? { incelenen: r.oneri!.incelenen } : {}), ...x })); /* YG-427 */ if (r.kesifPaketi) setF((x) => (x.tur === 'İlk Rapor' ? { ...x, tur: 'Ek Teknik Rapor' } : x)); /* F2a */ });
  useEffect(() => { void yukle().catch((x) => setHata((x as Error).message)); }, [id]);
  if (!v) return hata ? <div className="hata" role="alert">{hata}</div> : null;
  const tu = rollerim.includes('Teknik Uzman') || rollerim.includes('Sorumlu Teknik Uzman (Koordinatör)');
  const yap = (p: Promise<unknown>, t: string) => { setHata(''); setNot(''); void p.then(() => { setNot(t); return yukle(); }).catch((x) => setHata((x as Error).message)); };
  return (
    <Blok baslik="Teknik Rapor">
      {hata && <div className="hata" role="alert">{hata}</div>}{not_ && <div className="not" role="status">{not_}</div>}
      {v.raporlar.length === 0 && <div className="not">Teknik Rapor bulunmamaktadır.<div className="ilk-adim">İlk adım: Teknik rapor hazırlandığında burada görünür.</div></div>}
      {v.raporlar.length > 0 && <div className="tablo"><STablo className="kartli"><thead><tr><th className="sut-dar">Rapor No</th><th>Rapor Türü</th><th className="sut-dar">Durum</th><th className="sut-dar">Kademe</th><th>Sürüm</th></tr></thead>
        <tbody>{v.raporlar.map((r) => <tr key={r.kimlik}><td data-ad="Rapor No" className="sut-dar"><b>{r.rapor_no}</b></td><td data-ad="Rapor Türü">{r.rapor_turu}</td><td data-ad="Durum" className="sut-dar"><em className={`rozet ${durumRenk(r.durum)}`}>{r.durum}</em>{onaydaMi(r.durum) && <OnayBekleyen kimlik={r.kimlik} />}</td><td data-ad="Kademe" className="sut-dar">{r.durum === 'Kontrolde' && r.kademe_sayisi ? `${(r.kademe ?? 0) + 1} / ${r.kademe_sayisi}` : '—'}</td><td data-ad="Sürüm">{r.onceki_surum ? `Sürüm ${r.surum} (${r.onceki_surum} yerine; ${r.revizyon_nedeni})` : '—'}</td></tr>)}</tbody></STablo></div>}
      {tu && v.firmaRaporu && <div className="not">Firma Raporu {v.firmaRaporu.rapor_no} forma aktarıldı; düzeltmeleriniz kayda geçer. Tahmini Süre: {v.firmaRaporu.tahmini_sure_gun} Gün{v.firmaRaporu.malzeme_ihtiyaci ? ` · Malzeme: ${v.firmaRaporu.malzeme_ihtiyaci}` : ''}</div>}
      {tu && (v.oneri as { fotograflar?: { kimlik: string; ad: string }[] } | null)?.fotograflar?.length ? <div className="not">Firma fotoğrafları (rapora ek): {(v.oneri as unknown as { fotograflar: { kimlik: string; ad: string }[] }).fotograflar.map((x) => x.ad).join(', ')}</div> : null}{/* YG-427 */}
      {/* F2a (CEO 25.12.2026): keşif paketli dosyada LGM Teknik Raporu Teknik Müdür onayıyla kendiliğinden oluşur (SDL-K11); Teknik Uzmanın formu yalnız Ek Teknik Rapor ve garanti incelemesi içindir. */}
      {tu && v.kesifPaketi && <Aciklama>Bu dosyada LGM Teknik Raporu, keşif paketinin Teknik Müdür onayıyla kendiliğinden oluşur. Yeni teknik bilgi için Ek Teknik Rapor Yaz bölümünü kullanınız.</Aciklama>}
      {tu && <>
        <RaporFormu kapali={Boolean(v.kesifPaketi)}>
        <label htmlFor="rp-t">Rapor Türü</label><select id="rp-t" value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value })}>{(v.kesifPaketi ? ['Ek Teknik Rapor', 'Garanti İnceleme Raporu'] : ['İlk Rapor', 'Ek Teknik Rapor', 'Garanti İnceleme Raporu']).map((x) => <option key={x}>{x}</option>)}</select>
        {RAPOR_ALAN.map(([k, ad]) => <div key={k}><label htmlFor={`rp-${k}`}>{ad}</label><textarea id={`rp-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>)}
        <YzOneriler dosya={id} sec={(x) => setF({ ...f, yzOneri: x })} />{f.yzOneri && <Aciklama>Kabul ettiğiniz yapay zekâ taslağı rapora iç kayıt olarak bağlanacak; giden raporda yer almaz.</Aciklama>}{/* YG-1099, YG-1101 */}
        <label htmlFor="rp-ek">Ek İnceleme Gerektiren Alan Var mı?</label><select id="rp-ek" value={f.ekInceleme ?? ''} onChange={(e) => setF({ ...f, ekInceleme: e.target.value })}><option value="">Seçiniz</option><option>Evet</option><option>Hayır</option></select>
        <label htmlFor="rp-bu">Beyan ve Bulgu Uyumu</label><select id="rp-bu" value={f.beyanUyum ?? ''} onChange={(e) => setF({ ...f, beyanUyum: e.target.value })}><option value="">Seçiniz</option>{['Uyumlu', 'Kısmen Uyumlu', 'Uyumsuz'].map((x) => <option key={x}>{x}</option>)}</select>
        {f.beyanUyum && f.beyanUyum !== 'Uyumlu' && <><label htmlFor="rp-ua">Uyumsuzluk Açıklaması</label><textarea id="rp-ua" value={f.uyumAciklamasi ?? ''} onChange={(e) => setF({ ...f, uyumAciklamasi: e.target.value })} /></>}
        {f.ekInceleme === 'Evet' && <><label htmlFor="rp-eka">Ek İnceleme Gerektiren Alan</label><textarea id="rp-eka" value={f.ekIncelemeAlani ?? ''} onChange={(e) => setF({ ...f, ekIncelemeAlani: e.target.value })} /></>}
        {f.tur !== 'Ek Teknik Rapor' && v.raporlar.some((r) => r.rapor_turu === f.tur && ['Reddedildi', 'Geri Çekildi'].includes(r.durum)) && <>{/* YG-711 */}
          <Aciklama>Bu rapor önceki sürümün yerine yazılır. Gözlenen teknik işaretler olduğu gibi yazılır; taraf talebi revizyon nedeni değildir.</Aciklama>
          <label htmlFor="rp-rn">Revizyon Nedeni</label><select id="rp-rn" value={f.revizyonNedeni ?? ''} onChange={(e) => setF({ ...f, revizyonNedeni: e.target.value })}><option value="">Seçiniz</option>{['Kontrol iadesi', 'Yeni teknik bulgu', 'Ölçüm veya yazım hatası'].map((x) => <option key={x}>{x}</option>)}</select>
          <label htmlFor="rp-ra">Revizyon Açıklaması</label><textarea id="rp-ra" value={f.revizyonAciklamasi ?? ''} onChange={(e) => setF({ ...f, revizyonAciklamasi: e.target.value })} /></>}
        <button className="btn2 birincil" onClick={() => yap(istek(`/dosya/${id}/teknik-rapor`, f), 'Rapor kontrole gönderildi.')}>Raporu Kontrole Gönder (Teknik Müdür)</button>
        </RaporFormu>
        <Bolum b="Kartela Önerisi" />
        {kuyruk.some((x) => x.durum === 'Kuyrukta') && <><label htmlFor="ko-kuyruk">Geçici Kalem (Katalog Geliştirme Kuyruğu)</label><select id="ko-kuyruk" value={ko.kuyruk} onChange={(e) => { const q = kuyruk.find((x) => x.kimlik === e.target.value); setKo({ ...ko, kuyruk: e.target.value, ...(q ? { islem: ko.islem || q.aciklama, birim: q.birim } : {}) }); }}><option value="">Bağlamadan öner</option>{kuyruk.filter((x) => x.durum === 'Kuyrukta').map((x) => <option key={x.kimlik} value={x.kimlik}>{x.aciklama} ({x.birim})</option>)}</select></>}
        {([['ana', 'Ana Branş'], ['alt', 'Alt Branş'], ['tali', 'Tali Branş'], ['islem', 'İşlem'], ['birim', 'Birim'], ['maliyet', 'Maliyet (EUR)'], ['gerekce', 'Gerekçe']] as const).map(([k, ad]) => <div key={k}><label htmlFor={`ko-${k}`}>{ad}</label><input id={`ko-${k}`} value={ko[k]} onChange={(e) => setKo({ ...ko, [k]: e.target.value })} /></div>)}
        <button className="btn2 birincil" onClick={() => yap(istek(`/dosya/${id}/kart-onerisi`, { ...ko, kuyruk: ko.kuyruk || undefined, maliyet: sayiOku(ko.maliyet) }), 'Öneri Operasyon Müdürü ve Teknik Müdürün ortak onayına gönderildi.')}>Kart Öner (Operasyon Müdürü ve Teknik Müdür)</button>
      </>}
    </Blok>
  );
}

/** YG-1594: kabul edilmiş üründe şüphe bildirimi (Tedarik Uzmanına acil kart). */
function SupheliBildir({ id, yap }: { id: string; yap: (f: Promise<unknown>, m: string) => unknown }) {
  const [g, setG] = useState(''); const [ac, setAc] = useState(false);
  if (!ac) return <button className="btn2 kucuk hayir" onClick={() => setAc(true)}>Şüpheli Ürün Bildir</button>;
  return <div className="tam"><label htmlFor={`sp-${id}`}>Şüphenin Nedeni</label><input required id={`sp-${id}`} value={g} onChange={(e) => setG(e.target.value)} />
    <button className="btn2 kucuk ertele" disabled={!g.trim()} onClick={() => { yap(istek(`/malzeme-giris/${id}/supheli`, { gerekce: g }), 'Şüpheli ürün Tedarik Uzmanına bildirildi.'); setAc(false); setG(''); }}>Bildir</button></div>;
}

/** EKS-8 (KLT-1): Kritik ve Emniyet işaretli uygunsuzlukta Teknik Müdür, Hukuk, Risk ve Uyum Direktörünün önerdiği kararı onaylar veya gerekçeyle reddeder; ret kararı Genel Müdür Yardımcısına çıkarır. */
function OrtakKararTm({ id, yap }: { id: string; yap: (f: () => Promise<unknown>, tamam?: string) => Promise<void> }) {
  const [ret, setRet] = useState(false); const [g, setG] = useState('');
  if (!ret) return <div className="dugmeler"><button className="btn2 kucuk evet" onClick={() => void yap(() => istek(`/uygunsuzluk/${id}/ortak-karar`, { karar: 'Onayla' }), 'Ortak karar verildi; karar kayda işlendi.')}>Onayla</button><button className="btn2 kucuk hayir cerceve" onClick={() => setRet(true)}>Reddet</button></div>;
  return <><label htmlFor={`okt-${id}`}>Red Gerekçesi</label><textarea required id={`okt-${id}`} rows={2} value={g} onChange={(e) => setG(e.target.value)} />
    <Aciklama>Reddederseniz makamlar ayrışır ve karar Genel Müdür Yardımcısına çıkar.</Aciklama>
    <div className="dugmeler"><button className="btn2 kucuk hayir" disabled={!g.trim()} onClick={() => void yap(() => istek(`/uygunsuzluk/${id}/ortak-karar`, { karar: 'Reddet', gerekce: g }), 'Kararınız kaydedildi; karar Genel Müdür Yardımcısına gönderildi.')}>Reddet</button><button className="btn2 kucuk" onClick={() => setRet(false)}>Vazgeç</button></div></>;
}

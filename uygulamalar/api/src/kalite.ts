import { izYaz } from './denetim.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { anlasmazlikKartiAc, direktorMakami, direktorMakamiDevri, ortakKararDurumu, ortakKararOku, ortakKararYaz, ortakMakamSahipleri } from './kalite_ortak.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri, zinciriDuzelt } from './makam.js';
import { kapanisKapisi } from './saha.js';
import { altNumara } from './sure.js';
import { UUID, sayiGirdi, anahtarla } from './yat.js';
import { gunAy } from './metin.js';
import { pdfUret, type Bolum } from './pdf.js';
import { SIMDI, dosyaAlanYaz, beklemedeIsaretiKayitEkle, esit } from './dosya_arayuz.js';
import { isEmriGuncelle } from './firma_arayuz.js';
import { malzemeGirisKabuluKayitGuncelle } from './tedarik_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * DNT-20d (R01 §9, CEO 19.12.2026): test kaydında hazırlayan, kontrol eden ve karar veren üç ayrı kişidir; kararı Teknik Müdür verir. Teknik Müdür rolünün
 * gerçek sahipleri yalnız hazırlayan ve/veya kontrol eden kişiden ibaretse (önizleme hesabı ve vekâlet vermiş asıl sayılmaz) karar bir üst makama çıkar
 * (zinciriDuzelt, onayMakami silsilesi: Teknik ve Operasyon Direktörü, o da aynı kişiyse Genel Müdür Yardımcısı). Kararı verecek makamın rol kimliği.
 */
export async function testKararMakami(db: Pool | PoolClient, t: { hazirlayan_ref: string | null; kontrol_eden_ref: string | null }): Promise<string> {
  const tm = await rolId(db, 'Teknik Müdür');
  return (await zinciriDuzelt(db, [tm], t.hazirlayan_ref, t.kontrol_eden_ref ? [t.kontrol_eden_ref] : []))[0] ?? tm;
}
/** DNT-20d: kişi test kararını verebilir mi (üç ayrı kişi kuralı ve karar makamının rolü; ETKIN_ROL_ATAMASI: asıl, ikiz görev, yürürlükteki vekâlet). */
export async function testKararVerir(db: Pool | PoolClient, kullanici: string, t: { hazirlayan_ref: string | null; kontrol_eden_ref: string | null }): Promise<{ verir: boolean; makam: string }> {
  const m = await testKararMakami(db, t);
  const makam = (await db.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [m])).rows[0]?.rol_adi as string;
  if (kullanici === t.hazirlayan_ref || kullanici === t.kontrol_eden_ref) return { verir: false, makam };
  return { verir: Boolean((await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a WHERE a.kullanici_ref = $1 AND a.rol_ref = $2 AND a.atama_durumu = 'Aktif' LIMIT 1`, [kullanici, m])).rowCount), makam };
}

type Db = Pool | PoolClient;
const KK = 'Kalite Uzmanı';
/** YG-286: test grubuna (form türüne) göre zorunlu ek alanlar. */
export const TEST_EK_ALANLARI: Record<string, [string, string][]> = {
  'Gövde ve Yapısal': [['personelYetkinligi', 'NDT Personel Yetkinliği']],
  'Tesisat ve Yardımcı': [['testSemasi', 'Test Sınırı ve Şeması'], ['devreStatusu', 'Kapanış ve Devre Statüsü']],
  'Elektrik/Elektronik': [['devreStatusu', 'Kapanış ve Devre Statüsü']], 'Seyir ve Haberleşme': [['devreStatusu', 'Kapanış ve Devre Statüsü']],
  'Makine ve Tahrik': [['denemeProfili', 'Deneme Profili'], ['isletimKisiti', 'İşletim Kısıtı']],
};
const KM = 'Hukuk, Risk ve Uyum Direktörü';

/** YG-283: A sınıfı işte Minör olamaz; emniyeti etkiliyorsa Kritik; hasar önemi Kritik/Yüksek işte en az Majör. */
export function sinifEngeli(sinif: string, kabulSinifi: string | null, hasarOnemi: string | null, emniyet: boolean): string | null {
  if (emniyet && sinif !== 'Kritik') return 'Emniyeti etkileyen uygunsuzluk Kritik sınıfındadır.';
  if (kabulSinifi === 'A' && sinif === 'Minör') return 'A sınıfı işte uygunsuzluk Minör dışında bir sınıfla kaydedilir.';
  if ((hasarOnemi === 'Kritik' || hasarOnemi === 'Yüksek') && (sinif === 'Minör' || sinif === 'Gözlem')) return 'Hasar önemi Kritik veya Yüksek olan işte uygunsuzluk en az Majördür.';
  return null;
}

/** YG-281, V-1115: kalite planı kabul sınıfı hasar önemine göre asgari sınıfın altına indirilemez. Taşıyıcı yapı (gövde), emniyet (yangın) ve ana sistem
 * (makine, tahrik, manevra) branşlı onaylı kalem, Kritik önemli bulgu veya Kritik risk A; Yüksek önem veya risk en az B ister (A en yüksek). */
export const A_SINIFI_BRANSLAR = ['CELIK-01', 'ALUMINYUM-01', 'METAL-01', 'KOMPOZIT-01', 'AHSAP-01', 'YANGIN-01', 'MAKINE-01', 'TAHRIK-01', 'MANEVRA-01'];
export async function asgariKabulSinifi(db: { query: PoolClient['query'] }, dosya: string, risk: string | null): Promise<{ sinif: 'A' | 'B' | null; neden: string | null }> {
  const br = (await db.query(`SELECT DISTINCT split_part(k.kartela_kodu, '.', 1) b FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi t ON t.kimlik = k.teklif_ref WHERE t.dosya_ref = $1 AND k.onay_durumu = 'Onaylandı' AND k.kartela_kodu IS NOT NULL`, [dosya])).rows.map((r) => r.b as string);
  const on = new Set((await db.query(`SELECT DISTINCT hasar_onem_derecesi o FROM bulgu WHERE dosya_ref = $1`, [dosya])).rows.map((r) => r.o as string));
  if (br.some((x) => A_SINIFI_BRANSLAR.includes(x))) return { sinif: 'A', neden: 'taşıyıcı yapı, emniyet veya ana sistem işi' };
  if (on.has('Kritik') || risk === 'Kritik') return { sinif: 'A', neden: 'Kritik önem veya risk' };
  if (on.has('Yüksek') || risk === 'Yüksek') return { sinif: 'B', neden: 'Yüksek önem veya risk' };
  return { sinif: null, neden: null };
}

/** YG-284, YG-395: Minör 120 saat düzeltme, Majör 48 saat düzeltici plan; Kritik ve Emniyette iş derhal durur. */
export function ncrHedefi(sinif: string, simdi = new Date()): Date | null {
  const s = sinif === 'Minör' ? 120 : sinif === 'Majör' ? 48 : null;
  return s === null ? null : new Date(simdi.getTime() + s * 3_600_000);
}

/** YG-389: serbest bırakma onayı kabul sınıfına göre. */
export const SERBEST_ROLLERI: Record<string, string[]> = { A: ['Teknik Müdür', KM], B: ['Teknik Uzman', KK], C: [KK], D: ['Teknik Uzman'] };

/** YG-402: geçerlilik bitişi işlem tarihi + aralık; kabul kararı Hayır ise cihaz kullanılamaz. */
export function cihazGecerli(c: { kalibrasyon_tarihi: Date | string; aralik_ay: number; kabul: boolean; durum?: string; kritik?: boolean; ara_dogrulama_tarihi?: Date | string | null }, simdi = new Date()): boolean {
  if (!c.kabul || c.durum === 'Karantina') return false;
  const b = new Date(c.kalibrasyon_tarihi); b.setMonth(b.getMonth() + c.aralik_ay);
  if (b < simdi) return false;
  // YG-402: kritik cihazda son kalibrasyondan ya da son ara doğrulamadan itibaren 6 ayda bir ara doğrulama gerekir.
  if (c.kritik) { const a = new Date(c.ara_dogrulama_tarihi ?? c.kalibrasyon_tarihi); a.setMonth(a.getMonth() + 6); if (a < simdi) return false; }
  return true;
}

/** YG-373: kapalı alan ve sıcak işte oksijen %19,5–23,5; yanıcı gaz alt patlama sınırının %10'unun altında. */
export function gazUygun(oksijen: number, yanici: number): boolean { return oksijen >= 19.5 && oksijen <= 23.5 && yanici < 10; }

/** YG-288: onarım, ek iş, garanti ve planlı hizmet işinde onaylı plan olmadan iş sahaya serbest bırakılmaz. Keşif ve acil iş plandan önce başlar (V-51). */
export async function planEngeli(db: Db, dosya: string, tur: string): Promise<string | null> {
  if (tur === 'KN' || tur === 'AC') return null;
  return (await db.query(`SELECT 1 FROM kalite_plani WHERE dosya_ref = $1 AND durum = 'Onaylı' LIMIT 1`, [dosya])).rowCount ? null : 'İşe özgü kalite planı onaylanmadan iş sahaya serbest bırakılamaz.';
}

/** YG-391: açık Emniyet işaretli uygunsuzluk sonraki işi ve teslimi durdurur. */
export async function emniyetEngeli(db: Db, dosya: string): Promise<string | null> {
  return (await db.query(`SELECT 1 FROM uygunsuzluk WHERE dosya_ref = $1 AND emniyet_isareti AND statu NOT IN ('Kapalı', 'Geçersiz') LIMIT 1`, [dosya])).rowCount ? 'Açık Emniyet işaretli uygunsuzluk vardır.' : null;
}

/** YG-371, YG-383: ilerleme öncesi kapılar: bekletme noktası serbest bırakılmış, gerekiyorsa geçerli çalışma izni yüklenmiş olmalı. */
export async function ilerlemeEngeli(db: Db, e: { kimlik: string; dosya_ref: string; calisma_izni_gerekli: boolean }, kalem: string | null): Promise<string | null> {
  const em = await emniyetEngeli(db, e.dosya_ref);
  if (em) return em;
  if ((await db.query(`SELECT 1 FROM kontrol_noktasi WHERE is_emri_ref = $1 AND nokta_turu = 'Bekletme' AND serbest_birakma_zamani IS NULL AND ($2::text IS NULL OR kalem IS NULL OR kalem = $2) LIMIT 1`, [e.kimlik, kalem])).rowCount) return 'Bekletme noktası serbest bırakılmadan sonraki adım açılmaz.';
  if (e.calisma_izni_gerekli && !(await db.query(`SELECT 1 FROM calisma_izni_belgesi WHERE is_emri_ref = $1 AND baslangic <= now() AND bitis > now() AND kapanis_zamani IS NULL LIMIT 1`, [e.kimlik])).rowCount) return 'Güvenliğiniz için geçerli çalışma izni belgesi bekleniyor; süresi dolan izni yenilemenizi rica ederiz.';
  return null;
}

/** ZOR-1: kabul engelinin düğmesi (api.ts takılan adım: islem + hedef bölüm kimliği; web SiradakiAdim bolumKimligi ile aynı). */
export function kabulEngeliYonu(hata: string): { islem?: string; hedef?: string } {
  if (hata.includes('gereklili')) return { islem: 'Kalite Planına Git', hedef: 'bolum-kalite-planı' };
  if (hata.includes('uygunsuzluk')) return { islem: 'Uygunsuzluklara Git', hedef: 'bolum-uygunsuzluklar' };
  if (hata.includes('testin')) return { islem: 'Testlere Git', hedef: 'bolum-testler' };
  return {};
}

/** YG-281, YG-287, YG-289: kabul kapısı. Açık Kritik, başarısız son test veya kanıtsız gereklilikte kabul yok; koşullu kabul yalnız Minör açıkta. */
export async function kabulEngeli(db: Db, e: { kimlik: string; dosya_ref: string }, sonuc: string): Promise<string | null> {
  if (sonuc === 'Ret') return null;
  const acik = (await db.query(`SELECT sinif, emniyet_isareti, uygunsuzluk_no no FROM uygunsuzluk WHERE (is_emri_ref = $1 OR (is_emri_ref IS NULL AND dosya_ref = $2)) AND statu NOT IN ('Kapalı', 'Geçersiz')`, [e.kimlik, e.dosya_ref])).rows;
  // ZOR-1: engel iletileri kaydı adıyla söyler (uygunsuzluk no, test, gereklilik); kabulEngeliYonu düğmeyi ilgili bölüme bağlar.
  const nolar = (f: (n: { sinif: string; emniyet_isareti: boolean }) => boolean) => acik.filter(f).map((n) => n.no as string).join(', ');
  if (acik.some((n) => n.sinif === 'Kritik' || n.emniyet_isareti)) return `Kabul için açık Kritik uygunsuzluğun kapanması bekleniyor: ${nolar((n) => n.sinif === 'Kritik' || n.emniyet_isareti)}.`;
  if (acik.some((n) => n.sinif === 'Majör')) return `Koşullu kabul yalnız Minör açık işler için verilir; Majör uygunsuzluk açıktır: ${nolar((n) => n.sinif === 'Majör')}.`;
  if (sonuc === 'Kabul' && acik.some((n) => n.sinif === 'Minör')) return `Açık Minör uygunsuzluk varken yalnız koşullu kabul verilir: ${nolar((n) => n.sinif === 'Minör')}.`;
  // Yenilenmemiş son testler bakılır; yeniden test başarılıysa önceki başarısız kayıt kalır ama kapıyı tutmaz.
  // T3-222: Geçersiz ve Engellendi sonuç da kabulü tutar (test yapılamamış sayılır); Koşullu sonuç yalnız koşullu kabule izin verir.
  const testler = (await db.query(`SELECT t.test_no || ' ' || t.test_grubu || ' (' || CASE WHEN t.sonuc IN ('Başarısız', 'Geçersiz', 'Engellendi', 'Koşullu') AND t.durum = 'Tamamlandı' THEN t.sonuc ELSE t.durum END || ')' ad FROM test_kaydi t WHERE t.dosya_ref = $1 AND ($2::uuid = '00000000-0000-0000-0000-000000000000' OR t.is_emri_ref IS NULL OR t.is_emri_ref = $2) AND (t.sonuc IN ('Başarısız', 'Geçersiz', 'Engellendi') OR (t.sonuc = 'Koşullu' AND ${sonuc === 'Koşullu Kabul' ? 'false' : 'true'}) OR t.durum <> 'Tamamlandı') AND NOT EXISTS (SELECT 1 FROM test_kaydi n WHERE n.onceki_test_ref = t.kimlik AND n.dosya_ref = t.dosya_ref) LIMIT 5` /* DNT-162: nihai kabulde iş emrine bağlı testler de; yeniden test aynı dosyada olmalı */, [e.dosya_ref, e.kimlik])).rows.map((r) => r.ad as string);
  if (testler.length) return `Kabul için olumsuz sonuçlu (Başarısız, Geçersiz, Engellendi${sonuc === 'Koşullu Kabul' ? '' : ', Koşullu'}) veya tamamlanmamış testin yeniden test edilmesi ya da sonuçlanması bekleniyor: ${testler.join(', ')}. Testler bölümünde Yeniden Test Planla deyiniz.`;
  if (sonuc === 'Kabul') {
    const gl = (await db.query(`SELECT coalesce(g.km_no || ' · ', '') || g.gereklilik ad FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1 AND p.durum = 'Onaylı' AND g.durum = 'Açık' ORDER BY g.km_no NULLS LAST LIMIT 10`, [e.dosya_ref])).rows.map((r) => r.ad as string);
    if (gl.length) return `Teknik kabul için ${gl.length} gerekliliğin kanıtı eksik: ${gl.join('; ')}. Kalite Planı bölümünde her gerekliliği doğrulama kanıtına bağlayınız.`;
  }
  const eksik = await isBolgesiFotoEksigi(db, e.kimlik); if (eksik.length) return `Kabul için iş bölgesinin "Sonrası" fotoğrafı bekleniyor: ${eksik.join(', ')}.`;
  return null;
}

/**
 * YG-1452 (PKT-1: iş paketi = iş emri): onarım iş emrinin teklif kalemlerindeki her bölge için "Sonrası" aşamasında geniş ve ölçekli yakın plan
 * fotoğrafı çekilmeden iş emri teknik kabule alınmaz. Bölge karesi "Çekilemedi" ile geçilemez. Teklife bağlı olmayan iş emrinde bölge yoktur.
 */
export async function isBolgesiFotoEksigi(db: Db, isEmri: string): Promise<string[]> {
  const { rows } = await db.query(`SELECT b.bolge_kodu, k.kalem FROM (SELECT DISTINCT s.bolge_kodu, e.dosya_ref FROM is_emri e JOIN fiyat_teklifi_kalemi t ON t.teklif_ref = e.teklif_ref JOIN kapsam_satiri s ON s.kimlik = t.satir_ref
      WHERE e.kimlik = $1 AND e.is_emri_turu IN ('ON', 'EK', 'GR') AND s.bolge_kodu IS NOT NULL) b CROSS JOIN unnest($2::text[]) k(kalem)
    WHERE NOT EXISTS (SELECT 1 FROM gorsel_kanit g WHERE g.dosya_ref = b.dosya_ref AND g.asama = 'Sonrası' AND g.cekim_kalemi = k.kalem AND g.bolge_kodu = b.bolge_kodu AND g.belge_ref IS NOT NULL)
    ORDER BY 1, 2`, [isEmri, ['Bölge – Geniş Plan', 'Bölge – Yakın Plan (Ölçekli)']]);
  return rows.map((r) => `${r.bolge_kodu} ${r.kalem.replace('Bölge – ', '')}`);
}

/** YG-287, YG-290, YG-395: süre işleyici. */
/** YG-1689: her Pazartesi (İstanbul) haftalık uygunsuzluk süre raporu görevi; açık, süresi geçen, 48 saat içinde dolacak ve sınıf dağılımı özetlenir. Haftada bir kez. */
export async function uygunsuzlukHaftalikRapor(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); if (ist.getUTCDay() !== 1) return false;
  const { birKez } = await import('./bildirim.js'); const { haftaAnahtari } = await import('./uyum_tarama.js');
  if (!(await birKez(db, 'uygunsuzluk_haftalik', haftaAnahtari(simdi)))) return false;
  const s = (await db.query(`SELECT count(*)::int acik, count(*) FILTER (WHERE hedef_zamani < $1)::int gecen, count(*) FILTER (WHERE hedef_zamani BETWEEN $1 AND $1::timestamptz + interval '48 hours')::int yaklasan,
      count(*) FILTER (WHERE sinif = 'Kritik')::int kritik, count(*) FILTER (WHERE sinif = 'Majör')::int major, count(*) FILTER (WHERE sinif = 'Minör')::int minor
    FROM uygunsuzluk WHERE statu NOT IN ('Kapalı', 'Geçersiz')`, [simdi])).rows[0];
  const kmy = await rolId(db, 'Kalite Uzmanı'); const sahip = (await rolSahipleri(db, kmy)).length ? kmy : await rolId(db, KM);
  const son = new Date(simdi.getTime() + 8 * 3_600_000);
  await kartAc(db, { tur: 'Haftalık Uygunsuzluk Süre Raporu', kategori: 'gorev', baslik: `${haftaAnahtari(simdi)} · Haftalık Uygunsuzluk Süre Raporu`, ozet: `Açık ${s.acik} (Kritik ${s.kritik}, Majör ${s.major}, Minör ${s.minor}) · Süresi geçen ${s.gecen} · 48 saat içinde dolacak ${s.yaklasan}. Süresi geçenlerde sorumlularla görüşüp gerekirse Kalite Uzmanına iletiniz.`, oncelik: s.gecen ? 'Yüksek' : 'Normal', sahipRol: sahip, sonZaman: son, nesneTuru: 'Uygunsuzluk Haftası', nesneKimligi: haftaAnahtari(simdi) });
  return true;
}

export async function kaliteSureIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  if (await uygunsuzlukHaftalikRapor(db, simdi)) n++;
  n += await (await import('./kalite_disiplin.js')).cozulenKartlariKapat(db, simdi); // DNT-162
  // F5a-B7 (CEO 27.12.2026, A): süresi geçen uygunsuzluk için Direktöre ayrı "Uygunsuzluk Süre Aşımı" kartı açılmaz; uygunsuzluk listede ve haftalık süre raporunda
  // süresi geçmiş görünür, Hukuk, Risk ve Uyum Direktörüne uygunsuzluk başına bir kez bildirim gider.
  for (const u of (await db.query(`SELECT u.kimlik, u.uygunsuzluk_no, u.sinif, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE u.hedef_zamani < $1 AND u.statu NOT IN ('Kapalı', 'Geçersiz') AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Uygunsuzluk Süre Aşımı' AND k.nesne_kimligi = u.kimlik::text)`, [simdi])).rows) {
    if (!(await (await import('./bildirim.js')).birKez(db, 'uygunsuzluk_sure_asimi', u.kimlik))) continue;
    const al = await rolSahipleri(db, await rolId(db, KM));
    if (al.length) await bildir(db, { olay: `uygunsuzluk-sure-asimi:${u.kimlik}`, kullanicilar: al, baslik: `${u.uygunsuzluk_no} · Süre Aşıldı`, ozet: `${u.dosya_no} · ${u.sinif} uygunsuzluğun hedef süresi geçti.`, oncelik: 'Yüksek' }, simdi);
    n++;
  }
  const bugun = new Date(simdi.getTime() + 180 * 60_000).toISOString().slice(0, 10);
  for (const k of (await db.query(`SELECT a.kimlik, a.dosya_ref, d.dosya_sorumlusu_ref FROM kabul_kaydi a JOIN dosya d ON d.kimlik = a.dosya_ref WHERE a.kabul_turu = 'Koşullu Kabul' AND a.kosul_bitis < $1::date AND EXISTS (SELECT 1 FROM acik_is_kalemi p WHERE p.kabul_ref = a.kimlik AND p.kapanis_zamani IS NULL) AND NOT EXISTS (SELECT 1 FROM beklemede_isareti b WHERE b.dosya_ref = a.dosya_ref AND b.neden = 'Koşullu Kabul Süresi Doldu' AND b.kaldirilma_zamani IS NULL)`, [bugun])).rows) {
    await beklemedeIsaretiKayitEkle(db, { dosya_ref: k.dosya_ref, neden: 'Koşullu Kabul Süresi Doldu', sorumlu_ref: k.dosya_sorumlusu_ref, hedef_tarih: bugun, durum_mesaji: 'Açık işler bekleniyor', sayac_durur: false, olusturan_ref: k.dosya_sorumlusu_ref }, []);
    await db.query(`UPDATE acik_is_kalemi SET gecikti = true WHERE kabul_ref = $1 AND kapanis_zamani IS NULL`, [k.kimlik]); n++;
  }
  return n;
}

// YG-1692: Hukuk, Risk ve Uyum Direktörü uzatma talebini onaylarsa koşul süresi bir kez 15 gün uzar.
kapanisKaydet('Koşullu Kabul Uzatma', async (c, k, karar) => {
  if (karar === 'Onayla') { const a = (await c.query(`UPDATE kabul_kaydi SET kosul_bitis = kosul_bitis + 15, uzatildi = true WHERE kimlik = $1 AND kabul_turu = 'Koşullu Kabul' AND NOT uzatildi RETURNING dosya_ref`, [k.nesne_kimligi])).rows[0];
    if (a) await (await import('./dosya_arayuz.js')).beklemedeIsaretiKosulluKaldir(c, a.dosya_ref); } // DNT-162: uzatılan süre dolmadıysa işaret kalkar
});

/**
 * YG-1485: kabul sınıflı planda Kalite Uzmanı atanmamışsa Kalite Uzmanına atama görevi açılır.
 * YG-1687, K9C-K1 (CEO 23.12.2026, A): görev dosyaya Kalite Uzmanı atama iznini (dosya.ata.kalite) taşıyan Hukuk, Risk ve Uyum Direktörüne açılır (R01 izni Uzmandan almıştır; göç 0658 açık kartları taşır);
 * 24 saat, Kritik dosyada 8 saat ve Kritik öncelik. F2a (CEO 25.12.2026): keşif paketinin ortak onayıyla oluşan onaylı planda da aynı görev açılır.
 */
export async function kaliteUzmaniAtamaGorevi(c: PoolClient, p: { dosya_ref: string; dosya_no: string; oncelik: string; kabul_sinifi: string }): Promise<void> {
  if ((await c.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Kalite Uzmanı' AND bitis_zamani IS NULL`, [p.dosya_ref])).rowCount) return;
  // SDL-K3 (CEO 31.12.2026): Kalite Uzmanı kendiliğinden atanır. Aday sırası rolBirSahibi (asıl, vekil, ikiz görev, en erken atama), ardından rolün diğer sahipleri.
  // Atama kuralları (görev ayrılığı: aynı dosyada uygulayan rol, kapasite, yokluk, eğitim, belge) aynen denetlenir; kendini atama yasağı program ataması olduğu için uygulanmaz.
  // "Kalite Uzmanı Ata" kartı yalnız uygun kişi yoksa açılır. Atanan kişiye bilgi bildirimi gider.
  {
    const { rolBirSahibi } = await import('./makam.js'); const { ekipAtamaUygula } = await import('./dosya.js');
    const rol = await rolId(c, 'Kalite Uzmanı'); const ilk = await rolBirSahibi(c, rol);
    const adaylar = [...new Set([ilk, ...(await rolSahipleri(c, rol))].filter((x): x is string => Boolean(x)))];
    for (const aday of adaylar) {
      await c.query('SAVEPOINT sdl_k3');
      const r = await ekipAtamaUygula(c, p.dosya_ref, { kullanici: aday, rol: 'Kalite Uzmanı' }, { kullanici: aday }, false, { ozAtamaSerbest: true }).catch((x: Error) => ({ kod: 500, hata: x.message }));
      if ('hata' in r) { await c.query('ROLLBACK TO SAVEPOINT sdl_k3'); continue; }
      await c.query('RELEASE SAVEPOINT sdl_k3');
      await izYaz(c, { eylem: 'Kalite Uzmanı Kendiliğinden Atandı', nesneTuru: 'Dosya', nesneKimligi: p.dosya_ref, yeni: { kullanici: aday, aday: adaylar.length }, gerekce: 'SDL-K3 (CEO 31.12.2026): görevdeki uygun Kalite Uzmanı program tarafından atandı.', sonuc: 'Başarılı' });
      await bildir(c, { olay: `sdl-k3:${p.dosya_ref}:${aday}`, kullanicilar: [aday], baslik: `${p.dosya_no} · Kalite Uzmanı Olarak Atandınız`, ozet: `${p.kabul_sinifi} sınıfı kalite planı onaylandı.` });
      return;
    }
  }
  const kritik = p.oncelik === 'Kritik';
  await kartAc(c, { tur: 'Kalite Uzmanı Ataması', kategori: 'islem', baslik: `${p.dosya_no} · Kalite Uzmanı Ata`, ozet: `${p.kabul_sinifi} sınıfı kalite planı onaylandı`, oncelik: kritik ? 'Kritik' : 'Yüksek', sonZaman: new Date(Date.now() + (kritik ? 8 : 24) * 3_600_000), sahipRol: await rolId(c, KM), nesneTuru: 'Dosya', nesneKimligi: p.dosya_ref });
}

kapanisKaydet('Kalite Planı', async (c, k, karar) => {
  if (karar === 'Onayla') {
    const p = (await c.query(`UPDATE kalite_plani p SET durum = 'Onaylı' FROM dosya d WHERE p.kimlik = $1 AND d.kimlik = p.dosya_ref RETURNING p.dosya_ref, p.kabul_sinifi, d.dosya_no, d.oncelik`, [k.nesne_kimligi])).rows[0];
    if (p) await c.query(`UPDATE kalite_plani SET durum = 'Yerine Geçti' WHERE dosya_ref = $1 AND durum = 'Onaylı' AND kimlik <> $2`, [p.dosya_ref, k.nesne_kimligi]); // DNT-162: önceki onaylı sürüm geçerliliğini yitirir
    if (p) await kaliteUzmaniAtamaGorevi(c, p);
  }
  else if (karar === 'Reddet') await c.query(`UPDATE kalite_plani SET durum = 'Reddedildi' WHERE kimlik = $1`, [k.nesne_kimligi]);
});

kapanisKapisi(async (db, d) => ((await db.query(`SELECT 1 FROM uygunsuzluk WHERE dosya_ref = $1 AND statu NOT IN ('Kapalı', 'Geçersiz') LIMIT 1`, [d.kimlik])).rowCount ? 'Açık Uygunsuzluk' : null));

/** T3-207: test kontrol ve karar kartı; sahibi dosya ekibindeki ilk uygun kişi (hazırlayan ve kontrol eden hariç), yoksa ilk rol. */
export async function testKartiAcDb(db: Db, test: string, tur: string, ozet: string, roller: string[], haric: (string | null)[]): Promise<void> {
  const t = (await db.query(`SELECT t.test_no, t.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM test_kaydi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [test])).rows[0]; if (!t) return;
  await kartKapat(db, tur, test);
  const kisi = (await db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL AND rol = ANY($2::text[]) AND kullanici_ref <> ALL($3::text[]) ORDER BY array_position($2::text[], rol), olusturma_zamani LIMIT 1`, [t.dosya_ref, roller, haric.filter(Boolean)])).rows[0]?.kullanici_ref as string | undefined;
  await kartAc(db, { tur, kategori: 'gorev', baslik: `${t.test_no} · ${tur}`, ozet, ...(kisi ? { sahipKullanici: kisi } : { sahipRol: await rolId(db, roller[0]!) }), nesneTuru: 'Test', nesneKimligi: test });
}
/** T3-207, T3-221 kurulum eşitlemesi (tekrar çalıştırılabilir): kontrolde ve kararda bekleyen testlere kart, olumsuz sonuçlu ve yenilenmemiş teste Yeniden Test Planla görevi. */
export async function testKartiEsitle(db: Db): Promise<{ kontrol: number; karar: number; yeniden: number }> {
  const n = { kontrol: 0, karar: 0, yeniden: 0 };
  const yok = (tur: string) => `NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = '${tur}' AND k.nesne_kimligi = t.kimlik::text AND k.durum IN ('Bekliyor', 'İade Edildi'))`;
  for (const t of (await db.query(`SELECT t.kimlik, t.hazirlayan_ref, t.sonuc FROM test_kaydi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.durum = 'Kontrolde' AND d.statu = 'Aktif' AND ${yok('Test Kontrolü')}`)).rows) { await testKartiAcDb(db, t.kimlik, 'Test Kontrolü', `Sonuç girildi (${t.sonuc}); hazırlayan dışında teknik veya kalite rolü kontrol eder.`, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Kalite Uzmanı'], [t.hazirlayan_ref]); n.kontrol++; }
  for (const t of (await db.query(`SELECT t.kimlik, t.hazirlayan_ref, t.kontrol_eden_ref, t.sonuc FROM test_kaydi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.durum = 'Kararda' AND d.statu = 'Aktif' AND ${yok('Test Kararı')}`)).rows) { const kv = await testKararVerir(db, '', t); await testKartiAcDb(db, t.kimlik, 'Test Kararı', `Kontrol edildi; sonuç: ${t.sonuc}. ${kv.makam ?? 'Teknik Müdür'} kararı verir.`, [kv.makam ?? 'Teknik Müdür'], [t.hazirlayan_ref, t.kontrol_eden_ref]); n.karar++; }
  for (const t of (await db.query(`SELECT t.kimlik, t.test_no, t.sonuc, t.hazirlayan_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM test_kaydi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.durum = 'Tamamlandı' AND t.sonuc IN ('Başarısız', 'Geçersiz', 'Engellendi') AND d.statu = 'Aktif' AND t.hazirlayan_ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM test_kaydi x WHERE x.onceki_test_ref = t.kimlik) AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Yeniden Test Planla' AND k.nesne_kimligi = t.kimlik::text)`)).rows) {
    await kartAc(db, { tur: 'Yeniden Test Planla', kategori: 'gorev', baslik: `${t.test_no} · Yeniden Test Planla`, ozet: `${t.dosya_no} · Test sonucu ${t.sonuc}; kabul ve teslim bu test yenilenene kadar bekler. Düzeltmeden sonra Testler bölümünde Yeniden Test Planla deyiniz.`, oncelik: 'Yüksek', sahipKullanici: t.hazirlayan_ref, nesneTuru: 'Test', nesneKimligi: t.kimlik }); n.yeniden++; }
  return n;
}
export function kaliteYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2) LIMIT 1`, [k, r])).rowCount);
  const erisim = async (dosya: string, k: string) => UUID.test(dosya) && await dosyaErisimi(b.db, k, dosya);
  const TEKNIK = ['Teknik Uzman', 'Teknik Müdür', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü'];
  const firmam = async (k: string) => (await b.db.query(`SELECT kurulus_ref FROM kurulus_kullanici WHERE kullanici_ref = $1 LIMIT 1`, [k])).rows[0]?.kurulus_ref as string | undefined;

  // YG-288, YG-289: plan Teknik Uzmandan; Teknik Müdür, A sınıfında Teknik Müdür onaylar. Her gereklilik doğrulamaya bağlanır.
  s.post('/dosya/:id/kalite-plani', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sinif?: string; ozet?: string; risk?: string; teknikKaynak?: string; kaynaklar?: string; kontrolDuzeni?: string; kayitTeslim?: string; gerekce?: string; gereklilikler?: { gereklilik?: string; dogrulama?: string }[] };
    if (!(await erisim(id, o.kullanici))) return yok(y);
    if (!(await rolVar(o.kullanici, TEKNIK))) return y.code(403).send({ hata: 'Kalite planını teknik birim hazırlar.' });
    if (!anahtarla(SERBEST_ROLLERI, g.sinif) || !g.ozet?.trim()) return y.code(400).send({ hata: 'Kabul sınıfı ve özet zorunludur.' });
    // YG-648: kapsam (özet) ve risk seviyesi, teknik kaynak zorunlu; sorumluluklar sistemce yazılır; yeni sürüm gerekçe ister.
    if (!['Düşük', 'Orta', 'Yüksek', 'Kritik'].includes(g.risk ?? '')) return y.code(400).send({ hata: 'Risk seviyesini seçiniz: Düşük, Orta, Yüksek, Kritik.' });
    if (!g.teknikKaynak?.trim()) return y.code(400).send({ hata: 'Teknik kaynağı (standart, üretici kılavuzu, klas kuralı) yazınız.' });
    if ((await b.db.query(`SELECT 1 FROM kalite_plani WHERE dosya_ref = $1`, [id])).rowCount && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Yeni sürüm için revizyon gerekçesini yazınız.' });
    { const as = await asgariKabulSinifi(b.db, id, g.risk ?? null); if (as.sinif && g.sinif! > as.sinif) return y.code(400).send({ hata: `Bu dosyada kabul sınıfı en az ${as.sinif} olmalıdır (${as.neden}).` }); } // YG-281
    const satir = g.gereklilikler ?? [];
    if (!satir.length || satir.some((x) => !x.gereklilik?.trim() || !x.dogrulama?.trim())) return y.code(400).send({ hata: 'Her gereklilik en az bir doğrulamaya bağlanır.' });
    return islem(async (c) => {
      const d = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0];
      const surum = (await c.query(`SELECT coalesce(max(surum), -1) + 1 n FROM kalite_plani WHERE dosya_ref = $1`, [id])).rows[0].n; // YG-648: Rev.0
      const onay = 'Teknik Müdür';
      const sor = `Hazırlayan: Teknik Uzman · Onay: ${onay} · Uygulama: Çözüm Ortağı · Saha kontrolü: Saha Koordinatörü · Kanıt ve kayıt: Teknik Uzman`;
      const bos = (x?: string) => x?.trim() || null;
      const p = (await c.query(`INSERT INTO kalite_plani (dosya_ref, surum, kabul_sinifi, ozet, hazirlayan_ref, risk_seviyesi, teknik_kaynak, sorumluluklar, kaynaklar, kontrol_duzeni, kayit_teslim, degisiklik_gerekcesi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING kimlik`,
        [id, surum, g.sinif, g.ozet!.trim(), o.kullanici, g.risk, g.teknikKaynak!.trim(), sor, bos(g.kaynaklar), bos(g.kontrolDuzeni), bos(g.kayitTeslim), bos(g.gerekce)])).rows[0];
      for (const [n, x] of satir.entries()) await c.query(`INSERT INTO gereklilik_satiri (plan_ref, km_no, gereklilik, dogrulama) VALUES ($1,$2,$3,$4)`, [p.kimlik, `KM${String(n + 1).padStart(2, '0')}`, x.gereklilik!.trim(), x.dogrulama!.trim()]); // FR-KLT-015 KMnn
      await kartAc(c, { tur: 'Kalite Planı', baslik: `${d.dosya_no} · Kalite Planı Rev.${surum}`, ozet: `${g.sinif} Sınıfı`, hazirlayan: o.kullanici, zincir: [await rolId(c, 'Teknik Müdür')], nesneTuru: 'Kalite Planı', nesneKimligi: p.kimlik });
      return { kimlik: p.kimlik, surum };
    });
  });
  s.post('/gereklilik/:id/kanit', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belge?: string; durum?: string };
    if (!UUID.test(id)) return yok(y);
    const r = (await b.db.query(`SELECT p.dosya_ref FROM gereklilik_satiri x JOIN kalite_plani p ON p.kimlik = x.plan_ref WHERE x.kimlik = $1`, [id])).rows[0];
    if (!r || !(await erisim(r.dosya_ref, o.kullanici))) return yok(y);
    if (!(await rolVar(o.kullanici, KALITE_TEKNIK))) return y.code(403).send({ hata: 'Gereklilik kanıtını kalite veya teknik rol bağlar.' }); // DNT-162
    { const pd = (await b.db.query(`SELECT p.dosya_ref FROM gereklilik_satiri s JOIN kalite_plani p ON p.kimlik = s.plan_ref WHERE s.kimlik = $1`, [id])).rows[0]?.dosya_ref as string | undefined;
      if (!pd || !(await (await import('./belge.js')).dosyaBelgesiMi(b.db, g.belge, pd))) return y.code(400).send({ hata: 'Dosyaya yüklenmiş kanıt belgesi zorunludur.' }); } // DNT-69
    if (!['Koşullu', 'Karşılandı'].includes(g.durum ?? '')) return y.code(400).send({ hata: 'Durumu seçiniz.' });
    await b.db.query(`UPDATE gereklilik_satiri SET kanit_belge_ref = $2, durum = $3 WHERE kimlik = $1`, [id, g.belge, g.durum]);
    return { durum: g.durum };
  });

  // YG-283, YG-388, YG-390: uygunsuzluk açılır; Kritik veya Emniyette ilgili iş derhal durur.
  s.post('/dosya/:id/uygunsuzluk', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { giris?: string; isEmri?: string; kaynak?: string; yer?: string; olcut?: string; durum?: string; belge?: string; sinif?: string; emniyet?: boolean; yaygin?: boolean; hasarOnemi?: string; yeniHasar?: boolean };
    if (!(await erisim(id, o.kullanici))) return yok(y);
    if (!g.kaynak || !g.yer?.trim() || !g.olcut?.trim() || !g.durum?.trim()) return y.code(400).send({ hata: 'Tespit kaynağı, yer, dayanak ölçüt ve gerçek durum zorunludur.' });
    // YG-298: malzeme giriş kabulünden açılan uygunsuzluğun sorumlusu siparişin tedarikçisidir; tedarikçi portalda görür ve yanıtlar.
    const gk = g.giris && UUID.test(g.giris) ? (await b.db.query(`SELECT m.kimlik, s.kurulus_ref FROM malzeme_giris_kabulu m JOIN tedarik_siparisi s ON s.kimlik = m.siparis_ref WHERE m.kimlik = $1 AND s.dosya_ref = $2`, [g.giris, id])).rows[0] : undefined;
    if (g.giris && !gk) return y.code(400).send({ hata: 'Malzeme giriş kaydı bu dosyada bulunamadı.' });
    const tedarikci = gk?.kurulus_ref as string | undefined;
    if (!(await (await import('./belge.js')).dosyaBelgesiMi(b.db, g.belge, id))) return y.code(400).send({ hata: 'Dosyaya yüklenmiş kanıt zorunludur.' }); // DNT-69
    if (!['Kritik', 'Majör', 'Minör', 'Gözlem'].includes(g.sinif ?? '')) return y.code(400).send({ hata: 'Sınıfı seçiniz.' });
    const e = g.isEmri && UUID.test(g.isEmri) ? (await b.db.query(`SELECT kimlik, kurulus_ref, statu FROM is_emri WHERE kimlik = $1 AND dosya_ref = $2`, [g.isEmri, id])).rows[0] : undefined;
    if (g.isEmri && !e) return y.code(400).send({ hata: 'İş emri bu dosyada değildir.' });
    const p = (await b.db.query(`SELECT kabul_sinifi FROM kalite_plani WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1`, [id])).rows[0];
    const eng = sinifEngeli(g.sinif!, p?.kabul_sinifi ?? null, g.hasarOnemi ?? null, Boolean(g.emniyet));
    if (eng) return y.code(400).send({ hata: eng });
    return islem(async (c) => {
      const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
      const no = await altNumara(c, d.dosya_no, 'NCR');
      const dur = g.sinif === 'Kritik' || Boolean(g.emniyet);
      const r = (await c.query(`INSERT INTO uygunsuzluk (uygunsuzluk_no, dosya_ref, is_emri_ref, tespit_kaynagi, yer_nitelik, dayanak_olcut, gercek_durum, kanit_belge_ref, sinif, yaygin_isareti, emniyet_isareti, hedef_zamani, is_durduruldu, sorumlu_firma_ref, firma_yeni_hasar, acan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING kimlik`, [no, id, e?.kimlik ?? null, g.kaynak, g.yer!.trim(), g.olcut!.trim(), g.durum!.trim(), g.belge, g.sinif, Boolean(g.yaygin), Boolean(g.emniyet), ncrHedefi(g.sinif!), dur && Boolean(e), e?.kurulus_ref ?? tedarikci ?? null, Boolean(g.yeniHasar), o.kullanici])).rows[0];
      if (gk) await malzemeGirisKabuluKayitGuncelle(c, { kimlik: esit(gk.kimlik) }, { uygunsuzluk_ref: r.kimlik }); // YG-298
      // YG-801: kapanmış iş emrine (veya dosyadaki sorumlu firmaya) açılan uygunsuzluk firmanın performans puanını hemen günceller.
      { const sf = e?.kurulus_ref ?? null; const { performansOlayIsle } = await import('./karne.js');
        for (const x of (await c.query(`SELECT is_emri_ref FROM performans_olay_kaydi WHERE ($1::uuid IS NOT NULL AND is_emri_ref = $1) OR ($2::uuid IS NOT NULL AND dosya_ref = $3 AND kurulus_ref = $2)`, [e?.kimlik ?? null, sf, id])).rows) await performansOlayIsle(c, x.is_emri_ref, `Uygunsuzluk ${no}`); }
      if (dur && e && ['Aktif', 'Başlangıç Kontrolünde'].includes(e.statu)) await isEmriGuncelle(c, { kimlik: e.kimlik }, { statu: 'Durduruldu', durdurma_nedeni: `Uygunsuzluk ${no}`, durdurma_onceki_statu: e.statu /* BKD-1 */, guncelleme_zamani: SIMDI });
      // YG-528: Dosya Sorumlusu ve dosyanın Teknik Uzmanları (Kalite Uzmanı da); Kritik veya Emniyet işaretliyse Kalite Uzmanı ve Teknik Müdür. Sistem içi + e-posta, Kritikte SMS.
      const tu = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [id])).rows.map((x) => x.kullanici_ref as string);
      const alici = [d.dosya_sorumlusu_ref, ...tu, ...await rolSahipleri(c, await rolId(c, KK)), ...(dur ? [...await rolSahipleri(c, await rolId(c, KM)), ...await rolSahipleri(c, await rolId(c, 'Teknik Müdür'))] : [])].filter(Boolean);
      await bildir(c, { olay: `ncr:${r.kimlik}`, kullanicilar: alici, baslik: `${no} · ${g.sinif} Uygunsuzluk`, oncelik: dur ? 'Kritik' : 'Normal', eposta: true, sms: dur });
      if (e) { const fk = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [e.kurulus_ref])).rows.map((x) => x.kullanici_ref as string); await bildir(c, { olay: `ncr-firma:${r.kimlik}`, kullanicilar: fk, baslik: `${no} · Uygunsuzluk Yanıtınız Bekleniyor`, oncelik: dur ? 'Kritik' : 'Normal', eposta: true, sms: dur }); }
      return { kimlik: r.kimlik, uygunsuzlukNo: no, isDurduruldu: dur && Boolean(e) };
    });
  });

  const ncr = async (id: string, k: string) => {
    if (!UUID.test(id)) return undefined;
    const n = (await b.db.query(`SELECT * FROM uygunsuzluk WHERE kimlik = $1`, [id])).rows[0];
    return n && (await dosyaErisimi(b.db, k, n.dosya_ref) || (await rolVar(k, ['Hukuk, Risk ve Uyum Direktörü']) && !(await rolSahipleri(b.db, await rolId(b.db, KK))).length)) ? n : undefined; // YG-1688
  };
  // KAT4-T1 (CEO 21.12.2026), KLT-2 iki kuraldır: (a) Direktör yokken Kritik ve Emniyet işaretli kararda Direktör makamının kararını Genel Müdür Yardımcısı verir
  // (kalite_ortak.ts direktorMakami; vekâleten işaretlenir); (b) görevde Kalite Uzmanı yoksa Kalite Uzmanının kararı Hukuk, Risk ve Uyum Direktörüne düşer
  // (YG-1688; bağımsızlık teyidi zorunlu, karar Vekâleten işaretlenir).
  const kontrolYetkisi = async (k: string, son: boolean, teyit: unknown): Promise<{ hata?: string; kod?: number; vekaleten: boolean }> => {
    if (son) { const d = await direktorMakami(b.db, k); return d.yetkili ? { vekaleten: d.vekaleten } : { kod: 403, hata: '', vekaleten: false }; } // KLT-2 (a)
    if (await rolVar(k, [KK])) return { vekaleten: false };
    // R01: eski Kalite Müdürü (doğrudan) ve Kalite Yöneticisi (Uzman yokken vekâleten) yetkileri Hukuk, Risk ve Uyum Direktöründe birleşti; Uzman yokken karar bağımsızlık teyidiyle vekâleten işlenir (YG-1688).
    if (await rolVar(k, [KM]) && (await rolSahipleri(b.db, await rolId(b.db, KK))).length) return { vekaleten: false };
    if (await rolVar(k, [KM]) && !(await rolSahipleri(b.db, await rolId(b.db, KK))).length) {
      if (teyit !== true) return { kod: 400, hata: 'Görevde Kalite Uzmanı bulunmadığından kontrol size düşmüştür; bu işte hazırlayan veya uygulayan olmadığınızı teyit etmeniz (bağımsızlık teyidi) gerekir.', vekaleten: true };
      return { vekaleten: true };
    }
    return { kod: 403, hata: '', vekaleten: false };
  };
  // YG-392, YG-388: tasarrufu Kalite Uzmanı verir; Kritik'te Olduğu Gibi Kabul engelli; son karar Kritik ve Emniyette Hukuk, Risk ve Uyum Direktöründe.
  s.post('/uygunsuzluk/:id/tasarruf', oturumlu, async (i, y) => {
    const o = i.oturum!; const n = await ncr((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { karar?: string; bedel?: string; ihbar?: string; mahsup?: string; bagimsizlikTeyidi?: boolean };
    if (!n) return yok(y);
    const son = n.sinif === 'Kritik' || n.emniyet_isareti;
    const yt = await kontrolYetkisi(o.kullanici, son, g.bagimsizlikTeyidi);
    if (yt.kod) return y.code(yt.kod).send({ hata: yt.hata || (son ? 'Son karar Hukuk, Risk ve Uyum Direktöründedir.' : 'Teknik tasarrufu Kalite Uzmanı verir.') });
    if (!['Olduğu Gibi Kabul', 'Düzeltme', 'Yeniden İşleme', 'Ayırma/Karantina', 'İade/Değişim', 'Ret/Hurda'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    if (n.statu === 'Kapalı') return y.code(409).send({ hata: 'Uygunsuzluk kapalıdır.' }); // DNT-29: kapalı kayıt tasarrufla yeniden açılmaz
    if (g.karar === 'Olduğu Gibi Kabul' && n.sinif === 'Kritik') return y.code(409).send({ hata: 'Kritik sınıfta Olduğu Gibi Kabul dışında bir karar seçmenizi rica ederiz.' });
    if (n.firma_yeni_hasar && (!g.ihbar || !g.mahsup?.trim())) return y.code(400).send({ hata: 'Firma kaynaklı yeni hasarda sorumluluk ihbar tarihi ve mahsup referansı zorunludur.' });
    // EKS-8 (KLT-1): Kritik ve Emniyet işaretlide Direktörün kararı ortak karara öneri olarak yazılır; Teknik Müdür onaylayınca kayda işlenir,
    // reddederse karar Genel Müdür Yardımcısına çıkar. Yeni öneri yeni turdur; üst makam kararı beklenirken yeni öneri verilmez.
    if (son) return islem(async (c) => {
      const u = (await c.query(`SELECT statu, ortak_karar_turu FROM uygunsuzluk WHERE kimlik = $1 FOR UPDATE`, [n.kimlik])).rows[0];
      if (u.statu === 'Kapalı') throw Object.assign(new Error('Uygunsuzluk kapalıdır.'), { statusCode: 409 });
      if ((await ortakKararDurumu(c, 'Kritik Uygunsuzluk Kararı', n.kimlik, u.ortak_karar_turu)).sonuc === 'Üst Makamda') throw Object.assign(new Error('Makamlar farklı karar verdi; karar Genel Müdür Yardımcısındadır.'), { statusCode: 409 });
      const tur = u.ortak_karar_turu + 1;
      await c.query(`UPDATE uygunsuzluk SET ortak_karar_turu = $2, bedel_sorumlusu = $3, sorumluluk_ihbar_tarihi = $4, mahsup_referansi = $5 WHERE kimlik = $1`, [n.kimlik, tur, g.bedel ?? null, g.ihbar ?? null, g.mahsup?.trim() ?? null]);
      await ortakKararYaz(c, { konu: 'Kritik Uygunsuzluk Kararı', nesne: n.kimlik, tur, makam: KM, karar: 'Onayladı', yapan: o.kullanici, onerilen: g.karar, vekaleten: yt.vekaleten });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kritik Uygunsuzluk Kararı Önerildi', nesneTuru: 'Uygunsuzluk', nesneKimligi: n.kimlik, yeni: { makam: KM, tasarruf: g.karar, tur, vekaleten: yt.vekaleten || undefined }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      const d = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [n.dosya_ref])).rows[0];
      await bildir(c, { olay: `ncr-oneri:${n.kimlik}:${tur}`, kullanicilar: (await ortakMakamSahipleri(c, n.dosya_ref, 'Teknik Müdür')).filter((x) => x !== o.kullanici), baslik: `${n.uygunsuzluk_no} · Kritik Uygunsuzluk Kararı Onayınızı Bekliyor`, ozet: `${d.dosya_no} · Hukuk, Risk ve Uyum Direktörü: ${g.karar}`, oncelik: 'Kritik', eposta: true });
      return { statu: n.statu, vekaleten: yt.vekaleten, ortakKarar: 'Teknik Müdür onayı bekleniyor' };
    });
    if (!(await b.db.query(`UPDATE uygunsuzluk SET tasarruf_karari = $2, tasarruf_onaylayan_ref = $3, bedel_sorumlusu = $4, sorumluluk_ihbar_tarihi = $5, mahsup_referansi = $6, statu = 'İşlemde', tasarruf_vekaleten = $7 WHERE kimlik = $1 AND statu <> 'Kapalı'`, [n.kimlik, g.karar, o.kullanici, g.bedel ?? null, g.ihbar ?? null, g.mahsup?.trim() ?? null, yt.vekaleten])).rowCount) return y.code(409).send({ hata: 'Uygunsuzluk kapalıdır.' });
    if (yt.vekaleten) await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Vekâleten Teknik Tasarruf', nesneTuru: 'Uygunsuzluk', nesneKimligi: n.kimlik, yeni: { karar: g.karar, bagimsizlikTeyidi: true }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { statu: 'İşlemde', vekaleten: yt.vekaleten };
  });
  // YG-285: kişiye veya yalnız dikkatsizliğe dayalı kök neden kabul edilmez.
  s.post('/uygunsuzluk/:id/kok-neden', oturumlu, async (i, y) => {
    const o = i.oturum!; const n = await ncr((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as Record<string, string | undefined>;
    if (!n) return yok(y);
    if (!(await rolVar(o.kullanici, KALITE_TEKNIK))) return y.code(403).send({ hata: 'Kök neden analizini kalite veya teknik rol yapar.' }); // DNT-162
    { const AD: Record<string, string> = { problem: 'Problem Tanımı', dogrudan: 'Doğrudan Neden', katki: 'Katkı Faktörleri', bariyer: 'Bariyer Analizi', kokNeden: 'Kök Neden', tekrar: 'Tekrar Olasılığı' }; const eksik = Object.keys(AD).filter((a) => !g[a]?.trim()).map((a) => AD[a]!); if (eksik.length) return y.code(400).send({ hata: `Kök neden analizinde eksik: ${eksik.join(', ')}.`, eksik }); } // ZOR-1
    if (/^\s*(dikkatsizlik|ihmal|personel hatası|kişi hatası)\s*\.?\s*$/i.test(g.kokNeden!)) return y.code(400).send({ hata: 'Kök nedeni kişi yerine süreç ve sistem etkenleriyle yazmanızı rica ederiz.' });
    const r = (await b.db.query(`INSERT INTO kok_neden_analizi (uygunsuzluk_ref, problem_tanimi, dogrudan_neden, katki_faktorleri, bariyer_analizi, kok_neden, tekrar_olasiligi, analist_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [n.kimlik, g.problem, g.dogrudan, g.katki, g.bariyer, g.kokNeden, g.tekrar, o.kullanici])).rows[0];
    await b.db.query(`UPDATE uygunsuzluk SET kok_neden_ref = $2 WHERE kimlik = $1`, [n.kimlik, r.kimlik]);
    return { kimlik: r.kimlik };
  });
  s.post('/kok-neden/:id/faaliyet', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; aciklama?: string; sorumlu?: string; hedef?: string; gosterge?: string; izleme?: number };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT u.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM kok_neden_analizi a JOIN uygunsuzluk u ON u.kimlik = a.uygunsuzluk_ref JOIN dosya d ON d.kimlik = u.dosya_ref WHERE a.kimlik = $1`, [id])).rows[0];
    if (!k || !(await erisim(k.dosya_ref, o.kullanici))) return yok(y);
    if (!['Düzeltme', 'Düzeltici faaliyet', 'Önleyici faaliyet'].includes(g.tur ?? '') || !g.aciklama?.trim() || !g.sorumlu || !g.hedef || !g.gosterge?.trim() || !(Number(g.izleme) > 0)) return y.code(400).send({ hata: 'Tür, açıklama, sorumlu, hedef tarih, etkinlik göstergesi ve izleme süresi zorunludur.' });
    return islem(async (c) => {
      const no = await altNumara(c, k.dosya_no, 'DF');
      const r = (await c.query(`INSERT INTO duzeltici_faaliyet (eylem_no, kok_neden_ref, eylem_turu, aciklama, sorumlu_ref, hedef_tarih, etkinlik_gostergesi, izleme_gun) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [no, id, g.tur, g.aciklama!.trim(), g.sorumlu, g.hedef, g.gosterge!.trim(), g.izleme])).rows[0];
      return { kimlik: r.kimlik, eylemNo: no };
    });
  });
  // YG-285: Etkisiz ise faaliyet sistemce yeniden açılır.
  s.post('/faaliyet/:id/etkinlik', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; kanit?: string };
    if (!UUID.test(id)) return yok(y);
    // DNT-162: faaliyet dosyaya erişimle açılır; kanıt o dosyanın belgesi olmalı; kapalı (Etkili) faaliyet yeniden değerlendirilmez.
    const f = (await b.db.query(`SELECT a.uygunsuzluk_ref, u.dosya_ref FROM duzeltici_faaliyet f JOIN kok_neden_analizi a ON a.kimlik = f.kok_neden_ref JOIN uygunsuzluk u ON u.kimlik = a.uygunsuzluk_ref WHERE f.kimlik = $1`, [id])).rows[0];
    if (!f || !(await erisim(f.dosya_ref, o.kullanici))) return yok(y);
    if (!(await rolVar(o.kullanici, [KK, KM]))) return y.code(403).send({ hata: 'Etkinliği Kalite birimi doğrular.' });
    if (!['Etkili', 'Etkisiz'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Sonucu seçmenizi rica ederiz.' });
    if (!g.kanit || !UUID.test(g.kanit)) return y.code(400).send({ hata: 'Tamamlanma kanıtı zorunludur.' });
    if (!(await (await import('./belge.js')).dosyaBelgesiMi(b.db, g.kanit, f.dosya_ref))) return y.code(400).send({ hata: 'Tamamlanma kanıtı bu dosyaya yüklenmiş bir belge olmalıdır.' });
    const r = await b.db.query(`UPDATE duzeltici_faaliyet SET etkinlik_sonucu = $2, tamamlanma_kaniti_ref = $3, tamamlanma_tarihi = CASE WHEN $2::text = 'Etkili' THEN current_date END, statu = CASE WHEN $2::text = 'Etkili' THEN 'Kapalı' ELSE 'Açık' END, yeniden_acilma = yeniden_acilma + CASE WHEN $2::text = 'Etkisiz' THEN 1 ELSE 0 END WHERE kimlik = $1 AND statu <> 'Kapalı' RETURNING statu`, [id, g.sonuc, g.kanit]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Faaliyet kapanmıştır; yeniden değerlendirilmez.' });
    if (g.sonuc === 'Etkisiz') await (await import('./risk_kalite.js')).kapsamliKokNedenGorevi(b.db, f.uygunsuzluk_ref, 'Düzeltici faaliyet etkisiz bulundu'); // YG-1693
    return { statu: r.rows[0].statu };
  });
  // YG-284, YG-393: Kalite Uzmanı düzeltmeyi doğrular; yalnız imza veya fotoğrafla kapanmaz; Majör, Kritik, yaygın veya tekrarlayanda kök neden; kapanınca durdurulan iş yeniden açılır.
  s.post('/uygunsuzluk/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const n = await ncr((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { sonuc?: string; kanit?: string; bagimsizlikTeyidi?: boolean };
    if (!n) return yok(y);
    const son = n.sinif === 'Kritik' || n.emniyet_isareti;
    const yt = await kontrolYetkisi(o.kullanici, son, g.bagimsizlikTeyidi);
    if (yt.kod) return y.code(yt.kod).send({ hata: yt.hata || (son ? 'Kritik ve Emniyet işaretlide son karar Hukuk, Risk ve Uyum Direktöründedir.' : 'Uygunsuzluğu Kalite Uzmanı kapatır.') });
    if (n.statu === 'Kapalı') return y.code(409).send({ hata: 'Uygunsuzluk kapalıdır.' });
    if (n.sinif !== 'Gözlem' && !n.tasarruf_karari) return y.code(409).send({ hata: 'Teknik tasarruf kararı verilmemiştir.' });
    if (!['Uygun', 'Koşullu uygun', 'Ek düzeltme', 'Ret'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Yeniden kontrol sonucunu seçiniz.' });
    if (g.sonuc !== 'Uygun') { if (!(await b.db.query(`UPDATE uygunsuzluk SET yeniden_kontrol_sonucu = $2, statu = 'İşlemde' WHERE kimlik = $1 AND statu <> 'Kapalı'`, [n.kimlik, g.sonuc])).rowCount) return y.code(409).send({ hata: 'Uygunsuzluk kapalıdır.' }); return { statu: 'İşlemde' }; } // DNT-29
    if (!g.kanit || !UUID.test(g.kanit)) return y.code(400).send({ hata: 'Kapanış kanıtı zorunludur.' });
    if (!(await (await import('./belge.js')).dosyaBelgesiMi(b.db, g.kanit, n.dosya_ref))) return y.code(400).send({ hata: 'Kapanış kanıtı bu dosyaya yüklenmiş bir belge olmalıdır.' }); // DNT-162
    if (g.kanit === n.kanit_belge_ref) return y.code(400).send({ hata: 'Tespit kanıtı kapanış kanıtı yerine geçmemektedir; kapanış kanıtını ayrıca yüklemenizi rica ederiz.' });
    const tekrar = Boolean(n.sorumlu_firma_ref) && Boolean((await b.db.query(`SELECT 1 FROM uygunsuzluk WHERE sorumlu_firma_ref = $1 AND dayanak_olcut = $2 AND kimlik <> $3 LIMIT 1`, [n.sorumlu_firma_ref, n.dayanak_olcut, n.kimlik])).rowCount);
    if ((n.sinif === 'Kritik' || n.sinif === 'Majör' || n.yaygin_isareti || tekrar) && !n.kok_neden_ref) return y.code(409).send({ hata: 'Kapanış için Kök neden analizi bekleniyor.' });
    return islem(async (c) => {
      if (!(await c.query(`UPDATE uygunsuzluk SET yeniden_kontrol_sonucu = 'Uygun', kapanis_kaniti_ref = $2, kapanis_yetkilisi_ref = $3, statu = 'Kapalı', kapanis_zamani = now(), kapanis_vekaleten = $4 WHERE kimlik = $1 AND statu <> 'Kapalı'`, [n.kimlik, g.kanit, o.kullanici, yt.vekaleten])).rowCount) throw Object.assign(new Error('Uygunsuzluk kapalıdır.'), { statusCode: 409 }); // DNT-29
      await kartKapat(c, 'Uygunsuzluk Süre Aşımı', n.kimlik); // DNT-162
      if (yt.vekaleten) await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Vekâleten Uygunsuzluk Kapanışı', nesneTuru: 'Uygunsuzluk', nesneKimligi: n.kimlik, yeni: { bagimsizlikTeyidi: true }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id }); // YG-1688
      // YG-262: emniyet işaretli uygunsuzlukla duran işi yalnız Teknik Müdür yeniden başlatır.
      // BKD-1 A (CEO 31.12.2026): iş durdurmadan önceki statüye döner (Başlangıç Kontrolünde durduysa oraya).
      if (n.is_durduruldu && n.is_emri_ref && !n.emniyet_isareti && (await c.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND statu = 'Durduruldu' AND durdurma_nedeni = $2`, [n.is_emri_ref, `Uygunsuzluk ${n.uygunsuzluk_no}`])).rowCount) await (await import('./saha_kayit.js')).durdurmayiKaldir(c, n.is_emri_ref, o.kullanici);
      return { statu: 'Kapalı' };
    });
  });
  // YG-292, YG-388: firma yalnız kendi uygunsuzluğunu görür ve yanıtlar.
  s.get('/firma-portal/uygunsuzluklar', oturumlu, async (i) => {
    const f = await firmam(i.oturum!.kullanici);
    if (!f) return [];
    return (await b.db.query(`SELECT kimlik, uygunsuzluk_no, sinif, emniyet_isareti, yer_nitelik, dayanak_olcut, gercek_durum, hedef_zamani, statu, firma_yaniti FROM uygunsuzluk WHERE sorumlu_firma_ref = $1 ORDER BY olusturma_zamani DESC`, [f])).rows;
  });
  s.post('/firma-portal/uygunsuzluk/:id/yanit', oturumlu, async (i, y) => {
    const f = await firmam(i.oturum!.kullanici); const { id } = i.params as { id: string }; const { yanit } = (i.body ?? {}) as { yanit?: string };
    if (!f || !UUID.test(id)) return yok(y);
    if (!yanit?.trim()) return y.code(400).send({ hata: 'Yanıt zorunludur.' });
    const r = await b.db.query(`UPDATE uygunsuzluk SET firma_yaniti = $3, statu = CASE WHEN statu = 'Açık' THEN 'İşlemde' ELSE statu END WHERE kimlik = $1 AND sorumlu_firma_ref = $2 AND statu <> 'Kapalı'`, [id, f, yanit.trim()]);
    if (!r.rowCount) return yok(y);
    return { tamam: true };
  });

  // YG-315, YG-383, YG-389: kontrol noktası KPnn; davet en az 24 saat, eksper veya klas 48 saat, Kritik dosyada süre aranmaz.
  s.post('/is-emri/:id/kontrol-noktasi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; kalem?: string; ozellik?: string; olcut?: string; zaman?: string; eksperKlas?: boolean; davetliler?: string };
    if (!UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT e.is_emri_no, e.dosya_ref, d.oncelik FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1`, [id])).rows[0];
    if (!e || !(await erisim(e.dosya_ref, o.kullanici))) return yok(y);
    if (!['Bekletme', 'Tanıklık', 'Belge İnceleme', 'Gözetim', 'Uygulayıcı Öz Kontrolü', 'Bağımsız Doğrulama'].includes(g.tur ?? '') || !g.ozellik?.trim() || !g.olcut?.trim() || !g.zaman) return y.code(400).send({ hata: 'Tür, kontrol özelliği, kabul ölçütü ve zaman zorunludur.' });
    if (/^\s*uygun görüldü\s*\.?\s*$/i.test(g.olcut)) return y.code(400).send({ hata: 'Ölçülebilir kabul ölçütü yazınız.' });
    if (['Bekletme', 'Tanıklık'].includes(g.tur!) && !g.davetliler?.trim()) return y.code(400).send({ hata: 'Davet edilen tarafları yazınız.' }); // YG-329
    const saat = (new Date(g.zaman).getTime() - Date.now()) / 3_600_000;
    if (e.oncelik !== 'Kritik' && ['Bekletme', 'Tanıklık'].includes(g.tur!) && saat < (g.eksperKlas ? 48 : 24)) return y.code(400).send({ hata: `Davet en az ${g.eksperKlas ? 48 : 24} saat önce yapılır.` });
    if (e.oncelik === 'Kritik' && ['Bekletme', 'Tanıklık'].includes(g.tur!) && saat < 2) return y.code(400).send({ hata: 'Kritik öncelikli dosyada davet en az 2 saat önce yapılır.' }); // YG-553
    return islem(async (c) => {
      const no = await altNumara(c, e.is_emri_no, 'KP');
      const davetli = ['Bekletme', 'Tanıklık'].includes(g.tur!);
      const r = (await c.query(`INSERT INTO kontrol_noktasi (kontrol_noktasi_no, is_emri_ref, kalem, nokta_turu, kontrol_ozelligi, kabul_olcutu, planlanan_zaman, eksper_klas, olusturan_ref, davet_edilenler, davet_kanali) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING kimlik`, [no, id, g.kalem ?? null, g.tur, g.ozellik!.trim(), g.olcut!.trim(), g.zaman, Boolean(g.eksperKlas), o.kullanici, davetli ? g.davetliler!.trim().slice(0, 2000) : null, davetli ? ['YATONET 360 bildirimi', 'SMS', 'E-posta'] : []])).rows[0];
      // YG-553: tanıklık ve bekletme noktası daveti dosya ekibine ve firmaya sistem içi, SMS ve e-postayla gider.
      if (['Bekletme', 'Tanıklık'].includes(g.tur!)) {
        const al = [...(await c.query(`SELECT DISTINCT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [e.dosya_ref])).rows.map((x) => x.kullanici_ref as string),
          ...(await c.query(`SELECT u.kullanici_ref FROM is_emri x JOIN kurulus_kullanici u ON u.kurulus_ref = x.kurulus_ref WHERE x.kimlik = $1`, [id])).rows.map((x) => x.kullanici_ref as string),
          ...(g.eksperKlas ? await (await import('./eksper.js')).dosyaEksperleri(c, e.dosya_ref) : [])].filter((x) => x !== o.kullanici);
        const zm = new Date(g.zaman!).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
        await bildir(c, { olay: `tanıklık-davet:${r.kimlik}`, kullanicilar: al, baslik: `${no} · ${g.tur} Noktası Daveti`, ozet: `${e.is_emri_no} · ${g.ozellik!.trim()} · ${zm}`, eposta: true, sms: true, oncelik: e.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek' });
      }
      return { kimlik: r.kimlik, no };
    });
  });
  s.post('/kontrol-noktasi/:id/sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; katilim?: string; kanit?: string; bagimsizlikTeyidi?: boolean };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT n.*, e.dosya_ref, e.kabul_sinifi FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref WHERE n.kimlik = $1`, [id])).rows[0];
    if (!k || !(await erisim(k.dosya_ref, o.kullanici))) return yok(y);
    if (!['Uygun', 'Koşullu uygun', 'Düzeltme gerekli', 'Reddedildi'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Sonucu seçmenizi rica ederiz.' });
    if (!g.kanit || !UUID.test(g.kanit)) return y.code(400).send({ hata: 'Kanıt zorunludur.' });
    if (g.katilim != null && !KATILIM.includes(g.katilim)) return y.code(400).send({ hata: 'Davetli katılımını listeden seçiniz.' }); // DNT-162
    if (k.serbest_birakma_zamani) return y.code(409).send({ hata: 'Kontrol noktası serbest bırakılmıştır.' });
    if (k.onaya_gonderme_zamani) return y.code(409).send({ hata: 'Kontrol noktası onaydadır; Teknik Müdür ve Hukuk, Risk ve Uyum Direktörünün kararı veya iadesi bekleniyor.' }); // DNT-162
    // YG-553: davetli katılmadıysa planlanan zamandan 2 saat sonra fotoğraf ve video kanıtıyla ilerlenir.
    if (g.katilim === 'Katılmadı – kanıtla ilerlendi' && ['Bekletme', 'Tanıklık'].includes(k.nokta_turu) && Date.now() < new Date(k.planlanan_zaman).getTime() + 2 * 3_600_000) return y.code(409).send({ hata: 'Davetli katılmadığında planlanan zamandan 2 saat sonra fotoğraf ve video kanıtıyla ilerlenir.' });
    const p = (await b.db.query(`SELECT kabul_sinifi FROM kalite_plani WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1`, [k.dosya_ref])).rows[0];
    const sinif = k.kabul_sinifi ?? p?.kabul_sinifi ?? 'D';
    // DNT-162 (YG-1686): A sınıfında olumsuz sonucu (Düzeltme gerekli, Reddedildi) noktayı kontrol eden Kalite Uzmanı kaydeder; olumlu sonuç onaya gönderilir.
    const gereken = sinif === 'A' && !['Uygun', 'Koşullu uygun'].includes(g.sonuc!) ? [...SERBEST_ROLLERI.A!, KK] : SERBEST_ROLLERI[sinif]!;
    const benimRol = (await b.db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2)`, [o.kullanici, gereken])).rows.map((r) => r.rol_adi as string);
    // YG-1688, V-1125: görevde Kalite Uzmanı yokken Kalite Uzmanının payına düşen serbest bırakma Hukuk, Risk ve Uyum Direktörüne vekâleten düşer; bağımsızlık teyidi zorunludur.
    let vekaleten = false;
    if (gereken.includes(KK) && !benimRol.includes(KK)) { const yt = await kontrolYetkisi(o.kullanici, false, g.bagimsizlikTeyidi); if (yt.vekaleten) { if (yt.hata) return y.code(yt.kod!).send({ hata: yt.hata }); benimRol.push(KK); vekaleten = true; } }
    if (!benimRol.length) return y.code(403).send({ hata: `Bu noktayı ${gereken.join(' ve ')} serbest bırakır.` });
    if ((k.kabul_sinifi ?? p?.kabul_sinifi) === 'A' && (g.sonuc === 'Uygun' || g.sonuc === 'Koşullu uygun')) return y.code(409).send({ hata: 'A sınıfında serbest bırakma, Kalite Uzmanının "Onaya Gönder" adımından sonra Teknik Müdür ve Kalite Uzmanının "Serbest Bırak" kararıyla verilir.' }); // YG-1686
    if ((await b.db.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND teknik_kabul_eden_ref = $2`, [k.is_emri_ref, o.kullanici])).rowCount) return y.code(403).send({ hata: 'Görev ayrılığı gereği kalite kontrolünün, teknik kabulü veren dışında bir kişi tarafından doğrulanmasını rica ederiz.' }); // YG-1037
    // YG-382: kanıt dosyaya bağlı olmalı; incelenen yürürlükteki sürüm ve kullanılan ölçüt sonuçla birlikte kaydedilir.
    const ks = (await b.db.query(`SELECT s.kimlik FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik WHERE e.kimlik = $1 AND e.bag_turu IN ('Dosya', 'İş Emri') AND (e.bag_kimligi = $2::text OR e.bag_kimligi = $3::text) AND s.durum NOT IN ('İptal', 'Karantina', 'Yerine Geçti', 'Arşiv') ORDER BY s.surum_no DESC LIMIT 1`, [g.kanit, k.dosya_ref, k.is_emri_ref])).rows[0];
    if (!ks) return y.code(400).send({ hata: 'Kanıt bu dosyaya veya iş emrine yüklenmiş geçerli bir belge olmalıdır.' });
    await b.db.query(`UPDATE kontrol_noktasi SET kanit_surum_ref = $2, kullanilan_olcut = $3 WHERE kimlik = $1`, [id, ks.kimlik, k.kabul_olcutu]);
    await b.db.query(`UPDATE kontrol_noktasi SET dogrulayanlar = array_append(dogrulayanlar, $2) WHERE kimlik = $1 AND NOT ($2 = ANY(dogrulayanlar))`, [id, o.kullanici]);
    if (g.sonuc !== 'Uygun' && g.sonuc !== 'Koşullu uygun') {
      if (!(await b.db.query(`UPDATE kontrol_noktasi SET sonuc = $2, kanit_belge_ref = $3, katilim_durumu = $4 WHERE kimlik = $1 AND serbest_birakma_zamani IS NULL`, [id, g.sonuc, g.kanit, g.katilim ?? null])).rowCount) return y.code(409).send({ hata: 'Kontrol noktası serbest bırakılmıştır.' }); // DNT-79
      // YG-383: olumsuz sonuçta uygunsuzluk kendiliğinden açılır (Reddedildi Majör; Düzeltme gerekli Minör, A sınıfında Majör); Kalite Uzmanı tasarrufta değerlendirir.
      if (!k.uygunsuzluk_ref) await islem(async (c) => {
        if ((await c.query(`SELECT uygunsuzluk_ref FROM kontrol_noktasi WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0]?.uygunsuzluk_ref) return; // DNT-79: eşzamanlı ikinci olumsuz sonuç ikinci uygunsuzluk açmaz
        const e = (await c.query(`SELECT e.kurulus_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1`, [k.is_emri_ref])).rows[0];
        const sinif = g.sonuc === 'Reddedildi' || (k.kabul_sinifi ?? p?.kabul_sinifi) === 'A' ? 'Majör' : 'Minör';
        const no = await altNumara(c, e.dosya_no, 'NCR');
        const n = (await c.query(`INSERT INTO uygunsuzluk (uygunsuzluk_no, dosya_ref, is_emri_ref, tespit_kaynagi, yer_nitelik, dayanak_olcut, gercek_durum, kanit_belge_ref, sinif, hedef_zamani, sorumlu_firma_ref, acan_ref) VALUES ($1,$2,$3,'Ara kontrol',$4,$5,$6,$7,$8,$9,$10,$11) RETURNING kimlik`,
          [no, k.dosya_ref, k.is_emri_ref, `${k.kontrol_noktasi_no}${k.kalem ? ` · ${k.kalem}` : ''}`, k.kabul_olcutu, `Kontrol noktası sonucu: ${g.sonuc}`, g.kanit, sinif, ncrHedefi(sinif), e.kurulus_ref, o.kullanici])).rows[0];
        await c.query(`UPDATE kontrol_noktasi SET uygunsuzluk_ref = $2 WHERE kimlik = $1`, [id, n.kimlik]);
        await bildir(c, { olay: `ncr:${n.kimlik}`, kullanicilar: [e.dosya_sorumlusu_ref, ...await rolSahipleri(c, await rolId(c, KK))].filter(Boolean), baslik: `${no} · ${sinif} Uygunsuzluk`, oncelik: 'Normal' });
        const fk = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [e.kurulus_ref])).rows.map((x) => x.kullanici_ref as string);
        await bildir(c, { olay: `ncr-firma:${n.kimlik}`, kullanicilar: fk, baslik: `${no} · Uygunsuzluk Yanıtınız Bekleniyor`, oncelik: 'Normal' });
      }); return { sonuc: g.sonuc, serbest: false, uygunsuzlukGerekli: true }; }
    // DNT-79: onaylar satır kilidiyle yeniden okunur; eşzamanlı iki makamın onayı birbirini silmez.
    const kr = await islem(async (c) => {
      const t = (await c.query(`SELECT onaylar, serbest_birakma_zamani FROM kontrol_noktasi WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (t.serbest_birakma_zamani) return null;
      const onay = [...new Set([...(t.onaylar as string[]), ...benimRol])];
      const tam = gereken.every((r) => onay.includes(r));
      await c.query(`UPDATE kontrol_noktasi SET sonuc = $2, kanit_belge_ref = $3, katilim_durumu = $4, onaylar = $5, serbest_birakma_zamani = CASE WHEN $6::boolean THEN now() END WHERE kimlik = $1`, [id, g.sonuc, g.kanit, g.katilim ?? null, JSON.stringify(onay), tam]);
      return { onay, tam };
    });
    if (!kr) return y.code(409).send({ hata: 'Kontrol noktası serbest bırakılmıştır.' });
    const { onay, tam } = kr;
    if (vekaleten) { await b.db.query(`UPDATE kontrol_noktasi SET vekaleten = true WHERE kimlik = $1`, [id]); await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kontrol Noktası Serbest Bırakma (Vekâleten)', nesneTuru: 'Kontrol Noktası', nesneKimligi: id, yeni: { sonuc: g.sonuc, bagimsizlikTeyidi: true }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id }); }
    return { sonuc: g.sonuc, serbest: tam, bekleyen: gereken.filter((r) => !onay.includes(r)), vekaleten };
  });

  // YG-1686: A sınıfında Kalite Uzmanı olumlu sonucu kanıtla "Onaya Gönder" ile Teknik Müdür ve Kalite Uzmanına sunar; ikisi de "Serbest Bırak" deyince nokta serbest kalır,
  // biri "Gerekçeyle İade Et" derse karar Kalite Uzmanına döner. Olumsuz sonuç (uygunsuzluk açan) /sonuc ile kaydedilir.
  const aNoktasi = async (id: string, k: string) => {
    if (!UUID.test(id)) return undefined;
    const n = (await b.db.query(`SELECT n.*, e.dosya_ref, e.is_emri_no, e.teknik_kabul_eden_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, coalesce(e.kabul_sinifi, (SELECT p.kabul_sinifi FROM kalite_plani p WHERE p.dosya_ref = e.dosya_ref AND p.durum = 'Onaylı' ORDER BY p.surum DESC LIMIT 1)) AS sinif
      FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.kimlik = $1`, [id])).rows[0];
    return n && await erisim(n.dosya_ref, k) ? n : undefined;
  };
  /** Dosyaya atanmış Teknik Müdür (yoksa tüm Teknik Müdürler) ve Kalite Uzmanı. */
  const serbestMakamlari = (c: Db, dosya: string) => ortakMakamSahipleri(c, dosya); // KLT-2 (a): Direktör yokken Genel Müdür Yardımcısı dahil
  const A_MAKAM = ['Teknik Müdür', KM];
  /** A sınıfı noktada kişinin karar verebildiği makamlar; Direktör yokken Genel Müdür Yardımcısı Direktör makamında vekâleten karar verir (KLT-2 (a)). */
  const aMakamlarim = async (db: Db, k: string): Promise<{ roller: string[]; vekaleten: boolean }> => {
    const roller = (await db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2)`, [k, A_MAKAM])).rows.map((r) => r.rol_adi as string);
    const d = roller.includes(KM) ? null : await direktorMakami(db, k);
    if (d?.yetkili) roller.push(KM);
    return { roller, vekaleten: Boolean(d?.vekaleten) };
  };
  // EKS8-T7 (CEO 20.12.2026): onaya gönderen veya teknik kabulü veren karar veremez (403). Direktör makamının tüm sahipleri bu nedenle takılıyorsa
  // makamın kararı Genel Müdür Yardımcısına (o da takılıyorsa CEO'ya) geçer; koşul sonradan oluşmuşsa kart burada da açılır.
  const gorevAyriligi = async (y: FastifyReply, nokta: string, kisi: string) => {
    const kart = await islem((c) => direktorMakamiDevri(c, nokta, kisi));
    const ust = kart ? (await b.db.query(`SELECT r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[k.kademe + 1] WHERE k.kimlik = $1`, [kart])).rows[0]?.rol_adi : null;
    return y.code(403).send({ hata: `Görev ayrılığı gereği onaya gönderen veya teknik kabulü veren kişi serbest bırakma kararı veremez.${ust ? ` Hukuk, Risk ve Uyum Direktörü makamının kararı ${ust} makamına geçti.` : ''}` });
  };
  s.post('/kontrol-noktasi/:id/onaya-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { sonuc?: string; kanit?: string; katilim?: string; bagimsizlikTeyidi?: boolean };
    const n = await aNoktasi((i.params as { id: string }).id, o.kullanici); if (!n) return yok(y);
    let vekaleten = false;
    if (!(await rolVar(o.kullanici, [KK]))) { const yt = await kontrolYetkisi(o.kullanici, false, g.bagimsizlikTeyidi); if (!yt.vekaleten || (yt.kod && !yt.hata)) return y.code(403).send({ hata: 'A sınıfı serbest bırakmayı Kalite Uzmanı onaya gönderir.' }); if (yt.hata) return y.code(yt.kod!).send({ hata: yt.hata }); vekaleten = true; }
    if (n.sinif !== 'A') return y.code(409).send({ hata: 'Onaya gönderme A sınıfı işlerde kullanılır; bu noktada sonucu doğrudan kaydediniz.' });
    if (n.serbest_birakma_zamani) return y.code(409).send({ hata: 'Kontrol noktası serbest bırakılmıştır.' });
    if (n.onaya_gonderme_zamani) return y.code(409).send({ hata: 'Kontrol noktası onaydadır; Teknik Müdür ve Hukuk, Risk ve Uyum Direktörünün kararı bekleniyor.' });
    if (!['Uygun', 'Koşullu uygun'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Onaya yalnız Uygun veya Koşullu uygun sonuç gönderilir; olumsuz sonuçta sonucu kaydediniz, uygunsuzluk kendiliğinden açılır.' });
    if (!g.kanit || !UUID.test(g.kanit)) return y.code(400).send({ hata: 'Kanıt zorunludur.' });
    if (g.katilim != null && !KATILIM.includes(g.katilim)) return y.code(400).send({ hata: 'Davetli katılımını listeden seçiniz.' }); // DNT-162
    if (g.katilim === 'Katılmadı – kanıtla ilerlendi' && ['Bekletme', 'Tanıklık'].includes(n.nokta_turu) && Date.now() < new Date(n.planlanan_zaman).getTime() + 2 * 3_600_000) return y.code(409).send({ hata: 'Davetli katılmadığında planlanan zamandan 2 saat sonra fotoğraf ve video kanıtıyla ilerlenir.' });
    if (n.teknik_kabul_eden_ref === o.kullanici) return y.code(403).send({ hata: 'Görev ayrılığı gereği kalite kontrolünün, teknik kabulü veren dışında bir kişi tarafından doğrulanmasını rica ederiz.' }); // YG-1037
    const ks = (await b.db.query(`SELECT s.kimlik FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik WHERE e.kimlik = $1 AND e.bag_turu IN ('Dosya', 'İş Emri') AND (e.bag_kimligi = $2::text OR e.bag_kimligi = $3::text) AND s.durum NOT IN ('İptal', 'Karantina', 'Yerine Geçti', 'Arşiv') ORDER BY s.surum_no DESC LIMIT 1`, [g.kanit, n.dosya_ref, n.is_emri_ref])).rows[0];
    if (!ks) return y.code(400).send({ hata: 'Kanıt bu dosyaya veya iş emrine yüklenmiş geçerli bir belge olmalıdır.' });
    return islem(async (c) => {
      if (!(await c.query(`UPDATE kontrol_noktasi SET sonuc = $2, kanit_belge_ref = $3, kanit_surum_ref = $4, kullanilan_olcut = kabul_olcutu, katilim_durumu = $5, onaylar = '[]', onaya_gonderen_ref = $6, onaya_gonderme_zamani = now(), onay_turu = onay_turu + 1,
        iade_gerekcesi = NULL, iade_eden_ref = NULL, iade_zamani = NULL, vekaleten = vekaleten OR $7, dogrulayanlar = CASE WHEN $6 = ANY(dogrulayanlar) THEN dogrulayanlar ELSE array_append(dogrulayanlar, $6) END
        WHERE kimlik = $1 AND onaya_gonderme_zamani IS NULL AND serbest_birakma_zamani IS NULL`, // DNT-79: eşzamanlı ikinci gönderim verilmiş onayları sıfırlamaz
        [n.kimlik, g.sonuc, g.kanit, ks.kimlik, g.katilim ?? null, o.kullanici, vekaleten])).rowCount) throw Object.assign(new Error('Kontrol noktası onaydadır veya serbest bırakılmıştır.'), { statusCode: 409 });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: vekaleten ? 'A Sınıfı Serbest Bırakma Onaya Gönderildi (Vekâleten)' : 'A Sınıfı Serbest Bırakma Onaya Gönderildi', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, yeni: { sonuc: g.sonuc, kanit: g.kanit }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await bildir(c, { olay: `a-serbest:${n.kimlik}:${Date.now()}`, kullanicilar: (await serbestMakamlari(c, n.dosya_ref)).filter((x) => x !== o.kullanici), baslik: `${n.kontrol_noktasi_no} · A Sınıfı Serbest Bırakma Onayınızı Bekliyor`, ozet: `${n.dosya_no} · ${n.is_emri_no} · ${n.kontrol_ozelligi} · Sonuç: ${g.sonuc}`, eposta: true, oncelik: 'Yüksek' });
      await direktorMakamiDevri(c, n.kimlik, o.kullanici); // EKS8-T7: Direktör makamının tüm sahipleri görev ayrılığına takılıyorsa karar üst makama geçer
      return { tamam: true, bekleyen: A_MAKAM, vekaleten };
    });
  });
  s.post('/kontrol-noktasi/:id/serbest-birak', oturumlu, async (i, y) => {
    const o = i.oturum!; const n = await aNoktasi((i.params as { id: string }).id, o.kullanici); if (!n) return yok(y);
    const am = await aMakamlarim(b.db, o.kullanici); const rol = am.roller;
    if (!rol.length || n.sinif !== 'A') return y.code(403).send({ hata: 'A sınıfı kontrol noktasını Teknik Müdür ve Hukuk, Risk ve Uyum Direktörü serbest bırakır.' });
    if (n.serbest_birakma_zamani) return y.code(409).send({ hata: 'Kontrol noktası serbest bırakılmıştır.' });
    if (!n.onaya_gonderme_zamani) return y.code(409).send({ hata: 'Kalite Uzmanının "Onaya Gönder" adımı bekleniyor.' });
    if (n.onaya_gonderen_ref === o.kullanici || n.teknik_kabul_eden_ref === o.kullanici) return gorevAyriligi(y, n.kimlik, o.kullanici);
    if (!rol.find((r) => !(n.onaylar as string[]).includes(r))) return y.code(409).send({ hata: 'Kararınız kaydedilmiştir; diğer makamın kararı bekleniyor.' });
    return islem(async (c) => {
      // DNT-74: onaylar kilit altında yeniden okunur; iki makamın eşzamanlı onayı birbirini silmez, iade edilmiş noktaya onay yazılmaz.
      const k = (await c.query(`SELECT onaylar, serbest_birakma_zamani, onaya_gonderme_zamani, onay_turu FROM kontrol_noktasi WHERE kimlik = $1 FOR UPDATE`, [n.kimlik])).rows[0];
      if (!k || k.serbest_birakma_zamani || !k.onaya_gonderme_zamani) throw Object.assign(new Error('Kontrol noktası serbest bırakılmış veya onaya gönderilmemiştir.'), { statusCode: 409 });
      // EKS-8 (KLT-1): makamlar ayrıştıysa karar Genel Müdür Yardımcısındadır; ortak kararın iki makamında aynı kişi karar veremez.
      const ok = await ortakKararOku(c, 'A Sınıfı Serbest Bırakma', n.kimlik, k.onay_turu);
      if (ok.durum.sonuc === 'Üst Makamda') throw Object.assign(new Error('Makamlar farklı karar verdi; karar Genel Müdür Yardımcısındadır.'), { statusCode: 409 });
      if (ok.karar_verenler.includes(o.kullanici)) throw Object.assign(new Error('Kararınız kaydedilmiştir; diğer makamın kararı bekleniyor. Ortak kararın iki makamında aynı kişi karar veremez.'), { statusCode: 409 });
      const onay = k.onaylar as string[]; const yeni = rol.find((r) => !onay.includes(r));
      if (!yeni) throw Object.assign(new Error('Kararınız kaydedilmiştir; diğer makamın kararı bekleniyor.'), { statusCode: 409 });
      await ortakKararYaz(c, { konu: 'A Sınıfı Serbest Bırakma', nesne: n.kimlik, tur: k.onay_turu, makam: yeni, karar: 'Onayladı', yapan: o.kullanici, vekaleten: yeni === KM && am.vekaleten });
      const tum = [...onay, yeni]; const tam = A_MAKAM.every((r) => tum.includes(r));
      await c.query(`UPDATE kontrol_noktasi SET onaylar = $2, serbest_birakma_zamani = CASE WHEN $3::boolean THEN now() END, dogrulayanlar = CASE WHEN $4 = ANY(dogrulayanlar) THEN dogrulayanlar ELSE array_append(dogrulayanlar, $4) END WHERE kimlik = $1`, [n.kimlik, JSON.stringify(tum), tam, o.kullanici]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'A Sınıfı Serbest Bırak', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, yeni: { makam: yeni, serbest: tam }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      const al = [n.onaya_gonderen_ref, ...(tam ? await serbestMakamlari(c, n.dosya_ref) : [])].filter((x) => x && x !== o.kullanici);
      await bildir(c, { olay: `a-serbest-karar:${n.kimlik}:${yeni}`, kullanicilar: al, baslik: tam ? `${n.kontrol_noktasi_no} · Serbest Bırakıldı` : `${n.kontrol_noktasi_no} · ${yeni} Serbest Bıraktı`, ozet: `${n.dosya_no} · ${n.is_emri_no}${tam ? '' : ` · Bekleyen: ${A_MAKAM.filter((r) => !tum.includes(r)).join(', ')}`}`, oncelik: 'Normal' });
      await direktorMakamiDevri(c, n.kimlik, o.kullanici); // EKS8-T7: Direktör makamı karar verdiyse açık devir kartı kapanır; Teknik Müdür kararından sonra kart yeniden değerlendirilir
      return { serbest: tam, bekleyen: A_MAKAM.filter((r) => !tum.includes(r)) };
    });
  });
  s.post('/kontrol-noktasi/:id/iade', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { gerekce?: string }; const n = await aNoktasi((i.params as { id: string }).id, o.kullanici); if (!n) return yok(y);
    const am = await aMakamlarim(b.db, o.kullanici);
    if (!am.roller.length || n.sinif !== 'A') return y.code(403).send({ hata: 'A sınıfı kontrol noktasını Teknik Müdür ve Hukuk, Risk ve Uyum Direktörü iade eder.' });
    if (n.serbest_birakma_zamani) return y.code(409).send({ hata: 'Kontrol noktası serbest bırakılmıştır.' });
    if (!n.onaya_gonderme_zamani) return y.code(409).send({ hata: 'Onayda bekleyen bir serbest bırakma bulunmamaktadır.' });
    if (n.onaya_gonderen_ref === o.kullanici || n.teknik_kabul_eden_ref === o.kullanici) return gorevAyriligi(y, n.kimlik, o.kullanici); // EKS8-T7: iade de serbest bırakma kararıdır
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'İade gerekçesini yazmanızı rica ederiz.' });
    return islem(async (c) => {
      // EKS-8 (KLT-1): iade eden makamın kararı ortak karar kaydına yazılır. Diğer makam Serbest Bırak demişse makamlar ayrışmıştır:
      // nokta onayda kalır, karar Genel Müdür Yardımcısına çıkar (anlaşmazlık kartı). Diğer makam henüz karar vermediyse nokta eskisi gibi Kalite Uzmanına döner.
      const k = (await c.query(`SELECT onay_turu, onaya_gonderme_zamani, serbest_birakma_zamani FROM kontrol_noktasi WHERE kimlik = $1 FOR UPDATE`, [n.kimlik])).rows[0];
      if (!k || k.serbest_birakma_zamani || !k.onaya_gonderme_zamani) throw Object.assign(new Error('Kontrol noktası serbest bırakılmış veya iade edilmiştir.'), { statusCode: 409 }); // DNT-79
      const ok = await ortakKararOku(c, 'A Sınıfı Serbest Bırakma', n.kimlik, k.onay_turu);
      if (ok.durum.sonuc === 'Üst Makamda') throw Object.assign(new Error('Makamlar farklı karar verdi; karar Genel Müdür Yardımcısındadır.'), { statusCode: 409 });
      if (ok.karar_verenler.includes(o.kullanici)) throw Object.assign(new Error('Kararınız kaydedilmiştir; diğer makamın kararı bekleniyor. Ortak kararın iki makamında aynı kişi karar veremez.'), { statusCode: 409 });
      const benim = am.roller;
      const makam = benim.find((r) => ok.durum.makamlar.find((m) => m.makam === r)?.durum === 'Bekliyor');
      if (!makam) throw Object.assign(new Error('Kararınız kaydedilmiştir; diğer makamın kararı bekleniyor.'), { statusCode: 409 });
      await ortakKararYaz(c, { konu: 'A Sınıfı Serbest Bırakma', nesne: n.kimlik, tur: k.onay_turu, makam, karar: 'İade Etti', yapan: o.kullanici, gerekce: g.gerekce, vekaleten: makam === KM && am.vekaleten });
      const diger = ok.durum.makamlar.find((m) => m.makam !== makam);
      if (diger?.durum === 'Onayladı') {
        const kart = await anlasmazlikKartiAc(c, { konu: 'A Sınıfı Serbest Bırakma', nesne: n.kimlik, baslik: `${n.dosya_no} · ${n.kontrol_noktasi_no} · A Sınıfı Serbest Bırakmada Anlaşmazlık`,
          ozet: `${diger.makam} Serbest Bıraktı, ${makam} gerekçeyle iade etti; iki makamın kararı ve gerekçesi kartta.`, ayrik: [n.onaya_gonderen_ref, n.teknik_kabul_eden_ref, ...ok.karar_verenler, o.kullanici] });
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'A Sınıfı Serbest Bırakmada Anlaşmazlık', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, yeni: { makam, karar: 'İade Etti', ust: 'Genel Müdür Yardımcısı', kart }, gerekce: g.gerekce!.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        const al = [n.onaya_gonderen_ref, ...await serbestMakamlari(c, n.dosya_ref)].filter((x) => x && x !== o.kullanici);
        await bildir(c, { olay: `a-serbest-anlasmazlik:${n.kimlik}:${k.onay_turu}`, kullanicilar: [...new Set(al)], baslik: `${n.kontrol_noktasi_no} · Makamlar Farklı Karar Verdi; Karar Genel Müdür Yardımcısında`, ozet: `${n.dosya_no} · ${g.gerekce!.trim().slice(0, 200)}`, oncelik: 'Yüksek' });
        await direktorMakamiDevri(c, n.kimlik, o.kullanici);
        return { iade: false, anlasmazlik: true, kart };
      }
      if (!(await c.query(`UPDATE kontrol_noktasi SET onaya_gonderme_zamani = NULL, onaylar = '[]', iade_gerekcesi = $2, iade_eden_ref = $3, iade_zamani = now() WHERE kimlik = $1 AND onaya_gonderme_zamani IS NOT NULL AND serbest_birakma_zamani IS NULL`, [n.kimlik, g.gerekce!.trim().slice(0, 2000), o.kullanici])).rowCount)
        throw Object.assign(new Error('Kontrol noktası serbest bırakılmış veya iade edilmiştir.'), { statusCode: 409 }); // DNT-79
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'A Sınıfı Serbest Bırakma Gerekçeyle İade', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, gerekce: g.gerekce!.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      const al = [n.onaya_gonderen_ref, ...await serbestMakamlari(c, n.dosya_ref)].filter((x) => x && x !== o.kullanici);
      await bildir(c, { olay: `a-serbest-iade:${n.kimlik}:${Date.now()}`, kullanicilar: [...new Set(al)], baslik: `${n.kontrol_noktasi_no} · Serbest Bırakma Gerekçeyle İade Edildi`, ozet: `${n.dosya_no} · ${g.gerekce!.trim().slice(0, 200)}`, oncelik: 'Yüksek' });
      await direktorMakamiDevri(c, n.kimlik, o.kullanici); // EKS8-T7: nokta Kalite Uzmanına döndü; açık devir kartı kapanır
      return { iade: true };
    });
  });
  /** YG-1686: Teknik Müdür ve Hukuk, Risk ve Uyum Direktörü ekranındaki serbest bırakma kartları; diğer makamın onay durumu satırıyla. */
  s.get('/serbest-birakma-onaylari', oturumlu, async (i) => {
    const o = i.oturum!; const km = (await direktorMakami(b.db, o.kullanici)).yetkili; const ty = await rolVar(o.kullanici, ['Teknik Müdür']); // KLT-2 (a): Direktör yokken Genel Müdür Yardımcısı
    if (!km && !ty) return {};
    // EKS-8: gönderen kişi adıyla değil rolüyle yazılır; kart iki makamın ortak karar durumunu, sıranın kimde olduğunu ve kişinin karar verip veremeyeceğini taşır.
    const r = (await b.db.query(`SELECT n.kimlik, n.kontrol_noktasi_no, n.nokta_turu, n.kontrol_ozelligi, n.kabul_olcutu, n.sonuc, n.kanit_belge_ref, (SELECT s.surum_no FROM belge_surum s WHERE s.kimlik = n.kanit_surum_ref) kanit_surum, n.onaylar, n.onaya_gonderme_zamani, n.onay_turu, n.onaya_gonderen_ref, e.teknik_kabul_eden_ref,
        CASE WHEN n.vekaleten THEN 'Kalite Uzmanı (Vekâleten)' ELSE 'Kalite Uzmanı' END gonderen, e.is_emri_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.kimlik dosya
      FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref
      WHERE n.onaya_gonderme_zamani IS NOT NULL AND n.serbest_birakma_zamani IS NULL AND ($2 OR NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Teknik Müdür' AND a.bitis_zamani IS NULL)
        OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Teknik Müdür' AND a.kullanici_ref = $1 AND a.bitis_zamani IS NULL)) ORDER BY n.onaya_gonderme_zamani`, [o.kullanici, km])).rows;
    const benim = [...(ty ? ['Teknik Müdür'] : []), ...(km ? [KM] : [])];
    const kayitlar = [];
    for (const x of r) {
      const ok = await ortakKararOku(b.db, 'A Sınıfı Serbest Bırakma', x.kimlik, x.onay_turu);
      const ayrik = [x.onaya_gonderen_ref, x.teknik_kabul_eden_ref].includes(o.kullanici) || ok.karar_verenler.includes(o.kullanici);
      kayitlar.push({ ...x, onaylar: undefined, onaya_gonderen_ref: undefined, teknik_kabul_eden_ref: undefined, onay_turu: undefined,
        teknikYonetici: (x.onaylar as string[]).includes('Teknik Müdür') ? 'Serbest Bıraktı' : 'Bekliyor', kaliteMuduru: (x.onaylar as string[]).includes(KM) ? 'Serbest Bıraktı' : 'Bekliyor',
        ortakKarar: ok.durum, siraBende: !ayrik && ok.durum.sira.some((m) => benim.includes(m)), gorevAyriligi: [x.onaya_gonderen_ref, x.teknik_kabul_eden_ref].includes(o.kullanici) });
    }
    return { kayitlar };
  });

  // YG-1451: RP-RAP-003 Test Kaydı standart akışta dışa gitmez; sigorta şirketi istediğinde LGM personeli PDF'i üretir.
  s.get('/test/:id/pdf', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const t = (await b.db.query(`SELECT t.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM test_kaydi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [id])).rows[0];
    if (!t || !(await erisim(t.dosya_ref, o.kullanici))) return yok(y);
    const cihaz = t.cihazlar?.length ? (await b.db.query(`SELECT ad, seri_no, kalibrasyon_tarihi FROM olcum_cihazi WHERE kimlik::text = ANY($1::text[])`, [t.cihazlar])).rows : [];
    const renk = t.sonuc === 'Başarılı' ? 'yesil' : t.sonuc ? 'kirmizi' : 'sari';
    const bolumler: Bolum[] = [
      { baslik: 'Test Bilgileri', tur: 'alanlar', alanlar: [{ et: 'Test No', deger: t.test_no }, { et: 'Test Grubu', deger: t.test_grubu }, { et: 'Amaç ve Kapsam', deger: t.amac_kapsam, genis: true }, { et: 'Yöntem', deger: t.yontem, genis: true }, { et: 'Kabul Ölçütü', deger: t.kabul_olcutu, genis: true }, { et: 'Durdurma Koşulu', deger: t.durdurma_kosulu, genis: true }] },
      ...(cihaz.length ? [{ baslik: 'Ölçüm Cihazları', tur: 'tablo' as const, sutunlar: [{ ad: 'Cihaz' }, { ad: 'Seri No', hiza: 'ort' as const }, { ad: 'Kalibrasyon', hiza: 'ort' as const }], satirlar: cihaz.map((c) => [c.ad, c.seri_no, c.kalibrasyon_tarihi ? gunAy(c.kalibrasyon_tarihi) : null]) }] : []),
      { baslik: 'Sonuç', tur: 'tablo', sutunlar: [{ ad: 'Sonuç', hiza: 'ort' }, { ad: 'Gerekçe' }, { ad: 'Gözlemler' }], satirlar: [[{ m: t.sonuc ?? 'Bekliyor', renk }, t.sonuc_gerekcesi, t.gozlemler ?? t.durdurma_olayi]] },
    ];
    const pdf = await pdfUret({ ad: 'Test Kaydı (Test Sonuç Raporu)', kod: 'RP-RAP-003', no: t.test_no, dosyaNo: t.dosya_no, yat: t.yat_adi ?? undefined, tarih: gunAy(t.olusturma_zamani), surum: 'Rev.0', dil: 'tr', bolumler });
    return y.type('application/pdf').header('Content-Disposition', `inline; filename="${encodeURIComponent(t.test_no)}.pdf"`).send(pdf);
  });
  s.post('/olcum-cihazi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { ad?: string; seri?: string; tarih?: string; aralik?: number; kabul?: boolean; kritik?: boolean; turkak?: boolean; kurulus?: string };
    if (!(await rolVar(o.kullanici, [...TEKNIK, KK, KM]))) return y.code(403).send({ hata: 'Bu işlem teknik ve kalite birimlerine aittir.' });
    if (!g.ad?.trim() || !g.seri?.trim() || !g.tarih) return y.code(400).send({ hata: 'Ad, seri no ve kalibrasyon tarihi zorunludur.' });
    if (g.turkak !== true) return y.code(400).send({ hata: 'LGM ölçüm cihazının kalibrasyonu TÜRKAK akreditasyonlu kuruluşça yapılmış olmalıdır.' }); // YG-402
    // YG-402: kalibrasyon kabul kararı Hayır ise cihaz kendiliğinden Karantinadadır.
    return { kimlik: (await b.db.query(`INSERT INTO olcum_cihazi (ad, seri_no, kalibrasyon_tarihi, aralik_ay, kabul, kaydeden_ref, kritik, turkak_akredite, kalibrasyon_kurulusu, durum) VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8,$9) RETURNING kimlik`, [g.ad.trim(), g.seri.trim(), g.tarih, g.aralik ?? 12, g.kabul !== false, o.kullanici, Boolean(g.kritik), g.kurulus?.trim() || null, g.kabul === false ? 'Karantina' : 'Kullanımda'])).rows[0].kimlik };
  });
  // YG-1691: kalibrasyon envanteri; geçerlilik sonu = kalibrasyon tarihi + aralık; süresi geçen, 60 gün içinde dolan ve karantinadaki cihaz ayrıca işaretlenir.
  s.get('/olcum-cihazi', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, [...TEKNIK, KK, KM, 'Kalite Uzmanı']))) return yok(y);
    return (await b.db.query(`SELECT kimlik, ad, seri_no, kalibrasyon_tarihi::text, aralik_ay, (kalibrasyon_tarihi + make_interval(months => aralik_ay))::date::text gecerlilik_sonu,
        ((kalibrasyon_tarihi + make_interval(months => aralik_ay))::date - current_date) kalan_gun, kritik, ara_dogrulama_tarihi::text, durum, kalibrasyon_kurulusu
      FROM olcum_cihazi ORDER BY (kalibrasyon_tarihi + make_interval(months => aralik_ay)), ad LIMIT 500`)).rows;
  });
  // YG-402: kritik cihazın ara doğrulaması kaydedilir.
  s.post('/olcum-cihazi/:id/ara-dogrulama', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await rolVar(o.kullanici, [...TEKNIK, KK, KM]))) return y.code(403).send({ hata: 'Bu işlem teknik ve kalite birimlerine aittir.' });
    if (!UUID.test(id)) return yok(y);
    const r = await b.db.query(`UPDATE olcum_cihazi SET ara_dogrulama_tarihi = current_date WHERE kimlik = $1 AND durum = 'Kullanımda' RETURNING kimlik`, [id]);
    return r.rowCount ? { tamam: true } : yok(y);
  });
  // YG-286, YG-396, YG-397: ölçüt test açılırken kilitlenir; cihaz kalibrasyonu; yeniden test yeni numara; hazırlayan, kontrol eden ve karar veren ayrı.
  // YK-1: test kaydını kimin gireceği tek yerde; "Testi Planla" formu da bu denetimle gösterilir.
  const testEngeli = async (id: string, k: string): Promise<string | null> => {
    const ekip = (await b.db.query(`SELECT kullanici_ref, rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL AND rol IN ('Kalite Uzmanı', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)')`, [id])).rows;
      const kk = ekip.filter((x) => x.rol === 'Kalite Uzmanı');
      // YG-1687: Kalite Uzmanı izinli veya raporluyken dosyanın yedek kontrolörü girer.
      if (kk.length && !kk.some((x) => x.kullanici_ref === k) && (await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi a JOIN personel_karti p ON p.kullanici_ref = $2 WHERE a.dosya_ref = $1 AND a.rol = 'Yedek Kalite Uzmanı' AND a.bitis_zamani IS NULL AND a.kullanici_ref = $3 AND p.personel_durumu IN ('İzinli', 'Raporlu')`, [id, kk[0]!.kullanici_ref, k])).rowCount) kk.push({ kullanici_ref: k, rol: 'Kalite Uzmanı' });
    if (kk.length ? !kk.some((x) => x.kullanici_ref === k) : !ekip.some((x) => x.kullanici_ref === k)) return kk.length ? 'Test kaydını dosyanın Kalite Uzmanı girer.' : 'Kalite Uzmanı atanmamış dosyada test kaydını Teknik Uzman girer.';
    return null;
  };
  s.post('/dosya/:id/test', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { grup?: string; amac?: string; yontem?: string; olcut?: string; durdurma?: string; cihazlar?: string[]; onceki?: string };
    if (!(await erisim(id, o.kullanici))) return yok(y);
    // YG-1485: test kaydını dosyanın Kalite Uzmanı girer; atanmamışsa Teknik Uzman girer, kontrol ve kararı Teknik Müdür kademesi verir.
    { const engel = await testEngeli(id, o.kullanici); if (engel) return y.code(403).send({ hata: engel }); }
    if (!['Gövde ve Yapısal', 'Makine ve Tahrik', 'Elektrik/Elektronik', 'Tesisat ve Yardımcı', 'Seyir ve Haberleşme', 'İç Mekân ve Donanım', 'Arayüz / Bütünleşik'].includes(g.grup ?? '')) return y.code(400).send({ hata: 'Test grubunu seçiniz.' });
    if (!g.amac?.trim() || !g.yontem?.trim() || !g.olcut?.trim() || !g.durdurma?.trim()) return y.code(400).send({ hata: 'Amaç, yöntem, kabul ölçütü ve durdurma koşulu zorunludur.' });
    if (/^\s*(normal|iyi|uygun|çalışıyor)\s*\.?\s*$/i.test(g.olcut)) return y.code(400).send({ hata: 'Kabul ölçütünü ölçülebilir biçimde yazmanızı rica ederiz.' });
    const cihaz = g.cihazlar ?? [];
    for (const c of (await b.db.query(`SELECT ad, kalibrasyon_tarihi, aralik_ay, kabul, durum, kritik, ara_dogrulama_tarihi FROM olcum_cihazi WHERE kimlik = ANY($1::uuid[])`, [cihaz])).rows) if (!cihazGecerli(c)) return y.code(409).send({ hata: `${c.ad} kalibrasyonu geçersizdir; testte geçerli bir cihaz seçmenizi rica ederiz.` });
    if (!(await (await import('./is_emri_bag.js')).isEmriGecerli(b.db, id, ((i.body ?? {}) as { isEmri?: string }).isEmri))) return y.code(400).send({ hata: 'İş emri bu dosyada bulunamadı veya geçerli değildir.' }); // YG-384
    // DNT-162: yeniden test yalnız aynı dosyadaki aynı gruptan, henüz yenilenmemiş bir test için açılır (başka dosyanın testiyle kabul kapısı açılmaz).
    if (g.onceki && !(UUID.test(g.onceki) && (await b.db.query(`SELECT 1 FROM test_kaydi t WHERE t.kimlik = $1 AND t.dosya_ref = $2 AND t.test_grubu = $3 AND NOT EXISTS (SELECT 1 FROM test_kaydi n WHERE n.onceki_test_ref = t.kimlik)`, [g.onceki, id, g.grup])).rowCount)) return y.code(400).send({ hata: 'Yeniden test, bu dosyada aynı gruptaki ve henüz yenilenmemiş bir test için açılır.' });
    return islem(async (c) => {
      const d = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0];
      const no = await altNumara(c, d.dosya_no, 'TS');
      const r = (await c.query(`INSERT INTO test_kaydi (test_no, dosya_ref, onceki_test_ref, test_grubu, amac_kapsam, yontem, kabul_olcutu, durdurma_kosulu, cihazlar, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik`, [no, id, g.onceki ?? null, g.grup, g.amac!.trim(), g.yontem!.trim(), g.olcut!.trim(), g.durdurma!.trim(), cihaz, o.kullanici])).rows[0];
      await (await import('./is_emri_bag.js')).isEmriBagla(c, 'test_kaydi', r.kimlik, id, ((i.body ?? {}) as { isEmri?: string }).isEmri); // YG-384
      if (g.onceki) await kartKapat(c, 'Yeniden Test Planla', g.onceki); // T3-221
      return { kimlik: r.kimlik, testNo: no };
    });
  });
  s.post('/test/:id/sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; gerekce?: string; hamVeri?: string; gozlem?: string; durdurma?: string; disRapor?: string; ek?: Record<string, string> };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT * FROM test_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!t || !(await erisim(t.dosya_ref, o.kullanici))) return yok(y);
    if (t.hazirlayan_ref !== o.kullanici) return y.code(403).send({ hata: 'Sonucu testi hazırlayan girer.' });
    if (t.durum !== 'Planlandı') return y.code(409).send({ hata: 'Sonuç girilmiştir; yeniden test yeni numara alır.' });
    // YG-398: dış uzman / muayene raporu sonucu girilirse test sonucu ondan eşlenir; elle farklı sonuç girilemez.
    const ESLE: Record<string, string> = { Uygun: 'Başarılı', 'Uygun Değil': 'Başarısız', Belirlenemedi: 'Geçersiz' };
    if (g.disRapor !== undefined) { if (!anahtarla(ESLE, g.disRapor)) return y.code(400).send({ hata: 'Dış rapor sonucu geçersizdir.' }); if (g.sonuc && g.sonuc !== ESLE[g.disRapor]) return y.code(400).send({ hata: `Dış rapor sonucu "${g.disRapor}" test sonucunda "${ESLE[g.disRapor]}" olarak işlenir.` }); g.sonuc = ESLE[g.disRapor]; }
    if (!['Başarılı', 'Koşullu', 'Başarısız', 'Geçersiz', 'Engellendi'].includes(g.sonuc ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Sonuç ve gerekçe zorunludur.' });
    if (!g.hamVeri || !UUID.test(g.hamVeri)) return y.code(400).send({ hata: 'Ham veri zorunludur.' });
    const ek = Object.fromEntries((TEST_EK_ALANLARI[t.test_grubu] ?? []).map(([k]) => [k, String(g.ek?.[k] ?? '').trim().slice(0, 2000)]));
    const eksikEk = (TEST_EK_ALANLARI[t.test_grubu] ?? []).filter(([k]) => !ek[k]).map(([, ad]) => ad);
    if (eksikEk.length) return y.code(400).send({ hata: `${eksikEk.join(', ')} zorunludur.` }); // YG-286
    // DNT-29: koşullu geçiş; eşzamanlı ikinci istek önceki sonucu ezmez.
    if (!(await b.db.query(`UPDATE test_kaydi SET sonuc = $2, sonuc_gerekcesi = $3, ham_veri_ref = $4, gozlemler = $5, durdurma_olayi = $6, dis_rapor_sonucu = $7, durum = 'Kontrolde', personel_yetkinligi = $8, test_semasi = $9, devre_statusu = $10, deneme_profili = $11, isletim_kisiti = $12 WHERE kimlik = $1 AND durum = 'Planlandı'`, [id, g.sonuc, g.gerekce.trim(), g.hamVeri, g.gozlem ?? null, g.durdurma ?? null, g.disRapor ?? null, ek.personelYetkinligi || null, ek.testSemasi || null, ek.devreStatusu || null, ek.denemeProfili || null, ek.isletimKisiti || null])).rowCount) return y.code(409).send({ hata: 'Sonuç girilmiştir; yeniden test yeni numara alır.' });
    // T3-207: kontrol edecek kişiye Bugün kartı (dosyanın Teknik Uzmanı; yoksa rol).
    await testKartiAc(id, 'Test Kontrolü', `Sonuç girildi (${g.sonuc}); hazırlayan dışında teknik veya kalite rolü kontrol eder.`, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Kalite Uzmanı'], [t.hazirlayan_ref]);
    return { durum: 'Kontrolde' };
  });
  const testKartiAc = (test: string, tur: string, ozet: string, roller: string[], haric: (string | null)[]) => testKartiAcDb(b.db, test, tur, ozet, roller, haric);
  const KALITE_TEKNIK = [KK, 'Kalite Uzmanı', KM, 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür', 'Saha Koordinatörü'];
  const KATILIM = ['Katıldı', 'Feragat', 'Ertelendi', 'Katılmadı – kanıtla ilerlendi']; // DNT-162: kontrol_noktasi.katilim_durumu kısıtıyla aynı
  const TEST_KONTROL = ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', KK, 'Kalite Uzmanı', KM, 'Teknik Müdür'];
  const TEST_KARAR = ['Teknik Müdür'];
  s.post('/test/:id/kontrol', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT * FROM test_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!t || !(await erisim(t.dosya_ref, o.kullanici))) return yok(y);
    if (t.durum !== 'Kontrolde') return y.code(409).send({ hata: 'Test kontrol aşamasında değildir.' });
    if (o.kullanici === t.hazirlayan_ref) return y.code(403).send({ hata: 'Kontrolün hazırlayan dışında bir kişi tarafından yapılmasını rica ederiz.' });
    if (!(await rolVar(o.kullanici, TEST_KONTROL))) return y.code(403).send({ hata: 'Test kontrolünü teknik veya kalite rolü yapar.' }); // DNT-162 (YG-1485)
    // DNT-29: aynı anda iki kontrolde ikincisi reddedilir; kontrol eden ezilip sonra karar veremez (görev ayrılığı).
    if (!(await b.db.query(`UPDATE test_kaydi SET kontrol_eden_ref = $2, durum = 'Kararda' WHERE kimlik = $1 AND durum = 'Kontrolde' AND hazirlayan_ref <> $2`, [id, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Test kontrol aşamasında değildir.' });
    await kartKapat(b.db, 'Test Kontrolü', id); // T3-207
    { const kv = await testKararVerir(b.db, o.kullanici, { hazirlayan_ref: t.hazirlayan_ref, kontrol_eden_ref: o.kullanici }); // karar makamı (görev ayrılığında üst makam)
      await testKartiAc(id, 'Test Kararı', `Kontrol edildi; sonuç: ${t.sonuc}. ${kv.makam ?? 'Teknik Müdür'} kararı verir.`, [kv.makam ?? 'Teknik Müdür'], [t.hazirlayan_ref, o.kullanici]); }
    return { durum: 'Kararda' };
  });
  s.post('/test/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT * FROM test_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!t || !(await erisim(t.dosya_ref, o.kullanici))) return yok(y);
    if (t.durum !== 'Kararda') return y.code(409).send({ hata: 'Test karar aşamasında değildir.' });
    if (o.kullanici === t.hazirlayan_ref || o.kullanici === t.kontrol_eden_ref) return y.code(403).send({ hata: 'Hazırlayan, kontrol eden ve karar veren ayrı kişilerdir.' });
    // DNT-162 (YG-1485: test kaydı Teknik Müdür onayıyla kesinleşir); DNT-20d: Teknik Müdür hazırlayan veya kontrol edense karar üst makama çıkar (R01 §9).
    { const kv = await testKararVerir(b.db, o.kullanici, t); if (!kv.verir) return y.code(403).send({ hata: kv.makam === TEST_KARAR[0] ? 'Test kararını Teknik Müdür kademesi verir.' : `Görev ayrılığı gereği bu testin kararını ${kv.makam} verir.` }); }
    if (!(await b.db.query(`UPDATE test_kaydi SET karar_veren_ref = $2, durum = 'Tamamlandı' WHERE kimlik = $1 AND durum = 'Kararda' AND hazirlayan_ref <> $2 AND kontrol_eden_ref IS DISTINCT FROM $2`, [id, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Test karar aşamasında değildir.' }); // DNT-29
    await kartKapat(b.db, 'Test Kararı', id); // T3-207
    // T3-221: olumsuz sonuçta testi hazırlayana "Yeniden Test Planla" görevi; yeniden test planlanınca kapanır.
    if (['Başarısız', 'Geçersiz', 'Engellendi'].includes(t.sonuc)) { const d = (await b.db.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
      await kartAc(b.db, { tur: 'Yeniden Test Planla', kategori: 'gorev', baslik: `${t.test_no} · Yeniden Test Planla`, ozet: `${d?.dosya_no ?? ''} · Test sonucu ${t.sonuc}; kabul ve teslim bu test yenilenene kadar bekler. Düzeltmeden sonra Testler bölümünde Yeniden Test Planla deyiniz.`, oncelik: 'Yüksek', sahipKullanici: t.hazirlayan_ref, nesneTuru: 'Test', nesneKimligi: id }); }
    return { durum: 'Tamamlandı', sonuc: t.sonuc };
  });

  // YG-287, YG-290: koşullu kabul en geç 30 gün; Hukuk, Risk ve Uyum Direktörü bir kez 15 gün uzatır; çekince açık iş kalemine bağlanır.
  s.post('/is-emri/:id/kosullu-kabul', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { bitis?: string; kalemler?: { tanim?: string; etki?: string; hedef?: string; bedel?: number; sorumlu?: string }[]; etkiler?: { mali?: string; garanti?: string; guvenlik?: string; musteri?: string } };
    if (!UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT kimlik, dosya_ref, statu FROM is_emri WHERE kimlik = $1`, [id])).rows[0];
    if (!e || !(await erisim(e.dosya_ref, o.kullanici))) return yok(y);
    if (!(await rolVar(o.kullanici, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)']))) return y.code(403).send({ hata: 'Teknik kabulü Teknik Uzman verir.' });
    if (e.statu !== 'Tamamlandı') return y.code(409).send({ hata: 'Firma işi tamamlandı bildirmemiştir.' });
    const eng = await kabulEngeli(b.db, e, 'Koşullu Kabul');
    if (eng) return y.code(409).send({ hata: eng, ...kabulEngeliYonu(eng) });
    const kl = g.kalemler ?? [];
    if (!kl.length || kl.some((x) => !x.tanim?.trim() || !x.etki?.trim() || !x.hedef || !(sayiGirdi(x.bedel) && Number(x.bedel) >= 0) || x.bedel === undefined)) return y.code(400).send({ hata: 'Her açık iş tanım, etki, hedef tarih ve bedel taşır.' }); // YG-841
    if (!g.bitis || (new Date(`${g.bitis}T23:59:59+03:00`).getTime() - Date.now()) / 86_400_000 > 31) return y.code(400).send({ hata: 'Koşul bitişi en geç 30 gündür.' });
    // YG-415: açık maddelerin mali, garanti, güvenlik ve müşteri etkisi ayrıca yazılır ("Yok" dahil) ve Teknik Müdür onayına gider.
    const et = g.etkiler ?? {};
    if (!et.mali?.trim() || !et.garanti?.trim() || !et.guvenlik?.trim() || !et.musteri?.trim()) return y.code(400).send({ hata: 'Açık işlerin mali, garanti, güvenlik ve müşteri etkisini yazınız (etki yoksa "Yok").' });
    return islem(async (c) => {
      // DNT-162: koşullu kabul iş emrine bir kez verilir; çift istekte ikinci kabul kaydı, kopya açık işler ve ikinci onay kartı oluşmaz.
      if (!(await c.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND teknik_kabul_sonucu IS NULL FOR UPDATE`, [id])).rowCount) throw Object.assign(new Error('Bu iş emrinin teknik kabulü verilmiştir.'), { statusCode: 409 });
      const r = (await c.query(`INSERT INTO kabul_kaydi (dosya_ref, is_emri_ref, kabul_turu, kosul_bitis, kaydeden_ref, etki_degerlendirmesi, etki_onayi) VALUES ($1,$2,'Koşullu Kabul',$3,$4,$5,'Bekliyor') RETURNING kimlik`, [e.dosya_ref, id, g.bitis, o.kullanici, JSON.stringify({ mali: et.mali!.trim(), garanti: et.garanti!.trim(), guvenlik: et.guvenlik!.trim(), musteri: et.musteri!.trim() })])).rows[0];
      for (const x of kl) await c.query(`INSERT INTO acik_is_kalemi (kabul_ref, is_emri_ref, tanim, etki, hedef_tarih, bedel_eur, sorumlu) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [r.kimlik, id, x.tanim!.trim(), x.etki!.trim(), x.hedef, x.bedel, x.sorumlu?.trim() || 'Çözüm Ortağı (işi yapan firma)']);
      const no = (await c.query(`SELECT is_emri_no FROM is_emri WHERE kimlik = $1`, [id])).rows[0].is_emri_no;
      await kartAc(c, { tur: 'Koşullu Kabul Etki Onayı', baslik: `${no} · Koşullu Kabul Etki Onayı`, ozet: `Mali: ${et.mali!.trim()} · Garanti: ${et.garanti!.trim()} · Güvenlik: ${et.guvenlik!.trim()} · Müşteri: ${et.musteri!.trim()}`.slice(0, 400), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Teknik Müdür')], nesneTuru: 'Kabul', nesneKimligi: r.kimlik });
      // YG-289: onaylı plandaki açık veya koşullu gereklilik satırları koşul bitişine hedefli eksik iş olarak taşınır.
      for (const m of (await c.query(`SELECT g.km_no, g.gereklilik, g.durum FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1 AND p.durum = 'Onaylı' AND g.durum IN ('Açık', 'Koşullu')`, [e.dosya_ref])).rows)
        await c.query(`INSERT INTO acik_is_kalemi (kabul_ref, is_emri_ref, tanim, etki, hedef_tarih, bedel_eur) VALUES ($1,$2,$3,$4,$5,0)`, [r.kimlik, id, `${m.km_no ?? 'KM'} · ${m.gereklilik}`, `Gereklilik ${m.durum.toLocaleLowerCase('tr-TR')}; doğrulama kanıtı bekleniyor`, g.bitis]);
      await isEmriGuncelle(c, { kimlik: id }, { teknik_kabul_sonucu: 'Koşullu Kabul', teknik_kabul_zamani: SIMDI, teknik_kabul_eden_ref: o.kullanici, guncelleme_zamani: SIMDI });
      await (await import('./faturasiz.js')).faturasizIsIsle(c, { isEmri: id }); // YG-1482
      return { kimlik: r.kimlik };
    }).then(async (r) => { await (await import('./teknik_kabul.js')).teknikKabulSonrasi(b.db, id, o.kullanici); return r; }); // T3-223
  });
  s.get('/dosya/:id/kosullu-kabuller', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (!(await erisim(id, i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT a.kimlik, e.is_emri_no, a.kosul_bitis::text kosul_bitis, a.uzatildi, (SELECT durum FROM is_karti WHERE tur = 'Koşullu Kabul Uzatma' AND nesne_kimligi = a.kimlik::text ORDER BY olusturma_zamani DESC LIMIT 1) talep
      FROM kabul_kaydi a LEFT JOIN is_emri e ON e.kimlik = a.is_emri_ref WHERE a.dosya_ref = $1 AND a.kabul_turu = 'Koşullu Kabul' ORDER BY a.kosul_bitis`, [id])).rows;
  });
  s.post('/kabul/:id/uzatma-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = String((i.body as { gerekce?: string } | undefined)?.gerekce ?? '').trim();
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT a.kimlik, a.uzatildi, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM kabul_kaydi a JOIN dosya d ON d.kimlik = a.dosya_ref WHERE a.kimlik = $1 AND a.kabul_turu = 'Koşullu Kabul'`, [id])).rows[0];
    if (!k) return yok(y);
    if (k.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Uzatmayı Dosya Sorumlusu talep eder.' });
    if (!g) return y.code(400).send({ hata: 'Uzatma gerekçesini yazmanızı rica ederiz.' });
    if (k.uzatildi) return y.code(409).send({ hata: 'Koşul süresi yalnız bir kez uzatılır.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Koşullu Kabul Uzatma' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu kabul için bekleyen uzatma talebi bulunmaktadır.' });
    const kart = await kartAc(b.db, { tur: 'Koşullu Kabul Uzatma', baslik: `${k.dosya_no} · Koşullu Kabul Süre Uzatması (15 Gün)`, ozet: g.slice(0, 400), hazirlayan: o.kullanici, zincir: [await rolId(b.db, KM)], nesneTuru: 'Kabul', nesneKimligi: id });
    return { kimlik: kart };
  });
  s.post('/kabul/:id/uzat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    if (!(await rolVar(o.kullanici, [KM]))) return y.code(403).send({ hata: 'Uzatmayı Hukuk, Risk ve Uyum Direktörü verir.' });
    const r = await b.db.query(`UPDATE kabul_kaydi SET kosul_bitis = kosul_bitis + 15, uzatildi = true WHERE kimlik = $1 AND kabul_turu = 'Koşullu Kabul' AND NOT uzatildi RETURNING kosul_bitis::text`, [id]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Koşul süresi yalnız bir kez uzatılır.' });
    await kartKapat(b.db, 'Koşullu Kabul Uzatma', id); // DNT-162: bekleyen uzatma talebi bu kararla sonuçlanır
    const dz = (await b.db.query(`SELECT dosya_ref FROM kabul_kaydi WHERE kimlik = $1`, [id])).rows[0]?.dosya_ref; if (dz) await (await import('./dosya_arayuz.js')).beklemedeIsaretiKosulluKaldir(b.db, dz);
    return { kosulBitis: r.rows[0].kosul_bitis };
  });
  s.post('/acik-is/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { kanit } = (i.body ?? {}) as { kanit?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT a.dosya_ref FROM acik_is_kalemi p JOIN kabul_kaydi a ON a.kimlik = p.kabul_ref WHERE p.kimlik = $1`, [id])).rows[0];
    if (!k || !(await erisim(k.dosya_ref, o.kullanici))) return yok(y);
    if (!kanit || !UUID.test(kanit)) return y.code(400).send({ hata: 'Kapanış kanıtı zorunludur.' });
    if (!(await (await import('./belge.js')).dosyaBelgesiMi(b.db, kanit, k.dosya_ref))) return y.code(400).send({ hata: 'Kapanış kanıtı bu dosyaya yüklenmiş bir belge olmalıdır.' }); // DNT-145
    const u = await b.db.query(`UPDATE acik_is_kalemi SET kapanis_kaniti_ref = $2, kapanis_zamani = now() WHERE kimlik = $1 AND kapanis_zamani IS NULL RETURNING tanim`, [id, kanit]);
    if (u.rowCount) await (await import('./dosya_arayuz.js')).beklemedeIsaretiKosulluKaldir(b.db, k.dosya_ref); // DNT-162: son gecikmiş açık iş kapanınca işaret kalkar
    // YG-1446: teslimde açık kalan iş tamamlanınca yat sahibine BLD-15.
    const s = u.rowCount ? (await b.db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.vefat_isareti, x.telefon, x.eposta FROM dosya d LEFT JOIN dosya_tarafi x ON x.dosya_ref = d.kimlik AND x.taraf_rolu = 'Yat Sahibi' AND x.aktif WHERE d.kimlik = $1 LIMIT 1`, [k.dosya_ref])).rows[0] : null;
    if (s && !s.vefat_isareti && (s.telefon || s.eposta)) await yatTarafinaYaz(b.db, { olay: `bld15:${id}`, kod: 'BLD-15', dil: dilKod(s.yazisma_dili), konu: `${s.dosya_no} Açık İş Tamamlandı`, telefon: s.telefon, eposta: s.eposta, alanlar: { iş: u.rows[0].tanim, item: u.rows[0].tanim, 'bağlantı': b.webAdresi, link: b.webAdresi, 'Dosya No': s.dosya_no } });
    return { tamam: true };
  });
  // YG-400, YG-401: birden çok sistem grubunda test varsa bütünleşik test olmadan nihai kabul yok; garanti Nihai Kabulle başlar.
  // YG-082, YG-870 (KS-1): garanti dosyada Dosya Sorumlusunun açık kararıyla tanımlanır; 12 ay yalnız önerilen değerdir.
  s.get('/dosya/:id/garanti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisim(id, o.kullanici))) return yok(y);
    const d = (await b.db.query(`SELECT garanti_tanimli, garanti_suresi_ay, garanti_kapsami, garanti_karar_zamani, dosya_sorumlusu_ref = $2 AS ds FROM dosya WHERE kimlik = $1`, [id, o.kullanici])).rows[0];
    return { tanimli: d.garanti_tanimli, sureAy: d.garanti_suresi_ay, kapsam: d.garanti_kapsami, kararZamani: d.garanti_karar_zamani, onerilenAy: 12, duzenleyebilir: d.ds };
  });
  s.post('/dosya/:id/garanti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tanimli?: boolean; sureAy?: number; kapsam?: string };
    if (!(await erisim(id, o.kullanici))) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND dosya_sorumlusu_ref = $2`, [id, o.kullanici])).rowCount) return y.code(403).send({ hata: 'Garanti kararını dosyanın Dosya Sorumlusu verir.' });
    if (typeof g.tanimli !== 'boolean') return y.code(400).send({ hata: 'Garanti tanımlı olup olmadığını seçiniz.' });
    if (g.tanimli && (!Number.isInteger(Number(g.sureAy)) || Number(g.sureAy) < 1 || Number(g.sureAy) > 120 || !g.kapsam?.trim())) return y.code(400).send({ hata: 'Garanti süresini (ay) ve kapsamını yazınız.' });
    if ((await b.db.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Nihai kabulden sonra garanti kararı kilitlidir.' });
    await dosyaAlanYaz(b.db, id, { garanti_tanimli: g.tanimli, garanti_suresi_ay: g.tanimli ? Number(g.sureAy) : null, garanti_kapsami: g.tanimli ? g.kapsam!.trim() : null, garanti_karar_veren_ref: o.kullanici, garanti_karar_zamani: SIMDI });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: g.tanimli ? 'Garanti Tanımlandı' : 'Garanti Tanımlanmadı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { sureAy: g.sureAy ?? null, kapsam: g.kapsam ?? null }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/dosya/:id/nihai-kabul', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisim(id, o.kullanici))) return yok(y);
    if (!(await rolVar(o.kullanici, ['Teknik Müdür', KM]))) return y.code(403).send({ hata: 'Nihai kabulü Teknik Müdür veya Hukuk, Risk ve Uyum Direktörü kaydeder.' });
    const r = await nihaiKabulYap(b.db, id, o.kullanici);
    return 'hata' in r ? y.code(r.hata[0]).send({ hata: r.hata[1], ...kabulEngeliYonu(r.hata[1]) }) : r;
  });

  // YG-371, YG-372, YG-373, YG-374, YG-375, YG-1432: izni firma tesisten alır, belgesini yükler; LGM düzenlemez, onaylamaz, yalnız görür. En fazla 12 saat geçerli.
  s.post('/is-emri/:id/izin-gerekli', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekli } = (i.body ?? {}) as { gerekli?: boolean };
    if (!UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT dosya_ref FROM is_emri WHERE kimlik = $1`, [id])).rows[0];
    if (!e || !(await erisim(e.dosya_ref, o.kullanici))) return yok(y);
    // DNT-162 (YG-371): çalışma izni gerekliliğini teknik roller veya İSG belirler; dosya erişimi olan herkes izin kapısını kapatamaz.
    if (!(await rolVar(o.kullanici, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür', 'Saha Koordinatörü', 'Risk Uzmanı']))) return y.code(403).send({ hata: 'Çalışma izni gerekliliğini teknik rol veya Risk Uzmanı belirler.' });
    await isEmriGuncelle(b.db, { kimlik: id }, { calisma_izni_gerekli: gerekli !== false });
    return { tamam: true };
  });
  s.post('/firma-portal/is-emri/:id/calisma-izni', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await firmam(o.kullanici); const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; tesis?: string; no?: string; veren?: string; baslangic?: string; bitis?: string; belge?: string; oksijen?: number; yanici?: number };
    if (!f || !UUID.test(id)) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND kurulus_ref = $2`, [id, f])).rowCount) return yok(y);
    if (!g.tur?.trim() || !g.tesis?.trim() || !g.no?.trim() || !g.veren?.trim() || !g.baslangic || !g.bitis) return y.code(400).send({ hata: 'Tür, tesis, izin no, izni veren ve geçerlilik zorunludur.' });
    if (!(await (await import('./belge.js')).isEmriBelgesiMi(b.db, g.belge, id))) return y.code(400).send({ hata: 'İzin belgesi zorunludur.' }); // DNT-11
    // YG-638: izin türü LST_CALISMA_IZNI_TURU listesinden; kayıtta listedeki biçimiyle tutulur.
    { const l = (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_CALISMA_IZNI_TURU'`)).rows.map((r) => r.deger as string); const tr = (x: string) => x.toLocaleLowerCase('tr-TR').trim();
      const eslesen = l.find((x) => tr(x) === tr(g.tur!) || tr(x).startsWith(tr(g.tur!))); if (!eslesen) return y.code(400).send({ hata: `İzin türünü listeden seçiniz: ${l.join(', ')}.` }); g.tur = eslesen; }
    const sure = (new Date(g.bitis).getTime() - new Date(g.baslangic).getTime()) / 3_600_000;
    if (sure <= 0 || sure > 12) return y.code(400).send({ hata: 'İzin başlangıçtan en fazla 12 saat geçerlidir.' });
    if (/sıcak|kapalı/i.test(g.tur) && !gazUygun(Number(g.oksijen), Number(g.yanici))) return y.code(400).send({ hata: 'Gaz ölçümü uygun aralıkta değildir: oksijen %19,5–23,5; yanıcı gaz alt patlama sınırının %10 altında.' });
    return { kimlik: (await b.db.query(`INSERT INTO calisma_izni_belgesi (is_emri_ref, izin_turu, tesis, izin_no, izni_veren, baslangic, bitis, belge_ref, oksijen_yuzde, yanici_gaz_yuzde, yukleyen_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING kimlik`, [id, g.tur.trim(), g.tesis.trim(), g.no.trim(), g.veren.trim(), g.baslangic, g.bitis, g.belge, g.oksijen ?? null, g.yanici ?? null, o.kullanici])).rows[0].kimlik };
  });
  // OND-20: firmanın iş emrindeki açık çalışma izinleri (kapatma ve yangın gözetimi için).
  s.get('/firma-portal/is-emri/:id/calisma-izinleri', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await firmam(o.kullanici); const { id } = i.params as { id: string };
    if (!f || !UUID.test(id)) return yok(y);
    return (await b.db.query(`SELECT z.kimlik, z.izin_turu, z.izin_no, z.bitis FROM calisma_izni_belgesi z JOIN is_emri e ON e.kimlik = z.is_emri_ref WHERE z.is_emri_ref = $1 AND e.kurulus_ref = $2 AND z.kapanis_zamani IS NULL ORDER BY z.baslangic`, [id, f])).rows;
  });
  s.post('/firma-portal/calisma-izni/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await firmam(o.kullanici); const { id } = i.params as { id: string }; const { gozetimDk } = (i.body ?? {}) as { gozetimDk?: number };
    if (!f || !UUID.test(id)) return yok(y);
    const z = (await b.db.query(`SELECT z.izin_turu FROM calisma_izni_belgesi z JOIN is_emri e ON e.kimlik = z.is_emri_ref WHERE z.kimlik = $1 AND e.kurulus_ref = $2`, [id, f])).rows[0];
    if (!z) return yok(y);
    if (/sıcak/i.test(z.izin_turu) && !(Number(gozetimDk) >= 60)) return y.code(409).send({ hata: 'Güvenliğiniz için sıcak işte en az 60 dakika yangın gözetimi kaydını rica ederiz.' });
    if (!(await b.db.query(`UPDATE calisma_izni_belgesi SET yangin_gozetim_dk = $2, kapanis_zamani = now() WHERE kimlik = $1 AND kapanis_zamani IS NULL`, [id, gozetimDk ?? null])).rowCount) return y.code(409).send({ hata: 'Çalışma izni kapatılmıştır.' }); // DNT-162
    return { tamam: true };
  });

  s.get('/dosya/:id/kalite', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisim(id, o.kullanici))) return yok(y);
    const q = (t: string) => b.db.query(t, [id]).then((r) => r.rows);
    return {
      kesifPaketi: (await q(`SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1 LIMIT 1`)).length > 0, // F2a (CEO 25.12.2026): keşif paketli dosyada plan ortak onayla oluşur; ayrı plan formu yalnız revizyon içindir
      planlar: await q(`SELECT kimlik, surum, kabul_sinifi, ozet, durum, risk_seviyesi, teknik_kaynak, sorumluluklar, kaynaklar, kontrol_duzeni, kayit_teslim, degisiklik_gerekcesi FROM kalite_plani WHERE dosya_ref = $1 ORDER BY surum DESC`),
      gereklilikler: await q(`SELECT g.kimlik, g.km_no, g.gereklilik, g.dogrulama, g.durum FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1 AND p.durum = 'Onaylı'`),
      // EKS-8 (KLT-1): Kritik ve Emniyet işaretli uygunsuzlukta ve onaya sunulmuş A sınıfı noktada iki makamın ortak karar durumu (rol ve zamanla).
      uygunsuzluklar: await Promise.all((await q(`SELECT kimlik, uygunsuzluk_no, sinif, emniyet_isareti, gercek_durum, tasarruf_karari, hedef_zamani, statu, firma_yaniti, ortak_karar_turu FROM uygunsuzluk WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC`)).map(async ({ ortak_karar_turu: t, ...x }) => ({ ...x, ortakKarar: x.sinif === 'Kritik' || x.emniyet_isareti ? await ortakKararDurumu(b.db, 'Kritik Uygunsuzluk Kararı', x.kimlik, t) : null }))),
      kontrolNoktalari: await Promise.all((await q(`SELECT n.kimlik, n.kontrol_noktasi_no, n.nokta_turu, n.kontrol_ozelligi, n.planlanan_zaman, n.sonuc, n.serbest_birakma_zamani, n.onaya_gonderme_zamani, n.iade_gerekcesi, n.onay_turu, coalesce(e.kabul_sinifi, (SELECT p.kabul_sinifi FROM kalite_plani p WHERE p.dosya_ref = e.dosya_ref AND p.durum = 'Onaylı' ORDER BY p.surum DESC LIMIT 1)) AS sinif FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref WHERE e.dosya_ref = $1 ORDER BY n.planlanan_zaman`)).map(async ({ onay_turu: t, ...x }) => ({ ...x, ortakKarar: x.sinif === 'A' && t > 0 && (x.onaya_gonderme_zamani || x.serbest_birakma_zamani) ? await ortakKararDurumu(b.db, 'A Sınıfı Serbest Bırakma', x.kimlik, t) : null }))),
      // YK-1: satır düğmeleri kayıt uçlarının görev ayrılığı denetimiyle gösterilir (sonucu hazırlayan girer; kontrol hazırlayan dışında; karar ikisi dışında); kişi kimlikleri gönderilmez.
      testler: await Promise.all((await b.db.query(`SELECT kimlik, test_no, test_grubu, kabul_olcutu, sonuc, durum, hazirlayan_ref, kontrol_eden_ref, hazirlayan_ref = $2 AS sonuc_girer, (hazirlayan_ref IS DISTINCT FROM $2 AND $3::boolean) AS kontrol_eder /* T3-206: kontrol rolü */, (sonuc IN ('Başarısız', 'Geçersiz', 'Engellendi') AND durum = 'Tamamlandı' AND NOT EXISTS (SELECT 1 FROM test_kaydi n WHERE n.onceki_test_ref = test_kaydi.kimlik)) AS yenilenir /* T3-221 */, amac_kapsam, yontem, durdurma_kosulu FROM test_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC`, [id, o.kullanici, await rolVar(o.kullanici, TEST_KONTROL)])).rows
        .map(async ({ hazirlayan_ref, kontrol_eden_ref, ...x }) => ({ ...x, karar_verir: x.durum === 'Kararda' ? (await testKararVerir(b.db, o.kullanici, { hazirlayan_ref, kontrol_eden_ref })).verir : hazirlayan_ref !== o.kullanici && kontrol_eden_ref !== o.kullanici }))), // DNT-20d: karar düğmesi karar makamına
      testPlanlar: !(await testEngeli(id, o.kullanici)),
      // KLT-2 (a): Direktör yokken Genel Müdür Yardımcısı Kritik ve Emniyet işaretli uygunsuzlukta Direktör makamının kararını verir (ekran yönlendirmesi).
      direktorYerine: (await direktorMakami(b.db, o.kullanici)).vekaleten,
      nihaiKabulEngeli: await nihaiKabulSirasi(b.db, id), // S1: düğme koşul sağlanmadan pasif, nedeni yanında
      acikIsler: await q(`SELECT p.kimlik, p.tanim, p.hedef_tarih::text, p.kapanis_zamani FROM acik_is_kalemi p JOIN kabul_kaydi a ON a.kimlik = p.kabul_ref WHERE a.dosya_ref = $1`),
    };
  });
}

/** S1 (kılavuz yürüyüşü): nihai kabul yalnız dosya Kontrol aşamasındayken (veya Teslimde) ve teknik kabul verilmişken alınır. Eksik koşulları yazar; uygunsa null. */
/**
 * Nihai kabul (S1 sırası, açık uygunsuzluk, kabul engeli, açık iş, koşullu kabul etkisi, bütünleşik test, DNT-162 tek kayıt; YG-082/YG-870 garanti başlangıcı).
 * Uç (POST /dosya/:id/nihai-kabul) ve F4 teknik kabul onayı aynı işlevi kullanır; yetki denetimi çağıranındır.
 */
export async function nihaiKabulYap(db: Pool | PoolClient, id: string, kullanici: string): Promise<{ hata: [number, string] } | { garantiBaslangic: string | null }> {
  { const sira = await nihaiKabulSirasi(db, id); if (sira) return { hata: [409, sira] }; } // S1: aşama ve teknik kabul sırası
  { const un = (await db.query(`SELECT uygunsuzluk_no FROM uygunsuzluk WHERE dosya_ref = $1 AND statu NOT IN ('Kapalı', 'Geçersiz') ORDER BY uygunsuzluk_no LIMIT 10`, [id])).rows.map((r) => r.uygunsuzluk_no as string); if (un.length) return { hata: [409, `Nihai kabul için açık uygunsuzluğun kapanması bekleniyor: ${un.join(', ')}.`] }; } // ZOR-1
  const eng = await kabulEngeli(db, { kimlik: '00000000-0000-0000-0000-000000000000', dosya_ref: id }, 'Kabul');
  if (eng) return { hata: [409, eng] };
  if ((await db.query(`SELECT 1 FROM acik_is_kalemi p JOIN kabul_kaydi a ON a.kimlik = p.kabul_ref WHERE a.dosya_ref = $1 AND p.kapanis_zamani IS NULL LIMIT 1`, [id])).rowCount) return { hata: [409, 'Açık iş kalemi vardır.'] };
  if ((await db.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Koşullu Kabul' AND etki_onayi IS NOT NULL AND etki_onayi <> 'Onaylandı' LIMIT 1`, [id])).rowCount) return { hata: [409, 'Koşullu kabulün etki değerlendirmesi Teknik Müdür onayı bekliyor.'] }; // YG-415
  const gr = (await db.query(`SELECT test_grubu, bool_or(sonuc = 'Başarılı') basari FROM test_kaydi WHERE dosya_ref = $1 AND durum = 'Tamamlandı' GROUP BY test_grubu`, [id])).rows;
  if (gr.length >= 2 && !gr.some((x) => x.test_grubu === 'Arayüz / Bütünleşik' && x.basari)) return { hata: [409, 'Nihai kabul için Bütünleşik test bekleniyor.'] };
  // YG-082, YG-870 (KS-1): garanti başlangıcı yalnız garanti tanımlı dosyada yazılır; karar verilmemişse Dosya Sorumlusuna görev açılır.
  const gk = (await db.query(`SELECT garanti_tanimli, dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
  // DNT-162: nihai kabul dosyada bir kez kaydedilir (çift tıklamada ikinci kayıt ve ikinci garanti başlangıcı oluşmaz).
  const r = (await db.query(`INSERT INTO kabul_kaydi (dosya_ref, kabul_turu, garanti_baslangic, kaydeden_ref) SELECT $1,'Nihai Kabul',CASE WHEN $3 THEN (now() AT TIME ZONE 'Europe/Istanbul')::date END,$2 WHERE NOT EXISTS (SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul') RETURNING garanti_baslangic::text`, [id, kullanici, gk.garanti_tanimli === true])).rows[0];
  if (!r) return { hata: [409, 'Nihai kabul kaydedilmiştir.'] };
  if (gk.garanti_tanimli === null && gk.dosya_sorumlusu_ref) await kartAc(db, { tur: 'Garanti Kararı', kategori: 'islem', baslik: `${gk.dosya_no} · Garanti Kararı Verilmedi`, ozet: 'Dosyada garanti kararı verilmeden nihai kabul yapıldı; bu dosyada garanti oluşmamıştır.', sahipKullanici: gk.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
  return { garantiBaslangic: r.garanti_baslangic as string | null };
}
export async function nihaiKabulSirasi(db: Pool | PoolClient, dosya: string): Promise<string | null> {
  const r = (await db.query(`SELECT d.asama, EXISTS (SELECT 1 FROM kabul_kaydi a WHERE a.dosya_ref = d.kimlik AND a.kabul_turu = 'Nihai Kabul') verildi,
      EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti') AND e.teknik_kabul_sonucu IN ('Kabul', 'Koşullu Kabul', 'Paket Kabulü')) kabullu,
      (SELECT count(*)::int FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.is_emri_turu IN ('ON', 'EK', 'GR') AND e.statu = 'Tamamlandı' AND coalesce(e.teknik_kabul_sonucu, '') NOT IN ('Kabul', 'Koşullu Kabul', 'Paket Kabulü')) bekleyen
    FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!r) return 'Dosya bulunamadı.';
  if (r.verildi) return 'Nihai kabul kaydedilmiştir.';
  const eksik: string[] = [];
  if (!['Kontrol', 'Teslim'].includes(r.asama)) eksik.push(`dosyanın Kontrol aşamasına geçmesi (şu an ${r.asama ?? 'aşama yok'})`);
  if (!r.kabullu) eksik.push('iş emrinin teknik kabulü');
  else if (r.bekleyen) eksik.push(`${r.bekleyen} iş emrinin teknik kabulü`);
  return eksik.length ? `Nihai kabul için eksik: ${eksik.join('; ')}.` : null;
}

kapanisKaydet('Koşullu Kabul Etki Onayı', async (c, k, karar) => { // YG-415
  if (karar === 'Onayla' || karar === 'Reddet') await c.query(`UPDATE kabul_kaydi SET etki_onayi = $2 WHERE kimlik = $1::uuid`, [k.nesne_kimligi, karar === 'Onayla' ? 'Onaylandı' : 'Reddedildi']);
});

import type { Pool, PoolClient } from 'pg';

type Db = Pool | PoolClient;
type Form = { kod: string; ad: string; sql: string; teklifSonrasi: boolean };
const ISE = (t: string) => `SELECT 1 FROM ${t} x JOIN is_emri e ON e.kimlik = x.is_emri_ref WHERE e.dosya_ref = $1 LIMIT 1`;
const DOSYA = (t: string) => `SELECT 1 FROM ${t} WHERE dosya_ref = $1 LIMIT 1`;

/**
 * K4-K2 (CEO 28.12.2026, A): FR-ONR-002 iş emrinin işe başlama kaydına bağlıdır, başlangıç toplantısına (TPL-07) değil. Keşif dışındaki bir iş emrinde
 * (1) iş başlamış ya da Teknik Müdürün İşe Başlama Kontrolü verilmiştir (baslangic_sonucu Başlanabilir / Koşullu Başlanabilir; firma.ts isiBaslat) veya
 * (2) firmanın kabulde işaretlediği ön koşullar tamamdır (is_emri.firma_on_kosul bütün ON_KOSULLAR, süresi geçmiş kalibrasyon yok; firma.ts onKosulEksikleri ile aynı kural).
 * Keşif paketi olmayan eski dosyada kayıtlı başlangıç toplantısı da kabul edilir. Başlangıç toplantısı yalnız gerekli olması durumunda yapılır; yokluğu eksik form doğurmaz.
 */
const ISE_BASLAMA = `SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu <> 'KN' AND (e.baslangic_sonucu IN ('Başlanabilir', 'Koşullu Başlanabilir')
  OR (e.firma_on_kosul @> $2::text[] AND NOT EXISTS (SELECT 1 FROM firma_ekipmani f WHERE f.kurulus_ref = e.kurulus_ref AND f.kullanilabilir AND f.kalibrasyon_bitis < current_date))
  OR (EXISTS (SELECT 1 FROM baslangic_toplantisi t WHERE t.is_emri_ref = e.kimlik) AND NOT EXISTS (SELECT 1 FROM kesif_paketi k WHERE k.dosya_ref = $1))) LIMIT 1`;
/** K4b-K1 (CEO 28.12.2026, A): FR-ONR-002, firma onarım iş emrini kabul edene kadar aranmaz; iş başlamadan Yapılacaklar'da "Form Bekleniyor" görünmez. */
const ONARIM_KABUL = `SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu <> 'KN' AND statu NOT IN ('Taslak', 'İç Onayda', 'Kabul Bekliyor', 'Çekinceli', 'İptal', 'Yerine Geçti') LIMIT 1`;
/**
 * BLG-4 (CEO 30.12.2026): FR-OPS-004 dosyayı açan yola göre karşılanır. Dosya üç yolla açılır: (1) ihbar ekranındaki açılış kararı (dosya.ts /ihbar/:id/acilis;
 * Kabul, Koşullu Açılış ve acil geçici açılış dosya_acilis_karari yazar), (2) acil kısa kayıt (acil.ts acilDosyaAc, YG-259: acil ihbar beklemeden Kritik dosyaya
 * dönüşür; açılış kararı alınmaz, acil kayıt açılış onayının yerine geçer; eksik alanlar ayrıca "Acil açılış eksikleri" satırında tarihli izlenir) ve
 * (3) alt dosya (saha.ts /dosya/:id/alt-dosya, YG-003: ana dosyanın açılış kararıyla yürür). Açık bir dosyada ihbar ekranındaki Açılış Kararı formu artık
 * doldurulamayacağından (2) ve (3) için imkânsız bir "Form Bekleniyor" satırı çıkmaz.
 */
const ACILIS_ONAYI = `SELECT 1 FROM dosya d WHERE d.kimlik = $1 AND (EXISTS (SELECT 1 FROM dosya_acilis_karari a WHERE a.dosya_ref = d.kimlik) OR d.acil_gecici_acilis OR d.ana_dosya_ref IS NOT NULL) LIMIT 1`;
/** YG-635: zorunlu form seti kayıt türlerine bağlıdır. FR-TIC-001 kullanım dışıdır (YG-653). */
const FORMLAR: Form[] = [
  { kod: 'FR-OPS-009', ad: 'Hasar İhbar ve İlk Kayıt', sql: `SELECT 1 FROM dosya WHERE kimlik = $1 AND talep_ref IS NOT NULL`, teklifSonrasi: false },
  { kod: 'FR-OPS-001', ad: 'Taraf ve Yetki Kaydı', sql: DOSYA('dosya_tarafi'), teklifSonrasi: false },
  { kod: 'FR-OPS-002', ad: 'Dosya Kaydı', sql: `SELECT 1 FROM dosya WHERE kimlik = $1`, teklifSonrasi: false },
  { kod: 'FR-OPS-004', ad: 'Görev Kabul ve Açılış Onayı', sql: ACILIS_ONAYI, teklifSonrasi: false },
  { kod: 'RP-RAP-002', ad: 'Teknik Rapor', sql: DOSYA('teknik_rapor'), teklifSonrasi: true },
  { kod: 'FR-ONR-012', ad: 'Kapsam ve Metraj Cetveli', sql: DOSYA('kapsam_cetveli'), teklifSonrasi: true },
  { kod: 'FR-TIC-008', ad: 'Fiyat Teklifi', sql: DOSYA('fiyat_teklifi'), teklifSonrasi: true },
  { kod: 'FR-OPS-007', ad: 'Onay Kararı', sql: `SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND karar IS NOT NULL LIMIT 1`, teklifSonrasi: true },
  { kod: 'FR-OPS-008', ad: 'İş Emri', sql: DOSYA('is_emri'), teklifSonrasi: true },
  { kod: 'FR-ONR-002', ad: 'Onarım Alanı Teslimi ve İşe Başlama', sql: ISE_BASLAMA, teklifSonrasi: true },
  { kod: 'RP-RAP-001', ad: 'İlerleme Kaydı', sql: ISE('is_emri_ilerleme'), teklifSonrasi: true }, // TST2-04: yalnız Uygulama aşaması ve sonrasında aranır (aşağıda)
  { kod: 'FR-KLT-009', ad: 'Kabul Kaydı', sql: DOSYA('kabul_kaydi'), teklifSonrasi: true },
];

/** YG-636: koşula bağlı formlar; koşul gerçekleşince zorunlu sete eklenir. */
const KOSULLU: (Form & { kosul: string })[] = [
  { kod: 'FR-KLT-001', ad: 'Kontrol Noktası (ITP) · A/B sınıfı iş', kosul: `SELECT 1 FROM kalite_plani WHERE dosya_ref = $1 AND durum = 'Onaylı' AND kabul_sinifi IN ('A', 'B') LIMIT 1`, sql: ISE('kontrol_noktasi'), teklifSonrasi: true },
  { kod: 'FR-MLZ-003', ad: 'Malzeme Giriş Kabulü · teslim alınan malzeme', kosul: `SELECT 1 FROM tedarik_siparisi WHERE dosya_ref = $1 AND statu IN ('Kısmi Teslim', 'Teslim Alındı', 'Kapalı') LIMIT 1`, sql: `SELECT 1 FROM malzeme_giris_kabulu m JOIN tedarik_siparisi s ON s.kimlik = m.siparis_ref WHERE s.dosya_ref = $1 LIMIT 1`, teklifSonrasi: true },
  { kod: 'FR-UYG-004', ad: 'Kök Neden Analizi · Majör/Kritik uygunsuzluk', kosul: `SELECT 1 FROM uygunsuzluk WHERE dosya_ref = $1 AND sinif IN ('Majör', 'Kritik') AND statu <> 'Geçersiz' LIMIT 1`, sql: `SELECT 1 FROM uygunsuzluk u WHERE u.dosya_ref = $1 AND u.sinif IN ('Majör', 'Kritik') AND u.statu <> 'Geçersiz' AND NOT EXISTS (SELECT 1 FROM kok_neden_analizi k WHERE k.uygunsuzluk_ref = u.kimlik) HAVING count(*) = 0`, teklifSonrasi: true },
  { kod: 'FR-ISG-001', ad: 'İzin Belgesi Kaydı · sıcak iş', kosul: `SELECT 1 FROM form_kaydi WHERE dosya_ref = $1 AND form_kodu = 'FR-ONR-004' LIMIT 1`, sql: ISE('calisma_izni_belgesi'), teklifSonrasi: true },
  { kod: 'FR-TIC-004', ad: 'Avans ve Mahsup İzleme · firma avansı', kosul: `SELECT 1 FROM firma_malzeme_avansi WHERE dosya_ref = $1 LIMIT 1`, sql: DOSYA('hakedis_mahsubu'), teklifSonrasi: true },
];
/** YG-1531: gövde malzemesinden kontrol listesi ve ana branş eşlemesi; "Bilinmiyor" geçici yanıttır, eşleme vermez. */
export const GOVDE_ESLEME: Record<string, { kontrolListesi: string | null; tur: string; branslar: string[] }> = {
  'Fiber': { kontrolListesi: 'KL-TEK-003', tur: 'Kompozit', branslar: ['KOMPOZIT-01'] },
  'Çelik': { kontrolListesi: 'KL-TEK-002', tur: 'Metal', branslar: ['CELIK-01'] },
  'Alüminyum': { kontrolListesi: 'KL-TEK-002', tur: 'Metal', branslar: ['ALUMINYUM-01'] },
  'Ahşap': { kontrolListesi: null, tur: 'Ahşap', branslar: ['AHSAP-01'] },
};
/** YG-636: onaylı teklif kalemlerinin ana branşına (kartela kodu öneki) göre istenen formlar. Ana branş → kontrol listesi, proses kaydı, test grubu. */
const BRANS_FORM: { kod: string; ad: string; branslar: string[]; sql: string }[] = [
  ...([
    ['KL-TEK-002', ['CELIK-01', 'ALUMINYUM-01', 'METAL-01']], ['KL-TEK-003', ['KOMPOZIT-01']], ['KL-TEK-004', ['MAKINE-01', 'TAHRIK-01', 'JENERATOR-01']],
    ['KL-TEK-005', ['POMPA-01', 'TEMIZSU-01', 'SANITASYON-01', 'ATIK-01']], ['KL-TEK-006', ['AKU-01', 'ELEKTRIK-01', 'JENERATOR-01']], ['KL-TEK-007', ['ELEKTRIK-01']],
    ['KL-TEK-008', ['OTOMASYON-01', 'SEYIR-01']], ['KL-TEK-009', ['MANEVRA-01', 'HIDROLIK-01']], ['KL-TEK-010', ['GUVERTE-01', 'KALDIRMA-01']],
    ['KL-TEK-011', ['AKISKAN-01', 'GAZYAKIT-01']], ['KL-TEK-012', ['IKLIMLENDIRME-01', 'SOGUTMA-01']], ['KL-TEK-013', ['YANGIN-01']], ['KL-TEK-014', ['CAMKAPI-01']],
    ['KL-TEK-015', ['DEKORASYON-01', 'MARANGOZLUK-01', 'DOSEME-01', 'MUTFAK-01', 'KONFOR-01']],
  ] as [string, string[]][]).map(([kod, branslar]) => ({ kod, ad: 'Teknik Branş Kontrol Listesi', branslar, sql: `SELECT 1 FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND kontrol_listesi = '${kod}' AND statu <> 'İptal' LIMIT 1` })),
  { kod: 'FR-ONR-003', ad: 'Kaplama Uygulama Kaydı', branslar: ['BOYA-01', 'SUALTI-01'], sql: `SELECT 1 FROM form_kaydi WHERE dosya_ref = $1 AND form_kodu = 'FR-ONR-003' LIMIT 1` },
  { kod: 'FR-ONR-004', ad: 'Sıcak İş ve Kaynak Proses Kaydı', branslar: ['CELIK-01', 'ALUMINYUM-01', 'METAL-01'], sql: `SELECT 1 FROM form_kaydi WHERE dosya_ref = $1 AND form_kodu = 'FR-ONR-004' LIMIT 1` },
  { kod: 'FR-ONR-005', ad: 'Proses Kaydı (Kompozit Laminasyon ve Kür)', branslar: ['KOMPOZIT-01'], sql: `SELECT 1 FROM proses_kaydi WHERE dosya_ref = $1 AND proses_turu = 'Kompozit Laminasyon ve Kür' LIMIT 1` },
  { kod: 'FR-ONR-006', ad: 'Yapıştırma, Sızdırmazlık ve Dolgu Kaydı', branslar: ['CAMKAPI-01', 'TIK-01'], sql: `SELECT 1 FROM proses_kaydi WHERE dosya_ref = $1 AND proses_turu = 'Yapıştırma, Sızdırmazlık ve Dolgu' LIMIT 1` },
  { kod: 'FR-ONR-007', ad: 'Mekanik Montaj ve Tork Kaydı', branslar: ['MAKINE-01', 'TAHRIK-01', 'MANEVRA-01', 'GUVERTE-01', 'KALDIRMA-01', 'POMPA-01'], sql: `SELECT 1 FROM form_kaydi WHERE dosya_ref = $1 AND form_kodu = 'FR-ONR-007' LIMIT 1` },
  { kod: 'FR-ONR-008', ad: 'Elektrik Kablo ve Terminasyon Kaydı', branslar: ['ELEKTRIK-01', 'AKU-01', 'OTOMASYON-01', 'SEYIR-01', 'AV-01', 'JENERATOR-01'], sql: `SELECT 1 FROM form_kaydi WHERE dosya_ref = $1 AND form_kodu = 'FR-ONR-008' LIMIT 1` },
  { kod: 'FR-ONR-009', ad: 'Borulama ve Basınçlı Bağlantı Montaj Kaydı', branslar: ['AKISKAN-01', 'TEMIZSU-01', 'SANITASYON-01', 'GAZYAKIT-01', 'IKLIMLENDIRME-01', 'SOGUTMA-01', 'YANGIN-01', 'HIDROLIK-01'], sql: `SELECT 1 FROM form_kaydi WHERE dosya_ref = $1 AND form_kodu = 'FR-ONR-009' LIMIT 1` },
  { kod: 'FR-KLT-004', ad: 'Test Kaydı · Gövde ve Yapısal', branslar: ['CELIK-01', 'ALUMINYUM-01', 'METAL-01', 'KOMPOZIT-01', 'AHSAP-01'], sql: `SELECT 1 FROM test_kaydi WHERE dosya_ref = $1 AND test_grubu = 'Gövde ve Yapısal' LIMIT 1` },
  { kod: 'FR-KLT-005', ad: 'Test Kaydı (Basınç, Sızdırmazlık ve Akış)', branslar: ['AKISKAN-01', 'TEMIZSU-01', 'SANITASYON-01', 'GAZYAKIT-01', 'IKLIMLENDIRME-01', 'SOGUTMA-01', 'YANGIN-01', 'HIDROLIK-01', 'POMPA-01'], sql: `SELECT 1 FROM test_kaydi WHERE dosya_ref = $1 AND test_grubu = 'Tesisat ve Yardımcı' LIMIT 1` },
  { kod: 'FR-KLT-006', ad: 'Test Kaydı (Elektrik, Alarm ve İşlev)', branslar: ['ELEKTRIK-01', 'AKU-01', 'OTOMASYON-01', 'SEYIR-01', 'AV-01', 'JENERATOR-01'], sql: `SELECT 1 FROM test_kaydi WHERE dosya_ref = $1 AND test_grubu IN ('Elektrik/Elektronik', 'Seyir ve Haberleşme') LIMIT 1` },
  { kod: 'FR-KLT-007', ad: 'Test Kaydı (Deniz Denemesi)', branslar: ['MAKINE-01', 'TAHRIK-01', 'MANEVRA-01'], sql: `SELECT 1 FROM test_kaydi WHERE dosya_ref = $1 AND test_grubu = 'Makine ve Tahrik' LIMIT 1` },
];
/** YG-636: onaylı iş emri bedeli olan ve teknik kabulü yapılan işte hakediş. */
const HAKEDIS = { kod: 'FR-TIC-003', ad: 'Hakediş · teknik kabulü yapılan iş', kosul: `SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND coalesce(firma_bedeli_eur, 0) > 0 AND teknik_kabul_sonucu IN ('Kabul', 'Koşullu Kabul') LIMIT 1`, sql: DOSYA('hakedis'), teklifSonrasi: true };
export type FormDurumu = { kod: string; ad: string; var: boolean; istisna?: string };
/**
 * BLG-1 (CEO 29.12.2026): "Form Bekleniyor" satırının gideceği yer; formun gerçekte girildiği bölüm (dosya sayfasındaki blok başlığı) veya dış kullanıcı.
 * bolum: Dosya sayfasında bölüm başlığı. dis: işi yapan dış taraf (LGM ekranında bölüm yoktur), yer: dış tarafın ekranındaki yer. Yeni zorunlu form eklenince burası da doldurulur (statik test).
 */
export type FormHedefi = { bolum?: string; dis?: string; yer?: string; /** BLG-4: bölüm dosya sayfasında değilse kullanıcıya yazılacak açıklama (bölüm aranmaz). */ not?: string };
export const FORM_HEDEFI: Record<string, FormHedefi> = {
  'FR-OPS-009': { bolum: 'Taraflar' }, 'FR-OPS-001': { bolum: 'Taraflar' }, 'FR-OPS-002': { bolum: 'Taraflar' }, 'FR-OPS-004': { not: 'Açılış kararı ihbar ekranında, dosya açılırken verilir; açılmış dosyada bu ekrandan girilmez. Kayıt eksik görünüyorsa Yardım | BT Destek\'e bildiriniz.' },
  'RP-RAP-002': { bolum: 'Teknik Rapor' }, 'FR-ONR-012': { bolum: 'Kapsam ve Metraj Cetveli' }, 'FR-TIC-008': { bolum: 'Fiyat Teklifleri' }, 'FR-OPS-007': { bolum: 'Fiyat Teklifleri' },
  'FR-OPS-008': { bolum: 'İş Emirleri' }, 'FR-ONR-002': { bolum: 'İş Emirleri' }, 'RP-RAP-001': { dis: 'Çözüm Ortağı', yer: 'firma portalında iş emrinin İlerleme bölümü' } /* BLG-5 (CEO 31.12.2026): ilerleme kaydını yalnız çözüm ortağı girer (firma.ts /firma-portal/is-emri/:id/ilerleme); LGM doğrular */, 'FR-KLT-009': { bolum: 'Teknik Kabul' },
  'FR-KLT-001': { bolum: 'Kontrol Noktaları' }, 'FR-MLZ-003': { bolum: 'Tedarik' }, 'FR-UYG-004': { bolum: 'Uygunsuzluklar' },
  'FR-ISG-001': { dis: 'Çözüm Ortağı', yer: 'iş emrindeki Çalışma İzni Belgesi alanı' }, 'FR-TIC-004': { bolum: 'Ödeme ve Fatura' },
  'FR-TIC-003': { dis: 'Çözüm Ortağı', yer: 'iş emrindeki Hakediş adımı' },
  ...Object.fromEntries(['KL-TEK-001', 'KL-TEK-002', 'KL-TEK-003', 'KL-TEK-004', 'KL-TEK-005', 'KL-TEK-006', 'KL-TEK-007', 'KL-TEK-008', 'KL-TEK-009', 'KL-TEK-010', 'KL-TEK-011', 'KL-TEK-012', 'KL-TEK-013', 'KL-TEK-014', 'KL-TEK-015'].map((k) => [k, { bolum: 'Kontrol Listeleri' }])),
  'FR-ONR-003': { bolum: 'Sözlükten Üretilen Formlar' }, 'FR-ONR-004': { bolum: 'Sözlükten Üretilen Formlar' }, 'FR-ONR-007': { bolum: 'Sözlükten Üretilen Formlar' }, 'FR-ONR-008': { bolum: 'Sözlükten Üretilen Formlar' }, 'FR-ONR-009': { bolum: 'Sözlükten Üretilen Formlar' },
  'FR-ONR-005': { bolum: 'İş Emirleri' }, 'FR-ONR-006': { bolum: 'İş Emirleri' }, // proses kaydı iş emrinin Saha Kayıtlarında (ProsesLgm)
  'FR-KLT-004': { bolum: 'Testler' }, 'FR-KLT-005': { bolum: 'Testler' }, 'FR-KLT-006': { bolum: 'Testler' }, 'FR-KLT-007': { bolum: 'Testler' },
};
/** BGN-2: Form Bekleniyor satırının sorumlu rolü (dış taraf FORM_HEDEFI.dis ile ayrıca). dosya.ts yapılacaklar ve Bugün aynı kuralı kullanır. */
export const formSorumlusu = (kod: string) => (/^(RP-RAP-002|FR-ONR-012|FR-KLT|KL-TEK|FR-ONR-00[3-9])/.test(kod) ? 'Teknik Uzman' : /^FR-TIC-00[348]/.test(kod) ? 'Muhasebe ve Finans Uzmanı' : 'Dosya Sorumlusu');

/** K32 (U1-092, tıklama azaltma): teknik kabulde önerilen kontrol listesi; onaylı teklif kalemlerinin branşına uyan ilk teknik branş listesi, yoksa ortak liste (KL-TEK-001). */
export async function onerilenKontrolListesi(db: Db, dosya: string): Promise<string> {
  const br = new Set((await db.query(`SELECT DISTINCT split_part(k.kartela_kodu, '.', 1) b FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi t ON t.kimlik = k.teklif_ref WHERE t.dosya_ref = $1 AND k.onay_durumu = 'Onaylandı' AND k.kartela_kodu IS NOT NULL`, [dosya])).rows.map((r) => r.b as string));
  return BRANS_FORM.find((f) => f.kod.startsWith('KL-TEK') && f.branslar.some((x) => br.has(x)))?.kod ?? 'KL-TEK-001';
}

/** Statik test için: zorunlu, koşullu, branş ve hakediş form kodlarının tamamı. */
export const TUM_FORM_KODLARI = (): string[] => [...FORMLAR.map((f) => f.kod), ...KOSULLU.map((f) => f.kod), HAKEDIS.kod, ...BRANS_FORM.map((f) => f.kod), 'KL-TEK-001'];
/** Teklif aşamasından önce kapanan dosyada yalnız o aşamaya kadarki formlar aranır. */
export async function zorunluFormlar(db: Db, dosya: string): Promise<FormDurumu[]> {
  const teklif = Boolean((await db.query(`SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND gonderim_zamani IS NOT NULL LIMIT 1`, [dosya])).rowCount);
  // Ek II §10.7: bakım ve planlı hizmette Teknik Rapor aranmaz.
  const planli = Boolean((await db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND oncelik = 'Planlı' AND dosya_niteligi <> 'Sigorta bağlantılı'`, [dosya])).rowCount);
  const l: FormDurumu[] = [];
  const { ON_KOSULLAR } = await import('./firma_ek.js'); // K4-K2: FR-ONR-002 ön koşul listesi (döngüsel yüklemeyi önlemek için geç yükleme)
  const onarimKabul = Boolean((await db.query(ONARIM_KABUL, [dosya])).rowCount);
  // BGN-2 (30.12.2026): form yapılabilir olmadan istenmez. İlerleme kaydı (RP-RAP-001), proses kayıtları ve testler onarım işi Aktif olunca; Kabul Kaydı (FR-KLT-009)
  // ve teknik branş kontrol listeleri (KL-TEK) teknik kabulde, yani onarım işi Tamamlandı olunca. Kapalı dosyada bütün set aranır.
  const isDurumu = (l: string[]) => `SELECT 1 FROM dosya d WHERE d.kimlik = $1 AND (d.statu IN ('Kapalı', 'Teknik Kapalı') OR EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.is_emri_turu NOT IN ('KN', 'AC') AND e.statu IN (${l.map((x) => `'${x}'`).join(', ')})))`;
  const isAktif = Boolean((await db.query(isDurumu(['Aktif', 'Durduruldu', 'Tamamlandı', 'Kapalı']), [dosya])).rowCount);
  const isBitti = Boolean((await db.query(isDurumu(['Tamamlandı', 'Kapalı']), [dosya])).rowCount);
  // BKF-1 (CEO 31.12.2026): FR-KLT-001 kontrol noktası onarım iş emrine bağlı kayıttır (POST /is-emri/:id/kontrol-noktasi); onaylı kalite planı (ITP düzeni) Teklif
  // aşamasında kurulduğu için koşul erken sağlanıyor, iş emri olmadığından form girilemeyen bir "bekleyen form" olarak Bugün'de kalıyordu. Artık onarım işi Aktif olunca aranır.
  const AKTIFTE = new Set(['FR-KLT-001', 'RP-RAP-001', 'FR-ONR-003', 'FR-ONR-004', 'FR-ONR-005', 'FR-ONR-006', 'FR-ONR-007', 'FR-ONR-008', 'FR-ONR-009', 'FR-KLT-004', 'FR-KLT-005', 'FR-KLT-006', 'FR-KLT-007']);
  const zamani = (kod: string) => (kod === 'FR-KLT-009' || kod.startsWith('KL-TEK') ? isBitti : AKTIFTE.has(kod) ? isAktif : true);
  for (const f of FORMLAR) if (zamani(f.kod) && (teklif || !f.teklifSonrasi) && !(planli && f.kod === 'RP-RAP-002') && !(f.sql === ISE_BASLAMA && !onarimKabul)) l.push({ kod: f.kod, ad: f.ad, var: Boolean((await db.query(f.sql, f.sql === ISE_BASLAMA ? [dosya, ON_KOSULLAR] : [dosya])).rowCount) });
  for (const f of KOSULLU) if (zamani(f.kod) && (await db.query(f.kosul, [dosya])).rowCount) l.push({ kod: f.kod, ad: f.ad, var: Boolean((await db.query(f.sql, [dosya])).rowCount) });
  for (const f of [HAKEDIS]) if ((await db.query(f.kosul, [dosya])).rowCount) l.push({ kod: f.kod, ad: f.ad, var: Boolean((await db.query(f.sql, [dosya])).rowCount) });
  const br = new Set((await db.query(`SELECT DISTINCT split_part(k.kartela_kodu, '.', 1) b FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi t ON t.kimlik = k.teklif_ref WHERE t.dosya_ref = $1 AND k.onay_durumu = 'Onaylandı' AND k.kartela_kodu IS NOT NULL`, [dosya])).rows.map((r) => r.b as string));
  if (br.size && isBitti && (await db.query(`SELECT 1 FROM kesif WHERE dosya_ref = $1 LIMIT 1`, [dosya])).rowCount) l.push({ kod: 'KL-TEK-001', ad: 'Teknik Branş Kontrol Listesi · ortak', var: Boolean((await db.query(`SELECT 1 FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND kontrol_listesi = 'KL-TEK-001' AND statu <> 'İptal' LIMIT 1`, [dosya])).rowCount) });
  for (const f of BRANS_FORM) if (zamani(f.kod) && f.branslar.some((x) => br.has(x)) && !l.some((x) => x.kod === f.kod)) l.push({ kod: f.kod, ad: f.ad, var: Boolean((await db.query(f.sql, [dosya])).rowCount) });
  // Ek II: kullanılmayan zorunlu form için gerekçeli istisna ve eşdeğer kontrol.
  const ist = new Map((await db.query(`SELECT form_kodu, gerekce, esdeger_kontrol FROM zorunlu_form_istisnasi WHERE dosya_ref = $1`, [dosya])).rows.map((r) => [r.form_kodu as string, `${r.gerekce} · Eşdeğer kontrol: ${r.esdeger_kontrol}`]));
  for (const x of l) if (!x.var && ist.has(x.kod)) { x.var = true; x.istisna = ist.get(x.kod); }
  return l;
}

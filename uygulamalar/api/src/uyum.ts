import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeBagiKaydet } from './belge.js';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { onayMakami, rolSahipleri, rolSahibiMi } from './makam.js';
import { UUID, sayiGirdi, istanbulYil, istanbulAy, istanbulBugun } from './yat.js';
import { esit, firmaEkipmaniKayitGuncelle } from './kalan_arayuz.js';
import { olcumCihaziKayitGuncelle } from './kalite_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
/** RHB-3 (karar 128): GENEL-KURUL uyum takvim görevinin adı. */
export const GENEL_KURUL = 'Olağan genel kurul (GENEL-KURUL; hesap dönemi sonundan itibaren 3 ay içinde, 31 Mart)';
const HUD = 'Hukuk, Risk ve Uyum Direktörü'; const GMY = 'Genel Müdür Yardımcısı'; const MFM = 'Muhasebe ve Finans Uzmanı';
/** Matristeki "Muhasebe hizmeti" dış taraftır; içeride Muhasebe ve Finans Uzmanı izler. */
const rolEsle = (r: string | null) => !r ? HUD : r.startsWith('Muhasebe hizmeti') ? MFM : r;
const G = (d: Date | string) => new Date(d).toISOString().slice(0, 10);
const gunEkle = (d: Date, g: number) => new Date(d.getTime() + g * 86_400_000);

/** TST2-12: uyum görevinin son tarihi gün olarak tutulur; kart süresi o günün İstanbul saatiyle 23:59'u olur (sayfa ve kart aynı kalan süreyi gösterir). */
const gunSonu = (g: Date | string) => new Date(`${typeof g === 'string' ? g.slice(0, 10) : new Date(g.getTime() + 3 * 3_600_000).toISOString().slice(0, 10)}T23:59:00+03:00`);
/** YG-1546: olay gerçekleşince sorumlu role son tarihli görev açılır. */
export async function uyumOlay(db: Db, olay: string, nesneTuru: string, nesne: string, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const k of (await db.query(`SELECT * FROM uyum_kurali WHERE olay_kodu = $1`, [olay])).rows) n += await gorevAc(db, { mum: k.mum_no, ad: k.yukumluluk, nesneTuru, nesne, son: gunEkle(simdi, k.sure_gun), sorumlu: rolEsle(k.sorumlu_rol), dogrulayan: rolEsle(k.dogrulayan_rol), kanit: k.gerekli_kanit ?? 'Kanıt belgesi' });
  return n;
}
/**
 * UYM-1 (CEO 02.01.2027, karar 118): teslimde açılan "Fatura, e-Fatura/e-Arşiv düzenlenmesi ve süresi" (MUM-009) kontrolü ayrı kart açmaz; "Fatura ve Tahsilat" kartının içinde
 * tek kart olarak yürür. Uyum görevi kaydı (Uyum Görevleri sayfası, süre, hatırlatma ve iz) aynen açılır; kart özeti yasal son günü yazar, fatura kaydı (PDF) kanıt olur.
 */
export const FATURA_KARTINDA_IZLENEN = ['MUM-009'];
/**
 * UYM-2 (CEO 02.01.2027, karar 121): her fatura kaydında açılan "Hizmet tesliminde KDV hesaplanması; sigorta şirketine göre KDV/tevkifat" (MUM-011) uyum görevi ve
 * izleme kartı fatura kaydıyla kendiliğinden kapanır; kontrol kaldırılmaz (görev, süre ve iz aynen yazılır). KDV ve tevkifatı fatura kaydında program hesaplar; kanıt fatura PDF'idir.
 */
export const FATURA_KAYDIYLA_KAPANAN = ['MUM-011'];
async function gorevAc(db: Db, g: { mum: string | null; ad: string; nesneTuru: string; nesne: string; son: Date; sorumlu: string; dogrulayan: string; kanit: string }): Promise<number> {
  const r = await db.query(`INSERT INTO uyum_gorevi (mum_no, ad, nesne_turu, nesne, son_tarih, sorumlu_rol, dogrulayan_rol, gerekli_kanit) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING kimlik`, [g.mum, g.ad, g.nesneTuru, g.nesne, G(g.son), g.sorumlu, g.dogrulayan, g.kanit]);
  if (!r.rowCount) return 0;
  if (g.nesneTuru === 'Dosya' && g.mum && FATURA_KARTINDA_IZLENEN.includes(g.mum)) { await (await import('./ana_adim_karti.js')).anaAdimKartlari(db, g.nesne); return 1; } // UYM-1: kart yok; açıksa Fatura ve Tahsilat kartının süresi ve özeti güncellenir
  // Y-13 (K38): dosyaya bağlı görevde başlıkta dosya numarası yazar (sonda; başa yazılınca hasar dosyası izin listesi kartı Bugün dışına alıyordu); sorumlu Muhasebe ve Finans Uzmanıysa kart dosyanın ticari sorumlusuna düşer (atanmamışsa rol).
  // UYM-2 (K40): fatura numarasına bağlı görevde (dosya numarasız kart) faturanın dosya numarası başlıkta yazar.
  const dz = g.nesneTuru === 'Dosya' ? (await db.query(`SELECT dosya_no, ticari_sorumlu_ref FROM dosya WHERE kimlik::text = $1`, [g.nesne])).rows[0] as { dosya_no: string; ticari_sorumlu_ref: string | null } | undefined
    : g.nesneTuru === 'Fatura No' ? (await db.query(`SELECT d.dosya_no, d.ticari_sorumlu_ref FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.fatura_no = $1 ORDER BY f.olusturma_zamani DESC LIMIT 1`, [g.nesne])).rows[0] as { dosya_no: string; ticari_sorumlu_ref: string | null } | undefined : undefined;
  const kisi = dz?.ticari_sorumlu_ref && g.sorumlu === MFM ? dz.ticari_sorumlu_ref : null;
  // U4-Y03 (K39): başlık sözcük ortasında kesilmez ("…tevkifat " gibi); uzun adda son tam sözcükten sonra üç nokta. Kart türü SDL-M5 izleme kartıdır (BUGUNE_DUSMEZ): Uyum Görevleri sayfasında satırdır, Bugün'e düşmez.
  const ad = g.ad.length > 80 ? `${g.ad.slice(0, 80).replace(/[\s;,]+\S*$/, '')}…` : g.ad;
  await kartAc(db, { tur: 'Uyum Görevi', kategori: 'islem', baslik: `Uyum Görevi · ${ad}${dz ? ` (${dz.dosya_no})` : ''}`, ozet: `Gerekli kanıt: ${g.kanit}`, sonZaman: gunSonu(g.son), ...(kisi ? { sahipKullanici: kisi } : { sahipRol: await rolId(db, g.sorumlu) }), nesneTuru: 'Uyum Görevi', nesneKimligi: r.rows[0].kimlik });
  return 1;
}

/** YG-1548: yalnız engelleyici kuralda kanıt yoksa veya süresi dolmuşsa işlem durur; acil iş kanıt beklemez. */
export async function uyumEngeli(db: Db, olay: string, nesneTuru: string, nesne: string, acil = false): Promise<string | null> {
  if (acil) return null;
  for (const k of (await db.query(`SELECT mum_no, gerekli_kanit FROM uyum_kurali WHERE olay_kodu = $1 AND engelleyici`, [olay])).rows) {
    if ((await db.query(`SELECT 1 FROM uyum_gorevi WHERE mum_no = $1 AND nesne_turu = $2 AND nesne = $3 AND durum = 'Kapalı' AND (kanit_bitis IS NULL OR kanit_bitis >= current_date) LIMIT 1`, [k.mum_no, nesneTuru, nesne])).rowCount) continue;
    await uyumOlay(db, olay, nesneTuru, nesne);
    return `Bu işlem için kanıt bekleniyor: ${k.gerekli_kanit}.`;
  }
  return null;
}

/**
 * İş emri kapsamından uyum olayı: dalış, sıcak iş ve benzeri işler (MUM-047, MUM-048, MUM-054). Kartela kalemi işaretle tanınır; bu kelime kuralı yalnız kartela dışı serbest satırda yedektir.
 * İZN-1 (CEO 01.01.2027): zımpara sıcak iş sayılmaz; "kaynak" enerji/su kaynağı anlamında (kaynak geçiş, kaynak kilitleme, kaynak ve yayılım) eşleşmez.
 */
export const isEmriUyumOlaylari = (kapsam: string) => { const o: string[] = []; if (/dal[ıi]ş|dalg[ıi]ç|sualt/i.test(kapsam)) o.push('is_emri_dalis'); if (/s[ıi]cak iş|antifouling/i.test(kapsam) || /kayna[kğ](?!\s*(geçiş|kilit|ve yayılım))/i.test(kapsam)) o.push('is_emri_sicak'); return o; };

/** AÇ-K5 (CEO 27.12.2026): bugünkü kelime kuralı; kartela dışı serbest satırlarda yedek tespit ve kurulumdaki bir kezlik kartela işaretlemesi bununla yapılır. */
export const kelimeIzinGerektirir = (metin: string) => isEmriUyumOlaylari(metin).length > 0;

/**
 * KOD-5 (CEO 26.12.2026): keşif paketi satırlarından izin yazısı gerektirecek kapsam önceden bulunur (iş emri açılışındaki YG-1548 tespitiyle aynı kural: isEmriUyumOlaylari
 * ve uyum_kurali engelleyici kayıtları). Kanıtı dosyada alınmış (kapalı, süresi geçmemiş uyum görevi) kural yazılmaz; acil (Kritik) dosyada iş emri kanıt beklemediğinden boş döner.
 * Engel değildir; Keşif Paketi · LGM Kontrolü ve Onay ekranında bilgi uyarısıdır.
 * AÇ-K5 (CEO 27.12.2026): kartela kalemi olan satırda tespit kartelanın "İzin Gerektirir" işaretine dayanır (işaretsiz kalem, açıklamasında kelime geçse de uyarı vermez);
 * işaretli kalemin izin türü kelimeden bulunamazsa genel izin yazısı uyarısı çıkar. Kartela dışı serbest satırda kelime kuralı yedek olarak kalır.
 */
type IzinSatiri = { aciklama: string; kartela_kodu?: string | null; kartela_disi?: boolean | null };
/**
 * AÇ-K5, F5a-K11 (CEO 27.12.2026, A): satır başına izin olayları için ortak kural. Kartela kalemi olan satırda kartelanın "İzin Gerektirir" işaretine bakılır
 * (işaretsiz kalemde açıklamada kelime geçse de olay yoktur; işaretli kalemde olay türü kartela işlem adı ve açıklamadaki kelimeden bulunur). Kartela dışı serbest
 * satırda kelime kuralı (isEmriUyumOlaylari) yedektir. Keşif paketi uyarısı (kapsamIzinUyarilari), iş emri açılışındaki izin engeli ve Yüksek Riskli Çalışma tespiti bunu kullanır.
 */
export async function satirIzinOlaylari(db: Db, satirlar: IzinSatiri[]): Promise<{ olaylar: string[]; isaretli: boolean }[]> {
  const kodlar = [...new Set(satirlar.filter((s) => s.kartela_kodu && !s.kartela_disi).map((s) => s.kartela_kodu as string))];
  const kartela = new Map<string, { izin: boolean; islem: string }>((kodlar.length ? (await db.query(`SELECT DISTINCT ON (kod) kod, izin_gerektirir, islem FROM kartela_kalemi WHERE kod = ANY($1) ORDER BY kod, surum DESC`, [kodlar])).rows : []).map((r) => [r.kod as string, { izin: r.izin_gerektirir as boolean, islem: r.islem as string }]));
  return satirlar.map((s) => {
    const k = s.kartela_kodu && !s.kartela_disi ? kartela.get(s.kartela_kodu) : undefined;
    if (k && !k.izin) return { olaylar: [], isaretli: false };
    return { olaylar: isEmriUyumOlaylari(k ? `${k.islem} ${s.aciklama}` : s.aciklama), isaretli: Boolean(k) };
  });
}

/** F5a-K11: iş emri kalemlerinden (teklif kalemi → kapsam satırı → kartela kodu) izin olayları; kalemi olmayan iş emrinde kapsam metninde kelime kuralı yedektir. */
export async function isEmriIzinOlaylari(db: Db, kalemler: { aciklama: string; satir_ref: string | null }[], kapsam: string): Promise<string[]> {
  if (!kalemler.length) return isEmriUyumOlaylari(kapsam);
  const refs = [...new Set(kalemler.map((k) => k.satir_ref).filter((x): x is string => Boolean(x)))];
  const satir = new Map((refs.length ? (await db.query(`SELECT kimlik::text, kartela_kodu, kartela_disi FROM kapsam_satiri WHERE kimlik = ANY($1::uuid[])`, [refs])).rows : []).map((r) => [r.kimlik as string, r]));
  const l = await satirIzinOlaylari(db, kalemler.map((k) => ({ aciklama: k.aciklama, kartela_kodu: k.satir_ref ? satir.get(k.satir_ref)?.kartela_kodu ?? null : null, kartela_disi: k.satir_ref ? satir.get(k.satir_ref)?.kartela_disi ?? null : null })));
  return [...new Set(l.flatMap((x) => x.olaylar))];
}

/** F5a-K11: dosyanın yürüyen iş emirlerindeki izin olayları (Yüksek Riskli Çalışma tespiti); kalemi olmayan iş emrinde kapsam metni kelime kuralıyla. */
export async function dosyaIzinOlaylari(db: Db, dosya: string): Promise<string[]> {
  const o = new Set<string>();
  for (const e of (await db.query(`SELECT e.kimlik, coalesce(e.kapsam, '') kapsam FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu IN ('AC', 'ON', 'EK', 'GR') AND e.statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti', 'Kapalı')`, [dosya])).rows) {
    const k = (await db.query(`SELECT aciklama, satir_ref::text FROM is_emri_kalemi WHERE is_emri_ref = $1`, [e.kimlik])).rows as { aciklama: string; satir_ref: string | null }[];
    for (const x of await isEmriIzinOlaylari(db, k, e.kapsam)) o.add(x);
  }
  return [...o];
}

export async function kapsamIzinUyarilari(db: Db, dosya: string, satirlar: { satir_kodu: string; aciklama: string; kartela_kodu?: string | null; kartela_disi?: boolean | null }[], acil = false): Promise<{ satir: string; kalem: string; izin: string; yukumluluk: string }[]> {
  if (acil) return [];
  const l: { satir: string; kalem: string; izin: string; yukumluluk: string }[] = [];
  const kural = new Map<string, { mum_no: string; gerekli_kanit: string; yukumluluk: string; tamam: boolean }[]>();
  const tespit = await satirIzinOlaylari(db, satirlar);
  for (const [i, s] of satirlar.entries()) {
    const { olaylar, isaretli } = tespit[i]!; const k = isaretli;
    let kurallar = 0;
    for (const ol of olaylar) {
      if (!kural.has(ol)) {
        const kr = (await db.query(`SELECT k.mum_no, k.gerekli_kanit, k.yukumluluk, EXISTS (SELECT 1 FROM uyum_gorevi g WHERE g.mum_no = k.mum_no AND g.nesne_turu = 'Dosya' AND g.nesne = $2 AND g.durum = 'Kapalı' AND (g.kanit_bitis IS NULL OR g.kanit_bitis >= current_date)) tamam
          FROM uyum_kurali k WHERE k.olay_kodu = $1 AND k.engelleyici ORDER BY k.mum_no`, [ol, dosya])).rows;
        kural.set(ol, kr);
      }
      kurallar += kural.get(ol)!.length;
      for (const kr of kural.get(ol)!) if (!kr.tamam) l.push({ satir: s.satir_kodu, kalem: s.aciklama, izin: kr.gerekli_kanit ?? 'İzin yazısı', yukumluluk: kr.yukumluluk });
    }
    // İşaretli kartela kaleminin izin türü kelimeden ya da uyum kuralından bulunamazsa genel izin yazısı uyarısı çıkar.
    if (k && !kurallar) l.push({ satir: s.satir_kodu, kalem: s.aciklama, izin: 'İzin yazısı', yukumluluk: 'Kartelada izin gerektiren iş olarak işaretlidir; ilgili kurumdan izin yazısı alınır.' });
  }
  return l;
}

/** YG-1544: yılın her ayının 15'inde kayıtlı (girişi yapılmış, ayrılmamış) personel sayısının ortalaması. */
export async function ortalamaCalisan(db: Db, yil: number): Promise<number> {
  const r = await db.query(`SELECT avg((SELECT count(*) FROM personel_karti p WHERE p.ise_giris_tarihi <= g AND (p.ayrilis_tarihi IS NULL OR p.ayrilis_tarihi >= g)))::float n FROM generate_series(make_date($1, 1, 15), make_date($1, 12, 15), interval '1 month') g`, [yil]);
  return Math.round(Number(r.rows[0].n) * 10) / 10;
}

/** YG-1544: eşik kontrolü; çalışan sayısı veya bilanço eşiği aşılmışsa Hukuk, Risk ve Uyum Direktörüne VERBİS kaydı görevi (KVKK-06 envanteri esas) bir kez açılır. */
export async function verbisDegerlendir(db: Db, yil: number, simdi = new Date()) {
  const p = new Map((await db.query(`SELECT kod, deger FROM sistem_parametresi WHERE kod IN ('verbis_calisan_esigi', 'verbis_bilanco_esigi_tl')`)).rows.map((r) => [r.kod as string, Number(r.deger)]));
  const calisan = await ortalamaCalisan(db, yil); const bilanco = (await db.query(`SELECT toplam_tl::float t FROM yillik_bilanco WHERE yil = $1`, [yil])).rows[0]?.t as number | undefined;
  const calisanEsigi = p.get('verbis_calisan_esigi') ?? 50; const bilancoEsigi = p.get('verbis_bilanco_esigi_tl') ?? 100_000_000;
  const asildi = calisan > calisanEsigi || (bilanco !== undefined && bilanco > bilancoEsigi);
  if (asildi && await birKez(db, 'verbis_kayit', String(yil))) await gorevAc(db, { mum: null, ad: `VERBİS kaydı (${yil} eşik aşımı; KVKK-06 kişisel veri envanteri esas alınır)`, nesneTuru: 'Takvim', nesne: `verbis-${yil}`, son: gunEkle(simdi, 30), sorumlu: HUD, dogrulayan: HUD, kanit: 'VERBİS kayıt belgesi' });
  return { yil, ortalamaCalisan: calisan, bilancoTl: bilanco ?? null, calisanEsigi, bilancoEsigi, asildi };
}

/**
 * UYM-1 (karar 118): fatura kaydedilince (PDF zorunlu, FTR-1) dosyanın açık MUM-009 uyum görevine kanıt olarak bağlanır; fatura süresindeyse görev kapanır, süre aşılmışsa doğrulama mevcut kuralla (YK-1) doğrulayan role düşer.
 * Fatura tarihi yasal son günü geçtiyse izde yazılır. Ayrı "Uyum Görevi" kartı yoktur.
 */
export async function faturaUyumKaniti(db: Db, g: { dosya: string; belge: string; kullanici: string; faturaNo: string; faturaTarihi: string }): Promise<number> {
  let n = 0;
  for (const u of (await db.query(`SELECT kimlik, ad, dogrulayan_rol, son_tarih::text son FROM uyum_gorevi WHERE nesne_turu = 'Dosya' AND nesne = $1 AND mum_no = ANY($2) AND durum = 'Açık'`, [g.dosya, FATURA_KARTINDA_IZLENEN])).rows) {
    // UYM-1: fatura PDF'i (FTR-1) ve fatura tarihi yasal son günde ya da önceyse kontrolü program sonuçlandırır (ayrı kart ve onay yok, SDL-4); süre aşılmışsa yalnız o zaman
    // mevcut doğrulama yolu (YK-1) doğrulayan role kartla düşer (istisna).
    const surede = g.faturaTarihi <= u.son;
    await db.query(`UPDATE uyum_gorevi SET kanit_belge_ref = $2, yukleyen_ref = $3, durum = CASE WHEN $4 THEN 'Kapalı' ELSE 'Kanıt Yüklendi' END, kapanis_zamani = CASE WHEN $4 THEN now() END WHERE kimlik = $1 AND durum = 'Açık'`, [u.kimlik, g.belge, g.kullanici, surede]);
    const rid = await rolId(db, u.dogrulayan_rol);
    if (!surede && rid && !(await db.query(`SELECT 1 FROM is_karti WHERE tur = 'Uyum Görevi Doğrulama' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [u.kimlik])).rowCount)
      await kartAc(db, { tur: 'Uyum Görevi Doğrulama', kategori: 'islem', baslik: `Uyum Kanıtını Doğrula · ${String(u.ad).slice(0, 70)}`, ozet: `Fatura ${g.faturaNo} (${g.faturaTarihi.split('-').reverse().join('.')}) kanıt olarak bağlandı; inceleyip Doğrula ve Kapat deyiniz.`, sonZaman: gunSonu(u.son), sahipRol: rid, nesneTuru: 'Uyum Görevi', nesneKimligi: u.kimlik });
    await izYaz(db, { aktor: g.kullanici, eylem: surede ? 'Uyum Görevi Kapandı' : 'Uyum Kanıtı Faturadan Bağlandı', nesneTuru: 'Uyum Görevi', nesneKimligi: u.kimlik, yeni: { fatura: g.faturaNo, tarih: g.faturaTarihi, surede: g.faturaTarihi <= u.son }, gerekce: surede ? 'UYM-1: fatura yasal süre içinde düzenlendi; Fatura ve Tahsilat kaydıyla program kapattı' : 'UYM-1: fatura yasal süre sonrasında düzenlendi; doğrulama doğrulayan role düştü', sonuc: 'Başarılı', kanal: 'Sistem' });
    n++;
  }
  n += await faturaKaydiylaKapat(db, { faturaNo: g.faturaNo, belge: g.belge, kullanici: g.kullanici });
  return n;
}

/** UYM-2 (karar 121): fatura numarasına bağlı açık MUM-011 görevi fatura kaydıyla kapanır; kanıt fatura PDF'idir, izleme kartı Tamamlandı olur ve iz yazılır. */
async function faturaKaydiylaKapat(db: Db, g: { faturaNo: string; belge: string | null; kullanici: string | null }): Promise<number> {
  let n = 0;
  for (const u of (await db.query(`UPDATE uyum_gorevi SET durum = 'Kapalı', kanit_belge_ref = coalesce(kanit_belge_ref, $3), yukleyen_ref = coalesce(yukleyen_ref, $4), kapanis_zamani = now() WHERE nesne_turu = 'Fatura No' AND nesne = $1 AND mum_no = ANY($2) AND durum IN ('Açık', 'Kanıt Yüklendi') RETURNING kimlik`, [g.faturaNo, FATURA_KAYDIYLA_KAPANAN, g.belge, g.kullanici])).rows) {
    await db.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE tur IN ('Uyum Görevi', 'Uyum Görevi Doğrulama') AND nesne_kimligi = $1 AND durum IN ('Bekliyor', 'İade Edildi')`, [u.kimlik]);
    await izYaz(db, { aktor: g.kullanici, eylem: 'Uyum Görevi Kapandı', nesneTuru: 'Uyum Görevi', nesneKimligi: u.kimlik, yeni: { fatura: g.faturaNo }, gerekce: 'UYM-2 (CEO 02.01.2027): KDV ve tevkifat fatura kaydında program tarafından hesaplandı; fatura kaydıyla kendiliğinden kapandı', sonuc: 'Başarılı', kanal: 'Sistem' });
    n++;
  }
  return n;
}

/** UYM-2 (karar 121): önceden açılmış MUM-011 görevleri, faturası kaydedilmişse (PDF'li) aynı kuralla kapanır. Silinmez; ikinci çalışmada 0. */
export async function uyumKdvGorevleriniKapat(db: Db): Promise<number> {
  let n = 0;
  for (const f of (await db.query(`SELECT DISTINCT f.fatura_no, f.fatura_pdf_ref::text belge FROM uyum_gorevi u JOIN musteri_faturasi f ON f.fatura_no = u.nesne WHERE u.nesne_turu = 'Fatura No' AND u.mum_no = ANY($1) AND u.durum IN ('Açık', 'Kanıt Yüklendi') AND f.durum IN ('Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi')`, [FATURA_KAYDIYLA_KAPANAN])).rows)
    n += await faturaKaydiylaKapat(db, { faturaNo: f.fatura_no, belge: f.belge, kullanici: null });
  return n;
}

/** UYM-1 (karar 118): önceden açılmış "Uyum Görevi · Fatura…" kartları silinmez; "Fatura ve Tahsilat kartıyla birleştirildi" notuyla kapanır (uyum görevi kaydı açık kalır). İkinci çalışmada 0. */
export async function uyumFaturaKartlariniBirlestir(db: Db): Promise<number> {
  const l = (await db.query(`SELECT k.kimlik, u.nesne FROM is_karti k JOIN uyum_gorevi u ON u.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Uyum Görevi' AND k.durum = 'Bekliyor' AND u.nesne_turu = 'Dosya' AND u.mum_no = ANY($1)`, [FATURA_KARTINDA_IZLENEN])).rows;
  for (const k of l) {
    if (!(await db.query(`UPDATE is_karti SET durum = 'Yerine Geçti', kapanma_zamani = now() WHERE kimlik = $1 AND durum = 'Bekliyor'`, [k.kimlik])).rowCount) continue;
    await izYaz(db, { aktor: null, eylem: 'Kart Birleştirildi', kanal: 'Sistem', nesneTuru: 'Uyum Görevi', nesneKimligi: k.kimlik, yeni: { dosya: k.nesne }, gerekce: 'UYM-1 (CEO 02.01.2027): Fatura ve Tahsilat kartıyla birleştirildi; uyum görevi kaydı açık, kanıtı fatura kaydıdır.', sonuc: 'Başarılı' });
    await (await import('./ana_adim_karti.js')).anaAdimKartlari(db, k.nesne);
  }
  return l.length;
}

/**
 * UYM-Ö2 (CEO 02.01.2027, karar 125): UYM-1 öncesinde kendi "Uyum Görevi" kartıyla açılmış eski MUM-009 fatura uyum görevleri (kartları K39/K40'ta birleşti)
 * Uyum Görevleri sayfasında açık kalmaz; "birleştirildi (UYM-1)" notuyla kapanır. Kayıt silinmez; not denetim izine yazılır. UYM-1 sonrasında açılan görevlerin kartı
 * olmadığından bunlara dokunulmaz (Fatura ve Tahsilat kartının süresi onlardan okunur). İkinci çalışmada 0.
 */
export async function uyumEskiFaturaGorevleriniKapat(db: Db): Promise<number> {
  let n = 0;
  for (const u of (await db.query(`UPDATE uyum_gorevi u SET durum = 'Kapalı', kapanis_zamani = now() WHERE u.nesne_turu = 'Dosya' AND u.mum_no = ANY($1) AND u.durum = 'Açık'
      AND EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Uyum Görevi' AND k.nesne_kimligi = u.kimlik::text) RETURNING u.kimlik, u.nesne`, [FATURA_KARTINDA_IZLENEN])).rows) {
    await izYaz(db, { aktor: null, eylem: 'Uyum Görevi Kapandı', kanal: 'Sistem', nesneTuru: 'Uyum Görevi', nesneKimligi: u.kimlik, yeni: { durum: 'Kapalı', not: 'Birleştirildi (UYM-1)' }, gerekce: 'UYM-Ö2 (CEO 02.01.2027, karar 125): birleştirildi (UYM-1); fatura süresi Fatura ve Tahsilat kartında izlenir, kayıt silinmedi.', sonuc: 'Başarılı' });
    await (await import('./ana_adim_karti.js')).anaAdimKartlari(db, u.nesne);
    n++;
  }
  return n;
}

/** YG-1546, YG-1549: hatırlatma, eskalasyon ve takvimden görev. */
export async function uyumIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = await uyumFaturaKartlariniBirlestir(db) + await uyumEskiFaturaGorevleriniKapat(db) + await uyumKdvGorevleriniKapat(db); /* UYM-1, UYM-Ö2, UYM-2 */ const bugun = istanbulBugun(simdi); const ay = istanbulAy(simdi); const yil = istanbulYil(simdi); const donem = `${yil}-${String(ay + 1).padStart(2, '0')}`; // DNT-101: UTC günü değil İstanbul günü
  const T = async (ad: string, rol: string, dogrulayan: string, kanit: string, gun: number) => { if (await birKez(db, 'uyum_takvim', `${ad}:${donem}`)) n += await gorevAc(db, { mum: null, ad, nesneTuru: 'Takvim', nesne: donem, son: new Date(Date.UTC(yil, ay, gun)), sorumlu: rol, dogrulayan, kanit }); };
  await T('Aylık muhtasar beyanname', MFM, 'Ticari İşler Direktörü', 'Beyanname ve tahakkuk', 26);
  if (ay === 5 || ay === 9) await T('Oda aidatı', MFM, 'Ticari İşler Direktörü', 'Ödeme belgesi', 28);
  // RHB-3 (CEO 02.01.2027, karar 128): GENEL-KURUL kartı. Olağan genel kurul hesap dönemi sonundan itibaren 3 ay içinde (TTK 617/1); görev Şubat başında açılır,
  // son tarih 31 Mart. Hazırlık takvimini ve belgeleri CEO Asistanı derler, CEO doğrular (genel kurulun yapılmasını CEO sağlar). Yıllık Gözden Geçirme (TPL-05) de Mart ayındadır.
  if (ay === 1) await T(GENEL_KURUL, 'CEO Asistanı', 'CEO', 'Genel kurul kararı ve karar defteri kaydı', new Date(Date.UTC(yil, 2, 0)).getUTCDate() + 31);
  if (ay === 0) { await T('VERBİS eşik kontrolü', HUD, HUD, 'Eşik kontrol notu', 31); await T('Hakem heyeti parasal sınırı kontrolü', HUD, HUD, 'Güncel sınır notu', 31); await verbisDegerlendir(db, yil - 1, simdi); }
  for (const g of (await db.query(`SELECT kimlik, ad, sorumlu_rol, son_tarih::text son FROM uyum_gorevi WHERE durum <> 'Kapalı'`)).rows) {
    const kalan = Math.round((new Date(g.son).getTime() - new Date(bugun).getTime()) / 86_400_000);
    if (kalan <= 3 && kalan >= 0 && await birKez(db, 'uyum_hatir', g.kimlik)) { await bildir(db, { olay: `uyum-hatir:${g.kimlik}`, kullanicilar: await rolSahipleri(db, await rolId(db, g.sorumlu_rol)), baslik: `Uyum Görevi Yaklaşıyor · ${g.ad.slice(0, 60)}`, ozet: `Son tarih: ${g.son}` }); n++; }
    if (kalan < 0 && await birKez(db, 'uyum_gecti', g.kimlik)) {
      const r = await rolId(db, g.sorumlu_rol); const ust = g.sorumlu_rol === 'CEO' || g.sorumlu_rol === GMY ? [] : await rolSahipleri(db, await onayMakami(db, r));
      await bildir(db, { olay: `uyum-gecti:${g.kimlik}`, kullanicilar: [...ust, ...await rolSahipleri(db, await rolId(db, GMY))], baslik: `⚠ Uyum Görevi Süresi Geçti · ${g.ad.slice(0, 60)}`, ozet: `Son tarih: ${g.son}`, oncelik: 'Yüksek' }); n++;
    }
  }
  n += await sureUyariIsle(db, simdi);
  return n;
}

/** YG-531, YG-532, YG-533: her eşik için bir kez; sözleşme 90, 45, 15; belge 60, 30; BT varlığı 30 gün. */
export async function sureUyariIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0; const bugun = istanbulBugun(simdi); // DNT-101: UTC günü değil İstanbul günü
  const kalan = (d: Date | string) => Math.round((new Date(G(d)).getTime() - new Date(bugun).getTime()) / 86_400_000);
  const esik = (k: number, l: number[]) => l.filter((e) => k <= e && k >= 0).sort((a, b) => a - b)[0];
  const uyar = async (ad: string, id: string, e: number, kisiler: string[], baslik: string, ozet: string) => { if (kisiler.length && await birKez(db, ad, `${id}:${e}`)) { await bildir(db, { olay: `${ad}:${id}:${e}`, kullanicilar: kisiler, baslik, ozet, oncelik: e <= 15 ? 'Yüksek' : 'Normal', eposta: true }, simdi); n++; } };
  const ust = [...await rolSahipleri(db, await rolId(db, HUD)), ...await rolSahipleri(db, await rolId(db, GMY)), ...await rolSahipleri(db, await rolId(db, 'CEO')), ...await rolSahipleri(db, await rolId(db, 'Strateji ve Paydaş İlişkileri Direktörü'))];
  const sc = await rolSahipleri(db, await rolId(db, 'Paydaş Yönetimi Uzmanı')); const sy = await rolSahipleri(db, await rolId(db, 'Bilgi İşlem Uzmanı')); const kk = await rolSahipleri(db, await rolId(db, 'Kalite Uzmanı'));
  for (const s of (await db.query(`SELECT s.kimlik, s.sozlesme_turu, s.bitis, s.fesih_bildirim_son, s.kaydeden_ref, coalesce(u.ticari_unvan, tr.unvan_ad_soyad, s.taraf_adi) ticari_unvan FROM sozlesme_kaydi s LEFT JOIN kurulus u ON u.kimlik = s.kurulus_ref LEFT JOIN taraf tr ON tr.kimlik = s.taraf_ref WHERE s.durum = 'Yürürlükte' AND (s.bitis IS NOT NULL OR s.fesih_bildirim_son IS NOT NULL)`)).rows) {
    if (s.bitis) { const e = esik(kalan(s.bitis), [90, 45, 15]); if (e) await uyar('sozlesme_bitis', s.kimlik, e, [s.kaydeden_ref, ...ust], `Sözleşme Yenilemesi · ${e} Gün`, `${s.ticari_unvan} · ${s.sozlesme_turu} · Bitiş: ${G(s.bitis)}`); }
    if (s.fesih_bildirim_son) { const e = esik(kalan(s.fesih_bildirim_son), [90, 45, 15]); if (e) await uyar('sozlesme_fesih', s.kimlik, e, [s.kaydeden_ref, ...ust], `Fesih Bildirimi Son Günü · ${e} Gün`, `${s.ticari_unvan} · ${s.sozlesme_turu} · Son gün: ${G(s.fesih_bildirim_son)}`); }
  }
  for (const b of (await db.query(`SELECT b.kimlik, b.tur, b.gecerlilik_bitis, u.kimlik AS firma, u.ticari_unvan FROM sicil_belgesi b JOIN kurulus u ON u.kimlik = b.kurulus_ref WHERE b.gecerlilik_bitis IS NOT NULL AND u.ag_statusu <> 'Çıkarıldı'`)).rows) {
    const e = esik(kalan(b.gecerlilik_bitis), [60, 30]); if (!e) continue;
    const ku = (await db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [b.firma])).rows.map((r) => r.kullanici_ref as string);
    await uyar('sicil_belge', b.kimlik, e, [...sc, ...ku], `Belge Süresi Doluyor · ${e} Gün`, `${b.ticari_unvan} · ${b.tur} · Bitiş: ${G(b.gecerlilik_bitis)}`);
  }
  for (const y of (await db.query(`SELECT kullanici_ref, sahip_ad, bitis_tarihi FROM yat_yetkilisi_kaydi WHERE belge_durumu = 'Geçerli' AND bitis_tarihi IS NOT NULL`)).rows) { const e = esik(kalan(y.bitis_tarihi), [60, 30]); if (e) await uyar('yetki_belge', y.kullanici_ref, e, [y.kullanici_ref, ...await rolSahipleri(db, await rolId(db, 'Müşteri ve Paydaş Gelişim Uzmanı'))], `Yetki Belgesi Süresi Doluyor · ${e} Gün`, `${y.sahip_ad} · Bitiş: ${G(y.bitis_tarihi)}`); }
  for (const k of (await db.query(`SELECT kimlik, ad_soyad, least(yeterlilik_bitis, police_bitis) b FROM kaptan_kaydi`)).rows) { const e = esik(kalan(k.b), [60, 30]); if (e) await uyar('kaptan_belge', k.kimlik, e, sc, `Kaptan Belgesi Süresi Doluyor · ${e} Gün`, `${k.ad_soyad} · Bitiş: ${G(k.b)}`); }
  for (const c of (await db.query(`SELECT kimlik, ad, seri_no, (kalibrasyon_tarihi + make_interval(months => aralik_ay))::date b FROM olcum_cihazi WHERE kabul`)).rows) {
    const k = kalan(c.b); if (k < 0) { await olcumCihaziKayitGuncelle(db, { kimlik: esit(c.kimlik) }, { kabul: false }); n++; continue; } // YG-533: süresi geçen kullanılabilir görünmez
    const e = esik(k, [60, 30]); if (e) await uyar('kalibrasyon', c.kimlik, e, kk, `Kalibrasyon Süresi Doluyor · ${e} Gün`, `${c.ad} · ${c.seri_no} · Son: ${G(c.b)}`);
  }
  // YG-532: LGM poliçesi ve imza sirküleri 90/45/15 gün (kaydeden, Hukuk ve Uyum, GMY, CEO); broker ve acente yetki belgesi 60/30 gün (kaydeden, Paydaş Yönetimi Uzmanı, Hukuk ve Uyum).
  const hud = await rolSahipleri(db, await rolId(db, HUD));
  for (const q of (await db.query(`SELECT kimlik, tur, ad, karsi_taraf, bitis, kaydeden_ref FROM kurum_belgesi WHERE durum = 'Geçerli'`)).rows) {
    const lgm = q.tur === 'LGM Sigorta Poliçesi' || q.tur === 'İmza Sirküleri';
    const e = esik(kalan(q.bitis), lgm ? [90, 45, 15] : [60, 30]); if (!e) continue;
    await uyar('kurum_belgesi', q.kimlik, e, lgm ? [q.kaydeden_ref, ...ust] : [q.kaydeden_ref, ...sc, ...hud], `${q.tur} Yenilemesi · ${e} Gün`, `${q.ad}${q.karsi_taraf ? ` · ${q.karsi_taraf}` : ''} · Bitiş: ${G(q.bitis)}`);
  }
  // YG-533: firma ekipmanı bakım ve kalibrasyon bitişi; süresi geçen kullanılabilir gösterilmez.
  for (const q of (await db.query(`SELECT e.kimlik, e.ad, e.seri_no, e.kurulus_ref, u.ticari_unvan, least(e.bakim_bitis, e.kalibrasyon_bitis) b FROM firma_ekipmani e JOIN kurulus u ON u.kimlik = e.kurulus_ref WHERE e.kullanilabilir AND coalesce(e.bakim_bitis, e.kalibrasyon_bitis) IS NOT NULL`)).rows) {
    const k = kalan(q.b); if (k < 0) { await firmaEkipmaniKayitGuncelle(db, { kimlik: esit(q.kimlik) }, { kullanilabilir: false }); n++; continue; }
    const e = esik(k, [60, 30]); if (!e) continue;
    const ku = (await db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [q.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
    await uyar('firma_ekipman', q.kimlik, e, [...sc, ...ku], `Ekipman Bakım/Kalibrasyon Süresi Doluyor · ${e} Gün`, `${q.ticari_unvan} · ${q.ad} · ${q.seri_no} · Son: ${G(q.b)}`);
  }
  // D-025: personel vize ve pasaport bitişi İnsan Kaynaklarına.
  const ikl = [...await rolSahipleri(db, await rolId(db, 'İnsan Kaynakları Uzmanı')), ...await rolSahipleri(db, await rolId(db, 'İnsan Kaynakları Uzmanı'))];
  for (const p of (await db.query(`SELECT k.kullanici_ref, h.ad_soyad, k.vize_bitis, k.pasaport_bitis FROM personel_karti k JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref WHERE k.personel_durumu <> 'Ayrıldı' AND (k.vize_bitis IS NOT NULL OR k.pasaport_bitis IS NOT NULL)`)).rows) {
    for (const [tur, d] of [['Vize', p.vize_bitis], ['Pasaport', p.pasaport_bitis]] as [string, Date | null][]) { if (!d) continue; const e = esik(kalan(d), [60, 30]); if (e) await uyar('personel_belge', `${p.kullanici_ref}:${tur}`, e, ikl, `${tur} Süresi Doluyor · ${e} Gün`, `${p.ad_soyad} · Bitiş: ${G(d)}`); }
  }
  for (const v of (await db.query(`SELECT kimlik, ad, bitis FROM bt_varligi`)).rows) { const e = esik(kalan(v.bitis), [30]); if (e) await uyar('bt_varligi', v.kimlik, e, sy, 'BT Varlığı veya Lisans Bitişi · 30 Gün', `${v.ad} · Bitiş: ${G(v.bitis)}`); }
  return n;
}

belgeBagiKaydet('Uyum Görevi', async (db, k, id) => { const r = (await db.query(`SELECT sorumlu_rol FROM uyum_gorevi WHERE kimlik::text = $1`, [id])).rows[0]; if (!r) return 'yok'; return (await rolSahibiMi(db, await rolId(db, r.sorumlu_rol), k)) ? 'tamam' : 'yetkisiz'; });

export function uyumYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolleri = async (k: string) => (await b.db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);
  // YG-1545: kural kodu ve olay adı kullanıcıya gösterilmez.
  // YG-1544: önceki yılın ortalama çalışan sayısı ve bilanço toplamı eşiklerle gösterilir; bilanço muhasebe hizmetinden gelen değerle Muhasebe ve Finans Uzmanınca girilir.
  s.get('/verbis-esik', oturumlu, async (i, y) => {
    const r = await rolleri(i.oturum!.kullanici); if (!r.some((x) => [HUD, GMY, 'CEO', MFM].includes(x))) return yok(y);
    const yil = Number((i.query as { yil?: string }).yil) || istanbulYil() - 1;
    return verbisDegerlendir(b.db, yil);
  });
  s.post('/yillik-bilanco', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await rolleri(o.kullanici)).includes(MFM)) return y.code(403).send({ hata: 'Bilanço toplamını Muhasebe ve Finans Uzmanı girer.' });
    const g = (i.body ?? {}) as { yil?: number; toplamTl?: number };
    if (!sayiGirdi(g.yil) || !Number.isInteger(Number(g.yil)) || !(sayiGirdi(g.toplamTl) && Number(g.toplamTl) >= 0)) return y.code(400).send({ hata: 'Yıl ve bilanço toplamı (TL) zorunludur.' });
    await b.db.query(`INSERT INTO yillik_bilanco (yil, toplam_tl, giren_ref) VALUES ($1,$2,$3) ON CONFLICT (yil) DO UPDATE SET toplam_tl = EXCLUDED.toplam_tl, giren_ref = EXCLUDED.giren_ref, zaman = now()`, [g.yil, g.toplamTl, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yıllık Bilanço Toplamı', nesneTuru: 'Parametre', nesneKimligi: String(g.yil), yeni: { toplam_tl: g.toplamTl }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return verbisDegerlendir(b.db, Number(g.yil));
  });
  s.get('/uyum-gorevleri', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const r = await rolleri(i.oturum!.kullanici);
    // YG-1550: pano rengi; kırmızı gecikti, sarı 7 gün ve daha az kaldı, yeşil süresi var. Hukuk, Risk ve Uyum Direktörü ve GMY tümünü görür.
    // YK-1: kanıtı sorumlu rol yükler; doğrulamayı doğrulayan rol, yükleyen dışında biri yapar (kayıt uçlarıyla aynı denetim).
    return (await b.db.query(`SELECT kimlik, ad, nesne_turu, sorumlu_rol = ANY($1::text[]) AS kanit_yukler, (dogrulayan_rol = ANY($1::text[]) AND (yukleyen_ref IS DISTINCT FROM $3 OR sorumlu_rol = dogrulayan_rol)) AS dogrular, CASE nesne_turu WHEN 'Personel' THEN (SELECT h.ad_soyad FROM kullanici_hesabi h WHERE h.kimlik = uyum_gorevi.nesne) WHEN 'Dosya' THEN (SELECT d.dosya_no FROM dosya d WHERE d.kimlik::text = uyum_gorevi.nesne) WHEN 'Kuruluş' THEN (SELECT k.ticari_unvan FROM kurulus k WHERE k.kimlik::text = uyum_gorevi.nesne) ELSE nesne END konu, son_tarih::text, sorumlu_rol, dogrulayan_rol, gerekli_kanit, durum, kanit_bitis::text, CASE WHEN son_tarih < current_date THEN 'kirmizi' WHEN son_tarih <= current_date + 7 THEN 'sari' ELSE 'yesil' END renk FROM uyum_gorevi WHERE durum <> 'Kapalı' AND (sorumlu_rol = ANY($1::text[]) OR dogrulayan_rol = ANY($1::text[]) OR $2) ORDER BY (sorumlu_rol = ANY($1::text[]) OR dogrulayan_rol = ANY($1::text[])) DESC, (durum = 'Kanıt Yüklendi') DESC, son_tarih LIMIT 200`, [r, r.includes(HUD) || r.includes(GMY), i.oturum!.kullanici])).rows; // TST-01: kişinin kendi görevleri ve doğrulama bekleyenler önce
  });
  s.post('/uyum-gorevi/:id/kanit', oturumlu, async (i, y) => { // YG-1547
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belge?: string; bitis?: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT sorumlu_rol, durum FROM uyum_gorevi WHERE kimlik = $1`, [id])).rows[0];
    if (!t) return yok(y);
    if (!(await rolleri(o.kullanici)).includes(t.sorumlu_rol)) return y.code(403).send({ hata: `Kanıtı ${t.sorumlu_rol} yükler.` });
    if (!g.belge || !UUID.test(g.belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1`, [g.belge])).rowCount) return y.code(400).send({ hata: 'Kanıt belgesini yüklemenizi rica ederiz.' });
    if (!((await b.db.query(`UPDATE uyum_gorevi SET kanit_belge_ref = $2, kanit_bitis = $3, yukleyen_ref = $4, durum = 'Kanıt Yüklendi' WHERE kimlik = $1 AND durum <> 'Kapalı'`, [id, g.belge, g.bitis || null, o.kullanici]))).rowCount) return y.code(409).send({ hata: 'Görev kapalıdır; kanıt yüklenemez.' }); /* DNT-30 */
    // TST-01: kanıt yüklenince doğrulayan role kart düşer (vekâlet ve geçici vekil rol sahibi de görür); doğrulamada kapanır.
    { const g2 = (await b.db.query(`SELECT ad, dogrulayan_rol, son_tarih::text son_tarih FROM uyum_gorevi WHERE kimlik = $1`, [id])).rows[0];
      const rid = await rolId(b.db, g2.dogrulayan_rol); if (rid && !(await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Uyum Görevi Doğrulama' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount)
        await kartAc(b.db, { tur: 'Uyum Görevi Doğrulama', kategori: 'islem', baslik: `Uyum Kanıtını Doğrula · ${String(g2.ad).slice(0, 70)}`, ozet: 'Kanıt yüklendi; inceleyip Doğrula ve Kapat deyiniz.', sonZaman: g2.son_tarih ? gunSonu(g2.son_tarih) : undefined, sahipRol: rid, nesneTuru: 'Uyum Görevi', nesneKimligi: id }); }
    return { durum: 'Kanıt Yüklendi' };
  });
  s.post('/uyum-gorevi/:id/dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT dogrulayan_rol, sorumlu_rol, durum, yukleyen_ref FROM uyum_gorevi WHERE kimlik = $1`, [id])).rows[0];
    if (!t) return yok(y);
    if (!(await rolleri(o.kullanici)).includes(t.dogrulayan_rol)) return y.code(403).send({ hata: `Doğrulamayı ${t.dogrulayan_rol} yapar.` });
    if (t.durum !== 'Kanıt Yüklendi') return y.code(409).send({ hata: 'Görevi kapatmak için kanıt belgesini yüklemenizi rica ederiz.' });
    if (t.yukleyen_ref === o.kullanici && t.sorumlu_rol !== t.dogrulayan_rol) return y.code(403).send({ hata: 'Kanıtın, yükleyen dışında bir kişi tarafından doğrulanmasını rica ederiz.' });
    if (!(await b.db.query(`UPDATE uyum_gorevi SET durum = 'Kapalı', dogrulayan_ref = $2, kapanis_zamani = now() WHERE kimlik = $1 AND durum = 'Kanıt Yüklendi' AND yukleyen_ref IS NOT DISTINCT FROM $3`, [id, o.kullanici, t.yukleyen_ref])).rowCount) return y.code(409).send({ hata: 'Kanıt değişti veya görev kapandı; yeniden kontrol ediniz.' }); // DNT-30
    await kartKapat(b.db, 'Uyum Görevi', id); await kartKapat(b.db, 'Uyum Görevi Doğrulama', id); // TST-01
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Uyum Görevi Kapandı', nesneTuru: 'Uyum Görevi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Kapalı' };
  });
  s.post('/bt-varligi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { ad?: string; tur?: string; bitis?: string; sahipRol?: string; sonYenileme?: string; rotasyonGun?: number };
    if (!(await rolleri(o.kullanici)).some((r) => ['Bilgi İşlem Uzmanı'].includes(r))) return y.code(403).send({ hata: 'BT varlığını Bilgi İşlem Uzmanı girer.' });
    if (!g.ad?.trim() || !['Donanım', 'Lisans', 'Alan Adı', 'Sertifika', 'Gizli Değer', 'Diğer'].includes(g.tur ?? '')) return y.code(400).send({ hata: 'Ad ve tür zorunludur.' });
    // YG-1197: sertifika ve gizli değerin sahibi bilinir (rol); gizli değerin bitişi son yenileme + rotasyon süresidir. Değerin kendisi sistemde tutulmaz.
    let bitis = g.bitis;
    if (g.tur === 'Sertifika' || g.tur === 'Gizli Değer') {
      if (!g.sahipRol?.trim() || !(await b.db.query(`SELECT 1 FROM rol WHERE rol_adi = $1`, [g.sahipRol.trim()])).rowCount) return y.code(400).send({ hata: 'Sertifika ve gizli değerin sahibi olan rolü seçmenizi rica ederiz; sahibi tanımlı olmayan kayıt kullanıma alınmamaktadır.' });
    }
    if (g.tur === 'Gizli Değer') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(g.sonYenileme ?? '') || !(Number.isInteger(Number(g.rotasyonGun)) && Number(g.rotasyonGun) > 0)) return y.code(400).send({ hata: 'Gizli değerde son yenileme tarihi ve rotasyon süresi (gün) zorunludur.' });
      const d = new Date(`${g.sonYenileme}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + Number(g.rotasyonGun)); bitis = d.toISOString().slice(0, 10);
    }
    if (!bitis) return y.code(400).send({ hata: 'Bitiş tarihi zorunludur.' });
    return (await b.db.query(`INSERT INTO bt_varligi (ad, tur, bitis, kaydeden_ref, sahip_rol, son_yenileme, rotasyon_gun) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik, bitis::text`, [g.ad.trim(), g.tur, bitis, o.kullanici, g.sahipRol?.trim() || null, g.sonYenileme || null, g.rotasyonGun ? Number(g.rotasyonGun) : null])).rows[0];
  });
}

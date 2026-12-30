import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartGuncelle, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri, zinciriDuzelt } from './makam.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

/**
 * EKS-8 (CEO 19.12.2026, KLT-1): ortak karar. A sınıfı serbest bırakma ile Kritik ve Emniyet işaretli uygunsuzluk kararı Teknik Müdür ile
 * Hukuk, Risk ve Uyum Direktörünün ortak kararıdır; iki makam farklı karar verirse karar Genel Müdür Yardımcısına (görev ayrılığında CEO'ya) çıkar.
 * Her makamın kararı rolü ve zamanıyla ortak_karar tablosuna ayrı satır olarak yazılır (değiştirilmez); ekranda kişi adı değil rol gösterilir.
 */
type Db = Pool | PoolClient;
export type OrtakKonu = 'A Sınıfı Serbest Bırakma' | 'Kritik Uygunsuzluk Kararı';
export type MakamKarari = 'Bekliyor' | 'Onayladı' | 'Reddetti' | 'İade Etti';
export const TM = 'Teknik Müdür'; export const HRU = 'Hukuk, Risk ve Uyum Direktörü'; export const GMY = 'Genel Müdür Yardımcısı';
const UST = [GMY, 'CEO'];
/** Anlaşmazlıkta Genel Müdür Yardımcısına açılan karar kartının türü. */
export const ANLASMAZLIK_KARTI: Record<OrtakKonu, string> = { 'A Sınıfı Serbest Bırakma': 'A Sınıfı Serbest Bırakma Anlaşmazlığı', 'Kritik Uygunsuzluk Kararı': 'Kritik Uygunsuzluk Kararı Anlaşmazlığı' };
/** Makam sırası: A sınıfında iki makam birlikte (sırasız) karar verir; Kritik uygunsuzlukta Direktör kararı önerir, Teknik Müdür onaylar veya reddeder. */
const MAKAMLAR: Record<OrtakKonu, string[]> = { 'A Sınıfı Serbest Bırakma': [TM, HRU], 'Kritik Uygunsuzluk Kararı': [HRU, TM] };
/**
 * EKS8-T7 (CEO 20.12.2026): Direktör Kalite Uzmanı rolünü ikiz görev olarak taşır. A sınıfı noktayı onaya gönderen (veya teknik kabulü veren) Direktörse
 * görev ayrılığı gereği Direktör makamında karar veremez; makamın tüm sahipleri görev ayrılığına takılıyorsa bu makamın kararı Genel Müdür Yardımcısına
 * (o da takılıyorsa CEO'ya) geçer (zinciriDuzelt, Görev Ayrılığı Kademe Atlaması kuralı). Karar ortak_karar'a makam Direktör, vekaleten işaretli yazılır.
 */
export const DEVIR_KARTI = 'A Sınıfı Serbest Bırakma Direktör Makamı Kararı';

export interface MakamDurumu { makam: string; durum: MakamKarari; zaman: string | null; gerekce: string | null; onerilen: string | null; vekaleten: boolean; sira: boolean;
  /** EKS8-T7: makamın kararı görev ayrılığı nedeniyle üst makama geçtiyse o makam (karar bekleniyorsa kartın bulunduğu, verildiyse kararı veren makam). */
  adina: string | null }
export interface OrtakDurum {
  konu: OrtakKonu; tur: number; sirali: boolean; makamlar: MakamDurumu[]; ust: MakamDurumu | null; anlasmazlik: boolean;
  /** Bekliyor · Anlaşıldı · Üst Makamda · Üst Makam Onayladı · Üst Makam Reddetti · İade Edildi */
  sonuc: string; sira: string[];
}

const SATIR = `SELECT makam, karar, gerekce, onerilen, vekaleten, zaman, yapan_ref FROM ortak_karar WHERE konu = $1 AND nesne_ref = $2 AND tur_no = $3`;
const bos = (makam: string): MakamDurumu => ({ makam, durum: 'Bekliyor', zaman: null, gerekce: null, onerilen: null, vekaleten: false, sira: false, adina: null });
const cevir = (r: { makam: string; karar: MakamKarari; gerekce: string | null; onerilen: string | null; vekaleten: boolean; zaman: Date }): MakamDurumu =>
  ({ makam: r.makam, durum: r.karar, zaman: new Date(r.zaman).toISOString(), gerekce: r.gerekce, onerilen: r.onerilen, vekaleten: r.vekaleten, sira: false, adina: null });

/** Turun ortak karar durumu ve karar veren kişiler (kişiler yalnız sunucu içi görev ayrılığı denetimi içindir; istemciye gönderilmez). */
export async function ortakKararOku(db: Db, konu: OrtakKonu, nesne: string, tur: number): Promise<{ durum: OrtakDurum; karar_verenler: string[] }> {
  const satirlar = tur > 0 ? (await db.query(SATIR, [konu, nesne, tur])).rows : [];
  const bul = (m: string) => satirlar.find((x) => x.makam === m);
  const sirali = konu === 'Kritik Uygunsuzluk Kararı';
  const makamlar = MAKAMLAR[konu].map((m) => (bul(m) ? cevir(bul(m)) : bos(m)));
  const ustSatir = satirlar.find((x) => UST.includes(x.makam));
  const ust = ustSatir ? cevir(ustSatir) : null;
  const [a, b] = makamlar as [MakamDurumu, MakamDurumu];
  const anlasmazlik = a.durum !== 'Bekliyor' && b.durum !== 'Bekliyor' && a.durum !== b.durum;
  let sonuc = 'Bekliyor'; let sira: string[] = [];
  if (ust) sonuc = ust.durum === 'Onayladı' ? 'Üst Makam Onayladı' : 'Üst Makam Reddetti';
  else if (anlasmazlik) {
    // Kart görev ayrılığı nedeniyle CEO'ya çıkmışsa sıradaki makam kartın bulunduğu makamdır.
    const k = (await db.query(`SELECT r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[k.kademe + 1] WHERE k.tur = $1 AND k.nesne_kimligi = $2 AND k.durum = 'Bekliyor' ORDER BY k.olusturma_zamani DESC LIMIT 1`, [ANLASMAZLIK_KARTI[konu], nesne])).rows[0];
    sonuc = 'Üst Makamda'; sira = [k?.rol_adi ?? GMY];
  } else if (makamlar.some((m) => m.durum === 'İade Etti' || m.durum === 'Reddetti')) sonuc = 'İade Edildi';
  else if (makamlar.every((m) => m.durum === 'Onayladı')) sonuc = 'Anlaşıldı';
  else if (tur > 0 || !sirali) sira = sirali ? [makamlar.find((m) => m.durum === 'Bekliyor')!.makam] : makamlar.filter((m) => m.durum === 'Bekliyor').map((m) => m.makam);
  else sira = [makamlar[0]!.makam]; // Kritik uygunsuzlukta ilk karar Direktörün önerisidir.
  for (const m of makamlar) m.sira = sira.includes(m.makam);
  // EKS8-T7: Direktör makamının kararı üst makama geçtiyse makam etiketinde gösterilir; sıra o makamdadır (Direktör makamının sahipleri karar veremez).
  const h = makamlar.find((m) => m.makam === HRU)!;
  if (konu === 'A Sınıfı Serbest Bırakma' && tur > 0 && (h.durum === 'Bekliyor' ? h.sira : h.vekaleten)) {
    const yapan = satirlar.find((x) => x.makam === HRU)?.yapan_ref ?? null;
    h.adina = (await db.query(h.durum === 'Bekliyor'
      ? `SELECT r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[k.kademe + 1] WHERE k.tur = $1 AND k.nesne_kimligi = $2 AND k.durum = 'Bekliyor' AND $3::text IS NULL ORDER BY k.olusturma_zamani DESC LIMIT 1`
      : `SELECT r.rol_adi FROM is_karti k JOIN is_karti_adim a ON a.is_ref = k.kimlik JOIN rol r ON r.kimlik = a.rol_ref WHERE k.tur = $1 AND k.nesne_kimligi = $2 AND a.yapan_ref = $3 ORDER BY a.kimlik DESC LIMIT 1`, [DEVIR_KARTI, nesne, yapan])).rows[0]?.rol_adi ?? null;
    if (h.adina && h.durum === 'Bekliyor') sira = sira.map((m) => (m === HRU ? h.adina! : m));
  }
  return { durum: { konu, tur, sirali, makamlar, ust: ust ?? (sonuc === 'Üst Makamda' ? { ...bos(sira[0]!), sira: true } : null), anlasmazlik, sonuc, sira }, karar_verenler: satirlar.map((x) => x.yapan_ref as string) };
}

export async function ortakKararDurumu(db: Db, konu: OrtakKonu, nesne: string, tur: number): Promise<OrtakDurum> { return (await ortakKararOku(db, konu, nesne, tur)).durum; }

/** Makamın turdaki kararı yazılır; aynı makam aynı turda ikinci kez karar veremez (409). */
export async function ortakKararYaz(c: Db, g: { konu: OrtakKonu; nesne: string; tur: number; makam: string; karar: Exclude<MakamKarari, 'Bekliyor'>; yapan: string; gerekce?: string | null; onerilen?: string | null; vekaleten?: boolean }): Promise<void> {
  const r = await c.query(`INSERT INTO ortak_karar (konu, nesne_ref, tur_no, makam, karar, onerilen, gerekce, yapan_ref, vekaleten) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (konu, nesne_ref, tur_no, makam) DO NOTHING`,
    [g.konu, g.nesne, g.tur, g.makam, g.karar, g.onerilen ?? null, g.gerekce?.trim() || null, g.yapan, Boolean(g.vekaleten)]);
  if (!r.rowCount) throw Object.assign(new Error('Bu makamın kararı kaydedilmiştir; diğer makamın kararı bekleniyor.'), { statusCode: 409 });
}

/** Anlaşmazlıkta Genel Müdür Yardımcısına karar kartı açılır; karar verenler, onaya gönderen ve teknik kabulü veren kartta karar veremez (görev ayrılığı; GMY bunlardansa kart CEO'ya çıkar). */
export async function anlasmazlikKartiAc(c: Db, g: { konu: OrtakKonu; nesne: string; baslik: string; ozet: string; ayrik: (string | null | undefined)[]; oncelik?: string }): Promise<string> {
  // EKS8-T6 (CEO 20.12.2026): kartın son zamanı Kritik uygunsuzluk kararında 24 saat, A sınıfı serbest bırakmada 2 iş günüdür (Pazartesi–Cumartesi; pazar ve resmî tatil sayılmaz).
  const sonZaman = g.konu === 'Kritik Uygunsuzluk Kararı' ? new Date(Date.now() + 24 * 3_600_000) : await ikiIsGunu(c);
  return kartAc(c, { tur: ANLASMAZLIK_KARTI[g.konu], baslik: g.baslik, ozet: g.ozet.slice(0, 400), oncelik: g.oncelik ?? 'Yüksek', zincir: [await rolId(c, GMY)], ayrik: [...new Set(g.ayrik.filter((x): x is string => Boolean(x)))], nesneTuru: g.konu === 'A Sınıfı Serbest Bırakma' ? 'Kontrol Noktası' : 'Uygunsuzluk', nesneKimligi: g.nesne, sonZaman });
}
/** 2 iş günü sonrası (teklif.ts isGunuSonu: Pazartesi–Cumartesi iş günü, pazar ve resmî tatil sayılmaz, arife yarım gün). */
const ikiIsGunu = async (c: Db) => (await import('./teklif.js')).isGunuSonu(c, new Date(), 2);

/**
 * EKS8-T7: A sınıfı noktada Direktör makamının tüm sahipleri görev ayrılığına takılıyorsa (onaya gönderen, teknik kabulü veren veya bu turda Teknik Müdür
 * makamında karar veren) makamın kararı için üst makama (Genel Müdür Yardımcısı; o da takılıyorsa CEO) karar kartı açılır. Onaya gönderimde ve her
 * makam kararından sonra çağrılır: koşul sonradan oluşursa kart açılır, kart açıkken takılan kişiler değişirse kart yeniden yönlendirilir, Direktör makamı
 * karar verdiyse, nokta onaydan çıktıysa veya makamda karar verebilecek bir sahip varsa açık kart kapanır. Açık kartın kimliği döner.
 */
export async function direktorMakamiDevri(c: Db, nesne: string, aktor?: string | null): Promise<string | null> {
  const n = (await c.query(`SELECT n.kimlik, n.kontrol_noktasi_no, n.onay_turu, n.onaya_gonderen_ref, n.onaya_gonderme_zamani, n.serbest_birakma_zamani, e.teknik_kabul_eden_ref, e.is_emri_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi
    FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.kimlik = $1`, [nesne])).rows[0];
  const acik = (await c.query(`SELECT kimlik, zincir, ayrik_kullanicilar FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' ORDER BY olusturma_zamani DESC LIMIT 1`, [DEVIR_KARTI, nesne])).rows[0];
  const kapat = async () => { if (acik) await kartlariKapat(c, { tur: DEVIR_KARTI, nesne, durum: ['Bekliyor', 'İade Edildi'] }, 'Tamamlandı'); return null; };
  if (!n || !n.onaya_gonderme_zamani || n.serbest_birakma_zamani) return kapat();
  const ok = await ortakKararOku(c, 'A Sınıfı Serbest Bırakma', nesne, n.onay_turu);
  if (ok.durum.sonuc === 'Üst Makamda' || ok.durum.makamlar.find((m) => m.makam === HRU)?.durum !== 'Bekliyor') return kapat();
  const ayrik = [...new Set([n.onaya_gonderen_ref, n.teknik_kabul_eden_ref, ...ok.karar_verenler].filter((x): x is string => Boolean(x)))];
  const hru = await rolId(c, HRU); const zincir = await zinciriDuzelt(c, [hru], null, ayrik);
  if (zincir[0] === hru) return kapat();
  const ust = (await c.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [zincir[0]])).rows[0]?.rol_adi as string;
  if (acik) {
    const yeniUst = acik.zincir[0] !== zincir[0];
    if (yeniUst || ayrik.some((x) => !(acik.ayrik_kullanicilar as string[]).includes(x))) await kartGuncelle(c, { kimlik: acik.kimlik }, { zincir, ayrik });
    if (yeniUst) {
      await izYaz(c, { aktor: aktor ?? null, eylem: 'Görev Ayrılığı: Direktör Makamı Kararı Üst Makama Geçti', nesneTuru: 'Kontrol Noktası', nesneKimligi: nesne, yeni: { makam: HRU, ust, kart: acik.kimlik }, gerekce: 'Karar kartındaki makamın sahipleri görev ayrılığına takıldığı için kart bir üst makama geçti.', sonuc: 'Başarılı' });
      await bildir(c, { olay: `a-devir-ust:${acik.kimlik}:${zincir[0]}`, kullanicilar: (await rolSahipleri(c, zincir[0]!)).filter((x) => !ayrik.includes(x)), baslik: `Yeni İş: ${n.kontrol_noktasi_no} · A Sınıfı Serbest Bırakma: Direktör Makamı Kararı`, ozet: `${n.dosya_no} · ${n.is_emri_no}`, isRef: acik.kimlik, oncelik: 'Yüksek', eposta: true });
    }
    return acik.kimlik as string;
  }
  const kart = await kartAc(c, { tur: DEVIR_KARTI, baslik: `${n.dosya_no} · ${n.kontrol_noktasi_no} · A Sınıfı Serbest Bırakma: Direktör Makamı Kararı`,
    ozet: `Noktayı onaya gönderen veya teknik kabulü veren Hukuk, Risk ve Uyum Direktörü olduğu için görev ayrılığı gereği bu makamın kararı ${ust} makamına geçti.`,
    oncelik: 'Yüksek', zincir: [hru], ayrik, nesneTuru: 'Kontrol Noktası', nesneKimligi: nesne, sonZaman: await ikiIsGunu(c) });
  await izYaz(c, { aktor: aktor ?? null, eylem: 'Görev Ayrılığı: Direktör Makamı Kararı Üst Makama Geçti', nesneTuru: 'Kontrol Noktası', nesneKimligi: nesne, yeni: { makam: HRU, ust, kart }, gerekce: 'Direktör makamının tüm sahipleri görev ayrılığına takıldığı için bu makamın kararı bir üst makama geçti (EKS8-T7).', sonuc: 'Başarılı' });
  await bildir(c, { olay: `a-devir:${kart}`, kullanicilar: [n.onaya_gonderen_ref].filter((x) => x && x !== aktor), baslik: `${n.kontrol_noktasi_no} · Direktör Makamının Kararı ${ust} Makamına Geçti`, ozet: `${n.dosya_no} · ${n.is_emri_no} · Görev ayrılığı`, oncelik: 'Normal' });
  return kart;
}

/**
 * KAT4-T1 (CEO 21.12.2026), KLT-2 kuralı (a): Hukuk, Risk ve Uyum Direktörü yokken (rol boş veya tüm sahipleri vekâlet vererek görevden ayrı) Kritik ve Emniyet
 * işaretli uygunsuzluk kararında ve A sınıfı serbest bırakmada Direktör makamının kararını Genel Müdür Yardımcısı verir; karar ortak_karar'a makam Direktör,
 * vekaleten işaretli yazılır. Direktörün vekili (Hukuk ve Uyum Uzmanı) yalnız hazırlık yapar (YG-1058). Kural (b), Kalite Uzmanı yokken Direktörün karar
 * vermesi, kalite.ts kontrolYetkisi içindedir (YG-1688).
 */
export async function direktorYok(db: Db): Promise<boolean> {
  return !(await db.query(`SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
    WHERE r.rol_adi = $1 AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND h.hesap_durumu = 'Aktif'
      AND NOT EXISTS (SELECT 1 FROM vekalet v WHERE v.asil_ref = a.kullanici_ref AND v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date) LIMIT 1`, [HRU])).rowCount;
}
/** Kişi Direktör makamında karar verebilir mi: Direktör rolü (asıl) veya Direktör yokken Genel Müdür Yardımcısı (vekâleten). */
export async function direktorMakami(db: Db, k: string): Promise<{ yetkili: boolean; vekaleten: boolean }> {
  const r = (await db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2)`, [k, [HRU, GMY]])).rows.map((x) => x.rol_adi as string);
  if (r.includes(HRU)) return { yetkili: true, vekaleten: false };
  if (r.includes(GMY) && await direktorYok(db)) return { yetkili: true, vekaleten: true };
  return { yetkili: false, vekaleten: false };
}

/** İki makamın geçerli sahipleri (dosyaya atanmış Teknik Müdür, yoksa tüm Teknik Müdürler; Hukuk, Risk ve Uyum Direktörü, Direktör yokken Genel Müdür Yardımcısı). */
export async function ortakMakamSahipleri(c: Db, dosya: string, yalniz?: string): Promise<string[]> {
  const ty = (await c.query(`SELECT DISTINCT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL`, [dosya])).rows.map((x) => x.kullanici_ref as string);
  const tm = ty.length ? ty : await rolSahipleri(c, await rolId(c, TM));
  const hru = [...await rolSahipleri(c, await rolId(c, HRU)), ...(await direktorYok(c) ? await rolSahipleri(c, await rolId(c, GMY)) : [])]; // KLT-2 (a)
  return [...new Set(yalniz === TM ? tm : yalniz === HRU ? hru : [...tm, ...hru])];
}

/** Kartın son adımındaki karar makamı (rol adı) ve gerekçesi. */
async function sonAdim(c: PoolClient, kart: string): Promise<{ makam: string; gerekce: string | null }> {
  const a = (await c.query(`SELECT r.rol_adi, a.gerekce FROM is_karti_adim a LEFT JOIN rol r ON r.kimlik = a.rol_ref WHERE a.is_ref = $1 ORDER BY a.kimlik DESC LIMIT 1`, [kart])).rows[0];
  return { makam: UST.includes(a?.rol_adi) ? a.rol_adi : GMY, gerekce: a?.gerekce ?? null };
}

/** Kritik uygunsuzlukta iki makamın (ya da üst makamın) üzerinde birleştiği teknik tasarruf kayda işlenir. */
export async function kritikKarariUygula(c: Db, nesne: string, tur: number): Promise<{ uygunsuzluk_no: string; karar: string } | null> {
  const o = (await c.query(`SELECT onerilen, yapan_ref FROM ortak_karar WHERE konu = 'Kritik Uygunsuzluk Kararı' AND nesne_ref = $1 AND tur_no = $2 AND makam = $3`, [nesne, tur, HRU])).rows[0];
  if (!o?.onerilen) return null;
  const u = (await c.query(`UPDATE uygunsuzluk SET tasarruf_karari = $2, tasarruf_onaylayan_ref = $3, statu = 'İşlemde', tasarruf_vekaleten = false WHERE kimlik = $1 AND statu <> 'Kapalı' AND ortak_karar_turu = $4 RETURNING uygunsuzluk_no`, [nesne, o.onerilen, o.yapan_ref, tur])).rows[0];
  return u ? { uygunsuzluk_no: u.uygunsuzluk_no, karar: o.onerilen } : null;
}

// Genel Müdür Yardımcısının (görev ayrılığında CEO'nun) anlaşmazlık kararı. Onayla: Serbest Bırak / önerilen tasarruf uygulanır. Reddet veya Gerekçeyle İade Et:
// A sınıfında nokta gerekçeyle Kalite Uzmanına döner; Kritik uygunsuzlukta öneri uygulanmaz, Direktör yeni karar önerir. Kart her iki durumda kapanır.
kapanisKaydet(ANLASMAZLIK_KARTI['A Sınıfı Serbest Bırakma'], async (c, k, karar, yapan) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar) || !k.nesne_kimligi) return;
  const n = (await c.query(`SELECT n.kimlik, n.kontrol_noktasi_no, n.onay_turu, n.onaya_gonderen_ref, n.onaya_gonderme_zamani, n.serbest_birakma_zamani, e.dosya_ref, e.is_emri_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi
    FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.kimlik = $1 FOR UPDATE OF n`, [k.nesne_kimligi])).rows[0];
  if (!n || n.serbest_birakma_zamani || !n.onaya_gonderme_zamani) return;
  const ad = await sonAdim(c, k.kimlik!); const onay = karar === 'Onayla';
  await ortakKararYaz(c, { konu: 'A Sınıfı Serbest Bırakma', nesne: n.kimlik, tur: n.onay_turu, makam: ad.makam, karar: onay ? 'Onayladı' : karar === 'Reddet' ? 'Reddetti' : 'İade Etti', yapan, gerekce: ad.gerekce });
  if (onay) await c.query(`UPDATE kontrol_noktasi SET serbest_birakma_zamani = now(), dogrulayanlar = CASE WHEN $2 = ANY(dogrulayanlar) THEN dogrulayanlar ELSE array_append(dogrulayanlar, $2) END WHERE kimlik = $1`, [n.kimlik, yapan]);
  else await c.query(`UPDATE kontrol_noktasi SET onaya_gonderme_zamani = NULL, onaylar = '[]', iade_gerekcesi = $2, iade_eden_ref = $3, iade_zamani = now() WHERE kimlik = $1`, [n.kimlik, `${ad.makam}: ${ad.gerekce ?? ''}`.slice(0, 2000), yapan]);
  await izYaz(c, { aktor: yapan, eylem: onay ? 'A Sınıfı Serbest Bırak (Üst Makam Kararı)' : 'A Sınıfı Serbest Bırakma İade (Üst Makam Kararı)', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, yeni: { makam: ad.makam, karar }, gerekce: ad.gerekce ?? undefined, sonuc: 'Başarılı' });
  const al = [n.onaya_gonderen_ref, ...await ortakMakamSahipleri(c, n.dosya_ref)].filter((x) => x && x !== yapan);
  await bildir(c, { olay: `a-serbest-ust:${n.kimlik}:${n.onay_turu}`, kullanicilar: al, baslik: onay ? `${n.kontrol_noktasi_no} · ${ad.makam} Kararıyla Serbest Bırakıldı` : `${n.kontrol_noktasi_no} · ${ad.makam} Kararıyla Kalite Uzmanına İade Edildi`, ozet: `${n.dosya_no} · ${n.is_emri_no}${ad.gerekce ? ` · ${ad.gerekce.slice(0, 200)}` : ''}`, oncelik: 'Yüksek' });
  if (karar === 'Gerekçeyle İade Et') await kartlariKapat(c, { kimlik: k.kimlik!, durum: ['İade Edildi'] }, 'Reddedildi');
});
kapanisKaydet(ANLASMAZLIK_KARTI['Kritik Uygunsuzluk Kararı'], async (c, k, karar, yapan) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar) || !k.nesne_kimligi) return;
  const u = (await c.query(`SELECT kimlik, uygunsuzluk_no, dosya_ref, ortak_karar_turu, statu FROM uygunsuzluk WHERE kimlik = $1 FOR UPDATE`, [k.nesne_kimligi])).rows[0];
  if (!u || u.statu === 'Kapalı') return;
  const ad = await sonAdim(c, k.kimlik!); const onay = karar === 'Onayla';
  await ortakKararYaz(c, { konu: 'Kritik Uygunsuzluk Kararı', nesne: u.kimlik, tur: u.ortak_karar_turu, makam: ad.makam, karar: onay ? 'Onayladı' : karar === 'Reddet' ? 'Reddetti' : 'İade Etti', yapan, gerekce: ad.gerekce });
  const uy = onay ? await kritikKarariUygula(c, u.kimlik, u.ortak_karar_turu) : null;
  await izYaz(c, { aktor: yapan, eylem: onay ? 'Kritik Uygunsuzluk Kararı (Üst Makam Onayı)' : 'Kritik Uygunsuzluk Kararı (Üst Makam Reddi)', nesneTuru: 'Uygunsuzluk', nesneKimligi: u.kimlik, yeni: { makam: ad.makam, karar, tasarruf: uy?.karar ?? null }, gerekce: ad.gerekce ?? undefined, sonuc: 'Başarılı' });
  const al = [...await ortakMakamSahipleri(c, u.dosya_ref), ...await rolSahipleri(c, await rolId(c, 'Kalite Uzmanı'))].filter((x) => x !== yapan);
  await bildir(c, { olay: `ncr-ust:${u.kimlik}:${u.ortak_karar_turu}`, kullanicilar: al, baslik: onay ? `${u.uygunsuzluk_no} · ${ad.makam} Önerilen Kararı Onayladı` : `${u.uygunsuzluk_no} · ${ad.makam} Önerilen Kararı Reddetti; Yeni Karar Bekleniyor`, ozet: ad.gerekce?.slice(0, 200) ?? uy?.karar ?? null, oncelik: 'Yüksek' });
  if (karar === 'Gerekçeyle İade Et') await kartlariKapat(c, { kimlik: k.kimlik!, durum: ['İade Edildi'] }, 'Reddedildi');
});
// EKS8-T7: Genel Müdür Yardımcısı (veya CEO) Direktör makamı adına karar verir. Onayla: makam adına Serbest Bırak (Teknik Müdür de Serbest Bırak demişse
// nokta serbest kalır). Reddet / Gerekçeyle İade Et: makam adına gerekçeli iade; Teknik Müdür Serbest Bırak demişse makamlar ayrışır ve anlaşmazlık kartı
// açılır (karar verenler ayrik olduğundan kart CEO'ya çıkar), Teknik Müdür henüz karar vermediyse nokta Kalite Uzmanına döner.
kapanisKaydet(DEVIR_KARTI, async (c, k, karar, yapan) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar) || !k.nesne_kimligi) return;
  const n = (await c.query(`SELECT n.kimlik, n.kontrol_noktasi_no, n.onay_turu, n.onaylar, n.onaya_gonderen_ref, n.onaya_gonderme_zamani, n.serbest_birakma_zamani, e.teknik_kabul_eden_ref, e.dosya_ref, e.is_emri_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi
    FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.kimlik = $1 FOR UPDATE OF n`, [k.nesne_kimligi])).rows[0];
  if (!n || n.serbest_birakma_zamani || !n.onaya_gonderme_zamani) return;
  const ok = await ortakKararOku(c, 'A Sınıfı Serbest Bırakma', n.kimlik, n.onay_turu);
  if ([n.onaya_gonderen_ref, n.teknik_kabul_eden_ref, ...ok.karar_verenler].includes(yapan)) throw Object.assign(new Error('Görev ayrılığı gereği ortak kararın iki makamında aynı kişi karar veremez.'), { statusCode: 403 });
  const ad = await sonAdim(c, k.kimlik!); const onay = karar === 'Onayla'; const etiket = `${HRU} (${ad.makam} Kararıyla)`;
  await ortakKararYaz(c, { konu: 'A Sınıfı Serbest Bırakma', nesne: n.kimlik, tur: n.onay_turu, makam: HRU, karar: onay ? 'Onayladı' : 'İade Etti', yapan, gerekce: ad.gerekce, vekaleten: true });
  const tmDurum = ok.durum.makamlar.find((m) => m.makam === TM)?.durum;
  const al = async () => [...new Set([n.onaya_gonderen_ref, ...await ortakMakamSahipleri(c, n.dosya_ref)])].filter((x) => x && x !== yapan);
  if (onay) {
    const tum = [...new Set([...(n.onaylar as string[]), HRU])]; const tam = tum.includes(TM);
    await c.query(`UPDATE kontrol_noktasi SET onaylar = $2, serbest_birakma_zamani = CASE WHEN $3::boolean THEN now() END, dogrulayanlar = CASE WHEN $4 = ANY(dogrulayanlar) THEN dogrulayanlar ELSE array_append(dogrulayanlar, $4) END WHERE kimlik = $1`, [n.kimlik, JSON.stringify(tum), tam, yapan]);
    await izYaz(c, { aktor: yapan, eylem: 'A Sınıfı Serbest Bırak (Direktör Makamı Adına)', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, yeni: { makam: HRU, karar_veren_makam: ad.makam, serbest: tam }, sonuc: 'Başarılı' });
    await bildir(c, { olay: `a-devir-karar:${n.kimlik}:${n.onay_turu}`, kullanicilar: await al(), baslik: tam ? `${n.kontrol_noktasi_no} · Serbest Bırakıldı` : `${n.kontrol_noktasi_no} · ${etiket} Serbest Bıraktı; Teknik Müdür Kararı Bekleniyor`, ozet: `${n.dosya_no} · ${n.is_emri_no}`, oncelik: 'Normal' });
  } else if (tmDurum === 'Onayladı') {
    const kart = await anlasmazlikKartiAc(c, { konu: 'A Sınıfı Serbest Bırakma', nesne: n.kimlik, baslik: `${n.dosya_no} · ${n.kontrol_noktasi_no} · A Sınıfı Serbest Bırakmada Anlaşmazlık`,
      ozet: `Teknik Müdür Serbest Bıraktı, ${etiket} gerekçeyle iade etti; iki makamın kararı ve gerekçesi kartta.`, ayrik: [n.onaya_gonderen_ref, n.teknik_kabul_eden_ref, ...ok.karar_verenler, yapan] });
    await izYaz(c, { aktor: yapan, eylem: 'A Sınıfı Serbest Bırakmada Anlaşmazlık', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, yeni: { makam: HRU, karar_veren_makam: ad.makam, karar: 'İade Etti', kart }, gerekce: ad.gerekce ?? undefined, sonuc: 'Başarılı' });
    await bildir(c, { olay: `a-serbest-anlasmazlik:${n.kimlik}:${n.onay_turu}`, kullanicilar: await al(), baslik: `${n.kontrol_noktasi_no} · Makamlar Farklı Karar Verdi; Karar Üst Makamda`, ozet: `${n.dosya_no} · ${(ad.gerekce ?? '').slice(0, 200)}`, oncelik: 'Yüksek' });
  } else {
    await c.query(`UPDATE kontrol_noktasi SET onaya_gonderme_zamani = NULL, onaylar = '[]', iade_gerekcesi = $2, iade_eden_ref = $3, iade_zamani = now() WHERE kimlik = $1`, [n.kimlik, `${etiket}: ${ad.gerekce ?? ''}`.slice(0, 2000), yapan]);
    await izYaz(c, { aktor: yapan, eylem: 'A Sınıfı Serbest Bırakma Gerekçeyle İade (Direktör Makamı Adına)', nesneTuru: 'Kontrol Noktası', nesneKimligi: n.kimlik, yeni: { makam: HRU, karar_veren_makam: ad.makam }, gerekce: ad.gerekce ?? undefined, sonuc: 'Başarılı' });
    await bildir(c, { olay: `a-devir-iade:${n.kimlik}:${n.onay_turu}`, kullanicilar: await al(), baslik: `${n.kontrol_noktasi_no} · ${etiket} Kalite Uzmanına Gerekçeyle İade Etti`, ozet: `${n.dosya_no} · ${(ad.gerekce ?? '').slice(0, 200)}`, oncelik: 'Yüksek' });
  }
  if (karar === 'Gerekçeyle İade Et') await kartlariKapat(c, { kimlik: k.kimlik!, durum: ['İade Edildi'] }, 'Reddedildi');
});

export function kaliteOrtakYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2) LIMIT 1`, [k, r])).rowCount);
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };

  // EKS-8 (KLT-1): Kritik ve Emniyet işaretli uygunsuzlukta Hukuk, Risk ve Uyum Direktörünün önerdiği teknik tasarrufu Teknik Müdür onaylar veya gerekçeyle reddeder.
  // Onayda karar kayda işlenir; retle makamlar ayrışır ve karar Genel Müdür Yardımcısına çıkar.
  s.post('/uygunsuzluk/:id/ortak-karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (!UUID.test(id)) return yok(y);
    const n = (await b.db.query(`SELECT u.kimlik, u.uygunsuzluk_no, u.dosya_ref, u.sinif, u.emniyet_isareti, u.statu, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE u.kimlik = $1`, [id])).rows[0];
    if (!n || !(await dosyaErisimi(b.db, o.kullanici, n.dosya_ref))) return yok(y);
    if (!(await rolVar(o.kullanici, [TM]))) return y.code(403).send({ hata: 'Kritik uygunsuzluk kararını Teknik Müdür, Hukuk, Risk ve Uyum Direktörüyle birlikte verir.' });
    if (n.sinif !== 'Kritik' && !n.emniyet_isareti) return y.code(409).send({ hata: 'Ortak karar yalnız Kritik ve Emniyet işaretli uygunsuzlukta verilir.' });
    if (!['Onayla', 'Reddet'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararınızı seçmenizi rica ederiz: Onayla veya Reddet.' });
    if (g.karar === 'Reddet' && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Red gerekçesini yazmanızı rica ederiz.' });
    return islem(async (c) => {
      const u = (await c.query(`SELECT statu, ortak_karar_turu FROM uygunsuzluk WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (u.statu === 'Kapalı') throw Object.assign(new Error('Uygunsuzluk kapalıdır.'), { statusCode: 409 });
      const { durum: d, karar_verenler } = await ortakKararOku(c, 'Kritik Uygunsuzluk Kararı', id, u.ortak_karar_turu);
      if (!d.sira.includes(TM)) throw Object.assign(new Error(d.sonuc === 'Üst Makamda' ? 'Makamlar farklı karar verdi; karar Genel Müdür Yardımcısındadır.' : d.makamlar.find((m) => m.makam === TM)?.durum !== 'Bekliyor' ? 'Kararınız kaydedilmiştir.' : 'Hukuk, Risk ve Uyum Direktörünün önerdiği karar bekleniyor.'), { statusCode: 409 });
      if (karar_verenler.includes(o.kullanici)) throw Object.assign(new Error('Görev ayrılığı gereği ortak kararın iki makamında aynı kişi karar veremez.'), { statusCode: 403 });
      const onay = g.karar === 'Onayla';
      await ortakKararYaz(c, { konu: 'Kritik Uygunsuzluk Kararı', nesne: id, tur: u.ortak_karar_turu, makam: TM, karar: onay ? 'Onayladı' : 'Reddetti', yapan: o.kullanici, gerekce: g.gerekce });
      const oneri = d.makamlar.find((m) => m.makam === HRU)?.onerilen ?? '';
      if (onay) {
        await kritikKarariUygula(c, id, u.ortak_karar_turu);
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kritik Uygunsuzluk Ortak Kararı', nesneTuru: 'Uygunsuzluk', nesneKimligi: id, yeni: { makam: TM, karar: 'Onayladı', tasarruf: oneri }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        const al = [...await ortakMakamSahipleri(c, n.dosya_ref, HRU), ...await rolSahipleri(c, await rolId(c, 'Kalite Uzmanı'))].filter((x) => x !== o.kullanici);
        await bildir(c, { olay: `ncr-ortak:${id}:${u.ortak_karar_turu}`, kullanicilar: al, baslik: `${n.uygunsuzluk_no} · Ortak Karar Verildi: ${oneri}`, ozet: `${n.dosya_no} · Teknik Müdür ve Hukuk, Risk ve Uyum Direktörü aynı kararı verdi.`, oncelik: 'Yüksek' });
        return { sonuc: 'Anlaşıldı', tasarruf: oneri };
      }
      const hruKisi = (await c.query(`SELECT yapan_ref FROM ortak_karar WHERE konu = 'Kritik Uygunsuzluk Kararı' AND nesne_ref = $1 AND tur_no = $2 AND makam = $3`, [id, u.ortak_karar_turu, HRU])).rows[0]?.yapan_ref;
      const kart = await anlasmazlikKartiAc(c, { konu: 'Kritik Uygunsuzluk Kararı', nesne: id, baslik: `${n.dosya_no} · ${n.uygunsuzluk_no} · Kritik Uygunsuzluk Kararında Anlaşmazlık`,
        ozet: `Hukuk, Risk ve Uyum Direktörü ${oneri} kararını önerdi, Teknik Müdür gerekçeyle reddetti; iki makamın kararı ve gerekçesi kartta.`, ayrik: [o.kullanici, hruKisi], oncelik: 'Kritik' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kritik Uygunsuzluk Kararında Anlaşmazlık', nesneTuru: 'Uygunsuzluk', nesneKimligi: id, yeni: { makam: TM, karar: 'Reddetti', ust: GMY, kart }, gerekce: g.gerekce!.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      const al = (await ortakMakamSahipleri(c, n.dosya_ref, HRU)).filter((x) => x !== o.kullanici);
      await bildir(c, { olay: `ncr-anlasmazlik:${id}:${u.ortak_karar_turu}`, kullanicilar: al, baslik: `${n.uygunsuzluk_no} · Teknik Müdür Önerilen Kararı Reddetti; Karar Genel Müdür Yardımcısında`, ozet: g.gerekce!.trim().slice(0, 200), oncelik: 'Yüksek' });
      return { sonuc: 'Üst Makamda', kart };
    });
  });

  // EKS-8: ortak karar durumu (kart ve dosya ekranı; Genel Müdür Yardımcısının anlaşmazlık kartı ayrıntısı). Kişi adı gönderilmez, makam (rol) ve zaman gönderilir.
  s.get('/ortak-karar/:nesne', oturumlu, async (i, y) => {
    const o = i.oturum!; const { nesne } = i.params as { nesne: string };
    if (!UUID.test(nesne)) return yok(y);
    const a = (await b.db.query(`SELECT n.kontrol_noktasi_no no, n.kontrol_ozelligi ozet, n.kabul_olcutu olcut, n.sonuc, n.onay_turu tur, e.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, e.is_emri_no FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.kimlik = $1`, [nesne])).rows[0];
    const u = a ? null : (await b.db.query(`SELECT u.uygunsuzluk_no no, u.gercek_durum ozet, u.dayanak_olcut olcut, u.sinif, u.emniyet_isareti, u.ortak_karar_turu tur, u.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE u.kimlik = $1`, [nesne])).rows[0];
    const x = a ?? u; if (!x) return yok(y);
    if (!(await dosyaErisimi(b.db, o.kullanici, x.dosya_ref)) && !(await rolVar(o.kullanici, [TM, HRU, GMY, 'CEO']))) return yok(y);
    const konu: OrtakKonu = a ? 'A Sınıfı Serbest Bırakma' : 'Kritik Uygunsuzluk Kararı';
    return { konu, no: x.no, dosyaNo: x.dosya_no, isEmriNo: a?.is_emri_no ?? null, ozet: x.ozet, olcut: x.olcut, sonuc: a?.sonuc ?? null, sinif: u ? `${u.sinif}${u.emniyet_isareti ? ' · Emniyet İşaretli' : ''}` : 'A', durum: await ortakKararDurumu(b.db, konu, nesne, x.tur) };
  });
}

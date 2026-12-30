import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartGuncelle, kartKapat, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { sayac } from './sure.js';
import { kartelaKalemiEkleRapor } from './teklif_arayuz.js';
import { yururlukSurumu } from './teklif.js';
import { UUID } from './yat.js';
import { xlsxUret } from './xlsx.js';
import { esit, katalogGelistirmeKaydiEkleTeklif, katalogGelistirmeKaydiKayitGuncelle, kartOnerisiKayitEkle, kartOnerisiKayitGuncelle, SIMDI } from './rapor_arayuz.js'; // YG-1143: tablolar rapor modülünündür
import { bildir } from './bildirim.js';

/**
 * FKL-K6 (CEO 28.12.2026): "Program Diğer işaretlenerek girilen işlem kalemlerine de uygun ana, alt ve tali branş önerisi getirecek, bu öneri Operasyon Müdürü ve
 * Teknik Müdürün ortak onayı ile kabul edilecek. Bu işlem yürüyen işlerden ayrı olarak yapılacak. Onaylananlar Fiyat Kartelalarına işlenecek. Program da otomatik
 * olarak güncellenmiş olacak."
 * - Diğer (kartela dışı) kalem katalog geliştirme kuyruğuna düşer (YG-662); program metin benzerliğiyle (tr_norm, eş anlamlılar, LGM-2026-013 işlem adları ve kartela
 *   işlemleri) en uygun ana / alt / tali branşı ve iki alternatifi önerir. Önerilen tali branş kartelada tanımlıdır (YG-857). Dış servis kullanılmaz.
 * - İlk maliyet önerisi firmanın o kalem için girdiği en son birim fiyatıdır (FKL6-K1 A); kaynağı yazılır, ortak onayda değiştirilebilir.
 * - Operasyon Müdürü ve Teknik Müdür (dosya ekibinden bağımsız, rol sahibi) ayrı ayrı onaylar; ikisi de onaylamadan kalem kartelaya girmez. Biri gerekçeyle reddederse
 *   öneri düşer. Onaylayan branşı, işlem adını, birimi ve maliyeti düzeltebilir; düzeltme diğer makamın onayını yeniler. Aynı kişi iki makam adına onaylayamaz.
 *   Bu ortak onay YG-188'deki Ticari İşler Direktörü onayının yerine geçer.
 * - Kuyruk ve onay hiçbir dosyayı, teklifi, iş emrini veya kapanışı beklemez; yürüyen dosyadaki kalem Kartela Dışı kalır, geriye dönük değişmez.
 * - Onaylanan kalem yürürlükteki kartela sürümüne tali branş kodundan üretilen kodla eklenir ve aramalarda (firma portalı dahil, maliyet bandıyla) hemen görünür.
 */
type Db = Pool | PoolClient;
export const OM = 'Operasyon Müdürü'; export const TM = 'Teknik Müdür';
export const KARTELA_ONERI_KARTI = 'Kartela Önerileri';
export type BransOnerisi = { ana: string; alt: string; tali: string; puan: number };

const DOLGU = new Set(['ve', 'ile', 'icin', 'bir', 'her', 'de', 'da', 'ya', 'veya', 'olan', 'gibi', 'kadar', 'yapilmasi', 'yapimi', 'islemi', 'isi', 'is']);
const kelimeler = (normMetin: string) => normMetin.split(/[^\p{L}\p{N}]+/u).filter((k) => k.length >= 3 && !DOLGU.has(k));
/** İki kelime aynı kökten mi (Türkçe ek farkını kabaca tolere eder: ilk 5 harf veya kısa kelimede tam eşleşme). */
const ayniKok = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) || (a.length >= 4 && b.startsWith(a)) || (b.length >= 4 && a.startsWith(b));

/** Metin benzerliğiyle en uygun üç ana / alt / tali branş (puan azalan). Aday metinler: yürürlükteki kartela işlemleri ve LGM-2026-013 işlem adları (tali koduyla kartelaya bağlanır). */
export async function bransOnerisi(db: Db, metin: string, adet = 3): Promise<BransOnerisi[]> {
  const n = (await db.query(`SELECT tr_norm($1) t`, [metin])).rows[0].t as string;
  const temel = kelimeler(n); if (!temel.length) return [];
  // Eş anlamlılar (islem_es_anlami) kelime kümesine eklenir; eş anlamlıdan gelen eşleşme yarım puan sayılır.
  const es = (await db.query(`SELECT tr_norm(karsilik) t FROM islem_es_anlami WHERE tr_norm(terim) = ANY($1) UNION SELECT tr_norm(terim) FROM islem_es_anlami WHERE tr_norm(karsilik) = ANY($1)`, [temel])).rows.flatMap((r) => kelimeler(String(r.t)));
  const sur = await yururlukSurumu(db);
  const adaylar = (await db.query(`SELECT ana_brans, alt_brans, tali_brans, tr_norm(islem) m, tr_norm(tali_brans || ' ' || alt_brans) b FROM kartela_kalemi WHERE surum = $1
    UNION ALL SELECT k.ana_brans, k.alt_brans, k.tali_brans, tr_norm(x.ad), tr_norm(k.tali_brans || ' ' || k.alt_brans) FROM brans_kodu x
      JOIN LATERAL (SELECT ana_brans, alt_brans, tali_brans FROM kartela_kalemi WHERE surum = $1 AND kod LIKE x.ust_kod || '-%' LIMIT 1) k ON true
      WHERE x.duzey = 'İşlem' AND x.durum = 'Yürürlükte'`, [sur])).rows;
  const enIyi = new Map<string, BransOnerisi>();
  for (const a of adaylar) {
    const mk = kelimeler(String(a.m)); const bk = kelimeler(String(a.b));
    let p = 0;
    for (const t of temel) { if (mk.some((w) => ayniKok(t, w))) p += 1; else if (bk.some((w) => ayniKok(t, w))) p += 0.5; }
    for (const t of es) if (mk.some((w) => ayniKok(t, w))) p += 0.5;
    if (p <= 0) continue;
    const puan = Math.round((p / temel.length) * 100) / 100;
    const anahtar = `${a.ana_brans}|${a.alt_brans}|${a.tali_brans}`; const o = enIyi.get(anahtar);
    if (!o || o.puan < puan) enIyi.set(anahtar, { ana: a.ana_brans, alt: a.alt_brans, tali: a.tali_brans, puan });
  }
  return [...enIyi.values()].sort((x, y) => y.puan - x.puan || x.tali.localeCompare(y.tali, 'tr')).slice(0, adet);
}

/**
 * Diğer kalem kuyruğa düştükten sonra öneri ve maliyet önerisi yazılır. Öneri ilk kez hesaplanır (yoksa); maliyet önerisi her yeni firma fiyatında en son fiyatla
 * güncellenir (kaynağı yazılır). Ardından Operasyon Müdürü ve Teknik Müdürün "Kartela Önerileri" kartı eşitlenir.
 */
export async function kuyrukOneriYaz(c: Db, g: { dosya: string; aciklama: string; fiyat?: number | null; kaynak?: string | null; satir?: string | null }): Promise<void> {
  const q = (await c.query(`SELECT kimlik, oneriler, aciklama FROM katalog_gelistirme_kaydi WHERE ${g.satir ? 'kapsam_satiri_ref = $1' : 'dosya_ref = $1 AND anahtar = lower(btrim($2))'} AND durum IN ('Kuyrukta', 'Öneri Hazırlandı') LIMIT 1`, g.satir ? [g.satir] : [g.dosya, g.aciklama])).rows[0];
  if (!q) return;
  if (!q.oneriler) await katalogGelistirmeKaydiKayitGuncelle(c, { kimlik: esit(q.kimlik) }, { oneriler: JSON.stringify(await bransOnerisi(c, String(q.aciklama))) });
  if (g.fiyat != null && g.fiyat > 0) await katalogGelistirmeKaydiKayitGuncelle(c, { kimlik: esit(q.kimlik) }, { maliyet_onerisi_eur: g.fiyat, maliyet_kaynagi: g.kaynak ?? 'Çözüm Ortağı birim fiyatı' });
  await kartelaOneriKartlari(c);
}

/**
 * DMO-5 (CEO 28.12.2026): kuyruğa yalnız gerçek kartela dışı iş kalemi girer. Rapor ve cetvel metninden gelen satırlar ayıklanır:
 * "S001 · ad: miktar birim · Kabul Ölçütü: …" ve "- ad: miktar birim" biçimleri adına indirilir; "KOD-01.02.03-04 · …" kartela koduna bağlanır;
 * "Tahmini Süre:", "Malzeme İhtiyacı:", "Kabul Ölçütü:" gibi bilgi satırları, branş başlıkları ("Ana / Alt / Tali", "Kartela Dışı") ve örnek/deneme metinleri kalem sayılmaz.
 */
export const KARTELA_KODU = /^([A-ZÇĞİÖŞÜ]+-\d{2}\.\d{2}\.\d{2}-\d{2,})\b/u;
export function kalemAdiAyikla(metin: string): { ad: string; kod: string | null } | null {
  let t = String(metin ?? '').replace(/\s+/g, ' ').trim().replace(/^(?:[-•*]|\d+[.)])\s*/, '');
  if (!t) return null;
  if (/^(Tahmini Süre|Malzeme İhtiyacı|Kabul Ölçütü|Bulgular|Firma Değerlendirmesi|Ek Açıklama|Not)\s*:/iu.test(t)) return null;
  if (/deneme kaydı|örnek metin|ekran incelemesi/iu.test(t)) return null;
  if (/^Kartela Dışı$/u.test(t) || /^[^:·]+ \/ [^:·]+ \/ [^:·]+$/u.test(t)) return null; // branş başlığı
  const kod = KARTELA_KODU.exec(t)?.[1] ?? null;
  t = t.replace(KARTELA_KODU, '').replace(/^S\d{3}\b/u, '').replace(/^\s*·\s*/u, '');
  t = t.replace(/\s*·\s*Kabul Ölçütü:.*$/u, '').replace(/:\s*[\d.,]+\s*\S.*$/u, '').trim();
  if (t.length < 3) return kod ? { ad: t, kod } : null;
  return { ad: t, kod };
}
/** Adı kartelada aynı (tr_norm) olan ya da kodu verilen yürürlükteki kartela kalemi (yoksa null). */
export async function kartelaEslesmesi(db: Db, a: { ad: string; kod: string | null }): Promise<{ kod: string; islem: string; birim: string } | null> {
  const sur = await yururlukSurumu(db);
  return (await db.query(`SELECT kod, islem, birim FROM kartela_kalemi WHERE surum = $1 AND (kod = $2 OR tr_norm(btrim(islem)) = tr_norm(btrim($3))) ORDER BY (kod = $2) DESC, kod LIMIT 1`, [sur, a.kod, a.ad])).rows[0] ?? null;
}
/** Kuyruğa girebilir mi: ayıklanmış ad, kartelada eşi yok, birim işlem adıyla aynı değil. Kartela eşleşmesi varsa kodu döner. */
export async function kuyrukUygunlugu(db: Db, aciklama: string, birim: string): Promise<{ uygun: true; ad: string } | { uygun: false; neden: string; kod?: string }> {
  const a = kalemAdiAyikla(aciklama); if (!a || a.ad.length < 3) return { uygun: false, neden: 'Otomatik: kalem değil' };
  if (birim && tr(birim) === tr(aciklama)) return { uygun: false, neden: 'Otomatik: kalem değil (birim alanında işlem metni)' };
  const k = await kartelaEslesmesi(db, a); if (k) return { uygun: false, neden: `Otomatik: kartelada var (${k.kod})`, kod: k.kod };
  return { uygun: true, ad: a.ad };
}
const tr = (x: string) => String(x ?? '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();

/** Diğer (kartela dışı) satırı kuyruğa ekler (uygunsa) ve önerisini yazar. Cetvel ve keşif paketi aynı işlevi kullanır. */
export async function kuyrugaEkle(c: Db, g: { dosya: string; satir: string; aciklama: string; birim: string; fiyat?: number | null; kaynak?: string | null }): Promise<boolean> {
  const u = await kuyrukUygunlugu(c, g.aciklama, g.birim); if (!u.uygun) return false;
  await katalogGelistirmeKaydiEkleTeklif(c, [g.dosya, g.satir, g.aciklama, g.birim]);
  await kuyrukOneriYaz(c, { dosya: g.dosya, aciklama: g.aciklama, fiyat: g.fiyat ?? null, kaynak: g.kaynak ?? null, satir: g.satir });
  return true;
}

/**
 * DMO-5 eşitleme (RK2-A kalıbı): bekleyen kuyruk kayıtlarından kalem olmayanlar ve kartelada eşi olanlar silinmeden "Kataloğa Alınmadı" olur (gerekçe "Otomatik: …");
 * bağlı onay bekleyen öneri Reddedildi olur. Kartela Önerileri kartı eşitlenir. Tekrar çalıştırılınca 0.
 */
export async function dmo5KuyruguEsitle(c: Db): Promise<{ kuyruk: number; oneri: number }> {
  let kuyruk = 0; let oneri = 0;
  for (const q of (await c.query(`SELECT kimlik, aciklama, birim, kart_onerisi_ref FROM katalog_gelistirme_kaydi WHERE durum IN ('Kuyrukta', 'Öneri Hazırlandı')`)).rows) {
    const u = await kuyrukUygunlugu(c, q.aciklama, q.birim); if (u.uygun) continue;
    await katalogGelistirmeKaydiKayitGuncelle(c, { kimlik: esit(q.kimlik) }, { durum: 'Kataloğa Alınmadı', karar_gerekcesi: u.neden, karar_zamani: SIMDI, ...(u.kod ? { kartela_kodu: u.kod } : {}) });
    kuyruk++;
    if (q.kart_onerisi_ref && (await kartOnerisiKayitGuncelle(c, { kimlik: esit(q.kart_onerisi_ref), durum: 'Onayda' }, { durum: 'Reddedildi', red_gerekcesi: u.neden, reddeden_rol: 'Sistem' })).rowCount) oneri++;
  }
  if (kuyruk) await kartelaOneriKartlari(c);
  return { kuyruk, oneri };
}

/** Aynı işlem adındaki (tr_norm) bekleyen kuyruk kayıtları (farklı dosyalardan aynı iş tek öneridir). */
async function ayniIsKuyrugu(c: Db, kuyruk: string): Promise<string[]> {
  return (await c.query(`SELECT x.kimlik FROM katalog_gelistirme_kaydi x JOIN katalog_gelistirme_kaydi q ON tr_norm(btrim(x.aciklama)) = tr_norm(btrim(q.aciklama)) WHERE q.kimlik = $1 AND x.durum IN ('Kuyrukta', 'Öneri Hazırlandı')`, [kuyruk])).rows.map((r) => r.kimlik as string);
}

/** Bekleyen öneri sayısı: kuyruktaki Diğer kalemleri ve kuyruğa bağlı olmayan, onay bekleyen kart önerileri. */
async function bekleyenSayisi(c: Db): Promise<number> {
  return Number((await c.query(`SELECT (SELECT count(*) FROM katalog_gelistirme_kaydi WHERE durum IN ('Kuyrukta', 'Öneri Hazırlandı'))
    + (SELECT count(*) FROM kart_onerisi o WHERE o.durum = 'Onayda' AND NOT EXISTS (SELECT 1 FROM katalog_gelistirme_kaydi q WHERE q.kart_onerisi_ref = o.kimlik)) n`)).rows[0].n);
}
/** Operasyon Müdürü ve Teknik Müdür rollerine tek "Kartela Önerileri" kartı: bekleyen varsa açılır (yoksa), yoksa kapanır. Dosyaya bağlı değildir, süre işlemez. */
export async function kartelaOneriKartlari(c: Db): Promise<void> {
  const n = await bekleyenSayisi(c);
  if (!n) { await kartKapat(c, KARTELA_ONERI_KARTI, 'kuyruk'); return; }
  for (const rol of [OM, TM]) {
    const rid = await rolId(c, rol); if (!rid) continue;
    const baslik = `Kartela Önerileri · ${n} öneri ortak onay bekliyor`; // TST-19: başlıkta bekleyen sayısı
    if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = 'kuyruk' AND sahip_rol_ref = $2 AND durum = 'Bekliyor'`, [KARTELA_ONERI_KARTI, rid])).rowCount) { await kartGuncelle(c, { tur: KARTELA_ONERI_KARTI, nesne: 'kuyruk', sahipRol: rid, durum: ['Bekliyor'] }, { baslik }); continue; }
    await kartAc(c, { tur: KARTELA_ONERI_KARTI, kategori: 'islem', baslik, ozet: 'Kartelada olmayan (Diğer) kalemler için program branş önerdi; Operasyon Müdürü ve Teknik Müdürün ortak onayı bekleniyor. Yürüyen işleri beklemez.', sahipRol: rid, nesneTuru: KARTELA_ONERI_KARTI, nesneKimligi: 'kuyruk' });
  }
}

/** Onaylanan kart önerisi yürürlükteki kartelaya eklenir (YG-857: kod tali branş kodundan; numara yeniden kullanılmaz). YG-188 kapanışı ve ortak onay aynı işlevi kullanır. */
export async function kartelayaEkle(c: PoolClient, o: { kimlik: string; ana_brans: string; alt_brans: string; tali_brans: string; islem: string; birim: string; maliyet_eur: string | number; hazirlayan_ref: string }): Promise<string> {
  const on = (await c.query(`SELECT regexp_replace(kod, '-[0-9]+$', '') onek FROM kartela_kalemi WHERE ana_brans = $1 AND alt_brans = $2 AND tali_brans = $3 ORDER BY kod LIMIT 1`, [o.ana_brans, o.alt_brans, o.tali_brans])).rows[0]?.onek as string | undefined;
  let kod: string;
  if (on) { const enb = Number((await c.query(`SELECT coalesce(max((regexp_match(kod, '-([0-9]+)$'))[1]::int), 0) n FROM (SELECT kod FROM kartela_kalemi WHERE kod LIKE $1 || '-%' UNION ALL SELECT kod FROM kart_onerisi WHERE kod LIKE $1 || '-%') x`, [on])).rows[0].n); kod = `${on}-${String(enb + 1).padStart(2, '0')}`; }
  else kod = `KO-${String(await sayac(c, 'kart_onerisi')).padStart(5, '0')}`; // tali kodu bulunamayan eski öneriler için
  const sur = await yururlukSurumu(c);
  // AÇ-K5 (CEO 27.12.2026): yeni kalemin izin gerektirir işareti bugünkü kelime kuralıyla önerilir; kartela yetkilisi Kartela Maliyetleri ekranında değiştirebilir.
  await kartelaKalemiEkleRapor(c, [kod, sur, o.ana_brans, o.alt_brans, o.tali_brans, o.islem, o.birim, o.maliyet_eur, (await import('./uyum.js')).kelimeIzinGerektirir(o.islem)]);
  await kartOnerisiKayitGuncelle(c, { kimlik: esit(o.kimlik) }, { durum: 'Eklendi', kod });
  const bagli = (await c.query(`SELECT kimlik FROM katalog_gelistirme_kaydi WHERE kart_onerisi_ref = $1 LIMIT 1`, [o.kimlik])).rows[0]?.kimlik as string | undefined;
  const hepsi = bagli ? await ayniIsKuyrugu(c, bagli) : [];
  await katalogGelistirmeKaydiKayitGuncelle(c, { kart_onerisi_ref: esit(o.kimlik) }, { durum: 'Kataloğa Eklendi', kartela_kodu: kod, karar_zamani: SIMDI }); // YG-662
  if (hepsi.length) await katalogGelistirmeKaydiKayitGuncelle(c, { kimlik: hepsi, durum: ['Kuyrukta', 'Öneri Hazırlandı'] }, { durum: 'Kataloğa Eklendi', kartela_kodu: kod, karar_zamani: SIMDI }); // DMO-5: aynı iş tek öneri
  await bildir(c, { olay: `kart-oneri:${o.kimlik}`, kullanicilar: [o.hazirlayan_ref], baslik: `Kartela Kodu Hazır: ${kod}` });
  return kod;
}

/**
 * FKL-K6 eşitleme (RK2-A kalıbı): YG-188 düzeninde Ticari İşler Direktörüne açılmış bekleyen "Kart Önerisi" kartları silinmeden "Yerine Geçti" ile kapanır;
 * öneri Onayda kalır ve Operasyon Müdürü ile Teknik Müdürün ortak onay listesine geçer. Tekrar çalıştırılınca 0.
 */
export async function fklK6KartlariniEsitle(c: Db): Promise<number> {
  const l = (await c.query(`SELECT k.kimlik FROM is_karti k JOIN kart_onerisi o ON o.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Kart Önerisi' AND k.durum IN ('Bekliyor', 'İade Edildi') AND o.durum = 'Onayda'`)).rows.map((r) => r.kimlik as string);
  const n = l.length ? await kartlariKapat(c, { kimlik: l, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti') : 0;
  for (const k of l) await izYaz(c, { eylem: 'İş Kartı Yerine Geçti', nesneTuru: 'İş Kartı', nesneKimligi: k, yeni: { tur: 'Kart Önerisi', durum: 'Yerine Geçti' }, gerekce: 'FKL-K6 (CEO 28.12.2026): kart önerisi Operasyon Müdürü ve Teknik Müdürün ortak onayına geçti.', sonuc: 'Başarılı', kanal: 'Sistem' });
  if (n) await kartelaOneriKartlari(c);
  return n;
}

type OneriSatiri = {
  kuyruk: string | null; oneri: string | null; dosya_no: string; aciklama: string; birim: string; durum: string; oneriler: BransOnerisi[]; maliyet_onerisi_eur: string | null; maliyet_kaynagi: string | null;
  ana_brans: string | null; alt_brans: string | null; tali_brans: string | null; islem: string | null; oneri_birim: string | null; maliyet_eur: string | null;
  om_onay: boolean; tm_onay: boolean; olusturma_zamani: string;
};

export function kartelaOneriYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const roller = async (k: string) => (await b.db.query(`SELECT DISTINCT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);
  const islem = async <T>(f: (c: PoolClient) => Promise<T>): Promise<T> => (await import('./vt.js')).islemde(b.db, f);

  s.get('/kartela-onerileri', oturumlu, async (i, y) => {
    const r = await roller(i.oturum!.kullanici);
    if (!r.some((x) => [OM, TM, 'Ticari İşler Direktörü'].includes(x))) return y.code(403).send({ hata: 'Kartela önerilerini Operasyon Müdürü ve Teknik Müdür onaylar.' });
    const l = (await b.db.query(`SELECT q.kimlik kuyruk, o.kimlik oneri, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, coalesce(q.aciklama, o.islem) aciklama, coalesce(q.birim, o.birim) birim, coalesce(q.durum, 'Öneri Hazırlandı') durum, coalesce(q.oneriler, '[]'::jsonb) oneriler,
        q.maliyet_onerisi_eur, q.maliyet_kaynagi, o.ana_brans, o.alt_brans, o.tali_brans, o.islem, o.birim oneri_birim, o.maliyet_eur, o.om_onay_zamani IS NOT NULL om_onay, o.tm_onay_zamani IS NOT NULL tm_onay, coalesce(q.olusturma_zamani, o.olusturma_zamani) olusturma_zamani
      FROM katalog_gelistirme_kaydi q FULL JOIN kart_onerisi o ON o.kimlik = q.kart_onerisi_ref AND o.durum = 'Onayda'
      JOIN dosya d ON d.kimlik = coalesce(q.dosya_ref, o.dosya_ref)
      WHERE (q.kimlik IS NOT NULL AND q.durum IN ('Kuyrukta', 'Öneri Hazırlandı')) OR (q.kimlik IS NULL AND o.durum = 'Onayda')
      ORDER BY 18`)).rows as OneriSatiri[];
    const sur = await yururlukSurumu(b.db);
    const branslar = (await b.db.query(`SELECT DISTINCT ana_brans ana, alt_brans alt, tali_brans tali FROM kartela_kalemi WHERE surum = $1 ORDER BY 1, 2, 3`, [sur])).rows;
    // DMO-5: farklı dosyalardan gelen aynı iş (tr_norm) tek satır; dosya numaraları ve sayı gösterilir.
    const tek = new Map<string, OneriSatiri & { dosyalar: string[] }>();
    for (const x of l) { const k = x.kuyruk ? `q:${tr(x.aciklama).normalize('NFKD')}` : `o:${x.oneri}`; const v = tek.get(k); if (!v) tek.set(k, { ...x, dosyalar: [x.dosya_no] }); else { if (!v.dosyalar.includes(x.dosya_no)) v.dosyalar.push(x.dosya_no); if (!v.oneri && x.oneri) Object.assign(v, { ...x, dosyalar: v.dosyalar }); } }
    const birimler = (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI' ORDER BY sira, deger`)).rows.map((x) => x.deger as string);
    return { oneriler: [...tek.values()], branslar, birimler, rollerim: r.filter((x) => x === OM || x === TM) };
  });

  // Ortak onay: Operasyon Müdürü veya Teknik Müdür (rol sahibi) branşı, işlemi, birimi ve maliyeti onaylar; ikinci makam da onaylayınca kartelaya eklenir.
  s.post('/kartela-onerileri/onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kuyruk?: string; oneri?: string; ana?: string; alt?: string; tali?: string; islem?: string; birim?: string; maliyet?: number | string };
    const r = (await roller(o.kullanici)).filter((x) => x === OM || x === TM);
    if (!r.length) return y.code(403).send({ hata: 'Kartela önerisini Operasyon Müdürü ve Teknik Müdür ortak onaylar.' });
    if ((g.kuyruk && !UUID.test(g.kuyruk)) || (g.oneri && !UUID.test(g.oneri)) || (!g.kuyruk && !g.oneri)) return yok(y);
    const maliyet = Number(String(g.maliyet ?? '').replace(',', '.'));
    if (!g.ana?.trim() || !g.alt?.trim() || !g.tali?.trim() || !g.islem?.trim() || !g.birim?.trim() || !(maliyet > 0)) return y.code(400).send({ hata: 'Ana, alt ve tali branşı, işlem adını, birimi ve pozitif maliyeti yazmanızı rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM kartela_kalemi WHERE ana_brans = $1 AND alt_brans = $2 AND tali_brans = $3 LIMIT 1`, [g.ana.trim(), g.alt.trim(), g.tali.trim()])).rowCount) return y.code(400).send({ hata: 'Ana, alt ve tali branşı kartelada tanımlı branş listesinden seçiniz; kalem kodu tali branş koduna bağlanır.' }); // YG-857
    // DMO-5: birim yalnız ölçü birimi listesinden; işlem adı ile birim aynı metin olamaz.
    const birimler = (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI'`)).rows.map((x) => x.deger as string);
    if (!birimler.includes(g.birim.trim())) return y.code(400).send({ hata: 'Birimi ölçü birimi listesinden seçiniz.' });
    if (tr(g.birim) === tr(g.islem)) return y.code(400).send({ hata: 'İşlem adı ile birim aynı olamaz.' });
    const alan = { ana: g.ana.trim(), alt: g.alt.trim(), tali: g.tali.trim(), islem: g.islem.trim(), birim: g.birim.trim(), maliyet: Math.round(maliyet * 100) / 100 };
    return islem(async (c) => {
      let k = g.oneri ? (await c.query(`SELECT * FROM kart_onerisi WHERE kimlik = $1 FOR UPDATE`, [g.oneri])).rows[0] : undefined;
      const q = g.kuyruk ? (await c.query(`SELECT * FROM katalog_gelistirme_kaydi WHERE kimlik = $1 FOR UPDATE`, [g.kuyruk])).rows[0] : undefined;
      if (g.kuyruk && (!q || !['Kuyrukta', 'Öneri Hazırlandı'].includes(q.durum))) return y.code(409).send({ hata: 'Bu kalem için karar verilmiştir.' });
      if (!k && !q) return yok(y);
      if (!k && q?.kart_onerisi_ref) k = (await c.query(`SELECT * FROM kart_onerisi WHERE kimlik = $1 FOR UPDATE`, [q.kart_onerisi_ref])).rows[0];
      if (k && k.durum !== 'Onayda') return y.code(409).send({ hata: 'Bu öneri sonuçlanmıştır.' });
      // Aynı kişi iki makam adına onaylayamaz; kişi henüz onaylanmamış makamı adına onaylar.
      if (k && (k.om_onay_ref === o.kullanici || k.tm_onay_ref === o.kullanici)) {
        const ayni = k.ana_brans === alan.ana && k.alt_brans === alan.alt && k.tali_brans === alan.tali && k.islem === alan.islem && k.birim === alan.birim && Number(k.maliyet_eur) === alan.maliyet;
        if (ayni) return y.code(409).send({ hata: 'Onayınız kayıtlıdır; diğer makamın onayı bekleniyor.' });
      }
      const makam = (k && k.om_onay_zamani && !k.tm_onay_zamani && r.includes(TM) && k.om_onay_ref !== o.kullanici) ? TM
        : (k && k.tm_onay_zamani && !k.om_onay_zamani && r.includes(OM) && k.tm_onay_ref !== o.kullanici) ? OM : r[0]!;
      if (!k) {
        const yeni = (await kartOnerisiKayitEkle(c, { dosya_ref: q.dosya_ref, ana_brans: alan.ana, alt_brans: alan.alt, tali_brans: alan.tali, islem: alan.islem, birim: alan.birim, maliyet_eur: alan.maliyet, gerekce: `Diğer (Kartelada Yok) kalemden program önerisi: ${q.aciklama}`, hazirlayan_ref: o.kullanici, maliyet_kaynagi: q.maliyet_kaynagi ?? null })).rows[0];
        k = (await c.query(`SELECT * FROM kart_onerisi WHERE kimlik = $1`, [yeni.kimlik])).rows[0];
        await katalogGelistirmeKaydiKayitGuncelle(c, { kimlik: esit(q.kimlik) }, { durum: 'Öneri Hazırlandı', kart_onerisi_ref: k.kimlik });
      } else {
        const degisti = k.ana_brans !== alan.ana || k.alt_brans !== alan.alt || k.tali_brans !== alan.tali || k.islem !== alan.islem || k.birim !== alan.birim || Number(k.maliyet_eur) !== alan.maliyet;
        // Düzeltme diğer makamın onayını yeniler.
        if (degisti) await kartOnerisiKayitGuncelle(c, { kimlik: esit(k.kimlik) }, { ana_brans: alan.ana, alt_brans: alan.alt, tali_brans: alan.tali, islem: alan.islem, birim: alan.birim, maliyet_eur: alan.maliyet, om_onay_ref: null, om_onay_zamani: null, tm_onay_ref: null, tm_onay_zamani: null });
      }
      const sut = makam === OM ? 'om' : 'tm';
      await kartOnerisiKayitGuncelle(c, { kimlik: esit(k.kimlik) }, { [`${sut}_onay_ref`]: o.kullanici, [`${sut}_onay_zamani`]: SIMDI });
      k = (await c.query(`SELECT * FROM kart_onerisi WHERE kimlik = $1`, [k.kimlik])).rows[0];
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kartela Önerisi Onayı', nesneTuru: 'Kart Önerisi', nesneKimligi: k.kimlik, yeni: { makam, ...alan }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      let kod: string | null = null;
      if (k.om_onay_zamani && k.tm_onay_zamani) kod = await kartelayaEkle(c, k);
      await kartelaOneriKartlari(c);
      return { oneri: k.kimlik, makam, durum: kod ? 'Eklendi' : 'Onayda', bekleyen: kod ? null : (k.om_onay_zamani ? TM : OM), kod };
    });
  });

  // Ret: makamlardan biri gerekçeyle reddederse öneri düşer; kuyruktaki kalem kataloğa alınmaz (dosyadaki kalem Kartela Dışı kalır).
  s.post('/kartela-onerileri/ret', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kuyruk?: string; oneri?: string; gerekce?: string };
    const r = (await roller(o.kullanici)).filter((x) => x === OM || x === TM);
    if (!r.length) return y.code(403).send({ hata: 'Kartela önerisini Operasyon Müdürü ve Teknik Müdür ortak onaylar.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Ret gerekçesini yazmanızı rica ederiz.' });
    if ((g.kuyruk && !UUID.test(g.kuyruk)) || (g.oneri && !UUID.test(g.oneri)) || (!g.kuyruk && !g.oneri)) return yok(y);
    return islem(async (c) => {
      const q = g.kuyruk ? (await c.query(`SELECT * FROM katalog_gelistirme_kaydi WHERE kimlik = $1 FOR UPDATE`, [g.kuyruk])).rows[0] : undefined;
      if (g.kuyruk && (!q || !['Kuyrukta', 'Öneri Hazırlandı'].includes(q.durum))) return y.code(409).send({ hata: 'Bu kalem için karar verilmiştir.' });
      const oneri = g.oneri ?? q?.kart_onerisi_ref ?? null;
      const karar = { durum: 'Kataloğa Alınmadı', karar_gerekcesi: g.gerekce!.trim(), karar_veren_ref: o.kullanici, karar_zamani: SIMDI };
      if (oneri) await kartOnerisiKayitGuncelle(c, { kimlik: esit(oneri), durum: 'Onayda' }, { durum: 'Reddedildi', red_gerekcesi: g.gerekce!.trim(), reddeden_rol: r[0] });
      if (q) await katalogGelistirmeKaydiKayitGuncelle(c, { kimlik: await ayniIsKuyrugu(c, q.kimlik) }, karar); // DMO-5: aynı iş tek öneri
      else if (oneri) await katalogGelistirmeKaydiKayitGuncelle(c, { kart_onerisi_ref: esit(oneri), durum: ['Kuyrukta', 'Öneri Hazırlandı'] }, karar);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kartela Önerisi Reddedildi', nesneTuru: oneri ? 'Kart Önerisi' : 'Katalog Geliştirme Kaydı', nesneKimligi: oneri ?? q.kimlik, gerekce: g.gerekce!.trim(), yeni: { makam: r[0] }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await kartelaOneriKartlari(c);
      return { durum: 'Reddedildi' };
    });
  });

  /**
   * Kartela Excel dışa aktarım: resmî Excel kartela ve çözüm ortağı listesi programdan yazılmaz; Ticari ve teknik yönetim yürürlükteki kartelayı indirir.
   * tur=lgm: tüm sütunlar (kod, branşlar, işlem, birim, maliyet, kaynak, eklenme tarihi). tur=cozum: yalnız işlem, birim ve fiyat aralığı (maliyet bandı); satış fiyatı ve katsayı yok.
   * yeni=1: yalnız programda ortak onayla eklenen kalemler (tarihten verilirse o tarihten sonra eklenenler) — resmî Excel'e işlenecek liste.
   */
  s.get('/kartela-disa-aktarim', oturumlu, async (i, y) => {
    const r = await roller(i.oturum!.kullanici);
    if (!r.some((x) => [OM, TM, 'Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO', 'Teknik ve Operasyon Direktörü'].includes(x))) return y.code(403).send({ hata: 'Kartela dışa aktarımını Ticari ve teknik yönetim yapar.' });
    const { tur = 'lgm', yeni, tarihten } = i.query as { tur?: string; yeni?: string; tarihten?: string };
    if (!['lgm', 'cozum'].includes(tur) || (tarihten && !/^\d{4}-\d{2}-\d{2}$/.test(tarihten))) return y.code(400).send({ hata: 'Geçersiz dışa aktarım seçeneği.' });
    const sur = await yururlukSurumu(b.db); const bant = Number((await b.db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'bant_orani'`)).rows[0]?.deger ?? 0.15);
    const l = (await b.db.query(`SELECT kod, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur::float8 maliyet, coalesce(kaynak_norm, '') kaynak, (olusturma_zamani AT TIME ZONE 'Europe/Istanbul')::date::text eklenme FROM kartela_kalemi
      WHERE surum = $1 AND ($2::boolean IS NOT TRUE OR kaynak_norm = 'Kart önerisi') AND ($3::date IS NULL OR olusturma_zamani >= $3::date) ORDER BY kod`, [sur, yeni === '1', tarihten || null])).rows;
    const R2 = (x: number) => Math.round(x * 100) / 100;
    const dosya = tur === 'cozum'
      ? xlsxUret('Çözüm Ortağı Kartelası', ['İşlem', 'Birim', 'Fiyat Aralığı Alt (EUR)', 'Fiyat Aralığı Üst (EUR)'], l.map((x) => [x.islem, x.birim, R2(x.maliyet * (1 - bant)), R2(x.maliyet * (1 + bant))]))
      : xlsxUret('Fiyat Kartelası', ['Kod', 'Ana Branş', 'Alt Branş', 'Tali Branş', 'İşlem', 'Birim', 'Maliyet (EUR)', 'Kaynak', 'Eklenme Tarihi'], l.map((x) => [x.kod, x.ana_brans, x.alt_brans, x.tali_brans, x.islem, x.birim, x.maliyet, x.kaynak, x.eklenme]));
    const ad = `LGM-Kartela-${tur === 'cozum' ? 'Cozum-Ortagi' : 'LGM'}${yeni === '1' ? '-Yeni-Kalemler' : ''}_${sur ?? ''}.xlsx`;
    return y.header('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('content-disposition', `attachment; filename="${ad}"`).send(dosya);
  });
}
